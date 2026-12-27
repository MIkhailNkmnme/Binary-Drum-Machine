(()=>{
'use strict';
const $=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
const qs=new URLSearchParams(location.search);
const bridge=qs.get('from')==='romb' && window.frameElement?.rhombView;
const inline=!!bridge?.inline;
const standalone=document.documentElement.hasAttribute('data-standalone');
const extended=bridge||standalone;
let live=bridge;
if(qs.get('from')==='romb'&&!live){
 $('calculating').hidden=false;
 $('calculating').textContent='Связь с полем потеряна. Откройте 3D из группы «Вид» Ромба‑2 на сайте.';
 return;
}
const canvas=$('canvas');
let first=live?live.first:1;
let source=live?"current":qs.get('mode')==='sierpinski'?'rows':['rows','swing'].includes(qs.get('source'))?qs.get('source'):'original';
let model=live||makePendulum(source),last=live?live.last:source==='rows'?64:812;
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const forms={field:live?live.name:'Исходное поле',fold:'Углы и XOR',bi:'Бирамида',tips:'Общая вершина',tetra:'Тетраэдр',sierpinski:'Серпинский'};
const storageKey=(src=source)=>inline?'zerk.romb2.3d.field.v1':standalone?'zerk.3d.main.'+src:bridge?'zerk.romb2.3d.v1'+(src==='current'?'':'.'+src):src==='original'?'zerk.3d.812.v1':'zerk.3d.812.'+src;
function preferences(src){
 try{return JSON.parse(localStorage.getItem(storageKey(src)))||{}}catch{return {}}
}
const saved=preferences(source);
const prefs=live?saved:{...saved,...Object.fromEntries(qs)},num=(v,d,a,b)=>Number.isFinite(+v)?clamp(+v,a,b):d;
let mode=live?(live.fold?'fold':'field'):Object.hasOwn(forms,prefs.mode)?prefs.mode:'fold',
  layer=!live && ['centres','xor'].includes(prefs.layer)?prefs.layer:'all',
  zero=prefs.zero!=='0',loop=extended?standalone&&prefs.loop==='1':prefs.loop!=='0',playing=false,spin=false,zoom=1,yaw,tilt,
  lift=num(prefs.lift,100,0,Number.MAX_SAFE_INTEGER),target=live?live.at:Math.round(num(prefs.frame,last,first,standalone&&source!=='rows'?MayatnikEdgeFlow.MAX_FRAME:last)),scene=null;
const pattern=()=>mode==='sierpinski';
let growth=null,priorZero,flatCubes=prefs.flatCubes==='1';
const growingFaces=()=>pattern()&&!!growth;
if(inline){
 mode=Object.hasOwn(forms,prefs.mode)&&prefs.mode!=='fold'?prefs.mode:'sierpinski';
 layer=['centres','xor'].includes(prefs.layer)?prefs.layer:'all';
 zero=prefs.zero==='1';
}else if(pattern()&&source!=='rows')mode='field';
if(!live&&source!=='original'){
 if(!qs.has('frame'))target=pattern()?64:1;
 if(prefs.zero===undefined)zero=false;
 if(!qs.has('layer'))layer=source==='rows'?'centres':'all';
}
let faceBackground=prefs.faceBg!=='0';
let placement=prefs.placement==='vertices'?'vertices':'faces';
let panX=0,panY=0,transparency=num(prefs.transparency??preferences('rows').transparency,inline?40:35,0,100);
let cubeTransparency=num(prefs.cubeTransparency,0,0,100);
let zeroTransparency=num(prefs.zeroTransparency,cubeTransparency,0,100);
let lastZeroTransparency=zeroTransparency===100?num(prefs.lastZeroTransparency,0,0,99):zeroTransparency;
let showDigits=prefs.rayDigits==='1',showLines=prefs.rayLines==='1';
let vertexViews=prefs.vertexViews==='1';
let rayIndex=0,onlyRay=null,rayCache=null,extraRay=null,inspectRays=false;
let spinAngle=0,spinElevation=0;
const maxParts=Number($('parts').max);
let parts=Math.round(num(prefs.parts,4,1,maxParts)),checker=prefs.checker==='1'&&parts>1;
let whole=prefs.wholeChecker==='1';
let positions=['even','odd'].includes(prefs.positions)?prefs.positions:'all';
const divisions=()=>checker?parts:1;
let selectedView=null;
const faceButtons=all('#look button:not(#growth)');
const directions=[
 ['up','↑ Вверх','Все столбики вверх'],
 ['center','↕ По центру','Поровну вверх и вниз от плоскости поля'],
 ['split','1 ↑　0 ↓','Единицы вверх, нули вниз']
];
let direction=Math.max(0,directions.findIndex(d=>d[0]===prefs.direction));
function range(bit,height){
 if(!height)return [0,0];
 if(direction===1)return [-height/2,height/2];
 return direction===2 && !bit ? [-height,0] : [0,height];
}
const foldText=$('fold-help').textContent;
const maximum=()=>extended&&source!=='rows'?Math.max(last,MayatnikEdgeFlow.MAX_FRAME):last;
function timeline(){
 $('at').min=$('frame').min=first;
 $('at').max=last;$('frame').max=maximum();
 $('frame').nextElementSibling.textContent='/ '+last+(maximum()>last?' +':'');
 const digits=Math.max(3,String(last).length);
 $('frame').style.setProperty('--frame-width',(18+digits*10)+'px');
 $('frame').style.setProperty('--compact-frame',(12+digits*8)+'px');
}
function extend(n){
 if(n<=last||last>=maximum())return;
 last=Math.min(maximum(),Math.max(n,2*last));
 timeline();
}
function showSource(){
 const triangle=source==='rows'||source==='swing',fold=live?live.fold:!triangle;
 forms.field=live?live.name:'Исходное поле';
 $('source').value=source;
 $('size').textContent=triangle?'64 строки　/　XOR':'N '+(live?live.n:128)+'　/　Уровни 1';
 $('film').hidden=!!bridge||triangle;
 document.querySelector('[data-mode="fold"]').hidden=$('fold-help').hidden=!fold;
 $('fold-help').textContent=live?'Свёртка использует настройки группы «Горизонталь» в Ромбе‑2.':foldText;
 document.querySelector('nav').classList.toggle('live',!fold);
 document.querySelector('[data-mode="field"]').title=triangle?'Показать исходный треугольник':forms.field;
 if(!fold&&mode==='fold')mode='field';
 timeline();
}
if(bridge){
 $('source').prepend(new Option('Текущее поле · Ромб‑2','current'));
 document.title='Ромб‑2 · Маятник 3D';
 $('download').hidden=true;
 $('back').hidden=false;
 $('back').onclick=()=>bridge.close();
 $('extend-help').hidden=false;
}
if(inline){
 document.documentElement.classList.add('on-field');
 $('back').firstElementChild.textContent='2D';
 $('back').title='Вернуть плоское поле · Esc';
 $('back').setAttribute('aria-label',$('back').title);
 $('examples').hidden=false;
 $('examples').onclick=bridge.openViewer;
 document.querySelector('[data-mode=sierpinski]').title='Серпинский · целый Маятник на четырёх гранях или построчный XOR из одной вершины';
 document.querySelector('[data-layer=xor]').title='XOR четырёх соседей текущего кадра';
 const pad=$('view-pad');
 $('examples').after($('growth'));
 mountViewIcons();
 $('pan').dataset.caption='Сдвиг поля';
 $('look').dataset.caption='Грани';
 $('look').setAttribute('aria-label','Прямые виды на грани тетраэдра');
 pad.prepend($('pan'));
 $('motion').before($('look'));
 $('motion').append($('spin'),$('reset'));
 for(const button of all('#view-pad button')){
   button.classList.remove('gz-hx','icon');
   button.setAttribute('aria-label',button.title);
 }
 pad.hidden=false;
 $('growth').onclick=()=>setGrowth(!growth);
 $('row-count').onchange=()=>setGrowth(true);
 $('seed').onclick=()=>bridge.growth(growth.rows.length);
 $('flat-cubes').onclick=()=>{
   flatCubes=!flatCubes;
   spin=false;resetCamera();sync();store();cameraChange();
 };
 $('cube-top').onclick=()=>lookFrom($('cube-top'),0,Math.PI/2);
 $('view-below').onclick=()=>lookFrom($('view-below'),0,-Math.PI/2);
 $('zero-opacity').oninput=e=>changeZeros(+e.target.value);
 $('zero-opacity').onchange=store;
 $('clear-zeros').onclick=()=>{changeZeros(zeroTransparency===100?lastZeroTransparency:100);store()};
 $('ray-digits').onclick=()=>{showDigits=!showDigits;refreshRays()};
 $('ray-lines').onclick=()=>{showLines=!showLines;refreshRays()};
 $('ray-vertices').onclick=()=>{
   vertexViews=!vertexViews;
   pressed('ray-vertices',vertexViews);
   store();
 };
 $('ray-angle').onclick=()=>{
   const enable=!showDigits&&!showLines;
   if(enable)showLines=true;
   if(enable)alignRays(yaw,tilt);
   setRayView(rayIndex,onlyRay,!inspectRays);store();
 };
 $('ray-all').onclick=()=>{onlyRay=null;sync();cameraChange()};
 $('ray-table').onclick=()=>openRays(onlyRay);
 $('checker').onclick=()=>changeChecker(!checker);
 $('whole-checker').onclick=()=>{
   whole=!whole;
   rayCache=null;scene=null;pendingPick=null;
   sync();store();cameraChange();
 };
 for(const button of all('#checker-positions button'))button.onclick=()=>{
   positions=button.dataset.positions;
   pendingPick=null;syncPositions();store();cameraChange();
 };
 $('parts').value=parts;
 $('double-parts').onclick=()=>resizeChecker(parts*2);
 $('halve-parts').onclick=()=>resizeChecker(parts/2);
 $('double-even').onclick=()=>resizeChecker(parts*2,'even');
 $('double-odd').onclick=()=>resizeChecker(parts*2,'odd');
 $('parts').oninput=syncPositions;
 $('parts').onchange=e=>{
   const input=e.target;
   if(!input.value||!input.validity.valid){input.value=parts;syncPositions();return}
   parts=input.valueAsNumber;
   if(checker)changeChecker(parts>1);else{syncPositions();store()}
 };
 $('parts').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
}
if(standalone){
 $('back').hidden=false;
 $('back').firstElementChild.textContent='← Хаб';
 $('back').title='Вернуться в Хаб';
 $('back').setAttribute('aria-label','Вернуться в Хаб');
 $('back').onclick=()=>location.assign('./');
 $('extend-help').hidden=false;
 $('current-help').hidden=true;
 extend(target);
}
showSource();
$('speed').value=['1','2','4','8','16'].includes(prefs.speed)?prefs.speed:'8';
function heightScale(){
 if(lift>=+$('lift').max||lift<=100)$('lift').max=Math.max(200,2*lift);
 $('lift').value=$('lift-value').value=lift;
}
heightScale();
const colors=new Map();
function colorAt(n){
 if(!colors.has(n)){
   const rgb=live?.colors?.[n] ?? autoColor(n);
   colors.set(n,[1,3,5].map(i=>parseInt(rgb.slice(i,i+2),16)/255));
 }
 return colors.get(n);
}
const plus=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>k*v),sub=(a,b)=>plus(a,mul(b,-1)),
 unit=a=>mul(a,1/(Math.hypot(...a)||1)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
let xorModel;
function activeModel(){
 if(!inline&&live&&!flat()&&layer==='xor')return xorModel??=liveLayers(bridge.xorRun());
 return model;
}
const flat=()=>mode==='field'||mode==='fold';
// A bounded batch keeps the buffer size independent of the source dimensions.
const capacity=262144,values=new Float32Array(capacity*4),sites=new Int32Array(capacity);
const geo=new Float32Array(capacity*12);
let used=0,redraw=true,pendingPick=null,clock=0,previous=0;
let scaleY,lines=[],extent,place,peak=0,topLevel=0,bottomLevel=0,axis=1,spanX=1,spanY=1;
function store(){
 const v={mode,layer,placement,editFace:editor.open()?'1':'0',axes:showAxes?'1':'0',faceNo:activeFace,faceBg:faceBackground?'1':'0',frame:target,zero:zero?'1':'0',loop:loop?'1':'0',lift,speed:$('speed').value,direction:directions[direction][0]};
 if(mirrors.some(a=>a.on||a.angle||a.x||a.y))v.mirrors=JSON.stringify(mirrors.map(a=>[+a.x.toFixed(6),+a.y.toFixed(6),a.angle,+a.on]));
 if(inline||source==='rows')v.transparency=transparency;
 if(inline){
   v.flatCubes=flatCubes?'1':'0';
   v.cubeTransparency=cubeTransparency;
   v.zeroTransparency=zeroTransparency;
   v.lastZeroTransparency=lastZeroTransparency;
   v.rayDigits=showDigits?'1':'0';v.rayLines=showLines?'1':'0';
   v.vertexViews=vertexViews?'1':'0';
   v.checker=checker?'1':'0';v.parts=parts;v.positions=positions;
   v.wholeChecker=whole?'1':'0';
   if(growth)v.zero=priorZero?'1':'0';
 }
 try{localStorage.setItem(storageKey(),JSON.stringify(v))}catch{}
 if(!bridge&&location.protocol!=='file:'){
   const url=new URL(location.href);
   if(!v.mirrors)url.searchParams.delete('mirrors');
   for(const [name,value] of Object.entries({...v,source}))url.searchParams.set(name,value);
   try{history.replaceState(null,'',url)}catch{}
 }
}
// Кольца могут повернуть и саму плоскость экрана. Сохраняем строки
// проекции без обратного пересчёта, а углы — для мыши и автоповорота.
let manualBasis=null,roll=0,keyTurn=null;
function basis(){
 if(manualBasis)return manualBasis;
 const exact=v=>Math.abs(v)<1e-14?0:v;
 const s=exact(Math.sin(yaw)),c=exact(Math.cos(yaw)),a=exact(Math.sin(tilt)),b=exact(Math.cos(tilt));
 const r=[c,0,-s],u=[-a*s,b,-a*c],z=[s*b,a,c*b];
 if(!roll)return [r,u,z];
 const cr=Math.cos(roll),sr=Math.sin(roll);
 return [r.map((v,i)=>cr*v+sr*u[i]),u.map((v,i)=>cr*v-sr*r[i]),z];
}
function stopSpin(){
 spin=false;pressed('spin',false);pendingPick=null;
}
function clearManual(){
 manualBasis=keyTurn=null;
 orbit.clear();
}
function leavePreset(){
 if(selectedView){selectedView.setAttribute('aria-pressed','false');selectedView=null}
 if(inspectRays){inspectRays=false;syncRayControls()}
}
function orient(rows){
 stopSpin();leavePreset();
 const [r,u,z]=rows,side=Math.hypot(z[0],z[2]);
 const angle=side?Math.atan2(z[0],z[2]):0,elevation=Math.atan2(z[1],side);
 const horizontal=[Math.cos(angle),0,-Math.sin(angle)];
 roll=Math.atan2(-dot(u,horizontal),dot(r,horizontal));
 alignRays(angle,elevation);
 if(yaw===angle&&tilt===elevation)manualBasis=rows;
 cameraChange();
}
function resetCamera(){
 clearManual();roll=0;
 selectedView=null;onlyRay=null;rayIndex=0;extraRay=null;inspectRays=false;
 panX=panY=0;
 yaw={field:-.45,fold:-.35,bi:.44,tips:-.43,tetra:placement==='faces' ? Math.PI/3 : .29,sierpinski:.72}[mode];
 tilt={field:.87,fold:.97,bi:.33,tips:.58,tetra:placement==='faces' ? -Math.asin(1/3) : .35,sierpinski:.48}[mode];zoom=1;
 if(!live&&source!=='original'&&mode==='field'){yaw=0;tilt=1.32}
 if(growingFaces()){yaw=flatCubes ? .24 : 0;tilt=flatCubes ? .72 : Math.PI/2}
 if(growingFaces()&&!flatCubes){selectedView=$('cube-top');rayIndex=8}
 if(growingFaces()&&flatCubes&&(showLines||showDigits)){
   yaw=tilt=0;selectedView=$('sides').firstElementChild;
 }
 redraw=true;
}
const indices=['I','II','III','IV'];
// Unit equilateral face, centroid at (0,0), positive y towards the base.
// The mirror lives in this frame, independently of the viewport and camera.
const faceHeight=Math.sqrt(3)/2,faceBase=faceHeight/3;
const defaultAxis=()=>({x:0,y:0,angle:0,on:false});
function insideFace(x,y){
 return Math.max(y,faceHeight*Math.abs(x)-y/2)<=faceBase+1e-9;
}
function boundPivot(x,y){
 const k=Math.max(1,Math.max(y,faceHeight*Math.abs(x)-y/2)/(.94*faceBase));
 return [x/k,y/k];
}
let showAxes=prefs.axes==='1',activeFace=Math.round(num(prefs.faceNo,0,0,3));
const mirrors=indices.map(defaultAxis);
try{
 const savedAxes=JSON.parse(prefs.mirrors||'[]');
 mirrors.forEach((axis,i)=>{
   const a=savedAxes?.[i];
   if(!Array.isArray(a)||!a.slice(0,3).every(Number.isFinite)||a.length!==4)return;
   [axis.x,axis.y]=boundPivot(clamp(a[0],-.5,.5),clamp(a[1],-.6,.3));
   axis.angle=a[2]%360;axis.on=a[3]===1;
 });
}catch{}
function plane(axis){
 const angle=axis.angle*Math.PI/180,nx=Math.cos(angle),ny=Math.sin(angle);
 const p=2*(axis.x*nx+axis.y*ny);
 return {nx,ny,a:1-2*nx*nx,b:-2*nx*ny,d:1-2*ny*ny,x:p*nx,y:p*ny};
}
// A reflection is its own inverse. Express it in the two edge coordinates
// used by both texture sampling and picking. Do this once per face.
function edgeReflection(i,size){
 const axis=mirrors[i];
 if(!axis.on)return null;
 const m=plane(axis);
 function reflect(l,r){
   const x=(r-l)/2,y=(r+l)*faceHeight-2*faceBase;
   const u=m.a*x+m.b*y+m.x,v=(m.b*x+m.d*y+m.y+2*faceBase)/(2*faceHeight);
   return [v-u,v+u];
 }
 const [l,r]=reflect(0,0),[a,b]=reflect(1,0),[c,d]=reflect(0,1);
 return {a:a-l,b:b-r,c:c-l,d:d-r,l:l*size,r:r*size};
}
function sampleMirror(m,l,r,size){
 if(m){
   const u=m.a*l+m.c*r+m.l;
   r=m.b*l+m.d*r+m.r;l=u;
   if(l<0||r<0||l+r>size)return -1;
 }
 return faceCell(l,r);
}

// One orthonormal grid per face, with the grid centre at the face centroid.
// Each edge is one display unit. The projection never changes cell coordinates.
const faceOrder=[[0,1,2,3],[0,2,3,1],[0,3,1,2],[3,2,1,0]];
// Unit edge, centroid at the origin. Each face starts at a distinct vertex.
const altitude=Math.sqrt(2/3),radius=1/Math.sqrt(3);
const vertices=[[0,3*altitude/4,0],[-.5,-altitude/4,radius/2],[.5,-altitude/4,radius/2],[0,-altitude/4,-radius]];
const triangleFaces=[[0,1,2,3],[2,3,0,1],[1,0,3,2],[3,2,1,0]].map(order=>{
 const [tip,L,R,opposite]=order.map(i=>vertices[i]);
 return {points:[tip,L,R],normal:unit(mul(opposite,-1))};
});
// For row r, c=0…r, X=(W−1)/2−r+2c. In edge coordinates
// (r−c,c) is the apex of a triangle with side 1/H. No phase subdivision.
function buildPattern(){
 faceMaps=triangleFaces;extent=.64;scaleY=0;
 if(inline)return;
 const {W,H,val}=scene,paths=['',''];
 for(let row=0;row<H;row++)for(let c=0;c<=row;c++){
   const bit=val[row*W+(W-1)/2-row+2*c];
   if(bit>=0)paths[bit]+='M'+(row-c)+' '+c+'h1l-1 1Z';
 }
 $('ones-path').setAttribute('d',paths[1]);
 $('zeros-path').setAttribute('d',zero?paths[0]:'');
}
function tetraGrid(vertices,p,nx,ny){
 const [tip,L,R,opposite]=faceOrder[p].map(i=>vertices[i]);
 const base=mul(plus(L,R),.5),center=mul(plus(tip,plus(L,R)),1/3);
 const normal=unit(mul(opposite,-1)),right=unit(sub(R,L)),down=unit(sub(base,tip));
 // At the centroid the distance to each edge is √3/6. Allow for the full cell footprint.
 const step=Math.min(1/(ny*Math.sqrt(3)),2/(3*(nx+ny/Math.sqrt(3))));
 const m=mirrors[p].on?plane(mirrors[p]):null;
 const vec=(x,y)=>plus(mul(right,x),mul(down,y));
 const origin=m?plus(center,vec(m.x,m.y)):center;
 const dx=mul(m?vec(m.a,m.b):right,step),dy=mul(m?vec(m.b,m.d):down,step);
 const halfX=mul(dx,.49),halfY=mul(dy,.49);
 function placeCell(u,v,i){
   const x=u-(nx-1)/2,y=v-(ny-1)/2;
   if(m&&!insideFace((m.a*x+m.b*y)*step+m.x,(m.b*x+m.d*y)*step+m.y))return false;
   for(let a=0;a<3;a++)geo[i+a]=origin[a]+x*dx[a]+y*dy[a];
   geo.set(halfX,i+3);geo.set(halfY,i+6);geo.set(normal,i+9);
 }
 return {points:[tip,L,R],normal,placeCell,step};
}
let faceMaps=[],shell=[],figureContains=()=>false;
const hitContext=document.createElement('canvas').getContext('2d');
function geometry(){
 faceMaps=[];shell=[];lines=[];
 const edge=(a,b)=>lines.push(...a,...b), ring=points=>{
   shell.push(points);
   points.forEach((p,i)=>edge(p,points[(i+1)%points.length]));
 };
 const plain=flat(), {W,H:rows}=scene;
 const U=[1,0,0],V=[0,0,1],T=[0,1,0],B=[0,-1,0],eq=[[-1,0,0],V,U,[0,0,-1]];
 if(pattern()){buildPattern();return}
 scaleY=(plain ? .00085 : mode==='tetra' ? .00024 : .00058)*(live?812/Math.max(32,live.at,peak):source==='rows'?32:source==='swing'?812/Math.max(64,peak):812/Math.max(812,peak));
 if(inline&&!scene.ink)scaleY=(plain?2:mode==='tetra'?.5:1)/Math.max(W,rows);
 extent=plain?1.08:mode==='tips'?1.78:mode==='bi'?1.16:placement==='faces'?.70:.97;
 if(mode==='tetra'){
   if(placement==='vertices')shell.push(...triangleFaces.map(face=>face.points));
   if(placement==='vertices')for(let i=0;i<4;i++)for(let j=0;j<i;j++)edge(vertices[i],vertices[j]);
 }
 if(plain){
   axis=Math.max(W,rows);
   const step=2/axis,w=spanX=W/axis,h=spanY=rows/axis;
   ring([[-w,0,-h],[w,0,-h],[w,0,h],[-w,0,h]]);
   if(mode==='fold'){
     const z=(scene.baseRows??127)*step-h;
     edge([-w,0,z],[w,0,z]);
   }
   place=(index,i)=>{
     geo[i]=(index%W-(W-1)/2)*step;geo[i+2]=(Math.floor(index/W)-(rows-1)/2)*step;
     geo[i+3]=geo[i+8]=step*.49;geo[i+10]=1;
   };
   return;
 }
 // Live grids need no padding arrays. Use the parity of the physical X,Y directly.
 const nx=scene.nx??W,ny=scene.ny??rows,side=Math.max(nx,ny);
 const facets=[];
 for(let p=0;p<4;p++){
   if(mode==='tetra'&&placement==='faces'){
     const face=tetraGrid(vertices,p,nx,ny);
     faceMaps.push(face);
     facets.push(face.placeCell);
     continue;
   }
   const slot=[0,1,3,2][p],L=eq[slot],D=eq[(slot+1)%4],sum=plus(L,D),tips=mode==='tips',
     lower=tips?sub(sum,T):B,topN=unit(plus(sum,T)),bottomN=tips?topN:unit(plus(sum,B));
   let corner=lower,O=T,ux=sub(D,T),vy=sub(L,T),lx=sub(lower,L),ly=sub(lower,D),hi=topN,lo=bottomN;
   if(mode==='tetra'){
     const center=vertices[p];
     O=plus(center,[0,0,.355]);ux=[-.355,0,-.355];vy=[.355,0,-.355];
     lx=ux;ly=vy;hi=lo=T;corner=plus(plus(O,ux),vy);
     ring([O,plus(O,ux),plus(plus(O,ux),vy),plus(O,vy)]);
   }else{
     shell.push([T,L,D],[lower,L,D]);
     edge(T,L);edge(L,D);edge(L,lower);if(tips)edge(D,lower);
   }
   const offsets=[ux,vy,lx,ly].map(vec=>mul(vec,.49/side)),seamN=unit(sum);
   facets.push((u,v,i)=>{
     const x=u+.5+(side-nx)/2,y=v+.5+(side-ny)/2;
     const above=x+y<=side, seam=x+y===side&&mode==='bi';
     for(let a=0;a<3;a++)geo[i+a]=(above?O[a]*side+ux[a]*x+vy[a]*y:corner[a]*side+lx[a]*(x-side)+ly[a]*(y-side))/side;
     geo.set(offsets[above?0:2],i+3);geo.set(offsets[above?1:3],i+6);
     geo.set(seam?seamN:above?hi:lo,i+9);
   });
 }
 place=(index,i)=>{
   const x=index%W,y=Math.floor(index/W);
   if(live)return facets[scene.phase(x,y)]((scene.u?scene.u(x,y):x)>>1,(scene.v?scene.v(x,y):y)>>1,i);
   return facets[Math.floor(y/rows)](x,y%rows,i);
 };
}
// Apply the parent strobe once to visible colours, never to the bit model.
const flashMask=()=>inline?bridge.flash||0:0;
let visible=0;
function pack(from){
 const {val,ink}=scene;
 used=0;
 if(flat())geo.fill(0,0,12*Math.min(visible,capacity));
 let i=from;
 for(;i<val.length&&used<capacity;i++){
   const b=val[i];if(b<0||!b&&!zero)continue;
   const t=ink?.[i]??b,j=used*4;
   if(place(i,12*used)===false)continue;
   sites[used++]=i;
   values[j+3]=direction===2&&!b?-t:t;
   const paint=scene.color?.(i);
   const mask=flashMask(),bit=paint?b:(b^(mask&1));
   if(paint){
     values[j]=(paint&255)/255;values[j+1]=((paint>>8)&255)/255;values[j+2]=((paint>>16)&255)/255;
   }else if(bit||live?.colors?.[t]){
     const color=colorAt(bit===b?t:1);values[j]=color[0];values[j+1]=color[1];values[j+2]=color[2];
   }else{
     const g=(bit!==b||t===0)?.095:.25+.18*(t/Math.max(1,Math.max(peak,live?1:812)));
     values[j]=g*.72;values[j+1]=g*.94;values[j+2]=g*1.15;
   }
   if((mask&2)&&(paint||!(mask&1))){
     for(let k=j;k<j+3;k++)values[k]=1-values[k];
   }
 }
 return i;
}
function batches(draw){
 if(visible<=capacity){draw();return}
 for(let i=0;i<scene.val.length;){i=pack(i);if(used)draw()}
}
const gl=canvas.getContext('webgl2',{alpha:true,failIfMajorPerformanceCaveat:true,antialias:false,preserveDrawingBuffer:false});
function gpu(){
 const program=gl.createProgram();
 function shader(type,source){
  const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 precision highp float;
 layout(location=0) in vec3 origin;
 layout(location=1) in vec3 u;
 layout(location=2) in vec3 v;
 layout(location=3) in vec3 n;
 layout(location=4) in vec4 value;
 uniform float depthScale;
 uniform vec3 rightAxis,upAxis,eye;
 uniform vec2 fit;
 uniform float shiftX;
 uniform float heightScale,offset;
 uniform bool pick,wire,centered;
 flat out vec3 ink;
 void main(){
   vec3 p=origin;
   if(wire)ink=vec3(.23,.43,.50);
   else{
     // Three camera-facing quads, sharing the same base and normal.
     int f=gl_VertexID/4,j=gl_VertexID%4;
     vec3 a=dot(eye,u-v*dot(u,v)/dot(v,v))<0.?-u:u;
     vec3 b=dot(eye,v-u*dot(u,v)/dot(u,u))<0.?-v:v;
     vec3 h=n*abs(value.w)*heightScale;
     p+=h*(centered?-.5:(value.w<0.?-1.:0.));
     float x=(j==0||j==3)?-1.:1.,y=j<2?-1.:1.;
     if(f==0)p+=a*x+b*y+(dot(eye,n)>0.?h:vec3(0));
     if(f==1)p+=a+b*x+(y+1.)*.5*h;
     if(f==2)p+=b+a*x+(y+1.)*.5*h;
     float light=.8+.2*dot(n,vec3(-.36,.81,.46));
     ink=value.rgb*light*(f==0?1.0:f==1?.69:.48);
     if(pick){
       int id=gl_InstanceID+1;
       ink=vec3(float(id&255),float((id>>8)&255),float(id>>16))/255.;
     }
   }
   gl_Position=vec4(dot(p,rightAxis)*fit.x+shiftX,(dot(p,upAxis)-offset)*fit.y,-dot(p,eye)*depthScale,1.);
 }`);
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 flat in vec3 ink;out vec4 rgba;
 void main(){rgba=vec4(ink,1.);}`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
 const uniform=name=>gl.getUniformLocation(program,name);
 const cols=gl.createVertexArray(),outline=gl.createVertexArray();
 const attr=(idx,size,stride,offset,div)=>{
   gl.enableVertexAttribArray(idx);gl.vertexAttribPointer(idx,size,gl.FLOAT,false,stride,offset);gl.vertexAttribDivisor(idx,div);
 };
 gl.bindVertexArray(cols);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
 for(let k=0;k<4;k++)attr(k,3,48,12*k,1);
 const rgb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,rgb);attr(4,4,16,0,1);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array([0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11]),gl.STATIC_DRAW);
 gl.bindVertexArray(outline);
 const edges=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,edges);attr(0,3,12,0,0);
 function upload(){
   for(const [buf,data] of [[b,geo.subarray(0,used*12)],[rgb,values.subarray(0,used*4)]]){
     gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
   }
 }
 return {
   contains(camera,x,y){
     // The WebGL buffer is discarded after presentation. Sample a fresh
     // projection only on presses outside the shell, where a bar can protrude.
     this.draw(camera,true);
     const pixel=new Uint8Array(4);
     gl.readPixels(x,camera.h-1-y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,pixel);
     return pixel[3]!==0;
   },
   update(){
     gl.bindBuffer(gl.ARRAY_BUFFER,edges);gl.bufferData(gl.ARRAY_BUFFER,new Float32Array(lines),gl.DYNAMIC_DRAW);
     if(visible<=capacity)upload();
   },
   draw(c,probe=false){
     const {w,h,k,r,u,z,offset,unit}=c;
     gl.viewport(0,0,w,h);
     gl.uniform3fv(uniform('rightAxis'),r);gl.uniform3fv(uniform('upAxis'),u);gl.uniform3fv(uniform('eye'),z);
     gl.uniform2f(uniform('fit'),2*k/w,2*k/h);gl.uniform1f(uniform('offset'),offset);
     gl.uniform1f(uniform('shiftX'),2*c.shiftX/w);
     gl.uniform1f(uniform('heightScale'),unit);
     gl.uniform1f(uniform('depthScale'),1/(3+peak*unit));
     gl.uniform1i(uniform('centered'),direction===1?1:0);
     function pass(pick){
       gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
       gl.uniform1i(uniform('pick'),pick);gl.uniform1i(uniform('wire'),0);
       gl.bindVertexArray(cols);
       let selected=-1;
       batches(()=>{
         if(visible>capacity)upload();
         if(pick)gl.clear(gl.COLOR_BUFFER_BIT);
         gl.drawElementsInstanced(gl.TRIANGLES,18,gl.UNSIGNED_SHORT,0,used);
         if(pick){
           const a=new Uint8Array(4);
           gl.readPixels(pendingPick.x,h-1-pendingPick.y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);
           const id=a[0]+256*a[1]+65536*a[2]-1;
           if(id>=0&&id<used)selected=sites[id];
         }
       });
       if(pick)describe(selected);
     }
     if(!probe&&pendingPick)pass(1);
     pass(0);gl.uniform1i(uniform('wire'),1);gl.bindVertexArray(outline);gl.drawArrays(gl.LINES,0,lines.length/3);
   }
 };
}
// For systems without WebGL2, project the same columns into a depth buffer.
function software(){
 const ctx=canvas.getContext('2d');let buf,depth,ids,px;
 function draw({w,h,k,r,u,z,offset,unit,shiftX}){
   if(!buf||w!==buf.width||h!==buf.height){
     buf=ctx.createImageData(w,h);depth=new Float32Array(w*h);ids=new Int32Array(w*h);px=new Uint32Array(buf.data.buffer);
   }
   depth.fill(-Infinity);px.fill(0);ids.fill(-1);
   const X=new Float32Array(8),Y=new Float32Array(8),Z=new Float32Array(8);
   let id,fill;
   function tri(a,b,c){
     const x=X[a],y=Y[a],d=Z[a],dx=X[b]-x,dy=Y[b]-y,dz=Z[b]-d,
      ex=X[c]-x,ey=Y[c]-y,ez=Z[c]-d,area=dx*ey-dy*ex;
     if(!area)return;
     const l=Math.max(0,Math.ceil(Math.min(x,X[b],X[c]))),t=Math.max(0,Math.ceil(Math.min(y,Y[b],Y[c]))),
      right=Math.min(w-1,Math.max(x,X[b],X[c])),end=Math.min(h-1,Math.max(y,Y[b],Y[c]));
     for(let j=t;j<=end;j++){
       const off=j*w;let s=((l-x)*ey-(j-y)*ex)/area,q=((j-y)*dx-(l-x)*dy)/area;
       for(let i=l;i<=right;i++,s+=ey/area,q-=dy/area){
         if(s<0||q<0||s+q>1)continue;
         const a=off+i,zz=d+s*dz+q*ez;
         if(zz>depth[a]){depth[a]=zz;px[a]=fill;ids[a]=sites[id]}
       }
     }
   }
   // Rasterise a tall parallelogram by intersecting each row with its two sides.
   // This avoids scanning its entire bounding box when a phase is tilted.
   function side(a,b,d){
     const x=X[a],y=Y[a],depth0=Z[a],dx=X[b]-x,dy=Y[b]-y,dz=Z[b]-depth0,
       ex=X[d]-x,ey=Y[d]-y,ez=Z[d]-depth0,area=dx*ey-dy*ex;
     if(!area)return;
     const zX=(ey*dz-dy*ez)/area,zY=(dx*ez-ex*dz)/area;
     if(ex===0){
       const lo=Math.max(0,Math.ceil(Math.min(x,x+dx))),hi=Math.min(w-1,Math.max(x,x+dx));
       for(let i=lo;i<=hi;i++){
         const y1=y+dy*(i-x)/dx,y2=y1+ey;
         const top=Math.max(0,Math.ceil(Math.min(y1,y2))),end=Math.min(h-1,Math.max(y1,y2));
         let a=top*w+i,zz=depth0+(i-x)*zX+(top-y)*zY;
         for(let j=top;j<=end;j++,a+=w,zz+=zY)if(zz>depth[a]){depth[a]=zz;px[a]=fill;ids[a]=sites[id]}
       }
       return;
     }
     const y0=y+Math.min(0,ey)+Math.min(0,dy);
     const top=Math.max(0,Math.ceil(y0)),end=Math.min(h-1,y0+Math.abs(ey)+Math.abs(dy));
     const x0=x+(ey<0?ex:0)+(dy<0?dx:0),sx=dy<0?-dx:dx,tx=ey<0?-ex:ex,
       sy=Math.abs(dy),ty=Math.abs(ey),m=sy?sx/sy:0,n=ty?tx/ty:0;
     for(let j=top;j<=end;j++){
       const f=j-y0,xa=f<sy?f*m:sx+(f-sy)*n,xb=f<ty?f*n:tx+(f-ty)*m;
       const l=Math.max(0,Math.ceil(x0+Math.min(xa,xb))),right=Math.min(w-1,x0+Math.max(xa,xb));
       let a=j*w+l,zz=depth0+(l-x)*zX+(j-y)*zY;
       for(let i=l;i<=right;i++,a++,zz+=zX)if(zz>depth[a]){depth[a]=zz;px[a]=fill;ids[a]=sites[id]}
     }
   }
   function face(a,b,c,d,l){
     const i=4*id;fill=0xff000000|(values[i]*l)|((values[i+1]*l)<<8)|((values[i+2]*l)<<16);
     if(l===244){tri(a,b,c);tri(a,c,d)}else side(a,b,d);
   }
   batches(()=>{
   for(id=0;id<used;id++){
     const s=id*12,g=geo,signed=values[4*id+3]*unit,level=Math.abs(signed);
     const base=direction===1?-level/2:Math.min(signed,0);
     for(let i=0;i<8;i++){
       const a=i&1?1:-1,b=i&2?1:-1,c=base+((i&4)?level:0);
       const x=g[s]+g[s+3]*a+g[s+6]*b+g[s+9]*c,y=g[s+1]+g[s+4]*a+g[s+7]*b+g[s+10]*c,v=g[s+2]+g[s+5]*a+g[s+8]*b+g[s+11]*c;
       X[i]=w/2+shiftX+k*(r[0]*x+r[1]*y+r[2]*v);Y[i]=h/2-k*(u[0]*x+u[1]*y+u[2]*v-offset);Z[i]=z[0]*x+z[1]*y+z[2]*v;
     }
     const du=Z[1]-Z[0],dv=Z[2]-Z[0],cos=mode==='bi'||mode==='tips'?.5:0;
     const a=du>cos*dv?1:0,b=dv>cos*du?2:0,t=Z[4]>=Z[0]?4:0;
     face(t,t+1,t+3,t+2,244);face(a,a+2,a+6,a+4,172);face(b,b+1,b+5,b+4,120);
   }
   });
   ctx.putImageData(buf,0,0);
   ctx.strokeStyle='#72b2bc90';ctx.beginPath();
   for(let i=0;i<lines.length;i+=3){
     const p=lines.slice(i,i+3);
     ctx[i%6?'lineTo':'moveTo'](w/2+shiftX+dot(p,r)*k,h/2-(dot(p,u)-offset)*k);
   }
   ctx.stroke();
   if(pendingPick)describe(ids[pendingPick.y*w+pendingPick.x]);
 }
 return {update(){},draw,contains:({w},x,y)=>ids[y*w+x]>=0};
}
const renderer=gl?gpu():software(),nf=new Intl.NumberFormat('ru-RU');
// A frame supplied by the parent is already final. Take a spatial XOR only,
// without replaying history or counting transitions between skipped frames.
function frameXor({W,H,val}){
 const bits=new Int8Array(val.length).fill(-1);
 for(let y=0;y<H;y++)for(let x=((W>>1)^y)&1;x<W;x+=2){
   const i=y*W+x;
   const a=x?val[i-1]:-1,b=x<W-1?val[i+1]:-1,c=val[i-W],d=val[i+W];
   if(val[i]>=0||a>=0||b>=0||c>=0||d>=0)bits[i]=(a===1)^(b===1)^(c===1)^(d===1);
 }
 return {W,H,val:bits};
}
function setGrowth(active){
 if(active){
   const field=$('row-count');
   const rows=field.valueAsNumber;
   if(!Number.isInteger(rows)||rows<4||rows>256){
     field.value=growth?growth.n+1:64;return;
   }
   const entering=!growth;
   if(entering){priorZero=zero;zero=true}
   growth=tetraRows(rows);
   if(entering){spin=false;resetCamera()}
 }else{
   growth=null;zero=priorZero;spin=false;resetCamera();
 }
 rayCache=null;onlyRay=null;
 bridge.growth(growth?.rows.length??0);
 scene=null;pendingPick=null;sync();schedule();
}
function update(){
 if(growingFaces()){
   scene=growth;
   faceMaps=[];scaleY=0;
   const count=growth.n+1;
   if(onlyRay!=null){
     const total=rayData().rays.length;
     if(onlyRay>=total)onlyRay=null;
     syncRayControls();
   }
   const part=target<=count?'Грани I–III · '+target+' / '+count:'Основание · '+(target-count)+' / '+(growth.rows.length-count);
   $('dims').textContent=part+' · Кадр '+target+' / '+growth.rows.length+
     (whole?' · Общая сетка':'')+(checker?' · '+parts+'³ = '+parts**3:'');
   $('live-faces').hidden=false;
   $('hint').hidden=true;redraw=true;
   return;
 }
 scene=activeModel().read(pattern()?'field':mode,layer);
 if(inline&&layer==='xor'&&!flat()&&!pattern())scene=frameXor(scene);
 if(live&&!flat()&&!pattern())scene=liveGrid({...scene},layer);
 const {val,ink,W,H}=scene;
 let ones=0,zeros=0;
 let margin=scene.margin??0;
 peak=topLevel=bottomLevel=0;
 for(let i=0;i<val.length;i++){
   const bit=val[i];if(bit<0)continue;
   if(inline&&pattern()){
     const x=i%W,y=Math.floor(i/W);
     // Downward cells have both extreme corners on the upper edge.
     margin=Math.max(margin,Math.abs(x-(W-1)/2)-y+((x^y^(W>>1))&1));
   }
   const t=ink?.[i]??bit;peak=Math.max(peak,t);
   if(bit)ones++;else{zeros++;if(!zero)continue}
   if(direction===1){topLevel=Math.max(topLevel,t/2);bottomLevel=topLevel}
   else if(direction===2&&!bit)bottomLevel=Math.max(bottomLevel,t);
   else topLevel=Math.max(topLevel,t);
 }
 visible=ones+(zero?zeros:0);
 if(inline&&pattern())scene={...scene,margin};
 geometry();
 if(!pattern()&&visible<=capacity)pack(0);
 $('dims').textContent=flat()?W+' × '+H:live?'4 · '+scene.nx+' × '+scene.ny:'4 × '+W+' × '+H;
 $('tally').textContent=nf.format(ones);$('zeros').textContent=nf.format(zeros);$('peak').textContent=peak;
 $('mode-title').textContent=forms[mode];$('hint').hidden=true;
 if(source==='rows'&&!flat()&&layer==='all')$('camera').textContent='II и III · X + Y нечётно';
 else if(source==='rows'&&!flat()&&layer==='xor')$('camera').textContent='XOR = 0 · четыре соседа пусты';
 else $('camera').textContent=mode==='fold'?'В углах '+nf.format(scene.filled)+'　↓ '+nf.format(scene.rest):flat()?'X · Y · Уровень':layer==='xor'?'I–IV · XOR':layer==='all'?'I–IV · Все клетки':'I–IV · Центры V';
 if(pattern()){
   $('dims').textContent='4 грани · '+target+' / '+H+' строк';
   $('peak').textContent=target;
   $('camera').textContent='I–IV · Один треугольник на каждой грани';
 }else renderer.update();
 if(inline){
   const note=!visible ? zeros?' · Включите нули':' · Пусто · Шаг ▶' : scene.ink&&!pattern()?' · Уровни':'';
   $('dims').textContent=live.name+' · '+target+' · '+W+' × '+H+note;
   $('live-faces').hidden=!pattern();
 }
 redraw=true;
}
function describe(i,face){
 const h=$('hint');h.hidden=true;
 const {W,val,ink}=scene;
 if(!Number.isInteger(i)||i<0||i>=val.length||val[i]<0)return;
 const x=i%W,y=Math.floor(i/W);
 const phase=live&&!flat()&&!pattern()?scene.phase(x,y):Math.floor(y/scene.H);
 const name=pattern()?'Грань '+indices[face]+'　':flat()?'':'Фаза '+indices[phase]+'　';
 const level=ink?.[i]??val[i],[lo,hi]=range(val[i],level);
 h.textContent=name+(flat()||live||pattern()?'X '+x+'　Y '+y:'U '+x+'　V '+(y%scene.H))+
   '\nБит '+val[i]+(pattern()?'　Строка '+(y+1):'　Уровень '+level+'\nОт '+nf.format(lo||0)+' до '+nf.format(hi));
 h.hidden=false;h.style.left=clamp(pendingPick.left+15,5,canvas.clientWidth-h.offsetWidth-5)+'px';
 h.style.top=clamp(pendingPick.top-55,5,canvas.clientHeight-h.offsetHeight-6)+'px';
}
const facetNodes=all('#facets g');
const patterns=facetNodes.map(g=>['zeros','ones'].map(bit=>{
 const use=document.createElementNS('http://www.w3.org/2000/svg','use');
 use.setAttribute('href','#'+bit+'-path');
 use.setAttribute('fill',bit==='ones'?'currentColor':'#8094a3');
 g.insertBefore(use,g.lastElementChild);
 return use;
}));
const canMirror=()=>pattern()?!growingFaces():mode==='tetra'&&placement==='faces';
const axisLayer=$('mirror-overlay');
let axisDrag=null;
const handles=facetNodes.map((g,i)=>{
 const group=document.createElementNS(g.namespaceURI,'g');
 group.style.color=g.getAttribute('color');
 group.innerHTML='<line class="shaft"/><line class="track" data-action="move"/>'+
   ['turn','turn','move'].map((action,j)=>'<g><circle class="handle" r="'+(j===2?6:4)+'"/><circle class="hit '+action+'" data-action="'+action+'" r="14"/></g>').join('');
 axisLayer.append(group);
 const choice=document.createElement('button');
 choice.className='gz-hx';choice.type='button';
 choice.style.setProperty('--face',g.getAttribute('color'));
 choice.innerHTML='<span>'+indices[i]+'</span>';choice.title='Настроить ось грани '+indices[i]+' прямо перед собой';
 choice.onclick=()=>{activeFace=i;faceButtons[i].click();store()};
 $('mirror-faces').append(choice);
 group.onpointerdown=e=>beginAxis(e,i);
 return {group,choice};
});
function syncAxes(){
 editor.syncPanel();
 const available=canMirror(),open=available&&showAxes;
 $('mirror-toggle').hidden=!available;
 $('mirror-toggle').setAttribute('aria-expanded',String(open));
 pressed('mirror-toggle',open);
 axisLayer.toggleAttribute('hidden',!open);
 $('mirror-panel').hidden=!open;
 if(!open)return;
 const axis=mirrors[activeFace];
 handles.forEach(({choice},i)=>choice.setAttribute('aria-pressed',String(i===activeFace)));
 pressed('reflect-face',axis.on);
 if(document.activeElement!==$('mirror-angle')||axisDrag)$('mirror-angle').value=Math.round(axis.angle*10)/10;
}
function changeAxis(rebuild=true,save=true){
 if(rebuild&&mode==='tetra')scene=null;
 pendingPick=null;syncAxes();cameraChange();
 if(save)store();
}
$('mirror-toggle').onclick=()=>{
 showAxes=!showAxes;
 if(showAxes){editor.disable();spin=false;pressed('spin',false)}
 changeAxis(false);
};
$('reflect-face').onclick=()=>{
 const axis=mirrors[activeFace];axis.on=!axis.on;changeAxis();
};
$('mirror-center').onclick=()=>{
 const axis=mirrors[activeFace];axis.x=axis.y=0;changeAxis(axis.on);
};
$('mirror-reset').onclick=()=>{mirrors[activeFace]=defaultAxis();changeAxis()};
$('mirror-angle').oninput=e=>{
 const angle=e.target.valueAsNumber;
 if(!Number.isFinite(angle)||Math.abs(angle)>360)return;
 const axis=mirrors[activeFace];axis.angle=angle;changeAxis(axis.on,false);
};
$('mirror-angle').onchange=e=>{e.target.value=mirrors[activeFace].angle;store()};
$('mirror-angle').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
function drawAxes(project,z,cw,ch){
 if(!showAxes||!canMirror())return;
 axisLayer.setAttribute('viewBox','0 0 '+cw+' '+ch);
 faceMaps.forEach(({normal,points},i)=>{
   const h=handles[i],g=h.group,axis=mirrors[i];
   const facing=dot(normal,z);
   g.style.display=facing>.06?'':'none';
   if(facing<=.06)return;
   const [[tx,ty],[lx,ly],[rx,ry]]=points.map(project);
   const cx=(tx+lx+rx)/3,cy=(ty+ly+ry)/3;
   const a=rx-lx,b=ry-ly,c=((lx+rx)/2-tx)/faceHeight,d=((ly+ry)/2-ty)/faceHeight;
   const det=a*d-b*c;
   if(Math.abs(det)<1e-6){g.style.display='none';return}
   h.inverse=(x,y)=>[((x-cx)*d-(y-cy)*c)/det,((y-cy)*a-(x-cx)*b)/det];
   const {nx,ny}=plane(axis);
   // Intersect the line with all three bounding half-planes.
   let lo=-Infinity,hi=Infinity;
   for(const [u,v] of [[0,1],[faceHeight,-.5],[-faceHeight,-.5]]){
     const den=v*nx-u*ny;
     if(Math.abs(den)<1e-10)continue;
     const t=(faceBase-axis.x*u-axis.y*v)/den;
     if(den>0)hi=Math.min(hi,t);else lo=Math.max(lo,t);
   }
   const point=t=>[cx+a*(axis.x-t*ny)+c*(axis.y+t*nx),cy+b*(axis.x-t*ny)+d*(axis.y+t*nx)];
   const p=point(lo),q=point(hi),pivot=point(0);
   g.style.color=i===activeFace?'#ffe080':facetNodes[i].getAttribute('color');
   for(const line of g.querySelectorAll('line')){
     line.setAttribute('x1',p[0]);line.setAttribute('y1',p[1]);
     line.setAttribute('x2',q[0]);line.setAttribute('y2',q[1]);
   }
   [p,q,pivot].forEach(([x,y],j)=>g.children[j+2].setAttribute('transform','translate('+x+' '+y+')'));
 });
}
function beginAxis(e,i){
 if(e.button!==0||!e.isPrimary||axisDrag||!e.target.dataset.action)return;
 e.preventDefault();
 const {inverse,group}=handles[i],box=axisLayer.getBoundingClientRect();
 const local=ev=>inverse(ev.clientX-box.left,ev.clientY-box.top);
 const start=local(e);
 activeFace=i;spin=false;pressed('spin',false);
 axisDrag={id:e.pointerId,local,start,i,old:{...mirrors[i]},turn:e.target.dataset.action==='turn'};
 group.setPointerCapture(e.pointerId);syncAxes();cameraChange();
}
axisLayer.onpointermove=e=>{
 const drag=axisDrag;
 if(!drag||drag.id!==e.pointerId)return;
 const axis=mirrors[drag.i],[x,y]=drag.local(e);
 if(drag.turn){
   if(Math.hypot(x-axis.x,y-axis.y)<.01)return;
   // Both ends control the same unoriented line. Take the nearest equivalent angle.
   const raw=Math.atan2(axis.x-x,y-axis.y)*180/Math.PI;
   axis.angle=Math.round((raw+180*Math.round((axis.angle-raw)/180))*10)/10;
   if(Math.abs(axis.angle)>360)axis.angle%=360;
   if(e.shiftKey)axis.angle=Math.round(axis.angle/15)*15;
 }else [axis.x,axis.y]=boundPivot(drag.old.x+x-drag.start[0],drag.old.y+y-drag.start[1]);
 changeAxis(axis.on,false);
};
function finishAxis(e){
 if(!axisDrag||axisDrag.id!==e.pointerId)return;
 const {old,i}=axisDrag;
 axisDrag=null;
 if(e.type==='pointercancel')mirrors[i]=old;
 changeAxis(mirrors[i].on);
}
axisLayer.onpointerup=axisLayer.onpointercancel=axisLayer.onlostpointercapture=finishAxis;

