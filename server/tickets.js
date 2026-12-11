import {ticketTypes} from './ticket-types.js';
import {Router} from 'express';
import {pool} from './db.js';
import {requireAuth} from './require-auth.js';
import {clock,weekdaySlots,slots,selectTickets,fail,uuid} from './ticket-rules.js';
import {readCart,writeCart} from './ticket-cart.js';
import {saveSession} from './session-history.js';
export const tickets=Router();
tickets.get('/tickets',async(_req,res)=>{res.set('Cache-Control','no-store');res.json({types:await ticketTypes(),slots,weekdaySlots,timeZone:'Europe/Moscow',...clock()});});
tickets.get('/products',async(_req,res)=>{res.set('Cache-Control','no-store');res.json({products:await ticketTypes()});});
tickets.get('/ticket-history',async(req,res)=>{res.set('Cache-Control','no-store');const types=await ticketTypes();res.json({viewed:(req.session.ticketViewed||[]).map(id=>types.find(t=>t.id===id)).filter(Boolean)});});
tickets.post('/products/:alias/view',async(req,res)=>{const product=(await ticketTypes()).find(t=>t.id===req.params.alias);if(!product)return res.status(404).json({error:'Ticket not found.'});req.session.ticketViewed=[product.id,...(req.session.ticketViewed||[]).filter(id=>id!==product.id)].slice(0,5);await saveSession(req);res.json({product});});
async function checkout(req,res,fromCart){
 const key=req.body?.request_key;if(!uuid(key))return res.status(400).json({error:'Invalid order request.'});
 const db=await pool.connect();let order,replayed=false;
 try{
  await db.query('BEGIN');await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[req.currentUser.id]);
  const existing=(await db.query('SELECT id,total,created_at FROM orders WHERE user_id=$1 AND request_key=$2',[req.currentUser.id,key])).rows[0];
  if(existing){if(!(await db.query('SELECT id FROM order_items WHERE order_id=$1 AND visit_date IS NOT NULL',[existing.id])).rowCount)fail('Request already used.',409);order=existing;replayed=true;}
  else{
   // SHARE locks prevent prices/deletion changing during this checkout.
   await db.query('SELECT id FROM products ORDER BY id FOR SHARE');const types=await ticketTypes(db,true);
   const groups=fromCart?await readCart(req,db):[req.body];if(!groups.length)fail('Your cart is empty.');
   const visits=groups.map(g=>selectTickets(g,types)),count=visits.reduce((n,v)=>n+v.count,0);if(count>100)fail('A cart can contain up to 100 tickets.');
   const total=(visits.reduce((n,v)=>n+v.cents,0)/100).toFixed(2);
   if(req.body.expected_total!==undefined&&req.body.expected_total!==total)fail('Ticket prices have changed. Review your cart and try again.',409);
   order=(await db.query('INSERT INTO orders(user_id,request_key,total) VALUES($1,$2,$3) RETURNING id,total,created_at',[req.currentUser.id,key,total])).rows[0];
   for(const visit of visits)for(const t of visit.selected)for(let i=0;i<t.quantity;i++)await db.query('INSERT INTO order_items(order_id,product_id,name,alias,image,price,visit_date,visit_slot) VALUES($1,$2,$3,$4,$5,$6,$7,$8)',[order.id,t.product_id,'Gallery admission — '+t.name,'gallery-admission-'+t.id,t.image,t.price,visit.date,visit.slot]);
   await db.query('INSERT INTO user_actions(user_id,action,page) VALUES($1,$2,$3)',[req.currentUser.id,'order_placed',`/account.html#order-${order.id}`]);
   if(fromCart)await writeCart(req.currentUser.id,[],db);
  }
  await db.query('COMMIT');
 }catch(e){await db.query('ROLLBACK');if(e.status)return res.status(e.status).json({error:e.message});throw e;}finally{db.release();}
 if(fromCart){req.session.ticketCart=await readCart(req);await saveSession(req);}
 res.status(replayed?200:201).json({order,replayed,message:`Tickets saved. Order #${order.id}.`});
}
tickets.post('/tickets/orders',requireAuth,(req,res)=>checkout(req,res,false));
tickets.post('/cart/checkout',requireAuth,(req,res)=>checkout(req,res,true));
