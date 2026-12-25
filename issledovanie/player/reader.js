'use strict';
// Reuse the Romb-2 modules in the worker. Only their data APIs run here.
self.window=self;
importScripts('../../mayatnik/mayatnik-core.js?v=1112','../../mayatnik/rhomb-ink-lab.js?v=1132',
  '../orbit-1073/track.js?v=1');
const {Track,N,W,C,word,mask,stride}=OrbitRecord;
const root='../orbit-1073/', base='track/', extension='period/';
async function get(path){
  const r=await fetch(root+path);
  if(!r.ok)throw Error('Не получена запись '+path+' ('+r.status+')');
  return r;
}
async function data(path){return (await get(path)).arrayBuffer();}
async function unzip(buffer,size){
  if(buffer.byteLength===size)return buffer;
  const stream=new Blob([buffer]).stream().pipeThrough(new DecompressionStream('gzip'));
  const out=await new Response(stream).arrayBuffer();
  if(out.byteLength!==size)throw Error('Неполная запись');
  return out;
}
let meta, period, schedule, scene, source, first, firstZ, rows, tail, local=false;
const streams=[], keyframes=new Map();
async function init(){
  [meta,period,scene,schedule,firstZ,rows]=await Promise.all([
    get(base+'index.json').then(r=>r.json()),get(extension+'index.json').then(r=>r.json()),
    get('scene.json').then(r=>r.json()),get('schedule.csv').then(r=>r.text()),
    data(base+'first.gz'),data(base+'start.bin')]);
  schedule=schedule.trim().split(/\r?\n/).slice(1).map(line=>line.split(',').slice(2).map(Number));
  first=new Uint16Array(await unzip(firstZ,N*W*2));
  rows=new Uint8Array(rows);
  source=period.last;
}
const ready=init();
async function expand(t){
  if(t>meta.last && !tail){
    const buf=await data(extension+'orbit-full.zkr');
    const start=16+new DataView(buf).getUint32(12,true);
    if(buf.byteLength!==start+meta.last*stride+(period.last-meta.last)*8)throw Error('Неполный период');
    rows=new Uint8Array(buf,start,meta.last*stride);
    tail=new DataView(buf,start+meta.last*stride);
  }
  if(t>rows.length/stride){
    const file=await data(base+'orbit-1073.zkr');
    const header=new DataView(file);
    rows=new Uint8Array(file,16+header.getUint32(12,true));
    if(rows.length!==meta.last*stride)throw Error('Не все кадры загружены');
  }
}
async function open(file){
  if(!file){local=false;source=period.last;streams.length=0;return;}
  const buf=await file.arrayBuffer(), view=new DataView(buf);
  if(buf.byteLength<16 || new TextDecoder().decode(buf.slice(0,8))!=='ZK1073v1')throw Error('Нужна запись ZKR «Пять ромбов»');
  const n=view.getUint32(8,true), start=16+view.getUint32(12,true);
  const size=Math.min(n,meta.last)*stride;
  if(!n||n>period.last||buf.byteLength!==start+size+8*Math.max(0,n-meta.last)) throw Error('Неверная длина записи');
  // Only accept exact prefixes of this orbit. External data never changes the
  // positions or the saved checkpoints, even if its name matches our format.
  await expand(n);
  const eq=(a,b)=>a.length===b.length && a.every((v,i)=>v===b[i]);
  if(!eq(new Uint8Array(buf,16,start-16),new Uint8Array(firstZ))||
     !eq(new Uint8Array(buf,start,size),rows.subarray(0,size))||
     (n>meta.last&&!eq(new Uint8Array(buf,start+size),new Uint8Array(tail.buffer,0,buf.byteLength-start-size))))
    throw Error('Запись не соответствует исходной орбите Ромба‑2');
  source=n;local=true;streams.length=0;
}
async function exportFile(n){
  await expand(n);
  const head=new Uint8Array(16), header=new DataView(head.buffer);
  head.set(new TextEncoder().encode('ZK1073v1'));
  header.setUint32(8,n,true);header.setUint32(12,firstZ.byteLength,true);
  const parts=[head,firstZ,rows.subarray(0,Math.min(n,meta.last)*stride)];
  if(n>meta.last)parts.push(new Uint8Array(tail.buffer,0,(n-meta.last)*8));
  return new Blob(parts,{type:'application/octet-stream'});
}
async function seek(index,t){
  const stream=streams[index]??=new Track(rows,first,tail);
  if(stream.records!==rows){stream.records=rows;stream.view=new DataView(rows.buffer,rows.byteOffset,rows.byteLength);}
  stream.continuation=tail;
  let anchor=stream.frame;
  for(const f of [...meta.anchors,...period.anchors])
    if(f<=source && Math.abs(f-t)+512<Math.abs(anchor-t))anchor=f;
  if(anchor!==stream.frame){
    let packed=keyframes.get(anchor);
    if(!packed){
      const extended=anchor>meta.last, Type=extended?Uint32Array:Uint16Array;
      const url=(extended?extension:base)+anchor+'.gz';
      packed=new Type(await unzip(await data(url),523265*Type.BYTES_PER_ELEMENT));
      if(keyframes.size>=6)keyframes.delete(keyframes.keys().next().value);
      keyframes.set(anchor,packed);
    }
    stream.restore(anchor,packed);
  }
  stream.move(t);
  return stream;
}