// Markings live in barycentric coordinates (tip, left, right). The camera
// only projects them. A copy freezes the face texture, never the viewport.
const editor=(()=>{
 const ink=$('face-ink'),ctx=ink.getContext('2d'),options={grid:true,pixel:true,edge:true};
 const faces=handles.map(({choice},i)=>{
   const button=choice.cloneNode(true);
   button.title='Разметить грань '+indices[i];
   button.onclick=()=>{zoom=1;faceButtons[i].click();store()};
   $('edit-faces').append(button);
   return button;
 });
 let enabled=prefs.editFace==='1',key='',marks=[],draft=null,clip=null,views=[],cursor=null,warning='';
 const images=new Map(),encoded=new WeakMap();
 const open=()=>enabled&&canMirror();
 const inside=([l,r])=>l>=-1e-8&&r>=-1e-8&&l+r<=1+1e-8;
 const gridSize=()=>pattern()?scene.H+(inline?scene.margin:0):Math.max(scene.nx??scene.W,scene.ny??scene.H);
 const path=points=>{
   const p=new Path2D();
   points.forEach(([x,y])=>p.lineTo(x,y));
   return p;
 };
 function loadBoard(){
   const name=storageKey()+'.marks.'+mode;
   if(name===key)return;
   key=name;marks=[];draft=clip=cursor=null;images.clear();warning='';
   try{
     const data=JSON.parse(localStorage.getItem(key));
     if(!data)return;
     Object.assign(options,data.options);
     marks=data.marks;
     if(data.active&&marks.at(-1)&&!marks.at(-1).patch)draft=marks.at(-1);
     for(const [id,png] of data.images){
       const image=new Image();
       image.onload=cameraChange;image.src=png;images.set(id,image);
     }
   }catch{marks=[];images.clear()}
 }
 function saveBoard(){
   const used=new Set(marks.filter(m=>m.patch).map(m=>m.patch.id));
   const saved=[];
   for(const [id,image] of images){
     if(used.has(id)){
       if(!encoded.has(image))encoded.set(image,image.src||image.toDataURL());
       saved.push([id,encoded.get(image)]);
     }
     else if(clip?.id!==id)images.delete(id);
   }
   try{localStorage.setItem(key,JSON.stringify({marks,options,images:saved,active:!!draft&&!clip}));warning=''}
   catch{warning=' · Нет места для сохранения'}
 }
 function status(note){
   const n=draft?.points.length||0;
   const text=note||(clip?'Вставка · укажите первую точку или смените грань':
     draft?.closed?'Контур замкнут · копируйте или начните новую линию':
     n?'Точек '+n+(n>=3?' · нажмите первую для замыкания':' · добавьте точку'):'Укажите начало линии');
   $('edit-status').textContent=indices[activeFace]+' · '+text+warning;
 }
 function syncPanel(){
   if(canMirror())loadBoard();
   $('edit-toggle').hidden=!canMirror();
   $('edit-panel').hidden=!open();
   $('edit-toggle').setAttribute('aria-expanded',String(open()));
   pressed('edit-toggle',open());
   canvas.style.cursor=open()?'crosshair':'';
   if(!canMirror()){ink.hidden=true;views=[]}
   if(!open())return;
   faces.forEach((b,i)=>b.setAttribute('aria-pressed',String(i===activeFace)));
   for(const name in options)pressed('edit-'+name,options[name]);
   $('edit-close').disabled=!draft||draft.closed||draft.points.length<3||draft.face!==activeFace;
   $('edit-copy').disabled=!draft?.closed||!!clip;
   $('edit-undo').disabled=!marks.length;
   $('edit-next').disabled=!draft&&!clip;
   status();
 }
 function changed(note){
   cursor=null;saveBoard();syncPanel();status(note);paint();
 }
 $('edit-toggle').onclick=()=>{
   enabled=!enabled;cursor=null;
   if(enabled){showAxes=false;zoom=1;faceButtons[activeFace].click()}
   syncAxes();cameraChange();store();
 };
 for(const name in options)$('edit-'+name).onclick=()=>{
   options[name]=!options[name];changed();
 };
 $('edit-next').onclick=()=>{
   if(draft?.points.length===1)marks.pop();
   draft=clip=null;changed();
 };
 $('edit-undo').onclick=()=>{
   const last=marks.at(-1);
   if(!last)return;
   if(last.patch)marks.pop();
   else{
     clip=null;draft=last;
     if(last.closed)last.closed=false;
     else if(last.points.pop()&&last.points.length===0){marks.pop();draft=null}
   }
   if(activeFace!==last.face)faces[last.face].click();
   changed('Шаг отменён');
 };
 function close(){
   const points=draft.points;
   let area=0;
   points.forEach(([x,y],i)=>{const [u,v]=points[(i+1)%points.length];area+=x*v-y*u});
   if(Math.abs(area)<1e-12){status('Выберите точку вне прямой');return}
   draft.closed=true;changed();
 }
 $('edit-close').onclick=close;
 function patchAt(c,p){
   const image=images.get(p.id);
   if(!image||image.complete===false)return;
   c.drawImage(image,p.x,p.y,p.w,p.h);
 }
 // Rebuild the selected face alone, including its mirror, without reverse
 // faces, camera shading, grid or handles. Clip the image once at capture.
 function capture(face,points){
   const l=points.map(p=>p[0]),r=points.map(p=>p[1]);
   const x=Math.min(...l),y=Math.min(...r),w=Math.max(...l)-x,h=Math.max(...r)-y;
   const sum=Math.max(...points.map(([a,b])=>a+b));
   const texture=document.createElement('canvas'),size=gridSize();
   const scale=Math.min(3072/Math.max(w,h),Math.max(1024,6*size));
   texture.width=Math.max(1,Math.ceil(w*scale));texture.height=Math.max(1,Math.ceil(h*scale));
   const c=texture.getContext('2d'),sx=texture.width/w,sy=texture.height/h;
   c.setTransform(sx,0,0,sy,-x*sx,-y*sy);
   c.clip(path(points),'evenodd');
   const tint=facetNodes[face].getAttribute('color');
   c.fillStyle='#080f18';c.fillRect(x,y,w,h);
   if(faceBackground){c.fillStyle=tint+'36';c.fillRect(x,y,w,h)}
   c.save();
   const m=edgeReflection(face,1);
   if(m)c.transform(m.a,m.b,m.c,m.d,m.l,m.r);
   const {val,W,H,margin=0,nx=W,ny=H}=scene,mask=flashMask();
   const step=faceMaps[face].step;
   if(pattern())c.scale(1/size,1/size);
   else c.transform(-step,step,step/(2*faceHeight),step/(2*faceHeight),1/3,1/3);
   for(let j=0;j<val.length;j++){
     const bit=val[j];if(bit<0||!bit&&!zero)continue;
     const col=j%W,row=Math.floor(j/W);
     if(!pattern()&&(live?scene.phase(col,row):Math.floor(row/H))!==face)continue;
     const paint=scene.color?.(j),level=scene.ink?.[j]??bit;
     let rgb;
     if(paint)rgb=[paint&255,paint>>8&255,paint>>16&255];
     else if(pattern())rgb=[1,3,5].map(i=>parseInt(tint.slice(i,i+2),16)*((bit^(mask&1))?1:.35));
     else rgb=colorAt(level).map(v=>v*255);
     if((mask&2)&&(paint||!(mask&1)))rgb=rgb.map(v=>255-v);
     c.fillStyle=pattern()&&!inline&&!bit?'#8094a3':'rgb('+rgb.join(',')+')';
     if(pattern()){
       const down=(col^row^(W>>1))&1;
       if(!inline&&down)continue;
       const dx=col-(W-1)/2,dy=row+margin+down;
       const a=(dy-dx)/2,b=(dy+dx)/2,s=down?-1:1;
       c.beginPath();c.moveTo(a,b);c.lineTo(a+s,b);c.lineTo(a,b+s);c.fill();
     }else{
       const u=live?(scene.u?scene.u(col,row):col)>>1:col;
       const v=live?(scene.v?scene.v(col,row):row)>>1:row%H;
       c.fillRect(u-nx/2,v-ny/2,1,1);
     }
   }
   c.restore();
   for(const mark of marks){
     if(mark.face!==face||mark===draft)continue;
     if(mark.patch)patchAt(c,mark.patch);
     const p=path(mark.points);if(mark.closed)p.closePath();
     c.strokeStyle='#ffdf80';c.lineWidth=1.6/size;c.stroke(p);
   }
   const id=Date.now().toString(36);
   images.set(id,texture);
   return {id,x,y,w,h,sum,points};
 }
 $('edit-copy').onclick=()=>{
   if(!scene||!draft?.closed)return;
   clip=capture(draft.face,draft.points);
   changed();
 };
 function placementAt([l,r]){
   // Limit the translation, not the individual vertices, to keep the shape.
   const a=l-clip.points[0][0],b=r-clip.points[0][1],limit=1-clip.sum;
   let dx=Math.max(-clip.x,a),dy=Math.max(-clip.y,b);
   if(dx+dy>limit){
     dx=clamp((dx-dy+limit)/2,-clip.x,limit+clip.y);dy=limit-dx;
   }
   const {id,x,y,w,h}=clip;
   return {face:activeFace,closed:true,points:clip.points.map(([u,v])=>[u+dx,v+dy]),
     patch:{id,x:x+dx,y:y+dy,w,h}};
 }
 function projectFace({normal,points},project,z){
   if(dot(normal,z)<.01)return null;
   const vertices=points.map(project),[[x,y],[lx,ly],[rx,ry]]=vertices;
   const a=lx-x,b=ly-y,c=rx-x,d=ry-y,det=a*d-b*c;
   if(Math.abs(det)<1e-6)return null;
   return {vertices,matrix:[a,b,c,d,x,y],to:([l,r])=>[x+a*l+c*r,y+b*l+d*r],
     from:(u,v)=>[((u-x)*d-(v-y)*c)/det,((v-y)*a-(u-x)*b)/det]};
 }
 function snap(x,y){
   const view=views[activeFace];if(!view||!scene)return null;
   const n=gridSize(),distance=([u,v])=>Math.hypot(u-x,v-y);
   let point=view.from(x,y),edge=false;
   if(options.edge){
     let best=9;
     view.vertices.forEach(([u,v],i)=>{
       const [endX,endY]=view.vertices[(i+1)%3],dx=endX-u,dy=endY-v;
       let t=clamp(((x-u)*dx+(y-v)*dy)/(dx*dx+dy*dy),0,1);
       const dist=distance([u+t*dx,v+t*dy]);
       if(dist>=best)return;
       best=dist;edge=true;
       if(options.pixel)t=Math.round(t*n)/n;
       point=[[t,0],[1-t,t],[0,1-t]][i];
     });
   }
   if(!inside(point))return null;
   if(options.pixel&&!edge){
     // Invert the active mirror before rounding. Tetrahedron relief cells
     // have a Cartesian footprint inside the triangular construction grid.
     const m=edgeReflection(activeFace,1);
     const reflect=([a,b])=>m?[m.a*a+m.c*b+m.l,m.b*a+m.d*b+m.r]:[a,b];
     const local=reflect(point);
     const [l,r]=inside(local)?local:point;
     const useMirror=inside(local);
     if(!pattern()&&useMirror){
       const step=faceMaps[activeFace].step,nx=scene.nx??scene.W,ny=scene.ny??scene.H;
       const u=(r-l)/(2*step)+nx/2,v=((r+l)*faceHeight-2*faceBase)/step+ny/2;
       if(u>=0&&u<=nx&&v>=0&&v<=ny){
         const a=(Math.round(u)-nx/2)*step,b=((Math.round(v)-ny/2)*step+2*faceBase)/(2*faceHeight);
         const node=reflect([b-a,b+a]);
         if(inside(node))return {point:node,edge};
       }
     }
     let best=Infinity;
     for(let i=Math.floor(l*n);i<=Math.ceil(l*n);i++)for(let j=Math.floor(r*n);j<=Math.ceil(r*n);j++){
       const q=useMirror?reflect([i/n,j/n]):[i/n,j/n],dist=distance(view.to(q));
       if(inside(q)&&dist<best){best=dist;point=q}
     }
   }
   return {point,edge};
 }
 function tap(x,y){
   if(!open())return false;
   const hit=snap(x,y);
   if(!hit){status('Выберите грань I–IV или нажмите внутри неё');return true}
   const {point,edge}=hit;
   if(clip){
     marks.push(placementAt(point));
     changed('Вставлено · ещё касание для повтора · «Новая» для выхода');
   }else{
     if(draft&&(draft.closed||draft.face!==activeFace)){
       if(draft.points.length===1)marks.pop();
       draft=null;
     }
     if(!draft){draft={face:activeFace,points:[],closed:false};marks.push(draft)}
     const list=draft.points;
     if(list.length>=3){
       const [a,b]=views[activeFace].to(list[0]);
       if(Math.hypot(x-a,y-b)<(options.pixel?3:8)||point.every((v,i)=>Math.abs(v-list[0][i])<1e-9)){close();return true}
     }
     if(list.length&&point.every((v,i)=>Math.abs(v-list.at(-1)[i])<1e-9))return true;
     list.push(point);
     const coord=point.map(x=>+(x*gridSize()).toFixed(2)).join(' · ');
     changed((edge?'Ребро · ':'')+coord+' · точек '+list.length+(list.length>=3?' · можно замкнуть':''));
   }
   return true;
 }
 function stroke(p,color,width,dash=[]){
   ctx.setLineDash(dash);ctx.strokeStyle='#050f1cc9';ctx.lineWidth=width+1.6;ctx.stroke(p);
   ctx.strokeStyle=color;ctx.lineWidth=width;ctx.stroke(p);ctx.setLineDash([]);
 }
 function dotAt([x,y],color,r){
   ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);ctx.fillStyle=color;ctx.fill();
   ctx.lineWidth=1.5;ctx.strokeStyle='#091625';ctx.stroke();
 }
 function drawMark(mark,preview=false){
   const view=views[mark.face];if(!view)return;
   const xy=mark.points.map(view.to),p=path(xy);
   if(mark.closed)p.closePath();
   if(mark.patch){
     ctx.save();ctx.transform(...view.matrix);if(preview)ctx.globalAlpha=.65;
     patchAt(ctx,mark.patch);ctx.restore();
   }else if(open()&&mark===draft&&mark.closed&&!clip){
     ctx.fillStyle='#ffe47730';ctx.fill(p,'evenodd');
   }
   if(!mark.patch||open())stroke(p,mark.patch?'#7ffff0':'#ffdf80',1.7,preview?[5,4]:[]);
   if(open()&&mark===draft&&!clip)xy.forEach((v,i)=>dotAt(v,i?'#ffe080':'#77ffe6',i?3:5));
 }
 function paint(){
   if(ink.hidden)return;
   const w=canvas.clientWidth,h=canvas.clientHeight;
   if(!w||!h)return;
   ctx.setTransform(ink.width/w,0,0,ink.height/h,0,0);ctx.clearRect(0,0,w,h);
   ctx.lineJoin='round';
   marks.forEach(m=>drawMark(m));
   const view=views[activeFace];if(!open()||!view||!scene)return;
   if(options.grid){
     const [a,b,c,d]=view.matrix,n=gridSize(),grid=new Path2D();
     const spacing=Math.min(Math.hypot(a,b),Math.hypot(c,d),Math.hypot(a-c,b-d))/n;
     const stride=2**Math.max(0,Math.ceil(Math.log2(7/spacing)));
     for(let j=stride;j<n;j+=stride){
       const t=j/n;
       for(const [s,e] of [[[t,0],[t,1-t]],[[0,t],[1-t,t]],[[t,0],[0,t]]]){
         grid.moveTo(...view.to(s));grid.lineTo(...view.to(e));
       }
     }
     ctx.strokeStyle='#07152359';ctx.lineWidth=1.5;ctx.stroke(grid);
     ctx.strokeStyle='#bcf6ff66';ctx.lineWidth=.7;ctx.stroke(grid);
   }
   const border=path(view.vertices);border.closePath();stroke(border,'#78f2de',1.3);
   if(!cursor)return;
   const q=view.to(cursor.point);
   if(clip)drawMark(placementAt(cursor.point),true);
   else if(draft&&!draft.closed&&draft.face===activeFace)stroke(path([view.to(draft.points.at(-1)),q]),'#ffe080',1,[4,4]);
   dotAt(q,cursor.edge?'#ff98bb':'#ffffff',4);
 }
 function draw(project,z){
   ink.hidden=!canMirror()||!open()&&!marks.length;
   if(ink.hidden)return;
   if(ink.width!==canvas.width||ink.height!==canvas.height){ink.width=canvas.width;ink.height=canvas.height}
   views=faceMaps.map(f=>projectFace(f,project,z));cursor=null;paint();
 }
 function hover(e){
   if(!open())return;
   cursor=e?snap(e.offsetX,e.offsetY):null;paint();
 }
 return {syncPanel,draw,hover,tap,disable(){enabled=false},open};
})();

