import { Router } from 'express';
import { rememberSearch, saveSession } from './session-history.js';
import { rateLimit } from 'express-rate-limit';
import { pool } from './db.js';
import { requireAuth } from './require-auth.js';
export const catalogFeedback = Router();
catalogFeedback.get('/search', async (req, res) => {
  const q = req.query.q;
  if (typeof q !== 'string' || !q.trim() || q.length > 200) return res.status(400).json({error:'Enter a search query (up to 200 characters).'});
  // POSITION treats %, _ and quotes literally; user input never becomes SQL.
  const {rows} = await pool.query(`SELECT p.id,p.name,p.alias,p.short_description,p.price,p.image,m.name AS artist,c.name AS category
    FROM products p LEFT JOIN manufacturers m ON m.id=p.manufacturer_id LEFT JOIN categories c ON c.id=p.category_id
    WHERE p.available=true AND (position(lower($1) in lower(p.name))>0 OR position(lower($1) in lower(p.description))>0)
    ORDER BY p.name LIMIT 100`,[q.trim()]);
  rememberSearch(req,q.trim());
  await saveSession(req);
  res.set('Cache-Control','no-store');
  res.json({results:rows});
});
catalogFeedback.use('/feedback', requireAuth);
catalogFeedback.post('/feedback', rateLimit({windowMs:60000,limit:10,standardHeaders:'draft-8',legacyHeaders:false,message:{error:'Too many messages. Please try again later.'}}), async (req,res) => {
  const {message,rating,privacy} = req.body ?? {};
  const subject='Review';
  if (typeof message !== 'string' || message.trim().length<10 || message.length>3000 || privacy!==true ||
      (!Number.isInteger(rating) || rating<1 || rating>5)) {
    return res.status(400).json({error:'Enter a review (10–3000 characters), accept the notice and choose a rating from 1 to 5.'});
  }
  const {rows:[feedback]}=await pool.query(`WITH saved AS (INSERT INTO feedback(user_id,subject,message,rating) VALUES($1,$2,$3,$4) RETURNING *), logged AS (INSERT INTO user_actions(user_id,action,page) SELECT user_id,'feedback_sent','/contacts.html#feedback' FROM saved) SELECT id,subject,message,rating,status,created_at FROM saved`,[req.session.userId,subject,message.trim(),rating??null]);
  res.status(201).json({feedback,message:'Your review has been saved.'});
});
catalogFeedback.get('/feedback', async (req,res) => {
  const {rows}=await pool.query('SELECT id,subject,message,rating,status,created_at FROM feedback WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 100',[req.session.userId]);
  res.json({feedback:rows});
});

catalogFeedback.delete('/feedback/:id',async(req,res)=>{
 if(!/^[1-9]\d{0,18}$/.test(req.params.id))return res.status(400).json({error:'Invalid review ID.'});
 const result=await pool.query('DELETE FROM feedback WHERE id=$1 AND user_id=$2',[req.params.id,req.currentUser.id]);
 if(!result.rowCount)return res.status(404).json({error:'Review not found.'});
 res.json({message:'Your review has been deleted.'});
});
