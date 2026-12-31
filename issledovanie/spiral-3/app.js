'use strict';
const $=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ru');
const params=new URLSearchParams(location.search);
const [,kind,depth,limit,mode,at]=location.hash.split('/');
const num=(x,min,max,d)=>x!==''&&Number.isSafeInteger(+x)?Math.max(min,Math.min(+x,max)):d;
const tones=['#57dcff','#54e49c','#ffae60','#eb8fc8'];
const names=['A₁','A₂','B₁','B₂'],pairs=['A₁B₁','A₁B₂','A₂B₁','A₂B₂'];
const state={layers:num(params.get('layers')??'',0,15,15),pairs:num(params.get('meet')??'',0,15,15),fields:num(params.get('field')??'',0,3,3)};
let step=0,model,rows,zoom=1,cx=0,cy=0,focus=-1,pin=null,drag;
let enabled=31;
try{
 const saved=localStorage.getItem('spiral-3:visible');
 if(saved!==null)enabled=num(saved,0,31,31);
}catch{}
function setWindows(mask){
 enabled=mask;focus=-1;
 try{localStorage.setItem('spiral-3:visible',enabled)}catch{}
 resize();
}
$('allWindows').onclick=$('empty').onclick=()=>setWindows(31);
const boards=['A','B','A + B','XOR','Исходная'].map((name,k)=>{
 const panel=document.createElement('section'),title=document.createElement('button'),canvas=document.createElement('canvas');
 title.textContent=name;title.title='Развернуть или свернуть поле '+name;
 title.onclick=()=>{focus=focus===k?-1:k;resize()};
 canvas.setAttribute('aria-label',name);
 const toggle=document.createElement('button');
 toggle.title='Показать или скрыть · '+name;
 toggle.textContent=['A','B','A+B','XOR','Исх.'][k];
 toggle.style.setProperty('--c',['#77d9ff','#ffbc77','#dbabff','#ffe081','#74ebba'][k]);
 toggle.onclick=()=>setWindows((focus>=0?1<<focus:enabled)^(1<<k));
 panel.append(title,canvas);
 const method=k===4?'prepend':'append';
 $('views')[method](panel);$('windows')[method](toggle);
 return {panel,canvas,title,toggle,ctx:canvas.getContext('2d'),image:document.createElement('canvas')};
});
const filters=[];
function controls(key,labels,hints,colors){
 labels.forEach((label,i)=>{
   const b=document.createElement('button');b.title=hints[i];b.style.setProperty('--c',colors[i]);
   b.textContent=label;b.onclick=()=>{state[key]^=1<<i;update()};
   $(key).append(b);filters.push({key,b,i,label});
 });
}
controls('layers',names,names.map((s,i)=>s+' · '+(i%2?'чётные':'нечётные')+' ряды источника'),tones);
controls('pairs',pairs,pairs.map(s=>s+' · число встреч на выбранной части поля. Нажатие скрывает пару.'),['#94eaff','#efb5ff','#ffd995','#baf6bf']);
controls('fields',['X+Y 0','X+Y 1'],['Чётные клетки поля, включая центр','Нечётные клетки поля'],['#82caff','#ffc66c']);
for(const el of document.querySelectorAll('button')){
 const span=document.createElement('span');span.textContent=el.textContent;
 el.replaceChildren(span);el.className='control';
}
function setLabel(el,text){if(el.firstChild.textContent!==text)el.firstChild.textContent=text}
function active(el,on){el.classList.toggle('on',on);el.setAttribute('aria-pressed',on)}
function customRows(){
 try{return JSON.parse(localStorage.getItem('spiral-3:rows'))||['1001100']}catch{return ['1001100']}
}
let displayA,displayB;
function load(n,take,frame=0){
 stop();
 const s=$('source').value,custom=s==='custom';
 const saved=custom?customRows():null;
 const max=s==='fib'?2048:s==='serp-carpet'?5:custom?saved.length:1024;
 n=num(n,1,max,s==='serp-carpet'?3:custom?max:512);
 rows=custom?saved.slice(0,n):s==='fib'?zzFibonacciRows(n):s==='initial'?KvSearchSource.extend(ZZ_INITIAL_ROWS.slice(0,n),n):KvSearchSource.sierpinski(s,n);
 $('sizeLabel').textContent=s==='serp-carpet'?'Порядок':'Рядов';
 $('rows').max=max;$('rows').value=n;syncRows();
 const total=rows.reduce((sum,s)=>sum+s.length,0);
 $('take').max=total;
 model=SpiralBoards.build(rows,num(take,1,total,total),$('axis').value);
 displayA=new Uint8Array(model.count);displayB=new Uint8Array(model.count);
 $('take').value=model.count;

 step=num(frame,0,model.count-1,0);
 makeSource();
 for(const [k,b] of boards.entries()){
   if(k===4)continue;
   b.image.width=k===2?model.side*2:model.side;b.image.height=model.side;
   b.raster=b.image.getContext('2d');b.data=b.raster.createImageData(b.image.width,model.side);
   b.pixels=new Uint32Array(b.data.data.buffer);
 }
 pin=null;cx=cy=0;zoom=1;update();
}
function save(){
 const hash='#spiral/'+[$('source').value,$('rows').value,model.count,transport.mode,step].join('/');
 const url=new URL(location.href);
 url.hash=hash;
 for(const [key,v] of Object.entries({layers:state.layers,meet:state.pairs,field:state.fields,bAxis:$('axis').value,stride:transport.stride}))url.searchParams.set(key,v);
 if(location.href!==url.href)history.replaceState(null,'',url);
 for(const [id,base] of [['v0','../spiral-0/'],['v1','../kvadrotron/']]){
   $(id).href=base+'?bAxis='+$('axis').value+(['custom','serp-down'].includes($('source').value)&&($('source').value==='custom'||id==='v0')?'#spiral':hash);
 }
}
function color(hex,f){
 const v=parseInt(hex.slice(1),16);
 return (255<<24)|(Math.round((v&255)*f)<<16)|(Math.round((v>>8&255)*f)<<8)|Math.round((v>>16)*f);
}
const inks=tones.map(c=>[color(c,.32),color(c,1)]),xorInk=[color('#577493',1),color('#ffdf81',1)];
function update(){
 const {a,b,bits,row,type,visible,count}=model;
 transport.set(count,step);
 const both=transport.mode==='both';
 const stats=model.frame(step,{...state,both});
 const compare=transport.compare!=='off',delta=transport.compare==='zero'?step:1;
 const flip=Number(transport.mono),negative=transport.rgb?0xffffff:0;
 if(compare)stats.xor.fill(0);
 for(const ctrl of filters){
   const {b,key,i,label}=ctrl;active(b,!!(state[key]&(1<<i)));
   if(key==='pairs')setLabel(b,label+' · '+fmt(stats.groups[i]));
 }
 const [A,B,AB,X]=boards.map(v=>v.pixels);
 for(let p=0;p<a.length;p++){
   const mask=visible[p],i=a[p],j=b[p];
   const av=bits[i]^(compare?bits[(i+count-(both?delta:0))%count]:0);
   const bv=bits[j]^(compare?bits[(j+delta)%count]:0);
   if(compare&&mask===3)stats.xor[av^bv]++;
   if(i>=0)displayA[i]=av;
   if(j>=0)displayB[j]=bv;
   AB[2*p]=A[p]=mask&1?inks[(row[i]-1)&1][av^flip]^negative:0;
   AB[2*p+1]=B[p]=mask&2?inks[2+((row[j]-1)&1)][bv^flip]^negative:0;
   X[p]=mask===3?xorInk[av^bv^flip]^negative:0;
 }
 for(const v of boards)if(v.raster)v.raster.putImageData(v.data,0,0);
 $('stats').textContent='Видно пар '+fmt(stats.xor[0]+stats.xor[1])+'　·　XOR 0  '+fmt(stats.xor[0])+'　·　XOR 1  '+fmt(stats.xor[1])+'　·　Только A  '+fmt(stats.single[0])+'　·　Только B  '+fmt(stats.single[1])+'　·　'+model.side+' × '+model.side;
 draw();
 if(!transport.playing)save();
}
function resize(){
 const views=$('views');
 const shown=boards.filter(({panel,toggle,title},k)=>{
   const on=focus<0?!!(enabled&(1<<k)):focus===k;
   panel.hidden=!on;active(toggle,on);
   title.setAttribute('aria-expanded',String(focus===k));
   return on;
 });
 const count=shown.length;
 $('empty').hidden=!!count;
 if(!count)return;
 // Раскладка заполняет окно. Пропорции самих ячеек не меняются.
 const w=views.clientWidth,h=views.clientHeight;
 let best=0,cols=1;
 for(let c=1;c<=count;c++){
   const r=Math.ceil(count/c);
   const score=Math.min(w/c,h/r-($('controls').hidden?0:26));
   if(score>best){cols=c;best=score}
 }
 const lines=Math.ceil(count/cols);
 views.style.gridTemplateColumns='repeat(12,minmax(0,1fr))';
 views.style.gridTemplateRows='repeat('+lines+',minmax(0,1fr))';
 const ordered=Array.from(views.querySelectorAll('section:not([hidden])'));
 let n=0;
 for(let line=1;line<=lines;line++){
   const num=Math.ceil((count-n)/(lines-line+1));
   for(let j=0;j<num;j++){
     const panel=ordered[n++];
     panel.style.gridRow=line;
     panel.style.gridColumn=(1+Math.round(12*j/num))+' / '+(1+Math.round(12*(j+1)/num));
   }
 }
 for(const {canvas} of shown){
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(canvas.width!==w)canvas.width=w;
   if(canvas.height!==h)canvas.height=h;
 }
 draw();
}
// Исходный список не меняется при движении спиралей. Нули имеют фон, вне строки фон прозрачный.
const sourceView={zoom:1,x:0,y:0,hover:null};
function makeSource(){
 const {image}=boards[4];
 const width=Math.max(...rows.map(s=>s.length));
 Object.assign(sourceView,{width,zoom:1,x:0,y:0,hover:null});
 image.width=Math.min(width,8192);image.height=rows.length;
 const ctx=image.getContext('2d'),data=ctx.createImageData(image.width,image.height);
 const pixels=new Uint32Array(data.data.buffer);
 rows.forEach((s,r)=>{
   const start=Math.floor((width-s.length)/2);
   for(let j=0;j<s.length;j++){
     const x=Math.floor((start+j)*image.width/width);
     pixels[r*image.width+x]=inks[r&1][+s[j]];
   }
 });
 ctx.putImageData(data,0,0);
}
function sourceGeometry(){
 const {width:w,height:h}=boards[4].canvas;
 const {width,zoom,x,y}=sourceView;
 const u=zoom*Math.min(w/width,h/rows.length);
 return {w,h,u,left:w/2-(width/2+x)*u,top:h/2-(rows.length/2+y)*u};
}
function drawSource(){
 const {canvas,ctx,image,panel}=boards[4];
 if(panel.hidden)return;
 const {width,hover}=sourceView;
 const {w,h,u,left,top}=sourceGeometry();
 if(!u)return;
 ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=false;
 ctx.drawImage(image,left,top,u*width,u*rows.length);
 if(u>=12){
   ctx.font='bold '+Math.min(26,Math.floor(u*.62))+'px monospace';
   ctx.textAlign='center';ctx.textBaseline='middle';
   for(let r=Math.max(0,Math.floor(-top/u));r<Math.min(rows.length,(h-top)/u);r++){
     const s=rows[r],start=Math.floor((width-s.length)/2);
     for(let j=Math.max(0,Math.floor(-left/u)-start);j<Math.min(s.length,(w-left)/u-start);j++){
       ctx.fillStyle=s[j]==='1'?'#061923':'#dbecff';
       ctx.fillText(s[j],left+(start+j+.5)*u,top+(r+.5)*u);
     }
   }
 }
 if(hover){
   const {x,r}=hover;
   ctx.strokeStyle='white';ctx.lineWidth=1.5;
   ctx.strokeRect(left+x*u,top+r*u,u,u);
 }
}
function bindSource(){
 const {canvas}=boards[4],v=sourceView;
 let pan;
 function limit(){
   v.x=Math.max(-v.width/2,Math.min(v.width/2,v.x));
   v.y=Math.max(-rows.length/2,Math.min(rows.length/2,v.y));
   if(v.zoom===1)v.x=v.y=0;
 }
 canvas.onwheel=e=>{
   e.preventDefault();
   const {w,h,u}=sourceGeometry(),old=v.zoom;
   v.zoom=Math.max(1,Math.min(65536,old*Math.pow(1.2,-Math.sign(e.deltaY))));
   v.x+=(e.offsetX-w/2)*(1-old/v.zoom)/u;v.y+=(e.offsetY-h/2)*(1-old/v.zoom)/u;
   v.hover=null;limit();drawSource();
 };
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);pan={x:e.clientX,y:e.clientY,cx:v.x,cy:v.y}};
 canvas.onlostpointercapture=canvas.onpointercancel=canvas.onpointerup=()=>pan=null;
 canvas.onpointermove=e=>{
   const {u,left,top}=sourceGeometry();
   if(pan){
     v.x=pan.cx-(e.clientX-pan.x)/u;v.y=pan.cy-(e.clientY-pan.y)/u;limit();v.hover=null;
   }else{
     const x=Math.floor((e.offsetX-left)/u),r=Math.floor((e.offsetY-top)/u);
     const j=rows[r]?x-Math.floor((v.width-rows[r].length)/2):-1;
     v.hover=rows[r]?.[j]?{x,r,j}:null;
   }
   draw();
 };
 canvas.onpointerleave=()=>{v.hover=null;draw()};
}
bindSource();
function geometry(canvas){
 const {width:w,height:h}=canvas;
 const u=zoom*Math.min(w,h)/model.side;
 return {u,w,h,x:w/2-cx*u,y:h/2-cy*u};
}
function draw(){
 if(!model)return;
 const {a,b,bits,row,visible,side,radius:r}=model;
 boards.forEach(({panel,canvas,ctx,image},k)=>{
   if(panel.hidden)return;
   if(k===4){drawSource();return}
   const {u,w,h,x,y}=geometry(canvas);
   if(!u)return;
   const left=x-u*side/2,top=y-u*side/2;
   ctx.clearRect(0,0,w,h);ctx.imageSmoothingEnabled=false;
   ctx.drawImage(image,left,top,u*side,u*side);
   if(u>=(k===2?21:13)){
     ctx.font='bold '+Math.min(28,Math.floor(u*(k===2 ? .49 : .65)))+'px monospace';
     ctx.textAlign='center';ctx.textBaseline='middle';
     const digit=(val,dx,dy)=>{ctx.fillStyle=val?'#041621':'#d7edfa';ctx.fillText(val,dx,dy)};
     for(let j=Math.max(0,Math.floor(-top/u));j<Math.min(side,(h-top)/u);j++)
       for(let i=Math.max(0,Math.floor(-left/u));i<Math.min(side,(w-left)/u);i++){
         const p=j*side+i,dx=x+(i-r)*u,dy=y+(j-r)*u,m=visible[p];
         if((k===0||k===2)&&(m&1))digit(displayA[a[p]],dx-(k===2?u/4:0),dy);
         if((k===1||k===2)&&(m&2))digit(displayB[b[p]],dx+(k===2?u/4:0),dy);
         if(k===3&&m===3)digit(displayA[a[p]]^displayB[b[p]],dx,dy);
       }
   }
   if(pin!=null){
     const d=Math.max(u,6);ctx.strokeStyle='#fff';ctx.lineWidth=1.5;
     ctx.strokeRect(x+(pin%side-r)*u-d/2,y+(Math.floor(pin/side)-r)*u-d/2,d,d);
   }
 });
 if(sourceView.hover&&!boards[4].panel.hidden){
   const {r,j}=sourceView.hover;
   $('cell').textContent='Исходная · ряд '+(r+1)+' · бит '+(j+1)+' = '+rows[r][j];
   return;
 }
 const p=pin??(side*side-1)/2,i=a[p],j=b[p];
 const desc=(id,layer)=>id<0?(layer?'B':'A')+' · пусто':names[layer+((row[id]-1)&1)]+' · ряд '+row[id]+' · №'+(id+1)+' = '+(layer?displayB:displayA)[id];
 $('cell').textContent='X '+(p%side-r)+'　Y '+(Math.floor(p/side)-r)+'　·　'+desc(i,0)+'　/　'+desc(j,2)+'　·　XOR '+(visible[p]===3?displayA[i]^displayB[j]:'—')+(visible[p]!==3?'　(исходные биты)':'');
}
function stop(){transport.stop()}
function jump(n){
 step=((n%model.count)+model.count)%model.count;update();
}
$('reset').onclick=()=>{Object.assign(state,{layers:15,pairs:15,fields:3});update()};
$('fit').onclick=()=>{
 cx=cy=0;zoom=1;Object.assign(sourceView,{x:0,y:0,zoom:1,hover:null});draw();
};
function scaleFields(factor){
 zoom=Math.min(256,Math.max(1,zoom*factor));
 sourceView.zoom=Math.min(65536,Math.max(1,sourceView.zoom*factor));
 if(zoom===1)cx=cy=0;
 if(sourceView.zoom===1)sourceView.x=sourceView.y=0;
 draw();
}
$('plus').onclick=()=>scaleFields(1.25);
$('minus').onclick=()=>scaleFields(.8);
function showInfo(open){
 $('details').hidden=!open;
 active($('info'),open);
 $('info').setAttribute('aria-expanded',String(open));
 try{localStorage.setItem('spiral-3:info',open?'1':'0')}catch{}
}
function onlyFields(on){
 $('controls').hidden=on;
 $('sp-transport').hidden=on||!$('togglePlayer').classList.contains('on');
 $('restore').hidden=!on;
 document.body.classList.toggle('fieldsOnly',on);
 try{localStorage.setItem('spiral-3:wide',on?'1':'0')}catch{}
 resize();
}
$('info').onclick=()=>showInfo($('details').hidden);
$('hideInfo').onclick=()=>showInfo(false);
$('wide').onclick=()=>onlyFields(true);
$('restore').onclick=()=>onlyFields(false);
document.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||$('editor').open)return;
 if(!$('details').hidden)showInfo(false);
 else if($('controls').hidden)onlyFields(false);
 else if(focus>=0){focus=-1;resize()}
});
$('digits').onclick=()=>{
 const canvas=boards.find(b=>!b.panel.hidden)?.canvas;
 if(!canvas)return;
 if(!boards[4].panel.hidden){
   const v=sourceView;
   v.zoom=v.zoom===1?Math.max(2,28/sourceGeometry().u):1;
   v.x=v.y=0;
   if(boards[4].canvas===canvas){drawSource();return}
 }
 zoom=zoom===1?Math.max(2,28*model.side/Math.min(canvas.width,canvas.height)):1;
 cx=zoom===1?0:pin==null?cx:pin%model.side-model.radius;
 cy=zoom===1?0:pin==null?cy:Math.floor(pin/model.side)-model.radius;draw();
};

