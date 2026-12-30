'use strict';
// KvadroRhomb's adapter for the shared sequence editor. Every plane is on
// the same odd square lattice, before the common camera rotation.
function mountFourFind({view,heading,toggle,canvas,scheme,model,snapshot,restore,stop,draw,reveal,image}){
 const host=document.createElement('div');
 host.className='fk-finder';
 const root=host.attachShadow({mode:'open'});
 root.innerHTML='<link rel="stylesheet" href="../../_js/grozd.css?v=50">'+
  '<link rel="stylesheet" href="spiral.css?v=270">'+
  '<link rel="stylesheet" href="spiral-groups.css?v=264">'+
  '<style>#spiral{display:contents}#spiral #sp-find{pointer-events:auto}#spiral #sp-find[hidden]{display:none!important}</style>'+
  '<div id="spiral">'+kvSearchForm+'</div>';
 const dialog=root.querySelector('#spiral');
 dialog.querySelector('#sp-find-toggle').remove();
 view.append(host);
 // IDs 0 and 3 belong to the half-column source and the interleaved
 // two-bit reader in Spiral. These are all single-bit projections.
 const fields=[
  [1,'A',1],[2,'B',2],[5,'C',4],[6,'D',8],
  [7,'A⊕C',5],[8,'B⊕D',10],[9,'⊕4',15],[10,'ИЛИ',15]
 ];
 const labels=Object.fromEntries(fields.map(([id,name])=>[id,name]));
 const active=()=>({5:7,10:8,15:9}[model().xor]||10);
 const options=[['current','Текущее поле'],['every','Все поля'],...fields.map(([id,name])=>[id,
  id===9?'XOR · Все 4':id===10?'Наложение · ИЛИ':name])];
 const target=dialog.querySelector('#sp-target');
 function targets(id){
  if(id==='current')return [active()];
  if(id==='every')return [...new Set([active(),...fields.map(f=>f[0])])];
  return [+id];
 }
 function plane(id){
  const {ink,mask,w}=model(),channels=fields.find(f=>f[0]===id)[2];
  const values=new Int8Array(ink.length).fill(-1);
  const bits=Int8Array.from({length:16},(_,i)=>{
   const n=i&channels;
   return id===10?Number(!!n):(n^(n>>1)^(n>>2)^(n>>3))&1;
  });
  for(let i=0;i<values.length;i++)if(ink[i]&channels)values[i]=bits[mask[i]];
  return {values,width:w,height:w,scale:1};
 }
 // Cache only the present side length. Repeated rings have the same
 // centre-out order as the two routes of Spiral, including empty slots.
 let side=0,paths={};
 function spiralPath(field,{width:w},dir){
  if(w!==side){side=w;paths={}}
  paths.cw??=KvSearchSource.squarePath(w);
  if(dir==='cw')return paths.cw;
  return paths.ccw??=paths.cw.map(p=>(p%w)*w+Math.floor(p/w));
 }
 function frame(){
  const {rows,src,pivot,k,layers,xor}=snapshot();
  // Only fixed frame numbers identify a series. Live followers are
  // reconstructed from K so advancing the player keeps the same pass.
  for(const l of layers)if(l.follow!=='fixed')l.n=0;
  const series=JSON.stringify({rows,src,pivot,layers,xor});
  const name={pend:'ЛевПрав',pendR:'ПравЛев',romb:'Ромб-2'}[src];
  const title=name+' · ось '+pivot+' · '+(target.value==='every'?'Все поля':labels[targets(target.value)[0]]);
  return {state:['four',series],step:k,frameKey:k,title};
 }
 function paintHit(ctx,hit,points,selected,exporting){
  const {radius}=model(),m=ctx.getTransform(),u=Math.hypot(m.a,m.b);
  const size=exporting?1:Math.max(1,(selected?5:3)/u);
  ctx.save();ctx.setLineDash([]);ctx.globalAlpha=1;
  const color=selected?scheme.active:scheme.match;ctx.strokeStyle=color;
  ctx.lineWidth=Math.min(.3,(selected?3:1.5)/u);
  for(const [col,row] of points){
   const x=col-radius-size/2,y=row-radius-size/2;
   ctx.fillStyle=u<6?color:color+(selected?'4d':'38');
   ctx.fillRect(x,y,size,size);
   if(u>=6)ctx.strokeRect(x+.5*ctx.lineWidth,y+.5*ctx.lineWidth,size-ctx.lineWidth,size-ctx.lineWidth);
  }
  ctx.restore();
 }
 const search=createSpiralSearch(dialog,{
  appName:'Квадроромб',view,heading,toggle,fields:options,labels,targets,
  prefKey:'kvadrotron:four:search:v1',database:'kvadrotron-four-frames',filePrefix:'kvadroromb',
  plane,spiralPath,sierpinski:KvSearchSource.sierpinski,snapshot:frame,stop,draw,paintHit,image,
  restore(state,k){
   const record={...snapshot(),...JSON.parse(state[1]),k,view:undefined,pitch:null,pick:0};
   record.min=Math.min(record.min,record.src==='romb'?511:Math.max(2,record.rows));
   const valid=kvFour.decode(JSON.stringify(record));
   if(!valid)throw Error('Не удалось прочесть параметры кадра');
   restore(valid);
  },
  reveal(field,points){
   search.escape();
   reveal(points);
  }
 });
 const current=target.options[0];
 function update(){
  const label='Текущее · '+labels[active()];
  if(current.textContent!==label)current.textContent=label;
 }
 return {
  opened(){update();search.opened()},
  changed(){update();search.changed(0,false)},
  paint:search.paint,escape:search.escape,waiting:search.waiting,
  destroy(){search.destroy();host.remove()}
 };
}
