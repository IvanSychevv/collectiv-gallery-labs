'use strict';
const pageStatus = document.getElementById('account-page-status');
const profileForm = document.getElementById('profile-form');
const passwordForm = document.getElementById('password-form');
const profileEdit=document.getElementById('profile-edit'),profileSave=document.getElementById('profile-save'),profileCancel=document.getElementById('profile-cancel');
let savedProfile=null,profileEditing=false;
function setProfileEditing(editing){
    profileEditing=editing;
    for(const key of ['name','email'])profileForm.elements.namedItem(key).readOnly=!editing;
    profileEdit.hidden=editing;profileSave.hidden=!editing;profileCancel.hidden=!editing;
    profileEdit.setAttribute('aria-expanded',String(editing));
    profileForm.classList.toggle('profile-form_editing',editing);
}
profileEdit.addEventListener('click',()=>{if(!savedProfile)return;profileForm.querySelector('.form__status').textContent='';setProfileEditing(true);profileForm.elements.namedItem('name').focus({preventScroll:true});});
profileCancel.addEventListener('click',()=>{if(!savedProfile)return;for(const key of ['name','email'])profileForm.elements.namedItem(key).value=savedProfile[key];profileForm.querySelector('.form__status').textContent='';setProfileEditing(false);profileEdit.focus({preventScroll:true});});

