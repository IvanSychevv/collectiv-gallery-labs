import { pool } from './db.js';
export async function requireAuth(req, res, next) {
  res.set('Cache-Control', 'no-store');
  if (req.session?.userId) {
    const { rows } = await pool.query('SELECT id,name,email,role FROM users WHERE id=$1', [req.session.userId]);
    if (rows[0]) { req.currentUser = rows[0]; return next(); }
  }
  if (req.path === '/account.html') return res.redirect('/account.html#login');
  return res.status(401).json({ error: 'Please sign in.' });
}
