(()=>{
'use strict';
const $=id=>document.getElementById(id),all=q=>Array.from(document.querySelectorAll(q));
const canvas=$('canvas'),model=makePendulum(),last=812,clamp=(x,a,b)=>Math.min(b,Math.max(a,x));
const forms={field:'Исходное поле',fold:'Углы и XOR',bi:'Бирамида',tips:'Общая вершина',tetra:'Тетраэдр'};
const qs=new URLSearchParams(location.search),key='zerk.3d.812.v1';
let saved={};
try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
const prefs={...saved,...Object.fromEntries(qs)},num=(v,d,a,b)=>Number.isFinite(+v)?clamp(+v,a,b):d;
let mode=Object.hasOwn(forms,prefs.mode)?prefs.mode:'fold',layer=['centres','xor'].includes(prefs.layer)?prefs.layer:'all',
  zero=prefs.zero!=='0',loop=prefs.loop!=='0',playing=false,spin=false,zoom=1,yaw,tilt,
  lift=num(prefs.lift,100,0,200),target=Math.round(num(prefs.frame,last,1,last)),scene=null;
$('speed').value=['1','2','4','8','16'].includes(prefs.speed)?prefs.speed:'8';
$('lift').value=lift;
const colors=Array.from({length:813},(_,n)=>[1,3,5].map(k=>parseInt(autoColor(n).slice(k,k+2),16)/255));
const plus=(a,b)=>a.map((v,i)=>v+b[i]),mul=(a,k)=>a.map(v=>k*v),sub=(a,b)=>plus(a,mul(b,-1)),
 unit=a=>mul(a,1/(Math.hypot(...a)||1)),dot=(a,b)=>a[0]*b[0]+a[1]*b[1]+a[2]*b[2];
const flat=()=>mode==='field'||mode==='fold';
let geo,scaleY,lines=[],extent;
const count=512*512, values=new Float32Array(count*4), sites=new Int32Array(count);
let used=0,redraw=true,pendingPick=null,clock=0,previous=0;
function store(){
 const v={mode,layer,frame:target,zero:zero?'1':'0',loop:loop?'1':'0',lift,speed:$('speed').value};
 try{localStorage.setItem(key,JSON.stringify(v))}catch{}
}
function resetCamera(){
 yaw={field:-.45,fold:-.35,bi:.44,tips:-.43,tetra:.29}[mode];
 tilt={field:.87,fold:.97,bi:.33,tips:.58,tetra:.35}[mode];zoom=1;
 redraw=true;
}
const indices=['I','II','III','IV'];
function geometry(){
 lines=[];
 const edge=(a,b)=>lines.push(...a,...b), ring=points=>points.forEach((p,i)=>edge(p,points[(i+1)%points.length]));
 const plain=flat(),side=layer==='all'?256:176,cols=plain?511:side,rows=mode==='field'?511:mode==='fold'?256:side;
 const size=cols*rows*(plain?1:4);
 geo=new Float32Array(size*12);
 const U=[1,0,0],V=[0,0,1],T=[0,1,0],B=[0,-1,0],eq=[[-1,0,0],V,U,[0,0,-1]];
 const H=Math.sqrt(2/3),R=1/Math.sqrt(3);
 const vertices=[[0,.75*H,0],[-.5,-H/4,R/2],[.5,-H/4,R/2],[0,-H/4,-R]];
 scaleY=plain?.00085:mode==='tetra'?.00024:.00058;
 extent=plain?1.08:mode==='tips'?1.78:mode==='bi'?1.16:.97;
 if(mode==='tetra')for(let i=0;i<4;i++)for(let j=0;j<i;j++)edge(vertices[i],vertices[j]);
 if(plain){
   const step=2/cols,h=rows/cols;
   ring([[-1,-.004,-h],[1,-.004,-h],[1,-.004,h],[-1,-.004,h]]);
   if(mode==='fold'){const z=127*step-h;edge([-1,.0001,z],[1,.0001,z])}
   for(let v=0,i=0;v<rows;v++)for(let u=0;u<cols;u++,i+=12){
     geo[i]=(u-(cols-1)/2)*step;geo[i+2]=(v-(rows-1)/2)*step;
     geo[i+3]=geo[i+8]=step*.49;geo[i+10]=1;
   }
 }else for(let p=0;p<4;p++){
   const slot=[0,1,3,2][p],L=eq[slot],D=eq[(slot+1)%4],sum=plus(L,D),tips=mode==='tips',
     lower=tips?sub(sum,T):B,topN=unit(plus(sum,T)),bottomN=tips?topN:unit(plus(sum,B));
   let corner=lower,O=T,ux=sub(D,T),vy=sub(L,T),lx=sub(lower,L),ly=sub(lower,D),hi=topN,lo=bottomN;
   if(mode==='tetra'){
     const center=vertices[p];
     O=plus(center,[0,0,.355]);ux=[-.355,0,-.355];vy=[.355,0,-.355];
     lx=ux;ly=vy;hi=lo=T;corner=plus(plus(O,ux),vy);
     ring([O,plus(O,ux),plus(plus(O,ux),vy),plus(O,vy)]);
   }else{edge(T,L);edge(L,D);edge(L,lower);if(tips)edge(D,lower)}
   const offsets=[ux,vy,lx,ly].map(vec=>mul(vec,.49/side)),seamN=unit(sum);
   for(let v=0;v<side;v++)for(let u=0;u<side;u++){
     const j=u+v,i=12*(p*side*side+v*side+u),x=u+.5,y=v+.5;
     const above=j<=side-1, seam=j===side-1&&mode==='bi';
     // Делим один раз после суммирования. В среднем ряду Y точно равен 0.
     for(let a=0;a<3;a++)geo[i+a]=(above?O[a]*side+ux[a]*x+vy[a]*y:corner[a]*side+lx[a]*(x-side)+ly[a]*(y-side))/side;
     geo.set(offsets[above?0:2],i+3);geo.set(offsets[above?1:3],i+6);
     geo.set(seam?seamN:above?hi:lo,i+9);
   }
 }
}
const gl=canvas.getContext('webgl2',{alpha:true,failIfMajorPerformanceCaveat:true,antialias:false,preserveDrawingBuffer:false});
function gpu(){
 const program=gl.createProgram();
 function shader(type,source){
  const s=gl.createShader(type);gl.shaderSource(s,source);gl.compileShader(s);
  if(!gl.getShaderParameter(s,gl.COMPILE_STATUS))throw Error(gl.getShaderInfoLog(s));
  gl.attachShader(program,s);
 }
 shader(gl.VERTEX_SHADER,`#version 300 es
 precision highp float;
 layout(location=0) in vec3 origin;
 layout(location=1) in vec3 u;
 layout(location=2) in vec3 v;
 layout(location=3) in vec3 n;
 layout(location=4) in vec4 value;
 uniform vec3 rightAxis,upAxis,eye;
 uniform vec2 fit;
 uniform float heightScale,offset;
 uniform bool pick,wire;
 flat out vec3 ink;
 void main(){
   vec3 p=origin;
   if(wire)ink=vec3(.23,.43,.50);
   else{
     // Three camera-facing quads, sharing the same base and normal.
     int f=gl_VertexID/4,j=gl_VertexID%4;
     vec3 a=dot(eye,u-v*dot(u,v)/dot(v,v))<0.?-u:u;
     vec3 b=dot(eye,v-u*dot(u,v)/dot(u,u))<0.?-v:v;
     vec3 h=n*value.w*heightScale;
     float x=(j==0||j==3)?-1.:1.,y=j<2?-1.:1.;
     if(f==0)p+=a*x+b*y+(dot(eye,n)>0.?h:vec3(0));
     if(f==1)p+=a+b*x+(y+1.)*.5*h;
     if(f==2)p+=b+a*x+(y+1.)*.5*h;
     float light=.8+.2*dot(n,vec3(-.36,.81,.46));
     ink=value.rgb*light*(f==0?1.0:f==1?.69:.48);
     if(pick){
       int id=gl_InstanceID+1;
       ink=vec3(float(id&255),float((id>>8)&255),float(id>>16))/255.;
     }
   }
   gl_Position=vec4(dot(p,rightAxis)*fit.x,(dot(p,upAxis)-offset)*fit.y,-dot(p,eye)*.2,1.);
 }`);
 shader(gl.FRAGMENT_SHADER,`#version 300 es
 precision highp float;
 flat in vec3 ink;out vec4 rgba;
 void main(){rgba=vec4(ink,1.);}`);
 gl.linkProgram(program);
 if(!gl.getProgramParameter(program,gl.LINK_STATUS))throw Error(gl.getProgramInfoLog(program));
 gl.useProgram(program);gl.enable(gl.DEPTH_TEST);gl.disable(gl.DITHER);
 const uniform=name=>gl.getUniformLocation(program,name);
 const cols=gl.createVertexArray(),outline=gl.createVertexArray();
 const attr=(idx,size,stride,offset,div)=>{
   gl.enableVertexAttribArray(idx);gl.vertexAttribPointer(idx,size,gl.FLOAT,false,stride,offset);gl.vertexAttribDivisor(idx,div);
 };
 gl.bindVertexArray(cols);
 const b=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,b);
 for(let k=0;k<4;k++)attr(k,3,48,12*k,1);
 const rgb=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,rgb);attr(4,4,16,0,1);
 gl.bindBuffer(gl.ELEMENT_ARRAY_BUFFER,gl.createBuffer());
 gl.bufferData(gl.ELEMENT_ARRAY_BUFFER,new Uint16Array([0,1,2,0,2,3,4,5,6,4,6,7,8,9,10,8,10,11]),gl.STATIC_DRAW);
 gl.bindVertexArray(outline);
 const edges=gl.createBuffer();gl.bindBuffer(gl.ARRAY_BUFFER,edges);attr(0,3,12,0,0);
 const packed=new Float32Array(count*12);
 return {
   update(){
     for(let i=0;i<used;i++){const src=sites[i]*12;for(let k=0;k<12;k++)packed[12*i+k]=geo[src+k]}
     for(const [buf,data] of [[b,packed.subarray(0,used*12)],[rgb,values.subarray(0,used*4)],[edges,new Float32Array(lines)]]){
       gl.bindBuffer(gl.ARRAY_BUFFER,buf);gl.bufferData(gl.ARRAY_BUFFER,data,gl.DYNAMIC_DRAW);
     }
   },
   draw(c){
     const {w,h,k,r,u,z,offset,unit}=c;
     gl.viewport(0,0,w,h);
     gl.uniform3fv(uniform('rightAxis'),r);gl.uniform3fv(uniform('upAxis'),u);gl.uniform3fv(uniform('eye'),z);
     gl.uniform2f(uniform('fit'),2*k/w,2*k/h);gl.uniform1f(uniform('offset'),offset);
     gl.uniform1f(uniform('heightScale'),unit);
     function pass(pick){
       gl.clear(gl.COLOR_BUFFER_BIT|gl.DEPTH_BUFFER_BIT);
       gl.uniform1i(uniform('pick'),pick);gl.uniform1i(uniform('wire'),0);
       gl.bindVertexArray(cols);gl.drawElementsInstanced(gl.TRIANGLES,18,gl.UNSIGNED_SHORT,0,used);
     }
     if(pendingPick){
       pass(1);const a=new Uint8Array(4);
       gl.readPixels(pendingPick.x,h-1-pendingPick.y,1,1,gl.RGBA,gl.UNSIGNED_BYTE,a);
       describe((a[0]+256*a[1]+65536*a[2])-1);
     }
     pass(0);gl.uniform1i(uniform('wire'),1);gl.bindVertexArray(outline);gl.drawArrays(gl.LINES,0,lines.length/3);
   }
 };
}
// For systems without WebGL2, project the same columns into a depth buffer.
function software(){
 const ctx=canvas.getContext('2d');let buf,depth,ids,px;
 function draw({w,h,k,r,u,z,offset,unit}){
   if(!buf||w!==buf.width||h!==buf.height){
     buf=ctx.createImageData(w,h);depth=new Float32Array(w*h);ids=new Int32Array(w*h);px=new Uint32Array(buf.data.buffer);
   }
   depth.fill(-Infinity);px.fill(0);ids.fill(-1);
   const X=new Float32Array(8),Y=new Float32Array(8),Z=new Float32Array(8);
   let id,fill;
   function tri(a,b,c){
     const x=X[a],y=Y[a],d=Z[a],dx=X[b]-x,dy=Y[b]-y,dz=Z[b]-d,
      ex=X[c]-x,ey=Y[c]-y,ez=Z[c]-d,area=dx*ey-dy*ex;
     if(!area)return;
     const l=Math.max(0,Math.ceil(Math.min(x,X[b],X[c]))),t=Math.max(0,Math.ceil(Math.min(y,Y[b],Y[c]))),
      right=Math.min(w-1,Math.max(x,X[b],X[c])),end=Math.min(h-1,Math.max(y,Y[b],Y[c]));
     for(let j=t;j<=end;j++){
       const off=j*w;let s=((l-x)*ey-(j-y)*ex)/area,q=((j-y)*dx-(l-x)*dy)/area;
       for(let i=l;i<=right;i++,s+=ey/area,q-=dy/area){
         if(s<0||q<0||s+q>1)continue;
         const a=off+i,zz=d+s*dz+q*ez;
         if(zz>depth[a]){depth[a]=zz;px[a]=fill;ids[a]=id}
       }
     }
   }
   // Rasterise a tall parallelogram by intersecting each row with its two sides.
   // This avoids scanning its entire bounding box when a phase is tilted.
   function side(a,b,d){
     const x=X[a],y=Y[a],depth0=Z[a],dx=X[b]-x,dy=Y[b]-y,dz=Z[b]-depth0,
       ex=X[d]-x,ey=Y[d]-y,ez=Z[d]-depth0,area=dx*ey-dy*ex;
     if(!area)return;
     const zX=(ey*dz-dy*ez)/area,zY=(dx*ez-ex*dz)/area;
     if(ex===0){
       const lo=Math.max(0,Math.ceil(Math.min(x,x+dx))),hi=Math.min(w-1,Math.max(x,x+dx));
       for(let i=lo;i<=hi;i++){
         const y1=y+dy*(i-x)/dx,y2=y1+ey;
         const top=Math.max(0,Math.ceil(Math.min(y1,y2))),end=Math.min(h-1,Math.max(y1,y2));
         let a=top*w+i,zz=depth0+(i-x)*zX+(top-y)*zY;
         for(let j=top;j<=end;j++,a+=w,zz+=zY)if(zz>depth[a]){depth[a]=zz;px[a]=fill;ids[a]=id}
       }
       return;
     }
     const y0=y+Math.min(0,ey)+Math.min(0,dy);
     const top=Math.max(0,Math.ceil(y0)),end=Math.min(h-1,y0+Math.abs(ey)+Math.abs(dy));
     const x0=x+(ey<0?ex:0)+(dy<0?dx:0),sx=dy<0?-dx:dx,tx=ey<0?-ex:ex,
       sy=Math.abs(dy),ty=Math.abs(ey),m=sy?sx/sy:0,n=ty?tx/ty:0;
     for(let j=top;j<=end;j++){
       const f=j-y0,xa=f<sy?f*m:sx+(f-sy)*n,xb=f<ty?f*n:tx+(f-ty)*m;
       const l=Math.max(0,Math.ceil(x0+Math.min(xa,xb))),right=Math.min(w-1,x0+Math.max(xa,xb));
       let a=j*w+l,zz=depth0+(l-x)*zX+(j-y)*zY;
       for(let i=l;i<=right;i++,a++,zz+=zX)if(zz>depth[a]){depth[a]=zz;px[a]=fill;ids[a]=id}
     }
   }
   function face(a,b,c,d,l){
     const i=4*id;fill=0xff000000|(values[i]*l)|((values[i+1]*l)<<8)|((values[i+2]*l)<<16);
     if(l===244){tri(a,b,c);tri(a,c,d)}else side(a,b,d);
   }
   for(id=0;id<used;id++){
     const s=sites[id]*12,g=geo,level=values[4*id+3]*unit;
     for(let i=0;i<8;i++){
       const a=i&1?1:-1,b=i&2?1:-1,c=i&4?level:0;
       const x=g[s]+g[s+3]*a+g[s+6]*b+g[s+9]*c,y=g[s+1]+g[s+4]*a+g[s+7]*b+g[s+10]*c,v=g[s+2]+g[s+5]*a+g[s+8]*b+g[s+11]*c;
       X[i]=w/2+k*(r[0]*x+r[2]*v);Y[i]=h/2-k*(u[0]*x+u[1]*y+u[2]*v-offset);Z[i]=z[0]*x+z[1]*y+z[2]*v;
     }
     const du=Z[1]-Z[0],dv=Z[2]-Z[0],cos=mode==='bi'||mode==='tips'?.5:0;
     const a=du>cos*dv?1:0,b=dv>cos*du?2:0,t=Z[4]>=Z[0]?4:0;
     face(t,t+1,t+3,t+2,244);face(a,a+2,a+6,a+4,172);face(b,b+1,b+5,b+4,120);
   }
   ctx.putImageData(buf,0,0);
   ctx.strokeStyle='#72b2bc90';ctx.beginPath();
   for(let i=0;i<lines.length;i+=3){
     const p=lines.slice(i,i+3);
     ctx[i%6?'lineTo':'moveTo'](w/2+dot(p,r)*k,h/2-(dot(p,u)-offset)*k);
   }
   ctx.stroke();
   if(pendingPick)describe(ids[pendingPick.y*w+pendingPick.x]);
 }
 return {update(){},draw};
}
const renderer=gl?gpu():software(),nf=new Intl.NumberFormat('ru-RU');
function update(){
 scene=model.read(mode,layer);const {val,ink,W,H}=scene;
 used=0;let ones=0,zeros=0,peak=0;
 for(let i=0;i<val.length;i++){
   const b=val[i];if(b<0)continue;
   const t=ink[i];peak=Math.max(peak,t);if(b)ones++;else{zeros++;if(!zero)continue}
   const j=4*used;sites[used++]=i;values[j+3]=t;
   if(b){const color=colors[t];values[j]=color[0];values[j+1]=color[1];values[j+2]=color[2]}
   else{
     const g=t===0?.095:.25+.18*(t/812);
     values[j]=g*.72;values[j+1]=g*.94;values[j+2]=g*1.15;
   }
 }
 $('dims').textContent=(flat()?'':'4 × ')+W+' × '+H;
 $('tally').textContent=nf.format(ones);$('zeros').textContent=nf.format(zeros);$('peak').textContent=peak;
 $('mode-title').textContent=forms[mode];$('hint').hidden=true;
 $('camera').textContent=mode==='fold'?'В углах '+nf.format(scene.filled)+'　↓ '+nf.format(scene.rest):flat()?'X · Y · Уровень':layer==='xor'?'I–IV · XOR':layer==='all'?'I–IV · Все клетки':'I–IV · Центры V';
 renderer.update();redraw=true;
}
function describe(id){
 const h=$('hint'),i=sites[id];h.hidden=true;
 if(!Number.isInteger(id)||id<0||id>=used)return;
 const {W,val,ink}=scene;
 const name=flat()?'':'Фаза '+indices[Math.floor(i/(W*W))]+'　';
 h.textContent=name+(flat()?'X ':'U ')+i%W+(flat()?'　Y ':'　V ')+(Math.floor(i/W)%(flat()?scene.H:W))+'\nБит '+val[i]+'　Уровень '+ink[i];
 h.hidden=false;h.style.left=clamp(pendingPick.left+15,5,canvas.clientWidth-h.offsetWidth-5)+'px';
 h.style.top=clamp(pendingPick.top-55,5,canvas.clientHeight-h.offsetHeight-6)+'px';
}
function draw(){
 const cw=canvas.clientWidth,ch=canvas.clientHeight;if(!cw||!ch)return;
 const q=Math.min(devicePixelRatio||1,2,Math.sqrt((gl?3300000:1050000)/(cw*ch)));
 const w=Math.round(cw*q),h=Math.round(ch*q);
 if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
 const s=Math.sin(yaw),c=Math.cos(yaw),a=Math.sin(tilt),b=Math.cos(tilt);
 const r=[c,0,-s],u=[-a*s,b,-a*c],z=[s*b,a,c*b];
 const unit=scaleY*lift/100,offset=flat()?b*unit*350:mode==='tips'?-b*.1:mode==='tetra'?b*.19:0;
 const pad=ch<355?10:cw<640&&ch>420?160:60;
 let k=Math.min(w/(2.12*extent),(h-pad*q)/(2.05*extent));
 if(flat()){
   const d=mode==='fold'?256/511:1;
   k=Math.min(.92*w/(2*(Math.abs(c)+Math.abs(s)*d)),Math.max(60*q,h-pad*q)/(2.04*Math.abs(a)*(Math.abs(s)+d*Math.abs(c))+b*unit*812+.02));
 }
 renderer.draw({w,h,k:Math.max(1,k)*zoom,r,u,z,offset,unit});redraw=false;pendingPick=null;
}
function pressed(id,value){$(id).setAttribute('aria-pressed',String(value))}
function sync(){
 for(const b of all('[data-mode]'))b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
 for(const b of all('[data-layer]'))b.setAttribute('aria-pressed',String(b.dataset.layer===layer));
 $('phase').hidden=flat();pressed('spin',spin);pressed('zero',zero);pressed('loop',loop);
 $('lift-value').value=lift+'%';
 $('play').firstElementChild.textContent=playing?'Ⅱ Пауза':'▶ Пуск';
 $('play').setAttribute('aria-label',playing?'Пауза':'Пуск');
 $('at').value=target;$('at').style.setProperty('--progress',100*(target-1)/(last-1)+'%');
 if(document.activeElement!==$('frame'))$('frame').value=target;
 $('prev').disabled=target===1;$('next').disabled=target===last;
}
function setFrame(n,stop=true){
 target=Math.round(clamp(n||1,1,last));if(stop)playing=false;
 clock=performance.now();sync();store();schedule();
}
function toggle(){
 playing=!playing;
 if(playing&&target===last)target=1;
 setFrame(target,false);
}
function cameraChange(){
 $('hint').hidden=true;redraw=true;schedule();
}
let scheduled=false;
function schedule(){if(!scheduled){scheduled=true;requestAnimationFrame(tick)}}
function tick(now){
 scheduled=false;
 if(spin){$('hint').hidden=true;yaw+=clamp(now-previous,0,60)*.00034;redraw=true}
 previous=now;
 const interval=1000/+$('speed').value;
 if(playing&&model.frame===target&&scene&&now-clock>=interval){
   if(target<last)target++;
   else if(loop)target=1;
   else{playing=false;store()}
   clock=Math.max(clock+interval,now-interval);sync();
 }
 if(model.frame!==target||!scene){
   const n=model.seek(target,18);
   $('calculating').hidden=n===target;
   if(n!==target)$('calculating').textContent='Расчёт кадра '+n+' / '+target;
   if(n===target||!scene)update();
 }
 if(redraw&&scene)draw();
 if(playing||spin||model.frame!==target)schedule();
}
for(const b of all('[data-mode]'))b.onclick=()=>{
 if(mode===b.dataset.mode)return;
 mode=b.dataset.mode;resetCamera();geometry();scene=null;sync();store();schedule();
};
for(const b of all('[data-layer]'))b.onclick=()=>{layer=b.dataset.layer;geometry();scene=null;sync();store();schedule()};
$('spin').onclick=()=>{spin=!spin;sync();cameraChange()};
$('zero').onclick=()=>{zero=!zero;scene=null;sync();store();schedule()};
$('loop').onclick=()=>{loop=!loop;sync();store()};
$('reset').onclick=()=>{spin=false;resetCamera();sync();cameraChange()};
$('help').onclick=()=>{playing=false;sync();$('manual').showModal()};
$('prev').onclick=()=>setFrame(target-1);$('next').onclick=()=>setFrame(target+1);
$('play').onclick=toggle;
$('at').oninput=e=>setFrame(+e.target.value);
$('frame').onchange=e=>{setFrame(+e.target.value);e.target.value=target};
$('frame').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
$('speed').onchange=()=>{clock=performance.now();store()};
$('lift').oninput=e=>{lift=+e.target.value;$('lift-value').value=lift+'%';store();cameraChange()};
window.addEventListener('keydown',e=>{
 if($('manual').open||/INPUT|SELECT/.test(e.target.tagName)||e.altKey||e.ctrlKey||e.metaKey)return;
 if(e.key==='ArrowLeft')setFrame(target-1);
 else if(e.key==='ArrowRight')setFrame(target+1);
 else if(e.code==='Space'&&e.target.tagName!=='BUTTON')toggle();
 else return;
 e.preventDefault();
});
const touches=new Map();let start=null,dist=0;
const gap=()=>{const [a,b]=Array.from(touches.values());return Math.hypot(a.x-b.x,a.y-b.y)};
canvas.onpointerdown=e=>{
 if(e.button!==0)return;
 canvas.setPointerCapture(e.pointerId);touches.set(e.pointerId,{x:e.clientX,y:e.clientY});
 start=touches.size===1?[e.clientX,e.clientY]:null;
 if(touches.size===2)dist=gap();
};
canvas.onpointermove=e=>{
 const p=touches.get(e.pointerId);if(!p)return;
 const dx=e.clientX-p.x,dy=e.clientY-p.y;p.x=e.clientX;p.y=e.clientY;
 if(touches.size===2){const d=gap();zoom=clamp(zoom*d/(dist||1),.3,8);dist=d}
 else{if(start&&Math.hypot(p.x-start[0],p.y-start[1])<3)return;
   start=null;yaw-=dx*.009;tilt=clamp(tilt+dy*.009,-1.55,1.55)}
 spin=false;pressed('spin',false);cameraChange();
};
canvas.onpointerup=e=>{
 if(start&&touches.size===1&&scene&&model.frame===target){
   const left=clamp(e.offsetX,0,canvas.clientWidth-1),top=clamp(e.offsetY,0,canvas.clientHeight-1);
   pendingPick={left,top,x:Math.floor(left*canvas.width/canvas.clientWidth),y:Math.floor(top*canvas.height/canvas.clientHeight)};
   playing=spin=false;sync();cameraChange();
 }
 touches.delete(e.pointerId);start=null;
};
canvas.onlostpointercapture=e=>{touches.delete(e.pointerId);start=null};
canvas.addEventListener('wheel',e=>{e.preventDefault();zoom=clamp(zoom*Math.exp(-e.deltaY*.0012),.3,8);cameraChange()},{passive:false});
new ResizeObserver(cameraChange).observe(canvas);
window.addEventListener('pagehide',store);
if(location.protocol==='file:')$('download').hidden=true;
resetCamera();geometry();sync();schedule();
})();
