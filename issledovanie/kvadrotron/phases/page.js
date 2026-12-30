'use strict';
const byId=id=>document.getElementById(id);
const {views,spiral}=PhaseViews;
const link=url=>new URL(url,new URL('../',location.href)).href;
for(const a of document.querySelectorAll('[data-view]'))a.href=link(views[a.dataset.view]);
byId('panel').href=link(views.frame.replace('phaseMap=full','phaseMap=1&abcd=1&phaseMenu=1'));
byId('search2d').href=link(spiral('pack-between16','center',1,9).replace('phaseMap=full','phaseMap=0&find=open&phaseMenu=1'));
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
 const img=byId('scene'),key=b.dataset.mode;
 img.src=img.parentElement.href=key+'.png';
 img.alt='Кадр 1296 '+(key==='tight'?'вплотную':'с подписями');
 byId('open').href=link(views[key]);
 for(const button of document.querySelectorAll('[data-mode]'))button.setAttribute('aria-pressed',button===b);
};
function gallery(id,items){
 for(const [key,text] of items){
  const card=document.createElement('figure');
  card.innerHTML='<a class="zoom" href="'+key+'.png"><img loading="lazy" width="562" height="392" src="'+key+'.png" alt="'+text+'"></a><figcaption><a href="'+link(views[key])+'">'+text+' ↗</a></figcaption>';
  byId(id).append(card);
 }
}
gallery('volumeViews',[['pyramid','A–F · 35 кубиков'],['four','4 центра · 34 кубика'],['many','16 фаз · 25 кубиков']]);
gallery('compare',[['union','Вместе · 32'],['shared','Общие ≥2 · 18'],['all','У всех · 10']]);
const dialog=document.querySelector('dialog');
for(const a of document.querySelectorAll('.zoom'))a.onclick=e=>{
 if(e.ctrlKey||e.metaKey||e.shiftKey)return;
 e.preventDefault();
 const img=dialog.querySelector('img');
 img.src=a.href;img.alt=a.firstElementChild.alt;dialog.showModal();
};
dialog.onclick=()=>dialog.close();
const P=SpiralPhases;
function map(kind){
 const half=kind.startsWith('between');
 const tiles=P.tiles(9,'pack-'+kind,half?1:0,'all','both');
 const groups=new Map();
 for(const {name,tile} of P.slots(tiles,kind,true).items){
  const x=half?tile.cx2/2-4:tile.root%9-4,y=half?tile.cy2/2-4:Math.floor(tile.root/9)-4;
  const key=x+','+y;
  if(!groups.has(key))groups.set(key,{x,y,names:[]});
  groups.get(key).names.push(name);
 }
 const points=byId('points'),list=[...groups.values()];
 const xs=list.map(v=>v.x),ys=list.map(v=>v.y);
 const xmin=Math.min(...xs),ymin=Math.min(...ys);
 const cols=Math.max(...xs)-xmin+1,rows=Math.max(...ys)-ymin+1;
 points.replaceChildren();points.classList.toggle('half',half);
 points.style.setProperty('--cols',cols);points.style.setProperty('--rows',rows);
 let initial;
 for(const {x,y,names} of list){
  const b=document.createElement('button');
  b.dataset.number=b.textContent=names.length;b.title=names.join(' = ');b.setAttribute('aria-label',b.title);
  b.style.gridArea=(y-ymin+1)+' / '+(x-xmin+1);
  b.className=names.every(n=>n.startsWith('A'))?'a':names.every(n=>n.startsWith('B'))?'b':'ab';
  b.onclick=()=>{
   for(const other of points.children)other.setAttribute('aria-pressed',other===b);
   byId('position').textContent=(half?'Стык':'Ячейка')+' ('+x+', '+y+')';
   byId('names').textContent=b.title;
   byId('explain').textContent=(names.length===1?'Сюда ведёт один путь. ':'У этих обозначений один центр. ')+(half?'Ромб стоит в углу четырёх ячеек.':'Круг стоит в центре ячейки.');
  };
  points.append(b);
  if(!initial||names.length>+initial.textContent)initial=b;
 }
 initial.click();
 byId('amount').textContent='Подписей '+list.reduce((n,g)=>n+g.names.length,0)+'　/　Центров '+groups.size;
 byId('inspect').href=link(spiral('pack-'+kind,'both',half?1:0,9));
 for(const b of byId('kinds').children)b.setAttribute('aria-pressed',b.dataset.kind===kind);
}
for(const b of byId('kinds').children)b.onclick=()=>map(b.dataset.kind);
map('abcd16');
// Same source, path and sign convention as indexA in the player.
const stream=KvSearchSource.sierpinski('serp90',256).join('');
const path=KvSearchSource.squarePath(257),field=new Int8Array(path.length).fill(-1);
for(let i=0;i<stream.length;i++)field[path[i]]=Number(stream[(i+1296)%stream.length]);
function count(kind,target){
 const tiles=P.tiles(257,kind,0,'all','both');
 tiles.sort((a,b)=>Number(a.origin==='С')-Number(b.origin==='С')||a.root-b.root);
 for(const t of tiles){
  const n=[0,0,0];
  for(let j=0;j<t.h;j++)for(let i=0;i<t.w;i++){
   const p=t.at(i,j);if(p>=0)n[1+field[p]]++;
  }
  const tr=document.createElement('tr');
  const cells=[P.label(t.id).replaceAll('/',' / ')];
  if(kind==='pack-abcd16')cells.push('('+t.root%257+', '+Math.floor(t.root/257)+')');
  cells.push(n[0]+n[1]+n[2],n[2],n[1],n[0]);
  for(const [index,v] of cells.entries()){
   const td=document.createElement(index?'td':'th');
   td.textContent=typeof v==='number'?v.toLocaleString('ru-RU'):v;
   tr.append(td);
  }
  byId(target).append(tr);
 }
}
count('pack-root','balance');count('pack-abcd16','totals');
