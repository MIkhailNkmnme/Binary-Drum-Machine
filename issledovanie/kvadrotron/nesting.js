// Кватроскоп · «Начало». Отдельная сцена, одна единица координат равна ½ малого ребра.
(()=>{
'use strict';
const dialog=document.getElementById('sq-nesting');
const launch=document.getElementById('sq-nest-open');
const split=dialog.querySelector('#nest-split'),topBar=dialog.querySelector('#nest-top');
const left=dialog.querySelector('#nest-left'),right=left.cloneNode(true);
right.id='nest-right';
right.setAttribute('aria-label','Правое построение');
for(const el of right.querySelectorAll('[id]'))el.id=el.id.replace('nest-','nest-right-');
right.querySelector('canvas').setAttribute('aria-describedby','nest-right-hint');
right.hidden=true;
left.after(right);
const params=new URLSearchParams(location.search);
const preset=params.get('nest');
const pyramids=preset==='pyramids';
// Ссылка с двумя высотами открывает две пирамиды. Редактор задаётся отдельно.
const twoHeights=params.has('left')&&params.has('right');
const editing=pyramids&&(params.get('compare')==='0'||(params.get('compare')!=='1'&&!twoHeights));
const sample=params.get('sample')==='1';
dialog.toggleAttribute('data-editing',editing);
left.hidden=editing;
const editor=dialog.querySelector('#nest-editor');
editor.hidden=!editing;
dialog.toggleAttribute('data-pyramids',pyramids);
const pieceColors=['#59dcff','#86edaa','#ffba59','#ff829d','#c5a0ff','#f5ed76'];
const pieceLetters='ABCDEF';
const crossings=[{axis:'x',first:2,label:'C∩D',color:'#ffa887'},{axis:'z',first:4,label:'E∩F',color:'#e8ceff'}];
const comparison=pyramids||['rows','compare','filled','vertices','overlap'].includes(preset);
const storageKey=kvCatalog.namespace+'nesting:v1'+(comparison?':'+preset:'');
const axisColors=['#ff9285','#8bea9b','#84c8ff'];
const css=getComputedStyle(dialog);
const colors=[null,css.getPropertyValue('--small').trim(),css.getPropertyValue('--large').trim()];
const names=['Центр','Малый','Большой'],axes='XYZ';
const cube=(size,p=[0,0,0])=>({size,p});

// Сканируем от каждой грани независимо, в координатах модели, без участия камеры.
// Все границы заданы в полурёбрах. Для смещённых на полребра шахматок
// переходим на общую мелкую сетку, чтобы не округлять их положение.
function scanVoidFaces(cubes,{low,high}){
 let step=2;
 for(const {p,size} of cubes.keys()){
  if(p.some((x,i)=>(x-size-low[i])%2)){step=1;break}
 }
 const lengths=high.map((x,i)=>(x-low[i])/step);
 const [nx,ny,nz]=lengths,volume=nx*ny*nz;
 if(volume>4000000)return null;
 const strides=[1,nx,nx*ny],flags=new Uint8Array(volume);
 const occupied=64;
 for(const {p,size} of cubes.keys()){
  const [x,y,z]=p.map((x,i)=>(x-size-low[i])/step),side=2*size/step;
  for(let k=z;k<z+side;k++)for(let j=y;j<y+side;j++){
   const start=x+nx*j+nx*ny*k;
   flags.fill(occupied,start,start+side);
  }
 }
 const faces=[],layers=new Map();
 let total=0,maximum=0;
 for(let axis=0;axis<3;axis++){
  const u=(axis+1)%3,v=(axis+2)%3;
  const n=lengths[axis],width=lengths[u],height=lengths[v];
  for(const sign of [-1,1]){
   const mask=1<<faces.length;
   const counts=new Uint32Array(width*height);
   let sum=0;
   for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const base=i*strides[u]+j*strides[v],col=j*width+i;
    let entered=false;
    // При нечётной глубине обе встречные карты доходят до центрального слоя.
    for(let d=0;2*d<n;d++){
     const depth=sign<0?d:n-1-d;
     const index=base+depth*strides[axis];
     if(flags[index]===occupied){entered=true;continue}
     if(!entered)continue;
     counts[col]++;sum++;
     if(!flags[index]){
      // В общей статистике одна позиция учитывается ровно один раз.
      const y=low[1]+(Math.floor(index/nx)%ny+.5)*step;
      layers.set(y,(layers.get(y)||0)+1);
      total++;
     }
     flags[index]|=mask;
    }
    maximum=Math.max(maximum,counts[col]);
   }
   faces.push({axis,sign,u,v,width,height,mask,counts,sum});
  }
 }
 return {faces,step,low,high,strides,flags,layers,total,maximum};
}

const offsets=[['Центр',0,0],['−X',-1,0],['+X',1,0],['−Z',0,-1],['+Z',0,1]];
// Координаты задаются в полурёбрах. Ориентация хранится как перестановка
// осей со знаками, поэтому четверть оборота не вносит ошибок округления.
const neutral=()=>({shift:[0,0,0],order:[1,2,3]});
// Четыре поворота из исходного положения. Высота (+Y) переходит в −X, +X, −Z и +Z.
const outward=[[-2,1,3],[2,-1,3],[1,3,-2],[1,-3,2]];
// Вершины относительно центра A в рёбрах. B смотрит вверх, остальные
// четыре боковые — наружу из плоскости Y=0. Порядок осей задаёт поворот.
function sixPoses(edge){
 return [neutral(),{shift:[0,-2*edge,0],order:[1,-2,-3]},
  ...outward.map(order=>({shift:[0,-edge,0],order:order.slice()}))];
}
// Вершина — первый ряд. Координаты заданы в полурёбрах малого кубика.
function* rowPoints(board,r,solid=false){
 const {kind,root:{size,p:[x,y,z]}}=board;
 const edge=2*size,shift=kind==='half'?size:edge;
 const diamond=kind==='diamond';
 const depth=diamond||kind==='quad'?r:0;
 const rowY=y+r*edge;
 // У 1t4 от каждой точки идём на ребро по ±X или ±Z и на ребро вниз.
 // Обходим ромб по строкам Z, чтобы общие точки соседей учесть один раз.
 const dx=solid?1:2,dz=diamond||solid?1:2;
 for(let k=-depth;k<=depth;k+=dz){
  const span=diamond?r-Math.abs(k):r;
  for(let j=-span;j<=span;j+=dx)yield [x+j*shift,rowY,z+k*edge];
 }
}
function orient({shift,order},p,origin){
 return order.map((axis,i)=>{
  const j=Math.abs(axis)-1;
  return origin[i]+shift[i]+Math.sign(axis)*(p[j]-origin[j]);
 });
}
// Обе сцены используют одни и те же вершины, ряды и повороты.
// Вершина A — центр (0,0,0). Единица основного поля равна целому ребру.
function fieldCubes(height,six,mask){
 const poses=six?sixPoses(2):pieceColors.map(neutral);
 const points=new Map();
 for(const [i,pose] of poses.entries()){
  if(!(mask&(1<<i)))continue;
  const [,dx,dz]=offsets[Math.max(0,i-1)],start=i?1:0;
  const origin=[2*dx,2*start,2*dz],board={kind:'quad',root:cube(1,origin)};
  for(let r=0;r<height-start;r++){
   const row=r+start+1,band={first:row,last:row};
   for(const p of rowPoints(board,r)){
    const [x,y,z]=orient(pose,p,origin).map(v=>v/2);
    const key=x+','+y+','+z,other=points.get(key);
    if(other){
     other.tint=crossings.find(pair=>pair.first===i-1).color;
     other.shared=true;other.members+=pieceLetters[i];
    }else points.set(key,{x,y,z,phase:row%2?1:2,bit:1,band,tint:pieceColors[i],members:pieceLetters[i]});
   }
  }
 }
 return [...points.values()];
}
kvCatalog.abcdef={fieldCubes,pieceColors,pieceLetters};

// У каждого поля свой холст, набор кубиков, камера, жесты и хранилище.
function createPane(pane,prefix,storage){
 const get=id=>pane.querySelector('#'+prefix+id);
 const manual=editing&&pane===right;
 const voidToggle=get('voids'),depthToggle=get('depth');
 let onlyVoids=pyramids&&params.get('voids')==='1';
 let depthOn=pyramids&&!onlyVoids&&params.get('depth')==='1';
 let depthView=null;
 let emptyLayers=new Map(),emptyCount=0,emptyError='',voidGrid=null;
 voidToggle.hidden=depthToggle.hidden=!pyramids;
 if(manual)editor.querySelector('#nest-bounds').after(voidToggle,depthToggle);
 voidToggle.title='Шесть карт · пустые клетки после первого кубика до центра с каждой стороны';
 function syncDisplayMode(){
  voidToggle.setAttribute('aria-pressed',String(onlyVoids));
  depthToggle.setAttribute('aria-pressed',String(depthOn));
 }
 syncDisplayMode();
 voidToggle.onclick=()=>{
  onlyVoids=!onlyVoids;depthOn=false;
  syncDisplayMode();syncCommon(true);paint();
 };
 depthToggle.onclick=()=>{
  depthOn=!depthOn;onlyVoids=false;
  syncDisplayMode();syncCommon(true);paint();
 };
 const cubeExample=manual&&params.get('layout')==='cube';
 const joinSteps=['AB','ABC','ABCD','ABCDE','ABCDEF'];
 const sixStep=joinSteps.length;
 const initialJoin=manual&&sample?[...joinSteps,'six'].indexOf(params.get('join')):-1;
 if(cubeExample)storage+=':cube';
 const canvas=pane.querySelector('canvas'),ctx=canvas.getContext('2d');
 const choice=get('choice'),axesPanel=get('axes');
 const lock=get('lock'),hint=get('hint'),moveHint=hint.textContent;
 let locked=false;
 const steps=[...pane.querySelectorAll('[data-step]')],sliders=[get('faces'),get('edges')];
 const rowButtons=[...pane.querySelectorAll('[data-nest-row]')];
 const count=get('count'),even=get('even'),seeds=get('seeds');
 const boardChoice=get('board'),height=get('height'),balance=get('balance');
 const viewBar=get('views'),angles=new Map(),viewPairs=[];
 const axisToggle=get('axis-toggle');
 let axesOn=params.has('axes')?params.get('axes')==='1':!comparison;
 axisToggle.setAttribute('aria-pressed',String(axesOn));
 axisToggle.onclick=()=>{
  axesOn=!axesOn;
  axisToggle.setAttribute('aria-pressed',String(axesOn));
  paint();
 };
 // Камера смотрит из точки (x,y,z). Для второй стороны меняем знаки всех координат.
 function viewPair(col,row,keys,x,y,z,names){
  const button=document.createElement('button');
  button.type='button';
  button.dataset.col=col;
  button.style.gridArea=(row>2?row+1:row)+' / '+col;
  const count=Number(!!x)+Number(!!y)+Number(!!z);
  const kind=keys[0]==='offset'?'Смещённое ребро':['','Грань','Ребро','Вершина'][count];
  button.dataset.kind=String(count);
  const labels=keys.map((key,i)=>{
   const [a,b,c]=[x,y,z].map(v=>i&&v?-v:v);
   angles.set(key,[Math.atan2(a,c),Math.atan2(-b,Math.hypot(a,c))]);
   return names?.[i]??[a,b,c].map((v,j)=>v?(v>0?'+':'−')+axes[j]:'').join('');
  });
  const title=kind+' · '+labels.join(' ⇄ ');
  button.title=title;
  button.onclick=()=>{
   const next=button.dataset.angle===keys[0]&&button.getAttribute('aria-pressed')==='true'?1:0;
   [yaw,pitch]=angles.get(keys[next]);
   syncView();paint();save();
  };
  const preview=document.createElement('canvas');
  preview.width=144;preview.height=108;
  preview.className='nest-mini';
  preview.setAttribute('aria-hidden','true');
  const captions=labels.map(name=>{
   const text=document.createElement('span');
   text.textContent=name;
   return text;
  });
  button.append(captions[0],preview,captions[1]);
  viewPairs.push({button,keys,labels,title,preview,captions});
  viewBar.append(button);
 }
 // Миниатюры строятся из тех же координат, что и большая сцена.
 // У всех кнопок фиксированная высота образца — три ряда от первой видимой вершины.
 function miniatureCubes(kind){
  const sample=new Map();
  const groups=shownPieces.length?shownPieces:[{index:0,color:pieceColors[0]}];
  const hasBase=groups.some(g=>g.index===0);
  for(const g of groups){
   const [,dx,dz]=offsets[Math.max(0,g.index-1)];
   const start=hasBase&&g.index?1:0;
   const board={kind,root:cube(1,[2*dx,2*start,2*dz])};
   for(let r=0;r<3-start;r++)for(const p of rowPoints(board,r)){
    const point=manual?transform(g.index,p,board.root.p):p;
    sample.set(point.join(','),{p:point,color:g.color});
   }
  }
  return [...sample.values()];
 }
 function drawMiniature(preview,angle,sample){
  const pen=preview.getContext('2d'),vectors=basis(...angle);
  const project=([x,y,z])=>vectors[0].map((v,i)=>x*v+y*vectors[1][i]+z*vectors[2][i]);
  const blocks=sample.map(({p,color})=>({
   color,depth:project(p)[2],
   points:Array.from({length:8},(_,m)=>project(p.map((v,i)=>v+(m&(1<<i)?1:-1))))
  })).sort((a,b)=>a.depth-b.depth);
  const points=blocks.flatMap(b=>b.points);
  const xs=points.map(p=>p[0]),ys=points.map(p=>p[1]);
  const x=Math.min(...xs),y=Math.min(...ys),w=Math.max(...xs)-x,h=Math.max(...ys)-y;
  const scale=Math.min((preview.width-9)/w,(preview.height-9)/h);
  pen.save();
  pen.clearRect(0,0,preview.width,preview.height);
  pen.translate(preview.width/2-scale*(x+w/2),preview.height/2-scale*(y+h/2));
  pen.scale(scale,scale);pen.lineWidth=2/scale;pen.lineJoin='round';
  pen.strokeStyle='#081623';
  for(const block of blocks){
   for(let i=0;i<3;i++){
    const depth=vectors[i][2];
    if(Math.abs(depth)<1e-8)continue;
    const side=depth>0?1<<i:0,j=1<<((i+1)%3),k=1<<((i+2)%3);
    const face=path([side,side|j,side|j|k,side|k].map(m=>block.points[m]),true);
    pen.fillStyle=block.color;pen.fill(face);
    pen.fillStyle=['#06142642','#06142606','#06142666'][i];pen.fill(face);
    pen.stroke(face);
   }
  }
  pen.restore();
 }
 function syncView(){
  const kind=active?.kind||(pyramids&&pane===left?'diamond':'quad');
  const signature=kind+'-'+shownPieces.map(g=>g.index+g.color).join('')+(manual?JSON.stringify(poses):'');
  let sample;
  for(const {button,keys,labels,title,preview,captions} of viewPairs){
   const index=keys.findIndex(key=>{
    const [a,b]=angles.get(key);
    return Math.abs(yaw-a)<1e-9&&Math.abs(pitch-b)<1e-9;
   });
   const side=Math.max(0,index);
   button.dataset.angle=keys[side];
   captions.forEach((span,i)=>span.classList.toggle('is-current',i===index));
   const key=signature+':'+keys[side];
   if(preview.dataset.render!==key){
    sample??=miniatureCubes(kind);
    drawMiniature(preview,angles.get(keys[side]),sample);
    preview.dataset.render=key;
   }
   button.setAttribute('aria-pressed',String(index>=0));
   button.setAttribute('aria-label',title+' · Показать '+labels[index===0?1:0]);
  }
 }
 viewPair(1,1,['-xz-1','edge1'],-1,-1,1);
 viewPair(2,1,['left-1','right1'],-1,-1,0);
 viewPair(3,1,['top','bottom'],0,-1,0,['Сверху','Снизу']);
 viewPair(4,1,['right-1','left1'],1,-1,0);
 viewPair(5,1,['xz-1','-x-z1'],1,-1,1);
 viewPair(1,2,['left','right'],-1,0,0,['Слева','Справа']);
 viewPair(5,2,['offset','offset-back'],1,0,-2,['2:1','2:1 ↶']);
 viewPair(1,3,['-xz','edge'],-1,0,1);
 viewPair(5,3,['xz','-x-z'],1,0,1);
 viewPair(1,4,['-xz1','edge-1'],-1,1,1);
 viewPair(2,4,['front1','back-1'],0,1,1);
 viewPair(3,4,['front','back'],0,0,1,['Спереди','Сзади']);
 viewPair(4,4,['back1','front-1'],0,1,-1);
 viewPair(5,4,['xz1','-x-z-1'],1,1,1);
 const shrink=get('shrink'),extend=get('extend');
 const stats=get('stats'),statsBody=stats.querySelector('tbody');
 stats.open=pyramids;
 const requested=Number(params.get(pane===left?'left':'right'));
 const initialHeight=Number.isInteger(requested)&&requested>0?Math.min(requested,Number(height.max)):(pane===left?9:5);
 if(pyramids)storage+=':'+initialHeight;
 if(pyramids&&!editing)storage+=':compare';
 const common=get('common'),layer=get('layer'),pair=get('pair');
 const modes=common.querySelectorAll('[data-common]'),parities=common.querySelectorAll('[data-parity]');
 const shades=Array.from(parities,b=>getComputedStyle(b).getPropertyValue('--c').trim());
 const pieceBar=get('pieces'),apex=get('apex');
 const pieceButtons=pieceBar.querySelectorAll('[data-piece]');
 const pieceNames=pyramids?['Нечётная','Чётная','−X','+X','−Z','+Z'].map((name,i)=>pieceLetters[i]+' '+name):
  ['Основа','Чётная','−X','+X','−Z','+Z'];
 const intersections=new Map();
 let layerYs=[],spatialLayers=false;
 const fills=pieceColors.map(()=>11),fillButtons=[];
 const levels=[0,11,25,50,75,100];
 function syncFills(){
  if(!pyramids)return;
  fillButtons.forEach((button,index)=>{
   button.parentElement.hidden=!pieces[index];
   const value=fills[index];
   button.style.setProperty('--fill',value+'%');
   const label=pieceNames[index]+' · Непрозрачность заливки '+value+'%';
   button.title=label;
   button.setAttribute('aria-label',label);
  });
 }
 if(pyramids){
  const menu=document.createElement('div');
  menu.className='nest-fill-menu';menu.popover='auto';
  menu.setAttribute('role','group');
  pane.append(menu);
  for(const toggle of pieceButtons){
   const index=Number(toggle.dataset.piece);
   if(index<0)continue;
   const holder=document.createElement('div'),button=document.createElement('button');
   holder.className='nest-fill-group';holder.style.setProperty('--c',pieceColors[index]);
   button.className='nest-fill';button.type='button';button.popoverTargetElement=menu;
   button.setAttribute('aria-expanded','false');
   toggle.before(holder);holder.append(toggle,button);
   fillButtons[index]=button;
   button.onclick=e=>{
    e.preventDefault();
    const open=menu.matches(':popover-open');
    if(open)menu.hidePopover();
    if(open&&menu.dataset.piece===String(index))return;
    menu.dataset.piece=index;
    menu.setAttribute('aria-label','Заливка · '+pieceNames[index]);
    menu.style.setProperty('--c',pieceColors[index]);
    menu.replaceChildren(...levels.map(value=>{
     const option=document.createElement('button');
     option.type='button';option.textContent=value+'%';
     option.setAttribute('aria-pressed',String(fills[index]===value));
     option.onclick=()=>{
      fills[index]=value;
      menu.hidePopover();button.focus({preventScroll:true});
      syncFills();paint();save();
     };
     return option;
    }));
    menu.showPopover();
    button.setAttribute('aria-expanded','true');
    const rect=button.getBoundingClientRect();
    const below=innerHeight-rect.bottom;
    const y=below>=menu.offsetHeight+4||below>rect.top?rect.bottom+3:rect.top-menu.offsetHeight-3;
    menu.style.left=clamp(rect.right-menu.offsetWidth,3,innerWidth-menu.offsetWidth-3)+'px';
    menu.style.top=clamp(y,3,innerHeight-menu.offsetHeight-3)+'px';
    menu.querySelector('[aria-pressed=true]').focus({preventScroll:true});
   };
  }
  menu.onbeforetoggle=e=>{
   if(e.newState==='closed')fillButtons[menu.dataset.piece]?.setAttribute('aria-expanded','false');
  };
 }
 const rowChoices=[],rowAvailable=[],highlighted=new Map();
 let previewRow=0,selectedIntersections=0;
 function addCheck(cell,row,mask,name){
  if(onlyVoids)return;
  const label=document.createElement('label'),box=document.createElement('input');
  box.type='checkbox';
  box.setAttribute('aria-label',name);
  label.title=name;
  label.append(box,...cell.childNodes);
  cell.append(label);
  // Нулевая строка управляет всем столбцом, ALL — всей строкой.
  box.dataset.row=row;
  box.dataset.mask=mask;
  box.onchange=()=>{
   for(let n=1;n<rowAvailable.length;n++){
    if(row&&row!==n)continue;
    const bits=mask&rowAvailable[n];
    rowChoices[n]=box.checked?rowChoices[n]|bits:rowChoices[n]&~bits;
   }
   syncChecks();paint();
  };
 }
 function syncChecks(){
  previewRow=0;
  highlighted.clear();
  selectedIntersections=0;
  for(const box of stats.querySelectorAll('input[data-mask]')){
   const row=Number(box.dataset.row),mask=Number(box.dataset.mask);
   let any=false,full=true,available=false;
   for(let n=row||1;n<=(row||rowAvailable.length-1);n++){
    const bits=mask&rowAvailable[n];
    if(!bits)continue;
    available=true;
    if(rowChoices[n]&bits)any=true;
    if((rowChoices[n]&bits)!==bits)full=false;
   }
   box.disabled=!available;
   box.checked=available&&full;
   box.indeterminate=any&&!full;
  }
  for(const g of shownPieces){
   g.displayRows.forEach((cubesInRow,r)=>{
    const n=r+1;
    if(!(rowChoices[n]&(1<<g.index)))return;
    for(const cube of cubesInRow){
     if(highlighted.has(cube)&&!isSharedSelection(cube))selectedIntersections++;
     highlighted.set(cube,(highlighted.get(cube)||0)|(1<<g.index));
    }
   });
  }
 }
 function isSharedSelection(cube){
  const bits=highlighted.get(cube);
  return bits&&(bits&(bits-1));
 }
 if(pyramids){
  height.parentElement.firstChild.textContent='Рядов ';
  hint.textContent='Галочки выделяют слои и шахматки · Тяните для поворота · Колесо для масштаба';
  const preview=n=>{if((onlyVoids||!highlighted.size)&&previewRow!==n){previewRow=n;paint()}};
  statsBody.onpointerover=statsBody.onfocusin=e=>preview(Number(e.target.closest('tr')?.dataset.row)||0);
  statsBody.onpointerleave=statsBody.onfocusout=()=>preview(0);
 }
 const ALL=(1<<pieceNames.length)-1,MAIN_PAIR=3;
 const requestedPiece=params.get('piece');
 let enabled=requestedPiece==='both'?MAIN_PAIR:requestedPiece==='even'?2:ALL;
 const namedSet=params.get(pane===left?'leftPieces':'rightPieces')?.toUpperCase();
 if(pyramids&&namedSet&&/^[A-F]+$/.test(namedSet)){
  enabled=0;
  for(const letter of namedSet)enabled|=1<<pieceLetters.indexOf(letter);
  storage+=':pieces-'+enabled;
 }
 const buildTitle=document.createElement('strong'),buildInfo=document.createElement('span');
 if(pyramids){
  buildTitle.className='nest-build-title';
  get('info').replaceChildren(buildTitle,buildInfo);
 }
 let pieces=[],shownPieces=[],subset=null,peak=false,topIndex=1;
 const marked=new Map();
 let mode=preset==='overlap'&&enabled===ALL?(pane===left?'light':'only'):'',parity='';
 const boards=[];
 let active=null;
 const rowNames={half:'Сдвиг на полребра',quad:'1×4',diamond:'1t4',pair:'1×2'};
 const evenColors=[null,'#86edaa','#ff8eb1'];
 const seedColors=[null,'#ffcf69','#cda1ff'];
 const tint=c=>c?(c.seed?seedColors:c.even?evenColors:colors)[c.size]:'#9ed2ff';
 const poses=pieceColors.map(neutral);
 let editIndex=0,sceneCenter=null;
 const editTabs=[],coordinates=[];
 let beforeCube=null,beforeJoin=null,showLabels=true;
 const joinButtons=[];
 let joinCount,joinDelta,undoJoin,labelButton,sixButton,fieldLink;
 let sixFaces=false;
 function turnSidesOut(){
  beforeCube={orders:poses.slice(2).map(t=>t.order.slice()),enabled,editIndex};
  outward.forEach((order,i)=>poses[i+2].order=order.slice());
  enabled=ALL;
 }
 function toggleCube(){
  beforeJoin=null;
  if(beforeCube){
   beforeCube.orders.forEach((order,i)=>poses[i+2].order=order.slice());
   enabled=beforeCube.enabled;editIndex=beforeCube.editIndex;
   beforeCube=null;
  }else turnSidesOut();
  syncCommon(true);fit();paint();save();saveEditor();
 }
 // Сечение выпуклой оболочки центров кубиков плоскостью Y. У всех
 // шахматок одинаковое ребро, поэтому в этих границах помещается целый куб.
 function hullXZ(points){
  points.sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
  function chain(list){
   const line=[];
   for(const p of list){
    while(line.length>1){
     const a=line.at(-2),b=line.at(-1);
     if((b[0]-a[0])*(p[1]-a[1])-(b[1]-a[1])*(p[0]-a[0])>1e-8)break;
     line.pop();
    }
    line.push(p);
   }
   return line;
  }
  if(points.length<3)return points;
  const lower=chain(points),upper=chain(points.reverse());
  return lower.slice(0,-1).concat(upper.slice(0,-1));
 }
 function sectionAt(vertices,y){
  const points=[];
  for(const [x1,y1,z1] of vertices){
   if(y1===y)points.push([x1,z1]);
   if(y1>=y)continue;
   for(const [x2,y2,z2] of vertices){
    if(y2<=y)continue;
    const s=(y-y1)/(y2-y1);
    points.push([x1+(x2-x1)*s,z1+(z2-z1)*s]);
   }
  }
  return hullXZ(points);
 }
 function hullCorners(){
  const corners=new Set();
  for(const group of shownPieces){
   corners.add(group.root.p);
   // Достаточно вершины и крайних точек квадратного основания.
   const base=group.rows.at(-1);
   for(let dx=-1;dx<=1;dx++)for(let dy=-1;dy<=1;dy++)for(let dz=-1;dz<=1;dz++){
    if(!dx&&!dy&&!dz)continue;
    let best=-Infinity,point;
    for(const {p} of base){
     const value=dx*p[0]+dy*p[1]+dz*p[2];
     if(value>best){best=value;point=p}
    }
    if(point)corners.add(point);
   }
  }
  return [...corners];
 }
 function sectionSpan(polygon,z){
  let from=Infinity,to=-Infinity;
  for(let i=0;i<polygon.length;i++){
   const [x0,z0]=polygon[i],[x1,z1]=polygon[(i+1)%polygon.length];
   if(Math.abs(z0-z)<1e-8){from=Math.min(from,x0);to=Math.max(to,x0)}
   if((z0-z)*(z1-z)<0){
    const x=x0+(x1-x0)*(z-z0)/(z1-z0);
    from=Math.min(from,x);to=Math.max(to,x);
   }
  }
  return [from,to];
 }
 // Выбор грани меняет только камеру. Карты остаются привязаны к осям сборки.
 const faceKeys=['left','right','top','bottom','back','front'];
 const faceNames=['Слева','Справа','Сверху','Снизу','Сзади','Спереди'];
 const facePicker=document.createElement('div');
 facePicker.className='nest-void-faces';
 facePicker.setAttribute('role','group');
 facePicker.setAttribute('aria-label','Карты пустот по граням');
 facePicker.hidden=true;
 if(pyramids)voidToggle.after(facePicker);
 const faceButtons=faceKeys.map((key,i)=>{
  const button=document.createElement('button');
  button.type='button';
  button.style.setProperty('--c',axisColors[i>>1]);
  button.onclick=()=>{
   [yaw,pitch]=angles.get(key);
   syncView();paint();save();
  };
  facePicker.append(button);
  return button;
 });
 function updateVoidFaces(){
  voidGrid=onlyVoids&&subset.size?scanVoidFaces(subset,visibleBounds()):null;
  emptyError=onlyVoids&&subset.size&&!voidGrid?'Слишком большой объём · Сблизьте шахматки':'';
  emptyLayers=voidGrid?.layers??new Map();
  emptyCount=voidGrid?.total??0;
  facePicker.hidden=!voidGrid;
  if(!voidGrid)return;
  for(const [i,{axis,sign,sum}] of voidGrid.faces.entries()){
   const button=faceButtons[i],label=(sign<0?'−':'+')+axes[axis];
   button.textContent=label+' · '+sum;
   button.title=faceNames[i]+' · '+label+' · Пустот на карте '+sum;
   button.setAttribute('aria-label',button.title);
  }
 }
 function drawVoids(layerY){
  if(!voidGrid)return;
  const {project,vectors,unit,w,h}=scene;
  const {faces,low,high,step,maximum,flags,strides}=voidGrid;
  const slice=layerY===undefined?null:(layerY-low[1])/step-.5;
  const size=step*unit;
  const colors=['#203040','#694322','#945521','#bb6c20','#da8d31','#f4b64f','#ffdc83'];
  ctx.save();
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [faceIndex,face] of faces.entries()){
   const {axis,sign,u,v,width,height,counts,mask}=face;
   const facing=sign*vectors[axis][2]/unit;
   faceButtons[faceIndex].setAttribute('aria-pressed',String(facing>1-1e-8));
   if(facing<=1e-8)continue;
   const origin=low.slice();
   origin[axis]=sign>0?high[axis]:low[axis];
   const [ox,oy]=project(origin);
   const ux=step*vectors[u][0],uy=step*vectors[u][1];
   const vx=step*vectors[v][0],vy=step*vectors[v][1];
   // При наведении на строку статистики показываем только вклад её слоя Y.
   const value=(i,j)=>{
    if(slice===null)return counts[j*width+i];
    if(!Number.isInteger(slice))return 0;
    if(axis!==1)return (u===1?i:j)===slice?counts[j*width+i]:0;
    if(slice<0||slice>=(high[1]-low[1])/step)return 0;
    const index=i*strides[u]+j*strides[v]+slice*strides[1];
    return flags[index]&mask?1:0;
   };
   ctx.save();
   ctx.transform(ux,uy,vx,vy,ox,oy);
   ctx.fillStyle=colors[0];ctx.fillRect(0,0,width,height);
   for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const count=value(i,j);
    if(!count)continue;
    ctx.fillStyle=colors[1+Math.round(5*count/maximum)];
    ctx.fillRect(i,j,1,1);
   }
   ctx.restore();
   const corners=[[ox,oy],[ox+ux*width,oy+uy*width],
    [ox+ux*width+vx*height,oy+uy*width+vy*height],[ox+vx*height,oy+vy*height]];
   if(size*facing>=4){
    ctx.beginPath();
    for(let i=1;i<width;i++){
     ctx.moveTo(ox+ux*i,oy+uy*i);ctx.lineTo(ox+ux*i+vx*height,oy+uy*i+vy*height);
    }
    for(let j=1;j<height;j++){
     ctx.moveTo(ox+vx*j,oy+vy*j);ctx.lineTo(ox+vx*j+ux*width,oy+vy*j+uy*width);
    }
    ctx.strokeStyle='#0b151f';ctx.lineWidth=1;ctx.stroke();
   }
   ctx.strokeStyle=axisColors[axis];ctx.lineWidth=1.5;ctx.stroke(path(corners,true));
   // Подписи остаются горизонтальными даже при повороте карты.
   const room=Math.abs(ux*vy-uy*vx)/Math.max(Math.hypot(ux,uy),Math.hypot(vx,vy));
   const font=Math.min(26,Math.floor(room*Math.min(.8,1.16/String(maximum).length)));
   if(font<7)continue;
   ctx.font='bold '+font+'px "Segoe UI",sans-serif';
   for(let j=0;j<height;j++)for(let i=0;i<width;i++){
    const x=ox+(i+.5)*ux+(j+.5)*vx,y=oy+(i+.5)*uy+(j+.5)*vy;
    if(x<-size||x>w+size||y<-size||y>h+size)continue;
    const count=value(i,j);
    ctx.fillStyle=!count?'#92aaba':count/maximum>.45?'#211a0b':'#fff4df';
    ctx.fillText(String(count),x,y);
   }
  }
  ctx.restore();
 }
 function visibleBounds(){
  if(!subset?.size)return null;
  const low=[Infinity,Infinity,Infinity],high=low.map(v=>-v);
  for(const {p,size} of subset.keys())for(let i=0;i<3;i++){
   low[i]=Math.min(low[i],p[i]-size);high[i]=Math.max(high[i],p[i]+size);
  }
  return {low,high};
 }
 const transform=(index,p,origin)=>orient(poses[index],p,origin);
 function positionChanged(){
  return manual&&poses.some(t=>t.shift.some(Boolean)||t.order.some((v,i)=>v!==i+1));
 }
 function editorState(){
  return {poses,editIndex,enabled,sceneCenter,beforeCube,showLabels};
 }
 function saveEditor(){
  if(!manual||sample)return;
  try{localStorage.setItem(storage+':poses',JSON.stringify({...editorState(),beforeJoin}))}catch{}
 }
 function restoreEditor(data){
  const triple=a=>Array.isArray(a)&&a.length===3&&a.every(Number.isSafeInteger);
  const validOrder=a=>triple(a)&&a.map(Math.abs).sort().join()==='1,2,3';
  for(const [i,t] of poses.entries()){
   const saved=data.poses?.[i];
   if(triple(saved?.shift)&&validOrder(saved.order)){
    t.shift=saved.shift;t.order=saved.order;
   }
  }
  if(Number.isInteger(data.enabled))enabled=data.enabled&ALL;
  const previous=data.beforeCube;
  beforeCube=Array.isArray(previous?.orders)&&previous.orders.length===4&&
   previous.orders.every(validOrder)&&Number.isInteger(previous.enabled)&&
   Number.isInteger(previous.editIndex)&&poses[previous.editIndex]?previous:null;
  if(Number.isInteger(data.editIndex)&&poses[data.editIndex])editIndex=data.editIndex;
  if(Array.isArray(data.sceneCenter)&&data.sceneCenter.length===3&&data.sceneCenter.every(Number.isFinite))sceneCenter=data.sceneCenter;
  showLabels=data.showLabels!==false;
 }
 // Шаги пирамиды используют исходные вершины из growBranches, рост по +Y.
 // Отдельная раскладка направляет шахматки к шести граням куба.
 function setAssembly(step,keepView=false){
  if(!beforeJoin){
   beforeJoin=structuredClone({...editorState(),onlyVoids,depthOn});
   showLabels=false;
  }
  beforeCube=null;
  if(step===sixStep){
   poses.splice(0,poses.length,...sixPoses(2*active.root.size));
   enabled=ALL;editIndex=0;
  }else{
   for(let i=0;i<poses.length;i++)poses[i]=neutral();
   enabled=(1<<joinSteps[step].length)-1;
   editIndex=joinSteps[step].length-1;
  }
  if(!keepView)onlyVoids=depthOn=false;
 }
 function refreshAssembly(){
  rowChoices.length=0;previewRow=0;
  syncDisplayMode();syncCommon(true);fit();paint();save();saveEditor();
 }
 function syncAssembly(){
  const {root,rows}=active,edge=2*root.size;
  const [x,y,z]=root.p;
  const side=2*rows.length-1,limit=(rows.length-1)*edge;
  sixFaces=rows.length>1&&sixPoses(edge).every(({order,shift},i)=>
   order.every((v,j)=>poses[i].order[j]===v&&poses[i].shift[j]===shift[j]));
  sixButton.disabled=!pieces[1];
  sixButton.setAttribute('aria-pressed',String(sixFaces&&enabled===ALL));
  sixButton.textContent='ABCDEF → '+side+' × '+side+' × '+side;
  // Ряд r от 0 до N−1 имеет центр (x, y+r·edge, z).
  // Центры по X и Z идут от −r до +r относительно оси с шагом в ребро.
  let target=0,inside=0;
  if(sixFaces)target=side**3;
  else for(let r=0;r<rows.length;r++)target+=(2*r+1)**2;
  for(const {size,p} of subset.keys()){
   const dx=p[0]-x,dy=p[1]-y,dz=p[2]-z;
   if(size!==root.size||dx%edge||dy%edge||dz%edge)continue;
   const radius=sixFaces?limit:dy;
   if(Math.abs(dy)<=limit&&Math.abs(dx)<=radius&&Math.abs(dz)<=radius)inside++;
  }
  const missing=target-inside,outside=subset.size-inside;
  joinCount.textContent=(sixFaces?'Куб · ':'Пирамида · ')+inside+' / '+target;
  joinCount.title=sixFaces?'Занятые позиции во всём кубе, включая наружные слои':'Сколько мест в квадратной пирамиде занимают видимые кубики';
  joinDelta.textContent=sixFaces?'Свободно '+missing+' · Общих '+(shownPieces.reduce((sum,g)=>sum+g.members.size,0)-subset.size):
   'Осталось '+missing+' · Вне сетки '+outside;
  joinDelta.toggleAttribute('data-complete',!missing&&!outside);
  const aligned=!positionChanged();
  joinButtons.forEach((button,i)=>{
   button.disabled=!pieces[1];
   button.setAttribute('aria-pressed',String(aligned&&!!pieces[1]&&enabled===(1<<joinSteps[i].length)-1));
  });
  // В основное поле передаются только две стандартные раскладки.
  // Произвольные ручные сдвиги и повороты остаются в редакторе.
  fieldLink.hidden=(!aligned&&!sixFaces)||!shownPieces.length;
  if(!fieldLink.hidden){
   const url=new URL(editor.dataset.field,document.baseURI);
   url.searchParams.set('rows',rows.length);
   url.searchParams.set('pieces',shownPieces.map(g=>pieceLetters[g.index]).join(''));
   url.hash=sixFaces?'abcdef-six':'abcdef';
   fieldLink.href=url.href;
  }
  undoJoin.disabled=!beforeJoin;
  labelButton.setAttribute('aria-pressed',String(showLabels));
 }
 function mountEditor(){
  let data;
  try{if(!sample)data=JSON.parse(localStorage.getItem(storage+':poses'))}catch{}
  if(data){
   restoreEditor(data);
   if(Array.isArray(data.beforeJoin?.poses)&&data.beforeJoin.poses.length===poses.length)beforeJoin=data.beforeJoin;
  }else{
   editIndex=Math.max(0,poses.findIndex((_,i)=>enabled&(1<<i)));
   if(cubeExample){editIndex=4;turnSidesOut()}
   if(initialJoin>=0&&active.rows.length>1)setAssembly(initialJoin,true);
  }
  editor.querySelector('#nest-cube').onclick=toggleCube;
  const control=(text,action,label)=>{
   const b=document.createElement('button');
   b.type='button';b.textContent=text;b.onclick=action;b.setAttribute('aria-label',label);
   return b;
  };
  const assembly=document.createElement('div'),steps=document.createElement('div'),status=document.createElement('div');
  assembly.id='nest-assembly';
  joinCount=document.createElement('output');
  sixButton=control('',()=>{setAssembly(sixStep);refreshAssembly()},'Направить шесть шахматок к граням куба без пересечений. Часть мест останется свободной');
  sixButton.title=sixButton.getAttribute('aria-label');
  steps.setAttribute('role','group');steps.setAttribute('aria-label','Собрать пирамиду по шагам');
  for(const [i,letters] of joinSteps.entries()){
   const label='Собрать '+letters+' в исходных координатах'+(i===4?'':' и скрыть остальные шахматки');
   const button=control(letters,()=>{setAssembly(i);refreshAssembly()},label);
   button.title=label;button.style.setProperty('--c',pieceColors[i+1]);
   joinButtons.push(button);steps.append(button);
  }
  labelButton=control('∩',()=>{showLabels=!showLabels;syncAssembly();paint();saveEditor()},'Подписи общих кубиков');
  joinDelta=document.createElement('output');
  undoJoin=control('↶',()=>{
   restoreEditor(beforeJoin);
   onlyVoids=!!beforeJoin.onlyVoids;depthOn=!!beforeJoin.depthOn;
   beforeJoin=null;refreshAssembly();
  },'Вернуть положение и видимость шахматок до сборки');
  for(const b of [labelButton,undoJoin])b.title=b.getAttribute('aria-label');
  status.append(labelButton,joinDelta,undoJoin);
  fieldLink=document.createElement('a');
  fieldLink.target='_blank';fieldLink.rel='noopener';fieldLink.textContent='Кватроскоп I · 3D ↗';
  fieldLink.title='Открыть эту сборку в основном поле с теми же рядами и шахматками';
  assembly.append(steps,sixButton,joinCount,status,fieldLink);
  editor.querySelector('#nest-cube').before(assembly);
  for(const [i,color] of pieceColors.entries()){
   const button=control(pieceLetters[i],()=>{
    editIndex=i;enabled|=1<<i;
    syncCommon(true);paint();saveEditor();
   },'Перемещать шахматку '+pieceLetters[i]);
   button.style.setProperty('--c',color);
   editTabs.push(button);editor.querySelector('#nest-edit-pieces').append(button);
  }
  for(const [i,name] of [...axes].entries()){
   const axisRow=selector=>{
    const line=document.createElement('div'),tag=document.createElement('b');
    line.style.setProperty('--c',axisColors[i]);tag.textContent=name;line.append(tag);
    editor.querySelector(selector).append(line);
    return line;
   };
   const line=axisRow('#nest-translate');
   const field=document.createElement('input');
   field.type='number';field.step='0.5';field.setAttribute('aria-label','Координата '+name+' в рёбрах');
   coordinates.push(field);
   field.onchange=()=>{
    const p=pieces[editIndex]?.root?.p;
    const value=Math.round(field.valueAsNumber*2);
    if(!p||!Number.isSafeInteger(value)){syncEditor();return}
    poses[editIndex].shift[i]+=value-p[i];applyPose();
   };
   field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
   for(const delta of [-2,-1,0,1,2]){
    if(!delta){line.append(field);continue}
    const title=(delta<0?'−':'+')+(Math.abs(delta)===2?'1':'½');
    line.append(control(title,()=>{
     poses[editIndex].shift[i]+=delta;applyPose();
    },'Сдвинуть по '+name+' на '+title));
   }
   const turns=axisRow('#nest-turns');
   for(const sign of [-1,1]){
    const label=sign<0?'−90°':'+90°';
    turns.append(control(label,()=>{
     if(editIndex>=2)beforeCube=null;
     const v=poses[editIndex].order,j=(i+1)%3,k=(i+2)%3;
     [v[j],v[k]]=[-sign*v[k],sign*v[j]];
     applyPose();
    },'Повернуть вокруг '+name+' на '+label));
   }
  }
  editor.querySelector('#nest-edit-reset').onclick=()=>{
   if(editIndex>=2)beforeCube=null;
   poses[editIndex]=neutral();applyPose();
  };
  editor.querySelector('#nest-edit-fit').onclick=()=>{fit();paint();save();saveEditor()};
 }
 function applyPose(){
  beforeJoin=null;
  enabled|=1<<editIndex;
  syncCommon(true);paint();saveEditor();
 }
 function syncEditor(){
  if(!manual)return;
  if(!pieces[editIndex])editIndex=0;
  syncAssembly();
  const currentPiece=pieces[editIndex];
  const cubeButton=editor.querySelector('#nest-cube');
  cubeButton.disabled=sixFaces||(!beforeCube&&!pieces[2]);
  cubeButton.setAttribute('aria-pressed',String(!!beforeCube));
  cubeButton.textContent=beforeCube?'Куб · Вернуть C–F':'Куб · Развернуть C–F';
  cubeButton.title=sixFaces?'Боковые шахматки уже развёрнуты наружу':beforeCube?'Вернуть прежние повороты и набор шахматок':'Направить C и D по оси X, E и F по оси Z';
  const bounds=visibleBounds();
  editor.querySelector('#nest-bounds').textContent=bounds?
   'Габариты X × Y × Z · '+bounds.high.map((v,i)=>half(v-bounds.low[i])).join(' × '):'';
  editTabs.forEach((tab,i)=>{
   tab.disabled=!pieces[i];
   tab.setAttribute('aria-pressed',String(i===editIndex));
  });
  coordinates.forEach((field,i)=>field.value=currentPiece.root.p[i]/2);
  const order=poses[editIndex].order;
  editor.querySelector('#nest-orientation').textContent=[...axes].map((axis,i)=>{
   const j=order.findIndex(k=>Math.abs(k)===i+1);
   return axis+' → '+(order[j]>0?'+':'−')+axes[j];
  }).join('   ·   ');
  editor.querySelector('#nest-edit-reset').textContent='Сбросить '+pieceLetters[editIndex];
  const fitButton=editor.querySelector('#nest-edit-fit');
  fitButton.disabled=!subset.size;
 }
 const batchSize=()=>clamp(Math.trunc(count.valueAsNumber)||1,1,Number(count.max));
 function updateCount(){
  const n=batchSize();
  get('row').textContent='↓ +'+n+(n===1?' ряд':'');
  get('row').setAttribute('aria-label','Рядов вниз со сдвигом на полребра · '+n);
 }
 count.oninput=updateCount;
 count.onchange=()=>{count.value=batchSize();updateCount();save()};
 count.onkeydown=e=>{if(e.key==='Enter')count.blur()};
 let cubes=[cube(1),cube(2)],shown=[],selected=-1;
 let yaw=.74,pitch=.48,zoom=1,drag=null,scene;
 // Кнопки шагов выбирают готовые наборы. «+» добавляет только запрошенный кубик.
 const stepIds=n=>n===2?cubes.map((_,i)=>i):n===1?[0]:[];
 const visible=()=>shown.map(i=>cubes[i]);
 const current=()=>cubes[selected];
 const clamp=(n,a,b)=>Math.min(b,Math.max(a,n));
 const half=n=>String(n/2).replace('.',',').replace('-','−');
 function save(){
  if(sample)return;
  try{
   const ids=new Map(cubes.map((c,i)=>[c,i]));
   const encode=rows=>rows.map(row=>row.map(c=>ids.get(c)));
   const patterns=boards.map(b=>({root:ids.get(b.root),kind:b.kind,rows:encode(b.rows),fill:b.fill?encode(b.fill):null,branches:b.branches,origin:ids.get(b.origin),side:b.side}));
   localStorage.setItem(storage,JSON.stringify({cubes,shown,selected,yaw,pitch,zoom,locked,
    rows:batchSize(),opacity:sliders.map(s=>s.value),fills,fillVersion:1,patterns,active:boards.indexOf(active)}));
  }catch{}
 }
 function restore(){
  if(sample)return;
  try{
   const data=JSON.parse(localStorage.getItem(storage));
   if(!Array.isArray(data?.cubes)||data.cubes[0]?.size!==1||data.cubes[1]?.size!==2||
    !data.cubes.every(c=>[1,2].includes(c.size)&&Array.isArray(c.p)&&c.p.length===3&&c.p.every(Number.isSafeInteger)))return;
   cubes=data.cubes;
   if(Array.isArray(data.patterns)){
    const decode=rows=>rows.map(row=>row.map(i=>cubes[i]).filter(Boolean));
    for(const b of data.patterns){
     if(!cubes[b.root]||!Object.hasOwn(rowNames,b.kind)||!Array.isArray(b.rows)||!b.rows.length)continue;
     boards.push({root:cubes[b.root],kind:b.kind,rows:decode(b.rows),branches:b.branches,origin:cubes[b.origin],side:b.side,fill:Array.isArray(b.fill)&&b.fill.length===b.rows.length?decode(b.fill):null});
    }
    active=boards[data.active]||null;
   }
   locked=data.locked===true;
   fills.forEach((_,i)=>{if(levels.includes(data.fills?.[i]))fills[i]=data.fills[i]});
   if(Number.isInteger(data.rows))count.value=clamp(data.rows,1,Number(count.max));
   if(Array.isArray(data.shown)&&data.shown.every(i=>Number.isInteger(i)&&cubes[i]))shown=[...new Set(data.shown)];
   selected=shown.includes(data.selected)?data.selected:shown.at(-1)??-1;
   if(!Array.isArray(data.patterns))migrate();
   // Раньше цвет определялся номером ряда. Сохраняем все прежние координаты.
   if(!data.fillVersion)for(const c of cubes)delete c.even;
   if(Number.isFinite(data.yaw))yaw=data.yaw;
   if(Number.isFinite(data.pitch))pitch=data.pitch;
   if(data.zoom>0&&Number.isFinite(data.zoom))zoom=data.zoom;
   sliders.forEach((s,i)=>s.value=data.opacity?.[i]??s.value);
  }catch{}
 }
 function basis(horizontal=yaw,vertical=pitch){
  const c=Math.cos(horizontal),s=Math.sin(horizontal),a=Math.cos(vertical),b=Math.sin(vertical);
  return [[c,s*b,s*a],[0,a,-b],[-s,c*b,c*a]];
 }
 // В сравнении держим середину высоты пирамиды в центре поля, сохраняя начало осей.
 function viewCenterY(){
  const base=pyramids&&boards.find(b=>!b.origin&&b.root===cubes[0]);
  return base&&shown.length>2?base.root.p[1]+(base.rows.length-1)*base.root.size:0;
 }
 function frame(){
  const w=canvas.clientWidth,h=canvas.clientHeight,unit=Math.min(w,h)/9*zoom;
  const vectors=basis().map(v=>v.map(t=>t*unit));
  const [cx,cy,cz]=sceneCenter||[0,viewCenterY(),0];
  const project=p=>[w/2,h/2,0].map((offset,i)=>offset+(p[0]-cx)*vectors[0][i]+(p[1]-cy)*vectors[1][i]+(p[2]-cz)*vectors[2][i]);
  return {w,h,unit,vectors,project,hits:[],handles:[]};
 }
 function path(points,closed=false){
  const line=new Path2D();
  points.forEach(([x,y],i)=>i?line.lineTo(x,y):line.moveTo(x,y));
  if(closed)line.closePath();
  return line;
 }
 function drawIntersections(){
  if(!intersections.size)return;
  const {project,unit,w,h}=scene;
  const font=clamp(Math.round(unit*.63),10,15);
  const width=font*2.6,height=font+3;
  const labels=[];
  for(const [cube,entry] of intersections){
   if(previewRow&&entry.row!==previewRow)continue;
   if(highlighted.size&&!isSharedSelection(cube))continue;
   const [x,y,z]=project(cube.p);
   if(x<0||x>w||y<0||y>h)continue;
   const indices=highlighted.size?entry.indices.filter(i=>highlighted.get(cube)&(1<<i)):entry.indices;
   labels.push({x,y,z,indices});
  }
  // При наложении подписей оставляем ближайшую. В таблице можно выделить один слой.
  labels.sort((a,b)=>b.z-a.z);
  const occupied=new Set();
  ctx.save();
  ctx.font='bold '+font+'px "Segoe UI",sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const {x,y,indices} of labels){
   const col=Math.floor(2*x/width),row=Math.floor(2*y/height);
   const key=row*100000+col;
   if(occupied.has(key))continue;
   for(let j=-1;j<=1;j++)for(let i=-1;i<=1;i++)occupied.add(key+j*100000+i);
   const text=indices.map(i=>pieceLetters[i]).join(indices.length===2?'∩':'');
   const spacing=font*.76;
   const labelWidth=Math.max(width,spacing*text.length+3);
   ctx.fillStyle='#08121df2';ctx.fillRect(x-labelWidth/2,y-height/2,labelWidth,height);
   [...text].forEach((letter,i)=>{
    ctx.fillStyle=pieceColors[pieceLetters.indexOf(letter)]||'#d7e6ee';
    ctx.fillText(letter,x+(i-(text.length-1)/2)*spacing,y);
   });
  }
  ctx.restore();
 }
 const shadedFills=new Map();
 function shadeFill(color,shade){
  if(shade===1)return color;
  const key=color+shade;
  if(!shadedFills.has(key)){
   const rgb=color.slice(1).match(/../g).map(v=>Math.round(parseInt(v,16)*shade));
   shadedFills.set(key,'rgb('+rgb.join(',')+')');
  }
  return shadedFills.get(key);
 }
 // В прямом виде у каждой видимой клетки проверяем одну цепочку центров.
 // Начало цепочки — ближайший кубик, граница — последний кубик той же
 // шахматки. Если спереди совпали несколько шахматок, берём самую дальнюю границу.
 function calculateDepth(axis,sign){
  const u=(axis+1)%3,v=(axis+2)%3;
  const lines=new Map(),sections=new Map();
  const vertices=hullCorners().map(p=>[p[axis],p[u],p[v]]);
  for(const cube of subset.keys()){
   const key=cube.p[u]+','+cube.p[v];
   if(!lines.has(key))lines.set(key,[]);
   lines.get(key).push(cube);
  }
  function atSurface({p,size}){
   if(!sections.has(p[u]))sections.set(p[u],sectionAt(vertices,p[u]));
   const [lo,hi]=sectionSpan(sections.get(p[u]),p[v]);
   const next=p[axis]-sign*2*size;
   return next<lo-1e-8||next>hi+1e-8;
  }
  const visible=[];
  for(const line of lines.values()){
   line.sort((a,b)=>sign*(b.p[axis]-a.p[axis]));
   const front=line[0],owners=shownPieces.filter(g=>g.members.has(front));
   let end=line.length-1;
   while(end>0&&!owners.some(g=>g.members.has(line[end])))end--;
   const hasNext=end+1<line.length;
   let value=(hasNext||atSurface(line[end]))?1:null;
   // После границы достаточно проверить только первый стык.
   for(let i=1;i<=Math.min(end+1,line.length-1);i++){
    const a=line[i-1],b=line[i];
    if(sign*(a.p[axis]-b.p[axis])!==a.size+b.size){value=0;break}
   }
   visible.push({front,value});
  }
  visible.sort((a,b)=>sign*(a.front.p[axis]-b.front.p[axis]));
  return {axis,sign,visible};
 }
 function drawDepth(axis){
  const {project,vectors,unit,w,h}=scene;
  const sign=Math.sign(vectors[axis][2]);
  if(depthView?.axis!==axis||depthView.sign!==sign)depthView=calculateDepth(axis,sign);
  const j=1<<((axis+1)%3),k=1<<((axis+2)%3);
  const bit=sign>0?1<<axis:0;
  ctx.save();ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
  for(const {front,value} of depthView.visible){
   const {p,size}=front,[x,y]=project(p),radius=unit*size;
   if(x<-2*radius||x>w+2*radius||y<-2*radius||y>h+2*radius)continue;
   const color=intersections.get(front)?.color||subset.get(front);
   const dim=highlighted.size?!highlighted.has(front):previewRow&&p[1]!==layerYs[previewRow-1];
   const border=path([bit,bit|j,bit|j|k,bit|k].map(m=>project(p.map((t,i)=>t+(m&(1<<i)?size:-size)))),true);
   ctx.fillStyle=shadeFill(color,dim ? .10 : .36);ctx.fill(border);
   ctx.strokeStyle=dim?'#294052':color;ctx.lineWidth=1;ctx.stroke(border);
   if(value===null||dim)continue;
   const font=clamp(Math.round(radius*1.08),6,34);
   ctx.save();ctx.clip(border);ctx.font='bold '+font+'px "Segoe UI",sans-serif';
   ctx.lineWidth=Math.max(1.5,font*.14);ctx.strokeStyle='#08131b';
   ctx.strokeText(String(value),x,y);
   ctx.fillStyle=value?'#b6ffb3':'#ffb59b';ctx.fillText(String(value),x,y);
   ctx.restore();
  }
  ctx.restore();
 }
 // Контур габаритного куба не добавляет ячеек. При просмотре ряда
 // показываем его сечение через центры на соответствующей высоте.
 function drawSixBounds(){
  const {root,rows}=active;
  const radius=(2*rows.length-1)*root.size;
  const corners=Array.from({length:8},(_,mask)=>scene.project(root.p.map((v,i)=>
   i===1&&previewRow?layerYs[previewRow-1]:v+((mask>>i)&1?radius:-radius))));
  ctx.save();
  ctx.strokeStyle=previewRow?'#ffce85':'#bbdcffb0';
  ctx.lineWidth=1.25;ctx.setLineDash([5,4]);
  for(let m=0;m<8;m++){
   if(previewRow&&(m&2))continue;
   for(const bit of [1,2,4]){
    if((m&bit)||(previewRow&&bit===2))continue;
    ctx.stroke(path([corners[m],corners[m|bit]]));
   }
  }
  ctx.restore();
 }
 function drawCubeFaces(){
  const {project,vectors,hits}=scene,faces=[],edges=[];
  const top=peak&&pieces[topIndex];
  function draw(cube,id){
   if(subset&&!subset.has(cube))return;
   const mark=mode&&marked.get(cube);
   if(mode==='only'&&!mark)return;
   const bits=highlighted.get(cube);
   const crossing=!highlighted.size||isSharedSelection(cube)?intersections.get(cube):null;
   const dim=highlighted.size?!bits:previewRow?cube.p[1]!==layerYs[previewRow-1]:
    top?cube!==top.root:mode==='light'&&!mark;
   const {size,p}=cube;
   // Рёбра равны двум и четырём шагам. Все вершины остаются целочисленными.
   const vertices=Array.from({length:8},(_,mask)=>project(p.map((v,i)=>v+(mask&(1<<i)?size:-size))));
   const selectedColor=bits?pieceColors[31-Math.clz32(bits)]:null;
   let color=mark||crossing?.color||selectedColor||subset?.get(cube)||(cube===top?.root ? top.color : tint(cube));
   let opacity=0;
   if(pyramids){
    if(crossing){
     const owners=bits?crossing.indices.filter(i=>bits&(1<<i)):crossing.indices;
     const max=Math.max(...owners.map(i=>fills[i]));
     opacity=max/100;
     if(owners.some(i=>fills[i]!==max))color=pieceColors[owners.find(i=>fills[i]===max)];
    }else opacity=(fills[pieceColors.indexOf(color)]??11)/100;
   }
   for(let i=0;i<3;i++){
    const bit=1<<i,j=1<<((i+1)%3),k=1<<((i+2)%3);
    for(const side of [0,bit]){
     const points=[side,side|j,side|j|k,side|k].map(n=>vertices[n]);
     faces.push({id,color,opacity,dim,line:path(points,true),depth:(points[0][2]+points[2][2])/2,shade:[.82,1,.62][i]});
    }
    for(const n of [0,j,k,j|k]){
     const back=[j,k].every(b=>(n&b?1:-1)*vectors[Math.log2(b)][2]<0);
     const edgeColor=crossing?pieceColors[crossing.indices[(i+(n?1:0))%crossing.indices.length]]:color;
     edges.push({id,color:edgeColor,dim,back,line:path([vertices[n],vertices[n|bit]])});
    }
   }
  }
  if(manual){
   for(const c of subset.keys())draw(c,-1);
  }else shown.forEach(id=>draw(cubes[id],id));
  faces.sort((a,b)=>a.depth-b.depth);
  for(const face of faces){
   ctx.globalAlpha=(pyramids?face.opacity:sliders[0].valueAsNumber/100*face.shade)*(face.dim ? .035:1);
   ctx.fillStyle=pyramids?shadeFill(face.color,face.shade):face.color;
   ctx.fill(face.line);
   if(!pyramids&&!face.dim)hits.push(face);
  }
  ctx.lineJoin='round';
  if(peak||previewRow||highlighted.size||mode==='light')edges.sort((a,b)=>Number(b.dim)-Number(a.dim));
  for(const edge of edges){
   ctx.globalAlpha=(pyramids ? .78 : sliders[1].valueAsNumber/100)*(edge.back ? .48 : 1)*(edge.dim ? .07 : 1);
   ctx.lineWidth=edge.id===selected?2.2:1.35;
   ctx.strokeStyle=edge.color;ctx.stroke(edge.line);
  }
  ctx.globalAlpha=1;
 }
 function dot(x,y,r,color){
  ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
  ctx.fillStyle=color;ctx.fill();ctx.lineWidth=1.5;ctx.strokeStyle='#08121c';ctx.stroke();
 }
 // В сравнении начало указателя — центр второго слоя. По X и Z
 // от него отложены вершины боковых шахматок C, D, E, F.
 function drawPyramidAxes(){
  const {w,h,project,vectors,unit}=scene;
  const [x,y]=project(((manual&&pieces[editIndex]?.root)||pieces[1]?.root||active.root).p);
  const dirs=vectors.map(([u,v])=>{
   const len=Math.hypot(u,v);
   return len>unit*.001?[u/len,v/len]:null;
  });
  const labels=[];
  ctx.save();ctx.lineWidth=1.7;ctx.font='bold 12px "Segoe UI",sans-serif';
  ctx.textAlign='center';ctx.textBaseline='middle';
  for(const [i,dir] of dirs.entries()){
   if(!dir)continue;
   const [dx,dy]=dir;
   const parallel=dirs.some((other,j)=>other&&j!==i&&Math.abs(dx*other[1]-dy*other[0])<.17);
   const offset=parallel?(i===dirs.findIndex(other=>other&&Math.abs(dx*other[1]-dy*other[0])<.17)?-12:12):0;
   for(const sign of [-1,1]){
    const px=sign*dx,py=sign*dy;
    const radius=Math.min(136,w*.27,h*.29);
    const tx=x+px*radius,ty=y+py*radius;
    const group=!manual&&active.kind==='quad'&&i!==1?(i===0?2:4)+(sign>0?1:0):null;
    const text=(group===null?'':pieceLetters[group]+'  ')+(sign>0?'+':'−')+axes[i];
    const color=group===null?axisColors[i]:pieceColors[group];
    ctx.strokeStyle=color;ctx.fillStyle=color;
    ctx.setLineDash(sign<0?[4,4]:[]);
    ctx.stroke(path([[x,y],[tx,ty]]));ctx.setLineDash([]);
    ctx.fill(path([[tx,ty],[tx-9*px-4*py,ty-9*py+4*px],[tx-9*px+4*py,ty-9*py-4*px]],true));
    const horizontal=Math.abs(px)>.7;
    const half=group===null?14:21;
    const lx=clamp(tx+px*(half+6)+(horizontal?0:offset*1.9),half+2,w-half-2);
    const pad=h>240?35:13;
    const ly=clamp(ty+py*16+(horizontal?offset:0),pad,h-pad);
    labels.push({lx,ly,half,text,color});
   }
  }
  for(const {lx,ly,half,text,color} of labels){
   ctx.fillStyle='#07121bf5';ctx.fillRect(lx-half,ly-10,2*half,20);
   ctx.fillStyle=color;ctx.fillText(text,lx,ly);
  }
  dot(x,y,4,'#ffffff');ctx.restore();
 }
 function drawAxes(){
  const {w,h,unit,vectors,project,handles}=scene;
  const center=current()?project(current().p):[w/2,h/2];
  const [x,y]=center;
  for(const [i,[u,v]] of vectors.entries()){
   const length=Math.hypot(u,v);
   if(length<unit*.08)continue;
   const dx=u/length,dy=v/length;
   const dist=Math.min(Math.min(w,h)*.39,Math.max(62,(current()?.size??0)*unit+52));
   const tx=x+dist*dx,ty=y+dist*dy;
   ctx.save();ctx.strokeStyle=axisColors[i];ctx.lineWidth=1.4;
   ctx.setLineDash([4,5]);ctx.stroke(path([[x,y],[tx,ty]]));ctx.setLineDash([]);
   for(let t=length;t<dist-18&&length>=8;t+=length){
    const a=x+dx*t,b=y+dy*t;
    ctx.stroke(path([[a-dy*3,b+dx*3],[a+dy*3,b-dx*3]]));
   }
   ctx.translate(tx,ty);ctx.fillStyle='#101820';ctx.fillRect(-12,-12,24,24);
   ctx.strokeRect(-12,-12,24,24);ctx.fillStyle=axisColors[i];ctx.font='bold 12px system-ui';
   ctx.textAlign='center';ctx.textBaseline='middle';ctx.fillText(axes[i],0,0);
   if(!locked){
    ctx.rotate(Math.atan2(dy,dx));ctx.fill(path([[20,0],[14,-4],[14,4]],true));
    if(current())handles.push({x:tx,y:ty,i});
   }
   ctx.restore();
  }
  if(current())dot(x,y,5,tint(current()));
  const [ox,oy]=project([0,0,0]);
  dot(ox,oy,current()?4:6,'#ffe27a');
 }
 function paint(){
  if(!dialog.open||pane.hidden)return;
  scene=frame();
  const {w,h}=scene;
  if(!w||!h)return;
  const dpr=Math.min(2,window.devicePixelRatio||1);
  if(canvas.width!==Math.round(w*dpr)||canvas.height!==Math.round(h*dpr)){
   canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
  }
  ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
  if(onlyVoids){
   const y=layerYs[previewRow-1];
   drawVoids(y);
   if(axesOn)drawPyramidAxes();
   const units=voidGrid?.step===1?' · Шаг ½ ребра':'';
   buildInfo.textContent=' · '+(emptyError||(previewRow?
    'Y '+half(y)+' · Пустот '+(emptyLayers.get(y)||0)+' из '+emptyCount:
    'Пустот без повторов '+emptyCount)+units);
   canvas.setAttribute('aria-label',get('info').textContent);
   return;
  }
  if(depthOn){
   const axis=scene.vectors.findIndex(([x,y])=>Math.hypot(x,y)<scene.unit*1e-8);
   if(axis>=0){
    drawDepth(axis);
    if(axesOn)drawPyramidAxes();
    buildInfo.textContent=' · Глубина по '+axes[axis]+' · 1 — стык или наружный край · 0 — разрыв';
    canvas.setAttribute('aria-label',get('info').textContent);
    return;
   }
  }
  drawCubeFaces();
  if(sixFaces)drawSixBounds();
  if(pyramids){
   if(showLabels)drawIntersections();
   if(manual&&shownPieces.includes(pieces[editIndex])){
    const [x,y]=scene.project(pieces[editIndex].root.p);
    dot(x,y,5,pieceColors[editIndex]);
   }
   if(axesOn)drawPyramidAxes();
   const info=get('info');
   const count=previewRow?[...intersections.values()].filter(c=>c.row===previewRow).length:intersections.size;
   const layerName=previewRow&&spatialLayers?'Y '+half(layerYs[previewRow-1]):'Ряд '+previewRow;
   const prefix=previewRow?layerName:'Кубиков '+subset.size;
   buildInfo.textContent=' · '+rowNames[active.kind]+' · '+(highlighted.size?
    'Выделено кубиков '+highlighted.size+' · Пересечений '+selectedIntersections:
    prefix+' · Пересечений '+count);
   if(depthOn)buildInfo.textContent+=' · Для 0/1 выберите прямой вид';
   canvas.setAttribute('aria-label',info.textContent);
   return;
  }
  const focus=peak?pieces[topIndex]:subset&&shownPieces.length===1?shownPieces[0]:null;
  if(focus?.root){
   const [x,y]=scene.project(focus.root.p);
   dot(x,y,peak?6:4,focus.color);
  }
  if(axesOn)drawAxes();
  const item=current();
  for(const [i,out] of [...axesPanel.querySelectorAll('output')].entries())out.value=axes[i]+' '+(item?half(item.p[i]):'—');
  const info=get('info');
  info.textContent=!item?'Шаг 0 · Центр (0, 0, 0)':shown.length===1&&selected===0?'Шаг 1 · Малый кубик · Ребро 1':
   shown.length===2&&shown[0]===0&&shown[1]===1?'Шаг 2 · Рёбра 1 и 2 · Сдвиг ½':'Кубиков '+shown.length+' · Сдвиг ½';
  if(active){
   const title=active.branches===5?'1×4 · Четыре вершины':active.branches===1?'1×4 · Сдвиг вниз':rowNames[active.kind];
   info.textContent=title+' · Рядов '+active.rows.length+' · Кубиков '+shown.length;
  }else if(shown.includes(0)&&shown.includes(1)){
   const delta=cubes[1].p.map((v,i)=>v-cubes[0].p[i]);
   info.textContent+=' · Большой относительно малого ('+delta.map(half).join(' / ')+')';
  }
  if(subset)info.textContent=subset.size?shownPieces.map(g=>g.name).join(' + ')+' · Кубиков '+subset.size:'Выберите шахматки для показа';
  if(focus)info.textContent=focus.name+(peak?' · Вершина':' · Кубиков '+focus.members.size)+
   ' · Ряд вершины '+(focus.index===0?1:2);
  if(mode)info.textContent='Общих кубиков '+marked.size+' · В показанных шахматках '+(subset?.size??shown.length);
  canvas.setAttribute('aria-label',info.textContent);
 }
 function sync(){
  if(pyramids){
   previewRow=0;
   syncBoards();syncCommon(true);
   if((cubeExample||initialJoin>=0)&&!sceneCenter)fit();
   paint();
   return;
  }
  for(const b of steps){
   const ids=stepIds(Number(b.dataset.step));
   b.setAttribute('aria-pressed',String(ids.length===shown.length&&ids.every((id,i)=>shown[i]===id)));
  }
  const numbers=[0,0,0];
  const options=document.createDocumentFragment();
  for(const i of shown){
   const size=cubes[i].size;
   options.append(new Option(names[size]+' '+(++numbers[size])+(cubes[i].even?' · Ч':''),i));
  }
  choice.replaceChildren(options);
  if(!shown.length)choice.add(new Option('Центр','-1'));
  choice.value=String(selected);
  choice.style.color=current()?tint(current()):'#ffe27a';
  choice.disabled=!current();
  updateCount();
  syncBoards();
  syncCommon(true);
  const kind=active&&active.root===current()?active.kind:null;
  for(const b of rowButtons){
   const board=boards.find(item=>item.root===current()&&item.kind===b.dataset.nestRow);
   b.disabled=!current()||board?.rows.length>=Number(height.max);
   b.style.setProperty('--c',tint(current()));
   b.toggleAttribute('data-source',b.dataset.nestRow===kind);
  }
  seeds.hidden=active?.kind!=='quad';
  seeds.disabled=!active||active.rows.length<2;
  seeds.style.setProperty('--c',seedColors[active?.root.size]||'#9ed2ff');
  even.hidden=!!active?.branches;
  even.disabled=!active||active.kind==='half'||(active.rows.length===1&&!active.fill);
  even.setAttribute('aria-pressed',String(!!active?.fill));
  even.style.setProperty('--c',evenColors[active?.root.size]||'#9ed2ff');
  even.setAttribute('aria-label',active?.fill?'Убрать заполнение пустых клеток':
   even.disabled?'Для заполнения нужна шахматка с промежутками':'Заполнить свободные клетки внутри каждого слоя');
  get('remove').disabled=selected<2;
  lock.setAttribute('aria-pressed',String(locked));
  hint.textContent=locked?'Кубики закреплены · Щелчок для выбора · Тяните для поворота · Колесо для масштаба':moveHint;
  for(const b of [get('center'),...axesPanel.querySelectorAll('button')])b.disabled=locked||!current();
  for(const s of sliders)s.nextElementSibling.value=s.value+'%';
  paint();
 }
 function commit(){sync();save()}
 function fit(){
  if(manual&&subset?.size){
   const {low,high}=visibleBounds();
   if(sixFaces){
    const radius=(2*active.rows.length-1)*active.root.size;
    active.root.p.forEach((v,i)=>{low[i]=v-radius;high[i]=v+radius});
   }
   sceneCenter=low.map((v,i)=>(high[i]+v)/2);
   zoom=4/Math.max(3,Math.hypot(...low.map((v,i)=>sceneCenter[i]-v)));
   return;
  }
  const centerY=viewCenterY();
  const max=visible().reduce((r,{size,p})=>Math.max(r,Math.hypot(...p.map((v,i)=>Math.abs(i===1?v-centerY:v)+size))),4);
  zoom=4/max;
 }
 function changeStep(next){
  shown=stepIds(next);selected=next-1;
  fit();
  commit();
 }
 for(const b of steps)b.onclick=()=>changeStep(Number(b.dataset.step));
 lock.onclick=()=>{finish(true);locked=!locked;commit()};
 choice.onchange=()=>{selected=Number(choice.value);commit()};
 get('center').onclick=()=>{current().p=[0,0,0];commit()};
 get('remove').onclick=()=>{
  if(selected<2)return;
  removeCubes(new Set([current()]));
  selected=shown.at(-1)??-1;commit();
 };
 for(const b of pane.querySelectorAll('[data-add]'))b.onclick=()=>{
  const size=Number(b.dataset.add);
  const anchor=current(),p=anchor?anchor.p.slice():[0,0,0];
  // Ставим рядом с выбранным кубиком, оставляя его доступным для захвата.
  if(anchor)p[0]+=anchor.size+size;
  const existing=visible();
  while(existing.some(c=>c.p.every((v,i)=>Math.abs(v-p[i])<c.size+size)))p[0]++;
  selected=cubes.push(cube(size,p))-1;
  shown.push(selected);
  fit();commit();
 };
 // Заполнение принадлежит тому же построению, но хранится отдельно от основы.
 function layers(b){return b.fill?b.rows.concat(b.fill):b.rows}
 // В сборке ссылки остаются привязаны к кубикам при смене индексов.
 function removeCubes(removed){
  const next=[],ids=new Map();
  cubes.forEach((c,id)=>{
   if(!removed.has(c)){ids.set(id,next.length);next.push(c)}
  });
  shown=shown.filter(id=>ids.has(id)).map(id=>ids.get(id));
  selected=ids.get(selected)??-1;
  cubes=next;
  for(let i=boards.length-1;i>=0;i--){
   const b=boards[i];
   if(removed.has(b.root)){boards.splice(i,1);continue}
   b.rows=b.rows.map(row=>row.filter(c=>!removed.has(c)));
   if(b.fill)b.fill=b.fill.map(row=>row.filter(c=>!removed.has(c)));
  }
  if(!boards.includes(active))active=null;
 }
 const positionKey=(size,p)=>size+'/'+p.join(',');
 function positions(){
  const cells=new Map();
  for(const id of shown){
   const c=cubes[id];
   cells.set(positionKey(c.size,c.p),c);
  }
  return cells;
 }
 function register(root,kind){
  const b={root,kind,rows:[[root]]};
  boards.push(b);
  return b;
 }
 function insert(b,r,cells,fill=false){
  const row=[],size=b.root.size;
  const base=fill?new Set(b.rows[r]):null;
  for(const p of rowPoints(b,r,fill)){
   const key=positionKey(size,p);
   let item=cells.get(key);
   // В том же Y дополняем сетку до шага в одно ребро, пропуская основу.
   if(fill&&item&&(!item.even||base.has(item)))continue;
   if(!item){
    item=cube(size,p);
    item.generated=true;
    if(fill||b.side===0)item.even=true;
    else if(b.origin)item.seed=true;
    cells.set(key,item);
    shown.push(cubes.length);
    cubes.push(item);
   }
   row.push(item);
  }
  return row;
 }
 function trim(removed){
  if(!removed.size)return;
  // Бережём вершины, общие кубики и детали, добавленные вручную.
  for(const b of boards){
   removed.delete(b.root);
   for(const row of layers(b))for(const c of row)removed.delete(c);
  }
  for(const c of removed)if(!c.generated)removed.delete(c);
  if(removed.size)removeCubes(removed);
 }
 function selectBoard(b){
  active=b;
  if(b)selected=cubes.indexOf(b.root);
 }
 boardChoice.onchange=()=>{selectBoard(boards[Number(boardChoice.value)]);commit()};
 // Прежние сборки содержат только координаты и тип на вершине.
 function recoverBoard(root,kind,cells){
  const b={root,kind,rows:[[root]]};
  for(let r=1;r<=cells.size;r++){
   const row=[];
   for(const p of rowPoints(b,r)){
    const c=cells.get(positionKey(root.size,p));
    if(!c){if(b.rows.length>1)boards.push(b);return b.rows.length>1}
    row.push(c);
   }
   for(const c of row){
    if(c!==cubes[0]&&c!==cubes[1]&&!c.kind){
     c.generated=true;
    }
   }
   b.rows.push(row);
  }
  return false;
 }
 function migrate(){
  const cells=positions();
  const roots=visible().filter(c=>Object.hasOwn(rowNames,c.kind));
  if(!roots.length&&shown.length>1){
   for(const c of new Set([current(),cubes[shown[0]]])){
    if(!c)continue;
    if(rowButtons.some(b=>recoverBoard(c,b.dataset.nestRow,cells)))break;
   }
  }
  for(const root of roots){
   recoverBoard(root,root.kind,cells);
   const [x,y,z]=root.p;
   const below=cells.get(positionKey(root.size,[x,y+2*root.size,z]));
   if(below?.even&&!roots.includes(below))recoverBoard(below,root.kind,cells);
  }
 }
 function syncBoards(){
  const available=new Set(visible());
  const list=boards.filter(b=>available.has(b.root)&&(b.rows.length===1||b.rows.slice(1).some(row=>row.some(c=>available.has(c)))));
  if(!list.includes(active))active=null;
  if(!active||active.root!==current()){
   const own=list.find(b=>b.root===current());
   const containing=active&&layers(active).some(row=>row.includes(current()))?active:
    list.find(b=>layers(b).some(row=>row.includes(current())));
   active=own||containing||active||list[0]||null;
  }
  boardChoice.replaceChildren(...list.map(b=>{
   const index=boards.indexOf(b);
   const label=b.origin?offsets[b.side][0]:b.branches?'Основа':rowNames[b.kind];
   return new Option(label+' · №'+(index+1),index);
  }));
  boardChoice.parentElement.hidden=!active;
  if(!active)return;
  boardChoice.value=String(boards.indexOf(active));
  const n=active.rows.length;
  height.value=n;
  shrink.disabled=n<=1;
  extend.disabled=n>=Number(height.max);
  const total=rows=>rows.reduce((sum,row)=>sum+row.length,0);
  balance.textContent='Основа '+total(active.rows)+' · Чётная '+(active.fill?total(active.fill):0);
  if(active.branches||active.origin)balance.textContent='В шахматке '+total(active.rows);
  balance.style.color=active.fill?evenColors[active.root.size]:tint(active.root);
  extend.setAttribute('aria-label','Добавить ряд №'+(n+1));
 }
 // Номер ряда считаем от вершины основы. Боковые шахматки начинаются на ряд ниже.
 function sharedCells(){
  const cells=[];
  for(const {axis,first:i} of crossings){
   const a=pieces[i],b=pieces[i+1];
   if(!a||!b||!shownPieces.includes(a)||!shownPieces.includes(b))continue;
   for(let k=0;k<Math.min(a.rows.length,b.rows.length);k++){
    const opposite=new Set(b.rows[k]);
    for(const cube of a.rows[k])if(opposite.has(cube))cells.push({cube,row:k+2,axis});
   }
  }
  return cells;
 }
 // Каждая строка таблицы даёт итог от вершины до указанной высоты.
 // В «Боковые» общие позиции входят один раз, независимо от фильтра подсветки.
 function syncPyramidStats(base){
  const quad=base.kind==='quad',n=quad?6:2;
  spatialLayers=positionChanged();
  // После поворота один исходный ряд может попасть на несколько высот Y.
  const heights=new Set();
  if(sixFaces)for(let i=1-base.rows.length;i<base.rows.length;i++)heights.add(base.root.p[1]+2*base.root.size*i);
  for(const c of subset.keys()){
   heights.add(c.p[1]);
   if((c.p[1]-base.root.p[1])%(2*base.root.size)!==0)spatialLayers=true;
  }
  const depth=Math.max(base.rows.length,...shownPieces.map(g=>g.rows.length+(g.index?1:0)));
  if(onlyVoids)for(const y of emptyLayers.keys())heights.add(y);
  for(const y of heights)if(y<base.root.p[1]||y>=base.root.p[1]+2*depth*base.root.size)spatialLayers=true;
  const priorChoices=new Map(layerYs.map((y,i)=>[y,rowChoices[i+1]]));
  layerYs=spatialLayers&&heights.size?[...heights].sort((a,b)=>a-b):
   Array.from({length:depth},(_,i)=>base.root.p[1]+2*base.root.size*i);
  const count=layerYs.length,totals=Array(n).fill(0);
  const byY=new Map(layerYs.map((y,i)=>[y,i]));
  const sharedAt=Array(count).fill(0),unique=Array(count).fill(0);
  const combinations=new Map();
  intersections.clear();
  function combination(indices){
   const label=indices.map(i=>pieceLetters[i]).join('∩');
   if(!combinations.has(label))combinations.set(label,{
    label,indices,color:label==='C∩D'?crossings[0].color:label==='E∩F'?crossings[1].color:'#ffddac',
    rows:Array(count).fill(0),sum:0
   });
   return combinations.get(label);
  }
  if(quad&&!spatialLayers){combination([2,3]);combination([4,5])}
  for(const g of shownPieces){
   g.displayRows=Array.from({length:count},()=>[]);
   for(const c of g.members)g.displayRows[byY.get(c.p[1])].push(c);
  }
  for(const c of subset.keys()){
   const row=byY.get(c.p[1]);
   unique[row]++;
   const owners=shownPieces.filter(g=>g.members.has(c)).map(g=>g.index);
   if(owners.length<2)continue;
   const group=combination(owners);
   group.rows[row]++;
   sharedAt[row]++;
   intersections.set(c,{indices:group.indices,color:group.color,row:row+1});
  }
  const pairs=[...combinations.values()];
  const head=stats.querySelector('thead tr');
  head.replaceChildren();
  function cell(row,text,color,scope){
   const el=document.createElement(scope?'th':'td');
   if(scope)el.scope=scope;
   if(color)el.style.setProperty('--stat-color',color);
   el.textContent=text;
   row.append(el);
   return el;
  }
  rowChoices.length=rowAvailable.length=count+1;
  addCheck(cell(head,spatialLayers?'Y':'Ряды',null,'col'),0,ALL,'Выделить все ряды всех видимых шахматок');
  for(let i=0;i<n;i++){
   const th=cell(head,spatialLayers?pieceLetters[i]:pieceLetters[i]+' '+(i===0?'Нечёт.':i===1?'Чёт.':offsets[i-1][0]),pieceColors[i],'col');
   addCheck(th,0,1<<i,'Все ряды · '+pieceNames[i]);
  }
  for(const p of pairs){
   const th=cell(head,'',p.color,'col');
   for(const [i,s] of [...p.label].entries()){
    const part=document.createElement('span');
    part.textContent=s;
    part.style.color=pieceColors[pieceLetters.indexOf(s)]||'#e4eef7';
    th.append(part);
   }
  }
  for(const label of ['Общие','В ряду','Всего'])cell(head,label,null,'col');
  const countMissing=manual&&(sixFaces||!spatialLayers)&&!onlyVoids;
  if(countMissing)cell(head,'Осталось','#ffce85','col').title='Сколько мест свободно в квадрате этого ряда';
  const rows=document.createDocumentFragment();
  let total=0,sharedCount=0;
  for(let r=0;r<count;r++){
   const tr=document.createElement('tr');
   const number=r+1;
   tr.dataset.row=number;
   if(onlyVoids)tr.tabIndex=0;
   const label=spatialLayers?half(layerYs[r]):number;
   const layerName=spatialLayers?'Слой Y '+label:'Ряд '+number;
   addCheck(cell(tr,label,null,'row'),number,ALL,layerName+' целиком');
   rowAvailable[number]=0;
   for(const g of shownPieces){
    const size=g.displayRows[r].length;
    totals[g.index]+=size;
    if(size)rowAvailable[number]|=1<<g.index;
   }
   rowChoices[number]=(priorChoices.get(layerYs[r])||0)&rowAvailable[number];
   for(let i=0;i<n;i++){
    const td=cell(tr,totals[i],pieceColors[i]);
    if(rowAvailable[number]&(1<<i)){
     addCheck(td,number,1<<i,layerName+' · '+pieceNames[i]+' · Число в таблице дано до этого слоя включительно');
    }
   }
   for(const p of pairs){
    p.sum+=p.rows[r];
    cell(tr,p.sum,p.color);
   }
   sharedCount+=sharedAt[r];
   const previous=total;
   total+=unique[r];
   cell(tr,sharedCount,'#ffddac');
   cell(tr,total-previous,'#cddceb');
   cell(tr,total,'#ffffff');
   if(countMissing){
    const free=(sixFaces?2*base.rows.length-1:2*r+1)**2-unique[r];
    cell(tr,free,free?'#ffce85':'#98e5c2');
   }
   rows.append(tr);
  }
  if(onlyVoids){
   cell(head,voidGrid?.step===1?'Пустоты ½':'Пустоты','#ffd078','col');
   [...rows.children].forEach((tr,i)=>cell(tr,emptyLayers.get(layerYs[i])||0,'#ffd078'));
  }
  const changed=statsBody.rows.length!==count;
  statsBody.replaceChildren(rows);
  if(!onlyVoids)syncChecks();
  else previewRow=0;
  stats.hidden=false;
  const summary=stats.querySelector('summary');
  summary.textContent='Статистика '+buildTitle.textContent+' · '+total+' куб. · Пересечений '+sharedCount;
  if(onlyVoids){
   const totalVoids=document.createElement('span');
   totalVoids.style.color='#ffd078';
   totalVoids.textContent=emptyError?'':' · Пустот без повторов '+emptyCount+(voidGrid?.step===1?' · Шаг ½':'');
   summary.append(totalVoids);
  }
  for(const p of pairs){
   const span=document.createElement('span');
   span.style.color=p.color;
   span.textContent=' · '+p.label+' — '+p.sum;
   summary.append(span);
  }
  if(changed&&stats.open)requestAnimationFrame(()=>{
   const scroll=stats.querySelector('.nest-stats-scroll');
   scroll.scrollTop=scroll.scrollHeight;
  });
 }
 function syncStats(base,shared){
  stats.hidden=base?.kind!=='quad'&&base?.kind!=='diamond';
  if(stats.hidden)return;
  const count=Math.max(base.rows.length,...shownPieces.map(g=>g.rows.length+(g.index?1:0)));
  const overlaps=Array(count+1).fill(0);
  for(const {row} of shared)overlaps[row]++;
  const rows=document.createDocumentFragment();
  let main=0,shift=0,sides=0,commonCount=0,total=0;
  for(let i=0;i<count;i++){
   const prev=total;
   if(!pieces.length||shownPieces.includes(pieces[0]))main+=base.rows[i]?.length||0;
   commonCount+=overlaps[i+1];
   if(i){
    const distinct=new Set();
    for(const g of shownPieces){
     if(!g.index)continue;
     const layer=g.rows[i-1]||[];
     if(g.index===1)shift+=layer.length;
     else for(const cube of layer)distinct.add(cube);
    }
    sides+=distinct.size;
   }
   total=main+shift+sides;
   const tr=document.createElement('tr');
   for(const value of [i+1,main,shift,sides,commonCount,total-prev,total]){
    const cell=document.createElement(tr.cells.length?'td':'th');
    if(!tr.cells.length)cell.scope='row';
    cell.textContent=value;
    tr.append(cell);
   }
   rows.append(tr);
  }
  const scroll=stats.querySelector('.nest-stats-scroll');
  const changed=statsBody.rows.length!==count;
  statsBody.replaceChildren(rows);
  const title=subset?'Показано':'Статистика';
  stats.querySelector('summary').textContent=title+' · '+rowNames[base.kind]+' · Высота '+count+
   ' · '+main+' + '+shift+(sides?' + '+sides:'')+' = '+total+' куб.'+(commonCount?' · Общих '+commonCount:'');
  if(changed&&stats.open)requestAnimationFrame(()=>{scroll.scrollTop=scroll.scrollHeight});
 }
 // Группы содержат ссылки на кубики. Одна позиция может входить в обе
 // противоположные шахматки, но в сцене по-прежнему рисуется только раз.
 function collectPieces(base){
  pieces=[];
  if(!base||(!base.fill&&!base.branches))return;
  const size=base.root.size;
  const placed=new Map();
  function add(index,rows){
   if(manual&&rows[0]?.[0]){
    const origin=rows[0][0].p;
    rows=rows.map(row=>row.map(item=>{
     const p=transform(index,item.p,origin),key=positionKey(item.size,p);
     if(!placed.has(key))placed.set(key,cube(item.size,p));
     return placed.get(key);
    }));
   }
   const members=new Set(rows.flat());
   const color=pyramids?pieceColors[index]:index===0?colors[size]:index===1?evenColors[size]:seedColors[size];
   if(members.size)pieces[index]={index,rows,name:pieceNames[index],members,root:rows[0]?.[0],color};
  }
  add(0,base.rows);
  if(base.branches){
   for(const b of boards)if(b.origin===base.root)add(b.side+1,b.rows);
  }else if(base.kind!=='quad'){
   add(1,base.fill.slice(1));
  }else{
   // Для сплошного заполнения 1×4 восстанавливаем пять шахматок
   // от их вершин на том же шаге и с теми же границами, что в rowPoints.
   const [x,y,z]=base.root.p,edge=2*size;
   for(const [i,[,sx,sz]] of offsets.entries()){
    const rows=base.fill.slice(1).map((row,r)=>row.filter(c=>{
     const dx=(c.p[0]-x)/edge-sx,dz=(c.p[2]-z)/edge-sz;
     return c.p[1]===y+(r+1)*edge&&Math.abs(dx)<=r&&Math.abs(dz)<=r&&
      (dx+r)%2===0&&(dz+r)%2===0;
    }));
    add(i+1,rows);
   }
  }
 }
 function syncPieces(){
  pieceBar.hidden=!pieces[0];
  const available=pieces.reduce((mask,g)=>mask|(1<<g.index),0);
  const selectedMask=enabled&available;
  const all=selectedMask===available;
  shownPieces=pieces.filter(g=>selectedMask&(1<<g.index));
  if(pyramids){
   // Имя задаётся видимыми шахматками в порядке A–F, независимо от очереди нажатий.
   buildTitle.replaceChildren(...shownPieces.map(g=>{
    const letter=document.createElement('span');
    letter.textContent=pieceLetters[g.index];
    letter.style.color=g.color;
    return letter;
   }));
   if(!shownPieces.length)buildTitle.textContent='—';
  }
  subset=all&&!pyramids?null:new Map();
  if(subset)for(const g of shownPieces)for(const c of g.members)subset.set(c,g.color);
  if(!(selectedMask&(1<<topIndex)))topIndex=shownPieces[0]?.index??1;
  const target=shownPieces.length?pieces[topIndex]:null;
  if(mode||!target?.root)peak=false;
  for(const b of pieceButtons){
   const i=Number(b.dataset.piece),group=pieces[i];
   if(i===-2){
    b.hidden=!(pieces[0]&&pieces[1]&&available>MAIN_PAIR);
    b.setAttribute('aria-pressed',String(selectedMask===MAIN_PAIR));
    continue;
   }
   if(i===-1){
    b.setAttribute('aria-pressed',String(all));
    b.setAttribute('aria-label',all?'Скрыть все шахматки':'Показать все шахматки');
    continue;
   }
   b.hidden=!group;
   if(!group)continue;
   b.setAttribute('aria-pressed',String(!!(selectedMask&(1<<i))));
   b.textContent=group.name+' · '+group.members.size;
   b.style.setProperty('--c',group.color);
  }
  apex.hidden=!target?.root;
  if(target)apex.textContent=topIndex===1?'Вершина чётной':topIndex===0?'Вершина основы':'Вершина '+target.name;
  apex.setAttribute('aria-pressed',String(peak));
  if(target)apex.style.setProperty('--c',target.color);
 }
 for(const b of pieceButtons)b.onclick=()=>{
  const index=Number(b.dataset.piece);
  if(index===-1){
   enabled=subset?ALL:0;
   topIndex=1;
  }else if(index===-2){
   enabled=MAIN_PAIR;topIndex=1;
  }else{
   enabled^=1<<index;
   if(enabled&(1<<index))topIndex=index;
  }
  mode='';peak=false;parity='';layer.value='0';pair.value='both';
  syncCommon(true);paint();saveEditor();
 };
 apex.onclick=()=>{
  mode='';peak=!peak;parity='';layer.value='0';pair.value='both';
  syncCommon();paint();
 };
 function syncCommon(updateStats=false){
  const parent=active?.origin&&boards.find(b=>b.root===active.origin&&b.branches);
  const base=active?.branches===5?active:parent||active;
  marked.clear();
  if(updateStats){
   collectPieces(base);
   syncPieces();
   syncFills();
   syncEditor();
   syncView();
  }
  common.hidden=base?.kind!=='quad'||(!base.fill&&base.branches!==5)||
   ![[2,3],[4,5]].some(([a,b])=>shownPieces.includes(pieces[a])&&shownPieces.includes(pieces[b]));
  if(pyramids){
   hint.textContent=onlyVoids?'От первого кубика до центра · Число в ячейке — пустоты по глубине · Наведите на ряд для среза':
    'Галочки выделяют слои и шахматки · Тяните для поворота · Колесо для масштаба';
   depthView=null;
   if(depthOn)hint.textContent='0/1 работает только с шести сторон · Голубые кнопки переключают прямые виды';
   updateVoidFaces();
   syncPyramidStats(base);
   return;
  }
  const cells=common.hidden?[]:sharedCells();
  if(updateStats)syncStats(base,cells);
  if(mode)peak=false;
  apex.setAttribute('aria-pressed',String(peak));
  if(common.hidden){mode='';parity='';layer.replaceChildren();pair.value='both';return}
  const counts=Array(base.rows.length+1).fill(0),totals=[0,0],pairs={x:0,z:0};
  for(const {row,axis} of cells){
   pairs[axis]++;
   if(pair.value!=='both'&&axis!==pair.value)continue;
   counts[row]=(counts[row]||0)+1;
   totals[row%2?0:1]++;
  }
  const chosen=Number(layer.value);
  layer.replaceChildren(new Option('Все ряды · '+(totals[0]+totals[1]),0));
  for(let n=1;n<counts.length;n++){
   layer.add(new Option('Ряд '+n+(n>1?' / бок. '+(n-1):'')+' · '+counts[n],n));
  }
  const rowFilter=chosen<counts.length?chosen:0;
  layer.value=String(rowFilter);
  pair.options[1].textContent='−X и +X · '+pairs.x;
  pair.options[2].textContent='−Z и +Z · '+pairs.z;
  for(const b of modes)b.setAttribute('aria-pressed',String(mode===b.dataset.common));
  parities.forEach((b,i)=>{
   b.textContent=(i?'Чётные':'Нечётные')+' · '+totals[i];
   b.setAttribute('aria-pressed',String(parity===b.dataset.parity));
  });
  for(const {cube,row,axis} of cells){
   if(pair.value!=='both'&&axis!==pair.value)continue;
   if(rowFilter&&row!==rowFilter)continue;
   if(parity&&parity!==(row%2?'odd':'even'))continue;
   marked.set(cube,shades[row%2?0:1]);
  }
 }
 for(const b of modes)b.onclick=()=>{
  mode=mode===b.dataset.common?'':b.dataset.common;
  if(!mode){parity='';layer.value='0';pair.value='both'}
  syncCommon();paint();
 };
 for(const b of parities)b.onclick=()=>{
  parity=parity===b.dataset.parity?'':b.dataset.parity;
  layer.value='0';mode||='light';syncCommon();paint();
 };
 layer.onchange=()=>{parity='';mode||='light';syncCommon();paint()};
 pair.onchange=()=>{mode||='light';syncCommon();paint()};
 // В слое 3×3 центр занимает сдвинутая копия, а середины сторон
 // становятся вершинами четырёх шахматок. Все они используют одну сетку.
 function growBranches(b,cells,removed){
  const {size,p:[x,y,z]}=b.root,edge=2*size;
  const depth=b.rows.length-1;
  for(let i=0;i<b.branches;i++){
   let child=boards.find(other=>other.origin===b.root&&other.side===i);
   if(!depth){
    if(child){
     for(const row of layers(child))for(const c of row)removed.add(c);
     boards.splice(boards.indexOf(child),1);
    }
    continue;
   }
   if(!child){
    const [,dx,dz]=offsets[i];
    const p=[x+dx*edge,y+edge,z+dz*edge],key=positionKey(size,p);
    let root=cells.get(key);
    if(!root){
     root=cube(size,p);
     root.generated=true;
     if(i===0)root.even=true;else root.seed=true;
     cells.set(key,root);
     shown.push(cubes.length);
     cubes.push(root);
    }
    child=boards.find(other=>other.root===root&&other.kind==='quad'&&!other.origin)||register(root,'quad');
    child.origin=b.root;child.side=i;
   }
   resizeRows(child,depth,cells,removed);
  }
 }
 function resizeRows(b,n,cells,removed){
  while(b.rows.length>n){
   for(const c of b.rows.pop())removed.add(c);
   if(b.fill)for(const c of b.fill.pop())removed.add(c);
  }
  while(b.rows.length<n){
   const r=b.rows.length;
   b.rows.push(insert(b,r,cells));
   if(b.fill)b.fill.push(insert(b,r,cells,true));
  }
 }
 function resizeBoard(b,n){
  const cells=positions(),removed=new Set();
  resizeRows(b,n,cells,removed);
  if(b.branches)growBranches(b,cells,removed);
  trim(removed);
 }
 function buildBranches(b,amount){
  if(b.fill)toggleFill(b);
  b.branches=amount;
  resizeBoard(b,b.rows.length);
 }
 seeds.onclick=()=>{
  if(active?.kind!=='quad'||active.rows.length<2)return;
  selectBoard(active);
  buildBranches(active,5);
  fit();commit();
 };
 function setHeight(n){
  if(!active)return;
  const target=clamp(Math.trunc(n)||active.rows.length,1,Math.max(active.rows.length,Number(height.max)));
  selectBoard(active);
  resizeBoard(active,target);
  if(manual)syncCommon(true);
  fit();commit();saveEditor();
 }
 height.onchange=()=>setHeight(height.valueAsNumber);
 height.onkeydown=e=>{if(e.key==='Enter')height.blur()};
 shrink.onclick=()=>setHeight(active.rows.length-1);
 extend.onclick=()=>setHeight(active.rows.length+1);
 function addRows(kind){
  const root=current();
  if(!root)return;
  root.kind=kind;
  active=boards.find(b=>b.root===root&&b.kind===kind)||register(root,kind);
  // Ряд, закрытый при выборе шага 1, возвращается со своими координатами.
  showBoard(active);
  resizeBoard(active,Math.max(active.rows.length,Math.min(Number(height.max),active.rows.length+batchSize())));
  fit();commit();
 }
 function showBoard(b){
  const ids=new Map(cubes.map((c,i)=>[c,i]));
  const all=new Set(shown);
  for(const board of boards){
   if(board!==b&&board.origin!==b.root)continue;
   for(const row of layers(board))for(const c of row)all.add(ids.get(c));
  }
  shown=[...all];
 }
 for(const b of rowButtons)b.onclick=()=>addRows(b.dataset.nestRow);
 function toggleFill(b){
  if(b.fill){
   const removed=new Set(b.fill.flat());
   b.fill=null;
   trim(removed);
  }else{
   const cells=positions();
   b.fill=b.rows.map((_,r)=>insert(b,r,cells,true));
  }
 }
 even.onclick=()=>{
  if(!active||active.branches)return;
  selectBoard(active);
  toggleFill(active);
  commit();
 };
 for(const [i,axis] of [...axes].entries()){
  const line=document.createElement('div');
  line.style.setProperty('--c',axisColors[i]);
  for(const d of [-1,1]){
   const b=document.createElement('button');
   b.type='button';b.textContent=d<0?'−':'+';
   b.setAttribute('aria-label',axis+' '+b.textContent+'½ малого ребра');
   b.onclick=()=>{current().p[i]+=d;paint();save()};
   line.append(b);
   if(d<0)line.append(document.createElement('output'));
  }
  axesPanel.append(line);
 }
 for(const s of sliders){
  s.oninput=()=>{s.nextElementSibling.value=s.value+'%';paint()};
  s.onchange=save;
 }
 function magnify(factor){
  zoom=clamp(zoom*factor,.001,10);paint();save();
 }
 get('more').onclick=()=>magnify(1.2);
 get('less').onclick=()=>magnify(1/1.2);
 get('fit').onclick=()=>{yaw=.74;pitch=.48;syncView();fit();paint();save()};
 canvas.addEventListener('wheel',e=>{
  e.preventDefault();
  if(!drag)magnify(e.deltaY<0?1.1:1/1.1);
 },{passive:false});
 function targets(x,y){
  const hits=[];
  ctx.save();ctx.resetTransform();
  for(let i=scene.hits.length-1;i>=0;i--){
   const {line,id}=scene.hits[i];
   if(ctx.isPointInPath(line,x,y)&&!hits.includes(id))hits.push(id);
  }
  ctx.restore();
  return hits;
 }
 canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||drag||!scene)return;
  const x=e.offsetX,y=e.offsetY;
  const axis=scene.handles.find(h=>Math.hypot(x-h.x,y-h.y)<=17)?.i;
  const hits=pyramids?[]:axis==null?targets(x,y):[selected];
  const previous=selected;
  if(!locked&&hits.length&&!hits.includes(selected)){selected=hits[0];sync()}
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,axis,hits,previous,
   p:!locked&&hits.length?current().p.slice():null,basis:scene.vectors,moved:false};
  canvas.setPointerCapture(e.pointerId);
 };
 canvas.onpointermove=e=>{
  if(!drag||drag.id!==e.pointerId)return;
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(!drag.moved&&Math.hypot(dx,dy)<4)return;
  drag.moved=true;
  if(!drag.p){
   yaw=drag.yaw+dx*.009;pitch=drag.pitch+dy*.009;
  }else{
   // Выбираем ось один раз за жест. Округляем только число шагов от точки захвата.
   if(drag.axis==null){
    let best=-1;
    drag.basis.forEach(([u,v,z],i)=>{
     const length=Math.hypot(u,v);
     if(length<.15*Math.hypot(u,v,z))return;
     const score=Math.abs(dx*u+dy*v)/length;
     if(score>best){best=score;drag.axis=i}
    });
   }
   const i=drag.axis,[u,v]=drag.basis[i];
   const n=(dx*u+dy*v)/(u*u+v*v);
   current().p[i]=drag.p[i]+Math.sign(n)*Math.round(Math.abs(n));
  }
  paint();
 };
 function finish(cancel){
  if(!drag)return;
  const g=drag;drag=null;
  if(cancel){
   if(g.p)current().p=g.p;
   selected=g.previous;yaw=g.yaw;pitch=g.pitch;
  }else if(!g.moved&&g.hits.length){
   // При фиксации выбираем только по щелчку, чтобы поворот не менял выделение.
   // При первом нажатии индекс равен −1, при повторном переходим к следующему кубику.
   selected=g.hits[(g.hits.indexOf(g.previous)+1)%g.hits.length];
  }
  if(canvas.hasPointerCapture(g.id))canvas.releasePointerCapture(g.id);
  syncView();
  if(pyramids){paint();save()}else commit();
 }
 canvas.onpointerup=e=>{if(e.pointerId===drag?.id)finish(false)};
 canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===drag?.id)finish(true)};
 restore();
 if(pyramids){
  locked=true;
  const primary=boards.find(b=>b.root===cubes[0]&&b.kind===(pane===left?'diamond':'quad'));
  if(primary){
   selectBoard(primary);
   showBoard(primary);
   if(pane===left&&!primary.fill)toggleFill(primary);
   if(pane===right&&primary.branches!==5)buildBranches(primary,5);
  }else if(boards.length||shown.length){
   storage+=':compact';
   boards.length=0;cubes=[cube(1),cube(2)];shown=[];selected=-1;active=null;
   restore();
  }
 }
 if(comparison&&!boards.length&&!shown.length){
  const kind=preset==='rows'?(pane===left?'half':'pair'):
   pyramids?(pane===left?'diamond':'quad'):
   (pane===left||preset==='vertices'||preset==='overlap'?'quad':'diamond');
  selected=0;shown=[0];locked=true;
  current().kind=kind;
  active=register(current(),kind);
  resizeBoard(active,pyramids?initialHeight:preset==='overlap'?5:4);
  if(pyramids){
   if(pane===left)toggleFill(active);else buildBranches(active,5);
   yaw=.2;pitch=.25;
  }
  if(preset==='filled')toggleFill(active);
  if(preset==='overlap'){
   buildBranches(active,5);
   yaw=.38;pitch=.32;
  }
  if(preset==='vertices'){
   buildBranches(active,pane===left?1:5);
   yaw=.1;pitch=1.3;
  }
  fit();
 }
 if(manual)mountEditor();
 const startView=angles.get(params.get('angle'));
 if(startView)[yaw,pitch]=startView;
 syncView();
 new ResizeObserver(paint).observe(canvas);
 return {
  canvas,sync,
  cancel(){if(!drag)return false;finish(true);return true},
  close(){if(!pane.hidden){finish(true);save();saveEditor()}}
 };
}

