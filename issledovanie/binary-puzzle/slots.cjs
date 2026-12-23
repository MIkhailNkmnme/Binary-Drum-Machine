// 85 triangular tips, movie sample 490, frame -7840. Node + @napi-rs/canvas + jszip.
"use strict";
const fs=require("node:fs"),path=require("node:path"),zlib=require("node:zlib");
const JSZip=require("jszip"),{createCanvas}=require("@napi-rs/canvas");
const movie=require("../../mayatnik/rhomb-85.js")(512,true);
const W=1023,mid=511,H=256;
global.window??={};
// Derive the original level colours from the two manual moves and the CW route.
// Recurrence shared with tools/youtube/hub-85-2026-12-23/frames.cjs.
function levelInk(frameCount,side=-1,manual=true,observe=null) {
  const scene=require("../../tools/mayatnik-journal/level-bit-6-512/scene.json");
  const {mapColumn}=require("../../mayatnik/mayatnik-edge-flow.js");
  require("../../mayatnik/rhomb-ink-lab.js");
  const palette=window.RhombInkLab.create({storage:null,levelsOnly:true});
  palette.load(scene.ink,{persist:false});
  const bits=new Int8Array(W*W).fill(-1),levels=new Uint32Array(W*W),d=256;
  const turns=new Map(manual ? scene.manual.turns.map(t=>[t[0],t]) : []);
  for (let frame=0;frame<frameCount;frame++) {
    const t=turns.get(frame+1),r=Math.ceil(frame/4),a=(frame-1)&3;
    const dx=t?t[1]:a===1?r:a===3?-r:0,dy=t?t[2]:a===0?-r:a===2?r:0;
    const x=d-1+mapColumn(d+side*dx,513,true),y=mapColumn(d+side*dy,513,true),at=y*W+x;
    if(bits[at]===-1){bits[at]=1;levels[at]++;}
    const saved=bits[at];bits[at]=1;
    for(let row=1;row<511;row++){
      const radius=row<d?row:510-row,center=at+row*W;
      for(let j=center-radius;j<=center+radius;j+=2){
        const add=(x+j-center>0 && bits[j-W-1]===1)^(x+j-center<W-1 && bits[j-W+1]===1);
        levels[j]+=add;
        bits[j]=(bits[j]===1)^add;
      }
    }
    bits[at]=saved;
    if(observe)observe(frame+1,bits,levels,palette);
  }
  const field={val:bits,ink:levels},result=new Uint32Array(W*W);
  for(let i=0;i<bits.length;i++)if(bits[i]>=0)result[i]=palette.ink(field,i);
  return {ink:result,bits,levels};
}
if(require.main!==module){module.exports=levelInk;return;}
function write(name,bytes){fs.writeFileSync(path.join(__dirname,name),bytes);}
const {ink,bits,levels}=levelInk(7840);
if(process.argv[2]){
  const original=zlib.inflateRawSync(fs.readFileSync(process.argv[2]));
  if(!original.equals(Buffer.from(ink.buffer))) throw Error("Different source colours");
  console.log("Movie RGBA identical across the entire raw frame");
}
const archive=new JSZip();
const add=(name,value)=>archive.file(name,value,{date:new Date('2026-12-23T00:00:00Z')});
function pixels(w,h){
  const canvas=createCanvas(w,h),g=canvas.getContext('2d'),im=g.createImageData(w,h);
  const words=new Uint32Array(im.data.buffer);
  return {canvas,words,put(){g.putImageData(im,0,0);return canvas;}};
}
function png(canvas){return canvas.toBuffer("image/png");}
const rest=pixels(2400,1350),all=pixels(2400,1350);
const pieces=[], seen=new Uint8Array(W*H), orders=[1,2,4,8];
for(const tile of movie.tiles){
  const {f,dx,dy,flip}=tile,ax=flip?(W-1-dx)%f:dx,ay=flip?(W-1-dy)%f:dy;
  const number=ay*f+ax+1,id=f===1?'O':f*f+'-'+String(number).padStart(2,'0');
  const coords=[];
  let l=W,t=W,r=-1,b=-1,slit=0;
  for(let v=dy,Y=675+tile.y;v<W;v+=f,Y++)for(let u=dx,X=1200+tile.x;u<W;u+=f,X++){
    const x=flip?W-1-u:u,y=flip?W-1-v:v,k=y*W+x;
    if(bits[k]<0)continue;
    const pixel=ink[k]||0xff070707;
    if(y>=H){rest.words[Y*2400+X]=pixel;continue;}
    all.words[Y*2400+X]=pixel;
    seen[k]++;
    const c=(x-ax)/f,row=(y-ay)/f;
    coords.push([c,row,k,pixel,X,Y]);
    l=Math.min(l,c);r=Math.max(r,c);t=Math.min(t,row);b=Math.max(b,row);
  }
  if(ax===mid%f)for(let y=ay;y<W && ink[y*W+mid]===0xffffffff;y+=f)slit++;
  const w=r-l+1,h=b-t+1,up=pixels(w,h),asSeen=pixels(w,h),mask=new Uint8Array(w*h);
  let x0=Infinity,y0=Infinity;
  for(const [x,y,k,p,X,Y] of coords){
    const j=(y-t)*w+x-l;
    up.words[j]=p;asSeen.words[flip?w*h-1-j:j]=p;mask[j]=bits[k]+1;
    x0=Math.min(x0,X);y0=Math.min(y0,Y);
  }
  const canvas=up.put();
  add("upright/"+id+".png",png(canvas));
  add("movie/"+id+".png",png(asSeen.put()));
  add("values/"+id+".bin",mask);
  pieces.push({id,f,number,ax,ay,w,h,x0,y0,flip,slit,count:coords.length,mask,words:up.words,canvas,
    origin:[l*f+ax,t*f+ay]});
}
for(let k=0;k<seen.length;k++)if(seen[k]!==Number(bits[k]>=0)*4)throw Error('Phase coverage '+k);
pieces.sort((a,b)=>a.f-b.f||a.number-b.number);
const pairs=[],direct=[],self=[];
function same(a,b,mirror){
  if(a.w!==b.w||a.h!==b.h)return false;
  for(let j=0;j<a.mask.length;j++){
    const k=mirror?j+a.w-1-2*(j%a.w):j;
    if(a.mask[j]!==b.mask[k]||a.words[j]!==b.words[k])return false;
  }
  return true;
}
for(const [i,a] of pieces.entries()){
  if(same(a,a,true))self.push(a.id);
  for(const b of pieces.slice(i+1)){
    if(same(a,b,false))direct.push([a.id,b.id]);
    if(same(a,b,true)){pairs.push([a.id,b.id]);a.partner=b.id;b.partner=a.id;}
  }
}
const compareRow=y=>{
  let unequal=0,rgba=0;
  for(let x=0;x<W;x++){
    const k=y*W+x,q=y*W+W-1-x;
    if(bits[k]!==bits[q])unequal++;
    if(ink[k]!==ink[q])rgba++;
  }
  return {unequal,rgba};
};
let y=0;
while(y<W){const {unequal,rgba}=compareRow(y);if(unequal||rgba)break;y++;}
console.log({firstAsymmetry:y,...compareRow(y),pairs:pairs.length,direct:direct.length,self:self.length});
console.log(pieces.filter(p=>p.slit).map(a=>[a.id,a.slit]));
const full=pixels(W,W);
for(let k=0;k<W*W;k++) if(bits[k]>=0)full.words[k]=ink[k]||0xff070707;
add('source.png',png(full.put()));
for(const [target,name] of [[all,'only-tips.png'],[rest,'cut.png']]){
  const buf=png(target.put());write(name,buf);add(name,buf);
}
for(const [id,name] of [['4-02','up'],['4-04','down']]){
  const p=pieces.find(a=>a.id===id),img=pixels(p.w,p.f===2&&p.ay?511:512);
  for(let y=0;y<img.canvas.height;y++)for(let x=0;x<p.w;x++){
    const k=(p.ay+y*p.f)*W+p.ax+x*p.f;
    if(bits[k]<0)continue;
    const j=y*p.w+x;
    img.words[p.flip?img.words.length-1-j:j]=ink[k]||0xff070707;
  }
  write('data/slit-'+name+'.png',png(img.put()));
}
const bg='#09121b',white='#eff6fa',mint='#85ead0',gold='#ffbf75',grey='#98b4c3',purple='#c7b1ff';
function label(ctx,x,y,value,color,size,align='left',weight=600){
  ctx.fillStyle=color;ctx.font=weight+' '+size+'px DejaVu Sans';ctx.textAlign=align;ctx.fillText(value,x,y);
}
const sheet=createCanvas(1216,1340),g=sheet.getContext('2d');
g.fillStyle=bg;g.fillRect(0,0,sheet.width,sheet.height);g.imageSmoothingEnabled=false;
label(g,28,38,'85 верхушек',white,27);label(g,1188,37,'−7 840     /     вершинами вверх',grey,18,'right');
for(const [f,cols,width,dy,top,left,scale] of [[1,1,562,294,60,22,1],[2,2,282,155,56,622,1],[4,8,146,91,375,24,1],[8,8,146,91,575,24,2]]){
  for(const p of pieces.filter(p=>p.f===f)){
    const k=p.number-1,x=left+k%cols*width,y=top+Math.floor(k/cols)*dy;
    const w=p.w*scale,h=p.h*scale;
    p.rect=[x+Math.floor((width-w)/2),y+3,w,h];
    g.fillStyle='#122331';g.fillRect(x+1,y,width-3,dy-3);
    g.drawImage(p.canvas,...p.rect);
    label(g,x+width/2,y+dy-8,p.id==='O'?'Оригинал':p.id,p.partner?mint:grey,14,'center');
    if(p.slit)label(g,x+width-10,y+17,'│',gold,13,'right');
  }
}
label(g,25,1325,'Бирюзовые номера — зеркальные пары. Золотая метка — белая ось. Последний уровень показан вдвое крупнее.',grey,16);
write('tips.png',png(sheet));add('tips.png',png(sheet));
// Cut one triangle of height 256 into f² rigid slots. Kinds -1, 0, 1 have
// 2r, 2r+1 or 2r+2 cells at nominal row r. Retain the empty first row.
function divide(rows,kind,f,turn,visit) {
  if(f===1){visit(rows,kind,turn);return;}
  const h=rows.length/2,top=rows.slice(0,h),left=[],middle=[],right=[];
  const [a,b,c]=kind===0 ? [1,-1,0] : [0,kind,0];
  for(let t=0;t<h;t++){
    const row=rows[h+t],l=2*t+1+a,r=2*t+1+c;
    left.push(row.slice(0,l));
    middle.push(row.slice(l,row.length-r).reverse());
    right.push(row.slice(row.length-r));
  }
  divide(top,kind,f/2,turn,visit);
  divide(left,a,f/2,turn,visit);
  divide(middle.reverse(),b,f/2,(turn+2)%4,visit);
  divide(right,c,f/2,turn,visit);
}
function rotate(x,y,d){
  for(let k=0;k<d;k++) [x,y]=[-y,x];
  return [x,y];
}
const assembled=pixels(W,W),cutOnly=pixels(W,W),owner=new Uint8Array(W*W);
const edgeColors=[0xffbed888,0xff72aaff,0xfff6aff1,0xffffbc86];
for(let y=256;y<=766;y++)for(let x=256;x<=766;x++)assembled.words[y*W+x]=full.words[y*W+x];
for(const [side,f] of orders.entries()){
  const top=Array.from({length:H},(_,r)=>Array.from({length:2*r+1},(_,j)=>{
    const [x,y]=rotate(j-r,r-mid,side);
    return (mid+y)*W+mid+x;
  }));
  const queue=pieces.filter(p=>p.f===f).sort((a,b)=>b.slit-a.slit);
  const restored=new Int8Array(W*H).fill(-1);
  divide(top,0,f,side,(rows,kind,turn)=>{
    const index=queue.findIndex(p=>p.w===2*H/f-1+kind);
    if(index<0)throw Error('No piece fits');
    const p=queue.splice(index,1)[0],num=pieces.indexOf(p)+1;
    const dest=rows.flat();
    let j=0;
    for(let k=0;k<p.mask.length;k++)if(p.mask[k]){
      const site=dest[j++],x=site%W,y=Math.floor(site/W);
      const u=k%p.w,v=Math.floor(k/p.w);
      const [dx,dy]=rotate(u,v,turn);
      if(!p.place)p.place=[x-dx,y-dy,turn*90];
      if(x!==p.place[0]+dx || y!==p.place[1]+dy || owner[site] || bits[site]<0 ||
         Math.max(Math.abs(x-mid),Math.abs(y-mid))<256)throw Error('Invalid placement '+p.id);
      owner[site]=num;
      assembled.words[site]=cutOnly.words[site]=p.words[k];
      const src=(p.origin[1]+v*f)*W+p.origin[0]+u*f;
      if(restored[src]!==-1 || (ink[src]||0xff070707)!==p.words[k])throw Error('Invalid reconstruction');
      restored[src]=p.mask[k]-1;
    }
    if(j!==dest.length)throw Error('Slot size');
  });
  let diff=0;
  for(let k=0;k<restored.length;k++)diff+=Number(restored[k]!==bits[k]);
  console.log('level',f*f,'different cells on recovery',diff);
  if(diff || queue.length)throw Error('Incomplete level');
}
let count=0;
for(let y=0;y<W;y++)for(let x=0;x<W;x++){
  const k=y*W+x,outer=Math.max(Math.abs(x-mid),Math.abs(y-mid))>=256;
  if(!!owner[k]!== (outer && bits[k]>=0))throw Error('Hole or spill');
  if(owner[k])count++;
  else if(assembled.words[k]!==full.words[k])throw Error('Original changed');
}
console.log('Pieces',pieces.length,'placed',count,'centre',511**2);
const borders=pixels(W,W);
for(let k=0;k<owner.length;k++){
  const i=owner[k];
  let word=assembled.words[k];
  if(!i && word)word=(word&0xfcfcfc)>>>2|0xff000000;
  if(i && [k-1,k+1,k-W,k+W].some(j=>owner[j]!==i)) word=edgeColors[orders.indexOf(pieces[i-1].f)];
  borders.words[k]=word;
}
const layout=assembled.put(),lines=borders.put();
for(const [file,canvas] of [['inside.png',layout],['inside-lines.png',lines]]){
  const bytes=png(canvas);
  write(file,bytes);add(file,bytes);
}
add('corners.png',png(cutOnly.put()));
const board=createCanvas(1560,870),bgc=board.getContext('2d');
bgc.fillStyle=bg;bgc.fillRect(0,0,1560,870);
bgc.imageSmoothingQuality='high';
for(const [i,pic] of [layout,lines].entries()){
  const x=390+i*780;
  label(bgc,x,40,i?'Границы 85 деталей':'Внутри исходного ромба',white,25,'center');
  bgc.drawImage(pic,x-370,62,740,740);
  label(bgc,x,845,i?'1 сверху     ·     4 справа     ·     16 снизу     ·     64 слева':'Кадр −7 840     ·     центр 511 × 511 без изменений',i?mint:grey,18,'center');
}
write('assembly.png',png(board));

