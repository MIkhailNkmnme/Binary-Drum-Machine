// Кватроскоп I. Шесть квадратных пирамид с одной вершиной (0,0,0).
// Все координаты — центры клеток в рёбрах кубика. Шаг 0 — один кубик или блок 2×2×2 либо 3×3×3 с тремя проходами.
const CenterShells=(()=>{
 'use strict';
 const maxRadius=63,letters='ABCDEF';
 const clamp=(n,r)=>Math.max(-r,Math.min(r,n));
 const center=even=>even ? .5 : 0;
 // Грани исходной ячейки n лежат в n ± 1/2. В удвоенной сетке
 // её центры 2n ± 1/2, границы 2n ± 1. Общий центр остаётся нулём.
 const parent=v=>Math.floor((v+1)/2);
 const factor=s=>s.menger?3:s.even?2:1;
 const extent=s=>factor(s)*(s.radius+.5)-.5;
 // В каждом блоке 3³ убираем центры шести граней и общий центр.
 // Остаток 0 означает среднюю координату и при отрицательном адресе.
 const third=v=>Math.floor((v+1)/3);
 const tunnel=(x,y,z)=>Number(x%3===0)+Number(y%3===0)+Number(z%3===0)>=2;
 const side=state=>2*extent(state)+1;
 // В чётном кубе две середины. Точные полуцелые адреса сохраняют шаг 1.
 function sliceOffset(value,s){
  const n=Number.isFinite(value)?value:0;
  const signed=(n<0?-1:1)*(Math.floor(Math.abs(n))+center(s.even));
  return clamp(signed,extent(s));
 }
 // Отсечение идёт по граням, одиночный слой — по центрам.
 // В нечётном кубе ближайшая грань оставляет центральный кубик видимым.
 const cutCenter=({cut,even})=>cut==='eq'?center(even):even?0:cut==='gt'?-.5:.5;
 const cutLimit=s=>extent(s)+(s.cut==='eq'?0:.5);
 function position(s,value){
  if(s.cut==='eq')return sliceOffset(value,s);
  const limit=cutLimit(s);
  return Number.isFinite(value)&&Number.isInteger(value+limit)?clamp(value,limit):cutCenter(s);
 }
 // Храним исходное сечение, чтобы при смене сетки не накапливать округления.
 // Если плоскость попала внутрь ячейки, оставляем эту ячейку целой.
 function switchParity(s,next=s.even?1:2){
  const previous=factor(s);
  if(previous===next)return;
  if(s.slice&&!Number.isFinite(s.fineOffset)){
   s.fineOffset=s.offset;s.fineScale=previous;
  }
  s.even=next===2;s.menger=next===3;
  if(!s.slice){
   s.offset=cutCenter(s);delete s.fineOffset;delete s.fineScale;
   return;
  }
  const v=s.fineOffset*next/(s.fineScale||2);
  const bias=center(s.even);
  const snapped=s.cut==='eq'?Math.floor(v+.5-bias)+bias:
   (s.cut==='lt'?Math.ceil:Math.floor)(v+.5-bias)-.5+bias;
  s.offset=clamp(snapped,cutLimit(s));
 }
 const origins=[[0,0],[0,0],[-1,0],[1,0],[0,-1],[0,1]];
 function parseCorners(value){
  const choices=Array(6).fill(0);
  for(const name of String(value||'').split('.')){
   if(/^[A-F][1-4]$/.test(name))choices[letters.indexOf(name[0])]|=1<<(Number(name[1])-1);
  }
  // Выбор всех четырёх углов вручную участвует в сравнении.
  // Включение буквой возвращает целую шахматку без явного выбора.
  return choices;
 }
 function cornerNames(choices){
  const names=[];
  choices.forEach((bits,i)=>{
   for(let j=0;j<4;j++)if(bits&(1<<j))names.push(letters[i]+(j+1));
  });
  return names.join('.');
 }
 function activeChoices(mask,choices){
  return choices.map((bits,i)=>mask&(1<<i)?bits:0);
 }
 // У включённой целиком буквы choices=0, у выключенной сброшен бит mask.
 function directions({mask,choices},i){
  return mask&(1<<i)?choices[i]||15:0;
 }
 function toggleDirection(current,i,corner){
  const bits=directions(current,i);
  if(corner===undefined){
   if(bits===15)current.mask&=~(1<<i);
   else current.mask|=1<<i;
   current.choices[i]=0;
  }else{
   const next=bits^(1<<corner);
   if(next)current.mask|=1<<i;
   else current.mask&=~(1<<i);
   current.choices[i]=next;
  }
  current.common=validCommon(current.common,current.mask,current.choices);
 }
 // Если включены только буквы, сравниваем целые шахматки.
 // Если выбраны углы, сравнение ограничено именно этими направлениями.
 function comparisonHint(mask,active){
  if(!(mask&(mask-1)))return 'Включите две буквы A–F';
  return active.filter(Boolean).length===1?'Добавьте угол другой буквы':'';
 }
 function validCommon(common,mask,choices){
  if(common!=='any'&&common!=='all')return '';
  return comparisonHint(mask,activeChoices(mask,choices))?'':common;
 }
 function state(saved={}){
  const radius=Number.isInteger(saved.radius)&&saved.radius>=0&&saved.radius<=maxRadius?saved.radius:0;
  const mask=Number.isInteger(saved.mask)&&saved.mask>=0&&saved.mask<=63?saved.mask:63;
  const hidden=new Set((Array.isArray(saved.hidden)?saved.hidden:[]).filter(n=>Number.isInteger(n)&&n>=0&&n<=radius));
  const axis=['X','Y','Z'].includes(saved.axis)?saved.axis:'Y';
  const menger=saved.menger===true,even=!menger&&saved.even===true;
  // До v0.300 сохранённый срез всегда означал один слой.
  const cut=['lt','gt','eq'].includes(saved.cut)?saved.cut:saved.slice?'eq':'gt';
  const offset=position({radius,even,menger,cut},saved.offset);
  const choices=parseCorners(saved.corners);
  const common=validCommon(saved.common,mask,choices);
  return {radius,even,menger,mask,hidden,outline:saved.outline===true,holes:saved.holes===true,contacts:saved.contacts===true,includeOuter:saved.includeOuter===true,slice:saved.slice===true,axis,offset,cut,fineOffset:saved.fineOffset,fineScale:[1,2,3].includes(saved.fineScale)?saved.fineScale:undefined,choices,common};
 }
 const shellSize=r=>r?24*r*r+2:1;
 const size=(layer,even=false,menger=false)=>shellSize(layer)*(menger?20:even?8:1);
 // Тот же ряд, что в fieldCubes. Начала C,D смещены по первой
 // поперечной оси, начала E,F — по второй. Внутри пары возможны наложения.
 function face(u,v,r){
  const first=(u+r)%2===0,second=(v+r)%2===0;
  if(first===second)return first?1:2;
  return first?(u<r?4:0)|(u>-r?8:0):(v<r?16:0)|(v>-r?32:0);
 }
 // Как в «4 центра», каждый угол даёт дочернюю пирамиду. Вершина
 // самой шахматки общая. Координаты отсчитываем от её собственного старта.
 function directed(u,v,r,choices,common){
  let bits=face(u,v,r),hits=0;
  for(let pending=bits;pending;pending&=pending-1){
   const i=31-Math.clz32(pending&-pending),pick=choices[i],depth=r-(i?1:0);
   if(!pick)continue;
   const x=u-origins[i][0],z=v-origins[i][1];
   // Внутренние клетки входят в обе половины по своей оси.
   const horizontal=x===-depth?5:x===depth?10:15;
   const vertical=z===-depth?3:z===depth?12:15;
   const overlap=depth?pick&horizontal&vertical:pick;
   if(!overlap)bits&=~(1<<i);
   // По четыре бита на букву. На стыках граней объединяем направления
   // до проверки «У всех», не считая один угол дважды.
   hits|=overlap<<(4*i);
  }
  return common?hits:bits;
 }
 function letterMask(hits){
  let bits=0;
  for(let i=0;hits;i++,hits>>>=4)if(hits&15)bits|=1<<i;
  return bits;
 }
 function build({radius,even,menger=false,mask,hidden,holes=false,contacts=false,includeOuter=false,slice,axis,offset,cut='eq',choices,common},colors,opaque=false){
  const cubes=[],styles=new Map();
  let count=0;
  // При сплошной непрозрачной внешней оболочке внутренние клетки
  // учитываются в числе занятых, но не требуют объектов для рисования.
  const active=activeChoices(mask,choices);
  const required=active.reduce((bits,pick,i)=>bits|(pick<<(4*i)),0);
  const limited=active.some(pick=>pick!==0&&pick!==15);
  const byCorner=!!common&&required!==0;
  const membership=limited||byCorner?(u,v,r)=>directed(u,v,r,active,byCorner):face;
  const solid=!menger&&mask===63&&!limited&&!common;
  const layerOf=menger?third:even?parent:r=>r;
  if(holes?solid:!mask)return {cubes,count};
  function at(fn,x,y,z,r){
   // Сначала определяем исходную ячейку по всем трём осям.
   // На ребре все части наследуют одно объединение меток.
   if(even||menger){x=layerOf(x);y=layerOf(y);z=layerOf(z)}
   return (Math.abs(y)===r?fn(x,z,r):0)|
    (Math.abs(x)===r?fn(y,z,r):0)|
    (Math.abs(z)===r?fn(x,y,r):0);
  }
  function selection(hits){
   const selected=byCorner?letterMask(hits):hits&mask;
   if(common==='all'&&(byCorner?hits!==required:selected!==mask))return 0;
   if(common==='any'&&!(selected&(selected-1)))return 0;
   return selected;
  }
  function material(bits){
   let style=styles.get(bits);
   if(!style){
    const name=[...letters].filter((_,i)=>bits&(1<<i)).join('');
    const tint=name.length===1?colors[letters.indexOf(name)]:name==='CD'?'#ffa887':name==='EF'?'#e8ceff':'#ffcd65';
    style={name,tint};styles.set(bits,style);
   }
   return style;
  }
  // Срез и «С оболочкой» ограничивают набор дырок. Для окраски
  // контактов берём соседей во всём кубе, пропуская скрытые слои.
  const contactsByMask=new Map();
  function neighbor(x,y,z){
   const r=Math.max(Math.abs(x),Math.abs(y),Math.abs(z));
   const layer=layerOf(r);
   return layer>radius||hidden.has(layer)||menger&&tunnel(x,y,z)?0:selection(at(membership,x,y,z,layer));
  }
  function contactColors(x,y,z){
   // Шесть масок по шесть бит помещаются в точное целое Number.
   // Грани идут парами −X, +X, −Y, +Y, −Z, +Z.
   const bits=[neighbor(x-1,y,z),neighbor(x+1,y,z),neighbor(x,y-1,z),
    neighbor(x,y+1,z),neighbor(x,y,z-1),neighbor(x,y,z+1)];
   let key=0;
   for(const n of bits)key=key*64+n;
   if(!contactsByMask.has(key))contactsByMask.set(key,bits.map(n=>n?material(n).tint:null));
   return contactsByMask.get(key);
  }
  const outer=holes&&!includeOuter?radius-1:radius;
  const single=slice&&cut==='eq',clip=slice&&!single;
  const sign=cut==='gt'?1:-1;
  let enclosed=false;
  // В чётном варианте один шаг роста добавляет две тонкие оболочки.
  const outside=extent({radius:outer,even,menger});
  for(let r=outside;r>=0;r--){
   const layer=layerOf(r);
   if(hidden.has(layer)||single&&r<Math.abs(offset)||clip&&r<=sign*offset)continue;
   if(enclosed&&(solid||!mask)){count+=shellSize(r);continue}
   const before=count;
   const band={first:layer+1,last:layer+1},phase=layer%2+1;
   // Когда работают все буквы, выбор углов влияет лишь на клетки
   // у рёбер. На расстоянии ≥4 от них даже со сдвигом старта C–F
   // все шесть соседей заняты, если обе соседние оболочки включены.
   const margin=even?9:4;
   const interior=!menger&&opaque&&!slice&&!common&&mask===63&&limited&&layer<outer&&layer>=4&&
    !hidden.has(layer-1)&&!hidden.has(layer+1);
   // Под непрозрачной оболочкой сохраняем открытую грань сечения.
   // Пропускаем только клетки, закрытые со всех шести сторон.
   const buried=clip&&opaque&&(solid||!mask)&&r<outside&&
    !hidden.has(layerOf(r+1))&&!hidden.has(layerOf(r-1));
   function add(x,y,z){
    if(clip){
     const distance=sign*((axis==='X'?x:axis==='Y'?y:z)-offset);
     if(distance<=0)return;
     if(buried&&distance>.5){count++;return}
    }
    if(interior&&Number(Math.abs(x)>r-margin)+Number(Math.abs(y)>r-margin)+Number(Math.abs(z)>r-margin)===1){
     if(!holes)count++;
     return;
    }
    const gap=menger&&tunnel(x,y,z);
    if(gap&&!holes)return;
    const hits=at(membership,x,y,z,layer),selected=gap?0:selection(hits);
    if(!!selected===holes)return;
    count++;
    if(enclosed)return;
    const style=material(holes?(membership===face?hits:at(face,x,y,z,layer)):selected);
    const cell={x,y,z,bit:1,phase,band,shell:layer,members:style.name,tint:style.tint};
    if(holes)cell.hole=true;
    if(holes&&contacts)cell.contacts=contactColors(x,y,z);
    cubes.push(cell);
   }
   if(!r){add(0,0,0);continue}
   if(single){
    const point=(u,v)=>{
     if(axis==='X')add(offset,u,v);
     else if(axis==='Y')add(u,offset,v);
     else add(u,v,offset);
    };
    // Пересечение с оболочкой — целая грань или квадратная рамка.
    if(Math.abs(offset)===r){
     for(let u=-r;u<=r;u++)for(let v=-r;v<=r;v++)point(u,v);
    }else for(const a of [-r,r]){
     for(let t=-r;t<=r;t++)point(a,t);
     for(let t=1-r;t<r;t++)point(t,a);
    }
    continue;
   }
   // Рёбра и углы принадлежат нескольким граням. Перечисляем каждый
   // центр один раз в порядке Y, X, Z, объединяя все его метки в members.
   for(const a of [-r,r]){
    for(let x=-r;x<=r;x++)for(let z=-r;z<=r;z++)add(x,a,z);
    for(let y=1-r;y<r;y++){
     for(let z=-r;z<=r;z++)add(a,y,z);
     for(let x=1-r;x<r;x++)add(x,y,a);
    }
   }
   if(!clip&&opaque&&count-before===shellSize(r))enclosed=true;
  }
  return {cubes,count};
 }
 // Внешние плоскости куба лежат на полребра дальше крайних центров.
 function edges(s){
  const r=side(s)/2,fixed=s.slice&&s.cut==='eq'?'XYZ'.indexOf(s.axis):-1,lines=[];
  for(let i=0;i<3;i++){
   if(i===fixed)continue;
   const j=(i+1)%3,k=(i+2)%3;
   for(const a of j===fixed?[s.offset]:[-r,r])for(const b of k===fixed?[s.offset]:[-r,r]){
    const p=[];
    p[i]=-r;p[j]=a;p[k]=b;
    const q=p.slice();q[i]=r;
    lines.push([p,q]);
   }
  }
  return lines;
 }
 function drawOutline(c,s,axes,ox,oy,scale){
  const front=new Path2D(),back=new Path2D();
  const project=p=>[ox,oy].map((v,i)=>v+scale*(p[0]*axes[0][i]+p[1]*axes[1][i]+p[2]*axes[2][i]));
  for(const [p,q] of edges(s)){
   const rear=(!s.slice||s.cut!=='eq')&&p.every((v,i)=>v!==q[i]||v*axes[i][2]<0);
   const path=rear?back:front;
   path.moveTo(...project(p));path.lineTo(...project(q));
  }
  c.save();c.lineCap='round';c.lineJoin='round';
  for(const path of [back,front]){
   c.setLineDash(path===back?[5,5]:[]);
   c.globalAlpha=path===back ? .64 : 1;
   c.lineWidth=3.5;c.strokeStyle='#101820';c.stroke(path);
   c.lineWidth=1.7;c.strokeStyle='#ffe08a';c.stroke(path);
  }
  c.restore();
 }
 // Внутренний контур совпадает с габаритами сечения. Внешняя
 // рамка выступает за куб. С обратной стороны виден пунктир.
 function drawPlane(c,s,axes,ox,oy,scale){
  const i='XYZ'.indexOf(s.axis),j=(i+1)%3,k=(i+2)%3;
  const x=ox+scale*s.offset*axes[i][0],y=oy+scale*s.offset*axes[i][1];
  const rear=axes[i][2]*(s.cut==='gt'?1:-1)>0;
  const r=side(s)*scale/2;
  function square(radius){
   const path=new Path2D();
   for(const [u,v] of [[-1,-1],[1,-1],[1,1],[-1,1]]){
    path.lineTo(x+radius*(u*axes[j][0]+v*axes[k][0]),y+radius*(u*axes[j][1]+v*axes[k][1]));
   }
   path.closePath();
   return path;
  }
  const frame=square(r+Math.min(18,Math.max(7,r*.08)));
  c.save();
  c.lineJoin='round';
  c.fillStyle=rear?'#ffcd6510':'#ffcd6526';c.fill(frame);
  c.setLineDash(rear?[6,5]:[]);
  c.lineWidth=3.5;c.strokeStyle='#101820bd';c.stroke(frame);
  c.lineWidth=1.8;c.strokeStyle='#ffcd65';c.stroke(frame);
  c.lineWidth=1;c.strokeStyle='#ffdf94';c.stroke(square(r));
  c.restore();
 }
 function mount(panel,changed,colors){
  const get=id=>panel.querySelector('#sq-shell-'+id);
  const slots=get('list'),input=get('radius');
  const axes=[...get('slice').querySelectorAll('[data-axis]')],groups=get('corners');
  const cuts=get('slice').querySelectorAll('[data-cut]');
  let current=state();
  const filters={any:get('any'),all:get('all-selected')};
  const cornerTitles={any:filters.any.title,all:filters.all.title};
  const boardTitles={
   any:'Оставить кубики хотя бы двух включённых шахматок. Повторное нажатие снимает фильтр',
   all:'Оставить кубики, общие для всех включённых шахматок. Повторное нажатие снимает фильтр'
  };
  const pressed=(b,on)=>b.setAttribute('aria-pressed',String(on));
  for(const [i,letter] of [...letters].entries()){
   const group=document.createElement('div');
   group.setAttribute('role','group');group.setAttribute('aria-label','Углы '+letter);
   group.style.setProperty('--c',colors[i]);
   for(let j=1;j<=4;j++){
    const b=document.createElement('button');
    b.type='button';b.textContent=letter+j;
    b.title=letter+j+' · '+['левый верхний','правый верхний','левый нижний','правый нижний'][j-1]+' угол на каждой грани';
    b.onclick=()=>toggle(i,j-1);
    group.append(b);
   }
   groups.append(group);
  }
  function sync(){
   const {radius,even,menger,hidden,slice}=current;
   const limit=cutLimit(current);
   pressed(get('odd'),!even&&!menger);pressed(get('even'),even);pressed(get('menger'),menger);
   input.title='Шаг от 0 до 63 · Начало — '+(menger?'блок 3×3×3 · 20 кубиков':even?'блок 2×2×2':'один кубик');
   input.value=radius;
   get('minus').disabled=!radius;get('plus').disabled=radius===maxRadius;
   get('all').setAttribute('aria-pressed',String(!hidden.size));
   const {axis,offset,choices,cut}=current;
   for(const b of axes)pressed(b,slice&&axis===b.dataset.axis);
   pressed(get('volume'),!slice);
   get('back').disabled=!slice||offset<=-limit;
   get('forward').disabled=!slice||offset>=limit;
   for(const b of cuts){
    b.disabled=!slice;
    pressed(b,slice&&b.dataset.cut===cut);
   }
   get('zero').disabled=!slice||offset===cutCenter(current);
   get('zero').title=cut==='eq'?(even?'Вернуться к слою +0,5':'Показать центральный слой'):
    even?'Вернуть плоскость в центр':'Вернуть плоскость к грани центрального кубика, оставив его видимым';
   const relation={eq:'=',lt:'<',gt:'>'}[cut];
   get('offset').textContent=slice?axis+relation+(offset>0?'+':'')+String(offset).replace('.',','):'—';
   pressed(get('outline'),current.outline);
   pressed(get('holes'),current.holes);
   get('contacts').hidden=!current.holes;
   pressed(get('contacts'),current.contacts);
   get('outer').hidden=!current.holes;
   pressed(get('outer'),current.includeOuter);
   const active=activeChoices(current.mask,choices);
   const selected=cornerNames(active),total=active.filter(Boolean).length;
   const boards=[...letters].filter((_,i)=>current.mask&(1<<i)).join('');
   const hint=comparisonHint(current.mask,active);
   const filterTitles=total?cornerTitles:boardTitles;
   for(const [kind,b] of Object.entries(filters)){
    b.disabled=!!hint;
    b.title=hint||filterTitles[kind];
    pressed(b,current.common===kind);
   }
   const note=get('selection');
   note.textContent=hint||(total?'Углов '+selected.split('.').length+' · Шахматок '+total:'Шахматки '+boards);
   note.title=hint||(total?selected.replaceAll('.',', '):'Сравниваются целые шахматки '+boards);
   for(const [i,group] of [...groups.children].entries()){
    for(const [j,b] of [...group.children].entries()){
     pressed(b,!!(directions(current,i)&(1<<j)));
    }
   }
   if(slots.childElementCount!==radius+1||slots.dataset.factor!==String(factor(current))){
    slots.dataset.factor=String(factor(current));
    const group=document.createDocumentFragment();
    for(let r=0;r<=radius;r++){
     const b=document.createElement('button');
     b.type='button';b.dataset.shell=r;b.textContent=r;
     const core=menger?'Блок 3×3×3 · 20 кубиков':even?'Центральный блок 2×2×2 · 8 кубиков':'Центральный кубик';
     b.title=(r?'Оболочка '+r+' · '+size(r,even,menger)+' кубиков':core)+' · показать или скрыть';
     b.setAttribute('aria-label',r?'Оболочка '+r:'Центр');
     group.append(b);
    }
    slots.replaceChildren(group);
   }
   for(const b of slots.children)b.setAttribute('aria-pressed',String(!hidden.has(+b.dataset.shell)));
  }
  function toggle(i,corner){toggleDirection(current,i,corner);commit()}
  function commit(resize=false){
   sync();changed(resize);
  }
  for(const [kind,b] of Object.entries(filters))b.onclick=()=>{
   current.common=current.common===kind?'':kind;commit();
  };
  function parity(next){
   const previous=factor(current);
   if(previous===next)return;
   switchParity(current,next);
   sync();changed(false,false,previous/next);
  }
  get('odd').onclick=()=>parity(1);
  get('even').onclick=()=>parity(2);
  get('menger').onclick=()=>parity(3);
  function grow(n){
   if(!Number.isInteger(n)||n<0||n>maxRadius||n===current.radius){input.value=current.radius;return}
   current.radius=n;current.offset=clamp(current.offset,cutLimit(current));
   delete current.fineOffset;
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
  get('outline').onclick=()=>{current.outline=!current.outline;sync();changed(false,true)};
  get('holes').onclick=()=>{current.holes=!current.holes;commit()};
  get('contacts').onclick=()=>{current.contacts=!current.contacts;commit()};
  get('outer').onclick=()=>{current.includeOuter=!current.includeOuter;commit()};
  get('all').onclick=()=>{current.hidden.clear();commit()};
  for(const b of axes)b.onclick=()=>{
   current.axis=b.dataset.axis;current.slice=true;commit();
  };
  for(const b of cuts)b.onclick=()=>{
   const next=b.dataset.cut;
   if(next===current.cut)return;
   // Смена стороны сохраняет плоскость. «=» берёт прилегающий слой.
   if(next==='eq')current.offset=clamp(current.offset+(current.cut==='gt' ? .5 : -.5),extent(current));
   else if(current.cut==='eq')current.offset+=next==='gt'?-.5:.5;
   delete current.fineOffset;
   current.cut=next;commit();
  };
  get('volume').onclick=()=>{current.slice=false;commit()};
  function move(offset){
   delete current.fineOffset;
   current.offset=offset;commit();
  }
  get('back').onclick=()=>move(current.offset-1);
  get('forward').onclick=()=>move(current.offset+1);
  get('zero').onclick=()=>move(cutCenter(current));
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
   toggle,
   snapshot(){const {choices,...saved}=current;return {...saved,corners:cornerNames(choices),hidden:[...current.hidden]}},
   restore(saved){current=state(saved);sync()}
  };
 }
 return {build,state,size,side,extent,mount,directions,toggleDirection,switchParity,edges,drawOutline,drawPlane};
})();
if(typeof module!=='undefined')module.exports=CenterShells;
