'use strict';
(()=>{
const money=v=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(v));
let state={items:[],count:0,total:'0.00',owner:'guest',canCheckout:false},busy=false,chain=Promise.resolve(),checkoutKey,checkoutSignature;
const trigger=document.createElement('button');trigger.type='button';trigger.className='ticket-cart-trigger';trigger.hidden=true;trigger.textContent='Cart · 0';trigger.setAttribute('aria-haspopup','dialog');trigger.setAttribute('aria-controls','ticket-cart-dialog');
const dialog=document.createElement('dialog');dialog.id='ticket-cart-dialog';dialog.className='ticket-cart-dialog';dialog.setAttribute('aria-labelledby','ticket-cart-title');
const header=document.createElement('div');header.className='ticket-cart-header';const heading=document.createElement('h2');heading.id='ticket-cart-title';heading.textContent='Your tickets';const close=document.createElement('button');close.type='button';close.textContent='×';close.className='ticket-cart-close';close.setAttribute('aria-label','Close cart');header.append(heading,close);
const list=document.createElement('div'),total=document.createElement('p'),status=document.createElement('p');total.className='ticket-cart-total';status.setAttribute('role','status');
const checkout=document.createElement('button');checkout.type='button';checkout.className='button button_primary';checkout.textContent='Buy tickets';
const login=document.createElement('a');login.href='/account.html#login';login.className='text-link';login.textContent='Sign in to buy your tickets ↗';
const orderLink=document.createElement('a');orderLink.className='text-link';orderLink.hidden=true;orderLink.textContent='View your tickets ↗';
dialog.append(header,list,total,status,login,checkout,orderLink);document.body.append(trigger,dialog);
async function request(path,method='GET',body){const response=await fetch('/api'+path,{method,credentials:'same-origin',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});const result=await response.json();if(!response.ok)throw new Error(result.error||'Could not update your cart.');return result;}
function adopt(data){state=data;try{const items=state.items.map(({id,date,slot,quantities})=>({id,date,slot,quantities}));localStorage.setItem('collectiv.ticket-cart.'+state.owner,JSON.stringify(items));if(state.owner!=='guest')localStorage.removeItem('collectiv.ticket-cart.guest');}catch{}render();}
function queue(action){const task=chain.then(async()=>{busy=true;render();try{return await action();}finally{busy=false;render();}});chain=task.catch(()=>{});return task;}
function actionButton(text,label,action){const b=document.createElement('button');b.type='button';b.className='ticket-cart-action';b.textContent=text;b.setAttribute('aria-label',label);b.disabled=busy;b.addEventListener('click',()=>queue(async()=>{status.textContent='';orderLink.hidden=true;adopt(await action());}).catch(e=>status.textContent=e.message));return b;}
function render(){
trigger.hidden=state.count===0;trigger.textContent='Cart · '+state.count;trigger.setAttribute('aria-label','Open cart, '+state.count+' tickets');list.replaceChildren();
if(!state.items.length){const p=document.createElement('p');p.textContent='Your cart is empty.';list.append(p);}
for(const visit of state.items){const card=document.createElement('section');card.className='ticket-cart-visit';const title=document.createElement('h3');title.textContent=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric',timeZone:'UTC'}).format(new Date(visit.date+'T00:00:00Z'))+' · '+visit.slot.replace('-','–');card.append(title);
 for(const ticket of visit.tickets){const row=document.createElement('div');row.className='ticket-cart-line';const name=document.createElement('span');name.textContent=ticket.name+' · '+money(ticket.price)+' each';const controls=document.createElement('div');controls.className='ticket-cart-controls';const count=document.createElement('span');count.textContent=ticket.quantity;
 const change=delta=>{const quantities={...visit.quantities,[ticket.id]:ticket.quantity+delta};if(!Object.values(quantities).some(n=>n>0))return request('/cart/items/'+visit.id,'DELETE',{});return request('/cart/items/'+visit.id,'PUT',{quantities});};controls.append(actionButton('−','Remove one '+ticket.name,()=>change(-1)),count,actionButton('+','Add one '+ticket.name,()=>change(1)));row.append(name,controls);card.append(row);}
 if(visit.error){const error=document.createElement('p');error.className='ticket-cart-error';error.textContent=visit.error;card.append(error);}
 card.append(actionButton('Remove visit','Remove tickets for '+visit.date,()=>request('/cart/items/'+visit.id,'DELETE',{})));list.append(card);
}
total.textContent='Total: '+money(state.total);login.hidden=state.owner!=='guest'||!state.items.length;checkout.hidden=state.owner==='guest';checkout.disabled=busy||!state.canCheckout;checkout.textContent='Buy tickets · '+money(state.total);
}
async function refresh(){adopt(await request('/cart'));}
trigger.addEventListener('click',()=>{dialog.showModal();document.body.classList.add('ticket-cart-open');close.focus();queue(refresh).catch(e=>status.textContent=e.message);});
close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{document.body.classList.remove('ticket-cart-open');trigger.focus({preventScroll:true});});dialog.addEventListener('click',e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();});
checkout.addEventListener('click',()=>queue(async()=>{const signature=JSON.stringify(state.items.map(({id,date,slot,quantities})=>({id,date,slot,quantities})));if(signature!==checkoutSignature||!checkoutKey){checkoutSignature=signature;checkoutKey=crypto.randomUUID();}status.textContent='Processing…';try{const result=await request('/cart/checkout','POST',{request_key:checkoutKey,expected_total:state.total});await refresh();status.textContent=result.message;orderLink.href='/account.html#order-'+result.order.id;orderLink.hidden=false;window.dispatchEvent(new Event('gallery-order-placed'));}catch(e){await refresh();throw e;}}).catch(e=>status.textContent=e.message));
window.galleryCart={add:selection=>queue(async()=>{adopt(await request('/cart/items','POST',selection));orderLink.hidden=true;status.textContent='';}),refresh:()=>queue(refresh)};
window.addEventListener('gallery-auth-change',()=>queue(refresh).catch(()=>{}));
queue(async()=>{let data=await request('/cart');if(data.owner==='guest'&&!data.items.length){try{const items=JSON.parse(localStorage.getItem('collectiv.ticket-cart.guest')||'[]');if(Array.isArray(items)&&items.length)data=await request('/cart/restore','POST',{items});}catch{localStorage.removeItem('collectiv.ticket-cart.guest');}}adopt(data);}).catch(e=>status.textContent=e.message);render();
})();
