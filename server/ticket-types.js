import {pool} from './db.js';
export async function ticketTypes(db=pool,all=false){return (await db.query(`SELECT alias AS id,id AS product_id,name,price::text,short_description,description,image,available,audience FROM products ${all?'':'WHERE available=true'} ORDER BY CASE alias WHEN 'general' THEN 1 WHEN 'concession' THEN 2 WHEN 'child' THEN 3 ELSE 4 END,id`)).rows;}
