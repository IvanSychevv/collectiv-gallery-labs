'use strict';
(() => {
    const slider=document.querySelector('[data-hero-slider]');if(!slider)return;
    const slides=[...slider.querySelectorAll('[data-slide]')];const controls=slider.querySelector('.hero-slider__controls');const dots=[...slider.querySelectorAll('[data-slide-to]')];const status=slider.querySelector('[data-slide-status]');let index=0;
    function show(next){index=(next+slides.length)%slides.length;slides.forEach((slide,i)=>{slide.hidden=i!==index;});dots.forEach((dot,i)=>{dot.setAttribute('aria-pressed',String(i===index));});status.textContent=`${index+1} / ${slides.length}`;}
    slider.querySelector('[data-slide-prev]').addEventListener('click',()=>show(index-1));
    slider.querySelector('[data-slide-next]').addEventListener('click',()=>show(index+1));
    dots.forEach(dot=>dot.addEventListener('click',()=>show(Number(dot.dataset.slideTo))));
    slider.addEventListener('keydown',event=>{if(event.key==='ArrowLeft'||event.key==='ArrowRight'){event.preventDefault();show(index+(event.key==='ArrowLeft'?-1:1));}});
    controls.hidden=false;show(0);
})();
