// Шрифты «Ромба-2». Выбор Кватроскопа хранится отдельно.
const kvFonts=(()=>{
 const host=document.getElementById('scale-squares-25');
 const key='kvadrotron:type';
 const faces=[...host.querySelectorAll('[data-face]')];
 const styles=[...host.querySelectorAll('[data-compress]')];
 const masters={normal:'',mini:' Mini',micro:' Micro'};
 const suffix={full:'',fold:' Fold',narrow:' Narrow',both:' Both'};
 let face='system',style='full',family='system-ui';
 try{
  const saved=kvCatalog.start?.type??JSON.parse(localStorage.getItem(key));
  if(faces.some(b=>b.dataset.face===saved?.face))face=saved.face;
  if(Object.hasOwn(suffix,saved?.style))style=saved.style;
 }catch{}
 const measure=document.createElement('canvas').getContext('2d');
 const classic=['"Zerk Serp 807"','"Zerk Serp Mini 807"','"Zerk Serp Micro"'];
 let pending=0;
 function fit(){
  pending=0;
  if(face==='system')return;
  const choices=face==='auto'?classic:[family];
  const changes=[];
  for(const b of host.querySelectorAll('.sq-panel .btn, .sq-handle strong, .sq-setting-name, #sq-depth-value')){
   if(!b.clientWidth)continue;
   const parts=b.innerText.trim().split(/\n/);
   if(!parts[0])continue;
   const available=b.clientWidth-(b.matches('.sq-handle strong,.sq-setting-name')?8:0);
   let name=choices[0],width=0;
   for(name of choices){
    measure.font='16px '+name+',monospace';
    width=Math.max(...parts.map(line=>measure.measureText(line).width));
    if(width<=available)break;
   }
   let height=b.clientHeight-(b.querySelector('svg')?20:0);
   if(b.closest('#controls-levels .sq-group')){
    const css=getComputedStyle(b);
    height-=parseFloat(css.paddingTop)+parseFloat(css.paddingBottom);
   }
   const min=b.closest('#sq-solo')?5:6;
   const px=Math.max(min,Math.min(16,Math.floor(16*available/Math.max(1,width)),Math.floor(height/parts.length)));
   changes.push([b,name,px]);
  }
  for(const [b,name,px] of changes){
   b.style.setProperty('--face-fit',name);b.style.setProperty('--size-fit',px+'px');
  }
 }
 function schedule(){if(!pending)pending=requestAnimationFrame(fit)}
 function refresh(){
  schedule();
  host.dispatchEvent(new Event('typechange'));
 }
 function apply(){
  for(const b of faces)b.setAttribute('aria-pressed',String(face===b.dataset.face));
  for(const b of styles)b.setAttribute('aria-pressed',String(style===b.dataset.compress));
  family=face==='system'?'system-ui':face==='tele'?'"Zerk Teletype"':face==='auto'?classic[1]:
   '"Zerk Serp'+masters[face]+suffix[style]+'"';
  host.style.setProperty('--face-main',family);
  host.toggleAttribute('data-serp',face!=='system');
  if(!kvCatalog.initial)try{localStorage.setItem(key,JSON.stringify({face,style}))}catch{}
  refresh();
  host.dispatchEvent(new Event('settingchange'));
  if(face!=='system'){
   const needed=face==='auto'?classic:[family];
   Promise.allSettled(needed.map(f=>document.fonts.load('16px '+f))).then(refresh);
  }
 }
 for(const b of faces)b.onclick=()=>{
  face=b.dataset.face;
  if(!Object.hasOwn(masters,face))style='full';
  apply();
 };
 for(const b of styles)b.onclick=()=>{
  const value=b.dataset.compress;
  if(value!=='full'&&!Object.hasOwn(masters,face))face='normal';
  style=style===value?'full':value;
  apply();
 };
 const observer=new ResizeObserver(schedule);
 for(const panel of host.querySelectorAll('.sq-panel'))observer.observe(panel);
 host.addEventListener('click',schedule);
 host.addEventListener('change',schedule);
 apply();
 return {snapshot:()=>({face,style}),restore(data){face=data.face;style=data.style;apply()},canvas:(pixels,weight=400)=>face==='system'?weight+' '+pixels+'px system-ui':
   '400 '+pixels+'px '+family+',monospace'};
})();