// In radius units, points on the odd lattice have L1 separation >=2.
// Keep opposite pairs and exclude the four points inside the central
// exclusion radius 3. Choose the largest common display scale that fits.
function layout(pairs,w,h){
  let best=0,points=[];
  for(let mx=2;mx<=pairs+3;mx++)for(let my=2;my<=pairs+3;my++){
    const unit=Math.min(w/(2*mx),h/(2*my));
    if(unit<=best)continue;
    const list=[];
    for(let x=1-mx;x<=0;x++)for(let y=1-my;y<my;y++){
      const d=-x+Math.abs(y);
      if((x||y<0)&&d>=3&&d%2)list.push({x,y,d});
    }
    if(list.length<pairs)continue;
    best=unit;
    list.sort((a,b)=>a.d-b.d || Math.max(-a.x,Math.abs(a.y))-Math.max(-b.x,Math.abs(b.y)) ||
      (w>=h?a.x-b.x:b.x-a.x) || a.y-b.y);
    points=list.slice(0,pairs);
  }
  const tile=(x,y,r)=>({x:w/2+x*best,y:h/2+y*best,r:r*best});
  return [tile(0,0,2),...points.flatMap(({x,y})=>[tile(x,y,1),tile(-x,-y,1)])];
}

const inks=RhombInkLab.create({storage:null,levelsOnly:true});
const sample=MAYATNIK.field(1,1,'empty');
sample.ink=new Uint32Array(1);
let lastPaint,colors=new Uint32Array(0);
function palette(key,saved,max,tracks){
  const id=key==='saved'?JSON.stringify(saved):key;
  if(lastPaint!==id){
    const style=key==='saved'?saved:{levelPalette:key,zeroPalette:'linked',zeroBrightness:55};
    inks.load({...scene.ink,...style,mode:'levels',monochrome:key==='mono',
      hiddenLevels:[],hiddenBits:0,parityOnly:null,rankMix:null,fresh:false,old:false,steadyOpacity:100},{persist:false});
    colors=new Uint32Array(0);lastPaint=id;
  }
  if(key==='saved' && [saved.levelPalette,saved.zeroPalette].some(k=>k==='gradient'||k==='gray')){
    const sources=tracks.map(stream=>{
      const f=MAYATNIK.field(W,N,'empty');
      f.ink=new Uint32Array(stream.field.length);
      for(let i=0;i<f.ink.length;i++){
        const value=stream.field[i];
        if(value){f.val[i]=value&1;f.ink[i]=value&mask;}
      }
      return f;
    });
    inks.updateTable(sources,'frame',tracks[0].frame,0);
    colors=new Uint32Array(0);
  }
  if(colors.length<=max){
    const next=new Uint32Array(Math.max(max+1,colors.length+512));
    next.set(colors);
    for(let n=colors.length;n<next.length;n++){
      sample.val[0]=n&1;sample.ink[0]=n;
      next[n]=inks.ink(sample,0);
    }
    colors=next;
  }
}
function highest(stream){
  let max=0;
  const a=stream.field;
  for(let y=0;y<N;y++){
    const span=C-Math.abs(y-C),mid=word(C,y);
    for(let i=mid-span;i<=mid+span;i++)if((a[i]&mask)>max)max=a[i]&mask;
  }
  return max;
}
let surface,ctx;
const scratch=new OffscreenCanvas(N,N), raster=scratch.getContext('2d',{willReadFrequently:true});
const image=raster.createImageData(N,N), words=new Uint32Array(image.data.buffer);
function tile(view,slot){
  const {x,y,r}=slot,{stream,depth,side}=view, a=stream.field;
  const radius=stream.radius(), bound=radius-1, scale=r/radius;
  const bit=depth?1<<(depth-1):0;
  words.fill(0);
  for(let dy=-bound;dy<=bound;dy++){
    const span=bound-Math.abs(dy),mid=word(C,C+dy);
    let j=(C+dy)*N+C-span;
    for(let i=mid-span;i<=mid+span;i++,j++){
      const v=a[i];
      if(!v || (bit && Boolean(v&bit)!==Boolean(side)))continue;
      if(view.bw)words[j]=v&1?0xffffffff:0xff000000;
      else if(view.rank)words[j]=(v&view.rank)?0xffffffff:0xff000000;
      else words[j]=colors[v&mask];
    }
  }
  raster.putImageData(image,0,0);
  const size=(2*bound+1)*scale;
  ctx.drawImage(scratch,C-bound,C-bound,2*bound+1,2*bound+1,x-size/2,y-size/2,size,size);
}
async function draw(q){
  const {mode,position,paint,custom,width,height}=q;
  const film=mode!=='ranks',multi=mode==='five';
  const row=schedule[position-1];
  const times=multi?[row[5],row[1],row[3],row[2],row[4]]:[film?row[0]:position];
  if(Math.max(...times)>source)throw Error('Этот кадр выходит за пределы записи');
  await expand(Math.max(...times));
  const tracks=await Promise.all(times.map((t,i)=>seek(i,t)));
  const maximum=Math.max(...tracks.map(highest));
  palette(paint,custom,maximum,tracks);
  const pairCount=film?2:q.pairs||Math.max(1,32-Math.clz32(maximum));
  const views=[];
  const add=(name,depth=0,side=0)=>{
    const id=views.length, stream=multi?tracks[id]:tracks[0];
    views.push({id,stream,frame:stream.frame,name,depth,side});
  };
  if(film){
    const d=multi?7:6;
    add('Обе части · '+d);add(multi?'Разряд 8':'Поле по уровням');add('ЧБ');
    views[0].rank=1<<(d-1);
    if(multi)views[1].rank=128;
    views[2].bw=true;
    add('Разряд '+d+' · нечётные',d,1);add('Разряд '+d+' · чётные',d,0);
  }else{
    add('Основной ромб');
    for(let d=1;d<=pairCount;d++){
      add('Разряд '+d+' · нечётные',d,1);add('Разряд '+d+' · чётные',d,0);
    }
  }
  const auto=film?[1,3,2,4,0][Math.floor((position-1)/360)]:0;
  const id=q.pick??auto, pick=views[id]?id:auto;
  [views[0],views[pick]]=[views[pick],views[0]];
  if(q.solo)views.length=1;
  const slots=layout(q.solo?0:pairCount,width,height);
  if(!surface || surface.width!==width || surface.height!==height){
    surface=new OffscreenCanvas(width,height);ctx=surface.getContext('2d');
  }
  ctx.clearRect(0,0,width,height);
  ctx.imageSmoothingEnabled=true;ctx.imageSmoothingQuality='medium';
  const result=views.map((view,i)=>{
    const slot=slots[i],{x,y,r}=slot;
    ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x,y-r);ctx.lineTo(x+r,y);ctx.lineTo(x,y+r);ctx.closePath();
    ctx.fillStyle='#102c38';ctx.fill();
    tile(view,slot);
    return {...slot,name:view.name,id:view.id,frame:view.frame};
  });
  const bitmap=surface.transferToImageBitmap();
  self.postMessage({type:'frame',seq:q.seq,position,width,height,views:result,bitmap,
    source,local,maximum,pairCount,occupied:views[0].stream.occupied(),end:Math.max(...times)},[bitmap]);
}
let job=Promise.resolve();
self.onmessage=({data:q})=>{
  job=job.then(async()=>{
    await ready;
    if(q.type==='open'){
      await open(q.file);
      self.postMessage({type:'opened',source,local});
    }else if(q.type==='save'){
      const n=q.end||period.last;
      self.postMessage({type:'file',blob:await exportFile(n),n});
    }else await draw(q);
  }).catch(e=>self.postMessage({type:'error',action:q.type,seq:q.seq,message:e.message}));
};
