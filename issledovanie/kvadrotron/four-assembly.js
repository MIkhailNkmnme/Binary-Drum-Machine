// Целочисленные координаты исходного поля, до поворота камеры и фильтров.
'use strict';
const FourAssembly=(()=>{
 const directions=[[0,-1],[1,0],[0,1],[-1,0]];
 const pairs=[[0,2,1,3],[0,1,2,3],[0,3,2,1]];
 const permute=a=>a.length?a.flatMap(q=>permute(a.filter(i=>i!==q)).map(p=>[q,...p])):[[]];
 const orders=permute([0,1,2,3]);

 // Each side owns its open 90° sector. The first row with ones on both
 // flanks outside the expanding triangle belongs to the surrounding field.
 const depth=4;
 function perimeter(model,bit,index,tips,center){
  if(tips.includes(null)||bit(center)===1)return null;
  const sides=[];
  for(let q=0;q<4;q++){
   const read=(d,t)=>bit(index(q,d-tips[q],t));
   const rows=[];
   let start=0,edge=0;
   for(let d=1;d<=model.radius;d++){
    let l=1-d,r=d-1;
    while(l<=r&&read(d,l)!==1)l++;
    if(l>r&&!start)continue;
    while(r>=l&&read(d,r)!==1)r--;
    if(!start)start=d;
    const offset=d-start;
    if(l< -offset&&r>offset){edge=d;break}
    // Include the actual extremities too, even for a two-cell tip or a
    // staggered edge. Neither the axis nor the source indices are moved.
    rows.push([Math.min(-offset,l),Math.max(offset,r)]);
   }
   if(!edge||edge<=tips[q]||edge+depth-1>model.radius)return null;
   sides.push({start,edge,rows});
  }
  for(let q=0;q<4;q++){
   const s=sides[q];
   // Stop at the ends of the inner side. The four outer corner blocks
   // are outside both spans and are not counted twice.
   s.left=1-sides[(q+3)%4].edge;
   s.right=sides[(q+1)%4].edge-1;
   s.width=s.right-s.left+1;
   if(s.rows.some(([l,r])=>l<s.left||r>s.right))return null;
  }
  return sides;
 }

 // The four full-width rows stay attached to their respective bases.
 // With two sides on a board their original axes and outer edges line up.
 function withSides(field,order,flips,joined=false){
  const {rim,bit,index,tips}=field;
  if(!rim)throw RangeError('Периметр не найден');
  const boards=[],totals=[0,0,0];
  const size=joined?2:1;
  for(let k=0;k<4;k+=size){
   const parts=order.slice(k,k+size);
   const sign=parts.map((q,i)=>(flips&(1<<q)?-1:1)*(joined&&!i?-1:1));
   const extent=dir=>Math.max(...parts.map((q,i)=>dir*sign[i]>0?rim[q].right:-rim[q].left));
   const mid=extent(-1),w=mid+1+extent(1);
   const heights=parts.map(q=>rim[q].rows.length+depth);
   const h=heights.reduce((sum,n)=>sum+n,0),board=grid(w,h,parts);
   boards.push(board);
   parts.forEach((q,i)=>{
    const s=rim[q];
    for(let r=0;r<heights[i];r++){
     const [l,u]=s.rows[r]??[s.left,s.right];
     const y=joined&&!i?r:h-1-r;
     for(let t=l;t<=u;t++){
      const src=index(q,s.start+r-tips[q],t);
      board.map[y*w+mid+sign[i]*t]=src;
      totals[bit(src)+1]++;
     }
    }
   });
   if(joined){
    for(let x=0;x<w;x++){
     const a=board.map[(heights[0]-1)*w+x],b=board.map[heights[0]*w+x];
     check(board.seam,a<0?-1:bit(a),b<0?-1:bit(b));
    }
   }
  }
  return {boards,totals};
 }

 function locate(model){
  const {radius:R,w,ink,mask,channels,values}=model,center=R*(w+1);
  const bit=i=>!(ink[i]&channels)?-1:Number(values[mask[i]]>0);
  const tips=directions.map(([x,y])=>{
   for(let d=1;d<=R;d++)if(bit(center+d*(x+w*y))===1)return d;
   return null;
  });
  // t возрастает по часовой стрелке. Четыре сектора не пересекаются при d > r.
  function index(q,r,t){
   const [x,y]=directions[q],d=tips[q]+r;
   return center+(y*d+x*t)*w+x*d-y*t;
  }
  const max=tips.includes(null)?0:R+1-Math.max(...tips);
  // Общая длина начального участка с постоянной парой кромок у каждой части.
  // Равенство между разными частями проверяем независимо после сборки.
  let auto=max?1:0;
  outer:for(;auto<max;auto++){
   for(let q=0;q<4;q++)for(const s of [-1,1]){
    const b=bit(index(q,auto,s*auto));
    if(b<0||b!==bit(index(q,1,s)))break outer;
   }
  }
  const rim=perimeter(model,bit,index,tips,center);
  if(rim){
   const common=Math.min(...rim.map((s,q)=>s.edge-tips[q]));
   // Keep established XOR seams when their constant edges reach the rim.
   // A change inside the clear area no longer terminates a triangle.
   if(!model.xor||auto<common)auto=common;
  }
  return {model,bit,index,tips,auto,max,center,rim};
 }

 function compare(){
  return {total:0,diff:0,empty:0};
 }
 function check(stats,a,b){
  stats.total++;
  if(a<0||b<0)stats.empty++;
  else if(a!==b)stats.diff++;
 }
 // В карте лежит индекс источника. Так сохраняются обе маски A–D и пустоты.
 function grid(w,h,parts){
  return {w,h,parts,map:new Int32Array(w*h).fill(-1),seam:compare(),inside:compare()};
 }
 function assemble(field,h,mode,order,flips,axisRight=false){
  if(!Number.isInteger(h)||h<1||h>field.max)throw RangeError('Недопустимая высота');
  const {index,bit}=field;
  const src=(q,r,t)=>index(q,r,flips&(1<<q)?-t:t);
  const val=(q,r,t)=>bit(src(q,r,t));
  const totals=[0,0,0],boards=[];
  function put(board,x,y,i){
   const j=y*board.w+x;
   if(board.map[j]!==-1)throw Error('Наложение при сборке');
   board.map[j]=i;totals[bit(i)+1]++;
  }
  if(mode==='pairs'){
   for(let p=0;p<4;p+=2){
    const a=order[p],b=order[p+1],board=grid(2*h-1,2*h,[a,b]);
    boards.push(board);
    // Оба основания сохранены. Сравниваем по зеркалу относительно шва.
    for(let r=0;r<h;r++)for(let t=-r;t<=r;t++){
     const i=src(a,r,-t),j=src(b,r,t),x=h-1+t;
     put(board,x,r,i);put(board,x,2*h-1-r,j);
     check(board.inside,bit(i),bit(j));
     if(r===h-1)check(board.seam,bit(i),bit(j));
    }
   }
  }else if(mode==='whole'){
   const board=grid(2*h,2*h,order);
   boards.push(board);
   for(let s=0;s<4;s++){
    const q=order[s],next=order[(s+1)%4];
    for(let r=0;r<h;r++){
     check(board.seam,val(q,r,r),val(next,r,-r));
     for(let t=-r;t<=r;t++){
      const i=src(q,r,t);
      if(s===0)put(board,h-1+t,h-1-r,i);
      if(s===1)put(board,h+r,h-1+t,i);
      if(s===2)put(board,h-t,h+r,i);
      if(s===3)put(board,h-1-r,h-t,i);
     }
    }
   }
  }else if(mode==='split'){
   for(const q of order){
    const board=grid(2*h+1,h,[q]);boards.push(board);
    board.sizes=[0,0];
    // В каждом ряду 2r+1 клеток. Ось принадлежит ровно одной половине.
    for(let r=0;r<h;r++)for(let t=-r;t<=r;t++){
     const right=t>0||t===0&&axisRight;
     board.sizes[+right]++;
     put(board,h+t+(right?1:-1),h-1-r,src(q,r,t));
     if(t>0)check(board.inside,val(q,r,-t),val(q,r,t));
    }
   }
  }
  return {boards,totals};
 }
 // Ровно 16 масок. Меняем только отражения, не двигаем вершины и не режем ряды.
 function best(field,h,mode,order){
  const {bit,index}=field;
  let bestMask=0,bestScore=Infinity;
  for(let mask=0;mask<16;mask++){
   const read=(q,r,t)=>bit(index(q,r,mask&(1<<q)?-t:t));
   let score=0;
   const add=(a,b)=>{if(a<0||b<0||a!==b)score++};
   if(mode==='whole'){
    for(let k=0;k<4;k++)for(let r=0;r<h;r++)
     add(read(order[k],r,r),read(order[(k+1)%4],r,-r));
   }else{
    for(let k=0;k<4;k+=2)for(let t=1-h;t<h;t++)
     add(read(order[k],h-1,-t),read(order[k+1],h-1,t));
   }
   if(score<bestScore){bestMask=mask;bestScore=score}
  }
  return bestMask;
 }
 const names=['Верх','Право','Низ','Лево'],arrows=['↑','→','↓','←'];
 const colors=['#63ceff','#ff96ba','#ffc46a','#76edbf'];
 const fmt=n=>n.toLocaleString('ru-RU');

 function mount(button,{view,read,example,drawField,focus}){
  const host=document.createElement('div');
  host.className='fk-assembly';
  const panel=host.attachShadow({mode:'open'}),$=id=>panel.getElementById(id);
  let field,outline=[];
  let mode='pairs',manual=0,axisRight=false,joined=false;
  const choice={pairs:0,whole:0,split:0,rim:0},masks={pairs:12,whole:0,split:0,rim:0};
  const pairing=()=>mode==='pairs'||mode==='rim'&&joined;
  const options=()=>pairing()?pairs:orders;
  const order=()=>mode==='rim'&&!joined?orders[0]:options()[choice[mode]];
  const height=()=>Math.min(manual||field.auto,field.max);
  const active=(node,v)=>{
   node.setAttribute('aria-pressed',String(v));node.classList.toggle('gz-on',v);
  };
  function setChoices(){
   for(const key of Object.keys(choice))active($(key),key===mode);
   const sides=mode==='rim';
   $('pairing').hidden=mode==='split'||sides&&!joined;$('axis').hidden=mode!=='split';
   $('join').hidden=!sides;active($('join'),joined);
   $('fit').hidden=sides;
   $('height-row').hidden=sides;
   $('side-info').hidden=!sides;
   $('order').replaceChildren();
   const caption=(o)=>pairing()?o.map(q=>names[q]).join(' + ').replace(/^(\S+ \+ \S+) \+ /,'$1  /  '):o.map(q=>names[q]).join(' · ');
   options().forEach((o,k)=>$('order').add(new Option((k+1)+' / '+options().length+'    '+caption(o),k)));
   $('order').value=choice[mode];
   $('order').title=pairing()?'Верхняя и нижняя половины каждого ромба':'Порядок по часовой стрелке от верхней части до поворота ромба';
   $('position').textContent=pairing()?'Пары':'По кругу';
  }
  const byName=q=>names[q]+(masks[mode]&(1<<q)?' ↔':'');
  function showInfo(i){
   if(i<0){$('cell').textContent='';return}
   const {w,radius,ink,mask}=field.model;
   const v=field.bit(i);
   $('cell').textContent='X '+(i%w-radius)+'   Y '+(Math.floor(i/w)-radius)+'   ·   '+
    Array.from('ABCD',(c,j)=>c+' '+(mask[i]>>j&1?'1':ink[i]>>j&1?'0':'·')).join('   ')+
    '   ·   '+(v<0?'пусто':'бит '+v);
  }
  // Сетка рисуется без интерполяции. Ромб повёрнут только в CSS.
  function raster(canvas,w,h,source,diamond=false){
   canvas.width=w;canvas.height=h;canvas.classList.toggle('diamond',diamond);
   const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h),data=pixels.data;
   const one=field.model.xor?[203,177,255]:[100,191,255],zero=[39,55,70];
   for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    const i=source(x,y);
    if(i<0)continue;
    const b=field.bit(i);
    if(b<0)continue;
    const c=b?one:zero;
    data[j]=c[0];data[j+1]=c[1];data[j+2]=c[2];data[j+3]=255;
   }
   ctx.putImageData(pixels,0,0);
   canvas.onmousemove=e=>{
    const x=Math.floor(e.offsetX*w/canvas.clientWidth),y=Math.floor(e.offsetY*h/canvas.clientHeight);
    showInfo(x>=0&&x<w&&y>=0&&y<h?source(x,y):-1);
   };
   canvas.onmouseleave=()=>showInfo(-1);
  }
  // Trace the actual grid edges in source coordinates. The main field
  // supplies the same camera transform as for the bits and hit testing.
  function paths(h){
   if(!h)return [];
   const sides=mode==='rim'&&field.rim;
   return directions.map((_,q)=>{
    const path=new Path2D();
    if(sides){
     const {edge,left,right,start,rows}=sides[q];
     path.rect(left-.5,-edge-depth+.5,right-left+1,depth);
     path.moveTo(rows[0][0]-.5,-start+.5);
     for(let i=0;i<rows.length;i++){
      const x=rows[i][1]+.5,y=-start-i;
      path.lineTo(x,y+.5);path.lineTo(x,y-.5);
     }
     for(let i=rows.length-1;i>=0;i--){
      const x=rows[i][0]-.5,y=-start-i;
      path.lineTo(x,y-.5);path.lineTo(x,y+.5);
     }
    }else{
     const tip=-field.tips[q];
     path.moveTo(-.5,tip+.5);
     for(let i=0;i<h;i++){
      path.lineTo(i+.5,tip-i+.5);path.lineTo(i+.5,tip-i-.5);
     }
     for(let i=h-1;i>=0;i--){
      path.lineTo(-i-.5,tip-i-.5);path.lineTo(-i-.5,tip-i+.5);
     }
    }
    path.closePath();
    if(mode==='split'){
     const x=axisRight?-.5:.5;
     path.moveTo(x,-field.tips[q]+.5);path.lineTo(x,-field.tips[q]-h+1.5);
    }
    return path;
   });
  }
  function paint(ctx,scale){
   if(!field)return;
   ctx.save();
   ctx.lineJoin='round';
   outline.forEach((path,q)=>{
    ctx.fillStyle=colors[q]+'1c';ctx.fill(path);
    ctx.lineWidth=3/scale;ctx.strokeStyle='#030c19cd';ctx.stroke(path);
    ctx.lineWidth=1.6/scale;ctx.strokeStyle=colors[q];ctx.stroke(path);
    ctx.rotate(Math.PI/2);
   });
   ctx.restore();
  }
  function metric(node,label,v){
   node.className=v.empty?'partial':v.diff?'bad':'ok';
   node.textContent=label+'  '+fmt(v.diff)+' / '+fmt(v.total-v.empty)+(v.empty?' · пропусков '+fmt(v.empty):'');
   node.title='Различий среди сравнимых пар клеток. Пустоты указаны отдельно.';
  }
  function result(board,n){
   const card=$('results').children[n],{parts,map,w,h}=board;
   const split=mode==='split',whole=mode==='whole';
   card.hidden=false;
   card.querySelector('b').textContent=parts.map(byName).join(whole?'  ·  ':'  +  ');
   const canvas=card.querySelector('canvas');
   raster(canvas,w,h,(x,y)=>map[y*w+x],whole);
   canvas.style.setProperty('--ratio',w/h);
   const top=card.querySelector('small'),line=card.querySelector('output'),full=card.querySelector('em');
   if(mode==='rim'){
    top.textContent=w+' × '+h;
    if(joined)metric(line,'Различий на шве',board.seam);
    else{
     const s=field.rim[parts[0]];
     line.className='';line.textContent='От вершины '+s.rows.length+' · Полоса '+s.width+' × 4';
     line.removeAttribute('title');
    }
    full.hidden=true;return;
   }
   top.textContent=split?board.sizes.map(fmt).join('  /  '):w+' × '+h;
   if(split)metric(line,'Различий без оси',board.inside);
   else metric(line,whole?'Различий на 4 швах':'Различий на шве',board.seam);
   full.hidden=whole||split;
   if(!full.hidden)metric(full,'Во всём узоре',board.inside);
  }
  function draw(){render();drawField()}
  function render(){
   if(!field)return;
   const sides=mode==='rim',tips=field.tips,h=sides&&!field.rim?0:height();
   $('side-info').textContent=sides&&field.rim?'Внутри '+field.rim[0].width+' × '+field.rim[1].width+' · 4 ряда наружу':'';
   $('height').max=field.max;
   if(panel.activeElement!==$('height'))$('height').value=h||'';
   $('height').disabled=!h;
   $('fit').disabled=!h;
   $('lower').disabled=h<=1;$('higher').disabled=h>=field.max;
   active($('auto'),!manual);
   $('heights').textContent='из '+field.max;
   $('cell').textContent='';
   $('results').className=mode+(sides&&joined?' joined':'');
   $('empty').querySelector('h2').textContent=sides?'Периметр не найден':'Нужны четыре вершины';
   $('results').hidden=!h;
   for(const card of $('results').children)card.hidden=true;
   for(let q=0;q<4;q++){
    active($('flip'+q),!!(masks[mode]&(1<<q)));
    $('tip'+q).textContent=arrows[q]+' '+(tips[q]??'—');
   }
   active($('left'),!axisRight);active($('right'),axisRight);
   $('mask').textContent=(masks[mode]+1)+' / 16';
   outline=paths(h);
   $('empty').hidden=!!h;
   $('counts').textContent='';$('explain').textContent='';
   $('note').textContent=h&&field.bit(field.center)===1?'Центр равен 1. Сам центр оставлен на месте.':'';
   if(!h){
    $('missing').textContent=sides?'Нет четырёх различимых сторон с полными полосами. Для ручной высоты выберите «Два ромба».':'Нет единиц по направлениям · '+names.filter((_,i)=>tips[i]===null).join(', ');
    return;
   }
   const {boards,totals:[empty,zero,one]}=sides?withSides(field,order(),masks[mode],joined):
    assemble(field,h,mode,order(),masks[mode],axisRight);
   boards.forEach(result);
   $('counts').textContent='Клеток '+fmt(empty+zero+one)+'   ·   1 × '+fmt(one)+'   ·   0 × '+fmt(zero)+'   ·   Пусто '+fmt(empty);
   $('explain').textContent=sides?(joined?
    'Стороны совмещены по осям. На стыке сохранены все восемь рядов обеих полос.':
    'Каждая сторона развёрнута основанием вверх. Четыре ряда за границей идут на всю длину стороны. Угловые блоки за её концами не входят.'):
    mode==='split'?'Восемь частей. Ось идёт к вершине и входит только в одну половину. Сравнение по зеркалу без оси.':
    mode==='pairs'?'Оба ряда вдоль стыка сохранены. Половины сравниваются зеркально по горизонтальному шву.':
    'Четыре вершины рядом. Сравниваются соседние кромки от центра к краям. Поворот на 45° только для показа.';
  }
  function refresh(){
   if(!host.isConnected)return;
   const {model,k,pivot,source}=read();
   field=locate(model);
   const op={5:'A ⊕ C',10:'B ⊕ D',15:'XOR всех 4'}[model.xor]||'ИЛИ';
   $('info').textContent='Кадр '+k+' · '+op;
   $('info').title=source+' · ось '+pivot;
   render();
  }
  function close(){
   if(!host.isConnected)return false;
   host.remove();field=null;outline=[];
   button.setAttribute('aria-expanded','false');
   focus(false);return true;
  }
  function open(preset,rows){
   if(host.isConnected)return;
   if(Object.hasOwn(choice,preset)){
    mode=preset;
    manual=Number.isInteger(rows)&&rows>0&&rows<=read().model.radius?rows:0;
   }
   view.append(host);button.setAttribute('aria-expanded','true');
   setChoices();refresh();focus(true);
  }
  function init(){
   const btn=(id,label,title=label)=>'<button type="button" class="gz-hx" id="'+id+'" title="'+title+'"><span>'+
    window.HubButtonText.shortCaption(label)+'</span></button>';
   const step=(id,label,title)=>btn(id,label,title).replace('gz-hx','gz-hx step');
   panel.innerHTML=`
    <div class="tools">
    <header class="row">
     <strong>Сборка</strong><span id="info"></span>
     <div class="row tips">${names.map((s,q)=>'<span title="'+s+' · расстояние до вершины" id="tip'+q+'"></span>').join('')}</div>
     <div class="row" id="side-info"></div>
     <div class="row" id="height-row"><label for="height">Рядов</label>${step('lower','−','Убрать один ряд')}<input id="height" type="number" min="1">${step('higher','+','Добавить один ряд')}<small id="heights"></small>
      ${btn('auto','Авто','Общая высота треугольников с учётом границы центральной области')}</div>
     <div class="row examples">${btn('k9','Кадр 9','Периметр на кадре 9')}${btn('k65','Кадр 65','Периметр на кадре 65')}${btn('k85','XOR 85','Загрузить кадры 85 и 84 в Квадроромбе')}${btn('k107','XOR 107','Загрузить кадры 107 и 106 в Квадроромбе')}</div>
     ${step('close','×','Закрыть сборку · Esc')}
    </header>
    <nav class="row">
     ${btn('pairs','Два ромба')}${btn('whole','Общий ромб')}${btn('split','8 частей','Разрезать каждый из четырёх треугольников надвое')}
     ${btn('rim','Периметр +4','Треугольник и четыре полных ряда за каждой стороной центральной области')}${btn('join','Парами','Соединить стороны по две, сохранив обе полосы')}
     <div class="row" id="pairing"><label for="order" id="position"></label>${step('before','‹','Предыдущий вариант')}<select id="order"></select>${step('after','›','Следующий вариант')}
      ${btn('fit','Лучший шов','Выбрать отражения с наименьшим числом различий и пропусков на швах')}</div>
     <div class="row" id="axis">Кому отдать ось ${btn('left','Левой части')}${btn('right','Правой части')}</div>
    </nav>
    <div class="row reflect">Отразить
     ${names.map((s,q)=>btn('flip'+q,'↔ '+s,'Отразить часть «'+s+'» относительно её оси')).join('')}
     <div class="row">${step('less','‹','Предыдущее сочетание отражений')}<output id="mask"></output>${step('more','›','Следующее сочетание отражений')}${btn('reset','Снять все','Снять все отражения')}</div>
    </div>
    <footer><b id="counts"></b><output id="cell"></output><span id="note"></span><span id="explain"></span></footer>
    </div>
    <main>
     <section id="results">${Array.from({length:4},()=>'<article><div class="title"><b></b><small></small></div><div class="art"><canvas></canvas></div><div class="stats"><output></output><em></em></div></article>').join('')}</section>
     <section id="empty"><h2>Нужны четыре вершины</h2><p id="missing"></p><p>Смените кадр или откройте пример XOR 85 или XOR 107.</p></section>
    </main>`;
   for(const name of ['grozd.css','four-assembly.css']){
    const link=document.createElement('link');
    link.rel='stylesheet';link.href=document.querySelector('link[href*="'+name+'"]').href;
    panel.append(link);
   }
   const click=(id,fn)=>$(id).onclick=fn;
   click('close',close);
   for(let q=0;q<4;q++){
    $('tip'+q).style.color=colors[q];$('flip'+q).style.setProperty('--c',colors[q]);
    click('flip'+q,()=>{masks[mode]^=1<<q;draw()});
   }
   for(const id of Object.keys(choice))click(id,()=>{mode=id;setChoices();draw()});
   function changeOrder(k){
    const n=options().length;
    choice[mode]=(k+n)%n;$('order').value=choice[mode];draw();
   }
   $('order').onchange=()=>changeOrder(+$('order').value);
   click('before',()=>changeOrder(choice[mode]-1));click('after',()=>changeOrder(choice[mode]+1));
   click('less',()=>{masks[mode]=(masks[mode]+15)%16;draw()});
   click('more',()=>{masks[mode]=(masks[mode]+1)%16;draw()});
   click('reset',()=>{masks[mode]=0;draw()});
   click('fit',()=>{masks[mode]=best(field,height(),mode,order());draw()});
   click('left',()=>{axisRight=false;draw()});click('right',()=>{axisRight=true;draw()});
   click('join',()=>{joined=!joined;setChoices();draw()});
   click('auto',()=>{manual=0;draw()});
   click('lower',()=>{manual=height()-1;draw()});click('higher',()=>{manual=height()+1;draw()});
   $('height').onchange=()=>{
    const v=$('height').valueAsNumber;
    if(Number.isInteger(v)&&v>=1&&v<=field.max)manual=v;
    $('height').value=height();draw();
   };
   for(const k of [9,65,85,107])click('k'+k,()=>{
    manual=0;
    if(k===9||k===65){mode='rim';joined=false;masks.rim=0}
    else if(mode==='rim')mode='pairs';
    setChoices();example(k);
   });
  }
  init();
  return {open,refresh,paint,close,get active(){return host.isConnected}};
 }
 return {locate,assemble,withSides,best,pairs,orders,mount};
})();
if(typeof module!=='undefined')module.exports=FourAssembly;
