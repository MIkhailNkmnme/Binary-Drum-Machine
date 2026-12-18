'use strict';
const by=id=>document.getElementById(id),art=by('art'),ctx=art.getContext('2d'),view=by('view');
const names=['Фон','0','1','Узор 0','Узор 1','Соседи','Ось 0','Ось 1','Вершина 1','Вершина 2'];
const presets=[...document.querySelectorAll('[data-p]')];
const key=location.hash.slice(1);
const start=Object.hasOwn(colors2048,key)?colors2048[key]:/^[0-9a-f]{60}$/i.test(key)?key.match(/.{6}/g):colors2048.copper;
let current=start.slice(),layers,scene,output,words,scheduled=false;
const inputs=names.map((name,i)=>{
  const label=document.createElement('label'),input=document.createElement('input');
  input.type='color';input.value='#'+current[i];input.disabled=true;
  label.append(input,name);by('row').append(label);
  input.oninput=()=>{current[i]=input.value.slice(1);schedule();};
  return input;
});
function share(){
  if(!scene)return;
  const [bg,b0,b1,p0,p1,adj,a0,a1,v0,v1]=current.map(c=>'#'+c);
  Object.assign(scene.settings,{bitPalette:[b0,b1],patternPalette:[p0,p1],adjacentFillColor:adj,
    patternAxisColor:a0,patternFourthColor:a1,apexPaintColor:v0,apexPaintColorSecond:v1});
  const data=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(scene))))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  by('scene').href='../../../mayatnik/romb-2.html#romb='+data;
  by('scene').hidden=false;
}
function schedule(){
  if(!scheduled){scheduled=true;requestAnimationFrame(render);}
}
function render(){
  scheduled=false;
  const hash=current.join('');
  const active=Object.keys(colors2048).find(k=>colors2048[k].join('')===hash);
  history.replaceState(null,'','#'+(active||hash));
  presets.forEach(b=>b.setAttribute('aria-pressed',b.dataset.p===active));
  inputs.forEach((input,i)=>{input.value='#'+current[i];});
  const lut=current.map(c=>parseInt('ff'+c.slice(4)+c.slice(2,4)+c.slice(0,2),16));
  for(let i=0;i<layers.length;i++)words[i]=lut[layers[i]];
  ctx.putImageData(output,0,0);
  art.hidden=false;by('poster').hidden=true;
  share();
  by('status').textContent='Ссылка сохраняет выбранные цвета. В Маятник переносятся цвета фигур. Фон и расположение пяти изображений относятся к снимку.';
}
for(const button of presets){
  const swatch=document.createElement('i'),c=colors2048[button.dataset.p];
  swatch.style.background='linear-gradient(90deg,#'+c[2]+' 33%,#'+c[4]+' 33% 66%,#'+c[7]+' 66%)';
  button.prepend(swatch);button.disabled=true;
  button.onclick=()=>{current=colors2048[button.dataset.p].slice();render();};
}
function zoom(x=.5,y=.5){
  const full=view.classList.toggle('full');
  by('zoom').textContent=full?'Вписать':'1 к 1';
  if(full){view.scrollLeft=x*art.width-view.clientWidth/2;view.scrollTop=y*art.height-view.clientHeight/2;}
}
by('zoom').onclick=()=>zoom();
art.onclick=e=>{if(!document.fullscreenElement)zoom(e.offsetX/art.clientWidth,e.offsetY/art.clientHeight);};
by('full').hidden=!view.requestFullscreen;
by('full').onclick=()=>{if(view.classList.contains('full'))zoom();view.requestFullscreen();};
by('link').onclick=async()=>{
  try{await navigator.clipboard.writeText(location.href);by('status').textContent='Ссылка скопирована.';}
  catch{by('status').textContent=location.href;}
};
async function init(){
  const [source,raw]=await Promise.all([fetch('scene.json'),fetch('layers.bin')]);
  if(!raw.ok)throw Error();
  if(source.ok)scene=await source.json();
  const stream=raw.body.pipeThrough(new DecompressionStream('gzip'));
  layers=new Uint8Array(await new Response(stream).arrayBuffer());
  if(layers.length!==art.width*art.height)throw Error();
  output=ctx.createImageData(art.width,art.height);
  words=new Uint32Array(output.data.buffer);
  for(const b of [...inputs,...presets])b.disabled=false;
  by('download').onclick=e=>{
    e.preventDefault();
    art.toBlob(blob=>{
      const a=document.createElement('a');a.download='XNOR-2048-256.png';a.href=URL.createObjectURL(blob);
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),60000);
    });
  };
  render();
}
init().catch(()=>{by('status').textContent='Показан снимок «Бирюза и медь». Для изменения цветов откройте страницу в обновлённом Chrome.';});
