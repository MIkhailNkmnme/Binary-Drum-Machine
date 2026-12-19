// Цвет, расчёт хода, свёртка и нижние ряды берутся при сборке из «Ромба‑2».
function makePendulum(){
 const W=511,H=511,depth=64,height=127,span=385;
 const field=MAYATNIK.field(W,H), options=/* scene */{}, inkLab={levels:true};
 const {val}=field, ink=field.ink=new Uint32Array(W*H);
 const branches=[{column:255,direction:1},{column:255,direction:-1}];
 let frame=0,endPaintedRow=0;
 /* engine */
 // Все занятые клетки входят в ромб |x−255|+|y−159| ≤ 351.
 // Точные границы диагональных осей 0…351. Центр каждой оси 351/2.
 // Как и в phase-relief, каждая фаза занимает свою пару чётностей.
 const S=176,L=S*S,loc=new Int32Array(4*L).fill(-1);
 const xor=new Uint16Array(4*L), before=new Uint8Array(4*L);
 for(let v=0;v<352;v++)for(let u=0;u<352;u++){
   const x=255+u-v,y=159+u+v-351;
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
 const cache=[];
 function save(){
   cache[frame>>6]={frame,endPaintedRow,val:val.slice(),ink:Uint16Array.from(ink),xor:xor.slice(),
     branches:branches.map(b=>({...b}))};
 }
 function restore(p){
   frame=p.frame;endPaintedRow=p.endPaintedRow;
   val.set(p.val);ink.set(p.ink);xor.set(p.xor);
   for(let i=0;i<before.length;i++)before[i]=xor[i]&1;
   branches.forEach((b,i)=>Object.assign(b,p.branches[i]));
 }
 function advance(){
   const b=branches[frame%2];
   moveBranch(b,span,63,false);
   drawPass(field,depth,b.column,b.column,'xor',0,0,options,0,null,ink);
   frame++;
   buildBottomTriangle(height,Math.max(height,endPaintedRow));
   phases();
   if(frame%64===0&&!cache[frame>>6])save();
 }
 save();
 function seek(n,budget=Infinity){
   const p=cache[Math.min(n>>6,cache.length-1)];
   if(n<frame||p.frame>frame)restore(p);
   const until=performance.now()+budget;
   while(frame<n){advance();if(performance.now()>=until)break}
   return frame;
 }
 function read(mode,layer){
   if(mode==='field')return field;
   if(mode==='fold'){
     const p=RhombBottomFold.project(field,127,63,frame,'xor');
     const {val,ink}=p.view;
     // project заполняет весь буфер значениями −1 и 0 до переноса.
     return {W,H:256,filled:p.filled,rest:p.rest,
       val:new Int8Array(val.buffer,val.byteOffset,W*256),ink:new Uint32Array(ink.buffer,ink.byteOffset,W*256)};
   }
   // X,Y = 0…510, центр (255,255). Чётная ось 0…255, нечётная 0…254.
   // Общая рамка 256². Внешние позиции, у которых нет прообраза, пусты.
   if(layer==='all'){
     const bits=new Int8Array(4*256*256).fill(-1),levels=new Uint16Array(bits.length);
     for(let y=0,k=0;y<H;y++)for(let x=0;x<W;x++,k++){
       const j=(((x&1)+2*(y&1))<<16)+((y>>1)<<8)+(x>>1);
       bits[j]=val[k];levels[j]=ink[k];
     }
     return {W:256,H:256,val:bits,ink:levels};
   }
   // В фазе XOR высоту даёт число смен выхода, в центрах V — счётчик исходной клетки.
   const bit=new Int8Array(loc.length).fill(-1),levels=new Uint16Array(loc.length);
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
