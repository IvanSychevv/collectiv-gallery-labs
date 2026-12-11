import {ticketCart} from './ticket-cart.js';
import express from 'express';
import { tickets } from './tickets.js';
import { admin, requireAdmin } from './admin.js';
import { orders } from './orders.js';
import { sessionHistory } from './session-history.js';
import { account } from './account.js';
import { requireAuth } from './require-auth.js';
import { catalogFeedback } from './catalog-feedback.js';
import { fileURLToPath } from 'node:url';
import { pool } from './db.js';
import { auth, sessionMiddleware } from './auth.js';

const app = express();
app.disable('x-powered-by');
app.use(express.json({ limit: '32kb' }));

app.use('/api', sessionMiddleware, auth, account, catalogFeedback, sessionHistory, orders, admin, ticketCart, tickets);
app.get('/account.html',sessionMiddleware,async(req,res)=>{res.set('Cache-Control','no-store');const user=req.session.userId?(await pool.query('SELECT id FROM users WHERE id=$1',[req.session.userId])).rows[0]:null;res.sendFile(fileURLToPath(new URL(user?'../views/account.html':'../views/account-auth.html',import.meta.url)));});
app.get('/admin.html',sessionMiddleware,requireAdmin,(_req,res)=>res.sendFile(fileURLToPath(new URL('../views/admin.html',import.meta.url))));
app.use(express.static(fileURLToPath(new URL('../public/', import.meta.url))));

// Реальный запрос проверяет доступность БД при каждом вызове.
app.get('/api/health', async (_req, res) => {
  try {
    const { rows } = await pool.query('SELECT current_database() AS database');
    res.json({ status: 'ok', database: rows[0].database });
  } catch (error) {
    console.error('Проверка БД не удалась:', error.code ?? 'DB_ERROR');
    res.status(503).json({ status: 'error', message: 'База данных недоступна' });
  }
});
app.use((_req, res) => res.status(404).json({ error: 'Маршрут не найден' }));
app.use((error, _req, res, _next) => {
  const status = error.type === 'entity.parse.failed' ? 400 : error.type === 'entity.too.large' ? 413 : 500;
  res.status(status).json({ error: status === 400 ? 'Некорректный JSON' : status === 413 ? 'Запрос слишком большой' : 'Ошибка сервера' });
});

let server;
let stopping = false;
let poolClosing;
const closePool = () => (poolClosing ??= pool.end());
try {
  await pool.query('SELECT 1');
  server = app.listen(Number(process.env.PORT || 3000), process.env.HOST || '127.0.0.1');
  server.once('listening', () => {
    console.log('Collectiv Gallery: сервер запущен, PostgreSQL подключён');
  });
  server.on('error', async (error) => {
    console.error('Не удалось запустить HTTP-сервер:', error.code);
    await closePool();
    process.exitCode = 1;
  });
} catch (error) {
  console.error('Не удалось подключиться к PostgreSQL:', error.code ?? 'DB_ERROR');
  await closePool();
  process.exitCode = 1;
}
for (const signal of ['SIGINT', 'SIGTERM']) {
  process.on(signal, () => {
    if (stopping) return;
    stopping = true;
    if (server) server.close(() => { closePool().catch(error => console.error('Shutdown error:', error.code || 'DB_ERROR')); });
    else closePool().catch(() => {});
  });
}
