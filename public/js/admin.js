'use strict';
(() => {
const status=document.getElementById('admin-status');let currentUser;
const el=(tag,text)=>{const node=document.createElement(tag);if(text!==undefined)node.textContent=text;return node;};
async function api(path,method='GET',body){
 const response=await fetch('/api'+path,{method,credentials:'same-origin',...(body?{headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{})});
 if(response.status===401){location.replace('/account.html#login');throw new Error('Please sign in.');}
 const data=await response.json();if(!response.ok)throw new Error(data.error||'Request failed.');return data;
}
function button(text,action){const b=el('button',text);b.type='button';b.className='admin-button'+(/^Delete/.test(text)?' admin-button_danger':/^Save/.test(text)?' admin-button_primary':'');b.addEventListener('click',async()=>{b.disabled=true;try{await action();}catch(error){status.textContent=error.message;}finally{b.disabled=false;}});return b;}
function rowValues(values){const tr=el('tr');for(const value of values){const td=el('td');value instanceof Node?td.append(value):td.textContent=String(value);tr.append(td);}return tr;}
const ticketEditor=document.getElementById('admin-ticket-form'),editorPanel=document.getElementById('admin-ticket-editor');let ticketEdited=null;
function resetTicket(){ticketEdited=null;ticketEditor.reset();ticketEditor.querySelector('.form__status').textContent='';document.getElementById('ticket-editor-title').textContent='New ticket';editorPanel.hidden=true;}
ticketEditor.addEventListener('submit',async event=>{event.preventDefault();if(!ticketEditor.reportValidity())return;const submit=ticketEditor.querySelector('[type=submit]'),message=ticketEditor.querySelector('.form__status');submit.disabled=true;try{const fields=Object.fromEntries(new FormData(ticketEditor));fields.available=ticketEditor.elements.available.checked;await api('/admin/tickets'+(ticketEdited?'/'+ticketEdited:''),ticketEdited?'PUT':'POST',fields);resetTicket();await loadTickets();message.textContent='Ticket saved.';status.textContent='Ticket saved.';}catch(e){message.textContent=e.message;}finally{submit.disabled=false;}});
document.getElementById('ticket-editor-reset').addEventListener('click',resetTicket);
document.getElementById('admin-new-ticket').addEventListener('click',()=>{resetTicket();editorPanel.hidden=false;editorPanel.scrollIntoView({behavior:'smooth',block:'start'});ticketEditor.elements.name.focus({preventScroll:true});});
document.getElementById('admin-ticket-sort').addEventListener('change',()=>loadTickets().catch(e=>status.textContent=e.message));
async function loadTickets(){
 const {types}=await api('/admin/tickets?sort='+document.getElementById('admin-ticket-sort').value);const panel=document.getElementById('admin-ticket-prices');panel.replaceChildren();
 if(!types.length)panel.append(el('p','No tickets yet. Add your first admission ticket.'));
 for(const ticket of types){
  const ticketForm=el('form');ticketForm.className='admin-ticket-card';
  const header=el('div');header.className='admin-ticket-card__header';const title=el('h3',ticket.name),badge=el('span',ticket.available?'Available':'Paused');badge.className='admin-badge'+(ticket.available?'':' admin-badge_muted');header.append(title,badge);
  const description=el('p',ticket.short_description||(ticket.audience==='child'?'Child admission. Accompaniment required.':'Gallery admission.'));description.className='admin-ticket-card__description';
  const label=el('label','Price ($)');label.htmlFor='ticket-price-'+ticket.id;
  const input=el('input');input.type='number';input.className='form__input';input.id=label.htmlFor;input.setAttribute('aria-label',ticket.name+' price in dollars');input.value=ticket.price;input.min='0';input.max='99999999.99';input.step='any';input.required=true;
  const adjust=delta=>{const n=Number(input.value);if(Number.isFinite(n))input.value=(Math.max(0,Math.min(99999999.99,(Math.round(n*100)+delta*100)/100))).toFixed(2);};
  input.addEventListener('keydown',event=>{if(event.key==='ArrowUp'||event.key==='ArrowDown'){event.preventDefault();adjust(event.key==='ArrowUp'?1:-1);}});
  const controls=el('div');controls.className='ticket-price-controls';const minus=el('button','−'),plus=el('button','+');for(const b of [minus,plus]){b.type='button';b.className='admin-button';}minus.setAttribute('aria-label','Decrease '+ticket.name+' price by one dollar');plus.setAttribute('aria-label','Increase '+ticket.name+' price by one dollar');minus.addEventListener('click',()=>adjust(-1));plus.addEventListener('click',()=>adjust(1));controls.append(minus,input,plus);
  const save=el('button','Save price');save.type='submit';save.className='admin-button admin-button_primary';
  const message=el('p');message.className='admin-card-status';message.setAttribute('role','status');
  ticketForm.addEventListener('submit',async event=>{event.preventDefault();if(!ticketForm.reportValidity())return;save.disabled=true;message.textContent='Saving…';try{const result=await api('/admin/tickets/'+ticket.id,'PUT',{price:input.value});input.value=result.ticket.price;message.textContent='Price saved.';}catch(error){message.textContent=error.message;}finally{save.disabled=false;}});
  const actions=el('div');actions.className='admin-card-actions';actions.append(button('Edit details',()=>{ticketEdited=ticket.id;for(const key of ['name','alias','price','audience','short_description','description'])ticketEditor.elements.namedItem(key).value=ticket[key]??'';ticketEditor.elements.available.checked=ticket.available;document.getElementById('ticket-editor-title').textContent='Edit ticket';editorPanel.hidden=false;editorPanel.scrollIntoView({behavior:'smooth',block:'start'});}),button('Delete',async()=>{if(!confirm('Delete '+ticket.name+'? Existing purchases will stay in history.'))return;await api('/admin/tickets/'+ticket.id,'DELETE',{});if(ticketEdited===ticket.id)resetTicket();await loadTickets();}));
  ticketForm.append(header,description,label,controls,save,message,actions);panel.append(ticketForm);
 }
}
async function loadUsers(){
 const {users}=await api('/admin/users');const tbody=document.getElementById('admin-users');tbody.replaceChildren();
 users.forEach(user=>{
  const name=el('input');name.value=user.name;name.maxLength=50;name.setAttribute('aria-label',`Name for user ${user.id}`);
  const email=el('span',user.email);
  const role=el('select');role.setAttribute('aria-label',`Role for user ${user.id}`);for(const value of ['user','admin']){const option=el('option',value);option.value=value;role.append(option);}role.value=user.role;role.disabled=user.id===currentUser.id;
  const actions=el('div');actions.className='admin-user-actions';actions.append(button('Save',async()=>{if(role.value!==user.role&&!confirm(`Change the role of ${user.email} to ${role.value}?`))return;await api('/admin/users/'+user.id,'PUT',{name:name.value,role:role.value});status.textContent='User saved.';await loadUsers();}),button('Delete',async()=>{if(!confirm(`Permanently delete ${user.email} and their feedback, tickets and sessions?`))return;await api('/admin/users/'+user.id,'DELETE',{});status.textContent='User deleted.';await loadUsers();await loadFeedback();}));
  if(user.id===currentUser.id)actions.lastChild.disabled=true;
  tbody.append(rowValues([name,email,role,actions]));
 });
}
async function loadFeedback(){
 const {feedback}=await api('/admin/feedback');const list=document.getElementById('admin-feedback');list.replaceChildren();
 if(!feedback.length){const empty=el('p','No reviews yet.');empty.className='admin-empty';list.append(empty);}
 feedback.forEach(item=>{
  const article=el('article');article.className='admin-review';const header=el('div');header.className='admin-review__header';const author=el('h3',item.name),rating=el('span',item.rating?'★ '+item.rating+'/5':'Review');rating.className='admin-badge';header.append(author,rating);const meta=el('p',item.email+' · '+new Date(item.created_at).toLocaleString());meta.className='admin-review__meta';const text=el('p',item.message);text.className='admin-review__text';article.append(header,meta,text);
  const select=el('select');select.className='form__input';select.setAttribute('aria-label',`Status of message ${item.id}`);for(const value of ['new','in_progress','resolved']){const option=el('option',value.replace('_',' '));option.value=value;select.append(option);}select.value=item.status;
  const actions=el('div');actions.className='admin-review__actions';actions.append(select,button('Save status',async()=>{await api('/admin/feedback/'+item.id,'PUT',{status:select.value});status.textContent='Message status saved.';}),button('Delete',async()=>{if(!confirm('Permanently delete this message?'))return;await api('/admin/feedback/'+item.id,'DELETE',{});await loadFeedback();status.textContent='Message deleted.';}));article.append(actions);list.append(article);
 });
}
(async()=>{try{
 currentUser=(await api('/profile')).user;if(currentUser.role!=='admin')throw new Error('Administrator access required.');
 await Promise.all([loadTickets(),loadUsers(),loadFeedback()]);status.textContent='';
}catch(error){status.textContent=error.message;}})();
})();
