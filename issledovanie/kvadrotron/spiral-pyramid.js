// Exact cross-sections of the parallel ABCDEF pyramid in nesting.js.
// Coordinates are cell centres in edge units. The tip is at (0,0,0).
const SpiralPyramid=(()=>{
 'use strict';
 function members(x,y,z){
  if(Math.max(Math.abs(x),Math.abs(z))>y)return '';
  const a=(x+y)&1,b=(z+y)&1;
  if(a===b)return a?'B':'A';
  if(b)return x===-y?'C':x===y?'D':'CD';
  return z===-y?'E':z===y?'F':'EF';
 }
 // The first layer containing a column gives the one-to-one shell.
 // Other cross-sections refer to the same source address, not new bits.
 function position(side,p){
  const r=(side-1)/2,x=p%side-r,z=Math.floor(p/side)-r;
  return [x,Math.max(Math.abs(x),Math.abs(z)),z];
 }
 function address(side,x,z){
  const r=(side-1)/2;
  return Math.max(Math.abs(x),Math.abs(z))>r?-1:(z+r)*side+x+r;
 }
 function compare(side,phases){
  const r=(side-1)/2,groups=phases.tiles(side,'pack-abcd',0,'all','both');
  const degree=new Uint8Array(side*side);
  for(const t of groups)for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
   const p=t.at(i,j);
   if(p>=0)degree[p]+=t.branches.length;
  }
  const rows=Array.from({length:4},()=>[0,0,0,0,0,0]);
  for(let p=0;p<degree.length;p++){
   const col=p%side,row=Math.floor(p/side);
   const v=rows[(col&1)+2*(row&1)],shared=members(col-r,r,row-r).length>1;
   v[0]++;v[1]+=Number(shared);v[2]+=Number(degree[p]>1);
   v[3]+=Number(shared&&degree[p]>1);v[4]+=Number(degree[p]===2);v[5]+=Number(degree[p]===4);
  }
  let total=0,shared=0;
  for(let y=0;y<=r;y++){total+=(2*y+1)**2;shared+=2*y*(y-1)}
  return {degree,rows,sum:rows.reduce((a,v)=>a.map((n,i)=>n+v[i])),total,shared};
 }
 // Depth d starts after the first d complete shells, exactly as in
 // PyramidSearch.geometry. A filter changes visibility only. The stream
 // repeats after count bits, preserving empty slots on the outer shell.
 function stream({side,slots,reflect,bits,count,step,motion},offsets){
  const h=(side+1)/2;
  const start=Array.from({length:h},(_,d)=>offsets(h)-offsets(h-d));
  function index(p,depth,second){
   const i=slots[second?reflect(p):p];
   if(i<0)return -1;
   const shift=second?-step:motion==='both'?step:0;
   return (start[depth]+i+shift+count)%count;
  }
  function read(p,depth,plane){
   const i=index(p,depth,false),a=i<0?-1:+bits[i];
   if(plane===1)return a;
   const j=index(p,depth,true),b=j<0?-1:+bits[j];
   if(plane===2)return b;
   if(plane===4)return a<0||b<0?-1:a^b;
   if(a<0&&b<0)return -1;
   return (a<0?'·':String(a))+(b<0?'·':String(b));
  }
  return {index,read,start};
 }
 // Look down each column from the cut. For a restricted model the
 // first remaining cube can be deeper, e.g. when A is turned off.
 function cut(side,level,mask,accept){
  const r=(side-1)/2,area=side*side;
  const top=new Int32Array(area).fill(-1);
  for(let p=0;p<area;p++){
   const x=p%side-r,z=Math.floor(p/side)-r;
   let y=Math.max(level,Math.abs(x),Math.abs(z));
   // Without a mask the membership alternates every two levels below
   // the rim. With a mask, an arbitrary number of rows may be hidden.
   const end=mask?r:Math.min(r,y+2);
   while(y<=end&&((mask&&!mask[y*area+p])||(accept&&!accept(x,y,z,p))))y++;
   if(y>end)continue;
   if(y<=r)top[p]=y;
  }
  return top;
 }
 return {members,position,address,compare,stream,cut};
})();
if(typeof module!=='undefined')module.exports=SpiralPyramid;

