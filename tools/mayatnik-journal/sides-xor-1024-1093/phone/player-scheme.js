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
  // Register the two passes on their moving axes before comparing bits.
  // Store each source half once. The middle column belongs to both sides.
  function halfChanges(before,after,size,previous,current,order){
    const pitch=2*size+1,r=(size-1)/2;
    if(before?.length!==pitch*size||after?.length!==before.length)return null;
    if(order.join("")!=="3124"){
      // Keep the two diamonds apart to compare their actual pre-XOR rows.
      const plane=(bits,motion)=>XorAssembly.compose(bits,new Int8Array(2*size*size),size,motion,order,size);
      return difference(plane(before,previous),plane(after,current),size);
    }
    const data=new Int8Array(size*size);
    let up=0,down=0;
    for(let y=0;y<size;y++){
      const key=y<=r?"upper":"lower",radius=Math.min(y,size-1-y);
      const a=y*pitch+previous[key]-1,b=y*pitch+current[key]-1;
      for(let dx=-radius;dx<=radius;dx++){
        const old=before[a+dx],next=after[b+dx];
        if(old<0||next<0||old===next)continue;
        data[y*size+r+dx]=next-old;
        if(next)up++;else down++;
      }
    }
    return {data,width:size,height:size,up,down};
  }
  const ordinary=(data,width)=>data?{data,width,height:data.length/width,plain:true}:null;
  // Average occupied samples only. An empty cell is distinct from a zero.
  const tones=Uint32Array.from({length:256},(_,i)=>{
    const mix=(a,b)=>Math.round(a+(b-a)*i/255);
    return 0xff000000|mix(39,226)|mix(55,247)<<8|mix(67,246)<<16;
  });
  // Only rasterize visible cells. At reduced scales choose the predominant
  // transition per pixel and use white when both directions occur equally.
  function marked(ctx,mask,left,top,scale,grid){
    if(!mask?.data||!(mask.plain||mask.up||mask.down))return;
    const {data,width:pitch,plain}=mask;
    const {width,height,dx=0,dy=0,step=1,mirror=0}=grid||mask;
    const axis=(pitch-1)/2;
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
          const row=(mirror<0?height-1-y:dy+step*y)*pitch;
          let k=row+dx+step*start;
          for(let x=start;x<stop;x++,k+=step){
            const v=data[mirror?row+axis+mirror*Math.abs(x-axis):k];
            if(plain?v>=0:v){sum+=v;count++}
          }
        }
        if(count)rgba[j*w+i]=mask.silhouette?0xff655143:plain?tones[Math.round(255*sum/count)]:sum>0?0xff94ff55:sum<0?0xff9462ff:0xfff4f4f4;
      }
    }
    ink.putImageData(image,0,0);
    ctx.save();ctx.imageSmoothingEnabled=false;
    ctx.drawImage(scratch,left+x0*scale,top+y0*scale,sw*scale,sh*scale);
    if(plain&&!mask.silhouette&&scale>=13*devicePixelRatio){
      ctx.font=Math.floor(scale*.68)+'px "Zerk Teletype",monospace';
      ctx.textBaseline="middle";ctx.textAlign="center";
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        const pixel=rgba[j*w+i];
        if(!pixel)continue;
        const bit=Number(pixel===tones[255]);
        ctx.fillStyle=bit?"#0b131b":"#e2f7f6";
        ctx.fillText(bit,left+(x0+i+.5)*scale,top+(y0+j+.5)*scale);
      }
    }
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
  function partNumber(ctx,x,y,reach,number,copy,labels){
    if(labels==="key")return;
    const d=devicePixelRatio,r=Math.min(10*d,reach*(labels==="outside" ? .19 : .15));
    const color=number%2?aqua:gold;
    ctx.save();
    ctx.beginPath();ctx.arc(x,y,r,0,2*Math.PI);
    ctx.fillStyle=copy?"#0b131b":color;ctx.fill();
    ctx.lineWidth=1.5*d;ctx.strokeStyle=copy?color:"#0b131b";ctx.stroke();
    ctx.fillStyle=copy?color:"#0b131b";ctx.textAlign="center";ctx.textBaseline="middle";
    ctx.font="bold "+1.4*r+"px sans-serif";ctx.fillText(number,x,y+.05*r);
    ctx.restore();
  }
  function source(ctx,n,at,motion,x,y,scale,mask,labels){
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
      marked(ctx,mask,x,y,scale);
      for(const sign of [1,-1]){
        const u=x+((sign>0?upper:lower)-.5)*scale;
        const apex=y+(sign>0 ? .5 : h-.5)*scale;
        // The widest row belongs only to the expanding (upper) pass.
        const base=mid+(sign<0?scale:0),reach=Math.abs(base-apex);
        for(const side of [-1,1]){
          ctx.beginPath();ctx.moveTo(u,apex);ctx.lineTo(u+side*reach,base);ctx.lineTo(u,base);ctx.closePath();
          ctx.save();ctx.globalCompositeOperation="destination-over";
          ctx.fillStyle=side<0?"#209eab66":"#e48a3c66";ctx.fill();ctx.restore();
          ctx.strokeStyle=side<0?aqua:gold;ctx.stroke();
          const number=(sign>0?1:3)+(side>0?1:0);
          if(labels==="outside"){
            const r=h*scale/2;
            partNumber(ctx,u+side*r*.72,mid-sign*r*.72,r,number,false,labels);
          }else partNumber(ctx,u+side*reach*.4,apex+(base-apex)*.74,reach,number,false,labels);
        }
        const dir=sign*direction,len=Math.min(reach*.19,19*d);
        if(labels==="inside"&&len>=3*d){
          const v=apex+(base-apex)*.48,a=u+dir*len;
          ctx.beginPath();ctx.moveTo(u-dir*len,v);ctx.lineTo(a,v);
          ctx.moveTo(a-dir*len*.5,v-len*.45);ctx.lineTo(a,v);ctx.lineTo(a-dir*len*.5,v+len*.45);
          ctx.strokeStyle="#0b131b";ctx.lineWidth=4*d;ctx.stroke();
          ctx.strokeStyle="#f5f9ff";ctx.lineWidth=2*d;ctx.stroke();ctx.lineWidth=d;
        }
        ctx.beginPath();ctx.arc(u,apex,3*d,0,Math.PI*2);ctx.fillStyle="white";ctx.fill();
      }
    }
    ctx.restore();
  }
  function joined(ctx,size,x,y,scale,side,mask,labels,parts){
    const d=devicePixelRatio,r=size*scale/2,cx=x+r,cy=y+r;
    ctx.save();
    for(const [j,n] of parts.entries()){
      const original=n%2?-1:1,tone=n%2?aqua:gold;
      for(const half of [-1,1]){
        ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(cx+half*r,cy);ctx.lineTo(cx,cy+(j?1:-1)*r);ctx.closePath();
        ctx.fillStyle=tone+(half===original?"66":"26");ctx.fill();
      }
    }
    const grid=mask?.height===2*size?{width:size,height:size,dy:side<0?0:size}:{width:size,height:size,mirror:side};
    marked(ctx,mask,x,y,scale,grid);
    const seam=cy+(Number(parts[0]<=2)-Number(parts[1]<=2))*scale/2;
    ctx.beginPath();ctx.moveTo(cx,y);ctx.lineTo(cx,cy+r);
    for(const dashed of [false,true]){
      if(dashed){
        ctx.setLineDash([4*d,3*d]);ctx.beginPath();
        ctx.moveTo(x+scale/2,seam);ctx.lineTo(x+2*r-scale/2,seam);
      }
      ctx.lineWidth=3*d;ctx.strokeStyle="#0b131bc0";ctx.stroke();
      ctx.lineWidth=d;ctx.strokeStyle="#f5f9ff";ctx.stroke();
    }
    ctx.setLineDash([]);
    for(const [j,n] of parts.entries()){
      const dir=j?1:-1;
      ctx.beginPath();ctx.moveTo(x,cy);ctx.lineTo(cx,cy+dir*r);ctx.lineTo(cx+r,cy);
      ctx.strokeStyle=n%2?aqua:gold;ctx.stroke();
      for(const half of [-1,1]){
        const px=cx+half*r*(labels==="outside" ? .72 : .4),offset=r*(labels==="outside" ? .72 : .26);
        partNumber(ctx,px,cy+dir*offset,r,n,half!==(n%2?-1:1),labels);
      }
    }
    ctx.restore();
  }
  function result(ctx,raw,x,y,scale,mask){
    const r=raw.width*scale/2,shift=(raw.height-raw.width)*scale;
    regions(ctx,x+r,y+r,r,shift);
    marked(ctx,mask,x,y,scale);
    ctx.lineWidth=devicePixelRatio;
    for(const [offset,color] of [[0,aqua],[shift,gold],[shift/2,violet]]){
      if(color===violet&&shift>=2*r)continue;
      diamond(ctx,x+r,y+r+offset,color===violet?r-shift/2:r);
      ctx.strokeStyle=color;ctx.stroke();
    }
  }
  function mount(onPlay){
    const pair=$("schemePair"),diagrams=$("passDiagrams");
    const mobile=matchMedia("(max-width:1110px),(max-height:500px),(pointer:coarse)");
    const halvesNote=$("halvesNote");
    const badge=(n,copy=false)=>'<b class="partBadge '+(n%2?"leftPart":"rightPart")+(copy?" copy":"")+'">'+n+'</b>';
    const mirrored=n=>n%2?badge(n)+badge(n,true):badge(n,true)+badge(n);
    const halfKey=(a,b)=>'<span class="partKey">'+mirrored(a)+' над '+mirrored(b)+'</span>';
    const views=[$("sourcePass"),$("halvesPass"),$("resultPass")].map(canvas=>({
      canvas,figure:canvas.parentElement,ctx:canvas.getContext("2d"),x:0,y:0
    }));
    let zoom=0,fit=1,scene,drag;
    const counts=m=>m?' <span class="counts"><span class="rise">0 → 1 × '+m.up+'</span> · <span class="fall">1 → 0 × '+m.down+'</span></span>':"";
    function layout(w,h,height){
      const W=diagrams.clientWidth,H=diagrams.clientHeight,d=devicePixelRatio;
      const gap=parseFloat(getComputedStyle(diagrams).gap),pad=10,join=14;
      // Stack the two intermediate diamonds across a wide screen, and
      // put them side by side when the three stages run down the page.
      const across=Math.min((W-2*gap-3*pad)/(w+2*h),(H-86-join)/(2*h));
      const stacked=Math.min((W-pad-join)/(2*h),(H-2*gap-180)/(2*h+height));
      const wide=across>=stacked;
      diagrams.classList.toggle("stacked",!wide);
      const sizes=wide?[[w,h],[h,2*h],[h,height]]:[[w,h],[2*h,h],[h,height]];
      const maxScale=Math.max(0,(W-2*gap-3*pad)/(w+2*h));
      const desired=zoom?zoom/d:Math.min(64/d,Math.max(0,(H-40-join)/(2*h)));
      for(const [i,v] of views.entries()){
        [v.w,v.h]=sizes[i];
        v.gapX=i===1&&!wide?join:0;
        v.gapY=i===1&&wide?join:0;
        // Shrink each viewport with its drawing. Leave room for its caption
        // and keep the full available viewport for panning at high zoom.
        v.limit=wide?Math.floor(v.w*maxScale+pad):W;
        const label=[170,116,148][i];
        const width=wide?Math.min(v.limit,Math.max(label,Math.ceil(v.w*desired)+pad)):W;
        v.figure.style.width=width+"px";
      }
      // Read wrapped label heights only after setting all three widths.
      for(const v of views){
        v.labels=v.figure.firstElementChild.offsetHeight+v.figure.lastElementChild.offsetHeight+9;
      }
      const free=H-2*gap-3*pad-views.reduce((sum,v)=>sum+v.labels,0);
      const stackScale=Math.max(0,free/(2*h+height));
      fit=64;
      for(const v of views){
        v.room=wide?H-v.labels:Math.floor(stackScale*v.h)+pad;
        fit=Math.min(fit,Math.max(1,v.limit-pad-v.gapX)*d/v.w,Math.max(1,v.room-pad-v.gapY)*d/v.h);
      }
      const scale=zoom||fit;
      for(const v of views){
        const box=Math.min(v.room,Math.ceil(v.h*scale/d)+pad+v.gapY);
        v.figure.style.height=v.labels+Math.max(1,box)+"px";
      }
      return {wide,scale};
    }
    function draw(){
      if(!scene||pair.hidden)return;
      const {raw,at,motion,changes,order}=scene;
      const layers=scene.bits||changes;
      const n=raw.width+1,w=2*n-1,h=n-1,shift=raw.height-h,d=devicePixelRatio;
      $("sourceSize").textContent="Проход "+at+" · "+w+" × "+h;
      $("resultSize").textContent="Сборка · "+h+" × "+raw.height;
      const arrow=motion.direction<0?[" ←"," →"]:[" →"," ←"];
      const src=at?"Верх "+motion.upper+arrow[0]+" · Низ "+motion.lower+arrow[1]:"До первого прохода";
      $("sourceNote").innerHTML=src+counts(changes?.source);
      const [a1,b1,a2,b2]=order;
      const caption=n=>'<span style="color:'+(n%2?aqua:gold)+'">'+n+'</span>';
      halvesNote.innerHTML=caption(a1)+" над "+caption(b1)+" · "+caption(a2)+" над "+caption(b2);
      $("halvesPass").setAttribute("aria-label","Верхний ромб "+a1+" над "+b1+", нижний "+a2+" над "+b2);
      $("resultNote").innerHTML="Δ "+shift+(shift>h?" · Зазор "+(shift-h):" · XOR "+(h-shift))+counts(changes?.result);
      let {wide,scale}=layout(w,h,raw.height);
      const diameter=h*scale/d;
      let labels=scene.bits||mobile.matches||scale/d<=1||diameter<280?"outside":"inside";
      // Outside the diagonals the clear corners begin at |dx| + |dy| > r.
      // For very small or cropped drawings keep a readable key below instead.
      if(labels==="outside"&&(diameter<80||h<31||scale>fit)){
        labels="key";
        if(at){
          const upper='<span class="partKey">'+badge(1)+badge(2)+' Верх '+motion.upper+arrow[0]+'</span>';
          const lower='<span class="partKey">'+badge(3)+badge(4)+' Низ '+motion.lower+arrow[1]+'</span>';
          $("sourceNote").innerHTML=upper+' '+lower+counts(changes?.source);
        }
        halvesNote.innerHTML=halfKey(a1,b1)+' '+halfKey(a2,b2);
        scale=layout(w,h,raw.height).scale;
      }
      $("passNative").setAttribute("aria-pressed",String(zoom===1));
      $("passFit").setAttribute("aria-pressed",String(!zoom));
      $("passRatio").textContent=Number(scale.toFixed(3))+"×";
      $("passPlus").disabled=scale>=64;
      $("passMinus").disabled=scale<=Math.min(fit,1/64);
      for(const [i,v] of views.entries()){
        const {canvas:c,ctx}=v;
        const a=Math.max(1,Math.round(c.clientWidth*d)),b=Math.max(1,Math.round(c.clientHeight*d));
        if(c.width!==a)c.width=a;
        if(c.height!==b)c.height=b;
        ctx.clearRect(0,0,a,b);
        const width=v.w*scale+v.gapX*d,height=v.h*scale+v.gapY*d;
        const mx=Math.max(0,(width-a)/2+3*d),my=Math.max(0,(height-b)/2+3*d);
        v.x=clamp(v.x,-mx,mx);v.y=clamp(v.y,-my,my);
        c.classList.toggle("panPass",mx>0||my>0);
        const x=Math.round((a-width)/2+v.x),y=Math.round((b-height)/2+v.y);
        if(i===0)source(ctx,n,at,motion,x,y,scale,layers?.source,labels);
        else if(i===1){
          const step=Math.round(h*scale+(v.gapX+v.gapY)*d);
          joined(ctx,h,x,y,scale,-1,layers?.halves,labels,[a1,b1]);
          joined(ctx,h,x+(wide?0:step),y+(wide?step:0),scale,1,layers?.halves,labels,[a2,b2]);
        }else result(ctx,raw,x,y,scale,layers?.result);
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
    function render(next){
      const {plane,raw,motion,order}=next;
      if(plane){
        const size=raw.width;
        const halves=scene?.plane===plane&&scene.order===order?scene.bits.halves:
          ordinary(XorAssembly.compose(plane,new Int8Array(2*size*size),size,motion,order,size),size);
        next.bits={source:ordinary(plane,2*size+1),halves,result:ordinary(raw.bits,size)};
      }
      scene=next;draw();
    }
    return {render,clear(){scene=drag=null},scaleBy};
  }
  return {mount,difference,halfChanges,regions,marked,ordinary};
})();
