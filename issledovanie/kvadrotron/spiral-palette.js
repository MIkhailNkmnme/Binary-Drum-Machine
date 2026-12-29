// «Спираль» · Only the renderer sees these colours. The first four
// entries are indexed by the two-bit mask used by the comparison views.
const SpiralPalette=(()=>{
 'use strict';
 const editor=typeof module!=='undefined'?require('./field-palette.js'):FieldPalette;
 const {rgb,hex,dark,toHSV,fromHSV}=editor;
 const defaults={
  p00:'#526977',p01:'#ff8fb6',p10:'#62d4ff',p11:'#ffdb75',
  src0:'#91a6b2',src1:'#008a61',xor1:'#cbb1ff',
  a0:'#526977',a1:'#62d4ff',b0:'#526977',b1:'#ff8fb6',xor0:'#526977',
  zoomA:'#246484',zoomB:'#87435e',lone:'#91a6b2',
  t000:'#526977',t011:'#ff8fb6',t101:'#62d4ff',t110:'#ffdb75',
  arrowA:'#6cdaff',arrowB:'#ff94bd',baseA:'#0e2b3b',baseB:'#381f31',
  lineA:'#dcfaff',lineB:'#ffe2ef',bg:'#0b1721'
 };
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
 const resolve=saved=>editor.resolve(defaults,saved);
 function raster(list){
  return list.map(c=>new Uint32Array(new Uint8Array([...rgb(c),255]).buffer)[0]);
 }
 function compile(palette){
  const negative=palette.map(c=>hex(rgb(c).map(n=>255-n)));
  return {palette,negative,normalPixels:raster(palette),negativePixels:raster(negative),
   darkInk:new Set([...palette,...negative].filter(dark))};
 }
 function mount(view,button,storage,onChange,rowButton){
  let row=1,tab;
  const panel=editor.mount(view,button,storage,{
   id:'sp-palette',label:'Цвета спиралей',defaults,
   titles:{bits:'Биты',pairs:'Пары',arrows:'Стрелки',rows:'Строки'},
   initial:()=>rowButton.getAttribute('aria-pressed')==='true'?'rows':'bits',
   onChange:value=>onChange(compile(value)),build
  });
  const {q}=panel;
  const ordinary=document.createElement('button');
  ordinary.type='button';ordinary.className='ink-normal';ordinary.hidden=true;
  ordinary.textContent='Включён цвет строк · Вернуть обычные';
  q('.ink-list').before(ordinary);
  view.closest('dialog').addEventListener('close',()=>panel.show(false));
  function build(id,{line,hint,list,makeButton,showTab,selected}){
   tab=id;
   if(id==='bits'){
    for(const [name,key] of [['Источник','src'],['A','a'],['B','b'],['XOR','xor']])line(name,[key+'0','0'],[key+'1','1']);
    line('В +, +Δ и XOR',['zoomA','A · 0','Ноль A крупно'],['zoomB','B · 0','Ноль B крупно']);
    hint('При увеличении единицы берут цвета A и B.');
   }else if(id==='pairs'){
    line('+',...['00','01','10','11'].map(x=>['p'+x,x]));
    line('+⊕',...['000','011','101','110'].map(x=>['t'+x,x]));
    line('Без пары',['lone','Бит','Бит без пары']);
    hint('Цвет пары в «+» виден на общем плане. При увеличении видны отдельные входы. При сравнении цвет 00 означает «без изменений», 11 — «изменился». «Без пары» действует при фильтрации и в обзоре «+⊕».');
   }else if(id==='arrows'){
    line('Стрелка',['arrowA','↑ A'],['arrowB','↑ B']);
    line('Фон стрелки',['baseA','A'],['baseB','B']);
    line('Поверх бита',['lineA','A'],['lineB','B']);
    hint('В «+» стрелки появляются с кадра 1. В увеличенном XOR и «+Δ» снизу цвет показывает прежний бит, цифра — изменился ли он. Для линий поверх отдельных полей включите «Стрелки A и B» в меню «Вид».');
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
   return {bits:'a1',pairs:'p11',arrows:'arrowA',rows:'row'+(row-1)+'-1'}[id];
  }
  function syncRows(){
   const active=rowButton.getAttribute('aria-pressed')==='true';
   q('.ink-toggle')?.setAttribute('aria-pressed',String(active));
   q('.ink-normal').hidden=!active||tab==='rows'||tab==='arrows';
  }
  q('.ink-normal').onclick=()=>rowButton.click();
  new MutationObserver(syncRows).observe(rowButton,{attributes:true,attributeFilter:['aria-pressed']});
  return panel;
 }
 return {slot,rowStart,mount,resolve,compile,dark,toHSV,fromHSV};
})();
if(typeof module!=='undefined')module.exports=SpiralPalette;
