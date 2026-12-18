"use strict";
const $=id=>document.getElementById(id);
const stage=$("stage"),canvas=stage.querySelector("canvas"),ctx=canvas.getContext("2d");
const W=1023,H=1022,fmt=new Intl.NumberFormat("ru");
let bits,dx=0,dy=0,mode="all",drag,scheduled=false,exact=false;
const hints={
  all:"Светлые точки совпадают. Янтарные и голубые показывают различия.",
  xor:"Видны только клетки с одной единицей. При нулевом сдвиге поле пустое.",
  and:"Видны только клетки, в которых обе фигуры дают единицу."
};
function size(){
  const scale=exact?1:Math.min(stage.clientWidth/canvas.width,stage.clientHeight/canvas.height);
  canvas.style.width=canvas.width*scale+"px";
  canvas.style.height=canvas.height*scale+"px";
}
new ResizeObserver(size).observe(stage);
function draw(){
  scheduled=false;
  if(!bits)return;
  // Both complete rasters share a single integer lattice. Only their intersection counts.
  const x0=Math.min(dx,0),y0=Math.min(dy,0),w=W+Math.abs(dx),h=H+Math.abs(dy);
  if(canvas.width!==w)canvas.width=w;
  if(canvas.height!==h)canvas.height=h;
  const raster=ctx.createImageData(w,h);
  const colors=[[0,0,0,0],[255,180,94,255],[80,217,243,255],[225,242,236,255]];
  const palette=new Uint32Array(Uint8Array.from(colors.flat()).buffer);
  const pixels=new Uint32Array(raster.data.buffer),count=[0,0,0,0];
  for(let j=0,i=0;j<h;j++){
    const y=j+y0,v=y-dy,ay=y>=0&&y<H,by=v>=0&&v<H;
    for(let k=0;k<w;k++,i++){
      const x=k+x0,u=x-dx,a=ay&&x>=0&&x<W,b=by&&u>=0&&u<W;
      const state=(a?bits[y*W+x]:0)|(b?bits[v*W+u]<<1:0);
      if(a&&b){
        count[state]++;
        if(mode==="xor"&&state===3||mode==="and"&&state!==3)continue;
        pixels[i]=palette[state];
      }else if(state){
        pixels[i]=palette[state];raster.data[i*4+3]=65;
      }
    }
  }
  ctx.putImageData(raster,0,0);size();
  const [empty,orig,copy,pair]=count,diff=orig+copy,area=empty+diff+pair;
  for(const [key,n] of Object.entries({area,pair,empty,orig,copy,diff}))$(key).textContent=fmt.format(n);
  $("verdict").textContent=!diff?"Полное совпадение":diff===area?"Полная инверсия в общей области":"Частичное совпадение";
  $("hint").textContent=hints[mode];
}
function shift(x,y){
  dx=Math.min(W-1,Math.max(1-W,Math.round(x)));
  dy=Math.min(H-1,Math.max(1-H,Math.round(y)));
  $("x").value=dx;$("y").value=dy;
  if(!scheduled){scheduled=true;requestAnimationFrame(draw)}
}
function select(next){
  mode=next;
  document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===mode));
  draw();
}
for(const input of [$("x"),$("y")])input.onchange=()=>shift(Number($("x").value),Number($("y").value));
for(const button of document.querySelectorAll("[data-mode]"))button.onclick=()=>select(button.dataset.mode);
for(const button of document.querySelectorAll("[data-x],[data-y]"))
  button.onclick=()=>shift(dx+Number(button.dataset.x||0),dy+Number(button.dataset.y||0));
for(const button of document.querySelectorAll("[data-dy]"))button.onclick=()=>{
  shift(0,+button.dataset.dy);
  if(button.closest("#source"))stage.scrollIntoView({block:"center"});
};
$("reset").onclick=()=>{shift(0,0);select("all")};
$("zoom").onclick=()=>{
  exact=!exact;stage.classList.toggle("exact",exact);
  canvas.style.touchAction=exact?"pan-x pan-y":"none";
  $("zoom").setAttribute("aria-pressed",exact);$("zoom").textContent=exact?"Вписать":"1:1";size();
  stage.scrollLeft=(canvas.clientWidth-stage.clientWidth)/2;
  stage.scrollTop=(canvas.clientHeight-stage.clientHeight)/2;
};
document.addEventListener("keydown",e=>{
  if(e.target.matches("input")||e.ctrlKey||e.altKey||e.metaKey)return;
  const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
  if(!d)return;
  e.preventDefault();shift(dx+d[0],dy+d[1]);
});
canvas.onpointerdown=e=>{
  if(e.button!==0||!e.isPrimary||(exact&&e.pointerType==="touch"))return;
  const box=canvas.getBoundingClientRect();
  drag={id:e.pointerId,x:e.clientX,y:e.clientY,dx,dy,sx:canvas.width/box.width,sy:canvas.height/box.height};
  canvas.setPointerCapture(e.pointerId);
};
canvas.onpointermove=e=>{
  if(drag?.id===e.pointerId)shift(drag.dx+(e.clientX-drag.x)*drag.sx,drag.dy+(e.clientY-drag.y)*drag.sy);
  const r=canvas.getBoundingClientRect();
  const x=Math.floor((e.clientX-r.left)*canvas.width/r.width)+Math.min(dx,0);
  const y=Math.floor((e.clientY-r.top)*canvas.height/r.height)+Math.min(dy,0);
  const at=(u,v)=>u<0||v<0||u>=W||v>=H?"—":bits?.[v*W+u]?"1":"∅";
  $("cursor").textContent=x+", "+y+"  "+at(x,y)+" / "+at(x-dx,y-dy);
};
canvas.onlostpointercapture=()=>{drag=null};
canvas.onpointerleave=()=>{$("cursor").textContent=""};
async function init(){
  const img=new Image();img.src="field.png";await img.decode();
  if(img.width!==W||img.height!==H)throw Error("Неверный размер поля");
  ctx.drawImage(img,0,0);
  const pixels=ctx.getImageData(0,0,W,H).data;
  bits=Uint8Array.from({length:W*H},(_,i)=>pixels[i*4+3]===255?1:0);
  const query=new URLSearchParams(location.search);
  shift(parseInt(query.get("dx"),10)||0,parseInt(query.get("dy"),10)||0);
  draw();
  const response=await fetch("scene.txt");
  if(!response.ok)throw Error("Не удалось загрузить ссылку");
  const url=new URL((await response.text()).trim());
  const code=url.hash.slice(6).replaceAll("-","+").replaceAll("_","/");
  const scene=JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code),s=>s.charCodeAt(0))));
  $("scene").href=url.href;
  Object.assign(scene.settings,{allowReducedZoom:true,halfPhaseLayout:"free",phaseEditing:true,waveLevels:3,samplePhaseFactor:2});
  scene.scrollTop=0;
  url.hash="romb="+btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(scene))))
    .replaceAll("+","-").replaceAll("/","_").replace(/=+$/,"");
  $("phases").href=url.href;
}
init().catch(error=>{$("hint").textContent=error.message;console.error(error)});
