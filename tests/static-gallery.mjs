import assert from 'node:assert/strict';
import {readFile,access,readdir} from 'node:fs/promises';
import {pool} from '../server/db.js';
const base=process.env.TEST_URL||'http://127.0.0.1:3000';
const escape=value=>String(value??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;').replaceAll("'",'&#x27;');
try{
 const works=JSON.parse(await readFile(new URL('../public/data/artworks.json',import.meta.url),'utf8')),artists=JSON.parse(await readFile(new URL('../public/data/artists.json',import.meta.url),'utf8'));
 const response=await fetch(base+'/exhibitions.html'),html=await response.text();assert.equal(response.status,200);assert.equal((html.match(/class="catalog-card" id=/g)||[]).length,works.length);
 for(const w of works){assert.ok(html.includes('id="work-'+escape(w.alias)+'"'));assert.ok(html.includes(escape(w.name)));assert.ok(html.includes(escape(w.artist)));assert.ok(html.includes('$'+Number(w.price).toLocaleString('en-US',{minimumFractionDigits:2,maximumFractionDigits:2})));await access(new URL('../public/'+w.image,import.meta.url));}
 const artistHtml=await(await fetch(base+'/artists.html')).text();assert.equal((artistHtml.match(/class="artist-card" id=/g)||[]).length,artists.length);for(const a of artists)assert.ok(artistHtml.includes('id="artist-'+a.alias+'"')&&artistHtml.includes(escape(a.name)));
 assert.deepEqual(await(await fetch(base+'/data/artworks.json')).json(),works);
 for(const path of ['/api/artworks','/api/artworks/fractured-light/view','/api/artists/search?q=test']){const r=await fetch(base+path,path.endsWith('/view')?{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'}:{});assert.equal(r.status,404);}
 for(const file of (await readdir(new URL('../public/',import.meta.url))).filter(f=>f.endsWith('.html'))){const page=await readFile(new URL('../public/'+file,import.meta.url),'utf8');assert.ok(!/js\/(?:catalog|artwork-history|artists-search)\.js/.test(page));for(const m of page.matchAll(/<script[^>]+src="([^"?]+)(?:\?[^" ]*)?"/g)){if(!m[1].startsWith('http'))await access(new URL('../public/'+m[1],import.meta.url));}}
 const removed=(await pool.query("SELECT table_name FROM information_schema.tables WHERE table_schema='public' AND table_name=ANY($1::text[])",[['artists','artworks','artwork_images','artwork_properties']])).rows;assert.equal(removed.length,0);assert.deepEqual((await pool.query('SELECT name FROM manufacturers ORDER BY id')).rows,[{name:'Collectiv Gallery'}]);
 console.log(`PASS: ${works.length} static artwork cards, ${artists.length} artist cards, preserved titles/prices/images, local preview data, no removed API/scripts and clean database.`);
}finally{await pool.end();}
