// Кватроскоп I. Шесть квадратных пирамид с одной вершиной (0,0,0).
// Все координаты — центры клеток в рёбрах кубика. Шаг 0 — один кубик или блок 2×2×2.
const CenterShells=(()=>{
 'use strict';
 const maxRadius=63,letters='ABCDEF';
 const clamp=(n,r)=>Math.max(-r,Math.min(r,n));
 const center=even=>even ? .5 : 0;
 const extent=({radius,even})=>radius+center(even);
 const side=state=>2*extent(state)+1;
 // В чётном кубе две середины. Точные полуцелые адреса сохраняют шаг 1.
 function sliceOffset(value,radius,even){
  const n=Number.isFinite(value)?value:0;
  const signed=(n<0?-1:1)*(Math.floor(Math.abs(n))+center(even));
  return clamp(signed,radius+center(even));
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
  const even=saved.even===true;
  const offset=sliceOffset(saved.offset,radius,even);
  const choices=parseCorners(saved.corners);
  const common=validCommon(saved.common,mask,choices);
  return {radius,even,mask,hidden,holes:saved.holes===true,includeOuter:saved.includeOuter===true,slice:saved.slice===true,axis,offset,choices,common,expanded:saved.expanded===true};
 }
 const size=(layer,even=false)=>{
  const r=layer+center(even);
  return r?24*r*r+2:1;
 };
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
 function build({radius,even,mask,hidden,holes=false,includeOuter=false,slice,axis,offset,choices,common},colors,opaque=false){
  const cubes=[],styles=new Map();
  let count=0;
  // При сплошной непрозрачной внешней оболочке внутренние клетки
  // учитываются в числе занятых, но не требуют объектов для рисования.
  const active=activeChoices(mask,choices);
  const required=active.reduce((bits,pick,i)=>bits|(pick<<(4*i)),0);
  const limited=active.some(pick=>pick!==0&&pick!==15);
  const byCorner=!!common&&required!==0;
  const membership=limited||byCorner?(u,v,r)=>directed(u,v,r,active,byCorner):face;
  // Раздвигаем восемь октантов на полребра. У ±0,5 общий исходный
  // адрес 0, поэтому выбор A–F и углов одинаков по обе стороны стыка.
  const mapFace=fn=>even?(u,v,r)=>fn(Math.trunc(u),Math.trunc(v),r-.5):fn;
  const onFace=mapFace(membership),fullFace=mapFace(face);
  const solid=mask===63&&!limited&&!common;
  if(holes?solid:!mask)return {cubes,count};
  const outer=holes&&!includeOuter?radius-1:radius;
  let enclosed=false;
  for(let layer=outer;layer>=0;layer--){
   const r=layer+center(even);
   if(hidden.has(layer)||slice&&r<Math.abs(offset))continue;
   if(enclosed&&(solid||!mask)){count+=size(layer,even);continue}
   const before=count;
   const band={first:layer+1,last:layer+1},phase=layer%2+1;
   // Когда работают все буквы, выбор углов влияет лишь на клетки
   // у рёбер. На расстоянии ≥4 от них даже со сдвигом старта C–F
   // все шесть соседей заняты, если обе соседние оболочки включены.
   const interior=opaque&&!slice&&!common&&mask===63&&limited&&layer<outer&&layer>=4&&
    !hidden.has(layer-1)&&!hidden.has(layer+1);
   function at(fn,x,y,z){
    return (Math.abs(y)===r?fn(x,z,r):0)|
     (Math.abs(x)===r?fn(y,z,r):0)|
     (Math.abs(z)===r?fn(x,y,r):0);
   }
   function add(x,y,z){
    if(interior&&Number(Math.abs(x)>r-4)+Number(Math.abs(y)>r-4)+Number(Math.abs(z)>r-4)===1){
     if(!holes)count++;
     return;
    }
    const hits=at(onFace,x,y,z);
    const selected=byCorner?letterMask(hits):hits&mask;
    const occupied=common==='all'?(byCorner?hits===required:selected===mask):
     common==='any'?!!(selected&(selected-1)):!!selected;
    // Дополнение берём после выбора углов и пересечений, только в
    // видимых слоях. Цвет границ восстанавливаем по полной сборке.
    if(occupied===holes)return;
    count++;
    if(enclosed)return;
    const bits=holes?(membership===face?hits:at(fullFace,x,y,z)):selected;
    let style=styles.get(bits);
    if(!style){
     const name=[...letters].filter((_,i)=>bits&(1<<i)).join('');
     const tint=name.length===1?colors[letters.indexOf(name)]:name==='CD'?'#ffa887':name==='EF'?'#e8ceff':'#ffcd65';
     style={name,tint};styles.set(bits,style);
    }
    const cell={x,y,z,bit:1,phase,band,shell:layer,members:style.name,tint:style.tint};
    if(holes)cell.hole=true;
    cubes.push(cell);
   }
   if(!r){add(0,0,0);continue}
   if(slice){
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
   if(opaque&&count-before===size(layer,even))enclosed=true;
  }
  return {cubes,count};
 }
 function mount(panel,changed,colors){
  const get=id=>panel.querySelector('#sq-shell-'+id);
  const slots=get('list'),input=get('radius');
  const axes=[...get('slice').querySelectorAll('[data-axis]')],groups=get('corners');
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
   const {radius,even,hidden,slice}=current;
   const limit=extent(current);
   pressed(get('odd'),!even);pressed(get('even'),even);
   input.title='Шаг от 0 до 63 · Начало — '+(even?'блок 2×2×2':'один кубик');
   input.value=radius;
   get('minus').disabled=!radius;get('plus').disabled=radius===maxRadius;
   get('all').setAttribute('aria-pressed',String(!hidden.size));
   const {axis,offset,choices,expanded}=current;
   for(const b of axes)pressed(b,slice&&axis===b.dataset.axis);
   pressed(get('volume'),!slice);
   get('back').disabled=!slice||offset<=-limit;
   get('forward').disabled=!slice||offset>=limit;
   get('zero').disabled=!slice||offset===center(even);
   get('zero').title=even?'Вернуться к +0,5. Соседний центральный срез слева на −0,5':'Вернуть срез в центр по выбранной оси';
   get('offset').textContent=slice?axis+'='+(offset>0?'+':'')+String(offset).replace('.',','):'—';
   groups.hidden=!expanded;
   pressed(get('holes'),current.holes);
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
   const toggle=get('directions');
   toggle.setAttribute('aria-expanded',String(expanded));
   toggle.textContent=total?'4 угла •':'4 угла';
   toggle.title='Буква включает или выключает четыре угла, номер переключает один угол · '+(selected.replaceAll('.',', ')||boards||'всё выключено');
   for(const [i,group] of [...groups.children].entries()){
    for(const [j,b] of [...group.children].entries()){
     pressed(b,!!(directions(current,i)&(1<<j)));
    }
   }
   if(slots.childElementCount!==radius+1||slots.dataset.even!==String(even)){
    slots.dataset.even=String(even);
    const group=document.createDocumentFragment();
    for(let r=0;r<=radius;r++){
     const b=document.createElement('button');
     b.type='button';b.dataset.shell=r;b.textContent=r;
     const core=even?'Центральный блок 2×2×2 · 8 кубиков':'Центральный кубик';
     b.title=(r?'Оболочка '+r+' · '+size(r,even)+' кубиков':core)+' · показать или скрыть';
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
  function parity(even){
   if(current.even===even)return;
   current.even=even;
   current.offset=sliceOffset(current.offset,current.radius,even);
   commit(true);
  }
  get('odd').onclick=()=>parity(false);
  get('even').onclick=()=>parity(true);
  function grow(n){
   if(!Number.isInteger(n)||n<0||n>maxRadius||n===current.radius){input.value=current.radius;return}
   current.radius=n;current.offset=clamp(current.offset,extent(current));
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
  get('holes').onclick=()=>{current.holes=!current.holes;commit()};
  get('outer').onclick=()=>{current.includeOuter=!current.includeOuter;commit()};
  get('all').onclick=()=>{current.hidden.clear();commit()};
  for(const b of axes)b.onclick=()=>{
   current.axis=b.dataset.axis;current.slice=true;commit();
  };
  get('volume').onclick=()=>{current.slice=false;commit()};
  get('back').onclick=()=>{current.offset--;commit()};
  get('forward').onclick=()=>{current.offset++;commit()};
  get('zero').onclick=()=>{current.offset=center(current.even);commit()};
  get('directions').onclick=()=>{current.expanded=!current.expanded;sync();changed(false,true)};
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
 return {build,state,size,side,extent,mount,directions,toggleDirection};
})();
if(typeof module!=='undefined')module.exports=CenterShells;
