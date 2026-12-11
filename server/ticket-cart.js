import {Router} from 'express';
import {randomUUID} from 'node:crypto';
import {pool} from './db.js';
import {ticketTypes} from './ticket-types.js';
import {selectTickets,fail,uuid} from './ticket-rules.js';
import {saveSession} from './session-history.js';
import {requireAuth} from './require-auth.js';
export const ticketCart=Router();
export async function readCart(req,db=pool){if(!req.session.userId)return req.session.ticketCart||[];return (await db.query('SELECT items FROM ticket_carts WHERE user_id=$1',[req.session.userId])).rows[0]?.items||[];}
export async function writeCart(userId,items,db){await db.query('INSERT INTO ticket_carts(user_id,items) VALUES($1,$2::jsonb) ON CONFLICT(user_id) DO UPDATE SET items=EXCLUDED.items,updated_at=CURRENT_TIMESTAMP',[userId,JSON.stringify(items)]);}
function bounded(items){if(items.length>20||items.reduce((n,g)=>n+Object.values(g.quantities).reduce((a,b)=>a+b,0),0)>100)fail('A cart can contain up to 100 tickets.');return items;}
export async function mergeTicketCart(userId,guest){
 if(!Array.isArray(guest)||!guest.length)return;const db=await pool.connect();
 try{await db.query('BEGIN');await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId]);const old=(await db.query('SELECT items FROM ticket_carts WHERE user_id=$1',[userId])).rows[0]?.items||[];const merged=[...old,...guest.filter(g=>!old.some(x=>x.id===g.id))];bounded(merged);await writeCart(userId,merged,db);await db.query('COMMIT');}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
export async function cartState(req){
 const groups=await readCart(req),types=await ticketTypes(pool,true);let total=0,count=0;
 const items=groups.map(group=>{let error='';try{selectTickets(group,types);}catch(e){error=e.message;}
 const tickets=Object.entries(group.quantities).filter(([,q])=>q>0).map(([id,quantity])=>{const t=types.find(t=>t.id===id);const price=t?.price||'0.00';count+=quantity;total+=Math.round(Number(price)*100)*quantity;return {id,name:t?.name||'Unavailable ticket',price,quantity,available:Boolean(t?.available)};});return {...group,tickets,error};});
 req.session.ticketCart=groups;await saveSession(req);
 return {items,count,total:(total/100).toFixed(2),owner:req.session.userId?String(req.session.userId):'guest',canCheckout:items.length>0&&items.every(i=>!i.error)};
}
async function mutate(req,change){
 if(!req.session.userId){req.session.ticketCart=bounded(await change(await readCart(req)));return;}
 const db=await pool.connect();try{await db.query('BEGIN');await db.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[req.session.userId]);const items=bounded(await change(await readCart(req,db)));await writeCart(req.session.userId,items,db);await db.query('COMMIT');req.session.ticketCart=items;}catch(e){await db.query('ROLLBACK');throw e;}finally{db.release();}
}
const safe=fn=>async(req,res,next)=>{try{await fn(req,res);}catch(e){if(e.status)return res.status(e.status).json({error:e.message});next(e);}};
ticketCart.use('/cart',(req,res,next)=>{res.set('Cache-Control','no-store');if(req.session.userId)return requireAuth(req,res,next);next();});
ticketCart.get('/cart',safe(async(req,res)=>res.json(await cartState(req))));
ticketCart.post('/cart/items',safe(async(req,res)=>{const types=await ticketTypes();const selected=selectTickets(req.body,types);const quantities=Object.fromEntries(selected.selected.map(t=>[t.id,t.quantity]));await mutate(req,items=>[...items,{id:randomUUID(),date:selected.date,slot:selected.slot,quantities}]);res.status(201).json(await cartState(req));}));
ticketCart.put('/cart/items/:id',safe(async(req,res)=>{const types=await ticketTypes();await mutate(req,items=>{const group=items.find(i=>i.id===req.params.id);if(!group)fail('Visit not found.',404);const updated=selectTickets({...group,quantities:req.body?.quantities},types);return items.map(i=>i.id===group.id?{...group,quantities:Object.fromEntries(updated.selected.map(t=>[t.id,t.quantity]))}:i);});res.json(await cartState(req));}));
ticketCart.delete('/cart/items/:id',safe(async(req,res)=>{await mutate(req,items=>items.filter(i=>i.id!==req.params.id));res.json(await cartState(req));}));
ticketCart.post('/cart/restore',safe(async(req,res)=>{
 if(req.session.userId) return res.json(await cartState(req));
 const groups=req.body?.items;if(!Array.isArray(groups)||groups.length>20)fail('Invalid cart.');
 if(!(await readCart(req)).length){const types=await ticketTypes();const seen=new Set();for(const g of groups){if(!uuid(g?.id)||seen.has(g.id))fail('Invalid cart.');seen.add(g.id);selectTickets(g,types);}req.session.ticketCart=bounded(groups.map(g=>({id:g.id,date:g.date,slot:g.slot,quantities:g.quantities})));}
 res.json(await cartState(req));
}));
