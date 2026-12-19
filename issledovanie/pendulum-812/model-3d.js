// Цвет, расчёт хода, свёртка и нижние ряды берутся при сборке из «Ромба‑2».
function makePendulum(source='original'){
 const growing=source==='rows',triangle=growing||source==='swing';
 const depth=64,height=2*depth-1,W=growing?height:511,H=triangle?depth:511;
 const cx=(W-1)/2,span=W-height+1;
 const field=MAYATNIK.field(W,H), options=/* scene */{}, inkLab={levels:true};
 const {val}=field, ink=field.ink=new Uint32Array(W*H);
 const branches=[{column:cx,direction:1},{column:cx,direction:-1}];
 options.triangleOnly=triangle;
 let lineReader;
 function lines(){
   return MAYATNIK.coneRows(field,cx,depth,null,undefined,null,undefined,'xor',false,null,false,false,ink);
 }
 let frame=0,endPaintedRow=0;
 /* engine */
 // На каждой диагональной оси 0…radius, центр radius/2.
 // Для роста u и v — шаги вправо и влево от вершины, y=u+v.
 const radius=growing?63:triangle?287:351,cy=growing?63:triangle?31:159;
 // Как и в phase-relief, каждая фаза занимает свою пару чётностей.
 const S=(radius+1)/2,L=S*S,loc=new Int32Array(4*L).fill(-1);
 const xor=new Uint32Array(4*L), before=new Uint8Array(4*L);
 for(let v=0;v<=radius;v++)for(let u=0;u<=radius;u++){
   const x=cx+u-v,y=cy+u+v-radius;
   if(x<0||x>=W||y<0||y>=H)continue;
   const id=((u+1)&1)+2*((v+1)&1);
   loc[id*L+(v>>1)*S+(u>>1)]=y*W+x;
 }
 // На границе учитываем пустоту за полем. Соседи не замыкаются на другую строку.
 function phases(){
   for(let i=0;i<loc.length;i++){
     const k=loc[i];if(k<0)continue;
     const x=k%W;
     const bit=(val[k-W]===1)^(val[k+W]===1)^(x>0 && val[k-1]===1)^(x<W-1 && val[k+1]===1);
     xor[i]+=before[i]^bit;before[i]=bit;
   }
 }
 const cache=new Map();
 function save(){
   if(cache.size>=17)cache.delete(Array.from(cache.keys())[1]);
   cache.set(frame,{frame,endPaintedRow,val:val.slice(),ink:Uint32Array.from(ink),xor:xor.slice(),
     branches:branches.map(b=>({...b}))});
 }
 function restore(p){
   frame=p.frame;endPaintedRow=p.endPaintedRow;
   // Единственная промежуточная точка для 64 строк — пустой кадр 0.
   if(growing)lineReader=null;
   val.set(p.val);ink.set(p.ink);xor.set(p.xor);
   for(let i=0;i<before.length;i++)before[i]=xor[i]&1;
   branches.forEach((b,i)=>Object.assign(b,p.branches[i]));
 }
 function advance(){
   if(growing){
     lineReader??=lines();
     lineReader.next();
   }else{
     const b=branches[frame%2];
     moveBranch(b,span,depth-1,false);
     drawPass(field,depth,b.column,b.column,'xor',0,0,options,0,null,ink);
   }
   frame++;
   if(!triangle)buildBottomTriangle(height,Math.max(height,endPaintedRow));
   phases();
   if(frame%64===0&&!cache.has(frame))save();
 }
 save();
 function seek(n,budget=Infinity){
   let p=cache.get(0);
   for(const point of cache.values())if(point.frame<=n&&point.frame>p.frame)p=point;
   if(n<frame||p.frame>frame)restore(p);
   const until=performance.now()+budget;
   while(frame<n){advance();if(performance.now()>=until)break}
   return frame;
 }
 function read(mode,layer){
   if(mode==='field'||(triangle&&mode==='fold'))return field;
   if(mode==='fold'){
     const p=RhombBottomFold.project(field,127,63,frame,'xor');
     const {val,ink}=p.view;
     // project заполняет весь буфер значениями −1 и 0 до переноса.
     return {W,H:256,filled:p.filled,rest:p.rest,
       val:new Int8Array(val.buffer,val.byteOffset,W*256),ink:new Uint32Array(ink.buffer,ink.byteOffset,W*256)};
   }
   // X=0…W−1 и Y=0…H−1, центр ((W−1)/2,(H−1)/2).
   // В общей рамке позиций без прообраза касаться нельзя.
   if(layer==='all'){
     const nx=Math.ceil(W/2),ny=Math.ceil(H/2);
     const bits=new Int8Array(4*nx*ny).fill(-1),levels=new Uint32Array(bits.length);
     for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
       const j=((x&1)+2*(y&1))*nx*ny+(y>>1)*nx+(x>>1);
       bits[j]=val[k];levels[j]=ink[k];
     }
     return {W:nx,H:ny,val:bits,ink:levels};
   }
   // В фазе XOR высоту даёт число смен выхода, в центрах V — счётчик исходной клетки.
   const bit=new Int8Array(loc.length).fill(-1),levels=new Uint32Array(loc.length);
   for(let i=0;i<loc.length;i++){
     const k=loc[i];if(k<0)continue;
     const x=k%W;
     if(layer==='centres'){
       bit[i]=val[k];levels[i]=ink[k];
     }else if(val[k]>=0||val[k-W]>=0||val[k+W]>=0||(x&&val[k-1]>=0)||(x<W-1&&val[k+1]>=0)){
       bit[i]=before[i];levels[i]=xor[i];
     }
   }
   return {W:S,H:S,val:bit,ink:levels};
 }
 return {seek,read,get frame(){return frame}};
}