$('axis').onchange=()=>load(+$('rows').value,model.count,step);
$('rows').onchange=()=>load(+$('rows').value);
const syncRows=rowStepper($('rows'),$('rowsLess'),$('rowsMore'),$('rows').onchange);
$('take').onchange=()=>load(+$('rows').value,+$('take').value);
$('source').onchange=()=>{load();if($('source').value==='custom')$('edit').click()};
$('edit').onclick=()=>{stop();save();$('words').value=rows.join('\n');$('error').textContent='';$('editor').showModal()};
$('close').onclick=()=>$('editor').close();
$('form').onsubmit=e=>{
 e.preventDefault();
 const list=$('words').value.split(/\r?\n/).map(s=>s.replace(/[\s,;–—-]+/g,'')).filter(Boolean);
 if(!list.length||list.length>2048||list.join('').length>524288||list.some(s=>/[^01]/.test(s))){
   $('error').textContent='Нужны 0 и 1, до 2 048 строк и 524 288 битов.';return;
 }
 try{localStorage.setItem('spiral-3:rows',JSON.stringify(list))}catch{$('error').textContent='Не удалось сохранить строки';return}
 $('editor').close();$('source').value='custom';load();
};
for(const {canvas} of boards.slice(0,4)){
 const point=e=>{
   const rect=canvas.getBoundingClientRect(),{u,x,y}=geometry(canvas);
   return [(e.clientX-rect.left-x)/u,(e.clientY-rect.top-y)/u];
 };
 const constrain=()=>{cx=Math.max(-model.radius,Math.min(model.radius,cx));cy=Math.max(-model.radius,Math.min(model.radius,cy))};
 canvas.onwheel=e=>{
   e.preventDefault();const [x,y]=point(e);
   zoom=Math.min(256,Math.max(1,zoom*Math.pow(1.2,-Math.sign(e.deltaY))));
   const [nx,ny]=point(e);cx+=x-nx;cy+=y-ny;
   if(zoom===1)cx=cy=0;constrain();draw();
 };
 canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,cx,cy}};
 canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=()=>drag=null;
 canvas.onpointermove=e=>{
   if(drag){const {u}=geometry(canvas);cx=drag.cx-(e.clientX-drag.x)/u;cy=drag.cy-(e.clientY-drag.y)/u;constrain()}
   const [x,y]=point(e).map(v=>Math.floor(v+.5)),r=model.radius;
   pin=Math.abs(x)>r||Math.abs(y)>r?null:(y+r)*model.side+x+r;draw();
 };
}
$('source').value=kind||'serp';if(!$('source').value)$('source').value='serp';
$('axis').value=SpiralAxis.get(params.get('bAxis')).id;
const transport=mountSpiralPlayer($('sp-transport'),{
 key:'spiral-3',mode:mode==='mirror'?'mirror':'both',stride:num(params.get('stride')??'',1,10000000,1),
 seek:jump,paint:update,save,zoom:()=>$('digits').click(),info:()=>$('info').click(),all:()=>setWindows(31)
});
function showPlayer(show){
 $('sp-transport').hidden=!show;active($('togglePlayer'),show);
 try{localStorage.setItem('spiral-3:player',show?'1':'0')}catch{}
}
$('togglePlayer').onclick=()=>showPlayer($('sp-transport').hidden);
try{showPlayer(localStorage.getItem('spiral-3:player')!=='0')}catch{}
load(depth,limit,at);
try{
 if(localStorage.getItem('spiral-3:info')==='1')showInfo(true);
 if(localStorage.getItem('spiral-3:wide')==='1')onlyFields(true);
}catch{}
new ResizeObserver(resize).observe($('views'));
resize();