function openSignIn(){
    document.getElementById('account-content').hidden=true;
    window.history.replaceState(null,'','/account.html#login');
    window.location.reload();
}
async function accountRequest(url, method = 'GET', body) {
    const response = await fetch(url, {
        method, credentials: 'same-origin',
        ...(body ? {headers: {'Content-Type': 'application/json'}, body: JSON.stringify(body)} : {}),
    });
    if (response.status === 401) {
        openSignIn();
        throw new Error('Please sign in.');
    }
    const result = await response.json();
    if (!response.ok) throw new Error(result.error || 'Request failed.');
    return result;
}
const passwordEdit=document.getElementById('password-edit'),passwordSave=document.getElementById('password-save'),passwordCancel=document.getElementById('password-cancel'),passwordFields=document.getElementById('password-fields');
let passwordEditing=false;
function clearPasswordFields(){
    passwordForm.reset();checkNewPassword();
    passwordForm.querySelectorAll('[data-password-input]').forEach(input=>input.type='password');
    passwordForm.querySelectorAll('.password-toggle').forEach(button=>{button.textContent='Show';button.setAttribute('aria-pressed','false');});
}
function setPasswordEditing(editing){
    passwordEditing=editing;passwordFields.hidden=!editing;passwordFields.disabled=!editing;
    passwordEdit.hidden=editing;passwordSave.hidden=!editing;passwordCancel.hidden=!editing;
    passwordEdit.setAttribute('aria-expanded',String(editing));
    if(!editing)clearPasswordFields();
}
passwordEdit.addEventListener('click',()=>{passwordForm.querySelector('.form__status').textContent='';setPasswordEditing(true);passwordForm.elements.namedItem('current_password').focus({preventScroll:true});});
passwordCancel.addEventListener('click',()=>{setPasswordEditing(false);passwordForm.querySelector('.form__status').textContent='';passwordEdit.focus({preventScroll:true});});
// Each history keeps its own expansion state across refreshes.
const historyLists=new Map();
function updateHistoryList(id,revealHash=false){
    const list=document.getElementById(id);let view=historyLists.get(id);
    if(!view){
        const section=list.closest('section'),heading=section.querySelector('h2');section.classList.add('account-history');
        const header=document.createElement('div');header.className='account-history__header';heading.before(header);header.append(heading);
        const badge=document.createElement('span');badge.className='account-history__count';if(id==='account-orders')header.append(badge);
        const footer=document.createElement('div');footer.className='account-history__footer';
        const summary=document.createElement('span');summary.className='account-history__summary';summary.setAttribute('aria-live','polite');
        const toggle=document.createElement('button');toggle.type='button';toggle.className='account-history__toggle';toggle.setAttribute('aria-controls',id);
        footer.append(summary,toggle);list.after(footer);
        view={expanded:false,badge,summary,toggle,footer,section};historyLists.set(id,view);
        toggle.addEventListener('click',()=>{const collapsing=view.expanded;view.expanded=!view.expanded;updateHistoryList(id);if(collapsing)section.scrollIntoView({behavior:matchMedia('(prefers-reduced-motion: reduce)').matches?'auto':'smooth',block:'start'});});
    }
    const rows=[...list.children],total=rows.length;
    if(total<=3)view.expanded=false;
    // A link from a purchase must still reveal the matching older order.
    if(revealHash&&!view.expanded&&location.hash&&list.contains(document.getElementById(location.hash.slice(1)))){
        const target=document.getElementById(location.hash.slice(1));if(rows.indexOf(target)>=3)view.expanded=true;
    }
    rows.forEach((row,i)=>row.hidden=!view.expanded&&i>=3);
    view.badge.textContent=String(total);view.badge.setAttribute('aria-label',total+' records');
    view.footer.hidden=total===0;view.summary.textContent='Showing '+(view.expanded?total:Math.min(3,total))+' of '+total;
    view.toggle.hidden=total<=3;view.toggle.textContent=view.expanded?'Show less':'Show more';view.toggle.setAttribute('aria-expanded',String(view.expanded));
}
window.addEventListener('hashchange',()=>{if(historyLists.has('account-orders'))updateHistoryList('account-orders',true);});
async function refreshActions() {
    const status = document.getElementById('account-actions-status');
    const list = document.getElementById('account-actions');
    try {
        const {actions} = await accountRequest('/api/actions');
        list.replaceChildren();
        const labels = {login: 'Signed in', logout: 'Signed out', profile_updated: 'Profile updated', password_changed: 'Password changed', feedback_sent: 'Review submitted', order_placed: 'Order placed'};
        actions.forEach(item => {
            const li = document.createElement('li');
            li.className='account-activity';const label=document.createElement('span');label.className='account-activity__label';label.textContent=labels[item.action]||item.action;const time=document.createElement('time');time.dateTime=item.created_at;time.textContent=new Date(item.created_at).toLocaleString();li.append(label,time);
            list.append(li);
        });
        status.textContent = actions.length ? '' : 'No activity recorded yet.';
        updateHistoryList('account-actions');
    } catch (error) { status.textContent = error.message; }
}
async function loadMessages() {
    const status = document.getElementById('account-messages-status');
    const list = document.getElementById('account-messages');
    try {
        const {feedback} = await accountRequest('/api/feedback');
        list.replaceChildren();
        const subjects = {visit: 'Plan a visit', artwork: 'Artwork enquiry', events: 'Events & workshops', other: 'Other'};
        const statuses = {new: 'New', in_progress: 'In progress', resolved: 'Resolved'};
        feedback.forEach(item => {
            const li = document.createElement('li');
            li.className='review-card';
            const heading = document.createElement('h3');
            heading.textContent = subjects[item.subject] || item.subject;
            const message = document.createElement('p');message.className='review-card__message';
            message.textContent = item.message;
            const meta = document.createElement('p');meta.className='review-card__meta';
            const dateLabel=new Intl.DateTimeFormat('en-GB',{day:'numeric',month:'short',year:'numeric'}).format(new Date(item.created_at));
            meta.textContent=dateLabel+' · '+({new:'New',in_progress:'In progress',resolved:'Resolved'}[item.status]||item.status);
            if(item.rating){const rating=document.createElement('span');rating.className='review-card__rating';rating.textContent='★ '+item.rating+'/5';li.append(rating);}
            li.append(heading, message, meta);
            const remove=document.createElement('button');remove.type='button';remove.className='review-delete';remove.textContent='Delete review';
            remove.addEventListener('click',async()=>{
                if(!confirm('Delete this review?'))return;remove.disabled=true;
                try{await accountRequest('/api/feedback/'+encodeURIComponent(item.id),'DELETE',{});await loadMessages();}
                catch(error){status.textContent=error.message;remove.disabled=false;}
            });li.append(remove);

            list.append(li);
        });
        status.textContent = feedback.length ? '' : 'You have not left any reviews yet.';
        updateHistoryList('account-messages');
    } catch (error) { status.textContent = error.message; }
}
const confirmation = passwordForm.elements.namedItem('password_confirm');
const newPassword = passwordForm.elements.namedItem('password');
function checkNewPassword() {
    confirmation.setCustomValidity(confirmation.value && confirmation.value !== newPassword.value ? 'Passwords must match.' : '');
}
confirmation.addEventListener('input', checkNewPassword);
newPassword.addEventListener('input', checkNewPassword);
for (const form of [profileForm, passwordForm]) {
    form.addEventListener('submit', async event => {
        event.preventDefault();
        if(form===profileForm&&!profileEditing)return;
        if(form===passwordForm&&!passwordEditing)return;
        if (!form.reportValidity()) return;
        const fields = Object.fromEntries(new FormData(form));
        const status = form.querySelector('.form__status');
        const button = form.querySelector('[type="submit"]');
        if (form === passwordForm && [fields.password, fields.current_password].some(value => new TextEncoder().encode(value).length > 72)) {
            status.textContent = 'This password is too long. Please use a shorter one.';
            return;
        }
        button.disabled = true;
        button.setAttribute('aria-busy', 'true');
        status.textContent = 'Saving…';
        if(form===passwordForm){passwordCancel.disabled=true;passwordFields.disabled=true;}
        if(form===profileForm){profileCancel.disabled=true;for(const key of ['name','email'])profileForm.elements.namedItem(key).readOnly=true;}
        try {
            const result = await accountRequest(form === profileForm ? '/api/profile' : '/api/password', 'PUT', fields);
            if (result.user) {
                savedProfile={name:result.user.name,email:result.user.email};
                profileForm.elements.namedItem('name').value = result.user.name;
                profileForm.elements.namedItem('email').value = result.user.email;
                setProfileEditing(false);
            }
            if(form===passwordForm)setPasswordEditing(false);
            status.textContent = result.message;
            await refreshActions();
        } catch (error) { status.textContent = error.message; }
        finally {
            if (form === passwordForm) {
                clearPasswordFields();passwordCancel.disabled=false;passwordFields.disabled=!passwordEditing;
            }
            if(form===profileForm){profileCancel.disabled=false;setProfileEditing(profileEditing);}
            button.disabled = false;
            button.removeAttribute('aria-busy');
        }
    });
}
document.getElementById('account-signout').addEventListener('click', async event => {
    const button = event.currentTarget;
    button.disabled = true;
    try { await accountRequest('/api/logout','POST',{}); openSignIn(); }
    catch (error) { document.getElementById('account-signout-status').textContent = error.message; }
    finally { button.disabled = false; }
});
(async () => {
    try {
        const {user} = await accountRequest('/api/profile');
        document.getElementById('account-admin-link').hidden = user.role !== 'admin';
        savedProfile={name:user.name,email:user.email};
        setProfileEditing(false);
        profileForm.elements.namedItem('name').value = user.name;
        profileForm.elements.namedItem('email').value = user.email;
        document.getElementById('account-content').hidden = false;
        pageStatus.textContent = '';
        await Promise.all([loadMessages(), refreshActions(), loadOrders()]);
    } catch (error) { pageStatus.textContent = error.message; }
})();

