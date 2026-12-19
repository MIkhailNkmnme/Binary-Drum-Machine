(()=>{
const root=document.getElementById("z-four-views"),sel=q=>root.querySelector(q),all=q=>Array.from(root.querySelectorAll(q));
const frames=phaseReliefFrames;
const can=sel('canvas'),ctx=can.getContext("2d",{alpha:false}),num=x=>x.toLocaleString("ru-RU"),names=['I','II','III','IV'];
const forms={original:'Исходник',bi:'Бирамида',tips:'Общая вершина',tetra:'Тетраэдр'};
const directions={up:'все вверх',down:'все вниз',center:'поровну в обе стороны',split:'единицы вверх, нули вниз'};
// Нижняя граница в долях высоты. Верхняя всегда на одну полную высоту выше.
function baseFraction(bit){
 if(st.direction==='center')return -.5;
 if(st.direction==='down'||(st.direction==='split'&&bit===0))return -1;
 return 0;
}
function interval(cell){
 const low=baseFraction(cell.bit)*cell.h;
 return 'от '+num(low||0)+' до '+num(low+cell.h);
}
const defaults={frame:134,form:'bi',layer:'xor',measure:'cell',direction:'up',angle:23,yaw:1.79,amplitude:55};
const cap=(a,m,n)=>Math.max(m,Math.min(n,a));
const embedded=document.documentElement.classList.contains('embedded');
let st,mesh,hot=[],request=0,drag=null,active=false;
const url=new URL(location.href), params=url.searchParams;
const storageKey='phase-relief-'+(embedded?'pyramid':'paper');
function initialState(){
 let saved={};
 if(!params.has('form')&&!params.has('frame')){
   try{saved=JSON.parse(localStorage.getItem(storageKey))||{}}catch{}
 }
 const q={...defaults,...saved,...Object.fromEntries(params)};
 const form=Object.hasOwn(forms,q.form)?q.form:'bi';
 const angle=form==='original'?39:form==='tetra'?44:23;
 const yaw=form==='original'?1.99:form==='tetra'?-1.73:1.79;
 const value=(key,fallback,min,max)=>{
   const n=Number(params.get(key)??saved[key]);
   return Number.isFinite(n)?cap(n,min,max):fallback;
 };
 return {frame:frames[+q.frame]?+q.frame:134,form,layer:q.layer==='centres'?'centres':'xor',
   direction:Object.hasOwn(directions,q.direction)?q.direction:defaults.direction,
   measure:q.measure==='row'?'row':'cell',angle:Math.round(value('angle',angle,-90,90)),
   yaw:value('yaw',yaw,-10000,10000),amplitude:value('amplitude',defaults.amplitude,0,180)};
}
function updateLinks(){
 const qs=new URLSearchParams(st);
 const link=sel('#other-view');
 if(embedded){
   link.href='./?'+qs;link.target='_blank';link.rel='noopener';
   link.textContent='Открыть исследование ↗';
   parent.postMessage({type:'phase-relief',params:qs.toString()},location.origin==='null'?'*':location.origin);
 }else{
   // При переходе к тетраэдрам сохраняем кадр, слой и высоту.
   if(st.form!=='tetra'){qs.delete('yaw');qs.delete('angle');qs.set('form','tetra')}
   link.href='../../oktaedr/Zerkalius-piramida.html#phases?'+qs;
 }
}
function save(){
 try{localStorage.setItem(storageKey,JSON.stringify(st))}catch{}
 if(!embedded){
   url.search=new URLSearchParams(st);
   try{history.replaceState(null,'',url)}catch{}
 }
 updateLinks();
}
const plus=(a,b)=>[a[0]+b[0],a[1]+b[1],a[2]+b[2]],times=(a,t)=>[a[0]*t,a[1]*t,a[2]*t],sub=(a,b)=>plus(a,times(b,-1));
const unit=a=>times(a,1/(Math.hypot(...a)||1));

const mix=(a,b,t)=>a.map((c,i)=>c+(b[i]-c)*t);
const asColor=arr=>(255<<24)|(Math.round(arr[2])<<16)|(Math.round(arr[1])<<8)|Math.round(arr[0]);
const css=getComputedStyle(document.documentElement);
const rgb=hex=>[1,3,5].map(i=>parseInt(hex.slice(i,i+2),16));
const cssColor=key=>css.getPropertyValue('--'+key).trim();
function build(){
 const f=frames[st.frame],orig=st.form==='original',base=orig?[f.source]:f.parts.filter(p=>p.kind===st.layer);
 let max=0;
 const data=base.map((p,idx)=>{
   const w=p.width||f.s,rows=new Uint16Array(p.height||w*2-1);
   let total=0,count=0,peak=0;
   for(let i=0;i<p.counts.length;i++){
    const t=p.counts[i];if(t<0)continue;
    const j=Math.floor(i/w)+(orig?0:i%w);
    rows[j]+=t&1;total+=t;count+=t&1;peak=Math.max(peak,t);
   }
   const top=st.measure==='cell'?peak:Math.max(...rows);
   max=Math.max(max,top);
   return {p,w,rows,idx,total,count,top};
 });
 const bg=rgb(cssColor('scene')),fg=rgb(cssColor('fg')),ink=rgb(cssColor('accent'));
 const neutral=t=>mix(bg,fg,t);
 const points=[],faces=[],edges=[],facts=[null],lift=[],colorCache=new Map();
 function pt(p){points.push(...p);return points.length/3-1}
 function tri(a,b,c,color,id){faces.push(a,b,c,color,id)}
 function quad(a,b,c,d,color,id){tri(a,b,c,color,id);tri(a,c,d,color,id)}
 function line(a,b,accent=false){edges.push([pt(a),pt(b),asColor(accent?mix(ink,fg,.25):neutral(.56)),accent])}
 function panel(a,b,c,t,idx){tri(pt(a),pt(b),pt(c),asColor(neutral(t)),-idx-1)}
 function paint(t){
   if(colorCache.has(t))return colorCache.get(t);
   const c=t%2?rgb(f.palette[t]):neutral(t>0 ? .55 : .16);
   const dark=bg;
   const ramp=[asColor(c),asColor(mix(c,dark,.28)),asColor(mix(c,dark,.53)),asColor(mix(c,dark,.42)),asColor(mix(c,dark,.17))];
   colorCache.set(t,ramp);return ramp;
 }
 function column(a,b,c,d,direction,level,t,id){
   const pal=paint(t),off=times(direction,level),l=points.length/3;
   points.push(...a,...b,...c,...d);
   if(level>0){
     points.push(...a,...b,...c,...d);
     lift.push(l*3,...off,t&1);
     for(let j=0;j<4;j++){
       let k=(j+1)&3;
       quad(l+j,l+k,l+k+4,l+j+4,pal[j+1],id);
     }
     quad(l,l+1,l+2,l+3,pal[0],id);
     quad(l+4,l+5,l+6,l+7,pal[0],id);
   }else quad(l,l+1,l+2,l+3,pal[0],id);
 }
 // По кругу I, II, IV, III. Общее ребро проходит через центры клеток u + v = w − 1.
 const eq=[[-1,0,0],[0,0,1],[1,0,0],[0,0,-1]],T=[0,1,0],B=[0,-1,0];
 // Тетраэдр с ребром 1, начало координат в его центре.
 const H=Math.sqrt(2/3),R=1/Math.sqrt(3);
 const corners=[[0,H*.75,0],[-.5,-H*.25,R/2],[.5,-H*.25,R/2],[0,-H*.25,-R]];
 if(st.form==='tetra')for(let i=0;i<4;i++)for(let j=i+1;j<4;j++)line(corners[i],corners[j],true);
 for(const {p,w,rows,idx} of data){
   let at,normal,amp,du,dv;
   if(orig){
     const step=2/w;
     at=(u,v)=>[(u-w/2)*step,0,(v-p.height/2)*step];
     normal=()=>[0,1,0];amp=.52;
     du=dv=.483;
     const a=at(0,0),b=at(w,0),c=at(w,p.height),d=at(0,p.height);
     line(a,b);line(b,c);line(c,d);line(d,a);
   }else if(st.form==='tetra'){
     const O=corners[idx],Z=[0,1,0],X=[-1,0,0],Y=[0,0,-1];
     const U=times(X,.365/w),V=times(Y,.365/w);
     at=(u,v)=>plus(O,plus(times(U,u-v),times(V,u+v-w)));
     normal=()=>Z;amp=.145;du=dv=.475;
     const a=at(0,0),b=at(w,0),c=at(w,w),d=at(0,w);
     panel(a,b,c,.10,idx);panel(c,d,a,.10,idx);line(a,b);line(b,c);line(c,d);line(d,a);
   }else{
     const slot=[0,1,3,2][idx],L=eq[slot],D=eq[(slot+1)%4],A=plus(L,D);
     const lower=st.form==='tips'?sub(A,T):B;
     const topN=unit(plus(A,T)),bottomN=st.form==='tips'?topN:unit(plus(A,B)),seamN=unit(plus(topN,bottomN));
     at=(u,v)=>{
       const x=u/w,y=v/w,z=x+y;
       if(z<=1)return plus(times(T,1-z),plus(times(D,x),times(L,y)));
       return plus(times(lower,z-1),plus(times(D,1-y),times(L,1-x)));
     };
     normal=j=>j===w-1?seamN:j<w-1?topN:bottomN;
     amp=.28;du=dv=.465;
     panel(T,D,L,.063+slot*.022,idx);panel(lower,D,L,.115+slot*.022,idx);
     line(T,L);line(L,D,true);line(L,lower);line(D,lower);
   }
   for(let i=0;i<p.counts.length;i++){
     const t=p.counts[i];if(t<0)continue;
     const u=i%w,v=Math.floor(i/w),j=orig?v:u+v,bit=t&1;
     const h=st.measure==='row'?rows[j]:t;
     const id=facts.length;
     facts.push({idx,t,j,u,v,h,bit,n:rows[j]});
     const a=u+.5,b=v+.5;
     column(at(a-du,b-dv),at(a+du,b-dv),at(a+du,b+dv),at(a-du,b+dv),normal(j),amp*h/(max||1),t,id);
   }
 }
 return {pts:new Float32Array(points),lift:new Float32Array(lift),tris:new Int32Array(faces),edges,facts,bg:asColor(bg),fg:cssColor('fg'),data,max};
}
let imageData,depth,buffer,screen;
// Ортографическая проекция. Буфер глубины хранит видимую клетку для выбора мышью.
function render(){
 request=0;
 const cssW=can.clientWidth,cssH=can.clientHeight;if(!cssW||!cssH)return;
 const q=active?1:Math.min(2,Math.max(1,Math.sqrt(3500000/(cssW*cssH))));
 const W=Math.round(cssW*q),H=Math.round(cssH*q);
 if(!imageData||W!==can.width||H!==can.height){
   can.width=W;can.height=H;
   imageData=ctx.createImageData(W,H);buffer=new Uint32Array(imageData.data.buffer);
   depth=new Float32Array(W*H);hot=new Int32Array(W*H);
 }
 const {pts,tris:F,edges,bg,fg,facts,lift}=mesh;
 const P=mesh.positions??=pts.slice();
 const factor=st.amplitude/100;
 // Всегда отсчитываем от неизменной сетки, в том числе после смены режима.
 if(mesh.amplitude!==st.amplitude||mesh.direction!==st.direction){
   for(let i=0;i<lift.length;i+=5){
     const l=lift[i],base=baseFraction(lift[i+4]);
     for(let j=0;j<12;j++){
       const h=lift[i+1+j%3]*factor;
       P[l+j]=pts[l+j]+base*h;
       P[l+j+12]=pts[l+j]+(base+1)*h;
     }
   }
   mesh.amplitude=st.amplitude;mesh.direction=st.direction;
 }
 buffer.fill(bg);depth.fill(-Infinity);hot.fill(0);
 if(!screen||screen.length!==P.length)screen=new Float32Array(P.length);
 const Q=screen;
 const yaw=st.yaw,a=st.angle*Math.PI/180,c=Math.cos(yaw),s=Math.sin(yaw),h=Math.cos(a),g=Math.sin(a);
 let minX=Infinity,maxX=-Infinity,minY=Infinity,maxY=-Infinity;
 for(let i=0;i<P.length;i+=3){
   const x=P[i],y=P[i+1],z=P[i+2],r=c*x+s*z,X=s*x-c*z,Y=g*r-h*y;
   Q[i]=X;Q[i+1]=Y;Q[i+2]=h*r+g*y;
   if(X<minX)minX=X;if(X>maxX)maxX=X;if(Y<minY)minY=Y;if(Y>maxY)maxY=Y;
 }
 const orig=st.form==='original',pad=orig?12:cssW<440?31:53;
 const k=Math.min((W-2*pad*q)/(maxX-minX||1),(H-30*q)/(maxY-minY||1));
 const dx=W/2-(minX+maxX)*k*.5,dy=H/2-(minY+maxY)*k*.5;
 for(let i=0;i<Q.length;i+=3){Q[i]=Q[i]*k+dx;Q[i+1]=Q[i+1]*k+dy}
 for(let i=0;i<F.length;i+=5){
   const A=3*F[i],B=3*F[i+1],C=3*F[i+2],col=F[i+3],id=F[i+4];
   // Если столбики уходят под грань, оставляем только её рёбра.
   if(id<0 && st.direction!=='up')continue;
   let ax=Q[A],ay=Q[A+1],az=Q[A+2],bx=Q[B],by=Q[B+1],bz=Q[B+2],cx=Q[C],cy=Q[C+1],cz=Q[C+2];
   const ux=bx-ax,uy=by-ay,vx=cx-ax,vy=cy-ay;
   const det=ux*vy-uy*vx;
   if(Math.abs(det)<.0001)continue;
   const la=Math.ceil(Math.min(ay,by,cy)-.5),lb=Math.floor(Math.max(ay,by,cy)-.5);
   const zx=((bz-az)*vy-(cz-az)*uy)/det,zy=((cz-az)*ux-(bz-az)*vx)/det;
   if(ay>by){let t=ax;ax=bx;bx=t;t=ay;ay=by;by=t}
   if(ay>cy){let t=ax;ax=cx;cx=t;t=ay;ay=cy;cy=t}
   if(by>cy){let t=bx;bx=cx;cx=t;t=by;by=cy;cy=t}
   const ac=(cx-ax)/(cy-ay),ab=(bx-ax)/(by-ay||1),bc=(cx-bx)/(cy-by||1);
   // Только в буфере глубины поверхность подложки идёт за лежащей на ней клеткой.
   const z0=az-zx*Q[A]-zy*Q[A+1]+.5*(zx+zy)-(id<0 ? 1/65536 : 0);
   for(let row=la;row<=lb;row++){
     const j=row+.5,X=ax+(j-ay)*ac,Y=j<by?ax+(j-ay)*ab:bx+(j-by)*bc;
     const low=Math.ceil(Math.min(X,Y)-.5),high=Math.floor(Math.max(X,Y)-.5);
     let p=row*W+low,stop=row*W+high,z=z0+zx*low+zy*row;
     for(;p<=stop;p++,z+=zx)if(Math.fround(z)>=depth[p]){
       depth[p]=z;buffer[p]=col;hot[p]=id;
     }
   }
 }
 for(const [a,b,col,bold] of edges){
   const x0=Q[a*3],y0=Q[a*3+1],z0=Q[a*3+2],vx=Q[b*3]-x0,vy=Q[b*3+1]-y0,vz=Q[b*3+2]-z0;
   const len=Math.ceil(Math.hypot(vx,vy)*1.5),r=bold ? .71*q : .54*q;
   for(let j=0;j<=len;j++){
     const f=j/(len||1),x=x0+f*vx,y=y0+f*vy,z=z0+f*vz;
     for(let oy=Math.floor(y-r);oy<=y+r;oy++)for(let ox=Math.floor(x-r);ox<=x+r;ox++){
       if((ox+.5-x)**2+(oy+.5-y)**2>r*r)continue;
       const p=oy*W+ox;if(depth[p]<z+1.6/k&&hot[p]<=0)buffer[p]=col;
     }
   }
 }
 ctx.putImageData(imageData,0,0);
 if(!orig){
   const sides=Array.from({length:4},()=>[0,0,0]);
   const left=new Int32Array(H).fill(W),right=new Int32Array(H).fill(0);
   const step=Math.round(q);
   for(let y=0;y<H;y+=step)for(let x=0;x<W;x+=step){
     const id=hot[y*W+x];if(!id)continue;
     const ix=id>0?facts[id].idx:-id-1,r=sides[ix];r[0]+=x;r[1]+=y;r[2]++;
     if(x<left[y])left[y]=x;if(x>right[y])right[y]=x;
   }
   ctx.save();ctx.font='500 '+(13*q)+'px system-ui, sans-serif';ctx.textBaseline='middle';ctx.fillStyle=fg;ctx.strokeStyle=fg;ctx.lineWidth=.8*q;
   for(let sign of [-1,1]){
     let last=-Infinity;
     const items=sides.map(([x,y,n],i)=>({i,x:x/n,y:y/n,n})).filter(o=>o.n>W*H*.006/(step*step)&&(o.x<W*.5?-1:1)===sign).sort((a,b)=>a.y-b.y);
     for(const item of items){
       let y=-1,outer,dist=Infinity;
       for(let row=14*step;row<H-14*step;row+=step){
         if(row<last+24*q||Math.abs(item.y-row)>=dist)continue;
         const edge=sign<0?left[row]:right[row];
         if(edge===W||edge===0)continue;
         const id=hot[row*W+edge];
         if(!id||(id>0?facts[id].idx:-id-1)!==item.i)continue;
         dist=Math.abs(item.y-row);y=row;outer=edge;
       }
       if(y<0)continue;
       const x=outer+sign*(pad===31?13:27)*q;
       ctx.globalAlpha=.48;
       ctx.beginPath();ctx.moveTo(outer+sign*q*2,y);ctx.lineTo(x-sign*3*q,y);ctx.stroke();
       ctx.globalAlpha=1;ctx.textAlign=sign<0?'right':'left';ctx.fillText(names[item.i],x,y);last=y;
     }
   }
   ctx.restore();
 }
}
function schedule(){if(!request)request=requestAnimationFrame(render)}
function highlight(index){
 for(const tr of sel('[data-stats]').rows)tr.classList.toggle('focus',tr.sectionRowIndex===index);
}
function inspect(e){
 const box=can.getBoundingClientRect(),x=Math.floor((e.clientX-box.left)*can.width/box.width),y=Math.floor((e.clientY-box.top)*can.height/box.height);
 const v=mesh.facts[hot[y*can.width+x]];
 if(!v){hint();return}
 highlight(v.idx);
 const name=st.form==='original'?'Исходник':(st.layer==='xor'?'XOR ':'V · ')+names[v.idx];
 sel('[data-info]').textContent=name+'  ·  ('+v.u+', '+v.v+')  ·  строка '+v.j+'  ·  единиц в строке '+v.n+'  ·  бит '+v.bit+'  ·  уровень '+v.t+'  ·  '+interval(v);
}
function hint(){
 highlight(-1);
 sel('[data-info]').textContent='Потяните, чтобы повернуть. Выберите клетку, чтобы увидеть её уровень и строку.';
}
function sync(refresh){
 for(const b of all('[data-direction]')){
   const selected=b.dataset.direction===st.direction;
   b.setAttribute('aria-pressed',String(selected));b.classList.toggle('gz-on',selected);
 }
 for(const b of all('[data-form],[data-layer]')){
   const selected=b.dataset.form===st.form||b.dataset.layer===st.layer;
   b.setAttribute('aria-pressed',String(selected)); b.classList.toggle('gz-on',selected);
 }
 sel('[data-sets]').classList.toggle('z-hide',st.form==='original');
 for(const b of all('[data-k]'))b.value=String(st[b.dataset.k]);
 sel('[data-amplitude]').textContent=st.amplitude+' %';sel('[data-angle]').textContent=st.angle+'°';
 if(refresh||!mesh){
   mesh=build();hint();
   const orig=st.form==='original',bounds=orig?mesh.data[0].p.width+' × '+mesh.data[0].p.height:'4 × '+mesh.data[0].w+' × '+mesh.data[0].w;
   sel('[data-max]').textContent=bounds+(st.measure==='cell'?'  ·  Макс. уровень ':'  ·  Макс. единиц в строке ')+num(mesh.max);
   const stats=sel('[data-stats]');stats.replaceChildren();
   sel('#scene-title').textContent=st.frame+' · '+forms[st.form];
   for(const d of mesh.data){
     const name=orig?'Поле':(st.layer==='xor'?'XOR ':'V · ')+names[d.idx];
     const tr=stats.insertRow();
     for(const v of [name,d.count,d.p.zeros,d.p.empty,d.total])tr.insertCell().textContent=typeof v==='number'?num(v):v;
   }
 }
 can.setAttribute('aria-label',forms[st.form]+', кадр '+st.frame+', '+(st.measure==='row'?'высота по числу единиц в строке':'высота по уровню клетки')+', максимум '+mesh.max+', '+directions[st.direction]);
 schedule();
}
for(const b of all('[data-form]'))b.onclick=()=>{
 const was=st.form;st.form=b.dataset.form;
 if(was!==st.form&&(was==='original'||st.form==='original'||was==='tetra'||st.form==='tetra')){
   st.angle=st.form==='original'?39:st.form==='tetra'?44:23;
   st.yaw=st.form==='original'?1.99:st.form==='tetra'?-1.73:1.79;
 }
 sync(true);save();
};
for(const b of all('[data-layer]'))b.onclick=()=>{st.layer=b.dataset.layer;sync(true);save()};
for(const b of all('[data-direction]'))b.onclick=()=>{
 st.direction=b.dataset.direction;hint();sync(false);save();
};
for(const b of all('[data-turn]'))b.onclick=()=>{st.yaw+=Number(b.dataset.turn)*Math.PI/2;hint();schedule();save()};
for(const b of all('[data-k]')){
 const key=b.dataset.k;
 b.oninput=()=>{
   st[key]=key==='measure'?b.value:+b.value;
   sync(key==='frame'||key==='measure');
 };
 b.onchange=()=>{if(String(st[key])!==b.value)b.oninput();save()};
}
can.onpointerdown=e=>{
 if(drag||e.button!==0)return;
 drag={x:e.clientX,y:e.clientY,id:e.pointerId,yaw:st.yaw,angle:st.angle};
 can.setPointerCapture(e.pointerId);
};
can.onpointermove=e=>{
 if(!drag){inspect(e);return}
 if(e.pointerId!==drag.id)return;
 if(!active&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<3)return;
 active=true;
 st.yaw=drag.yaw+(e.clientX-drag.x)*4.6/can.clientWidth;
 st.angle=cap(Math.round(drag.angle+(e.clientY-drag.y)*150/can.clientHeight),-90,90);
 hint();sync(false);
};
can.onpointerup=can.onpointercancel=can.onlostpointercapture=e=>{
 if(!drag||drag.id!==e.pointerId)return;
 drag=null;
 if(active){active=false;schedule();save()}else if(e.type==='pointerup')inspect(e);
};
can.onpointerleave=e=>{if(!drag&&e.pointerType!=='touch')hint()};
for(const b of all('button')){
 b.classList.add('gz-hx');b.setAttribute('aria-label',b.title);
}
new ResizeObserver(schedule).observe(can);
st=initialState();sync(true);updateLinks();
})();
