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
 return {members,position,address,compare};
})();
if(typeof module!=='undefined')module.exports=SpiralPyramid;

function mountSpiralPyramid(view,host){
 'use strict';
 const box=document.createElement('dialog');
 box.id='sp-pyramid';box.setAttribute('aria-label','Пирамида ABCDEF');
 box.innerHTML=`
 <div class="py-top"><strong>ABCDEF <small>· Пирамида</small></strong><output></output>
 <button data-home title="Вернуть исходный ракурс">⌂</button>
 <button data-close title="Вернуться к полю Спирали">×</button></div>
 <div class="py-content">
  <div class="py-scene">
   <canvas tabindex="0" aria-label="Трёхмерная пирамида. Тяните для вращения, колесо меняет масштаб, нажмите на клетку для просмотра"></canvas>
   <div class="py-hint"></div>
   <div class="py-zoom"><button data-minus title="Уменьшить">−</button><button data-plus title="Увеличить">+</button></div>
  </div>
  <aside>
   <div class="py-row"><button data-mode="frame">Каркас</button><button data-mode="shell">Биты</button><button data-mode="slice">Слой</button></div>
   <div class="py-row"><button data-plane="1">A</button><button data-plane="2">B</button><button data-plane="3">A+B</button><button data-plane="4">XOR</button></div>
   <label><span></span><input type="range" min="0" step="1" aria-label="Нижний слой"></label>
   <div class="py-row py-letters"></div>
   <div class="py-row"><button data-filter="all">Все</button><button data-filter="pair">Общие 3D</button><button data-filter="branch">Общие 2D</button></div>
   <div class="py-description"></div>
   <section><h3>Общие ячейки</h3><div class="py-table"></div>
    <p>3D — основание пирамиды. 2D — ветви C–F из обоих стартов до края. «Обе» — адрес общий в каждой модели.</p>
    <div class="py-stats"></div>
   </section>
   <div class="py-key"></div>
   <button data-field>К полю</button>
  </aside>
 </div>`;
 view.append(box);
 const q=s=>box.querySelector(s),canvas=q('canvas'),ctx=canvas.getContext('2d'),slide=q('input');
 const {members,address,position,compare}=SpiralPyramid;
 const letters='ABCDEF',colors=kvCatalog.abcdef.pieceColors;
 const labels={A:'центр',B:'сосед',C:'−X',D:'+X',E:'−Z',F:'+Z'};
 const tint=m=>m==='CD'?'#ffa887':m==='EF'?'#e8ceff':colors[letters.indexOf(m)];
 let side,r,stats,a,b,step,mode='shell',plane=1,filter='all',level,selected=null;
 let yaw=.66,tilt=.41,zoom=1,drag,ticket=0,points=[],active=new Set(letters),matches;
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
 const read=p=>{
  const u=a[p],v=b[p];
  if(plane===1)return u;if(plane===2)return v;
  if(plane===4)return u<0||v<0?-1:u^v;
  if(u<0&&v<0)return -1;
  return (u<0?'·':String(u))+(v<0?'·':String(v));
 };
 const print=v=>v===-1?'·':String(v);
 function change(){
  for(const key of ['mode','filter','plane','letter'])for(const el of box.querySelectorAll('[data-'+key+']')){
   const v=el.dataset[key];
   el.setAttribute('aria-pressed',String(key==='letter'?active.has(v):v===String({mode,plane,filter}[key])));
  }
  q('[data-letter=B]').disabled=mode==='shell';
  q('[data-letter=B]').title=mode==='shell'?'B находится внутри пирамиды · выберите «Каркас» или «Слой»':'B · сосед';
  q('label span').textContent='Слой '+(level+1)+' из '+(r+1)+'　·　'+(2*level+1)+' × '+(2*level+1);
  q('.py-description').textContent=mode==='frame'?'Цвет показывает часть пирамиды на выбранном слое. Парные позиции C∩D и E∩F показаны по одному разу.':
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
 function schedule(){if(box.open&&!ticket)ticket=requestAnimationFrame(draw)}
 function draw(){
  ticket=0;if(!box.open)return;
  const W=canvas.clientWidth,H=canvas.clientHeight,dpr=devicePixelRatio||1;
  if(!W||!H)return;
  if(canvas.width!==Math.round(W*dpr)||canvas.height!==Math.round(H*dpr)){
   canvas.width=Math.round(W*dpr);canvas.height=Math.round(H*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,W,H);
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
   wire([...ring,ring[0]],y===level?'#79e7ff':y<=level?'#284a63':'#152e42',y===level?1.6:1);
  }
  for(const v of corners(r))wire([[0,0,0],v],'#4785a2');
  if(mode==='frame')for(let i=-level;i<=level;i++){
   wire([[-level,level,i],[level,level,i]],'#25455c');
   wire([[i,level,-level],[i,level,level]],'#25455c');
  }
  const radius=Math.max(.55,Math.min(17,scale*(mode==='shell'?.37:.31)));
  // Dim the two rear faces without losing their source addresses.
  const sx=si*ct,sz=co*ct;
  points=[];
  const dense=level>100&&radius<2;
  const depth=dense?new Float32Array(W*H).fill(-Infinity):null;
  const frame=dense?brush.createImageData(W,H):null;
  addresses=dense?new Int32Array(W*H).fill(-1):null;
  let shown=0;
  for(let z=-level;z<=level;z++)for(let x=-level;x<=level;x++){
   const p=address(side,x,z),y=mode==='shell'?Math.max(Math.abs(x),Math.abs(z)):level,m=members(x,y,z);
   if(!active.has(m[0])&&!active.has(m[1]))continue;
   if(filter==='pair'&&m.length<2||filter==='branch'&&stats.degree[p]<2)continue;
   const [u,v,d]=project(x,y,z);
   if(u<-radius||u>W+radius||v<-radius||v>H+radius)continue;
   const rear=mode==='shell'&&y>0&&!(Math.abs(x)===y&&Math.sign(x)*sx+st>0||Math.abs(z)===y&&Math.sign(z)*sz+st>0);
   shown++;
   if(dense){
    const i=Math.floor(u),j=Math.floor(v),k=i+j*W;
    if(i<0||i>=W||j<0||j>=H||d<depth[k])continue;
    depth[k]=d;addresses[k]=p;
    const ink=matches.has(p)?'#8eff97':color(m,read(p));
    if(!inks.has(ink))inks.set(ink,parseInt(ink.slice(1),16));
    const rgb=inks.get(ink),dest=4*k;
    frame.data[dest]=rgb>>16;frame.data[dest+1]=(rgb>>8)&255;
    frame.data[dest+2]=rgb&255;frame.data[dest+3]=rear?90:255;
    if(p!==selected)continue;
   }
   points.push({p,u,v,d,y,m,rear});
  }
  if(dense){
   if(raster.width!==W||raster.height!==H){raster.width=W;raster.height=H}
   brush.putImageData(frame,0,0);ctx.imageSmoothingEnabled=false;ctx.drawImage(raster,0,0);
  }
  points.sort((a,b)=>a.d-b.d);
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.max(8,Math.floor(radius*1.32))+'px monospace';
  for(const {p,u,v,m,rear} of points){
   ctx.globalAlpha=rear&&!matches.has(p)?.18:1;
   const value=read(p),empty=value===-1&&mode!=='frame';
   ctx.fillStyle=color(m,value);
   ctx.beginPath();ctx.arc(u,v,radius,0,Math.PI*2);ctx.fill();
   if(radius>2||matches.has(p)){
    ctx.lineWidth=matches.has(p)?2:1;ctx.strokeStyle=matches.has(p)?'#8eff97':'#071923';ctx.stroke();
   }
   if(radius>=6&&mode!=='frame'&&!empty&&!rear){
    ctx.fillStyle=value===0||value==='00'?'white':'#061422';ctx.fillText(print(value),u,v,radius*1.7);
   }
  }
  ctx.globalAlpha=1;
  if(mode!=='shell'&&r&&level){
   ctx.font='bold 13px system-ui';
   for(const [ch,x,z] of [['C',-1,0],['D',1,0],['E',0,-1],['F',0,1]]){
    const [u,v]=project(x*level,level,z*level);
    const [cx,cy]=project(0,level,0),s=Math.max(1,Math.hypot(u-cx,v-cy));
    const X=u+(u-cx)*21/s,Y=v+(v-cy)*21/s;
    ctx.fillStyle='#091724';ctx.fillRect(X-10,Y-10,20,20);ctx.fillStyle=tint(ch);ctx.fillText(ch,X,Y);
   }
  }
  if(mode!=='slice'&&r>1){
   const [x,y]=project(0,0,0);ctx.fillStyle=colors[0];ctx.font='bold 14px system-ui';ctx.fillText('A',x,y-22);
  }
  const item=selected==null?null:points.find(v=>v.p===selected);
  if(item){
   const {u,v,p,m,y}=item;
   ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.beginPath();ctx.arc(u,v,radius+3,0,Math.PI*2);ctx.stroke();
   const [x,,z]=position(side,p);
   q('.py-hint').textContent=m.split('').join('∩')+'　 X '+x+'　Y '+y+'　Z '+z+'　·　Поле ('+(x+r)+', '+(z+r)+')　·　'+print(read(p))+'　·　Ветвей '+stats.degree[p];
  }else q('.py-hint').textContent='Тяните для вращения · Нажмите на ячейку · Адресов '+shown;
 }
 function home(){yaw=mode==='slice'?0:.66;tilt=mode==='slice'?Math.PI/2:.41;zoom=1;selected=null;schedule()}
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
  if(drag&&!drag.moved){
   const rect=canvas.getBoundingClientRect();let best=24;selected=null;
   if(addresses){
    const X=Math.floor(e.clientX-rect.left),Y=Math.floor(e.clientY-rect.top);
    for(let j=Math.max(0,Y-10);j<=Math.min(raster.height-1,Y+10);j++)
     for(let i=Math.max(0,X-10);i<=Math.min(raster.width-1,X+10);i++){
      const p=addresses[j*raster.width+i],d=Math.hypot(i-X,j-Y);
      if(p>=0&&d<best){best=d;selected=p}
     }
   }else for(const v of points){
    const d=Math.hypot(v.u-e.clientX+rect.left,v.v-e.clientY+rect.top);
    if(d<=best){best=d;selected=v.p}
   }
   schedule();
  }
  drag=null;
 };
 canvas.onlostpointercapture=()=>{drag=null};
 slide.oninput=()=>{level=slide.valueAsNumber;change()};
 box.onkeydown=e=>e.stopPropagation();
 box.oncancel=e=>{e.preventDefault();close()};
 function close(){
  box.close();points=[];a=b=stats=addresses=null;
  const url=new URL(location.href);url.searchParams.delete('pyramid');
  history.replaceState(history.state,'',url);
 }
 box.onclick=e=>{
  const b=e.target.closest('button');if(!b)return;
  const d=b.dataset;
  if('close' in d||'field' in d){close();return}
  if('home' in d)home();
  if('minus' in d)magnify(1/1.2);
  if('plus' in d)magnify(1.2);
  if(d.mode){mode=d.mode;if(mode==='shell'&&filter==='pair')filter='all';home()}
  if(d.plane){plane=+d.plane;if(mode==='frame'){mode=filter==='pair'?'slice':'shell';home()}}
  if(d.letter){
   if(active.has(d.letter))active.delete(d.letter);else active.add(d.letter);
  }
  if(d.filter){
   filter=d.filter;
   if(filter==='all')active=new Set(letters);
   if(filter==='pair'&&mode==='shell'){mode='slice';home()}
  }
  change();
 };
 new ResizeObserver(schedule).observe(canvas);
 function open(initial='shell'){
  if(box.open)return;
  host.stop();
  const state=host.capture();
  side=state.side;r=(side-1)/2;level=r;step=state.step;
  a=state.a;b=state.b;matches=new Set(state.hit?.cells||[]);plane=state.plane;
  stats=compare(side,SpiralPhases);mode=['frame','slice'].includes(initial)?initial:'shell';
  active=new Set(letters);filter='all';slide.max=r;slide.value=r;
  q('output').textContent='Кадр '+step+'　·　'+side+' × '+side;
  table();box.showModal();home();change();
 }
 return {open,close,visible:()=>box.open};
}
