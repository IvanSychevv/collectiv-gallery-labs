import {Router} from 'express';
import {ticketTypes} from './ticket-types.js';
export const sessionHistory=Router();
export const saveSession=req=>new Promise((resolve,reject)=>req.session.save(error=>error?reject(error):resolve()));
export function rememberSearch(req,query){req.session.searchHistory=[query,...(req.session.searchHistory||[]).filter(q=>q.toLowerCase()!==query.toLowerCase())].slice(0,10);}
sessionHistory.get('/session-history',async(req,res)=>{res.set('Cache-Control','no-store');const types=await ticketTypes();res.json({searches:req.session.searchHistory||[],viewed:(req.session.ticketViewed||[]).map(id=>types.find(t=>t.id===id)).filter(Boolean)});});
