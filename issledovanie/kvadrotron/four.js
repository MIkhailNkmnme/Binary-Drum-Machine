// Четыре четверти. Все расчёты до экранного поворота, в центрах клеток.
const kvFour=(()=>{
 'use strict';
 // h(r,c) — наибольшее число нулевых рядов с концом в (r,c).
 // Если треугольник вложен в больший, он вложен и в один из трёх
 // треугольников с концом на следующей строке. Пропускаем эти копии.
 function triangles({W,H,val},anchor){
  let prev=new Uint16Array(W+2),line=new Uint16Array(W+2);
  const holes=[];
  for(let r=0;r<=H;r++){
   line.fill(0);
   if(r<H)for(let c=1;c<=W;c++)if(val[r*W+c-1]===0)
    line[c]=1+Math.min(prev[c-1],prev[c],prev[c+1]);
   for(let c=1;c<=W;c++){
    const h=prev[c];
    if(h<2||Math.max(line[c-1],line[c],line[c+1])>h)continue;
    holes.push({x:c-1-anchor,top:r-h,h});
   }
   [line,prev]=[prev,line];
  }
  return holes.sort((a,b)=>b.h-a.h||a.top-b.top||a.x-b.x);
 }
 // Размер окна не влияет на координаты. При перемотке назад повторяем
 // ходы от пустого поля. Кэш содержит только кадры рядом с окном.
 // Dock needs the triangles, but ordinary playback needs only the bits.
 // Read from the immutable frame snapshot when analysis is first requested.
 function withHoles(frame){
  let cached;
  return Object.defineProperty(frame,'holes',{get:()=>cached??=triangles(frame,frame.anchor)});
 }
 function pendulum(rows,limit,direction='pend'){
  const {W,anchor}=MAYATNIK.geometry(direction,limit,rows),cache=new Map();
  let f,at=0;
  return n=>{
   if(cache.has(n))return cache.get(n);
   if(!f||n<at){f=MAYATNIK.field(W,rows,'empty');at=0}
   while(at<n)MAYATNIK.cone(f,anchor+MAYATNIK.offset(direction,at++),rows);
   const frame=withHoles({n,direction,W,anchor,H:rows,val:f.val.slice()});
   cache.set(n,frame);
   if(cache.size>12)cache.delete(cache.keys().next().value);
   return frame;
  };
 }
 // Единственная разметка редактора для обеих страниц.
 const layout=`
  <header>
    <button class="gz-hx" data-back><span>← Стыковка</span></button>
    <strong>Квадроромб</strong>
    <button class="gz-hx" data-first><span>Первая дырка</span></button>
    <button class="gz-hx" data-pm><span>Ромб-2 · +3 / −3</span></button>
    <button class="gz-hx" data-pair title="Только два кадра Ромба-2 на одной оси"><span>+К / −К без поворота слоёв</span></button>
    <button class="gz-hx" data-prevset><span>Серп · К и К−1</span></button>
    <button class="gz-hx" data-same><span>Один кадр × 4</span></button>
    <button class="gz-hx" data-example title="Ромб-2, N = 512, ряд оси 255"><span>±127</span></button>
    <button class="gz-hx" data-transfer title="Перенести текущий кадр, четыре слоя и ряд оси в Ромб-2"><span>В Черновик 2 ↗</span></button>
    <a data-guide href="../kvadrotron-guide.html?v=32#four" target="_blank" rel="noopener">Как считаем ↗</a>
  </header>
  <section>
    <canvas aria-label="Четыре слоя и углы треугольных дыр"></canvas>
    <output data-hover></output>
    <div data-tools>
      <button type="button" class="gz-hx" data-average hidden title="Вернуть масштаб 1:1" aria-label="Усреднение цветов. Вернуть масштаб 1:1"><span>Усреднение<br>цветов</span></button>
      <button class="gz-hx" data-turn aria-pressed="true" aria-label="Поворот сетки на 45°" title="Ромб · 45°. Вернуть квадрат"><span>45°</span></button>
      <button class="gz-hx" data-out aria-label="Уменьшить"><span>−</span></button>
      <button class="gz-hx" data-fit><span>Вписать</span></button>
      <button class="gz-hx" data-in aria-label="Увеличить"><span>+</span></button>
    </div>
  </section>
  <aside>
    <div class="fk-row">
      <select data-src aria-label="Построение"><option value="pend">Маятник · ЛевПрав</option><option value="pendR">Маятник · ПравЛев</option><option value="romb">Ромб-2 · N = 512</option></select>
      <label>Ряд оси <input type="number" data-pivot min="0" title="Ряд центра поворота от нуля"></label>
    </div>
    <div class="fk-row">
      <button class="gz-hx" data-zero title="Вернуться на пустое поле"><span>↤ 0</span></button>
      <button class="gz-hx" data-minus aria-label="Шаг назад"><span>‹</span></button>
      <label>К <input type="number" data-n min="0" aria-label="Текущий кадр"></label>
      <button class="gz-hx" data-plus aria-label="Шаг вперёд"><span>›</span></button>
      <button class="gz-hx" data-play><span>▶ Пуск</span></button>
    </div>
    <div data-layers></div>
    <div class="fk-filter">
      <div data-counts role="group" aria-label="Выберите один или несколько цветов. Без выбора видны все клетки."></div>
      <div class="fk-others">
        <span>Остальные</span>
        <div role="group" aria-label="Невыделенные клетки" class="gz-pair gz-split">
          <button type="button" class="gz-hx gz-half gz-h0" data-hide title="Показывать только выбранные цвета"><span>Скрыть</span></button>
          <button type="button" class="gz-hx gz-half gz-h1" data-one title="Показать остальные единицы голубым цветом, как 1 × 1. Нули оставить серыми."><span>Как 1</span></button>
        </div>
      </div>
    </div>
    <div class="fk-search">
     <button type="button" class="gz-hx" data-search aria-pressed="false" title="Включить поиск дыр и квадратов на каждом кадре"><span>Поиск дыр · выкл</span></button>
     <div data-analysis hidden>
     <div class="fk-row">
      <label><input type="checkbox" data-holes checked> Контуры от</label>
      <input type="number" min="2" data-min aria-label="Минимальная высота дыры">
      <select data-kind aria-label="Тип дыры"><option value="gap">Просветы</option><option value="bits">Только нули</option></select>
    </div>
    <output data-report></output>
    <div class="fk-row">
      <button class="gz-hx" data-left aria-label="Предыдущий квадрат"><span>‹</span></button>
      <select data-pick aria-label="Выделить квадрат"></select>
      <button class="gz-hx" data-right aria-label="Следующий квадрат"><span>›</span></button>
    </div>
    <output data-detail></output>
     </div>
    </div>
    <p>Нажимайте цветные счётчики, чтобы выбрать один или несколько цветов. Снимите последнее выделение, чтобы снова увидеть всё. Цвет клетки показывает число единиц. Цвета нулей и пустот выбираются отдельно в палитре. Линии соединяют концы дыр четырёх направлений. Сплошной контур означает границу из единиц, пунктирный — с пропусками.</p>
    <p>Углы слоёв заданы до общего поворота. Колесо меняет масштаб, перетаскивание двигает поле.</p>
  </aside>
`;
 const baseColors=['#263644','#64bfff','#ffcc66','#ff7694','#84ffbd'];
 const rgb=c=>parseInt(c.slice(1),16);
 const dark=c=>299*(c>>16)+587*(c>>8&255)+114*(c&255)<128000;
 // Each slot has two independent four-bit masks. Ink distinguishes a
 // recorded zero from no sample. Bit 0 is A, bit 1 B, bit 2 C, bit 3 D.
 const weights=Uint8Array.from({length:16},(_,m)=>(m&1)+(m>>1&1)+(m>>2&1)+(m>>3));
 const xorModes=[
  {mask:5,label:'A ⊕ C'},{mask:10,label:'B ⊕ D'},{mask:15,label:'Все 4'}
 ].map(mode=>({...mode,values:weights.map((_,m)=>weights[m&mode.mask]&1)}));
 const presetId='four-512-127';
 function example(){
  return {rows:512,src:'romb',k:127,pivot:255,min:8,kind:'gap',holes:true,turn:true,pick:0,
   layers:[0,1,2,3].map(q=>({on:true,q,n:q%2?-127:127,follow:q%2?'anti':'now'}))};
 }
 function decode(text){
  if(text==='127')return example();
  const mirrored=['side3','side6','side16','side32'].includes(text);
  if(mirrored||['side9','side41','side65'].includes(text)){
   const k=+text.slice(4),v=decode('xor127');
   return {...v,k,turn:false,xor:0,colorMask:k===41?17:1,rest:k===41?1:-1,pitch:k===41?null:2,
    ...(mirrored?{link12:true,keepBg:true}:{}),layers:v.layers.map(l=>({...l,n:k-l.q%2}))};
  }
  if(text==='xor85'||text==='xor100'||text==='xor107'||text==='xor123'||text==='xor196'){
   const k=+text.slice(3),v=decode('xor127');
   return {...v,k,turn:k===196,layers:v.layers.map(l=>({...l,n:k-l.q%2}))};
  }
  if(text==='xor127')return {rows:384,src:'pend',k:127,pivot:383,min:8,kind:'gap',holes:true,turn:true,pick:0,xor:15,
   layers:[0,1,2,3].map(q=>({on:true,q,n:q%2?126:127,follow:q%2?'last':'now'}))};
  if(!text||text.length>2048)return null;
  try{
   const v=JSON.parse(text);
   const integer=(n,a,b)=>Number.isInteger(n)&&n>=a&&n<=b;
   if(!integer(v.rows,1,512)||!['romb','pend','pendR'].includes(v.src))return null;
   const r=v.src==='romb',height=r?511:v.rows,last=r?512:Math.max(6,2*v.rows-1);
   if(!integer(v.k,0,last)||!integer(v.pivot,0,height-1)||!integer(v.min,2,Math.max(2,height))||
     !['gap','bits'].includes(v.kind)||typeof v.turn!=='boolean'||typeof v.holes!=='boolean'||
     !integer(v.pick,0,10000000)||!Array.isArray(v.layers)||v.layers.length!==4)return null;
   if(v.view!==undefined&&(!Array.isArray(v.view)||v.view.length!==3||
     !v.view.every(Number.isFinite)||v.view[0]<.25||v.view[0]>128))return null;
   if(v.pitch!=null&&!integer(v.pitch,0,96)&&
      !(typeof v.pitch==='number'&&v.pitch>0&&v.pitch<1&&v.pitch===1/Math.round(1/v.pitch)&&v.pitch>=1/4096))return null;
   if(v.colorMask!==undefined&&!integer(v.colorMask,0,31))return null;
   if(v.rest!==undefined&&!integer(v.rest,-1,4))return null;
   if(v.xor!==undefined&&v.xor!==0&&!xorModes.some(mode=>mode.mask===v.xor))return null;
   if(v.asOne!==undefined&&typeof v.asOne!=='boolean')return null;
   if(v.link12!==undefined&&typeof v.link12!=='boolean')return null;
   if(v.keepBg!==undefined&&typeof v.keepBg!=='boolean')return null;
   for(const l of v.layers){
    if(typeof l.on!=='boolean'||!integer(l.q,0,3)||!integer(l.n,r?-512:0,last)||
      !['now','last','fixed','anti'].includes(l.follow)||(!r&&l.follow==='anti'))return null;
   }
   return v;
  }catch{return null}
 }
 // Area of a diamond |x|+|y| <= r in the oriented rectangle (0,0)..(x,y).
 // In one quadrant, subtract the two triangular caps from the full triangle.
 function sector(x,y,r){
  const a=Math.abs(x),b=Math.abs(y);
  if(a+b<=r)return x*y;
  const p=Math.max(0,r-a),q=Math.max(0,r-b);
  const area=(r*r-p*p-q*q)/2;
  return (x<0)!==(y<0)?-area:area;
 }
 // Same rule as Romb-2. Average the painted area only, after filtering.
 // We integrate the rotated cells directly, with no intermediate resampling.
 function drawAverage(ctx,{w,radius,diagonalRadius,ink,mask,channels,values},paint,u,turn,cache){
  const {e:cx,f:cy}=ctx.getTransform();
  // In cell units a 1/n pixel spans exactly n cells. Keeping overlap lengths
  // integral or half-integral on that grid avoids bias at RGB half steps.
  const reciprocal=Math.round(1/u),step=u===1/reciprocal?reciprocal:1/u;
  const r=turn?u/Math.SQRT2:u/2;
  const extent=turn?diagonalRadius*r:w*r;
  const left=Math.max(0,Math.floor(cx-extent)),top=Math.max(0,Math.floor(cy-extent));
  const width=Math.min(ctx.canvas.width,Math.ceil(cx+extent))-left;
  const height=Math.min(ctx.canvas.height,Math.ceil(cy+extent))-top;
  if(width<=0||height<=0)return;
  const length=width*height*4;
  if(!cache.sum||cache.sum.length<length)cache.sum=new Float64Array(length);
  const sum=cache.sum;
  sum.fill(0,0,length);
  if(cache.image?.width!==width||cache.image.height!==height)cache.image=ctx.createImageData(width,height);
  const pixels=cache.image.data;
  const ox=cx-left,oy=cy-top;
  for(let y=-radius,i=0;y<=radius;y++){
   for(let x=-radius;x<=radius;x++,i++){
    if(!(ink[i]&channels))continue;
    const color=paint[values[mask[i]]];
    if(color===null)continue;
    const a=ox+(turn?(x-y)*r:x*u),b=oy+(turn?(x+y)*r:y*u);
    const x0=Math.max(0,Math.floor(a-r)),y0=Math.max(0,Math.floor(b-r));
    for(let py=y0;py<height&&py<b+r;py++){
     const dy=py-b;
     for(let px=x0;px<width&&px<a+r;px++){
      const dx=px-a;
      let area;
      if(turn){
       if(Math.max(0,dx,-dx-1)+Math.max(0,dy,-dy-1)>=r)continue;
       area=sector(dx+1,dy+1,r)-sector(dx,dy+1,r)-sector(dx+1,dy,r)+sector(dx,dy,r);
      }else{
       const l=(px-ox)*step-x,t=(py-oy)*step-y;
       area=(Math.min(l+step,.5)-Math.max(l,-.5))*(Math.min(t+step,.5)-Math.max(t,-.5));
      }
      if(area<=0)continue;
      const j=4*(py*width+px);
      sum[j]+=(color>>16)*area;sum[j+1]+=(color>>8&255)*area;
      sum[j+2]+=(color&255)*area;sum[j+3]+=area;
     }
    }
   }
  }
  for(let j=0;j<length;j+=4){
   const area=sum[j+3];
   if(!area){pixels[j+3]=0;continue}
   for(let c=0;c<3;c++)pixels[j+c]=Math.round(sum[j+c]/area);
   pixels[j+3]=255;
  }
  ctx.putImageData(cache.image,left,top);
 }
 function raster(image,{w,mask,ink,channels,values},paint=baseColors.map(rgb)){
  image.width=image.height=w;
  const ic=image.getContext('2d');
  const pixels=ic.createImageData(w,w),rgba=pixels.data;
  for(let i=0;i<ink.length;i++)if(ink[i]&channels){
   const rgb=paint[values[mask[i]]];
   if(rgb===null)continue;
   rgba[4*i]=rgb>>16;rgba[4*i+1]=rgb>>8&255;rgba[4*i+2]=rgb&255;rgba[4*i+3]=255;
  }
  ic.putImageData(pixels,0,0);
 }
 // Горизонтальный совместный ход Ромба-2, N=512, ширина 2N−1.
 // Частный случай initializeMotion, moveBranch, drawPass и drawLowerPass
 // mayatnik-rhomb-pendulum.js. Две независимые истории от пустого поля.
 function rhomb(side){
  const depth=256,anchor=511,W=2*anchor+1,H=2*depth-1,cache=new Map();
  let field,at=0;
  return n=>{
   if(cache.has(n))return cache.get(n);
   if(!field||n<at){field=MAYATNIK.field(W,H);at=0}
   const bits=field.val;
   while(at<n){
    // До кадра 512 ветви не достигают отражения.
    const x=anchor+side*MAYATNIK.offset('pend',at++);
    MAYATNIK.cone(field,x,depth,null,undefined,null,undefined,'xor');
    for(let row=depth;row<H;row++){
     const r=H-1-row;
     for(let c=x-r;c<=x+r;c+=2){
      const i=row*W+c;
      const bit=(bits[i-W-1]===1)^(bits[i-W+1]===1);
      bits[i]=MAYATNIK.accumulateBit(bits[i],bit,'xor');
     }
    }
   }
   const f=withHoles({W,H,anchor,half:depth-1,n:side*n,val:bits.slice()});
   cache.set(n,f);
   if(cache.size>6)cache.delete(cache.keys().next().value);
   return f;
  };
 }
 const rotate=(x,y,q)=>[[x,y],[-y,x],[-x,-y],[y,-x]][q];
 const key=(x,y)=>y*16384+x;
 // Верхняя вершина (x,y), правая (x+d,y+d), нижняя (x,y+2d),
 // левая (x−d,y+d). Отрицательное d обращает направление всех углов.
 function corners(layers,pivot,min){
  const tips=[new Map(),new Map(),new Map(),new Map()],diagonal=new Map();
  for(const {f,q,on} of layers)if(on)for(const {x,top,h} of f.holes){
   if(h<min)continue;
   const [u,v]=rotate(x,top+h-1-pivot,q);
   tips[q].set(key(u,v),{x:u,y:v,h});
  }
  for(const p of tips[1].values()){
   const k=p.x-p.y;
   if(!diagonal.has(k))diagonal.set(k,[]);
   diagonal.get(k).push(p);
  }
  const squares=[];
  for(const a of tips[0].values())for(const b of diagonal.get(a.x-a.y)||[]){
   const d=b.x-a.x;
   if(!d)continue;
   const c=tips[2].get(key(a.x,a.y+2*d)),e=tips[3].get(key(a.x-d,a.y+d));
   if(c&&e)squares.push({d,points:[a,b,c,e]});
  }
  return {tips,squares:squares.sort((a,b)=>Math.abs(b.d)-Math.abs(a.d))};
 }
 // На первом шаге между соседними записями шахматки ещё нет бита.
 // Для видимого просвета учитываем промежуток только внутри ряда.
 const gaps=new WeakMap();
 function visible(f,triangles){
  if(Math.abs(f.n)!==1)return f;
  if(!gaps.has(f)){
   const val=f.val.slice();
   for(let row=0;row<f.H;row++)for(let x=1;x<f.W-1;x++){
    const i=row*f.W+x;
    if(val[i]<0&&f.val[i-1]>=0&&f.val[i+1]>=0)val[i]=0;
   }
   gaps.set(f,{...f,holes:triangles({...f,val},f.anchor)});
  }
  return gaps.get(f);
 }
 function combine(layers,pivot,min,search=false,xor=0){
  const channels=xor||15,values=xorModes.find(mode=>mode.mask===xor)?.values??weights;
  const {tips,squares}=search?corners(layers.filter((l,k)=>channels&(1<<k)),pivot,min):{tips:null,squares:[]};
  const radius=Math.max(...layers.map(({f})=>Math.max(f.H-1-pivot,pivot,
    (f.half??(f.H-1))+Math.floor(Math.abs(f.n)/2))));
  const w=2*radius+1,mask=new Uint8Array(w*w),ink=new Uint8Array(w*w);
  const origin=radius*(w+1),sx=[1,w,-1,-w],sy=[w,-1,-w,1];
  // |x| + |y| is invariant under quarter turns. At 45° the outer
  // corner of a cell adds exactly one to this sum before projection.
  let diagonalRadius=0;
  for(const [k,{f,q,on}] of layers.entries())if(on){
   for(let y=0;y<f.H;y++){
    let i=origin+(y-pivot)*sy[q]-f.anchor*sx[q];
    for(let x=0,j=y*f.W;x<f.W;x++,j++,i+=sx[q]){
     if(f.val[j]<0)continue;
     diagonalRadius=Math.max(diagonalRadius,Math.abs(x-f.anchor)+Math.abs(y-pivot)+1);
     ink[i]|=1<<k;
     if(f.val[j])mask[i]|=1<<k;
    }
   }
  }
  // Count input combinations once. All three live totals use the same
  // unfiltered masks, even while just one of the pairs is on screen.
  const freq=new Uint32Array(16),counts=new Uint32Array(5);
  for(let i=0;i<mask.length;i++){
   const m=mask[i];
   if(m)freq[m]++;
   if(ink[i]&channels)counts[values[m]]++;
  }
  const totals=xorModes.map(mode=>freq.reduce((sum,n,m)=>sum+n*mode.values[m],0));
  const result={mask,ink,channels,values,xor,counts,totals,w,radius,diagonalRadius,tips,squares};
  if(!search)return result;
  // Test square boundaries and solid blocks on the current output bits.
  for(const s of squares){
   s.boundary=0;
   for(let k=0;k<4;k++){
    const a=s.points[k],b=s.points[(k+1)%4];
    const step=Math.sign(b.x-a.x)+w*Math.sign(b.y-a.y);
    for(let i=origin+a.y*w+a.x,t=0;t<Math.abs(s.d);t++,i+=step)if(values[mask[i]])s.boundary++;
   }
  }
  const line=new Uint16Array(w+1);
  let max=0;
  for(let y=0,i=0;y<w;y++){
   let prev=0;
   for(let x=1;x<=w;x++,i++){
    const m=values[mask[i]],up=line[x];
    line[x]=m?1+Math.min(prev,up,line[x-1]):0;
    max=Math.max(max,line[x]);prev=up;
   }
  }
  return {...result,max};
 }
 // Counts belong to the data. Substitute colours only in the display table,
 // before averaging, so a hidden partner never becomes a hole in the image.
 // Bits 0..3 keep the old 1..4 choices. Bit 4 selects recorded zeros.
 const countFlag=count=>count===0?16:1<<(count-1);
 function countPalette(palette,colorMask,rest,link12){
  return palette.map((color,count)=>{
   if(!colorMask||(colorMask&countFlag(count)))return color;
   if(rest>=0)return palette[rest];
   if(link12&&count===1&&(colorMask&2))return palette[2];
   if(link12&&count===2&&(colorMask&1))return palette[1];
   return null;
  });
 }
 function mount(dialog,{rows,streams,limit,preset,n,direction,transport,state,standalone=false}){
  const draft=!!transport;
  const initial=state || (preset && decode(new URLSearchParams(location.search).get('four')));
  if(initial){
   if(rows!==initial.rows)streams=null;
   rows=initial.rows;limit=Math.max(6,2*rows-1);
   direction=initial.src==='pendR'?'pendR':'pend';
  }
  if(!streams)streams={pend:pendulum(rows,limit),pendR:pendulum(rows,limit,'pendR')};
  dialog.innerHTML=layout;
  const el=k=>dialog.querySelector('[data-'+k+']'),canvas=dialog.querySelector('canvas');
  const ctx=canvas.getContext('2d'),image=document.createElement('canvas');
  const src=el('src'),num=el('n'),pivot=el('pivot'),min=el('min'),pick=el('pick');
  const ctrl=new AbortController(),listen=(a,k,fn,capture=false)=>a.addEventListener(k,fn,{signal:ctrl.signal,capture});
  const click=(k,fn)=>listen(el(k),'click',fn);
  const fmt=n=>n.toLocaleString('ru-RU');
  const plus=rhomb(1),minus=rhomb(-1),isR=()=>src.value==='romb';
  const read=i=>Math.max(+i.min,Math.min(+i.max,Math.trunc(i.valueAsNumber||0)));
  const averageCache={};
  let rasterDirty=true,areaRaster;
  let model,zoom=1,pitch=null,dx=0,dy=0,drag=null,turn=true,timer=0;
  // The filter operates on multiplicities, independently of the source layers.
  const legacyKey='kvadrotron:four:colors:v1';
  const filterKey=draft?legacyKey:'kvadrotron:four:colors:v2';
  const xorKey='kvadrotron:four:xor:1';
  let workspace,finder,search=false,savedPick=0;
  let colorMask=0,rest=-1,link12=true,keepBg=true,paint,swapped,xor=0,soloBit=null;
  const scheme={
   bg:'#04090e',zero:baseColors[0],one:baseColors[1],two:baseColors[2],three:baseColors[3],four:baseColors[4],
   xor0:baseColors[0],xor1:'#cbb1ff',grid:'#ceeaff',
   layerA:baseColors[1],layerB:baseColors[2],layerC:baseColors[3],layerD:baseColors[4],
   solid:'#70ffae',broken:'#ffdc73',rim:'#09141d',
   area0:'#ffae38',area1:'#fb65d2',wall:'#165f65',edge:'#50cfc9',focus:'#ffffff',cut:'#ffffff',
   match:'#67ff80',active:'#ffffff',sign:'#ffe276',outline:'#04090e',border:'#ffffff'
  };
  const colors=baseColors.slice(),layerColors=colors.slice(1);
  const palette=colors.map(rgb),xorInk=[rgb(scheme.xor0),rgb(scheme.xor1)];
  function setPalette(){
   [scheme.zero,scheme.one,scheme.two,scheme.three,scheme.four].forEach((c,i)=>{
    colors[i]=c;palette[i]=rgb(c);
   });
   xorInk[0]=rgb(scheme.xor0);xorInk[1]=rgb(scheme.xor1);
   layers.forEach(({on},i)=>{
    const color=layerColors[i]=scheme['layer'+'ABCD'[i]];
    const label=on.parentElement;
    label.style.color=color;
    label.style.backgroundColor=dark(rgb(color))?'#e4f1fc':'';
   });
   syncColors();rasterDirty=true;draw();
  }
  try{
   const saved=JSON.parse(localStorage.getItem(filterKey)??localStorage.getItem(legacyKey));
   if(Number.isInteger(saved?.colorMask)&&saved.colorMask>=0&&saved.colorMask<=31){
    colorMask=saved.colorMask;
    rest=Number.isInteger(saved.rest)&&saved.rest>=-1&&saved.rest<=4?saved.rest:saved.asOne?1:-1;
    link12=saved.link12!==false;keepBg=saved.keepBg!==false;
    if(!draft&&saved.rest===undefined&&saved.asOne&&colorMask)colorMask|=16;
   }
   const selected=Number(localStorage.getItem(xorKey));
   if(!draft&&xorModes.some(mode=>mode.mask===selected))xor=selected;
  }catch{}
  const countsShown=draft?[1,2,3,4]:[1,2,3,4,0];
  const counters=countsShown.map((count,i)=>{
   const button=document.createElement('button'),label=document.createElement('span');
   button.type='button';button.className='gz-hx';button.dataset.count=count;
   button.append(label);el('counts').append(button);
   listen(button,'click',()=>{
    if(xor)soloBit=soloBit===1-i?null:1-i;
    else colorMask^=countFlag(count);
    refreshColors();
   });
   return button;
  });
  // Changing the background never writes values into unoccupied cells.
  const background=()=>!draft&&!xor&&!keepBg&&rest>=0?colors[rest]:scheme.bg;
  const pairButton=document.createElement('button'),bgButton=document.createElement('button'),restButtons=[];
  const others=el('hide').closest('.fk-others');
  if(!draft){
   pairButton.type='button';pairButton.className='gz-hx';pairButton.dataset.link12='';
   pairButton.innerHTML='<span>1 ↔ 2</span>';
   pairButton.title='Если выбран только один из цветов 1 × 1 и 2 × 1, показать им обе группы клеток';
   pairButton.setAttribute('aria-label',pairButton.title);
   const hide=el('hide'),choices=document.createElement('div');
   bgButton.type='button';bgButton.className='gz-hx';bgButton.dataset.keepBg='';
   bgButton.innerHTML='<span>'+window.HubButtonText.shortCaption('Фон')+'</span>';
   listen(bgButton,'click',()=>{keepBg=!keepBg;refreshColors()});
   hide.className='gz-hx';
   hide.title='Скрыть все невыбранные клетки';
   choices.className='fk-rest';choices.setAttribute('role','group');
   choices.setAttribute('aria-label','Цвет остатка');
   const label=document.createElement('b');
   label.textContent='Остаток';
   others.replaceChildren(bgButton,pairButton,hide,label,choices);
   for(let i=0;i<palette.length;i++){
    const b=document.createElement('button');
    b.type='button';b.dataset.rest=i;
    b.title='Остаток · цвет '+(i?i+' × 1':'нулей');
    b.setAttribute('aria-label',b.title);b.textContent=i;
    choices.append(b);restButtons.push(b);
    listen(b,'click',()=>{rest=rest===i?-1:i;refreshColors()});
   }
   listen(pairButton,'click',()=>{link12=rest>=0||!link12;rest=-1;refreshColors()});
  }else click('one',()=>{rest=1;refreshColors()});
  click('hide',()=>{rest=-1;if(!draft)link12=false;refreshColors()});
  function syncColors(){
   others.hidden=!!xor;
   if(!draft){
    pairButton.setAttribute('aria-pressed',link12&&rest<0);
    bgButton.setAttribute('aria-pressed',keepBg);
    bgButton.style.setProperty('--swatch',scheme.bg);
    bgButton.title=keepBg?'Выключить исходный фон и применить цвет остатка к пустоте':'Вернуть исходный фон пустоты';
    workspace?.setBackground(background());
   }
   paint=xor?xorInk.map((c,bit)=>soloBit===null||bit===soloBit?c:null):
    countPalette(palette,draft?colorMask&15:colorMask,rest,!draft&&link12);
   if(draft&&rest===1)paint[0]=palette[0];
   // Swap the displayed bit colours before averaging. Every positive
   // multiplicity represents a single output 1 in the OR view.
   const ink=xor?xorInk:palette;
   swapped=paint.map((color,m)=>color===null?null:ink[m?0:1]);
   counters.forEach((button,i)=>{
    button.hidden=!!xor&&i>1;
    const count=countsShown[i],c=xor?(i?scheme.xor0:scheme.xor1):colors[count];
    button.style.setProperty('--c',c);
    button.classList.toggle('fk-dark-ink',dark(rgb(c)));
    if(xor){
     const selected=soloBit===1-i;
     button.setAttribute('aria-pressed',selected);
     button.title=selected?'Показать оба значения XOR':'Показать только XOR = '+(1-i);
     return;
    }
    const chosen=!!(colorMask&countFlag(count));
    button.setAttribute('aria-pressed',chosen);
    button.title=(chosen?'Снять выделение':colorMask?'Добавить к выделению':'Выделить')+' · '+
     (count?count+' × 1':'Нулевые клетки внутри поля');
   });
   el('hide').setAttribute('aria-pressed',rest<0&&(draft||!link12));
   if(draft){
    el('hide').parentElement.classList.toggle('gz-bs',rest!==1);
    el('one').setAttribute('aria-pressed',rest===1);
   }
   restButtons.forEach((b,i)=>{
    b.style.backgroundColor=colors[i];b.style.color=dark(palette[i])?'white':'#08121f';
    b.setAttribute('aria-pressed',rest===i);
   });
  }
  function selectXor(channels){
   xor=xor===channels?0:channels;
   soloBit=null;
   try{localStorage.setItem(xorKey,String(xor))}catch{}
   syncColors();
   build(savedPick,true);workspace.layout();
  }
  function refreshColors(){
   syncColors();
   if(!xor){
    const saved=draft?{colorMask:colorMask&15,asOne:rest===1}:{colorMask,rest,link12,keepBg};
    try{localStorage.setItem(filterKey,JSON.stringify(saved))}catch{}
   }
   // Redraw the same frame without touching either player's clock or the hole search.
   rasterDirty=true;draw();
  }
  syncColors();
  const controls=el('layers');
  controls.replaceChildren();
  const layers=Array.from('ABCD',(id,i)=>{
   const label=document.createElement('label'),on=document.createElement('input'),follow=document.createElement('select');
   const value=document.createElement('input'),angle=document.createElement('select');
   label.style.color=colors[i+1];on.type='checkbox';label.append(on,id);
   value.type='number';
   for(const [v,t] of [['now','Кадр К'],['last','К−1'],['anti','−К'],['fixed','Свой']])follow.add(new Option(t,v));
   for(let j=0;j<4;j++)angle.add(new Option(j*90+'°',j));
   for(const [o,name] of [[follow,'Связь'],[value,'Кадр'],[angle,'Угол']])o.setAttribute('aria-label',name+' '+id);
   controls.append(label,follow,value,angle);
   listen(value,'change',()=>{follow.value='fixed'});
   return {on,follow,value,angle};
  });
  // Store the camera offset in cells so a different viewport keeps the same centre.
  function fitScale(){
   if(workspace){
    const w=canvas.clientWidth,h=canvas.clientHeight;
    const room=workspace.assembly.active?Math.max(1,Math.min(w*.46,Math.max(h-184,h*.64))):
     Math.max(1,Math.min(w-26,Math.max(h-184,h*.7)));
    const span=turn&&model.diagonalRadius?Math.SQRT2*model.diagonalRadius:model.w;
    return room/span;
   }
   const room=Math.max(1,Math.min(canvas.clientWidth-26,canvas.clientHeight-68));
   return room/(turn&&(!isR()||+pivot.value!==255)?model.w*Math.SQRT2:model.w);
  }
  // null = fit the whole field, 0 = largest whole-pixel fit.
  // A positive pitch is fixed in backing pixels, including during playback.
  function pixelScale(){
   const dpr=window.devicePixelRatio||1;
   if(pitch===null)return fitScale()*zoom;
   return (pitch||Math.min(96,Math.max(1,Math.floor(fitScale()*dpr))))/dpr;
  }
  function setPitch(next,x=0,y=0){
   const before=pixelScale();
   pitch=next;zoom=1;
   if(!pitch)dx=dy=0;
   else{
    const ratio=pixelScale()/before;
    dx=x-(x-dx)*ratio;dy=y-(y-dy)*ratio;
   }
   draw();
  }
  function adjust(delta,x,y){
   const u=pitch||pixelScale()*(window.devicePixelRatio||1);
   if(u<1||u===1&&delta<0){
    const current=pitch?Math.round(1/u):1/u;
    const divisor=delta<0?Math.floor(current)+1:Math.ceil(current)-1;
    if(divisor<=model.w)setPitch(1/divisor,x,y);
    return;
   }
   setPitch(Math.min(96,Math.max(1,delta>0?Math.floor(u)+1:Math.ceil(u)-1)),x,y);
  }
  function snapshot(){
   return {rows,src:src.value,k:+num.value,pivot:+pivot.value,min:+min.value,kind:el('kind').value,
    holes:el('holes').checked,turn,colorMask,rest,link12,keepBg,pitch,xor,pick:search?Math.max(0,pick.selectedIndex):savedPick,view:[zoom,dx/pixelScale(),dy/pixelScale()],
    layers:layers.map(l=>({on:l.on.checked,follow:l.follow.value,n:+l.value.value,q:+l.angle.value}))};
  }
  function restore(v){
   if(rows!==v.rows){
    rows=v.rows;limit=Math.max(6,2*rows-1);
    streams={pend:pendulum(rows,limit),pendR:pendulum(rows,limit,'pendR')};
   }
   if(v.src!=='romb')direction=v.src;
   colorMask=v.colorMask??colorMask;link12=v.link12??link12;
   rest=v.rest??(v.asOne===undefined?rest:v.asOne?1:-1);
   keepBg=v.keepBg??keepBg;
   if(draft){colorMask&=15;rest=rest===1?1:-1}
   else if(v.rest===undefined&&v.asOne&&colorMask)colorMask|=16;
   if(!draft){xor=v.xor??xor;soloBit=null}
   syncColors();
   src.value=v.src;num.value=v.k;pivot.value=v.pivot;min.value=v.min;
   el('kind').value=v.kind;el('holes').checked=v.holes;turn=v.turn;
   layers.forEach((l,i)=>{
    const item=v.layers[i];
    l.on.checked=item.on;l.follow.value=item.follow;l.value.value=item.n;l.angle.value=item.q;
   });
   zoom=v.view?.[0]??1;pitch=v.pitch??null;dx=dy=0;
   build(v.pick);
   workspace?.layout();
   if(v.view){
    dx=v.view[1]*pixelScale();dy=v.view[2]*pixelScale();draw();
   }
  }
  function stop(){
   workspace?.pause();
   clearInterval(timer);timer=0;
   el('play').firstChild.textContent='▶ Пуск';
  }
  function setup(mode){
   stop();
   if(mode==='first'||mode==='pm'){
    src.value='romb';num.value=mode==='pm'?3:1;
   }else if(mode==='prev')src.value=direction;
   if(mode!=='same'){
    pivot.value=isR()?255:rows-1;
    min.value=isR()||rows>=128?8:2;
   }
   for(const [i,l] of layers.entries()){
    l.on.checked=true;l.angle.value=i;
    l.follow.value=i%2&&mode!=='same'?(isR()?'anti':'last'):'now';
   }
   turn=true;el('kind').value='gap';el('holes').checked=true;
   pitch=null;zoom=1;dx=dy=0;build();
  }
  function build(index=0,fromPlayer=false){
   if(draft&&!fromPlayer){
    const end=isR()?512:limit;
    num.max=end;
    let lastDrawn;
    transport.bind(end,read(num),(k,running)=>{
     num.value=k;
     el('play').firstChild.textContent=running?'Ⅱ Пауза':'▶ Пуск';
     if(lastDrawn!==k)build(index,true);
     lastDrawn=k;index=0;
    });
    return;
   }
   const r=isR(),height=r?511:rows;
   num.max=r?512:limit;num.value=read(num);
   pivot.max=height-1;pivot.value=read(pivot);
   min.max=Math.max(2,height);min.value=read(min);
   const k=+num.value;
   el('minus').disabled=k===0;el('plus').disabled=k===+num.max;
   const frames=layers.map(({on,value,angle,follow})=>{
    value.min=r?-512:0;value.max=num.max;follow.options[2].disabled=!r;
    if(follow.value==='now')value.value=k;
    if(follow.value==='last')value.value=Math.max(0,k-1);
    if(follow.value==='anti')value.value=-k;
    value.value=read(value);
    const t=+value.value;
    const f=r?(t<0?minus(-t):plus(t)):streams[src.value](t);
    return {f:search&&on.checked&&el('kind').value==='gap'?visible(f,triangles):f,q:+angle.value,on:on.checked};
   });
   model=combine(frames,+pivot.value,+min.value,search,xor);
   const {counts,tips,squares,max,totals}=model;
   rasterDirty=true;
   counters.forEach((button,i)=>{
    if(button.hidden)return;
    const count=countsShown[i];
    button.firstChild.textContent=xor?'XOR '+(1-i)+'  ·  '+fmt(counts[1-i]):
     (count?count+' × 1':'0')+'  ·  '+fmt(counts[count]);
   });
   finder?.changed();
   workspace?.syncXor(xor,totals);
   workspace?.refreshAssembly();workspace?.signs.changed();
   workspace?.sync();
   el('hover').textContent='';
   if(!search){savedPick=index;draw();return}
   const complete=squares.filter(s=>s.boundary===4*Math.abs(s.d)).length;
   el('report').textContent='Вершины по углам 0°, 90°, 180°, 270°\n'+tips.map(t=>fmt(t.size)).join('  /  ')+
     '\nКвадратов из вершин · '+fmt(squares.length)+'   Сплошных границ · '+fmt(complete)+
     '\nБлок единиц по сетке до поворота · '+max+' × '+max;
   pick.replaceChildren();
   if(!squares.length)pick.add(new Option('Нет точного квадрата',''));
   squares.forEach(({boundary,d},i)=>pick.add(new Option('№ '+(i+1)+'  ·  '+boundary+' / '+4*Math.abs(d)+' узлов',i)));
   pick.disabled=el('left').disabled=el('right').disabled=!squares.length;
   select(index);
  }
  function select(index){
   const s=model.squares;
   pick.selectedIndex=s.length?(index+s.length)%s.length:0;
   const a=s[pick.selectedIndex];
   el('detail').textContent=a?'Сторона '+Math.abs(a.d)+'√2 · высоты дыр '+a.points.map(p=>p.h).join(', ')+
    '\n'+a.points.map(p=>'('+p.x+', '+p.y+')').join('  '):'Нет четырёх подходящих вершин. Попробуйте «Первая дырка».';
   draw();
  }
  // Read the composed bit without touching the four source planes. Empty
  // cells and filtered colours stay empty. Glyphs stay upright at 45°.
  function drawDigits(u,inkColors,source=model){
   const {radius,w,mask,ink,channels,values}=source,mat=ctx.getTransform(),inv=mat.inverse();
   const digits=inkColors.map(c=>dark(c)?'#ffffff':'#061422');
   const corners=[0,canvas.width].flatMap(x=>[0,canvas.height].map(y=>inv.transformPoint({x,y})));
   const range=axis=>[Math.max(-radius,Math.floor(Math.min(...corners.map(p=>p[axis])))),
    Math.min(radius,Math.ceil(Math.max(...corners.map(p=>p[axis]))))];
   const [left,right]=range('x'),[top,bottom]=range('y');
   ctx.save();ctx.resetTransform();
   ctx.font='bold '+Math.max(8,Math.floor(u*.65))+'px monospace';
   ctx.textAlign='center';ctx.textBaseline='middle';
   for(let y=top;y<=bottom;y++){
    let i=(y+radius)*w+left+radius;
    for(let x=left;x<=right;x++,i++){
     if(!(ink[i]&channels))continue;
     const m=values[mask[i]];
     if(inkColors[m]===null)continue;
     const cx=mat.a*x+mat.c*y+mat.e,cy=mat.b*x+mat.d*y+mat.f;
     if(cx<-u||cx>canvas.width+u||cy<-u||cy>canvas.height+u)continue;
     ctx.fillStyle=digits[m];
     ctx.fillText(model.values[model.mask[i]]?'1':'0',cx,cy);
    }
   }
   ctx.restore();
  }
  function draw(){
   if(!model)return;
   const width=canvas.clientWidth,height=canvas.clientHeight,dpr=window.devicePixelRatio||1;
   canvas.width=Math.round(width*dpr);canvas.height=Math.round(height*dpr);
   const {w,tips,squares}=model;
   const scale=pixelScale();
   ctx.scale(dpr,dpr);ctx.translate(width/2+dx,height/2-(workspace?0:14)+dy);
   const u=pitch||scale*dpr;
   workspace?.scale(u,pitch===null&&zoom===1,model.w);
   if(turn)ctx.rotate(Math.PI/4);
   const rotation=el('turn');
   if(rotation.getAttribute('aria-pressed')!==String(turn)){
    rotation.setAttribute('aria-pressed',turn);
    rotation.firstElementChild.textContent=turn?'45°':'0°';
    rotation.title=turn?'Ромб · 45°. Вернуть квадрат':'Квадрат · 0°. Повернуть в ромб';
   }
   ctx.scale(scale,scale);
   ctx.imageSmoothingEnabled=false;
   if(draft)el('average').hidden=u>=1;
   const found=workspace?.areas.projection(model,+num.value);
   const source=found||model,inkColors=found?(found.colors||workspace.areas.colors):workspace?.inverted?swapped:paint;
   // Keep subpixel averaging and pixel alignment for isolated findings.
   // At large scales use the existing outlines and corner indicators.
   if(found&&!found.colors&&u>=6)workspace.areas.paint(ctx,model,+num.value);
   else if(u<1)drawAverage(ctx,source,inkColors,u,turn,averageCache);
   else{
    if(rasterDirty||areaRaster!==found?.ink){
     raster(image,source,inkColors);rasterDirty=false;areaRaster=found?.ink;
    }
    ctx.drawImage(image,-w/2,-w/2);
   }
   if(found){
    if(u>=9)drawDigits(u,inkColors,found);
    workspace.assembly.paint(ctx,scale);
    workspace.rectangle.paint(ctx,source,inkColors);
    workspace.refreshLens();
    return;
   }
   if(scale>9){
    ctx.beginPath();
    for(let i=0;i<=w;i++){
     ctx.moveTo(i-w/2,-w/2);ctx.lineTo(i-w/2,w/2);
     ctx.moveTo(-w/2,i-w/2);ctx.lineTo(w/2,i-w/2);
    }
    ctx.lineWidth=.6/scale;ctx.strokeStyle=scheme.grid+'40';ctx.stroke();
   }
   workspace?.areas.paint(ctx,model,+num.value);
   if(workspace&&u>=9)drawDigits(u,inkColors);
   const square=squares[pick.selectedIndex];
   const mark=(p,q,selected)=>{
    const [x,y]=rotate(0,1,q),r=p.h-1;
    ctx.beginPath();ctx.moveTo(p.x,p.y);
    ctx.lineTo(p.x-r*x-r*y,p.y-r*y+r*x);ctx.lineTo(p.x-r*x+r*y,p.y-r*y-r*x);ctx.closePath();
    ctx.strokeStyle=layerColors[q];ctx.lineWidth=(selected?1.7:.85)/scale;
    ctx.globalAlpha=selected?1:.63;ctx.stroke();ctx.globalAlpha=1;
    if(selected){ctx.fillStyle=layerColors[q]+'25';ctx.fill()}
   };
   if(tips&&el('holes').checked){
    tips.forEach((set,q)=>{for(const p of set.values())mark(p,q,false)});
    square?.points.forEach((p,q)=>mark(p,q,true));
   }
   if(square){
    ctx.beginPath();square.points.forEach(p=>ctx.lineTo(p.x,p.y));ctx.closePath();
    const full=square.boundary===4*Math.abs(square.d);
    ctx.lineWidth=2/scale;ctx.strokeStyle=full?scheme.solid:scheme.broken;
    if(!full)ctx.setLineDash([6/scale,4/scale]);ctx.stroke();ctx.setLineDash([]);
    square.points.forEach(({x,y},q)=>{
     ctx.beginPath();ctx.arc(x,y,4.5/scale,0,Math.PI*2);ctx.fillStyle=layerColors[q];ctx.fill();
     ctx.lineWidth=1/scale;ctx.strokeStyle=scheme.rim;ctx.stroke();
    });
   }
   finder?.paint(ctx);
   workspace?.signs.paint(ctx);
   workspace?.assembly.paint(ctx,scale);
   workspace?.rectangle.paint(ctx,source,inkColors);
   workspace?.refreshLens();
  }
  let beforeAssembly;
  function assemblyCamera(on){
   if(on){
    beforeAssembly={zoom,pitch,dx,dy};
    setPitch(null);
   }else{
    ({zoom,pitch,dx,dy}=beforeAssembly);
    draw();
   }
  }
  // Opening the pane reduces the viewport. Pan only as far as necessary
  // to keep the chosen cells visible. Never move the selection in the grid.
  function showRectangle(r){
   if(r){
    const u=pixelScale()*(turn?Math.SQRT1_2:1);
    const x=r.x+(r.width-1)/2,y=r.y+(r.height-1)/2;
    const pan=(offset,center,span,space,pad=4)=>{
     const room=Math.floor((space-u*span)/2);
     const limit=Math.max(0,room-(room>=pad?pad:4));
     return Math.max(-limit,Math.min(limit,offset+center*u))-center*u;
    };
    dx=pan(dx,turn?x-y:x,turn?r.width+r.height:r.width,canvas.clientWidth);
    dy=pan(dy,turn?y+x:y,turn?r.width+r.height:r.height,canvas.clientHeight,48);
   }
   draw();
  }
  function revealMatch(points,controls=[]){
   const {radius}=model,c=turn?Math.SQRT1_2:1,s=turn?Math.SQRT1_2:0;
   let left=Infinity,top=Infinity,right=-Infinity,bottom=-Infinity;
   for(const [col,row] of points){
    const x=(col-radius)*c-(row-radius)*s,y=(col-radius)*s+(row-radius)*c;
    left=Math.min(left,x);right=Math.max(right,x);top=Math.min(top,y);bottom=Math.max(bottom,y);
   }
   const dpr=window.devicePixelRatio||1;
   const box=canvas.getBoundingClientRect(),W=box.width,H=box.height;
   const spanX=right-left+4,spanY=bottom-top+4;
   let fit=0,cx=0,cy=0;
   // Fit the selection in a free rectangle between floating controls.
   // For each horizontal interval, look at the unoccupied vertical gaps.
   const blocks=controls.map(node=>node.getBoundingClientRect()).filter(b=>b.width&&b.height)
    .map(b=>({x:b.left-box.left,r:b.right-box.left,y:b.top-box.top,b:b.bottom-box.top}))
    .sort((a,b)=>a.y-b.y);
   for(const x of [0,...blocks.map(b=>b.r)])for(const r of [W,...blocks.map(b=>b.x)]){
    if(r<=x)continue;
    let y=0;
    function consider(end){
     const scale=Math.min((r-x)/spanX,(end-y)/spanY);
     if(scale>fit){fit=scale;cx=(x+r-W)/2;cy=(y+end-H)/2}
    }
    for(const block of blocks)if(block.x<r&&block.r>x){
     consider(block.y);y=Math.max(y,block.b);
    }
    consider(H);
   }
   fit=Math.min(32,dpr*(fit||Math.min(W/spanX,H/spanY)));
   pitch=fit>=1?Math.floor(fit):1/Math.ceil(1/fit);
   dx=cx-(left+right)*pixelScale()/2;dy=cy-(top+bottom)*pixelScale()/2;
   draw();
  }
  function matchImage(title,at,mark){
   const output=document.createElement('canvas'),raw=document.createElement('canvas'),{w}=model;
   const unit=Math.max(1,Math.min(20,Math.floor(3200/(turn?w*Math.SQRT2:w))));
   const size=Math.ceil(unit*w*(turn?Math.SQRT2:1));
   output.width=Math.max(380,size);output.height=size+32;
   const out=output.getContext('2d');
   out.fillStyle=background();out.fillRect(0,0,output.width,output.height);
   out.fillStyle=dark(rgb(background()))?'#deedf8':'#061422';out.font='bold 14px system-ui';
   out.fillText('Квадроромб · '+title+' · кадр '+at,8,21,output.width-16);
   raster(raw,model,workspace.inverted?swapped:paint);
   out.translate(output.width/2,32+size/2);
   if(turn)out.rotate(Math.PI/4);
   out.scale(unit,unit);out.imageSmoothingEnabled=false;
   out.drawImage(raw,-w/2,-w/2);mark(out,true);
   return output;
  }
  click('average',()=>setPitch(1));
  function fit(){setPitch(null)}
  function magnify(by,x=0,y=0){
   if(pitch!==null){zoom=pixelScale()/fitScale();pitch=null}
   const next=Math.min(128,Math.max(.25,zoom*by));
   dx=x-(x-dx)*next/zoom;dy=y-(y-dy)*next/zoom;zoom=next;draw();
  }
  function step(d){
   num.value=+num.value+d;build();
   if(+num.value===+num.max)stop();
  }
  click('minus',()=>{stop();step(-1)});click('plus',()=>{stop();step(1)});
  click('zero',()=>{stop();num.value=0;build()});
  click('play',()=>{
   if(draft)return transport.play();
   if(timer)return stop();
   if(+num.value===+num.max){num.value=0;build()}
   el('play').firstChild.textContent='Ⅱ Пауза';timer=setInterval(()=>step(1),800);
  });
  for(const mode of ['first','pm','same'])click(mode,()=>setup(mode));
  click('pair',()=>{
   stop();
   if(!isR())setup('pm');
   layers.forEach((l,i)=>{l.on.checked=i<2;l.follow.value=i%2?'anti':'now';l.angle.value=i<2?0:i});
   build();
  });
  click('prevset',()=>setup('prev'));
  click('turn',()=>{turn=!turn;draw()});
  click('example',()=>{stop();restore({...example(),rows})});
  click('transfer',()=>{
   if(draft)transport.pause();else stop();
   const url=new URL(draft?'../issledovanie/kvadrotron/four.html?v=260#four45':'../../mayatnik/romb-2.html?v=1271',location.href);
   url.searchParams.set('four',JSON.stringify(snapshot()));
   window.open(url.href,'_blank','noopener');
  });
  click('back',()=>standalone?location.assign('./?v=249#dock'):draft?close():dialog.close());
  if(draft){
   click('in',()=>magnify(1.5));click('out',()=>magnify(1/1.5));click('fit',fit);
  }
  click('left',()=>select(pick.selectedIndex-1));click('right',()=>select(pick.selectedIndex+1));
  listen(pick,'change',()=>select(pick.selectedIndex));
  click('search',()=>{
   if(search)savedPick=Math.max(0,pick.selectedIndex);
   search=!search;
   const button=el('search');
   button.setAttribute('aria-pressed',search);
   const label=search?'Поиск дыр · вкл':'Поиск дыр · выкл';
   button.firstChild.textContent=workspace?window.HubButtonText.shortCaption(search?'Поиск · вкл':'Поиск · выкл'):label;
   button.setAttribute('aria-label',label);
   button.title=search?'Остановить поиск дыр и квадратов':'Включить поиск дыр и квадратов на каждом кадре';
   el('analysis').hidden=!search;
   if(!search){pick.replaceChildren();el('report').textContent=el('detail').textContent=''}
   build(savedPick,true);
   workspace?.layout();
  });
  listen(el('holes'),'change',draw);
  listen(src,'change',()=>{
   if(!isR())direction=src.value;
   setup(isR()?'signed':'prev');
  });
  for(const o of [controls,num,pivot,min,el('kind')])listen(o,'change',()=>{stop();build()});
  let wheel=0,lastWheel=0;
  listen(canvas,'wheel',e=>{
   e.preventDefault();
   const x=e.offsetX-canvas.clientWidth/2,y=e.offsetY-canvas.clientHeight/2;
   if(!workspace){magnify(e.deltaY<0?1.25:.8,x,y+14);return}
   const delta=e.deltaY*(e.deltaMode===1?16:e.deltaMode===2?canvas.clientHeight:1);
   if(!delta)return;
   if(Math.sign(wheel)!==Math.sign(delta)||e.timeStamp-lastWheel>250)wheel=0;
   lastWheel=e.timeStamp;wheel+=delta;
   if(Math.abs(wheel)>=24||e.ctrlKey){adjust(-wheel,x,y);wheel=0}
  });
  listen(canvas,'pointerdown',e=>{if(e.button!==0)return;canvas.setPointerCapture(e.pointerId);drag=[e.clientX-dx,e.clientY-dy]});
  listen(canvas,'lostpointercapture',()=>{drag=null});
  listen(canvas,'pointermove',e=>{
   if(drag){dx=e.clientX-drag[0];dy=e.clientY-drag[1];draw();return}
   const dpr=window.devicePixelRatio||1;
   const p=ctx.getTransform().inverse().transformPoint({x:e.offsetX*dpr,y:e.offsetY*dpr});
   const x=Math.round(p.x),y=Math.round(p.y),{radius,w,mask,ink}=model,index=(radius+y)*w+radius+x;
   el('hover').textContent=Math.max(Math.abs(x),Math.abs(y))>radius?'':'X '+x+' · Y '+y+'   '+Array.from('ABCD',(id,k)=>id+' '+(mask[index]>>k&1?'1':ink[index]>>k&1?'0':'·')).join('  ')+
    (xor?'  · XOR '+(ink[index]&xor?model.values[mask[index]]:'·'):'');
  });
  listen(dialog,'keydown',e=>{
   e.stopPropagation();
   if(workspace)return;
   if(draft&&e.key==='Escape'){e.preventDefault();close();return}
   if(e.key==='Enter'&&e.target.matches('input'))e.target.blur();
   if(!e.target.matches('input,select')&&['ArrowLeft','ArrowRight'].includes(e.key)){
    e.preventDefault();stop();step(e.key==='ArrowLeft'?-1:1);
   }
  });
  const observer=new ResizeObserver(draw);
  function close(){
   stop();finder?.destroy();workspace?.destroy();observer.disconnect();ctrl.abort();canvas.width=1;dialog.replaceChildren();
   if(draft)transport.release();
  }
  if(draft){
   listen(dialog,'keydown',e=>{
    if(e.code==='Space'&&!e.target.matches('button,select,input,a')){
     e.preventDefault();transport.play();
    }
   });
   el('back').querySelector('span').textContent='← К полю';
   el('transfer').querySelector('span').textContent='Квадроромб ↗';
   el('transfer').title='Открыть сборку на отдельной странице «Квадроромб»';
   el('guide').href='../issledovanie/kvadrotron-guide.html?v=32#four';
  }else{
   if(!standalone){listen(dialog,'close',close);dialog.showModal()}
   workspace=window.mountFourWorkspace?.({dialog,canvas,num,el,standalone,listen,
    seek:value=>{num.value=value;build()},
    waiting:()=>finder?.waiting(),escapeFind:()=>finder?.escape(),
    drawField:draw,showRectangle,assemblyCamera,revealSign:revealMatch,
    assemblyFrame:()=>({model,k:+num.value,max:+num.max,pivot:+pivot.value,source:src.selectedOptions[0].textContent}),
    assemblyExample:k=>{stop();restore(decode((k===9||k===65?'side':'xor')+k))},
    share:snapshot,setPitch,adjust,xorModes,selectXor,scheme,setPalette,repaint(){rasterDirty=true;draw()}
   });
  }
  workspace?.setBackground(background());
  src.value=direction;num.value=n;
  if(initial)restore(initial);
  else setup(preset==='#four45'?'first':preset==='#fourpm'?'pm':'prev');
  if(workspace){
   finder=mountFourFind({...workspace.find,canvas,scheme,model:()=>model,snapshot,restore,stop,draw,
    reveal:revealMatch,image:matchImage});
   finder.opened();
   if(standalone){
    const params=new URLSearchParams(location.search),signs=params.get('signs');
    if(params.has('assembly'))workspace.assembly.open(params.get('assembly'),+params.get('rows'));
    workspace.rectangle.restore(params.get('rect'));
    if(signs==='digits'||/^[0-9]$/.test(signs))workspace.signs.digits(signs,params.get('signAuto')==='1');
   }
  }
  observer.observe(canvas);
  return {close};
 }
 // Растр заготовки строится из тех же знаковых кадров, только при показе карточки.
 function preview(canvas){
  const v=example(),a=rhomb(1)(v.k),b=rhomb(-1)(v.k);
  const model=combine(v.layers.map(l=>({...l,f:l.n<0?b:a})),v.pivot,v.min);
  const image=document.createElement('canvas');raster(image,model);
  const ctx=canvas.getContext('2d'),w=canvas.width;
  ctx.fillStyle='#04090e';ctx.fillRect(0,0,w,w);
  ctx.translate(w/2,w/2);ctx.rotate(Math.PI/4);ctx.drawImage(image,-w/2,-w/2,w,w);
 }
 return Object.assign(mount,{combine,pendulum,decode,example,preview,presetId,countPalette});
})();
