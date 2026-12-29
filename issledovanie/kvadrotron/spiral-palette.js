// «Спираль» · Only the renderer sees these colours. The first four
// entries are indexed by the two-bit mask used by the comparison views.
const SpiralPalette=(()=>{
 'use strict';
 const defaults={
  p00:'#526977',p01:'#ff8fb6',p10:'#62d4ff',p11:'#ffdb75',
  src0:'#91a6b2',src1:'#008a61',xor1:'#cbb1ff',
  a0:'#526977',a1:'#62d4ff',b0:'#526977',b1:'#ff8fb6',xor0:'#526977',
  zoomA:'#246484',zoomB:'#87435e',lone:'#91a6b2',
  t000:'#526977',t011:'#ff8fb6',t101:'#62d4ff',t110:'#ffdb75',
  arrowA:'#6cdaff',arrowB:'#ff94bd',baseA:'#0e2b3b',baseB:'#381f31',
  lineA:'#dcfaff',lineB:'#ffe2ef',bg:'#0b1721'
 };
 const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
 const hex=channels=>'#'+channels.map(c=>Math.round(c).toString(16).padStart(2,'0')).join('');
 const dark=colour=>{const [r,g,b]=rgb(colour);return 299*r+587*g+114*b<128000};
 const valid=value=>typeof value==='string'&&/^#[0-9a-f]{6}$/i.test(value);
 const rowStart=Object.keys(defaults).length;
 // Each of the 256 source rows has an independent shade for each bit.
 for(let i=0;i<256;i++){
  const hue=3*((97*i)&255);
  const channels=[0,512,256].map(offset=>Math.max(0,Math.min(128,256-Math.abs((hue+offset)%768-384))));
  defaults['row'+i+'-0']=hex(channels.map(c=>(i%2?14:36)+(c>>1)));
  defaults['row'+i+'-1']=hex(channels.map(c=>(i%2?80:127)+c));
 }
 const names=Object.keys(defaults);
 const slot=Object.fromEntries(names.map((name,i)=>[name,i]));
 function resolve(saved){
  return names.map(name=>valid(saved?.[name])?saved[name].toLowerCase():defaults[name]);
 }
 function raster(list){
  return list.map(c=>new Uint32Array(new Uint8Array([...rgb(c),255]).buffer)[0]);
 }
 function compile(palette){
  const negative=palette.map(c=>hex(rgb(c).map(n=>255-n)));
  return {palette,negative,normalPixels:raster(palette),negativePixels:raster(negative),
   darkInk:new Set([...palette,...negative].filter(dark))};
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
 function mount(view,button,storage,onChange,rowButton){
  const panel=document.createElement('section');
  panel.id='sp-palette';panel.hidden=true;panel.setAttribute('aria-label','Цвета спиралей');
  panel.innerHTML=`
   <div class="ink-head"><b>⠿　Цвета</b><button type="button" data-ink-close aria-label="Закрыть цвета">×</button></div>
   <div class="ink-body">
    <div class="ink-bg"></div>
    <div class="ink-tabs">
     <button type="button" data-ink-tab="bits">Биты</button>
     <button type="button" data-ink-tab="pairs">Пары</button>
     <button type="button" data-ink-tab="arrows">Стрелки</button>
     <button type="button" data-ink-tab="rows">Строки</button>
    </div>
    <button type="button" class="ink-normal" hidden>Включён цвет строк · Вернуть обычные</button>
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
  const q=s=>panel.querySelector(s),list=q('.ink-list'),status=q('small'),sv=q('.ink-sv'),hue=q('.ink-hue');
  const code=q('.ink-readout input'),numbers=[],chips=new Map(),tabs=[...panel.querySelectorAll('[data-ink-tab]')];
  let saved,position;
  try{
   saved=JSON.parse(localStorage.getItem(storage));
   const xy=JSON.parse(localStorage.getItem(storage+':pos'));
   if(Array.isArray(xy)&&xy.length===2&&xy.every(Number.isFinite))position=xy;
  }catch{}
  const value=resolve(saved);
  let selected='a1',tab='bits',row=1,h,s,v,draft;
  function notify(text=''){status.hidden=!text;status.textContent=text}
  function publish(){
   const custom={};
   names.forEach((key,i)=>{if(value[i]!==defaults[key])custom[key]=value[i]});
   try{localStorage.setItem(storage,JSON.stringify(custom))}
   catch{notify('Браузер не сохранил цвета. Они действуют до перезагрузки.')}
   q('[data-ink-reset]').disabled=!Object.keys(custom).length;
   onChange(compile(value));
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
   if(id==='bits'){
    for(const [name,key] of [['Источник','src'],['A','a'],['B','b'],['XOR','xor']])line(name,[key+'0','0'],[key+'1','1']);
    line('Крупно в + и XOR',['zoomA','A · 0','Ноль A крупно'],['zoomB','B · 0','Ноль B крупно']);
    hint('При увеличении единицы берут цвета A и B.');
   }else if(id==='pairs'){
    line('+',...['00','01','10','11'].map(x=>['p'+x,x]));
    line('+⊕',...['000','011','101','110'].map(x=>['t'+x,x]));
    line('Без пары',['lone','Бит','Бит без пары']);
    hint('Цвет пары в «+» виден на общем плане. При увеличении видны отдельные входы. «Без пары» действует при фильтрации и в обзоре «+⊕».');
   }else if(id==='arrows'){
    line('Стрелка',['arrowA','↑ A'],['arrowB','↑ B']);
    line('Фон стрелки',['baseA','A'],['baseB','B']);
    line('Поверх бита',['lineA','A'],['lineB','B']);
    hint('В «+» и XOR стрелки появляются с кадра 1. Для линий поверх отдельных полей включите «Стрелки A и B» в меню «Вид».');
   }else{
    const control=document.createElement('div');control.className='ink-row';list.append(control);
    const jump=n=>{
     row=Math.min(256,Math.max(1,n));
     showTab('rows','row'+(row-1)+'-'+(selected.endsWith('-0')?'0':'1'));
    };
    control.append('Строка');
    makeButton(control,'−','Предыдущая строка',()=>jump(row-1)).disabled=row===1;
    const n=document.createElement('input');n.type='number';n.min=1;n.max=256;n.value=row;n.setAttribute('aria-label','Строка источника');
    n.onchange=()=>n.value&&n.validity.valid?jump(n.valueAsNumber):n.value=row;
    n.onkeydown=e=>{if(e.key==='Enter')n.blur()};control.append(n);
    makeButton(control,'+','Следующая строка',()=>jump(row+1)).disabled=row===256;
    control.append('из 256');
    line('Строка '+row,['row'+(row-1)+'-0','0'],['row'+(row-1)+'-1','1']);
    makeButton(list,'Цвет строк','Раскраска по строкам источника',()=>rowButton.click()).className='ink-toggle';
    hint('Цвет следует за битами строки. Начиная с 257-й строки палитра повторяется.');
   }
   syncRows();
   pick(chips.has(key)?key:({bits:'a1',pairs:'p11',arrows:'arrowA',rows:'row'+(row-1)+'-1'})[id]);
  }
  tabs.forEach(b=>b.onclick=()=>showTab(b.dataset.inkTab));
  function syncRows(){
   const active=rowButton.getAttribute('aria-pressed')==='true';
   q('.ink-toggle')?.setAttribute('aria-pressed',String(active));
   q('.ink-normal').hidden=!active||tab==='rows'||tab==='arrows';
  }
  q('.ink-normal').onclick=()=>rowButton.click();
  new MutationObserver(syncRows).observe(rowButton,{attributes:true,attributeFilter:['aria-pressed']});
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
   const [x,y]=position||[innerWidth-width-58,54];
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
  new ResizeObserver(place).observe(panel);
  window.addEventListener('resize',place);
  function show(open){
   panel.hidden=!open;button.setAttribute('aria-expanded',String(open));
   if(open){
    if(!list.childElementCount&&rowButton.getAttribute('aria-pressed')==='true')tab='rows';
    showTab(tab,selected);place();
   }else if(view.closest('dialog').open&&panel.contains(document.activeElement))view.focus({preventScroll:true});
  }
  button.onclick=()=>show(panel.hidden);
  q('[data-ink-close]').onclick=()=>show(false);
  view.closest('dialog').addEventListener('close',()=>show(false));
  q('[data-ink-reset]').disabled=names.every((key,i)=>value[i]===defaults[key]);
  onChange(compile(value));
  return {show,visible:()=>!panel.hidden};
 }
 return {slot,rowStart,mount,resolve,compile,dark,toHSV,fromHSV};
})();
if(typeof module!=='undefined')module.exports=SpiralPalette;
