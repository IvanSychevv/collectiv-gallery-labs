'use strict';
(() => {
const form=document.getElementById('ticket-form'),date=form.elements.namedItem('date'),slot=form.elements.namedItem('slot'),submit=form.querySelector('[type="submit"]'),status=form.querySelector('.form__status'),link=document.getElementById('ticket-order-link');
const days=document.getElementById('ticket-days'),times=document.getElementById('ticket-times'),prev=document.getElementById('ticket-prev'),next=document.getElementById('ticket-next'),summary=document.getElementById('ticket-selection');
const quantityPanel=document.getElementById('ticket-quantities');
const quantities=()=>Object.fromEntries(config.types.map(t=>[t.id,Number(form.elements.namedItem('quantity_'+t.id).value)]));
const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value));
function slotsFor(value){if(!value)return [];const day=fromISO(value).getUTCDay();return day===1?[]:day===0||day===6?config.slots:config.weekdaySlots;}
let config,user,requestKey,signature,month,busy=false;
const iso=d=>d.toISOString().slice(0,10);
const fromISO=value=>new Date(value+'T00:00:00Z');
const fullDate=value=>new Intl.DateTimeFormat('en-GB',{weekday:'long',day:'numeric',month:'long',year:'numeric',timeZone:'UTC'}).format(fromISO(value));
function availableDay(value){return value>=config.today&&slotsFor(value).length>0&&(value!==config.today||slotsFor(value).some(s=>s.slice(0,5)>=config.time));}
function clearStatus(){status.textContent='';link.hidden=true;}
function update(){
 const counts=quantities(),count=Object.values(counts).reduce((a,b)=>a+b,0);
 const valid=Object.values(counts).every(n=>Number.isInteger(n)&&n>=0&&n<=100)&&count>=1&&count<=100;
 const childrenOnly=config.types.some(t=>t.audience==='child'&&counts[t.id]>0)&&!config.types.some(t=>t.audience==='adult'&&counts[t.id]>0);
 quantityPanel.querySelectorAll('input,button').forEach(el=>el.disabled=busy);
 quantityPanel.querySelectorAll('[data-step]').forEach(button=>{const input=form.elements.namedItem(button.dataset.input);button.disabled=busy||(Number(button.dataset.step)<0?Number(input.value)<=0:Number(input.value)>=100);});
 submit.disabled=busy||!date.value||!slot.value||!valid||childrenOnly;
 const total=config.types.reduce((sum,t)=>sum+Math.round(Number(t.price)*100)*counts[t.id],0)/100;
 document.getElementById('ticket-price').textContent=valid?`${count} ticket${count===1?'':'s'} · Total: ${money(total)}`:'Choose 1–100 tickets';
 document.getElementById('ticket-children-hint').style.color=childrenOnly?'var(--color-accent)':'';
 submit.textContent='Add to cart'+(valid?' · '+money(total):'');
 summary.textContent=date.value?`${fullDate(date.value)}${slot.value?' · '+slot.value.replace('-','–'):' · Choose a time'}`:'Select a date and time for your visit.';
}
function renderTimes(){
 times.replaceChildren();
 for(const value of slotsFor(date.value)){
  const button=document.createElement('button');button.type='button';button.textContent=value.replace('-','–');button.setAttribute('aria-pressed',String(slot.value===value));
  button.disabled=busy||!date.value||(date.value===config.today&&value.slice(0,5)<config.time);
  button.addEventListener('click',()=>{if(busy)return;slot.value=value;clearStatus();renderTimes();update();[...times.children].find(x=>x.textContent===button.textContent)?.focus({preventScroll:true});});times.append(button);
 }
}
function renderCalendar(focusDate){
 const todayMonth=config.today.slice(0,7);
 document.getElementById('ticket-month').textContent=new Intl.DateTimeFormat('en-GB',{month:'long',year:'numeric',timeZone:'UTC'}).format(month);
 prev.disabled=busy||iso(month).slice(0,7)<=todayMonth;next.disabled=busy;
 days.replaceChildren();const leading=(month.getUTCDay()+6)%7;for(let i=0;i<leading;i++){const space=document.createElement('span');days.append(space);}
 const count=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,0)).getUTCDate();
 for(let n=1;n<=count;n++){
  const value=iso(new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth(),n))),button=document.createElement('button');
  button.type='button';button.textContent=String(n);button.dataset.date=value;button.setAttribute('aria-label',fullDate(value));button.setAttribute('aria-pressed',String(date.value===value));
  if(value===config.today)button.dataset.today='';button.disabled=busy||!availableDay(value);
  button.addEventListener('click',()=>{if(busy)return;date.value=value;if(!slotsFor(value).includes(slot.value)||(value===config.today&&slot.value.slice(0,5)<config.time))slot.value='';clearStatus();renderCalendar(value);renderTimes();update();});days.append(button);
 }
 if(focusDate)[...days.children].find(x=>x.dataset.date===focusDate)?.focus({preventScroll:true});
}

