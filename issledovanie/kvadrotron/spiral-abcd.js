// The input is the full odd square. A tile maps its local coordinates
// back to that square, including any holes in an incomplete outer turn.
const SpiralPhases=(()=>{
 'use strict';
 const names='ABCD',dirs={row:[0],col:[2],diag:[1],antidiag:[-1],all:[0,2,1,-1],cw:['cw'],ccw:['ccw'],spiral:['cw','ccw']};
 // Coordinates 0..side-1, centre (side-1)/2. After m diagonal moves
 // both displacements belong to {-m,-m+2,...,m}, independently.
 // The union through m consists of both such grids for m and m-1.
 function diagonal(side,kind,step=0,start='center'){
  if(start==='both')return [...fromOrigin(side,kind,step,0,true),...fromOrigin(side,kind,step,1,true)];
  return fromOrigin(side,kind,step,start==='neighbor'?1:0,false);
 }
 function fromOrigin(side,kind,step,offset,dual){
  const c=(side-1)/2;
  if(!Number.isInteger(c)||c<0)throw Error('Нужен нечётный квадрат');
  const origin=offset?'С':'Ц',end=c+offset;
  if(!c&&offset)return [];
  if(!c&&dual&&!step)kind='root';
  const depth=kind==='abcd'?1:kind==='abcd16'?2:0;
  // On tiny squares a prefix can already reach the edge. Include its
  // first return as well, so both parities of step length are represented.
  const limit=step||(c&&(dual||offset)?Math.max(end,depth+1):end);
  if(step>end||limit<depth)return [];
  const m=limit-depth,gap=step?2:1,w=step?m+1:2*m+1;
  const groups=new Map();
  function visit(x,y,name,d){
   if(x<0||x>=side||y<0||y>=side)return;
   if(d<depth){
    for(let i=0;i<4;i++)visit(x+(i%2?1:-1),y+(i<2?-1:1),name+(d?i+1:names[i]),d+1);
    return;
   }
   const root=y*side+x;
   if(groups.has(root)){groups.get(root).branches.push(name);return}
   // Keep a symmetric window so the spiral starts at this branch's root.
   // Clip both axes before linearising to prevent wrapping at a row end.
   const x0=x-m,y0=y-m;
   groups.set(root,{origin,branches:[name],root,w,h:w,
    at(i,j){
     const X=x0+gap*i,Y=y0+gap*j;
     return X<0||X>=side||Y<0||Y>=side||(!step&&((i+j)&1))?-1:Y*side+X;
    },
    local(p){
     if(p<0||p>=side*side)return null;
     const i=p%side-x0,j=Math.floor(p/side)-y0;
     if(i<0||j<0||i>2*m||j>2*m||i%gap||j%gap||(!step&&((i+j)&1)))return null;
     return [i/gap,j/gap];
    }});
  }
  visit(c+offset,c,'',0);
  for(const t of groups.values())t.id=t.branches[0]?((dual||offset)?origin+' · ':'')+t.branches.join('/'):origin;
  return [...groups.values()];
 }
 // Pack each row of a branch in original X order. Only geometric
 // gaps disappear. Data holes and excluded addresses keep their slots.
 function pack(side,t,step){
  const stride=step?2:1,m=(t.w-1)*stride/2;
  const x0=t.root%side-m,y0=Math.floor(t.root/side)-m;
  const top=Math.max(0,Math.ceil(-y0/stride)),end=Math.min(t.h,Math.ceil((side-y0)/stride));
  const left=[],length=[],dx=2/stride;
  let w=0;
  for(let j=top;j<end;j++){
   let first=Math.max(0,Math.ceil(-x0/stride));
   if(!step&&((first+j)&1))first++;
   const stop=Math.min(t.w,Math.ceil((side-x0)/stride));
   const size=Math.max(0,Math.ceil((stop-first)/dx));
   w=Math.max(w,size);left.push(first);length.push(size);
  }
  return {...t,w,h:end-top,
   at(i,j){return i>=0&&i<length[j]?t.at(left[j]+dx*i,top+j):-1},
   local(p){
    const xy=t.local(p);if(!xy)return null;
    const j=xy[1]-top;
    return [(xy[0]-left[j])/dx,j];
   }};
 }
 // An intersection is stored in doubled coordinates. It has no bit.
 // The four closest bit centres are at (cx2 ± 1, cy2 ± 1) / 2.
 function betweenTile(side,cx2,cy2,step){
  if(!(cx2&1)||!(cy2&1))throw Error('Центр должен лежать между битами');
  const cx=(cx2+1)/2,cy=(cy2+1)/2;
  const reach=Math.min(cx,side-cx,cy,side-cy);
  if(reach<1)return null;
  const radius=step||reach,w=radius*2,x0=cx-radius,y0=cy-radius;
  return {cx2,cy2,radius,w,h:w,
   at(i,j){
    const x=x0+i,y=y0+j;
    return i<0||j<0||i>=w||j>=w||x<0||y<0||x>=side||y>=side?-1:y*side+x;
   },
   local(p){
    if(!Number.isInteger(p)||p<0||p>=side*side)return null;
    const i=p%side-x0,j=Math.floor(p/side)-y0;
    return i<0||i>=w||j<0||j>=w?null:[i,j];
   }};
 }
 function between(side,kind,step,start){
  const c=(side-1)/2,groups=[];
  if(!Number.isInteger(c)||c<1||step>c)return groups;
  const deep=kind==='between16';
  for(const offset of start==='both'?[0,1]:start==='neighbor'?[1]:[0]){
   const origin=offset?'С':'Ц',prefix=offset?'B':'A';
   for(let a=0;a<(deep?4:1);a++){
    const x=c+offset+(deep?(a%2?1:-1):0),y=c+(deep?(a<2?-1:1):0);
    if(x<0||x>=side||y<0||y>=side)continue;
    for(let b=0;b<4;b++){
     const tile=betweenTile(side,2*x+(b%2?1:-1),2*y+(b<2?-1:1),step);
     if(!tile)continue;
     const name=prefix+(deep?(a+1)+'·':'')+(b+1);
     groups.push({...tile,origin,name,anchor:y*side+x,branches:[deep?names[a]+(b+1):names[b]]});
    }
   }
  }
  // A shared centre has multiple display positions but a single search route.
  const centres=new Map();
  for(const t of groups){
   const key=t.cx2+','+t.cy2;
   if(!centres.has(key))centres.set(key,[]);
   centres.get(key).push(t);
  }
  for(const group of centres.values()){
   const id='½'+group.map(t=>t.name).join('/');
   for(const t of group)t.id=id;
  }
  return groups;
 }
 function distinct(tiles){
  const seen=new Set();
  return tiles.filter(t=>{
   if(!t.radius)return true;
   if(seen.has(t.id))return false;
   seen.add(t.id);return true;
  });
 }
 function tiles(side,kind,step,filter='all',start='center'){
  if(+kind)return regular(side,+kind);
  const packed=kind.startsWith('pack-');
  if(packed)kind=kind.slice(5);
  const half=kind.startsWith('between');
  const raw=half?between(side,kind,step,start):diagonal(side,kind,step,start);
  const groups=packed&&!half?raw.map(t=>pack(side,t,step)):raw;
  if(kind==='root'||filter==='all')return groups;
  // Count memberships, including distinct prefixes reaching the same root.
  // A filtered slot stays at its coordinates. It never becomes a zero.
  const degree=new Uint8Array(side*side);
  for(const t of distinct(groups)){
   const weight=t.branches.length;
   for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
    const p=t.at(i,j);if(p>=0)degree[p]+=weight;
   }
  }
  const include=p=>filter==='shared'?degree[p]>1:degree[p]===1;
  return groups.map(t=>({...t,
   at(i,j){const p=t.at(i,j);return include(p)?p:-1},
   local(p){return include(p)?t.local(p):null}
  }));
 }
 function regular(side,n){
  const nx=2**Math.floor(Math.log2(n)/2),ny=n/nx,tiles=[];
  for(let y=0;y<Math.min(ny,side);y++)for(let x=0;x<Math.min(nx,side);x++){
   const w=Math.ceil((side-x)/nx),h=Math.ceil((side-y)/ny);
   tiles.push({id:n+' · '+(y*nx+x+1),w,h,at:(i,j)=>(y+ny*j)*side+x+nx*i,
    local(p){
     const i=(p%side-x)/nx,j=(Math.floor(p/side)-y)/ny;
     return Number.isInteger(i)&&Number.isInteger(j)?[i,j]:null;
    }});
  }
  return tiles;
 }
 // Walk the doubled lattice in shell order without sorting the whole field.
 // Only coordinates of the correct parity exist on each axis.
 function spiral(w,h,ccw){
  const path=new Int32Array(w*h),X=(ccw?h:w)-1,Y=(ccw?w:h)-1;
  let i=0;
  function point(x,y){
   const c=(X+x)/2,r=(Y+y)/2;
   path[i++]=ccw?c*w+r:r*w+c;
  }
  if(!(X%2||Y%2))point(0,0);
  for(let d=1;d<=Math.max(X,Y);d++){
   const horizontal=d<=Y&&(Y-d)%2===0,vertical=d<=X&&(X-d)%2===0;
   const a=Math.min(d,X),b=Math.min(d,Y);
   const x0=-a+(a===d?2-(X-d)%2:0),y0=-b+(b===d?2-(Y-d)%2:0);
   if(horizontal)for(let x=x0;x<=a;x+=2)point(x,-d);
   if(vertical)for(let y=y0;y<=b;y+=2)point(d,y);
   if(horizontal)for(let x=x0;x<=a;x+=2)point(-x,d);
   if(vertical)for(let y=y0;y<=b;y+=2)point(-d,-y);
  }
  return path;
 }
 // A displayed occurrence is identified by its block AND its source cell.
 // Index the rectangles by row. Duplicate centres keep their own rectangles.
 function joined(box){
  const {cols:w,rows:h,branches}=box;
  const rows=Array.from({length:h},()=>[]);
  for(const q of branches)for(let y=q.top;y<q.top+q.tile.h;y++)rows[y].push(q);
  function branch(x,y){
   for(const q of rows[y])if(x>=q.left&&x<q.left+q.tile.w)return q;
  }
  function at(x,y){
   const q=branch(x,y);
   return q?q.tile.at(x-q.left,y-q.top):-1;
  }
  return {w,h,branch,at,branches};
 }
 function joinedHit(hit,cells,names,width){
  const start=cells[0];
  const route=names.filter((name,i)=>name!==names[i-1]);
  return {...hit,cells,start,step:null,scale:1,width,c:start%width,r:Math.floor(start/width),
   branchNames:names,joinedLabel:route.length<=5?route.join(' → '):route[0]+' → … → '+route.at(-1)+' · переходов '+(route.length-1)};
 }
 // Let the standard worker read a single rectangle for straight lines.
 // Only the byte raster crosses the worker boundary. Holes stay at -1.
 function joinedGrid(tile,a,mode){
  const {w:width,h:height}=tile,values=new Int8Array(width*height).fill(-1);
  for(const q of tile.branches)for(let y=0;y<q.tile.h;y++){
   let dest=(q.top+y)*width+q.left;
   for(let x=0;x<q.tile.w;x++,dest++){
    const p=q.tile.at(x,y);
    if(p>=0)values[dest]=a.values[p];
   }
  }
  function decode(hit){
   const cells=[],names=[];
   for(let i=0;i<hit.n;i++){
    const p=hit.cells?hit.cells[i]:hit.start+i*hit.step,x=p%width,y=Math.floor(p/width);
    const source=tile.at(x,y);
    if(source<0||a.values[source]!==Number(hit.text[i]))throw Error('Ошибка координат сложенного поля');
    cells.push(source);names.push(tile.branch(x,y).name);
   }
   return joinedHit(hit,cells,names,a.width);
  }
  return {width,height,values,decode,workerMode:mode};
 }
 // Each worker row is one complete route in a tile or the joined rectangle.
 function lines(tiles,a,b,mode,dir){
  if(tiles[0]?.branch&&!b&&dirs[mode].every(Number.isInteger))return joinedGrid(tiles[0],a,mode);
  const routes=[],channels=b?2:1,paths=new Map();
  let longest=1;
  for(const tile of tiles){
   const {w,h}=tile;
   function add(d,x,y,dx,dy,n,path){
    routes.push({tile,d,x,y,dx,dy,n,path});longest=Math.max(longest,n);
   }
   for(const d of dir==null?dirs[mode]:[dir]){
    if(d===0)for(let y=0;y<h;y++)add(d,0,y,1,0,w);
    else if(d===2)for(let x=0;x<w;x++)add(d,x,0,0,1,h);
    else if(d===1||d===-1){
     for(let k=0;k<w+h-1;k++){
      const y=Math.max(0,k-w+1),x=Math.min(k,w-1);
      add(d,d===1?w-1-x:x,y,d,1,Math.min(x+1,h-y));
     }
    }else{
     const key=[w,h,d].join('/');
     if(!paths.has(key))paths.set(key,spiral(w,h,d==='ccw'));
     add(d,0,0,0,0,w*h,paths.get(key));
    }
   }
  }
  const width=longest*channels,height=Math.max(1,routes.length);
  const values=new Int8Array(width*height).fill(-1);
  function point(r,i,names){
   const x=r.path?r.path[i]%r.tile.w:r.x+i*r.dx;
   const y=r.path?Math.floor(r.path[i]/r.tile.w):r.y+i*r.dy;
   if(names&&r.tile.branch)names.push(r.tile.branch(x,y).name);
   return r.tile.at(x,y);
  }
  for(let row=0;row<routes.length;row++){
   const r=routes[row];
   for(let i=0;i<r.n;i++){
    const p=point(r,i),k=row*width+i*channels;
    if(p<0)continue;
    values[k]=a.values[p];if(b)values[k+1]=b.values[p];
   }
  }
  function decode(hit){
   const cells=[],layers=[],names=[],row=Math.floor((hit.cells?.[0]??hit.start)/width),r=routes[row];
   for(let i=0;i<hit.n;i++){
    const k=hit.cells?hit.cells[i]:hit.start+i*hit.step;
    const p=point(r,Math.floor((k%width)/channels),names),second=b&&(k&1);
    if(Math.floor(k/width)!==row||(second?b:a).values[p]!==Number(hit.text[i]))throw Error('Ошибка координат фазы');
    cells.push(p);if(b)layers.push(second?'B':'A');
   }
   const start=cells[0];
   if(r.tile.branch)return joinedHit({...hit,dir:r.d,layers:b?layers.join(''):undefined},cells,names,a.width);
   return {...hit,phaseName:r.tile.id,dir:r.d,width:a.width,scale:1,cells,start,step:null,
    layers:b?layers.join(''):undefined,c:start%a.width,r:Math.floor(start/a.width)};
  }
  return {width,height,values,decode};
 }
 // Original coordinates determine the four phase numbers even after a
 // level has packed the cells into separate rectangles. Zero means unmarked.
 function coverage(side,tiles){
  const map=new Uint8Array(side*side),counts={Ц:0,С:0};
  for(const t of tiles)for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
   const p=t.at(i,j);
   if(p<0||map[p])continue;
   const x=p%side,y=Math.floor(p/side);
   map[p]=1+(x&1)+2*(y&1);
   counts[(x+y)&1?'С':'Ц']++;
  }
  return {map,counts,count:counts.Ц+counts.С};
 }
 // Preserve saved frame keys. The pyramid's opposite pairs C/D and
 // E/F lie on the two diagonals in this projection (C E above F D).
 function label(id){
  if(id.startsWith('½'))return id.slice(1);
  if(/^\d/.test(id))return id;
  const start=id[0]==='С'?'B':'A';
  if(id==='Ц'||id==='С')return start;
  return start+'·'+id.replace(/^[ЦС] · /,'').replace(/[ABCD]/g,c=>'CEFD'[names.indexOf(c)]);
 }
 function slots(tiles,kind,dual,stack=false){
  const area=kind==='root'?1:kind==='abcd'||kind==='between'?2:4;
  const columns=+kind?2**Math.floor(Math.log2(+kind)/2):area*(dual&&!stack?2:1);
  const rows=+kind?(+kind)/columns:area*(dual&&stack?2:1);
  const items=[];
  for(const tile of tiles)for(const name of tile.branches||[tile.id]){
   const index=+kind?Number(name.split(' · ')[1])-1:0;
   const a=names.indexOf(name[0]),b=Number(name[1])-1;
   const col=+kind?index%columns:!name?0:area===2?a%2:2*(a%2)+b%2;
   const row=+kind?Math.floor(index/columns):!name?0:area===2?a>>1:2*(a>>1)+(b>>1);
   const offset=dual&&tile.origin==='С'?area:0;
   const display=tile.name||(+kind?name:label(name?tile.origin+' · '+name:tile.origin));
   items.push({name:display,tile,col:col+(stack?0:offset),row:row+(stack?offset:0)});
  }
  return {area,columns,rows,items};
 }
 // Each row starts where the preceding tile ends. Place it as high as
 // possible without crossing any earlier row. Keep real edge holes intact.
 function closeLayout(tiles,kind,dual,stack){
  const {items}=slots(tiles,kind,dual,stack);
  const branches=[];
  let cols=0,rows=0,left=0,previous=-1;
  for(const {name,tile,row} of items.sort((a,b)=>a.row-b.row||a.col-b.col)){
   if(row!==previous){previous=row;left=0}
   let top=0;
   for(const q of branches)if(q.left<left+tile.w&&left<q.left+q.tile.w)
    top=Math.max(top,q.top+q.tile.h);
   branches.push({name,tile,left,top,head:0});
   left+=tile.w;
   cols=Math.max(cols,left);rows=Math.max(rows,top+tile.h);
  }
  return {cols:cols||1,rows:rows||1,dx:0,dy:0,noBase:true,branches};
 }
 function layout(tiles,kind,W,H,tight=false){
  const dual=tiles.some(t=>t.origin==='Ц')&&tiles.some(t=>t.origin==='С');
  if(tight&&tiles.length){
   const across=closeLayout(tiles,kind,dual,false);
   if(!dual)return across;
   const stacked=closeLayout(tiles,kind,true,true);
   const fit=b=>Math.min(W/b.cols,H/b.rows);
   return fit(stacked)>fit(across)?stacked:across;
  }
  const w=Math.max(3,...tiles.map(t=>t.w)),h=Math.max(1,...tiles.map(t=>t.h));
  const gap=Math.max(1,Math.ceil(w/18)),head=Math.max(1,Math.ceil(h/16));
  const dx=w+gap,dy=h+gap+head;
  const {items,columns,rows}=slots(tiles,kind,dual,dual&&W*dy<H*dx);
  const branches=items.map(({name,tile,col,row})=>({
   name,tile,
   left:col*dx+Math.floor((w-tile.w)/2),top:row*dy+head,head
  }));
  return {cols:columns*dx-gap,rows:rows*dy-gap,dx:0,dy:0,noBase:true,branches};
 }
 return {regular,diagonal,tiles,joined,lines,coverage,slots,layout,label,distinct};
})();
if(typeof module!=='undefined')module.exports=SpiralPhases;