const first=createPane(left,'nest-',storageKey);
const second=createPane(right,'nest-right-',storageKey+':right');
function setSplit(on){
 right.hidden=!on;
 dialog.toggleAttribute('data-split',on);
 split.setAttribute('aria-expanded',String(on));
 split.textContent=on?'− Окно':'+ Окно';
 split.setAttribute('aria-label',on?'Скрыть правое окно, сохранив построение':'Открыть второе построение справа');
 // При одном поле все кнопки остаются в общей строке.
 (on?dialog:left.querySelector('header')).prepend(topBar);
 if(!on)second.cancel();
 if(!editing)first.sync();
 if(on)second.sync();
}
let startSplit=false;
try{startSplit=localStorage.getItem(storageKey+':split')==='1'}catch{}
setSplit(comparison||startSplit);
split.onclick=()=>{
 setSplit(right.hidden);
 try{if(!sample)localStorage.setItem(storageKey+':split',right.hidden?'0':'1')}catch{}
 (right.hidden?first:second).canvas.focus({preventScroll:true});
};
window.addEventListener('blur',()=>{first.cancel();second.cancel()});
window.addEventListener('keydown',e=>{
 if(!dialog.open)return;
 e.stopImmediatePropagation();
 if(e.key==='Escape'&&(first.cancel()||second.cancel()))e.preventDefault();
},true);
dialog.addEventListener('mousedown',e=>e.stopPropagation());
dialog.addEventListener('close',()=>{
 first.close();second.close();
 const url=new URL(location.href);
 if(url.searchParams.has('nest')){
  url.searchParams.delete('nest');history.replaceState(history.state,'',url);
 }
});
dialog.querySelector('#nest-return').onclick=()=>dialog.close();
function open(){
 if(dialog.open)return;
 dialog.showModal();
 dialog.dispatchEvent(new Event('nestopen'));
 if(!editing)first.sync();
 if(!right.hidden)second.sync();
 (editing?second:first).canvas.focus({preventScroll:true});
}
launch.onclick=open;
if(preset!==null)window.addEventListener('load',open,{once:true});
})();
