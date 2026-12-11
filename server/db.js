import pg from 'pg';

// pg читает параметры подключения PGHOST, PGPORT и остальные из .env.
export const pool = new pg.Pool({
  connectionTimeoutMillis: 5000,
  idleTimeoutMillis: 30000,
  max: 5,
});
pool.on('error', (error) => {
  console.error('Ошибка фонового соединения PostgreSQL:', error.code ?? 'DB_ERROR');
});
