// Общий редактор образцов. У каждого поля свой набор цветов и ключ хранения.
const FieldPalette=(()=>{
 'use strict';
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const hex=channels=>'#'+channels.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
 const dark=colour=>{const [r,g,b]=rgb(colour);return 299*r+587*g+114*b<128000};
 const valid=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
 function resolve(defaults,saved){
  return Object.keys(defaults).map(name=>valid(saved?.[name])?saved[name].toLowerCase():defaults[name]);
 }
 function toHSV(value){
  const [r,g,b]=rgb(value).map(n=>n/255),v=Math.max(r,g,b),d=v-Math.min(r,g,b);
  const h=!d?0:v===r?(g-b)/d:v===g?(b-r)/d+2:(r-g)/d+4;
  return [(h*60+360)%360,v?d/v:0,v];
 }
 function fromHSV(h,s,v){
  return hex([5,3,1].map(offset=>{
   const k=(offset+h/60)%6;
   return 255*v*(1-s*Math.max(0,Math.min(k,4-k,1)));
  }));
 }
 function mount(view,button,storage,{id,label,defaults,titles,build,onChange,initial,right=58}){
  const names=Object.keys(defaults),slot=Object.fromEntries(names.map((name,i)=>[name,i]));
  const panel=document.createElement('div');
  panel.id=id;panel.hidden=true;panel.setAttribute('aria-label',label);
  panel.setAttribute('role','region');
  button.setAttribute('aria-controls',id);
  panel.innerHTML=`
   <div class="ink-head"><b>⠿　Цвета</b><button type="button" data-ink-close aria-label="Закрыть цвета">×</button></div>
   <div class="ink-body">
    <div class="ink-bg"></div>
    <div class="ink-tabs"></div>
    <div class="ink-list"></div>
    <div class="ink-editor">
     <div class="ink-readout"><i></i><b></b><label>HEX <input type="text" maxlength="7" spellcheck="false" autocomplete="off" aria-label="Цвет HEX"></label></div>
     <div class="ink-sv" tabindex="0" aria-label="Насыщенность и яркость. Для изменения используйте стрелки"><i></i></div>
     <input class="ink-hue" type="range" aria-label="Оттенок" min="0" max="359">
     <div class="ink-rgb"></div>
     <div class="ink-swatches"></div>
    </div>
    <div class="ink-footer">
     <button type="button" data-ink-undo title="Вернуть исходный цвет выбранного образца">↶ Этот цвет</button>
     <button type="button" data-ink-reset title="Вернуть все исходные цвета">↶ Все цвета</button>
    </div>
    <small role="status" hidden></small>
   </div>`;
  view.append(panel);
  const q=s=>panel.querySelector(s);
  for(const [name,title] of Object.entries(titles)){
   const tab=makeButton(q('.ink-tabs'),title,title,()=>showTab(name));
   tab.dataset.inkTab=name;
  }
  const list=q('.ink-list'),status=q('small'),sv=q('.ink-sv'),hue=q('.ink-hue');
  const code=q('.ink-readout input'),numbers=[],chips=new Map(),tabs=[...panel.querySelectorAll('[data-ink-tab]')];
  let saved,position;
  try{
   saved=JSON.parse(localStorage.getItem(storage));
   const xy=JSON.parse(localStorage.getItem(storage+':pos'));
   if(Array.isArray(xy)&&xy.length===2&&xy.every(Number.isFinite))position=xy;
  }catch{}
  const value=resolve(defaults,saved);
  let selected,tab=Object.keys(titles)[0],h,s,v,draft;
  function notify(text=''){status.hidden=!text;status.textContent=text}
  function publish(){
   const custom={};
   names.forEach((key,i)=>{if(value[i]!==defaults[key])custom[key]=value[i]});
   try{localStorage.setItem(storage,JSON.stringify(custom))}
   catch{notify('Браузер не сохранил цвета. Они действуют до перезагрузки.')}
   q('[data-ink-reset]').disabled=!Object.keys(custom).length;
   onChange(value);
  }
  function mark(el,colour){
   el.style.setProperty('--sample',colour);
   el.style.setProperty('--digit',dark(colour)?'#fff':'#061422');
  }
  function sample(colour,source){
   draft=colour;
   mark(chips.get(selected),colour);mark(q('.ink-readout i'),colour);
   if(source!==code)code.value=colour.toUpperCase();
   code.removeAttribute('aria-invalid');
   rgb(colour).forEach((n,i)=>{if(numbers[i]!==source)numbers[i].value=n});
   if(source!==hue&&source!==sv)[h,s,v]=toHSV(colour);
   hue.value=Math.round(h)%360;
   sv.style.setProperty('--hue',h);
   sv.firstChild.style.left=s*100+'%';sv.firstChild.style.top=(1-v)*100+'%';
   q('[data-ink-undo]').disabled=colour===defaults[selected];
  }
  function apply(colour=draft,source){
   if(!valid(colour))return;
   notify();sample(colour,source);
   if(value[slot[selected]]===colour)return;
   value[slot[selected]]=colour;
   publish();
  }
  function pick(key){
   selected=key;notify();
   for(const [id,chip] of chips){
    mark(chip,value[slot[id]]);
    chip.setAttribute('aria-pressed',String(id===key));
   }
   q('.ink-readout b').textContent=chips.get(key).getAttribute('aria-label');
   sample(value[slot[key]]);
  }
  function makeButton(parent,label,title,doClick){
   const b=document.createElement('button');
   b.type='button';b.textContent=label;b.title=title;b.setAttribute('aria-label',title);
   b.onclick=doClick;parent.append(b);return b;
  }
  function chip(parent,key,label,title){
   const b=makeButton(parent,label,title,()=>pick(key));
   b.dataset.inkKey=key;chips.set(key,b);
  }
  function line(title,...items){
   const item=document.createElement('div'),label=document.createElement('span');
   item.className='ink-line';label.textContent=title;item.append(label);list.append(item);
   for(const [key,short,full] of items)chip(item,key,short,full||title+' · '+short);
  }
  function hint(text){
   const p=document.createElement('div');p.className='ink-hint';p.textContent=text;list.append(p);
  }
  function showTab(id,key){
   tab=id;
   tabs.forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.inkTab===id)));
   chips.clear();q('.ink-bg').replaceChildren();list.replaceChildren();
   chip(q('.ink-bg'),'bg','Пустоты и фон','Пустоты и фон');
   const first=build(id,{line,hint,list,makeButton,showTab,selected,q});
   pick(chips.has(key)?key:first);
  }
  for(const channel of ['R','G','B']){
   const label=document.createElement('label'),n=document.createElement('input');
   n.type='number';n.min=0;n.max=255;n.required=true;n.setAttribute('aria-label',channel);
   numbers.push(n);label.append(channel,n);q('.ink-rgb').append(label);
   n.oninput=()=>{if(numbers.every(el=>el.validity.valid))sample(hex(numbers.map(el=>el.valueAsNumber)),n)};
   n.onchange=()=>{if(n.validity.valid)apply();else sample(value[slot[selected]])};
   n.onkeydown=e=>{if(e.key==='Enter')n.blur()};
  }
  const parse=()=>'#'+code.value.trim().replace(/^#/,'').toLowerCase();
  code.oninput=()=>{
   notify();
   if(valid(parse()))sample(parse(),code);else code.setAttribute('aria-invalid','true');
  };
  code.onchange=()=>{
   if(valid(parse()))apply(parse());
   else notify('Введите шесть цифр HEX, например #62D4FF.');
  };
  code.onkeydown=e=>{if(e.key==='Enter')code.blur()};
  const adjust=source=>sample(fromHSV(h,s,v),source);
  hue.oninput=()=>{h=hue.valueAsNumber;adjust(hue)};
  hue.onchange=()=>apply(draft,hue);
  function move(e){
   const rect=sv.getBoundingClientRect(),limit=n=>Math.max(0,Math.min(1,n));
   s=limit((e.clientX-rect.left)/rect.width);v=limit(1-(e.clientY-rect.top)/rect.height);
   adjust(sv);
  }
  sv.onpointerdown=e=>{if(e.button===0&&e.isPrimary){sv.setPointerCapture(e.pointerId);move(e)}};
  sv.onpointermove=e=>{if(sv.hasPointerCapture(e.pointerId))move(e)};
  sv.onpointerup=e=>{if(sv.hasPointerCapture(e.pointerId)){move(e);apply(draft,sv)}};
  sv.onpointercancel=()=>pick(selected);
  sv.onkeydown=e=>{
   if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
   e.preventDefault();
   s=Math.min(1,Math.max(0,s+(e.key==='ArrowRight'?1:e.key==='ArrowLeft'?-1:0)/100));
   v=Math.min(1,Math.max(0,v+(e.key==='ArrowUp'?1:e.key==='ArrowDown'?-1:0)/100));
   apply(fromHSV(h,s,v),sv);
  };
  for(const colour of ['#000000','#0b1721','#526977','#ffffff','#ff535d','#ff8fb6','#ffdb75','#8fefce','#62d4ff','#cbb1ff']){
   const b=makeButton(q('.ink-swatches'),'',colour,()=>apply(colour));mark(b,colour);
  }
  q('[data-ink-undo]').onclick=()=>{apply(defaults[selected]);chips.get(selected).focus({preventScroll:true})};
  q('[data-ink-reset]').onclick=()=>{
   names.forEach((key,i)=>value[i]=defaults[key]);pick(selected);publish();
   chips.get(selected).focus({preventScroll:true});
  };
  function place(){
   if(panel.hidden)return;
   const {width,height}=panel.getBoundingClientRect();
   const [x,y]=position||[innerWidth-width-right,54];
   panel.style.left=Math.max(0,Math.min(x,innerWidth-width))+'px';
   panel.style.top=Math.max(0,Math.min(y,innerHeight-height))+'px';
  }
  const head=q('.ink-head');
  let drag;
  head.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary||e.target.closest('button'))return;
   const r=panel.getBoundingClientRect();
   drag=[e.clientX-r.left,e.clientY-r.top];head.setPointerCapture(e.pointerId);
  };
  head.onpointermove=e=>{
   if(!head.hasPointerCapture(e.pointerId))return;
   position=[e.clientX-drag[0],e.clientY-drag[1]];place();
  };
  head.onlostpointercapture=()=>{
   try{if(position)localStorage.setItem(storage+':pos',JSON.stringify(position))}catch{}
  };
  const resize=new ResizeObserver(place);
  resize.observe(panel);
  window.addEventListener('resize',place);
  function show(open){
   panel.hidden=!open;button.setAttribute('aria-expanded',String(open));
   if(open){
    if(!list.childElementCount&&initial)tab=initial();
    showTab(tab,selected);place();
   }else if(panel.contains(document.activeElement))view.focus({preventScroll:true});
  }
  button.onclick=()=>show(panel.hidden);
  q('[data-ink-close]').onclick=()=>show(false);
  function destroy(){
   resize.disconnect();
   window.removeEventListener('resize',place);
   panel.remove();
  }
  q('[data-ink-reset]').disabled=names.every((key,i)=>value[i]===defaults[key]);
  onChange(value);
  return {show,visible:()=>!panel.hidden,destroy,q};
 }
 return {mount,resolve,rgb,hex,dark,toHSV,fromHSV};
})();
if(typeof module!=='undefined')module.exports=FieldPalette;
