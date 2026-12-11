'use strict';
(async()=>{
 const catalog=document.querySelector('main.catalog');if(!catalog)return;
 try{
  const response=await fetch('data/artworks.json');if(!response.ok)return;const works=await response.json();
  const dialog=document.createElement('dialog');dialog.className='artwork-dialog';dialog.setAttribute('aria-labelledby','artwork-dialog-title');
  const close=document.createElement('button');close.type='button';close.className='artwork-dialog__close';close.textContent='×';close.setAttribute('aria-label','Close artwork');
  const image=document.createElement('img');image.className='artwork-dialog__image';const title=document.createElement('h2');title.id='artwork-dialog-title';const details=document.createElement('p'),price=document.createElement('p');
  dialog.append(close,image,title,details,price);document.body.append(dialog);let opener;
  close.addEventListener('click',()=>dialog.close());dialog.addEventListener('close',()=>{document.body.classList.remove('artwork-open');opener?.focus({preventScroll:true});});dialog.addEventListener('click',e=>{const r=dialog.getBoundingClientRect();if(e.target===dialog&&(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom))dialog.close();});
  for(const work of works){const card=document.getElementById('work-'+work.alias),art=card?.querySelector('img');if(!art)continue;const button=document.createElement('button');button.type='button';button.className='artwork-preview';button.setAttribute('aria-label','View '+work.name);art.before(button);button.append(art);button.addEventListener('click',()=>{opener=button;image.src=work.image;image.alt=work.name;title.textContent=work.name;details.textContent=[work.artist,work.category,work.year].filter(Boolean).join(' · ');price.textContent=new Intl.NumberFormat('en-US',{style:'currency',currency:'USD'}).format(Number(work.price));dialog.showModal();document.body.classList.add('artwork-open');close.focus();});}
 }catch{/* The complete static catalog remains usable if the preview data cannot load. */}
})();
