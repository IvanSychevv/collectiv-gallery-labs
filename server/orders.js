import { Router } from 'express';
import { pool } from './db.js';
import { requireAuth } from './require-auth.js';
export const orders = Router();
orders.use('/orders', requireAuth);
orders.get('/orders',async(req,res)=>{
  const {rows}=await pool.query(`SELECT o.id,o.total,o.created_at,
    COALESCE((SELECT json_agg(json_build_object('name',i.name,'alias',i.alias,'image',i.image,'price',i.price::text,'visit_date',to_char(i.visit_date,'YYYY-MM-DD'),'visit_slot',i.visit_slot) ORDER BY i.id) FROM order_items i WHERE i.order_id=o.id),'[]'::json) AS items
    FROM orders o WHERE o.user_id=$1 AND EXISTS (SELECT 1 FROM order_items ti WHERE ti.order_id=o.id AND ti.visit_date IS NOT NULL) ORDER BY o.created_at DESC,o.id DESC LIMIT 100`,[req.currentUser.id]);
  res.json({orders:rows});
});
