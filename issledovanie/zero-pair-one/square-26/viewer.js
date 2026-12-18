'use strict';
const {R,mid,small,large,original,reflect,sideAt}=squareGeometry();
const by=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ru-RU');
const canvas=by('canvas'),ctx=canvas.getContext('2d'),size=255*637;
const descriptions={
  layout:'Четыре ромба один над другим. Сохранены позиции и цвета из «СтороныЧерёд».',
  outline:'Кладём одну сборку слева и поворачиваем её ещё три раза вокруг центра квадрата.',
  ring:'Каждая сторона переходит в следующую при повороте на 90°. Промежутки заполняются отражением от граней.',
  strip:'Центральная цепочка остаётся целой. Боковые части строятся отражениями от граней.',
  symmetric:'Выбираем один образец для всех отражений и поворотов. Часть исходных клеток меняется.',
  delta:'Золотым показаны расхождения между 1 и 0, бирюзовым — между битом и пустотой. Синим отмечены совпадения.'
};
const maps=new Map();
function mapping(mode){
  if(maps.has(mode))return maps.get(mode);
  const big=mode==='ring'||mode==='outline',n=big?large:small;
  const from=new Int32Array(n*n),other=mode==='delta'?new Int32Array(n*n):null;
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    const i=y*n+x;
    if(big){
      const p=sideAt(x,y);
      from[i]=mode==='ring'?reflect(p.x,p.y):original(p.x,p.y);
    }else if(mode==='strip')from[i]=reflect(x-mid+R,y);
    else if(mode==='symmetric'){
      const a=Math.abs(x-mid),b=Math.abs(y-mid),u=Math.min(a,b),v=Math.max(a,b);
      let k=original(R+u,mid-v);
      if(k<0)k=original(R+v,mid-u);
      from[i]=k<0?reflect(R+u,mid-v):k;
    }else{
      from[i]=original(x-mid+R,y);
      if(other)other[i]=original(y-mid+R,n-1-x);
    }
  }
  const m={from,other,n};
  maps.set(mode,m);return m;
}
let mode='ring',t=26,clock=null,frames,palette,matrix;
function show(target){
  if(!frames)return;
  t=target<2?256:target>256?2:target;
  const {from,other,n}=mapping(mode),offset=(t/2-1)*size;
  if(canvas.width!==n||!matrix){
    canvas.width=canvas.height=n;
    matrix=ctx.createImageData(n,n);
  }
  const pixels=new Uint32Array(matrix.data.buffer);
  let one=0,zero=0,diff=0,total=0;
  for(let i=0;i<from.length;i++){
    if(from[i]<0){pixels[i]=0;continue;}
    const cell=palette[frames[offset+from[i]]],bit=cell[1];
    if(other){
      if(other[i]<0){pixels[i]=0xff322210;continue;}
      const second=palette[frames[offset+other[i]]][1];
      pixels[i]=bit===second?0xff533621:bit>=0&&second>=0?0xff78c6ff:0xffdcea75;
      diff+=bit!==second;
    }else{
      pixels[i]=cell[0];
      one+=bit===1;zero+=bit===0;
    }
    total++;
  }
  by('balance').textContent=other?fmt(diff)+' из '+fmt(total)+' · '+fmt(100*diff/total)+' %':
    '1 × '+fmt(one)+' · 0 × '+fmt(zero)+' · ∅ × '+fmt(total-one-zero);
  ctx.putImageData(matrix,0,0);
  canvas.hidden=false;
  by('poster').hidden=true;
  by('number').textContent='Кадр '+fmt(t);
  by('slider').value=t;
  by('desc').textContent=descriptions[mode];
  for(const b of document.querySelectorAll('[data-mode]'))b.setAttribute('aria-pressed',b.dataset.mode===mode);
  for(const b of document.querySelectorAll('[data-t]'))b.setAttribute('aria-pressed',Number(b.dataset.t)===t);
}
function stop(){clearInterval(clock);clock=null;by('play').textContent='Пуск';}
async function load(name){
  const r=await fetch(name);if(!r.ok)throw Error(name);return r;
}
async function start(){
  const scene=await (await load('scene.json')).json();
  const encoded=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(scene))))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  by('launch').href='../../../mayatnik/romb-2.html#romb='+encoded;
  const [colors,sequence]=await Promise.all([load('palette.json'),load('sequence.bin')]);
  palette=await colors.json();
  const data=sequence.body.pipeThrough(new DecompressionStream('gzip'));
  const bytes=new Uint8Array(await new Response(data).arrayBuffer());
  if(bytes.length!==128*size)throw Error('frames');
  frames=bytes;
  show(26);
  by('note').textContent='2–256 · шаг 2 · 5 кадров/с';
  by('slider').disabled=false;
  by('slider').oninput=e=>{stop();show(+e.target.value);};
  by('prev').onclick=()=>{stop();show(t-2);};
  by('next').onclick=()=>{stop();show(t+2);};
  by('play').onclick=()=>{
    if(clock)return stop();
    by('play').textContent='Пауза';clock=setInterval(()=>show(t+2),200);
  };
  by('png').onclick=()=>{
    stop();
    const link=document.createElement('a');
    link.download='Zerkalius-'+mode+'-'+t+'.png';
    link.href=canvas.toDataURL('image/png');link.click();
  };
  for(const b of document.querySelectorAll('[data-t]'))b.onclick=()=>{stop();show(+b.dataset.t);};
  document.addEventListener('visibilitychange',()=>{if(document.hidden)stop();});
}
for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>{
  mode=b.dataset.mode;
  if(frames)show(t);
  else{
    by('poster').src=mode+'.png';by('desc').textContent=descriptions[mode];
    by('balance').textContent='Кадр 26';
    for(const btn of document.querySelectorAll('[data-mode]'))btn.setAttribute('aria-pressed',btn===b);
  }
};
start().catch(()=>{by('note').textContent='Доступны статические варианты кадра 26. Для плеера нужен современный браузер с поддержкой распаковки gzip.';});
