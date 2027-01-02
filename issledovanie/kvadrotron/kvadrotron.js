// Кватроскоп v0.183 · таблица и пространственные проекции.
(()=>{
const {classic,namespace}=kvCatalog;
const stateKey=namespace+'v1';
function savedState(){
 try{return JSON.parse(localStorage.getItem(stateKey)??(classic?null:localStorage.getItem('kvatrotron:v1')))}catch{return null}
}
const host=document.getElementById('scale-squares-25'),grid=host.querySelector('[role=grid]'),select=host.querySelector('select'),undo=host.querySelector('#sq-undo'),out=host.querySelector('output.tabular-nums');
const modeButtons=[...host.querySelectorAll('[data-mode]')],space=host.querySelector('#sq-space'),volume=host.querySelector('#sq-volume');
const home=host.querySelector('#sq-home'),zoomTools=host.querySelector('#sq-zoom-tools');
const gapGuide=host.querySelector('#sq-gap-guide'),gapHandle=gapGuide.querySelector('#sq-gap-handle');
const gapMin=Number(gapHandle.getAttribute('aria-valuemin')),gapMax=Number(gapHandle.getAttribute('aria-valuemax')),gapStep=4;
let layerGap=64,gapMotion=null,gapDrag=null;
const nesting=host.querySelector('#sq-nesting');
nesting.addEventListener('nestopen',()=>{pauseSpin();hideZone()});
nesting.addEventListener('close',()=>{if(spinWanted)scheduleSpace()});
const shapeButtons=[...host.querySelectorAll('[data-shape]')];
const axesButton=host.querySelector('#sq-axes');
const faceBitsButton=host.querySelector('#sq-face-bits');
let faceBits=false;
faceBitsButton.onclick=()=>{
 if(selectedFace?.layer.size===1)clearFace();
 faceBits=!faceBits;
 syncFaceBits();scheduleSpace();save();
};
function syncFaceBits(){
 textToggle.hidden=faceBitsButton.hidden=mode==='grid'||!cubeView()||abcActive();
 if(textToggle.hidden&&!textPanel.hidden)showText(false);
 faceBitsButton.setAttribute('aria-pressed',String(faceBits));
}
const spatialToggles=host.querySelectorAll('#sq-rotation-toggle');
const fieldToggle=host.querySelector('#sq-scale-toggle');
let shape=classic?'cross':'single',showAxes=true;
const cubeView=()=>shape!=='layers';
// Вариант 0.103 хранится как форма той же модели. У таблицы и 3D
// остаются общими исходные биты, уровни, ряды, камера и текущий кадр.
// При сравнении один и тот же расчёт последовательно получает три геометрии.
let comparisonEdition=null;
const legacy103=()=>comparisonEdition?comparisonEdition==='103':shape==='cross103';
const tableCross=()=>comparisonEdition?comparisonEdition==='I':classic&&!legacy103();
const comparison=host.querySelector('#cmp');
const levelsDialog=document.getElementById('kv-levels'),dockDialog=document.getElementById('kv-dock');
const spiralDialog=document.getElementById('spiral');
const streamDialog=document.getElementById("kv-stream");
const analysisOpen=()=>streamDialog?.open||levelsDialog?.open||dockDialog?.open||spiralDialog?.open;
spiralDialog?.addEventListener('spiralopen',()=>pauseSpin());
spiralDialog?.addEventListener('close',()=>{scheduleSpace();scheduleZoom()});
const crossShape=value=>value==='cross'||classic&&value==='cross103';
const abcBar=host.querySelector('#sq-abcdef-pieces'),abcCount=host.querySelector('#sq-abcdef-count');
const abcShape=value=>classic&&(value==='pyramid6'||value==='six'||value==='center');
const abcActive=()=>abcShape(shape)&&mode!=='grid';
const abcButtons=[];
const numberPath=abcBar?kvCatalog.mountNumberPath(host,persist=>{
 scheduleSpace();if(persist)save();
}):null;
let abcMask=63,abcCache=null,faceMask=null,faceOutline=true;
const attach=host.querySelector('#sq-attach'),faceBar=host.querySelector('#sq-faces');
const shellPanel=host.querySelector('#sq-shells');
const shells=shellPanel?CenterShells.mount(shellPanel,(resize,layoutOnly,unitRatio=1)=>{
 // Масштаб камеры хранится в пикселях на одно ребро текущей сетки.
 if(unitRatio!==1){
  viewScale*=unitRatio;lastFitScale*=unitRatio;fixedScale*=unitRatio;
  for(let i=0;i<3;i++)figureShift[i]/=unitRatio;
 }
 if(layoutOnly){scheduleSpace();save();return}
 if(resize&&!viewLocked){viewScale=lastFitScale=0;magnify=1;pan3.x=pan3.y=0}
 abcCache=null;clearFace();syncABC();scheduleSpace();save();
},kvCatalog.abcdef.pieceColors):null;
const attaching=()=>shape==='pyramid6'&&faceMask!==null;
if(attach){
 const change=mask=>{
  if((mask===null)!==(faceMask===null)&&!viewLocked){viewScale=lastFitScale=0;magnify=1;pan3.x=pan3.y=0}
  faceMask=mask;clearFace();syncABC();scheduleSpace();save();
 };
 attach.onclick=()=>change(attaching()?null:1);
 for(const [i,[label,axis,color]] of FaceBoards.faces.entries()){
  const b=document.createElement('button');b.type='button';b.textContent=label;
  b.dataset.facet=i;b.title='Шахматка B · '+label+' · '+axis;
  b.style.setProperty('--c',color);b.onclick=()=>change(faceMask^(1<<i));
  faceBar.querySelector('[data-less]').before(b);
 }
 faceBar.querySelector('[data-more]').onclick=()=>change(FaceBoards.advance(faceMask,true));
 faceBar.querySelector('[data-less]').onclick=()=>change(FaceBoards.advance(faceMask,false));
 faceBar.querySelector('[data-four]').onclick=()=>change(faceMask|30);
 faceBar.querySelector('[data-outline]').onclick=()=>{faceOutline=!faceOutline;change(faceMask)};
}
const pyramidSearch=host.querySelector('#sq-py-bar')?kvCatalog.mountPyramidSearch(host,
 ()=>({height:rowLimit,cubes:abcLayers()[0]?.cubes||[],include:shownPoint}),scheduleSpace,()=>{clearFace();scheduleSpace();save()}):null;
function syncPyramidSearch(){
 pyramidSearch?.sync(abcActive()&&shape==='pyramid6'&&!attaching()&&rowLimit<=64,rowLimit,
  [shape,rowLimit,abcMask,...(rowFilter||[])].join('/'));
}
// После просмотра ABCDEF вернуть высокую таблицу и её выбранные ряды.
let tallRows=0,tallFilter=null;
if(abcBar){
 const {pieceLetters,pieceColors}=kvCatalog.abcdef;
 for(const [i,letter] of [...pieceLetters].entries()){
  const button=document.createElement('button');
  button.type='button';button.textContent=letter;
  button.title='Показать или скрыть шахматку '+letter;
  button.setAttribute('aria-label',button.title);button.style.setProperty('--c',pieceColors[i]);
  button.onclick=()=>{
   if(shape==='center')return shells.toggle(i);
   abcMask^=1<<i;
   clearFace();syncABC();scheduleSpace();save();
  };
  (attach||host.querySelector('#sq-py-four')||abcCount).before(button);abcButtons.push(button);
 }
}
function syncABC(){
 if(!abcBar)return;
 abcBar.hidden=!abcActive();
 const join=attaching(),center=shape==='center'&&!abcBar.hidden;
 host.toggleAttribute('data-center-shells',center);
 if(shellPanel)shellPanel.hidden=!center;
 numberPath.setActive(!abcBar.hidden&&!join&&!center);syncPyramidSearch();
 if(attach){
  attach.hidden=shape!=='pyramid6';attach.setAttribute('aria-pressed',String(join));
  faceBar.hidden=!join;
  abcBar.toggleAttribute('data-joining',join);
  if(join){
   for(const b of faceBar.querySelectorAll('button')){
    b.disabled=rowLimit<2||rowLimit>64;
    if(b.hasAttribute('data-facet'))b.setAttribute('aria-pressed',String(!!(faceMask&(1<<b.dataset.facet))));
    if(b.hasAttribute('data-outline')){b.disabled=false;b.setAttribute('aria-pressed',String(faceOutline))}
    if(b.hasAttribute('data-less'))b.disabled||=!(faceMask&30);
    if(b.hasAttribute('data-more')||b.hasAttribute('data-four'))b.disabled||=(faceMask&30)===30;
   }
  }
 }
 if(abcBar.hidden)return;
 abcButtons.forEach((button,i)=>{
  button.hidden=join;button.disabled=!center&&i>0&&rowLimit===1;
  const bits=center?CenterShells.directions(shells.current,i):0;
  const letter=button.textContent;
  if(center){
   const angles=[1,2,3,4].filter(n=>bits&(1<<(n-1)));
   button.dataset.angles=angles.join('');
   const status=angles.length?'Включены '+angles.map(n=>letter+n).join(', '):'Все углы выключены';
   button.title=(bits===15?'Выключить':'Включить')+' все четыре угла '+letter+' · '+status;
   button.setAttribute('aria-label','Все четыре угла '+letter+' · '+status);
  }else{
   delete button.dataset.angles;
   button.title='Показать или скрыть шахматку '+letter;
   button.setAttribute('aria-label',button.title);
  }
  button.setAttribute('aria-pressed',center?(bits===15?'true':bits?'mixed':'false'):String(!button.disabled&&!!(abcMask&(1<<i))));
 });
}
function abcLayers(){
 if(shape==='center'){
  const state=shells.current,opaque=!section&&!marksOnly&&faceFill(2,1)===1&&faceFill(2,2)===1;
  const key='center/'+opaque;
  if(abcCache?.key!==key){
   const {cubes,count}=CenterShells.build(state,kvCatalog.abcdef.pieceColors,opaque);
   // До шага 4 сохраняем размер кубика, чтобы было видно рост от центра.
   abcCache={key,count,bounds:[{size:2,cubes:FaceBoards.corners(CenterShells.extent({...state,radius:Math.max(4,state.radius)}))}],
    list:[{size:2,cubes,dots:[],single:true,abcdef:true,centersOnly:!cubes.length}]};
  }
  return abcCache.count||state.outline||state.slice&&state.cut!=='eq'?abcCache.list:[];
 }
 const key=shape+':'+rowLimit+':'+abcMask+':'+faceMask;
 if(abcCache?.key!==key){
  const join=attaching();
  const base=rowLimit<=64?kvCatalog.abcdef.fieldCubes(rowLimit,shape==='six',join?3:abcMask):[];
  const cubes=join?FaceBoards.build(base,faceMask):base;
  // Уровень 2 даёт ребро 1. Координаты уже относятся к центрам готовых кубиков.
  const route=cubes.filter(d=>{
   if(d.y<1||d.y>=rowLimit||d.x<0||d.x>1||Math.abs(d.z)>1)return false;
   const p=numberPath.target(d.y);
   return d.x===p.x&&d.z===p.z;
  });
  abcCache={key,route,bounds:join?[{size:2,cubes:FaceBoards.corners(rowLimit-1)}]:null,list:cubes.length?[{size:2,cubes,dots:[],single:true,abcdef:true}]:[]};
 }
 return abcCache.list;
}
const lockButton=host.querySelector('#sq-lock');
// Фиксируются камера и размер единицы модели на экране. Сама модель всегда живая.
let viewLocked=false,fixedScale=0,viewScale=0,lastFitScale=0,lastSpatial='space';
const viewPanel=lockButton.closest('.sq-panel');
const presets=[...viewPanel.querySelectorAll('[data-mode]')];
function updateLock(){
 const fixed=viewLocked&&mode!=='grid';
 viewPanel.hidden=rings.hidden=mode==='grid';
 rings.toggleAttribute('data-locked',fixed);
 lockButton.setAttribute('aria-pressed',String(viewLocked));
 lockButton.setAttribute('aria-label',(viewLocked?'Разблокировать':'Зафиксировать')+' ракурс и масштаб');
 for(const b of [...modeButtons,...choices.querySelectorAll('button'),home,turnButton,spinButton,factor]){
  if(b.dataset.mode!=='grid')b.disabled=fixed;
 }
 updateRail();
}
lockButton.onclick=()=>{
 if(mode==='grid')return;
 pauseSpin();
 pendingSnap=null;focusFace=false;lastTap=null;
 if(viewLocked){
  // После снятия замка сохраняем видимый размер даже при новой геометрии.
  if(fixedScale)viewScale=fixedScale/magnify;
  fixedScale=0;
 }else fixedScale=(cubeView()?faceScene:layerScene)?.scale||0;
 viewLocked=!viewLocked;zoneDirty=true;
 updateLock();scheduleSpace();save();
};
// Поворот меняет габариты проекции. Сохраняем размер единицы при 100 %,
// чтобы оставались прежними и число на кнопке, и размер модели в пикселях.
function keepViewScale(){
 if(!viewScale&&!viewLocked)viewScale=lastFitScale;
}
function projectionScale(state,fitScale){
 if(state.canvas)return fitScale*state.magnify;
 if(spin&&!viewScale)viewScale=fitScale;
 lastFitScale=viewScale||fitScale;
 if(viewLocked){
  if(!fixedScale)fixedScale=lastFitScale*magnify;
  return fixedScale;
 }
 return lastFitScale*magnify;
}
// Вектор (x,y,z) направлен от центра к камере. Ось Y в поле идёт вниз.
// Сначала складываем целые компоненты направлений и только потом делим на их длины.
const exactViews=new Map(),quickViews={edge:'xz++',iso:'iso+-+',xdown:'x+++',xup:'x+-+'};
let exactView=null,spinBasis=null;
function makeDirection(kind,name,x,y,z){
 const h2=x*x+z*z,n2=h2+y*y,h=Math.sqrt(h2),n=Math.sqrt(n2),v=Math.sqrt(h2*n2);
 const basis=[[z/h,-x*y/v,x/n],[0,h2/v,y/n],[-x/h,-z*y/v,z/n]];
 return {kind,name,x,y,z,basis,a:Math.atan2(x,z),e:Math.atan2(-y,h),
  ca:z/h,sa:x/h,ce:h/n,se:-y/n,
  u:(i,j,k)=>(z*i-x*k)/h, v:(i,j,k)=>(h2*j-y*(x*i+z*k))/v,
  depth:(i,j,k)=>(x*i+y*j+z*k)/n};
}
const signs=[[1,1],[-1,1],[-1,-1],[1,-1]];
const choices=host.querySelector('#sq-directions');
function directionGroup(id,label,points){
 const group=document.createElement('div'),caption=document.createElement('span'),row=document.createElement('div');
 group.className='sq-setting';group.setAttribute('role','group');group.setAttribute('aria-label',label);
 caption.className='sq-setting-name';caption.textContent=label;
 row.className='sq-choices';
 for(const [x,y,z] of points){
  const key=id+[x,y,z].filter(Boolean).map(i=>i>0?'+':'-').join('');
  const kind=id==='iso'?'iso':id==='x'?(y>0?'xdown':'xup'):'edge';
  const name=(kind==='iso'?'Изометрия':kind==='edge'?'Вид на ребро':'Икс')+
    (y>0?' снизу':y<0?' сверху':'')+' · X '+x+', Y '+y+', Z '+z;
  const preset=makeDirection(kind,name,x,y,z);
  preset.key=key;exactViews.set(key,preset);
  const b=document.createElement('button');
  b.type='button';b.className='btn';b.dataset.direction=key;
  b.setAttribute('aria-label',name);b.setAttribute('aria-pressed','false');
  b.textContent=key.slice(id.length).replaceAll('-','−');
  b.onclick=()=>selectDirection(preset);
  row.append(b);
 }
 group.append(caption,row);choices.append(group);
}
directionGroup('xz','Ребро XZ',signs.map(([x,z])=>[x,0,z]));
directionGroup('xy','Ребро XY',signs.map(([x,y])=>[x,y,0]));
directionGroup('yz','Ребро YZ',signs.map(([y,z])=>[0,y,z]));
directionGroup('iso','Изо XYZ',[-1,1].flatMap(y=>signs.map(([x,z])=>[x,y,z])));
directionGroup('x','Икс XYZ',[2,-2].flatMap(y=>signs.map(([x,z])=>[x,y,z])));
const activeView=()=>mode==='grid'?'grid':exactView?.kind||mode;
let diamondTurn=0,diamondBelow=false,viewTurn=0;
const diamondAngle=()=>((45+Math.round(90*diamondTurn))%360)+'°';
const diamondLabel=()=>(diamondBelow?'Ромб снизу ':'Ромб сверху ')+diamondAngle();
const directions={
 diamond:[Math.PI/4,Math.PI/2,'Вид сверху под 45°'],
 front:[0,0,'Спереди'],back:[Math.PI,0,'Сзади'],
 side:[-Math.PI/2,0,'Слева'],right:[Math.PI/2,0,'Справа'],
 top:[0,Math.PI/2,'Сверху'],bottom:[0,-Math.PI/2,'Снизу']
};
const validMode=v=>v==='space'||(typeof v==='string'&&Object.hasOwn(directions,v))?v:'grid';
// В сохранённых видах единица равна четверти оборота. Шаг задаётся в градусах.
function turnTrig(turn){
 const i=(Math.round(turn*90)%360+360)%360;
 if(i%45===0){
  const h=Math.SQRT1_2,s=[0,h,1,h,0,-h,-1,-h];
  return [s[(i/45+2)%8],s[i/45]];
 }
 const a=i*Math.PI/180;
 return [Math.cos(a),Math.sin(a)];
}
function turnBasis(basis,turn){
 if(!turn)return basis;
 const [c,s]=turnTrig(turn);
 return basis.map(([x,y,z])=>[c*x-s*y,s*x+c*y,z]);
}
function cameraState(){
 const turn=mode==='diamond'?0:viewTurn;
 let view=exactView;
 if(view&&turn){
  const {u,v,basis}=view;
  const [c,s]=turnTrig(turn);
  view={...view,basis:turnBasis(basis,turn),
   u:(x,y,z)=>c*u(x,y,z)-s*v(x,y,z),v:(x,y,z)=>s*u(x,y,z)+c*v(x,y,z)};
 }
 return {mode,exactView:view,magnify,pan3,turn,spinBasis};
}
function camera(state=cameraState()){
 const {mode,exactView}=state;
 if(exactView)return exactView;
 const [a,e]=directions[mode]||[yaw,pitch];
 // У ортогональных видов координаты должны совпадать точно при суммировании битов.
 if(mode==='diamond'){
  // Снизу меняется глубина и направление экранной вертикали.
  // Компенсируем отражение, чтобы положительный угол давал поворот по часовой стрелке.
  const se=diamondBelow?-1:1,turn=(4+se*diamondTurn)%4;
  const [ca,sa]=turnTrig(turn+.5);
  return {a:a+turn*Math.PI/2,e:se*e,ca,sa,ce:0,se};
 }
 const exact=v=>mode==='space'&&(a%(Math.PI/2)||e%(Math.PI/2))?v:Math.round(v);
 return {a,e,ca:exact(Math.cos(a)),sa:exact(Math.sin(a)),ce:exact(Math.cos(e)),se:exact(Math.sin(e))};
}
let mode='grid',yaw=-.73,pitch=.47,roll=0,magnify=1,volumeData=null,orbit=null,flight=0;
const rowInput=host.querySelector('#sq-row-input'),rowSlider=host.querySelector('#sq-row-slider');
let rowLimit=256,units=512,mid=256,halfHeight=257/2;
const tab=String.fromCharCode(9),lf=String.fromCharCode(10);
let width,main,parity,N,count;
const letter=c=>{let n=c+2,s='';while(n){n--;s=String.fromCharCode(65+n%26)+s;n=Math.floor(n/26)}return s};
const rows=host.querySelector('#rows-256'),cols=host.querySelector('#columns-256');
const scroller=grid.parentElement;
const zoomPane=host.querySelector('#sq-zoom'),canvas=zoomPane.querySelector('canvas');
const less=host.querySelector('#sq-less'),more=host.querySelector('#sq-more'),fit=host.querySelector('#sq-fit'),edit=host.querySelector('#sq-edit');
const pixels=host.querySelector('#sq-pixels'),extent=host.querySelector('#sq-range');
const scales=[1,2,3,4,6,8,10,13,16,20,24,32,48,64];
const maxTableZoom=scales.at(-1);
const leftToggle=host.querySelector('#sq-left-toggle');
const tableJump=host.querySelector('#sq-table-jump'),tableRanges=host.querySelector('#sq-table-ranges');
tableJump.onclick=()=>{
 tableRanges.hidden=!tableRanges.hidden;
 tableJump.setAttribute('aria-expanded',String(!tableRanges.hidden));
};
let hideLeft=false;
function leftState(hidden){
 hideLeft=hidden;
 host.toggleAttribute('data-no-left',hidden);
 leftToggle.setAttribute('aria-label',hidden?'Показать левую таблицу':'Скрыть левую таблицу');
 leftToggle.setAttribute('aria-pressed',String(hidden));
}
leftToggle.onclick=()=>{
 leftState(!hideLeft);pan2.left=0;
 if(zoom)scheduleZoom();else positionGrid();
 save();
};
let zoom=0,zx=256,zy=0,view=null,grab=null,paintId=0;
let start=0,offset=-1;
const lastPage=()=>32*Math.floor((rowLimit-1)/32);
// T задаёт геометрию. Выбор видимых рядов не меняет ни T, ни суммы битов.
const rowTrack=rowSlider.parentElement,rowAll=host.querySelector('#sq-row-all');
const rowReadout=host.querySelector('#sq-row-readout');
let rowFilter=null,rowDrag=null,rowCursor=1,rowAnchor=1,rowColumns=1;
const rowSelected=r=>!rowFilter||rowFilter.has(r);
function visibleBandRow(low,high){
 if(!rowFilter)return true;
 for(let r=low;r<=high;r++)if(rowFilter.has(r))return true;
 return false;
}
function arrangeRows(){
 rowTrack.toggleAttribute('data-tight',rowTrack.clientWidth<280);
 const width=rowSlider.clientWidth;
 if(!width)return;
 const max=Math.max(1,Math.floor(width/2));
 const lines=Math.max(1,Math.ceil(rowLimit/max));
 rowColumns=Math.ceil(rowLimit/lines);
 rowSlider.style.setProperty('--slots',rowColumns);
 rowSlider.style.setProperty('--slot-height',lines===1?'32px':'16px');
 const slotWidth=width/rowColumns;
 rowSlider.style.setProperty('--row-edge',slotWidth<5?'0px':slotWidth<12?'1px':'2px');
 rowSlider.toggleAttribute('data-labels',slotWidth>=21);
}
const rowObserver=new ResizeObserver(arrangeRows);
rowObserver.observe(rowSlider);rowObserver.observe(rowTrack);
function paintSelection(selected){
 rowAll.setAttribute('aria-pressed',String(!selected||selected.size===rowLimit));
 rowSlider.setAttribute('aria-activedescendant','sq-slot-'+rowCursor);
 for(let i=0;i<rowSlider.children.length;i++){
  const el=rowSlider.children[i],on=!selected||selected.has(i+1);
  if(el.getAttribute('aria-selected')!==String(on))el.setAttribute('aria-selected',String(on));
  el.toggleAttribute('data-cursor',rowCursor===i+1);
 }
}
const quickRows=host.querySelector('#sq-quick-count');
const rowMinus=host.querySelector('#sq-row-minus'),rowPlus=host.querySelector('#sq-row-plus');
if(quickRows){
 rowMinus.onclick=()=>resizeRows(rowLimit-1);
 rowPlus.onclick=()=>resizeRows(rowLimit+1);
 quickRows.onfocus=()=>quickRows.select();
 quickRows.onchange=()=>resizeRows(quickRows.valueAsNumber);
 quickRows.onkeydown=e=>{
  if(e.key==='Escape')quickRows.value=rowLimit;
  if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();quickRows.blur()}
 };
 quickRows.onblur=()=>{quickRows.value=rowLimit};
}
function showRowCount(n){
 syncABC();
 rowInput.value=n;
 if(quickRows){
  quickRows.value=n;rowMinus.disabled=n<=1;rowPlus.disabled=n>=512;
 }
 if(rowSlider.children.length!==n){
  const batch=document.createDocumentFragment();
  for(let i=1;i<=n;i++){
   const el=document.createElement('span');
   el.id='sq-slot-'+i;el.setAttribute('role','option');
   el.setAttribute('aria-label','Ряд '+i);el.textContent=i;
   batch.append(el);
  }
  rowSlider.replaceChildren(batch);
 }
 rowCursor=Math.min(rowCursor,n);rowAnchor=Math.min(rowAnchor,n);
 arrangeRows();paintSelection(rowFilter);
}
function readRows(values){
 if(!Array.isArray(values))return null;
 const set=new Set(values.filter(v=>Number.isInteger(v)&&v>=1&&v<=rowLimit));
 return !set.size||set.size===rowLimit?null:set;
}
function commitRows(selected){
 rowFilter=selected?readRows([...selected]):null;
 paintSelection(rowFilter);syncPyramidSearch();
 if(rowFilter&&!zoom&&mode==='grid'&&![...rowFilter].some(n=>n>=start&&n<=start+32)){
  start=Math.min(lastPage(),32*Math.floor((Math.min(...rowFilter)-1)/32));
  build();
 }else{
  for(const node of grid.querySelectorAll('[data-source-row]')){
   const hide=!rowSelected(Number(node.dataset.sourceRow));
   node.toggleAttribute('data-excluded',hide);node.inert=hide;
  }
  renderFrames();
 }
 save();
}
function rowsAt(clientX,clientY){
 const rect=rowSlider.getBoundingClientRect();
 const column=Math.min(rowColumns-1,Math.max(0,Math.floor((clientX-rect.left)*rowColumns/Math.max(1,rect.width))));
 const lines=Math.ceil(rowLimit/rowColumns);
 const line=Math.min(lines-1,Math.max(0,Math.floor((clientY-rect.top)*lines/Math.max(1,rect.height))));
 return Math.min(rowLimit,line*rowColumns+column+1);
}
function showPointerRow(to,from=to){
 const r=rowSlider.getBoundingClientRect();
 rowReadout.hidden=false;
 rowReadout.textContent=from===to?String(to):Math.min(from,to)+'–'+Math.max(from,to);
 const x=r.left+((to-1)%rowColumns+.5)*r.width/rowColumns;
 rowReadout.style.left=Math.max(40,Math.min(host.clientWidth-40,x))+'px';
 rowReadout.style.top=(r.bottom+27<host.clientHeight?r.bottom+2:r.top-26)+'px';
}
function intervalRows(a,b,add=false){
 const set=new Set(add&&rowFilter?rowFilter:[]);
 for(let i=Math.min(a,b);i<=Math.max(a,b);i++)set.add(i);
 return set;
}
function toggledRow(r){
 const next=new Set(rowFilter);
 if(!next.delete(r))next.add(r);
 return next.size?next:null;
}
function updateDrag(e){
 if(rowDrag?.id!==e.pointerId)return;
 const tap=!rowDrag.extend&&e.pointerType==='touch'&&Math.hypot(e.clientX-rowDrag.x,e.clientY-rowDrag.y)<5;
 const to=tap?rowDrag.start:rowsAt(e.clientX,e.clientY);
 if(rowDrag.end===to)return;
 rowCursor=rowDrag.end=to;
 rowDrag.next=!rowDrag.extend&&rowDrag.start===to?toggledRow(to):intervalRows(rowDrag.start,to,rowDrag.add);
 paintSelection(rowDrag.next);showPointerRow(to,rowDrag.start);
}
rowSlider.onpointerdown=e=>{
 if(e.button!==0||rowDrag||!e.isPrimary)return;
 e.preventDefault();rowSlider.focus({preventScroll:true});
 if(!e.shiftKey)rowAnchor=rowsAt(e.clientX,e.clientY);
 rowDrag={id:e.pointerId,start:rowAnchor,x:e.clientX,y:e.clientY,extend:e.shiftKey,add:e.ctrlKey||e.metaKey};
 rowSlider.setPointerCapture(e.pointerId);updateDrag(e);
};
rowSlider.onpointermove=e=>{
 if(rowDrag)updateDrag(e);else showPointerRow(rowsAt(e.clientX,e.clientY));
};
rowSlider.onpointerup=e=>{
 if(rowDrag?.id!==e.pointerId)return;
 updateDrag(e);
 const next=rowDrag.next;rowDrag=null;rowReadout.hidden=true;
 commitRows(next);
};
rowSlider.onpointerleave=()=>{if(!rowDrag)rowReadout.hidden=true};
function cancelRows(){
 if(rowDrag){rowDrag=null;paintSelection(rowFilter)}
 rowReadout.hidden=true;
}
rowSlider.onpointercancel=rowSlider.onlostpointercapture=e=>{if(rowDrag?.id===e.pointerId)cancelRows()};
window.addEventListener('blur',cancelRows);
rowSlider.onblur=cancelRows;
rowSlider.onkeydown=e=>{
 if(e.key==='Escape'){cancelRows();commitRows(null);return}
 if(e.key==='Enter'){e.preventDefault();editRowCount();return}
 const step={ArrowLeft:-1,ArrowRight:1,ArrowUp:-rowColumns,ArrowDown:rowColumns,Home:1-rowCursor,End:rowLimit-rowCursor,' ':0}[e.key];
 if(step===undefined)return;
 e.preventDefault();rowCursor=Math.min(rowLimit,Math.max(1,rowCursor+step));
 if(!e.shiftKey)rowAnchor=rowCursor;
 showPointerRow(rowCursor,rowAnchor);
 commitRows(e.key===' '&&!e.shiftKey?toggledRow(rowCursor):intervalRows(rowAnchor,rowCursor,e.ctrlKey||e.metaKey));
};
rowAll.onclick=()=>{cancelRows();commitRows(null)};
const rowPresets=[4,8,16,32,64,128,256];
let rowClickTimer=0;
function cancelRowClick(){
 clearTimeout(rowClickTimer);rowClickTimer=0;
}
function cycleRowCount(){
 cancelRowClick();
 resizeRows(rowPresets.find(n=>n>rowLimit)??rowPresets[0]);
}
function editRowCount(){
 cancelRowClick();
 rowInput.focus({preventScroll:true});rowInput.select();
}
rowInput.onfocus=()=>rowInput.select();
rowInput.onchange=rowInput.onblur=()=>resizeRows(rowInput.valueAsNumber);
rowInput.onkeydown=e=>{
 if(e.key==='Escape')rowInput.value=rowLimit;
 if(e.key==='Enter'||e.key==='Escape'){e.preventDefault();rowInput.blur()}
};
// Один жест для чисел, включая создаваемые палитрами поля RGB.
// До отпускания меняется только число, без промежуточных перестроений поля.
let numberDrag=null,draggedNumber=null;
host.addEventListener('click',e=>{
 if(e.detail&&e.target===draggedNumber){e.preventDefault();e.stopPropagation()}
 draggedNumber=null;
},true);
host.addEventListener('pointerdown',e=>{
 draggedNumber=null;
 const field=e.target.closest('input[type=number]:enabled');
 const secondTap=!!rowClickTimer&&field===rowInput;
 if(rowClickTimer&&field!==rowInput)cycleRowCount();
 if(!field||field.readOnly||numberDrag||e.button!==0||!e.isPrimary)return;
 e.preventDefault();
 if(secondTap)cancelRowClick();
 if(document.activeElement!==field&&host.contains(document.activeElement))document.activeElement.blur();
 const min=Number(field.min),max=!classic&&field===rowInput?rowPresets.at(-1):Number(field.max),step=Number(field.step)||1;
 const value=Number.isFinite(field.valueAsNumber)?field.valueAsNumber:min;
 numberDrag={field,id:e.pointerId,x:e.clientX,y:e.clientY,axis:null,unit:e.pointerType==='touch'?8:5,
  original:field.value,min,max,step,secondTap,start:Math.min(max,Math.max(min,Math.round(value)))};
 field.setPointerCapture(e.pointerId);
});
function moveNumber(e){
 const d=numberDrag;
 if(d?.id!==e.pointerId)return;
 const x=e.clientX-d.x,y=d.y-e.clientY;
 if(!d.axis){
  if(Math.max(Math.abs(x),Math.abs(y))<d.unit)return;
  d.axis=Math.abs(x)>=Math.abs(y)?'x':'y';
  draggedNumber=d.field;
  d.field.setAttribute('data-number-drag','');
 }
 const delta=d.axis==='x'?x:y;
 const ticks=Math.floor(Math.abs(delta)/d.unit);
 // Короткая протяжка по единице, длинная быстрее проходит большие диапазоны.
 const steps=d.field.closest('#sq-origin')?ticks:ticks+Math.floor(Math.max(0,ticks-10)**2/4);
 d.field.value=Math.max(d.min,Math.min(d.max,d.start+Math.sign(delta)*steps*d.step));
 if(d.field.closest('#sq-origin'))d.field.dispatchEvent(new Event('input'));
}
function finishNumber(e){
 const d=numberDrag;
 if(!d||e.pointerId!=null&&e.pointerId!==d.id)return;
 if(e.type==='pointerup')moveNumber(e);
 numberDrag=null;
 const field=d.field;
 field.removeAttribute('data-number-drag');
 if(field.hasPointerCapture(d.id))field.releasePointerCapture(d.id);
 if(field.closest('#sq-origin')&&d.axis)scheduleSpace();
 if(e.type!=='pointerup'){
  field.value=d.original;
  if(field.closest('#sq-origin'))field.dispatchEvent(new Event('input'));
 }else if(!d.axis&&field===rowInput){
  if(d.secondTap)editRowCount();
  else rowClickTimer=setTimeout(cycleRowCount,280);
 }else if(!d.axis){
  field.focus({preventScroll:true});field.select();
 }else if(field.value!==d.original){
  for(const name of ['input','change'])field.dispatchEvent(new Event(name,{bubbles:true}));
 }
}
host.addEventListener('pointermove',moveNumber);
for(const type of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(type,finishNumber);
window.addEventListener('blur',finishNumber);
window.addEventListener('keydown',e=>{
 if(rowClickTimer)cancelRowClick();
 if(!numberDrag||e.key!=='Escape')return;
 e.preventDefault();e.stopImmediatePropagation();finishNumber(e);
},true);
function dimensions(n,visibleRows){
 rowLimit=n;rowFilter=readRows(visibleRows);mid=n;units=2*n;halfHeight=(n+1)/2;
 grid.style.setProperty('--units',units);
 showRowCount(n);
 rows.replaceChildren();cols.replaceChildren(new Option('Центр','-1'));
 for(let i=0;i<n;i+=32)rows.add(new Option(i+'–'+Math.min(i+32,n),String(i)));
 for(let i=0;i<units;i+=64)cols.add(new Option((i+1)+'–'+Math.min(i+64,units),String(i)));
 start=Math.min(start,lastPage());
 if(offset>=units)offset=-1;
 const svg=overview.querySelector('svg[role=img]');
 svg.setAttribute('viewBox','-2 -2 '+(units+4)+' '+(n+5));
 svg.setAttribute('aria-label','Рамки пирамиды, ряды 0–'+n);
 fit.setAttribute('aria-label','Показать все ряды от 0 до '+n);
 host.dispatchEvent(new Event('rangeschange'));
}
function resizeRows(n){
 if(!Number.isInteger(n)||n<1||n>512||n===rowLimit){
  showRowCount(rowLimit);return;
 }
 if(!viewLocked){
  viewScale=lastFitScale=0;
  if(classic){magnify=1;centerField(pan3,false)}
 }
 zx+=n-mid;
 dimensions(n,rowFilter?[...rowFilter]:null);
 if(classic&&zoom){
  centerField(pan2);zx=mid;zy=0;
  zoom=tableFitZoom();zoomUI();
 }
 syncFrames();build();save();
}
// Старые ключи 256-рядной пирамиды сохраняются. Новые столбцы адресуем от оси.
function centerPrefix(j){
 const x=j-mid;
 return 'center-'+level+'-'+(x>=-256&&x<256?letter(266+x):'x'+x+':');
}
const initialUnit=(x,r)=>x>=mid-r&&x<mid+r&&(x-mid+r)%2===0;
const originalColumn=c=>c<width?c:c+10-width;
const label=k=>letter(originalColumn(k%N))+(3+start+Math.floor(k/N));
const tones=['var(--muted-foreground)','var(--viz-series-1)','var(--viz-series-2)','var(--viz-series-3)','var(--viz-series-4)','var(--viz-series-5)'];
let level=0,changes={},cells=[],base=[],frames=[],hot=null,anchor=-1,end=-1,drag=false,replace=false;
const fillButtons=[...host.querySelectorAll('button[data-fill]')];
const fillEnabled=[false,true,true];
const layerButtons=[...host.querySelectorAll('[data-layer]')];
const overview=host.querySelector('#sq-overview'),overviewButton=host.querySelector('[data-overview]');
const stepSelect=host.querySelector('#sq-step'),offsets=host.querySelector('#sq-offsets');
const dx=host.querySelector('#sq-dx'),dy=host.querySelector('#sq-dy');
const readMode=v=>v==='custom'||v==='full'?v:'half';
const readStep=v=>Number.isInteger(v)&&v>=1&&v<=256?v:2;
let stepMode='half',stepX=2,stepY=2;
function showSteps(){
 stepSelect.value=stepMode;
 offsets.hidden=stepMode!=='custom';
 if(dx.valueAsNumber!==stepX)dx.value=stepX;
 if(dy.valueAsNumber!==stepY)dy.value=stepY;
}
function changeSteps(){
 stepMode=readMode(stepSelect.value);
 if(dx.validity.valid&&Number.isInteger(dx.valueAsNumber))stepX=dx.valueAsNumber;
 if(dy.validity.valid&&Number.isInteger(dy.valueAsNumber))stepY=dy.valueAsNumber;
 offsets.hidden=stepMode!=='custom';
 syncFrames();
 for(const cell of grid.querySelectorAll('.unit-cell'))unitBox(cell,Number(cell.dataset.k));
 renderFrames();save();
}
stepSelect.onchange=()=>{changeSteps();showSteps()};
for(const field of [dx,dy]){
 field.oninput=()=>{if(field.validity.valid&&Number.isInteger(field.valueAsNumber))changeSteps()};
 field.onblur=showSteps;
}
const anchoredUnits=()=>stepMode==='half'||(stepMode==='custom'&&stepX===1&&stepY===1);
const sizes=kvCatalog.levels;
const enter=host.querySelector('#sq-enter'),result=host.querySelector('#sq-result');
const rule=host.querySelector('#sq-rule'),pickRow=host.querySelector('#sq-pick-row'),pickCol=host.querySelector('#sq-pick-col');
const validRule=v=>['any','parity','half'].includes(v)?v:'any';
let target=8,folded=[],picked=[1,1];
const validMask=(mask,fallback)=>Number.isInteger(mask)&&mask>=0&&mask<=3?mask:fallback;
function phasesFor(size,layout=frameLayout()){
 const {mid,rowLimit,stepMode,stepY,stepX}=layout;
 if(size===1)return rowLimit>1?3:1;
 const first=size===2?1:size;
 if(first>rowLimit)return 0;
 const dy=stepMode==='custom'?stepY:stepMode==='full'?size:size/2;
 const dx=stepMode==='custom'?stepX:size/2;
 return first+dy<=rowLimit&&size/2+dx<=mid?3:1;
}
const visibleMask=i=>frameMasks[i]&layerMask&phasesFor(sizes[i]);
const topFrame=()=>sizes.findLastIndex((size,i)=>visibleMask(i));
// У сохранений до v0.027 первый элемент соответствует 2×2.
function levelMasks(values,defaults=[]){
 const offset=values?.length===sizes.length?0:1;
 return sizes.map((_,i)=>validMask(values?.[i-offset],defaults[i]??0));
}
const readMasks=m=>levelMasks(m?.frameMasks,[0,validMask(m?.boxMask,3),3]);
let frameMasks=readMasks(null);
// Локальная видимость на поле не меняет исходные рамки, XOR и проекции.
let tableHidden=levelMasks(),tableHighlight=null;
const toPendulum=host.querySelector('#sq-to-pendulum');
if(toPendulum)toPendulum.onclick=()=>{
 const url=new URL('../../mayatnik/romb-2.html?v=1250&kvgrid=grid',location.href);
 const q=url.searchParams;
 q.set('kvrows',rowLimit);
 q.set('kvlevels',sizes.map((_,i)=>visibleMask(i)&~tableHidden[i]).join(''));
 if(rowFilter)q.set('kvselect',[...rowFilter].sort((a,b)=>a-b).join('.'));
 const atlas=sizes.find((s,i)=>s!==2**i);
 if(atlas)q.set('kvsize',atlas);
 if(stepMode!=='half')q.set('kvstep',stepMode==='full'?'full':stepX+'.'+stepY);
 window.open(url.href,'_blank','noopener');
};
// Для прежних построений до первого запуска остаётся геометрия версии 0.080.
const strobe=host.querySelector('#sq-strobe');
const solidButton=host.querySelector('#sq-solid');
const rhombButton=host.querySelector('#sq-table-rhomb');
let tableRhomb=false;
// Нумерация 1…N…1. Служебная строка 0 для рамок 2×2 есть у обеих вершин.
const tableHeight=()=>tableRhomb?2*rowLimit+1:rowLimit+1;
const sourceRow=r=>tableRhomb&&r>rowLimit?2*rowLimit-r:r;
// В редакторе смонтированы только 33 ряда. Читаем всю исходную сетку
// обеих шахматок по адресам правок, без боковых шкал и служебного ряда 0.
function continuousLine(diagonal){
 const rhomb=tableRhomb&&(mode!=='grid'||!!zoom);
 const groups=Array.from({length:diagonal?units:1},()=>[]);
 const prefixes=Array.from({length:units},(_,x)=>centerPrefix(x));
 for(let y=rhomb?tableHeight()-2:rowLimit;y>=1;y--){
  const r=sourceRow(y);
  for(let x=mid-r;x<mid+r;x++){
   const id=prefixes[x]+(r+3);
   // В Кватроскопе I пустая ячейка внутри ряда даёт бит 0 на уровне 1×1.
   const text=Object.hasOwn(changes,id)
    ?String(changes[id]).replace(/\s+/g,'')||'0'
    :initialUnit(x,r)?'1':'0';
   // На диагонали ↗ сумма x+y постоянна. При обходе снизу вверх
   // каждая группа уже упорядочена, в том числе через середину ромба.
   groups[diagonal?x+y-mid:0].push(text);
  }
 }
 return groups.map(group=>group.join('')).join('');
}
const copyLine=host.querySelector('#sq-copy-line');
if(copyLine){
 const note=host.querySelector('#sq-line-note'),message=note.querySelector('span');
 const manual=note.querySelector('input'),dismiss=note.querySelector('button');
 let hideTimer,request=0;
 function hideNote(){
  clearTimeout(hideTimer);
  note.hidden=true;manual.value='';
 }
 dismiss.onclick=()=>{hideNote();copyLine.focus({preventScroll:true})};
 manual.onkeydown=e=>{if(e.key==='Escape'){e.stopPropagation();dismiss.click()}};
 manual.onclick=()=>manual.select();
 async function copyOrder(order){
  const token=++request;
  hideNote();copyLine.setAttribute('aria-busy','true');
  const result=order.then(diagonal=>({diagonal,text:continuousLine(diagonal)}));
  // Запрашиваем доступ в самом нажатии, пока действует жест пользователя.
  // У двойного клика только одна запись в буфер, сразу в нужном порядке.
  let copied=false;
  if(navigator.clipboard?.write&&window.ClipboardItem){
   try{
    const data=result.then(({text})=>new Blob([text],{type:'text/plain'}));
    await navigator.clipboard.write([new ClipboardItem({'text/plain':data})]);
    copied=true;
   }catch{}
  }
  const {diagonal,text}=await result;
  if(token!==request)return;
  if(!copied){
   try{await navigator.clipboard.writeText(text);copied=true}catch{}
  }
  if(token!==request)return;
  copyLine.removeAttribute('aria-busy');
  const label=(diagonal?'Диагонали ↗':'Горизонтали →')+' · '+text.length.toLocaleString('ru-RU')+' зн.';
  message.textContent=label+(copied?' · Скопировано':' · Скопируйте выделенную строку');
  manual.hidden=dismiss.hidden=copied;
  note.hidden=false;
  if(copied)hideTimer=setTimeout(hideNote,2600);
  else{manual.value=text;manual.focus({preventScroll:true});manual.select()}
 }
 // У каждой кнопки свой таймер. Для записи в буфер запускаем обработчик уже при первом клике.
 function bindLineOrder(button,run){
  if(!button)return;
  let pending=null;
  button.onclick=e=>{
   if(pending){pending(true);return}
   const diagonal=e.shiftKey||e.detail===2;
   if(diagonal||e.detail===0){run(Promise.resolve(diagonal));return}
   run(new Promise(resolve=>{
    const timer=setTimeout(()=>pending(false),420);
    pending=value=>{clearTimeout(timer);pending=null;resolve(value)};
   }));
  };
 }
 bindLineOrder(copyLine,copyOrder);
 bindLineOrder(host.querySelector('#sq-line-spiral'),async order=>{
  const diagonal=await order;
  if(document.querySelector('dialog[open]'))return;
  hideNote();
  const error=kvSpiral(continuousLine(diagonal),diagonal);
  if(error){
   message.textContent=error;manual.hidden=true;dismiss.hidden=note.hidden=false;
  }
 });
}
function syncTableRhomb(){
 if(!rhombButton)return;
 const direct=shapeButtons.find(b=>b.dataset.shape==='single');
 direct.title=tableRhomb?'Ромб в 3D · Вращайте мышью или пальцем':'3D · Центры битов таблицы, Z = 0';
 direct.setAttribute('aria-label',tableRhomb?'Ромб в 3D · Уровни по глубине':'3D из таблицы · одна пирамида, все уровни в плоскости XY');
 rhombButton.hidden=mode!=='grid';
 rhombButton.setAttribute('aria-pressed',String(tableRhomb&&!!zoom));
 rhombButton.setAttribute('aria-label',tableRhomb&&zoom?'Вернуть верхнюю пирамиду':'Достроить таблицу до ромба');
}
if(rhombButton)rhombButton.onclick=()=>{
 tableRhomb=!zoom||!tableRhomb;tableStrips=[];syncTableRhomb();
 if(shape==='single'&&!viewLocked){
  pan3.x=pan3.y=0;viewScale=lastFitScale=0;magnify=1;
 }
 centerField(pan2);zx=mid;zy=0;
 if(zoom===1)scheduleZoom();else setZoom(1);
 save();
};
const fixedButton=host.querySelector('#sq-fixed-frames');
let fixedFrames=true;
if(fixedButton)fixedButton.onclick=()=>{
 fixedFrames=!fixedFrames;
 fixedButton.setAttribute('aria-pressed',String(fixedFrames));
 scheduleZoom();save();
};
// Первый обход отличает ещё не посещённую пустоту от оставленного нуля.
// С шага 4 все четыре четверти уже посещены, дальше повторяем шаги 4…7.
const quarters=[
 {x:0,y:0,name:'внизу слева',arrow:'M12 8l4.5-4.5M12.5 3.5h4v4'},
 {x:1,y:-1,name:'вверху справа',arrow:'M14.5 12v5m-2.5-2.5 2.5 2.5 2.5-2.5'},
 {x:1,y:0,name:'внизу справа',arrow:'M8 8 3.5 3.5M7.5 3.5h-4v4'},
 {x:0,y:-1,name:'вверху слева',arrow:'M5.5 12v5m-2.5-2.5L5.5 17 8 14.5'}
];
const readFrame=(n,legacy)=>Number.isInteger(n)&&n>=0&&n<8?n:Number(legacy===true);
const nextFrame=n=>n===7?4:n+1;
let textRun=null,textCache=null;
let allFrames=false,frameStep=0,frameRange=4,solidBits=false,strobeTimer=0;
const walkButtons=Array.from(host.querySelectorAll('#controls-player [data-walk]'));
let walk='together',preferredRange=4;
const movePanel=host.querySelector('#sq-moves'),moveToggle=host.querySelector('#sq-move-numbers');
const movePick=host.querySelector('#sq-move-pick'),moveColors=['','#ffbd61','#60deff'];
const periodButton=host.querySelector('#sq-period'),periodResult=host.querySelector('#sq-period-result');
let checkedPeriod=null;
let moveNumbers=null,moveFocus=0,previousStep=null;
const traceMoves=()=>!!movePanel&&tableCross()&&cubeView()&&!abcActive()&&(moveNumbers??(allFrames&&rowLimit<=8));
const frameSlider=host.querySelector('#sq-frame-slider'),frameTicks=host.querySelector('#sq-frame-ticks');
const frameReset=host.querySelector('#sq-frame-reset');
const framePrev=host.querySelector('#sq-frame-prev'),frameNext=host.querySelector('#sq-frame-next');
const framePlay=host.querySelector('#sq-frame-play'),cycleButtons=host.querySelectorAll('#controls-player [data-cycle]');
// Четыре положения продолжают обход с накопленными нулями.
// Восемь шагов включают и начало с ещё не посещёнными четвертями.
const advanceFrame=(step=frameStep)=>frameRange===8?(step+1)%8:nextFrame(step);
const phaseOffset=()=>frameRange===4&&frameStep>=4?4:0;
// Чёрный фон и показ одних единиц у 4×4 не меняют координаты уровня.
const showOnesOnBlack=size=>allFrames||(!tableCross()&&size===4);
// В 0.103 уровень 4×4 с самого начала занимает четверть рамки
// и гасит совпадения. Другие уровни начинают движение только при пуске.
const movingLevel=size=>allFrames||legacy103()&&size===4;
const unitQuarters=()=>allFrames||legacy103()&&faceBits;
// Номер общего шага однозначно задаёт обе позиции даже при перемотке.
function boardStep(phase,step=frameStep){
 if(walk==='alternate')return Math.floor((step+2-phase)/2);
 if(walk==='first'&&phase===2||walk==='second'&&phase===1)return 0;
 return walk==='opposite'&&phase===2?-step:step;
}
const quarterAt=step=>(step%4+4)%4;
// Встречный идёт по циклу назад. Антиход всегда в диагонально
// противоположном углу той же рамки (1 ↔ 2 и 3 ↔ 4).
const boardCorner=(phase,step=frameStep)=>quarterAt(boardStep(phase,step))^(walk==='anti'&&phase===2?1:0);
const framePosition=(size,phase)=>movingLevel(size)?boardCorner(phase):0;
const framePair=size=>framePosition(size,1)+4*framePosition(size,2);
// В Кватроскопе I бит с первого показа занимает одну из четырёх четвертей.
// У Кватроскопа II осталась исходная целая единица до запуска кадров.
const bitSpan=size=>!tableCross()&&size===1&&!allFrames?1:size/2;
// В исходном Квадротроне центр 1×1 берётся из целой ячейки,
// а само ребро кубика в кресте всегда равно половине рамки.
const cubeEdge=size=>legacy103()?size/2:bitSpan(size);
const crossEdge=cubeEdge;
const unitFramesOn=()=>!classic&&!allFrames;
// В модели «Четверти» вначале есть только единица в нижней левой четверти.
// Нули следа появляются лишь в посещённых четвертях.
// Сначала собираем все назначения одного уровня, затем выводим результат.
function frameWriter(size,span,showZeros,draw){
 // Шаг 0 в I содержит только единицы. Значения исходной таблицы не стираем.
 if(tableCross()&&(!allFrames||frameStep===0&&walk!=='anti'))showZeros=false;
 const active=allFrames||movingLevel(size)&&frameStep>0;
 const plans=[null,...[1,2].map(phase=>{
  const position=framePosition(size,phase),step=boardStep(phase);
  const leaveZeros=showZeros&&(!tableCross()||step!==0);
  const trail=active&&leaveZeros?quarters.filter((q,i)=>{
   if(i===position)return false;
   if(walk==='anti')return Array.from({length:frameStep},(_,j)=>boardCorner(phase,j)).includes(i);
   return ((legacy103()||size>1)&&i===2)||quarterAt(step<0?-i:i)<Math.abs(step);
  }):[];
  return {to:quarters[position],trail,leaveZeros};
 })];
 // У размера 1 рамки не перекрываются. Координаты остальных кратны ½.
 const destinations=active&&size>1?new Map():null;
 function put(x,y,phase,bit,move){
  if(!destinations){draw(x,y,phase,bit,move);return}
  const key=2*y*4096+2*x,cell=destinations.get(key);
  if(!cell)destinations.set(key,{x,y,phase,bit,move});
  else if(bit){
   if(cell.move)cell.hit=cell.move;
   cell.bit^=1;cell.phase=phase;cell.move=move;
  }
 }
 return {
  add(x,y,phase,bit,move){
   if(bit===null)return;
   if(!bit){if(plans[phase].leaveZeros)put(x,y,phase,0);return}
   const {to,trail}=plans[phase];
   for(const q of trail)put(x+q.x*span,y+q.y*span,phase,0);
   put(x+to.x*span,y+to.y*span,phase,1,move);
  },
  finish(){
   if(destinations)for(const {x,y,phase,bit,move,hit} of destinations.values()){
    if(bit||showZeros)draw(x,y,phase,bit,move,hit);
   }
  }
 };
}
// У примеров с фазами исходное построение уже разбито на четверти.
// Восстановленный по F5 текущий шаг не меняет исходное состояние примера.
const initialFrameMode=kvCatalog.initial?.build.modelContent.allFrames===true;
function setFrameMode(on){
 if(allFrames===on)return;
 if(on&&mode!=='grid'&&cubeView()){
  if(!classic)keepViewScale();
  else if(!tableCross()&&!viewLocked&&!spin&&magnify===1)viewScale=0;
 }
 allFrames=on;
 // Число кубов на оси достроенной пирамиды зависит от режима XOR.
 branches=branches.map(layer=>branchLayer(layer.spec));
 if(selectedFace)clearFace();
 volumeData=null;assembly=null;
}
function stopStrobe(){
 if(textRun){endTextRun();cycleInfo.textContent='Проверка остановлена'}
 if(strobeTimer&&mode!=='grid')scheduleSpace();
 clearInterval(strobeTimer);strobeTimer=0;
}
function syncStrobe(){
 strobe.disabled=abcActive()||topFrame()<0;
 if(strobe.disabled)stopStrobe();
 solidButton.setAttribute('aria-pressed',String(solidBits));
 framePlay.setAttribute('aria-pressed',String(!!strobeTimer));
 framePlay.setAttribute('aria-label',strobeTimer?'Пауза кадров':'Пуск кадров · Все включённые уровни, два кадра в секунду');
 for(const control of [framePlay,framePrev,frameNext,frameSlider])control.disabled=strobe.disabled;
 frameReset.disabled=!strobeTimer&&frameStep===0&&allFrames===initialFrameMode;
 const a=framePosition(1,1),b=framePosition(1,2);
 if(movePanel){
  movePanel.hidden=!tableCross()||abcActive();
  if(classic)host.querySelector('#sq-anti').hidden=movePanel.hidden;
  movePanel.toggleAttribute('data-flat',mode==='grid'||!cubeView()||mode==='diamond');
  if(fixedButton){
   fixedButton.hidden=mode!=='grid'||!zoom||!solidBits||marksOnly;
   fixedButton.setAttribute('aria-pressed',String(fixedFrames));
  }
  periodButton.disabled=strobe.disabled||marksOnly;
  if(checkedPeriod&&checkedPeriod!==periodKey()){
   checkedPeriod=null;periodResult.textContent='Период';periodResult.title='Период таблицы';
  }
  moveToggle.setAttribute('aria-pressed',String(traceMoves()));
  if(document.activeElement!==movePick)movePick.value=moveFocus||'';
  for(const el of movePanel.querySelectorAll('[data-board]')){
   const phase=Number(el.dataset.board),pos=phase===1?a:b;
   el.querySelector('span').textContent=phase===1?'Неч':'Чёт';
   el.title=(phase===1?'Нечётная':'Чётная')+' шахматка · Четверть '+(pos+1);
   for(const cell of el.querySelectorAll('i'))cell.toggleAttribute('data-on',Number(cell.textContent)===pos+1);
  }
 }
 const q=quarters[walk==='second'||walk==='alternate'&&frameStep%2?b:a];
 const number=frameStep-phaseOffset()+1;
 const description='Кадр '+number+' из '+frameRange+' · Шахматка 1 '+quarters[a].name+' · Шахматка 2 '+quarters[b].name;
 for(const button of walkButtons)button.setAttribute('aria-pressed',String(walk===button.dataset.walk));
 if(frameTicks.childElementCount!==frameRange){
  frameSlider.max=frameRange;
  frameSlider.parentElement.style.setProperty('--steps',frameRange);
  frameTicks.replaceChildren();
  for(let k=1;k<=frameRange;k++){
   const tick=document.createElement('span');
   tick.textContent=k;frameTicks.append(tick);
  }
 }
 for(const button of cycleButtons){
  const range=Number(button.dataset.cycle);
  button.setAttribute('aria-pressed',String(range===frameRange));
  button.disabled=walk==='alternate'&&range===4;
  if(range===8)button.setAttribute('aria-label',walk==='alternate'?'Восемь шагов по очереди':'Восемь шагов · первый и повторный проходы');
 }
 frameSlider.value=number;
 frameSlider.setAttribute('aria-valuetext',description);
 for(const tick of frameTicks.children)tick.toggleAttribute('data-current',Number(tick.textContent)===number);
 strobe.querySelector('.sq-one').setAttribute('transform','translate('+9*q.x+' '+9*q.y+')');
 strobe.querySelector('.sq-next').setAttribute('d',q.arrow);
 strobe.setAttribute('aria-pressed',String(a!==0||b!==0));
 strobe.setAttribute('aria-label','Кадропускатор · '+description+' · Перейти на один кадр');
}
function displayFrame(first=false){
 syncStrobe();
 if(first||mode==='grid'&&!zoom)renderFrames(true);
 else if(mode==='grid'){scheduleZoomFrame();scheduleFive()}
 else scheduleSpace();
}
function seekFrame(step,drag=false){
 stopStrobe();
 const first=!allFrames;
 previousStep=frameStep;
 setFrameMode(true);frameStep=step;displayFrame(first);save(drag);
}
// Перемотка на отметку 1 остаётся в кадропуске. Сброс возвращает
// начальное состояние. В I на нулевом шаге остаются только единицы.
frameReset.onclick=()=>{
 stopStrobe();
 previousStep=null;
 frameStep=0;
 setFrameMode(initialFrameMode);
 displayFrame(true);
 save();
};
strobe.onclick=frameNext.onclick=()=>seekFrame(advanceFrame());
framePrev.onclick=()=>seekFrame(phaseOffset()+(frameStep+frameRange-1)%frameRange);
frameSlider.onpointerdown=()=>{
 if(strobeTimer){stopStrobe();syncStrobe();save()}
};
frameSlider.oninput=()=>seekFrame(phaseOffset()+Number(frameSlider.value)-1,true);
for(const button of cycleButtons)button.onclick=()=>{
 preferredRange=frameRange=Number(button.dataset.cycle);syncStrobe();save();
};
for(const button of walkButtons)button.onclick=()=>{
 if(walk===button.dataset.walk)return;
 cancelTextRun();
 walk=button.dataset.walk;
 previousStep=null;
 if(walk==='anti')setFrameMode(true);
 frameRange=walk==='alternate'?8:preferredRange;
 frameStep=0;
 displayFrame(true);save();
};
if(movePanel){
 moveToggle.onclick=()=>{moveNumbers=!traceMoves();syncStrobe();scheduleSpace();save()};
 movePick.oninput=()=>{
  if(!movePick.validity.valid)return;
  moveFocus=movePick.valueAsNumber||0;moveNumbers=true;syncStrobe();scheduleSpace();save();
 };
 movePick.onkeydown=e=>{e.stopPropagation();if(e.key==='Enter')movePick.blur()};
 movePick.onblur=()=>{movePick.value=moveFocus||''};
}
solidButton.onclick=()=>{
 solidBits=!solidBits;
 if(solidBits)marksOnly=false;
 if(selectedFace)clearFace();
 syncFrames();renderFrames(true);save();
};
framePlay.onclick=()=>{
 if(strobeTimer){
  stopStrobe();syncStrobe();save();return;
 }
 if(!allFrames){setFrameMode(true);renderFrames(true);save()}
 // Смена кадров не заполняет историю отмены и не перестраивает скрытую таблицу.
 strobeTimer=setInterval(()=>{
  if(document.hidden||analysisOpen()||nesting.open||comparison?.open||!overview.hidden||!result.hidden)return;
  if(textRun&&textRun.last!==frameStep)return;
  previousStep=frameStep;frameStep=advanceFrame();displayFrame();
 },500);
 syncStrobe();
};
// В координатах поля положительный Y направлен вниз. Нормали задают
// координатные и диагональные плоскости, сохраняющие кубическую решётку.
const planes={
 XZ:[0,1,0],YZ:[1,0,0],XY:[0,0,1],
 'X=Z':[1,0,-1],'X=−Z':[1,0,1],'X=Y':[1,-1,0],
 'X=−Y':[1,1,0],'Y=Z':[0,1,-1],'Y=−Z':[0,1,1]
};
const buildTools=host.querySelector('#sq-build-tools'),growButton=host.querySelector('#sq-grow');
const reflectButton=host.querySelector('#sq-reflect'),mirrorConfig=host.querySelector('#sq-mirror-config');
const mirrorEditor=host.querySelector('#sq-m-color'),mirrorHex=host.querySelector('#sq-m-hex');
const growTintButton=host.querySelector('#sq-grow-tint');
const growColors=host.querySelector('#sq-grow-colors');
const defaultTints=['#FFAA62','#DA91FF','#FF8195'];
let growDown=false,growSingle=false,reflect=false,planeName='XZ',planeEdge=1,mirrorBits=3,mirrorBoards=3;
let mirrorMasks=null,buildTints=defaultTints.slice(),editingTint=0,assembly=null;
// Сечение относится к виду. Точка отсчёта и шаг сохранены в координатах поля.
const cutBar=host.querySelector('#sq-cut-bar'),cutPlanes=host.querySelector('#sq-cut-planes');
const buildToggle=host.querySelector('#sq-build-toggle');
const sectionToggle=host.querySelector('#sq-section-toggle');
const cutButton=cutBar.querySelector('#sq-cut'),byFace=cutBar.querySelector('#sq-cut-face');
const cutStep=cutBar.querySelector('#sq-cut-step'),cutFlip=cutBar.querySelector('#sq-cut-flip');
const spinButton=host.querySelector('#sq-spin'),spinSpeed=host.querySelector('#sq-spin-speed');
const speedScale=host.querySelector('#sq-speed-scale');
const speedArrows=host.querySelectorAll('[data-speed-delta]');
// При переходе через ноль сохраняем выбранную единицу измерения.
let perFrame=false;
const stepModeButton=host.querySelector('#sq-symmetry-steps'),stepCount=host.querySelector('#sq-symmetry-count');
let steppedSpin=false,subdivisions=12;
let speedDrag=null,suppressSpeedClick=false;
const spinUnit=host.querySelector('#sq-spin-unit'),spinStep=host.querySelector('#sq-spin-step');
const waves=[...host.querySelectorAll('[data-wave]')];
const turnButton=host.querySelector('#sq-diamond-turn');
let turnDegrees=90,turnDrag=null;
let spin=null,turnCycle=null,degreesPerSecond=30,frameSteps=0,period=360,periodCache=null;
// Команда пользователя сохраняется, даже если камера временно занята другим жестом.
let spinWanted=false,lastSpeed=30;
const facePlanes=['YZ','XZ','XY'];
const cutIncrement=1/2; // Шаг свободного члена уравнения плоскости в клетках по оси.
let cutOn=false,cutName='XZ',cutBase=0,cutShift=0,cutSide=1,fromFace=false;
let section=null;
function syncCut(){
 const n=planes[cutName];
 section=cutOn?{n:n.map(v=>cutSide*v),limit:cutSide*(cutBase+cutShift),
  span:n.reduce((s,v)=>s+Math.abs(v),0)}:null;
 cutButton.setAttribute('aria-pressed',String(cutOn));
 sectionToggle.toggleAttribute('data-cut-on',cutOn);
 sectionToggle.setAttribute('aria-description',cutOn?'Сечение включено':'Сечение выключено');
 syncSpin();
 byFace.setAttribute('aria-pressed',String(cutOn&&fromFace));
 cutFlip.setAttribute('aria-pressed',String(cutOn&&cutSide<0));
 cutStep.textContent=(cutShift>0?'+':'')+cutShift;
 const distance=Number((cutBase+cutShift).toFixed(3));
 cutPlanes.firstElementChild.textContent=(cutSide>0?'≤ ':'≥ ')+distance;
 cutPlanes.firstElementChild.title='Координата среза по сетке · один шаг равен ½ клетки по оси';
 cutStep.setAttribute('aria-label','Смещение '+cutShift+' · сбросить до 0 · отсчёт '+(fromFace?'от грани':'от центра'));
 for(const b of cutPlanes.querySelectorAll('button'))b.setAttribute('aria-pressed',String(b.dataset.cutPlane===cutName));
}
function changeCut(on=true){
 pauseSpin();
 cutOn=on;clearFace();syncCut();scheduleSpace();save();
}
cutButton.onclick=()=>changeCut(!cutOn);
for(const name of Object.keys(planes)){
 const button=addTool(cutPlanes,name,'Сечение через центр · '+name,()=>{
  cutName=name;cutBase=cutShift=0;fromFace=false;changeCut();
 });
 button.dataset.cutPlane=name;
}
function flipSection(){cutSide*=-1;changeCut()}
cutFlip.onclick=flipSection;
cutStep.onclick=()=>{cutShift=0;changeCut()};
cutBar.querySelector('#sq-cut-less').onclick=()=>{cutShift-=cutIncrement;changeCut()};
cutBar.querySelector('#sq-cut-more').onclick=()=>{cutShift+=cutIncrement;changeCut()};
byFace.onclick=()=>{
 if(!selectedFace||selectedFace.axis===3)return;
 const {axis,sign,layer,d}=selectedFace;
 cutName=facePlanes[axis];cutBase=[d.x,d.y,d.z][axis]+sign*cubeEdge(layer.size)/2;
 cutShift=0;cutSide=sign;fromFace=true;changeCut();
};
// В таблице нулевой уровень привязан к сетке 1×1 независимо от видимости цифр.
// Исходные маски остаются на месте и для режима «Только центры».
let markMask=0,marksOnly=false,mirrorMarks=0;
const markButtons=[];
function addMarksButton(row,p,mirror=false){
 const label=mirror?'Центры в отражении · шахматка '+p:p?'Центры · шахматка '+p:'Центры обеих шахматок · Shift для режима «Только центры»';
 const b=addTool(row,mirror||!p?'0':'',label,e=>{
  if(mirror){if(marksOnly){marksOnly=false;mirrorMarks=3;applyFrames()}mirrorMarks^=p;changeConstruction();return}
  if(p){
   if(marksOnly){markMask=3;marksOnly=false}
   markMask^=p;
  }else if(e.shiftKey)marksOnly=!marksOnly;
  else{
   markMask=marksOnly||markMask===3?0:3;
   marksOnly=false;
  }
  applyFrames();
 });
 b.dataset.centers=String(p);
 markButtons.push({b,p,mirror});
}
function syncMarks(){
 for(const {b,p,mirror} of markButtons){
  const mask=mirror?mirrorBoards:layerMask;
  b.disabled=!!p&&!(mask&p);
  b.setAttribute('aria-pressed',p?String(!!(marksOnly||(mirror?mirrorMarks:markMask)&p)):jointState(marksOnly?3:markMask));
 }
}
function hasMark(phase,mirror=false){return marksOnly||!!((mirror?mirrorMarks:markMask)&phase)}
const tableMarkMask=()=>layerMask&(marksOnly?3:markMask)&phasesFor(1);
const markRadius=(edge,hit=false)=>Math.min(7,Math.max(hit?2:.65,edge*.23));
function drawMark(c,x,y,edge,color,bg,hit=false){
 const r=markRadius(edge,hit);
 c.globalAlpha=1;
 if(r<1.2){c.fillStyle=color;c.fillRect(Math.round(x),Math.round(y),1,1);return}
 c.beginPath();
 c.moveTo(x-r,y-r);c.lineTo(x+r,y+r);
 c.moveTo(x-r,y+r);c.lineTo(x+r,y-r);
 if(!marksOnly||hit){c.lineWidth=hit?5:3;c.strokeStyle=bg;c.stroke()}
 c.lineWidth=hit?3:r>3?1.6:1;c.strokeStyle=color;c.stroke();
}
// Поворот вокруг луча сохраняется. У вертикального луча азимут не определён,
// поэтому оставляем текущий, чтобы при совмещении не разворачивался весь вид.
let pendingSnap=null;
function snapDirection(x,y,z){
 const name='Совмещение центров';
 let view;
 if(x||z)view=makeDirection('space',name,x,y,z);
 else{
  const ca=Math.cos(yaw),sa=Math.sin(yaw),se=-Math.sign(y);
  view={kind:'space',name,x,y,z,a:yaw,e:se*Math.PI/2,ca,sa,ce:0,se,
   basis:[[ca,sa*se,0],[0,0,-se],[-sa,ca*se,0]],
   u:(i,j,k)=>ca*i-sa*k,v:(i,j,k)=>se*(sa*i+ca*k),depth:(i,j,k)=>-se*j};
 }
 if(roll){
  const cos=Math.cos(roll),sin=Math.sin(roll),{u,v}=view;
  view.basis=view.basis.map(([a,b,d])=>[a*cos-b*sin,a*sin+b*cos,d]);
  view.u=(i,j,k)=>u(i,j,k)*cos-v(i,j,k)*sin;
  view.v=(i,j,k)=>u(i,j,k)*sin+v(i,j,k)*cos;
 }
 view.line=[x,y,z];
 spinBasis=null;exactView=view;yaw=view.a;pitch=view.e;
}
// Одинаковый набор видимых центров для отрисовки и для поиска пары.
function eachCenter(list,axes,scale,ox,oy,w,h,view,visit){
 const [X,Y,Z]=axes;
 for(const layer of list){
  const cubes=layer.z===undefined;
  for(const d of cubes?layer.cubes:layer.dots){
   if(d.bit===null||!hasMark(d.phase,layer.mirrored)||!shownPoint(d))continue;
   if(cubes&&section&&sectionDepth(d,layer.size)<-1e-9)continue;
   const z=cubes?d.z:layer.z;
   const u=view?view.u(d.x,d.y,z):d.x*X[0]+d.y*Y[0]+z*Z[0];
   const v=view?view.v(d.x,d.y,z):d.x*X[1]+d.y*Y[1]+z*Z[1];
   const x=ox+scale*u,y=oy+scale*v;
   if(x< -8||x>w+8||y< -8||y>h+8)continue;
   visit(d,layer,z,x,y,u,v);
  }
 }
}
function snapCenters(list,axes,scale,ox,oy,w,h){
 const gesture=pendingSnap;
 pendingSnap=null;
 if(!gesture||mode!=='space'||exactView||!(marksOnly||markMask||mirrorMarks))return false;
 const line=centerLine(gesture,list,axes,scale,ox,oy,w,h);
 if(line){
  snapDirection(...line);
  axes=projectedAxes();
 }
 // Доворот в плоскости экрана сохраняет уже совмещённые центры.
 const delta=strokeTurn(gesture,list,axes,scale,ox,oy,w,h);
 if(delta){
  roll+=delta;
  if(line)snapDirection(...line);
 }
 if(!line&&!delta)return false;
 if(!orbit)save();
 return true;
}
function centerLine(gesture,list,axes,scale,ox,oy,w,h){
 const radius=gesture.snapRadius,cols=Math.ceil((w+16)/radius)+3;
 const bins=new Map(),[X,Y,Z]=axes;
 const hold=gesture.snapLine;
 if(hold){
  // Выход из захвата чуть дальше входа. Угол всегда считаем от начала жеста.
  const gap=Math.hypot(projectPart(hold,axes,0),projectPart(hold,axes,1));
  if(gap*scale<=radius*1.5&&gap<=.039*projectPart(hold,axes,2))return hold;
  gesture.snapLine=null;
 }
 let best=null,score=Infinity;
 // Ищем только в соседних квадратах экрана. Глубина отличает две точки
 // на одном луче от двух меток в одной и той же точке пространства.
 eachCenter(list,axes,scale,ox,oy,w,h,null,(d,layer,z,x,y)=>{
  const i=Math.floor((x+8)/radius),j=Math.floor((y+8)/radius),key=j*cols+i;
  const depth=d.x*X[2]+d.y*Y[2]+z*Z[2];
  for(let row=key-cols;row<=key+cols;row+=cols)for(let k=row-1;k<=row+1;k++){
   const bin=bins.get(k);
   if(!bin)continue;
   for(const p of bin){
    const dist=(x-p.x)**2+(y-p.y)**2,dz=depth-p.depth;
    if(!dz||dist>radius*radius)continue;
    const angle=dist/(scale*scale*dz*dz);
    if(angle>.026**2)continue;
    const rank=angle+dist/(radius*radius)*.0001;
    if(rank>=score)continue;
    const sign=Math.sign(dz);
    best=[sign*(d.x-p.d.x),sign*(d.y-p.d.y),sign*(z-p.z)];
    score=rank;
   }
  }
  const point={d,z,x,y,depth},bin=bins.get(key);
  if(!bin)bins.set(key,[point]);
  else if(bin.length<8)bin.push(point);
  else{
   // В плотной проекции сохраняем крайние глубины без квадратичного перебора.
   if(depth<bin[0].depth)bin[0]=point;
   if(depth>bin[1].depth)bin[1]=point;
  }
 });
 gesture.snapLine=best;
 return best;
}
// Продолжения штрихов × задают прямые x−y=const и x+y=const.
// Порог нужен только для выбора прямой. Угол вычисляем из самого
// вектора между центрами, без округления координат и смещения меток.
function strokeTurn(gesture,list,axes,scale,ox,oy,w,h){
 const radius=gesture.snapRadius;
 const visibleCross=layer=>markRadius(scale*cubeEdge(layer.size))>=1.2;
 if(!list.some(visibleCross))return 0;
 const held=gesture.stroke;
 if(held){
  const x=scale*projectPart(held.vector,axes,0),y=scale*projectPart(held.vector,axes,1);
  const along=(x+held.slope*y)*Math.SQRT1_2,across=(held.slope*x-y)*Math.SQRT1_2;
  const left=ox+scale*projectPart(held.start,axes,0),top=oy+scale*projectPart(held.start,axes,1);
  const visible=(u,v)=>u>=-8&&u<=w+8&&v>=-8&&v<=h+8;
  if(visible(left,top)&&visible(left+x,top+y)&&along>=radius&&
     Math.abs(across)<=Math.min(1.5*radius,.06*along))return Math.atan2(across,along);
  gesture.stroke=null;
 }
 const stripes=[new Map(),new Map()],candidates=new Map();
 let best=null;
 eachCenter(list,axes,scale,ox,oy,w,h,null,(d,layer,z,x,y)=>{
  // На малом масштабе вместо × уже рисуется точка.
  if(!visibleCross(layer))return;
  const point={d,z,x,y};
  for(let i=0;i<2;i++){
   const slope=i?1:-1,bins=stripes[i];
   const key=Math.floor((x-slope*y)*Math.SQRT1_2/radius);
   let nearest=null,distance=Infinity;
   for(let k=key-1;k<=key+1;k++){
    const bin=bins.get(k);
    if(!bin)continue;
    for(const p of bin){
     const dx=x-p.x,dy=y-p.y;
     const along=Math.abs(dx+slope*dy)*Math.SQRT1_2;
     const across=Math.abs(slope*dx-dy)*Math.SQRT1_2;
     if(along<radius||along>=distance||across>Math.min(radius,.04*along))continue;
     nearest=p;distance=along;
    }
   }
   if(nearest){
    // В ряду повторяется один и тот же пространственный шаг. Пропуски
    // между крестиками меняют длину шага, но сохраняют направление.
    const p=nearest,sign=Math.sign(x-p.x);
    const vector=[sign*(d.x-p.d.x),sign*(d.y-p.d.y),sign*(z-p.z)];
    const length=Math.max(...vector.map(Math.abs));
    const id=slope+'/'+vector.map(v=>v/length).join('/');
    let candidate=candidates.get(id);
    if(!candidate){
     const u=projectPart(vector,axes,0),v=projectPart(vector,axes,1);
     const delta=Math.atan2(slope*u-v,u+slope*v);
     const start=sign>0?[p.d.x,p.d.y,p.z]:[d.x,d.y,z];
     candidate={start,vector,slope,delta,score:0};
     candidates.set(id,candidate);
    }
    // Предпочитаем цепочку соседей случайной далёкой паре.
    candidate.score+=1/(1+Math.abs(candidate.delta)/.04+distance/(8*radius));
    if(!best||candidate.score>best.score)best=candidate;
   }
   const bin=bins.get(key);
   if(!bin)bins.set(key,[point]);
   else{
    // Ограничиваем перебор в плотных рядах независимо от длины диагонали.
    if(bin.length===8)bin.shift();
    bin.push(point);
   }
  }
 });
 gesture.stroke=best;
 return best?.delta??0;
}
function markCenters(c,list,axes,scale,ox,oy,w,h,palette,bg,view,measure){
 if(!marksOnly&&!markMask&&!mirrorMarks)return;
 const groups=new Map(),hits=[];
 c.save();c.setLineDash([]);
 eachCenter(list,axes,scale,ox,oy,w,h,view,(d,layer,z,x,y,u,v)=>{
  // Сравниваем координаты проекции до округления до экранных пикселей.
  const key=u+'/'+v,prior=groups.get(key),edge=scale*cubeEdge(layer.size);
  if(measure){
   const r=markRadius(edge);
   measure.shape(0,0,0,[[x-r,y-r],[x+r,y+r]]);
   measure.shape(0,0,0,[[x-r,y+r],[x+r,y-r]]);
  }
  if(prior!==undefined){
   if(typeof prior==='number'){
    const hit={x,y,edge:Math.max(edge,prior)};
    groups.set(key,hit);hits.push(hit);
   }else prior.edge=Math.max(prior.edge,edge);
   return;
  }
  groups.set(key,edge);
  const color=layer.z===undefined?d.tint??constructionTint(layer.mirrored,d.lower,d.phase,d.branch)??kvPalette.get(layer.size,d.phase)?.frame:undefined;
  drawMark(c,x,y,edge,color??palette[d.phase],bg);
 });
 for(const hit of hits)drawMark(c,hit.x,hit.y,hit.edge,'#ffdf00',bg,true);
 c.restore();
}
function restoreTools(m){
 stopStrobe();
 tableHidden=levelMasks(m.tableHidden);tableHighlight=null;
 allFrames=m.allFrames===true;
 walk=walkButtons.some(b=>b.dataset.walk===m.walk)?m.walk:'together';
 moveNumbers=typeof m.moveNumbers==='boolean'?m.moveNumbers:null;
 previousStep=null;
 moveFocus=Number.isSafeInteger(m.moveFocus)&&m.moveFocus>0?m.moveFocus:0;
 preferredRange=(m.preferredRange??m.frameRange)===8?8:4;
 frameRange=walk==='alternate'?8:preferredRange;
 frameStep=readFrame(m.frameStep,m.antiFrame??m.antiFour);
 solidBits=m.solidBits===true;
 fixedFrames=m.fixedFrames!==false;
 tableRhomb=classic&&(m.tableRhomb??kvCatalog.initial?.build.modelContent.tableRhomb)===true;
 faceBits=m.faceBits===true;
 restoreBranches(m);
 const savedParts=Array.isArray(m.placements)?m.placements:[];
 placements=Array.from({length:4+branches.length},(_,id)=>[0,1,2,3].map(k=>{
  const value=savedParts[4*id+k];
  return k===3?Number(value===1):Number.isSafeInteger(value)&&Math.abs(value)<=2000000?value:0;
 }));
 markMask=validMask(m.markMask,0);marksOnly=m.marksOnly===true;mirrorMarks=validMask(m.mirrorMarks,0);
 cutName=typeof m.cutName==='string'&&Object.hasOwn(planes,m.cutName)?m.cutName:'XZ';
 cutBase=Number.isFinite(m.cutBase)?m.cutBase:0;
 cutShift=Number.isFinite(m.cutShift)&&Number.isSafeInteger(m.cutShift/cutIncrement)?m.cutShift:0;
 cutSide=m.cutSide===-1?-1:1;fromFace=m.fromFace===true;cutOn=m.cutOn===true;
 degreesPerSecond=Number.isInteger(m.degreesPerSecond)&&Math.abs(m.degreesPerSecond)<=43200?m.degreesPerSecond:30;
 if(degreesPerSecond)lastSpeed=degreesPerSecond;
 frameSteps=[-2,-1,1,2].includes(m.frameSteps)?m.frameSteps:0;
 perFrame=!!frameSteps||(m.perFrame===true&&degreesPerSecond===0);
 steppedSpin=!perFrame&&m.steppedSpin===true;
 subdivisions=Number.isInteger(m.subdivisions)&&m.subdivisions>=1&&m.subdivisions<=360?m.subdivisions:12;
 stepCount.value=subdivisions;
 setTurnDegrees(Number.isInteger(m.turnDegrees)?m.turnDegrees:90);
 period=360;periodCache=null;syncSpeed();syncCut();
 growDown=m.growDown===true;reflect=m.reflect===true;
 planeName=typeof m.planeName==='string'&&Object.hasOwn(planes,m.planeName)?m.planeName:'XZ';
 planeEdge=[-1,0,1].includes(m.planeEdge)?m.planeEdge:1;
 mirrorBoards=validMask(m.mirrorBoards,3);mirrorBits=validMask(m.mirrorBits,3);
 mirrorMasks=Array.isArray(m.mirrorMasks)?levelMasks(m.mirrorMasks):null;
 buildTints=defaultTints.map((value,i)=>{
  const saved=i===2?m.growColor:m['mirrorColor'+i];
  return validTint(saved)?saved:value;
 });
 // Раньше стандартный розовый записывался даже без выбора цвета.
 growSingle=typeof m.growSingle==='boolean'?m.growSingle:buildTints[2].toUpperCase()!==defaultTints[2];
 assembly=null;
}
function toolState(){
 return {allFrames,frameStep,frameRange,preferredRange,walk,solidBits,faceBits,atlasSize:kvCatalog.start?.build.modelContent.atlasSize,placements:placements.flat(),branches:branches.flatMap(b=>b.spec),branchLength,markMask,marksOnly,mirrorMarks,cutOn,cutName,cutBase,cutShift,cutSide,fromFace,degreesPerSecond,frameSteps,perFrame,steppedSpin,subdivisions,turnDegrees,growDown,reflect,planeName,planeEdge,mirrorBits,mirrorBoards,mirrorMasks:mirrorMasks?.slice(),
  moveNumbers,moveFocus,tableRhomb,fixedFrames:fixedFrames?undefined:false,tableHidden:tableHidden.some(Boolean)?tableHidden.slice():undefined,
  mirrorColor0:buildTints[0],mirrorColor1:buildTints[1],growColor:buildTints[2],growSingle};
}
function copyLevels(){
 mirrorMasks=[...frameMasks];
 mirrorBoards=layerMask;mirrorMarks=markMask;
}
function syncGrowColor(){
 const swatch=growSingle?buildTints[2]:'linear-gradient(135deg,'+
  [1,2].flatMap(size=>[1,2].map(phase=>(kvPalette.get(size,phase)??kvPalette.original(size,phase)).one)).join(',')+')';
 growTintButton.style.setProperty('--grow-tint',swatch);
 growTintButton.setAttribute('aria-label',growSingle?'Достройка ромба · Один цвет':'Достройка ромба · Как сверху');
 growColors.hidden=editingTint!==3;
 for(const b of growColors.children)b.setAttribute('aria-pressed',String((b.value==='single')===growSingle));
}
function syncTools(){
 syncMarks();syncFaceBits();
 fillPanel.toggleAttribute('data-no-fill',mode!=='grid'||solidBits||marksOnly);
 buildTools.hidden=mode==='grid'||!crossShape(shape);
 if(buildToggle.hidden!==buildTools.hidden)buildToggle.hidden=buildTools.hidden;
 const hideSection=mode==='grid'||!cubeView();
 if(sectionToggle.hidden!==hideSection)sectionToggle.hidden=hideSection;
 growButton.parentElement.hidden=buildTools.hidden;
 partsToggle.hidden=buildTools.hidden;
 partsPanel.hidden=buildTools.hidden||!partsOpen;
 growButton.setAttribute('aria-pressed',String(growDown));
 reflectButton.setAttribute('aria-pressed',String(reflect));
 mirrorConfig.hidden=!reflect;
 syncGrowColor();
 growTintButton.setAttribute('aria-expanded',String(editingTint===3));
 mirrorEditor.hidden=buildTools.hidden||!editingTint||(editingTint!==3&&!reflect);
 if(!reflect)return;
 if(!mirrorMasks){copyLevels();syncMarks()}
 const layout=frameLayout();
 for(const b of mirrorConfig.querySelectorAll('[data-plane]'))b.setAttribute('aria-pressed',String(planeName===b.dataset.plane));
 for(const b of mirrorConfig.querySelectorAll('[data-edge]'))b.setAttribute('aria-pressed',String(planeEdge===Number(b.dataset.edge)));
 for(const b of mirrorConfig.querySelectorAll('[data-mbit]'))b.setAttribute('aria-pressed',String(!!(mirrorBits&(1<<Number(b.dataset.mbit)))));
 for(const row of mirrorConfig.querySelectorAll('[data-mrow]')){
  const p=Number(row.dataset.mrow),active=!!(mirrorBoards&p);
  row.style.setProperty('--c',buildTints[p-1]);
  row.children[0].setAttribute('aria-pressed',String(active));
  row.children[1].setAttribute('aria-expanded',String(editingTint===p));
  sizes.forEach((size,i)=>{
   const b=row.children[i+3];
   b.disabled=!active||!(phasesFor(size,layout)&p);
   b.setAttribute('aria-pressed',String(!!(mirrorMasks[i]&p)));
  });
 }
}
function changeConstruction(){
 assembly=null;syncTools();scheduleSpace();paintLevel();save();
}
function addTool(parent,text,title,run){
 const b=document.createElement('button');
 b.className='btn';b.type='button';b.textContent=text;
 b.setAttribute('aria-label',title);b.onclick=run;parent.append(b);return b;
}
function toggleTint(p){
 editingTint=editingTint===p?0:p;
 syncTools();
 if(!editingTint)return;
 if(p===3)rowTrack.after(mirrorEditor);
 else host.querySelector('#controls-build').append(mirrorEditor);
 host.querySelector('#sq-tint-label').textContent=p===3?'Цвет достройки вниз':'Цвет отражения · '+p;
 showTint(buildTints[p-1]);
 mirrorEditor.scrollIntoView({block:'nearest',inline:'nearest'});
}
growTintButton.onclick=()=>toggleTint(3);
for(const b of growColors.children)b.onclick=()=>{
 growSingle=b.value==='single';syncTools();scheduleSpace();save();
};
growButton.onclick=()=>{growDown=!growDown;changeConstruction()};
reflectButton.onclick=()=>{
 reflect=!reflect;editingTint=0;
 if(reflect&&!mirrorMasks)copyLevels();
 changeConstruction();
};
for(const name of Object.keys(planes)){
 const b=addTool(host.querySelector('#sq-plane'),name,'Плоскость '+name,()=>{
  planeName=name;changeConstruction();
 });
 b.dataset.plane=name;
}
for(const b of mirrorConfig.querySelectorAll('[data-edge]'))b.onclick=()=>{
 planeEdge=Number(b.dataset.edge);changeConstruction();
};
for(const b of mirrorConfig.querySelectorAll('[data-mbit]'))b.onclick=()=>{
 mirrorBits^=1<<Number(b.dataset.mbit);changeConstruction();
};
host.querySelector('#sq-m-copy').onclick=()=>{copyLevels();changeConstruction()};
host.querySelector('#sq-m-all').onclick=()=>{mirrorMasks=sizes.map(()=>3);mirrorBoards=3;mirrorMarks=3;changeConstruction()};
host.querySelector('#sq-m-none').onclick=()=>{mirrorMasks=sizes.map(()=>0);mirrorMarks=0;changeConstruction()};
for(const row of mirrorConfig.querySelectorAll('[data-mrow]')){
 const p=Number(row.dataset.mrow);
 addTool(row,String(p),'Шахматка '+p+' в отражении',()=>{mirrorBoards^=p;changeConstruction()});
 const swatch=addTool(row,'','Цвет отражения шахматки '+p,()=>toggleTint(p));
 swatch.classList.add('sq-swatch');
 addMarksButton(row,p,true);
 sizes.forEach((size,i)=>addTool(row,String(size),'Отражение · шахматка '+p+' · '+size+'×'+size,()=>{
  mirrorMasks[i]^=p;changeConstruction();
 }));
}
const validTint=v=>typeof v==='string'&&/^#[a-f0-9]{6}$/i.test(v);
const tintRanges=[],tintNumbers=[];
function showTint(v){
 mirrorHex.value=v;mirrorHex.removeAttribute('aria-invalid');
 tintRanges.forEach((input,i)=>{input.value=tintNumbers[i].value=parseInt(v.slice(2*i+1,2*i+3),16)});
}
function commitTint(v){
 if(!editingTint||!validTint(v))return;
 if(editingTint===3)growSingle=true;
 buildTints[editingTint-1]=v;showTint(v);syncTools();scheduleSpace();save();
}
for(const tint of [...defaultTints,'#FF6688','#FFD860','#94E890','#70CCFF','#F3F8FF','#999999']){
 const b=addTool(host.querySelector('#sq-m-presets'),'',tint,()=>commitTint(tint));
 b.style.setProperty('--sample',tint);
}
for(const [i,key] of ['R','G','B'].entries()){
 const label=document.createElement('label');label.textContent=key;
 const range=document.createElement('input'),num=document.createElement('input');
 range.type='range';num.type='number';tintRanges.push(range);tintNumbers.push(num);
 for(const field of [range,num]){
  field.min=0;field.max=255;field.step=1;
  field.setAttribute('aria-label','Цвет · '+key);
  field.oninput=()=>{
   if(!field.validity.valid||!Number.isInteger(field.valueAsNumber))return;
   range.value=num.value=field.value;
   mirrorHex.value='#'+tintRanges.map(x=>Number(x.value).toString(16).padStart(2,'0')).join('').toUpperCase();
  };
  field.onchange=()=>commitTint(mirrorHex.value);
  label.append(field);
 }
 host.querySelector('#sq-m-channels').append(label);
}
mirrorHex.onchange=()=>{
 const v='#'+mirrorHex.value.trim().replace(/^#/,'').toUpperCase();
 if(validTint(v))commitTint(v);else mirrorHex.setAttribute('aria-invalid','true');
};
mirrorHex.onkeydown=e=>{
 if(e.key==='Enter')mirrorHex.blur();
 if(e.key==='Escape'){e.stopPropagation();showTint(buildTints[editingTint-1])}
};

const controls=[];
// По четыре четверти для каждого размера, независимо для обеих шахматок.
const faceFills=Array(sizes.length*2).fill(4);
const faceFill=(size,phase)=>faceFills[(phase-1)*sizes.length+sizes.indexOf(size)]/4;
function restoreFaceFills(m){
 const common=[0,.25,.5,.75,1].includes(m.faceOpacity)?m.faceOpacity*4:4;
 for(const {fill} of controls){
  const value=m.faceFills?.[fill.index];
  fill.set(Number.isInteger(value)&&value>=0&&value<=4?value:common);
 }
}
function bindFaceFill(b,size,phase,i){
 const index=(phase-1)*sizes.length+i;
 const label='Рамки '+size+'×'+size+', шахматка '+phase;
 function set(value){
  faceFills[index]=value;
  b.style.setProperty('--face-fill',value*25+'%');
  b.setAttribute('aria-label',label+' · Заливка граней '+value*25+'%');
 }
 const fill={index,set};
 fill.consume=bindFillGesture(b,[fill]);
 return fill;
}
// Одна шкала для отдельной шахматки, пары одного уровня или всего набора.
const fillMenu=host.querySelector('#sq-fill-menu');
const fillPanel=host.querySelector('[data-panel="levels"]');
let fillOwner=null,fillCloseTimer;
function hideFillMenu(){
 clearTimeout(fillCloseTimer);
 if(!fillOwner)return;
 fillOwner.b.removeAttribute('data-picking');
 fillOwner=null;fillMenu.hidden=true;
}
function leaveFillMenu(e){
 clearTimeout(fillCloseTimer);
 if(e.pointerType!=='touch')fillCloseTimer=setTimeout(hideFillMenu,180);
}
function chooseFill(value){
 if(!fillOwner)return;
 const {apply}=fillOwner;
 hideFillMenu();
 apply(value);save();
}
const fillChoices=[0,1,2,3,4].map(n=>{
 const b=addTool(fillMenu,String(n*25),'Заливка '+n*25+'%',()=>chooseFill(n));
 b.dataset.quarter=n;b.style.setProperty('--amount',n*25+'%');
 return b;
});
function showFillMenu(b,fills,apply){
 if(!b.offsetWidth||b.disabled||mode==='grid'||host.hasAttribute('data-zen'))return;
 hideFillMenu();
 fillOwner={b,apply};b.setAttribute('data-picking','');
 fillMenu.setAttribute('aria-label','Заливка граней · '+b.getAttribute('aria-label').split(' · ')[0]);
 fillMenu.style.setProperty('--c',getComputedStyle(b).getPropertyValue('--c'));
 const selected=new Set(fills.map(f=>faceFills[f.index]));
 fillChoices.forEach((choice,k)=>choice.setAttribute('aria-pressed',selected.has(k)?(selected.size===1?'true':'mixed'):'false'));
 fillMenu.hidden=false;
 const r=b.getBoundingClientRect(),above=r.top,below=innerHeight-r.bottom;
 const row=b.dataset.phase||b.dataset.layer;
 fillMenu.style.setProperty('--room',Math.max(above,below)+'px');
 const w=fillMenu.offsetWidth,h=fillMenu.offsetHeight;
 // Внешняя сторона ряда предпочтительна, если там помещается вся шкала.
 const down=row==='1'?above<h:row==='2'?below>=h:below>=above;
 fillMenu.style.left=Math.max(0,Math.min(innerWidth-w,r.left+(r.width-w)/2))+'px';
 fillMenu.style.top=Math.max(0,Math.min(innerHeight-h,down?r.bottom:r.top-h))+'px';
}
fillMenu.onpointerenter=()=>clearTimeout(fillCloseTimer);
fillMenu.onpointerleave=leaveFillMenu;
document.addEventListener('pointerdown',e=>{if(!fillMenu.contains(e.target))hideFillMenu()},true);
document.addEventListener('keydown',e=>{if(e.key==='Escape')hideFillMenu()},true);
window.addEventListener('blur',hideFillMenu);
window.addEventListener('resize',hideFillMenu);
fillPanel.addEventListener('scroll',hideFillMenu,true);
new MutationObserver(hideFillMenu).observe(fillPanel,{attributes:true,attributeFilter:['hidden']});
new MutationObserver(hideFillMenu).observe(host,{attributes:true,attributeFilter:['data-table','data-zen']});
// Для совместной протяжки исходим из значения верхней шахматки.
function bindFillGesture(b,fills){
 const active=()=>mode!=='grid'&&!b.disabled&&b.getAttribute('aria-pressed')!=='false';
 const values=()=>fills.map(f=>faceFills[f.index]);
 let drag=null,suppress=false,hoverTimer,holdTimer;
 const cycle=value=>(value%5+5)%5;
 function apply(value){
  if(fills.every(f=>faceFills[f.index]===value))return;
  for(const f of fills)f.set(value);
  scheduleSpace();
 }
 b.dataset.fillSource='';
 b.setAttribute('aria-controls',fillMenu.id);
 b.setAttribute('aria-description','В 3D наведите указатель или удерживайте для выбора заливки. Стрелки меняют заливку на 25%.');
 b.onpointerenter=e=>{
  if(e.pointerType==='touch'||e.buttons||!active())return;
  if(fillOwner?.b===b){clearTimeout(fillCloseTimer);return}
  hoverTimer=setTimeout(()=>{if(active())showFillMenu(b,fills,apply)},180);
 };
 b.onpointerleave=e=>{
  clearTimeout(hoverTimer);
  if(fillOwner?.b===b)leaveFillMenu(e);
 };
 b.oncontextmenu=e=>{if(active())e.preventDefault()};
 b.onpointerdown=e=>{
  clearTimeout(hoverTimer);
  suppress=false;
  if(!active()||e.altKey||!e.isPrimary||e.button!==0)return;
  e.stopPropagation();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,start:values(),unit:e.pointerType==='touch'?14:10};
  b.setPointerCapture(e.pointerId);
  holdTimer=setTimeout(()=>{
   if(!drag||drag.axis||!active())return;
   drag.held=suppress=true;
   showFillMenu(b,fills,apply);
  },380);
 };
 b.onpointermove=e=>{
  if(drag?.id!==e.pointerId||drag.held)return;
  const dx=e.clientX-drag.x,dy=drag.y-e.clientY;
  if(!drag.axis){
   if(Math.max(Math.abs(dx),Math.abs(dy))<drag.unit/2)return;
   drag.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';
   suppress=true;
  }
  const offset=drag.axis==='x'?dx:dy;
  apply(cycle(drag.start[0]+Math.sign(offset)*Math.round(Math.abs(offset)/drag.unit)));
 };
 function finish(e,cancel){
  if(drag?.id!==e.pointerId)return;
  clearTimeout(holdTimer);
  if(drag.held){
   drag=null;
   if(cancel){hideFillMenu();return}
   const target=document.elementFromPoint(e.clientX,e.clientY);
   if(fillMenu.contains(target)&&target.dataset.quarter!==undefined)chooseFill(Number(target.dataset.quarter));
   return;
  }
  if(!cancel)b.onpointermove(e);
  const {start}=drag;drag=null;
  if(fills.every((f,i)=>faceFills[f.index]===start[i]))return;
  if(cancel){fills.forEach((f,i)=>f.set(start[i]));scheduleSpace()}else save();
 }
 b.onpointerup=e=>finish(e,false);
 b.onpointercancel=b.onlostpointercapture=e=>finish(e,true);
 b.onkeydown=e=>{
  if(e.altKey||!active())return;
  const step={ArrowUp:1,ArrowRight:1,ArrowLeft:-1,ArrowDown:-1}[e.key];
  if(!step)return;
  e.preventDefault();e.stopPropagation();hideFillMenu();
  apply(cycle(faceFills[fills[0].index]+step));save();
 };
 return e=>e.detail&&suppress;
}
for(const row of host.querySelectorAll('[data-sizes]')){
 const phase=Number(row.dataset.sizes);
 addMarksButton(row,phase);
 sizes.forEach((size,i)=>{
  const b=document.createElement('button');
  b.type='button';b.className='btn gz-hx';
  b.dataset.size=size;b.dataset.phase=phase;
  if(size===2)b.dataset.boxes=phase;
  const fill=bindFaceFill(b,size,phase,i);
  b.onclick=e=>{
   if(fill.consume(e))return;
   if(marksOnly&&mode==='grid'){markMask=3;marksOnly=false}
   frameMasks[i]^=phase;
   applyFrames();
  };
  controls.push({b,i,phase,fill});row.append(b);
 });
}
let boxMask=3,layerMask=3;
const soloRow=host.querySelector('#sq-solo');
const bothLayers=host.querySelector('#sq-both-layers'),bothFill=host.querySelector('#sq-both-fill');
function jointState(mask,available=3){
 return !mask?'false':mask===available?'true':'mixed';
}
addMarksButton(soloRow,0);
const soloButtons=sizes.map((size,i)=>{
 const b=addTool(soloRow,String(size),size+'×'+size+' для обеих шахматок · Протяжка меняет обе заливки от верхней. Shift для одного размера',e=>{
  if(consume(e))return;
  const phases=phasesFor(size);
  if(e.shiftKey){
   markMask=mirrorMarks=0;
   frameMasks.fill(0);
  }else if(marksOnly&&mode==='grid')markMask=3;
  frameMasks[i]=visibleMask(i)===phases?0:phases;
  marksOnly=false;
  if(layerMask!==3)applyLayers(3);
  else applyFrames();
 });
 const pair=[1,2].map(phase=>controls.find(c=>c.i===i&&c.phase===phase).fill);
 const consume=bindFillGesture(b,pair);
 b.dataset.solo=size;
 return b;
});
function applyFrames(){
 const updateUnits=boxMask!==(marksOnly?0:frameMasks[1]);
 syncFrames();
 if(updateUnits)for(const cell of grid.querySelectorAll('.unit-cell'))unitBox(cell,Number(cell.dataset.k));
 renderFrames();save();
}
function syncFrames(){
 syncStrobe();
 syncTools();
 boxMask=marksOnly?0:frameMasks[1]&phasesFor(2);
 for(const {b,i,phase} of controls){
  const available=phasesFor(sizes[i])&phase;
  b.setAttribute('aria-pressed',String(!!(available&frameMasks[i])));
  b.disabled=!available||!(layerMask&phase);
  b.hidden=phase===2&&sizes[i]===256&&!available;
 }
 const tallest=topFrame();
 if(tallest>=0)target=sizes[tallest];
 else if(!phasesFor(target))target=2;
 soloButtons.forEach((b,i)=>{
  const phases=phasesFor(sizes[i]);
  b.disabled=!phases;
  b.setAttribute('aria-pressed',jointState(visibleMask(i),phases));
 });
 showEntry();
 grid.classList.toggle('both-boxes',(boxMask&layerMask)===3);
}
const plane=document.createElement('div');
plane.className='sq-frames';plane.setAttribute('aria-hidden','true');
// Верхняя половина блока остаётся видна при выборе только его нижнего ряда.
const unitPlane=plane.cloneNode(false);
const underlay=document.createElement('div');
underlay.className='sq-frames sq-underlay';underlay.setAttribute('aria-hidden','true');
function gridHeaderWidth(){
 return hideLeft?0:34+Number(grid.dataset.crossWidth||0);
}
function visibleBand(){
 if(!plane.isConnected||!plane.querySelector('.wide-bit'))return;
 const panel=grid.children[0].children[1];
 const unit=cells[width+mid].getBoundingClientRect().width;
 const x=scroller.scrollLeft-(hideLeft||panel.classList.contains('pinned')?0:width*unit);
 plane.style.setProperty('--view-l',x+'px');
 plane.style.setProperty('--view-r',(scroller.scrollLeft+scroller.clientWidth-(hideLeft?0:gridHeaderWidth()+width*unit))+'px');
}
scroller.addEventListener('scroll',visibleBand,{passive:true});
// Use the same sRGB values as the palette editor when CSS cannot mix colours.
const ink=(phase,i)=>kvPalette.nativeMix
 ? 'color-mix(in srgb,var(--viz-series-'+(phase===1?1:3)+') '+(i<=1?49:i%2?62:85)+'%,var(--foreground))'
 : kvPalette.original(sizes[i],phase).frame;
const fillColor=(size,p)=>(kvPalette.get(size,p)??kvPalette.original(size,p)).fill;
function* squares(size,mask,first,last,raw=false,layout=frameLayout()){
 const {mid,units,rowLimit,stepMode,stepX,stepY}=layout;
 // 1×1 берёт исходную ячейку целиком, без шага укрупнения.
 if(size===1){
  for(let y=Math.max(1,first);y<=Math.min(last,rowLimit);y++){
   const phase=y%2?1:2,band={first:y,last:y};
   if(!(phase&mask)||(!raw&&!rowSelected(y)))continue;
   for(let x=mid-y;x<mid+y;x++)yield {phase,x,y,block:y,band,slot:x-mid+y};
  }
  return;
 }
 // Keep the first frame centred. Each tier grows symmetrically about that axis.
 const across=stepMode==='custom'?stepX:size/2;
 const down=stepMode==='custom'?stepY:stepMode==='full'?size:size/2;
 const top=size===2?0:1,anchored=(!raw||tableCross())&&size===2&&anchoredUnits();
 for(let block=1;block<=rowLimit;block++){
  const phase=block%2?1:2;
  const y=top+(block-1)*down;
  if(y>=last+1||y+size>rowLimit+1)break;
  if(y+size<=first||!(mask&phase))continue;
  // Уровень 2 соответствует одному ряду. Старшие уровни охватывают
  // ряды от предыдущего шага до нижней границы текущей рамки.
  const bottom=y+size-1;
  const band={first:block===1?1:firstCenter(bottom-down+1),last:bottom+down>rowLimit?rowLimit:firstCenter(bottom)};
  if(!raw&&!visibleBandRow(band.first,band.last))continue;
  const leftEdge=mid-size/2-(block-1)*across;
  const pitch=anchored?1:2*across;
  for(let x=leftEdge+Math.max(0,Math.ceil(-leftEdge/pitch))*pitch;x<=units-Math.max(0,leftEdge)-size;x+=pitch){
   if(anchored){
    const id=centerPrefix(x)+(3+block);
    if(Object.hasOwn(changes,id)?String(changes[id]).trim()!=='1':(x-leftEdge)%2)continue;
   }
   yield {phase,x,y,block,band,slot:(x-leftEdge)/pitch};
  }
 }
}
// Единица занимает [x,x+1) × [y,y+1). Рамка идёт вверх и вправо.
// Обводка принадлежит исходной единице, без второго бита или уровня.
function* unitFrames(mask,first,last,count){
 for(const {phase,x,y} of squares(1,mask,first,last+1)){
  if(count(x,y,1)===1)yield {phase,x,y:y-1};
 }
}
const frameColor=(size,p)=>kvPalette.get(size,p)?.frame??ink(p,sizes.indexOf(size));
const bitColor=(size,p,bit,fallback)=>kvPalette.get(size,p)?.[bit?'one':'zero']??fallback;
function levelColors(){
 for(const {b,i,phase} of controls){
  const level=kvPalette.get(sizes[i],phase);
  b.style.setProperty('--c',level?.one??ink(phase,2));
  const [r,g,blue]=(level?.one??'#ffffff').slice(1).match(/../g).map(v=>parseInt(v,16));
  b.style.setProperty('--sample-ink',299*r+587*g+114*blue<128000?'#fff':'#071728');
 }
}
levelColors();
host.addEventListener('palettechange',()=>{levelColors();syncGrowColor();renderFrames()});
function clipTableRows(){
 const points=[];
 if(rowFilter)for(let i=0;i<=32&&start+i<=rowLimit;i++){
  if(!rowSelected(start+i))continue;
  const top='calc('+i+' * var(--unit))',end='calc('+(i+1)+' * var(--unit))';
  points.push('0 '+top,'100% '+top,'100% '+end,'0 '+end);
 }
 const clip=!rowFilter?'':points.length?'polygon('+points.join(',')+')':'inset(100%)';
 plane.style.clipPath=underlay.style.clipPath=clip;
}
let tableStrips=[],editorFrame=0,tableVolume=null,rowCrossCache=null;
function renderFrames(keepGeometry=false){
 tableStrips=[];editorFrame=frameStep;tableVolume=rowCrossCache=null;
 grid.toggleAttribute('data-solid',solidBits);
 grid.toggleAttribute('data-frames',allFrames);
 clipTableRows();
 if(!keepGeometry){assembly=null;volumeData=null}
 scheduleSpace();
 if(zoom)scheduleZoom();
 const topIndex=topFrame();
 for(const phase of [1,2]){
  grid.style.setProperty('--top-fill-'+phase,fillColor(sizes[topIndex]||2,phase));
 }
 const count=topIndex>=0||!result.hidden?sourceCounts():null;
 if(!result.hidden)foldLevel(count);
 const batch=document.createDocumentFragment(),paths=[],fills=document.createDocumentFragment(),digits=document.createDocumentFragment();
 const centers=tableMarkMask();
 const unitBoxes=document.createDocumentFragment();
 fiveEditorCells.length=0;
 const initialUnits=unitFramesOn()&&!solidBits&&!marksOnly&&visibleMask(0);
 if(initialUnits)for(const {phase,x,y} of unitFrames(initialUnits,start,Math.min(rowLimit,start+32),count)){
  const box=document.createElement('div');
  box.className=topIndex===0?'sq-frame sq-unit-frame':'sq-frame sq-unit-frame sublevel';
  box.dataset.phase=phase;
  box.style.cssText='--x:'+x+';--y:'+(y-start)+';--size:2;--gap:0px;--stroke:1.5px;--ink:'+frameColor(1,phase);
  unitBoxes.append(box);
 }
 unitPlane.replaceChildren(unitBoxes);
 grid.classList.toggle('scaled-bits',topIndex>=0||!!centers);
 grid.classList.toggle('subunits',topIndex>1);
 const stacked=sizes.filter((size,i)=>visibleMask(i)).length>1;
 grid.classList.toggle('stacked',stacked);
 for(let i=topIndex;!marksOnly&&i>=0;i--){
  const size=sizes[i],mask=visibleMask(i);
  if(!mask)continue;
  const span=bitSpan(size);
  const boxes=squares(size,mask,start,Math.min(rowLimit,start+32));
  writeTableBits(size,boxes,count,classic?tableHidden[i]:0,(x,y,phase,bit)=>{
   const high=Math.min(start+33,rowLimit+1,y+span),low=Math.max(start,y);
   if(high<=low)return;
   const glyph=stepMode==='custom'?Math.min(span,stepX,stepY):span;
   const digit=document.createElement('span');
   digit.className=!solidBits&&size>=16?'sq-bit wide-bit':'sq-bit';digit.dataset.size=size;digit.dataset.phase=phase;
   if(!solidBits)digit.textContent=bit;
   digit.style.cssText='--x:'+x+';--y:'+(low-start)+';--size:'+size+';--h:'+(high-low)+';--glyph:'+Math.min(glyph,high-low)+';--ink:'+bitColor(size,phase,bit,ink(phase,0));
   if(classic&&y<6)fiveEditorCells.push({size,bit,key:cellKey(size,x,y),digit});
   digits.append(digit);
  },i===topIndex&&!solidBits?(x,y)=>{
   const wash=document.createElement('div');
   wash.className='sq-wash';wash.dataset.size=size;
   wash.style.cssText='--x:'+x+';--y:'+(y-start)+';--size:'+size;
   fills.append(wash);
  }:null);
 }
 let gap=0;
 sizes.forEach((size,i)=>{
  const mask=visibleMask(i)&~(classic?tableHidden[i]:0);
  if(!mask)return;
  if(!solidBits&&!marksOnly&&(size!==2||!anchoredUnits())&&(size!==1||!unitFramesOn())){
   for(const {phase,x,y} of squares(size,mask,start,Math.min(rowLimit,start+32))){
    const box=document.createElement('div');
    box.className=i===topIndex?'sq-frame':'sq-frame sublevel';box.dataset.phase=phase;box.dataset.size=size;
    box.style.cssText='--x:'+x+';--y:'+(y-start)+';--size:'+size+';--gap:'+gap+'px;--stroke:'+([1,1.5,2.5][i]??3)+'px;--ink:'+frameColor(size,phase);
    batch.append(box);
   }
  }
  gap=Math.min(7,gap+(size===1?0:size===2?1:3));
  if(overview.hidden)return;
  const data=[[],[],[]];
  const blocks=size===1&&unitFramesOn(),side=blocks?2:size;
  const boxes=blocks?unitFrames(mask,0,rowLimit,count):squares(size,mask,0,rowLimit);
  for(const {phase,x,y} of boxes)data[phase].push('M'+x+' '+y+'h'+side+'v'+side+'h-'+side+'Z');
  for(const phase of [1,2]){
   if(!data[phase].length)continue;
   const path=document.createElementNS('http://www.w3.org/2000/svg','path');
   path.setAttribute('d',data[phase].join(''));path.setAttribute('fill','none');
   path.style.stroke=frameColor(size,phase);path.style.strokeWidth=String([.12,.19,.38,.8,1.1,1.4,1.6,1.9,2.2][i]);
   if(phase===2)path.setAttribute('stroke-dasharray',size<8?'1 .5':'3 1.5');
   paths.push(path);
  }
 });
 if(centers)for(const {phase,x,y} of squares(1,centers,start,Math.min(rowLimit,start+32))){
  const mark=document.createElement('span');
  mark.className='sq-center-mark';mark.textContent='×';
  mark.style.cssText='left:calc('+(x+.5)+' * var(--unit));top:calc('+(y+.5-start)+' * var(--unit));color:'+frameColor(1,phase);
  digits.append(mark);
 }
 underlay.replaceChildren(fills);
 plane.replaceChildren(batch,digits);
 if(classic&&mode==='grid'&&!zoom)renderRowCrosses();
 visibleBand();
 overview.querySelector('svg[role=img]').replaceChildren(...paths);
}
function showEntry(){
 host.toggleAttribute('data-maps',!result.hidden);
 enter.setAttribute('aria-expanded',String(!result.hidden));
 enter.setAttribute('aria-label',result.hidden?'Перейти в уровень '+target:'К исходной пирамиде');
 enter.textContent=String(target);
}
function setResult(open){
 result.hidden=!open;
 if(!open)stopAtlas();
 if(open)pauseSpin();else if(spinWanted)scheduleSpace();
 showEntry();
 if(open){
  if(mapKind==='levels'&&mapLayout==='one')focusMap.levels=target;
  foldLevel();
 }else{
  clearMaps(thumbs);clearMaps(cards);strip.replaceChildren();stage.replaceChildren();
  levelMaps.clear();folded=[];mapCount=null;
 }
}
enter.onclick=()=>{setResult(result.hidden);save()};
host.querySelector('#sq-back').onclick=()=>{setResult(false);save()};
let countCache;
// Клетка j имеет центр j + ½. В [x,x+N) попадают центры начиная с
// ceil(x − ½) и заканчивая ceil(x − ½) + N − 1. Рамка остаётся на своей оси.
const firstCenter=x=>Math.ceil(x-.5);
function sourceCounts(){
 if(countCache?.level===level&&countCache.rowLimit===rowLimit&&countCache.changes===changes)return countCache.count;
 const stride=units+1,sums=new Uint32Array(stride*(rowLimit+2));
 const cols=Array.from({length:units},(_,i)=>centerPrefix(i)),zeros=new Set();
 for(let r=0;r<=rowLimit;r++){
  let sum=0;
  const edge=Math.min(mid,r+1);
  for(let j=0;j<units;j++){
   if(j>=mid-edge&&j<mid+edge){
    const id=cols[j]+(r+3);
    if(Object.hasOwn(changes,id)){
     const value=String(changes[id]).trim();
     if(value==='1')sum++;
     else if(value==='0')zeros.add(r*stride+j);
    }else if(initialUnit(j,r))sum++;
   }
   sums[(r+1)*stride+j+1]=sums[r*stride+j+1]+sum;
  }
 }
 const count=(x,y,s)=>{
  const a=firstCenter(y)*stride+firstCenter(x),b=a+s*stride;
  const ones=sums[b+s]-sums[b]-sums[a+s]+sums[a];
  // В исходной модели пустая клетка 1×1 даёт 0. В «Четвертях» учитываем только введённые нули.
  return (!classic||comparisonEdition==='II')&&s===1&&!ones&&!zeros.has(a)?null:ones;
 };
 countCache={level,rowLimit,changes,count};
 return count;
}
function toBit(n,size,method=rule.value){
 if(n===null)return null;
 return method==='parity'?n%2:Number(method==='half'?2*n>=size*size:n>0);
}
// Сравнение использует тот же расчёт битов и те же камеры, что и основное поле.
const strip=host.querySelector('#sq-map-strip'),stage=host.querySelector('#sq-map-stage');
const details=host.querySelector('#sq-map-details'),expand=host.querySelector('#sq-map-expand');
const viewKeys=['space','front','back','side','right','top','bottom','diamond',...exactViews.keys()];
const viewLabels={space:'3D',xz:'XZ',xy:'XY',yz:'YZ',iso:'Изо',x:'Икс'};
let mapKind='levels',mapLayout='one',expanded=false;
const atlasSizes=Array.from({length:256},(_,i)=>i+1);
const atlasTools=host.querySelector('#sq-atlas-tools'),atlasDetails=host.querySelector('#sq-atlas-details');
const atlasOpen=host.querySelector('#sq-atlas-open'),atlasPlay=host.querySelector('#sq-atlas-play');
const selections={levels:[],views:['space'],atlas:[]},focusMap={levels:null,views:'space',atlas:1};
const levelMaps=new Map(),cards=new Map(),thumbs=new Map();
let mapCount,queuedFrame=0;
const visibleCards=new Set(),waiting=new Set();
let atlasTimer=0,atlasFrame=0;
const atlasStep=host.querySelector('#sq-atlas-step');
function syncAtlas(){
 if(mapKind!=='atlas')stopAtlas();
 atlasPlay.setAttribute('aria-label',atlasTimer?'Пауза кадров карты':'Пуск кадров карты');
 atlasPlay.setAttribute('aria-pressed',String(!!atlasTimer));
 atlasPlay.textContent=atlasTimer?'Ⅱ':'▶';
 atlasStep.setAttribute('aria-pressed',String(atlasFrame%4!==0));
 atlasStep.textContent=(atlasFrame%4+1)+'▸';
 atlasStep.setAttribute('aria-label','Кадр '+(atlasFrame%4+1)+' из 4 · Следующий кадр карты');
}
function stopAtlas(){
 clearInterval(atlasTimer);atlasTimer=0;
}
function advanceAtlas(){
 if(document.hidden||result.hidden||mapKind!=='atlas')return;
 atlasFrame=nextFrame(atlasFrame);syncAtlas();paintLevel();
}
atlasStep.onclick=()=>{stopAtlas();advanceAtlas();save()};
atlasPlay.onclick=()=>{
 if(atlasTimer)stopAtlas();else atlasTimer=setInterval(advanceAtlas,500);
 syncAtlas();
};
atlasOpen.onclick=()=>{atlasOpen.href=kvCatalog.frameLink(focusMap.atlas,atlasFrame)};
function gallerySnapshot(){
 return {mapKind,mapLayout,expanded,selections,focusMap,atlasFrame};
}
function restoreGallery(data){
 stopAtlas();atlasFrame=readFrame(data?.atlasFrame,data?.atlasAnti);
 mapKind=['atlas','views'].includes(data?.mapKind)?data.mapKind:'levels';
 mapLayout=['one','many','all'].includes(data?.mapLayout)?data.mapLayout:'one';
 expanded=data?.expanded===true;
 for(const kind of ['levels','views','atlas']){
  const keys=kind==='atlas'?atlasSizes:kind==='levels'?sizes:viewKeys,items=data?.selections?.[kind];
  selections[kind]=Array.isArray(items)?keys.filter(k=>items.includes(k)):[];
  focusMap[kind]=keys.includes(data?.focusMap?.[kind])?data.focusMap[kind]:null;
 }
}
function labelFor(key){
 if(typeof key==='number')return key+'×'+key;
 if(key==='diamond')return diamondLabel();
 if(viewLabels[key])return viewLabels[key];
 if(directions[key])return directions[key][2];
 const id=key.replace(/[+-]/g,'');
 return viewLabels[id]+' '+key.slice(id.length).replaceAll('-','−');
}
function availableMaps(){
 return mapKind==='views'?viewKeys:(mapKind==='atlas'?atlasSizes:sizes).filter(s=>phasesFor(s));
}
function shownPoint(d){return d.shell!==undefined||!rowFilter||visibleBandRow(d.band.first,d.band.last)}
function levelMap(size){
 if(levelMaps.has(size))return levelMaps.get(size);
 const rows=[];
 let total=0,ones=0;
 const atlas=mapKind==='atlas';
 for(const {block,phase,x,y,slot,band} of squares(size,atlas?layerMask:3,0,rowLimit,!atlas)){
  const n=mapCount(x,y,size),bit=toBit(n,size);
  const row=rows[block-1]??=[];
  if(visibleBandRow(band.first,band.last)){
   row.push({phase,x,y,n,bit,col:size===1?slot-block:2*slot-block});
   if(bit!==null){total++;ones+=bit}
  }
 }
 const data={rows,total,ones,size};
 levelMaps.set(size,data);
 return data;
}
function setMapFocus(key){
 focusMap[mapKind]=key;
 for(const [k,canvas] of cards)if(canvas.parentElement!==stage)canvas.parentElement.toggleAttribute('data-current',k===key);
 if(mapKind==='atlas'){
  const {total,ones}=levelMap(key);
  host.querySelector('#sq-atlas-full').hidden=rowLimit>=256;
  atlasDetails.querySelector('strong').textContent=key+'×'+key;
  atlasDetails.querySelector('span').textContent='Единиц '+ones+' из '+total+' · '+(cards.size===1?'Центры на левой и верхней границе входят в рамку':'Размеров '+cards.size);
  atlasOpen.textContent='Открыть '+key+'×'+key+' в поле ↗';
 }
 if(mapKind==='levels'){
  folded=levelMap(key).rows;
  pickRow.max=folded.length;chooseBit(...picked);
 }
}
function chooseBit(r,j){
 r=Math.max(1,Math.min(folded.length,r));
 if(!folded[r-1]?.length)r=folded.findIndex(row=>row?.length)+1;
 const row=folded[r-1];
 if(!row?.length){host.querySelector('#sq-info').textContent='Нет выбранных рядов';return}
 j=Math.max(1,Math.min(row.length,j));
 picked=[r,j];pickCol.max=row.length;
 pickRow.value=r;pickCol.value=j;
 const a=row[j-1],size=focusMap.levels,x=firstCenter(a.x),y=firstCenter(a.y);
 host.querySelector('#sq-info').textContent=size+'×'+size+' · Шахматка '+a.phase+' · Ряды '+y+'–'+(y+size-1)+' · Столбцы '+(x+1)+'–'+(x+size)+' · '+(a.bit===null?'Пусто':a.n+' из '+size*size+' → '+a.bit);
 queueMap(cards.get(size));
}
for(const field of [pickRow,pickCol])field.onchange=()=>{
 chooseBit(Math.round(pickRow.valueAsNumber||1),Math.round(pickCol.valueAsNumber||1));save();
};
function paintBits(canvas,key,mini){
 const {rows:folded,total,ones,size:target}=levelMap(key);
 const w=canvas.clientWidth,h=canvas.clientHeight,rows=folded.length;
 if(!rows||!w||!h)return;
 const u=Math.min((w-4)/(2*rows),(h-4)/(rows+1));
 if(u<=0)return;
 const scale=mini?1.5:Math.min(3,Math.max(2,window.devicePixelRatio||1));
 const unitBlocks=target===1&&unitFramesOn();
 const top=(h-(rows+1)*u)/2+(unitBlocks?u:0);
 canvas.bitView={u,top};
 canvas.width=Math.round(w*scale);canvas.height=Math.round(h*scale);
 const ctx=canvas.getContext('2d');ctx.scale(scale,scale);ctx.translate(w/2,top);
 if(!mini&&canvas.parentElement!==stage)canvas.parentElement.querySelector('small').textContent='Рядов '+rows+' · Битов '+total+' · Единиц '+ones;
 const probe=host.querySelector('.sq-result-color');
 const resolve=css=>{probe.style.color=css;return getComputedStyle(probe).color};
 const palette=[null,resolve(ink(1,0)),resolve(ink(2,0))];
 const bg=[null,fillColor(target,1),fillColor(target,2)];
 const active=[false,fillEnabled[1]&&!!(layerMask&1),fillEnabled[2]&&!!(layerMask&2)];
 const cell=target===1?bitSpan(1):1,frameSide=target===1?1:2;
 const writer=frameWriter(target,cell,true,(col,row,p,bit)=>{
  const side=cell*u,x=col*u,y=row*u;
  ctx.globalAlpha=(bit||kvPalette.get(target,p))?1:side<2 ? .26 : .56;
  ctx.fillStyle=bitColor(target,p,bit,palette[p]);
  if(side<2)ctx.fillRect(x,y,side,side);
  else if(!mini&&side>=7)ctx.fillText(String(bit),x+side/2,y+side/2,side);
  else if(bit)ctx.fillRect(x+side*.14,y+side*.14,side*.72,side*.72);
  else{ctx.setLineDash([]);ctx.strokeStyle=ctx.fillStyle;ctx.strokeRect(x+side*.23,y+side*.23,side*.54,side*.54)}
  ctx.globalAlpha=1;
 });
 function drawValues(){
  for(const [i,row] of folded.entries())for(const a of row||[]){
   if(layerMask&a.phase)writer.add(a.col,i+frameSide-cell,a.phase,a.bit);
  }
  writer.finish();
 }
 if(u<2){drawValues();return}
 const seen=new Set();
 for(const [i,row] of folded.entries())for(const a of row||[]){
  if(!(layerMask&a.phase))continue;
  for(let r=i;r<=i+Number(target!==1);r++)for(let c=a.col;c<=a.col+Number(target!==1);c++){
   const k=r*units+c+mid;
   if(seen.has(k))continue;
   seen.add(k);
   const phase=target===1?a.phase:(r+c)%2?1:2;
   if(active[phase]){ctx.fillStyle=bg[phase];ctx.fillRect(c*u,r*u,u,u)}
  }
 }
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font=kvFonts.canvas(Math.min(21,Math.max(7,cell*u*.74)),600);
 const dark=resolve('var(--foreground)');
 if(unitBlocks){
  const boxes=[];
  for(const [i,row] of folded.entries())for(const a of row||[]){
   if(a.bit===1&&(layerMask&a.phase))boxes.push({x:a.col,y:i-1,phase:a.phase});
  }
  drawUnitFrames(ctx,boxes,u,0,false,0);
 }else for(const [i,row] of folded.entries())for(const a of row||[]){
  if(!(layerMask&a.phase))continue;
  const x=a.col*u,y=i*u,p=a.phase,span=frameSide*u,pad=target!==1&&p===2&&layerMask===3?Math.min(1.5,u*.09):0;
  ctx.strokeStyle=kvPalette.get(target,p)?.frame??palette[p];ctx.lineWidth=Math.min(1.4,u*.075);
  ctx.setLineDash(p===2?[Math.min(4,u*.28),Math.min(3,u*.2)]:[]);
  ctx.globalAlpha=u<10?.6:1;ctx.strokeRect(x+pad,y+pad,span-2*pad,span-2*pad);
  ctx.globalAlpha=1;
 }
 drawValues();
 if(mini||focusMap.levels!==key)return;
 const [r,j]=picked,a=folded[r-1]?.[j-1];
 if(a&&(layerMask&a.phase)){
  ctx.strokeStyle=dark;ctx.lineWidth=Math.min(2,u*.3);ctx.setLineDash([]);
  const side=target===1?u:2*u;ctx.strokeRect(a.col*u,(r-1)*u,side,side);
 }
}
function mapActivated(canvas,e){
 const key=canvas.mapKey;
 if(mapKind==='atlas'){selectMap(key,true);return}
 if(mapKind==='views'){enlarge(key);return}
 const view=canvas.bitView;if(!view)return;
 const {u,top}=view,r=Math.floor((e.offsetY-top)/u);
 const row=levelMap(key).rows[r];if(!row)return;
 const x=(e.offsetX-canvas.clientWidth/2)/u;
 const j=row.findIndex(a=>x>=a.col&&x<a.col+(key===1?1:2));
 if(j<0||!(row[j].phase&layerMask))return;
 const old=cards.get(focusMap.levels);
 setMapFocus(key);chooseBit(r+1,j+1);queueMap(old);save();
}
// Все размеры сравниваются в одних координатах исходной пирамиды.
// Для каждой шахматки все четыре кадра используют один путь со сдвигом.
function paintAtlas(canvas,size){
 const w=canvas.clientWidth,h=canvas.clientHeight;
 const data=levelMap(size),half=size/2;
 const ratio=Math.min(2,devicePixelRatio||1);
 const u=Math.min((w-4)/units,(h-4)/(rowLimit+1));
 if(u<=0)return;
 canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
 const c=canvas.getContext('2d');
 c.scale(ratio,ratio);
 c.translate((w-units*u)/2,(h-(rowLimit+1)*u)/2);c.scale(u,u);
 if(!data.paths){
  data.paths=[null,new Path2D(),new Path2D()];
  for(const row of data.rows)for(const a of row||[]){
   if(a.bit)data.paths[a.phase].rect(a.x,a.y+half,half,half);
  }
 }
 if(rowFilter){
  c.beginPath();
  for(const row of rowFilter)c.rect(0,row,units,1);
  c.clip();
 }
 const q=quarters[atlasFrame%4];c.translate(q.x*half,q.y*half);
 for(const p of [1,2])if(layerMask&p){
  c.fillStyle=bitColor(size,p,1,bitColor(2,p,1,p===1?'#b5d7ff':'#afe5d1'));
  c.fill(data.paths[p]);
 }
}
function paintCard(canvas){
 const key=canvas.mapKey;
 if(mapKind==='atlas'){paintAtlas(canvas,key);return}
 if(typeof key==='number'){paintBits(canvas,key,canvas.mini);return}
 const exact=exactViews.get(key);
 const opts={canvas,mode:exact?'space':key,exactView:exact,magnify:1,pan3:{x:0,y:0}};
 paintSpace(opts);
}
// Сначала рисуем крупные карты. Для длинной ленты создаём кадры только в видимой области.
function runMaps(){
 queuedFrame=0;
 if(result.hidden){waiting.clear();return}
 const start=performance.now();
 const pending=Array.from(waiting).sort((a,b)=>Number(a.mini)-Number(b.mini));
 for(const canvas of pending){
  waiting.delete(canvas);
  if(!canvas.isConnected||!canvas.clientWidth||!canvas.clientHeight)continue;
  paintCard(canvas);
  if(performance.now()-start>12)break;
 }
 if(waiting.size)queuedFrame=requestAnimationFrame(runMaps);
}
function queueMap(canvas){
 if(!canvas||result.hidden)return;
 waiting.add(canvas);
 if(!queuedFrame)queuedFrame=requestAnimationFrame(runMaps);
}
const cardObserver=new IntersectionObserver(entries=>{
 for(const entry of entries){
  const el=entry.target;
  if(!el.isConnected)continue;
  if(entry.isIntersecting){visibleCards.add(el);queueMap(el)}
  else{visibleCards.delete(el);waiting.delete(el)}
 }
});
const sizeObserver=new ResizeObserver(entries=>{
 for(const {target} of entries)if(visibleCards.has(target))queueMap(target);
});
function watchMap(canvas,key,mini){
 canvas.mapKey=key;canvas.mini=mini;
 canvas.setAttribute('aria-label',labelFor(key));
 cardObserver.observe(canvas);sizeObserver.observe(canvas);
}
function clearMaps(collection){
 for(const canvas of collection.values()){
  cardObserver.unobserve(canvas);sizeObserver.unobserve(canvas);visibleCards.delete(canvas);waiting.delete(canvas);
 }
 collection.clear();
}
function layoutMaps(){
 const w=stage.clientWidth,h=stage.clientHeight,n=cards.size;
 if(mapKind==='atlas'&&mapLayout==='all'){
  stage.style.setProperty('--cols',Math.min(16,Math.max(1,Math.floor(w/64))));return;
 }
 const max=Math.min(n,Math.max(1,Math.floor(w/155)));
 let best=1,area=0;
 for(let cols=1;cols<=max;cols++){
  const rows=Math.ceil(n/cols),cellW=(w-5*(cols-1))/cols;
  const cellH=Math.max(108,(h-5*(rows-1))/rows-28);
  const units=Math.min(cellW/(mapKind==='levels'?1.85:1.1),cellH);
  if(units>area||units===area&&rows<Math.ceil(n/best)){area=units;best=cols}
 }
 stage.style.setProperty('--cols',best);
}
new ResizeObserver(layoutMaps).observe(stage);
function setExpanded(on){
 expanded=on;
 result.toggleAttribute('data-expanded',on);
 expand.setAttribute('aria-pressed',String(on));
 expand.textContent=on?'↙':'⛶';
 expand.setAttribute('aria-label',on?'Вернуть миникарты':'Скрыть миникарты');
}
expand.onclick=()=>{setExpanded(!expanded);save()};
function enlarge(key){
 if(mapKind==='atlas'){selectMap(key,true);return}
 if(expanded){setExpanded(false);save();return}
 if(cards.size===1){setExpanded(true);save();return}
 selectMap(key,true);
}
function selectMap(key,only=false){
 if(mapKind==='atlas'&&mapLayout==='all')only=true;
 if(mapKind==='atlas'&&only)expanded=false;
 const list=mapLayout==='all'?availableMaps():selections[mapKind];
 if(only||mapLayout==='one'){
  mapLayout='one';
 }else if(list.includes(key)){
  if(list.length===1)return;
  mapLayout='many';list.splice(list.indexOf(key),1);key=list.at(-1);
 }else{
  mapLayout='many';list.push(key);
 }
 if(mapLayout==='many')selections[mapKind]=list;
 focusMap[mapKind]=key;showMaps();save();
}
function showMaps(){
 const keys=availableMaps();
 let list=selections[mapKind].filter(k=>keys.includes(k));
 let current=focusMap[mapKind];
 if(!keys.includes(current))current=mapKind==='levels'&&keys.includes(target)?target:keys[0];
 if(!list.includes(current))list.push(current);
 if(mapLayout==='one')list=[current];
 if(mapLayout==='all')list=[...keys];
 if(mapLayout==='many')selections[mapKind]=list;
 setExpanded(expanded);
 for(const b of result.querySelectorAll('[data-map-layout]'))b.setAttribute('aria-pressed',String(mapLayout===b.dataset.mapLayout));
 for(const b of result.querySelectorAll('[data-map-kind]'))b.setAttribute('aria-pressed',String(mapKind===b.dataset.mapKind));
 details.hidden=mapKind!=='levels';
 atlasTools.hidden=atlasDetails.hidden=mapKind!=='atlas';
 result.toggleAttribute('data-atlas',mapKind==='atlas');
 result.toggleAttribute('data-atlas-all',mapKind==='atlas'&&mapLayout==='all');
 syncAtlas();
 clearMaps(cards);stage.replaceChildren();
 for(const key of list){
  const canvas=document.createElement('canvas');
  if(list.length===1)stage.append(canvas);
  else{
   const article=document.createElement('article'),title=document.createElement('button');
   const name=document.createElement('strong'),stats=document.createElement('small');
   title.type='button';title.setAttribute('aria-label','Показать крупно · '+labelFor(key));
   title.onclick=()=>enlarge(key);
   name.textContent=labelFor(key)+(mapKind==='levels'?' → 1 бит':'');stats.textContent='⛶';
   title.append(name,stats);article.append(title,canvas);stage.append(article);
  }
  cards.set(key,canvas);watchMap(canvas,key,false);
  canvas.onclick=e=>mapActivated(canvas,e);
  if(mapKind==='levels')canvas.ondblclick=()=>enlarge(key);
 }
 layoutMaps();setMapFocus(current);
 if(mapKind==='atlas'){
  const card=cards.get(current).parentElement;
  if(mapLayout==='one')stage.scrollTop=0;
  else if(mapLayout==='all'){
   const r=card.getBoundingClientRect(),area=stage.getBoundingClientRect();
   if(r.top<area.top||r.bottom>area.bottom)stage.scrollTop+=r.top-area.top-(area.height-r.height)/2;
  }
 }
 for(const [key,thumb] of thumbs)thumb.parentElement.setAttribute('aria-pressed',String(list.includes(key)));
 const active=thumbs.get(current)?.parentElement;
 if(active&&mapLayout==='one'&&!expanded){
  const rect=active.getBoundingClientRect(),bar=strip.getBoundingClientRect();
  if(rect.top<bar.top||rect.bottom>bar.bottom)strip.scrollTop+=rect.top-bar.top-(bar.height-rect.height)/2;
 }
}
function buildStrip(){
 const top=strip.scrollTop;
 clearMaps(thumbs);strip.replaceChildren();
 for(const key of availableMaps()){
  const b=document.createElement('button'),caption=document.createElement('span'),canvas=document.createElement('canvas');
  b.type='button';caption.textContent=labelFor(key);
  b.setAttribute('aria-label',exactViews.get(key)?.name??labelFor(key));b.onclick=()=>selectMap(key);
  b.append(canvas,caption);strip.append(b);
  thumbs.set(key,canvas);watchMap(canvas,key,true);
 }
 strip.scrollTop=top;
 showMaps();
}
for(const b of result.querySelectorAll('[data-map-kind]'))b.onclick=()=>{
 if(mapKind===b.dataset.mapKind)return;
 if(mapKind==='atlas'&&mapLayout==='all')mapLayout='one';
 mapKind=b.dataset.mapKind;levelMaps.clear();
 if(mapKind==='atlas')mapLayout='all';
 strip.scrollTop=0;stage.scrollTop=0;buildStrip();save();
};
for(const b of result.querySelectorAll('[data-map-layout]'))b.onclick=()=>{
 mapLayout=b.dataset.mapLayout;showMaps();save();
};
function foldLevel(count=sourceCounts()){
 levelMaps.clear();mapCount=count;buildStrip();
}
function paintLevel(){
 if(!result.hidden)for(const canvas of visibleCards)queueMap(canvas);
}
rule.onchange=()=>{renderFrames();save()};
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',paintLevel);
function setOverview(on){
 overview.hidden=!on;overviewButton.setAttribute('aria-pressed',String(on));
 if(on)pauseSpin();else if(spinWanted)scheduleSpace();
}
overviewButton.onclick=()=>{setOverview(overview.hidden);renderFrames();save()};
host.querySelector('#sq-hide-overview').onclick=()=>{setOverview(false);save()};
// В полноэкранном режиме первый Esc оставляем браузеру, сохраняя панели и выделение.
window.addEventListener('keydown',e=>{
 if(!analysisOpen()&&e.key==='Escape'&&!e.isComposing&&!host.querySelector('#sq-catalog').open){
  if(originDrag){
   e.preventDefault();e.stopImmediatePropagation();finishOrigin(true);return;
  }
  if(ringDrag){
   e.preventDefault();e.stopImmediatePropagation();finishRing(true);return;
  }
  if(!textPanel.hidden&&result.hidden&&overview.hidden&&!e.target.closest('input,#sq-settings')){
   e.preventDefault();e.stopImmediatePropagation();showText(false);return;
  }
  if(!scroller.hidden&&result.hidden&&overview.hidden&&anchor>=0&&!e.target.closest('input,textarea,select,#sq-settings')){
   e.preventDefault();e.stopImmediatePropagation();clearTableSelection();return;
  }
 }
 if(e.key==='Escape'&&gapDrag){
  e.preventDefault();e.stopImmediatePropagation();finishGap(false);return;
 }
 if(e.key==='Escape'&&turnDrag){
  e.preventDefault();e.stopImmediatePropagation();finishTurn(e);return;
 }
 if(e.key==='Escape'&&speedDrag){
  e.preventDefault();e.stopImmediatePropagation();finishSpeed(e);return;
 }
 if(e.key==='Escape'&&cutOn&&!e.isComposing&&!buildTools.hidden&&result.hidden&&overview.hidden&&
    !host.querySelector('#sq-catalog').open&&!e.target.closest('input,textarea,#sq-settings')){
  e.preventDefault();e.stopImmediatePropagation();
  if(cutDrag)finishCut(false);
  changeCut(false);return;
 }
 if(e.key==='Escape'&&fullScreen()&&!host.querySelector('#sq-catalog').open)e.stopImmediatePropagation();
},true);
// После клика по canvas фокус может остаться на body. Сначала снимаем
// выделение видимой грани, сохраняя открытые настройки и выбор рядов.
window.addEventListener('keydown',e=>{
 if(analysisOpen()||e.key!=='Escape'||e.isComposing||(!selectedFace&&!selectedPlane)||!result.hidden||!overview.hidden||
    host.querySelector('#sq-catalog').open||e.target.matches?.('input[type=text],#color-hex'))return;
 e.preventDefault();e.stopImmediatePropagation();clearFace();
},true);
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||e.defaultPrevented||host.querySelector('#sq-catalog').open)return;
 if(!partsPanel.hidden&&result.hidden&&overview.hidden){openParts(false);return}
 if(!result.hidden&&expanded){setExpanded(false);save();return}
 if(!result.hidden||!overview.hidden){setResult(false);setOverview(false);save()}
});
function unitBox(cell,k){
 const phase=Number(cell.dataset.line);
 const enabled=anchoredUnits()&&(boxMask&layerMask&phase&~(classic?tableHidden[1]:0))!==0&&k>=N&&k%N<main-1&&cell.textContent.trim()==='1'&&!!cells[k-N]&&!!cells[k-N+1];
 cell.classList.toggle('unit-box',enabled);
}
function boards(){
 bothFill.setAttribute('aria-pressed',jointState((fillEnabled[1]?1:0)|(fillEnabled[2]?2:0)));
 for(const b of fillButtons)b.setAttribute('aria-pressed',String(fillEnabled[b.dataset.fill]));
 grid.classList.toggle('left-on',fillEnabled[1]&&!!(layerMask&1));
 grid.classList.toggle('right-on',fillEnabled[2]&&!!(layerMask&2));
}
for(const b of [...fillButtons,bothFill])b.onclick=()=>{
 if(b===bothFill)fillEnabled[1]=fillEnabled[2]=!(fillEnabled[1]&&fillEnabled[2]);
 else fillEnabled[b.dataset.fill]=!fillEnabled[b.dataset.fill];
 boards();paintLevel();scheduleZoom();scheduleSpace();save();
};
function setLayers(mask){
 layerMask=Number.isInteger(mask)&&mask>=0&&mask<=3?mask:3;
 bothLayers.setAttribute('aria-pressed',jointState(layerMask));
 bothFill.disabled=!layerMask;
 layerButtons.forEach((button,i)=>{
  const on=!!(layerMask&(1<<i));
  button.setAttribute('aria-pressed',String(on));
  fillButtons[i].disabled=!on;
 });
 boards();
 syncFrames();
}
function clearTableSelection(){
 clearHot();drag=false;anchor=end=-1;out.value='';
 grid.querySelectorAll('.marked').forEach(c=>c.classList.remove('marked'));
 const selection=window.getSelection();
 if(selection&&grid.contains(selection.anchorNode))selection.removeAllRanges();
 if(grid.contains(document.activeElement))document.activeElement.blur();
}
function applyLayers(mask){
 clearTableSelection();
 setLayers(mask);
 cells.forEach((cell,k)=>{if(k%N>=width&&k%N<main)draw(k)});
 renderFrames();
 save();
}
layerButtons.forEach((button,i)=>{
 const consume=bindFillGesture(button,controls.filter(c=>c.phase===(1<<i)).map(c=>c.fill));
 button.onclick=e=>{if(!consume(e))applyLayers(layerMask^(1<<i))};
});
const consumeAllFills=bindFillGesture(bothLayers,controls.map(c=>c.fill));
bothLayers.onclick=e=>{if(!consumeAllFills(e))applyLayers(layerMask===3?0:3)};
function key(k){
 const r=start+Math.floor(k/N),j=k%N;
 if(j>=width&&j<main)return centerPrefix(j-width)+(r+3);
 const c=j>=main?522+j-main:j;
 if(r>32)return level+'-'+letter(c)+(r+3);
 return (level*33+r)*35+(c>=522?c-500:c);
}
function value(k){
 if(Object.hasOwn(changes,key(k)))return changes[key(k)];
 if(k%N<width)return value(k+main);
 return base[k]??'';
}
function snapshot(){
 const state=shells?.snapshot();
 const shellState=state?{shellRadius:state.radius,shellEven:state.even,shellMenger:state.menger,shellFineScale:state.fineScale,shellOutline:state.outline,shellHoles:state.holes,shellContacts:state.contacts,shellOuter:state.includeOuter,shellMask:state.mask,shellHidden:state.hidden,shellSlice:state.slice,
  shellAxis:state.axis,shellOffset:state.offset,shellCorners:state.corners,shellCommon:state.common,shellCut:state.cut,shellFineOffset:state.fineOffset}:{};
 return {modelContent:{...shellState,level,rowLimit,hideLeft,visibleRows:rowFilter?[...rowFilter]:undefined,left:fillEnabled[1],right:fillEnabled[2],start,offset,boxMask,layerMask,frameMasks:[...frameMasks],stepMode,stepX,stepY,overview:!overview.hidden,centered:true,target,fold:!result.hidden,rule:rule.value,zoom,zx,zy,mode,lastSpatial:mode==='grid'?lastSpatial:mode,viewLocked,fixedScale,viewScale,diamondTurn,diamondBelow,viewTurn,shape,abcMask,faceMask,faceOutline,...numberPath?.snapshot(),...pyramidSearch?.snapshot(),fiveOpen,fiveRow:fiveRow||undefined,tallRows:tallRows||undefined,tallFilter:tallFilter??undefined,showAxes,yaw,pitch,roll,spinBasis:spinBasis?.flat(),spinPlane:selectedPlane?(selectedPlane.axis+1)*selectedPlane.sign:0,direction:exactView?.key,snapLine:exactView?.line,magnify,depth:layerGap,faceFills:faceFills.slice(),...toolState(),pan2:{...pan2},pan3:{...pan3},figureShift:figureShift.slice(),originSteps:originSteps.slice(),originLocked,picked,scroll:[scroller.scrollLeft,scroller.scrollTop]},privateContent:{changes}};
}
function currentBuild(){
 return {...snapshot(),gallery:gallerySnapshot()};
}
// Запоминаем параметры, без холстов и расчётных массивов. Правка таблицы
// создаёт новый объект changes, поэтому старый можно хранить по ссылке.
const redo=host.querySelector('#sq-redo'),buttonSizeField=host.querySelector('#sq-buttons');
const past=[],future=[];
let present=null,restoring=false,zoomUntil=0;
function historyState(){
 const {scroll,fold,overview,picked,...model}=snapshot().modelContent;
 return {model:JSON.stringify(model),scroll,changes,
  palette:JSON.stringify(kvPalette.snapshot()),font:kvFonts.snapshot(),size:buttonSizeField.value};
}
function historyUI(){
 undo.setAttribute('aria-disabled',String(!past.length));
 redo.setAttribute('aria-disabled',String(!future.length));
}
function rememberAction(wheel=false){
 if(!present||restoring||cutDrag||gapDrag||focusFace||!result.hidden||!overview.hidden)return;
 const next=historyState();
 if(next.model===present.model&&next.changes===present.changes&&
    next.palette===present.palette&&next.size===present.size&&next.font.face===present.font.face&&
    next.font.style===present.font.style){present.scroll=next.scroll;return}
 const now=performance.now();
 if(!wheel||now>=zoomUntil){
  past.push(present);
  if(past.length>20)past.shift();
 }
 zoomUntil=wheel?now+300:0;
 present=next;future.length=0;historyUI();
}
host.addEventListener('controlsready',()=>{syncModeButtons();present=historyState();historyUI()});
host.addEventListener('settingchange',()=>rememberAction());
function replay(forward){
 const from=forward?future:past,to=forward?past:future;
 if(!from.length||cutDrag||gapDrag||orbit||pinch||!result.hidden||!overview.hidden)return;
 pauseSpin();
 const state=from.pop(),focus=Number(document.activeElement?.dataset?.k??-1);
 to.push(present);zoomUntil=0;restoring=true;
 try{
  if(state.size!==present.size){
   buttonSizeField.value=state.size;
   buttonSizeField.dispatchEvent(new Event('change',{bubbles:true}));
  }
  if(state.font.face!==present.font.face||state.font.style!==present.font.style)kvFonts.restore(state.font);
  if(state.palette!==present.palette)kvPalette.restore(JSON.parse(state.palette));
  if(state.model!==present.model||state.changes!==present.changes){
   clearFace();clearTimeout(orbitTimer);orbitTimer=0;
   const gallery=gallerySnapshot(),selection=picked.slice();
   restore({modelContent:{...JSON.parse(state.model),picked:selection},privateContent:{changes:state.changes},gallery},false);
   if(mode==='grid'&&!zoom){
    scroller.scrollTo(...state.scroll);
    if(focus>=0&&cells[focus]&&available(focus))cells[focus].focus({preventScroll:true});
   }
  }
  host.dispatchEvent(new Event('positionsync'));
  present=historyState();historyUI();save();
 }finally{restoring=false}
}
undo.onclick=()=>replay(false);
redo.onclick=()=>replay(true);
window.addEventListener('keydown',e=>{
 if(!(e.ctrlKey||e.metaKey)||e.altKey||!['KeyZ','KeyY'].includes(e.code)||e.isComposing||
    e.target.closest?.('input,textarea,dialog')||!result.hidden||!overview.hidden)return;
 e.preventDefault();replay(e.code==='KeyY'||e.shiftKey);
});
function save(wheel=false){
 rememberAction(wheel===true);
 if(kvCatalog.initial)return;
 try{localStorage.setItem(stateKey,JSON.stringify(currentBuild()))}catch{}
}
host.querySelector('#sq-reload').onclick=()=>{save();location.reload()};
function clearHot(){
 hot?.classList.remove('box-start');
 hot=null;
}
function show(k){
 clearHot();
 if(k<0||!cells[k]||cells[k].textContent.trim()==='')return;
 const p=frames[k];
 if(p===undefined)return;
 hot=cells[p];
 hot.classList.add('box-start');
}
function available(k){return (!hideLeft||k%N>=width)&&!!cells[k]&&!cells[k].inert&&rowSelected(start+Math.floor(k/N))}
function draw(k){
 const cell=cells[k],c=k%N,unit=c>=width&&c<main;
 const phase=unit?Number(cell.dataset.line):0;
 const off=phase!==0&&!(layerMask&phase);
 const v=off?'':String(value(k));
 // Each 2×2 square spans the digit row and the row above it.
 const r=start+Math.floor(k/N);
 const span=unit&&r<rowLimit&&(layerMask&(3-phase))?r+1:off?0:r;
 const hidden=unit?v===''&&(c<width+mid-span||c>=width+mid+span):off;
 cell.classList.toggle('layer-hidden',hidden);
 cell.inert=off||hidden;
 if(cell.textContent!==v)cell.textContent=v;
 cell.classList.toggle('digit',v!==''&&k%N!==parity);
 if(unit){cell.toggleAttribute('data-zero',v==='0');cell.toggleAttribute('data-one',v==='1');unitBox(cell,k)}
}
function frame(p){
 [p,p+1,p+N,p+N+1].forEach((k,i)=>{
 const c=cells[k];
 c.style.setProperty(i<2?'--t':'--b','1px');
 c.style.setProperty(i%2?'--r':'--l','1px');
 if(frames[k]===undefined)frames[k]=p;
 });
}
// При N строках ширина равна 2N, по высоте учитываем дополнительный ряд 0.
// Бит находится в центре нижней левой четверти квадрата. Начало осей — центр поля.

// Разметка и счётчик сохраняются вместе с замком. Отражение может запросить
// даже тот уровень, который при фиксации был выключен в оригинале.
function frameLayout(){
 return {mid,units,rowLimit,stepMode,stepX,stepY,halfHeight};
}
function makeLayers(layout,count,method,masks,boards,last=layout.rowLimit){
 const {mid,halfHeight}=layout,list=[];
 sizes.forEach((size,i)=>{
  const mask=masks[i]&boards&phasesFor(size,layout)&~(classic?tableHidden[i]:0);
  if(!mask)return;
  const dots=[],groups=[[],[],[],[]];
  for(const {x,y,phase,band} of squares(size,mask,0,last,true,layout)){
   if(band.last>last)continue;
   const bit=toBit(count(x,y,size),size,method);
   if(bit===null)continue;
   const dot={x:x+bitSpan(size)/2-mid,y:y+size-bitSpan(size)/2-halfHeight,bit,phase,band};
   // Храним место бита до сдвига кадра и до разворота второй стенки.
   if(classic&&band.first<=5)dot.cell={x,y:y+size-bitSpan(size)};
   dots.push(dot);groups[2*(phase-1)+bit].push(dot);
  }
  if(dots.length)list.push({size,dots,groups});
 });
 return list;
}
// Та же выборка рамок и тот же вывод битов, что в таблице. Для каждого
// выведенного бита берём центр его четверти. В прямом 3D у всех уровней Z=0.
// Пустые места не порождают кубы. Совпадения разных размеров сохраняем.
function writeTableBits(size,boxes,count,hidden,draw,wash,numbering){
 const span=bitSpan(size);
 const output=frameWriter(size,span,!solidBits,(col,row,phase,bit,move,hit)=>{
  if(!(hidden&phase))draw(col,row,phase,bit,move,hit);
 });
 for(const {x,y,phase} of boxes){
  if(wash&&!(hidden&phase))wash(x,y);
  const bit=toBit(count(x,y,size),size);
  // Номер закреплён за исходной единицей до сдвига, следа и XOR.
  output.add(x,y+size-span,phase,bit,numbering&&bit&&!(hidden&phase)?++numbering.last:undefined);
 }
 output.finish();
}
function periodKey(){
 return JSON.stringify([rowLimit,level,stepMode,stepX,stepY,walk,frameRange,rule.value,shape,layerMask,
  frameMasks,tableHidden,solidBits,marksOnly,rowFilter&&[...rowFilter],changes]);
}
// Сравниваем состояния на каждом уровне точно, включая место, шахматку
// и значение бита. Отсутствие записи отличается от нуля.
function tablePeriod(){
 const saved=[allFrames,frameStep],count=sourceCounts();
 const begin=8-frameRange;
 let period=1,lead=0,any=false;
 try{
  allFrames=true;
  for(const [i,size] of sizes.entries()){
   const mask=visibleMask(i);
   if(!(mask&~tableHidden[i]))continue;
   const frames=[];
   for(frameStep=0;frameStep<8;frameStep++){
    const cells=[];
    writeTableBits(size,squares(size,mask,0,rowLimit),count,tableHidden[i],(x,y,phase,bit)=>{
     // Половина клетки — наименьший шаг. Поле имеет ширину до 1024 клеток.
     cells.push(((y*2)*4096+x*2)*8+2*phase+bit);
    });
    if(cells.length)any=true;
    frames.push(Uint32Array.from(cells).sort());
   }
   const same=(i,j)=>frames[i].length===frames[j].length&&frames[i].every((v,k)=>v===frames[j][k]);
   for(let k=0;k<begin;k++)if(!same(k,k+4))lead=Math.max(lead,k+1);
   // Периоды делят 4 или 8, общий период равен наибольшему.
   for(const length of [1,2,4,8]){
    if(length<period)continue;
    if(frames.slice(begin).every((_,k)=>same(begin+k,begin+(k+length)%frameRange))){
     period=length;break;
    }
   }
  }
 }finally{[allFrames,frameStep]=saved}
 return {period,lead,any};
}
if(periodButton)periodButton.onclick=()=>{
 stopStrobe();syncStrobe();
 const {period,lead,any}=tablePeriod();
 checkedPeriod=periodKey();
 periodResult.textContent=!any?'Пусто':period===1?'Без изм.'+(lead?' от '+(lead+1):''):
  period+'к · '+period/2+'с'+(lead?' · от '+(lead+1):'');
 periodResult.title=!any?'Нет видимых битов':period===1?'Без изменений'+(lead?' после '+lead+' шагов':''):
  'T = '+period+' '+(period===8?'кадров':'кадра')+' · '+period/2+' с'+(lead?' · с шага '+(lead+1):'');
};
function tableLayers(masks,boards,last=rowLimit,rhomb=false){
 const count=sourceCounts(),layers=[],numbering=tableCross()&&!comparisonEdition?{last:0}:null;
 for(const [i,size] of sizes.entries()){
  const mask=masks[i]&boards&phasesFor(size);
  if(!(mask&~tableHidden[i]))continue;
  const span=bitSpan(size),cubes=[];
  const rows=rhomb?new Map():null;
  const frameBox=numbering?{l:Infinity,r:-Infinity,t:Infinity,b:-Infinity}:null;
  writeTableBits(size,squares(size,mask,0,last),count,tableHidden[i],(x,y,phase,bit,move,hit)=>{
   if(y>=last+1)return;
   const band={first:Math.floor(y),last:Math.ceil(y+span)-1};
   if(rowFilter&&!visibleBandRow(band.first,band.last))return;
   const d={x:x+span/2-mid,y:y+span/2-halfHeight,z:0,phase,bit,band};
   if(move){d.move=move;if(hit)d.hit=hit}
   if(classic&&band.first<=5)d.cell={x,y};
   cubes.push(d);
  },frameBox?(x,y)=>{
   if(rows){
    const row=rows.get(y);
    if(row){row.l=Math.min(row.l,x);row.r=Math.max(row.r,x+size)}
    else rows.set(y,{l:x,r:x+size});
   }
   frameBox.l=Math.min(frameBox.l,x-mid);frameBox.r=Math.max(frameBox.r,x+size-mid);
   frameBox.t=Math.min(frameBox.t,y-halfHeight);frameBox.b=Math.max(frameBox.b,y+size-halfHeight);
  }:null,numbering);
  if(!cubes.length)continue;
  const layer={size,dots:cubes,cubes,partId:0,single:true,frameBox};
  if(rows){
   // Контур для вращения определяется рамками, включая все положения единиц.
   const points=[];
   for(const [y,{l,r}] of rows)for(const x of [l-mid,r-mid]){
    for(const v of [y-tableHeight()/2,y+size-tableHeight()/2])points.push([x,v],[x,-v]);
   }
   layer.rhombOutline=hull(points);
  }
  layers.push(layer);
 }
 return layers;
}
// Общая середина таблицы проходит через центр ряда N. Позиции верхней
// половины уже рассчитаны с учётом хода и XOR, как в drawZoom.
function completeRhomb({layers,centers}){
 const edges=sizes.map((size,i)=>(visibleMask(i)&~tableHidden[i])?bitSpan(size):0);
 let front=edges.reduce((sum,edge)=>sum+edge,0)/2;
 const depths=edges.map(edge=>{front-=edge;return front+edge/2});
 for(const layer of [...layers,...centers]){
  // Уровни уложены вплотную. Со стороны +Z порядок перекрытия как в таблице.
  const z=layer.rhombZ=depths[sizes.indexOf(layer.size)];
  const box=layer.frameBox;
  if(box){box.t-=rowLimit/2;box.b=-box.t}
  const dots=layer.dots,n=dots.length;
  for(let i=0;i<n;i++){
   const d=dots[i];
   d.y-=rowLimit/2;d.z=z;
   // Обе четверти внутри общего ряда остаются на месте, как в 2D.
   if(d.band.first<rowLimit)dots.push({x:d.x,y:-d.y,z,phase:d.phase,bit:d.bit,band:d.band,
    move:d.move,hit:d.hit,cell:d.cell,reflectedRow:true});
  }
 }
}
function volumeFromTable(rhomb=false){
 const key=[rhomb,allFrames,frameStep,walk,solidBits,markMask,marksOnly,...tableHidden].join('/');
 if(tableVolume?.key===key)return tableVolume;
 tableVolume={key,...tableSlice(rowLimit,rhomb)};
 if(rhomb)completeRhomb(tableVolume);
 return tableVolume;
}
function tableSlice(last,rhomb=false){
 const layers=tableLayers(frameMasks,layerMask,last,rhomb);
 // «0» отмечает все исходные ячейки, включая пустые. Эти точки
 // остаются отдельными от кубиков и не участвуют в подсчёте битов.
 const centers=[],mask=tableMarkMask();
 if(mask){
  const points=[];
  for(const {x,y,phase,band} of squares(1,mask,0,last)){
   points.push({x:x+.5-mid,y:y+.5-halfHeight,z:0,phase,band});
  }
  if(points.length)centers.push({size:1,cubes:points,dots:points,single:true,centersOnly:true,partId:0});
 }
 return {layers,centers};
}
// Для креста используем те же готовые строки, включая следы и совпадения
// кадропуска. Стенки получают общий бит на пересечении ровно один раз.
function wallsFromTable(layers){
 return layers.map(({size,dots,frameBox})=>{
  const groups=[[],[],[],[]];
  for(const d of dots)groups[2*(d.phase-1)+d.bit].push(d);
  return {size,dots,groups,frameBox};
 });
}
function spatialData(){
 if(tableCross()){
  const table=volumeFromTable();
  return table.walls??=wallsFromTable(table.layers);
 }
 if(!volumeData)volumeData=makeLayers(frameLayout(),sourceCounts(),rule.value,frameMasks,layerMask);
 return volumeData;
}
// В рамке [0,N)² каждая координата центра четверти равна N/4 или 3N/4.
// На кресте вправо в первой пирамиде означает +X, во второй −Z.
function frameShift(size,lower,q){
 const dx=(2*q.x-1)*size/4;
 return [dx,(lower?-1:1)*q.y*size/2,-dx];
}
// Отражение относительно n·p = offset. Все выбранные нормали сохраняют
// направления рёбер, поэтому после отражения куб остаётся осевым.
function reflectionFor(layers){
 const [a,b,c]=planes[planeName],factor=2/(a*a+b*b+c*c);
 let offset=0;
 if(planeEdge){
  let extreme=-Infinity;
  for(const layer of layers){
   const radius=cubeEdge(layer.size)*(Math.abs(a)+Math.abs(b)+Math.abs(c))/2;
   for(const p of layer.cubes){
    let edge=planeEdge*(a*p.x+b*p.y+c*p.z)+radius;
    if(!tableCross()&&movingLevel(layer.size)&&!layer.unitBlock){
     // По горизонтали и вертикали берём границы всех четырёх положений.
     const dy=p.lower?1:-1;
     edge+=layer.size/4*(planeEdge*b*dy+Math.abs(b)+Math.abs(a-c));
    }
    extreme=Math.max(extreme,edge);
   }
  }
  if(Number.isFinite(extreme))offset=planeEdge*extreme;
 }
 return (x,y,z)=>{
  const shift=factor*(offset-a*x-b*y-c*z);
  return [x+a*shift,y+b*shift,z+c*shift];
 };
}
// Кадропуск делит исходную клетку на четыре позиции с ребром 1/2.
// Сначала возвращаемся к центру клетки, затем раскладываем обе строки блока.
function unitBlockLayer(source){
 const dots=[],shift=allFrames?1/4:0;
 const row=source.dots;
 for(let start=0,end;start<row.length;start=end){
  end=start+1;
  while(end<row.length&&row[end].y===row[start].y)end++;
  const lower=!!row[start].lower;
  for(const pair of (lower?[[0,2],[3,1]]:[[3,1],[0,2]])){
   for(let i=start;i<end;i++){
    const d=row[i];
    for(const slot of pair){
     const q=quarters[slot];
     const x=d.x+shift+(2*q.x-1)/4;
     const y=d.y-shift+(lower?-1:1)*(2*q.y+1)/4;
     // Двигается только единица. Введённый вручную ноль остаётся внизу слева.
     // null обозначает свободное место, у него есть только каркас.
     const bit=slot===(d.bit?framePosition(1,d.phase):0)?d.bit:null;
     if(faceBits||bit===1)dots.push({x,y,bit,sourceBit:d.bit,phase:d.phase,band:d.band,lower,cell:d.cell});
    }
   }
  }
 }
 return {size:1,dots,unitBlock:true};
}
function extendLayer(layer){
 if(growDown&&layer.dots.length)layer=extendDown(layer);
 if(!tableCross()&&unitQuarters()&&layer.size===1)layer=unitBlockLayer(layer);
 crossCells(layer);
 return layer;
}
function extendDown(layer){
 const end=layer.frameBox?layer.frameBox.b-layer.size/4:layer.dots[layer.dots.length-1].y;
 const dots=layer.dots.slice();
 // Нижняя половина использует биты соответствующих верхних рядов.
 // Самый широкий ряд общий, поэтому начинаем с предпоследнего.
 for(let i=layer.dots.length-1;i>=0;i--){
  const d=layer.dots[i];
  const home=layer.frameBox&&d.move?d.y-quarters[framePosition(layer.size,d.phase)].y*layer.size/2:d.y;
  if(home<end)dots.push({...d,y:2*end-d.y,lower:true});
 }
 return {size:layer.size,dots,frameBox:layer.frameBox};
}
function construct(original){
 const slot=unitQuarters()?framePair(1):-1;
 if(!reflect&&!growDown&&slot<0){assembly=null;return original}
 if(assembly?.source===original&&assembly.slot===slot&&assembly.faceBits===faceBits)return assembly.list;
 const list=original.map(extendLayer);
 if(reflect&&mirrorBits&&mirrorBoards){
  const mirror=tableCross()?wallsFromTable(tableLayers(mirrorMasks,mirrorBoards)):
   makeLayers(frameLayout(),sourceCounts(),rule.value,mirrorMasks,mirrorBoards);
  const copies=mirror.map(extendLayer);
  const transform=reflectionFor(list.concat(copies));
  for(const layer of copies){
   const cubes=[];
   for(const d of layer.cubes){
    if(!(mirrorBits&(1<<(d.sourceBit??d.bit))))continue;
    const [x,y,z]=transform(d.x,d.y,d.z);
    cubes.push({x,y,z,phase:d.phase,bit:d.bit,band:d.band,lower:d.lower,cell:d.cell,sourceBit:d.sourceBit});
   }
   if(cubes.length)list.push({size:layer.size,dots:layer.dots,cubes,transform,mirrored:true,unitBlock:layer.unitBlock});
  }
 }
 assembly={source:original,slot,faceBits,list};
 return list;
}
// Первые четыре места — исходная часть, отражение и две достройки вниз.
// Далее идут пирамиды в порядке добавления. Сдвиг хранится в половинах клетки.
const partsToggle=host.querySelector('#sq-parts-toggle'),partsPanel=host.querySelector('#sq-parts');
const partsList=host.querySelector('#sq-parts-list'),partStatus=host.querySelector('#sq-parts-status');
const partNames=['Основа','Отражение','Достройка вниз','Отражение низа'];
let placements=[],fieldParts=new Map(),partId=0,partsOpen=false;
const placedCache=new WeakMap();
function placedLayer(source,id,phase,baseOnly=false){
 const [ix,iy,iz]=baseOnly?[0,0,0]:placements[id],lower=id===2||id===3;
 const moving=!tableCross()&&movingLevel(source.size)&&!source.branch&&!source.unitBlock;
 const frame=moving?framePosition(source.size,phase||1):0;
 let cache=placedCache.get(source);
 if(!cache){cache=new Map();placedCache.set(source,cache)}
 const key=4*(3*id+phase)+frame,old=cache.get(key);
 if(old&&old.ix===ix&&old.iy===iy&&old.iz===iz)return old.layer;
 const split=!baseOnly&&growDown&&!source.branch;
 const keep=d=>(!split||!!d.lower===lower)&&(!moving||d.bit)&&(!phase||d.phase===phase);
 const dots=split||moving?source.dots.filter(keep):source.dots;
 let cubes=crossCells(source);
 if(split||phase)cubes=cubes.filter(keep);
 let transform=source.transform;
 let frameOffsets=null;
 if(ix||iy||iz||moving){
  const shift=[ix/2,iy/2,iz/2];
  if(moving){
   const origin=source.transform?.(0,0,0);
   const offset=q=>{
    const v=frameShift(source.size,lower,q);
    return origin?source.transform(...v).map((n,i)=>n-origin[i]):v;
   };
   const corners=quarters.map(offset),here=corners[frame];
   frameOffsets=corners.map(point=>point.map((n,i)=>n-here[i]));
   for(let i=0;i<3;i++)shift[i]+=here[i];
  }
  const [dx,dy,dz]=shift;
  const add=(x,y,z)=>[x+dx,y+dy,z+dz];
  cubes=cubes.map(d=>({...d,x:d.x+dx,y:d.y+dy,z:d.z+dz}));
  transform=source.transform?(x,y,z)=>add(...source.transform(x,y,z)):add;
 }
 const layer={size:source.size,branch:source.branch,mirrored:source.mirrored,dots,cubes,transform,frameOffsets,partId:id,unitBlock:source.unitBlock};
 if(source.frameBox){
  const box=source.frameBox,end=box.b-source.size/4;
  layer.frameBox=lower?{...box,t:2*end-box.b,b:2*end-box.t}:box;
 }
 cache.set(key,{ix,iy,iz,layer});
 return layer;
}
function placedLayers(original,main){
 const items=new Map(),list=[];
 function add(source,id,phase=0){
  // Каждой шахматке нужен свой перенос только при разных позициях.
  // Гашение общих ячеек происходит после обоих переносов в xorFrames.
  if(!tableCross()&&!phase&&!source.branch&&!source.unitBlock&&framePosition(source.size,1)!==framePosition(source.size,2)){
   add(source,id,1);add(source,id,2);return;
  }
  const layer=placedLayer(source,id,phase);
  if(!layer.cubes.length)return;
  if(!items.has(id))items.set(id,{id,name:partNames[id]||'Пирамида '+(id-3),layers:[],step:2*cubeEdge(layer.size)});
  const item=items.get(id);
  item.layers.push(layer);item.step=Math.min(item.step,2*cubeEdge(layer.size));
  if(!placements[id][3])list.push(layer);
 }
 for(const layer of construct(original)){
  const id=layer.mirrored?1:0;
  add(layer,id);
  if(growDown)add(layer,id+2);
 }
 branches.forEach((layer,i)=>add(layer,i+4));
 if(main){
  fieldParts=items;
  if(!items.has(partId))partId=items.keys().next().value??0;
  if(partsOpen)syncPartList();
 }
 return list;
}
// На уровнях кадропуска складываем единицы по модулю 2 после отражений и
// перемещений, до проекции. Совпадение на экране не меняет биты.
const parityCache=new WeakMap(),partParityCache=new WeakMap();
const cell3D=(size,x,y,z)=>size+':'+x+','+y+','+z;
function xorFrames(layers,cache){
 const usesXor=layer=>movingLevel(layer.size)||layer.unitBlock;
 if(!layers.length||tableCross()&&frameStep===0)return layers;
 const first=layers.find(usesXor);
 if(!first)return layers;
 // Между двумя стенками одной исходной пирамиды повторного XOR нет.
 if(tableCross()&&layers.every(layer=>layer.partId===0))return layers;
 // Общий столбец одной пары уже объединён в crossCells. После переноса
 // и отражения проверяем также совпадения между разными построениями.
 if(first.unitBlock&&layers.length===1)return layers;
 const cached=cache.get(first);
 if(cached&&cached.filter===rowFilter&&cached.layers.length===layers.length&&
    layers.every((l,i)=>l===cached.layers[i]))return cached.result;
 const odd=new Map(),occupied=new Set();
 for(const layer of layers)if(usesXor(layer)){
  for(const d of layer.cubes){
   if(d.bit===null||!shownPoint(d))continue;
   const key=cell3D(layer.size,d.x,d.y,d.z);
   if(layer.unitBlock)occupied.add(key);
   if(!d.bit)continue;
   if(!odd.delete(key))odd.set(key,d);
  }
 }
 const placed=new Set();
 const result=[];
 for(const layer of layers){
  if(!usesXor(layer)){result.push(layer);continue}
  const live=new Set();
  const cubes=[];
  for(const d of layer.cubes){
   if(!shownPoint(d))continue;
   const key=cell3D(layer.size,d.x,d.y,d.z);
   if(odd.get(key)===d)cubes.push(d);
   else if((tableCross()||layer.unitBlock)&&!odd.has(key)&&!placed.has(key)){
    if(d.bit===null&&occupied.has(key))continue;
    // Ноль на месте погашенных единиц, пустота остаётся пустотой.
    placed.add(key);
    cubes.push(d.bit?{...d,bit:0}:d);
   }else continue;
   live.add(key);
  }
  if(cubes.length)result.push({...layer,cubes,live});
 }
 cache.set(first,{filter:rowFilter,layers,result});
 return result;
}
const partRows=new Map(),axisValues=[];
function openParts(on){
 partsOpen=on;
 partsToggle.setAttribute('aria-expanded',String(on));
 partsPanel.hidden=!on||partsToggle.hidden;
 if(on)partStatus.textContent='';
 scheduleSpace();
}
partsToggle.onclick=()=>openParts(!partsOpen);
partsPanel.addEventListener('previewparts',syncPartList);
host.querySelector('#sq-parts-close').onclick=()=>openParts(false);
function partAction(id,change){
 partId=id;partStatus.textContent='';
 change(placements[id]);
 clearFace();updatePartControls();scheduleSpace();save();
}
for(const [k,label] of [...'XYZ'].entries()){
 const line=document.createElement('div'),axis=document.createElement('b'),value=document.createElement('span');
 axis.textContent=label;line.style.setProperty('--c',['#ff9285','#8bea9b','#84c8ff'][k]);
 line.append(axis);axisValues.push(value);
 for(const dir of [-1,1]){
  const b=document.createElement('button');b.type='button';b.textContent=dir<0?'−':'+';
  b.setAttribute('aria-label','Сдвинуть по '+label+' на один шаг '+(dir<0?'назад':'вперёд'));
  b.onclick=()=>partAction(partId,pos=>{
   const next=pos[k]+dir*fieldParts.get(partId).step;
   if(Math.abs(next)<=2000000)pos[k]=next;
  });
  if(dir>0)line.append(value);
  line.append(b);
 }
 host.querySelector('#sq-parts-axes').append(line);
}
host.querySelector('#sq-part-reset').onclick=()=>partAction(partId,p=>p.fill(0,0,3));
host.querySelector('#sq-part-save').onclick=()=>{
 const item=fieldParts.get(partId);
 if(!item)return;
 try{
  const build=currentBuild(),m=build.modelContent;
  const slots=placements.slice(0,4).map((p,id)=>[...p.slice(0,3),Number(id!==partId)]);
  // Сохраняем исходные параметры для зависимых отражений и только выбранную ветвь.
  m.branches=partId>=4?branches[partId-4].spec.slice():[];
  if(partId>=4)slots.push([...placements[partId].slice(0,3),0]);
  m.placements=slots.flat();m.viewLocked=false;m.fixedScale=m.viewScale=0;m.magnify=1;m.pan3={x:0,y:0};m.figureShift=[0,0,0];m.originSteps=[0,0,0];
  const thumb=partRows.get(partId).canvas;
  paintPart(item,thumb);
  kvCatalog.savePart(item.name,build,thumb.toDataURL('image/webp',.8));
  partStatus.textContent='В каталоге · '+item.name;
 }catch{partStatus.textContent='Не удалось сохранить в каталоге'}
};
function paintPart(item,canvas){
 paintSpace({...cameraState(),canvas,partLayers:item.layers,pan3:{x:0,y:0},magnify:1});
}
function updatePartControls(){
 const selected=fieldParts.get(partId);
 host.querySelector('#sq-parts-edit').hidden=!selected;
 if(!selected){partStatus.textContent='Нет построений';return}
 for(const [id,{row,focus,eye}] of partRows){
  const hidden=!!placements[id][3];
  row.toggleAttribute('data-off',hidden);
  focus.setAttribute('aria-pressed',String(partId===id));
  eye.setAttribute('aria-label',(hidden?'Показать':'Скрыть')+' · '+fieldParts.get(id).name);
 }
 axisValues.forEach((el,i)=>el.textContent=String(placements[partId][i]/2).replace('.',','));
 if(!partStatus.textContent||partStatus.textContent.startsWith('Шаг')||partStatus.textContent==='Нет построений')
  partStatus.textContent='Шаг · '+String(selected.step/2).replace('.',',')+' · ребро меньшего куба';
}
function syncPartList(){
 for(const [id,entry] of partRows)if(!fieldParts.has(id)){entry.row.remove();partRows.delete(id)}
 for(const [id,item] of fieldParts){
  if(partRows.has(id))continue;
  const row=document.createElement('div'),canvas=document.createElement('canvas');
  const focus=document.createElement('button'),eye=document.createElement('button');
  focus.type=eye.type='button';canvas.mini=true;
  focus.append(canvas,item.name);
  focus.onclick=()=>{partId=id;partStatus.textContent='';updatePartControls()};
  eye.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M2 12Q12-3 22 12Q12 27 2 12Z"/><circle cx="12" cy="12" r="3"/><path class="sq-part-slash" d="M3 3L21 21"/></svg>';
  eye.onclick=()=>partAction(id,p=>p[3]=1-p[3]);
  row.append(focus,eye);partsList.append(row);
  partRows.set(id,{row,canvas,focus,eye});
 }
 updatePartControls();
 if(!orbit?.moved)queueParts();
}
let partFrame=0;
function queueParts(){
 if(partFrame||partsPanel.hidden||host.hasAttribute('data-zen'))return;
 partFrame=requestAnimationFrame(()=>{
  partFrame=0;
  if(partsPanel.hidden)return;
  const box=partsList.getBoundingClientRect();
  for(const [id,{canvas}] of partRows){
   const r=canvas.getBoundingClientRect();
   if(r.bottom>=box.top&&r.top<=box.bottom&&fieldParts.has(id))paintPart(fieldParts.get(id),canvas);
  }
 });
}
partsList.addEventListener('scroll',queueParts,{passive:true});
// Первые пять рядов используют те же биты и координаты, что и полное поле.
// Ракурс и выбор отдельного ряда в миниатюре не меняют основной фильтр.
const five=host.querySelector('#sq-five'),fiveToggle=host.querySelector('#sq-five-toggle');
const fiveCanvas=five?.querySelector('canvas'),fiveLabel=host.querySelector('#sq-five-label');
let fiveOpen,fiveRow=0,fiveFrame=0,fiveYaw=-.66,fivePitch=.52;
const fiveButtons=[];
// Адрес задают размер и угол выведенной ячейки, а не пиксель проекции.
// Обе стенки, переносы и отражения сохраняют ссылку на исходное место.
const fiveEditorCells=[],fiveZoomCells=[],fiveCancelled=new Map();
const fiveOutline=host.querySelector('#sq-five-outline'),fiveInfo=host.querySelector('#sq-five-info');
let fiveScene=null,fivePointer=null,fiveHoverFrame=0;
const cellKey=(size,x,y)=>size+'/'+x+'/'+y;
function fiveCellKey(layer,d){
 if(!d.cell)return null;
 const {size}=layer,{x,y}=d.cell;
 // У обычного креста и прямого 3D сдвиг уже сделан при выводе таблицы.
 if(!legacy103()||!movingLevel(size)||!(d.sourceBit??d.bit))return cellKey(size,x,y);
 const q=quarters[framePosition(size,d.phase)];
 return cellKey(size,x+q.x*bitSpan(size),y+q.y*bitSpan(size));
}
function clearFiveHover(){
 fivePointer=null;
 if(fiveOutline)fiveOutline.setAttribute('hidden','');
 if(fiveInfo)fiveInfo.hidden=true;
}
function refreshFiveHover(){
 if(!fivePointer||fiveHoverFrame)return;
 fiveHoverFrame=requestAnimationFrame(()=>{
  fiveHoverFrame=0;
  if(fivePointer)paintFiveHover(fivePointer);
 });
}
function fiveCubePath(layer,d,rect){
 const {ox,oy,scale,axes}=fiveScene;
 const edge=cubeEdge(layer.size)*scale;
 const x=rect.left+ox+scale*(d.x*axes[0][0]+d.y*axes[1][0]+d.z*axes[2][0]);
 const y=rect.top+oy+scale*(d.x*axes[0][1]+d.y*axes[1][1]+d.z*axes[2][1]);
 const t=section?sectionDepth(d,layer.size):Infinity;
 const border=section&&t<section.span/2-1e-9?sectionMesh(t,axes).outline:
  hull([-1,1].flatMap(sign=>squareFace(2,sign).map(p=>[projectPart(p,axes,0),projectPart(p,axes,1)])));
 return border.length?'M'+border.map(([u,v])=>(x+edge*u)+','+(y+edge*v)).join('L')+'Z':'';
}
function paintFiveHover(e){
 fiveOutline.setAttribute('hidden','');
 fiveInfo.hidden=true;
 if(mode!=='grid'||five.hidden||marksOnly||abcShape(shape)||host.hasAttribute('data-zen'))return;
 const fromCube=e.current===fiveCanvas;
 const surface=zoom?canvas:scroller;
 if(!fromCube&&surface!==e.current)return;
 const area=surface.getBoundingClientRect(),right=fiveCanvas.getBoundingClientRect();
 const cells=zoom?fiveZoomCells:fiveEditorCells;
 let key,bit,size,cell,best=Infinity;
 if(fromCube){
  const hit=fiveScene&&pickCubeFace(e,fiveCanvas,fiveScene);
  if(!hit||!hit.d.cell)return;
  key=fiveCellKey(hit.layer,hit.d);bit=hit.d.bit;size=hit.layer.size;
 }
 // При наложении уровней выбираем ближайший центр нарисованной цифры.
 for(const item of cells){
  if(fromCube&&key!==item.key)continue;
  const rect=item.digit?.getBoundingClientRect();
  const x=rect?rect.left+rect.width/2:area.left+item.x;
  const y=rect?rect.top+rect.height/2:area.top+item.y;
  const t=rect?Math.min(rect.width,rect.height):item.t;
  if(!t||x<area.left||x>area.right||y<area.top||y>area.bottom)continue;
  const dx=Math.abs(x-e.clientX),dy=Math.abs(y-e.clientY);
  if(!fromCube&&Math.max(dx,dy)>Math.max(3,t/2))continue;
  const score=dx*dx+dy*dy;
  if(score>best||score===best&&cell&&cell.t<=t)continue;
  best=score;cell={x,y,t,bit:item.bit};
  if(!fromCube){key=item.key;bit=item.bit;size=item.size}
 }
 if(!key)return;
 let path='',count=0,other;
 if(cell){
  const {x,y,t}=cell,r=Math.max(4,t/2);
  const left=Math.max(area.left,x-r),top=Math.max(area.top,y-r);
  path='M'+left+','+top+'H'+Math.min(area.right,x+r)+'V'+Math.min(area.bottom,y+r)+'H'+left+'Z';
 }
 if(fiveScene)for(const layer of fiveScene.list){
  if(layer.size!==size)continue;
  for(const d of layer.cubes){
   if(d.bit===null||fiveCellKey(layer,d)!==key||!keptCube(d,size))continue;
   path+=fiveCubePath(layer,d,right);count++;other=d.bit;
  }
 }
 if(!path)return;
 const cancelled=!count&&bit===1&&fiveCancelled.get(key);
 const ghost=cancelled&&fiveScene&&keptCube(cancelled.d,size)?
  fiveCubePath(cancelled.layer,cancelled.d,right):'';
 for(const stroke of fiveOutline.children){
  const dashed=stroke.hasAttribute('stroke-dasharray');
  stroke.setAttribute('d',dashed?ghost:path);
  if(dashed&&ghost)stroke.style.clipPath='inset('+right.top+'px '+(innerWidth-right.right)+'px '+(innerHeight-right.bottom)+'px '+right.left+'px)';
 }
 fiveOutline.removeAttribute('hidden');
 const status=cancelled?'1 ⊕ 1 = 0':
  !count?'Нет кубика в этом виде':!cell?'Ячейка вне видимой таблицы':
  cell.bit!==other?cell.bit+' → '+other:cell.bit+' · Кубиков в 3D '+count;
 fiveInfo.textContent=size+'×'+size+' · '+status;
 fiveInfo.hidden=false;
}
if(five){
 for(const surface of [canvas,scroller,fiveCanvas]){
  surface.addEventListener('pointermove',e=>{
   if(five.hidden||e.buttons||e.pointerType==='touch'){clearFiveHover();return}
   fivePointer={current:surface,clientX:e.clientX,clientY:e.clientY};
   refreshFiveHover();
  });
  for(const event of ['pointerleave','pointerdown','pointercancel'])surface.addEventListener(event,clearFiveHover);
 }
 scroller.addEventListener('scroll',refreshFiveHover,{passive:true});
 window.addEventListener('blur',clearFiveHover);
}
function syncFive(){
 if(!five)return;
 fiveToggle.hidden=mode!=='grid';
 five.hidden=mode!=='grid'||!(fiveOpen??legacy103());
 host.toggleAttribute('data-five',!five.hidden);
 fiveToggle.setAttribute('aria-pressed',String(!five.hidden));
 if(fiveRow>rowLimit||fiveRow&&!rowSelected(fiveRow))fiveRow=0;
 for(const node of grid.querySelectorAll('[data-source-row]')){
  node.toggleAttribute('data-five-row',!five.hidden&&fiveRow>0&&Number(node.dataset.sourceRow)===fiveRow);
 }
 if(five.hidden){clearFiveHover();return}
 const limit=Math.min(5,rowLimit);
 for(const [i,b] of fiveButtons.entries()){
  b.hidden=i>limit;
  b.disabled=i>0&&!rowSelected(i);
  b.setAttribute('aria-pressed',String(i===fiveRow));
 }
 const range=limit===1?'Все':'1–'+limit;
 if(fiveButtons[0].textContent!==range)fiveButtons[0].textContent=range;
 const name=legacy103()?'0.103':shape==='cross'?'Крест':shape==='center'?'Из центра':shape==='six'?'ABCDEF · 6':shape==='pyramid6'?'ABCDEF':'Таблица';
 const label='3D · '+name+' · '+(fiveRow?'Ряд '+fiveRow:limit===1?'Ряд 1':'Ряды 1–'+limit);
 if(fiveLabel.textContent===label)return;
 fiveLabel.textContent=label;
 fiveCanvas.setAttribute('aria-label',label+'. Единицы отмечены на гранях. Вращайте мышью или стрелками');
}
function scheduleFive(){
 if(!five||five.hidden||fiveFrame)return;
 fiveFrame=requestAnimationFrame(()=>{
  fiveFrame=0;
  if(mode!=='grid'||five.hidden||!fiveCanvas.clientWidth)return;
  syncFive();
  const ca=Math.cos(fiveYaw),sa=Math.sin(fiveYaw),ce=Math.cos(fivePitch),se=Math.sin(fivePitch);
  paintSpace({canvas:fiveCanvas,firstRows:Math.min(5,rowLimit),mode:'space',turn:0,
   spinBasis:[[ca,sa*se,sa*ce],[0,ce,-se],[-sa,ca*se,ca*ce]],pan3:{x:0,y:0},magnify:1});
  refreshFiveHover();
 });
}
if(five){
 const chooseRow=r=>{
  fiveRow=r===fiveRow?0:r;
  if(fiveRow&&zoom&&view){
   const {x0,y0,u,edge}=view,{w,h,heading}=bounds(zoom);
   const x=x0+mid*u,y=y0+(fiveRow+.5)*u;
   if(x<edge||x>w||y-u/2<heading||y+u/2>h+heading){
    anchorTable(mid,fiveRow+.5,(edge+w)/2,heading+h/2);
   }
  }else if(fiveRow&&!zoom){
   if(start){start=0;build()}
   grid.querySelector('[data-source-row="'+fiveRow+'"]')?.scrollIntoView({block:'nearest',inline:'nearest'});
  }
  syncFive();scheduleZoom();scheduleFive();save();
 };
 for(let i=0;i<=5;i++){
  const b=document.createElement('button');
  b.type='button';b.textContent=String(i);
  b.title=i?'Сопоставить ряд '+i+' с таблицей':'Все первые ряды';
  b.setAttribute('aria-label',b.title);
  b.onclick=()=>chooseRow(i);
  host.querySelector('#sq-five-rows').append(b);fiveButtons.push(b);
 }
 fiveToggle.onclick=host.querySelector('#sq-five-close').onclick=()=>{
  fiveOpen=five.hidden;syncFive();scheduleFive();scheduleZoom();save();
 };
 const reset=()=>{fiveYaw=-.66;fivePitch=.52;scheduleFive()};
 host.querySelector('#sq-five-reset').onclick=reset;
 fiveCanvas.ondblclick=reset;
 let dragFive=null;
 fiveCanvas.onpointerdown=e=>{
  if(e.button!==0||dragFive)return;
  dragFive={id:e.pointerId,x:e.clientX,y:e.clientY,a:fiveYaw,b:fivePitch};
  fiveCanvas.setPointerCapture(e.pointerId);
 };
 fiveCanvas.onpointermove=e=>{
  if(dragFive?.id!==e.pointerId)return;
  fiveYaw=dragFive.a+(e.clientX-dragFive.x)*.009;
  fivePitch=Math.max(-1.57,Math.min(1.57,dragFive.b-(e.clientY-dragFive.y)*.009));
  scheduleFive();
 };
 fiveCanvas.onlostpointercapture=()=>{dragFive=null};
 fiveCanvas.onkeydown=e=>{
  const delta={ArrowLeft:[-.14,0],ArrowRight:[.14,0],ArrowUp:[0,.14],ArrowDown:[0,-.14]}[e.key];
  if(!delta)return;
  e.preventDefault();e.stopPropagation();
  fiveYaw+=delta[0];fivePitch=Math.max(-1.57,Math.min(1.57,fivePitch+delta[1]));scheduleFive();
 };
 new ResizeObserver(scheduleFive).observe(fiveCanvas);
}
function scheduleSpace(){
 if(kvCatalog.premiere||analysisOpen())return;
 if(mode==='grid')scheduleFive();
 if(!result.hidden&&mapKind==='views')paintLevel();
 if(mode!=='grid'&&!flight)flight=requestAnimationFrame(()=>{
  flight=0;
  if(mode==='grid'||analysisOpen())return;
  paintSpace();
  // Привязываемся к оси и центру уже перерисованной сцены.
  if(spinWanted&&!spin&&!viewLocked&&!document.hidden&&!nesting.open&&!comparison?.open&&result.hidden&&overview.hidden&&
     !cutDrag&&!gapDrag&&!ringDrag&&!originDrag&&!numberDrag?.field.closest('#sq-origin')&&!(orbit?.moved&&!orbit.surface))startSpin();
 });
}
// На уровне 1×1 координаты уже относятся к центрам кубиков.
function crossX(layer,d){
 if(layer.single||tableCross()&&!layer.branch)return d.x;
 return d.x+(layer.size===1&&(!allFrames||layer.branch||layer.unitBlock)?0:layer.size/4);
}
// Обе стенки проходят через центр нижней левой четверти своей рамки.
// Меняются координаты бита в стенке, сами плоскости остаются неподвижными.
function crossColumn(layer){
 if(tableCross()&&!layer.single&&!layer.branch)return -layer.size/4;
 return layer.unitBlock?-1/4:0;
}
function crossPoint(layer,arm,x,y){
 if(layer.single)return [x,y,layer.rhombZ??0];
 const column=crossColumn(layer);
 return arm?[column,y,-x]:[x,y,-column];
}
function crossCells(layer){
 if(layer.cubes)return layer.cubes;
 const cubes=[];
 const column=crossColumn(layer);
 for(const d of layer.dots){
  if(!tableCross()&&showOnesOnBlack(layer.size)&&!layer.unitBlock&&!d.bit)continue;
  const x=crossX(layer,d);
  // В I общий бит уже взят из строки таблицы. В II действует XOR общих четвертей.
  // Пустая четверть остаётся каркасом, 0 ⊕ 0 и 1 ⊕ 1 дают ноль.
  const shared=layer.unitBlock&&x===column;
  const bit=shared&&d.bit!==null?0:d.bit;
  cubes.push({x,y:d.y,z:-column,phase:d.phase,bit,sourceBit:d.sourceBit,band:d.band,lower:d.lower,cell:d.cell,move:d.move,hit:d.hit});
  if(x!==column||(!tableCross()&&!layer.unitBlock&&movingLevel(layer.size)))cubes.push({x:column,y:d.y,z:-x,phase:d.phase,bit,sourceBit:d.sourceBit,band:d.band,lower:d.lower,cell:d.cell,move:d.move,hit:d.hit,arm:1});
 }
 return layer.cubes=cubes;
}
// Сечения исходного креста уровня 2. Как в камере «Сверху», +X идёт
// вправо, +Z вниз. Одна общая ячейка входит в обе строки осей.
function showRowCrosses(){
 return tableCross()&&!hideLeft&&!marksOnly&&!!(visibleMask(1)&~tableHidden[1]);
}
function crossRows(){
 if(rowCrossCache?.step===frameStep)return rowCrossCache.rows;
 const rows=new Map();
 const [layer]=tableLayers([0,frameMasks[1]],layerMask);
 if(layer){
  const origin=crossColumn({size:2});
  for(const d of crossCells({size:2,dots:layer.dots})){
   const r=d.band.first;
   let row=rows.get(r);
   if(!row)rows.set(r,row={radius:0,x:new Map(),z:new Map()});
   const x=d.x-origin,z=d.z+origin;
   row.radius=Math.max(row.radius,Math.abs(x),Math.abs(z));
   if(z===0)row.x.set(x,d);
   if(x===0)row.z.set(z,d);
  }
 }
 rowCrossCache={step:frameStep,rows};
 return rows;
}
function paintRowCross(ctx,row,x,y,w,h,rowHeight=h){
 const icon=Math.min(w*.25,rowHeight),col=(w-icon)/2,cy=y+h/2;
 ctx.save();
 ctx.fillStyle='#172635';ctx.fillRect(x,y,w,h);
 ctx.fillStyle='#304556';
 for(const dx of [icon,icon+col])ctx.fillRect(x+dx,y,1,h);
 ctx.textAlign='center';ctx.textBaseline='middle';
 if(!row){
  ctx.fillStyle='#afd6f5';ctx.font=kvFonts.canvas(Math.max(1,Math.min(12,h*.55)),600);
  for(const [i,label] of ['X →','Z ↓'].entries())ctx.fillText(label,x+icon+(i+.5)*col,cy,col-2);
  ctx.fillText(icon>=36?'2 · XZ':'2',x+icon/2,cy,icon);
  ctx.restore();return;
 }
 // В первых рядах сохраняем общий шаг, чтобы был виден рост креста.
 const radius=Math.max(row.radius,Math.min(rowLimit-1,5)),n=2*radius+1,cx=x+icon/2;
 const unit=Math.max(1,icon-4)/n,slot=(col-4)/n;
 ctx.fillStyle='#476175';
 const length=unit*(2*row.radius+1);
 ctx.fillRect(cx-length/2,cy-.5,length,1);
 ctx.fillRect(cx-.5,cy-length/2,1,length);
 for(const [i,axis] of [row.x,row.z].entries()){
  const start=x+icon+col*i+2;
  if(slot>=6&&h>=10){
   ctx.fillStyle='#647b91';
   for(let k=-row.radius;k<=row.radius;k++){
    if(!axis.has(k))ctx.fillRect(start+(radius+k+.5)*slot-1,cy-1,2,2);
   }
  }
  for(const [k,d] of axis){
   ctx.fillStyle=bitColor(2,d.phase,d.bit,kvPalette.original(2,d.phase).one);
   if(!i||k!==0){
    const side=Math.max(.6,unit*(d.bit ? .89 : .42));
    ctx.fillRect(cx+(i?0:k*unit)-side/2,cy+(i?k*unit:0)-side/2,side,side);
   }
   const pos=start+(radius+k+.5)*slot;
   if(slot>=6&&h>=10){
    ctx.font=kvFonts.canvas(Math.min(14,h*.65,slot*1.3),600);
    ctx.fillText(String(d.bit),pos,cy,slot);
   }else{
    const size=Math.min(h*.6,Math.max(.6,slot*.8));
    ctx.globalAlpha=d.bit?1:.35;
    ctx.fillRect(pos-size/2,cy-size/2,size,size);
    ctx.globalAlpha=1;
   }
  }
 }
 ctx.restore();
}
function renderRowCrosses(){
 const w=showRowCrosses()?Math.min(216,Math.floor(scroller.clientWidth*.34)):0;
 const h=parseFloat(getComputedStyle(host).getPropertyValue('--unit'));
 if(grid.dataset.crossWidth===String(w)&&grid.crossSource===rowCrossCache&&rowCrossCache?.step===frameStep)return;
 grid.dataset.crossWidth=w;
 grid.style.setProperty('--cross-width',w+'px');
 for(const old of grid.querySelectorAll('.sq-cross-row'))old.remove();
 if(!w||!h){grid.crossSource=null;return}
 const rows=crossRows(),ratio=Math.min(2,devicePixelRatio||1);
 grid.crossSource=rowCrossCache;
 // Заголовки осей живут в строке имён столбцов, даже если в ряду 0 уже есть биты.
 function addCross(cell,r,row){
  const item=document.createElement('canvas');
  item.className='sq-cross-row';item.width=w*ratio;item.height=h*ratio;
  const ctx=item.getContext('2d');ctx.scale(ratio,ratio);
  if(row){
   const text=axis=>Array.from({length:2*row.radius+1},(_,i)=>axis.get(i-row.radius)?.bit??'·').join('');
   item.title='Ряд '+r+' · X → '+text(row.x)+' · Z ↓ '+text(row.z);
   item.setAttribute('aria-label',item.title);
  }else item.setAttribute('aria-label','Уровень 2 · Вид сверху и биты X, Z');
  paintRowCross(ctx,row,0,0,w,h);
  cell.append(item);
 }
 addCross(grid.children[1].firstElementChild,null,null);
 for(const line of grid.querySelectorAll('[data-source-row]')){
  const r=Number(line.dataset.sourceRow),row=rows.get(r);
  if(row)addCross(line.firstElementChild,r,row);
 }
}
// Поворот вокруг луча зрения одинаков для кубов, слоёв и подписей.
function projectedAxes(state=cameraState()){
 const {mode,exactView}=state;
 if(exactView)return exactView.basis;
 if(mode==='space'&&state.spinBasis)return turnBasis(state.spinBasis,state.turn);
 const {ca,sa,ce,se}=camera(state);
 const basis=[[ca,sa*se,sa*ce],[0,ce,-se],[-sa,ca*se,ca*ce]];
 if(mode!=='space'||!roll)return turnBasis(basis,state.turn);
 const quarter=roll/(Math.PI/2),idx=(quarter%4+4)%4;
 const cos=Number.isInteger(quarter)?[1,0,-1,0][idx]:Math.cos(roll);
 const sin=Number.isInteger(quarter)?[0,1,0,-1][idx]:Math.sin(roll);
 return turnBasis(basis.map(([x,y,z])=>[x*cos-y*sin,x*sin+y*cos,z]),state.turn);
}
// Сдвиги в пикселях, независимо от вращения камеры и выбранной клетки.
// Сдвиг всей фигуры в единицах сетки, отдельно от прокрутки экрана
// и координат отдельных построений. Экватор — XZ, вверх по рядам идёт −Y.
const figureShift=[0,0,0];
const originSteps=[0,0,0],originFields=[...host.querySelectorAll('#sq-origin input')];
const originHandle=host.querySelector('#sq-origin-handle');
const originLock=host.querySelector('#sq-origin-lock'),originControls=host.querySelector('#sq-origin');
let originStep=.25,originDrag=null,originLocked=true;
function setOriginLock(locked){
 originLocked=locked;
 originHandle.hidden=originControls.hidden=locked;
 originLock.setAttribute('aria-pressed',String(locked));
 originLock.setAttribute('aria-expanded',String(!locked));
 originLock.setAttribute('aria-label',locked?'Разблокировать центр осей · Шаг ½ ребра':'Закрепить центр осей');
}
originLock.onclick=()=>{
 if(originDrag)finishOrigin(false);
 setOriginLock(!originLocked);
 if(!originLocked&&!showAxes){showAxes=true;zoomUI();scheduleSpace()}
 save();
};
function validOriginStep(v){
 return Number.isFinite(v)?Math.max(-4096,Math.min(4096,Math.sign(v)*Math.round(Math.abs(v)))):0;
}
function syncOrigin(){
 originFields.forEach((field,i)=>field.value=originSteps[i]);
}
function changeOrigin(axis,v){
 const n=validOriginStep(v);
 if(originSteps[axis]===n)return;
 pauseSpin();turnCycle=null;pendingSnap=null;focusFace=false;
 originSteps[axis]=n;
 if(!showAxes){showAxes=true;axesButton.setAttribute('aria-pressed','true')}
 scheduleSpace();
}
originFields.forEach((field,i)=>{
 field.oninput=()=>{if(Number.isInteger(field.valueAsNumber))changeOrigin(i,field.valueAsNumber)};
 field.onchange=()=>{
  if(Number.isFinite(field.valueAsNumber))changeOrigin(i,field.valueAsNumber);
  field.value=originSteps[i];save();
 };
 field.onkeydown=e=>{if(e.key==='Enter')field.blur()};
});
host.querySelector('#sq-origin-reset').onclick=()=>{
 for(let i=0;i<3;i++)changeOrigin(i,0);
 syncOrigin();save();
};
// Сначала выбираем направление по проекции жеста, затем держим одну ось.
originHandle.onpointerdown=e=>{
 const scene=faceScene||layerScene;
 if(originLocked||!e.isPrimary||e.button!==0||originDrag||ringDrag||orbit||pinch||!scene)return;
 e.preventDefault();pauseSpin();
 originDrag={id:e.pointerId,x:e.clientX,y:e.clientY,basis:projectedAxes(),scale:scene.scale};
 originHandle.setPointerCapture(e.pointerId);
 originHandle.toggleAttribute('data-grab',true);
};
originHandle.onpointermove=e=>{
 const g=originDrag;
 if(!g||g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(g.axis==null){
  if(Math.hypot(dx,dy)<(e.pointerType==='touch'?6:3))return;
  let best=-1;
  g.basis.forEach(([x,y],axis)=>{
   const length=Math.hypot(x,y);
   if(length<.01)return;
   const ratio=Math.abs(dx*x+dy*y)/length;
   if(ratio<=best)return;
   best=ratio;g.axis=axis;g.start=originSteps[axis];
   g.xUnit=x/length;g.yUnit=y/length;
   g.spacing=Math.max(e.pointerType==='touch'?8:3,g.scale*length*originStep);
  });
 }
 const distance=dx*g.xUnit+dy*g.yUnit;
 changeOrigin(g.axis,g.start+Math.sign(distance)*Math.round(Math.abs(distance)/g.spacing));
 syncOrigin();
};
function finishOrigin(cancel){
 const g=originDrag;
 if(!g)return;
 originDrag=null;
 if(cancel&&g.axis!=null)changeOrigin(g.axis,g.start);
 originHandle.removeAttribute('data-grab');
 if(originHandle.hasPointerCapture(g.id))originHandle.releasePointerCapture(g.id);
 syncOrigin();scheduleSpace();
 if(!cancel&&g.axis!=null)save();
}
originHandle.onpointerup=e=>{
 if(originDrag?.id!==e.pointerId)return;
 originHandle.onpointermove(e);finishOrigin(false);
};
originHandle.onpointercancel=originHandle.onlostpointercapture=()=>finishOrigin(true);
window.addEventListener('blur',()=>finishOrigin(true));
// Первая ячейка исходной стенки XY занимает [−1,0) × [1,2).
// В кадропуске её начальный бит в нижней левой четверти.
// Даже при фильтре рядов, отражении и гашении XOR начало не ищем
// среди оставшихся кубиков и не пересчитываем по текущей фазе.
function baseOrigin(){
 if(!cubeView())return figureShift.map(v=>-v);
 if(abcShape(shape)||shape==='single'&&tableRhomb)return [0,0,0];
 if(shape==='single')return [-1+bitSpan(1)/2,2-bitSpan(1)/2-halfHeight,0];
 const half=legacy103()&&unitQuarters()?1/4:bitSpan(1)/2;
 const point=crossPoint({size:1,unitBlock:unitQuarters()},0,-1+half,2-half-halfHeight);
 return point.map((v,i)=>v+(placements[0]?.[i]??0)/2);
}
function pyramidOrigin(){
 return baseOrigin().map((v,i)=>v+originSteps[i]*originStep);
}
function pivotAnchor(scene,basis,pivot){
 return scene&&[scene.ox,scene.oy].map((v,i)=>v+scene.scale*projectPart(pivot,basis,i));
}
function placeFigure(state,axes,scale,x,y){
 const [sx,sy]=state.canvas?[0,0]:[0,1].map(i=>scale*projectPart(figureShift,axes,i));
 const baseX=x+sx,baseY=y+sy;
 // При переносе не перехватываем якорь текущего автоматического вращения.
 const motion=orbit?.anchor?orbit:(ringDrag?.shift?spin:ringDrag||spin);
 if(!state.canvas&&motion?.anchor){
  const px=baseX+scale*projectPart(motion.pivot,axes,0);
  const py=baseY+scale*projectPart(motion.pivot,axes,1);
  if(motion.recenter){motion.anchor=[px,py];motion.recenter=false}
  state.pan3.x=motion.anchor[0]-px;state.pan3.y=motion.anchor[1]-py;
 }
 return {sx,sy,baseX,baseY};
}
function setFigureCoord(axis,value){
 const delta=value-figureShift[axis];
 if(!delta)return;
 figureShift[axis]=value;
 if(spin?.anchor){
  // Начало на верхнем бите перемещается вместе с исходной пирамидой.
  if(cubeView()){
   const basis=projectedAxes(),scene=faceScene||layerScene;
   if(scene)for(let i=0;i<2;i++)spin.anchor[i]+=delta*scene.scale*basis[axis][i];
  }else spin.pivot[axis]=originSteps[axis]*originStep-value;
 }
 scheduleSpace();
}
const pan3={x:0,y:0},pan2={x:0,y:0,left:0};
function centerField(pan,resetShift=true){
 pan.x=pan.y=0;
 if(pan===pan2)pan.left=0;
 else{
  if(resetShift){figureShift.fill(0);if(!originLocked){originSteps.fill(0);syncOrigin()}}
  if(spin?.anchor){spin.pivot=spinTarget(faceScene?.cutCenter).pivot;spin.recenter=true}
 }
}
const axisHits=[],planeBar=host.querySelector('#sq-axis-planes'),planeButtons=[];
let selectedPlane=null,selectedFace=null,layerScene=null;
function selectPlane(p){
 if(selectedPlane===p)return;
 pauseSpin();
 selectedPlane=p;
 syncSpin();scheduleSpace();
 for(const item of planeButtons)item.button.setAttribute('aria-pressed',String(p===item));
}
function faceNormal(face){
 return face.axis===3?section.n:planes[facePlanes[face.axis]].map(v=>v*face.sign);
}
function spinTarget(cutCenter){
 if(selectedFace){
  const {d,layer,center}=selectedFace;
  const pivot=[d.x,d.y,d.z].map((v,i)=>v+cubeEdge(layer.size)*center[i]);
  return {normal:faceNormal(selectedFace),pivot:originSteps.some(Boolean)?pyramidOrigin():pivot};
 }
 const origin=pyramidOrigin();
 if(selectedPlane)return {normal:faceNormal(selectedPlane),pivot:origin};
 return {normal:cubeView()&&section?section.n:planes[cutName],pivot:originSteps.some(Boolean)?origin:cutCenter||origin};
}
// Нормаль либо координатная, либо диагональ грани. Для первой допустимы
// четверть и пол-оборота, для второй только пол-оборота. Все операции точные.
function latticeTurn(x,y,z,n,quarter){
 const [a,b,c]=n;
 if(quarter){
  const t=a*x+b*y+c*z;
  return [a*t+b*z-c*y,b*t+c*x-a*z,c*t+a*y-b*x];
 }
 if(!a&&!b)return [-x,-y,z];
 if(!a&&!c)return [-x,y,-z];
 if(!b&&!c)return [x,-y,-z];
 if(!a)return [-x,b*c*z,b*c*y];
 if(!b)return [a*c*z,-y,a*c*x];
 return [a*b*y,a*b*x,-z];
}
function symmetryPeriod(list,n,pivot){
 const cross=cubeView(),cut=cross&&section;
 if(!list.length)return 360;
 // Одна точка может принадлежать нескольким совпавшим построениям.
 // Сравниваем кратности по слою, цвету, биту и метке, сохраняя реальные пропуски.
 let quarter=scalar(n,n)===1,any=false;
 const [px,py,pz]=pivot;
 const groups=new Map();
 list.forEach((layer,i)=>{
  if(!groups.has(layer.size))groups.set(layer.size,[]);
  groups.get(layer.size).push({layer,z0:(i-(list.length-1)/2)*layerGap});
 });
 // У ромба начинаем проверку симметрии с самых редких крупных кубиков.
 const bySize=list[0].rhombZ===undefined?groups:[...groups].reverse();
 for(const [size,layers] of bySize){
  const counts=new Map();
  const key=(x,y,z,kind)=>x+','+y+','+z+','+kind;
  function add(x,y,z,kind){
   const id=key(x-px,y-py,z-pz,kind);
   counts.set(id,(counts.get(id)||0)+1);
  }
  for(const {layer,z0} of layers){
   if(!cross){
    add(-mid,halfHeight,z0,'corner');add(mid,halfHeight,z0,'corner');add(0,-halfHeight,z0,'corner');
   }
   for(const d of cross?layer.cubes:layer.dots){
    if(d.bit===null||!shownPoint(d))continue;
    if(cut){
     const t=sectionDepth(d,size);
     if(marksOnly?t<0:t<=-cut.span/2)continue;
     if(!marksOnly&&t<cut.span/2&&scalar(n,cut.n)**2!==scalar(n,n)*scalar(cut.n,cut.n))return 360;
    }
    const tint=d.tint??constructionTint(layer.mirrored,d.lower,d.phase,d.branch);
    const mark=hasMark(d.phase,layer.mirrored);
    const kind=(tint||d.phase)+':'+(marksOnly?'':d.bit+':'+faceFill(size,d.phase))+':'+Number(mark);
    add(d.x,d.y,cross?d.z:z0,kind);
   }
  }
  if(!counts.size)continue;
  any=true;
  for(const [id,count] of counts){
   const [x,y,z,kind]=id.split(',');
   const same=q=>counts.get(key(...latticeTurn(+x,+y,+z,n,q),kind))===count;
   if(!same(false))return 360;
   if(quarter&&!same(true))quarter=false;
  }
 }
 return !any?360:quarter?90:180;
}
function updatePeriod(list,pivot){
 if(cutDrag||gapDrag||ringDrag?.shift||mode==='grid')return;
 const {normal:n,pivot:center}=spinTarget(pivot);
 const key=[shape,layerGap,...n,...center,cutOn,cutName,cutShift,cutBase,cutSide,marksOnly,markMask,mirrorMarks,growSingle,...buildTints,...faceFills].join('/');
 if(periodCache?.key===key&&periodCache.rows===rowFilter&&list.length===periodCache.list.length&&
    list.every((l,i)=>l===periodCache.list[i]))return;
 // Изменение построения может сдвинуть центр сечения.
 if(spin&&!spin.single&&center.some((v,i)=>v!==spin.pivot[i]))pauseSpin();
 periodCache={key,rows:rowFilter,list};
 period=symmetryPeriod(list,n,center);
 syncSpeed();
}
function displaySpeed(value){
 const max=Number(spinSpeed.max);
 const speed=Number.isFinite(value)?Math.max(-max,Math.min(max,value)):0;
 speedScale.style.setProperty('--mark',(50+50*speed/max)+'%');
}
function syncSpeed(){
 stepModeButton.setAttribute('aria-pressed',String(steppedSpin));
 stepModeButton.setAttribute('aria-label','Равные шаги · '+subdivisions+' на '+period+'° · '+subdivisions*(360/period)+' за оборот');
 const discrete=perFrame;
 // В режиме °/с шкала рассчитана на 60 кадров/с. Точное совпадение привязано к кадру.
 const max=2*period*(discrete?1:60);
 spinSpeed.min=-max;spinSpeed.max=max;spinSpeed.step=discrete?period:1;
 degreesPerSecond=Math.max(-120*period,Math.min(120*period,degreesPerSecond));
 spinSpeed.value=discrete?frameSteps*period:degreesPerSecond;
 for(const b of speedArrows){
  const direction=Number(b.dataset.speedDelta);
  b.setAttribute('aria-label',(direction<0?'Уменьшить':'Увеличить')+' скорость вращения на '+(discrete?period+'° за кадр':'1°/с'));
  b.setAttribute('aria-disabled',String(direction*spinSpeed.valueAsNumber>=max));
 }
 displaySpeed(spinSpeed.valueAsNumber);
 spinSpeed.setAttribute('aria-label',discrete?'Градусов за кадр, шаг '+period+'°, минус меняет направление':
   'Градусов в секунду, до '+max+' при 60 кадрах/с. Минус меняет направление');
 spinUnit.textContent=discrete?'°/к':'°/с';
 spinUnit.setAttribute('aria-pressed',String(discrete));
 spinUnit.setAttribute('aria-label',discrete?'Перейти к градусам в секунду':'Дискретно · градусы за кадр');
 spinStep.textContent=((frameSteps||degreesPerSecond)<0?'↶':'↷')+'\n'+period+'°';
 spinStep.setAttribute('aria-label','Один шаг симметрии · '+period+'°');
 for(const b of waves){
  const i=Number(b.dataset.wave);
  b.textContent=(i===1?'I':'II')+'\n'+i*period+'°';
  b.toggleAttribute('data-current',Math.abs(frameSteps)===i);
  b.setAttribute('aria-label',(i===1?'Первая':'Вторая')+' стоячая волна · '+i*period+'° за кадр');
 }
 syncSpin();
}
function spinEnabled(){return spinWanted&&!!(frameSteps||degreesPerSecond)}
function syncSpin(){
 const active=spinEnabled();
 const name=selectedFace?'выбранной грани':selectedPlane?facePlanes[selectedPlane.axis]:cutName;
 spinButton.setAttribute('aria-label',(active?'Остановить вращение':'Вращать вокруг нормали к '+name)+(perFrame?' · Дискретно, градусов за кадр':' · Скорость в градусах в секунду'));
 spinButton.setAttribute('aria-pressed',String(active));
 spinButton.textContent=active?'Ⅱ':'↻';
}
function pauseSpin(){
 if(!spin)return;
 cancelAnimationFrame(spin.frame);spin=null;scheduleSpace();
}
function toggleSpin(){
 if(viewLocked||mode==='grid')return;
 spinWanted=!spinEnabled();
 if(spinWanted){
  if(!frameSteps&&!degreesPerSecond){
   if(perFrame)frameSteps=1;else degreesPerSecond=lastSpeed;
   syncSpeed();
  }
  scheduleSpace();
 }else pauseSpin();
 syncSpin();save();
}
function syncBasisAngles(rotated){
 const [X,Y,Z]=rotated,h=Math.hypot(X[2],Z[2]);
 pitch=Math.atan2(-Y[2],h);
 yaw=h<1e-10?0:Math.atan2(X[2],Z[2]);
 roll=h<1e-10?Math.atan2(X[1],X[0]):Math.atan2(-Y[0],Y[1]);
}
function spinTick(now){
 if(!spin)return;
 const g=spin;
 const step=g.single||frameSteps;
 const stepped=steppedSpin&&!g.single&&!g.degrees;
 if(stepped){
  // Только целый номер положения. При медленной отрисовке показываем
  // каждую позицию подряд, даже когда за кадр прошло несколько шагов.
  const count=subdivisions*(360/period);
  if(g.count!==count){
   g.count=count;g.index=0;g.progress=0;
   g.basis=spinBasis;
   g.projected=g.axis.map((_,i)=>projectPart(g.axis,g.basis,i));
  }
  g.progress+=Math.max(0,now-g.time)*Math.abs(degreesPerSecond)*count/360000;
  g.time=now;
  if(g.progress<1){g.frame=requestAnimationFrame(spinTick);return}
  g.progress%=1;
  g.index=(g.index+Math.sign(degreesPerSecond)+count)%count;
  g.turn=g.index*360/count;
 }else if(g.degrees)g.turn=(g.turn+g.degrees+360)%360;
 else if(step)g.turn=(g.turn+step*period)%360;
 else{
  const delta=Math.max(0,now-g.time)*degreesPerSecond/1000;
  g.angle=(g.angle+Math.max(-2*period,Math.min(2*period,delta))*Math.PI/180)%(2*Math.PI);
 }
 g.time=now;
 // Поворачиваем исходный базис вокруг нормали в координатах модели.
 // Счёт от начального положения исключает накопление ошибки при полных оборотах.
 // Для произвольного угла и диагональной нормали нужна полная формула вращения.
 const general=(stepped||g.degrees)&&g.turn%(scalar(g.normal,g.normal)>1?180:90)!==0;
 const angle=general?g.turn*Math.PI/180:g.angle;
 const [c,s]=general&&Number.isInteger(g.turn)?turnTrig(g.turn/90):[Math.cos(angle),Math.sin(angle)],n=g.axis;
 const rotated=g.basis.map((row,i)=>{
  const j=(i+1)%3,k=(i+2)%3;
  return row.map((v,d)=>c*v+s*(n[k]*g.basis[j][d]-n[j]*g.basis[k][d])+(1-c)*n[i]*g.projected[d]);
 });
 // В дискретном режиме меняем знаки и переставляем оси без накопления погрешности.
 if(g.turn&&!general){
  // Базис камеры поворачивается обратно относительно точек модели.
  const dir=g.turn===90||g.turn===-270?g.normal.map(x=>-x):g.normal;
  for(let j=0;j<3;j++){
   const [x,y,z]=latticeTurn(rotated[0][j],rotated[1][j],rotated[2][j],dir,Math.abs(g.turn)!==180);
   rotated[0][j]=x;rotated[1][j]=y;rotated[2][j]=z;
  }
 }
 // Начальный ракурс возвращаем непосредственно из базиса начала цикла.
 spinBasis=stepped&&!g.index?g.basis:rotated;
 turnCycle=g.degrees&&g.turn?{normal:g.normal,basis:g.basis,turn:g.turn,output:rotated}:null;
 syncBasisAngles(spinBasis);
 if(!flight||g.single)paintSpace();
 if(g.single){pauseSpin();save();return}
 if(spin===g)g.frame=requestAnimationFrame(spinTick);
}
function startSpin(single=0,degrees=0){
 if(viewLocked)return;
 if(!single&&!frameSteps&&!degreesPerSecond)return;
 const {normal,pivot}=spinTarget(faceScene?.cutCenter);
 const length=Math.hypot(...normal),axis=normal.map(v=>v/length),current=projectedAxes();
 // Суммируем шаги в целых градусах и всегда вращаем исходный базис.
 const cycle=degrees&&turnCycle?.output===current&&normal.every((v,i)=>v===turnCycle.normal[i])?turnCycle:null;
 const basis=cycle?.basis??current;
 const scene=cubeView()?faceScene:layerScene;
 const anchor=pivotAnchor(scene,current,pivot);
 pendingSnap=null;focusFace=false;
 spin={axis,basis,normal,single,degrees,turn:cycle?.turn??0,projected:axis.map((_,i)=>projectPart(axis,basis,i)),angle:0,pivot,anchor};
 keepViewScale();
 spin.time=performance.now();
 spinBasis=current;exactView=null;viewTurn=0;mode='space';syncSpin();zoomUI();
 if(single)spinTick(spin.time);
 else spin.frame=requestAnimationFrame(spinTick);
}
spinButton.onclick=toggleSpin;
stepModeButton.onclick=()=>{
 pauseSpin();
 steppedSpin=!steppedSpin;
 if(steppedSpin&&perFrame){
  degreesPerSecond=Math.sign(frameSteps)*(Math.abs(degreesPerSecond)||30);
  frameSteps=0;perFrame=false;
 }
 commitSpeed();
};
stepCount.onchange=()=>{
 if(stepCount.value&&stepCount.validity.valid&&stepCount.valueAsNumber!==subdivisions){
  subdivisions=stepCount.valueAsNumber;
  if(steppedSpin)pauseSpin();
  commitSpeed();
 }
 stepCount.value=subdivisions;
};
stepCount.onkeydown=e=>{if(e.key==='Enter')stepCount.blur()};
spinUnit.onclick=()=>{
 pauseSpin();
 steppedSpin=false;
 const sign=Math.sign(frameSteps||degreesPerSecond)||1;
 if(frameSteps)degreesPerSecond=sign*(Math.abs(degreesPerSecond)||30);
 perFrame=!perFrame;
 frameSteps=perFrame?sign:0;
 commitSpeed();
};
function commitSpeed(){
 if(!frameSteps&&degreesPerSecond)lastSpeed=degreesPerSecond;
 if(!frameSteps&&!degreesPerSecond)pauseSpin();
 else if(spinWanted&&!spin)scheduleSpace();
 syncSpeed();save();
}
function changeSpeed(value,discrete){
 perFrame=discrete;
 if(discrete&&value)frameSteps=Math.sign(value)*(Math.abs(value)>=period*1.5?2:1);
 else{
  frameSteps=0;degreesPerSecond=value;
 }
}
spinSpeed.oninput=()=>displaySpeed(spinSpeed.valueAsNumber);
spinSpeed.onchange=()=>{
 const v=spinSpeed.valueAsNumber;
 if(Number.isInteger(v))changeSpeed(Math.max(Number(spinSpeed.min),Math.min(Number(spinSpeed.max),v)),perFrame);
 commitSpeed();
};
spinSpeed.onkeydown=e=>{if(e.key==='Enter')spinSpeed.blur()};
function stepSpeed(direction){
 if(speedDrag)return;
 const value=spinSpeed.valueAsNumber;
 const base=Number.isInteger(value)?value:(perFrame?frameSteps*period:degreesPerSecond);
 const next=Math.max(Number(spinSpeed.min),Math.min(Number(spinSpeed.max),base+direction*Number(spinSpeed.step)));
 if(next===value&&value===(perFrame?frameSteps*period:degreesPerSecond))return;
 changeSpeed(next,perFrame);
 commitSpeed();
}
for(const b of speedArrows)b.onclick=()=>stepSpeed(Number(b.dataset.speedDelta));
window.addEventListener('keydown',e=>{
 if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||e.shiftKey||speedDrag||
    mode==='grid'||!result.hidden||!overview.hidden||host.querySelector('dialog[open]'))return;
 const direction=e.key==='ArrowLeft'?-1:e.key==='ArrowRight'?1:0;
 if(!direction||e.target===stepCount)return;
 const field=e.target===document.body||e.target===volume||e.target===space;
 if(!field&&!e.target.closest?.('#sq-spin-tools,#sq-rotation-toggle'))return;
 if(field&&host.querySelector('#sq-rotation-panel').hidden)return;
 e.preventDefault();
 stepSpeed(direction);
});
// Показатели шага и волн входят в общую шкалу, у них нет команды по клику.
speedScale.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||speedDrag||e.altKey)return;
 e.stopPropagation();e.preventDefault();
 suppressSpeedClick=false;
 const key=e.target.closest('button,input')||speedScale;
 if(document.activeElement!==key&&host.contains(document.activeElement))document.activeElement.blur();
 const r=speedScale.getBoundingClientRect();
 speedDrag={id:e.pointerId,key,x:e.clientX,y:e.clientY,left:r.left,width:r.width,discrete:perFrame,
  initial:degreesPerSecond,steps:frameSteps,threshold:e.pointerType==='touch'?7:4};
 key.setPointerCapture(e.pointerId);
};
function dragSpeed(e){
 const d=speedDrag;
 if(!d||d.id!==e.pointerId)return;
 const dx=e.clientX-d.x,dy=d.y-e.clientY;
 if(!d.axis){
  if(Math.max(Math.abs(dx),Math.abs(dy))<d.threshold)return;
  d.axis=Math.abs(dy)>Math.abs(dx)?'y':'x';
 }
 suppressSpeedClick=true;
 speedScale.setAttribute('data-dragging','');
 const delta=e.clientX-d.left-d.width/2;
 const fraction=Math.max(-1,Math.min(1,2*delta/d.width));
 const max=2*period*(d.discrete?1:60);
 const step=d.discrete?period:1;
 // Горизонталь задаёт позицию на шкале, вертикаль уточняет число по шагам.
 const start=d.discrete?d.steps*period:d.initial;
 const value=d.axis==='y'?Math.max(-max,Math.min(max,start+Math.trunc(dy/d.threshold)*step)):
  Math.abs(delta)<2?0:Math.sign(fraction)*Math.round(Math.abs(fraction)*max/step)*step;
 if(d.discrete&&value)degreesPerSecond=d.initial;
 changeSpeed(value,d.discrete);syncSpeed();
}
function finishSpeed(e){
 const d=speedDrag;
 if(!d||e.pointerId!=null&&d.id!==e.pointerId)return;
 const commit=e.type==='pointerup';
 if(commit)dragSpeed(e);
 speedDrag=null;
 speedScale.removeAttribute('data-dragging');
 if(d.key.hasPointerCapture(d.id))d.key.releasePointerCapture(d.id);
 if(commit&&(d.axis||d.key!==spinSpeed))speedScale.focus({preventScroll:true});
 if(!d.axis){
  if(commit&&d.key===spinSpeed){spinSpeed.focus({preventScroll:true});spinSpeed.select()}
  return;
 }
 if(!commit){degreesPerSecond=d.initial;frameSteps=d.steps;syncSpeed()}
 else commitSpeed();
}
speedScale.onpointermove=dragSpeed;
speedScale.onpointerup=speedScale.onpointercancel=speedScale.onlostpointercapture=finishSpeed;
window.addEventListener('blur',finishSpeed);
speedScale.addEventListener('click',e=>{
 if(e.detail&&suppressSpeedClick){e.preventDefault();e.stopImmediatePropagation()}
 suppressSpeedClick=false;
},true);
document.addEventListener('visibilitychange',()=>{
 if(document.hidden){pauseSpin();if(spinWanted)save()}
 else if(spinWanted)scheduleSpace();
});
for(const [axis,name] of [...'XYZ'].entries())for(const sign of [-1,1]){
 const button=document.createElement('button'),item={axis,sign,button};
 const label=(sign>0?'+':'−')+name;
 button.type='button';button.toggleAttribute('data-negative',sign<0);
 button.setAttribute('aria-label',label+' · '+facePlanes[axis]+' · Выделить, повторно — вид на плоскость. С параллельной гранью — вид сбоку');button.setAttribute('aria-pressed','false');
 button.innerHTML='<svg viewBox="0 0 40 40" aria-hidden="true"><path/></svg><span>'+label+'</span>';
 button.onclick=()=>{
  lastTap=null;
  if(selectedPlane===item){
   if(viewLocked)return;
   centerField(pan3,false);switchMode(normalViews[axis][Number(sign>0)]);return;
  }
  selectPlane(item);layFace();save();
 };
 planeBar.append(button);planeButtons.push(item);
}
// Три больших круга единичной сферы. У каждого своя нормаль и своя
// координатная плоскость. Проекция та же, что у основной модели.
const rings=host.querySelector('#sq-rings'),ringSvg=rings.querySelector('svg');
const ringInfo=rings.querySelector('.ring-info');
let ringDrag=null;
const ringParts=[...'XYZ'].map((name,i)=>{
 const color=['#ff897e','#82e3a8','#7cc6ff'][i];
 function path(group){
  const p=document.createElementNS(ringSvg.namespaceURI,'path');
  p.style.color=color;p.dataset.ring=i;
  ringSvg.querySelector('.ring-'+group).append(p);
  return p;
 }
 const key=presets.find(b=>b.dataset.mode===['side','top','front'][i]);
 key.dataset.ring=i;key.dataset.axis=name+'/'+facePlanes[i];
 key.style.setProperty('--axis-ink',color);
 const back=path('back'),front=path('front');
 function hit(arc){
  const area=arc.cloneNode();
  area.classList.add('ring-hit');arc.parentNode.prepend(area);
  return area;
 }
 return {back,front,backHit:hit(back),frontHit:hit(front),plane:path('planes'),key};
});
// Наконечники вынесены за окружности. Совпавшие в проекции направления
// показываем на разных концах осей. За одну протяжку меняется одна координата.
const moveArrows=ringParts.map(({key},i)=>{
 const arrow=document.createElementNS(ringSvg.namespaceURI,'g');
 arrow.dataset.move=i;arrow.style.color=key.style.getPropertyValue('--axis-ink');
 arrow.innerHTML='<path class="move-line" d="M30 0H82"/><path class="move-tip" d="M68 -7L84 0 68 7 71 0Z"/><circle cx="84" r="18"/><text x="0" y="0"></text>';
 ringSvg.querySelector('.ring-move').append(arrow);
 return arrow;
});
function paintMoveArrows(axes){
 const used=[];
 for(const i of [1,0,2]){
  const arrow=moveArrows[i],[x,y,z]=axes[i],len=Math.hypot(x,y);
  let sign=i===1?-1:1;
  let u=sign*x/(len||1),v=sign*y/(len||1);
  const depth=len<.01;
  if(depth){
   // Ось видна с торца. Выносим ручку глубины между другими осями.
   const a=axes[(i+1)%3],b=axes[(i+2)%3],size=Math.hypot(a[0]+b[0],a[1]+b[1]);
   u=(a[0]+b[0])/size;v=(a[1]+b[1])/size;
   sign=z>0?1:-1;
  }else if(used.some(([p,q])=>u*p+v*q>.91)){
   sign=-sign;u=-u;v=-v;
  }
  used.push([u,v]);
  const angle=Math.atan2(v,u)*180/Math.PI;
  arrow.setAttribute('transform','rotate('+angle+')');
  arrow.toggleAttribute('data-depth',depth);
  const label=arrow.querySelector('text');
  label.setAttribute('transform','translate('+(depth?84:93)+' 0) rotate('+(-angle)+')');
  label.textContent=(depth?'⊙':sign>0?'+':'−')+'XYZ'[i];
  arrow.dragVector=depth?[0,-sign]:[x/len,y/len];
 }
}
// Ребро кубика равно стороне бита в таблице. Номер остановки целый: чётный —
// центр, нечётный — граница. Уровень берём до гашения единиц.
function figureStep(layers){
 return layers.reduce((step,l)=>Math.min(step,cubeEdge(l.size)/2),Infinity);
}
function moveInfo(axis){
 highlightControl(axis==null?null:moveArrows[axis]);
 if(axis==null){ringInfo.textContent='';return}
 const scene=cubeView()?faceScene:layerScene;
 const step=ringDrag?.shift?ringDrag.step:scene?.shiftStep;
 const position=figureShift[axis],index=position/step;
 const stop=Number.isInteger(index)?(index%2?'граница':'центр'):'сдвиг';
 const value=position.toLocaleString('ru-RU',{maximumFractionDigits:2});
 ringInfo.textContent='XYZ'[axis]+' · '+value+' · '+stop+(moveArrows[axis].hasAttribute('data-depth')?' ↕':'');
}
function startFigureDrag(e,arrow){
 const scene=cubeView()?faceScene:layerScene;
 if(!scene?.scale||!Number.isFinite(scene.shiftStep)||!arrow.dragVector)return;
 const axis=+arrow.dataset.move,[u,v]=arrow.dragVector;
 const length=Math.hypot(...projectedAxes()[axis].slice(0,2));
 const step=scene.shiftStep;
 // На мелком масштабе и при виде почти вдоль оси оставляем место
 // для выбора каждой остановки пальцем или мышью.
 const pixels=Math.max(e.pointerType==='touch'?8:4,step*scene.scale*(length<.01?1:length));
 ringDrag={shift:true,axis,id:e.pointerId,x:e.clientX,y:e.clientY,u,v,pixels,step,start:figureShift[axis]};
 rings.setPointerCapture(e.pointerId);
 moveInfo(axis);
}
function dragFigure(e,g){
 const distance=(e.clientX-g.x)*g.u+(e.clientY-g.y)*g.v;
 if(!g.moved&&Math.abs(distance)<(e.pointerType==='touch'?4:2))return;
 g.moved=true;pendingSnap=null;focusFace=false;
 // Считаем от места захвата, не складывая дробные сдвиги по событиям.
 // Старый свободный сдвиг выравниваем только на захваченной оси.
 const start=Math.sign(g.start)*Math.round(Math.abs(g.start)/g.step);
 const steps=Math.sign(distance)*Math.round(Math.abs(distance)/g.pixels);
 const limit=Math.floor(1e6/g.step);
 const index=Math.max(-limit,Math.min(limit,start+steps));
 setFigureCoord(g.axis,index*g.step);
 moveInfo(g.axis);
}
function paintRings(axes){
 paintMoveArrows(axes);
 const r=62;
 // Три грани у ближайшего угла. При виде вдоль оси две видны с ребра.
 const corners=axes.map(([x,y,z])=>[x,y].map(v=>(z>0?-27:27)*v));
 ringParts.forEach(({back,front,backHit,frontHit,plane},i)=>{
  const j=(i+1)%3,k=(i+2)%3;
  const [x,y,z]=axes[i],len=Math.hypot(x,y);
  // Большая ось эллипса — линия пересечения его плоскости с экраном.
  const u=len?y/len:1,v=len?-x/len:0;
  const d='M'+r*u+' '+r*v,tail=' '+(-r*u)+' '+(-r*v);
  const arc='A'+r+' '+r*Math.abs(z)+' '+Math.atan2(v,u)*180/Math.PI+' 0 ';
  const frontSweep=Number(z<0);
  for(const path of [front,frontHit])path.setAttribute('d',d+(z?arc+frontSweep:'L')+tail);
  for(const path of [back,backHit])path.setAttribute('d',z?d+arc+(1-frontSweep)+tail:'');
  const p=corners[j],q=corners[k];
  plane.setAttribute('d','M0 0L'+p+' '+[p[0]+q[0],p[1]+q[1]]+' '+q+'Z');

 });
}
// Угол малого куба обращён к камере. Знак глубины каждой оси
// определяет, какую из двух противоположных граней видит пользователь.
function ringView(target){
 const i=+target.dataset.ring,{plane,key}=ringParts[i];
 const depth=projectedAxes()[i][2],views=normalViews[i];
 if(target===plane)return views[Number(depth>0)];
 if(target!==key)return null;
 // При взгляде с ребра выбираем +X, −Y либо +Z. После выравнивания
 // каждый следующий щелчок меняет только сторону этой же плоскости.
 if(views.includes(mode)||Math.abs(depth)===1)return views[Number(depth<0)];
 return key.dataset.mode;
}
function openRingView(axis,view){
 const sign=normalViews[axis][1]===view?1:-1;
 switchMode(view,false,planeButtons.find(p=>p.axis===axis&&p.sign===sign));
}
// Две дуги образуют одно кольцо. Грань и стрелка той же оси независимы.
let litControl=null;
function highlightControl(target){
 const i=target?.dataset.ring,parts=ringParts[i];
 const arc=parts&&target!==parts.plane&&target!==parts.key;
 const control=arc?parts.front:target;
 if(control===litControl)return;
 litControl=control;
 viewPanel.toggleAttribute('data-aim',!!target);
 for(const node of viewPanel.querySelectorAll('[data-lit]'))node.removeAttribute('data-lit');
 if(arc){
  parts.front.setAttribute('data-lit','');parts.back.setAttribute('data-lit','');
 }else if(target)target.setAttribute('data-lit','');
}
function lightRing(axis,part=ringDrag?.part){
 highlightControl(axis==null?null:part);
 ringInfo.textContent=axis==null?'':'XYZ'[axis]+' · '+facePlanes[axis]+(ringDrag?.moved?' · '+ringDrag.angle+'°':'');
}
function chooseRing(axis){
 pauseSpin();clearFace();pendingSnap=null;
 selectPlane(planeButtons.find(p=>p.axis===axis&&p.sign===1));
}
function turnRing(g){
 const {basis,axis,angle}=g,j=(axis+1)%3,k=(axis+2)%3;
 const [c,s]=turnTrig(angle/90);
 // Ось захвата и начало координат неподвижны. Каждый шаг считаем от
 // исходного базиса, в том числе при возврате на полный оборот.
 const rotated=basis.slice();
 rotated[j]=basis[j].map((v,i)=>c*v+s*basis[k][i]);
 rotated[k]=basis[k].map((v,i)=>c*v-s*basis[j][i]);
 spinBasis=rotated;turnCycle=null;syncBasisAngles(rotated);
 scheduleSpace();
}
rings.onpointerover=e=>{
 if(ringDrag)return;
 const arrow=e.target.closest('[data-move]');
 if(arrow)moveInfo(+arrow.dataset.move);
 else if(!viewLocked&&e.target.dataset.ring!=null){
  lightRing(+e.target.dataset.ring,e.target);
  const view=ringView(e.target);
  if(view)ringInfo.textContent+=' · '+viewName(view);
 }
};
rings.onpointerout=e=>{
 if(!ringDrag&&e.target.closest('[data-ring],[data-move]'))lightRing(null);
};
rings.onpointerdown=e=>{
 if(mode==='grid'||originDrag||ringDrag||orbit||pinch||panDrag||gapDrag||cutDrag||!e.isPrimary||e.button!==0)return;
 const arrow=e.target.closest('[data-move]');
 if(arrow){e.preventDefault();startFigureDrag(e,arrow);return}
 if(viewLocked||e.target.dataset.ring==null)return;
 e.preventDefault();
 const axis=+e.target.dataset.ring,basis=projectedAxes(),[x,y,z]=basis[axis];
 const rect=ringSvg.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
 const scene=cubeView()?faceScene:layerScene;
 const pivot=pyramidOrigin();
 const onArc=e.target.parentElement.matches('.ring-back,.ring-front');
 // При взгляде с ребра угол на экране неопределён. Тогда тянем
 // вдоль видимого диаметра, а за подпись или грань — вправо / вверх.
 const along=onArc&&Math.abs(z)<.24;
 const at=(px,py)=>Math.atan2(basis[(axis+1)%3][0]*py-basis[(axis+1)%3][1]*px,
                              basis[(axis+2)%3][1]*px-basis[(axis+2)%3][0]*py);
 ringDrag={id:e.pointerId,axis,basis,part:e.target,faceView:ringView(e.target),planeKey:e.target===ringParts[axis].key,x:e.clientX,y:e.clientY,cx,cy,
  at:onArc&&!along?at:null,last:at(e.clientX-cx,e.clientY-cy),sum:0,angle:0,
  dx:along?y:1,dy:along?-x:-1,unit:180/(Math.min(rect.width,rect.height)*144/208),
  anchor:pivotAnchor(scene,basis,pivot),pivot};
 rings.setPointerCapture(e.pointerId);
 pauseSpin();lightRing(axis);
};
rings.onpointermove=e=>{
 const g=ringDrag;
 if(!g||g.id!==e.pointerId)return;
 if(mode==='grid'){finishRing();return}
 if(g.shift){dragFigure(e,g);return}
 if(viewLocked){finishRing();return}
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!g.moved){
  if(Math.hypot(dx,dy)<(g.faceView?(e.pointerType==='touch'?8:4):(e.pointerType==='touch'?5:2)))return;
  g.moved=true;chooseRing(g.axis);keepViewScale();
  spinBasis=g.basis;exactView=null;viewTurn=0;mode='space';zoomUI();
  rings.toggleAttribute('data-turning',true);
 }
 if(g.at){
  const x=e.clientX-g.cx,y=e.clientY-g.cy;
  if(Math.hypot(x,y)<5)return;
  const next=g.at(x,y),delta=next-g.last;
  g.sum+=Math.atan2(Math.sin(delta),Math.cos(delta));g.last=next;
  g.angle=Math.round(g.sum*180/Math.PI);
 }else g.angle=Math.round((dx*g.dx+dy*g.dy)*g.unit);
 turnRing(g);lightRing(g.axis);
};
function finishRing(cancel=false){
 const g=ringDrag;if(!g)return;
 if(g.shift){
  if(cancel)setFigureCoord(g.axis,g.start);
  moveInfo(null);
 }else if(g.moved&&flight&&mode!=='grid'&&!viewLocked){cancelAnimationFrame(flight);flight=0;paintSpace()}
 ringDrag=null;
 if(rings.hasPointerCapture(g.id))rings.releasePointerCapture(g.id);
 rings.removeAttribute('data-turning');lightRing(null);
 scheduleSpace();queueParts();save();
}
rings.onpointerup=e=>{
 if(ringDrag?.id!==e.pointerId)return;
 if(ringDrag.shift&&mode!=='grid')dragFigure(e,ringDrag);
 else if(!ringDrag.shift&&!ringDrag.moved&&!viewLocked&&mode!=='grid'){
  if(ringDrag.planeKey)openRingView(ringDrag.axis,ringDrag.faceView);
  else if(ringDrag.faceView)switchMode(ringDrag.faceView);
  else chooseRing(ringDrag.axis);
 }
 finishRing();
};
rings.onpointercancel=rings.onlostpointercapture=e=>{if(ringDrag?.id===e.pointerId)finishRing(true)};
window.addEventListener('blur',()=>{finishRing(true);lightRing(null)});
for(const node of viewPanel.querySelectorAll('#sq-origin label,#sq-origin-reset,#sq-origin-lock,#sq-lock,[data-mode]:not([data-ring])')){
 node.addEventListener('pointerenter',()=>{if(!ringDrag)highlightControl(node)});
 node.addEventListener('pointerleave',()=>{if(!ringDrag)highlightControl(null)});
}
// У общей кнопки нажатие и протяжка используют тот же захват, что кольцо.
for(const {key} of ringParts){
 key.onpointerdown=rings.onpointerdown;
 key.onpointerover=rings.onpointerover;
 key.onpointerout=rings.onpointerout;
}
// Плоскость параллельна грани только при совпадении осей нормалей.
// Выбираем ближайшую из четырёх боковых камер. Внешняя нормаль смотрит вниз.
function layFace(){
 if(viewLocked||!selectedFace||!selectedPlane)return;
 const {axis}=selectedPlane,face=selectedFace;
 const normal=faceNormal(face);
 if(!normal[axis]||normal.some((v,i)=>i!==axis&&v))return;
 const basis=projectedAxes(),a=(axis+1)%3,b=(axis+2)%3;
 const side=Math.abs(basis[a][2])>=Math.abs(basis[b][2])?a:b;
 const next=normalViews[side][Number(basis[side][2]>=0)];
 keepViewScale();
 clearTimeout(orbitTimer);orbitTimer=0;pendingSnap=null;spinBasis=null;exactView=null;roll=0;
 viewTurn=0;mode='space';[yaw,pitch]=directions[next];
 const [u,v]=projectedAxes()[axis],sign=Math.sign(normal[axis]);
 roll=Math.atan2(sign*u,sign*v);
 face.laid=true;focusFace=true;
 zoomUI();scheduleSpace();save();
}
// Выбор выполняется по геометрии последнего кадра основной камеры.
// Координаты миникарт не меняют этот снимок.
const faceMarker=host.querySelector('#sq-face-marker');
let faceScene=null,focusFace=false;
// Точка привязки хранится в мировой сетке. Грань задаёт одно из шести направлений.
// У вершины уже есть куб, поэтому добавляем только ряды со второго.
const branchAdd=host.querySelector('#sq-branch-add'),branchUndo=host.querySelector('#sq-branch-undo');
const branchRows=host.querySelector('#sq-branch-rows'),branchCount=host.querySelector('#sq-branch-count');
const branchLess=host.querySelector('#sq-branch-less'),branchMore=host.querySelector('#sq-branch-more');
let branches=[],branchLength=5;
function branchLayer(spec){
 const [x,y,z,axis,sign,size,rows,first,last]=spec;
 const step=crossEdge(size),band={first,last},dots=[],cubes=[];
 function transform(a,b,c){
  const p=[x,y,z];
  p[axis]+=b*sign;
  p[(axis+1)%3]+=a;
  p[(axis+2)%3]+=c;
  return p;
 }
 function place(a,b,c,phase){
  const [x,y,z]=transform(a,b,c);
  cubes.push({x,y,z,phase,bit:1,band,branch:true});
 }
 for(let r=1;r<rows;r++){
  const phase=r%2?2:1,b=r*step;
  for(let j=-r;j<=r;j+=2){
   const a=j*step;
   dots.push({x:a-(size===1?0:size/4),y:b,phase,bit:1,band});
   place(a,b,0,phase);
   if(j||movingLevel(size))place(0,b,-a,phase);
  }
 }
 return {size,spec,dots,cubes,transform,branch:true};
}
function availableRows(replace){
 // Ограничиваем суммарное число кубиков при загрузке внешней ссылки.
 const used=branches.reduce((n,b)=>n+b.spec[6]**2,0)-(replace?branches.at(-1).spec[6]**2:0);
 return Math.min(512,Math.floor(Math.sqrt(512**2-used)));
}
function restoreBranches(m){
 branches=[];
 branchLength=Number.isInteger(m.branchLength)?Math.max(2,Math.min(512,m.branchLength)):5;
 let budget=512**2;
 const values=m.branches;
 if(Array.isArray(values))for(let i=0;i+9<=values.length;i+=9){
  const spec=values.slice(i,i+9),[x,y,z,axis,sign,size,rows,first,last]=spec;
  if(!spec.every(Number.isFinite)||![0,1,2].includes(axis)||Math.abs(sign)!==1||!sizes.includes(size)||
    !Number.isInteger(rows)||rows<2||rows**2>budget||first<1||last>512||first>last)continue;
  budget-=rows**2;branches.push(branchLayer(spec));
 }
 syncBranch();
}
function syncBranch(){
 const ready=selectedFace&&selectedFace.axis<3,edit=!selectedFace&&branches.length>0;
 const max=availableRows(edit);
 const value=edit?branches.at(-1).spec[6]:Math.max(2,Math.min(branchLength,max));
 branchAdd.disabled=!ready||max<2;
 branchAdd.setAttribute('aria-label',!ready?'Выберите грань кубика':max<2?'Недостаточно места для добавления':'Построить от грани '+('XYZ'[selectedFace.axis])+(selectedFace.sign>0?'+':'−'));
 branchUndo.disabled=!branches.length;
 branchRows.title=(edit?'Последняя пирамида':'Новая пирамида')+' · рядов вместе с вершиной';
 branchRows.max=Math.max(2,max);branchRows.value=value;
 branchLess.disabled=value<=2;branchMore.disabled=value>=max;
 branchCount.textContent='№ '+branches.length;
}
function resizeBranch(value){
 const edit=!selectedFace&&branches.length>0;
 branchLength=Math.max(2,Math.min(availableRows(edit),Math.round(value)||2));
 if(edit&&branchLength!==branches.at(-1).spec[6]){
  const spec=branches.at(-1).spec.slice();spec[6]=branchLength;
  branches[branches.length-1]=branchLayer(spec);
  scheduleSpace();
 }
 syncBranch();save();
}
branchRows.onchange=()=>resizeBranch(branchRows.valueAsNumber);
branchRows.onkeydown=e=>{if(e.key==='Enter')branchRows.blur()};
branchLess.onclick=()=>resizeBranch(branchRows.valueAsNumber-1);
branchMore.onclick=()=>resizeBranch(branchRows.valueAsNumber+1);
branchAdd.onclick=()=>{
 if(!selectedFace||selectedFace.axis===3||availableRows(false)<2)return;
 if(!branchRows.validity.valid||!Number.isInteger(branchRows.valueAsNumber))syncBranch();
 const {d,axis,sign,layer}=selectedFace;
 const spec=[d.x,d.y,d.z,axis,sign,layer.size,branchRows.valueAsNumber,d.band.first,d.band.last];
 branches.push(branchLayer(spec));placements.push([0,0,0,0]);partId=3+branches.length;
 clearFace();scheduleSpace();save();
};
branchUndo.onclick=()=>{
 if(!branches.length)return;
 branches.pop();placements.pop();clearFace();scheduleSpace();save();
};
const normalViews=[['side','right'],['top','bottom'],['back','front']];
// Куб в локальных координатах [-½,½]. Ограничение одно для геометрии и луча.
function scalar(a,b){return a[0]*b[0]+a[1]*b[1]+a[2]*b[2]}
function sectionDepth(d,size){
 const {n,limit}=section;
 return (limit-n[0]*d.x-n[1]*d.y-n[2]*d.z)/cubeEdge(size);
}
function keptCube(d,size){return !section||sectionDepth(d,size)>-section.span/2+1e-9}
function squareFace(axis,sign){
 return [[-1,-1],[1,-1],[1,1],[-1,1]].map(([a,b])=>{
  const p=[];p[axis]=sign/2;p[(axis+1)%3]=a/2;p[(axis+2)%3]=b/2;return p;
 });
}
function cutPolygon(points,n,t){
 const out=[];
 let a=points.at(-1),u=scalar(a,n)-t;
 for(const b of points){
  const v=scalar(b,n)-t;
  if((u<0&&v>0)||(u>0&&v<0))out.push(a.map((x,i)=>x+(b[i]-x)*u/(u-v)));
  if(v<=0)out.push(b);
  a=b;u=v;
 }
 return out;
}
function meanPoint(points){
 return [0,1,2].map(i=>points.reduce((v,p)=>v+p[i],0)/points.length);
}
function cutSurface(t){
 const {n}=section,faces=[],rim=[];
 for(let axis=0;axis<3;axis++)for(const sign of [-1,1]){
  const points=cutPolygon(squareFace(axis,sign),n,t);
  if(points.length<3)continue;
  faces.push({points,axis,sign});
  for(const p of points){
   if(Math.abs(scalar(p,n)-t)>1e-8)continue;
   if(!rim.some(q=>p.every((v,i)=>Math.abs(v-q[i])<1e-8)))rim.push(p);
  }
 }
 const center=meanPoint(rim),k=n.findIndex(v=>v!==0);
 const angle=p=>Math.atan2(p[(k+1)%3]-center[(k+1)%3],p[(k+2)%3]-center[(k+2)%3]);
 rim.sort((p,q)=>angle(p)-angle(q));
 faces.push({points:rim,axis:3,sign:1});
 return faces;
}
function projectPart(p,axes,k){return p[0]*axes[0][k]+p[1]*axes[1][k]+p[2]*axes[2][k]}
const cutGuide=host.querySelector('#sq-cut-guide'),cutHandle=cutGuide.querySelector('#sq-cut-handle');
const cutNormal=cutGuide.querySelector('#sq-cut-normal'),cutLabel=cutHandle.querySelector('text');
const cutClose=cutGuide.querySelector('#sq-cut-close'),cutReverse=cutGuide.querySelector('#sq-cut-reverse');
for(const [button,action] of [[cutClose,()=>changeCut(false)],[cutReverse,flipSection]]){
 button.onpointerdown=e=>e.stopPropagation();
 button.onclick=e=>{
  e.stopPropagation();
  if(cutOn&&!cutDrag&&!pinch)action();
 };
 button.onkeydown=e=>{
  if(e.key!=='Enter'&&e.key!==' ')return;
  e.preventDefault();e.stopPropagation();
  if(!e.repeat)button.onclick(e);
 };
}
const cutBounds=new WeakMap();
let cutMotion=null,cutDrag=null;
// Габариты полной сборки в базисе секущей плоскости. Они не меняются при сдвиге среза.
function guideBounds(list,u,v,n){
 const lo=[Infinity,Infinity,Infinity],hi=[-Infinity,-Infinity,-Infinity];
 for(const layer of list){
  let cache=cutBounds.get(layer);
  if(cache?.name!==cutName){
   const ranges=[u,v,n].map(([x,y,z])=>{
    const r=(Math.abs(x)+Math.abs(y)+Math.abs(z))*cubeEdge(layer.size)/2;
    let min=Infinity,max=-Infinity;
    for(const d of layer.cubes){
     const t=x*d.x+y*d.y+z*d.z;
     min=Math.min(min,t);max=Math.max(max,t);
    }
    return [min-r,max+r];
   });
   cache={name:cutName,ranges};cutBounds.set(layer,cache);
  }
  cache.ranges.forEach(([a,b],i)=>{lo[i]=Math.min(lo[i],a);hi[i]=Math.max(hi[i],b)});
 }
 return {lo,hi};
}
function drawCutGuide({list,axes,scale,ox,oy},w,h){
 const n=planes[cutName],nn=scalar(n,n),length=Math.sqrt(nn);
 // У всех девяти плоскостей хотя бы одна из осей лежит в плоскости.
 const i=n.indexOf(0),j=(i+1)%3,k=(i+2)%3,u=[0,0,0],v=[0,0,0];
 u[i]=1;v[j]=n[k];v[k]=-n[j];
 const {lo,hi}=guideBounds(list,u,v,n);
 const center=n.map((t,a)=>t*(cutBase+cutShift)/nn+u[a]*(lo[0]+hi[0])/2+v[a]*(lo[1]+hi[1])/(2*nn));
 const cx=ox+scale*projectPart(center,axes,0),cy=oy+scale*projectPart(center,axes,1);
 const extent=(axis,a)=>[0,1].map(d=>projectPart(axis,axes,d)*((hi[a]-lo[a])*.55*scale/(a===1?length:1)+7));
 const [ux,uy]=extent(u,0),[vx,vy]=extent(v.map(t=>t/length),1);
 const point=(a,b)=>[cx+ux*a+vx*b,cy+uy*a+vy*b];
 const corners=[point(-1,-1),point(1,-1),point(1,1),point(-1,1)];
 cutGuide.querySelector('polygon').setAttribute('points',corners.join(' '));
 cutGuide.querySelector('#sq-cut-grid').setAttribute('d',[-.5,0,.5].map(t=>
  'M'+point(t,-1)+'L'+point(t,1)+'M'+point(-1,t)+'L'+point(1,t)).join(''));
 const dx=projectPart(section.n,axes,0),dy=projectPart(section.n,axes,1),norm=Math.hypot(dx,dy);
 // В торцевом виде нормаль направлена в экран или из экрана. Высоту меняем вертикальным жестом.
 const axial=norm<.08*length,depth=projectPart(section.n,axes,2);
 const x=axial?0:dx/norm,y=axial?-Math.sign(depth):dy/norm;
 const step=axial?Math.min(12,Math.max(2,scale/length)):scale*norm/nn;
 const min=Math.min(cutShift,Math.floor(lo[2]-cutBase)-1),max=Math.max(cutShift,Math.ceil(hi[2]-cutBase)+1);
 cutMotion={x,y,unit:cutSide/step,min,max};
 // Оставляем захват доступным, даже когда центр сечения вышел за край поля.
 // Запас в обе стороны, чтобы повторный щелчок по ромбу попадал туда же.
 const fit=(p,size,d)=>{
  const gap=Math.min(size/2,Math.max(21,66*Math.abs(d)+5));
  return Math.max(gap,Math.min(size-gap,p));
 };
 const ax=fit(cx,w,x),ay=fit(cy,h,y);
 cutGuide.querySelector('#sq-cut-link').setAttribute('d','M'+cx+','+cy+'L'+ax+','+ay);
 cutHandle.setAttribute('transform','translate('+ax+' '+ay+')');
 cutReverse.setAttribute('transform','translate('+ax+' '+ay+')');
 cutReverse.setAttribute('aria-pressed',String(cutSide<0));
 // Красный ромб касается левой вершины. При увеличении оставляем его в поле, вне стрелки.
 const [left,top]=corners.sort(([a,b],[c,d])=>a-c||b-d)[0];
 const clamp=(t,size)=>Math.max(20,Math.min(t,size-20));
 const bx=clamp(left-17,w),by=clamp(top,h);
 let closeX=bx,closeY=by;
 const along=Math.max(0,Math.min(64,(bx-ax)*x+(by-ay)*y));
 if(Math.hypot(bx-ax-along*x,by-ay-along*y)<40){
  const places=[[ax-44,ay],[ax+44,ay],[ax,ay-44],[ax,ay+44]];
  const free=places.filter(([a,b])=>a>=20&&a<=w-20&&b>=20&&b<=h-20&&(a-ax)*x+(b-ay)*y<=0);
  if(free.length)[closeX,closeY]=free[0];
 }
 cutClose.setAttribute('transform','translate('+closeX+' '+closeY+')');
 cutNormal.setAttribute('transform','rotate('+(Math.atan2(y,x)*180/Math.PI)+')');
 cutLabel.setAttribute('x',34*x-18*y);cutLabel.setAttribute('y',34*y+18*x);
 cutLabel.textContent=(axial?(depth>0?'⊙ ':'⊗ '):'')+cutStep.textContent;
 cutHandle.setAttribute('aria-valuemin',min);cutHandle.setAttribute('aria-valuemax',max);
 cutHandle.setAttribute('aria-valuenow',cutShift);
 cutHandle.setAttribute('aria-valuetext',cutName+' · сдвиг '+cutShift);
 cutGuide.removeAttribute('hidden');
 return center;
}
function moveCut(e){
 const g=cutDrag;
 if(!g||g.id!==e.pointerId)return;
 const distance=(e.clientX-g.left)*g.x+(e.clientY-g.top)*g.y;
 const next=Math.max(g.min,Math.min(g.max,g.start+Math.round(distance*g.unit/cutIncrement)*cutIncrement));
 if(next===cutShift)return;
 if(selectedFace||selectedPlane)clearFace();
 cutShift=next;syncCut();scheduleSpace();
}
function finishCut(commit){
 const g=cutDrag;
 if(!g)return;
 cutDrag=null;
 if(cutHandle.hasPointerCapture(g.id))cutHandle.releasePointerCapture(g.id);
 if(commit){scheduleSpace();save()}
 else{cutShift=g.start;syncCut();scheduleSpace()}
}
cutHandle.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||cutDrag||pinch||orbit||panDrag||!cutMotion||!section)return;
 pauseSpin();
 e.preventDefault();
 cutDrag={...cutMotion,id:e.pointerId,start:cutShift,left:e.clientX,top:e.clientY};
 cutHandle.setPointerCapture(e.pointerId);
};
cutHandle.onpointermove=moveCut;
cutHandle.onpointerup=e=>{if(cutDrag?.id===e.pointerId){moveCut(e);finishCut(true)}};
cutHandle.onpointercancel=cutHandle.onlostpointercapture=e=>{if(cutDrag?.id===e.pointerId)finishCut(false)};
window.addEventListener('blur',()=>finishCut(false));
cutHandle.onkeydown=e=>{
 if(cutDrag||!cutMotion)return;
 const delta={ArrowLeft:-cutIncrement,ArrowDown:-cutIncrement,ArrowRight:cutIncrement,ArrowUp:cutIncrement,Home:-cutShift}[e.key];
 if(delta===undefined)return;
 e.preventDefault();e.stopPropagation();
 cutShift=Math.max(cutMotion.min,Math.min(cutMotion.max,cutShift+delta));changeCut();
};
function sectionMesh(t,axes){
 const mesh={faces:[],front:new Path2D(),back:new Path2D(),points:[]};
 for(const {points,axis,sign} of cutSurface(t)){
  const depth=axis===3?projectPart(section.n,axes,2):sign*axes[axis][2];
  if(Math.abs(depth)<1e-9)continue;
  const path=new Path2D();
  for(const point of points){
   const x=projectPart(point,axes,0),y=projectPart(point,axes,1);
   path.lineTo(x,y);mesh.points.push([x,y]);
  }
  path.closePath();
  if(depth<0){mesh.back.addPath(path);continue}
  mesh.front.addPath(path);
  if(axis===3)mesh.cap=path;
  mesh.faces.push({path,axis,sign,shade:[.24,sign<0?0:.45,.12,0][axis]});
 }
 mesh.outline=hull(mesh.points);
 return mesh;
}
function clearFace(){
 const hadFace=!!selectedFace;
 selectPlane(null);
 byFace.disabled=true;
 selectedFace=null;focusFace=false;syncBranch();
 faceMarker.style.display='none';
 if(hadFace){pauseSpin();syncSpin();scheduleSpace()}
}
function faceAt(e){
 if(marksOnly||!faceScene||faceScene.list[0]?.centersOnly||!cubeView()||mode==='grid')return null;
 return pickCubeFace(e,volume,faceScene);
}
function pickCubeFace(e,surface,scene){
 const rect=surface.getBoundingClientRect();
 const {ox,oy,axes,scale,list}=scene;
 const x=(e.clientX-rect.left-ox)/scale,y=(e.clientY-rect.top-oy)/scale;
 // Луч в мировых координатах проходит от экрана к сцене вдоль минус Z камеры.
 const origin=axes.map(a=>x*a[0]+y*a[1]),dir=axes.map(a=>a[2]);
 const inv=dir.map(v=>Math.abs(v)<1e-10?0:1/v);
 const slope=section?scalar(section.n,dir):0;
 const intercept=section?section.limit-scalar(section.n,origin):0;
 if(Math.abs(slope)<1e-9&&intercept< -1e-9)return null;
 let best=null,front=-Infinity;
 for(const layer of list){
  const radius=cubeEdge(layer.size)/2;
  cubes:for(const d of layer.cubes){
   if(d.bit===null||!shownPoint(d)||!keptCube(d,layer.size))continue;
   let near=Infinity,far=-Infinity,axis=-1;
   for(let k=0;k<3;k++){
    const offset=(k===0?d.x:k===1?d.y:d.z)-origin[k];
    if(!inv[k]){
     if(Math.abs(offset)>radius+1e-8)continue cubes;
     continue;
    }
    const center=offset*inv[k],delta=radius*Math.abs(inv[k]);
    if(center+delta<near){near=center+delta;axis=k}
    far=Math.max(far,center-delta);
    if(near+1e-8<far||near+1e-8<front)continue cubes;
   }
   if(slope>1e-9&&intercept/slope<near-1e-9){near=intercept/slope;axis=3}
   if(slope< -1e-9)far=Math.max(far,intercept/slope);
   if(near<far-1e-8||near<front-1e-8)continue;
   if(axis<0||Math.abs(near-front)<1e-8&&best&&layer.size>best.layer.size)continue;
   front=near;best={layer,d,axis,sign:axis===3?1:Math.sign(dir[axis])};
  }
 }
 if(best){
  const {layer,d,axis,sign}=best;
  const t=section?sectionDepth(d,layer.size):Infinity;
  const points=axis===3?cutSurface(t).at(-1).points:section?
    cutPolygon(squareFace(axis,sign),section.n,t):squareFace(axis,sign);
  if(points.length<3)return null;
  best.points=points;best.center=meanPoint(points);
 }
 return best;
}
function faceCenter(face,axes,scale){
 const {layer,d,center}=face;
 return [0,1].map(k=>scale*(d.x*axes[0][k]+d.y*axes[1][k]+d.z*axes[2][k]+cubeEdge(layer.size)*projectPart(center,axes,k)));
}
function drawFaceMarker(){
 if(!selectedFace||!faceScene)return;
 const {axes,list,scale,ox,oy}=faceScene;
 const {layer,d,axis,sign,points}=selectedFace;
 const depth=axis===3?projectPart(section.n,axes,2):sign*axes[axis][2];
 if(!list.includes(layer)||!shownPoint(d)||(depth<1e-8&&!(selectedFace.laid&&depth===0))){clearFace();return}
 const screen=(p,k)=>scale*(d.x*axes[0][k]+d.y*axes[1][k]+d.z*axes[2][k]+cubeEdge(layer.size)*projectPart(p,axes,k));
 const path=points.map(p=>(ox+screen(p,0))+','+(oy+screen(p,1))).join(' ');
 for(const polygon of faceMarker.children)polygon.setAttribute('points',path);
 faceMarker.style.display='block';
}
function chooseFace(hit){
 if(!hit){clearFace();return}
 pauseSpin();
 const {layer,d,axis,sign}=hit;
 if(selectedFace?.layer===layer&&selectedFace.d===d&&selectedFace.axis===axis&&selectedFace.sign===sign){
  if(viewLocked)return;
  keepViewScale();
  selectPlane(null);clearTimeout(orbitTimer);orbitTimer=0;axisHits.length=0;
  spinBasis=null;exactView=null;roll=0;viewTurn=0;
  if(axis===3){
   const n=section.n.map(Math.sign);
   const k=n.findIndex(Boolean);
   if(n.filter(Boolean).length===1)mode=normalViews[k][Number(n[k]>0)];
   else{
    const preset=[...exactViews.values()].find(p=>p.kind==='edge'&&p.x===n[0]&&p.y===n[1]&&p.z===n[2]);
    setDirection(preset);mode='space';
   }
  }else mode=normalViews[axis][Number(sign>0)];
  focusFace=true;zoomUI();scheduleSpace();
 }else{
  selectedFace=hit;
  if(crossShape(shape)&&fieldParts.has(layer.partId)){
   partId=layer.partId;partStatus.textContent='';
   if(partsOpen){
    updatePartControls();
    partRows.get(partId)?.row.scrollIntoView({block:'nearest'});
   }
  }
  syncBranch();byFace.disabled=axis===3;drawFaceMarker();layFace();scheduleSpace();
 }
}
function clickVolume(e){
 const hit=faceAt(e);
 // По самой линии и наконечнику сохраняется выравнивание осей.
 const axis=pickAxis(e,!!hit);
 const free=!axis&&!hit&&!overModel(e,false);
 if(!axis&&!free){
  lastTap=null;chooseFace(hit);return;
 }
 const {clientX:x,clientY:y,timeStamp:time,pointerType}=e,name=axis?.name;
 if(lastTap&&time-lastTap.time<=440&&lastTap.name===name&&lastTap.mode===mode&&lastTap.pointerType===pointerType&&
    Math.hypot(x-lastTap.x,y-lastTap.y)<=(e.pointerType==='touch'?24:8)){
  lastTap=null;
  if(free){toggleSpin();return}
  pauseSpin();clearFace();alignAxis(axis);
 }else{
  const tap=lastTap={x,y,time,name,mode,pointerType};
  // Одиночное нажатие снимает выделение. У пары нажатий сохраняем центр вращения.
  if(free&&(selectedFace||selectedPlane))setTimeout(()=>{
   if(lastTap===tap){lastTap=null;clearFace()}
  },440);
  if(hit)chooseFace(hit);
 }
}
function pickAxis(e,precise=false){
 if(!showAxes||!axisHits.length||host.hasAttribute('data-zen'))return null;
 const box=volume.getBoundingClientRect();
 const x=e.clientX-box.left,y=e.clientY-box.top;
 let closest=null,dist=e.pointerType==='touch'?18:9;
 for(const hit of axisHits){
  const dx=x-hit.ox,dy=y-hit.oy;
  if(Math.hypot(dx,dy)<7)continue;
  const t=Math.max(0,Math.min(hit.length,dx*hit.x+dy*hit.y));
  const d=Math.hypot(dx-t*hit.x,dy-t*hit.y);
  if(precise&&d>(t>hit.length-17?5:e.pointerType==='touch'?2:1.25))continue;
  if(d<=dist){closest=hit;dist=d}
 }
 return closest;
}
function alignAxis(hit){
 if(viewLocked||!hit||!showAxes||mode!==hit.mode)return;
 keepViewScale();
 if(mode==='diamond'){
  mode=diamondBelow?'bottom':'top';zoomUI();
 }else if(mode==='space'){
  // Вращаем всю проекцию кратчайшим путём, не меняя наклон и глубину.
  const angle=Math.atan2(hit.y,hit.x),quarter=Math.PI/2;
  const delta=Math.round(angle/quarter)*quarter-angle;
  if(Math.abs(delta)<1e-12)return;
  const line=exactView?.line;
  spinBasis=null;exactView=null;
  roll=Math.atan2(Math.sin(roll+delta),Math.cos(roll+delta));
  if(line)snapDirection(...line);
  zoomUI();
 }else return;
 clearTimeout(orbitTimer);orbitTimer=0;
 axisHits.length=0;
 scheduleSpace();save();
}
function fieldObstacles(){
 const box=volume.getBoundingClientRect();
 const panels=[...host.querySelectorAll('.sq-field-title,.sq-panel:not([hidden]),#sq-parts:not([hidden]),#sq-rings:not([hidden]),#sq-rail,#sq-corner,#sq-corner :is([data-paired],[data-dock-edge]),#sq-perimeter button')]
  .map(el=>(el.hasAttribute('data-collapsed')?cutButton:el).getBoundingClientRect());
 return (x,y,rx,ry)=>panels.some(r=>x+box.left>r.left-rx&&x+box.left<r.right+rx&&y+box.top>r.top-ry&&y+box.top<r.bottom+ry);
}
// Экранная карта только для размещения кнопок. Координаты битов,
// длины осей и начало вращения от выбора подписи не зависят.
let axisMask=new Uint32Array(0);
function axisLabelSpace(w,h){
 const step=4,cols=Math.ceil(w/step),rows=Math.ceil(h/step),stride=cols+1;
 const length=stride*(rows+1);
 if(axisMask.length<length)axisMask=new Uint32Array(length);
 else axisMask.fill(0,0,length);
 const mask=axisMask;
 function rect(left,top,right,bottom){
  const a=Math.max(0,Math.floor(left/step)),b=Math.min(cols,Math.ceil(right/step));
  const end=Math.min(rows,Math.ceil(bottom/step));
  if(b<=a)return;
  for(let j=Math.max(0,Math.floor(top/step));j<end;j++){
   const i=(j+1)*stride+1;
   mask.fill(1,i+a,i+b);
  }
 }
 // Для наклонных граней сохраняем свободные места по углам проекции.
 function polygon(x,y,k,poly){
  let top=Infinity,bottom=-Infinity;
  for(const p of poly){top=Math.min(top,p[1]);bottom=Math.max(bottom,p[1])}
  const end=Math.min(h,y+k*bottom);
  for(let j=Math.max(0,Math.floor((y+k*top)/step));j*step<end;j++){
   const lo=(j*step-y)/k,hi=lo+step/k;
   let left=Infinity,right=-Infinity,a=poly[poly.length-1];
   for(const b of poly){
    if(a[1]>=lo&&a[1]<=hi){left=Math.min(left,a[0]);right=Math.max(right,a[0])}
    const min=Math.min(a[1],b[1]),max=Math.max(a[1],b[1]);
    if(min<lo&&max>lo){
     const u=a[0]+(b[0]-a[0])*(lo-a[1])/(b[1]-a[1]);
     left=Math.min(left,u);right=Math.max(right,u);
    }
    if(min<hi&&max>hi){
     const u=a[0]+(b[0]-a[0])*(hi-a[1])/(b[1]-a[1]);
     left=Math.min(left,u);right=Math.max(right,u);
    }
    a=b;
   }
   rect(x+left*k,j*step,x+right*k,(j+1)*step);
  }
 }
 // Сумма по прямоугольнику позволяет оценить перекрытие за четыре чтения.
 function prepare(){
  for(let j=1;j<=rows;j++){
   let sum=0;
   for(let i=j*stride+1;i<(j+1)*stride;i++){
    sum+=mask[i];mask[i]=sum+mask[i-stride];
   }
  }
 }
 function occupied(x,y){
  if(x+20<=0||x-20>=w||y+20<=0||y-20>=h)return 0;
  const a=Math.max(0,Math.floor((x-20)/step)),b=Math.min(cols,Math.ceil((x+20)/step));
  const t=Math.max(0,Math.floor((y-20)/step))*stride,d=Math.min(rows,Math.ceil((y+20)/step))*stride;
  return mask[d+b]-mask[t+b]-mask[d+a]+mask[t+a];
 }
 return {rect,polygon,prepare,occupied,step};
}
// Длина пары определяется последним пересечением в проекции. Проверяем
// отдельные силуэты, чтобы не соединять пустые промежутки выпуклой оболочкой.
function measureAxes(preview,basis,ox,oy,scale,w,h){
 if(preview||!showAxes||host.hasAttribute('data-zen'))return null;
 const origin=pyramidOrigin();
 ox+=scale*projectPart(origin,basis,0);
 oy+=scale*projectPart(origin,basis,1);
 const lines=basis.map(([u,v])=>{
  const norm=Math.hypot(u,v);
  return {x:u/(norm||1),y:v/(norm||1),norm,far:0};
 });
 const points=[];
 for(const x of [-.5,.5])for(const y of [-.5,.5])for(const z of [-.5,.5]){
  const pt=[x,y,z];
  points.push([projectPart(pt,basis,0),projectPart(pt,basis,1)]);
 }
 const cube=hull(points);
 const space=axisLabelSpace(w,h);
 const rx=Math.max(...cube.map(p=>p[0])),ry=Math.max(...cube.map(p=>p[1]));
 const square=cube.length===4&&cube.every(p=>Math.abs(p[0])===rx&&Math.abs(p[1])===ry);
 function shape(x,y,size,poly=cube,bit=true){
  if(!poly.length)return;
  if(bit){
   if(poly===cube&&(square||size<=space.step))space.rect(x-rx*size,y-ry*size,x+rx*size,y+ry*size);
   else space.polygon(x,y,size||1,poly);
  }
  x-=ox;y-=oy;
  for(const ray of lines){
   if(ray.norm<.01)continue;
   // Координаты вдоль оси и поперёк неё. Все вершины шаблона
   // лежат в пределах size от его центра, кроме абсолютных контуров.
   const v=ray.x*y-ray.y*x,u=ray.x*x+ray.y*y;
   if(size>0&&(Math.abs(v)>size||Math.abs(u)+size<ray.far))continue;
   const k=size||1;
   let a=poly[poly.length-1];
   let va=v+k*(ray.x*a[1]-ray.y*a[0]),ua=u+k*(ray.x*a[0]+ray.y*a[1]);
   for(const b of poly){
    const vb=v+k*(ray.x*b[1]-ray.y*b[0]),ub=u+k*(ray.x*b[0]+ray.y*b[1]);
    if(Math.abs(vb)<1e-7)ray.far=Math.max(ray.far,Math.abs(ub));
    else if(va*vb<0)ray.far=Math.max(ray.far,Math.abs(ua+(ub-ua)*va/(va-vb)));
    va=vb;ua=ub;
   }
  }
 }
 return {shape,lines,ox,oy,basis,scale,space};
}
function paintAxes(c,w,h,measure,coveredByPanel){
 if(!measure)return;
 const {lines,ox,oy,basis,scale,space}=measure;
 space.prepare();
 originHandle.style.left=ox+'px';originHandle.style.top=oy+'px';
 const mono=document.documentElement.dataset.palette==='gray',placed=[];
 if(!cutGuide.hasAttribute('hidden'))for(const el of [cutClose,cutReverse]){
  const {e,f}=el.transform.baseVal.getItem(0).matrix;
  placed.push([e,f]);
 }
 if(!coveredByPanel)coveredByPanel=fieldObstacles();
 if(gapMotion){
  const {cx,cy,x,y,len}=gapMotion;
  for(let t=-len;t<=len;t+=len/3)placed.push([cx+t*x,cy+t*y]);
 }
 planeBar.hidden=false;c.save();
 for(const {button,axis,sign} of planeButtons){
  const {x:dx,y:dy,norm,far}=lines[axis],depth=basis[axis][2],name='XYZ'[axis];
  const color=mono?'#eee':['#ff9285','#8bea9b','#84c8ff'][axis];
  const x=norm?sign*dx:sign,y=norm?sign*dy:0;
  // В одном ребре два шага центра. Для обоих знаков общий запас
  // в два ребра и общий предел, если ось упирается в границу окна.
  const roomX=dx?Math.min(ox-21,w-21-ox)/Math.abs(dx):Infinity;
  const roomY=dy?Math.min(oy-21,h-21-oy)/Math.abs(dy):Infinity;
  const end=Math.max(0,Math.min(far+4*originStep*scale*norm+19,roomX,roomY));
  // В торцевом виде две метки оси, направленной в камеру, разводим у начала.
  const px=norm<.01?ox+sign*24:ox+x*end,py=norm<.01?oy+28:oy+y*end;
  const cx=Math.max(21,Math.min(w-21,px)),cy=Math.max(21,Math.min(h-21,py));
  let tx=cx,ty=cy,cost=Infinity;
  // Любое чистое место предпочтительнее занятого. Ещё важнее оставить
  // доступ к кнопкам и центру. В 40 пикселях не более 11×11 ячеек карты.
  const penalty=2*(w*w+h*h+1);
  function consider(i,j){
   const a=Math.max(21,Math.min(w-21,cx+i)),b=Math.max(21,Math.min(h-21,cy+j));
   const dist=(a-cx)**2+(b-cy)**2;
   if(dist>=cost)return;
   const bits=space.occupied(a,b);
   if(bits*penalty+dist>=cost)return;
   const overlap=placed.some(([s,t])=>Math.abs(a-s)<40&&Math.abs(b-t)<40);
   const center=Math.abs(a-ox)<31&&Math.abs(b-oy)<31;
   const covered=coveredByPanel(a,b,20,20);
   const wrongSide=norm<.01?sign*(a-ox)<0:x*(a-ox)+y*(b-oy)<0;
   const score=dist+penalty*(bits+(overlap||center?512:0)+(covered?256:0)+(wrongSide ? .5 : 0));
   if(score<cost){cost=score;tx=a;ty=b}
  }
  // Начинаем у конца оси. Расширяем поиск до границ окна, если рядом
  // нет свободного места. При плотном заполнении минимизируем перекрытие.
  consider(0,0);
  const step=space.step,limit=Math.max(cx-21,w-21-cx,cy-21,h-21-cy)+step;
  for(let r=step;r<=limit&&r*r<=cost;r+=step){
   for(let i=-r;i<=r;i+=step){
    if(cx+i>=21-step&&cx+i<=w-21+step){
     if(cy-r>=21-step)consider(i,-r);
     if(cy+r<=h-21+step)consider(i,r);
    }
    if(Math.abs(i)===r||cy+i<21-step||cy+i>h-21+step)continue;
    if(cx-r>=21-step)consider(-r,i);
    if(cx+r<=w-21+step)consider(r,i);
   }
  }
  placed.push([tx,ty]);
  button.style.left=tx+'px';button.style.top=ty+'px';button.style.setProperty('--axis-color',color);
  // При виде с ребра оставляем минимальную толщину только у пиктограммы.
  const factor=Math.max(.57,Math.abs(depth));
  const polygon=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([i,j])=>{
   const a=basis[(axis+1)%3],b=basis[(axis+2)%3];
   const r=i*a[0]+j*b[0],s=i*a[1]+j*b[1];
   const shift=(factor-Math.abs(depth))*(i*a[2]+j*b[2])*(depth<0?1:-1)*sign;
   return [20+13*(r+x*shift),20+13*(s+y*shift)].join(',');
  });
  button.querySelector('path').setAttribute('d','M'+polygon.join('L')+'Z');
  if(norm<.01)continue;
  const reach=Math.max(0,end-19),ex=ox+x*reach,ey=oy+y*reach;
  axisHits.push({mode,name,ox,oy,x,y,length:reach});
  c.strokeStyle=c.fillStyle=color;c.lineWidth=1;c.globalAlpha=.8;
  c.setLineDash(sign<0?[3,5]:[]);c.beginPath();c.moveTo(ox,oy);c.lineTo(ex,ey);c.stroke();
  c.setLineDash([]);
  if(Math.hypot(tx-px,ty-py)>2){
   c.globalAlpha=.55;c.setLineDash([2,3]);c.beginPath();c.moveTo(ex,ey);c.lineTo(tx,ty);c.stroke();c.setLineDash([]);
  }
  if(sign<0||reach<8)continue;
  c.globalAlpha=1;c.beginPath();c.moveTo(ex,ey);c.lineTo(ex-8*x+3*y,ey-8*y-3*x);
  c.lineTo(ex-8*x-3*y,ey-8*y+3*x);c.closePath();c.fill();
 }
 c.setLineDash([]);c.globalAlpha=1;c.fillStyle='#101820';c.strokeStyle='#fff';
 c.beginPath();c.arc(ox,oy,3,0,Math.PI*2);c.fill();c.stroke();c.restore();
}
// Выпуклые контуры двух пирамид храним раздельно, чтобы фон между ними оставался доступен.
const fieldContours=[];
function hull(points){
 const sorted=points.slice().sort((a,b)=>a[0]-b[0]||a[1]-b[1]);
 const side=order=>{
  const chain=[];
  for(const p of order){
   while(chain.length>1){
    const a=chain[chain.length-2],b=chain[chain.length-1];
    if((b[0]-a[0])*(p[1]-a[1])>(b[1]-a[1])*(p[0]-a[0]))break;
    chain.pop();
   }
   chain.push(p);
  }
  return chain.slice(0,-1);
 };
 return sorted.length<2?sorted:side(sorted).concat(side(sorted.reverse()));
}
function cubeContours(list,axes,ox,oy,scale){
 const [X,Y,Z]=axes;
 const corners=[];
 for(const i of [-1,1])for(const j of [-1,1])for(const k of [-1,1]){
  corners.push([i*X[0]+j*Y[0]+k*Z[0],i*X[1]+j*Y[1]+k*Z[1]]);
 }
 const outlines=new Map();
 for(const layer of list){
  if(layer.abcdef){
   // Контур жестов строится по проекции объёма, без сведения к стенкам креста.
   const centers=[];
   for(const d of layer.cubes){
    if(!shownPoint(d)||!keptCube(d,layer.size))continue;
    centers.push([d.x*X[0]+d.y*Y[0]+d.z*Z[0],d.x*X[1]+d.y*Y[1]+d.z*Z[1]]);
   }
   if(centers.length){
    const points=[];
    for(const [u,v] of hull(centers))for(const [dx,dy] of corners)points.push([ox+scale*(u+dx/2),oy+scale*(v+dy/2)]);
    fieldContours.push(hull(points));
   }
   continue;
  }
  if(!outlines.has(layer.partId))outlines.set(layer.partId,[[],[]]);
  const arms=outlines.get(layer.partId),armCount=layer.single?1:2;
  if(layer.rhombOutline&&!section){
   for(const [x,y] of layer.rhombOutline)for(const side of [-1,1]){
    const p=[x,y,layer.rhombZ+side*cubeEdge(layer.size)/2];
    arms[0].push([ox+scale*projectPart(p,axes,0),oy+scale*projectPart(p,axes,1)]);
   }
   continue;
  }
  if(section||layer.live){
   // Для каждой ветви берём крайние оставшиеся кубы ряда. Контур
   // пересчитывается при сдвиге среза, а не при каждом движении мыши.
   if(layer.cutCache?.section!==section||layer.cutCache.filter!==rowFilter||layer.cutCache.only!==marksOnly){
    const ends=[[],[]],last=[null,null],rows=[null,null];
    for(const d of layer.dots){
     if(!shownPoint(d)||layer.mirrored&&!(mirrorBits&(1<<(d.sourceBit??d.bit))))continue;
     const x=crossX(layer,d);
     for(let arm=0;arm<armCount;arm++){
      const src=crossPoint(layer,arm,x,d.y);
      const p=layer.transform?layer.transform(...src):src;
      if(layer.live&&!layer.live.has(cell3D(layer.size,...p)))continue;
      const t=section?(section.limit-scalar(section.n,p))/cubeEdge(layer.size):Infinity;
      if(section&&(marksOnly?t< -1e-9:t<=-section.span/2+1e-9))continue;
      if(rows[arm]!==d.y){
       if(last[arm])ends[arm].push(last[arm]);
       ends[arm].push({p,t});rows[arm]=d.y;
      }
      last[arm]={p,t};
     }
    }
    for(let arm=0;arm<armCount;arm++)if(last[arm])ends[arm].push(last[arm]);
    layer.cutCache={section,filter:rowFilter,only:marksOnly,ends};
   }
   const shapes=new Map();
   for(const [arm,ends] of layer.cutCache.ends.entries())for(const {p,t} of ends){
    const u=projectPart(p,axes,0),v=projectPart(p,axes,1);
    let outline=corners;
    if(section&&t<section.span/2-1e-9){
     if(!shapes.has(t))shapes.set(t,cutSurface(t).flatMap(f=>f.points.map(q=>[2*projectPart(q,axes,0),2*projectPart(q,axes,1)])));
     outline=shapes.get(t);
    }
    for(const [dx,dy] of outline)arms[arm].push([ox+scale*(u+dx*cubeEdge(layer.size)/2),oy+scale*(v+dy*cubeEdge(layer.size)/2)]);
   }
   continue;
  }
  if(!layer.outline||layer.outlineFilter!==rowFilter){
   layer.outlineFilter=rowFilter;
   // Достаточно крайних центров каждого ряда. При вращении их не пересчитываем.
   const ends=[];
   const dots=layer.dots.filter(d=>shownPoint(d)&&(!layer.mirrored||mirrorBits&(1<<(d.sourceBit??d.bit))));
   dots.forEach((d,i,row)=>{
    if(row[i-1]?.y!==d.y||row[i+1]?.y!==d.y)ends.push([crossX(layer,d),d.y]);
   });
   layer.outline=hull(ends);
  }
  for(const [x,y] of layer.outline){
   for(let arm=0;arm<armCount;arm++){
    const point=crossPoint(layer,arm,x,y);
    const [a,b,c]=layer.transform?layer.transform(...point):point;
    const u=a*X[0]+b*Y[0]+c*Z[0],v=a*X[1]+b*Y[1]+c*Z[1];
    for(const [dx,dy] of corners)arms[arm].push([ox+scale*(u+dx*cubeEdge(layer.size)/2),oy+scale*(v+dy*cubeEdge(layer.size)/2)]);
   }
  }
 }
 for(const pair of outlines.values())for(const arm of pair)if(arm.length)fieldContours.push(hull(arm));
}
// Граница жеста хранится в координатах холста. Описываем проекцию
// окружностью по двум или трём крайним точкам общей выпуклой оболочки.
const panZone=host.querySelector('#sq-pan-zone');
let fieldCircle=null,zoneTimer=0,zonePath=null,zoneHover=null,zoneDirty=true;
let zoneX=0,zoneY=0;
function enclosingCircle(points){
 let circle=null;
 const outside=([x,y])=>!circle||(x-circle.x)**2+(y-circle.y)**2>circle.r2;
 function diameter([x,y],[u,v]){
  return {x:(x+u)/2,y:(y+v)/2,r2:((x-u)**2+(y-v)**2)/4};
 }
 for(let i=0;i<points.length;i++){
  const a=points[i];
  if(!outside(a))continue;
  circle=diameter(a,a);
  for(let j=0;j<i;j++){
   const b=points[j];
   if(!outside(b))continue;
   circle=diameter(a,b);
   for(let k=0;k<j;k++){
    const c=points[k];
    if(!outside(c))continue;
    const u=b[0]-a[0],v=b[1]-a[1],s=c[0]-a[0],t=c[1]-a[1],det=2*(u*t-v*s);
    if(!det){
     circle=[diameter(a,b),diameter(a,c),diameter(b,c)].sort((p,q)=>q.r2-p.r2)[0];
     continue;
    }
    const m=u*u+v*v,n=s*s+t*t,dx=(t*m-v*n)/det,dy=(u*n-s*m)/det;
    circle={x:a[0]+dx,y:a[1]+dy,r2:dx*dx+dy*dy};
   }
  }
 }
 if(!circle)return null;
 const {x,y}=circle;
 return {x,y,r:points.reduce((r,[u,v])=>Math.max(r,Math.hypot(u-x,v-y)),0)};
}
function hideZone(){
 panZone.hidden=true;zoneHover=null;volume.style.removeProperty('cursor');
}
function updateZone(e){
 if(mode==='grid'||e.pointerType==='touch'||e.buttons||orbit?.moved||pinch||!zonePath){
  hideZone();return;
 }
 const outside=viewLocked||e.target===spaceMargin||!overModel(e);
 zoneHover=e;
 volume.style.cursor=outside?'move':'grab';
 if(outside&&zoneDirty)drawZone();
 panZone.hidden=!outside;
}
function refreshZone(w,h,collect){
 clearTimeout(zoneTimer);
 const moving=()=>mode==='grid'||spin||(strobeTimer&&!(shape==='single'&&tableRhomb))||orbit?.moved||ringDrag||
  pinch||gapDrag||cutDrag||panDrag||originDrag||ctrlGesture?.moved;
 if(moving())return;
 const build=()=>{
  if(moving())return;
  zoneX=zoneY=0;
  fieldContours.length=0;collect();
  fieldCircle=enclosingCircle(hull(fieldContours.flat()));
  // Когда окружность шире окна, оставляем доступным фон у контуров.
  const room=Math.min(w,h)/2;
  if(fieldCircle?.r>room)fieldCircle=null;
  if(fieldCircle)fieldCircle.r=Math.min(room,fieldCircle.r+6);
  zonePath=new Path2D();
  if(fieldCircle){
   const {x,y,r}=fieldCircle;
   zonePath.arc(x,y,r,0,Math.PI*2);
  }else for(const points of fieldContours){
   zonePath.moveTo(...points[0]);
   for(const p of points)zonePath.lineTo(...p);
   zonePath.closePath();
  }
  zoneDirty=true;
  if(zoneHover)updateZone(zoneHover);
 };
 if(!zonePath)build();
 else zoneTimer=setTimeout(build,90);
}
function drawZone(){
 if(!zonePath)return;
 zoneDirty=false;
 panZone.width=space.clientWidth;panZone.height=space.clientHeight;
 const c=panZone.getContext('2d');
 // Половина прежней разницы каналов, теперь внутрь и в сторону тёмного.
 // Слой под кубиками сохраняет исходные цвета граней и цифр.
 const base=parseInt(kvPalette.field.slice(1),16);
 const shade=[145,195,231].map((tint,i)=>{
  const channel=(base>>(16-i*8))&255;
  return Math.max(0,channel-Math.abs(tint-channel)*.0475/2);
 });
 c.translate(zoneX,zoneY);
 c.fillStyle='rgb('+shade.join(',')+')';c.fill(zonePath);
}
function overModel(e,useCircle=true){
 const box=volume.getBoundingClientRect(),x=e.clientX-box.left-zoneX,y=e.clientY-box.top-zoneY;
 if(useCircle&&fieldCircle)return Math.hypot(x-fieldCircle.x,y-fieldCircle.y)<=fieldCircle.r;
 return fieldContours.some(points=>points.every(([u,v],i)=>{
  const next=points[(i+1)%points.length],dx=next[0]-u,dy=next[1]-v;
  return dx*(y-v)-dy*(x-u)>=-1e-6;
 }));
}
function constructionTint(mirrored,lower,phase,branch){
 if(branch)return phase===1?'#D2A2FF':'#FFBA78';
 // Без переопределения обе половины получают цвет из одной палитры
 // по размеру рамки, фазе и биту, в том числе после смены палитры.
 return mirrored?buildTints[phase-1]:lower&&growSingle?buildTints[2]:null;
}
// Контуры в координатах грани со стороной 1. Тонкая обводка сохраняет
// контраст на прозрачном нуле и при пользовательской заливке.
const bitGlyphs=[
 new Path2D('M0 -.25 C.2 -.25 .2 .25 0 .25 C-.2 .25 -.2 -.25 0 -.25 Z'),
 new Path2D('M-.14 -.12 L.02 -.25 V.25 M-.13 .25 H.17')
];
function paintFaceDigit(ctx,bit){
 ctx.globalAlpha=bit?1:.85;
 ctx.lineJoin=ctx.lineCap='round';
 ctx.strokeStyle=bit?'#e6f6ff':'#071421';
 ctx.lineWidth=.135;ctx.stroke(bitGlyphs[bit]);
 ctx.strokeStyle=bit?'#102334':'#bbd4e6';
 ctx.lineWidth=.08;ctx.stroke(bitGlyphs[bit]);
}
// Для сплошных граней используем аппаратный буфер глубины. На одну запись
// приходится один кубик. Координаты общих вершин вычисляются в мировой сетке.
let solidRenderer;
function createSolidRenderer(stage=false){
 const surface=document.createElement('canvas');
 const gl=surface.getContext('webgl2',{alpha:true,depth:true,antialias:false});
 if(!gl)return null;
 // Программный WebGL пересекает сотни тысяч кубиков на каждом повороте.
 // Для показа в этом случае быстрее прямое рисование на холсте.
 if(stage){
  const info=gl.getExtension('WEBGL_debug_renderer_info');
  if(info&&/SwiftShader|llvmpipe|softpipe/i.test(gl.getParameter(info.UNMASKED_RENDERER_WEBGL)))return null;
 }
 const program=gl.createProgram();
 function shader(type,source){
  const s=gl.createShader(type);
  gl.shaderSource(s,'#version 300 es\nprecision highp float;\n'+source);
  gl.compileShader(s);gl.attachShader(program,s);gl.deleteShader(s);
 }
 shader(gl.VERTEX_SHADER,`
 layout(location=0) in vec4 box;
 layout(location=1) in vec4 color;
 layout(location=2) in vec4 line;
 uniform mat3 basis;
 uniform vec4 viewport;
 uniform vec2 pixels;
 ${stage?'uniform vec4 poses[9];':''}
 flat out vec4 bounds;
 flat out vec4 face;
 flat out vec4 rim;
 void main(){
  vec2 corners[6]=vec2[6](vec2(-1,-1),vec2(1,-1),vec2(1,1),vec2(-1,-1),vec2(1,1),vec2(-1,1));
  bounds=box;face=color;rim=line;
  ${stage?`
  // Полуребро равно четверти размера рамки. Каждый уровень получает
  // один сдвиг от исходного кадра, в нижней половине ход по Y обратный.
  int level=int(round(log2(4.*box.w)));
  vec4 pose=poses[level];
  if(pose.w<=0.){gl_Position=vec4(2.,2.,2.,1.);return;}
  bounds.xyz+=vec3(pose.x,box.y>0.?-pose.y:pose.y,pose.z);
  bounds.w*=pose.w;`:''}
  vec2 radius=(abs(basis[0].xy)+abs(basis[1].xy)+abs(basis[2].xy))*bounds.w;
  vec2 p=(basis*bounds.xyz).xy+corners[gl_VertexID]*radius;
  // Берём все пиксели, пересекающие прямоугольник проекции. Принадлежность
  // центров пикселей кубу решается только в шейдере лучей.
  vec2 screen=(1.+viewport.xy+p*viewport.zw)*pixels;
  vec2 side=corners[gl_VertexID]*sign(viewport.zw);
  gl_Position=vec4((side*ceil(side*screen))/pixels-1.,0.,1.);
 }`);
 shader(gl.FRAGMENT_SHADER,`
 uniform mat3 basis;
 uniform vec4 ray;
 uniform float rangeZ;
 uniform vec3 field;
 uniform sampler2D digits;
 uniform float ratio;
 uniform bool rhomb;
 flat in vec4 bounds;
 flat in vec4 face;
 flat in vec4 rim;
 out vec4 frag;
 void main(){
  vec2 screen=(gl_FragCoord.xy-ray.xy)*ray.zw;
  vec3 origin=transpose(basis)*vec3(screen,0.);
  vec3 dir=transpose(basis)*vec3(0.,0.,1.);
  // Пересекаем луч с тремя парами граней. Плоскость задаём до
  // вычитания начала луча, чтобы общие грани имели одинаковую глубину.
  float front=1e30,back=-1e30;
  int nearAxis=0,farAxis=0;
  for(int a=0;a<3;a++){
   if(dir[a]==0.){
    if(abs(origin[a]-bounds[a])>bounds.w)discard;
   }else{
    float r=sign(dir[a])*bounds.w;
    float hi=((bounds[a]+r)-origin[a])/dir[a];
    float lo=((bounds[a]-r)-origin[a])/dir[a];
    if(hi<front){front=hi;nearAxis=a;}
    if(lo>back){back=lo;farAxis=a;}
   }
  }
  if(front<back)discard;
  bool rear=face.a<0.;
  float z=rear?back:front;
  int i=rear?farAxis:nearAxis;
  gl_FragDepth=.5-.5*z/rangeZ;
  vec3 local=(origin+z*dir-bounds.xyz)/bounds.w;
  int j=i==0?2:0,k=i==1?2:1;
  vec2 u=basis[j].xy,d=basis[k].xy;
  float down=d.y<0.?-1.:1.;
  vec2 uv=vec2(local[j]*(u.x*d.y-u.y*d.x<0.?-down:down),local[k]*down);
  float projected=bounds.w*abs(dir[i])/ray.z;
  vec2 dist=(1.-abs(uv))*projected/max(vec2(1e-8),vec2(length(d),length(u)));
  float edge=clamp(.52*ratio+.5-min(dist.x,dist.y),0.,1.);
  if(face.a<=0.){
   float a=edge*(rear?.10:.22);
   if(a==0.)discard;
   frag=vec4(rim.rgb*a,a);
   return;
  }
  float shade=i==0?.24:(i==1?(dir[i]<0.?0.:.45):.12);
  if(rhomb){
   if(i==2)shade=0.;
   edge*=smoothstep(0.,2.,bounds.w/(ray.z*ratio));
  }
  vec3 rgb=mix(mix(face.rgb,field,face.a==1.?shade:0.),rim.rgb,edge);
  // Чёрная клетка пустоты с цветным кантом на каждой грани.
  if(face.a==3.)rgb=rim.rgb*mix(shade*.32,1.,edge);
  if(face.a==4.){
   // По одному RGB24 на каждую грань. У соседа знак нормали обратный.
   float code=dir[i]<0.?face[i]:rim[i];
   vec3 tint=mod(floor(code/vec3(65536.,256.,1.)),256.)/255.;
   float other=i==1?(dir[i]<0.?.45:0.):shade;
   vec3 fill=code<0.?vec3(0.):mix(tint,field,other);
   rgb=mix(fill,vec3(44.,61.,77.)/255.,edge);
  }
  if(rim.w>=0.&&2.*projected>=5.*ratio){
   vec4 mark=textureLod(digits,vec2((uv.x+1.)*.25+rim.w*.5,(uv.y+1.)*.5),max(0.,log2(64./projected)));
   rgb=mix(rgb,mark.rgb,mark.a);
  }
  frag=vec4(rgb,1.);
 }`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))return null;
 gl.useProgram(program);
 const uniform=name=>gl.getUniformLocation(program,name);
 const texture=document.createElement('canvas');texture.width=256;texture.height=128;
 const ink=texture.getContext('2d');
 for(const bit of [0,1]){
  ink.setTransform(128,0,0,128,64+128*bit,64);paintFaceDigit(ink,bit);
 }
 gl.bindTexture(gl.TEXTURE_2D,gl.createTexture());
 gl.texImage2D(gl.TEXTURE_2D,0,gl.RGBA,gl.RGBA,gl.UNSIGNED_BYTE,texture);
 gl.generateMipmap(gl.TEXTURE_2D);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MIN_FILTER,gl.LINEAR_MIPMAP_LINEAR);
 gl.texParameteri(gl.TEXTURE_2D,gl.TEXTURE_MAG_FILTER,gl.LINEAR);
 gl.bindBuffer(gl.ARRAY_BUFFER,gl.createBuffer());
 for(let i=0;i<3;i++){
  gl.enableVertexAttribArray(i);gl.vertexAttribPointer(i,4,gl.FLOAT,false,48,i*16);gl.vertexAttribDivisor(i,1);
 }
 const colors=new Map();
 const probe=document.createElement('canvas').getContext('2d',{willReadFrequently:true});
 function rgb(color){
  if(!colors.has(color)){
   probe.fillStyle=color;probe.fillRect(0,0,1,1);
   colors.set(color,Array.from(probe.getImageData(0,0,1,1).data.slice(0,3),n=>n/255));
  }
  return colors.get(color);
 }
 // RGB24 точно представим в Float32. Для граней без соседа оставляем −1.
 const contactCodes=new Map();
 function code(tint){
  if(!tint)return -1;
  if(!contactCodes.has(tint))contactCodes.set(tint,parseInt(tint.slice(1),16));
  return contactCodes.get(tint);
 }
 let data=new Float32Array(0),uploaded=null;
 // При вращении плотного ромба на видеокарту достаточно передавать
 // новую матрицу. Цвет общий для всех единиц одной шахматки на уровне.
 function uploadRhomb(layers,palette,bg){
  const field=rgb(bg),colors=layers.map(({size})=>[null,...[1,2].map(phase=>[
   bitColor(size,phase,1,palette[phase]),kvPalette.get(size,phase)?.frame??kvPalette.original(size,phase).frame
  ])]);
  const key=bg+JSON.stringify(colors);
  if(uploaded?.layers===layers&&uploaded.key===key)return uploaded;
  const count=layers.reduce((n,l)=>n+l.cubes.length,0);
  if(data.length<count*12)data=new Float32Array(count*12);
  let i=0,range=1;
  for(let k=layers.length-1;k>=0;k--){
   const {size,cubes}=layers[k],half=cubeEdge(size)/2;
   const materials=colors[k].map(pair=>{
    if(!pair)return null;
    const rim=rgb(pair[1]).map((v,j)=>v*.46+field[j]*.54);
    return [...rgb(pair[0]),1,...rim,-1];
   });
   for(const {x,y,z,phase} of cubes){
    range=Math.max(range,Math.abs(x)+Math.abs(y)+Math.abs(z)+size);
    data[i++]=x;data[i++]=y;data[i++]=z;data[i++]=half;
    data.set(materials[phase],i);i+=8;
   }
  }
  gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,i),gl.DYNAMIC_DRAW);
  return uploaded={layers,key,count,range};
 }
 return (ctx,visible,axes,ox,oy,scale,ratio,palette,bg,labels,rhomb=false,batch=null,poses=null)=>{
  if(gl.isContextLost())return false;
  const w=ctx.canvas.width,h=ctx.canvas.height;
  if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h}
  if(gl.drawingBufferWidth!==w||gl.drawingBufferHeight!==h)return false;
  if(!batch)uploaded=null;
  if(data.length<visible.length*36)data=new Float32Array(visible.length*36);
  const field=rgb(bg);
  let count=0,wire=0,range=1;
  // При одинаковой глубине последней рисуем меньшую клетку.
  visible.sort((a,b)=>b.size-a.size);
  for(const {d,edge,size,mirrored} of visible){
   const empty=d.bit===null;
   const tint=d.tint??constructionTint(mirrored,d.lower,d.phase,d.branch);
   const custom=tint?null:kvPalette.get(size,d.phase);
   const frame=rgb(tint??custom?.frame??kvPalette.original(size,d.phase).frame);
   const fill=rgb(tint??bitColor(size,d.phase,d.bit,palette[d.phase]));
   const number=labels&&size===1&&edge>=9&&!empty?d.bit:-1;
   range=Math.max(range,Math.abs(d.x)+Math.abs(d.y)+Math.abs(d.z)+size);
   for(let pass=0;pass<=(empty?1:0);pass++){
    let i=(empty?visible.length+wire++:count++)*12;
    data[i++]=d.x;data[i++]=d.y;data[i++]=d.z;data[i++]=(d.compareEdge??cubeEdge(size))/2;
    if(d.contacts){
     for(const sign of [0,1]){
      for(let n=0;n<3;n++)data[i++]=code(d.contacts[2*n+sign]);
      data[i++]=sign?-1:4;
     }
     continue;
    }
    const opacity=custom&&!kvPalette.rainbow ? .42 : .09;
    for(let n=0;n<3;n++)data[i++]=d.bit?fill[n]:field[n]+opacity*(fill[n]-field[n]);
    data[i++]=empty?-pass:(d.hole?3:d.bit?1:2);
    for(let n=0;n<3;n++)data[i++]=empty||d.hole?frame[n]:frame[n]*(d.bit ? .46 : .42)+field[n]*(d.bit ? .54 : .58);
    data[i]=number;
   }
  }
  if(wire)data.copyWithin(count*12,visible.length*12,(visible.length+wire)*12);
  if(batch)({count,range}=uploadRhomb(batch,palette,bg));
  if(stage){
   gl.uniform4fv(uniform('poses[0]'),poses);
   for(let i=0;i<poses.length;i+=4)range=Math.max(range,uploaded.range+Math.abs(poses[i])+Math.abs(poses[i+1])+Math.abs(poses[i+2]));
  }
  gl.uniform1i(uniform('rhomb'),rhomb?1:0);
  gl.viewport(0,0,w,h);gl.enable(gl.DEPTH_TEST);gl.depthFunc(gl.LEQUAL);
  gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
  gl.uniformMatrix3fv(uniform('basis'),false,axes.flat());
  gl.uniform2f(uniform('pixels'),w/2,h/2);
  gl.uniform4f(uniform('viewport'),2*ox*ratio/w-1,1-2*oy*ratio/h,2*scale*ratio/w,-2*scale*ratio/h);
  gl.uniform4f(uniform('ray'),ox*ratio,h-oy*ratio,1/(scale*ratio),-1/(scale*ratio));
  gl.uniform1f(uniform('rangeZ'),range);gl.uniform1f(uniform('ratio'),ratio);
  gl.uniform3fv(uniform('field'),field);
  if(!batch)gl.bufferData(gl.ARRAY_BUFFER,data.subarray(0,count*12),gl.DYNAMIC_DRAW);
  gl.drawArraysInstanced(gl.TRIANGLES,0,6,count);
  if(wire){
   gl.bufferData(gl.ARRAY_BUFFER,data.subarray(count*12,(count+wire)*12),gl.DYNAMIC_DRAW);
   gl.depthMask(false);gl.enable(gl.BLEND);gl.blendFunc(gl.ONE,gl.ONE_MINUS_SRC_ALPHA);
   gl.drawArraysInstanced(gl.TRIANGLES,0,6,wire);
   gl.disable(gl.BLEND);gl.depthMask(true);
  }
  ctx.save();ctx.resetTransform();ctx.drawImage(surface,0,0);ctx.restore();
  return true;
 };
}
// Луч каждого пикселя пересекает три ближние плоскости куба. Ближайшая
// точка куба на луче ограничена наименьшей из этих трёх глубин.
// Для прозрачных граней храним упорядоченные фрагменты одной строки.
const depthCanvas=document.createElement('canvas');
const depthContext=depthCanvas.getContext('2d');
function paintDepth(ctx,visible,axes,ox,oy,scale,ratio,draw){
 const w=ctx.canvas.width,h=ctx.canvas.height;
 if(!w||!h||!visible.length)return;
 const plane=([u,v,z])=>Math.abs(z)<1e-8?[0,0,0]:[-u/z,-v/z,1/z];
 const [A,B,C]=axes.map(plane);
 const cut=!visible[0].d.compareEdge&&section&&[0,1,2].map(i=>projectPart(section.n,axes,i));
 const cap=cut&&cut[2]>1e-9?plane(cut):null;
 const unit=scale*ratio;
 const front=(a,p,r)=>a[2]?unit*(p+Math.sign(a[2])*r)*a[2]:Infinity;
 const tiles=[];
 let left=w,right=0,top=h,bottom=0;
 for(const {x,y,d,edge,sprites,size,mirrored,mesh} of visible){
  const cx=x*ratio,cy=y*ratio,r=Math.ceil(edge*ratio+2);
  const cache=!mesh&&edge<=48;
  const id=d.contacts?'contacts/'+d.contacts.join('/')+'/'+d.phase:d.tint?d.tint+d.phase:d.phase*3+(d.bit??2)+(d.lower?6:0);
  const x0=cache?Math.floor(cx)-r:Math.max(0,Math.floor(cx)-r);
  const y0=cache?Math.floor(cy)-r:Math.max(0,Math.floor(cy)-r);
  const x1=cache?x0+2*r:Math.min(w,Math.ceil(cx)+r);
  const y1=cache?y0+2*r:Math.min(h,Math.ceil(cy)+r);
  if(x1<=0||y1<=0||x0>=w||y0>=h)continue;
  let image=cache&&sprites[id];
  if(!image){
   const tile=document.createElement('canvas');
   tile.width=x1-x0;tile.height=y1-y0;
   const c=tile.getContext('2d',{willReadFrequently:true});
   c.translate(cache?r:cx-x0,cache?r:cy-y0);c.scale(edge*ratio,edge*ratio);
   draw(c,edge,d.phase,d.bit,size,d.tint??constructionTint(mirrored,d.lower,d.phase,d.branch),mesh,false,d.hole,d.contacts);
   image=c.getImageData(0,0,tile.width,tile.height);
   if(cache)sprites[id]=image;
  }
  const fx=cache?cx-x0-r:0,fy=cache?cy-y0-r:0;
  const radius=(d.compareEdge??cubeEdge(size))/2;
  tiles.push({x0,y0,x1:Math.min(w,x1),y1,size,image,
   w0:(1-fx)*(1-fy),w1:fx*(1-fy),w2:(1-fx)*fy,w3:fx*fy,
   a:front(A,d.x,radius),b:front(B,d.y,radius),c:front(C,d.z,radius),
   cap:mesh&&cap?unit*section.limit*cap[2]:Infinity});
  left=Math.min(left,Math.max(0,x0));right=Math.max(right,Math.min(w,x1));
  top=Math.min(top,Math.max(0,y0));bottom=Math.max(bottom,Math.min(h,y1));
 }
 if(right<=left||bottom<=top)return;
 tiles.sort((a,b)=>a.y0-b.y0);
 const width=right-left,height=bottom-top;
 if(depthCanvas.width!==width||depthCanvas.height!==height){
  depthCanvas.width=width;depthCanvas.height=height;
 }
 const result=depthContext.createImageData(width,height),out=result.data;
 const heads=new Uint32Array(w),active=[];
 let next=new Uint32Array(w*4),depth=new Float64Array(w*4),sizes=new Float64Array(w*4),rgba=new Uint32Array(w*4);
 function grow(a){const b=new a.constructor(a.length*2);b.set(a);return b}
 let start=0;
 for(let y=top;y<bottom;y++){
  while(start<tiles.length&&tiles[start].y0<=y)active.push(tiles[start++]);
  heads.fill(0);let used=0;
  const v=y+.5-oy*ratio;
  for(let j=active.length-1;j>=0;j--){
   const t=active[j];
   if(y>=t.y1){active[j]=active[active.length-1];active.pop();continue}
   const data=t.image.data,first=Math.max(0,t.x0),stride=t.image.width*4;
   const interpolate=t.w0!==1&&y>t.y0;
   let k=((y-t.y0)*t.image.width+first-t.x0)*4;
   const a=t.a+v*A[1],b=t.b+v*B[1],c=t.c+v*C[1];
   for(let x=first;x<t.x1;x++,k+=4){
    let alpha=data[k+3],red=data[k],green=data[k+1],blue=data[k+2];
    // Центры мелких кубов двигаются непрерывно и между соседними пикселями.
    // Интерполируем с учётом альфа-канала, чтобы не затемнять рёбра.
    if(interpolate&&x>t.x0){
     const l=k-stride;
     const p=alpha*t.w0,q=data[k-1]*t.w1,r=data[l+3]*t.w2,s=data[l-1]*t.w3;
     const sum=p+q+r+s;
     alpha=Math.round(sum);
     if(!alpha)continue;
     red=Math.round((red*p+data[k-4]*q+data[l]*r+data[l-4]*s)/sum);
     green=Math.round((green*p+data[k-3]*q+data[l+1]*r+data[l-3]*s)/sum);
     blue=Math.round((blue*p+data[k-2]*q+data[l+2]*r+data[l-2]*s)/sum);
    }else if(!alpha)continue;
    const u=x+.5-ox*ratio;
    let z=Math.min(a+u*A[0],b+u*B[0],c+u*C[0]);
    if(cap)z=Math.min(z,t.cap+u*cap[0]+v*cap[1]);
    let prev=0,i=heads[x];
    // На общей плоскости сохраняем приоритет меньшей клетки.
    while(i&&(depth[i]>z||(depth[i]===z&&sizes[i]<=t.size))){
     prev=i;i=next[i];
    }
    if(prev&&(rgba[prev]>>>24)===255)continue;
    if(++used===next.length){next=grow(next);depth=grow(depth);sizes=grow(sizes);rgba=grow(rgba)}
    if(prev)next[prev]=used;else heads[x]=used;
    next[used]=alpha===255?0:i;
    depth[used]=z;sizes[used]=t.size;
    rgba[used]=red|green<<8|blue<<16|alpha<<24;
   }
  }
  let offset=(y-top)*width*4;
  for(let x=left;x<right;x++,offset+=4){
   if(!heads[x])continue;
   let r=0,g=0,b=0,a=0;
   for(let i=heads[x];i;i=next[i]){
    const color=rgba[i],weight=(color>>>24)*(1-a/255);
    r+=(color&255)*weight;g+=((color>>>8)&255)*weight;b+=((color>>>16)&255)*weight;a+=weight;
   }
   out[offset]=r/a;out[offset+1]=g/a;out[offset+2]=b/a;out[offset+3]=a;
  }
 }
 depthContext.putImageData(result,0,0);
 ctx.save();ctx.resetTransform();ctx.drawImage(depthCanvas,left,top);ctx.restore();
}
// Большой блок — каркас, а не восемь новых битов. На обеих стенках
// от центра единицы до центра блока идём по +X, −Y и −Z на полребра.
function unitBlockOffset(layer){
 if(layer.size!==1||!unitFramesOn()||solidBits||marksOnly||layer.branch||section)return null;
 const shift=[.5,layer.partId===2||layer.partId===3 ? .5 : -.5,-.5];
 if(!layer.transform)return shift;
 const origin=layer.transform(0,0,0);
 return layer.transform(...shift).map((v,i)=>v-origin[i]);
}
function drawUnitBlocks(c,list,axes,scale,ox,oy,w,h){
 if(scale<3||!list.some(unitBlockOffset))return;
 // Три семейства прямых, по сетке 3×3 поперёк каждой оси.
 const outline=new Path2D(),inside=new Path2D();
 for(let i=0;i<3;i++){
  const a=axes[i],b=axes[(i+1)%3],d=axes[(i+2)%3];
  for(const j of [-1,0,1])for(const k of [-1,0,1]){
   const path=j&&k?outline:inside;
   const x=j*b[0]+k*d[0],y=j*b[1]+k*d[1];
   path.moveTo((x-a[0])*scale,(y-a[1])*scale);
   path.lineTo((x+a[0])*scale,(y+a[1])*scale);
  }
 }
 c.save();
 for(const layer of list){
  const shift=unitBlockOffset(layer);
  if(!shift)continue;
  const left=ox+scale*projectPart(shift,axes,0),top=oy+scale*projectPart(shift,axes,1);
  const colors=[null,...[1,2].map(p=>(kvPalette.get(1,p)??kvPalette.original(1,p)).frame)];
  const [X,Y,Z]=axes;
  for(const d of layer.cubes){
   if(d.bit!==1||!shownPoint(d))continue;
   const x=left+scale*(d.x*X[0]+d.y*Y[0]+d.z*Z[0]);
   const y=top+scale*(d.x*X[1]+d.y*Y[1]+d.z*Z[1]);
   if(x< -2*scale||y< -2*scale||x>w+2*scale||y>h+2*scale)continue;
   c.save();c.translate(x,y);
   c.strokeStyle=constructionTint(layer.mirrored,d.lower,d.phase,false)??colors[d.phase];
   if(scale>=6){c.globalAlpha=.24;c.lineWidth=1;c.stroke(inside)}
   c.globalAlpha=.63;c.lineWidth=1.25;c.stroke(outline);
   c.restore();
  }
 }
 c.restore();
}
// Номер принадлежит единице таблицы. При развороте на две стенки
// обе её копии сохраняют номер, на общей оси остаётся одна подпись.
function paintMoveNumbers(c,visible,axes){
 const labels=[],used=new Set();
 c.save();c.textBaseline='middle';c.textAlign='center';c.lineJoin='round';
 for(const {d,x,y,edge,size} of visible){
  if(!d.move||moveFocus&&d.move!==moveFocus&&d.hit!==moveFocus||!moveFocus&&edge<13)continue;
  const phase=d.hit&&moveFocus===d.hit?3-d.phase:d.phase;
  const color=moveColors[phase];
  const number=d.hit?d.hit+'⊕'+d.move:String(d.move);
  const text=moveFocus?'№'+number+' · '+size+'×'+size+' · ребро '+String(cubeEdge(size)).replace('.',','):number;
  const depth=projectPart([d.x,d.y,d.z],axes,2);
  labels.push({x,y,text,color,depth});
  if(!moveFocus)continue;
  const now=quarters[framePosition(1,phase)];
  const prev=previousStep==null?now:quarters[boardCorner(phase,previousStep)];
  const pos=q=>[0,1].map(i=>(i?y:x)+edge*((q.x-now.x)*(d.arm?-axes[2][i]:axes[0][i])+
   (q.y-now.y)*(d.lower||d.reflectedRow?-1:1)*axes[1][i]));
  c.setLineDash([3,3]);c.lineWidth=1.5;c.strokeStyle=color;c.beginPath();
  for(const index of [0,2,1,3])c.lineTo(...pos(quarters[index]));
  c.closePath();c.stroke();c.setLineDash([]);
  for(const q of quarters){
   c.beginPath();c.arc(...pos(q),3,0,2*Math.PI);c.fillStyle=color;c.fill();
  }
  if(prev!==now){
   const [a,b]=pos(prev),angle=Math.atan2(y-b,x-a),len=Math.hypot(y-b,x-a);
   c.save();c.translate(a,b);c.rotate(angle);
   c.beginPath();c.moveTo(0,0);c.lineTo(len,0);
   c.moveTo(len*.55-5,-4);c.lineTo(len*.55,0);c.lineTo(len*.55-5,4);
   c.lineWidth=5;c.strokeStyle='#06111d';c.stroke();
   c.lineWidth=2.5;c.strokeStyle=color;c.stroke();c.restore();
  }
 }
 // При наложении подписей преимущество у ближайшего по глубине кубика.
 labels.sort((a,b)=>b.depth-a.depth);
 // Номер читается в экранных пикселях. Размер кубика задаёт только рамка.
 const font=moveFocus?15:13;
 c.font='bold '+font+'px monospace';
 for(const {x,y,text,color} of labels){
  const w=Math.ceil(c.measureText(text).width/2)+4,h=Math.ceil(font*.55)+2;
  const slots=[];
  for(let i=Math.floor((x-w)/6);i<=Math.floor((x+w)/6);i++)
   for(let j=Math.floor((y-h)/6);j<=Math.floor((y+h)/6);j++)slots.push(i*65536+j);
  if(slots.some(k=>used.has(k)))continue;
  for(const k of slots)used.add(k);
  c.fillStyle='#08131ef5';c.fillRect(x-w,y-h,2*w,2*h);
  c.strokeStyle=color;c.lineWidth=moveFocus?2:1;c.strokeRect(x-w,y-h,2*w,2*h);
  c.fillStyle=color;c.fillText(text,x,y+.5);
 }
 c.restore();
}
// При переносе статичной 3D-сцены глубина и проекции кубов не меняются.
// Сохраняем только полностью попавший в холст слой, до рисования осей.
// Если кадр обрезан или строится заново, используем обычную отрисовку.
let panImage=null;
function shiftCubeImage(dx,dy){
 const frame=panImage;
 if(!frame||flight||spin||strobeTimer||mode!=='space'||faceScene!==frame.scene||
    volume.clientWidth!==frame.w||space.clientHeight!==frame.h)return false;
 const {image,ratio,w,h,measure,scene}=frame;
 frame.x+=dx;frame.y+=dy;
 const c=volume.getContext('2d');
 c.save();c.resetTransform();
 c.clearRect(0,0,image.width,image.height);
 if(frame.black){c.fillStyle='#000';c.fillRect(0,0,image.width,image.height)}
 c.drawImage(image,frame.x*ratio,frame.y*ratio);c.restore();
 scene.ox=frame.ox+frame.x;scene.oy=frame.oy+frame.y;
 drawFaceMarker();
 if(measure){
  axisHits.length=0;
  const {x,y}=frame;
  // Карта занятых ячеек остаётся в координатах исходного снимка.
  const space={step:measure.space.step,prepare(){},occupied:(u,v)=>measure.space.occupied(u-x,v-y)};
  paintAxes(c,w,h,{...measure,ox:measure.ox+x,oy:measure.oy+y,space});
 }
 return true;
}
function paintCubes(c,list,w,h,palette,bg,ratio,state,boundsLayers,centerLayers,black){
 const {mode,exactView,pan3,canvas:preview}=state;
 const {ca,sa,ce,se}=camera(state);
 // Три ортонормированных направления в координатах экрана и глубины.
 const axes=projectedAxes(state),[X,Y,Z]=axes;
 const numbered=!preview&&traceMoves()&&!marksOnly&&mode!=='diamond';
 const labelUnits=faceBits&&!preview&&!numbered;
 const extent=i=>axes.reduce((v,a)=>v+Math.abs(a[i]),0)/2;
 const rx=extent(0),ry=extent(1);
 let xmin=Infinity,xmax=-Infinity,ymin=Infinity,ymax=-Infinity;
 for(const layer of boundsLayers){
  const edge=cubeEdge(layer.size);
  // Рамки неподвижны. Камера охватывает все четыре положения бита,
  // включая ещё пустые четверти. Появление нулей и XOR не двигают вид.
  if(layer.frameBox&&!preview){
   const {l,r,t,b}=layer.frameBox,half=edge/2;
   for(const arm of layer.single?[0]:[0,1])for(const x of [l+half,r-half])for(const y of [t+half,b-half]){
    let p=crossPoint(layer,arm,x,y);
    if(layer.transform)p=layer.transform(...p);
    const u=projectPart(p,axes,0),v=projectPart(p,axes,1);
    xmin=Math.min(xmin,u-edge*rx);xmax=Math.max(xmax,u+edge*rx);
    ymin=Math.min(ymin,v-edge*ry);ymax=Math.max(ymax,v+edge*ry);
   }
   continue;
  }
  // Масштаб и центр сохраняются при переходе между четвертями.
  const du=layer.frameOffsets?.map(p=>projectPart(p,axes,0))??[0];
  const dv=layer.frameOffsets?.map(p=>projectPart(p,axes,1))??[0];
  const left=Math.min(...du)-edge*rx,right=Math.max(...du)+edge*rx;
  const top=Math.min(...dv)-edge*ry,bottom=Math.max(...dv)+edge*ry;
  const shift=unitBlockOffset(layer);
  const dx=shift?projectPart(shift,axes,0):0,dy=shift?projectPart(shift,axes,1):0;
  for(const d of crossCells(layer)){
   const u=exactView?exactView.u(d.x,d.y,d.z):d.x*X[0]+d.y*Y[0]+d.z*Z[0];
   const v=exactView?exactView.v(d.x,d.y,d.z):d.x*X[1]+d.y*Y[1]+d.z*Z[1];
   if(shift&&d.bit===1){
    xmin=Math.min(xmin,u+dx-2*rx);xmax=Math.max(xmax,u+dx+2*rx);
    ymin=Math.min(ymin,v+dy-2*ry);ymax=Math.max(ymax,v+dy+2*ry);
   }else{
    xmin=Math.min(xmin,u+left);xmax=Math.max(xmax,u+right);
    ymin=Math.min(ymin,v+top);ymax=Math.max(ymax,v+bottom);
   }
  }
 }
 if(!(xmax>xmin)){if(!preview){pendingSnap=null;cutGuide.setAttribute('hidden','')}return}
 // В I вписываем обе стенки по крайним граням. Ось вращения остаётся на месте.
 const pivot=baseOrigin(),fitWhole=classic||preview||list[0].single;
 const px=fitWhole?(xmin+xmax)/2:projectPart(pivot,axes,0);
 const py=fitWhole?(ymin+ymax)/2:projectPart(pivot,axes,1);
 const compact=shape==='center'&&!preview&&w<500;
 let room=h;
 if(shape==='center'&&!preview){
  const toolbar=host.querySelector('#sq-rotation-panel').getBoundingClientRect();
  const canvas=c.canvas.getBoundingClientRect(),top=toolbar.top-canvas.top;
  const middle=canvas.left+canvas.width/2;
  if(toolbar.left<middle&&middle<toolbar.right&&top>h/2&&top<h)room=top;
 }
 const fitScale=Math.min((compact ? .31 : .45)*w/Math.max(px-xmin,xmax-px),.45*room/Math.max(py-ymin,ymax-py));
 const scale=projectionScale(state,fitScale);
 if(!classic&&!preview&&allFrames)keepViewScale();
 const {baseX,baseY}=placeFigure(state,axes,scale,w/2-px*scale,room/2-py*scale);
 if(!preview&&focusFace){
  focusFace=false;
  if(selectedFace&&list.includes(selectedFace.layer)){
   const [cx,cy]=faceCenter(selectedFace,axes,scale);
   pan3.x=w/2-baseX-cx;pan3.y=h*(selectedFace.laid ? .72 : .5)-baseY-cy;save();
  }
 }
 const ox=baseX+pan3.x,oy=baseY+pan3.y;
 if(state.firstRows&&!marksOnly&&!list[0].centersOnly&&!list[0].abcdef){
  fiveScene={ox,oy,axes,scale,list};
 }
 if(!preview&&pendingSnap&&snapCenters(centerLayers,axes,scale,ox,oy,w,h))return paintSpace();
 if(!preview){
  if(marksOnly&&selectedFace)clearFace();
  faceScene={axes,list,scale,ox,oy,shiftStep:figureStep(boundsLayers)};
  if(section)faceScene.cutCenter=drawCutGuide(faceScene,w,h);
  updatePeriod(list,faceScene.cutCenter);
  drawFaceMarker();
  const scene=faceScene;
  refreshZone(w,h,()=>cubeContours(list,axes,scene.ox,scene.oy,scale));
 }
 if(!preview&&list[0].abcdef&&attaching()&&faceOutline)FaceBoards.outline(c,rowLimit-1,axes,ox,oy,scale);
 const measure=measureAxes(preview,axes,ox,oy,scale,w,h);
 const centers=()=>{
  if(list[0].abcdef&&shape==='center'){
   const s=shells.current;
   if(s.outline)CenterShells.drawOutline(c,s,axes,ox,oy,scale);
   if(s.slice&&s.cut!=='eq')CenterShells.drawPlane(c,s,axes,ox,oy,scale);
  }
  markCenters(c,centerLayers,axes,scale,ox,oy,w,h,palette,bg,exactView,measure);
 };
 if(marksOnly||list[0].centersOnly){
  centers();paintAxes(c,w,h,measure);return;
 }
 const rhomb=list[0].rhombZ!==undefined;
 if(rhomb&&solidBits&&!section&&!measure&&!numbered&&!labelUnits&&mode==='space'&&
    list.every(l=>[1,2].every(phase=>faceFill(l.size,phase)===1))){
  if(solidRenderer===undefined)solidRenderer=createSolidRenderer();
  if(solidRenderer?.(c,[],axes,ox,oy,scale,ratio,palette,bg,false,true,list)){
   centers();return;
  }
 }
 // Для плотной миниатюры выбираем ближайшую ячейку в каждом пикселе.
 // Полноразмерные карты используют обычный рендерер граней.
 if(preview?.mini&&list.reduce((n,l)=>n+l.cubes.length,0)>12000){
  const depth=new Float32Array(w*h).fill(-Infinity),pixels=new Array(w*h),owners=new Array(w*h);
  for(const layer of list)for(const d of layer.cubes){
   if(d.bit===null||!shownPoint(d)||!keptCube(d,layer.size))continue;
   const x=Math.floor(ox+(d.x*X[0]+d.y*Y[0]+d.z*Z[0])*scale);
   const y=Math.floor(oy+(d.x*X[1]+d.y*Y[1]+d.z*Z[1])*scale);
   if(x<0||x>=w||y<0||y>=h)continue;
   const k=y*w+x,z=d.x*X[2]+d.y*Y[2]+d.z*Z[2];
   if(z<depth[k])continue;
   depth[k]=z;pixels[k]=d;owners[k]=layer;
  }
  pixels.forEach((d,i)=>{
   const layer=owners[i];
   const {phase,bit}=d,custom=kvPalette.get(layer.size,phase);
   const tint=d.tint??constructionTint(layer.mirrored,d.lower,phase,d.branch);
   const base=tint??custom?.frame??palette[phase];
   c.globalAlpha=bit?1:.35;
   c.fillStyle=!faceFill(layer.size,phase)||tint?base:bitColor(layer.size,phase,bit,base);
   c.fillRect(i%w,Math.floor(i/w),1,1);
  });
  centers();return;
 }
 drawUnitBlocks(c,list,axes,scale,ox,oy,w,h);
 const searchOn=!preview&&list[0].abcdef&&pyramidSearch?.selected;
 const pathOn=shape!=='center'&&!attaching()&&!searchOn&&!preview&&list[0].abcdef&&numberPath?.enabled;
 if(mode!=='space'&&!section&&!pathOn&&!searchOn&&!numbered){
  const diamond=mode==='diamond';
  // Суммируем совпадающие клетки до поворота и вращаем вместе с их границами.
  const angled=!diamond&&!Number.isInteger(state.turn);
  const normal=axes.reduce((a,v,i)=>Math.abs(v[2])>Math.abs(axes[a][2])?i:a,0);
  const frontIndex=2*normal+Number(axes[normal][2]>0);
  const [bx,by,bz]=angled?projectedAxes({...state,turn:0}):axes;
  c.save();
  if(diamond){
   c.translate(ox,oy);c.transform(ca,sa*se,-sa,ca*se,0,0);c.translate(-ox,-oy);
  }else if(angled){
   const [cos,sin]=turnTrig(state.turn);
   c.translate(ox,oy);c.transform(cos,sin,-sin,cos,0,0);c.translate(-ox,-oy);
  }
  // Совпавшие проекции одного размера показывают долю единиц.
  // Младшие размеры рисуем поверх старших, сохраняя их контур.
  for(const layer of [...list].sort((a,b)=>b.size-a.size)){
   const bins=new Map(),edge=scale*cubeEdge(layer.size);
   const labels=labelUnits&&layer.size===1&&edge>=9;
   for(const d of layer.cubes){
    if(!shownPoint(d))continue;
    if(measure&&(d.bit!==null||edge>=3)){
     measure.shape(ox+(d.x*X[0]+d.y*Y[0]+d.z*Z[0])*scale,oy+(d.x*X[1]+d.y*Y[1]+d.z*Z[1])*scale,edge,undefined,d.bit!==null);
    }
    // Для ромба объединяем клетки до поворота, в целых координатах XZ.
    const u=diamond?d.x:d.x*bx[0]+d.y*by[0]+d.z*bz[0];
    const v=diamond?d.z:d.x*bx[1]+d.y*by[1]+d.z*bz[1];
    // Продолжение и копия могут выходить далеко за исходные габариты.
    const key=u+','+v;
    if(!bins.has(key))bins.set(key,{u,v,total:0,ones:0,odd:0,lower:0});
    const b=bins.get(key);
    if(d.bit===null){b.emptyPhase=d.phase;continue}
    b.total++;b.ones+=d.bit;b.odd+=Number(d.phase===1);if(d.lower)b.lower++;
    // Цвет по-прежнему показывает долю единиц, цифра принадлежит ближней грани.
    if(labels||layer.abcdef){
     const depth=d.x*X[2]+d.y*Y[2]+d.z*Z[2];
     if(b.depth===undefined||depth>b.depth){b.depth=depth;b.bit=d.bit;b.tint=d.contacts?d.contacts[frontIndex]||'#000':d.tint;b.hole=d.hole;b.contacts=d.contacts;b.phase=d.phase}
    }
   }
   for(const b of bins.values()){
    const x=ox+b.u*scale-edge/2,y=oy+b.v*scale-edge/2;
    if(!diamond&&!angled&&(x>w||y>h||x+edge<0||y+edge<0))continue;
    if(!b.total){
     if(edge>=3){
      c.strokeStyle=kvPalette.get(layer.size,b.emptyPhase)?.frame??palette[b.emptyPhase];c.globalAlpha=.18;c.lineWidth=1;
      c.strokeRect(x,y,edge,edge);
     }
     continue;
    }
    const phase=b.tint?b.phase:b.odd*2>=b.total?1:2,custom=kvPalette.get(layer.size,phase);
    const tint=b.tint??constructionTint(layer.mirrored,b.lower*2>b.total,phase,layer.branch);
    const color=tint??palette[phase];
    c.fillStyle=b.contacts?tint:b.hole?'#000':!tint&&custom?kvPalette.projection(custom,b.ones/b.total):color;
    const faceOpacity=faceFill(layer.size,phase);
    if(faceOpacity){
     c.globalAlpha=faceOpacity*(!tint&&custom?1:.22+.78*b.ones/b.total);
     c.fillRect(x,y,edge,edge);
    }
    if(b.hole||edge>=3||faceOpacity<1){
     c.lineWidth=Math.min(1.5,edge*.38);
     c.strokeStyle=b.contacts?'#2c3d4d':tint??custom?.frame??kvPalette.original(layer.size,phase).frame;
     c.globalAlpha=.30+.6*b.ones/b.total;
     c.strokeRect(x+c.lineWidth/2,y+c.lineWidth/2,edge-c.lineWidth,edge-c.lineWidth);
    }
    if(labels){
     c.save();c.translate(x+edge/2,y+edge/2);
     c.scale(edge,diamond&&se<0?-edge:edge);
     paintFaceDigit(c,b.bit);c.restore();
    }
   }
  }
  c.restore();centers();paintAxes(c,w,h,measure);return;
 }
 // Для одинаковых кубов проекции видимых граней совпадают с точностью до переноса.
 // На малых масштабах сохраняем рисунок одного куба на кадр и тип бита.
 const faces=[];
 for(let i=0;i<3;i++){
  const a=axes[i],b=axes[(i+1)%3],d=axes[(i+2)%3];
  if(Math.abs(a[2])<1e-8)continue;
  const sign=Math.sign(a[2]);
  const path=new Path2D();
  for(const [j,k] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
   const coord=t=>(sign*a[t]+j*b[t]+k*d[t])/2;
   path.lineTo(coord(0),coord(1));
  }
  path.closePath();
  faces.push({path,axis:i,sign,shade:[.24,sign<0?0:.45,.12][i]});
 }
 // Три семейства по четыре ребра. Задние видны сквозь заливку.
 const frontLines=new Path2D(),backLines=new Path2D();
 const tilted=axes.every(a=>Math.abs(a[2])>1e-8);
 for(let i=0;i<3;i++){
  const a=axes[i],b=axes[(i+1)%3],d=axes[(i+2)%3];
  for(const j of [-1,1])for(const k of [-1,1]){
   const rear=j*b[2]<=0&&k*d[2]<=0;
   if(rear&&!tilted)continue;
   const path=rear?backLines:frontLines;
   const x=j*b[0]+k*d[0],y=j*b[1]+k*d[1];
   path.moveTo((x-a[0])/2,(y-a[1])/2);
   path.lineTo((x+a[0])/2,(y+a[1])/2);
  }
 }
 const sections=new Map();
 function cube(ctx,edge,phase,bit,size,tint,mesh,pathCell=false,hole=false,contacts=null){
  const front=mesh?.front??frontLines;
  const custom=tint?null:kvPalette.get(size,phase);
  const frame=contacts?'#2c3d4d':tint??custom?.frame??kvPalette.original(size,phase).frame;
  if(bit===null){
   ctx.strokeStyle=frame;ctx.lineWidth=Math.min(.21,1/edge);
   ctx.globalAlpha=.10;ctx.stroke(mesh?.back??backLines);
   ctx.globalAlpha=.22;ctx.stroke(front);
   return;
  }
  const faceOpacity=pathCell?1:faceFill(size,phase);
  const alpha=faceOpacity*(bit?1:custom&&!kvPalette.rainbow ? .42 : .09);
  // В окне первых рядов помечаем единицы всех уровней после расчёта XOR.
  // В основном объёме «01» по-прежнему относится только к уровню 1×1.
  const numbered=edge>=9&&(state.firstRows?bit===1:labelUnits&&size===1);
  ctx.lineWidth=Math.min(.21,1/edge);
  ctx.strokeStyle=frame;
  if((tilted||mesh)&&faceOpacity<1){
   ctx.globalAlpha=bit ? .6 : .25;ctx.stroke(mesh?.back??backLines);
  }
  if(alpha){
   const fill=hole?'#000':tint??bitColor(size,phase,bit,palette[phase]);
   for(const {path,shade,axis,sign} of (mesh?.faces??faces)){
    if(contacts){
     const neighbor=contacts[axis*2+Number(sign>0)];
     ctx.globalAlpha=alpha;ctx.fillStyle=neighbor||'#000';ctx.fill(path);
     const other=axis===1?(sign<0 ? .45 : 0):shade;
     if(neighbor&&other){ctx.fillStyle=bg;ctx.globalAlpha=other*alpha;ctx.fill(path)}
     continue;
    }
    // У нуля слабый оттенок даже при полной заливке. В режиме «01»
    // под ним закрываем дальние цифры, сохраняя выбранную прозрачность.
    if(numbered&&!bit){
     ctx.fillStyle=bg;ctx.globalAlpha=faceOpacity;ctx.fill(path);
    }
    ctx.fillStyle=fill;ctx.globalAlpha=alpha;ctx.fill(path);
    if(bit&&shade&&!(rhomb&&axis===2)){
     ctx.fillStyle=hole?frame:bg;ctx.globalAlpha=shade*alpha*(hole ? .32 : 1);ctx.fill(path);
    }
   }
  }
  // Тёмная подложка отделяет цветную линию от грани близкого оттенка.
  if(bit&&alpha){
   ctx.strokeStyle=bg;ctx.globalAlpha=.94*alpha;ctx.stroke(front);
  }
  ctx.strokeStyle=frame;ctx.globalAlpha=bit?(hole||custom&&!kvPalette.rainbow?1:1-.54*alpha):.42;
  ctx.stroke(front);
  if(numbered){
   for(const {path,axis,sign} of mesh?.faces??faces){
    if(axis===3)continue;
    const normal=axes[axis];
    if(Math.abs(normal[2])*edge<5)continue;
    // Боковые грани ориентированы вдоль Y, горизонтальные — вдоль Z.
    // Выбираем направление вправо без зеркального отражения цифры.
    const u=axis===0?Z:X,v=axis===1?Z:Y;
    const down=v[1]<0?-1:1;
    const right=(u[0]*v[1]-u[1]*v[0])<0?-down:down;
    ctx.save();
    if(mesh)ctx.clip(path);
    ctx.transform(right*u[0],right*u[1],down*v[0],down*v[1],sign*normal[0]/2,sign*normal[1]/2);
    paintFaceDigit(ctx,bit);ctx.restore();
   }
  }
  if(mesh?.cap){ctx.strokeStyle='#ffda86';ctx.globalAlpha=.95;ctx.stroke(mesh.cap)}
 }
 let cacheable=classic&&!preview&&mode==='space'&&!spin&&!strobeTimer&&!section&&!pathOn&&!searchOn&&
  !markMask&&!mirrorMarks&&!moveFocus&&!orbit?.moved&&!ringDrag&&!originDrag&&!pinch&&
  !list.some(layer=>unitBlockOffset(layer));
 const visible=[];
 for(const layer of list){
  const edge=scale*cubeEdge(layer.size),sprites=[];
  for(const d of layer.cubes){
   if((d.bit===null&&edge<3)||!shownPoint(d))continue;
   const t=section?sectionDepth(d,layer.size):Infinity;
   if(section&&t<=-section.span/2+1e-9)continue;
   const x=ox+(exactView?exactView.u(d.x,d.y,d.z):d.x*X[0]+d.y*Y[0]+d.z*Z[0])*scale;
   const y=oy+(exactView?exactView.v(d.x,d.y,d.z):d.x*X[1]+d.y*Y[1]+d.z*Z[1])*scale;
   if(cacheable&&(x-edge*rx<2||x+edge*rx>w-2||y-edge*ry<2||y+edge*ry>h-2))cacheable=false;
   if(x+edge*rx<0||x-edge*rx>w||y+edge*ry<0||y-edge*ry>h)continue;
   let mesh;
   if(section&&t<section.span/2-1e-9){
    const key=Math.round(t*1e9);
    if(!sections.has(key))sections.set(key,sectionMesh(t,axes));
    mesh=sections.get(key);
   }
   measure?.shape(x,y,edge,mesh?.outline,d.bit!==null);
   // Цвет шахматки у номера и стрелки. Нумерация не меняет материал куба.
   visible.push({x,y,edge,sprites,d,size:layer.size,mirrored:layer.mirrored,mesh});
  }
 }
 const opaque=!section&&!preview&&visible.every(({d,size,edge})=>d.bit===null||
  faceFill(size,d.phase)===1&&(d.bit||labelUnits&&size===1));
 if(opaque&&solidRenderer===undefined)solidRenderer=createSolidRenderer();
 if(!opaque||!solidRenderer?.(c,visible,axes,ox,oy,scale,ratio,palette,bg,labelUnits,rhomb))
  paintDepth(c,visible,axes,ox,oy,scale,ratio,cube);
 if(numbered)paintMoveNumbers(c,visible,axes);
 if(searchOn)pyramidSearch.paint(c,visible,cube,axes,ox,oy,scale);
 if(pathOn)numberPath.paint(c,visible,axes,cube,p=>{
  if(!rowSelected(p.y+1)||!keptCube(p,2))return null;
  const u=p.x*X[0]+p.y*Y[0]+p.z*Z[0],v=p.x*X[1]+p.y*Y[1]+p.z*Z[1];
  return [ox+u*scale,oy+v*scale,Math.min(8,Math.max(2,scale*.18))];
 });
 centers();
 if(cacheable&&visible.length>=1024){
  const image=document.createElement('canvas');
  image.width=volume.width;image.height=volume.height;
  image.getContext('2d').drawImage(volume,0,0);
  panImage={image,w,h,ratio,black,measure,scene:faceScene,ox,oy,x:0,y:0};
 }
 paintAxes(c,w,h,measure);
}
// Размерная стрелка параллельна проекции Z. Выносные линии ведут к двум
// соседним слоям даже при слишком малом расстоянии для числа и наконечников.
function drawGap(w,h,scale,[u,v],points,count){
 const norm=Math.hypot(u,v);
 if(count<2||norm<1e-8){
  gapMotion=null;gapGuide.setAttribute('hidden','');return;
 }
 const x=u/norm,y=v/norm,step=norm*scale,spacing=layerGap*step;
 const len=Math.max(42,Math.min(100,spacing/2));
 const rx=22+len*Math.abs(x),ry=22+len*Math.abs(y);
 const fit=(p,r,size)=>size<2*r?size/2:Math.max(r,Math.min(size-r,p));
 const covered=fieldObstacles();
 let best=null;
 // Выбираем наружную сторону стопки и промежуток, не закрытый меню.
 for(const side of [1,-1]){
  const nx=side*y,ny=-side*x;
  const [a,b]=points.reduce((p,q)=>p[0]*nx+p[1]*ny>=q[0]*nx+q[1]*ny?p:q);
  for(let i=0;i<count-1;i++){
   if(gapDrag&&(gapDrag.side!==side||gapDrag.i!==i))continue;
   const offset=(i+1-count/2)*spacing;
   const px=a+x*offset,py=b+y*offset,tx=px+nx*34,ty=py+ny*34;
   const cx=fit(tx,rx,w),cy=fit(ty,ry,h);
   const score=(covered(cx,cy,rx,ry)?1e8:0)+(cx-tx)**2+(cy-ty)**2+offset**2*.02;
   if(!best||score<best.score)best={score,side,i,cx,cy,px,py};
  }
 }
 if(!best)return covered;
 const {cx,cy,px,py}=best;
 gapMotion={...best,x,y,len,unit:Math.max(1,Math.min(3,step/2))};
 const link=s=>'M'+(px+s*x*spacing/2)+' '+(py+s*y*spacing/2)+'L'+(cx+s*x*len)+' '+(cy+s*y*len);
 gapGuide.querySelector('.sq-gap-links').setAttribute('d',link(-1)+link(1));
 gapHandle.setAttribute('transform','translate('+cx+' '+cy+')');
 gapHandle.setAttribute('aria-orientation',Math.abs(x)>Math.abs(y)?'horizontal':'vertical');
 const arrow=gapHandle.querySelector('.sq-gap-arrow');
 arrow.setAttribute('transform','rotate('+(Math.atan2(y,x)*180/Math.PI)+')');
 const neck=len-12;
 arrow.firstElementChild.setAttribute('d','M-'+len+' 0l12 -7v5H'+neck+'v-5l12 7 -12 7v-5H-'+neck+'v5Z');
 arrow.lastElementChild.setAttribute('d','M-'+len+' 0H'+len);
 gapGuide.removeAttribute('hidden');
 return covered;
}
// В плоском ракурсе и у краёв таблицы яркость показывает долю единиц.
function paintStrip(c,{sum,ones},size,phase,side,k,breadth,scale,color,bg){
 const custom=kvPalette.get(size,phase),opacity=faceFill(size,phase),mark=hasMark(phase);
 c.fillStyle=color;
 for(let j=0;j<sum.length;j++)if(sum[j]){
  const fraction=ones[j]/sum[j];
  const x=side?k:j*scale,y=side?j*scale:k;
  if(!marksOnly){
   const width=side?breadth:scale+.25,height=side?scale+.25:breadth;
   if(opacity){
    if(custom)c.fillStyle=kvPalette.projection(custom,fraction);
    c.globalAlpha=opacity*(custom?1:.23+.77*fraction);
    c.fillRect(x,y,width,height);
   }else{
    c.strokeStyle=custom?.frame??color;c.globalAlpha=.7;c.strokeRect(x,y,width,height);
   }
  }
  if(mark){
   c.save();drawMark(c,x+(side?breadth:scale)/2,y+(side?scale:breadth)/2,scale,color,bg);c.restore();
  }
 }
}
// Исходные слои остаются для расчёта масштаба. В «Кресте» кадр уже сдвинут
// до XOR, в разнесённых слоях сдвигаем центр единицы в плоскости XY.
const displayLayers=Array.from({length:32},(_,i)=>i?new WeakMap():null);
function displayLayer(layer,cross){
 if(tableCross())return layer;
 const move=cross?0:framePair(layer.size);
 const onesOnly=solidBits||cross&&!!layer.unitBlock&&!faceBits;
 const cache=displayLayers[Number(onesOnly)+2*Number(move)];
 if(!cache)return layer;
 if(cache.has(layer))return cache.get(layer);
 const dots=onesOnly?layer.dots.filter(d=>d.bit&&(!layer.unitBlock||d.x!==crossColumn(layer))):layer.dots;
 let visible;
 if(cross){
  visible={...layer,dots,cubes:layer.cubes.filter(d=>d.bit),cutCache:null,outline:null};
 }else{
  const points=move?dots.map(d=>{
   if(!d.bit)return d;
   const q=quarters[framePosition(layer.size,d.phase)];
   return {...d,x:d.x+q.x*layer.size/2,y:d.y+q.y*layer.size/2};
  }):dots;
  const groups=[[],[],[],[]];
  for(const d of points)groups[2*(d.phase-1)+d.bit].push(d);
  visible={...layer,dots:points,groups};
 }
 cache.set(layer,visible);
 return visible;
}
// В текст входит единственная цифра с ближайшей непустой грани 1×1.
// Строки упорядочены по координатам проекции, независимо от размера пикселя.
const textToggle=host.querySelector('#sq-text-toggle'),textPanel=host.querySelector('#sq-text-panel');
const textRows=host.querySelector('#sq-text-rows'),textInfo=host.querySelector('#sq-text-info');
const cycleCheck=host.querySelector('#sq-text-check'),cycleInfo=host.querySelector('#sq-text-cycle');
const copyText=host.querySelector('#sq-text-copy');
function endTextRun(){
 textRun=null;
 cycleCheck.textContent='Проверить цикл';
}
function cancelTextRun(){
 if(!textRun)return;
 const pause=textRun.pause;
 endTextRun();
 if(pause){stopStrobe();syncStrobe();save()}
}
function showText(on){
 if(!on)cancelTextRun();
 textToggle.setAttribute('aria-expanded',String(on));
 textPanel.hidden=!on;textCache=null;
 if(on){cycleInfo.textContent='Сравнение целых кадров с переносами строк';scheduleSpace()}
}
textToggle.onclick=()=>showText(textPanel.hidden);
host.querySelector('#sq-text-close').onclick=()=>showText(false);
copyText.onclick=async()=>{
 textRows.focus({preventScroll:true});textRows.select();
 try{await navigator.clipboard.writeText(textRows.value);copyText.textContent='Скопировано'}
 catch{copyText.textContent='Ctrl+C'}
 setTimeout(()=>copyText.textContent='Копировать',1500);
};
cycleCheck.onclick=()=>{
 if(textRun){cancelTextRun();cycleInfo.textContent='Проверка остановлена';return}
 const pause=!strobeTimer;
 if(pause)framePlay.click();
 if(!strobeTimer)return;
 textRun={pause,frames:[]};
 cycleCheck.textContent='Остановить';
 textCache=null;scheduleSpace();
};
function recordTextFrame(text){
 const run=textRun;
 if(!run)return;
 if(run.last===frameStep)return;
 if(run.last!=null&&frameStep!==advanceFrame(run.last)){
  cancelTextRun();cycleInfo.textContent='Пропущен кадр. Повторите проверку.';return;
 }
 run.last=frameStep;
 run.frames.push(text);
 // Два полных прохода и возврат к исходной фазе. Сравниваем сами
 // строки, включая переносы, без сокращения до числа единиц или хеша.
 const a=run.frames,limit=walk==='alternate'?8:4,steps=2*limit;
 if(a.length<=steps){cycleInfo.textContent='Сравнение кадров · '+(a.length-1)+' / '+steps;return}
 const period=Array.from({length:limit},(_,i)=>i+1).find(n=>a.slice(n).every((value,i)=>value===a[i]));
 cancelTextRun();
 cycleInfo.textContent=a.every(v=>!v)?'Во всех кадрах пусто':
  period===1?'Текст не меняется · период 1':
  period?'Период · '+period+(period<5?' кадра':' кадров')+' · проверено '+steps+' шагов':'Повтора до '+limit+' шагов нет';
}
function updateText(list,state,original){
 if(textPanel.hidden)return;
 const units=list.filter(l=>l.size===1);
 const straight=mode!=='space'&&mode!=='diamond'&&Number.isInteger(state.turn);
 // У наклонного ракурса нет общей сетки экранных строк. Явно указываем
 // фронтальную проекцию, не поворачивая саму модель.
 const axes=straight?projectedAxes(state):[[1,0,0],[0,1,0],[0,0,1]];
 const name=straight?directions[mode][2]+(state.turn?' · '+state.turn*90+'°':''):'Спереди';
 const reason=faceBitsButton.disabled?'Включите кубики 1×1':!faceBits?'Включите «01»':solidBits?'Отключите «Только единицы»':'';
 cycleCheck.disabled=!!reason||strobe.disabled;
 if(reason){
  cancelTextRun();textCache=null;textRows.value='';copyText.disabled=true;
  textInfo.textContent=reason;cycleInfo.textContent='';return;
 }
 const context=JSON.stringify([shape,name,walk,frameRange,rowFilter&&[...rowFilter],placements,cutOn,cutName,cutShift,cutBase,cutSide,
  growDown,reflect,mirrorBits,mirrorBoards,mirrorMasks,planeName,planeEdge,branches.map(b=>b.spec)]);
 if(textCache&&(textCache.context!==context||textCache.original!==original)){
  cycleInfo.textContent=textRun?'Вид или построение изменились. Повторите проверку.':'Сравнение целых кадров с переносами строк';
  cancelTextRun();
 }
 if(textCache&&textCache.context===context&&textCache.step===frameStep&&textCache.original===original&&
    textCache.units.length===units.length&&units.every((l,i)=>l===textCache.units[i]))return;
 textCache={context,step:frameStep,original,units};
 const lines=new Map();
 for(const layer of units){
  for(const d of layer.cubes){
   if(d.bit===null||!shownPoint(d)||!keptCube(d,1))continue;
   const u=d.x*axes[0][0]+d.y*axes[1][0]+d.z*axes[2][0];
   const v=d.x*axes[0][1]+d.y*axes[1][1]+d.z*axes[2][1];
   const depth=d.x*axes[0][2]+d.y*axes[1][2]+d.z*axes[2][2];
   if(!lines.has(v))lines.set(v,new Map());
   const line=lines.get(v),old=line.get(u);
   if(!old||old.layer!==layer||depth>old.depth)line.set(u,{layer,depth,bit:d.bit});
  }
 }
 const rows=[...lines].sort(([a],[b])=>a-b).map(([,line])=>
  [...line].sort(([a],[b])=>a-b).map(([,cell])=>cell.bit).join(''));
 const text=rows.join('\n'),count=rows.reduce((total,row)=>total+row.length,0);
 if(textRows.value!==text)textRows.value=text;
 copyText.disabled=!text;
 textInfo.textContent=name+' · Кадр '+(frameStep-phaseOffset()+1)+' · Строк '+rows.length+' · Бит '+count;
 recordTextFrame(text);
}
function paintSpace(state=cameraState()){
 const {mode,exactView,pan3,canvas:preview}=state;
 const output=preview||volume;
 if(!preview){
  panImage=null;
  if(!rings.hidden)paintRings(projectedAxes(state));
  planeBar.hidden=true;axisHits.length=0;faceScene=layerScene=null;
  faceMarker.style.display='none';
 }
 const w=output.clientWidth;if(!w)return;
 const abc=abcShape(shape)&&!state.partLayers;
 const limit=state.firstRows;
 const single=(shape==='single'||limit&&shape==='layers')&&!state.partLayers;
 const cross=!!limit||cubeView()||!!state.partLayers;
 const table=single?(limit?tableSlice(limit):volumeFromTable(tableRhomb)):null;
 const justCenters=single&&(marksOnly||!table.layers.length);
 // Положение отражения и нижней половины зависит от всей фигуры.
 // Для обычной таблицы достаточно рассчитать верхние рамки на исходной сетке.
 const partial=limit&&!reflect&&!growDown;
 const original=abc?abcLayers():single?sourceCounts():!partial?spatialData():
  tableCross()?wallsFromTable(tableLayers(frameMasks,layerMask,limit)):
  makeLayers(frameLayout(),sourceCounts(),rule.value,frameMasks,layerMask,limit);
 const source=state.partLayers??(single?(justCenters?table.centers:table.layers):
  cross&&!abc?placedLayers(original,!preview):original);
 // В прямом 3D кадр уже рассчитан при выводе таблицы.
 const model=cross&&!single&&!abc?xorFrames(source,state.partLayers?partParityCache:parityCache):source;
 const inRows=d=>d.band&&d.band.last>=1&&d.band.last<=limit&&shownPoint(d)&&
  (!fiveRow||d.band.first<=fiveRow&&fiveRow<=d.band.last);
 const subset=layers=>layers.map(layer=>({...layer,cubes:layer.cubes.filter(inRows)})).filter(layer=>layer.cubes.length);
 const boards=abc&&!preview&&pyramidSearch?.boards;
 const displayed=single?source:model.map(layer=>displayLayer(boards?pyramidSearch.boardView(layer):layer,cross));
 const list=limit?subset(displayed):displayed,gap=layerGap,n=list.length;
 if(limit){
  fiveScene=null;
  // Только реально погашенные пары исходного креста, до проекции на экран.
  fiveCancelled.clear();
  if(legacy103())for(const layer of source){
   if(!movingLevel(layer.size)||layer.unitBlock||layer.branch)continue;
   const seen=new Set();
   for(const d of layer.cubes){
    if(!d.bit||!d.cell||!inRows(d))continue;
    const key=fiveCellKey(layer,d),place=cell3D(layer.size,d.x,d.y,d.z)+'/'+key;
    if(seen.has(place))fiveCancelled.set(key,{layer,d});
    seen.add(place);
   }
  }
 }
 const h=preview?preview.clientHeight:space.clientHeight;
 if(!h)return;
 const ratio=Math.min(2,devicePixelRatio||1);
 if(!preview)output.style.height=h+'px';
 output.width=Math.round(w*ratio);output.height=Math.round(h*ratio);
 const c=output.getContext('2d');c.scale(ratio,ratio);
 const probe=host.querySelector('.sq-result-color');
 const resolve=v=>{probe.style.color=v;return getComputedStyle(probe).color};
 const black=solidBits||!abc&&!single&&cross&&(source.some(l=>showOnesOnBlack(l.size))||(!state.partLayers&&sizes.some((s,i)=>showOnesOnBlack(s)&&visibleMask(i))));
 const fg=resolve('var(--foreground)'),bg=black?'#000000':kvPalette.field,muted=resolve('var(--muted-foreground)');
 // A pan or pinch moves the raster within a fixed viewport. Keep the
 // exposed area the same colour, without letting thumbnails change it.
 if(!preview)space.toggleAttribute('data-black',black);
 if(black){c.fillStyle=bg;c.fillRect(0,0,w,h)}
 const palette=[bg,resolve(ink(1,2)),resolve(ink(2,2))];
 const side=mode==='side'||mode==='right',flat=side||mode==='top'||mode==='bottom'||mode==='diamond';
 const countShown=points=>rowFilter?points.reduce((n,d)=>n+Number(shownPoint(d)),0):points.length;
 let abcShared=0;
 const cubeCount=layer=>{
  const cubes=crossCells(layer);
  if(layer.abcdef){
   let count=0;
   for(const d of cubes){
    if(!shownPoint(d)||section&&(marksOnly?sectionDepth(d,layer.size)<0:!keptCube(d,layer.size)))continue;
    count++;
    if(d.shared)abcShared++;
   }
   return count;
  }
  if(!section&&!layer.unitBlock)return countShown(cubes);
  return cubes.reduce((n,d)=>n+Number(d.bit!==null&&shownPoint(d)&&
   (!section||(marksOnly?sectionDepth(d,layer.size)>=-1e-9:keptCube(d,layer.size)))),0);
 };
 if(!preview){
 if(source.length)originStep=figureStep(source);
 faceBitsButton.disabled=marksOnly||justCenters||!source.some(layer=>layer.size===1);
 if(cross&&!abc)updateText(justCenters?[]:list,state,tableCross()?sourceCounts():original);
 faceBitsButton.setAttribute('aria-label',marksOnly?'Покажите кубики для цифр':faceBitsButton.disabled?'Включите уровень 1×1 для цифр' :tableCross()?'Цифры на гранях 1×1':'Цифры на гранях 1×1 · Единица в блоке 2×2×2');
 if(cross||n<2){gapMotion=null;gapGuide.setAttribute('hidden','')}
 if(!cross||!n)updatePeriod(list);
 if(!cross||!section||!n)cutGuide.setAttribute('hidden','');
 const count=abc&&shape==='center'&&!section?abcCache.count:cross?list.reduce((sum,l)=>sum+cubeCount(l),0):0;
 if(abc){
  const edge=2*rowLimit-1,total=source[0]?.cubes.length||0;
  const oneLayer=shape==='center'&&shells.current.slice&&shells.current.cut==='eq';
  const info=shape==='center'?'Куб '+CenterShells.side(shells.current)+'³ · '+(shells.current.holes?(oneLayer?'Дырок на срезе ':'Дырок '):oneLayer?'На срезе ':'Кубиков ')+count.toLocaleString('ru-RU'):
   rowLimit>64?'ABCDEF · от 1 до 64 рядов':attaching()?
   'Куб '+edge+'³ · Занято '+total+' · Пусто '+(edge**3-total)+(count===total?'':' · Видно '+count):
   'Кубиков '+count+' · Общих '+abcShared;
  if(boards)pyramidSearch.summary(count,abcShared);
  if(abcCount.textContent!==info)abcCount.textContent=info;
  if(shape!=='center'&&!attaching()&&numberPath.enabled&&rowLimit<=64)numberPath.update(abcCache.route,rowLimit,d=>shownPoint(d)&&keptCube(d,2));
 }
 const modelName=abc?(shape==='center'?'ABCDEF · Из центра':attaching()?'Шахматки B вокруг A1':shape==='six'?'ABCDEF · Шесть направлений':'ABCDEF · Пирамида'):single?(tableRhomb?'Ромб в 3D':'3D из таблицы'):legacy103()?'Квадротрон 0.103':'Крест';
 const summary=cross?modelName+' · Уровней '+new Set(list.map(l=>l.size)).size+(marksOnly||justCenters?' · Центров ':' · Кубиков ')+count.toLocaleString('ru-RU'):
  'Слоёв '+n+' · Битов '+list.reduce((sum,l)=>sum+countShown(l.dots),0).toLocaleString('ru-RU');
 if(!pinch?.spatial)updateRail();
 const viewTitle=mode==='diamond'?diamondLabel():exactView?.name||directions[mode]?.[2]||'Объёмная пирамида';
 volume.setAttribute('aria-label',viewTitle+'. '+summary);
 }
 c.textAlign='center';c.textBaseline='middle';c.font=kvFonts.canvas(13,500);
 if(!n||boards&&!count){
  if(!preview){pendingSnap=null;clearFace();refreshZone(w,h,()=>{})}
  if(boards){
   c.fillStyle=fg;c.fillText(pyramidSearch.empty(),w/2,h/2,w-16);return;
  }
  if(limit){
   c.fillStyle=fg;c.fillText('Нет видимых битов в выбранных рядах',w/2,h/2,w-16);return;
  }
  if(abc){
   c.fillStyle=fg;
   if(shape==='center'&&shells.current.holes){
    const s=shells.current;
    const msg=!s.includeOuter&&s.radius===0?'На шаге 0 нет внутренних слоёв':
     s.slice?'На этом срезе нет дырок':'В выбранных слоях нет дырок';
    c.fillText(msg,w/2,h/2,w-16);return;
   }
   if(shape==='center'&&shells.current.common){
    c.fillText(shells.current.slice?'На этом срезе нет общих кубиков':'В видимых слоях нет общих кубиков',w/2,h/2,w-16);
    return;
   }
   c.fillText(shape==='center'?(shells.current.slice?'На этом срезе нет видимых кубиков':'Покажите оболочку и включите нужные части A–F'):rowLimit>64?'ABCDEF · выберите от 1 до 64 рядов':'Включите шахматку A–F',w/2,h/2);
   return;
  }
  if(black&&(source.length||!fieldParts.size))return;
  c.fillStyle=fg;c.fillText(preview?'—':!single&&cross&&fieldParts.size?'Все построения скрыты':'Выберите доступный размер рамки',w/2,h/2);
  return;
 }
 if(cross){
  const centers=table?(limit?subset(table.centers):table.centers):list;
  const bounds=abc&&(attaching()||shape==='center')?abcCache.bounds:source;
  paintCubes(c,list,w,h,palette,bg,ratio,state,limit?list:bounds,centers,black);
  return;
 }
 const {ca,sa,ce,se}=camera(state);
 const deep=(n-1)*gap;
 const corners=[[-mid,halfHeight],[0,-halfHeight],[mid,halfHeight]];
 const [X,Y,Z]=projectedAxes(state);
 const project=(x,y,z)=>exactView?[exactView.u(x,y,z),exactView.v(x,y,z)]:
  [x*X[0]+y*Y[0]+z*Z[0],x*X[1]+y*Y[1]+z*Z[1]];
 const edges=[-deep/2,deep/2].flatMap(z=>corners.map(([x,y])=>project(x,y,z)));
 const xs=edges.map(p=>p[0]),ys=edges.map(p=>p[1]);
 const xmin=Math.min(...xs),xmax=Math.max(...xs),ymin=Math.min(...ys),ymax=Math.max(...ys);
 const inset=preview?Math.min(35,Math.min(w,h)*.12):100;
 const fitScale=Math.min(Math.max(1,w-inset)/Math.max(1,xmax-xmin),Math.max(1,h-inset)/Math.max(1,ymax-ymin),flat?4:6);
 const scale=projectionScale(state,fitScale);
 const layerAxes=[X,Y,Z];
 const {baseX,baseY}=placeFigure(state,layerAxes,scale,w/2-(xmin+xmax)*scale/2,h/2-(ymin+ymax)*scale/2);
 const ox=baseX+pan3.x,oy=baseY+pan3.y;
 if(!preview)layerScene={ox,oy,scale,shiftStep:figureStep(list)};
 const measure=measureAxes(preview,layerAxes,ox,oy,scale,w,h);
 const pt=(x,y,z)=>{const [u,v]=project(x,y,z);return [ox+u*scale,oy+v*scale]};
 const layers=list.map((l,i)=>({...l,z:i*gap-deep/2}));
 if(!preview&&pendingSnap&&snapCenters(layers,layerAxes,scale,ox,oy,w,h))return paintSpace();
 const obstacles=!preview&&n>=2?drawGap(w,h,scale,Z,corners.map(([x,y])=>pt(x,y,0)),n):null;
 // Разнесённые слои образуют общий объём от первой до последней плоскости.
 const pad=flat?Math.max(2,Math.min(20,gap*scale*.34)):1;
 const outline=[];
 for(const [x,y] of edges)for(const i of [-1,1])for(const j of [-1,1]){
  outline.push([ox+x*scale+i*pad,oy+y*scale+j*pad]);
 }
 if(!preview)refreshZone(w,h,()=>fieldContours.push(hull(outline)));
 const line=(p,q)=>{c.beginPath();c.moveTo(...p);c.lineTo(...q);c.stroke()};
 const tag=(text,x,y)=>{
  if(preview)return;
  c.globalAlpha=1;c.font=kvFonts.canvas(12,600);
  const len=c.measureText(text).width+10;
  x=Math.max(len/2,Math.min(w-len/2,x));y=Math.max(10,Math.min(h-10,y));
  c.fillStyle=bg;c.fillRect(x-len/2,y-9,len,18);c.fillStyle=fg;c.fillText(text,x,y);
 };
 c.strokeStyle=muted;c.lineWidth=1;c.globalAlpha=.4;c.setLineDash([3,5]);
 for(const [x,y] of corners)line(pt(x,y,-deep/2),pt(x,y,deep/2));
 c.setLineDash([]);
 if(flat){
  const flatTurn=mode==='diamond'?diamondTurn+(diamondBelow?-.5:.5):state.turn||0;
  const [cos,sin]=turnTrig(flatTurn);
  const length=side?rowLimit+1:units;
  const breadth=Math.max(2,Math.min(20,gap*scale*.34));
  for(const {dots,size,z} of layers){
   const p=pt(side?0:-mid,side?-halfHeight:0,z);
   c.strokeStyle=muted;c.globalAlpha=.42;line(p,pt(side?0:mid,side?halfHeight:0,z));
   c.save();c.transform(cos,sin,-sin,cos,p[0],p[1]);
   for(const phase of [1,2]){
    const sum=new Uint32Array(length),ones=new Uint32Array(length);
    for(const d of dots)if(d.phase===phase&&shownPoint(d)){
     const pos=(side?d.y:d.x)+length/2;
     const lo=Math.max(0,Math.floor(pos-cubeEdge(size)/2)),hi=Math.min(length,Math.ceil(pos+cubeEdge(size)/2));
     for(let j=lo;j<hi;j++){sum[j]++;ones[j]+=d.bit}
    }
    const reversed=mode==='right'||mode==='bottom'||(mode==='diamond'&&diamondBelow);
    const k=(reversed?1-phase:phase-2)*breadth;
    if(measure){
     const point=(u,v)=>[p[0]+u*cos-v*sin,p[1]+u*sin+v*cos];
     const at=(u,v)=>side?point(v,u):point(u,v);
     for(let j=0;j<length;){
      if(!sum[j]){j++;continue}
      const from=j*scale;
      while(j<length&&sum[j])j++;
      const to=j*scale;
      measure.shape(0,0,0,[at(from,k),at(to,k),at(to,k+breadth),at(from,k+breadth)]);
     }
    }
    paintStrip(c,{sum,ones},size,phase,side,k,breadth,scale,palette[phase],bg);
   }
   c.restore();
   tag('×'+size,p[0]+(side?20*sin:-24*cos),p[1]-(side?20*cos:24*sin));
  }
  c.fillStyle=muted;c.font=kvFonts.canvas(12,400);
  const arrow=['→','↘','↓','↙','←','↖','↑','↗'][(Math.round((flatTurn+4)*2)+(mode==='right'?4:0))%8];
  if(!preview)c.fillText((side?'Глубина слоёв':'Ширина пирамиды')+' '+arrow,w/2,h-13);
  paintAxes(c,w,h,measure,obstacles);return;
 }
 if(ca*ce<0)layers.reverse();
 const tags=[];
 for(const {size,groups,z} of layers){
  const [x0,y0]=pt(0,0,z);
  const vs=corners.map(([x,y])=>pt(x,y,z));
  measure?.shape(0,0,0,vs,false);
  c.beginPath();for(const v of vs)c.lineTo(...v);c.closePath();
  c.fillStyle=bg;c.globalAlpha=.36;c.fill();
  c.strokeStyle=fg;c.lineWidth=1;c.globalAlpha=.5;c.stroke();
  const radius=Math.min(size*.17,12);
  const edgeOn=Math.abs(ca*ce)<.045;
  for(let g=0;g<4;g++){
   const set=groups[g];if(!set.length)continue;
   const phase=1+(g>>1),solid=!!(g%2);
   c.fillStyle=c.strokeStyle=bitColor(size,phase,solid,palette[phase]);
   c.globalAlpha=solid ? .95 : .60;
   c.beginPath();
   const r=Math.max(.68,radius*scale);
   c.lineWidth=Math.min(2,Math.max(.65,r*.19));
   for(const d of set){
    if(!shownPoint(d))continue;
    const x=exactView?ox+exactView.u(d.x,d.y,z)*scale:x0+(d.x*X[0]+d.y*Y[0])*scale;
    const y=exactView?oy+exactView.v(d.x,d.y,z)*scale:y0+(d.x*X[1]+d.y*Y[1])*scale;
    if(x<-r||y<-r||x>w+r||y>h+r)continue;
    if(measure&&!marksOnly){
     const dx=r*Math.max(1,Math.abs(X[0])+Math.abs(Y[0])),dy=r*Math.max(1,Math.abs(X[1])+Math.abs(Y[1]));
     measure.space.rect(x-dx,y-dy,x+dx,y+dy);
    }
    if(r<1.4||edgeOn)c.rect(x-r,y-r,2*r,2*r);
    else{
     const rx=r*X[0],ry=r*X[1],dx=r*Y[0],dy=r*Y[1];
     c.moveTo(x-rx-dx,y-ry-dy);c.lineTo(x+rx-dx,y+ry-dy);
     c.lineTo(x+rx+dx,y+ry+dy);c.lineTo(x-rx+dx,y-ry+dy);c.closePath();
    }
   }
   if(!marksOnly){
    const opacity=faceFill(size,phase);
    if(solid||r<1.4||edgeOn){
     c.globalAlpha*=opacity;c.fill();
     if(opacity<1){c.globalAlpha=.7;c.stroke()}
    }else c.stroke();
   }
   const custom=kvPalette.get(size,phase);
   if(!marksOnly&&custom&&solid&&r>=2&&!edgeOn){c.strokeStyle=custom.frame;c.stroke()}
  }
  tags.push([size,...vs[1]]);
 }
 markCenters(c,layers,layerAxes,scale,ox,oy,w,h,palette,bg,exactView,measure);
 if(mode==='space'){
  for(const [size,x,y] of tags)tag('×'+size,x,y-14);
 }else{
  tag(tags.map(([size])=>'×'+size).join(' · '),w/2,tags[0][2]-14);
 }
 paintAxes(c,w,h,measure,obstacles);
}
function setDirection(preset){
 spinBasis=null;exactView=preset;yaw=preset.a;pitch=preset.e;roll=0;
}
function selectDirection(preset,keepTurn=false){
 if(viewLocked)return;
 pauseSpin();
 keepViewScale();
 if(!keepTurn)viewTurn=0;
 clearFace();
 clearTimeout(orbitTimer);orbitTimer=0;
 axisHits.length=0;
 setDirection(preset);
 mode='space';
 zoomUI();scheduleSpace();save();
}
function switchMode(next,keepTurn=false,plane=null){
 if(viewLocked)return;
 pauseSpin();
 pendingSnap=null;
 clearFace();
 if(Object.hasOwn(quickViews,next)){selectDirection(exactViews.get(quickViews[next]));return}
 if(!keepTurn)viewTurn=0;
 exactView=null;spinBasis=null;
 keepViewScale();
 mode=next;
 if(plane)selectPlane(plane);
 zoomUI();
 if(mode==='grid')positionGrid();else scheduleSpace();
 save();
}
const pairedNames={grid:'Таблица',space:'3D',xdown:'Икс снизу',xup:'Икс сверху'};
function oppositeDirection(view){
 return [...exactViews.values()].find(p=>p.x===-view.x&&p.y===-view.y&&p.z===-view.z);
}
function viewName(key){return pairedNames[key]||directions[key][2]}
function nextMode(b){
 const {mode:first,alternate}=b.dataset;
 return alternate&&activeView()===first?alternate:first;
}
function syncModeButtons(){
 const current=activeView();
 host.toggleAttribute('data-diamond-below',diamondBelow);
 for(const b of modeButtons){
  const {mode:first,alternate}=b.dataset;
  const active=current===first||current===alternate;
  b.setAttribute('aria-pressed',String(active));
  if(first==='diamond'){
   b.setAttribute('aria-label',diamondLabel()+' · Повторное нажатие меняет сторону');
   (b.querySelector('span')||b).textContent=diamondAngle();
  }
  if(first==='edge'||first==='iso'){
   const view=active?exactView:exactViews.get(quickViews[first]);
   const opposite=first==='iso'?view.y>0:(view.x||view.y)<0;
   b.querySelector('svg')?.toggleAttribute('data-opposite',opposite);
   b.setAttribute('aria-label',view.name+(active?' · Антивид · '+oppositeDirection(view).name:''));
  }
  if(!alternate)continue;
  const flipped=current===alternate;
  b.toggleAttribute('data-flipped',flipped);
  const shown=flipped?alternate:first;
  const hint=b.dataset.axis?' · '+b.dataset.axis+' · Тянуть для вращения':'';
  b.setAttribute('aria-label',viewName(shown)+hint+' · Перейти к виду «'+viewName(nextMode(b))+'»');
 }
}
function updateDiamond(){
 if(mode!=='diamond'){switchMode('diamond');return}
 syncModeButtons();scheduleSpace();save();
}
function setTurnDegrees(degrees){
 turnDegrees=Math.max(-360,Math.min(360,degrees));
 turnButton.textContent=turnDegrees+'°';
 turnButton.dataset.digits=turnButton.textContent.length;
 turnButton.setAttribute('aria-label','Повернуть на '+turnDegrees+'° · Протяжка меняет угол. Ось перпендикулярна выбранной грани или плоскости. Без выделения поворачивается вид.');
}
let suppressTurnClick=false;
turnButton.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||e.altKey||turnDrag)return;
 e.stopPropagation();
 suppressTurnClick=false;
 turnDrag={id:e.pointerId,x:e.clientX,y:e.clientY,start:turnDegrees,threshold:e.pointerType==='touch'?7:4};
 turnButton.setPointerCapture(e.pointerId);
};
function dragTurn(e){
 const d=turnDrag;
 if(!d||e.pointerId!==d.id)return;
 const dx=e.clientX-d.x,dy=d.y-e.clientY;
 if(!d.axis){
  if(Math.max(Math.abs(dx),Math.abs(dy))<d.threshold)return;
  d.axis=Math.abs(dx)>=Math.abs(dy)?'x':'y';
 }
 const delta=d.axis==='x'?dx:dy;
 const amount=Math.max(0,Math.floor(Math.abs(delta))-d.threshold+1);
 setTurnDegrees(d.start+Math.sign(delta)*amount);
}
function finishTurn(e){
 const d=turnDrag;
 if(!d||e.pointerId!=null&&e.pointerId!==d.id)return;
 if(e.type==='pointerup')dragTurn(e);
 turnDrag=null;
 suppressTurnClick=!!d.axis||e.type!=='pointerup';
 if(turnButton.hasPointerCapture(d.id))turnButton.releasePointerCapture(d.id);
 if(e.type!=='pointerup')setTurnDegrees(d.start);
 else if(turnDegrees!==d.start)save();
}
turnButton.onpointermove=dragTurn;
turnButton.onpointerup=turnButton.onpointercancel=turnButton.onlostpointercapture=finishTurn;
window.addEventListener('blur',finishTurn);
turnButton.onkeydown=e=>{
 const step={ArrowLeft:-1,ArrowDown:-1,ArrowRight:1,ArrowUp:1}[e.key];
 if(!step||e.altKey)return;
 e.preventDefault();
 setTurnDegrees(turnDegrees+step);save();
};
turnButton.onclick=e=>{
 if((e.detail&&suppressTurnClick)||turnDegrees%360===0)return;
 if(!result.hidden)setResult(false);
 if(mode==='grid')return;
 pauseSpin();
 if(selectedFace||selectedPlane){
  startSpin(1,turnDegrees);return;
 }
 keepViewScale();
 const next=turn=>((Math.round(turn*90)+turnDegrees+360)%360)/90;
 if(mode==='diamond')diamondTurn=next(diamondTurn);
 else viewTurn=next(viewTurn);
 syncModeButtons();scheduleSpace();save();
};
for(const b of modeButtons)b.onclick=e=>{
 if(b.dataset.ring!=null){
  // Мышь и касание уже обработаны при отпускании кольца.
  if(!e.detail&&!e.pointerType&&!viewLocked&&mode!=='grid')openRingView(+b.dataset.ring,ringView(b));
  return;
 }
 if(!result.hidden)setResult(false);
 if(b.dataset.mode==='grid'){
  if(mode==='grid')return;
  pauseSpin();pendingSnap=null;lastTap=null;clearFace();keepViewScale();
  lastSpatial=mode;mode='grid';
  zoomUI();positionGrid();save();return;
 }
 if(b.dataset.mode==='diamond'&&mode==='diamond'){
  keepViewScale();diamondBelow=!diamondBelow;
  clearFace();updateDiamond();return;
 }
 if((b.dataset.mode==='edge'||b.dataset.mode==='iso')&&b.dataset.mode===exactView?.kind){
  pendingSnap=null;selectDirection(oppositeDirection(exactView),true);return;
 }
 if(b.dataset.mode==='xdown'&&(exactView?.kind==='xdown'||exactView?.kind==='xup')){
  // Меняем сторону по Y, сохраняя знаки X и Z из точного ракурса.
  const {x,y,z}=exactView;
  const key='x'+[x,-y,z].map(n=>n>0?'+':'-').join('');
  pendingSnap=null;selectDirection(exactViews.get(key),true);return;
 }
 const reverse=b.dataset.alternate&&b.getAttribute('aria-pressed')==='true';
 switchMode(nextMode(b),reverse);
};
axesButton.onclick=()=>{
 if(mode==='grid'){showAxes=true;switchMode('top');return}
 showAxes=!showAxes;selectPlane(null);zoomUI();scheduleSpace();save();
};
for(const b of shapeButtons)b.onclick=()=>{
 if(!result.hidden)setResult(false);
 const fromTable=mode==='grid';
 if(!fromTable&&shape===b.dataset.shape)return;
 const changeModel=legacy103()!==(b.dataset.shape==='cross103');
 pauseSpin();
 pendingSnap=null;clearFace();
 if(fromTable)mode=lastSpatial;else keepViewScale();
 // Плоские ряды и обе стенки креста занимают разные габариты.
 // При смене геометрии заново вписываем её, если масштаб не закреплён.
 if(!viewLocked&&shape!==b.dataset.shape&&(abcShape(b.dataset.shape)||abcShape(shape)||b.dataset.shape==='single'||changeModel||classic&&b.dataset.shape==='cross')){
  if(abcShape(b.dataset.shape)&&!abcShape(shape)&&mode!=='space'){
   mode='space';viewTurn=0;setDirection(exactViews.get('iso+-+'));
  }
  if(b.dataset.shape==='single'&&mode!=='space'){
   mode='space';exactView=null;spinBasis=null;viewTurn=roll=0;yaw=-.5;pitch=.28;
  }
  viewScale=lastFitScale=0;pan3.x=pan3.y=0;magnify=1;
 }
 const enteringABC=abcShape(b.dataset.shape)&&!abcShape(shape);
 const leavingABC=!abcShape(b.dataset.shape)&&abcShape(shape);
 shape=b.dataset.shape;
 let resized=false;
 if(enteringABC&&rowLimit>64){
  tallRows=rowLimit;tallFilter=rowFilter?[...rowFilter]:null;
  dimensions(7,null);resized=true;
 }else if(leavingABC&&tallRows){
  dimensions(tallRows,tallFilter);tallRows=0;tallFilter=null;resized=true;
 }
 if(changeModel){
  branches=branches.map(layer=>branchLayer(layer.spec));
  periodCache=textCache=null;
 }
 if(resized){
  zx=mid;zy=0;
  if(zoom)zoom=tableFitZoom();
  syncFrames();build();
 }else if(changeModel){syncFrames();renderFrames()}
 zoomUI();scheduleSpace();
 save();
};
function setGap(value){
 const n=Number(value);
 const steps=Number.isFinite(n)?Math.round((n-gapMin)/gapStep):0;
 layerGap=Math.max(gapMin,Math.min(gapMax,gapMin+steps*gapStep));
 gapHandle.setAttribute('aria-valuenow',layerGap);
 gapHandle.querySelector('text').textContent=layerGap;
}
function moveGap(e){
 const g=gapDrag;
 if(!g||g.id!==e.pointerId)return;
 const distance=((e.clientX-g.left)*g.x+(e.clientY-g.top)*g.y)*g.sign;
 const next=g.start+Math.round(distance/(g.unit*gapStep))*gapStep;
 if(next===layerGap)return;
 setGap(next);scheduleSpace();
}
function finishGap(commit){
 const g=gapDrag;
 if(!g)return;
 gapDrag=null;
 if(gapHandle.hasPointerCapture(g.id))gapHandle.releasePointerCapture(g.id);
 if(!commit)setGap(g.start);
 scheduleSpace();
 if(commit&&g.start!==layerGap)save();
}
gapHandle.onpointerdown=e=>{
 if(!e.isPrimary||e.button!==0||gapDrag||pinch||orbit||panDrag||!gapMotion)return;
 pauseSpin();
 e.preventDefault();e.stopPropagation();
 const {cx,cy,x,y}=gapMotion,box=volume.getBoundingClientRect();
 const along=(e.clientX-box.left-cx)*x+(e.clientY-box.top-cy)*y;
 // За наконечник тянем наружу. На самом числе вправо или вниз увеличивает шаг.
 const sign=Math.abs(along)>16?Math.sign(along):Math.sign(Math.abs(x)>Math.abs(y)?x:y);
 gapDrag={...gapMotion,id:e.pointerId,sign,start:layerGap,left:e.clientX,top:e.clientY};
 gapHandle.setPointerCapture(e.pointerId);
};
gapHandle.onpointermove=moveGap;
gapHandle.onpointerup=e=>{if(gapDrag?.id===e.pointerId){moveGap(e);finishGap(true)}};
gapHandle.onpointercancel=gapHandle.onlostpointercapture=e=>{if(gapDrag?.id===e.pointerId)finishGap(false)};
window.addEventListener('blur',()=>finishGap(false));
gapHandle.onkeydown=e=>{
 if(e.altKey||gapDrag||!gapMotion)return;
 const next={ArrowLeft:layerGap-gapStep,ArrowDown:layerGap-gapStep,ArrowRight:layerGap+gapStep,ArrowUp:layerGap+gapStep,Home:gapMin,End:gapMax}[e.key];
 if(next===undefined)return;
 e.preventDefault();e.stopPropagation();
 setGap(next);scheduleSpace();save();
};
home.onclick=()=>{pauseSpin();viewScale=lastFitScale=0;spinBasis=null;viewTurn=diamondTurn=0;diamondBelow=false;pendingSnap=null;clearFace();exactView=null;zoomUI();centerField(pan3);yaw=-.73;pitch=.47;roll=0;magnify=1;setGap(64);scheduleSpace();save()};
// Для плотной сцены объединяем частые движения пальца в один полный пересчёт.
let orbitTimer=0,lastTap=null;
// На узком экране между холстом и панелями также есть свободное поле.
const spaceMargin=host.querySelector('#sq-space-margin');
host.addEventListener('pointerdown',e=>{
 if(e.target!==volume&&e.target!==spaceMargin)lastTap=null;
},true);
for(const el of [spaceMargin,volume]){
 el.addEventListener('pointerleave',hideZone);
 el.addEventListener('pointerdown',hideZone);
}
window.addEventListener('blur',hideZone);
spaceMargin.onpointermove=updateZone;
spaceMargin.onpointerdown=e=>mode==='grid'?canvas.onpointerdown(e):volume.onpointerdown(e);
volume.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary||orbit||ringDrag||originDrag||panDrag||cutDrag||gapDrag)return;
 volume.setPointerCapture(e.pointerId);
 const {a,e:tilt}=camera();
 // Начало жеста определяет его смысл до отпускания, даже при пересечении контура.
 orbit={id:e.pointerId,x:e.clientX,y:e.clientY,yaw:a,pitch:tilt,moved:false,
   surface:!viewLocked&&e.target===volume&&overModel(e)?null:volume};
};
volume.onpointerup=e=>{
 if(orbit?.id===e.pointerId&&orbit.surface){
  volume.onpointermove(e);
  if(orbit.moved){finishPan(orbit,true);orbit=null;updateZone(e);return}
 }
 if(orbit?.id!==e.pointerId||orbit.moved)return;
 clickVolume(e);
};
volume.onpointermove=e=>{
 if(!orbit){
  updateZone(e);
  return;
 }
 if(orbit.id!==e.pointerId)return;
 const dx=e.clientX-orbit.x,dy=e.clientY-orbit.y;
 if(!orbit.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?8:orbit.surface?1:3))return;
 orbit.moved=true;lastTap=null;
 if(orbit.surface){previewPan(orbit,dx,dy);return}
 if(viewLocked)return;
 const scene=faceScene||layerScene;
 if(!orbit.anchor&&scene&&(cubeView()||originSteps.some(Boolean))){
  orbit.pivot=pyramidOrigin();
  orbit.anchor=pivotAnchor(scene,scene.axes||projectedAxes(),orbit.pivot);
 }
 if(spin){
  const current=camera();
  orbit.yaw=current.a;orbit.pitch=current.e;
  pauseSpin();
 }
 clearFace();
 keepViewScale();
 const changedView=mode!=='space'||(!!exactView&&!exactView.line);
 spinBasis=null;exactView=null;
 orbit.snapRadius=e.pointerType==='touch'?6:4;
 pendingSnap=marksOnly||markMask||mirrorMarks?orbit:null;
 if(changedView){mode='space';roll=0;zoomUI()}
 // Магнит корректирует только текущий кадр. Мышь и палец продолжают
 // отсчитывать поворот от исходного положения, без накопления доворотов.
 orbit.baseRoll??=roll;
 roll=orbit.baseRoll;
 const angle=roll+viewTurn*Math.PI/2;
 const cos=Math.cos(angle),sin=Math.sin(angle);
 yaw=orbit.yaw+(dx*cos+dy*sin)*.009;
 pitch=Math.max(-1.57,Math.min(1.57,orbit.pitch-(dy*cos-dx*sin)*.009));
 if(e.pointerType==='touch'&&cubeView()&&rowLimit>=192){
  clearTimeout(orbitTimer);
  orbitTimer=setTimeout(()=>{orbitTimer=0;scheduleSpace()},120);
 }else scheduleSpace();
};
volume.onlostpointercapture=e=>{
 volume.style.removeProperty('cursor');
 if(orbit?.id!==e.pointerId)return;
 if(orbit.surface&&orbit.moved)finishPan(orbit,false);
 if(orbitTimer){clearTimeout(orbitTimer);orbitTimer=0;scheduleSpace()}
 orbit=null;queueParts();save();
 if(!spin)scheduleSpace();
};
window.addEventListener('blur',()=>{
 if(orbit?.surface){
  if(orbit.moved)finishPan(orbit,false);
  orbit=null;volume.style.removeProperty('cursor');
 }
});
const minMagnify=classic ? .125 : .45,maxMagnify=32;
function magnifyBy(factor,event){
 if(viewLocked)return;
 const next=Math.max(minMagnify,Math.min(maxMagnify,magnify*factor));
 if(next===magnify)return;
 if(classic&&event){
  // Сохраняем точку под курсором, в том числе при достижении предела.
  const box=volume.getBoundingClientRect(),k=next/magnify;
  const x=event.clientX-box.left,y=event.clientY-box.top;
  pan3.x=(x-box.width/2)*(1-k)+pan3.x*k;
  pan3.y=(y-box.height/2)*(1-k)+pan3.y*k;
  if(spin?.anchor)spin.anchor=[x+(spin.anchor[0]-x)*k,y+(spin.anchor[1]-y)*k];
 }
 magnify=next;
 scheduleSpace();save(!!event);
}

space.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||cutDrag||gapDrag)return;
 e.preventDefault();
 const unit=e.deltaMode===1?16:e.deltaMode===2?space.clientHeight:1;
 magnifyBy(Math.exp(-e.deltaY*unit*.0015),e);
},{passive:false});
// Смена высоты закреплённых панелей меняет доступную высоту 3D.
// При 100% заново вписываем габариты, сохраняя ручной масштаб и замок.
new ResizeObserver(()=>{
 if(classic&&!space.hidden&&!viewLocked&&!spin&&magnify===1)viewScale=0;
 scheduleSpace();
}).observe(space);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',scheduleSpace);
// При совместном запросе от плеера и от пользователя приоритет у нового вида.
let zoomLayoutDirty=false;
function scheduleZoom(){
 zoomLayoutDirty=true;
 scheduleZoomFrame();
}
function scheduleZoomFrame(){
 if(mode!=='grid'||!zoom||paintId)return;
 paintId=requestAnimationFrame(()=>{
  paintId=0;
  if(mode!=='grid'||!zoom)return;
  const reuse=!zoomLayoutDirty&&view?.layout;
  zoomLayoutDirty=false;
  drawZoom(reuse);
 });
}
const factor=host.querySelector('#sq-factor');
function updateRail(unit){
 const spatial=mode!=='grid';
 less.setAttribute('aria-disabled',String(spatial?viewLocked||magnify<=minMagnify:zoom===1));
 more.setAttribute('aria-disabled',String(spatial?viewLocked||magnify>=maxMagnify:(!classic&&!zoom)||zoom>=maxTableZoom));
 const value=spatial?Math.round(100*magnify)+'%':String(unit??(zoom||parseInt(getComputedStyle(host).getPropertyValue('--unit')))).replace('.',',');
 factor.textContent=spatial?value:value+'\nпикс.';
 factor.toggleAttribute('data-long',value.length>4);
 factor.setAttribute('aria-label',spatial?'Масштаб '+value+' · Вернуть 100%':value+' пикс. / яч. · Показать всю пирамиду');
}
function tableFitZoom(){
 // Резервируем место и для шкал проекций при выбранных уровнях.
 return scales.findLast(u=>{
  const b=bounds(u);
  return b.bar+units*b.u<=b.w && tableHeight()*b.u<=b.h;
 })??1;
}
function fitPyramid(){
 centerField(pan2);zx=mid;zy=0;
 const fitted=classic?tableFitZoom():1;
 if(zoom===fitted){scheduleZoom();save()}else setZoom(fitted);
}
factor.onclick=()=>{
 if(mode==='grid')fitPyramid();
 else if(!viewLocked){viewScale=lastFitScale=0;centerField(pan3);magnify=1;updateRail();scheduleSpace();save()}
};
function zoomUI(){
 syncTableRhomb();
 const spatial=mode!=='grid';
 if(spatial||!zoom)tableHighlight=null;
 if(!spatial){hideZone();clearTimeout(zoneTimer);zonePath=fieldCircle=null;fieldContours.length=0;zoneX=zoneY=0}
 host.toggleAttribute('data-table',!spatial);
 syncFive();scheduleFive();
 syncABC();syncStrobe();
 syncSpin();
 leftToggle.hidden=spatial;
 home.hidden=axesButton.hidden=choices.hidden=!spatial;
 for(const toggle of spatialToggles)if(toggle.hidden===spatial)toggle.hidden=!spatial;
 zoomPane.toggleAttribute('data-fit',zoom===1);
 axesButton.setAttribute('aria-pressed',String(spatial&&showAxes));
 scroller.hidden=spatial||!!zoom;zoomPane.hidden=spatial||!zoom;
 spaceMargin.hidden=!spatial&&!zoom;space.hidden=!spatial;zoomTools.hidden=spatial;
 syncTools();
 fieldToggle.toggleAttribute('hidden',spatial);
 for(const b of shapeButtons)b.setAttribute('aria-pressed',String((spatial||legacy103())&&b.dataset.shape===shape));
 syncModeButtons();
 for(const b of choices.querySelectorAll('[data-direction]'))b.setAttribute('aria-pressed',String(b.dataset.direction===exactView?.key));
 tableJump.hidden=!!zoom;
 tableRanges.hidden=!!zoom||tableJump.getAttribute('aria-expanded')!=='true';
 edit.disabled=!zoom;updateLock();
 fit.setAttribute('aria-pressed',String(zoom===1));
 pixels.textContent=(zoom||parseInt(getComputedStyle(host).getPropertyValue('--unit')))+' пикс. / яч.';
 if(!zoom){extent.textContent='';view=null}
}
// Проецируем четверть с битом, а не всю рамку. Считаем по всей выборке,
// чтобы прокрутка по одной оси не меняла значения вдоль другой.
function projectTable(levels,count){
 const lastRow=rowFilter?Math.max(...rowFilter):rowLimit;
 const rows=new Uint16Array(rowLimit+2);
 for(let r=0;r<=rowLimit;r++)rows[r+1]=rows[r]+Number(rowSelected(r));
 // Крестики занимают всю ширину ряда даже при отключённых цифрах.
 const reach=tableMarkMask()?lastRow:0;
 let startX=reach?mid-reach:units,endX=reach?mid+reach:0;
 function bins(n){return {sum:new Int32Array(n),ones:new Int32Array(n)}}
 // Разности на границах дают один проход по рамкам даже при шаге 1.
 function add({sum,ones},a,b,bit){
  sum[a]++;ones[a]+=bit;
  if(b<sum.length){sum[b]--;ones[b]-=bit}
 }
 function finish({sum,ones},side,factor){
  let total=0,on=0;
  for(let j=0;j<sum.length;j++){
   total+=sum[j];on+=ones[j];
   sum[j]=side&&!rowSelected(Math.floor(j/factor))?0:total;ones[j]=on;
  }
 }
 const strips=[];
 const height=tableHeight();
 for(const size of levels){
  const mask=visibleMask(sizes.indexOf(size)),span=bitSpan(size),factor=Number.isInteger(span)?1:2;
  const phases=[null];
  for(const p of [1,2])if(mask&p)phases[p]={top:bins(units*factor),right:bins(height*factor)};
  const projection=frameWriter(size,span,true,(col,row,phase,bit)=>{
   if(rows[Math.ceil(row+span)]===rows[Math.floor(row)])return;
   add(phases[phase].top,col*factor,(col+span)*factor,bit);
   add(phases[phase].right,row*factor,(row+span)*factor,bit);
   // В проекции по столбцам учитываем второе вхождение. Бит,
   // пересекающий общий ряд, в этом столбце остаётся одним.
   if(tableRhomb && row+span<=rowLimit)add(phases[phase].top,col*factor,(col+span)*factor,bit);
  });
  for(const {x,y,phase} of squares(size,mask,0,lastRow)){
   startX=Math.min(startX,x);endX=Math.max(endX,x+size);
   projection.add(x,y+size-span,phase,toBit(count(x,y,size),size));
  }
  projection.finish();
  for(const p of phases)if(p){
   finish(p.top,false,factor);finish(p.right,true,factor);
   if(tableRhomb)for(const values of [p.right.sum,p.right.ones]){
    for(let j=(rowLimit+1)*factor;j<values.length;j++)values[j]=values[values.length-1-j];
   }
  }
  strips.push({size,phases,factor});
 }
 const above=unitFramesOn()&&!solidBits&&!marksOnly&&levels.includes(1)?1:0;
 const startY=rowFilter?Math.min(...rowFilter)-above:0;
 return {strips,startX,endX,startY,endY:tableRhomb?height-startY:lastRow+1};
}
const stripKeys=zoomPane.querySelector('#sq-projection-keys');
const stripGap=6;
function highlightTable(size=0,mask=0){
 if((tableHighlight?.size??0)===size&&(tableHighlight?.mask??0)===mask)return;
 tableHighlight=size?{size,mask}:null;scheduleZoom();
}
const stripRows=sizes.map((size,i)=>{
 const row=document.createElement('div'),label=document.createElement('span');
 row.setAttribute('role','group');row.setAttribute('aria-label','Уровень '+size);
 label.textContent=size;label.onpointerenter=()=>highlightTable(size,3);
 row.append(label);stripKeys.append(row);
 for(const p of [1,2]){
  const b=document.createElement('button');
  b.type='button';b.className='btn';b.dataset.board=p;b.textContent=p;
  b.setAttribute('aria-label','Уровень '+size+' · Шахматка '+p+' · Биты и рамки');
  b.onpointerenter=e=>{if(e.pointerType!=='touch'&&!b.disabled)highlightTable(size,p)};
  b.onfocus=()=>{if(b.matches(':focus-visible'))highlightTable(size,p)};
  b.onblur=()=>highlightTable();
  b.onclick=()=>{
   tableHidden[i]^=p;
   highlightTable();
   if(classic){
    if(i===1)for(const cell of grid.querySelectorAll('.unit-cell'))unitBox(cell,Number(cell.dataset.k));
    renderFrames();
   }else scheduleZoom();
   save();
  };
  row.append(b);
 }
 row.onpointerleave=()=>highlightTable();
 return row;
});
function stripLayout(pitch){
 const key=Math.max(18,Math.min(24,pitch-2)),step=Math.max(pitch,key+2);
 return {key,step,width:2*key+6+(step>pitch?26:0)};
}
function positionStripKeys(right,bottom,pitch,strips){
 const {key,step,width}=stripLayout(pitch);
 const x=right+stripGap+pitch*strips.length+4,y=bottom+stripGap;
 stripKeys.hidden=x+width-4>view.w||y>=view.h;
 if(stripKeys.hidden)return;
 stripKeys.toggleAttribute('data-compact',step>pitch);
 stripKeys.style.setProperty('--key',key+'px');
 stripKeys.style.setProperty('--step',step+'px');
 stripKeys.style.left=x+'px';
 stripKeys.style.top=Math.max(0,Math.min(y,view.h-step*strips.length))+'px';
 stripKeys.style.maxHeight=view.h+'px';
 stripRows.forEach((row,i)=>{
  const mask=visibleMask(i);
  row.hidden=!mask;
  if(!mask)return;
  for(const p of [1,2]){
   const b=row.children[p];
   b.disabled=!(mask&p);
   b.setAttribute('aria-pressed',String(!!(mask&p&~tableHidden[i])));
   b.toggleAttribute('data-highlight',tableHighlight?.size===sizes[i]&&!!(tableHighlight.mask&p)&&!b.disabled);
  }
 });
}
canvas.addEventListener('pointermove',e=>{
 const hit=view?.stripHit;
 if(e.buttons||e.pointerType==='touch'||!hit)return;
 const {right,bottom,pitch,band,strips}=hit;
 const x=e.offsetX-right-stripGap,y=e.offsetY-bottom-stripGap;
 const i=Math.floor(Math.max(x,y)/pitch),strip=strips[i];
 if(!strip||e.offsetX<view.edge)return highlightTable();
 const dx=x-i*pitch,dy=y-i*pitch;
 if(dx>=0&&dy>=0)return highlightTable(strip.size,3);
 const side=dx>=0,offset=side?dx:dy;
 const pos=side?e.offsetY:e.offsetX,start=side?view.y0:view.x0;
 if(offset>=band||pos<start||Math.min(x,y)>-stripGap)return highlightTable();
 const order=side?[2,1]:[1,2];
 const p=strip.phases[1]&&strip.phases[2]?order[Number(offset>=band/2)]:strip.phases[1]?1:2;
 const bins=side?strip.phases[p].right:strip.phases[p].top;
 if(bins.sum[Math.floor((pos-start)*strip.factor/view.u)])highlightTable(strip.size,p);
 else highlightTable();
});
for(const event of ['pointerleave','pointerdown'])canvas.addEventListener(event,()=>highlightTable());
function drawTableStrips(c,{strips,endX,endY},pitch,colors,bg,muted){
 const {x0,y0,u,w,h,edge}=view;
 // Полосы идут за границами таблицы, даже когда те выходят за экран.
 const right=Math.max(edge,x0+endX*u),bottom=Math.max(0,y0+endY*u);
 positionStripKeys(right,bottom,pitch,strips);
 if(right>=w&&bottom>=h)return;
 const gap=stripGap,band=pitch-(pitch>=10?2:1);
 view.stripHit={right,bottom,pitch,band,strips};
 c.save();
 for(const side of [false,true]){
  c.save();c.beginPath();
  if(side)c.rect(right+gap,0,pitch*strips.length,bottom);
  else c.rect(edge,bottom+gap,right-edge,pitch*strips.length);
  c.clip();c.translate(side?right+gap:x0,side?y0:bottom+gap);
  strips.forEach(({size,phases,factor},i)=>{
   const breadth=phases[1]&&phases[2]?band/2:band;
   let k=i*pitch;
   for(const p of (side?[2,1]:[1,2]))if(phases[p]){
    paintStrip(c,side?phases[p].right:phases[p].top,size,p,side,k,breadth,u/factor,colors[p],bg);
    k+=breadth;
   }
  });
  c.restore();
 }
 // Один номер на пересечении проекций одного уровня.
 c.font=kvFonts.canvas(Math.min(11,pitch-1),600);c.fillStyle=muted;c.strokeStyle=muted;
 strips.forEach(({size},i)=>{
  const d=gap+i*pitch+band/2,x=right+d,y=bottom+d;
  const lit=tableHighlight?.size===size;
  c.fillStyle=c.strokeStyle=lit?'#ffdf6a':muted;
  c.globalAlpha=lit?1:.35;c.beginPath();
  c.moveTo(right,y);c.lineTo(x-band/2,y);c.moveTo(x,bottom);c.lineTo(x,y-band/2);c.stroke();
  c.globalAlpha=1;
  if(pitch>=9)c.fillText(size,x,y,band);
  else c.fillRect(x-1,y-1,2,2);
 });
 c.restore();
}
function bounds(scale){
 const fullW=canvas.clientWidth||host.clientWidth,fullH=zoomPane.clientHeight||host.clientHeight;
 const levels=sizes.filter((size,i)=>visibleMask(i));
 const budget=Math.min((fullW-(hideLeft?0:36+width))*.24,fullH*.22);
 // «0» и «1» делят одно место для проекций, чтобы сетка не сдвигалась.
 const slots=levels.length+Number(tableMarkMask()&&!levels.includes(1));
 const pitch=slots?Math.min(26,Math.max(3,Math.floor((budget-6)/slots))):0;
 const depth=pitch?stripGap+pitch*slots:0;
 const w=fullW-depth-(pitch?stripLayout(pitch).width:0);
 // На телефоне оставляем не меньше двух третей ширины для самой пирамиды.
 const maxSide=w<640?Math.floor((w/3-36)/width):Math.floor((w-160)/width);
 const side=Math.min(scale,Math.max(1,maxSide));
 const bar=hideLeft?0:32+side*width+4;
 // Зарезервированная полоса не зависит от содержимого кадра.
 const heading=scale>=4&&side*width>=36&&showRowCrosses()?22:0;
 const h=fullH-depth-heading;
 const minimum=Math.max(.01,Math.min(1,(w-2-(hideLeft?0:36+width))/units,h/tableHeight()));
 const u=scale<2?minimum+(scale-1)*(2-minimum):scale;
 return {w,h,heading,bar,u,side,fullW,fullH,levels,pitch};
}
// Привязка к точке поля работает и когда вся таблица помещается в окне.
// Оставляем дробную часть до отрисовки, иначе повторный зум накапливает сдвиг.
function anchorTable(col,row,x,y){
 const {bar,w,h,u,heading}=bounds(zoom);
 zx=mid;zy=0;
 pan2.x=x-col*u-((bar+w)/2-mid*u);
 pan2.y=y-heading-row*u-Math.max(0,h/2-tableHeight()*u/2);
}
// Если поле с полосами помещается по этой оси, ограничиваем только сдвиг.
// Для крупного поля сохраняем точку зума и используем весь холст до края.
function tableAxis(key,base,low,high){
 const wanted=base+pan2[key];
 if(low===undefined||low>high)return {origin:wanted,pixel:Math.round(wanted)};
 const limit=value=>Math.max(low,Math.min(high,value));
 const origin=limit(wanted);
 if(origin!==wanted)pan2[key]=origin-base;
 return {origin,pixel:limit(Math.round(origin))};
}
function drawUnitFrames(ctx,boxes,u,lit,highlighting,top){
 ctx.save();
 for(const phase of [1,2]){
  const selected=lit&phase;
  ctx.strokeStyle=selected?'#ffdf6a':(kvPalette.get(1,phase)??kvPalette.original(1,phase)).frame;
  ctx.lineWidth=selected?2:Math.min(2,Math.max(.5,u*.10));
  ctx.setLineDash(phase===1?[]:[Math.min(4,u*.28),Math.min(3,u*.14)]);
  const alpha=highlighting?(selected?1:.12):(top===0 ? .96 : .45);
  ctx.globalAlpha=alpha;
  ctx.beginPath();
  for(const a of boxes)if(a.phase===phase)ctx.rect(a.x*u,a.y*u,2*u,2*u);
  ctx.stroke();
  if(u<6)continue;
  ctx.beginPath();ctx.globalAlpha=alpha*.65;ctx.lineWidth=1;
  for(const a of boxes)if(a.phase===phase){
   const x=a.x*u,y=a.y*u;
   ctx.moveTo(x+u,y);ctx.lineTo(x+u,y+2*u);
   ctx.moveTo(x,y+u);ctx.lineTo(x+2*u,y+u);
  }
  ctx.stroke();
 }
 ctx.restore();
}
// Только неподвижная геометрия. Заполненные четверти и результат XOR
// не определяют ни границы рамок, ни положение исходной пирамиды.
function drawFixedFrames(ctx,layers,u,first,last){
 ctx.save();
 if(visibleMask(0)&~tableHidden[0]){
  ctx.beginPath();
  for(const sign of [-1,1]){
   const start=Math.max(1,first);
   ctx.moveTo((mid+sign*start)*u,start*u);
   for(let r=start;r<=last;r++){
    ctx.lineTo((mid+sign*r)*u,r*u);
    ctx.lineTo((mid+sign*r)*u,(r+1)*u);
   }
  }
  if(last===rowLimit&&!tableRhomb){
   ctx.moveTo((mid-last)*u,(last+1)*u);ctx.lineTo((mid+last)*u,(last+1)*u);
  }
  ctx.lineWidth=1;ctx.strokeStyle='#b7d2e4';ctx.globalAlpha=.65;ctx.stroke();
 }
 for(const {size,boxes,hidden,lit} of layers){
  const side=size*u;
  if(side<10)continue;
  for(const phase of [1,2]){
   if(hidden&phase)continue;
   ctx.beginPath();
   for(const box of boxes)if(box.phase===phase){
    const x=box.x*u,y=box.y*u;
    ctx.rect(x,y,side,side);
    if(side>=48){
     ctx.moveTo(x+side/2,y);ctx.lineTo(x+side/2,y+side);
     ctx.moveTo(x,y+side/2);ctx.lineTo(x+side,y+side/2);
    }
   }
   ctx.lineWidth=lit&phase?2:1;
   ctx.globalAlpha=lit&phase ? 1 : side>=48 ? .75 : .32;
   ctx.strokeStyle=lit&phase?'#ffdf6a':frameColor(size,phase);
   ctx.setLineDash(phase===1?[]:[4,3]);
   ctx.stroke();
  }
 }
 ctx.restore();
}
function tableViewport(layout,projection){
 const {w:fitW,h:fitH,heading,bar,u,fullW:w,fullH:h}=layout;
 const W=fitW-bar,half=W/(2*u);
 zx=half>=mid?mid:Math.min(units-half,Math.max(half,zx));
 zy=Math.min(Math.max(0,tableHeight()-fitH/u),Math.max(0,zy));
 if(projection?.endX&&!hideLeft){
  const room=W-(projection.endX-projection.startX)*u;
  if(room>=0)pan2.left=Math.min(pan2.left,Math.floor(room));
 }
 const left=hideLeft?0:Math.round(pan2.left),edge=Math.max(0,Math.min(w,bar+left));
 const baseX=bar+W/2-zx*u,baseY=heading+Math.max(0,fitH/2-tableHeight()*u/2)-zy*u;
 const {origin:originX,pixel:x0}=projection?.endX
  ?tableAxis('x',baseX,edge-projection.startX*u,fitW-projection.endX*u)
  :tableAxis('x',baseX);
 const {origin:originY,pixel:y0}=projection?.endX
  ?tableAxis('y',baseY,heading-projection.startY*u,heading+fitH-projection.endY*u)
  :tableAxis('y',baseY);
 return {x0,y0,originX,originY,u,w,h,bar,edge,left,layout};
}
function drawZoom(previousLayout){
 const layout=previousLayout||bounds(zoom);
 const {w:fitW,h:fitH,heading,bar,u,side,fullW:w,fullH:h,levels,pitch}=layout;
 if(fitW<=0||fitH<=0)return;
 const ratio=Math.min(2,window.devicePixelRatio||1);
 const count=sourceCounts();
 const centers=tableMarkMask();
 const projection=(levels.length||centers)?(tableStrips[frameStep]??=projectTable(levels,count)):null;
 if(!levels.length)stripKeys.hidden=true;
 const focus=tableHighlight?sizes.indexOf(tableHighlight.size):-1;
 const highlighting=focus>=0&&(visibleMask(focus)&tableHighlight.mask&~tableHidden[focus]);
 // При шаге или перемотке не пересчитываем центр, масштаб и поля.
 if(!previousLayout)view=tableViewport(layout,projection);
 const {x0,y0,edge,left}=view;
 view.stripHit=null;
 fiveZoomCells.length=0;
 const bw=Math.round(w*ratio),bh=Math.round(h*ratio);
 if(canvas.style.height!==h+'px')canvas.style.height=h+'px';
 if(canvas.width!==bw)canvas.width=bw;
 if(canvas.height!==bh)canvas.height=bh;
 const ctx=canvas.getContext('2d');
 ctx.setTransform(1,0,0,1,0,0);ctx.clearRect(0,0,bw,bh);
 ctx.save();ctx.scale(ratio,ratio);
 const probe=host.querySelector('.sq-result-color');
 const css=value=>{probe.style.color=value;return getComputedStyle(probe).color};
 const fg=css('var(--foreground)'),bg=kvPalette.field,muted=css('var(--muted-foreground)');
 const colors=[bg,css(ink(1,0)),css(ink(2,0))];
 const high=topFrame();
 const fills=[bg,bg,bg];
 for(const p of [1,2])if((layerMask&p)&&fillEnabled[p]){
  fills[p]=fillColor(sizes[high]||2,p);
 }
 const height=tableHeight();
 const first=Math.max(0,Math.floor(-y0/u)),last=Math.min(height-1,Math.ceil((h-y0)/u)-1);
 pixels.textContent=Number(u.toFixed(2)).toLocaleString('ru-RU')+' пикс. / яч.';
 updateRail(Number(u.toFixed(2)));
 if(classic)fit.setAttribute('aria-pressed',String(zoom===tableFitZoom()));
 extent.textContent=rowFilter?'Выбрано '+rowFilter.size+' из '+rowLimit:'Ряды '+first+'–'+last;
 const projections=levels.length?'. Под таблицей вид сверху по столбцам, справа вид по строкам. Уровни '+levels.join(', '):'';
 if(tableRhomb)extent.textContent='1…'+rowLimit+'…1 · '+(rowLimit*2-1)+(rowFilter?' · выбрано '+rowFilter.size:'');
 canvas.setAttribute('aria-label',(tableRhomb?'Ромб. ':'Пирамида. ')+extent.textContent+', '+pixels.textContent+projections);
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.save();ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
 const shade=css('var(--sq-shade)');
 if(!hideLeft){
 ctx.save();ctx.translate(left,0);
 const rowCrosses=heading?crossRows():null;
 if(rowCrosses){
  const top=Math.max(0,y0-heading);
  ctx.fillStyle=muted;ctx.font=kvFonts.canvas(11,500);
  ctx.fillText('Ряд',15,top+heading/2);
  paintRowCross(ctx,null,32,top,side*width,heading,u);
  ctx.beginPath();ctx.rect(0,top+heading,bar,h);ctx.clip();
 }
 const labelStep=[1,2,4,8,16,32,64].find(k=>k*u>=15)||64;
 for(let line=first;line<=last;line++){
  const r=sourceRow(line);
  if(!rowSelected(r)||(rowCrosses&&r===0&&!rowCrosses.has(0)))continue;
  const y=y0+line*u,n=r+r%2,d=31-Math.clz32(n&-n),s=Math.min(d,level);
  const col=r===0?5:!s?4:r%2?5-s:4+s;
  ctx.fillStyle=shade;
  for(let j=(r+width+1)%2;j<width;j+=2)ctx.fillRect(32+j*side,y,side,u);
  if(r%labelStep===0||r===rowLimit){
   ctx.fillStyle=muted;ctx.font=kvFonts.canvas(11,400);
   ctx.fillText(r,15,Math.max(6,Math.min(h-6,y+u/2)));
  }
  if(rowCrosses){
   const row=rowCrosses.get(r);
   if(row)paintRowCross(ctx,row,32,y,side*width,u);
   continue;
  }
  ctx.fillStyle=colors[r%2?1:2];
  if(side>=14||side>=6&&u>=14){
   ctx.font=kvFonts.canvas(Math.min(11,Math.max(8,side*.58)),600);
   for(let j=0;j<width;j++){
    const k=c=>r<=32?(level*33+r)*35+(c>=522?c-500:c):level+'-'+letter(c)+(r+3);
    const v=changes[k(j)]??changes[k(522+j)]??(j===col?r:'');
    if(v!=='')ctx.fillText(v,32+(j+.5)*side,y+u/2,side);
   }
  }else ctx.fillRect(32+col*side,y,side,u);
 }
 ctx.restore();
 }
 // Отражаем координаты исходных рамок. Нижняя часть начинается после
 // общего ряда N. Даже при крупном масштабе рисуем только видимые ряды.
 function drawHalf(first,last,lower){
  if(first>last)return;
  ctx.save();
  if(lower){
   ctx.beginPath();ctx.rect(edge,y0+(rowLimit+1)*u,w-edge,rowLimit*u);ctx.clip();
   ctx.translate(0,2*y0+height*u);ctx.scale(1,-1);
  }
  ctx.beginPath();
  if(rowFilter){
   for(let r=first;r<=last;r++)if(rowSelected(r))ctx.rect(edge,y0+r*u,w-edge,u);
  }else if(!lower)ctx.rect(edge,0,w-edge,h);
  if(rowFilter||!lower)ctx.clip();
  ctx.translate(x0,y0);
  const layers=[];
  for(let i=0;i<sizes.length;i++){
   const mask=visibleMask(i);
   if(!mask)continue;
   const size=sizes[i],boxes=[];
   for(const a of squares(size,mask,first,last)){
    if((a.x+size)*u+x0<edge||a.x*u+x0>=w)continue;
    boxes.push(a);
    if(solidBits||marksOnly||i!==high||(tableHidden[i]&a.phase))continue;
    const x=a.x*u,y=a.y*u,t=size*u/2;
    if(size===1){ctx.fillStyle=fills[a.phase];ctx.fillRect(x,y,u,u);continue}
    ctx.fillStyle=fills[1];ctx.fillRect(x,y,t,t);ctx.fillRect(x+t,y+t,t,t);
    ctx.fillStyle=fills[2];ctx.fillRect(x+t,y,t,t);ctx.fillRect(x,y+t,t,t);
   }
   const lit=highlighting&&focus===i?tableHighlight.mask:0;
   layers.push({size,boxes,hidden:tableHidden[i],lit});
  }
  if(high<0&&!solidBits&&(fillEnabled[1]||fillEnabled[2])){
   for(let r=first;r<=last;r++){
    const phase=r%2?1:2;
    if(!(phase&layerMask))continue;
    for(let j=mid-r;j<mid+r;j++){
     ctx.fillStyle=fills[(r+j+mid)%2?1:2];
     ctx.fillRect(j*u,r*u,u,u);
    }
   }
  }
  for(const {size,boxes,hidden,lit} of layers){
   const t=size*u;
   if(solidBits||marksOnly||t<4||size===1&&unitFramesOn())continue;
   for(const phase of [1,2]){
    if(hidden&phase)continue;
    const selected=lit&phase;
    ctx.globalAlpha=highlighting?(selected?1:.12):(size===sizes[high] ? .92 : .38);
    ctx.lineWidth=selected?2:Math.min(2,t*.07);
    ctx.strokeStyle=selected?'#ffdf6a':kvPalette.get(size,phase)?.frame??colors[phase];
    ctx.setLineDash(phase===1?[]:[Math.min(4,t*.23),Math.min(3,t*.14)]);
    ctx.beginPath();
    for(const a of boxes)if(a.phase===phase)ctx.rect(a.x*u,a.y*u,t,t);
    ctx.stroke();
   }
  }
  ctx.setLineDash([]);ctx.globalAlpha=1;
  for(const {size,boxes,hidden,lit} of layers.reverse()){
   if(marksOnly)continue;
   const t=bitSpan(size)*u;
   const font=Math.min(120,(stepMode==='custom'?Math.min(t,u*stepX,u*stepY):t)*(layers.length>1 ? .46 : .62));
   ctx.font=kvFonts.canvas(Math.max(7,font),650);
   writeTableBits(size,boxes,count,hidden,(col,row,phase,bit)=>{
    const x=col*u+t/2,y=row*u+t/2;
    if(!lower&&classic&&row<6&&x+x0>=edge&&x+x0<fitW&&y+y0>=0&&y+y0<fitH+heading){
     fiveZoomCells.push({key:cellKey(size,col,row),size,bit,x:x+x0,y:y+y0,t});
    }
    ctx.globalAlpha=highlighting&&!(lit&phase) ? .16 : 1;
    ctx.fillStyle=bitColor(size,phase,bit,colors[phase]);
    if(solidBits)ctx.fillRect(x-t/2,y-t/2,t,t);
    else if(font<7){
     const dot=Math.max(1,Math.floor(font*.7));
     if(!bit&&!kvPalette.get(size,phase))ctx.globalAlpha*=.27;
     ctx.fillRect(Math.floor(x-dot/2),Math.floor(y-dot/2),dot,dot);
    }else{
     if(lower){
      ctx.save();ctx.scale(1,-1);ctx.fillText(bit,x,-y);ctx.restore();
     }else ctx.fillText(bit,x,y);
    }
   });
  }
  if(fixedFrames&&tableCross()&&solidBits&&!marksOnly)drawFixedFrames(ctx,layers,u,first,last);
  if(centers)for(const {x,y,phase} of squares(1,centers,first,last)){
   if((x+1)*u+x0<edge||x*u+x0>=w)continue;
   drawMark(ctx,(x+.5)*u,(y+.5)*u,u/2,colors[phase],bg);
  }
  ctx.restore();
 }
 drawHalf(first,Math.min(last,rowLimit),false);
 if(tableRhomb)drawHalf(height-1-last,Math.min(rowLimit-1,height-1-first),true);
 const initialUnits=visibleMask(0)&~tableHidden[0];
 if(initialUnits&&unitFramesOn()&&!solidBits&&!marksOnly&&u>=2){
  ctx.save();ctx.beginPath();ctx.rect(edge,0,w-edge,h);ctx.clip();ctx.translate(x0,y0);
  const boxes=[];
  for(const a of unitFrames(initialUnits,first,last,count)){
   if((a.x+2)*u+x0>=edge&&a.x*u+x0<w)boxes.push(a);
  }
  drawUnitFrames(ctx,boxes,u,focus===0?tableHighlight.mask:0,highlighting,high);
  ctx.restore();
 }
 ctx.restore();
 if(levels.length)drawTableStrips(ctx,projection,pitch,colors,bg,muted);
 if(five&&!five.hidden&&fiveRow)for(const line of tableRhomb&&fiveRow!==rowLimit?[fiveRow,2*rowLimit-fiveRow]:[fiveRow]){
  if(line<first||line>last)continue;
  const top=y0+line*u;
  ctx.save();ctx.fillStyle='#ffca7626';ctx.fillRect(0,top,w,u);
  ctx.strokeStyle='#ffca76';ctx.lineWidth=1.5;
  ctx.strokeRect(.75,top+.75,w-1.5,Math.max(1,u-1.5));ctx.restore();
 }
 ctx.restore();
 refreshFiveHover();
}
function setZoom(next,point){
 if(next===zoom)return;
 const old=view;
 if(next){
  zoom=next;zoomUI();
  if(point&&old)anchorTable((point.x-old.originX)/old.u,(point.y-old.originY)/old.u,point.x,point.y);
  else{zx=mid;zy=next===1?0:start}
  drawZoom();
 }else{
  centerField(pan2);zoom=0;zoomUI();
  if(point&&old){
  const y=(point.y-old.y0)/old.u;
  const row=Math.min(rowLimit,Math.max(0,tableRhomb&&y>rowLimit+1?tableHeight()-y:y));
  const col=Math.min(units,Math.max(0,(point.x-old.x0)/old.u));
   const unit=parseInt(getComputedStyle(host).getPropertyValue('--unit'));
   start=Math.min(lastPage(),Math.max(0,Math.floor((row-Math.max(0,point.y/unit-2)+16)/32)*32));
   if(row<start||row>=start+33)start=Math.min(lastPage(),Math.floor(row/32)*32);
   build();
   scroller.scrollLeft=(hideLeft?0:gridHeaderWidth()+width*unit)+col*unit-point.x;
   scroller.scrollTop=(row-start+2)*unit-point.y;
  }else positionGrid();
 }
 save();
}
function shiftZoom(direction,point){
 // Правка открывается явно, даже если колесо продолжает крутиться на пределе.
 const current=zoom||parseFloat(getComputedStyle(host).getPropertyValue('--unit'));
 const next=direction<0?scales.findLast(v=>v<current):scales.find(v=>v>current);
 if(next===undefined)return;
 if(!point&&view){
  // Для кнопок держим середину выбранных рядов, пока она видна.
  const x=view.originX+mid*view.u;
  const middle=rowFilter&&!tableRhomb?(Math.min(...rowFilter)+Math.max(...rowFilter)+1)/2:tableHeight()/2;
  const y=view.originY+middle*view.u;
  point={x:x>=view.edge&&x<=view.w?x:(view.edge+view.w)/2,
         y:y>=0&&y<=view.h?y:view.h/2};
 }
 setZoom(next,point);
}
less.onclick=()=>{if(less.getAttribute('aria-disabled')==='true')return;mode==='grid'?shiftZoom(-1):magnifyBy(classic ? .8 : .5)};
more.onclick=()=>{if(more.getAttribute('aria-disabled')==='true')return;mode==='grid'?shiftZoom(1):magnifyBy(classic?1.25:2)};
edit.onclick=()=>setZoom(0);fit.onclick=fitPyramid;
let wheelSum=0,wheelTime=0;
canvas.addEventListener('wheel',e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey||Math.abs(e.deltaY)<=Math.abs(e.deltaX))return;
 e.preventDefault();
 if((zoom===1&&e.deltaY>0)||(zoom>=maxTableZoom&&e.deltaY<0)){wheelSum=0;return}
 const delta=e.deltaY*(e.deltaMode?32:1);
 if(e.timeStamp-wheelTime>180||wheelSum*delta<0)wheelSum=0;
 wheelTime=e.timeStamp;wheelSum+=delta;
 if(Math.abs(wheelSum)<30)return;
 const box=canvas.getBoundingClientRect();
 shiftZoom(wheelSum>0?-1:1,{x:e.clientX-box.left,y:e.clientY-box.top});wheelSum=0;
},{passive:false});
canvas.onpointerdown=e=>{
 if(!view||e.button!==0||!e.isPrimary||panDrag||pinch)return;
 const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
 const row=sourceRow(Math.floor((y-view.y0)/view.u));
 const inRow=row>=0&&row<=rowLimit&&rowSelected(row);
 const inPyramid=x>=view.edge&&Math.abs((x-view.x0)/view.u-mid)<=row+1;
 const inAssembly=x>=view.left&&x<view.edge;
 const whole=e.target===spaceMargin||!inRow||!(inPyramid||inAssembly);
 canvas.setPointerCapture(e.pointerId);
 grab={id:e.pointerId,x:e.clientX,y:e.clientY,surface:canvas,whole,moved:false};
};
canvas.onpointermove=e=>{
 if(grab?.id!==e.pointerId||!view)return;
 const dx=e.clientX-grab.x,dy=e.clientY-grab.y;
 if(!grab.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?6:2))return;
 grab.moved=true;
 if(grab.whole)previewPan(grab,dx,dy);
 else{
  pan2.x+=dx-(grab.dx||0);pan2.y+=dy-(grab.dy||0);
  grab.dx=dx;grab.dy=dy;scheduleZoom();
 }
};
function releaseCanvas(e,commit){
 if(grab?.id!==e.pointerId)return;
 if(grab.moved&&grab.whole)finishPan(grab,commit);
 else if(grab.moved)save();
 grab=null;
}
canvas.onpointerup=e=>releaseCanvas(e,true);
canvas.onpointercancel=canvas.onlostpointercapture=e=>releaseCanvas(e,false);
// Два касания управляют только полем. Во время жеста браузер масштабирует
// готовый кадр, а при отпускании строим его заново в нужном разрешении.
let pinch=null;
function touchPair(touches){
 const [a,b]=touches;
 return {x:(a.clientX+b.clientX)/2,y:(a.clientY+b.clientY)/2,
  distance:Math.max(1,Math.hypot(b.clientX-a.clientX,b.clientY-a.clientY))};
}
function fieldTouch(t){
 if(mode!=='grid')return t.target===spaceMargin||space.contains(t.target);
 return zoom?t.target===spaceMargin||zoomPane.contains(t.target):scroller.contains(t.target);
}
function resetPreview(surface){
 surface.style.removeProperty('transform');
 surface.style.removeProperty('transform-origin');
}
function startPinch(e){
 if(pinch||panDrag||rowDrag||cutDrag||gapDrag||e.touches.length!==2||!Array.from(e.touches).every(fieldTouch))return;
 const spatial=mode!=='grid',editing=!spatial&&!zoom;
 if(!editing&&!spatial&&!view)return;
 if(e.cancelable)e.preventDefault();
 if(orbit?.surface&&orbit.moved)finishPan(orbit,true);
 if(grab?.moved&&grab.whole)finishPan(grab,true);
 grab=orbit=lastTap=null;drag=false;
 if(spatial&&spinWanted&&!spin)scheduleSpace();
 if(orbitTimer){clearTimeout(orbitTimer);orbitTimer=0;scheduleSpace()}
 const surface=spatial?volume:editing?scroller:canvas;
 const rect=surface.getBoundingClientRect(),at=touchPair(e.touches);
 const x=at.x-rect.left,y=at.y-rect.top;
 const g=pinch={spatial,editing,surface,rect,at,x,y,ratio:1,dx:0,dy:0,
  previews:spatial?[volume,faceMarker,planeBar,cutGuide,gapGuide]:[surface]};
 if(!spatial){
  if(editing){
   const base=cells[width+mid].getBoundingClientRect();
   g.unit=base.width;g.col=mid+(at.x-base.left)/base.width;
   g.row=start+(at.y-base.top)/base.height;
  }else{
   g.unit=view.u;g.col=(x-view.originX)/view.u;g.row=(y-view.originY)/view.u;
  }
  g.min=bounds(1).u;
 }
 for(const node of g.previews)node.style.transformOrigin='0 0';
}
function movePinch(e){
 const g=pinch;
 if(!g||e.touches.length!==2)return;
 if(e.cancelable)e.preventDefault();
 const now=touchPair(e.touches),initial=g.spatial?magnify:g.unit;
 const min=g.spatial?minMagnify:g.min,max=g.spatial?maxMagnify:maxTableZoom;
 const value=g.spatial&&viewLocked?initial:Math.min(max,Math.max(min,initial*now.distance/g.at.distance));
 const k=g.ratio=value/initial;
 g.dx=now.x-g.at.x;g.dy=now.y-g.at.y;
 g.changed=true;
 const tx=g.dx+g.x*(1-k),ty=g.dy+g.y*(1-k);
 for(const node of g.previews)node.style.transform='translate('+tx+'px,'+ty+'px) scale('+k+')';
 factor.textContent=g.spatial?Math.round(100*value)+'%':Number(value.toFixed(1)).toLocaleString('ru-RU')+'\nпикс.';
}
function finishPinch(commit){
 const g=pinch;
 if(!g)return;
 pinch=null;
 for(const node of g.previews)resetPreview(node);
 if(!commit||!g.changed||g.spatial!==(mode!=='grid')){
  updateRail(!g.spatial&&view?Number(view.u.toFixed(2)):undefined);return;
 }
 if(g.spatial){
  const k=g.ratio;
  if(spin?.anchor){
   spin.anchor[0]=g.dx+g.x+(spin.anchor[0]-g.x)*k;
   spin.anchor[1]=g.dy+g.y+(spin.anchor[1]-g.y)*k;
  }
  pan3.x=g.dx+(g.x-g.rect.width/2)*(1-k)+pan3.x*k;
  pan3.y=g.dy+(g.y-g.rect.height/2)*(1-k)+pan3.y*k;
  magnify=Math.max(minMagnify,Math.min(maxMagnify,magnify*k));
  updateRail();scheduleSpace();
 }else{
  if(g.editing){
   if(scroller.contains(document.activeElement))document.activeElement.blur();
   zoom=1;zoomUI();
  }
  const min=bounds(1).u,unit=Math.min(maxTableZoom,Math.max(min,g.unit*g.ratio));
  // Значение 1 всегда означает «всё поле», даже при ячейке мельче пикселя.
  zoom=unit<=min+1e-6?1:unit<2?1+(unit-min)/(2-min):unit;
  zoomUI();
  const rect=zoomPane.getBoundingClientRect();
  anchorTable(g.col,g.row,g.at.x+g.dx-rect.left,g.at.y+g.dy-rect.top);
  if(!hideLeft)pan2.left+=g.dx;
  scheduleZoom();
 }
 save();
}
const touchOptions={capture:true,passive:false};
host.addEventListener('touchstart',startPinch,touchOptions);
host.addEventListener('touchmove',movePinch,touchOptions);
host.addEventListener('touchend',e=>{
 if(!pinch||e.touches.length>=2)return;
 if(e.cancelable)e.preventDefault();
 finishPinch(true);
},touchOptions);
host.addEventListener('touchcancel',()=>finishPinch(false),true);
window.addEventListener('blur',()=>finishPinch(false));
document.addEventListener('visibilitychange',()=>{if(document.hidden)finishPinch(false)});
canvas.ondblclick=e=>setZoom(0,{x:e.offsetX,y:e.offsetY});
new ResizeObserver(scheduleZoom).observe(zoomPane);
matchMedia('(prefers-color-scheme: dark)').addEventListener('change',scheduleZoom);
function positionGrid(){
 if(mode!=='grid'){scheduleSpace();return}
 if(zoom){scheduleZoom();return}
 if(editorFrame!==frameStep)renderFrames(true);
 else if(classic)renderRowCrosses();
 const unit=cells[width+mid].getBoundingClientRect().width;
 const header=gridHeaderWidth();
 const pin=!hideLeft&&scroller.clientWidth>header+(width+10)*unit;
 const panel=pin?width*unit:0;
 for(const cell of grid.querySelectorAll('[data-pin]'))cell.classList.toggle('pinned',pin);
 const x=offset===-1?mid*unit-(scroller.clientWidth-header-panel)/2:offset*unit;
 scroller.style.scrollBehavior='auto';
 scroller.scrollLeft=(hideLeft?0:width*unit)-panel+x;
 visibleBand();
}
function build(){
 width=level===5?10:9;
 main=width+units;parity=main+10;N=parity+3;count=(Math.min(32,rowLimit-start)+1)*N;
 grid.style.setProperty('--cols',String(width));
 clearHot();grid.replaceChildren();cells=[];frames=[];base=[];anchor=end=-1;out.value='';select.value=String(level);
 rows.value=String(start);cols.value=String(offset);
 host.dispatchEvent(new Event('positionsync'));
 function el(role,parent,t=''){
 const c=document.createElement('div');c.setAttribute('role',role);c.textContent=t;parent.append(c);return c;
 }
 const head=el('row',grid);
 for(const [name,w,board] of [['№',1],['1 · Сборка · нечётные ряды',width,1],['Единицы по рядам',units],['2 · Шкала · чётные ряды',10,2],['Шахм.',1],['Шаг',2]]){
 const h=el('columnheader',head,name);h.style.gridColumn='span '+w;if(board)h.dataset.board=board;
 if(name==='Единицы по рядам')h.classList.add('units-title');
 }
 const sub=el('row',grid),seq=[5,4,3,2,1,1,2,3,4,5];
 for(const s of ['Ряд',...seq.slice(0,width),...Array.from({length:units},(_,i)=>i+1),...seq,'№','Л','П'])el('columnheader',sub,s);
 sub.children[width+mid].classList.add('pivot');
 for(let i=0;i<=32&&start+i<=rowLimit;i++){
 const r=start+i;
 const span=Math.min(mid,r+1);
 const lo=width+mid-span,hi=width+mid+span;
 const row=el('row',grid),board=r%2?1:2;row.dataset.board=board;el('rowheader',row,r);
 row.dataset.sourceRow=r;row.inert=!rowSelected(r);
 row.toggleAttribute('data-excluded',row.inert);
 for(let c=0;c<N;c++){
 if(c>=width&&c<main&&(c<lo||c>=hi))continue;
 const k=i*N+c,cell=el('gridcell',row);
 cells[k]=cell;cell.dataset.k=k;cell.contentEditable='plaintext-only';cell.spellcheck=false;
 if(c===lo||c===main)cell.style.gridColumnStart=String(c+2);
 cell.setAttribute('aria-colindex',String(c+2));
 cell.setAttribute('aria-label',label(k));cell.style.setProperty('--tone',tones[0]);
 if(c===parity){cell.classList.add('board-index');base[k]=board;cell.setAttribute('aria-label','Ряд '+r+', номер шахматки')}
 if(c>=width&&c<main){
 const j=c-width;
 const phase=(r+j+mid)%2?1:2;
 cell.dataset.board=String(phase);
 cell.dataset.line=String(board);
 cell.classList.add('unit-cell');
 if(j===mid-1)cell.classList.add('pivot');
 cell.style.setProperty('--ink',board===1?'var(--viz-series-1)':'var(--viz-series-3)');
 cell.setAttribute('aria-label','Ряд '+r+', позиция '+(j+1)+', шахматка '+board);
 if(initialUnit(j,r))base[k]=1;
 }
 if(c<width)cell.classList.add((r+width-c)%2?'left-dark':'left-light');
 if(c>=main&&c<parity)cell.classList.add((r+c-main)%2?'right-dark':'right-light');
 if(c===4||c===main+4)cell.classList.add('axis');
 }
 }
 for(const x of [0,main]){
 if(!start){base[x+5]=0;frames[x+5]=x+4}
 for(let i=start?0:1;i<=32&&start+i<=rowLimit;i++){
 const n=start+i;
 const even=n+n%2,d=31-Math.clz32(even&-even),s=Math.min(d,level);
 const col=!s?4:n%2?5-s:4+s,k=i*N+x+col,p=k-N-Number(col>=5);
 if(i){frame(p);frames[k]=p}
 base[k]=n;cells[k].style.setProperty('--tone',tones[Math.min(5,d)]);
 }
 }
 if(!start){
  // При одном ряде доступны только строки 0 и 1. Квадрат 0/1 целиком помещается в них.
  const p=(rowLimit>1?N:0)+parity+1;
  frame(p);base[p+1]=0;base[p+N]=1;
  cells[p+N].style.setProperty('--tone',tones[1]);
 }
 else for(const x of [0,main])frames[x+(!level?4:4+level)]=undefined;
 cells.forEach((c,k)=>draw(k));
 for(const row of grid.children){
  for(let i=0;i<(row===head?1:width);i++){
   const cell=row.children[i+1];
   cell.dataset.pin='';cell.style.setProperty('--index',i);
  }
 }
 head.append(underlay);
 grid.append(unitPlane,plane);
 renderFrames();positionGrid();
}
const index=e=>e.target.dataset.k===undefined?-1:Number(e.target.dataset.k);
function rect(){
 const a=anchor%N,b=end%N,c=Math.floor(anchor/N),d=Math.floor(end/N);
 return [Math.min(a,b),Math.min(c,d),Math.max(a,b),Math.max(c,d)];
}
function mark(k,extend=false){
 if(k<0||k>=count)return;
 replace=true;
 if(!extend||anchor<0)anchor=k;
 end=k;
 grid.querySelectorAll('.marked').forEach(c=>c.classList.remove('marked'));
 const [x,y,u,v]=rect();
 for(let i=y;i<=v;i++)for(let j=x;j<=u;j++)if(available(i*N+j))cells[i*N+j].classList.add('marked');
 out.value=label(y*N+x)+(anchor===end?'':' – '+label(v*N+u));
}
function update(pairs){
 pairs=pairs.filter(([k])=>available(k));
 if(!pairs.length)return;
 if(present)present.scroll=[scroller.scrollLeft,scroller.scrollTop];
 changes={...changes};
 for(const [k,v] of pairs)changes[key(k)]=v;
 for(const [k] of pairs){draw(k);if(k%N>=main&&k%N<main+width)draw(k-main)}
 renderFrames();
 save();
}
select.onchange=()=>{level=Number(select.value);build();save()};
rows.onchange=()=>{start=Number(rows.value);build();save()};
cols.onchange=()=>{offset=Number(cols.value);positionGrid();save()};
grid.onpointerover=e=>{const k=index(e);show(k);if(drag&&k>=0&&k!==end)mark(k,true)};
grid.onpointerleave=clearHot;
grid.onpointerdown=e=>{
 const k=index(e);if(k<0||e.button!==0||!e.isPrimary)return;
 if(e.detail>1){replace=false;return}
 e.preventDefault();drag=true;cells[k].focus({preventScroll:true});mark(k,e.shiftKey);show(k);
};
window.addEventListener('pointerup',()=>drag=false);
window.addEventListener('pointercancel',()=>drag=false);
grid.addEventListener('focusin',e=>{const k=index(e);if(k>=0&&!drag){mark(k);show(k)}});
grid.addEventListener('focusout',clearHot);
grid.onbeforeinput=e=>{
 const k=index(e);
 if(k<0||e.inputType!=='insertText'||!replace)return;
 const range=document.createRange();range.selectNodeContents(cells[k]);
 const sel=window.getSelection();sel.removeAllRanges();sel.addRange(range);
};
grid.oninput=e=>{const k=index(e);if(k>=0){replace=false;update([[k,cells[k].textContent]]);show(k)}};
function readRange(erase){
 const [x,y,u,v]=rect(),rows=[],pairs=[];
 for(let i=y;i<=v;i++){
 const row=[];
 for(let j=x;j<=u;j++){const k=i*N+j;row.push(available(k)?value(k):'');if(available(k))pairs.push([k,''])}
 rows.push(row.join(tab));
 }
 if(erase){clearHot();update(pairs)}
 return rows.join(lf);
}
for(const type of ['copy','cut'])grid.addEventListener(type,e=>{
 if(anchor<0||!e.clipboardData)return;
 e.preventDefault();e.clipboardData.setData('text/plain',readRange(type==='cut'));
});
grid.onpaste=e=>{
 if(anchor<0||!e.clipboardData)return;
 e.preventDefault();
 const [x,y]=rect(),pairs=[],txt=e.clipboardData.getData('text/plain').replaceAll(String.fromCharCode(13),'');
 const rows=txt.split(lf);if(rows.length>1&&rows.at(-1)==='')rows.pop();
 rows.forEach((row,i)=>row.split(tab).forEach((v,j)=>{if(x+j<N&&(y+i)*N<count)pairs.push([(y+i)*N+x+j,v])}));
 update(pairs);show(anchor);
};
grid.onkeydown=e=>{
 const k=index(e);if(k<0)return;
 if(e.ctrlKey||e.metaKey||e.altKey)return;
 if(e.key==='Delete'||e.key==='Backspace'){if(!replace&&anchor===end)return;e.preventDefault();readRange(true);return}
 const step={ArrowLeft:-1,ArrowRight:1,ArrowDown:N,ArrowUp:-N,Enter:e.shiftKey?-N:N}[e.key];
 if(step!==undefined){
 e.preventDefault();let to=end+step;
 if(Math.abs(step)===1){
  while(!available(to)&&Math.floor(to/N)===Math.floor(end/N))to+=step;
  if(Math.floor(to/N)!==Math.floor(end/N))return;
 }else{
  while(to>=0&&to<count&&cells[to]&&!available(to))to+=step;
 }
 if(!available(to))return;
 if(e.shiftKey&&e.key!=='Enter')mark(to,true);else cells[to].focus();
 }
};
function previewPan(g,dx,dy){
 if(g.scroll){
  g.scroll.scrollLeft=g.left-dx;g.scroll.scrollTop=g.top-dy;
 }else{
  // В движении сдвигаем готовый кадр, полную сцену пересчитываем после отпускания.
  g.dx=dx;g.dy=dy;
  g.surface.style.transform='translate3d('+dx+'px,'+dy+'px,0)';
  if(g.surface===volume){
   hideZone();
   for(const el of [faceMarker,planeBar,cutGuide,gapGuide])el.style.transform=g.surface.style.transform;
  }
 }
}
// Захват указателя позволяет продолжать движение за границами кнопки.
const zenButton=host.querySelector('#sq-zen'),screenNotice=host.querySelector('#sq-screen-notice');
const fullScreen=()=>document.fullscreenElement||document.webkitFullscreenElement;
let noticeTimer=0,windowZen=false;
function syncZen(){
 const on=host.hasAttribute('data-zen'),full=!!fullScreen();
 zenButton.setAttribute('aria-pressed',String(full||windowZen));
 const action=on?'Вернуться в обычное окно с кнопками':full||windowZen?'Скрыть панели':'На весь экран с кнопками';
 zenButton.setAttribute('aria-label','Дзен · '+action+'. Работает и нажатием колёсика');
 zenButton.querySelector('path').setAttribute('d',full?'M4 9h5V4m6 0v5h5m0 6h-5v5m-6 0v-5H4':'M5 10V5h5m4 0h5v5m0 4v5h-5m-4 0H5v-5');
 screenNotice.hidden=true;
}
function toggleZen(){
 if(host.toggleAttribute('data-zen'))selectPlane(null);
 syncZen();scheduleSpace();scheduleZoom();
}
function screenUnavailable(){
 windowZen=!fullScreen();syncZen();
 clearTimeout(noticeTimer);
 screenNotice.textContent=windowZen?'Полный экран недоступен. Ещё одно нажатие скроет панели в окне.':'Браузер не разрешил выйти из полного экрана';
 screenNotice.hidden=false;
 noticeTimer=setTimeout(()=>screenNotice.hidden=true,2800);
}
async function toggleScreen(){
 const root=document.documentElement,exit=!!fullScreen();
 const action=exit?document.exitFullscreen||document.webkitExitFullscreen:
  root.requestFullscreen||root.webkitRequestFullscreen;
 if(!action){screenUnavailable();return}
 try{await action.call(exit?document:root)}catch{screenUnavailable()}
}
function screenChanged(){
 windowZen=false;
 host.removeAttribute('data-zen');
 syncZen();scheduleSpace();scheduleZoom();
}
for(const type of ['fullscreenchange','webkitfullscreenchange'])document.addEventListener(type,screenChanged);
for(const type of ['fullscreenerror','webkitfullscreenerror'])document.addEventListener(type,screenUnavailable);
syncZen();
// Один цикл для кнопки и колёсика. Выход из полного экрана вернёт панели.
function zenPress(){
 if(!fullScreen()&&!windowZen){toggleScreen();return}
 if(!host.hasAttribute('data-zen')){toggleZen();return}
 if(fullScreen())toggleScreen();
 else screenChanged();
}
zenButton.onclick=zenPress;
host.addEventListener('mousedown',e=>{
 if(e.button!==1||e.target.closest('a,dialog,input,textarea')||!result.hidden||!overview.hidden)return;
 e.preventDefault();zenPress();
});
window.addEventListener('keydown',e=>{
 if(e.key!=='Escape'||host.querySelector('#sq-catalog').open)return;
 if(windowZen&&!fullScreen()){
  e.preventDefault();e.stopImmediatePropagation();screenChanged();
 }
},true);
const panButton=host.querySelector('#sq-pan');
let panDrag=null,panMoved=false,panTimer=0;
function cancelPanClick(){
 clearTimeout(panTimer);panTimer=0;
}
panButton.addEventListener('dockpan',cancelPanClick);
panButton.onpointerdown=e=>{
 if(e.button!==0||!e.isPrimary||panDrag||orbit||grab||cutDrag||gapDrag)return;
 panMoved=false;
 const touch=e.pointerType==='touch';
 if(!touch&&(!classic||e.shiftKey))return;
 const scroll=mode==='grid'&&!zoom?scroller:null;
 panDrag={id:e.pointerId,x:e.clientX,y:e.clientY,threshold:touch?7:3,scroll,left:scroll?.scrollLeft,top:scroll?.scrollTop,
  surface:mode==='grid'?canvas:volume};
 panButton.setPointerCapture(e.pointerId);
};
panButton.onpointermove=e=>{
 const g=panDrag;
 if(!g||g.id!==e.pointerId)return;
 const dx=e.clientX-g.x,dy=e.clientY-g.y;
 if(!panMoved&&Math.hypot(dx,dy)<g.threshold)return;
 if(!panMoved)cancelPanClick();
 panMoved=true;
 previewPan(g,dx,dy);
};
function endPanButton(commit){
 const g=panDrag;
 panDrag=null;
 if(g&&panMoved)finishPan(g,commit);
}
panButton.onpointerup=e=>{
 if(panDrag?.id!==e.pointerId)return;
 panButton.onpointermove(e);
 endPanButton(true);
};
panButton.onpointercancel=panButton.onlostpointercapture=e=>{
 if(panDrag?.id===e.pointerId)endPanButton(false);
};
window.addEventListener('blur',()=>{cancelPanClick();endPanButton(false)});
panButton.onkeydown=e=>{
 if(e.key==='Home'&&!e.altKey){e.preventDefault();cancelPanClick();resetFieldPosition()}
};
panButton.onclick=e=>{
 if(!e.detail&&!e.pointerType){cancelPanClick();host.dispatchEvent(new Event('cyclepan'));return}
 if(panMoved)return;
 if(panTimer){
  cancelPanClick();
  host.dispatchEvent(new Event('cyclerail'));
 }else panTimer=setTimeout(()=>{panTimer=0;host.dispatchEvent(new Event('cyclepan'))},350);
};
function resetFieldPosition(){
 if(mode!=='grid'){centerField(pan3);scheduleSpace();save();return}
 centerField(pan2);
 if(zoom){
  const {h,u}=bounds(zoom);
  zx=mid;zy=Math.max(0,tableHeight()/2-h/(2*u));
  scheduleZoom();
 }else{
  offset=-1;cols.value='-1';scroller.scrollTop=0;
  host.dispatchEvent(new Event('positionsync'));positionGrid();
 }
 save();
}
// Одиночный Ctrl заменяет щелчок. До отпускания оставляем свободными все сочетания.
let pointer=null,ctrlGesture=null;
function underPointer(){
 if(!pointer)return null;
 const el=document.elementFromPoint(pointer.clientX,pointer.clientY);
 if(!el||!host.contains(el))return null;
 return el.closest('button,[role="gridcell"],.sq-row-count,input,canvas')||el;
}
function activateAt(el,pt){
 if(el.matches('button')){
  if(el.disabled)return;
  el.focus({preventScroll:true});el.click();return;
 }
 if(el===volume){
  const hit=faceAt(pt),axis=pickAxis(pt,!!hit);
  if(axis)alignAxis(axis);else chooseFace(hit);
  return;
 }
 if(el.matches('canvas')&&stage.contains(el)){
  el.dispatchEvent(new MouseEvent('click',{...pt,bubbles:true,view:window}));return;
 }
 if(rowTrack.contains(el)&&!el.closest('button')){
  const b=rowInput.getBoundingClientRect();
  if(pt.clientX>=b.left&&pt.clientX<=b.right)cycleRowCount();
  else{
   rowSlider.focus({preventScroll:true});rowCursor=rowAnchor=rowsAt(pt.clientX,pt.clientY);
   commitRows(toggledRow(rowCursor));
  }
  return;
 }
 if(el.matches('input')){
  el.focus({preventScroll:true});
  if(el.type==='range'){
   const box=el.getBoundingClientRect(),thumb=16;
   const f=Math.max(0,Math.min(1,(pt.clientX-box.left-thumb/2)/Math.max(1,box.width-thumb)));
   el.valueAsNumber=Number(el.min)+f*(Number(el.max)-Number(el.min));
   for(const name of ['input','change'])el.dispatchEvent(new Event(name,{bubbles:true}));
  }
  return;
 }
 if(grid.contains(el)&&el.hasAttribute('data-k')){
  const k=Number(el.dataset.k);
  if(available(k)){el.focus({preventScroll:true});mark(k);show(k)}
 }
}
function endCtrl(commit=false){
 const g=ctrlGesture;
 if(!g)return;
 ctrlGesture=null;
 host.removeAttribute('data-ctrl-pan');
 if(!g.moved){
  if(commit&&underPointer()===g.el)activateAt(g.el,g.pt);
  return;
 }
 finishPan(g,commit);
}
function finishPan(g,commit){
 if(g.scroll){
  if(!commit)g.scroll.scrollTo(g.left,g.top);
 }else if(g.surface){
  g.surface.style.removeProperty('transform');
  if(g.surface===volume)for(const el of [faceMarker,planeBar,cutGuide,gapGuide])el.style.removeProperty('transform');
  if(commit){
   const offset=g.surface===volume?pan3:pan2;
   offset.x+=g.dx;offset.y+=g.dy;
   if(g.surface===volume){
    zoneX+=g.dx;zoneY+=g.dy;zoneDirty=true;
   }
   if(g.surface===volume&&spin?.anchor){
    spin.anchor[0]+=g.dx;spin.anchor[1]+=g.dy;
   }
   if(g.surface===canvas&&g.whole&&!hideLeft)pan2.left+=g.dx;
   if(g.surface===volume){
    if(!shiftCubeImage(g.dx,g.dy))scheduleSpace();
   }else scheduleZoom();
   save();
  }
 }
}
function cancelCtrl(){endCtrl(false)}
function rememberPointer(e){
 if(e.pointerType==='mouse'||e.pointerType==='pen')
  pointer={clientX:e.clientX,clientY:e.clientY};
}
window.addEventListener('pointerover',rememberPointer,true);
window.addEventListener('pointermove',e=>{
 rememberPointer(e);
 const g=ctrlGesture;
 if(!g)return;
 if(!e.ctrlKey||e.buttons){cancelCtrl();return}
 const dx=e.clientX-g.pt.clientX,dy=e.clientY-g.pt.clientY;
 if(!g.moved&&Math.hypot(dx,dy)<5)return;
 if(!g.surface&&!g.scroll){cancelCtrl();return}
 g.moved=true;
 host.setAttribute('data-ctrl-pan','');
 previewPan(g,dx,dy);
},true);
window.addEventListener('keydown',e=>{
 if(e.key!=='Control'||e.altKey||e.metaKey||e.shiftKey||e.isComposing){cancelCtrl();return}
 if(e.repeat)return;
 if(ctrlGesture){cancelCtrl();return}
 if(!pointer||drag||grab||orbit||rowDrag||numberDrag||panDrag||cutDrag||gapDrag||host.querySelector('#sq-catalog').open)return;
 const el=underPointer();
 if(!el)return;
 const scroll=el.closest('.table-responsive,#sq-result,#sq-overview');
 const surface=el===volume||el===canvas?el:null;
 ctrlGesture={el,pt:pointer,scroll,surface,left:scroll?.scrollLeft,top:scroll?.scrollTop,moved:false};
},true);
window.addEventListener('keyup',e=>{
 if(e.key==='Control')endCtrl(!e.ctrlKey&&!e.shiftKey&&!e.altKey&&!e.metaKey);
},true);
for(const type of ['wheel','pointerdown','pointercancel','contextmenu'])
 window.addEventListener(type,cancelCtrl,{capture:true,passive:true});
window.addEventListener('blur',()=>{pointer=null;cancelCtrl()});
document.addEventListener('visibilitychange',()=>{if(document.hidden){pointer=null;cancelCtrl()}});
document.documentElement.addEventListener('pointerleave',()=>{pointer=null;cancelCtrl()});
function restore(state,useQuery=true){
 const n=state?.modelContent?.level,data=state?.privateContent?.changes;
 level=Number.isInteger(n)&&n>=0&&n<=5?n:0;
 const m={...state?.modelContent};
 const requested=useQuery?new URLSearchParams(location.search).get('view'):null;
 if(requested==='single')Object.assign(m,{mode:'space',shape:'single',magnify:1,fold:false,overview:false});
 if(crossShape(requested)||requested==='layers'){
  Object.assign(m,{mode:'top',shape:requested,magnify:1,fold:false,overview:false});
 }
 if(requested==='diamond')Object.assign(m,{mode:'diamond',shape:abcShape(m.shape)||crossShape(m.shape)?m.shape:'single',showAxes:true,magnify:1,fold:false,overview:false});
 const direction=Object.hasOwn(quickViews,requested)?quickViews[requested]:requested?.replaceAll(' ','+');
 if(exactViews.has(direction))Object.assign(m,{mode:'space',shape:abcShape(m.shape)||crossShape(m.shape)?m.shape:'single',direction,magnify:1,fold:false,overview:false});
 // Восстанавливаем геометрию до расчёта добавленных пирамид и среза.
 shape=abcShape(m.shape)||crossShape(m.shape)||['single','layers'].includes(m.shape)?m.shape:classic?'cross':'single';
 shells?.restore({radius:m.shellRadius,even:m.shellEven,menger:m.shellMenger,fineScale:m.shellFineScale,outline:m.shellOutline,holes:m.shellHoles,contacts:m.shellContacts,includeOuter:m.shellOuter,mask:m.shellMask,hidden:m.shellHidden,slice:m.shellSlice,
  axis:m.shellAxis,offset:m.shellOffset,corners:m.shellCorners,common:m.shellCommon,cut:m.shellCut,fineOffset:m.shellFineOffset});
 abcCache=null;
 fiveOpen=typeof m.fiveOpen==='boolean'?m.fiveOpen:undefined;
 fiveRow=Number.isInteger(m.fiveRow)&&m.fiveRow>=1&&m.fiveRow<=5?m.fiveRow:0;
 leftState(m.hideLeft===true);
 dimensions(Number.isInteger(m.rowLimit)&&m.rowLimit>=1&&m.rowLimit<=512?m.rowLimit:256,m.visibleRows);
 pendingSnap=null;exactView=null;restoreGallery(state?.gallery);
 restoreFaceFills(m);restoreTools(m);
 for(let i=0;i<3;i++)figureShift[i]=Number.isFinite(m.figureShift?.[i])&&Math.abs(m.figureShift[i])<=1e6?m.figureShift[i]:0;
 for(const [dest,source] of [[pan2,m.pan2],[pan3,m.pan3]]){
  dest.x=Number.isFinite(source?.x)?source.x:0;
  dest.y=Number.isFinite(source?.y)?source.y:0;
 }
 picked=[0,1].map(i=>Number.isInteger(m.picked?.[i])?m.picked[i]:1);
 if(requested)centerField(pan3);
 mode=validMode(m?.mode);
 lastSpatial=mode==='grid'?validMode(m.lastSpatial):mode;
 if(lastSpatial==='grid')lastSpatial='space';
 viewLocked=!requested&&(m.viewLocked===true||(!('viewLocked' in m)&&!!state.locked));
 fixedScale=viewLocked&&Number.isFinite(m.fixedScale)&&m.fixedScale>0?m.fixedScale:0;
 viewScale=!requested&&Number.isFinite(m.viewScale)&&m.viewScale>0?m.viewScale:0;
 lastFitScale=0;
 const readTurn=t=>Number.isFinite(t)&&t>=0&&t<4?(Math.round(t*90)%360)/90:0;
 diamondTurn=readTurn(m.diamondTurn);
 diamondBelow=m.diamondBelow===true;
 viewTurn=readTurn(m.viewTurn);
 showAxes=m.showAxes!==false;
 tallRows=abcShape(shape)&&Number.isInteger(m.tallRows)&&m.tallRows>64&&m.tallRows<=512?m.tallRows:0;
 tallFilter=tallRows&&Array.isArray(m.tallFilter)?m.tallFilter.filter(r=>Number.isInteger(r)&&r>0&&r<=tallRows):null;
 faceMask=attach&&Number.isInteger(m.faceMask)&&m.faceMask>=0&&m.faceMask<=63?m.faceMask:null;
 faceOutline=m.faceOutline!==false;
 numberPath?.restore(m);
 pyramidSearch?.restoreBoards(m);
 abcMask=Number.isInteger(m.abcMask)&&m.abcMask>=0&&m.abcMask<=63?m.abcMask:63;
 yaw=Number.isFinite(m?.yaw)?m.yaw:-.73;
 pitch=Number.isFinite(m?.pitch)?m.pitch:.47;
 roll=Number.isFinite(m?.roll)?m.roll:0;
 spinBasis=lastSpatial==='space'&&Array.isArray(m.spinBasis)&&m.spinBasis.length===9&&m.spinBasis.every(v=>Number.isFinite(v)&&Math.abs(v)<=2)
  ?[0,3,6].map(i=>m.spinBasis.slice(i,i+3)):null;
 selectPlane(planeButtons.find(p=>(p.axis+1)*p.sign===m.spinPlane)??null);
 if(lastSpatial==='space'&&exactViews.has(m.direction))setDirection(exactViews.get(m.direction));
 else if(lastSpatial==='space'&&Array.isArray(m.snapLine)&&m.snapLine.length===3&&m.snapLine.some(Boolean)&&
  m.snapLine.every(n=>Number.isFinite(n)&&Math.abs(n)<=1e6))snapDirection(...m.snapLine);
 magnify=Number.isFinite(m.magnify)&&m.magnify>0?m.magnify:1;
 setGap(m?.depth??64);
 zoom=Number.isFinite(m.zoom)&&m.zoom>=1&&m.zoom<=maxTableZoom?m.zoom:0;
 for(let i=0;i<3;i++)originSteps[i]=validOriginStep(m.originSteps?.[i]);
 setOriginLock(m.originLocked!==false);syncOrigin();
 pan2.left=Number.isFinite(m.pan2?.left)?m.pan2.left:0;
 zx=Number.isFinite(m?.zx)?m.zx:mid;zy=Number.isFinite(m?.zy)?m.zy:0;
 zoomUI();
 stepMode=readMode(m?.stepMode);stepX=readStep(m?.stepX);stepY=readStep(m?.stepY);
 showSteps();
 frameMasks=readMasks(m);
 target=sizes.includes(m?.target)?m.target:sizes[frameMasks.findLastIndex(Boolean)]||8;
 rule.value=validRule(m?.rule);result.hidden=m?.fold!==true;
 setOverview(m?.overview===true);
 start=m?.start>=0&&m.start<=lastPage()&&m.start%32===0?Number(m.start):0;
 offset=m?.centered&&m.offset>=0&&m.offset<units&&m.offset%64===0?Number(m.offset):-1;
 fillEnabled[1]=state?.modelContent?.left!==false;
 fillEnabled[2]=state?.modelContent?.right!==false;
 setLayers(m?.layerMask);
 changes=data&&typeof data==='object'?data:{};
 build();
}
host.addEventListener('typechange',()=>{scheduleZoom();scheduleSpace();paintLevel()});
// При первом открытии показываем всю пирамиду, оставляя место для панели уровней.
const initialZoom=[3,2].find(u=>host.clientWidth>=36+521*u && host.clientHeight>=2*144+257*u)??1;
const initialState=kvCatalog.start?.build??savedState()??{
 modelContent:classic?kvCatalog.classicStart:{
  level:0,zoom:initialZoom,right:false,faceBits:true,frameMasks:[3,0,0,0,0,0,0,0,0],target:1,rule:'parity'
 }
};
restore(initialState,!kvCatalog.start);
// Единица засчитывается в точке назначения до гашения совпадений.
// Исходные маски, выбор рядов, правило рамки и ход берём у таблицы.
function levelSource(){
 const count=sourceCounts(),cycle=frameRange;
 const levels=[];
 for(const [i,size] of sizes.entries()){
  const mask=visibleMask(i);
  if(!(mask&~tableHidden[i]))continue;
  const boxes=[[],[]],span=size/2;
  for(const {x,y,phase} of squares(size,mask,0,rowLimit)){
   if(!toBit(count(x,y,size),size))continue;
   boxes[phase-1].push(x,y+size-span);
  }
  const boards=[1,2].map(phase=>({
   color:bitColor(size,phase,1,kvPalette.original(size,phase).one),
   points:Float32Array.from(boxes[phase-1]),
   path:Array.from({length:cycle},(_,k)=>quarters[boardCorner(phase,k)])
  }));
  levels.push({size,boards,hidden:tableHidden[i]});
 }
 return {levels,rows:rowLimit,cycle,start:frameStep%cycle,lap:1+Math.floor(frameStep/cycle),visible:rowFilter?visibleBandRow:null,
  walk:walkButtons.find(b=>b.dataset.walk===walk)?.textContent.trim()||walk};
}
if(streamDialog){
 const openStream=kvStream(streamDialog);
 document.getElementById('stream-open').onclick=()=>{
  pauseSpin();
  if(strobeTimer){stopStrobe();syncStrobe()}
  // Поток проходит все девять ступеней, даже если часть выключена в таблице.
  const levels=sizes.map(size=>{
   const mask=(layerMask||3)&phasesFor(size);
   const boards=[null,...[1,2].map(phase=>({
    color:bitColor(size,phase,1,kvPalette.original(size,phase).one),
    corner:quarters[framePosition(size,phase)]
   }))];
   return {size,boards,mask,boxes:squares(size,mask,0,rowLimit)};
  });
  openStream(rowLimit,levels,toBit);
 };
 streamDialog.addEventListener('close',()=>{
  const url=new URL(location.href);
  if(url.searchParams.has('stream')){url.searchParams.delete('stream');history.replaceState(history.state,'',url)}
  scheduleSpace();scheduleZoom();
 });
 const streamStart=new URLSearchParams(location.search).get('stream');
 if(streamStart==='1'||streamStart==='side'){
  document.getElementById('stream-open').click();
  if(streamStart==='side')streamDialog.querySelector('[data-view="side"]').click();
 }
}
if(levelsDialog){
 const open=()=>{
  if(levelsDialog.open)return;
  pauseSpin();
  kvLevels(levelsDialog,levelSource());
 };
 document.getElementById('levels-open').onclick=open;
 levelsDialog.addEventListener('close',()=>{scheduleSpace();scheduleZoom()});
 if(kvCatalog.levels9)open();
}

// Верхняя клетка (N−1, 1) привязана центром к якорю Маятника.
// Удвоенные координаты углов целые, в том числе для рамки 1×1.
function dockingSource(){
 const levels=sizes.filter((size,i)=>visibleMask(i)&~tableHidden[i]);
 const count=sourceCounts();
 function cubes(step){
  const saved=[shape,allFrames,solidBits,frameStep];
  try{
   shape='single';allFrames=solidBits=true;frameStep=step;
   let front=levels.reduce((sum,s)=>sum+s/4,0);
   return levels.map(size=>{
    const i=sizes.indexOf(size),mask=visibleMask(i),span=bitSpan(size),positions=[];
    writeTableBits(size,squares(size,mask,0,rowLimit),count,tableHidden[i],(x,y,phase,bit)=>{
     if(!bit||y>=rowLimit+1)return;
     const first=Math.floor(y);
     if(rowFilter&&!visibleBandRow(first,Math.ceil(y+span)-1))return;
     positions.push(2*x-2*rowLimit+1,2*y-3,phase);
     if(first<rowLimit)positions.push(2*x-2*rowLimit+1,2*(2*rowLimit+1-y-span)-3,phase);
    });
    const z=front;front-=span;
    const colors=[null,...[1,2].map(p=>bitColor(size,p,1,kvPalette.original(size,p).one))];
    return {size,colors,z,positions:Int16Array.from(positions)};
   });
  }finally{[shape,allFrames,solidBits,frameStep]=saved}
 }
 return {rows:rowLimit,levels,cycle:frameRange,cubes,step:frameStep,
  walk:walkButtons.find(b=>b.dataset.walk===walk)?.textContent.trim()||walk};
}
if(dockDialog){
 const open=()=>{
  if(dockDialog.open)return;
  pauseSpin();kvDock(dockDialog,dockingSource());
 };
 document.getElementById('dock-open').onclick=open;
 document.getElementById('levels-dock').addEventListener('click',open);
 dockDialog.addEventListener('close',()=>{scheduleSpace();scheduleZoom()});
 if(kvCatalog.dock)open();
}

if(kvCatalog.premiere){
 // В показе одна шахматка и только единицы. На каждом уровне все биты
 // получают одну и ту же четверть. Сдвиг сохраняет результат XOR.
 const layers=volumeFromTable(true).layers;
 const renderer=createSolidRenderer(true);
 kvPremiere({
  layers,sizes,rows:rowLimit,quarters,hardware:!!renderer,corner:step=>boardCorner(1,step),
  color:size=>kvPalette.get(size,1).one,
  render:(c,axes,x,y,scale,ratio,poses)=>renderer?.(c,[],axes,x,y,scale,ratio,[], '#000000',false,true,layers,poses)
 });
}else if(kvCatalog.rhombSpace&&!kvCatalog.dock&&!kvCatalog.levels9&&!kvCatalog.resume)framePlay.click();
if(location.hash==='#text8'||location.hash==='#alternate8')showText(true);
if(kvCatalog.resume?.partsOpen)openParts(true);
// Независимый снимок исходного креста. Положение частей, достройки и срез
// основного поля в сравнение не входят. Новые слои имеют собственные кэши.
function comparisonCubes(edition,frame,levelSize,last){
 const savedAll=allFrames,savedStep=frameStep;
 comparisonEdition=edition;
 try{
  allFrames=frame>=0;frameStep=allFrames?frame:0;
  const masks=frameMasks.map((m,i)=>!levelSize||sizes[i]===levelSize?m:0);
  const raw=tableCross()?wallsFromTable(tableLayers(masks,layerMask,last)):
   makeLayers(frameLayout(),sourceCounts(),rule.value,masks,layerMask,last);
  const placed=[],geometry=[];
  for(let source of raw){
   if(!tableCross()&&unitQuarters()&&source.size===1)source=unitBlockLayer(source);
   // Отдельно от видимых кубиков записываем положение стенок и центра
   // единицы. Нули следа могут оставаться в других четвертях.
   const {size,unitBlock}=source;
   const both=framePosition(size,1)!==framePosition(size,2);
   const split=!tableCross()&&!unitBlock&&both;
   for(const phase of both?[1,2]:[0]){
    if(phase&&!source.dots.some(d=>d.phase===phase))continue;
    const q=quarters[framePosition(size,phase||1)];
    const moving=!tableCross()&&!unitBlock&&movingLevel(size);
    const x=crossColumn(source)+(moving?frameShift(size,false,q)[0]:0);
    const up=(unitBlock ? 1/4 : bitSpan(size)/2)-q.y*size/2;
    geometry.push({size,phase,edge:cubeEdge(size),x,z:-x,up});
   }
   for(const phase of split?[1,2]:[0])placed.push(placedLayer(source,0,phase,true));
  }
  const cells=[];
  for(const layer of xorFrames(placed,new WeakMap())){
   const size=layer.size,compareEdge=cubeEdge(size);
   // Обратное преобразование crossCells и crossX. На старте II и
   // 0.103 прибавка N/4 у неподвижных старших рамок есть только в 3D.
   const offset=!tableCross()&&size>1&&!movingLevel(size)?size/4:0;
   const column=crossColumn(layer);
   for(const d of displayLayer(layer,true).cubes){
    if(d.bit===null||!shownPoint(d)||d.band.last>last)continue;
    const axis=column+(!tableCross()&&!layer.unitBlock&&movingLevel(size)?
     frameShift(size,false,quarters[framePosition(size,d.phase)])[0]:0);
    const tableX=(d.x===axis?-d.z:d.x)-offset;
    cells.push({size,compareEdge,x:d.x,y:d.y,z:d.z,bit:d.bit,phase:d.phase,tableX});
   }
  }
  return {cells,geometry};
 }finally{
  comparisonEdition=null;allFrames=savedAll;frameStep=savedStep;
 }
}
if(comparison)kvCatalog.mountComparison(comparison,{
 open(){
  pauseSpin();clearFiveHover();
  return {rowLimit,frame:allFrames?frameStep:-1,rule:rule.selectedOptions[0].textContent,faceBits,
   levels:sizes.filter((s,i)=>visibleMask(i)&~tableHidden[i]),filtered:!!rowFilter};
 },
 close:scheduleSpace,read:comparisonCubes,
 pyramidFrames(edition,size,last,draw){
  const i=sizes.indexOf(size),mask=visibleMask(i)&~tableHidden[i];
  comparisonEdition=edition;
  try{
   for(const box of squares(size,mask,0,last,edition!=='I')){
    if(box.band.last<=last&&shownPoint(box))draw(box.x-mid,box.y-halfHeight,box.phase);
   }
  }finally{comparisonEdition=null}
 },
 palette:(size,phase)=>kvPalette.get(size,phase)??kvPalette.original(size,phase),
 font:px=>kvFonts.canvas(px,650),
 color:(size,phase)=>bitColor(size,phase,1,kvPalette.original(size,phase).one),
 render(c,items,axes,ox,oy,scale,ratio,bg,draw){
  if(!items.length)return;
  if(solidRenderer===undefined)solidRenderer=createSolidRenderer();
  if(!solidRenderer?.(c,items,axes,ox,oy,scale,ratio,[],bg,false))
   paintDepth(c,items,axes,ox,oy,scale,ratio,draw);
 }
});
kvCatalog.build=currentBuild;
let lastWidth=scroller.clientWidth;
if(kvCatalog.start&&mode==='grid'&&!zoom){
 const point=initialState.modelContent.scroll;
 if(Array.isArray(point))requestAnimationFrame(()=>scroller.scrollTo(...point.slice(0,2)));
}
new ResizeObserver(()=>{if(lastWidth!==scroller.clientWidth){lastWidth=scroller.clientWidth;positionGrid()}}).observe(scroller);
})();
