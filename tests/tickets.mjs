import assert from 'node:assert/strict';import {randomUUID} from 'node:crypto';import {pool} from '../server/db.js';
const base=process.env.TEST_URL||'http://127.0.0.1:3000';const email=`ticket-test-${Date.now()}@example.invalid`;const password='Ticket-test-only-43!';let cookie;
async function call(path,method='GET',body){const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const set=response.headers.get('set-cookie');if(set)cookie=set.split(';')[0];return {status:response.status,body:await response.json()};}
try{
 const config=(await call('/api/tickets')).body;assert.deepEqual(config.types.map(t=>t.id),['general','concession','child']);const prices=Object.fromEntries(config.types.map(t=>[t.id,t.price]));assert.equal(config.weekdaySlots[0],'11:00-13:00');assert.deepEqual(config.slots,['10:00-12:00','12:00-14:00','14:00-16:00','16:00-18:00','18:00-20:00']);
 assert.equal((await call('/api/tickets/orders','POST',{})).status,401);
 assert.equal((await call('/api/register','POST',{username:'Ticket Test',email,password,password_confirm:password,terms:true})).status,201);assert.equal((await call('/api/login','POST',{email,password})).status,200);
 for(const [date,slot] of [['2000-01-01','10:00-12:00'],['2099-02-31','10:00-12:00'],['2099-12-11','12:00-14:00']])assert.equal((await call('/api/tickets/orders','POST',{date,slot,type:'general',request_key:randomUUID()})).status,400);
 assert.equal((await call('/api/cart/items','POST',{alias:'fractured-light'})).status,400);
 assert.equal((await call('/api/orders','POST',{request_key:randomUUID()})).status,404);
 const key=randomUUID();const booking={date:'2099-12-12',slot:'12:00-14:00',type:'general',request_key:key,price:'0.01',user_id:'99999'};
 const results=await Promise.all([call('/api/tickets/orders','POST',booking),call('/api/tickets/orders','POST',booking)]);assert.deepEqual(results.map(x=>x.status).sort(),[200,201]);assert.equal(results[0].body.order.id,results[1].body.order.id);assert.equal(results[0].body.order.total,prices.general);
 const orders=(await call('/api/orders')).body.orders;assert.equal(orders.length,1);assert.equal(orders[0].items[0].visit_date,booking.date);assert.equal(orders[0].items[0].visit_slot,booking.slot);
 assert.equal((await call('/api/cart')).status,200);assert.equal((await call('/api/actions')).body.actions.filter(x=>x.action==='order_placed').length,1);
 for(const [date,slot] of [['2099-12-14','11:00-13:00'],['2099-12-15','10:00-12:00'],['2099-12-12','11:00-13:00']])assert.equal((await call('/api/tickets/orders','POST',{date,slot,type:'general',request_key:randomUUID()})).status,400);
 for(const [type,total] of [['concession',prices.concession]]){const booked=await call('/api/tickets/orders','POST',{date:'2099-12-15',slot:'11:00-13:00',type,request_key:randomUUID(),price:'999'});assert.equal(booked.status,201);assert.equal(booked.body.order.total,total);}
 assert.equal((await call('/api/tickets/orders','POST',{date:'2099-12-15',slot:'11:00-13:00',type:'child',request_key:randomUUID()})).status,400);
 const family={date:'2099-12-15',slot:'11:00-13:00',quantities:{general:2,concession:1,child:2},request_key:randomUUID()};
 const familyOrder=await call('/api/tickets/orders','POST',family);assert.equal(familyOrder.status,201);assert.equal(familyOrder.body.order.total,(Number(prices.general)*2+Number(prices.concession)+Number(prices.child)*2).toFixed(2));
 assert.equal((await call('/api/tickets/orders','POST',family)).body.order.id,familyOrder.body.order.id);
 const familySaved=(await call('/api/orders')).body.orders.find(o=>o.id===familyOrder.body.order.id);assert.equal(familySaved.items.length,5);assert.equal(familySaved.items.filter(i=>i.alias==='gallery-admission-child').length,2);
 for(const quantities of [{},{child:2},{general:-1},{general:1.5},{general:'2'},{general:101},{general:100,child:1},{unknown:1}])assert.equal((await call('/api/tickets/orders','POST',{...family,quantities,request_key:randomUUID()})).status,400);
 await call('/api/logout','POST',{});cookie=undefined;assert.equal((await call('/api/orders')).status,401);
 console.log('PASS: ticket price/slots, login requirement, date/time validation, duplicate protection, saved visit date/time, activity and disabled artwork checkout.');
}finally{await pool.query("DELETE FROM http_sessions WHERE sess::jsonb->>'userId' IN (SELECT id::text FROM users WHERE email=$1)",[email]);await pool.query('DELETE FROM users WHERE email=$1',[email]);await pool.end();}
