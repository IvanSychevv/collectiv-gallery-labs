import {readFile,access} from 'node:fs/promises';
const works=JSON.parse(await readFile(new URL('../public/data/artworks.json',import.meta.url),'utf8'));
const artists=JSON.parse(await readFile(new URL('../public/data/artists.json',import.meta.url),'utf8'));
const html=await readFile(new URL('../public/exhibitions.html',import.meta.url),'utf8');
for(const w of works){if(!html.includes('id="work-'+w.alias+'"'))throw new Error('Missing artwork '+w.alias);await access(new URL('../public/'+w.image,import.meta.url));}
console.log(`Static gallery verified: ${works.length} artworks, ${artists.length} artists. No database seeding is needed.`);
