import assert from 'node:assert/strict';
import bcrypt from 'bcryptjs';
import { pool } from '../server/db.js';
const base=process.env.TEST_URL || 'http://127.0.0.1:3000';
const marker=`account-test-${Date.now()}`;
const email=`${marker}@example.invalid`, otherEmail=`${marker}-other@example.invalid`, newEmail=`${marker}-updated@example.invalid`;
const password='Test-only-42!', newPassword='Changed-only-43!';
let cookie;
async function call(path,method='GET',data,token=cookie) {
 return fetch(base+path,{method,redirect:'manual',headers:{...(data?{'Content-Type':'application/json'}:{}),...(token?{Cookie:token}:{})},...(data?{body:JSON.stringify(data)}:{})});
}
try {
 const page=await call('/account.html');assert.equal(page.status,200);const guestHtml=await page.text();assert.ok(guestHtml.includes('data-auth="login"'));assert.ok(!guestHtml.includes('id="profile-form"'));
 for(const [path,method] of [['/api/profile','PUT'],['/api/password','PUT'],['/api/actions','GET']]) assert.equal((await call(path,method,method==='PUT'?{}:undefined)).status,401);
 for(const mail of [email,otherEmail]) assert.equal((await call('/api/register','POST',{username:'Account Test',email:mail,password,password_confirm:password,terms:true})).status,201);
 let login=await call('/api/login','POST',{email,password}); assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/account.html')).status,200);
 assert.equal((await call('/views/account.html')).status,404);
 assert.equal((await call('/api/profile','PUT',{name:' ',email})).status,400);
 assert.equal((await call('/api/profile','PUT',{name:'Updated Test',email:otherEmail})).status,409);
 let saved=await call('/api/profile','PUT',{name:'Updated Test',email:newEmail,role:'admin'});assert.equal(saved.status,200);assert.equal((await saved.json()).user.role,'user');
 assert.equal((await (await call('/api/profile')).json()).user.email,newEmail);
 assert.equal((await call('/api/password','PUT',{current_password:'wrong',password:newPassword,password_confirm:newPassword})).status,400);
 assert.equal((await call('/api/password','PUT',{current_password:password,password:newPassword,password_confirm:'different'})).status,400);
 assert.equal((await call('/api/password','PUT',{current_password:password,password:newPassword,password_confirm:newPassword})).status,200);
 const {rows:[user]}=await pool.query('SELECT id,password_hash FROM users WHERE email=$1',[newEmail]);assert.equal(await bcrypt.compare(newPassword,user.password_hash),true);
 assert.equal((await call('/api/login','POST',{email:newEmail,password})).status,401);
 const message=await call('/api/feedback','POST',{subject:'other',message:'Private test message for account',privacy:true,rating:4});assert.equal(message.status,201);const reviewId=(await message.json()).feedback.id;
 const history=(await (await call('/api/actions')).json()).actions;for(const action of ['login','profile_updated','password_changed','feedback_sent']) assert.ok(history.some(item=>item.action===action),action);
 const otherLogin=await call('/api/login','POST',{email:otherEmail,password},null);const otherCookie=otherLogin.headers.get('set-cookie').split(';')[0];
 assert.equal((await (await call('/api/feedback','GET',undefined,otherCookie)).json()).feedback.length,0);
 const otherActions=(await (await call('/api/actions?user_id='+user.id,'GET',undefined,otherCookie)).json()).actions;assert.ok(otherActions.every(item=>item.action==='login'));
 assert.equal((await call('/api/feedback/'+reviewId,'DELETE',{},null)).status,401);
 assert.equal((await call('/api/feedback/'+reviewId,'DELETE',{},otherCookie)).status,404);
 assert.equal((await pool.query('SELECT id FROM feedback WHERE id=$1',[reviewId])).rowCount,1);
 assert.equal((await call('/api/feedback/bad','DELETE',{})).status,400);
 assert.equal((await call('/api/feedback/'+reviewId,'DELETE',{})).status,200);
 assert.equal((await pool.query('SELECT id FROM feedback WHERE id=$1',[reviewId])).rowCount,0);
 assert.equal((await call('/api/feedback/'+reviewId,'DELETE',{})).status,404);
 assert.equal((await (await call('/api/feedback')).json()).feedback.length,0);
 assert.equal((await call('/api/logout','POST',{})).status,200);
 const oldCookie=cookie;cookie=undefined;
 login=await call('/api/login','POST',{email:newEmail,password:newPassword});assert.equal(login.status,200);cookie=login.headers.get('set-cookie').split(';')[0];
 assert.equal((await call('/api/profile','GET',undefined,oldCookie)).status,401);
 assert.ok((await (await call('/api/actions')).json()).actions.some(item=>item.action==='logout'));
 console.log('PASS: protected page/API, profile validation, email conflict, role protection, password verification/change, login with new password, private feedback/actions, logout.');
} finally {
 const mails=[email,newEmail,otherEmail];
 await pool.query("DELETE FROM http_sessions WHERE sess::jsonb->>'userId' IN (SELECT id::text FROM users WHERE email=ANY($1::text[]))",[mails]);
 await pool.query('DELETE FROM users WHERE email=ANY($1::text[])',[mails]);await pool.end();
}