const meta=pieces.map(({canvas,mask,words,...p})=>p);
const json=JSON.stringify({pieces:meta,pairs,direct,self});
write('data/slots.json',json);add('slots.json',json);
let csv='id,f,dx,dy,first_source_x,first_source_y,width,height,movie_x,movie_y,rotation,occupied,slit_cells,mirror,board_x,board_y,turn\n';
for(const p of meta)csv+=[p.id,p.f,p.ax,p.ay,...p.origin,p.w,p.h,p.x0,p.y0,p.flip?180:0,p.count,p.slit,p.partner||'self',...p.place].join(',')+'\n';
write('data/slots.csv',csv);add('slots.csv',csv);
const twins=createCanvas(1270,480),tg=twins.getContext('2d');
tg.fillStyle=bg;tg.fillRect(0,0,1270,480);tg.imageSmoothingEnabled=false;
label(tg,22,34,'Зеркальные пары',white,23);
label(tg,1248,34,'Кадр −7 840    /    примеры из 28 пар',grey,17,'right');
for(const [j,ids] of [pairs[0],pairs[3],pairs[4],pairs[11]].entries()){
  const x=(j%2)*625+12,y=Math.floor(j/2)*207+53;
  tg.fillStyle='#132333';tg.fillRect(x,y,617,199);
  for(const [k,id] of ids.entries()){
    const p=pieces.find(p=>p.id===id),z=p.f/2;
    tg.drawImage(p.canvas,x+155+k*307-p.w*z/2,y+10,p.w*z,p.h*z);
    label(tg,x+155+k*307,y+174,id,mint,19,'center');
  }
  tg.fillStyle=gold;tg.fillRect(x+308,y+20,1,154);
}
write('twins.png',png(twins));add('twins.png',png(twins));
for(const [k,v] of [['assembly.png',png(board)],['inside-7840.bin',owner]])add(k,v);
const second=levelInk(9920);
if(process.argv[3] && !zlib.inflateRawSync(fs.readFileSync(process.argv[3])).equals(Buffer.from(second.ink.buffer)))throw Error("Second frame mismatch");
function foldField(src) {
  const square=pixels(511,511),cover=new Uint8Array(511*511),ones=new Uint8Array(511*511);
  const reflect=x=>(x<256?511-x:x>766?1533-x:x)-256;
  for(let y=0;y<W;y++)for(let x=0;x<W;x++){
    const k=W*y+x;
    if(src.bits[k]<0 || Math.max(Math.abs(x-mid),Math.abs(y-mid))<256)continue;
    const j=reflect(y)*511+reflect(x);
    cover[j]++;ones[j]+=src.bits[k];
    square.words[j]=src.ink[k]||0xff070707;
  }
  let diff=0; const conflicts=[];
  for(const [j,n] of cover.entries()) {
    if(!n)throw Error('Uncovered target');
    if(n>1){
      const bad=ones[j]!==0&&ones[j]!==n;
      if(bad){diff++;conflicts.push(j);}
      square.words[j]=bad ? 0xff5977fa : 0xffb6ef60;
    }
  }
  console.log('Fold, differing positions',diff);
  return {canvas:square.put(),diff,conflicts};
}
const more=pieces.map(p=>{
  const {f,ay,ax,w,h,origin}=p,mask=p.mask.slice(),words=p.words.slice();
  let slit=0;
  if(ax===mid%f)for(let y=ay;y<W && second.ink[y*W+mid]===0xffffffff;y+=f)slit++;
  for(let j=0;j<mask.length;j++)if(mask[j]){
    const k=(origin[1]+Math.floor(j/w)*f)*W+origin[0]+(j%w)*f;
    mask[j]=second.bits[k]+1; words[j]=second.ink[k]||0xff070707;
  }
  return {id:p.id,mask,words,w,h,slit};
});
let sameCount=0,pairedCount=0;
const info=more.map((p,i)=>{
  const partner=more.find((b,j)=>i!==j&&same(p,b,true));
  for(const b of more.slice(i+1))if(same(p,b,false))sameCount++;
  if(partner)pairedCount++;
  return {id:p.id,slit:p.slit,partner:partner?.id||null,self:same(p,p,true)};
});
console.log("Second frame: direct, mirror, self",sameCount,pairedCount/2,info.filter(p=>p.self).length);

