import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import {pool} from '../server/db.js';
const base=process.env.TEST_URL||'http://127.0.0.1:3000';const tag=`admin-test-${Date.now()}`;const adminEmail=tag+'@example.invalid',userEmail=tag+'-user@example.invalid';const password='Admin-test-only-43!';let adminCookie,userCookie,productId,artistId;
async function call(path,method='GET',body,cookie=adminCookie){const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});return {status:response.status,body:await response.json(),cookie:response.headers.get('set-cookie')?.split(';')[0]};}
try{
 const {rows:[admin]}=await pool.query('INSERT INTO users(name,email,password_hash,role) VALUES($1,$2,$3,$4) RETURNING id',['Test Admin',adminEmail,await bcrypt.hash(password,12),'admin']);
 assert.equal((await call('/admin/users','GET',undefined,null)).status,404); // only /api routes are exposed
 assert.equal((await call('/api/admin/users','GET',undefined,null)).status,401);
 assert.equal((await call('/api/register','POST',{username:'Test User',email:userEmail,password,password_confirm:password,terms:true,role:'admin'},null)).status,201);
 userCookie=(await call('/api/login','POST',{email:userEmail,password},null)).cookie;
 const user=(await call('/api/profile','GET',undefined,userCookie)).body.user;assert.equal(user.role,'user');
 for(const [path,method,data] of [['/api/admin/users','GET'],['/api/admin/artworks','POST',{}],['/api/admin/artworks/1','DELETE',{}],['/api/admin/feedback','GET']])assert.equal((await call(path,method,data,userCookie)).status,403);
 adminCookie=(await call('/api/login','POST',{email:adminEmail,password},null)).cookie;
 assert.equal((await call('/api/artworks')).status,404);
 assert.equal((await call('/api/admin/artworks')).status,404);
 const feedback=await call('/api/feedback','POST',{subject:'other',message:'Admin moderation test message',privacy:true,rating:4},userCookie);assert.equal(feedback.status,201);
 const fid=feedback.body.feedback.id;
 assert.ok((await call('/api/admin/feedback')).body.feedback.some(item=>item.id===fid));
 assert.equal((await call('/api/admin/feedback/'+fid,'PUT',{status:'invalid'})).status,400);
 assert.equal((await call('/api/admin/feedback/'+fid,'PUT',{status:'resolved'})).status,200);
 assert.equal((await call('/api/feedback','GET',undefined,userCookie)).body.feedback[0].status,'resolved');
 assert.equal((await call('/api/admin/users/'+admin.id,'PUT',{name:'Test Admin',role:'user'})).status,409);
 assert.equal((await call('/api/admin/users/'+admin.id,'DELETE',{})).status,409);
 assert.equal((await call('/api/admin/users/'+user.id,'PUT',{name:'Updated User',email:'other@example.invalid',role:'user'})).status,400);
 assert.equal((await call('/api/admin/users')).body.users.find(u=>u.id===user.id).email,userEmail);
 assert.equal((await call('/api/admin/users/'+user.id,'PUT',{name:'Updated User',role:'admin'})).status,200);
 assert.equal((await call('/api/admin/users','GET',undefined,userCookie)).status,200);
 assert.equal((await call('/api/admin/users/'+user.id,'PUT',{name:'Updated User',role:'user'})).status,200);
 assert.equal((await call('/api/admin/users','GET',undefined,userCookie)).status,403);
 assert.ok((await call('/api/admin/users')).body.users.every(item=>!Object.hasOwn(item,'password_hash')));
 assert.equal((await call('/api/admin/feedback/'+fid,'DELETE',{})).status,200);
 assert.equal((await call('/api/admin/users/'+user.id,'DELETE',{})).status,200);
 assert.equal((await call('/api/profile','GET',undefined,userCookie)).status,401);
 console.log('PASS: admin-only API, removed artwork API, users/roles/session revocation, current-admin protection, feedback moderation/deletion and no hash exposure.');
}finally{
 await pool.query("DELETE FROM http_sessions WHERE sess::jsonb->>'userId' IN (SELECT id::text FROM users WHERE email=ANY($1::text[]))",[[adminEmail,userEmail]]);
 await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[[adminEmail,userEmail]]);
 await pool.end();
}