async function loadOrders() {
    const status=document.getElementById('account-orders-status');
    const list=document.getElementById('account-orders');
    try {
        const {orders}=await accountRequest('/api/orders');
        list.replaceChildren();
        const money=value=>new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(value));
        orders.forEach(order=>{
            const row=document.createElement('li');row.id=`order-${order.id}`;row.className='account-order';
            const title=document.createElement('h3');title.textContent=`Order #${order.id}`;
            const meta=document.createElement('p');meta.className='account-order__date';meta.textContent=new Date(order.created_at).toLocaleString();const amount=document.createElement('span');amount.className='account-order__total';amount.textContent=money(order.total);const header=document.createElement('div');header.className='account-order__header';header.append(title,amount);
            const items=document.createElement('ul');items.className='account-order-items';
            const grouped=new Map();for(const item of order.items){const key=JSON.stringify([item.name,item.price,item.visit_date,item.visit_slot]);const group=grouped.get(key)||{...item,quantity:0};group.quantity++;grouped.set(key,group);}
            grouped.forEach(item=>{const li=document.createElement('li');li.textContent=`${item.name} × ${item.quantity} — ${money(Number(item.price)*item.quantity)}${item.visit_date ? ` · Visit: ${item.visit_date} · ${item.visit_slot}` : ''}`;items.append(li);});
            row.append(header,meta,items);list.append(row);
        });
        status.textContent=orders.length?'':'You have not purchased any tickets yet.';
        updateHistoryList('account-orders',true);
    } catch(error){status.textContent=error.message;}
}
window.addEventListener('gallery-order-placed',()=>{loadOrders();refreshActions();});