// Диагонали храним в координатах поля, без квадратной матрицы вокруг узких полос.
function liveLayers(run){
 let counted=-1,levels,width;
 function seek(target,budget){
   if(target<counted){counted=-1;levels=null}
   const end=performance.now()+budget;
   while(counted<target){
     if(run.seek(counted+1,Math.max(1,end-performance.now()))!==counted+1)return counted;
     const {W,H,val}=run.read('field');
     if(!levels||W!==width||levels.length!==val.length){
       const next=new Uint32Array(val.length);
       if(levels){
         const dx=(W>>1)-(width>>1),left=Math.max(0,-dx),right=Math.min(width,W-dx);
         for(let y=0;y<Math.min(H,levels.length/width);y++)
           next.set(levels.subarray(y*width+left,y*width+right),y*W+left+dx);
       }
       width=W;levels=next;
     }
     for(let y=0;y<H;y++)for(let x=((W>>1)^y)&1;x<W;x+=2){
       const i=y*W+x;
       const bit=(val[i-W]===1)^(val[i+W]===1)^(x>0&&val[i-1]===1)^(x<W-1&&val[i+1]===1);
       levels[i]+=bit^(levels[i]&1);
     }
     counted++;
     if(performance.now()>=end)break;
   }
   return counted;
 }
 function read(){
   const {W,H,val}=run.read('field'),bits=new Int8Array(val.length).fill(-1);
   for(let y=0;y<H;y++)for(let x=((W>>1)^y)&1;x<W;x+=2){
     const i=y*W+x;
     if(val[i]>=0||val[i-W]>=0||val[i+W]>=0||(x&&val[i-1]>=0)||(x<W-1&&val[i+1]>=0))
       bits[i]=levels[i]&1;
   }
   return {W,H,val:bits,ink:levels};
 }
 return {seek,read,get frame(){return counted}};
}
function liveGrid(field,layer){
 const {W,H}=field;
 if(layer==='all')return {...field,nx:Math.ceil(W/2),ny:Math.ceil(H/2),phase:(x,y)=>(x&1)+2*(y&1)};
 const parity=(W>>1)&1,right=W-1-(((W-1)^parity)&1);
 const val=field.val;
 if(layer==='centres'){
   field.val=val.slice();
   for(let y=0;y<H;y++)for(let x=1-((parity+y)&1);x<W;x+=2)field.val[y*W+x]=-1;
 }
 const u=(x,y)=>(x+y-parity)>>1,v=(x,y)=>(y-x+right)>>1;
 return {...field,u,v,nx:(u(W-1,H-1)>>1)+1,ny:(v(0,H-1)>>1)+1,
   phase:(x,y)=>((u(x,y)+1)&1)+2*((v(x,y)+1)&1)};
}

// Surface of a tetrahedron. Integer barycentric coordinates A,B,C,D are
// nonnegative, sum to n and have at least one zero. A is the single seed.
// Each physical edge belongs to one row, even where two faces meet.
function tetraRows(count){
 const n=count-1,rows=[[{weights:[n,0,0,0],bit:1}]];
 const base=new Map(),key=w=>w[1]*count+w[2];
 for(let r=1;r<=n;r++){
   const prev=rows[r-1],ring=[];
   for(let s=0;s<3;s++)for(let j=0;j<r;j++){
     const w=[n-r,0,0,0];
     w[1+s]=r-j;w[1+(s+1)%3]=j;
     const i=s*(r-1)+j;
     // At a seam there is just one predecessor along the edge.
     const bit=prev[i%prev.length].bit^(j?prev[i-1].bit:0);
     const cell={weights:w,bit};
     ring.push(cell);
     if(r===n)base.set(key(w),cell);
   }
   rows.push(ring);
 }
 // The perimeter already exists. An inner ring is the set min(B,C,D)=d.
 // Moving one unit out of a minimal coordinate reaches the preceding ring.
 // At ties, combine four distinct neighbours, or six at the central point.
 for(let d=1;3*d<=n;d++){
   const ring=[],side=n-3*d;
   for(let j=0;j<Math.max(1,3*side);j++){
     const w=[0,d,d,d],s=side?Math.floor(j/side):0,k=side?j%side:0;
     w[1+s]+=side-k;w[1+(s+1)%3]+=k;
     let bit=0;
     for(let a=1;a<=3;a++)if(w[a]===d){
       for(let b=1;b<=3;b++)if(b!==a){
         const p=w.slice();p[a]--;p[b]++;
         bit^=base.get(key(p)).bit;
       }
     }
     const cell={weights:w,bit};
     ring.push(cell);base.set(key(w),cell);
   }
   rows.push(ring);
 }
 return {n,rows};
}
