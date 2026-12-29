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
    if(l>r){
     // A row of zeros has no extremities outside the expected span.
     if(start)rows.push([start-d,d-start]);
     continue;
    }
    while(r>=l&&read(d,r)!==1)r--;
    if(!start)start=d;
    const offset=d-start;
    if(l< -offset&&r>offset){edge=d;break}
    // Include the actual extremities too, even for a two-cell tip or a
    // staggered edge. Neither the axis nor the source indices are moved.
    rows.push([Math.min(-offset,l),Math.max(offset,r)]);
   }
   // If the first non-empty line is the wall itself, this side has
   // zero rows. Do not discard the other three sides or use the wall as a tip.
   if(!edge)return null;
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
  const boundary=perimeter(model,bit,index,tips,center);
  const rim=boundary?.every(s=>s.rows.length&&s.edge+depth-1<=R)?boundary:null;
  // Keep the uniform XOR construction when its constant seam reaches
  // the perimeter. An off-axis tip always needs its own row coordinates.
  const common=boundary&&Math.min(...boundary.map((s,q)=>s.edge-tips[q]));
  const bySide=boundary&&(!model.xor||auto<common||
   boundary.some((s,q)=>!s.rows.length||s.start!==tips[q]))?boundary:null;
  if(bySide){
   const lengths=bySide.map(s=>s.rows.length).filter(Boolean);
   auto=lengths.length?Math.min(...lengths):0;
  }
  return {model,bit,index,tips,auto,max,center,rim,bySide};
 }

 // A reflection along each ray reverses depth, never the transverse
 // coordinate. The last occupied cell can be a zero, even under XOR.
 function opposite(field,cut,q){
  const {model,bit,index,tips}=field,{start,rows}=cut;
  if(!rows.length)return null;
  const read=(d,t)=>bit(index(q,d-tips[q],t));
  let end=model.radius;
  while(end>start&&read(end,0)<0)end--;
  if(end<=start)return null;
  const twice=start+end,mid=twice/2,near=Math.floor(mid),far=twice-near;
  // Draw only across this arm, between the two faces of occupied cells.
  const inside=t=>Math.abs(t)<mid&&read(near,t)>=0&&read(far,t)>=0;
  let left=0,right=0;
  while(inside(left-1))left--;
  while(inside(right+1))right++;
  const stats=compare();
  rows.forEach(([l,u],r)=>{
   for(let t=l;t<=u;t++)check(stats,read(start+r,t),read(end-r,t));
  });
  return {end,mid,left,right,stats,start:end-rows.length+1,rows:rows.slice().reverse()};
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
 // h=0 follows the four detected boundaries. A number fixes a common
 // height and starts on the axes, even on frames with stepped tips.
 function cuts(field,h){
  if(h===0&&field.bySide)return field.bySide;
  if(h===0)h=field.auto;
  if(!Number.isInteger(h)||h<1||h>field.max)throw RangeError('Недопустимая высота');
  const rows=Array.from({length:h},(_,i)=>[-i,i]);
  return field.tips.map(start=>({start,rows}));
 }
 function pieces(field,h,flips){
  return cuts(field,h).map(({start,rows},q)=>{
   const sign=flips&(1<<q)?-1:1;
   const offset=start-field.tips[q];
   const index=(r,t)=>field.index(q,r+offset,t*sign);
   const spans=sign===1?rows:rows.map(([a,b])=>[-b,-a]);
   const reach=spans.reduce((m,[a,b])=>Math.max(m,-a,b),0);
   return {q,spans,reach,height:rows.length,index};
  });
 }
 // Compare corresponding distances from the seam. If one part is shorter
 // or one side sticks out, record the unpaired cells as gaps.
 function compareRow(field,a,b,depth,stats){
  const i=a.height-1-depth,j=b.height-1-depth;
  const ra=a.spans[i],rb=b.spans[j];
  if(!ra&&!rb)return;
  const lo=Math.min(ra?-ra[1]:0,rb?rb[0]:0),hi=Math.max(ra?-ra[0]:0,rb?rb[1]:0);
  for(let t=lo;t<=hi;t++){
   const left=ra&&-t>=ra[0]&&-t<=ra[1]?field.bit(a.index(i,-t)):-1;
   const right=rb&&t>=rb[0]&&t<=rb[1]?field.bit(b.index(j,t)):-1;
   check(stats,left,right);
  }
 }
 function seams(field,parts,whole){
  const stats=compare();
  if(whole){
   for(let k=0;k<4;k++){
    const a=parts[k],b=parts[(k+1)%4];
    for(let r=0;r<Math.max(a.height,b.height);r++){
     check(stats,r<a.height?field.bit(a.index(r,a.spans[r][1])):-1,
      r<b.height?field.bit(b.index(r,b.spans[r][0])):-1);
    }
   }
  }else for(let k=0;k<parts.length;k+=2)compareRow(field,parts[k],parts[k+1],0,stats);
  return stats;
 }
 function assemble(field,h,mode,order,flips,axisRight=false){
  const {bit}=field,bySide=pieces(field,h,flips),parts=order.map(q=>bySide[q]);
  const totals=[0,0,0],boards=[];
  function put(board,x,y,i){
   const j=y*board.w+x;
   if(board.map[j]!==-1){
    // Stepped rows can intersect when rotated around the same centre.
    // Keep every original index without shifting either triangle.
    if(mode!=='whole')throw Error('Наложение при сборке');
    const list=board.overlaps.get(j)??[board.map[j]];
    list.push(i);board.overlaps.set(j,list);
   }else board.map[j]=i;
   totals[bit(i)+1]++;
  }
  if(mode==='pairs'){
   for(let p=0;p<4;p+=2){
    const a=parts[p],b=parts[p+1],mid=Math.max(a.reach,b.reach);
    const board=grid(2*mid+1,a.height+b.height,[a.q,b.q]);
    boards.push(board);
    for(const side of [a,b]){
     side.spans.forEach(([l,u],r)=>{
      for(let t=l;t<=u;t++)put(board,mid+(side===a?-t:t),side===a?r:board.h-1-r,side.index(r,t));
     });
    }
    board.seam=seams(field,[a,b],false);
    for(let d=0;d<Math.max(a.height,b.height);d++)compareRow(field,a,b,d,board.inside);
   }
  }else if(mode==='whole'){
   const m=1+Math.max(...parts.map(s=>s.reach)),board=grid(2*m,2*m,order);
   board.overlaps=new Map();boards.push(board);
   board.seam=seams(field,parts,true);
   parts.forEach((side,s)=>{
    side.spans.forEach(([l,u],r)=>{
     for(let t=l;t<=u;t++){
      const i=side.index(r,t);
      if(s===0)put(board,m-1+t,m-1-r,i);
      if(s===1)put(board,m+r,m-1+t,i);
      if(s===2)put(board,m-t,m+r,i);
      if(s===3)put(board,m-1-r,m-t,i);
     }
    });
   });
  }else{
   for(const side of parts){
    const mid=side.reach+1,board=grid(2*mid+1,side.height,[side.q]);
    boards.push(board);board.sizes=[0,0];
    side.spans.forEach(([l,u],r)=>{
     for(let t=l;t<=u;t++){
      const right=t>0||t===0&&axisRight;
      board.sizes[+right]++;
      put(board,mid+t+(right?1:-1),side.height-1-r,side.index(r,t));
     }
     for(let t=1;t<=Math.max(-l,u);t++)
      check(board.inside,-t>=l?bit(side.index(r,-t)):-1,t<=u?bit(side.index(r,t)):-1);
    });
   }
  }
  return {boards,totals};
 }
 // Compare exactly the seams displayed by the chosen assembly.
 function best(field,h,mode,order){
  let bestMask=0,bestScore=Infinity;
  for(let mask=0;mask<16;mask++){
   const bySide=pieces(field,h,mask);
   const v=seams(field,order.map(q=>bySide[q]),mode==='whole');
   const score=v.empty+v.diff;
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
  let field,outline=[],outside=true,axes=true;
  let mode='pairs',manual=0,axisRight=false,joined=false;
  const choice={pairs:0,whole:0,split:0,rim:0},masks={pairs:12,whole:0,split:0,rim:0};
  const pairing=()=>mode==='pairs'||mode==='rim'&&joined;
  const options=()=>pairing()?pairs:orders;
  const order=()=>mode==='rim'&&!joined?orders[0]:options()[choice[mode]];
  const height=()=>Math.min(manual||field.auto,field.max);
  const separate=()=>!manual&&!!field.bySide;
  const selectedHeight=()=>separate()?0:height();
  const heights=()=>separate()?field.bySide.map(s=>s.rows.length):[height()];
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
  function raster(canvas,w,h,source,diamond=false,overlaps){
   canvas.width=w;canvas.height=h;canvas.classList.toggle('diamond',diamond);
   const ctx=canvas.getContext('2d'),pixels=ctx.createImageData(w,h),data=pixels.data;
   const one=field.model.xor?[203,177,255]:[100,191,255],zero=[39,55,70];
   for(let y=0,j=0;y<h;y++)for(let x=0;x<w;x++,j+=4){
    const i=source(x,y);
    if(i<0)continue;
    if(overlaps?.has(y*w+x)){
     data[j]=255;data[j+1]=96;data[j+2]=68;data[j+3]=255;continue;
    }
    const b=field.bit(i);
    if(b<0)continue;
    const c=b?one:zero;
    data[j]=c[0];data[j+1]=c[1];data[j+2]=c[2];data[j+3]=255;
   }
   ctx.putImageData(pixels,0,0);
   canvas.onmousemove=e=>{
    const x=Math.floor(e.offsetX*w/canvas.clientWidth),y=Math.floor(e.offsetY*h/canvas.clientHeight);
    if(x<0||x>=w||y<0||y>=h){showInfo(-1);return}
    const list=overlaps?.get(y*w+x);
    if(!list){showInfo(source(x,y));return}
    const {w:width,radius}=field.model;
    $('cell').textContent='Наложение · '+list.map(i=>'('+(i%width-radius)+', '+(Math.floor(i/width)-radius)+')').join(' + ');
   };
   canvas.onmouseleave=()=>showInfo(-1);
  }
  // Trace the actual grid edges in source coordinates. The main field
  // supplies the same camera transform as for the bits and hit testing.
  function trace({start,rows},q){
   const path=new Path2D();
   if(!rows.length)return path;
   path.moveTo(rows[0][0]-.5,-start+.5);
   for(let i=0;i<rows.length;i++){
    const x=rows[i][1]+.5,y=-start-i;
    path.lineTo(x,y+.5);path.lineTo(x,y-.5);
   }
   for(let i=rows.length-1;i>=0;i--){
    const x=rows[i][0]-.5,y=-start-i;
    path.lineTo(x,y-.5);path.lineTo(x,y+.5);
   }
   path.closePath();
   if(mode==='split'){
    const x=(axisRight?-.5:.5)*(masks[mode]&(1<<q)?-1:1);
    path.moveTo(x,-start+.5);path.lineTo(x,-start-rows.length+.5);
   }
   return path;
  }
  function paths(h){
   if(!h)return [];
   const bands=mode==='rim',selection=bands?field.rim:cuts(field,selectedHeight());
   return selection.map((cut,q)=>{
    const inner=trace(cut,q);
    if(bands)inner.rect(cut.left-.5,-cut.edge-depth+.5,cut.width,depth);
    const mirror=outside?opposite(field,cut,q):null;
    if(!mirror)return {inner};
    const line=new Path2D();
    line.moveTo(mirror.left-.5,-mirror.mid);line.lineTo(mirror.right+.5,-mirror.mid);
    return {inner,outer:trace(mirror,q),line,mirror};
   });
  }
  function paint(ctx,scale){
   if(!field)return;
   ctx.save();
   ctx.lineJoin='round';
   const stroke=(path,color,width)=>{
    ctx.lineWidth=(width+1.4)/scale;ctx.strokeStyle='#030c19e0';ctx.stroke(path);
    ctx.lineWidth=width/scale;ctx.strokeStyle=color;ctx.stroke(path);
   };
   outline.forEach(({inner,outer,line},q)=>{
    ctx.fillStyle=colors[q]+'1c';
    ctx.fill(inner);stroke(inner,colors[q],1.6);
    if(outer){
     ctx.fill(outer);stroke(outer,colors[q],1.6);
     if(axes){
      ctx.setLineDash([7/scale,3/scale]);stroke(line,'#ffe38c',1.4);ctx.setLineDash([]);
     }
    }
    ctx.rotate(Math.PI/2);
   });
   ctx.restore();
  }
  function describeMirrors(){
   active($('outside'),outside);active($('axes'),axes&&outside);$('axes').disabled=!outside;
   const totals=compare(),details=[];
   outline.forEach(({mirror},q)=>{
    if(!mirror)return;
    const {stats,end,mid}=mirror;
    for(const key of Object.keys(totals))totals[key]+=stats[key];
    const pos=fmt(q===0||q===3?-mid:mid);
    details.push(names[q]+' · вершина '+end+' · ось '+(q%2?'X':'Y')+' = '+pos+
     ' · различий '+stats.diff+' из '+(stats.total-stats.empty)+' · пропусков '+stats.empty);
   });
   const label=$('mirror-info');
   label.textContent=details.length?'Различий '+fmt(totals.diff)+' / '+fmt(totals.total-totals.empty)+
    (totals.empty?' · пропусков '+fmt(totals.empty):''):'';
   label.title='Внутренние и внешние треугольники до цветовых фильтров.\n'+details.join('\n');
  }
  function metric(node,label,v){
   node.className=v.empty?'partial':v.diff?'bad':'ok';
   node.textContent=label+'  '+fmt(v.diff)+' / '+fmt(v.total-v.empty)+(v.empty?' · пропусков '+fmt(v.empty):'');
   node.title='Различий среди сравнимых пар клеток. Пустоты указаны отдельно.';
  }
  function result(board,n){
   const card=$('results').children[n],{parts,map,w,h}=board;
   const split=mode==='split',whole=mode==='whole';
   if(!h)return;
   card.hidden=false;
   card.querySelector('b').textContent=parts.map(byName).join(whole?'  ·  ':'  +  ');
   const canvas=card.querySelector('canvas');
   raster(canvas,w,h,(x,y)=>map[y*w+x],whole,board.overlaps);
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
   full.hidden=split||whole&&!board.overlaps.size;
   if(whole&&board.overlaps.size){
    full.className='bad';full.textContent='Наложений '+board.overlaps.size;
    full.title='Красным отмечены пересечения. Наведите курсор для просмотра обеих координат.';
   }else if(!full.hidden)metric(full,'Во всём узоре',board.inside);
  }
  function draw(){render();drawField()}
  function render(){
   if(!field)return;
   const sides=mode==='rim',tips=field.tips,h=sides&&!field.rim?0:height();
   $('side-info').textContent=sides&&field.rim?'Внутри '+field.rim[0].width+' × '+field.rim[1].width+' · 4 ряда наружу':'';
   $('height').max=field.max;
   const sizes=heights(),min=Math.min(...sizes),max=Math.max(...sizes);
   $('height').placeholder=min!==max?'Авто':h?'':'0';
   if(panel.activeElement!==$('height'))$('height').value=min===max?h||'':'';
   $('height').disabled=!field.max;
   $('fit').disabled=!h;
   $('lower').disabled=min<=1;$('higher').disabled=max>=field.max;
   active($('auto'),!manual);
   $('heights').textContent=min===max?'из '+field.max:'↑'+sizes[0]+' →'+sizes[1]+' ↓'+sizes[2]+' ←'+sizes[3];
   $('cell').textContent='';
   $('results').className=mode+(sides&&joined?' joined':'');
   $('empty').querySelector('h2').textContent=sides?'Периметр не найден':separate()?'Выступов пока нет':'Нужны четыре вершины';
   $('results').hidden=!h;
   for(const card of $('results').children)card.hidden=true;
   for(let q=0;q<4;q++){
    active($('flip'+q),!!(masks[mode]&(1<<q)));
    const cut=sides?field.rim?.[q]:separate()&&field.bySide[q];
    const tip=cut?(cut.rows.length?cut.start:null):tips[q];
    $('tip'+q).textContent=arrows[q]+' '+(tip??'—');
   }
   active($('left'),!axisRight);active($('right'),axisRight);
   $('mask').textContent=(masks[mode]+1)+' / 16';
   outline=paths(h);describeMirrors();
   $('empty').hidden=!!h;
   $('counts').textContent='';$('explain').textContent='';
   const absent=separate()?names.filter((_,q)=>!sizes[q]):[];
   $('note').textContent=absent.length?'Нет выступа · '+absent.join(', '):
    h&&field.bit(field.center)===1?'Центр равен 1. Сам центр оставлен на месте.':'';
   if(!h){
    $('missing').textContent=sides?'Нет четырёх различимых сторон с полными полосами. Для ручной высоты выберите «Два ромба».':
     absent.length?'До границы нет выступающих рядов.':'Нет единиц по направлениям · '+names.filter((_,i)=>tips[i]===null).join(', ');
    return;
   }
   const {boards,totals:[empty,zero,one]}=sides?withSides(field,order(),masks[mode],joined):
    assemble(field,selectedHeight(),mode,order(),masks[mode],axisRight);
   boards.forEach(result);
   $('counts').textContent='Клеток '+fmt(empty+zero+one)+'   ·   1 × '+fmt(one)+'   ·   0 × '+fmt(zero)+'   ·   Пусто '+fmt(empty);
   $('explain').textContent=absent.length?'До появления выступа сторона остаётся пустой.':boards[0].overlaps?.size?'Красные клетки · части пересекаются. Координаты сохранены раздельно.':sides?(joined?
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
      ${btn('auto','Авто','Определить высоту каждой части до её границы')}</div>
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
     <div class="row mirrors">${btn('outside','Внешние','Показать зеркальные треугольники у внешних вершин')}${btn('axes','Оси','Провести оси ровно посередине между парными вершинами')}<output id="mirror-info"></output></div>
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
   click('fit',()=>{masks[mode]=best(field,selectedHeight(),mode,order());draw()});
   click('left',()=>{axisRight=false;draw()});click('right',()=>{axisRight=true;draw()});
   click('join',()=>{joined=!joined;setChoices();draw()});
   click('auto',()=>{manual=0;draw()});
   click('outside',()=>{outside=!outside;draw()});
   click('axes',()=>{axes=!axes;draw()});
   click('lower',()=>{manual=Math.min(...heights())-1;draw()});click('higher',()=>{manual=Math.max(...heights())+1;draw()});
   $('height').title='Общая высота вручную · Авто определяет ряды раздельно';
   $('height').onchange=()=>{
    const v=$('height').valueAsNumber;
    if(Number.isInteger(v)&&v>=1&&v<=field.max)manual=v;
    $('height').value=separate()&&new Set(heights()).size>1?'':height();draw();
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
 return {locate,cuts,opposite,assemble,withSides,best,pairs,orders,mount};
})();
if(typeof module!=='undefined')module.exports=FourAssembly;
