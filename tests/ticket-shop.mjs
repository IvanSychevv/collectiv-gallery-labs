import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {pool} from '../server/db.js';
const base=process.env.TEST_URL||'http://127.0.0.1:3000',tag='shop-test-'+Date.now(),password=randomUUID(),mails=[tag+'@example.invalid',tag+'-other@example.invalid',tag+'-admin@example.invalid'];let cookie,adminCookie;const sessions=new Set();
async function call(path,method='GET',body,token=cookie){const r=await fetch(base+path,{method,headers:{...(token?{Cookie:token}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});const c=r.headers.get('set-cookie')?.split(';')[0];if(c){if(token===cookie)cookie=c;const v=decodeURIComponent(c.split('=')[1]);if(v.startsWith('s:'))sessions.add(v.slice(2).split('.')[0]);}return {status:r.status,body:await r.json(),cookie:c};}
const visit={date:'2099-12-15',slot:'11:00-13:00',quantities:{general:2,child:1}};
try{
 for(let i=0;i<mails.length;i++)await pool.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4)',['Shop Test',mails[i],await bcrypt.hash(password,10),i===2?'admin':'user']);
 const config=(await call('/api/tickets')).body;const general=config.types.find(t=>t.id==='general'),child=config.types.find(t=>t.id==='child');assert.ok(general.product_id);assert.equal((await call('/api/search?q=standard')).body.results[0].alias,'general');
 assert.equal((await call('/api/products/general/view','POST',{})).status,200);assert.equal((await call('/api/ticket-history')).body.viewed[0].id,'general');
 let cart=await call('/api/cart/items','POST',visit);assert.equal(cart.status,201);assert.equal(cart.body.count,3);assert.equal(Number(cart.body.total),2*Number(general.price)+Number(child.price));
 assert.equal((await call('/api/cart/checkout','POST',{request_key:randomUUID()})).status,401);
 assert.equal((await call('/api/login','POST',{email:mails[0],password})).status,200);cart=await call('/api/cart');assert.equal(cart.body.count,3);assert.notEqual(cart.body.owner,'guest');
 const group=cart.body.items[0];assert.equal((await call('/api/cart/items/'+group.id,'PUT',{quantities:{child:2}})).status,400);
 assert.equal((await call('/api/cart/items/'+group.id,'PUT',{quantities:{general:1,child:2}})).status,200);
 const userCookie=cookie;const other=await call('/api/login','POST',{email:mails[1],password},null);assert.equal((await call('/api/cart','GET',undefined,other.cookie)).body.count,0);cookie=userCookie;
 await call('/api/logout','POST',{});cookie=undefined;assert.equal((await call('/api/cart')).body.count,0);await call('/api/login','POST',{email:mails[0],password});assert.equal((await call('/api/cart')).body.count,3);
 const key=randomUUID(),results=await Promise.all([call('/api/cart/checkout','POST',{request_key:key}),call('/api/cart/checkout','POST',{request_key:key})]);assert.deepEqual(results.map(r=>r.status).sort(),[200,201]);assert.equal(results[0].body.order.id,results[1].body.order.id);assert.equal((await call('/api/cart')).body.count,0);
 assert.equal((await call('/api/orders')).body.orders[0].items.length,3);
 const admin=await call('/api/login','POST',{email:mails[2],password},null);adminCookie=admin.cookie;
 const custom={name:'Special '+tag,alias:tag,price:'12.50',available:true,audience:'adult',image:'images/about-visit.jpg',short_description:'Special admission',description:'A two-hour gallery admission'};
 assert.equal((await call('/api/admin/tickets','POST',custom,null)).status,401);assert.equal((await call('/api/admin/tickets','POST',custom,cookie)).status,403);
 let created=await call('/api/admin/products','POST',custom,adminCookie);assert.equal(created.status,201);assert.equal((await call('/api/admin/tickets','POST',custom,adminCookie)).status,409);assert.equal((await call('/api/search?q='+tag)).body.results[0].alias,tag);
 const sorted=(await call('/api/admin/tickets?sort=price_asc','GET',undefined,adminCookie)).body.types;assert.ok(sorted.every((t,i)=>i===0||Number(sorted[i-1].price)<=Number(t.price)));
 const added=await call('/api/cart/items','POST',{...visit,quantities:{[tag]:2}});assert.equal(added.body.total,'25.00');
 assert.equal((await call('/api/admin/tickets/'+tag,'PUT',{price:'15.50'},adminCookie)).status,200);
 assert.equal((await call('/api/cart/checkout','POST',{request_key:randomUUID(),expected_total:'25.00'})).status,409);assert.equal((await call('/api/cart')).body.count,2);
 assert.equal((await call('/api/admin/tickets/'+tag,'PUT',{available:false},adminCookie)).status,200);assert.equal((await call('/api/cart')).body.canCheckout,false);assert.equal((await call('/api/cart/checkout','POST',{request_key:randomUUID()})).status,400);
 assert.equal((await call('/api/admin/tickets/'+tag,'PUT',{available:true},adminCookie)).status,200);
 const purchased=await call('/api/cart/checkout','POST',{request_key:randomUUID(),expected_total:'31.00'});assert.equal(purchased.status,201);assert.equal(purchased.body.order.total,'31.00');
 assert.equal((await call('/api/admin/tickets/'+tag,'DELETE',{},adminCookie)).status,200);const preserved=(await call('/api/orders')).body.orders.find(o=>o.id===purchased.body.order.id);assert.equal(preserved.total,'31.00');assert.equal(preserved.items.length,2);assert.equal((await pool.query('SELECT id FROM product_images WHERE product_id=$1',[created.body.ticket.product_id||'0'])).rowCount,0);
 const beforeRestore=cookie;await call('/api/logout','POST',{});cookie=undefined;const savedGroup={id:randomUUID(),...visit};assert.equal((await call('/api/cart/restore','POST',{items:[savedGroup]})).body.count,3);assert.equal((await call('/api/cart/restore','POST',{items:[]})).body.count,3);
 console.log('PASS: ticket products/search, viewed tickets, guest/login merge, persistent private cart, quantities/accompaniment, concurrent idempotent checkout, ticket CRUD/sorting, changed/unavailable prices, preserved orders and guest restore.');
}finally{
 await pool.query('DELETE FROM products WHERE alias=$1',[tag]);await pool.query("DELETE FROM http_sessions WHERE sid=ANY($1::text[]) OR sess::jsonb->>'userId' IN (SELECT id::text FROM users WHERE email=ANY($2::text[]))",[[...sessions],mails]);await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[mails]);await pool.end();
}
