'use strict';
const $=id=>document.getElementById(id);
const field=$('field'),ctx=field.getContext('2d'),query=new URLSearchParams(location.search);
const clamp=(n,min,max)=>Math.max(min,Math.min(max,n));
const fmt=n=>n.toLocaleString('ru-RU');
const initial=()=>[[.8660254037844386,-.25,.4330127018922193],[-.5,-.4330127018922193,.75],[0,-.8660254037844386,-.5]];
const scaleOf=(v,s)=>v.map(x=>x*s);
const plus=(a,b)=>a.map((x,i)=>x+b[i]);
const norm=v=>scaleOf(v,1/Math.hypot(...v));
const cross=([x,y,z],[a,b,c])=>[y*c-z*b,z*a-x*c,x*b-y*a];
const dot=(a,b)=>a.reduce((s,x,i)=>s+x*b[i],0);
function basis(v){
  const x=norm(v[0]),z=norm(cross(x,v[1]));
  return [x,cross(z,x),z];
}
function trig(rad){
  const t=rad/(Math.PI/2);
  if(Number.isInteger(t)){
    const i=(t%4+4)%4;
    return [[1,0,-1,0][i],[0,1,0,-1][i]];
  }
  return [Math.cos(rad),Math.sin(rad)];
}
// Три кольца и грани малого куба работают как в Квадротроне.
// Поворот кольца считаем от базиса в момент захвата.
function turn(start,axis,rad){
  const [c,s]=trig(rad),out=start.slice();
  if(axis===3)return start.map(([x,y,z])=>[c*x-s*y,s*x+c*y,z]);
  const j=(axis+1)%3,k=(axis+2)%3;
  out[j]=plus(scaleOf(start[j],c),scaleOf(start[k],s));
  out[k]=plus(scaleOf(start[k],c),scaleOf(start[j],-s));
  return out;
}
function orbit(start,dx,dy){
  const length=Math.hypot(dx,dy);
  if(!length)return start;
  const a=[-dy/length,dx/length,0],[c,s]=trig(-length*.006);
  return start.map(p=>plus(plus(scaleOf(p,c),scaleOf(cross(a,p),s)),scaleOf(a,dot(a,p)*(1-c))));
}
function faceView(i,sign){
  const view=[];
  view[i]=[0,0,-sign];
  if(i===2){view[0]=[1,0,0];view[1]=cross(view[2],view[0])}
  else{view[2]=[0,-1,0];view[1-i]=i===0?cross(view[2],view[0]):cross(view[1],view[2])}
  return view;
}
function cameraFromURL(){
  const a=(query.get('camera')||'').split(',').map(Number);
  if(a.length===12&&a.every(Number.isFinite)&&a[9]>=.1&&a[9]<=1024){
    const v=[a.slice(0,3),a.slice(3,6),a.slice(6,9)];
    if(v.every(p=>Math.abs(Math.hypot(...p)-1)<1e-6)&&dot(cross(v[0],v[1]),v[2])>.99999){
      axes=basis(v);zoom=a[9];panX=a[10]*innerWidth;panY=a[11]*innerHeight;
    }
  }
}
const names={'1':'Разные оси','2':'Одна ось','3':'Антенны','4':'Каркас Зеркалиуса',all:'Три фигуры',ray:'Луч +Z'};
const fromView=query.get('mode')||(query.get('figure')==='4'?(query.get('merge')==='1'?(Number(query.get('layer'))?query.get('layer'):'4'):'all'):query.get('figure'));
let mode=Object.hasOwn(names,fromView)?fromView:'all',n=clamp(Math.trunc(Number(query.get('n')))||32,1,256);
let axes=initial(),zoom=1,panX=0,panY=0,unit=1,side=1,span=1,voxels,model,data,mask,combined,paint,cpu;
let match=query.get('match')||'all',spin=false,clock=0,raf=0,timer,grab=null;
const options=[...Combined.groups,...Combined.types.slice(1).map(v=>v.pattern)];
if(!options.includes(match))match='all';
const colors=['#6ca0c8','#71e6d9','#ff8191','#ffc273'];
const status=text=>{$('tip').textContent=text};
function persist(){
  clearTimeout(timer);
  timer=setTimeout(()=>{
    const q=new URLSearchParams({v:1,n,mode,match});
    q.set('camera',[...axes.flat(),zoom,panX/innerWidth,panY/innerHeight].join(','));
    for(const id of ['fit','frame','menger','lock'])q.set(id,Number($(id).checked));
    for(const id of ['around','speed','fade'])q.set(id,$(id).value);
    history.replaceState(null,'','?'+q);
  },130);
}
function source(n){
  if(data?.n===n)return;
  combined=model.get(n);
  const ray=Reversible.encodeRay(combined.cells);
  const restored=Reversible.decodeRay(ray);
  Reversible.verify(restored,combined.cells);
  data={n,ray,restored};
}
function selectCells(){
  const r=data.restored;
  if(mode==='all')return Combined.filter(combined.cells,match);
  if(mode==='ray'){
    const a=[];
    for(let z=0;z<=r.radius;z++)if(r.cube.has(z))a.push(0,0,z,r.cube.get(z),r.original.get(z));
    return Int16Array.from(a);
  }
  return Reversible.expand(r,Number(mode)%4);
}
function rebuild(){
  if(!model)return;
  source(n);
  const {restored:r,ray}=data;
  voxels=selectCells();
  const bound=mode==='1'||mode==='2'?2*n-1:r.radius*2+1;
  side=$('menger').checked?Menger.size(bound):bound;
  mask=$('menger').checked?{side,alpha:1-$('fade').valueAsNumber/100,solid:[]}:null;
  let max=0;
  for(let i=0;i<voxels.length;i+=5){
    const x=voxels[i],y=voxels[i+1],z=voxels[i+2];
    max=Math.max(max,x*x+y*y+z*z);
  }
  span=mask||$('frame').checked?Math.sqrt(3)*side:
    $('fit').checked&&voxels.length?2*Math.sqrt(max)+Math.sqrt(3):Math.sqrt(3)*bound;
  $('n').value=$('slider').value=n;$('prev').disabled=n===1;$('next').disabled=n===256;
  for(const b of $('modes').children)b.setAttribute('aria-pressed',String(b.dataset.view===mode));
  $('name').textContent=names[mode];
  $('stats').textContent=fmt(voxels.length/5)+' клеток · N = '+n+'\n'+
    (mode==='ray'?fmt(r.radius+1)+' позиций с пустотами':(mask?'Губка ':'Куб ')+fmt(side)+'³');
  $('categories').hidden=mode!=='all';
  for(const [i,b] of [...$('categories').querySelectorAll('button')].entries()){
    b.lastChild.textContent=fmt(combined.counts[i]);
    b.setAttribute('aria-pressed',String(match===b.dataset.match));
  }
  const choose=$('patterns');
  for(let i=1;i<=26;i++)choose.options[i].textContent=Combined.types[i].pattern+' · '+fmt(combined.hist[i]);
  choose.value=match.length===3&&!Combined.groups.includes(match)?match:'all';
  $('fadeBox').hidden=!mask;
  $('amount').textContent=$('fade').value+'%';
  $('rayStatus').textContent=fmt(ray.length)+' бит · '+fmt(r.radius+1-ray.length)+' пустых позиций. Восстановлены три фигуры и Каркас, расхождений 0.';
  $('back').href='./?v=13&arms=12&n='+n+'&figure='+(mode==='all'||mode==='ray'?4:mode)+'&match='+encodeURIComponent(match)+(mode==='4'||mode==='ray'?'&merge=1':'');
  status(voxels.length?'':'Для этого N таких клеток нет');
  persist();schedule();
}
function schedule(){if(!raf)raf=requestAnimationFrame(draw)}
function draw(t){
  raf=0;
  if(!voxels)return;
  if(spin){
    if(clock)axes=basis(turn(axes,$('around').selectedIndex,clamp(Number($('speed').value),-360,360)*Math.min(t-clock,100)*Math.PI/180000));
    clock=t;schedule();
  }
  const w=innerWidth,h=innerHeight,d=Math.min(2,devicePixelRatio);
  if(field.width!==Math.round(w*d)||field.height!==Math.round(h*d)){
    field.width=Math.round(w*d);field.height=Math.round(h*d);
  }
  ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,w,h);
  unit=zoom*Math.min(w,h)*(document.body.classList.contains('clean') ? .96 : .84)/span;
  if($('frame').checked){
    const pt=p=>[w/2+panX+unit*dot(p,axes.map(a=>a[0])),h/2+panY+unit*dot(p,axes.map(a=>a[1]))];
    ctx.beginPath();
    for(let i=0;i<3;i++)for(const a of [-side/2,side/2])for(const b of [-side/2,side/2]){
      const p=[a,b];p.splice(i,0,-side/2);ctx.moveTo(...pt(p));p[i]=side/2;ctx.lineTo(...pt(p));
    }
    ctx.strokeStyle='#385464';ctx.stroke();
  }
  if(mask)cpu??=voxelPainter(true);
  (mask?cpu:paint)(ctx,w,h,d,unit,axes,voxels,false,side,mask,panX,panY);
  if(!document.body.classList.contains('clean'))rings();
}
const svg=$('rings'),inks=['#ff8579','#8fea99','#69c3ff'];
function rings(){
  const back=[],front=[],faces=[],labels=[];
  for(let i=0;i<3;i++){
    const j=(i+1)%3,k=(i+2)%3,a=axes[i],r=65;
    const len=Math.hypot(a[0],a[1]),u=len?a[1]/len:1,v=len?-a[0]/len:0;
    const path='M'+(r*u)+' '+(r*v),tail=' '+(-r*u)+' '+(-r*v);
    const arc=' A'+r+' '+r*Math.abs(a[2])+' '+Math.atan2(v,u)*180/Math.PI+' 0 ';
    for(const near of [false,true]){
      if(!near&&!a[2])continue;
      const d=path+(a[2]?arc+Number(near===(a[2]<0)):' L')+tail;
      const lit=grab?.axis===i;
      (near?front:back).push('<g fill="none"><path d="'+d+'" stroke="'+inks[i]+'" stroke-width="'+(lit?3:1.7)+'" opacity="'+(near?1:.42)+'"/><path data-turn="'+i+'" d="'+d+'" stroke="transparent" stroke-width="13"><title>Вращать вокруг '+'XYZ'[i]+'</title></path></g>');
    }
    const corner=idx=>scaleOf(axes[idx],axes[idx][2]>0?-27:27).slice(0,2);
    const p=corner(j),q=corner(k);
    faces.push('<path data-face="'+i+'" d="M0 0L'+p+' '+plus(p,q)+' '+q+'Z" stroke="'+inks[i]+'" fill="'+inks[i]+'" fill-opacity=".43"><title>Вид вдоль '+'XYZ'[i]+'</title></path>');
    if(len>.1)labels.push('<text pointer-events="none" x="'+(78*a[0]/len)+'" y="'+(78*a[1]/len+4)+'" fill="'+inks[i]+'" text-anchor="middle" font-size="13" font-weight="bold">'+'XYZ'[i]+'</text>');
  }
  svg.innerHTML=back.join('')+faces.join('')+front.join('')+labels.join('');
  $('angles').textContent=grab?('XYZ'[grab.axis]+' · '+Math.round(grab.rad*180/Math.PI)+'°'):Math.round(zoom*100)+'%';
}
const locked=()=>$('lock').checked;
function spinning(on){
  spin=on&&!locked();clock=0;
  $('spin').setAttribute('aria-pressed',String(spin));schedule();
}
function view(v,reset=false){
  if(locked())return;
  spinning(false);axes=v;
  if(reset){panX=panY=0;zoom=1}
  schedule();persist();
}
function snap(i){
  const z=axes[i][2];
  view(faceView(i,Math.abs(z)>.999999?Math.sign(z):z>0?-1:1));
}
svg.onpointerdown=e=>{
  if(locked()||e.button!==0)return;
  const {face,turn:axis}=e.target.dataset;
  if(face!==undefined){snap(Number(face));return}
  if(axis===undefined)return;
  spinning(false);const a=Number(axis),rect=svg.getBoundingClientRect();
  const x=(e.clientX-rect.left-rect.width/2)*180/rect.width,y=(e.clientY-rect.top-rect.height/2)*180/rect.height;
  const j=axes[(a+1)%3],k=axes[(a+2)%3],det=axes[a][2];
  let angle=0;
  if(Math.abs(det)>.12)angle=Math.atan2((j[0]*y-j[1]*x)/det,(x*k[1]-y*k[0])/det);
  else angle=Math.atan2(k[2],j[2])+Math.PI;
  const tang=plus(scaleOf(j,-Math.sin(angle)),scaleOf(k,Math.cos(angle)));
  const l=Math.hypot(tang[0],tang[1])||1;
  grab={id:e.pointerId,axis:a,start:axes,x:e.clientX,y:e.clientY,rad:0,tx:tang[0]/l,ty:tang[1]/l};
  svg.setPointerCapture(e.pointerId);schedule();
};
svg.onpointermove=e=>{
  if(!grab||e.pointerId!==grab.id)return;
  const g=grab;
  g.rad=((e.clientX-g.x)*g.tx+(e.clientY-g.y)*g.ty)*.014;
  if(e.shiftKey)g.rad=Math.round(g.rad*12/Math.PI)*Math.PI/12;
  axes=basis(turn(g.start,g.axis,g.rad));schedule();
};
svg.onlostpointercapture=()=>{grab=null;schedule();persist()};
function magnify(factor,x=innerWidth/2,y=innerHeight/2){
  if(locked())return;
  const next=clamp(zoom*factor,.1,1024);
  const dx=x-innerWidth/2,dy=y-innerHeight/2;
  panX=dx+(panX-dx)*next/zoom;panY=dy+(panY-dy)*next/zoom;zoom=next;
  schedule();persist();
}
const fingers=new Map();
let drag=null,pan=false;
function gesture(move=false){
  const [a,b]=[...fingers.values()];
  drag=a?{x:a.x,y:a.y,axes,px:panX,py:panY,move,did:false}:null;
  if(b)Object.assign(drag,{x:(a.x+b.x)/2,y:(a.y+b.y)/2,d:Math.hypot(a.x-b.x,a.y-b.y)||1,zoom,did:true});
}
function inspect(x,y){
  if(!voxels||!unit)return;
  const cx=innerWidth/2+panX,cy=innerHeight/2+panY;
  const i=pickVoxel(voxels,axes,(x-cx)/unit,(y-cy)/unit,unit,2*cx,2*cy);
  if(i<0){status('');return}
  const code=voxels[i+4],bits=Combined.types[code].pattern;
  status('('+voxels.subarray(i,i+3).join(', ')+')　'+bits+' → '+Reversible.vote[code]+(mode==='all'?'':'　Бит '+voxels[i+3]));
}
field.oncontextmenu=e=>e.preventDefault();
field.onpointerdown=e=>{
  if(locked()){inspect(e.clientX,e.clientY);return}
  spinning(false);field.setPointerCapture(e.pointerId);
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  gesture(pan||e.button!==0||e.shiftKey);status('');
};
field.onpointermove=e=>{
  if(!drag||!fingers.has(e.pointerId)||locked())return;
  fingers.set(e.pointerId,{x:e.clientX,y:e.clientY});
  const [a,b]=[...fingers.values()],dx=a.x-drag.x,dy=a.y-drag.y;
  if(b){
    const f=Math.hypot(a.x-b.x,a.y-b.y)/drag.d;
    zoom=clamp(drag.zoom*f,.1,1024);
    panX=(a.x+b.x)/2-innerWidth/2+(innerWidth/2+drag.px-drag.x)*zoom/drag.zoom;
    panY=(a.y+b.y)/2-innerHeight/2+(innerHeight/2+drag.py-drag.y)*zoom/drag.zoom;
  }else{
    if(Math.hypot(dx,dy)>2)drag.did=true;
    if(drag.move){panX=drag.px+dx;panY=drag.py+dy}
    else axes=basis(orbit(drag.axes,dx,dy));
  }
  schedule();persist();
};
field.onpointerup=e=>{if(drag&&!drag.did&&e.button===0)inspect(e.clientX,e.clientY)};
field.onlostpointercapture=e=>{
  fingers.delete(e.pointerId);gesture(pan);if(drag)drag.did=true;
};
field.ondblclick=()=>view(initial(),true);
field.onwheel=e=>{e.preventDefault();magnify(Math.exp(-clamp(e.deltaY,-240,240)*.0015),e.clientX,e.clientY)};
function togglePanel(open){
  $('settings').hidden=!open;
  $('gear').setAttribute('aria-pressed',String(open));
}
function clean(){
  const hidden=document.body.classList.toggle('clean');
  if(hidden)togglePanel(false);
  $('hide').setAttribute('aria-pressed',String(hidden));schedule();
}
function setup(){
  cameraFromURL();
  for(const id of ['frame','fit','menger','lock'])if(query.has(id))$(id).checked=query.get(id)==='1';
  for(const id of ['speed','around','fade'])if(query.has(id)){
    const old=$(id).value;$(id).value=query.get(id);
    if(!$(id).value||!$(id).validity.valid)$(id).value=old;
  }
  for(const id of ['frame','fit','menger'])$(id).onchange=rebuild;
  $('lock').onchange=()=>{spinning(false);persist()};
  $('speed').onchange=()=>{$('speed').value=clamp(Number($('speed').value),-360,360);persist()};
  $('around').onchange=persist;
  $('fade').oninput=()=>{
    if(mask)mask.alpha=1-$('fade').valueAsNumber/100;
    $('amount').textContent=$('fade').value+'%';schedule();persist();
  };
  for(const b of $('modes').children)b.onclick=()=>{
    mode=b.dataset.view;
    if(!locked()&&$('fit').checked){zoom=1;panX=panY=0}
    rebuild();
  };
  const cats=$('categories');
  const chooseGroup=value=>{
    match=value;
    if(!locked()&&$('fit').checked){zoom=1;panX=panY=0}
    rebuild();
  };
  Combined.groups.forEach((group,i)=>{
    const b=document.createElement('button');b.dataset.match=group;
    b.style.setProperty('--tone',i?colors[Combined.color[i]]:'#dceff8');
    b.title=Combined.names[i];
    b.append(['Все клетки','Три равных','Равная пара','Одна фигура','Конфликт'][i],document.createElement('b'));
    b.onclick=()=>chooseGroup(group);cats.append(b);
  });
  const selector=document.createElement('select');selector.id='patterns';selector.setAttribute('aria-label','Точная тройка битов');
  selector.add(new Option('Тройка битов','all'));
  for(const t of Combined.types.slice(1))selector.add(new Option(t.pattern,t.pattern));
  selector.onchange=()=>chooseGroup(selector.value);cats.append(selector);
  $('gear').onclick=()=>togglePanel($('settings').hidden);
  $('close').onclick=()=>togglePanel(false);
  $('hide').onclick=clean;
  $('full').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen()}
    catch{status('Полный экран недоступен в этом браузере. H скрывает панели.')}
  };
  document.onfullscreenchange=()=>{$('full').setAttribute('aria-pressed',String(!!document.fullscreenElement));schedule()};
  $('saveRay').onclick=()=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(new Blob([data.ray+'\n'],{type:'text/plain'}));
    a.download='ray-'+n+'.txt';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  };
  $('loadRay').onclick=()=>$('rayFile').click();
  $('rayFile').onchange=async e=>{
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      if(file.size>4096)throw Error('Файл больше допустимой длины луча');
      const ray=(await file.text()).trim(),restored=Reversible.decodeRay(ray);
      const check=model.get(restored.n);
      Reversible.verify(restored,check.cells);
      data={n:restored.n,restored,ray};combined=check;n=restored.n;mode='4';
      $('error').textContent='';view(initial(),true);rebuild();
      status('Из луча восстановлены три фигуры и Каркас · N = '+n);
    }catch(error){model.get(n);$('error').textContent=error.message}
  };
  $('snap').onclick=()=>field.toBlob(blob=>{
    const a=document.createElement('a');a.href=URL.createObjectURL(blob);
    a.download='crosses-'+mode+'-'+n+'.png';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
  });
  for(const b of document.querySelectorAll('[data-axis]'))b.onclick=()=>snap(+b.dataset.axis);
  $('iso').onclick=()=>view([[Math.SQRT1_2,-1/Math.sqrt(6),1/Math.sqrt(3)],[-Math.SQRT1_2,-1/Math.sqrt(6),1/Math.sqrt(3)],[0,-Math.sqrt(2/3),-1/Math.sqrt(3)]]);
  $('home').onclick=()=>view(initial(),true);
  $('turnL').onclick=()=>view(turn(axes,3,-Math.PI/2));
  $('turnR').onclick=()=>view(turn(axes,3,Math.PI/2));
  $('spin').onclick=()=>spinning(!spin);
  $('pan').onclick=()=>{pan=!pan;field.classList.toggle('pan',pan);$('pan').setAttribute('aria-pressed',String(pan))};
  $('plus').onclick=()=>magnify(1.25);$('minus').onclick=()=>magnify(.8);
  let queued=0;
  function setN(value){
    cancelAnimationFrame(queued);queued=0;
    if(Number.isInteger(value))n=clamp(value,1,256);
    $('error').textContent='';rebuild();
  }
  $('prev').onclick=()=>setN(n-1);$('next').onclick=()=>setN(n+1);
  $('slider').oninput=()=>{$('n').value=$('slider').value;if(!queued)queued=requestAnimationFrame(()=>setN($('slider').valueAsNumber))};
  $('n').onchange=()=>setN($('n').valueAsNumber);
  $('n').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
  addEventListener('keydown',e=>{
    if(e.key==='Escape'){togglePanel(false);if(document.body.classList.contains('clean'))clean();return}
    if(e.target.matches('input,select')||e.altKey||e.ctrlKey||e.metaKey)return;
    const fn={KeyH:clean,KeyF:()=>$('full').click(),Home:()=>$('home').click(),Space:()=>spinning(!spin),
      ArrowRight:()=>view(orbit(axes,18,0)),ArrowLeft:()=>view(orbit(axes,-18,0)),ArrowUp:()=>view(orbit(axes,0,-18)),ArrowDown:()=>view(orbit(axes,0,18)),
      KeyX:()=>snap(0),KeyY:()=>snap(1),KeyZ:()=>snap(2),Equal:()=>magnify(1.25),Minus:()=>magnify(.8)}[e.code];
    if(fn){e.preventDefault();fn()}
  });
  addEventListener('resize',schedule);
  rebuild();
  const old=(query.get('from')||'').split(',').map(Number);
  if(!query.has('camera')&&old.length===3&&old.every(Number.isFinite)&&old[2]>0){
    const [a,b,ratio]=old,c=Math.cos(a),s=Math.sin(a),u=Math.cos(b),v=Math.sin(b);
    axes=[[c,s*v,-s*u],[s,-c*v,c*u],[0,-u,-v]];
    zoom=clamp(ratio*span/.84,.1,1024);
  }
}
async function init(){
  const read=async file=>{
    const response=await fetch(file+'.csv?v=1');
    if(!response.ok)throw Error('Не удалось открыть '+file);
    return CrossGeometry.table(await response.text());
  };
  const [{cross,line},{antenna}]=await Promise.all([read('range'),read('antennas')]);
  const tables=[cross,line,antenna];
  model=Combined.make(tables.map((s,i)=>CrossGeometry.make(i===1,s,i===2)),tables);
  try{paint=voxelPainter()}catch{paint=voxelPainter(true)}
  setup();
}
init().catch(err=>{$('name').textContent='Ошибка загрузки';status(err.message);console.error(err)});
