import {Router} from 'express';
import {readdir} from 'node:fs/promises';
import {pool} from './db.js';
import {requireAuth} from './require-auth.js';
export async function requireAdmin(req,res,next){
  await requireAuth(req,res,()=>{
    if(req.currentUser.role!=='admin')return res.status(403).json({error:'Administrator access required.'});
    next();
  });
}
export const admin=Router();
admin.use('/admin',requireAdmin);
const images=async()=> (await readdir(new URL('../public/images/',import.meta.url))).filter(x=>/\.(jpg|jpeg|png|webp|svg)$/i.test(x)).map(x=>'images/'+x);
admin.get('/admin/lookups',async(_req,res)=>res.json({categories:(await pool.query('SELECT id,name FROM categories ORDER BY name')).rows,images:await images()}));
async function transaction(res,work){
  const client=await pool.connect();
  try{await client.query('BEGIN');const result=await work(client);await client.query('COMMIT');res.status(result.status||200).json(result.body);}
  catch(error){await client.query('ROLLBACK');if(error.status)return res.status(error.status).json({error:error.message});if(['23505','23503'].includes(error.code))return res.status(409).json({error:'This email or alias is already used, or linked data is no longer available.'});throw error;}
  finally{client.release();}
}
function fail(status,message){throw Object.assign(new Error(message),{status});}
const idOK=id=>typeof id==='string'&&/^[1-9]\d{0,18}$/.test(id);
admin.get('/admin/users',async(_req,res)=>res.json({users:(await pool.query('SELECT id,name,email,role,created_at,last_login FROM users ORDER BY id')).rows}));
async function changeUser(req,res,deleting){
  if(!idOK(req.params.id))return res.status(400).json({error:'Invalid user ID.'});
  const b=req.body||{};
  if(!deleting&&(typeof b.name!=='string'||b.name.trim().length<3||b.name.trim().length>50||Object.hasOwn(b,'email')||!['user','admin'].includes(b.role)))return res.status(400).json({error:'Check name and role. Email cannot be changed here.'});
  await transaction(res,async client=>{
    await client.query('SELECT pg_advisory_xact_lock(710611)');
    const {rows:[user]}=await client.query('SELECT id,role FROM users WHERE id=$1 FOR UPDATE',[req.params.id]);if(!user)fail(404,'User not found.');
    if(user.id===req.currentUser.id&&(deleting||b.role!=='admin'))fail(409,'You cannot delete or demote your current administrator account.');
    if(user.role==='admin'&&(deleting||b.role!=='admin')){
      const {rows:[count]}=await client.query("SELECT count(*)::int AS count FROM users WHERE role='admin'");if(count.count<=1)fail(409,'The last administrator cannot be removed.');
    }
    if(deleting){
      await client.query("DELETE FROM http_sessions WHERE sess::jsonb->>'userId'=$1",[user.id]);
      await client.query('DELETE FROM users WHERE id=$1',[user.id]);
    }else await client.query('UPDATE users SET name=$1,role=$2 WHERE id=$3',[b.name.trim(),b.role,user.id]);
    return {body:{message:deleting?'User deleted.':'User saved.'}};
  });
}
admin.put('/admin/users/:id',async(req,res)=>changeUser(req,res,false));
admin.delete('/admin/users/:id',async(req,res)=>changeUser(req,res,true));
admin.get('/admin/feedback',async(_req,res)=>res.json({feedback:(await pool.query('SELECT f.*,u.name,u.email FROM feedback f JOIN users u ON u.id=f.user_id ORDER BY f.created_at DESC,f.id DESC')).rows}));
admin.put('/admin/feedback/:id',async(req,res)=>{
  if(!idOK(req.params.id)||!['new','in_progress','resolved'].includes(req.body?.status))return res.status(400).json({error:'Invalid feedback status or ID.'});
  const result=await pool.query('UPDATE feedback SET status=$1 WHERE id=$2',[req.body.status,req.params.id]);res.status(result.rowCount?200:404).json(result.rowCount?{message:'Status saved.'}:{error:'Message not found.'});
});
admin.delete('/admin/feedback/:id',async(req,res)=>{
  if(!idOK(req.params.id))return res.status(400).json({error:'Invalid feedback ID.'});
  const result=await pool.query('DELETE FROM feedback WHERE id=$1',[req.params.id]);res.status(result.rowCount?200:404).json(result.rowCount?{message:'Message deleted.'}:{error:'Message not found.'});
});


