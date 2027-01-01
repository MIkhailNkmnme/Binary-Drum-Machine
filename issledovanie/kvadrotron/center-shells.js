// Кватроскоп I. Шесть квадратных пирамид с одной вершиной (0,0,0).
// Все координаты — центры клеток в рёбрах кубика. R = 0 означает только центр.
const CenterShells=(()=>{
 'use strict';
 const maxRadius=63,letters='ABCDEF';
 function state(saved={}){
  const radius=Number.isInteger(saved.radius)&&saved.radius>=0&&saved.radius<=maxRadius?saved.radius:0;
  const mask=Number.isInteger(saved.mask)&&saved.mask>=0&&saved.mask<=63?saved.mask:63;
  const hidden=new Set((Array.isArray(saved.hidden)?saved.hidden:[]).filter(n=>Number.isInteger(n)&&n>=0&&n<=radius));
  return {radius,mask,hidden,slice:saved.slice===true};
 }
 const size=r=>r?24*r*r+2:1;
 // Тот же ряд, что в fieldCubes. Начала C,D смещены по первой
 // поперечной оси, начала E,F — по второй. Внутри пары возможны наложения.
 function face(u,v,r){
  const first=(u+r)%2===0,second=(v+r)%2===0;
  if(first===second)return first?1:2;
  return first?(u<r?4:0)|(u>-r?8:0):(v<r?16:0)|(v>-r?32:0);
 }
 function members(x,y,z,r){
  return (Math.abs(y)===r?face(x,z,r):0)|
   (Math.abs(x)===r?face(y,z,r):0)|
   (Math.abs(z)===r?face(x,y,r):0);
 }
 function build({radius,mask,hidden,slice},colors,opaque=false){
  const cubes=[],styles=new Map();
  let count=0;
  // При сплошной непрозрачной внешней оболочке внутренние клетки
  // учитываются в числе занятых, но не требуют объектов для рисования.
  const closed=opaque&&mask===63&&!slice;
  for(let r=radius;r>=0&&mask;r--){
   if(hidden.has(r))continue;
   if(closed&&cubes.length){count+=size(r);continue}
   const band={first:r+1,last:r+1},phase=r%2+1;
   function add(x,y,z){
    const bits=members(x,y,z,r)&mask;
    if(!bits)return;
    let style=styles.get(bits);
    if(!style){
     const name=[...letters].filter((_,i)=>bits&(1<<i)).join('');
     const tint=name.length===1?colors[letters.indexOf(name)]:name==='CD'?'#ffa887':name==='EF'?'#e8ceff':'#ffcd65';
     style={name,tint};styles.set(bits,style);
    }
    cubes.push({x,y,z,bit:1,phase,band,shell:r,members:style.name,tint:style.tint});
    count++;
   }
   if(!r){add(0,0,0);continue}
   // Рёбра и углы принадлежат нескольким граням. Перечисляем каждый
   // центр один раз в порядке Y, X, Z, объединяя все его метки в members.
   for(const a of [-r,r]){
    if(!slice)for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++)add(x,a,z);
    const bound=slice?0:r-1;
    for(let y=-bound;y<=bound;y++){
     for(let z=-r;z<=r;z++)add(a,y,z);
     for(let x=1-r;x<r;x++)add(x,y,a);
    }
   }
  }
  return {cubes,count};
 }
 function mount(panel,changed){
  const get=id=>panel.querySelector('#sq-shell-'+id);
  const slots=get('list'),input=get('radius');
  let current=state();
  function sync(){
   const {radius,hidden,slice}=current;
   input.value=radius;
   get('minus').disabled=!radius;get('plus').disabled=radius===maxRadius;
   get('all').setAttribute('aria-pressed',String(!hidden.size));
   get('slice').setAttribute('aria-pressed',String(slice));
   if(slots.childElementCount!==radius+1){
    const group=document.createDocumentFragment();
    for(let r=0;r<=radius;r++){
     const b=document.createElement('button');
     b.type='button';b.dataset.shell=r;b.textContent=r;
     b.title=(r?'Оболочка '+r+' · '+size(r)+' кубиков':'Центральный кубик')+' · показать или скрыть';
     b.setAttribute('aria-label',r?'Оболочка '+r:'Центр');
     group.append(b);
    }
    slots.replaceChildren(group);
   }
   for(const b of slots.children)b.setAttribute('aria-pressed',String(!hidden.has(+b.dataset.shell)));
  }
  function commit(resize=false){sync();changed(resize)}
  function grow(n){
   if(!Number.isInteger(n)||n<0||n>maxRadius||n===current.radius){input.value=current.radius;return}
   current.radius=n;
   for(const r of current.hidden)if(r>n)current.hidden.delete(r);
   commit(true);
   slots.scrollLeft=slots.scrollWidth;
  }
  get('minus').onclick=()=>grow(current.radius-1);
  get('plus').onclick=()=>grow(current.radius+1);
  input.onchange=()=>grow(input.valueAsNumber);
  input.onfocus=()=>input.select();
  input.onkeydown=e=>{
   if(e.key==='Escape')input.value=current.radius;
   if(e.key==='Escape'||e.key==='Enter'){e.preventDefault();input.blur()}
  };
  get('all').onclick=()=>{current.hidden.clear();commit()};
  get('slice').onclick=()=>{current.slice=!current.slice;commit()};
  slots.onclick=e=>{
   const value=e.target.dataset.shell;
   if(value===undefined)return;
   const r=Number(value);
   if(!current.hidden.delete(r))current.hidden.add(r);
   commit();
  };
  sync();
  return {
   get current(){return current},
   toggle(i){current.mask^=1<<i;commit()},
   snapshot(){return {...current,hidden:[...current.hidden]}},
   restore(saved){current=state(saved);sync()}
  };
 }
 return {build,state,size,mount};
})();
if(typeof module!=='undefined')module.exports=CenterShells;
