import { Router } from 'express';
import bcrypt from 'bcryptjs';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { requireAuth } from './require-auth.js';
export const account = Router();
account.put('/profile', requireAuth, async (req,res) => {
  const {name,email} = req.body ?? {};
  if (typeof name !== 'string' || name.trim().length<3 || name.trim().length>50 || typeof email !== 'string' || email.length>255 || !/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) {
    return res.status(400).json({error:'Enter a name of 3–50 characters and a valid email.'});
  }
  try {
    const { rows } = await pool.query(`WITH updated AS (
      UPDATE users SET name=$1,email=$2 WHERE id=$3 RETURNING id,name,email,role
    ), logged AS (
      INSERT INTO user_actions(user_id,action,page) SELECT id,'profile_updated','/account.html' FROM updated
    ) SELECT * FROM updated`,[name.trim(),email.trim().toLowerCase(),req.currentUser.id]);
    res.json({user:rows[0],message:'Profile saved.'});
  } catch (error) {
    if (error.code==='23505') return res.status(409).json({error:'An account with this email already exists.'});
    throw error;
  }
});
account.put('/password', requireAuth, rateLimit({windowMs:15*60000,limit:15,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many attempts. Please try again later.'}}), async (req,res) => {
  const {current_password,password,password_confirm} = req.body ?? {};
  if (typeof current_password!=='string' || !current_password || Buffer.byteLength(current_password)>72 || typeof password!=='string' || password.length<8 || Buffer.byteLength(password)>72 || password!==password_confirm) {
    return res.status(400).json({error:'Enter your current password and matching new passwords of at least 8 characters. If the password is very long, shorten it.'});
  }
  const client=await pool.connect();
  try {
    await client.query('BEGIN');
    const {rows:[user]}=await client.query('SELECT password_hash FROM users WHERE id=$1 FOR UPDATE',[req.currentUser.id]);
    if (!user || !await bcrypt.compare(current_password,user.password_hash)) {
      await client.query('ROLLBACK');
      return res.status(400).json({error:'Current password is incorrect.'});
    }
    const hash=await bcrypt.hash(password,12);
    await client.query('UPDATE users SET password_hash=$1 WHERE id=$2',[hash,req.currentUser.id]);
    await client.query('INSERT INTO user_actions(user_id,action,page) VALUES($1,$2,$3)',[req.currentUser.id,'password_changed','/account.html']);
    await client.query('COMMIT');
    res.json({message:'Password changed.'});
  } catch (error) {await client.query('ROLLBACK');throw error;}
  finally {client.release();}
});
account.get('/actions', requireAuth, async (req,res) => {
  const {rows}=await pool.query('SELECT id,action,page,created_at FROM user_actions WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',[req.currentUser.id]);
  res.json({actions:rows});
});