const ticketSorts={newest:'products.id DESC',name:'products.name,products.id',price_asc:'products.price,products.id',price_desc:'products.price DESC,products.id',available:'products.available DESC,products.name,products.id'};
async function listTickets(req,res){const sort=req.query.sort||'newest';if(!Object.hasOwn(ticketSorts,sort))return res.status(400).json({error:'Invalid sort.'});const rows=(await pool.query('SELECT alias AS id,id AS product_id,name,price::text,alias,description,short_description,image,available,audience FROM products ORDER BY '+ticketSorts[sort])).rows;res.set('Cache-Control','no-store');res.json({types:rows,products:rows});}
admin.get(['/admin/tickets','/admin/products'],listTickets);
async function writeTicket(req,res,creating){
 const current=creating?null:(await pool.query('SELECT * FROM products WHERE alias=$1',[req.params.id])).rows[0];if(!creating&&!current)return res.status(404).json({error:'Ticket not found.'});
 const b={...(current||{image:'images/about-visit.jpg',available:true,audience:'adult',short_description:'',description:''}),...req.body};
 if(typeof b.name!=='string'||!b.name.trim()||b.name.length>255||typeof b.alias!=='string'||!/^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(b.alias)||b.alias.length>100||typeof b.price!=='string'||!/^(0|[1-9]\d{0,7})(\.\d{1,2})?$/.test(b.price)||typeof b.available!=='boolean'||!['adult','child'].includes(b.audience)||typeof b.description!=='string'||b.description.length>10000||typeof b.short_description!=='string'||b.short_description.length>1000||!(await images()).includes(b.image))return res.status(400).json({error:'Check ticket name, alias, price, description, image and visitor category.'});
 await transaction(res,async db=>{
  const category=(await db.query("SELECT id FROM categories WHERE alias='admission-tickets'")).rows[0];const manufacturer=(await db.query("SELECT id FROM manufacturers WHERE name='Collectiv Gallery' ORDER BY id LIMIT 1")).rows[0];
  const values=[b.name.trim(),b.alias,b.price,b.description,b.short_description,b.image,b.available,b.audience];
  const ticket=creating?(await db.query('INSERT INTO products(name,alias,price,description,short_description,image,available,audience,category_id,manufacturer_id) VALUES($1,$2,$3,$4,$5,$6,$7,$8,$9,$10) RETURNING *,id AS product_id,alias AS id,price::text',[...values,category.id,manufacturer.id])).rows[0]:(await db.query('UPDATE products SET name=$1,alias=$2,price=$3,description=$4,short_description=$5,image=$6,available=$7,audience=$8 WHERE id=$9 RETURNING *,id AS product_id,alias AS id,price::text',[...values,current.id])).rows[0];
  const productId=creating?(await db.query('SELECT id FROM products WHERE alias=$1',[b.alias])).rows[0].id:current.id;
  await db.query("INSERT INTO product_properties(product_id,property_name,property_value) VALUES($1,'visit_duration','120 minutes') ON CONFLICT(product_id,property_name) DO NOTHING",[productId]);
  await db.query('DELETE FROM product_images WHERE product_id=$1',[productId]);await db.query('INSERT INTO product_images(product_id,image,title) VALUES($1,$2,$3)',[productId,b.image,b.name]);
  return {status:creating?201:200,body:{ticket,message:'Ticket saved.'}};
 });
}
admin.post(['/admin/tickets','/admin/products'],(req,res)=>writeTicket(req,res,true));
admin.put(['/admin/tickets/:id','/admin/products/:id'],(req,res)=>writeTicket(req,res,false));
admin.delete(['/admin/tickets/:id','/admin/products/:id'],async(req,res)=>{const result=await pool.query('DELETE FROM products WHERE alias=$1',[req.params.id]);res.status(result.rowCount?200:404).json(result.rowCount?{message:'Ticket deleted. Existing orders are preserved.'}:{error:'Ticket not found.'});});
