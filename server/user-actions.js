import { pool } from './db.js';
export async function logAction(userId, action, page) {
  await pool.query('INSERT INTO user_actions(user_id,action,page) VALUES($1,$2,$3)', [userId,action,page]);
}
