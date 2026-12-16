"use strict";
window.XorPlayerScheme=(()=>{
  const $=id=>document.getElementById(id);
  const clamp=(x,lo,hi)=>Math.max(lo,Math.min(hi,x));
  const aqua="#84e3e2",gold="#ffbc7b",violet="#d2acff";
  const scratch=document.createElement("canvas"),ink=scratch.getContext("2d");
  // Reuse the detached previous plane as a signed change mask. Empty is -1
  // in the engine, and must never be mistaken for a previous zero.
  function difference(before,after,width){
    if(!before||!after||before.length!==after.length)return null;
    let up=0,down=0;
    for(let i=0;i<before.length;i++){
      const a=before[i],b=after[i];
      const change=a<0||b<0?0:b-a;
      before[i]=change;
      if(change>0)up++;
      if(change<0)down++;
    }
    return {data:before,width,height:before.length/width,up,down};
  }
  // Only rasterize visible cells. At reduced scales choose the predominant
  // transition per pixel and use white when both directions occur equally.
  function marked(ctx,mask,left,top,scale,grid){
    if(!mask?.data||!(mask.up||mask.down))return;
    const {data,width:pitch}=mask;
    const {width,height,dx=0,dy=0,step=1}=grid||mask;
    const x0=Math.max(0,Math.floor(-left/scale)),y0=Math.max(0,Math.floor(-top/scale));
    const x1=Math.min(width,Math.ceil((ctx.canvas.width-left)/scale));
    const y1=Math.min(height,Math.ceil((ctx.canvas.height-top)/scale));
    if(x1<=x0||y1<=y0)return;
    const sw=x1-x0,sh=y1-y0;
    const w=Math.ceil(sw*Math.min(1,scale)),h=Math.ceil(sh*Math.min(1,scale));
    if(scratch.width!==w)scratch.width=w;
    if(scratch.height!==h)scratch.height=h;
    const image=ink.createImageData(w,h),rgba=new Uint32Array(image.data.buffer);
    for(let j=0;j<h;j++){
      const first=y0+Math.floor(j*sh/h),end=y0+Math.floor((j+1)*sh/h);
      for(let i=0;i<w;i++){
        const start=x0+Math.floor(i*sw/w),stop=x0+Math.floor((i+1)*sw/w);
        let count=0,sum=0;
        for(let y=first;y<end;y++){
          let k=(dy+step*y)*pitch+dx+step*start;
          for(let x=start;x<stop;x++,k+=step){
            const v=data[k];
            if(v){sum+=v;count++}
          }
        }
        if(count)rgba[j*w+i]=sum>0?0xff94ff55:sum<0?0xff9462ff:0xfff4f4f4;
      }
    }
    ink.putImageData(image,0,0);
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(scratch,left+x0*scale,top+y0*scale,sw*scale,sh*scale);
    ctx.restore();
  }
  function diamond(ctx,x,y,r){
    ctx.beginPath();ctx.moveTo(x,y-r);ctx.lineTo(x+r,y);
    ctx.lineTo(x,y+r);ctx.lineTo(x-r,y);ctx.closePath();
  }
  function regions(ctx,x,y,r,shift){
    ctx.save();
    diamond(ctx,x,y,r);ctx.fillStyle="#209eab55";ctx.fill();
    diamond(ctx,x,y+shift,r);ctx.fillStyle="#e48a3c55";ctx.fill();
    if(shift<2*r){
      diamond(ctx,x,y+shift/2,r-shift/2);ctx.fillStyle="#9655d5aa";ctx.fill();
    }
    ctx.restore();
  }
  function source(ctx,n,at,motion,x,y,scale,mask){
    const d=devicePixelRatio,h=n-1,w=2*n-1;
    ctx.save();
    ctx.lineWidth=d;ctx.strokeStyle="#546576";
    ctx.strokeRect(x,y,w*scale,h*scale);
    if(at){
      const {upper,lower,direction}=motion;
      const mid=y+(n/2-.5)*scale;
      ctx.setLineDash([4*d,5*d]);ctx.beginPath();
      ctx.moveTo(x,mid);ctx.lineTo(x+w*scale,mid);
      ctx.moveTo(x+w*scale/2,y);ctx.lineTo(x+w*scale/2,y+h*scale);ctx.stroke();ctx.setLineDash([]);
      for(const sign of [1,-1]){
        const u=x+((sign>0?upper:lower)-.5)*scale;
        const apex=y+(sign>0 ? .5 : h-.5)*scale;
        // The widest row belongs only to the expanding (upper) pass.
        const base=mid+(sign<0?scale:0),reach=Math.abs(base-apex);
        for(const side of [-1,1]){
          ctx.beginPath();ctx.moveTo(u,apex);ctx.lineTo(u+side*reach,base);ctx.lineTo(u,base);ctx.closePath();
          ctx.fillStyle=side<0?"#209eab66":"#e48a3c66";ctx.fill();
          ctx.strokeStyle=side<0?aqua:gold;ctx.stroke();
        }
        const dir=sign*direction,len=Math.min(reach*.24,19*d);
        if(len>=3*d){
          const v=apex+(base-apex)*.64,a=u+dir*len;
          ctx.beginPath();ctx.moveTo(u-dir*len,v);ctx.lineTo(a,v);
          ctx.moveTo(a-dir*len*.5,v-len*.45);ctx.lineTo(a,v);ctx.lineTo(a-dir*len*.5,v+len*.45);
          ctx.strokeStyle="#f5f9ff";ctx.lineWidth=2*d;ctx.stroke();ctx.lineWidth=d;
        }
        ctx.beginPath();ctx.arc(u,apex,3*d,0,Math.PI*2);ctx.fillStyle="white";ctx.fill();
      }
      marked(ctx,mask,x,y,scale);
    }
    ctx.restore();
  }
  function result(ctx,raw,x,y,scale,mask){
    const r=raw.width*scale/2,shift=(raw.height-raw.width)*scale;
    regions(ctx,x+r,y+r,r,shift);
    marked(ctx,mask,x,y,scale);
    ctx.lineWidth=devicePixelRatio;
    for(const [offset,color] of [[0,aqua],[shift,gold],[shift/2,violet]]){
      diamond(ctx,x+r,y+r+offset,color===violet?r-shift/2:r);
      ctx.strokeStyle=color;ctx.stroke();
    }
  }
  function mount(onPlay){
    const pair=$("schemePair"),diagrams=$("passDiagrams");
    const views=[$("sourcePass"),$("resultPass")].map(canvas=>({canvas,ctx:canvas.getContext("2d"),x:0,y:0}));
    let zoom=0,fit=1,scene,drag;
    const counts=m=>m?' · <span class="rise">0 → 1 × '+m.up+'</span> · <span class="fall">1 → 0 × '+m.down+'</span>':"";
    function draw(){
      if(!scene||pair.hidden)return;
      const {raw,at,motion,changes}=scene;
      const n=raw.width+1,w=2*n-1,h=n-1,shift=raw.height-h;
      const W=diagrams.clientWidth,H=diagrams.clientHeight,d=devicePixelRatio;
      const across=Math.min((W-36)/(w+h),(H-82)/raw.height);
      const stacked=Math.min((W-16)/w,(H-148)/(h+raw.height));
      const wide=across>=stacked;
      diagrams.style.gridTemplateColumns=wide?"minmax(0,2fr) minmax(0,1fr)":"minmax(0,1fr)";
      diagrams.style.gridTemplateRows=wide?"minmax(0,1fr)":"minmax(0,1fr) minmax(0,1.35fr)";
      $("sourceSize").textContent="Проход "+at+" · "+w+" × "+h;
      $("resultSize").textContent="Сборка · "+h+" × "+raw.height;
      const arrow=motion.direction<0?[" ←"," →"]:[" →"," ←"];
      const src=at?"Верх "+motion.upper+arrow[0]+" · Низ "+motion.lower+arrow[1]:"До первого прохода";
      $("sourceNote").innerHTML=src+counts(changes?.source);
      $("resultNote").innerHTML="Δ "+shift+" · XOR "+(h-shift)+counts(changes?.result);
      fit=Infinity;
      for(const [i,v] of views.entries()){
        const a=Math.max(1,Math.round(v.canvas.clientWidth*d)),b=Math.max(1,Math.round(v.canvas.clientHeight*d));
        if(v.canvas.width!==a)v.canvas.width=a;
        if(v.canvas.height!==b)v.canvas.height=b;
        v.w=i?h:w;v.h=i?raw.height:h;
        fit=Math.min(fit,Math.max(1,a-12*d)/v.w,Math.max(1,b-12*d)/v.h);
      }
      fit=Math.min(fit,64);
      const scale=zoom||fit;
      $("passNative").setAttribute("aria-pressed",String(zoom===1));
      $("passFit").setAttribute("aria-pressed",String(!zoom));
      $("passRatio").textContent=Number(scale.toFixed(3))+"×";
      $("passPlus").disabled=scale>=64;
      $("passMinus").disabled=scale<=Math.min(fit,1/64);
      for(const [i,v] of views.entries()){
        const {canvas:c,ctx}=v;
        ctx.clearRect(0,0,c.width,c.height);
        const mx=Math.max(0,(v.w*scale-c.width)/2+3*d),my=Math.max(0,(v.h*scale-c.height)/2+3*d);
        v.x=clamp(v.x,-mx,mx);v.y=clamp(v.y,-my,my);
        c.classList.toggle("panPass",mx>0||my>0);
        const x=Math.round((c.width-v.w*scale)/2+v.x),y=Math.round((c.height-v.h*scale)/2+v.y);
        if(i)result(ctx,raw,x,y,scale,changes?.result);
        else source(ctx,n,at,motion,x,y,scale,changes?.source);
      }
    }
    function setZoom(next){
      const ratio=next/(zoom||fit);
      for(const v of views){v.x*=ratio;v.y*=ratio}
      zoom=next;draw();
    }
    function scaleBy(factor){setZoom(clamp((zoom||fit)*factor,Math.min(fit,1/64),64))}
    $("passFit").onclick=()=>setZoom(0);
    $("passNative").onclick=()=>setZoom(1);
    $("passMinus").onclick=()=>scaleBy(.5);
    $("passPlus").onclick=()=>scaleBy(2);
    for(const v of views){
      const c=v.canvas;
      c.ondblclick=onPlay;
      c.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||!c.classList.contains("panPass"))return;
        c.setPointerCapture(e.pointerId);
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:v.x,top:v.y};
      };
      c.onpointermove=e=>{
        if(e.pointerId!==drag?.id)return;
        v.x=drag.left+(e.clientX-drag.x)*devicePixelRatio;
        v.y=drag.top+(e.clientY-drag.y)*devicePixelRatio;
        draw();
      };
      c.onlostpointercapture=c.onpointercancel=c.onpointerup=()=>{drag=null};
      c.addEventListener("wheel",e=>{
        if(e.ctrlKey||e.metaKey||!e.deltaY)return;
        e.preventDefault();scaleBy(e.deltaY<0?2:.5);
      },{passive:false});
    }
    return {render(next){scene=next;draw()},clear(){scene=drag=null},scaleBy};
  }
  return {mount,difference,regions,marked};
})();
