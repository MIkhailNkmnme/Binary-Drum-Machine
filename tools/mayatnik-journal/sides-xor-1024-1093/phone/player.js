"use strict";
(() => {
const $=id=>document.getElementById(id);
const {recipes,source,words,gradient}=window.XorColors;
const pics=Array.from(document.querySelectorAll("[data-pic]"));
const controls=Array.from(document.querySelectorAll("fieldset"));
const rows=$("rows"), frame=$("frame"), from=$("from"), to=$("to"), preset=$("preset");
const quality=$("quality"), target=$("target"), letter=$("letter"), fps=$("fps");
const num=i=>String(i+1).padStart(3,"0");
const galleryFrame=i=>i===26?1093:1+2*Math.round(i*2047/99);
const initial=Number(new URLSearchParams(location.search).get("preset"))-1;
const start=recipes[initial]?initial:36;
let engine,field,current=0,busy=false,playing=false,version=0,timer,exporter;
let palette,recipe;
const backgrounds=new Map();
const status=text=>$("progress").textContent=text;
const wait=()=>new Promise(resolve=>setTimeout(resolve,0));
const message=e=>status(e.message||"Ошибка расчёта. Уменьшите высоту или качество.");
const sizeLabel=w=>w+" × "+w*20/9;
const count=()=>1+(+to.value-from.value)/2;
const pinned=()=> $("loop").getAttribute("aria-pressed")==="true";
const valid=id=>id===version;
function updateTracks(){
  const labels=["XOR　"+frame.value+" \\ "+rows.value,"От　"+from.value,"До　"+to.value];
  [frame,from,to].forEach((el,i)=>{
    const out=el.nextElementSibling;
    out.value=labels[i];
    const percent=(el.value-1)/4094;
    out.style.justifySelf="start";
    out.style.position="relative";
    out.style.left=percent*100+"%";
    out.style.transform="translateX(-"+percent*100+"%)";
  });
  $("length").textContent=count()+" кадр.　·　"+(count()/fps.value).toLocaleString("ru")+" с";
  const d=Math.round(394*rows.value/1024), n=rows.value-1;
  $("geometry").textContent="Сейчас Δ = "+d+", сборка "+n+" × "+(n+d)+" клеток.";
}
function selectPic(i){
  target.selectedIndex=i;
  pics.forEach((p,n)=>p.setAttribute("aria-pressed",String(i===n)));
  const last=Number(quality.value)||1080;
  const native=1080*rows.value/1024/(i?2:1);
  quality.replaceChildren();
  for(const w of [270,540,1080,2160,4320]){
    if(w>native)break;
    quality.add(new Option(sizeLabel(w)+(w===native?"  ·  1:1":""),w));
  }
  quality.value=String(Math.min(last,native));
}
function setPalette(i){
  preset.selectedIndex=(i+100)%100;
  recipe=recipes[preset.selectedIndex];
  const colors=words(recipe.colors);
  palette=new Map(source.map((key,n)=>[key,colors[n]]));
  backgrounds.clear();
  $("tones").style.background="linear-gradient(to right,"+recipe.colors.split(" ").slice(0,6)
    .map((c,n)=>"#"+c+" "+n*100/6+"% "+(n+1)*100/6+"%").join(",")+")";
  $("recipe").textContent=(recipe.bright?"Светлый":"Тёмный")+" · "+recipe.direction.toLowerCase();
  $("original").textContent="↺　№ "+num(preset.selectedIndex)+" · "+galleryFrame(preset.selectedIndex);
  showSample();
  if(field)paint();
}

// Monoline drafting strokes in a six-by-ten grid, independent of installed fonts.
const letters={
  Z:"M0 0H6L0 10H6",e:"M0 7H6V5L5 4H1L0 5V9L1 10H6",
  r:"M0 10V4M0 6L2 4H5L6 5",k:"M0 0V10M6 4L0 8M2.5 6.4L6 10",
  a:"M0 4H5L6 5V10H1L0 9V8L1 7H6",l:"M2 0V9L3 10H5",
  i:"M3 4V10M3 1V1.4",u:"M0 4V9L1 10H5L6 9V4M6 9V10",
  s:"M6 4H1L0 5V6L1 7H5L6 8V9L5 10H0",
  1:"M1 2L3 0V10M0 10H6",0:"M0 2L2 0H4L6 2V8L4 10H2L0 8ZM1 9L5 1"
};
function word(ctx,text,x,y,unit){
  const style=+letter.value;
  if(style===3)return;
  ctx.save();
  ctx.translate(x,y);
  ctx.scale(unit*(style===2 ? .84 : 1),unit);
  ctx.transform(1,0,style===1 ? -.23 : 0,1,0,0);
  ctx.lineWidth=style===2 ? .36 : .68;
  ctx.lineJoin=ctx.lineCap="round";
  const advance=style===2?13:10;
  ctx.translate(-((text.length-1)*advance+6)/2,-5);
  for(const c of text){
    const path=new Path2D(letters[c]);
    ctx.stroke(path);
    if(style===2){ctx.translate(1,0);ctx.stroke(path);ctx.translate(-1,0)}
    ctx.translate(advance,0);
  }
  ctx.restore();
}
function stamp(ctx,preview=false){
  const {width:w,height:h}=ctx.canvas;
  ctx.save();
  ctx.strokeStyle=recipe.bright?"#0d2733":"#eefff9";
  ctx.globalAlpha=preview ? .85 : .48;
  if(preview){
    word(ctx,"Zerkalius",w*.27,h/2,w/210);
    word(ctx,"1001100",w*.77,h/2,w/210);
  }else{
    word(ctx,"Zerkalius",w/2,h*.065,w/284);
    word(ctx,"1001100",w/2,h*.935,w/284);
  }
  ctx.restore();
}
function showSample(){
  const c=$("signature"), ctx=c.getContext("2d");
  ctx.fillStyle="#"+recipe.tones.split(" ")[1];
  ctx.fillRect(0,0,c.width,c.height);
  stamp(ctx,true);
}

function background(w,gif){
  const key=w+":"+gif;
  if(!backgrounds.has(key))
    backgrounds.set(key,gradient(recipe.tones,recipe.kind,recipe.variant,w,w*20/9,gif?192:2048));
  return backgrounds.get(key);
}
// Sample parity on the unscaled composition. Downsampling must not turn the
// whole picture into a single phase. At native resolution every cell is copied.
function pixelsFor(picture,w,bg,gif=false){
  const stride=picture?2:1, dx=picture?(picture-1)%2:0, dy=picture?(picture-1)>>1:0;
  const sw=Math.ceil((field.width-dx)/stride), sh=Math.ceil((field.height-dy)/stride);
  const ratio=1080*rows.value/1024/stride/w;
  const width=Math.ceil(sw/ratio),height=Math.ceil(sh/ratio);
  const left=Math.floor((w-width)/2), top=Math.floor((w*20/9-height)/2);
  const out=bg.slice(), pitch=field.width*stride;
  const sample=ratio;
  for(let y=0;y<height;y++){
    const line=(top+y)*w+left, base=(y*ratio*stride+dy)*field.width+dx;
    for(let x=0;x<width;x++){
      const k=line+x, origin=base+x*ratio*stride;
      if(sample===1||gif){
        const s=gif&&sample>1?Math.floor(sample/2)-(y&1):0;
        const t=gif&&sample>1?Math.floor(sample/2)-(x&1):0;
        const c=field.pixels[origin+(x*ratio+s<sw?s*stride:0)+(y*ratio+t<sh?t*pitch:0)];
        if(c>>>24)out[k]=palette.get(c)??c;
        continue;
      }
      let r=0,g=0,b=0,n=0;
      for(let j=0;j<sample&&y*ratio+j<sh;j++)for(let i=0;i<sample&&x*ratio+i<sw;i++){
        const a=field.pixels[origin+j*pitch+i*stride];
        const c=a>>>24?(palette.get(a)??a):out[k];
        r+=c&255;g+=(c>>>8)&255;b+=(c>>>16)&255;n++;
      }
      out[k]=0xff000000|Math.round(r/n)|Math.round(g/n)<<8|Math.round(b/n)<<16;
    }
  }
  return new Uint8ClampedArray(out.buffer);
}
function paintCanvas(canvas,picture,w,save=false){
  const h=w*20/9;
  if(canvas.width!==w||canvas.height!==h){canvas.width=w;canvas.height=h}
  const ctx=canvas.getContext("2d",{alpha:false});
  if(!ctx)throw Error("Браузеру не хватает памяти. Снизьте качество.");
  ctx.putImageData(new ImageData(pixelsFor(picture,w,background(w,false)),w,h),0,0);
  if(save)stamp(ctx);
}
function paint(){
  const w=Math.min(1080,1080*rows.value/1024);
  pics.forEach((p,i)=>paintCanvas(p.firstElementChild,i,i?w/2:w));
}
function lock(value){
  busy=value;
  controls.forEach(el=>el.disabled=value);
  pics.forEach(el=>el.disabled=value);
  $("cancel").hidden=!value;
}
function stop(){
  clearTimeout(timer);
  playing=false;
  $("play").setAttribute("aria-pressed","false");
  $("play").textContent="▶";
  $("play").title="Пуск";
  $("play").ariaLabel="Пуск";
}
async function seek(at,id,info=""){
  while(valid(id)){
    const step=engine.advance(at,+from.value);
    if(step===at)return true;
    status(info+"Расчёт　"+step+" / "+at);
    await wait();
  }
  return false;
}
function launch(at){
  clearTimeout(timer);
  const id=++version;
  frame.value=at;
  updateTracks();
  $("play").disabled=$("back").disabled=$("next").disabled=!field;
  $("gif").disabled=$("png").disabled=true;
  timer=setTimeout(async()=>{
    const started=performance.now();
    try{
      if(!await seek(at,id)||!valid(id))return;
      field=engine.render();
      current=at;
      paint();
      status("");
      $("play").disabled=$("back").disabled=$("next").disabled=false;
      $("gif").disabled=$("png").disabled=false;
      if(playing)timer=setTimeout(tick,Math.max(0,1000/fps.value-(performance.now()-started)));
    }catch(e){stop();message(e)}
  },0);
}
function tick(){
  const min=pinned()?+from.value:1,max=pinned()?+to.value:4095;
  launch(current<min||current>=max?min:current+2);
}
function configure(at){
  stop();
  ++version;
  field=null;
  engine.configure(+rows.value);
  selectPic(target.selectedIndex);
  status("Расчёт　→ "+at);
  launch(at);
}
function rangeStart(at){
  from.value=at;
  to.value=Math.min(4095,at+62);
}
function play(){
  if(!field)return;
  if(playing){stop();launch(+frame.value);return}
  playing=true;
  $("play").setAttribute("aria-pressed","true");
  $("play").textContent="Ⅱ";
  $("play").title=$("play").ariaLabel="Пауза";
  tick();
}

let previousFile;
async function release(file){
  if(!file)return;
  URL.revokeObjectURL(file.url);
  await file.sink?.dispose();
}
function offer(blob,name,sink){
  if(!blob?.size)throw Error("Не удалось создать файл. Выберите меньшее разрешение.");
  const a=$("download"), old=previousFile;
  previousFile={url:URL.createObjectURL(blob),sink};
  a.href=previousFile.url;a.download=name;
  a.textContent="Скачать "+name;
  a.hidden=false;
  a.click();
  if(old)setTimeout(()=>release(old),60000);
}
async function save(gif){
  if(!field||busy)return;
  stop();
  const id=++version, at=current, w=+quality.value,h=w*20/9, i=target.selectedIndex;
  const first=+from.value,last=+to.value;
  const name=["XOR",num(preset.selectedIndex),"N"+rows.value,i?"P"+i:"field",w].join("-");
  lock(true);
  let sink,notice="";
  try{
    status(gif?"Подготовка GIF…":"Подготовка PNG…");
    await wait();
    if(!valid(id))return;
    if(!gif){
      const c=document.createElement("canvas");
      paintCanvas(c,i,w,true);
      const blob=await new Promise(resolve=>c.toBlob(resolve,"image/png"));
      if(valid(id))offer(blob,name+"-"+at+".png");
      return;
    }
    exporter=await MayatnikGif.batch([{width:w,height:h}],{stream:true});
    sink=await MayatnikGif.squareSink([w]);
    const bg=background(w,true);
    for(let n=first;n<=last;n+=2){
      const info="GIF　"+(1+(n-first)/2)+" / "+count()+"　";
      status(info);
      if(!await seek(n,id,info)||!valid(id))return;
      field=engine.render();
      const rgba=pixelsFor(i,w,bg,true);
      await sink.append(await exporter.add([rgba],100/fps.value));
      if(!valid(id))return;
    }
    await sink.append(await exporter.finish());
    const [blob]=await sink.finish();
    if(valid(id)){
      offer(blob,name+"-"+first+"-"+last+".gif",sink);
      sink=null;
    }
  }catch(e){if(valid(id))notice=e.message||"Уменьшите качество или длину отрезка."}
  finally{
    exporter?.cancel();exporter=null;
    await sink?.dispose();
    backgrounds.clear();
    lock(false);status("");
    if(gif){field=null;launch(at)}
    if(notice)$("error").textContent=notice;
  }
}
function bind(){
  pics.forEach((p,i)=>p.onclick=()=>selectPic(i));
  target.onchange=()=>selectPic(target.selectedIndex);
  rows.onchange=()=>configure(+frame.value);
  $("back").onclick=()=>{stop();launch(Math.max(1,current-2))};
  $("next").onclick=()=>{stop();launch(Math.min(4095,current+2))};
  frame.oninput=()=>{stop();launch(+frame.value)};
  $("play").onclick=play;
  $("loop").onclick=()=>{
    const active=!pinned();
    $("loop").setAttribute("aria-pressed",String(active));
    if(active)launch(+from.value);
  };
  for(const el of [from,to])el.oninput=()=>{
    if(+from.value>+to.value)(el===from?to:from).value=el.value;
    stop();launch(+el.value);
  };
  fps.onchange=updateTracks;
  preset.onchange=()=>setPalette(preset.selectedIndex);
  $("prevColor").onclick=()=>setPalette(preset.selectedIndex-1);
  $("nextColor").onclick=()=>setPalette(preset.selectedIndex+1);
  $("original").onclick=()=>{
    const n=galleryFrame(preset.selectedIndex);
    rangeStart(n);rows.value="1024";configure(n);
  };
  letter.onchange=showSample;
  $("png").onclick=()=>{$("error").textContent="";save(false)};
  $("gif").onclick=()=>{$("error").textContent="";save(true)};
  $("cancel").onclick=()=>{version++;exporter?.cancel();status("Отмена…")};
  document.addEventListener("keydown",e=>{
    if(!busy&&e.code==="Space"&&!e.repeat&&e.target===document.body){e.preventDefault();play()}
  });
  for(const el of document.querySelectorAll("button[title]"))el.setAttribute("aria-label",el.title);
  window.addEventListener("pagehide",e=>{if(!e.persisted)release(previousFile)});
}
recipes.forEach(({name,bright},i)=>preset.add(new Option(num(i)+"　"+name+(bright?"　☼":"　☾"),i)));
setPalette(start);
rangeStart(galleryFrame(start));
frame.value=from.value;
updateTracks();
selectPic(0);
const host=document.createElement("iframe");
host.hidden=true;
host.title="Расчёт XOR";
host.onload=async()=>{
  try{
    engine=await host.contentWindow.xorWallpaper;
    if(!engine)throw Error("Движок временно недоступен. Обновите страницу.");
    bind();lock(false);configure(+frame.value);
  }catch(e){message(e)}
};
host.src="../../../../mayatnik/romb-2.html?wallpaper=1093&v=565";
document.body.append(host);
})();
