import {mergeTicketCart} from './ticket-cart.js';
import { Router } from 'express';
import session from 'express-session';
import connectPgSimple from 'connect-pg-simple';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { requireAuth } from './require-auth.js';
import { logAction } from './user-actions.js';

if (!process.env.SESSION_SECRET || process.env.SESSION_SECRET.length < 32) {
  throw new Error('SESSION_SECRET должен содержать минимум 32 символа');
}
const PgStore = connectPgSimple(session);
export const sessionMiddleware = session({
  name: 'gallery.sid',
  store: new PgStore({ pool, tableName: 'http_sessions' }),
  secret: process.env.SESSION_SECRET,
  resave: false,
  saveUninitialized: false,
  cookie: { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', maxAge: 86400000 },
});
const run = (session, method) => new Promise((resolve, reject) => session[method](error => error ? reject(error) : resolve()));
const cleanUser = user => ({ id: user.id, name: user.name, email: user.email, role: user.role });
const validEmail = value => typeof value === 'string' && value.length <= 255 && /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value);
const dummyHash = await bcrypt.hash('not-a-real-user-password', 12);
export const auth = Router();
// JSON-only same-origin requests prevent cross-site form submissions.
auth.use((req, res, next) => {
  if (['POST', 'PUT', 'DELETE'].includes(req.method)) {
    const origin = req.get('origin');
    if (req.get('sec-fetch-site') === 'cross-site' || (origin && origin !== `${req.protocol}://${req.get('host')}`)) {
      return res.status(403).json({ error: 'Cross-site request rejected.' });
    }
    if (!req.is('application/json')) return res.status(415).json({ error: 'JSON required.' });
  }
  next();
});
const limiter = rateLimit({ windowMs: 15 * 60000, limit: 30, standardHeaders: 'draft-8', legacyHeaders: false,
  message: { error: 'Too many attempts. Please try again later.' } });
auth.post('/register', limiter, async (req, res) => {
  const { username, email, password, password_confirm, terms } = req.body ?? {};
  if (typeof username !== 'string' || username.trim().length < 3 || username.trim().length > 50 || !validEmail(email) ||
      typeof password !== 'string' || password.length < 8 || Buffer.byteLength(password) > 72 || password !== password_confirm || terms !== true) {
    return res.status(400).json({ error: 'Check your name, email, matching passwords (8–72 bytes) and accept the terms.' });
  }
  const hash = await bcrypt.hash(password, 12);
  try {
    const { rows } = await pool.query('INSERT INTO users (name,email,password_hash) VALUES ($1,$2,$3) RETURNING id,name,email,role',
      [username.trim(), email.trim().toLowerCase(), hash]);
    res.status(201).json({ user: cleanUser(rows[0]), message: 'Account created. Please sign in.' });
  } catch (error) {
    if (error.code === '23505') return res.status(409).json({ error: 'An account with this email already exists.' });
    throw error;
  }
});
auth.post('/login', limiter, async (req, res) => {
  const { email, password, remember } = req.body ?? {};
  if (!validEmail(email) || typeof password !== 'string' || !password || Buffer.byteLength(password) > 72) {
    return res.status(400).json({ error: 'Enter a valid email and password.' });
  }
  const { rows } = await pool.query('SELECT * FROM users WHERE lower(email)=$1', [email.trim().toLowerCase()]);
  const user = rows[0];
  const valid = await bcrypt.compare(password, user?.password_hash ?? dummyHash);
  if (!user || !valid) return res.status(401).json({ error: 'Incorrect email or password.' });
  // New session ID on every successful login prevents session fixation.
  const guestCart=!req.session.userId?req.session.ticketCart:[];
  const guestTicketViewed=!req.session.userId?req.session.ticketViewed:[];
  try{await mergeTicketCart(user.id,guestCart);}catch(e){if(e.status)return res.status(409).json({error:'Your combined carts exceed 100 tickets. Remove some guest tickets before signing in.'});throw e;}
  const guestSearches = !req.session.userId ? req.session.searchHistory : [];
  await run(req.session, 'regenerate');
  req.session.userId = user.id;
  req.session.ticketViewed=guestTicketViewed||[];
  req.session.searchHistory = guestSearches || [];
  req.session.cookie.maxAge = remember === true ? 30 * 86400000 : 86400000;
  await pool.query('UPDATE users SET last_login=CURRENT_TIMESTAMP WHERE id=$1', [user.id]);
  await logAction(user.id, 'login', '/account.html#login');
  await run(req.session, 'save');
  res.json({ user: cleanUser(user) });
});
auth.get('/profile', requireAuth, (req,res) => res.json({user:req.currentUser}));
auth.post('/logout', async (req, res) => {
  if (req.session.userId) await pool.query("INSERT INTO user_actions(user_id,action,page) SELECT id,'logout','/account.html' FROM users WHERE id=$1",[req.session.userId]);
  await run(req.session, 'destroy');
  res.clearCookie('gallery.sid', { httpOnly: true, sameSite: 'lax', secure: process.env.NODE_ENV === 'production', path: '/' });
  res.json({ message: 'Signed out.' });
});