write('data/original-7840.png',png(full.canvas));
const aFold=foldField({bits,ink}),bFold=foldField(second);
write('data/second.json',JSON.stringify({info,conflicts:[aFold.conflicts,bFold.conflicts]}));
const alt=pixels(W,W),uncut=pixels(W,W);
for(let k=0;k<W*W;k++)if(second.bits[k]>=0){
  uncut.words[k]=second.ink[k]||0xff070707;
  if(!owner[k])alt.words[k]=uncut.words[k];
}
for(const p of pieces){
  const [x,y,degrees]=p.place;
  for(let k=0;k<p.mask.length;k++)if(p.mask[k]){
    const u=k%p.w,v=Math.floor(k/p.w),[dx,dy]=rotate(u,v,degrees/90);
    const src=(p.origin[1]+v*p.f)*W+p.origin[0]+u*p.f;
    if(second.bits[src]===-1)throw Error('Second frame occupancy');
    alt.words[(y+dy)*W+x+dx]=second.ink[src]||0xff070707;
  }
}
write('data/original-9920.png',png(uncut.put()));
const altCanvas=alt.put();
write('inside-9920.png',png(altCanvas));add('inside-9920.png',png(altCanvas));
const fold=createCanvas(1590,632),fc=fold.getContext('2d');
fc.fillStyle=bg;fc.fillRect(0,0,1590,632);fc.imageSmoothingQuality='high';
for(const [j,[pic,name,note]] of [[uncut.put(),'Исходный ромб','Кадр −9 920'],[altCanvas,'85 деталей по краям','Квадрат в центре сохранён'],[bFold.canvas,'Сгиб к центру','Расходятся '+bFold.diff+' из 1 021 позиций']].entries()){
  const x=j*530+265;
  label(fc,x,35,name,white,23,'center');
  fc.drawImage(pic,x-255.5,63,511,511);
  label(fc,x,610,note,j===2?gold:mint,17,'center');
}
fc.strokeStyle=mint;fc.lineWidth=1.5;fc.strokeRect(137,190.5,256,256);
write('fold.png',png(fold));add('fold.png',png(fold));
add('README.txt',`Фильм «Бинарный пазл». Шаг −7840, 01:38, 491-й кадр. Размеры в клетках.
upright — 85 вырезанных верхушек вершиной вверх. movie — ориентации в фильме.
values — матрицы тех же деталей вершинами вверх, построчно, по байту на клетку. 0 пусто, 1 нулевой бит, 2 единица.
O — оригинал. Далее размер уровня и номер с единицы. Номер равен 1+dx+f·dy.
Сверху взяты строки исходника 0…255. Настоящие нули сохранены, прозрачны лишь пустоты.
source.png — исходный большой ромб. only-tips.png и cut.png — два взаимодополняющих слоя без плеера.
inside.png — укладка 1, 4, 16, 64 вокруг центрального квадрата. corners.png — те же 85 частей без квадрата.
inside-lines.png — подсветка границ. inside-7840.bin — номера частей 1…85 по порядку строк CSV, прочие места 0, ширина 1023.
slots.csv — номер, шаг, остатки, начало в исходнике, размер, левый верхний угол на поле фильма 2400×1350, поворот, число клеток, белая ось всего ромба, зеркальная пара, положение при укладке.
К каждой непрозрачной клетке upright с координатами (u,v) применяется turn по часовой стрелке относительно (0,0), затем прибавляются board_x и board_y. Начало координат слева сверху, ось Y вниз.
Вторая иллюстрация inside-9920.png соответствует другому кадру −9920.`);
archive.generateAsync({type:'nodebuffer',compression:'DEFLATE',compressionOptions:{level:5}})
  .then(bytes=>write('triangles-7840.zip',bytes)).catch(error=>{console.error(error);process.exitCode=1;});