// The inspector reads the same addresses as the search, including empty cells.
function mountSpiralPhases(view,host){
 const panel=document.createElement('section');
 panel.id='sp-abcd-panel';panel.hidden=true;
 panel.setAttribute('aria-label','Диагональные фазы');
 panel.innerHTML=`
 <div class="ap-head"><strong>✥ Фазы</strong><output></output><button data-pyramid title="Пирамида ABCDEF и сравнение общих ячеек">3D</button><button data-close-phases aria-label="Закрыть фазы">×</button></div>
 <div class="ap-row ap-map">
  <button data-map aria-label="Показать фазы на поле" title="Показать или скрыть фазы на поле. Метки остаются после закрытия панели.">▦</button>
  <button data-pack title="Сложить ветви на основном поле и искать внутри каждой" aria-pressed="false">Сложить</button>
  <button data-tight title="Показать все блоки без заголовков, рамок и промежутков" aria-pressed="false">Вплотную</button>
  <span>A <b>●1</b> <b>●4</b>　B <b>◆2</b> <b>◆3</b></span>
  <span class="ap-half" hidden>◆ Центры между битами</span>
 </div>
 <div class="ap-row ap-start"><button data-start="center">A · Центр</button><button data-start="neighbor">B · Справа</button><button data-start="both">A и B</button></div>
 <div class="ap-row"><button data-branch="root">Все ветви</button><button data-branch="abcd" title="Сверху C и E, снизу F и D">CDEF</button><button data-branch="abcd16">C1–F4</button><button data-phase-search>Поиск</button></div>
 <div class="ap-row"><button data-branch="between" title="Четыре центра в углах одного бита">Между битами · 4</button><button data-branch="between16" title="Четыре угловых бита, у каждого четыре центра между битами">Углы · 4 × 4</button></div>
 <div class="ap-row"><button data-layer="1">A</button><button data-layer="2">B</button><button data-layer="3">A+B</button><button data-layer="4">XOR</button></div>
 <div class="ap-row ap-steps"><button data-edge-all>До края</button><button data-dec aria-label="Предыдущий шаг">−</button><label>Шаг <input type="number" min="1" aria-label="Шаг от начала обхода"></label><button data-inc aria-label="Следующий шаг">+</button></div>
 <div class="ap-row ap-filter"><button data-cells="all">Все ячейки</button><button data-cells="shared">Общие</button><button data-cells="single">Одиночные</button></div>
 <canvas aria-label="Фазы текущего кадра"></canvas>
 <div class="ap-info" aria-live="polite"></div>`;
 view.append(panel);
 const q=s=>panel.querySelector(s),head=q('.ap-head'),canvas=q('canvas'),ctx=canvas.getContext('2d'),input=q('input');
 const button=view.querySelector('#sp-abcd'),info=q('.ap-info'),counter=q('output');
 let kind='abcd',start='both',step=0,filter='all',layer=1,picked=null,hit=null,regions=[],drag=null;
 const fields=['','A','B','A+B','XOR'],colors=['','#62d4ff','#ff8fb6','#ffdb75','#cbb1ff'];
 const mapButton=view.querySelector('#sp-phase-map'),legend=q('.ap-map span'),tones=['','#ffdb54','#42ffbd','#c6a1ff','#ff7955'];
 [1,4,2,3].forEach((n,i)=>legend.children[i].style.color=tones[n]);
 const params=new URLSearchParams(location.search);
 let mapped=params.has('phaseMap')?['1','full'].includes(params.get('phaseMap')):null;
 function syncMap(){
  for(const b of [mapButton,q('[data-map]')])b.setAttribute('aria-pressed',String(!!mapped));
 }
 function toggleMap(){
  mapped=!mapped;syncMap();
  const url=new URL(location.href);
  url.searchParams.set('phaseMap',mapped?'1':'0');
  history.replaceState(history.state,'',url);
  host.draw();
 }
 mapButton.onclick=q('[data-map]').onclick=toggleMap;
 syncMap();
 const packButton=view.querySelector('#sp-phase-pack');
 let packed=false,tight=false;
 const tightButton=q('[data-tight]'),sideTight=view.querySelector('#sp-tight-toggle');
 let joinedSize=null;
 function syncTight(){
  for(const b of [tightButton,sideTight])b.setAttribute('aria-pressed',String(tight));
  if(!tight)joinedSize=null;
 }
 sideTight.onclick=tightButton.onclick=()=>{
  tight=!tight;
  const url=new URL(location.href);
  if(tight)url.searchParams.set('phaseTight','1');else url.searchParams.delete('phaseTight');
  history.replaceState(history.state,'',url);
  if(!packed)togglePack();
  else{
   syncTight();host.layout(true);api.onchange?.(tight);host.draw();
  }
 };
 const keyKind=()=>(packed?'pack-':'')+kind;
 function togglePack(){
  if(packed)set(kind,step,true,filter,start,false);
  else if(+kind)set('abcd',0,true,'all','both',true);
  else set(kind,step,true,filter,start,true);
 }
 packButton.onclick=()=>packed||half()?togglePack():set('abcd',0,true,'all','both',true);
 q('[data-pack]').onclick=togglePack;
 const half=()=>kind.startsWith('between');
 const limit=()=>host.side()===1?0:(host.side()-1)/2+(half()||start==='center'?0:1);
 const min=()=>kind==='abcd16'?2:1;
 function set(k,n,notify,f=filter,from=start,fold=notify?packed:k.startsWith('pack-'),join){
  const changed=packed!==fold;
  packed=fold;
  if(packed&&!notify)tight=join??(new URLSearchParams(location.search).get('phaseTight')==='1');
  if(!packed&&tight){
   tight=false;
   const url=new URL(location.href);url.searchParams.delete('phaseTight');
   history.replaceState(history.state,'',url);
  }
  syncTight();
  k=k.replace(/^pack-/,'');
  mapButton.disabled=q('[data-map]').disabled=packed;
  for(const b of [packButton,q('[data-pack]')])b.setAttribute('aria-pressed',String(packed));
  start=['center','neighbor'].includes(from)?from:'both';
  filter=+k||k==='root'||!['shared','single'].includes(f)?'all':f;
  kind=k;step=+kind||!Number.isInteger(n)||n<min()?0:n;
  legend.hidden=half();q('.ap-half').hidden=!half();
  packButton.textContent=half()?(kind==='between16'?'4×4':'½'):'4+4';
  packButton.title=half()?'Сложить центры между битами на поле':'Сложить CDEF из A и B на поле и искать по ветвям';
  packButton.setAttribute('aria-label',packButton.title);
  picked=null;hit=null;
  if(changed)host.layout?.(packed);
  if(notify)api.onchange?.(changed?tight:undefined);
  host.draw();
 }
 function show(on,save=true){
  if(on&&!packed&&mapped===null){mapped=true;syncMap()}
  panel.hidden=!on;button.setAttribute('aria-pressed',String(on));
  if(save){
   const url=new URL(location.href);
   if(on)url.searchParams.set('abcd','1');else url.searchParams.delete('abcd');
   if(mapped!==null)url.searchParams.set('phaseMap',mapped?'1':'0');
   history.replaceState(history.state,'',url);
  }
  if(on&&save)api.onshow?.();
  host.draw();
 }
 button.onclick=()=>{
  if(panel.hidden&&+kind)set('abcd',0,true);
  show(panel.hidden||!panel.offsetWidth);
 };
 q('[data-close-phases]').onclick=()=>show(false);
 q('[data-phase-search]').onclick=()=>api.search?.();
 for(const b of panel.querySelectorAll('[data-start]'))b.onclick=()=>{
  const from=b.dataset.start;
  set(kind,from==='center'&&step>(host.side()-1)/2?0:step,true,filter,from);
 };
 for(const b of panel.querySelectorAll('[data-branch]'))b.onclick=()=>{
  const k=b.dataset.branch;
  if(k.startsWith('between')){
   if(!packed&&!mapped)toggleMap();
   set(k,half()?step:1,true,half()?filter:'all',half()?start:'center');
  }else set(k,step,true);
 };
 for(const b of panel.querySelectorAll('[data-layer]'))b.onclick=()=>{layer=+b.dataset.layer;host.draw()};
 for(const b of panel.querySelectorAll('[data-cells]'))b.onclick=()=>set(kind,step,true,b.dataset.cells);
 q('[data-edge-all]').onclick=()=>set(kind,0,true);
 q('[data-dec]').onclick=()=>set(kind,step?step-1:limit(),true);
 q('[data-inc]').onclick=()=>set(kind,step?step+1:min(),true);
 input.onchange=()=>set(kind,Math.min(limit(),Math.max(min(),Math.floor(input.valueAsNumber))),true);
 panel.onkeydown=e=>{
  if(e.key==='Escape'){e.preventDefault();show(false)}
  if(e.key==='Enter'&&e.target===input)input.blur();
  e.stopPropagation();
 };
 head.onpointerdown=e=>{
  if(e.target.closest('button')||e.button||!e.isPrimary)return;
  const b=panel.getBoundingClientRect();drag=[e.clientX-b.left,e.clientY-b.top];
  head.setPointerCapture(e.pointerId);
 };
 function locate(x,y){
  panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,x))+'px';
  panel.style.top=Math.max(0,Math.min(innerHeight-panel.offsetHeight,y))+'px';
  panel.style.right='auto';
 }
 head.onpointermove=e=>{if(drag)locate(e.clientX-drag[0],e.clientY-drag[1])};
 head.onlostpointercapture=()=>{drag=null};
 window.addEventListener('resize',()=>{
  if(panel.offsetWidth&&panel.style.left)locate(panel.offsetLeft,panel.offsetTop);
 });
 canvas.onclick=e=>{
  const b=canvas.getBoundingClientRect(),x=e.clientX-b.left,y=e.clientY-b.top;
  for(const r of regions){
   const i=Math.floor((x-r.x)/r.u),j=Math.floor((y-r.y)/r.u);
   if(i<0||j<0||i>=r.tile.w||j>=r.tile.h)continue;
   const p=r.tile.at(i,j);
   picked=p<0||p===picked?null:p;host.draw();return;
  }
 };
 const raster=document.createElement('canvas'),small=raster.getContext('2d');
 const pixels=[0xff463122,0xfff2d162,0xffaf7eff,0xff86edff];
 let plan;
 function prepare(){
  const side=host.side(),key=[side,keyKind(),step,filter,start].join('/');
  if(plan?.key!==key){
   const tiles=SpiralPhases.tiles(side,keyKind(),step,filter,start);
   const coverage=SpiralPhases.coverage(side,tiles);
   // For comparison show both complete squares in the original coordinates.
   // Only the route for a spiral needs symmetric padding around С.
   const visible=!packed&&kind==='root'&&!step?tiles.map(t=>t.origin==='Ц'?t:{...t,w:side,h:side,
    at:(i,j)=>t.at(i,j+1),
    local(p){const xy=t.local(p);return xy&&[xy[0],xy[1]-1]}
   }):tiles;
   plan={key,tiles:visible,centres:half()?SpiralPhases.distinct(tiles):[],...coverage};
  }
 }
 function draw(frame){
  if(panel.hidden||!panel.offsetWidth)return;
  prepare();
  const side=host.side(),end=limit();
  const tiles=plan.tiles,dual=start==='both'&&side>1&&!+kind;
  q('.ap-start').hidden=!!+kind;
  for(const b of panel.querySelectorAll('[data-start]')){
   b.setAttribute('aria-pressed',String(start===b.dataset.start));
   b.disabled=side===1&&b.dataset.start==='neighbor';
  }
  q('.ap-filter').hidden=!!+kind||kind==='root';
  for(const b of panel.querySelectorAll('[data-cells]'))b.setAttribute('aria-pressed',String(filter===b.dataset.cells));
  const {area,columns,rows,items:slots}=SpiralPhases.slots(tiles,side===1&&!+kind?'root':kind,dual);
  counter.textContent=half()?'Центров '+plan.centres.length+' · Ячеек '+plan.count:'к'+frame+' · '+(+kind?kind+' фаз':step?'шаг '+step+' / '+end:'клеток '+plan.count+' / '+side**2);
  for(const b of panel.querySelectorAll('[data-branch]'))b.setAttribute('aria-pressed',String(b.dataset.branch===kind));
  for(const b of panel.querySelectorAll('[data-layer]'))b.setAttribute('aria-pressed',String(+b.dataset.layer===layer));
  q('.ap-steps').hidden=!!+kind;
  q('[data-edge-all]').setAttribute('aria-pressed',String(!step));
  q('[data-inc]').disabled=step>=end||end<min();
  q('[data-dec]').disabled=end<min();
  input.min=min();input.max=end;input.disabled=end<min();
  if(document.activeElement!==input)input.value=step||'';
  input.placeholder='все';
  canvas.style.height=dual?'min('+(182+area*18)+'px, 53dvh)':'';
  const W=canvas.clientWidth,H=canvas.clientHeight,ratio=devicePixelRatio||1;
  const cw=Math.round(W*ratio),ch=Math.round(H*ratio);
  if(canvas.width!==cw||canvas.height!==ch){canvas.width=cw;canvas.height=ch}
  ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,W,H);
  ctx.imageSmoothingEnabled=false;
  regions=[];
  if(!tiles.length){info.textContent='Шаг вне поля. Выберите «До края» или увеличьте квадрат.';return}
  const grid=host.plane(layer===3?1:layer),other=layer===3?host.plane(2):null;
  const read=p=>{
   const a=grid.values[p];if(!other)return a;
   const b=other.values[p];
   return a<0||b<0?-1:logic==='or'?(a|b):logic==='and'?(a&b):host.empty()?a===b?-1:a:2*a+b;
  };
  const logic=layer===3&&hit?.field===3&&hit?.phaseName&&['or','and'].includes(hit.reading)?hit.reading:null;
  const paired=layer===3&&!host.empty()&&!logic;
  const label=v=>v<0?'·':paired?['00','01','10','11'][v]:String(v);
  const joined=tight?box(W,H):null;
  const unit=joined?Math.min(W/joined.cols,H/joined.rows):0;
  const u0=W/columns,v0=H/rows,gap=columns>8?0:3,caption=!joined&&v0>38?16:0;
  const selected=hit?.phaseName&&hit.field===layer?new Set(hit.cells):null;
  const occurrences=new Map();
  if(hit?.branchNames&&hit.field===layer)hit.branchNames.forEach((name,i)=>{
   if(!occurrences.has(name))occurrences.set(name,new Set());
   occurrences.get(name).add(hit.cells[i]);
  });
  const common=[];
  for(const {name,tile,col,row,left,top} of joined?.branches||slots){
   const {w,h}=tile;
   const u=unit||Math.min((u0-gap*2)/w,(v0-caption-gap*2)/h);
   const x=joined?(W-joined.cols*u)/2+left*u:col*u0+(u0-u*w)/2;
   const y=joined?(H-joined.rows*u)/2+top*u:row*v0+caption+(v0-caption-u*h)/2;
   regions.push({tile,x,y,u});
   const match=occurrences.get(name)||(selected&&hit.phaseName===tile.id?selected:null);
   if(caption){
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='600 12px system-ui';
    ctx.fillStyle=match?'#77ffab':colors[layer];
    const title=+kind?name.split(' · ')[1]:kind==='root'?name+' · '+plan.counts[tile.origin]:name;
    ctx.fillText(title,col*u0+u0/2,row*v0+caption/2);
   }
   ctx.fillStyle='#0b1721';ctx.fillRect(x,y,u*w,u*h);
   const tiny=u<5;
   if(tiny&&(raster.width!==w||raster.height!==h)){raster.width=w;raster.height=h}
   const img=tiny?small.createImageData(w,h):null,data=tiny?new Uint32Array(img.data.buffer):null;
   const digits=u>=(paired?19:11);
   if(digits)ctx.font='bold '+Math.min(18,Math.floor(u*(paired?.56:.73)))+'px monospace';
   for(let j=0;j<h;j++)for(let i=0;i<w;i++){
    const p=tile.at(i,j);if(p<0)continue;
    const v=read(p),left=x+i*u,top=y+j*u;
    if(v>=0){
     if(tiny)data[j*w+i]=pixels[v];
     else{
      ctx.fillStyle=['#223146','#62d1f2','#ff7eaf','#ffed86'][v];
      ctx.fillRect(left,top,u-1,u-1);
      if(digits){
       ctx.fillStyle=v?'#071421':'#b8d1e6';ctx.textAlign='center';ctx.textBaseline='middle';
       ctx.fillText(label(v),left+u/2,top+u/2);
      }
     }
    }
    if(p===picked)common.push(name);
    if(p===picked||match&&match.has(p)||!tile.radius&&(p===tile.root||p===(side*side-1)/2+(tile.origin==='С'?1:0))){
     ctx.strokeStyle=p===picked?'#ff785e':match&&match.has(p)?'#7cff9c':'#ffdb75';
     ctx.lineWidth=p===picked?3:2;
     if(!tiny)ctx.strokeRect(left+.5,top+.5,u-1,u-1);
    }
   }
   if(tiny){
    small.putImageData(img,0,0);ctx.imageSmoothingEnabled=u<1;ctx.drawImage(raster,x,y,w*u,h*u);
    const highlight=(p,color)=>{
     if(p==null)return;
     const xy=tile.local?.(p);
     if(xy){ctx.fillStyle=color;ctx.fillRect(x+(xy[0]+.5)*u-1.5,y+(xy[1]+.5)*u-1.5,3,3)}
    };
    highlight(tile.root,'#ffdb75');highlight(picked,'#ff785e');
    if(match)for(const p of match)highlight(p,'#7cff9c');
   }
   if(tile.radius)markCentre(ctx,x+tile.radius*u,y+tile.radius*u,u,match);
  }
  info.textContent=picked!==null&&common.length?'X '+picked%side+' · Y '+Math.floor(picked/side)+' · '+fields[layer]+' '+label(read(picked))+' · '+common.join(' ')+' · ×'+common.length:
   occurrences.size?'Вплотную · '+hit.joinedLabel:
   selected?'Найдено · '+SpiralPhases.label(hit.phaseName)+' · '+(logic==='or'?'ИЛИ':logic==='and'?'И':fields[layer])+' · X '+hit.c+' · Y '+hit.r:
   +kind?'Нажмите на ячейку для просмотра координат':
   half()?(kind==='between16'?'Первое число — угол, второе — стык. ':'Стык четырёх битов. ')+
    (tiles.length!==plan.centres.length?'Совпавшие центры учтены один раз.':step?'Квадраты '+(2*step)+' × '+(2*step):'До ближайшего края.'):
   kind==='root'?'A — центр, B — клетка справа. Нажмите на клетку, чтобы увидеть её координаты.':
   'Жёлтым отмечены начала ветвей. Нажмите на клетку, чтобы увидеть все её вхождения.';
 }
 // Cache the stationary marks independently of playback. Only actual
 // painted samples receive colour, including in packed and partial fields.
 const layers=new Map();
 // Overview uses one pixel per original address before scaling, like the
 // base grid. Reuse the same scratch image for each level and pane.
 const tint=document.createElement('canvas'),tintCtx=tint.getContext('2d');
 const rgba=tones.map((tone,i)=>i?[1,3,5].map(k=>parseInt(tone.slice(k,k+2),16)).concat(128):[6,16,28,153]);
 let tintImage;
 function overview(brush,side,f){
  if(tint.width!==side||!tintImage){
   tint.width=tint.height=side;tintImage=tintCtx.createImageData(side,side);
  }
  const {data}=tintImage;
  brush.imageSmoothingEnabled=f.u<1;
  function group(tiles){
   for(const {cols,rows,rx,ry,nx,ny,sx,sy} of tiles)for(let j=0;j<rows;j++){
    let p=(ry+j*ny)*side+rx,k=4*((sy+j)*side+sx);
    for(let i=0;i<cols;i++,p+=nx){
     const color=rgba[plan.map[p]];
     data[k++]=color[0];data[k++]=color[1];data[k++]=color[2];data[k++]=color[3];
    }
   }
   tintCtx.putImageData(tintImage,0,0);
   for(const {cols,rows,sx,sy,x,y} of tiles)if(cols&&rows)
    brush.drawImage(tint,sx,sy,cols,rows,x,y,cols*f.u,rows*f.u);
  }
  if(!f.noBase)group([{x:f.x,y:f.y,cols:side,rows:side,rx:0,ry:0,nx:1,ny:1,sx:0,sy:0}]);
  for(const tiles of f.groups)group(tiles);
 }
 function markCentre(brush,x,y,u,selected=false){
  const r=Math.min(9,Math.max(2,u*.16));
  brush.save();brush.beginPath();brush.moveTo(x,y-r);brush.lineTo(x+r,y);brush.lineTo(x,y+r);brush.lineTo(x-r,y);brush.closePath();
  brush.fillStyle=selected?'#81ffa3':'#ffdc69';brush.fill();
  brush.strokeStyle='#301d09';brush.lineWidth=1.5;brush.stroke();brush.restore();
 }
 function project(visible){
  for(const f of layers.keys())if(!mapped||packed||!visible.includes(f))layers.delete(f);
  if(!mapped||packed)return;
  prepare();
  const side=host.side(),middle=(side*side-1)/2;
  for(const f of visible){
   const {W,H,x,y,u,ctx}=f;
   if(!(u>0))continue;
   const key=[plan.key,W,H,x,y,u,f.noBase,...f.groups.map(g=>{
    const q=g[0];return [q.nx,q.ny,q.x,q.y,g.at(-1).x,g.at(-1).y].join(',');
   })].join('/');
   let layer=layers.get(f);
   if(layer?.key!==key){
    const surface=layer?.surface||document.createElement('canvas');
    if(surface.width!==W||surface.height!==H){surface.width=W;surface.height=H}
    const brush=surface.getContext('2d');brush.clearRect(0,0,W,H);
    const marks=tones.map(()=>new Path2D()),split=!f.flow;
    function paint({x,y,cols=side,rows=side,rx=0,ry=0,nx=1,ny=1}){
     const left=Math.max(0,Math.floor(-x/u)),right=Math.min(cols,Math.ceil((W-x)/u));
     const top=Math.max(0,Math.floor(-y/u)),bottom=Math.min(rows,Math.ceil((H-y)/u));
     for(let j=top;j<bottom;j++)for(let i=left;i<right;i++){
      const p=(ry+j*ny)*side+rx+i*nx,n=plan.map[p];
      const a=x+i*u,b=y+j*u;
      if(!n){
       brush.fillStyle='#06101c99';
       brush.fillRect(a,b,u,u);
       continue;
      }
      if(half())continue;
      // Four subcells have digits near the corners. Keep the marker
      // between the upper two digits, or use a thin stripe at low zoom.
      if(split&&u<24){
       brush.fillStyle=tones[n];brush.fillRect(a+1,b+1,u-2,1.5);continue;
      }
      const path=marks[n],r=Math.min(7,u*(split?.09:.12)),inset=r+Math.min(1.6,u*.085);
      const cx=a+(split?u/2:inset),cy=b+inset;
      if(n===1||n===4){
       path.moveTo(cx+r,cy);path.arc(cx,cy,r,0,2*Math.PI);
      }else{
       const d=r*1.17;
       path.moveTo(cx,cy-d);path.lineTo(cx+d,cy);path.lineTo(cx,cy+d);path.lineTo(cx-d,cy);path.closePath();
      }
      if(!+kind&&u>=16&&(p===middle||p===middle+1)){
       brush.strokeStyle=tones[n];brush.lineWidth=2;brush.strokeRect(a+2,b+2,u-4,u-4);
      }
     }
    }
    if(u<10)overview(brush,side,f);
    else{
     if(!f.noBase)paint({x,y});
     if(f.corners)for(const q of f.corners)paint(q);
     for(let n=1;n<=4;n++){
      brush.strokeStyle='#051523';brush.lineWidth=Math.min(3,u*.1);
      brush.stroke(marks[n]);brush.fillStyle=tones[n];brush.fill(marks[n]);
     }
    }
    layer={surface,key};layers.set(f,layer);
   }
   ctx.save();ctx.globalCompositeOperation='source-atop';ctx.drawImage(layer.surface,0,0);ctx.restore();
   if(half()&&!f.noBase){
    ctx.save();
    const anchors=new Set();
    for(const t of plan.tiles){
     if(anchors.has(t.anchor)||u<9)continue;
     anchors.add(t.anchor);
     const left=x+t.anchor%side*u,top=y+Math.floor(t.anchor/side)*u;
     const tag=kind==='between16'?t.name.split('·')[0]:t.name[0];
     ctx.strokeStyle=t.origin==='Ц'?'#59dcff':'#86edaa';ctx.lineWidth=2;
     ctx.strokeRect(left+2,top+2,u-4,u-4);
     if(u>=45&&f.flow){
      ctx.fillStyle='#0b1721';ctx.fillRect(left+4,top+4,23,15);
      ctx.fillStyle=ctx.strokeStyle;ctx.font='bold 11px system-ui';ctx.textAlign='left';ctx.textBaseline='top';
      ctx.fillText(tag,left+8,top+5);
     }
    }
    for(const t of plan.centres)markCentre(ctx,x+(t.cx2+1)*u/2,y+(t.cy2+1)*u/2,u,t.id===hit?.phaseName);
    ctx.restore();
   }
  }
 }
 function describe(p){
  if((!mapped&&!packed)||!plan||p===undefined)return '';
  const n=plan.map[p];
  if(!n)return 'Вне выбранных фаз';
  const origin=n===1||n===4?'Ц':'С';
  const names=kind==='root'||+kind?[]:(half()?plan.centres:plan.tiles).filter(t=>t.local(p)).map(t=>SpiralPhases.label(t.id));
  return 'Фаза '+n+' · '+(names.length?names.join(' '):SpiralPhases.label(origin));
 }
 function outline(fields){
  if(panel.hidden||!panel.offsetWidth||picked===null)return;
  const f=fields[layer],side=host.side();
  if(f.section.hidden||f.noBase||!f.u)return;
  const {ctx,u}=f,size=Math.max(4,u);
  const x=f.x+(picked%side+.5)*u,y=f.y+(Math.floor(picked/side)+.5)*u;
  ctx.save();ctx.lineWidth=2;ctx.strokeStyle='#90ffae';
  ctx.strokeRect(x-size/2+1,y-size/2+1,size-2,size-2);ctx.restore();
 }
 function box(W,H){
  prepare();
  if(tight&&joinedSize)[W,H]=joinedSize;
  return SpiralPhases.layout(plan.tiles,host.side()===1?'root':kind,W,H,tight);
 }
 function labels(f){
  if(!f.branches)return;
  const {ctx,u}=f;
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';
  if(!f.branches.length){
   ctx.fillStyle='#ffdb75';ctx.font='14px system-ui';
   ctx.fillText('Шаг вне поля · выберите «До края»',f.x+f.cols*u/2,f.y+f.rows*u/2);
  }
  for(const {tile,name,x,y,head} of f.branches){
   const w=tile.w*u,h=tile.h*u;
   if(x+w<0||x>f.W||y+h<0||y-head*u>f.H)continue;
   const color=tile.origin==='Ц'?'#59dcff':'#86edaa';
   const selected=hit?.phaseName===tile.id;
   if(!tight){
    ctx.strokeStyle=selected?'#78ff9f':color+'77';ctx.lineWidth=selected?2:1;
    ctx.strokeRect(x-.5,y-.5,w+1,h+1);
    ctx.fillStyle=selected?'#78ff9f':color;
    ctx.font='bold '+Math.min(20,Math.max(7,Math.floor(head*u*.78)))+'px system-ui';
    ctx.fillText(name,x+w/2,y-head*u/2,Math.max(1,w));
   }
   if(tile.radius)markCentre(ctx,x+tile.radius*u,y+tile.radius*u,u,selected);
   const pos=tile.local(picked??tile.root);
   if(pos&&u>=4){
    ctx.strokeStyle=picked===null?color:'#90ffae';ctx.lineWidth=2;
    ctx.strokeRect(x+pos[0]*u+1,y+pos[1]*u+1,u-2,u-2);
   }
  }
  ctx.restore();
 }
 const api={show,set,draw,project,describe,outline,box,labels,
  joinSize(size){joinedSize=size;host.draw()},get packed(){return packed},get tight(){return packed&&tight},
  unpack(){if(packed)togglePack()},get layer(){return layer},get selected(){return hit},
  mark(value){
  if(hit!==value&&(value?.phaseName||value?.branchNames)){layer=value.field;picked=null}
  hit=value;
 },get start(){return start},get filter(){return filter},get kind(){return keyKind()},get step(){return step}};
 return api;
}
