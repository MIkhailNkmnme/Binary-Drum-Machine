'use strict';
const by=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ru-RU');
const W=1023,H=255,start=19229,period=1538;
const P=window.MayatnikRhombPatternColors;
const checkpoints=new Map(),views=new Map();
const canonical=t=>start+(t-start)%period;
let time=42839,grid=false,timer=null,settings;
function advance(a,t){
  const x=127+((384+(t%2?1:-1)*Math.floor(t/2))%769+769)%769;
  a[x]=1;
  for(let y=1;y<H;y++){
    const d=Math.min(y,H-1-y);
    for(let c=x-d;c<=x+d;c+=2){
      const i=y*W+c;
      const bit=(c>0&&a[i-W-1]===1)^(c<W-1&&a[i-W+1]===1);
      a[i]=bit?(a[i]===1?0:1):(a[i]<0?-1:1);
    }
  }
}
let last,bits;
function at(t){
  const n=canonical(t);
  if(last===n)return bits;
  const base=start+Math.floor((n-start)/48)*48;
  if(!last||last>n||last<base&&checkpoints.has(base)){
    last=base;
    while(!checkpoints.has(last))last-=48;
    bits=checkpoints.get(last).slice();
  }
  while(last<n){
    advance(bits,++last);
    if(!((last-start)%48))checkpoints.set(last,bits.slice());
  }
  return bits;
}
function paint(a,w,h,x,y,ctx){
  if(!views.has(w))views.set(w,{p:P.create(w,h),image:ctx.createImageData(w,h)});
  const {p,image}=views.get(w),s=settings;
  const area=p.update(a,s.patternArea,0,null,P.rowAxes(a,w,0,h,s.patternAxisMask));
  const axis=p.axisContactsAfterGaps(a,0,s.patternArea);
  const palette=['#0a2e3c',...s.bitPalette,...s.patternPalette,s.patternAxisColor,s.patternFourthColor]
    .map(hex=>parseInt(hex.slice(1),16));
  for(let i=0;i<a.length;i++){
    const v=a[i],color=palette[v<0?0:v+(axis.has(i)?5:P.areaMarked(area,i,i%w,w,w)?3:1)];
    image.data[4*i]=color>>16;
    image.data[4*i+1]=(color>>8)&255;
    image.data[4*i+2]=color&255;
    image.data[4*i+3]=255;
  }
  ctx.putImageData(image,x,y);
}
function render(t){
  time=Math.max(start,t);
  const n=canonical(time),a=at(n),canvas=by('field');
  canvas.width=grid?1031:W;
  canvas.height=grid?263:H;
  const ctx=canvas.getContext('2d');
  if(grid){
    for(let dy=0;dy<2;dy++)for(let dx=0;dx<2;dx++){
      const w=512-dx,h=128-dy,f=new Int8Array(w*h);
      for(let y=0;y<h;y++)for(let x=0;x<w;x++)f[y*w+x]=a[(2*y+dy)*W+2*x+dx];
      paint(f,w,h,dx*520,dy*136,ctx);
    }
  }else paint(a,W,H,0,0,ctx);
  by('poster').hidden=true;
  canvas.hidden=false;
  let one=0,zero=0;
  for(let i=0;i<a.length;i++){one+=a[i]===1;zero+=a[i]===0;}
  by('label').textContent='Кадр '+fmt(time);
  by('count').textContent=fmt(one)+' единиц · '+fmt(zero)+' нулей · '+fmt(a.length-one-zero)+' пустот';
  by('slider').value=n-start;
  by('hint').textContent='В первом периоде — кадр '+fmt(n)+'. До полного возврата из этой точки — '+fmt(period)+' ходов.';
  by('pair').disabled=!((n>=19441&&n<=19980)||(n>=20008&&n<=20547));
  by('pair').textContent=by('pair').disabled?'Кадр без пары':'Парный кадр · '+fmt(time+39988-2*n);
  by('whole').setAttribute('aria-pressed',!grid);
  by('grid').setAttribute('aria-pressed',grid);
  for(const b of document.querySelectorAll('[data-t]'))b.setAttribute('aria-pressed',+b.dataset.t===time);
}
function detail(after){
  const ctx=by('focus').getContext('2d'),a=at(after?19229:20766);
  ctx.clearRect(0,0,67,9);
  for(let side=0;side<2;side++)for(let y=0;y<9;y++)for(let x=0;x<33;x++){
    const mark=x===16&&y===8;
    const v=mark&&!after&&!side?1:a[(246+y)*W+112+x];
    ctx.fillStyle=(mark?['#433232','#ff7456','#ffe184']:['#0a2e3c','#21627e','#e1f2ec'])[v+1];
    ctx.fillRect(x+34*side,y,1,1);
  }
  by('before').setAttribute('aria-pressed',!after);
  by('after').setAttribute('aria-pressed',after);
}
function stop(){
  clearInterval(timer);timer=null;by('play').textContent='Пуск';
}
async function init(){
  const [sceneFile,seed]=await Promise.all([fetch('scene.json'),fetch('start.bin')]);
  if(!sceneFile.ok||!seed.ok)throw Error();
  const scene=await sceneFile.json(),a=new Int8Array(await seed.arrayBuffer());
  if(a.length!==W*H)throw Error();
  settings=scene.settings;
  checkpoints.set(start,a);
  const encoded=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(scene))))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  by('launch').href='../../../mayatnik/romb-2.html#romb='+encoded;
  by('launch').hidden=false;
  const jump=t=>{stop();render(t);};
  for(const b of document.querySelectorAll('[data-t]'))b.onclick=()=>jump(+b.dataset.t);
  by('prev').onclick=()=>jump(time-start<+by('step').value?time+period-Number(by('step').value):time-Number(by('step').value));
  by('next').onclick=()=>jump(time+Number(by('step').value));
  by('play').onclick=()=>{
    if(timer)return stop();
    by('play').textContent='Пауза';
    timer=setInterval(()=>render(time+Number(by('step').value)),200);
  };
  by('pair').onclick=()=>jump(time+39988-2*canonical(time));
  by('slider').oninput=e=>jump(time-(time-start)%period+Number(e.target.value));
  by('whole').onclick=()=>{grid=false;render(time);};
  by('grid').onclick=()=>{grid=true;render(time);};
  by('before').onclick=()=>detail(false);
  by('after').onclick=()=>detail(true);
  detail(false);
  render(scene.frame);
}
init().catch(()=>{by('hint').textContent='Не удалось загрузить данные цикла. Обновите страницу.';});