function mountSpiralPyramid(view,host){
 'use strict';
 const box=document.createElement('dialog');
 box.id='sp-pyramid';box.setAttribute('aria-label','Пирамида ABCDEF');
 box.innerHTML=`
 <div class="py-top"><strong>ABCDEF <small>· Пирамида</small></strong><output></output>
 <button data-field title="Перейти в плоскую Спираль на том же кадре">К полю</button>
 <button data-home title="Вернуть исходный ракурс">⌂</button>
 <button data-close title="Вернуться к полю Спирали">×</button></div>
 <div class="py-content">
  <div class="py-scene">
   <canvas tabindex="0" aria-label="Трёхмерная пирамида. Тяните для вращения, колесо меняет масштаб, нажмите на клетку для просмотра"></canvas>
   <div class="py-hint"></div>
   <div class="py-flat"><span></span><canvas aria-label="Плоская Спираль на том же кадре"></canvas></div>
   <div class="py-zoom"><button data-minus title="Уменьшить">−</button><button data-plus title="Увеличить">+</button></div>
  </div>
  <aside>
   <div class="py-player">
    <div class="py-row">
     <button data-py-back title="Назад на выбранный шаг · ←" aria-label="Предыдущий кадр">◀</button>
     <button data-py-play title="Пуск или пауза · Пробел" aria-pressed="false">▶ Пуск</button>
     <button data-py-next title="Вперёд на выбранный шаг · →" aria-label="Следующий кадр">▶</button>
     <input type="number" data-py-frame min="0" aria-label="Кадр Спирали">
    </div>
    <input data-py-seek type="range" min="0" aria-label="Перейти к кадру">
    <div class="py-speed"><span></span><input data-py-speed type="range" min="0" max="117" aria-label="Скорость Спирали">
     <span>Шаг</span><input type="number" data-py-stride min="1" aria-label="Битов за шаг"></div>
    <div class="py-row"><button data-py-motion="both">Навстречу</button><button data-py-motion="mirror">Только B</button></div>
    <div class="py-source"></div>
   </div>
   <div class="py-row"><button data-mode="volume" title="Снять верхние ряды и увидеть продолжение потока внутри">Объём</button><button data-mode="frame">Каркас</button><button data-mode="shell">Биты</button><button data-mode="slice">Слой</button></div>
   <div class="py-row"><button data-plane="1">A</button><button data-plane="2">B</button><button data-plane="3">A+B</button><button data-plane="4">XOR</button></div>
   <label><span></span><input data-py-level type="range" min="0" step="1" aria-label="Нижний слой"></label>
   <div class="py-row py-letters"></div>
   <div class="py-row"><button data-filter="all">Все</button><button data-filter="pair">Общие 3D</button><button data-filter="branch">Общие 2D</button></div>
   <div class="py-find"></div>
   <div class="py-description"></div>
   <section><h3>Общие ячейки всей пирамиды</h3><div class="py-table"></div>
    <p>3D — основание пирамиды. 2D — ветви C–F из обоих стартов до края. «Обе» — адрес общий в каждой модели.</p>
    <div class="py-stats"></div>
   </section>
   <div class="py-key"></div>
  </aside>
 </div>`;
 view.append(box);
 const q=s=>box.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d'),slide=q('[data-py-level]');
 const flat=q('.py-flat canvas'),flatCtx=flat.getContext('2d');
 const control=name=>q('[data-py-'+name+']');
 const frameInput=control('frame'),seek=control('seek'),speed=control('speed'),stride=control('stride'),play=control('play');
 let state,flow,selection,top,projection;
 const {members,address,position,compare}=SpiralPyramid;
 const letters='ABCDEF',colors=kvCatalog.abcdef.pieceColors;
 const labels={A:'центр',B:'сосед',C:'−X',D:'+X',E:'−Z',F:'+Z'};
 const tint=m=>m==='CD'?'#ffa887':m==='EF'?'#e8ceff':colors[letters.indexOf(m)];
 let side,r,stats,mode='shell',plane=1,filter='all',level,selected=null;
 let yaw=.66,tilt=.41,zoom=1,drag,ticket=0,points=[],active=new Set(letters),matches;
 const live=mountVolumeSearch(box,{
  capture:host.capture,play:host.play,pause:host.pause,seek:host.seek,plane:()=>plane,
  options:()=>({active:[...active].join(''),filter,selection,separate:!!selection?.separate,
   degree:filter==='branch'?stats.degree:null}),
  redraw:schedule,showHit:host.schedule,words:host.words,
  mark(hit){
   level=Math.min(...hit.cells.map(p=>p.y));slide.value=level;
   selected=null;
   const [x,y,z]=hit.vector;
   const depth=(x*Math.sin(yaw)+z*Math.cos(yaw))*Math.cos(tilt)-y*Math.sin(tilt);
   if(depth*depth>.7*(x*x+y*y+z*z)){yaw+=Math.PI/2;tilt=.45}
   change();
  }
 });
 for(const ch of letters){
  const el=document.createElement('button');el.dataset.letter=ch;el.title=ch+' · '+labels[ch];el.textContent=ch;
  el.style.setProperty('--tone',tint(ch));q('.py-letters').append(el);
 }
 function table(){
  const row=(name,v)=>'<tr><th>'+name+'</th>'+v.slice(0,4).map(x=>'<td>'+x+'</td>').join('')+'</tr>';
  q('.py-table').innerHTML='<table><thead><tr><th>Фаза</th><th>Клеток</th><th>3D</th><th>2D</th><th>Обе</th></tr></thead><tbody>'+
   stats.rows.map((v,i)=>row(i+1,v)).join('')+'</tbody><tfoot>'+row('Все',stats.sum)+'</tfoot></table>';
  q('.py-stats').innerHTML='Ветви 2D · в двух <b>'+stats.sum[4]+'</b> · в четырёх <b>'+stats.sum[5]+'</b><br>Весь объём · <b>'+stats.total+'</b> позиций<br>Общих <b>'+stats.shared+'</b> · C∩D и E∩F по '+stats.shared/2;
 }
 const read=(p,depth=0)=>flow.read(p,depth,plane);
 const pathDepth=(p,y)=>mode==='volume'?y-Math.max(Math.abs(p%side-r),Math.abs(Math.floor(p/side)-r)):0;
 function sync(){
  const raw=host.capture(),changed=side!==raw.side;
  if(changed)live.reset();
  state=live.frame(raw);
  flow=SpiralPyramid.stream(state,PyramidSearch.offsets);
  if(changed){
   side=state.side;r=(side-1)/2;selection=null;selected=null;
   stats=compare(side,SpiralPhases);table();
   level=mode==='volume'?Math.min(level,r):r;slide.max=r;slide.value=level;
  }
  const hadMatch=matches?.size;
  matches=new Set(state.hit?.cells||[]);
  if(changed||hadMatch&&!matches.size)change();
  const {step,count,playing}=state;
  q('output').textContent='Кадр '+step+' / '+(count-1)+'　·　'+side+' × '+side;
  play.textContent=playing?'Ⅱ Пауза':'▶ Пуск';
  play.setAttribute('aria-pressed',String(playing));
  for(const el of [seek,frameInput,play,control('back'),control('next'),stride])el.disabled=count<=1;
  stride.disabled=count<=1||!!state.cycle;
  frameInput.max=seek.max=count-1;seek.value=step;
  stride.max=Math.max(1,count-1);
  if(document.activeElement!==frameInput)frameInput.value=step;
  if(document.activeElement!==stride)stride.value=state.stride;
  speed.value=state.speed;
  q('.py-speed span').textContent=state.delay;
  for(const el of box.querySelectorAll('[data-py-motion]'))el.setAttribute('aria-pressed',String(el.dataset.pyMotion===state.motion));
  updateSource();
 }
 function updateSource(){
  q('.py-source').textContent=state.source+' · '+state.count+' бит · B '+state.axis+
   (selection&&mode==='volume'?' · '+selection.label+' · '+selection.count+' куб.':'');
 }
 function refresh(){
  if(!box.open)return;
  if(ticket)cancelAnimationFrame(ticket);
  sync();live.update(state);draw();
 }
 function inset(){
  const n=side;
  if(flat.width!==n||flat.height!==n)flat.width=flat.height=n;
  const image=flatCtx.createImageData(n,n);
  for(let p=0;p<n*n;p++){
   const rgb=inkOf('',read(p));
   image.data[4*p]=rgb>>16;image.data[4*p+1]=(rgb>>8)&255;
   image.data[4*p+2]=rgb&255;image.data[4*p+3]=255;
  }
  flatCtx.putImageData(image,0,0);
  q('.py-flat span').textContent='Спираль · '+['','A','B','A+B','XOR'][plane];
 }
 function membership(x,y,z,p){
  if(mode==='volume'&&selection)return selection.parts[selection.mask[y*side*side+p]];
  return members(x,y,z);
 }
 const print=v=>v===-1?'·':String(v);
 function change(){
  updateSource();
  q('.py-find').hidden=mode!=='volume';
  for(const key of ['mode','filter','plane','letter'])for(const el of box.querySelectorAll('[data-'+key+']')){
   const v=el.dataset[key];
   el.setAttribute('aria-pressed',String(key==='letter'?active.has(v):v===String({mode,plane,filter}[key])));
  }
  q('[data-letter=B]').disabled=mode==='shell';
  q('[data-letter=B]').title=mode==='shell'?'B находится внутри пирамиды · выберите «Каркас» или «Слой»':'B · сосед';
  if(mode==='volume'){
   const accept=(x,y,z,p)=>{
    const m=membership(x,y,z,p);
    return filter==='pair'?m.length===2&&active.has(m[0])&&active.has(m[1]):active.has(m[0])||active.has(m[1]);
   };
   top=SpiralPyramid.cut(side,level,selection?.mask,active.size===6&&filter!=='pair'?null:accept);
  }
  slide.setAttribute('aria-label',mode==='volume'?'Верхний видимый слой':'Нижний слой');
  q('label span').textContent=(mode==='volume'?'Срез · ряд ':'Слой ')+(level+1)+' из '+(r+1)+'　·　'+(2*level+1)+' × '+(2*level+1);
  q('.py-description').textContent=mode==='volume'?
   'Сдвиньте срез вниз, чтобы открыть внутренние ряды. После поверхности поток продолжается от B под вершиной. В конце он повторяется.'+
   (selection?' Выбор Кватроскопа действует в объёме.':''):mode==='frame'?'Цвет показывает часть пирамиды на выбранном слое. Парные позиции C∩D и E∩F показаны по одному разу.':
   mode==='shell'?'Каждый адрес поля встречается один раз на своём кольце. Верхушка — центр. Часть B и общие позиции находятся внутри.':
   'Сечение по X и Z. Каждая позиция читает ячейку поля под ней. На разных высотах адрес может повторяться.';
  q('.py-key').innerHTML=mode==='frame'?'<b style="color:#ffa887">● C∩D</b>　<b style="color:#e8ceff">● E∩F</b>':
   plane===3?'00 · 01 · 10 · 11　　· пустота':'<b style="color:#7893af">● 0</b>　<b style="color:#65ddff">● 1</b>　· пустота';
  if(matches.size)q('.py-key').innerHTML+='　<b style="color:#8eff97">○ находка</b>';
  schedule();
 }
 // For dense frames keep only the nearest sample at each screen pixel.
 // No projected pixel is ever used to reconstruct a layer or a search.
 const raster=document.createElement('canvas'),brush=raster.getContext('2d'),inks=new Map();
 let addresses=null;
 const pairInk={'00':'#60748c','01':'#ec9abf','10':'#65ddff','11':'#ffe18b'};
 function color(m,value){
  if(mode==='frame')return tint(m);
  if(value===-1)return '#182a39';
  if(plane===3)return pairInk[value]||'#a2b2ca';
  return value?'#65ddff':'#536f8c';
 }
 function inkOf(m,value){
  const ink=color(m,value);
  if(!inks.has(ink))inks.set(ink,parseInt(ink.slice(1),16));
  return inks.get(ink);
 }
 function schedule(){projection=null;if(box.open&&!ticket)ticket=requestAnimationFrame(draw)}
 function draw(){
  ticket=0;if(!box.open)return;
  const W=canvas.clientWidth,H=canvas.clientHeight,dpr=devicePixelRatio||1;
  if(!W||!H)return;
  if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){
   canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
  const volume=mode==='volume',shell=mode==='shell';
  q('.py-flat').hidden=mode==='frame';
  if(mode!=='frame')inset();
  const co=Math.cos(yaw),si=Math.sin(yaw),ct=Math.cos(tilt),st=Math.sin(tilt);
  const raw=(x,y,z)=>{
   const d=x*si+z*co;
   return [x*co-z*si,y*ct+d*st,d*ct-y*st];
  };
  const corners=y=>[[-y,y,-y],[y,y,-y],[y,y,y],[-y,y,y]];
  const extent=[...corners(r),[0,0,0]].map(v=>raw(...v));
  const minX=Math.min(...extent.map(v=>v[0])),maxX=Math.max(...extent.map(v=>v[0]));
  const minY=Math.min(...extent.map(v=>v[1])),maxY=Math.max(...extent.map(v=>v[1]));
  const scale=zoom*Math.min(Math.max(30,W-80)/Math.max(3,maxX-minX+1),Math.max(40,H-110)/Math.max(3,maxY-minY+1));
  const project=(...v)=>{
   const [x,y,d]=raw(...v);return [W/2+(x-(minX+maxX)/2)*scale,(H-24)/2+(y-(minY+maxY)/2)*scale,d];
  };
  function wire(v,color,width=1){
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.beginPath();
   v.forEach((c,i)=>{const [x,y]=project(...c);if(i)ctx.lineTo(x,y);else ctx.moveTo(x,y)});
   ctx.stroke();
  }
  for(let y=1;y<=r;y++){
   const ring=corners(y);
   wire([...ring,ring[0]],y===level?'#79e7ff':(volume?y>=level:y<=level)?'#284a63':'#152e42',y===level?1.6:1);
  }
  for(const v of corners(r))wire([[0,0,0],v],'#4785a2');
  if(mode==='frame')for(let i=-level;i<=level;i++){
   wire([[-level,level,i],[level,level,i]],'#25455c');
   wire([[i,level,-level],[i,level,level]],'#25455c');
  }
  const radius=Math.max(.55,Math.min(17,scale*(mode==='shell'?.37:.31)));
  // Dim the two rear faces without losing their source addresses.
  const sx=si*ct,sz=co*ct;
  // Reuse projected positions during playback. Number of samples is
  // bounded by the field area, including when a large pyramid is cut.
  const dense=(volume?r:level)>100&&radius<2;
  if(!projection||projection.W!==W||projection.H!==H){
   points=[];
   const depth=dense?new Float32Array(W*H).fill(-Infinity):null;
   addresses=dense?new Int32Array(W*H).fill(-1):null;
   const back=dense?new Uint8Array(W*H):null;
   const extent=volume?r:level;
   let shown=0;
   for(let z=-extent;z<=extent;z++)for(let x=-extent;x<=extent;x++){
    const p=address(side,x,z),dist=Math.max(Math.abs(x),Math.abs(z));
    const y=volume?top[p]:shell?dist:level;
    if(y<0)continue;
    const m=membership(x,y,z,p);
    if(!active.has(m[0])&&!active.has(m[1]))continue;
    if(filter==='pair'&&m.length<2||filter==='branch'&&stats.degree[p]<2)continue;
    const [u,v,d]=project(x,y,z);
    const margin=volume?scale:radius;
    if(u<-margin||u>W+margin||v<-margin||v>H+margin)continue;
    const rear=shell&&y>0&&!(Math.abs(x)===y&&Math.sign(x)*sx+st>0||Math.abs(z)===y&&Math.sign(z)*sz+st>0);
    shown++;
    if(dense){
     const i=Math.floor(u),j=Math.floor(v),k=i+j*W;
     if(i<0||i>=W||j<0||j>=H||d<depth[k])continue;
     depth[k]=d;addresses[k]=p;back[k]=rear;
     if(p!==selected)continue;
    }
    // A higher terrace in front can cover the middle of a rear face.
    const blocked=volume&&st>0&&(
     (Math.abs(sx)>st/2&&Math.abs(x+Math.sign(sx))<=r&&top[p+Math.sign(sx)]>=0&&top[p+Math.sign(sx)]<y)||
     (Math.abs(sz)>st/2&&Math.abs(z+Math.sign(sz))<=r&&top[p+side*Math.sign(sz)]>=0&&top[p+side*Math.sign(sz)]<y));
    points.push({p,u,v,d,y,m,rear,blocked});
   }
   points.sort((a,b)=>a.d-b.d);
   projection={shown,back,W,H};
  }
  const {shown,back}=projection;
  if(dense){
   const frame=brush.createImageData(W,H);
   for(let k=0;k<addresses.length;k++){
    const p=addresses[k];if(p<0)continue;
    const m=mode==='frame'?members(p%side-r,level,Math.floor(p/side)-r):'';
    const depth=volume?pathDepth(p,top[p]):0;
    const rgb=!depth&&matches.has(p)?0x8eff97:inkOf(m,read(p,depth)),dest=4*k;
    frame.data[dest]=rgb>>16;frame.data[dest+1]=(rgb>>8)&255;
    frame.data[dest+2]=rgb&255;frame.data[dest+3]=back[k]?90:255;
   }
   if(raster.width!==W||raster.height!==H){raster.width=W;raster.height=H}
   brush.putImageData(frame,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(raster,0,0);
  }
  // Three visible faces of a unit cube at the current camera angle.
  const faces=[];
  if(volume&&scale>=6){
   for(const [axis,normal,shade] of [[0,sx,.18],[2,sz,.32],[1,-st,0]]){
    if(!normal)continue;
    const path=new Path2D();
    for(const [i,j] of [[-1,-1],[-1,1],[1,1],[1,-1]]){
     const v=[0,0,0];v[axis]=Math.sign(normal)/2;
     v[(axis+1)%3]=i/2;v[(axis+2)%3]=j/2;
     const [x,y]=raw(...v);path.lineTo(x*scale,y*scale);
    }
    path.closePath();faces.push({path,shade});
   }
  }
  const faceShift=faces.length?Math.sign(st)*ct*scale/2:0;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.max(8,Math.floor(radius*1.32))+'px monospace';
  for(const {p,u,v,y,m,rear,blocked} of points){
   const depth=pathDepth(p,y),marked=!depth&&matches.has(p);
   ctx.globalAlpha=rear&&!marked&&!volume?.18:1;
   const value=read(p,depth),empty=value===-1&&mode!=='frame',ink=color(m,value);
   ctx.fillStyle=ink;
   ctx.lineWidth=marked?2:1;ctx.strokeStyle=marked?'#8eff97':'#071923';
   if(faces.length){
    ctx.save();ctx.translate(u,v);
    for(const {path,shade} of faces){
     ctx.fillStyle=ink;ctx.fill(path);
     if(shade){ctx.fillStyle='rgba(6,17,29,'+shade+')';ctx.fill(path)}
     ctx.stroke(path);
    }
    ctx.restore();
   }else{
    ctx.beginPath();ctx.arc(u,v,radius,0,Math.PI*2);ctx.fill();
    if(radius>2||marked)ctx.stroke();
   }
   if(radius>=6&&mode!=='frame'&&!empty&&!rear&&!blocked){
    ctx.fillStyle=value===0||value==='00'?'white':'#061422';ctx.fillText(print(value),u,v-faceShift,radius*1.7);
   }
  }
  ctx.globalAlpha=1;
  if(!volume&&!shell&&r&&level){
   ctx.font='bold 13px system-ui';
   for(const [ch,x,z] of [['C',-1,0],['D',1,0],['E',0,-1],['F',0,1]]){
    const [u,v]=project(x*level,level,z*level);
    const [cx,cy]=project(0,level,0),s=Math.max(1,Math.hypot(u-cx,v-cy));
    const X=u+(u-cx)*21/s,Y=v+(v-cy)*21/s;
    ctx.fillStyle='#091724';ctx.fillRect(X-10,Y-10,20,20);ctx.fillStyle=tint(ch);ctx.fillText(ch,X,Y);
   }
  }
  if(mode!=='slice'&&(!volume||top[r*side+r]===0)&&r>1){
   const [x,y]=project(0,0,0);ctx.fillStyle=colors[0];ctx.font='bold 14px system-ui';ctx.fillText('A',x,y-(volume?scale*.85+14:22));
  }
  projection.faceShift=faceShift;
  if(volume)live.paint(ctx,project,scale,faceShift);
  const item=selected==null?null:points.find(v=>v.p===selected);
  if(item){
   const {u,v,p,m,y}=item;
   ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(u,v-faceShift,radius+3,0,Math.PI*2);ctx.stroke();
   const [x,,z]=position(side,p);
   const depth=pathDepth(p,y);
   const origin=second=>{
    const i=flow.index(p,depth,second);
    return (second?'B':'A')+(i<0?' ·':' №'+(i+1));
   };
   const label=volume?'Оболочка '+(depth+1)+' · '+(plane===1?origin(false):plane===2?origin(true):origin(false)+' '+origin(true)):
    'Поле ('+(x+r)+', '+(z+r)+')';
   q('.py-hint').textContent=m.split('').join('∩')+'　 X '+x+'　Y '+y+'　Z '+z+'　·　'+label+'　·　'+print(read(p,depth));
  }else q('.py-hint').textContent='Тяните для вращения · Нажмите на ячейку · Адресов '+shown;
 }
 function home(){yaw=mode==='slice'?0:.66;tilt=mode==='slice'?Math.PI/2:mode==='volume'?.76:.41;zoom=1;selected=null;schedule()}
 function magnify(f){zoom=Math.min(8,Math.max(.35,zoom*f));schedule()}
 canvas.onwheel=e=>{e.preventDefault();magnify(e.deltaY<0?1.12:1/1.12)};
 canvas.onpointerdown=e=>{
  if(!e.isPrimary)return;
  drag={x:e.clientX,y:e.clientY,yaw,tilt,moved:false};canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(!drag||!e.isPrimary)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(Math.hypot(dx,dy)>3)drag.moved=true;
  if(!drag.moved)return;
  yaw=drag.yaw+dx*.009;tilt=Math.min(Math.PI/2,Math.max(-Math.PI/2,drag.tilt-dy*.009));schedule();
 };
 canvas.onpointerup=e=>{
  if(drag&&!drag.moved&&projection){
   const rect=canvas.getBoundingClientRect();let best=24;selected=null;
   if(addresses){
    const X=Math.floor(e.clientX-rect.left),Y=Math.floor(e.clientY-rect.top);
    for(let j=Math.max(0,Y-10);j<=Math.min(raster.height-1,Y+10);j++)
     for(let i=Math.max(0,X-10);i<=Math.min(raster.width-1,X+10);i++){
      const p=addresses[j*raster.width+i],d=Math.hypot(i-X,j-Y);
      if(p>=0&&d<best){best=d;selected=p}
     }
   }else for(const v of points){
    const d=Math.hypot(v.u-e.clientX+rect.left,v.v-projection.faceShift-e.clientY+rect.top);
    if(d<=best){best=d;selected=v.p}
   }
   schedule();
  }
  drag=null;
 };
 canvas.onlostpointercapture=()=>{drag=null};
 slide.oninput=()=>{level=slide.valueAsNumber;change()};
 const jump=n=>{
  if(state.cycle){live.seek(n);return}
  live.reset();host.seek(n);
 };
 const skip=dir=>jump(state.step+state.stride*dir);
 const toggle=()=>{if(live.running())live.start();else if(state.cycle){if(state.playing)host.pause();else host.play()}else if(state.count>1)host.toggle()};
 canvas.ondblclick=toggle;
 seek.oninput=()=>jump(seek.valueAsNumber);
 speed.oninput=()=>host.setSpeed(speed.valueAsNumber);
 frameInput.onfocus=()=>{if(live.running())live.start();else if(state.playing)host.toggle()};
 frameInput.onchange=()=>{
  const n=frameInput.valueAsNumber;
  frameInput.value=Number.isSafeInteger(n)?Math.min(state.count-1,Math.max(0,n)):state.step;
  jump(+frameInput.value);
 };
 stride.onchange=()=>{
  const n=stride.valueAsNumber;
  stride.value=Number.isSafeInteger(n)?Math.min(+stride.max,Math.max(1,n)):state.stride;
  live.reset();host.setStride(+stride.value);
 };
 box.onkeydown=e=>{
  e.stopPropagation();
  if(e.target.matches('input')){
   if(e.key==='Enter')e.target.blur();
   if(e.code!=='Space')return;
  }
  if(e.code==='Space'){e.preventDefault();if(!e.repeat)toggle()}
  if(e.key==='ArrowLeft'||e.key==='ArrowRight'){e.preventDefault();skip(e.key==='ArrowLeft'?-1:1)}
 };
 box.oncancel=e=>{e.preventDefault();close()};
 function close(toField=false){
  if(state?.cycle)host.pause();
  live.stop();
  const toModel=!!selection&&!toField;
  if(ticket)cancelAnimationFrame(ticket);
  ticket=0;drag=null;
  box.close();points=[];flow=state=top=selection=stats=addresses=projection=null;
  const url=new URL(location.href);
  for(const key of ['pyramid','play3d','cut','find3d','pause3d','cycle3d'])url.searchParams.delete(key);
  history.replaceState(history.state,'',url);
  host.leave(toModel);
 }
 box.onclick=e=>{
  const b=e.target.closest('button');if(!b||b.closest('.py-find'))return;
  const d=b.dataset;
  if('close' in d||'field' in d){close('field' in d);return}
  if('pyPlay' in d){toggle();return}
  if('pyBack' in d||'pyNext' in d){skip('pyBack' in d?-1:1);return}
  if(d.pyMotion){live.reset();host.setMotion(d.pyMotion);return}
  if('home' in d){home();return}
  if('minus' in d){magnify(1/1.2);return}
  if('plus' in d){magnify(1.2);return}

  if(d.mode&&d.mode!==mode){
   mode=d.mode;
   if(mode==='shell'&&filter==='pair')filter='all';
   level=mode==='volume'?defaultCut():r;slide.value=level;home();
  }
  if(d.plane){plane=+d.plane;if(mode==='frame'){mode=filter==='pair'?'slice':'shell';home()}}
  if(d.letter){
   if(active.has(d.letter))active.delete(d.letter);else active.add(d.letter);
  }
  if(d.filter){
   filter=d.filter;
   if(filter==='all')active=new Set(letters);
   if(filter==='pair'&&mode==='shell'){mode='slice';home()}
  }
  live.reset();change();
 };
 new ResizeObserver(schedule).observe(canvas);
 function defaultCut(){
  if(selection)return 0;
  const n=Number(new URLSearchParams(location.search).get('cut'));
  return Number.isInteger(n)&&n>0&&n<=r+1?n-1:Math.ceil(r/2);
 }
 function open(initial='volume',subset=null,autoplay=false){
  if(box.open)return;
  host.prepare();selection=subset;
  state=host.capture();side=state.side;r=(side-1)/2;plane=state.plane;
  if(selection)plane=state.motion==='mirror'?2:1;
  stats=compare(side,SpiralPhases);mode=['frame','slice','volume'].includes(initial)?initial:'shell';
  level=mode==='volume'?defaultCut():r;
  active=new Set(letters);filter='all';slide.max=r;slide.value=level;
  if(selection?.region==='shared')filter='pair';
  if(selection?.region&&/^(A|B|C|D|E|F|CD|EF)$/.test(selection.region)){
   active=new Set(selection.region);
   if(selection.region.length===2)filter='pair';
  }
  q('[data-close]').title=selection?'Вернуться к кубикам Кватроскопа':'Вернуться к полю Спирали';
  table();box.showModal();sync();home();change();
  const query=new URLSearchParams(location.search).get('find3d');
  live.open(selection,query);
  if((query||selection?.find)&&mode==='volume')live.start();
  else if(autoplay&&!state.playing)toggle();
 }
 return {open,close,refresh,tick:live.tick,waiting:live.waiting,visible:()=>box.open};
}
