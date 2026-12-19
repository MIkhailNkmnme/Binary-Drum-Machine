"use strict";
const byId=id=>document.getElementById(id),canvas=document.querySelector("canvas");
const n=1023,area=n*n,ctx=canvas.getContext("2d"),image=ctx.createImageData(n,n);
const words=new Uint32Array(image.data.buffer),format=value=>value.toLocaleString("ru-RU");
const layers=[
  ["Без поворота",-255,0,"#5adecb", (x,y)=>(y+255)*n+x],
  ["Верх ↕ низ",0,0,"#ffc268", (x,y)=>(1277-y)*n+x],
  ["90° влево",0,-255,"#b6a1ff", (x,y)=>(x+255)*n+1022-y],
  ["90° вправо",0,0,"#6ebdff", (x,y)=>(1277-x)*n+y]
];
const channels=[],active=[true,true,true,true];
let mode="layers";
const color=hex=>0xff000000|parseInt(hex.slice(5),16)<<16|parseInt(hex.slice(3,5),16)<<8|parseInt(hex.slice(1,3),16);
const paint=[color("#21627e"),...layers.map(row=>color(row[3]))];
const hole=color("#eb318d"),bits=[color("#152e40"),color("#e4f4eb")];
function draw(){
  let gaps=0;
  for(let i=0;i<area;i++){
    let v=channels[0][i],owner=0;
    for(let k=0;k<4;k++){
      if(!active[k])continue;
      const cell=channels[k+1][i];
      if(!cell)continue;
      if(!v){v=cell;owner=k+1;}
      else if(mode!=="layers")v=1+(mode==="xor"?(v-1)^(cell-1):(v-1)&(cell-1));
    }
    if(!v)gaps++;
    words[i]=!v?hole:mode==="layers"?paint[owner]:bits[v-1];
  }
  ctx.putImageData(image,0,0);
  byId("count").textContent=format(gaps);
  byId("count").classList.toggle("open",gaps>0);
  byId("filled").textContent=format(701477-gaps);
  byId("occupied").textContent=format(area-gaps);
  byId("description").textContent=mode==="layers"?"Синим отмечен исходник. Цвет копии показывает, какие пустоты она заполнила первой в порядке 1–4.":
    "Светлые клетки — единицы, тёмные — нули. Пустой слой пропускается. "+(mode==="xor"?"Единица получается при нечётном числе единиц.":"Единица получается, если все имеющиеся биты равны 1.");
  document.querySelectorAll("#layers button").forEach((b,k)=>b.setAttribute("aria-pressed",active[k]));
  document.querySelectorAll("[data-mode]").forEach(b=>b.setAttribute("aria-pressed",b.dataset.mode===mode));
}
async function init(){
  const response=await fetch("fields.bin");
  if(!response.ok)throw Error("Нет данных");
  const packed=new Uint8Array(await response.arrayBuffer());
  if(packed.length!==Math.ceil((area+1278*n)/4))throw Error("Размер данных");
  const get=i=>(packed[i>>2]>>((i&3)*2))&3;
  channels.push(Uint8Array.from({length:area},(_,i)=>get(i)));
  layers.forEach(([label,y,x,swatch,index],k)=>{
    const grid=new Uint8Array(area);
    for(let i=0;i<area;i++)grid[i]=get(area+index(i%n,Math.floor(i/n)));
    channels.push(grid);
    const b=document.createElement("button");
    b.className="row";b.style.setProperty("--swatch",swatch);
    b.innerHTML="<i>"+(k+1)+"</i><strong>"+label+"</strong><span>"+x+"</span><span>"+y+"</span>";
    b.onclick=()=>{active[k]=!active[k];draw();};
    byId("layers").append(b);
  });
  byId("none").onclick=()=>{active.fill(false);draw();};
  byId("all").onclick=()=>{active.fill(true);draw();};
  for(const b of document.querySelectorAll("[data-mode]"))b.onclick=()=>{mode=b.dataset.mode;draw();};
  byId("zoom").onclick=()=>{
    const stage=byId("stage"),exact=stage.classList.toggle("exact");
    byId("zoom").setAttribute("aria-pressed",exact);
    if(exact){stage.scrollTop=(n-stage.clientHeight)/2;stage.scrollLeft=(n-stage.clientWidth)/2;}
  };
  canvas.onpointermove=e=>{
    const r=canvas.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*n/r.width),y=Math.floor((e.clientY-r.top)*n/r.height);
    if(x>=0&&y>=0&&x<n&&y<n)byId("cursor").textContent=x+", "+y+" · "+channels.map((a,k)=>k&&!active[k]?"–":a[y*n+x]?a[y*n+x]-1:"∅").join(" ");
  };
  canvas.onpointerleave=()=>byId("cursor").textContent="";
  byId("save").onclick=()=>{
    const a=document.createElement("a");a.download="719-"+mode+"-"+active.map(Number).join("")+".png";a.href=canvas.toDataURL();a.click();
  };
  draw();
  const scenes=await (await fetch("scene.json")).json();
  scenes.forEach((scene,k)=>byId(k?"copy":"original").href="../../mayatnik/romb-2.html#romb="+btoa(JSON.stringify(scene)).replaceAll("+","-").replaceAll("/","_").replace(/=+$/,""));
}
init().catch(e=>{byId("count").textContent="Ошибка загрузки";console.error(e);});
