import assert from 'node:assert/strict';
import {randomUUID} from 'node:crypto';
import bcrypt from 'bcryptjs';
import {pool} from '../server/db.js';
const base=process.env.TEST_URL||'http://127.0.0.1:3000',tag='price-test-'+Date.now(),email=tag+'@example.invalid',password=randomUUID();let cookie,original,changed=false;
async function call(path,method='GET',body,session=cookie){const response=await fetch(base+path,{method,headers:{...(session?{Cookie:session}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
try{
 assert.equal((await call('/api/admin/tickets','GET',undefined,null)).status,401);
 await pool.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4)',['Price Test',email,await bcrypt.hash(password,10),'user']);cookie=(await call('/api/login','POST',{email,password})).cookie;
 assert.equal((await call('/api/admin/tickets/general','PUT',{price:'25.00'})).status,403);
 await pool.query("UPDATE users SET role='admin' WHERE email=$1",[email]);
 const types=(await call('/api/admin/tickets')).body.types;original=types.find(t=>t.id==='general').price;
 for(const price of ['-1','1.234','NaN','',10])assert.equal((await call('/api/admin/tickets/general','PUT',{price})).status,400);
 const booking={date:'2099-12-15',slot:'11:00-13:00',quantities:{general:2,child:1},request_key:randomUUID()};
 const first=await call('/api/tickets/orders','POST',booking);assert.equal(first.status,201);
 const newPrice=original==='17.25'?'18.25':'17.25';assert.equal((await call('/api/admin/tickets/general','PUT',{price:newPrice})).status,200);changed=true;
 assert.equal((await call('/api/tickets')).body.types.find(t=>t.id==='general').price,newPrice);
 const next=await call('/api/tickets/orders','POST',{...booking,request_key:randomUUID()});assert.equal(next.status,201);
 const childPrice=Number(types.find(t=>t.id==='child').price);assert.equal(Number(next.body.order.total),Number(newPrice)*2+childPrice);
 assert.equal((await call('/api/orders')).body.orders.find(o=>o.id===first.body.order.id).total,first.body.order.total);
 assert.equal((await call('/api/tickets/orders','POST',booking)).body.order.id,first.body.order.id);
 console.log('PASS: admin-only ticket price editing, validation, live prices, new order totals and unchanged historical orders.');
}finally{
 if(changed)await pool.query("UPDATE products SET price=$1 WHERE alias='general'",[original]);
 await pool.query("DELETE FROM http_sessions WHERE sess::jsonb->>'userId' IN (SELECT id::text FROM users WHERE email=$1)",[email]);await pool.query('DELETE FROM users WHERE email=$1',[email]);await pool.end();
}
