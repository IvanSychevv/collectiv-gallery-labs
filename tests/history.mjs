import assert from 'node:assert/strict';
import {pool} from '../server/db.js';
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
let aliases=[];let cookie;const ids=new Set();const email=`history-test-${Date.now()}@example.invalid`;
async function call(path,method='GET',body){
 const response=await fetch(base+path,{method,headers:{...(cookie?{Cookie:cookie}:{}),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{})});
 const set=response.headers.get('set-cookie');if(set){cookie=set.split(';')[0];const value=decodeURIComponent(cookie.split('=')[1]);if(value.startsWith('s:'))ids.add(value.slice(2).split('.')[0]);}
 return {status:response.status,body:await response.json()};
}
try{
 assert.deepEqual((await call('/api/session-history')).body,{searches:[],viewed:[]});
 for(let i=0;i<12;i++)assert.equal((await call('/api/search?q=query'+i)).status,200);
 let history=(await call('/api/session-history')).body;
 assert.equal(history.searches.length,10);assert.equal(history.searches[0],'query11');
 await call('/api/search?q=QUERY3');history=(await call('/api/session-history')).body;
 assert.equal(history.searches[0],'QUERY3');assert.equal(history.searches.filter(x=>x.toLowerCase()==='query3').length,1);
 aliases=Array.from({length:6},(_,i)=>'history-view-'+Date.now()+'-'+i);for(const alias of aliases)await pool.query("INSERT INTO products(name,alias,price) VALUES($1,$1,1)",[alias]);
 for(const alias of aliases)assert.equal((await call('/api/products/'+alias+'/view','POST',{})).status,200);
 history=(await call('/api/session-history')).body;assert.equal(history.viewed.length,5);assert.equal(history.viewed[0].id,aliases[5]);
 await call('/api/products/'+aliases[4]+'/view','POST',{});history=(await call('/api/session-history')).body;assert.equal(history.viewed[0].id,aliases[4]);assert.equal(history.viewed.length,5);
 assert.equal((await call('/api/products/missing/view','POST',{})).status,404);
 assert.deepEqual((await call('/api/session-history')).body,history);
 const stored=(await pool.query("SELECT sess FROM http_sessions WHERE sid=$1",[[...ids].at(-1)])).rows[0].sess;
 assert.equal(stored.searchHistory.length,10);assert.equal(stored.ticketViewed.length,5);
 const password='History-test-only-43!';assert.equal((await call('/api/register','POST',{username:'History Test',email,password,password_confirm:password,terms:true})).status,201);
 assert.equal((await call('/api/login','POST',{email,password})).status,200);
 assert.deepEqual((await call('/api/session-history')).body,history);
 await call('/api/logout','POST',{});cookie=undefined;
 assert.deepEqual((await call('/api/session-history')).body,{searches:[],viewed:[]});
 console.log('PASS: session histories, limits, repeat ordering, missing ticket, database session storage, guest-to-login preservation and logout isolation.');
}finally{
 await pool.query('DELETE FROM products WHERE alias=ANY($1::text[])',[aliases]);
 await pool.query("DELETE FROM http_sessions WHERE sid=ANY($1::text[]) OR sess::jsonb->>'userId' IN (SELECT id::text FROM users WHERE email=$2)",[[...ids],email]);
 await pool.query('DELETE FROM users WHERE email=$1',[email]);await pool.end();
}