// Clip transformed SVG cells to their original face in screen coordinates.
const clips=facetNodes.map((g,i)=>{
 const node=tag=>document.createElementNS(g.namespaceURI,tag);
 const clip=node('clipPath'),polygon=node('polygon'),group=node('g');
 clip.id='mirror-clip-'+i;clip.append(polygon);
 $('facets').querySelector('defs').append(clip);
 g.insertBefore(group,g.lastElementChild);group.append(...patterns[i]);
 return {polygon,group,clip};
});
function drawPattern(project,z){
 const {W,H}=scene;
 // A convex shell has one rear and one front intersection per sightline.
 // Paint the rear first, including its pattern. Pick the last visible bit.
 const order=triangleFaces.map(({normal},i)=>({i,facing:dot(normal,z)})).sort((a,b)=>a.facing-b.facing);
 const svg=$('facets');
 let hit=-1,face;
 order.forEach(({i,facing},slot)=>{
   const g=facetNodes[i],{points}=triangleFaces[i];
   if(svg.children[slot+1]!==g)svg.insertBefore(g,svg.children[slot+1]);
   g.style.display=facing===0?'none':'';
   const xy=points.map(project),[[x,y],[lx,ly],[rx,ry]]=xy;
   const a=(lx-x)/H,b=(ly-y)/H,c=(rx-x)/H,d=(ry-y)/H;
   const polygon=g.firstElementChild;
   polygon.setAttribute('points',xy.map(p=>p.join(',')).join(' '));
   const alpha=1-transparency/100;
   polygon.style.fillOpacity=faceBackground?alpha:0;
   const m=edgeReflection(i,H),clip=clips[i];
   const matrix=m?[a*m.a+c*m.b,b*m.a+d*m.b,a*m.c+c*m.d,b*m.c+d*m.d,x+a*m.l+c*m.r,y+b*m.l+d*m.r]:[a,b,c,d,x,y];
   if(m){
     clip.polygon.setAttribute('points',polygon.getAttribute('points'));
     clip.group.setAttribute('clip-path','url(#'+clip.clip.id+')');
   }else clip.group.removeAttribute('clip-path');
   for(const path of patterns[i]){
     path.setAttribute('transform','matrix('+matrix.join(' ')+')');
     path.style.opacity=alpha;
   }
   const det=a*d-b*c;
   if(!pendingPick||!det||transparency===100)return;
   const dx=pendingPick.left-x,dy=pendingPick.top-y;
   let l=(dx*d-dy*c)/det,r=(dy*a-dx*b)/det;
   if(l<0||r<0||l+r>H)return;
   if(faceBackground&&transparency===0)hit=-1;
   if(m){
     [l,r]=[m.a*l+m.c*r+m.l,m.b*l+m.d*r+m.r];
     if(l<0||r<0||l+r>H)return;
   }
   const col=Math.floor(r),row=Math.floor(l)+col;
   if(row>=H||l+r>row+1)return;
   const index=row*W+(W-1)/2-row+2*col;
   if(scene.val[index]===1||zero&&scene.val[index]===0){hit=index;face=i}
 });
 if(pendingPick)describe(hit,face);
}
// One triangular cell per physical (x,y), including the other parity.
// An upright cell has its tip at (x,y), a downward one at (x,y+1).
// The two possible cells in a unit strip share a diagonal. Use the same
// inverse map for rendering and picking, keeping the source arrays intact.
function faceCell(l,r){
 const {W,H,margin}=scene;
 const x=r-l+(W-1)/2,y=r+l-margin,row=Math.floor(y),left=Math.floor(x);
 if(row<0||row>=H)return -1;
 const down=(left^row^(W>>1))&1;
 const col=left+Number(x-left>(down?1-(y-row):y-row));
 if(col<0||col>=W)return -1;
 const index=row*W+col;
 return scene.val[index]===1||zero&&scene.val[index]===0?index:-1;
}
let faceImage;
function drawLiveFaces(project,z,w,h,cw,ch){
 const surface=$('live-faces'),ctx=surface.getContext('2d');
 if(surface.width!==w||surface.height!==h||!faceImage||faceImage.width!==w||faceImage.height!==h){
   surface.width=w;surface.height=h;
   faceImage=ctx.createImageData(w,h);
 }
 const pixels=faceImage.data;
 for(let j=0;j<pixels.length;j+=4){
   pixels[j]=8;pixels[j+1]=15;pixels[j+2]=24;pixels[j+3]=255;
 }
 const size=scene.margin+scene.H,alpha=1-transparency/100,mask=flashMask();
 const order=triangleFaces.map(({normal},i)=>({i,facing:dot(normal,z)})).sort((a,b)=>a.facing-b.facing);
 let hit=-1,face;
 for(const {i,facing} of order){
   const g=facetNodes[i],{points}=triangleFaces[i];
   const xy=points.map(project),polygon=g.firstElementChild;
   polygon.setAttribute('points',xy.map(p=>p.join(',')).join(' '));
   polygon.style.fillOpacity=0;
   g.style.display=facing===0?'none':'';
   const [[x,y],[lx,ly],[rx,ry]]=xy.map(([a,b])=>[a*w/cw,b*h/ch]);
   const a=lx-x,b=ly-y,c=rx-x,d=ry-y,det=a*d-b*c;
   if(!det||!alpha)continue;
   const mirror=edgeReflection(i,size);
   const dl=d*size/det,dr=-b*size/det,el=-c*size/det,er=a*size/det;
   if(pendingPick){
     const dx=pendingPick.left*w/cw-x,dy=pendingPick.top*h/ch-y;
     const l=dx*dl+dy*el,r=dx*dr+dy*er;
     if(l>=0&&r>=0&&l+r<=size){
       const index=sampleMirror(mirror,l,r,size);
       if(index>=0||(faceBackground&&alpha===1)){hit=index;face=i}
     }
   }
   const tint=parseInt(g.getAttribute('color').slice(1),16);
   const red=tint>>16,green=(tint>>8)&255,blue=tint&255;
   const from=Math.max(0,Math.floor(Math.min(x,lx,rx))),to=Math.min(w,Math.ceil(Math.max(x,lx,rx)));
   const top=Math.max(0,Math.floor(Math.min(y,ly,ry))),bottom=Math.min(h,Math.ceil(Math.max(y,ly,ry)));
   for(let v=top;v<bottom;v++){
     const l0=(v+.5-y)*el,r0=(v+.5-y)*er;
     for(let u=from;u<to;u++){
       const l=(u+.5-x)*dl+l0,r=(u+.5-x)*dr+r0;
       if(l<0||r<0||l+r>size)continue;
       const idx=sampleMirror(mirror,l,r,size),j=4*(v*w+u);
       // Without a fill, an empty cell leaves the rear face visible even at 0% transparency.
       if(idx<0&&!faceBackground)continue;
       const ink=idx>=0&&scene.color?.(idx);
       const light=idx<0?.21:(scene.val[idx]^(mask&1))?1:.35;
       let R=ink?ink&255:red*light,G=ink?(ink>>8)&255:green*light,B=ink?(ink>>16)&255:blue*light;
       if(idx>=0&&(mask&2)&&(ink||!(mask&1))){R=255-R;G=255-G;B=255-B}
       pixels[j]+=(R-pixels[j])*alpha;
       pixels[j+1]+=(G-pixels[j+1])*alpha;
       pixels[j+2]+=(B-pixels[j+2])*alpha;
     }
   }
 }
 ctx.putImageData(faceImage,0,0);
 if(pendingPick)describe(hit,face);
}
// Unit cubes. In the corner-down lattice each of B,C,D is one step
// through a different lower face. All three have height component −1/√3.
const t2=1/Math.sqrt(2),t3=1/Math.sqrt(3),t6=1/Math.sqrt(6);
const cornerAxes=[[-t2,-t3,-t6],[t2,-t3,-t6],[0,-t3,2*t6]];
const horizontalAxes=[[-t2,0,-t2],[t2,0,-t2],[0,-1,0]];
function cubeNormal(i){
 const [b,c,d]=flatCubes?horizontalAxes:cornerAxes;
 // The side opposite D in the horizontal layout has local equation z=x+y.
 return [flatCubes?unit(sub(plus(b,c),d)):mul(d,-1),mul(b,-1),mul(c,-1),[0,-1,0]][i];
}
function rayButtons(){
 return [...$('sides').children,$('cube-top'),$('view-below'),...faceButtons];
}
function changeChecker(value){
 if(value&&parts===1){parts=2;$('parts').value=parts}
 checker=value;onlyRay=null;rayCache=null;
 scene=null;pendingPick=null;sync();store();cameraChange();
}
function resizeChecker(next,filter='all'){
 if(!Number.isInteger(next)||next<1||next>maxParts)return;
 positions=filter;
 parts=next;$('parts').value=parts;
 changeChecker(next>1);
}
function syncPositions(){
 $('checker-positions').hidden=!checker&&!whole;
 const half=$('halve-parts'),input=$('parts');
 const count=input.validity.valid&&input.value?input.valueAsNumber:parts;
 half.disabled=count%2!==0;
 half.title=half.disabled?'Нужно чётное число делений':count===2?'Вернуть целый куб':'Уменьшить ребро до '+count/2;
 for(const [name,which] of [['parts','все'],['even','только чётные'],['odd','только нечётные']]){
   const button=$('double-'+name);
   button.disabled=count*2>maxParts;
   button.title=button.disabled?'При удвоении получится больше '+maxParts:
     'Удвоить ребро до '+count*2+' и показать '+which+' позиции. В расчёте участвуют все';
 }
 for(const button of all('#checker-positions button')){
   button.setAttribute('aria-pressed',String(button.dataset.positions===positions));
 }
}
function rayData(){
 const anchor=checker&&onlyRay!=null&&rayCache?.index===rayIndex&&rayCache.data.frame!==target
   ?rayCache.rays.at(onlyRay)?.points[0].q:null;
 if(!rayCache||rayCache.growth!==growth||rayCache.data.frame!==target||rayCache.data.flat!==flatCubes){
   rayCache={growth,data:CubeRays.snapshot(growth,target,flatCubes,divisions(),whole)};
 }
 if(rayCache.index!==rayIndex||rayCache.extra!==extraRay){
   rayCache.data.views=CubeRays.views(flatCubes);
   if(extraRay)rayCache.data.views.push(extraRay);
   rayCache.extra=extraRay;
   rayCache.rays=CubeRays.lines(rayCache.data,rayIndex);
   rayCache.index=rayIndex;
   if(anchor)onlyRay=rayCache.rays.locate(anchor);
 }
 return rayCache;
}
function visibleRays(screen,size,ox,oy,cw,ch){
 // In a head-on projection every centre of a visible ray lies at the same
 // screen point. Skip entire off-screen blocks for large free directions.
 if(!extraRay||!checker||onlyRay!=null||inspectRays||pendingPick||target**2*parts**3<250000)return rayData();
 const data=CubeRays.snapshot(growth,target,flatCubes,parts,whole);
 data.views.push(extraRay);
 const margin=size+40;
 data.points=data.points.filter(({q})=>{
   const x=ox+size*(q[0]*screen[0][0]+q[1]*screen[1][0]+q[2]*screen[2][0]);
   const y=oy+size*(q[0]*screen[0][1]+q[1]*screen[1][1]+q[2]*screen[2][1]);
   return x>=-margin&&x<=cw+margin&&y>=-margin&&y<=ch+margin;
 });
 return {data,index:rayIndex,rays:CubeRays.lines(data,rayIndex)};
}
function syncRayControls(){
 const active=growingFaces();
 $('zero-opacity-box').hidden=$('ray-actions').hidden=!active;
 $('opacity-title').textContent=active?'1':'Прозрачность';
 $('opacity').setAttribute('aria-label',active?'Прозрачность единиц в процентах':'Прозрачность четырёх граней в процентах');
 $('opacity-box').title=active?'Прозрачность единиц в процентах':'';
 $('ray-zoom').hidden=true;
 $('ray-key').hidden=!active||!showDigits;
 $('dot-key').hidden=!active||!showLines;
 if(!active){$('ray-info').hidden=true;return}
 pressed('checker',checker);
 pressed('whole-checker',whole);
 syncPositions();
 $('zero-opacity').value=zeroTransparency;
 $('zero-opacity-value').value=zeroTransparency+'%';
 pressed('clear-zeros',zeroTransparency===100);
 pressed('ray-digits',showDigits);pressed('ray-lines',showLines);
 pressed('ray-vertices',vertexViews);
 pressed('ray-angle',inspectRays);
 $('ray-all').hidden=onlyRay==null;
 $('ray-info').hidden=!showDigits&&!showLines;
 const ray=onlyRay==null?null:rayData().rays.at(onlyRay);
 const bits=ray?.points.length<=12?ray.points.map(p=>p.cell.bit).join(' ⊕ '):'XOR';
 $('ray-info').textContent='Лучи · '+(extraRay??CubeRays.views(flatCubes)[rayIndex]).label+
   (ray?' · № '+(onlyRay+1)+' · Центров '+ray.points.length:'')+(showDigits?' · '+(ray?bits+' = '+ray.parity:'XOR'):'')+
   (showLines&&!inspectRays?' · В глубину экрана':'');
}
function changeZeros(value){
 if(value!==100)lastZeroTransparency=value;
 zeroTransparency=value;zero=true;pressed('zero',zero);
 syncRayControls();cameraChange();
}
function refreshRays(){
 if(!showDigits&&!showLines){onlyRay=null;inspectRays=false}
 if(!inspectRays&&!selectedView)alignRays(yaw,tilt);
 syncRayControls();store();cameraChange();
}
function faceRay(dir,angle,elevation){
 const axes=flatCubes?horizontalAxes:cornerAxes;
 const [x,y,z]=[0,1,2].map(i=>dir.reduce((v,d,j)=>v+d*axes[j][i],0));
 const side=Math.hypot(x,z),sign=Math.cos(elevation)<0?-1:1;
 yaw=side<1e-12?angle:Math.atan2(sign*x,sign*z);
 tilt=Math.atan2(y,sign*side);
}
// Drag and spin accumulate unsnapped angles so even a slow movement can
// cross the boundary to the next pair. Only the camera is quantised.
function alignRays(angle,elevation,withVertices=vertexViews){
 clearManual();
 yaw=angle;tilt=elevation;
 if(!growingFaces()||!(showDigits||showLines||withVertices))return;
 const eye=[Math.sin(angle)*Math.cos(elevation),Math.sin(elevation),Math.cos(angle)*Math.cos(elevation)];
 const local=(flatCubes?horizontalAxes:cornerAxes).map(axis=>dot(axis,eye));
 const dir=CubeRays.nearest(growth,target,flatCubes,divisions(),unit(local),withVertices);
 if(!dir)return;
 faceRay(dir,angle,elevation);
 const views=CubeRays.views(flatCubes);
 if((extraRay??views[rayIndex]).dir.every((v,i)=>v===dir[i]))return;
 const index=views.findIndex(view=>view.dir.every((v,i)=>v===dir[i]));
 extraRay=index<0?{dir,label:'В экран ['+dir.map(v=>-v).join(' ')+']'}:null;
 rayIndex=index<0?views.length:index;
 onlyRay=null;
 syncRayControls();
}
function setRayView(index,id,oblique){
 clearManual();roll=0;
 const button=rayButtons()[index];
 if(button)button.click();
 else{spin=false;selectedView=null;faceRay(extraRay.dir,yaw,tilt)}
 inspectRays=oblique;
 onlyRay=id;
 if(oblique){
   yaw+=.45;tilt+=tilt>0?-.52:.52;
   selectedView=null;
 }
 sync();cameraChange();
}
function openRays(id){
 bridge.pauseRows();
 spin=false;pressed('spin',false);
 const {data}=rayData();
 CubeRays.openTable(data,rayIndex,id,(index,chosen)=>{
   if(chosen!=null)showLines=true;
   showDigits=true;
   setRayView(index,chosen,false);store();
 });
}
function positionVisible(odd){
 return positions==='all'||odd===Number(positions==='odd');
}
// Every parent has the same unit volume. Project its small centres
// once per frame, then reuse the depth-composited block for equal colours.
function checkerPainter(ctx,screen,faces,palettes,size,dpr){
 const N=parts,children=[],tiles=new Map();
 const alpha=[zero?1-zeroTransparency/100:0,1-cubeTransparency/100];
 // With a solid opaque block only the three outer layers facing the
 // camera can be seen or picked. Keep the full volume for ray queries.
 const solid=positions==='all'&&alpha[0]===1&&alpha[1]===1;
 const edge=screen.map(axis=>axis[2]>0?N-1:0);
 for(let x=0;x<N;x++)for(let y=0;y<N;y++)for(let z=0;z<N;z++){
   if(solid&&x!==edge[0]&&y!==edge[1]&&z!==edge[2])continue;
   const local=[x,y,z],mid=local.map(v=>(v+.5)/N-.5);
   const project=i=>screen.reduce((sum,axis,m)=>sum+mid[m]*axis[i],0);
   children.push({local,flip:(x+y+z)&1,dx:project(0),dy:project(1),depth:project(2)});
 }
 children.sort((a,b)=>a.depth-b.depth);
 const res=clamp(Math.ceil(size*dpr),Math.max(36,5*N),1024);
 // Global parity includes the offset of the parent. For a local checker
 // [1 1 1] is always odd, even when the parent bit itself is zero.
 function visible(bit,flip){
   return alpha[bit]&&positionVisible(whole?bit:1^flip);
 }
 function tileFor(cube){
   if(tiles.has(cube.shade))return tiles.get(cube.shade);
   const tile=document.createElement('canvas');tile.width=tile.height=2*res;
   const paint=tile.getContext('2d'),scale=res/(size*N);
   paint.lineJoin='round';paint.strokeStyle='#081722';
   paint.lineWidth=Math.min(2.5*N,size*.031);
   for(const {dx,dy,flip} of children){
     const bit=cube.cell.bit^flip;
     if(!visible(bit,flip))continue;
     const shade=bit?(cube.row===0?0:cube.shade>=3?3:1):2;
     paint.globalAlpha=alpha[bit];
     paint.setTransform(scale,0,0,scale,res*(1+dx),res*(1+dy));
     for(const [i,{path}] of faces.entries()){
       paint.fillStyle=palettes[shade][i];paint.fill(path);
       if(size/N>3)paint.stroke(path);
     }
   }
   paint.setTransform(1,0,0,1,0,0);
   tiles.set(cube.shade,tile);
   return tile;
 }
 function pick(cube,px,py){
   if(Math.abs(px)>size||Math.abs(py)>size)return;
   for(let i=children.length-1;i>=0;i--){
     const {dx,dy,local,flip}=children[i],bit=cube.cell.bit^flip;
     if(!visible(bit,flip))continue;
     const u=N*(px-size*dx),v=N*(py-size*dy);
     if(Math.abs(u)<=size&&Math.abs(v)<=size&&faces.some(f=>hitContext.isPointInPath(f.path,u,v))){
       return {...cube,local,bit};
     }
   }
 }
 return {pick,release:()=>tiles.clear(),draw(cube){
   const {x,y}=cube;
   ctx.drawImage(tileFor(cube),x-size,y-size,2*size,2*size);
   if(pendingPick)return pick(cube,pendingPick.left-x,pendingPick.top-y);
 }};
}
function drawGrowth({r,u,z,w,h,cw,ch,above,below}){
 const surface=$('live-faces'),ctx=surface.getContext('2d');
 if(surface.width!==w||surface.height!==h){surface.width=w;surface.height=h}
 ctx.setTransform(1,0,0,1,0,0);
 ctx.clearRect(0,0,w,h);
 const axes=flatCubes?horizontalAxes:cornerAxes;
 const screen=axes.map(axis=>[dot(axis,r),-dot(axis,u),dot(axis,z)]);
 const [B,C,D]=screen;
 // Fit the current hull, including the complete footprint of the unit cube.
 // Once the bottom ring is reached, the hull stays put.
 const end=Math.min(growth.n,target-1);
 function bounds(i){
   const dz=flatCubes?D[i]:0;
   const corners=[0,end*(B[i]+dz),end*(C[i]+dz),end*D[i]];
   const half=(Math.abs(B[i])+Math.abs(C[i])+Math.abs(D[i]))/2+(showLines&&inspectRays ? .8 : 0);
   const lo=Math.min(...corners)-half,hi=Math.max(...corners)+half;
   return [(lo+hi)/2,hi-lo];
 }
 const [mx,dx]=bounds(0),[my,dy]=bounds(1);
 const area=Math.max(1,ch-above-below);
 const size=.87*zoom*Math.min(cw/dx,area/dy);
 const ox=cw/2+panX-mx*size,oy=above+area/2+panY-my*size;
 // Project the three camera-facing squares once for every cube in the frame.
 const faces=[];
 for(let i=0;i<3;i++){
   const axis=screen[i],sign=Math.sign(axis[2]);
   if(Math.abs(axis[2])<1e-12)continue;
   const a=screen[(i+1)%3],b=screen[(i+2)%3],path=new Path2D();
   for(const [x,y] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
     path.lineTo(size*(sign*axis[0]+x*a[0]+y*b[0])/2,size*(sign*axis[1]+x*a[1]+y*b[1])/2);
   }
   path.closePath();
   const normal=mul(axes[i],sign);
   faces.push({path,light:normal[1]-.64*normal[0]-.83*normal[2]});
 }
 faces.sort((a,b)=>b.light-a.light);
 const palettes=[
   ['#fff2ac','#f7c45d','#ca832b'], // seed
   ['#96f6e6','#43b8b1','#237784'], // one
   ['#678198','#43596f','#2b4054'], // zero
   ['#b9f9ff','#6ec5ea','#367ead'], // new one
   ['#afc0cf','#778ba0','#52677e']  // new zero
 ];
 const mask=flashMask();
 if(mask&1){
   [palettes[1],palettes[2]]=[palettes[2],palettes[1]];
   [palettes[3],palettes[4]]=[palettes[4],palettes[3]];
   palettes[0]=palettes[1];
 }else if(mask&2){
   for(const shades of palettes)for(let j=0;j<shades.length;j++)shades[j]='#'+(parseInt(shades[j].slice(1),16)^0xffffff).toString(16).padStart(6,'0');
 }
 const cubes=[];
 for(let row=0;row<target;row++)for(const original of growth.rows[row]){
   const cell=whole?CubeRays.wholeCell(original,flatCubes,divisions()):original;
   if(whole&&!checker&&!positionVisible(cell.bit))continue;
   if(!checker&&(cell.bit?cubeTransparency===100:!zero||zeroTransparency===100))continue;
   const [,b,c,d]=cell.weights,k=flatCubes?b+c+d:d;
   const x=ox+size*(B[0]*b+C[0]*c+D[0]*k),y=oy+size*(B[1]*b+C[1]*c+D[1]*k);
   if(x<-size||x>cw+size||y<-size||y>ch+size)continue;
   const shade=row===0?0:(cell.bit?1:2)+(row>1&&row===target-1?2:0);
   cubes.push({cell,x,y,depth:B[2]*b+C[2]*c+D[2]*k,shade,row});
 }
 // For non-overlapping cubes on this orthonormal lattice a shared view
 // ray crosses cubes in increasing order of their centre depths.
 cubes.sort((a,b)=>a.depth-b.depth);
 ctx.lineJoin='round';ctx.strokeStyle='#081722';
 ctx.lineWidth=Math.min(2.5,size*.035);
 let hit=null;
 const paintBlock=checker?checkerPainter(ctx,screen,faces,palettes,size,w/cw):null;
 // Only cube faces participate in a drag. Ray labels and lines may extend
 // outside the object, and a click on them must still open the ray table.
 figureContains=(left,top)=>cubes.some(cube=>{
   const x=left-cube.x,y=top-cube.y;
   if(Math.abs(x)>size||Math.abs(y)>size)return false;
   return paintBlock?paintBlock.pick(cube,x,y):faces.some(f=>hitContext.isPointInPath(f.path,x,y));
 });
 if(checker)ctx.setTransform(w/cw,0,0,h/ch,0,0);
 for(const cube of cubes){
   if(paintBlock){hit=paintBlock.draw(cube)??hit;continue}
   const {x,y,shade}=cube;
   ctx.globalAlpha=1-(cube.cell.bit?cubeTransparency:zeroTransparency)/100;
   ctx.setTransform(w/cw,0,0,h/ch,x*w/cw,y*h/ch);
   for(let i=0;i<faces.length;i++){
     const path=faces[i].path;
     ctx.fillStyle=palettes[shade][i];ctx.fill(path);
     if(size>3)ctx.stroke(path);
     if(pendingPick&&Math.abs(x-pendingPick.left)<=size&&Math.abs(y-pendingPick.top)<=size&&
       ctx.isPointInPath(path,pendingPick.left*w/cw,pendingPick.top*h/ch))hit=cube;
   }
 }
 // Keep the hit geometry between frames, without holding the texture canvases.
 paintBlock?.release();
 ctx.globalAlpha=1;
 ctx.setTransform(1,0,0,1,0,0);
 const dense=checker&&onlyRay==null&&(showDigits||showLines)&&size/parts<3;
 $('ray-zoom').hidden=!dense;
 if(!dense&&(showDigits||showLines)){
   ctx.setTransform(w/cw,0,0,h/ch,0,0);
   const picked=CubeRays.draw(ctx,{...visibleRays(screen,size,ox,oy,cw,ch),screen,size,ox,oy,cw,ch,
     digits:showDigits,paths:showLines,inspect:inspectRays,pick:pendingPick,only:onlyRay});
   ctx.setTransform(1,0,0,1,0,0);
   if(picked!=null){openRays(picked);return}
 }
 if(pendingPick&&hit){
   const tip=$('hint');
   const [,b,c,d]=hit.cell.weights;
   const xyz=whole?[b,c,flatCubes?b+c+d:d].map((v,i)=>v*divisions()+(hit.local?.[i]??0)):hit.local;
   tip.textContent='A B C D · '+hit.cell.weights.join(' ')+
     (xyz?'\n[x y z] · '+xyz.map(v=>v+1).join(' '):'')+
     '\nБит '+(hit.bit??hit.cell.bit)+' · Кадр '+(hit.row+1);
   tip.hidden=false;
   tip.style.left=clamp(pendingPick.left+10,3,cw-tip.offsetWidth-3)+'px';
   tip.style.top=clamp(pendingPick.top-48,3,ch-tip.offsetHeight-3)+'px';
 }
}
// A visible face may share an internal edge with another visible face.
// Keep the coloured number just outside a silhouette edge.
function labelFaces(project,z,cw,ch,top,bottom){
 const hull=vertices.map(project),used=[];
 faceMaps.forEach(({normal,points},i)=>{
   const text=facetNodes[i].lastElementChild;
   text.style.display='none';
   if(dot(normal,z)<=.23)return;
   const xy=points.map(project);
   let best;
   for(let j=0;j<3;j++){
     const [x,y]=xy[j],[bx,by]=xy[(j+1)%3],[cx,cy]=xy[(j+2)%3];
     const dx=bx-x,dy=by-y,len=Math.hypot(dx,dy);
     if(len<1)continue;
     const sign=Math.sign(dy*(cx-x)-dx*(cy-y));
     const nx=-sign*dy/len,ny=sign*dx/len;
     if(hull.some(([u,v])=>(u-x)*nx+(v-y)*ny>.01))continue;
     // Slide along the same edge when panning or when the toolbar is near.
     const gap=14*Math.abs(nx)+9*Math.abs(ny);
     for(const t of [.5,.35,.65,.2,.8,.08,.92])for(const reach of [8,4]){
       const ax=x+t*dx,ay=y+t*dy;
       const tx=ax+nx*(gap+reach),ty=ay+ny*(gap+reach);
       if(tx<16||tx>cw-16||ty<top+10||ty>ch-bottom-10)continue;
       if(used.some(p=>Math.abs(p.tx-tx)<32&&Math.abs(p.ty-ty)<20))continue;
       const score=len*(1-Math.abs(t-.5))+reach;
       if(!best||score>best.score)best={score,tx,ty};
     }
   }
   if(!best)return;
   used.push(best);
   text.style.display='';
   text.setAttribute('x',best.tx);text.setAttribute('y',best.ty);
 });
}
function drawFaces(camera,cw,ch,above,below){
 const {w,h,k,r,u,z,offset,shiftX}=camera;
 const project=p=>[(w/2+shiftX+dot(p,r)*k)*cw/w,(h/2-(dot(p,u)-offset)*k)*ch/h];
 // Test each face independently so overlapping projections cannot cancel.
 const paths=[...shell,...faceMaps.map(face=>face.points)].map(points=>{
   const path=new Path2D();
   for(const p of points)path.lineTo(...project(p));
   path.closePath();
   return path;
 });
 const columns=!pattern()&&visible>0;
 figureContains=(x,y)=>paths.some(p=>hitContext.isPointInPath(p,x,y))||
   (columns&&renderer.contains(camera,clamp(Math.floor(x*w/cw),0,w-1),clamp(Math.floor(y*h/ch),0,h-1)));
 const svg=$('facets');
 editor.draw(project,z);
 if(!faceMaps.length){svg.setAttribute('hidden','');return}
 svg.removeAttribute('hidden');
 // Share the canvas coordinate system, including while the viewport is resizing.
 svg.setAttribute('viewBox','0 0 '+cw+' '+ch);
 labelFaces(project,z,cw,ch,above,below);
 drawAxes(project,z,cw,ch);
 if(pattern()){
   if(inline)drawLiveFaces(project,z,w,h,cw,ch);
   else drawPattern(project,z);
   return;
 }
 faceMaps.forEach(({normal,points},i)=>{
   const g=facetNodes[i],facing=dot(normal,z);
   g.firstElementChild.style.fillOpacity=faceBackground?'.16':'0';
   g.style.display=facing>0?'':'none';
   if(facing<=0)return;
   g.firstElementChild.setAttribute('points',points.map(p=>project(p).join(',')).join(' '));
 });
}
function draw(){
 const cw=canvas.clientWidth,ch=canvas.clientHeight;if(!cw||!ch)return;
 const pixelLimit=inline&&pattern()?1600000:gl?3300000:1050000;
 const q=Math.min(devicePixelRatio||1,2,Math.sqrt(pixelLimit/(cw*ch)));
 const w=Math.round(cw*q),h=Math.round(ch*q);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const rows=basis(),[r,u,z]=rows;
 orbit.paint(rows);
 const unit=scaleY*lift/100;
 const centerY=flat()?unit*(topLevel-bottomLevel)/2:mode==='tips'?-.1:mode==='tetra'?(faceMaps.length ? .07 : .19):0;
 const offset=u[1]*centerY;
 // Reserve the actual controls and legend in portrait. Keep picking, labels
 // and both renderers on the same projection after a rotation.
 const mobile=inline||cw<=820&&innerHeight>510&&innerHeight>innerWidth;
 const panel=e=>e.offsetTop+e.offsetHeight;
 const above=mobile?Math.max(panel(document.querySelector('.info')),panel(document.querySelector('.meta')))+6:0;
 const legend=document.querySelector('.legend');
 const below=inline?6:mobile?ch-Math.min($('pan').offsetTop,legend.offsetHeight?legend.offsetTop:ch)+5:0;
 const pad=mobile?Math.min(ch-50,above+below):ch<355?10:60;
 if(growingFaces()){
   $('facets').setAttribute('hidden','');
   drawGrowth({r,u,z,w,h,cw,ch,above,below});
   redraw=false;pendingPick=null;return;
 }
 let k=Math.min(w/(2.12*extent),(h-pad*q)/(2.05*extent));
 if(inline&&faceMaps.length){
   // The centred projection spans at most one edge. Reserve a label on either side.
   k=Math.min(k,Math.max(40,w-90*q),Math.max(40,h-(pad+68)*q));
 }
 if(flat()){
   const w0=spanX,d=spanY;
   const span=(v,f)=>f*(Math.abs(v[0])*w0+Math.abs(v[2])*d)+Math.abs(v[1])*unit*(topLevel+bottomLevel);
   k=Math.min(.92*w/span(r,2),Math.max(60*q,h-pad*q)/(span(u,2.04)+.02));
 }
 const scale=Math.max(Number.EPSILON,k)*zoom;
 const camera={w,h,k:scale,r,u,z,offset:offset+((above-below)/2+panY)*h/(ch*scale),shiftX:panX*w/cw-scale*r[1]*centerY,unit};
 if(inline&&faceMaps.length){
   // The centre of a tetrahedron's silhouette differs from its centroid.
   const mid=axis=>{
     const coords=vertices.map(p=>dot(p,axis));
     return (Math.min(...coords)+Math.max(...coords))/2;
   };
   camera.shiftX-=scale*(mid(r)-r[1]*centerY);
   camera.offset+=mid(u)-offset;
 }
 drawFaces(camera,cw,ch,above,below);
 if(!pattern())renderer.draw(camera);
 redraw=false;pendingPick=null;
}
function pressed(id,value){$(id).setAttribute('aria-pressed',String(value))}
function lookFrom(button,angle,elevation){
 clearManual();roll=0;
 spin=false;panX=panY=0;pendingPick=null;
 yaw=angle;tilt=elevation;
 if(inline){zoom=1;selectedView=button}
 if(growingFaces()){rayIndex=rayButtons().indexOf(button);onlyRay=null;extraRay=null;inspectRays=false}
 sync();cameraChange();
}
function syncViews(){
 const tetra=pattern()||mode==='tetra';
 const square=!tetra||growingFaces()&&flatCubes;
 const sides=$('sides');
 // A regular triangular base has three sides and three opposite vertices.
 // The horizontal cube layout uses a right triangle on a square grid.
 const angles=CubeRays.angles[+square];
 if(sides.dataset.square!==String(square)){
   sides.dataset.square=String(square);
   sides.replaceChildren();
   const names=['спереди','спереди справа','справа','сзади справа','сзади','сзади слева','слева','спереди слева'];
   for(const [index,angle] of angles.entries()){
     const button=document.createElement('button'),arrow=document.createElement('span');
     button.title='Вид '+names[index]+' · горизонтально в центр · '+angle+'°';
     button.setAttribute('aria-label',button.title);
     arrow.textContent='↑';
     arrow.style.setProperty('--turn',-angle+'deg');
     button.append(arrow);
     button.onclick=()=>lookFrom(button,angle*Math.PI/180,0);
     sides.append(button);
   }
 }
 for(const button of all('#sides button,#poles button,#look button')){
   button.setAttribute('aria-pressed',String(button===selectedView));
 }
}
function sync(){
 syncAxes();
 pressed('growth',growingFaces());
 pressed('flat-cubes',flatCubes);
 $('row-settings').hidden=!growingFaces();
 document.documentElement.classList.toggle('low',growingFaces());
 for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 for(const b of all('[data-layer]'))b.setAttribute('aria-pressed',String(b.dataset.layer===layer));
 $('placement').hidden=mode!=='tetra';
 for(const b of all('[data-placement]'))b.setAttribute('aria-pressed',String(b.dataset.placement===placement));
 $('mode-title').textContent=forms[mode];
 $('phase').hidden=flat()||pattern();pressed('spin',spin);pressed('zero',zero);pressed('loop',loop);
 $('opacity-box').hidden=!pattern();
 $('face-bg').hidden=!(pattern()&&!growingFaces()||mode==='tetra'&&placement==='faces');
 pressed('face-bg',faceBackground);
 $('face-bg').title=faceBackground?'Скрыть цветной фон граней':'Показать цветной фон граней';
 $('look').hidden=!(pattern()||inline&&mode==='tetra'&&placement==='faces');
 if(inline){
   $('growth').hidden=!pattern();
   syncViews();
   syncRayControls();
 }
 $('direction').hidden=document.querySelector('.height-control').hidden=pattern();
 document.querySelector('.legend').hidden=pattern();
 $('facets').classList.toggle('pattern',pattern());
 canvas.style.opacity=pattern()?'0':'';
 const opacity=growingFaces()?cubeTransparency:transparency;
 $('opacity').value=opacity;$('opacity-value').value=opacity+'%';
 if(inline)syncOpacityStep();
 $('ones-label').textContent=pattern()?'1 на грани':'Единицы';
 $('zeros-label').textContent=pattern()?'0 на грани':'Нули';
 $('peak-label').textContent=pattern()?'Строки':'Макс. высота';
 const key=directions[direction], next=directions[(direction+1)%3];
 $('direction').dataset.direction=key[0];
 $('direction').firstElementChild.textContent=key[1];
 $('direction').title=key[2]+' · Далее — '+next[2];
 $('direction').setAttribute('aria-label','Направление высоты · '+key[2]);

 $('play').firstElementChild.textContent=playing?'Ⅱ Пауза':'▶ Пуск';
 $('play').setAttribute('aria-label',playing?'Пауза':'Пуск');
 $('at').value=target;$('at').style.setProperty('--progress',100*(target-first)/(last-first)+'%');
 if(document.activeElement!==$('frame'))$('frame').value=target;
 $('prev').disabled=target===first;$('next').disabled=target===maximum();
}
function setFrame(n,stop=true){
 target=Math.round(clamp(n||first,first,maximum()));extend(target);if(stop)playing=false;
 clock=performance.now();sync();store();schedule();
}
function toggle(){
 playing=!playing;
 if(playing&&target===last&&(loop||last===maximum()))target=first;
 setFrame(target,false);
}
function cameraChange(){
 $('hint').hidden=true;redraw=true;schedule();
}
let scheduled=false;
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(tick)}}
function tick(now){
 try{advanceView(now)}
 catch(error){
   playing=spin=false;sync();
   $('calculating').textContent='Ошибка 3D · '+error.message;
   $('calculating').hidden=false;
   console.error(error);
 }
}
function advanceView(now){
 scheduled=false;
 if(spin){
   $('hint').hidden=true;
   spinAngle+=clamp(now-previous,0,60)*.00034;
   alignRays(spinAngle,spinElevation,false);redraw=true;
 }
 previous=now;
 const model=activeModel();
 const interval=1000/+$('speed').value;
 if(playing&&model.frame===target&&scene&&now-clock>=interval){
   if(!loop)extend(target+1);
   if(target<last)target++;
   else if(loop)target=first;
   else{playing=false;store()}
   clock=Math.max(clock+interval,now-interval);sync();
 }
 if(model.frame!==target||!scene){
   const n=model.seek(target,18);
   $('calculating').hidden=n===target;
   if(n!==target)$('calculating').textContent='Расчёт кадра '+(n<0?'':n+' / ')+target;
   if(n===target)update();
 }
 if(redraw&&scene)draw();
 if(playing||spin||model.frame!==target)schedule();
}
let current,previousSource;
function selectSource(next,requestedMode){
 if(live)current={last,target,zero,layer,mode};
 source=next;
 playing=false;
 live=source==='current'?bridge:null;
 first=live?live.first:1;
 colors.clear();
 model=live||makePendulum(source);
 last=source==='rows'?64:812;
 target=source==='original'?812:1;
 zero=source==='original';
 layer=source==='rows'?'centres':'all';
 if(live)({last,target,zero,layer,mode}=current);
 else if(pattern())mode='field';
 if(requestedMode)mode=requestedMode;
 if(pattern()){target=last;zero=false;spin=false}
 else if(previousSource?.source===source){
   ({last,target,zero,layer}=previousSource);
 }
 if(!pattern())previousSource=null;
 scene=null;pendingPick=null;
 $('hint').hidden=true;
 showSource();resetCamera();sync();store();schedule();
}
$('source').onchange=()=>selectSource($('source').value);
for(const b of all('[data-mode]'))b.onclick=()=>{
 if(inline)bridge.changeMode();
 if(mode===b.dataset.mode)return;
 if(growth)setGrowth(false);
 if(!inline&&b.dataset.mode==='sierpinski'){
   previousSource={source,last,target,zero,layer};
   selectSource('rows','sierpinski');return;
 }
 if(pattern()&&previousSource){selectSource(previousSource.source,b.dataset.mode);return}
 mode=b.dataset.mode;resetCamera();scene=null;sync();store();schedule();
};
faceButtons.forEach((button,i)=>button.onclick=()=>{
 if(canMirror())activeFace=i;
 const [x,y,z]=growingFaces()?cubeNormal(i):triangleFaces[i].normal;
 lookFrom(button,Math.atan2(x,z),Math.asin(y));
});
$('face-bg').onclick=()=>{
 faceBackground=!faceBackground;
 pendingPick=null;
 sync();store();cameraChange();
};
function syncOpacityStep(){
 const button=$('opacity-step'),value=$('opacity').value+'%';
 button.hidden=!pattern();
 button.firstElementChild.textContent=value;
 const name=(growingFaces()?'Прозрачность единиц':'Прозрачность граней')+' · '+value;
 button.setAttribute('aria-label',name);
 button.title=name+' · шаг 20%';
}
$('opacity').oninput=e=>{
 if(growingFaces())cubeTransparency=+e.target.value;
 else transparency=+e.target.value;
 $('opacity-value').value=e.target.value+'%';if(inline)syncOpacityStep();cameraChange();
};
$('opacity').onchange=store;
function pan(dx,dy){
 if(!dx&&!dy)panX=panY=0;
 else{panX+=dx*24;panY+=dy*24}
 pendingPick=null;cameraChange();
}
for(const button of all('[data-pan]')){
 const delta=button.dataset.pan.split(',').map(Number);
 let timer;
 const stop=()=>clearTimeout(timer);
 button.onpointerdown=e=>{
   if(e.button!==0||!e.isPrimary)return;
   button.setPointerCapture(e.pointerId);
   pan(...delta);
   if(delta.some(Boolean))timer=setTimeout(function repeat(){
     pan(...delta);timer=setTimeout(repeat,75);
   },350);
 };
 button.onpointerup=button.onpointercancel=button.onlostpointercapture=stop;
 button.onclick=e=>{if(!e.detail)pan(...delta)};
 window.addEventListener('blur',stop);
}
for(const b of all('[data-placement]'))b.onclick=()=>{
 if(placement===b.dataset.placement)return;
 placement=b.dataset.placement;resetCamera();scene=null;sync();store();schedule();
};
for(const b of all('[data-layer]'))b.onclick=()=>{
 layer=b.dataset.layer;
 if(source==='rows'&&layer==='xor')zero=true;
 scene=null;sync();store();schedule();
};
$('direction').onclick=()=>{direction=(direction+1)%3;scene=null;sync();store();schedule()};
$('spin').onclick=()=>{
 spin=!spin;selectedView=null;inspectRays=false;
 spinAngle=yaw;spinElevation=tilt;
 sync();cameraChange();
};
$('zero').onclick=()=>{zero=!zero;scene=null;sync();store();schedule()};
$('loop').onclick=()=>{loop=!loop;sync();store()};
$('reset').onclick=()=>{spin=false;resetCamera();sync();cameraChange()};
$('help').onclick=()=>{playing=false;sync();$('manual').showModal()};
$('prev').onclick=()=>setFrame(target-1);$('next').onclick=()=>setFrame(target+1);
$('play').onclick=toggle;
$('at').oninput=e=>setFrame(+e.target.value);
$('frame').onchange=e=>{setFrame(+e.target.value);e.target.value=target};
$('frame').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
$('speed').onchange=()=>{clock=performance.now();store()};
$('lift').oninput=e=>{lift=+e.target.value;$('lift-value').value=lift;store();cameraChange()};
$('lift').onchange=heightScale;
$('lift-value').onchange=e=>{
 lift=num(e.target.valueAsNumber,lift,0,Number.MAX_SAFE_INTEGER);
 heightScale();store();cameraChange();
};
$('lift-value').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
// Вращение вокруг осей экрана, в том числе после поворота кольцом Z.
// Для серии шагов считаем один угол от исходного положения.
function turnKey(dx,dy){
 const i=dx?0:1;
 const turn=keyTurn?.i===i?keyTurn:{i,start:basis(),degrees:0};
 turn.degrees=(turn.degrees+5*(dx||-dy))%360;
 const [c,s]=orbitTrig(turn.degrees),start=turn.start,next=start.slice();
 next[i]=start[i].map((v,k)=>c*v+s*start[2][k]);
 next[2]=start[2].map((v,k)=>c*v-s*start[i][k]);
 orient(next);keyTurn=turn;
}
function viewKey(e){
 if(e.defaultPrevented||e.isComposing||e.altKey||e.ctrlKey||e.metaKey||$('rays').open||$('manual').open||
    e.target.isContentEditable||e.target.closest?.('input,select,textarea,dialog,.romb-route-picker[open]'))return false;
 const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
 if(move){
   if(!orbit.busy&&!touches.size&&!axisDrag){
     if(e.shiftKey)pan(...move);
     else turnKey(...move);
   }
 }else if(!e.shiftKey&&(e.key==='PageUp'||e.key==='PageDown')){
   const previous=e.key==='PageUp';
   if(inline)bridge.transport(previous?'ArrowLeft':'ArrowRight');
   else setFrame(target+(previous?-1:1));
 }else return false;
 e.preventDefault();return true;
}
window.addEventListener('keydown',e=>{
 if($('rays').open)return;
 if(bridge&&e.key==='Escape'&&!$('manual').open){e.preventDefault();bridge.close();return}
 if(viewKey(e)||$('manual').open||/INPUT|SELECT|TEXTAREA|BUTTON/.test(e.target.tagName)||
    e.defaultPrevented||e.target.isContentEditable||e.altKey||e.ctrlKey||e.metaKey||e.code!=='Space')return;
 if(!e.repeat){if(inline)bridge.transport('Space');else toggle()}
 e.preventDefault();
});
function scaleZoom(factor){
 const value=zoom*factor;
 if(Math.fround(value)>0&&Number.isFinite(Math.fround(value)))zoom=value;
}
const touches=new Map();let drag=null,dist=0,lastTap=null;
const orbit=mountOrbit({basis,orient,stopSpin,blocked:()=>axisDrag||touches.size>0});
const gap=()=>{const [a,b]=Array.from(touches.values());return Math.hypot(a.x-b.x,a.y-b.y)};
canvas.onpointerdown=e=>{
 if(e.button!==0||axisDrag||orbit.busy)return;
 if(touches.size)lastTap=null;
 canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 // Lock the gesture to the displayed projection at press time. A pinch
 // cancels both the single-pointer drag and the pending click.
 drag=touches.size===1?{rotate:figureContains(e.offsetX,e.offsetY),moved:false,angle:yaw,elevation:tilt}:null;
 if(touches.size===2)dist=gap();
};
canvas.onpointerleave=()=>editor.hover(null);
canvas.onpointermove=e=>{
 const p=touches.get(e.pointerId);if(!p){editor.hover(e);return}
 const dx=e.clientX-p.x,dy=e.clientY-p.y;
 if(drag&&!drag.moved&&Math.hypot(dx,dy)<3)return;
 p.x=e.clientX;p.y=e.clientY;
 if(touches.size===2){const d=gap();if(dist&&d)scaleZoom(d/dist);dist=d}
 else if(drag){
   drag.moved=true;
   if(drag.rotate){
     leavePreset();
     drag.angle-=dx*.009;drag.elevation+=dy*.009;
     alignRays(drag.angle,drag.elevation);
   }else{
     panX+=dx;panY+=dy;
   }
 }else return;
 pendingPick=null;
 spin=false;pressed('spin',false);cameraChange();
};
function releasePointer(e){
 if(!touches.delete(e.pointerId))return;
 drag=null;
 if(touches.size===2)dist=gap();
}
canvas.onpointerup=e=>{
 if(!touches.has(e.pointerId))return;
 const click=drag&&!drag.moved;
 if(click&&editor.tap(e.offsetX,e.offsetY)){lastTap=null;releasePointer(e);return}
 const pair=click&&lastTap&&lastTap.kind===e.pointerType&&e.timeStamp-lastTap.time<400&&
   Math.hypot(e.clientX-lastTap.x,e.clientY-lastTap.y)<(e.pointerType==='mouse'?8:24);
 const previousTap=lastTap;
 lastTap=click&&!pair?{kind:e.pointerType,time:e.timeStamp,x:e.clientX,y:e.clientY,playing}:null;
 if(pair){
   pendingPick=null;spin=false;
   if(inline)bridge.transport('Space');
   else if(!previousTap.playing)toggle();
   else playing=false;
   sync();cameraChange();
 }else if(click&&scene&&activeModel().frame===target){
   const left=clamp(e.offsetX,0,canvas.clientWidth-1),top=clamp(e.offsetY,0,canvas.clientHeight-1);
   pendingPick={left,top,x:Math.floor(left*canvas.width/canvas.clientWidth),y:Math.floor(top*canvas.height/canvas.clientHeight)};
   playing=spin=false;sync();cameraChange();
 }
 releasePointer(e);
};
canvas.onpointercancel=canvas.onlostpointercapture=releasePointer;
canvas.addEventListener('wheel',e=>{e.preventDefault();scaleZoom(Math.exp(-e.deltaY*.0012));cameraChange()},{passive:false});
new ResizeObserver(cameraChange).observe(canvas);
window.addEventListener('pagehide',store);
if(location.protocol==='file:')$('download').hidden=true;
resetCamera();
if(editor.open()){showAxes=false;faceButtons[activeFace].click()}
sync();schedule();
if(inline)bridge.ready(()=>{
 target=bridge.at;
 $('frame').value=target;
 scene=null;pendingPick=null;
 schedule();
},viewKey,factor=>{scaleZoom(factor);cameraChange()});
else if(bridge)bridge.ready();
if(inline&&bridge.startRows){
 if(bridge.wholeChecker==='1'||bridge.wholeChecker==='0'){
   whole=bridge.wholeChecker==='1';
 }
 if(['all','even','odd'].includes(bridge.showPositions))positions=bridge.showPositions;
 if(Number.isInteger(bridge.checkerParts)&&bridge.checkerParts>=1&&bridge.checkerParts<=maxParts){
   parts=bridge.checkerParts;checker=parts>1;$('parts').value=parts;
 }
 mode='sierpinski';resetCamera();setGrowth(true);
 if(bridge.rayDots)showLines=true;
 if(bridge.frontRays){showDigits=true;setRayView(0,null,false)}
 else if(bridge.rayDots)refreshRays();
}
})();
