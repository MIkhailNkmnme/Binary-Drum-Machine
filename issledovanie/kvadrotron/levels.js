// Кватроскоп I. Счётчик приходов по адресу ячейки до проекции в 3D.
function kvLevels(dialog,source){
 'use strict';
 const find=s=>dialog.querySelector(s),canvas=find('canvas'),context=canvas.getContext('2d');
 const {rows,cycle,levels}=source,tracks=find('[data-tracks]'),labels=find('[data-labels]'),read=find('[data-read]');
 const count=find('[data-count]'),unit=find('[data-unit]'),form=find('[data-form]'),order=find('[data-order]');
 const recent=find('[data-recent]');
 let historySize=Number(recent.value);
 recent.onchange=()=>{
  historySize=clamp(Math.trunc(recent.valueAsNumber)||1,1,Number(recent.max));
  recent.value=historySize;count.value='recent';redraw();
 };
 const abort=new AbortController(),listen=(el,type,fn)=>el.addEventListener(type,fn,{signal:abort.signal});
 const clamp=(v,min,max)=>Math.min(max,Math.max(min,v));
 const mod=(v,n)=>(v%n+n)%n;
 const bits=new Uint8Array(256);
 for(let i=1;i<256;i++)bits[i]=bits[i>>1]+(i&1);
 // Координаты левого верхнего угла в половинах клетки. Внутри одной
 // шахматки перенос одинаков для всех рамок уровня и взаимно однозначен.
 // Для каждой шахматки храним по одному флагу на каждый такт цикла.
 function prepare(level){
  if(level.cells)return;
  const map=new Map(),s=level.size;
  for(const [board,{points,path}] of level.boards.entries()){
   if(level.hidden&(1<<board))continue;
   for(let k=0;k<cycle;k++){
    const dx=path[k].x*s,dy=path[k].y*s,flag=1<<(k+8*board);
    for(let i=0;i<points.length;i+=2){
     const x=2*points[i]+dx,y=2*points[i+1]+dy;
     if(source.visible&&!source.visible(Math.floor(y/2),Math.ceil((y+s)/2)-1))continue;
     const key=y*4096+x;
     map.set(key,(map.get(key)||0)|flag);
    }
   }
  }
  const cells=level.cells=new Uint32Array(map.size*2);
  let i=0,peak=0;
  for(const [key,mask] of map){
   cells[i++]=key;cells[i++]=mask;
   peak=Math.max(peak,bits[mask&255]+bits[mask>>8]);
  }
  level.peak=peak;
  for(const b of level.boards)b.points=null;
 }
 let yaw,pitch,zoom,panX,panY,drag,cursor,scene=[],raf=0,last=0,dirty=true;
 function redraw(){dirty=true;if(!raf&&dialog.open)raf=requestAnimationFrame(tick)}
 function home(){
  yaw=-.52;pitch=.21;zoom=1;panX=panY=0;redraw();
 }
 const button=(text,title,fn)=>{
  const b=document.createElement('button');
  b.className='gz-hx';b.title=title;b.setAttribute('aria-label',title);
  b.append(document.createElement('span'));b.firstChild.textContent=text;b.onclick=fn;
  return b;
 };
 function pressed(b,v){b.classList.toggle('gz-on',v);b.setAttribute('aria-pressed',String(v))}
 function track(name,values,start,length,hz,axis,gap){
  const el=document.createElement('article'),nav=document.createElement('nav');
  const n=values.length,t={start,n,length,hz,axis,gap,run:false,carry:0};
  const step=(k,wake=true)=>{
   if(t.lap){
    const at=Math.max(0,(t.lap-1)*n+t.start+k);
    t.lap=Math.floor(at/n)+1;t.start=at%n;
    if(document.activeElement!==t.lapInput)t.lapInput.value=t.lap;
   }else t.start=mod(t.start+k,n);
   if(wake)redraw();else dirty=true;
  };
  const play=button('▶',name+' · Пуск или пауза',()=>{t.run=!t.run;t.carry=0;redraw()});
  el.innerHTML='<b>'+name+'</b>';
  el.append(play,button('‹',name+' · Назад',()=>step(-1)),button('›',name+' · Вперёд',()=>step(1)),nav);
  const buttons=values.map((value,i)=>{
   const b=button(value,name+' · Начать с '+value,()=>{t.start=i;redraw()});
   b.dataset.index=i;nav.append(b);return b;
  });
  function field(key,text,min,max,increment,title){
   const label=document.createElement('label'),input=document.createElement('input');
   label.title=title;input.setAttribute('aria-label',name+' · '+text);
   Object.assign(input,{type:'number',min,max,step:increment,value:t[key]});
   label.append(text,input);el.append(label);
   input.onchange=()=>{
    const v=input.valueAsNumber;
    if(Number.isFinite(v))t[key]=clamp(increment===1?Math.trunc(v):v,min,max);
    input.value=t[key];t.carry=0;redraw();
   };
   return input;
  }
  field('length','Окно',1,n,1,'Сколько подряд показывать, с переходом через конец цикла');
  field('hz','Гц',0,30,.25,'Сдвигов окна за секунду. Ноль останавливает только эту дорожку');
  const select=document.createElement('select');
  select.setAttribute('aria-label',name+' · Направление');
  for(const dir of ['+X','−X','+Y','−Y','+Z','−Z'])select.add(new Option(dir,dir));
  select.value=axis;select.onchange=()=>{t.axis=select.value;redraw()};el.append(select);
  field('gap','Зазор',-4096,4096,.5,'Между гранями в клетках. Отрицательный зазор сближает слои');
  tracks.append(el);
  t.update=()=>{
   const list=Array.from({length:t.length},(_,j)=>mod(t.start+j,n));
   buttons.forEach((b,i)=>{
    pressed(b,list.includes(i));b.classList.toggle('first',i===t.start);
   });
   pressed(play,t.run);play.firstChild.textContent=t.run?'Ⅱ':'▶';
   return list;
  };
  t.buttons=buttons;t.step=step;t.field=field;return t;
 }
 tracks.replaceChildren();
 find('[data-source]').textContent='Видно '+levels.length+' из 9 · '+rows+' ряд. · '+source.walk+' · '+cycle+' кадр. в цикле';
 const L=track('Уровни',levels.length?levels.map(l=>l.size):['—'],0,levels.length||1,.5,'+Z',Math.ceil(rows/12));
 const F=track('Кадры',Array.from({length:cycle},(_,i)=>i+1),source.start,Math.min(3,cycle),2,'+X',Math.ceil(rows/2));
 levels.forEach((l,i)=>L.buttons[i].style.setProperty('--c',l.boards[l.hidden&1?1:0].color));
 F.lap=source.lap;
 F.lapInput=F.field('lap','Круг',1,1048576,1,'Номер круга первого кадра окна. Круг 2 продолжает счёт после полного обхода');
 const reset=button('↺','С начала построения',()=>{
  F.run=L.run=false;F.lap=1;F.lapInput.value=1;
  L.start=F.start=L.carry=F.carry=0;redraw();
 });
 F.buttons[0].parentElement.before(reset);
 const play=find('[data-play]');
 play.onclick=()=>{const on=!(L.run||F.run);for(const t of [L,F]){t.run=on;t.carry=0}redraw()};
 find('[data-close]').onclick=()=>dialog.close();
 find('[data-home]').onclick=home;
 find('[data-front]').onclick=()=>{home();yaw=pitch=0};
 for(const b of dialog.querySelectorAll('[data-zoom]'))b.onclick=()=>magnify(1.4**Number(b.dataset.zoom));
 for(const el of [form,unit,count,order])el.onchange=redraw;
 function tick(now){
  raf=0;
  if(!dialog.open||document.hidden)return;
  const dt=last?(now-last)/1000:0;last=now;
  let active=false;
  for(const t of [L,F])if(t.run&&t.hz){
   active=true;t.carry+=dt*t.hz;
   const steps=Math.floor(t.carry);
   if(steps){t.step(steps,false);t.carry-=steps}
  }
  if(dirty){dirty=false;render()}
  if(active){if(!raf)raf=requestAnimationFrame(tick)}else last=0;
 }
 // Состав окна задаёт адреса тактов. Для истории отсчёт идёт от первого
 // кадра выбранного построения, включая законченные круги.
 function sample(frame,j){
  const end=(F.lap-1)*cycle+F.start+j;
  const length=count.value==='history'?end+1:count.value==='recent'?Math.min(end+1,historySize):
   count.value==='window'?j+1:1;
  let mask=0;
  for(let k=0;k<length%cycle;k++)mask|=1<<mod(frame-k,cycle);
  return {mask,rounds:Math.floor(length/cycle),from:end+2-length,to:end+1,frame};
 }
 // Вложенные группы. При нулевом зазоре плоскости границ совпадают.
 function pack(groups,t){
  const a='XYZ'.indexOf(t.axis[1]),sign=t.axis[0]==='+'?1:-1;
  const extent=[0,1,2].map(k=>Math.max(...groups.map(g=>g.extent[k])));
  const positions=[0];
  for(let i=1;i<groups.length;i++)
   positions.push(positions[i-1]+(groups[i-1].extent[a]+groups[i].extent[a])/2+t.gap);
  const lo=Math.min(...groups.map((g,i)=>positions[i]-g.extent[a]/2));
  const hi=Math.max(...groups.map((g,i)=>positions[i]+g.extent[a]/2));
  extent[a]=hi-lo;
  groups.forEach((g,i)=>{for(const p of g.parts)p.pos[a]+=sign*(positions[i]-(hi+lo)/2)});
  return {extent,parts:groups.flatMap(g=>g.parts)};
 }
 function arrange(ls,fs,rhomb){
  const block=(i,j)=>{
   const level=levels[i];prepare(level);
   const edge=level.size/2,rise=unit.value==='edge'?edge:1;
   const repeats=count.value==='history'?F.lap+Number(F.length>1):
    count.value==='recent'?Math.ceil(Math.min(historySize,F.lap*cycle+F.length-1)/cycle):1;
   const depth=rise*Math.max(1,count.value==='frame'?Math.min(2,level.peak):level.peak*repeats);
   return {extent:[2*rows,rhomb?2*rows+1:rows+1,depth],parts:[{
    level,edge,rise,depth,pos:[0,0,0],...sample(fs[j],j)
   }]};
  };
  return order.selectedIndex?pack(ls.map(i=>pack(fs.map((_,j)=>block(i,j)),F)),L):
   pack(fs.map((_,j)=>pack(ls.map(i=>block(i,j)),L)),F);
 }
 // Ортографическая проекция. Для одинаковых столбиков пересечение луча
 // с тремя парами граней вычисляем один раз на весь ракурс.
 let image,zbuffer,owner,index,width,height,ratio;
 function paintScene(axes,scale,rhomb,origin){
  const [X,Y,Z]=axes,[cx,cy]=origin,pixels=image.data;
  pixels.fill(0);zbuffer.fill(-Infinity);owner.fill(0);
  const stamps=new Map();
  function stamp(edge,rise,fill){
   const key=[edge,rise,fill].join('/');
   if(stamps.has(key))return stamps.get(key);
   const half=[edge/2,edge/2,rise/2],rgb=fill.slice(1).match(/../g).map(h=>parseInt(h,16));
   const radius=k=>Math.floor(axes.reduce((sum,v,i)=>sum+Math.abs(v[k])*half[i],0));
   const w=radius(0),h=radius(1),small=(2*w+1)*(2*h+1)<40000;
   function face(x,y){
    let far=-Infinity,near=Infinity,shade=1;
    for(let k=0;k<3;k++){
     const a=axes[k],u=a[0]*x+a[1]*y,d=a[2];
     if(!d){if(Math.abs(u)>half[k])return null;continue}
     const center=-u/d,r=half[k]/Math.abs(d);
     far=Math.max(far,center-r);
     if(center+r<near){near=center+r;shade=k===2?1:k===0 ? .75 : d>0 ? .56 : 1.12}
    }
    return near>=far?[x,y,near,rgb[0]*shade,rgb[1]*shade,rgb[2]*shade]:null;
   }
   const dots=[];
   if(small)for(let y=-h;y<=h;y++)for(let x=-w;x<=w;x++){
    const p=face(x,y);if(p)dots.push(p);
   }
   const out={w,h,small,face,dots,point:dots.length===1?dots[0]:null};
   stamps.set(key,out);return out;
  }
  function put(k,z,p,id,i){
   if(z<zbuffer[k])return;
   zbuffer[k]=z;owner[k]=id;index[k]=i;
   const a=4*k;
   pixels[a]=p[3];pixels[a+1]=p[4];pixels[a+2]=p[5];pixels[a+3]=255;
  }
  function draw(u,v,z,s,id,i){
   u=Math.round(u);v=Math.round(v);
   if(u+s.w<0||u-s.w>=width||v+s.h<0||v-s.h>=height)return;
   if(s.point){put(v*width+u,z+s.point[2],s.point,id,i);return}
   if(s.small){
    for(const p of s.dots){
     const x=u+p[0],y=v+p[1];
     if(x>=0&&x<width&&y>=0&&y<height)put(y*width+x,z+p[2],p,id,i);
    }
   }else{
    for(let y=Math.max(-v,-s.h);y<=Math.min(height-1-v,s.h);y++)
     for(let x=Math.max(-u,-s.w);x<=Math.min(width-1-u,s.w);x++){
      const p=s.face(x,y);if(p)put((v+y)*width+u+x,z+p[2],p,id,i);
     }
   }
  }
  let peak=0;
  for(const [id,part] of scene.entries()){
   const {pos,edge,depth,level,mask,rounds,rise}=part,{cells,boards}=level;
   part.total=0;
   const x0=pos[0]-rows+edge/2,y0=-(rhomb?2*rows+1:rows+1)/2+edge/2;
   const sprites=[[],[]];
   for(let i=0;i<cells.length;i+=2){
    const flags=cells[i+1],a=flags&255,b=flags>>8;
    const first=bits[a&mask]+rounds*bits[a],second=bits[b&mask]+rounds*bits[b],n=first+second;
    if(!n)continue;
    const board=first>=second?0:1;
    const s=sprites[board][n]??=stamp(edge*scale,n*rise*scale,boards[board].color);
    const key=cells[i],row=key>>12,x=x0+(key&4095)/2,y=y0+row/2,z=pos[2]+(n*rise-depth)/2;
    const reflected=rhomb&&row<2*rows;
    peak=Math.max(peak,n);part.total+=n*(reflected?2:1);
    const u=cx+scale*(X[0]*x+Z[0]*z),v=cy+scale*(X[1]*x+Z[1]*z),d=scale*(X[2]*x+Z[2]*z);
    const dy=scale*(pos[1]+y);
    draw(u,v+Y[1]*dy,d+Y[2]*dy,s,id+1,i);
    if(reflected){
     const ry=scale*(pos[1]-y);
     draw(u,v+Y[1]*ry,d+Y[2]*ry,s,id+1,i+1);
    }
   }
  }
  context.putImageData(image,0,0);
  return peak;
 }
 let summary='';
 function inspect(){
  read.textContent=summary;
  if(!cursor||!scene.length)return;
  const x=Math.floor(cursor[0]*ratio),y=Math.floor(cursor[1]*ratio);
  if(x<0||x>=width||y<0||y>=height)return;
  const k=y*width+x,part=scene[owner[k]-1];if(!part)return;
  const {level,mask,rounds,from,to,frame,edge,rise}=part;
  const i=index[k]&~1,key=level.cells[i],flags=level.cells[i+1];
  const col=(key&4095)/2,row=(key>>12)/2;
  const a=bits[flags&mask]+bits[flags&255]*rounds,b=bits[(flags>>8)&mask]+bits[flags>>8]*rounds;
  read.textContent='Уровень '+level.size+' · Кадр '+to+' (фаза '+(frame+1)+')'+' · X '+col+'  Y '+(index[k]&1?2*rows+1-row-edge:row)+
   ' · Шаги '+from+'–'+to+' · Единиц '+(a+b)+' ('+a+' + '+b+') · Высота '+(a+b)*rise;
 }
 function render(){
  const ls=L.update(),fs=F.update();
  pressed(play,L.run||F.run);play.firstChild.textContent=L.run||F.run?'Ⅱ Пауза':'▶ Пуск';
  labels.replaceChildren();
  if(!levels.length){
   read.textContent='В построении нет видимых уровней. Включите рамки в таблице или откройте «Все 9».';
   return;
  }
  const rhomb=form.selectedIndex===0,group=arrange(ls,fs,rhomb);
  scene=group.parts;
  ratio=Math.min(devicePixelRatio||1,2);
  const w=Math.max(1,Math.round(canvas.clientWidth*ratio)),h=Math.max(1,Math.round(canvas.clientHeight*ratio));
  if(width!==w||height!==h){
   width=canvas.width=w;height=canvas.height=h;
   image=context.createImageData(w,h);
   zbuffer=new Float32Array(w*h);owner=new Uint8Array(w*h);index=new Uint32Array(w*h);
  }
  const ca=Math.cos(yaw),sa=Math.sin(yaw),ce=Math.cos(pitch),se=Math.sin(pitch);
  const axes=[[ca,sa*se,sa*ce],[0,ce,-se],[-sa,ca*se,ca*ce]];
  const span=k=>axes.reduce((v,a,i)=>v+Math.abs(a[k])*group.extent[i],0);
  const scale=.95*zoom*Math.min(w/span(0),Math.max(1,h-68*ratio)/span(1));
  const center=[w/2+panX*ratio,h/2+panY*ratio];
  const peak=paintScene(axes,scale,rhomb,center);
  const totals=fs.map(f=>scene.reduce((sum,p)=>sum+(p.frame===f?p.total:0),0).toLocaleString('ru-RU'));
  summary=peak?'Макс. в ячейке '+peak+' · Суммы по кадрам '+totals.join(' / ')+' · Укажите ячейку':
   'В этом окне единиц нет. Измените кадр или уровень.';
  inspect();
  const seen=[];
  for(const f of fs){
   const parts=scene.filter(p=>p.frame===f);
   const projected=k=>parts.map(p=>axes.reduce((v,a,i)=>v+a[k]*p.pos[i],0));
   const xs=projected(0),ys=projected(1);
   const x=(center[0]+scale*(Math.min(...xs)+Math.max(...xs))/2)/ratio;
   const y=(center[1]+scale*(Math.min(...ys)-Math.abs(ce)*(rhomb?rows+.5:(rows+1)/2)))/ratio;
   if(x<0||x>w/ratio)continue;
   const b=document.createElement('span');
   b.textContent='Кадр '+parts[0].to+(parts[0].to===parts[0].from?'':' · '+parts[0].from+'–'+parts[0].to);
   const radius=12+4*b.textContent.length,left=clamp(x,radius,w/ratio-radius);
   const anchor=clamp(y-4,28,h/ratio-34);
   const top=Array.from({length:2*fs.length+1},(_,i)=>anchor+(i%2?1:-1)*Math.ceil(i/2)*29)
    .find(t=>t>=28&&t<=h/ratio-34&&!seen.some(p=>Math.abs(p.left-left)<p.radius+radius&&Math.abs(p.top-t)<28));
   if(top===undefined)continue;
   seen.push({left,top,radius});
   b.style.left=left+'px';b.style.top=top+'px';labels.append(b);
  }
 }
 function magnify(factor,x=0,y=0){
  const value=clamp(zoom*factor,.1,64);
  panX=x+(panX-x)*value/zoom;panY=y+(panY-y)*value/zoom;zoom=value;redraw();
 }
 listen(canvas,'wheel',e=>{
  e.preventDefault();
  magnify(e.deltaY>0?1/1.15:1.15,e.offsetX-canvas.clientWidth/2,e.offsetY-canvas.clientHeight/2);
 });
 listen(canvas,'pointerdown',e=>{
  canvas.setPointerCapture(e.pointerId);
  drag={x:e.clientX,y:e.clientY,pan:e.shiftKey||e.button===2};
  cursor=[e.offsetX,e.offsetY];inspect();
 });
 listen(canvas,'pointermove',e=>{
  cursor=[e.offsetX,e.offsetY];
  if(!drag){inspect();return}
  const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
  if(drag.pan){panX+=dx;panY+=dy}
  else{yaw+=dx*.009;pitch-=dy*.009}
  drag.x=e.clientX;drag.y=e.clientY;redraw();
 });
 listen(canvas,'lostpointercapture',()=>{drag=null});
 listen(canvas,'pointerleave',()=>{if(!drag){cursor=null;inspect()}});
 listen(canvas,'contextmenu',e=>e.preventDefault());
 listen(dialog,'keydown',e=>{
  e.stopPropagation();
  if(e.key==='Enter'&&e.target.matches('input'))e.target.blur();
  if(e.target.closest('input,select')||e.key==='Escape')return;
  if(e.key===' '&&!e.target.closest('button'))play.click();
  else if(e.key==='ArrowLeft'||e.key==='ArrowRight')F.step(e.key==='ArrowLeft'?-1:1);
  else if(e.key==='ArrowUp'||e.key==='ArrowDown')L.step(e.key==='ArrowUp'?1:-1);
  else return;
  e.preventDefault();
 });
 listen(document,'visibilitychange',()=>{last=0;redraw()});
 const observer=new ResizeObserver(redraw);
 listen(dialog,'close',()=>{
  cancelAnimationFrame(raf);observer.disconnect();abort.abort();tracks.replaceChildren();
  for(const b of dialog.querySelectorAll('button,select,input'))b.onclick=b.onchange=null;
  canvas.width=canvas.height=1;
 });
 dialog.showModal();observer.observe(canvas);canvas.focus();home();
}
