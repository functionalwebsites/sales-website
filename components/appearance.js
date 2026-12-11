/* Sales site only. Loaded before page paint; storage is optional. */
(() => {
 'use strict';
 const KEY='fw_appearance_v1';
 const roots=new Set();
 let state={style:'original',mode:'light'};
 try {const saved=JSON.parse(localStorage.getItem(KEY));if(saved&&['original','ink'].includes(saved.style)&&['light','dark'].includes(saved.mode))state=saved;}catch{}
 function sheet(root,name,on){
  let link=root.querySelector('[data-appearance-sheet="'+name+'"]');
  if(!link){link=document.createElement('link');link.rel='stylesheet';link.href='/styles/themes/'+name+'.css';link.dataset.appearanceSheet=name;(root===document?document.head:root).append(link);}
  link.media=on?'all':'not all';
 }
 const icons={
  sun:'<circle cx="12" cy="12" r="4"/><path d="M12 2v2m0 16v2M2 12h2m16 0h2M5 5l1.5 1.5m11 11L19 19M5 19l1.5-1.5m11-11L19 5"/>',
  moon:'<path d="M20 14A8.5 8.5 0 0 1 10 4a8.5 8.5 0 1 0 10 10Z"/>',
  pen:'<path d="m4 16-1 5 5-1L20 8l-4-4Z M13 7l4 4M4 16l4 4"/>',
  computer:'<rect x="3" y="4" width="18" height="13" rx="1"/><path d="M9 21h6m-3-4v4"/>'
 };
 function icon(name){return '<svg viewBox="0 0 24 24" width="18" height="18" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">'+icons[name]+'</svg>';}
 function sync(root){
  sheet(root,'ink',state.style==='ink');sheet(root,'dark',state.mode==='dark');sheet(root,'ink-dark',state.style==='ink'&&state.mode==='dark');
  const host=root===document?document.documentElement:root.querySelector('.site-component');
  if(host){host.dataset.siteStyle=state.style;host.dataset.theme=state.mode;host.style.colorScheme=state.mode;}
  root.querySelectorAll('[data-appearance-style]').forEach(button=>{
   button.innerHTML=icon(state.style==='ink'?'computer':'pen');button.setAttribute('aria-label','Ink style');button.setAttribute('aria-pressed',String(state.style==='ink'));button.title=state.style==='ink'?'Switch to original style':'Switch to ink style';
  });
  root.querySelectorAll('[data-appearance-mode]').forEach(button=>{
   button.innerHTML=icon(state.mode==='dark'?'sun':'moon');button.setAttribute('aria-label','Dark mode');button.setAttribute('aria-pressed',String(state.mode==='dark'));button.title=state.mode==='dark'?'Switch to light mode':'Switch to dark mode';
  });
 }
 function apply(){
  document.documentElement.removeAttribute('data-theme-lock');
  sync(document);roots.forEach(sync);
  document.querySelector('meta[name="theme-color"]')?.setAttribute('content',state.mode==='dark'?'#101112':state.style==='ink'?'#ffffff':'#f5efe0');
  document.querySelector('meta[name="color-scheme"]')?.setAttribute('content',state.mode);
 }
 function change(key,value){state={...state,[key]:value};try{localStorage.setItem(KEY,JSON.stringify(state));}catch{}apply();}
 function mount(root,isHeader){
  roots.add(root);
  const css=document.createElement('link');css.rel='stylesheet';css.href='/styles/appearance.css';root.append(css);
  if(!isHeader){
   const nav=root.querySelector('.footer-home');
   if(nav){
    const group=document.createElement('div');group.className='fw-appearance';group.setAttribute('role','group');group.setAttribute('aria-label','Website appearance');
    group.innerHTML='<button type="button" data-appearance-style aria-pressed="false">Ink style</button><button type="button" data-appearance-mode aria-pressed="false">Dark mode</button>';
    nav.append(group);
    group.querySelector('[data-appearance-style]').addEventListener('click',()=>change('style',state.style==='ink'?'original':'ink'));
    group.querySelector('[data-appearance-mode]').addEventListener('click',()=>change('mode',state.mode==='dark'?'light':'dark'));
   }
  }
  sync(root);
 }
 window.addEventListener('storage',e=>{if(e.key===KEY){try{const next=JSON.parse(e.newValue);if(next&&['original','ink'].includes(next.style)&&['light','dark'].includes(next.mode)){state=next;apply();}}catch{}}});
 window.FWAppearance={apply,mount,getState:()=>({...state})};
 apply();
})();