prev.addEventListener('click',()=>{if(!config||busy)return;month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()-1,1));renderCalendar();});
next.addEventListener('click',()=>{if(!config||busy)return;month=new Date(Date.UTC(month.getUTCFullYear(),month.getUTCMonth()+1,1));renderCalendar();});
form.addEventListener('submit',async event=>{
 event.preventDefault();if(busy||!config)return;if(!form.reportValidity()||submit.disabled)return;if(!date.value||!slot.value){status.textContent='Choose a date and time.';return;}
 const selection=date.value+'|'+slot.value+'|'+JSON.stringify(quantities());if(!requestKey||signature!==selection){requestKey=crypto.randomUUID();signature=selection;}
 busy=true;update();renderCalendar();renderTimes();submit.setAttribute('aria-busy','true');status.textContent='Processing…';link.hidden=true;
 try{
  await window.galleryCart.add({date:date.value,slot:slot.value,quantities:quantities()});status.textContent='';

 }catch(error){status.textContent=error.message;}
 finally{busy=false;submit.removeAttribute('aria-busy');renderCalendar();renderTimes();update();}
});
(async()=>{try{
 prev.disabled=true;next.disabled=true;
 const [options,profile]=await Promise.all([fetch('/api/tickets'),fetch('/api/profile',{credentials:'same-origin'})]);
 if(!options.ok)throw new Error('Could not load visit times.');config=await options.json();
 for(const ticket of config.types){
 const row=document.createElement('div');row.className='ticket-quantity';row.id='ticket-option-'+ticket.id;
 const label=document.createElement('button');label.type='button';label.className='ticket-info';label.textContent=ticket.name;const description=document.createElement('p');description.className='ticket-details';description.hidden=true;description.textContent=ticket.description||ticket.short_description;label.setAttribute('aria-expanded','false');label.addEventListener('click',async()=>{description.hidden=!description.hidden;label.setAttribute('aria-expanded',String(!description.hidden));if(!description.hidden){try{await fetch('/api/products/'+encodeURIComponent(ticket.id)+'/view',{method:'POST',headers:{'Content-Type':'application/json'},body:'{}'});window.dispatchEvent(new Event('ticket-viewed'));}catch{}}});
 const price=document.createElement('span');price.className='ticket-quantity__price';price.textContent=Number(ticket.price)===0?'Free':money(ticket.price)+' each';label.append(price);
 const controls=document.createElement('div');controls.className='ticket-quantity__controls';
 const input=document.createElement('input');input.type='number';input.id=input.name='quantity_'+ticket.id;input.min='0';input.max='100';input.step='1';input.required=true;input.value='0';input.setAttribute('aria-label',ticket.name+' ticket quantity');
 const stepButton=(step,text)=>{const button=document.createElement('button');button.type='button';button.textContent=text;button.dataset.step=step;button.dataset.input=input.name;button.setAttribute('aria-label',(step>0?'Add ':'Remove ')+ticket.name+' ticket');button.addEventListener('click',()=>{input.value=String(Math.max(0,Math.min(100,(Number(input.value)||0)+step)));clearStatus();update();});return button;};
 input.addEventListener('input',()=>{clearStatus();update();});controls.append(stepButton(-1,'−'),input,stepButton(1,'+'));row.append(label,controls,description);quantityPanel.append(row);
 }

month=fromISO(config.today.slice(0,7)+'-01');
 if(profile.ok){user=(await profile.json()).user;document.getElementById('ticket-login').hidden=true;}
 else if(profile.status!==401)throw new Error('Could not check account. Please refresh.');
 renderCalendar();renderTimes();update();if(!config.types.length)status.textContent='No tickets are currently available.';
}catch(error){status.textContent=error.message;}})();
})();
