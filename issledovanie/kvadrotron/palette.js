// Кватроскоп · отдельные цвета каждой шахматки и размера рамки.
const kvPalette=(()=>{
 'use strict';
 const byId=id=>document.getElementById(id);
 const host=byId('scale-squares-25'),mode=byId('color-mode');
 const size=byId('color-size'),board=byId('color-board'),hex=byId('color-hex');
 const storage=kvCatalog.namespace+'palette:v1';
 const valid=v=>typeof v==='string'&&/^#[0-9a-f]{6}$/i.test(v);
 const rgb=v=>v.slice(1).match(/../g).map(x=>parseInt(x,16));
 const toHex=v=>'#'+v.map(n=>Math.round(n).toString(16).padStart(2,'0')).join('').toUpperCase();
 function mix(a,b,t){
  const end=rgb(b);
  return toHex(rgb(a).map((n,i)=>n+(end[i]-n)*t));
 }
 const levels=kvCatalog.levels;
 const parts={frame:'Рамка',fill:'Фон',one:'Бит 1',zero:'Бит 0',field:'Поле'};
 const presets={rainbow:{},original:{},gray:{},custom:{}};
 const fields={rainbow:'#101820',original:'#101820',gray:'#101010'};
 // От красного к фиолетовому. У обеих шахматок одинаковые тон и насыщенность.
 const hues=[0,26,50,91,146,178,201,229,273];
 function spectrum(i,phase){
  const h=hues[i]/30,l=phase===1 ? .73 : .54,a=.84*Math.min(l,1-l);
  return toHex([0,8,4].map(n=>{
   const k=(n+h)%12;
   return 255*(l-a*Math.max(-1,Math.min(k-3,9-k,1)));
  }));
 }
 let saved={};
 try{saved=kvCatalog.start?.palette??JSON.parse(localStorage.getItem(storage))??{}}catch{}

 fields.custom=valid(saved.field)?saved.field:fields.original;
 for(const [i,n] of levels.entries()){
  size.add(new Option(n+' × '+n,String(n)));
  for(const p of [1,2]){
   const key=n+'-'+p,accent=p===1?'#83BAFF':'#83DEAC';
   const tint=t=>mix('#E7F1FC',accent,t);
   presets.original[key]={frame:tint(i<=1 ? .49 : i%2 ? .62 : .85),fill:mix(fields.original,accent,p===1 ? .28 : .16),one:tint(.49),zero:tint(.49)};
   const color=spectrum(i,p);
   presets.rainbow[key]={frame:mix(color,'#FFFFFF',.18),fill:mix(fields.rainbow,color,.24),one:color,zero:color};
   presets.gray[key]=p===1
    ?{frame:'#E5E5E5',fill:'#353535',one:'#FFFFFF',zero:'#AAAAAA'}
    :{frame:'#999999',fill:'#232323',one:'#DDDDDD',zero:'#888888'};
   const custom=presets.custom[key]={...presets.original[key]};
   for(const part of Object.keys(custom)){
    const v=saved.colors?.[key]?.[part];
    if(valid(v))custom[part]=v;
   }
  }
 }
 mode.value=Object.hasOwn(presets,saved.mode)?saved.mode:kvCatalog.classic?'original':'rainbow';
 size.value=levels.includes(Number(saved.size))?saved.size:2;
 board.value=saved.board==='2'?'2':'1';
 let part=Object.hasOwn(parts,saved.part)?saved.part:'frame';
 let hasCustom=!!saved.colors;
 const key=()=>size.value+'-'+board.value;
 const get=(n,p)=>mode.value==='original'?null:presets[mode.value][n+'-'+p];
 const original=(n,p)=>presets.original[n+'-'+p];
 const nativeMix=CSS.supports('color','color-mix(in srgb,black,white)');
 // В исходной схеме одинаковый цвет обоих битов различается яркостью в проекции.
 function projection(colors,t){
  if(colors.zero===colors.one)return mix(fields[mode.value],colors.one,.22+.78*t);
  return mix(colors.zero,colors.one,t);
 }
 const picked=(id,source='custom')=>id==='field'?fields[source]:presets[source][key()][id];
 const chips={},ranges=[],numbers=[];
 function snapshot(){
  const data={mode:mode.value,size:size.value,board:board.value,part,field:fields.custom};
  if(hasCustom)data.colors=presets.custom;
  return data;
 }
 function save(){
  if(!kvCatalog.initial)try{localStorage.setItem(storage,JSON.stringify(snapshot()))}catch{}
  host.dispatchEvent(new Event('settingchange'));
 }
 function publish(){
  document.documentElement.dataset.palette=mode.value;
  byId('color-custom').hidden=mode.value!=='custom';
  host.style.setProperty('--field-color',fields[mode.value]);
  for(const p of [1,2]){
   const colors=get(2,p)??(nativeMix?null:original(2,p));
   for(const item of ['fill','frame','one','zero']){
    const name='--cell-'+item+'-'+p;
    if(colors)host.style.setProperty(name,colors[item]);else host.style.removeProperty(name);
   }
  }
  host.dispatchEvent(new Event('palettechange'));
 }
 function sample(v,source){
  hex.removeAttribute('aria-invalid');
  if(source!==hex)hex.value=v;
  chips[part].style.setProperty('--sample',v);
  rgb(v).forEach((n,i)=>{
   if(source!==ranges[i])ranges[i].value=n;
   if(source!==numbers[i])numbers[i].value=n;
  });
 }
 function show(){
  for(const [id,b] of Object.entries(chips)){
   b.style.setProperty('--sample',picked(id));
   b.setAttribute('aria-pressed',String(id===part));
  }
  sample(picked(part));
  byId('color-status').textContent=part==='field'?'Фон всего поля':
   part==='fill'?'Заливка видна при включённом фоне шахматки.':'';
 }
 function apply(v){
  if(!valid(v)||v===picked(part)){show();return}
  if(part==='field')fields.custom=v;
  else presets.custom[key()][part]=v;
  hasCustom=true;show();save();publish();
 }
 function chip(parent,title){
  const b=document.createElement('button');
  b.type='button';b.className='color-chip';b.setAttribute('aria-label',title);
  parent.append(b);return b;
 }
 for(const [id,name] of Object.entries(parts)){
  const label=document.createElement('label');
  const b=chips[id]=chip(label,name);
  label.append(name);byId('color-parts').append(label);
  b.onclick=()=>{part=id;show();save()};
 }
 for(const v of ['#000000','#505050','#A0A0A0','#FFFFFF','#FF766E','#FFCE68','#83DEAC','#83BAFF']){
  const b=chip(byId('color-choices'),v);
  b.style.setProperty('--sample',v);b.onclick=()=>apply(v);
 }
 for(const [i,channel] of ['R','G','B'].entries()){
  const row=document.createElement('div');
  row.style.setProperty('--channel',['#FF8585','#83DEAC','#83BAFF'][i]);
  const slider=document.createElement('input'),number=document.createElement('input');
  slider.type='range';number.type='number';
  ranges.push(slider);numbers.push(number);
  for(const input of [slider,number]){
   input.min=0;input.max=255;input.step=1;
   input.setAttribute('aria-label',channel+(input===slider?' · ползунок':' · значение'));
   input.oninput=()=>{
    if(!Number.isInteger(input.valueAsNumber)||!input.validity.valid)return;
    const v=ranges.map(el=>el.valueAsNumber);v[i]=input.valueAsNumber;
    sample(toHex(v),input);
   };
   input.onchange=()=>{
    if(input.validity.valid&&Number.isInteger(input.valueAsNumber))apply(toHex(ranges.map(el=>el.valueAsNumber)));
    else show();
   };
  }
  row.append(channel,slider,number);byId('color-rgb').append(row);
 }
 const parseHex=()=>'#'+hex.value.trim().replace(/^#/,'').toUpperCase();
 hex.oninput=()=>{
  const v=parseHex();
  if(valid(v)){sample(v,hex);byId('color-status').textContent=''}else hex.setAttribute('aria-invalid','true');
 };
 function commitHex(){
  const v=parseHex();
  if(valid(v))apply(v);
  else{hex.setAttribute('aria-invalid','true');byId('color-status').textContent='Введите шесть цифр HEX, например #83BAFF.'}
 }
 hex.onchange=commitHex;
 hex.onkeydown=e=>{
  if(e.key==='Enter'){e.preventDefault();commitHex()}
  if(e.key==='Escape'){e.stopPropagation();show()}
 };
 byId('color-apply').onclick=commitHex;
 byId('color-reset').onclick=()=>apply(picked(part,'original'));
 size.onchange=board.onchange=()=>{show();save()};
 let previous=mode.value;
 mode.onchange=()=>{
  if(mode.value==='custom'&&!hasCustom){
   fields.custom=fields[previous];
   for(const [k,v] of Object.entries(presets[previous]))presets.custom[k]={...v};
   hasCustom=true;
  }
  previous=mode.value;show();save();publish();
 };
 show();publish();
 function restore(data){
  previous=mode.value=data.mode;size.value=data.size;board.value=data.board;part=data.part;
  fields.custom=data.field;hasCustom=!!data.colors;
  for(const [k,v] of Object.entries(data.colors||presets.original))presets.custom[k]={...v};
  show();publish();save();
 }
 return {snapshot,restore,get,original,nativeMix,projection,get rainbow(){return mode.value==='rainbow'},get field(){return fields[mode.value]}};
})();
