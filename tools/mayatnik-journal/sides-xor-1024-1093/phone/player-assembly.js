"use strict";
window.XorAssembly=(()=>{
  const $=id=>document.getElementById(id);
  const clamp=(x,a,b)=>Math.max(a,Math.min(b,x));
  const original=[3,1,2,4],color=n=>n%2?"#84e3e2":"#ffbc7b";
  const defaultShift=size=>Math.round(394*(size+1)/1024);
  // Preserve the actual row count of each piece. Only 1 and 2 own a
  // widest row. When paired, both contribute to the same row by XOR.
  function compose(input,out,size,motion,order,shift,sample,onlySlot,projectLevel){
    out.fill(-1);
    const pitch=2*size+1,r=(size-1)/2;
    const width=sample?.width??size,middle=(width-1)/2;
    for(let slot=0;slot<4;slot++){
      if(onlySlot!=null&&slot!==onlySlot)continue;
      const n=order[slot],upper=n<=2,side=n%2?-1:1;
      const axis=(upper?motion.upper:motion.lower)-1;
      const origin=slot<2?0:shift;
      const rows=r+Number(upper);
      for(let j=0;j<(sample?sample.y.length:rows);j++){
        const y=sample?sample.y[j]-origin:j;
        const radius=sample&&slot%2?size-1-y:y;
        if(radius<0||radius>=rows)continue;
        const row=upper?radius:size-1-radius;
        const src=row*pitch+axis;
        const dest=(sample?j:origin+(slot%2?size-1-radius:radius))*width+middle;
        for(let dx=0;dx<=(sample?middle:radius);dx++){
          const distance=sample?sample.x[dx]:dx;
          if(distance>radius)break;
          const bit=input[src+side*distance];
          if(bit<0)continue;
          if(projectLevel){
            projectLevel(dest+dx,src+side*distance);
            if(dx)projectLevel(dest-dx,src+side*distance);
          }
          const prior=out[dest+dx];
          out[dest-dx]=out[dest+dx]=prior<0?bit:prior^bit;
        }
      }
    }
    return out;
  }
  function permutations(parts){
    if(!parts.length)return [[]];
    return parts.flatMap(n=>permutations(parts.filter(k=>k!==n)).map(tail=>[n,...tail]));
  }
  function mountGallery(choose){
    const body=$("assemblyBody"),grid=$("assemblyGallery"),toggle=$("assemblyToggle");
    const tiles=permutations([1,2,3,4]).map(parts=>{
      const button=document.createElement("button"),picture=document.createElement("canvas");
      const label=document.createElement("span");
      button.type="button";
      button.setAttribute("aria-label","Верх "+parts[0]+" над "+parts[1]+", низ "+parts[2]+" над "+parts[3]);
      parts.forEach((n,i)=>{
        if(i===2)label.append(" · ");
        const digit=document.createElement("b");digit.textContent=n;
        digit.style.setProperty("--part",color(n));label.append(digit);
      });
      button.append(picture,label);grid.append(button);
      button.onclick=()=>choose(parts);
      return {button,picture,parts};
    });
    let previous,key;
    function layout(canvas){
      const split=!grid.hidden&&body.clientWidth>=740&&body.clientHeight>=270;
      body.classList.toggle("split",split);
      canvas.hidden=!grid.hidden&&!split;
      $("assemblyPairs").hidden=!grid.hidden;
      toggle.textContent=grid.hidden?"24 варианта":"Чертёж";
      toggle.setAttribute("aria-expanded",String(!grid.hidden));
      if(grid.hidden)return;
      const ratio=grid.clientWidth/Math.max(1,grid.clientHeight);
      const cols=ratio>=2.1?8:ratio>=.95?6:ratio>=.43?4:3;
      grid.style.setProperty("--cols",cols);
      grid.style.setProperty("--rows",24/cols);
    }
    function paint(plane,motion,size,shift,order){
      if(grid.hidden)return;
      for(const {button,parts} of tiles)button.setAttribute("aria-pressed",String(parts.every((n,i)=>n===order[i])));
      const first=tiles[0].picture;
      const d=Math.min(2,devicePixelRatio,180/first.clientWidth,230/first.clientHeight);
      const w=Math.round(first.clientWidth*d),h=Math.round(first.clientHeight*d);
      if(w<4||h<4)return;
      const stamp=[size,shift,w,h,motion.upper,motion.lower].join("/");
      if(plane===previous&&stamp===key)return;
      previous=plane;key=stamp;
      // Sample the same source cells for every permutation. An odd width
      // keeps the centre column shared by both mirrored sides.
      const scale=Math.min((w-2)/size,(h-2)/(size+shift));
      const width=Math.max(1,Math.floor(size*scale)|1),height=Math.max(1,Math.round((size+shift)*scale));
      const sample={width,
        x:Int32Array.from({length:(width+1)/2},(_,i)=>Math.round(i*size/width)),
        y:Int32Array.from({length:height},(_,j)=>Math.floor((j+.5)*(size+shift)/height))};
      const bits=new Int8Array(width*height),image=new ImageData(width,height);
      const pixels=new Uint32Array(image.data.buffer),left=Math.floor((w-width)/2),top=Math.floor((h-height)/2);
      for(const {picture,parts} of tiles){
        if(picture.width!==w)picture.width=w;
        if(picture.height!==h)picture.height=h;
        const ctx=picture.getContext("2d");
        ctx.clearRect(0,0,w,h);
        if(plane){
          compose(plane,bits,size,motion,parts,shift,sample);
          for(let i=0;i<bits.length;i++)pixels[i]=bits[i]<0?0:bits[i]?0xfff6f7e2:0xff433727;
          ctx.putImageData(image,left,top);
        }
        const x=left+width/2,r=width/2;
        for(let slot=0;slot<4;slot++){
          const mid=top+(slot<2?r:height-r);
          ctx.beginPath();ctx.moveTo(x-r,mid);
          ctx.lineTo(x,mid+(slot%2?r:-r));ctx.lineTo(x+r,mid);
          ctx.strokeStyle=color(parts[slot]);ctx.lineWidth=Math.max(.75,d);ctx.stroke();
        }
      }
    }
    return {layout,paint,clear(){previous=key=null;grid.hidden=false}};
  }
  function mount(commit,close){
    const panel=$("assemblyEdit"),canvas=$("assemblyDrawing"),ctx=canvas.getContext("2d");
    const buttons=Array.from($("assemblySlots").querySelectorAll("button"));
    const input=$("assemblyOffset"),hint=$("assemblyHint");
    let size=0,order=original.slice(),shift=0,selected=-1,drag,raw,handles=[],geometry;
    let plane,motion;
    const gallery=mountGallery(parts=>change(shift,parts));
    $("assemblyToggle").onclick=()=>{
      const grid=$("assemblyGallery");
      grid.hidden=!grid.hidden;
      draw();
    };
    const snapshot=()=>({size,order:order.slice(),shift});
    function applyAssembly(engine,width,parts,offset){
      const normal=parts.join("")==="3124"&&offset===defaultShift(width);
      engine.setAssembly(offset,normal?null:(plane,out,w,motion,projectLevel)=>
        compose(plane,out,w,motion,parts,offset,null,null,projectLevel));
    }
    function install(engine,width,state){
      size=width;
      order=Array.isArray(state?.order)&&state.order.length===4&&original.every(n=>state.order.includes(n))
        ?state.order.slice():original.slice();
      shift=state?.size===size&&Number.isInteger(state.shift)?clamp(state.shift,0,2*size):defaultShift(size);
      applyAssembly(engine,width,order,shift);
      selected=-1;drag=null;
    }
    function change(next,parts=order){
      next=clamp(Math.round(next),0,2*size);
      selected=-1;
      if(next===shift&&parts.join("")===order.join("")){draw();return}
      commit({size,order:parts,shift:next});
    }
    function swap(a,b){
      const next=order.slice();
      [next[a],next[b]]=[next[b],next[a]];
      change(shift,next);
    }
    function select(i){
      if(selected<0||selected===i){selected=selected===i?-1:i;draw()}
      else swap(selected,i);
    }
    function line(x,y,u,v,ink){
      ctx.strokeStyle=ink;ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(u,v);ctx.stroke();
    }
    function dimension(x,y,span,vertical,label,ink){
      ctx.save();ctx.translate(x,y);
      if(vertical)ctx.rotate(Math.PI/2);
      line(0,0,span,0,ink);
      for(const end of [0,1]){
        const a=end*span,b=a+(end?-5:5);
        line(a,-4,a,4,ink);
        if(span>16){line(a,0,b,-2.5,ink);line(a,0,b,2.5,ink)}
      }
      ctx.translate(span/2,0);
      if(vertical)ctx.rotate(Math.PI);
      const width=ctx.measureText(label).width+6;
      const dy=span>width+12?0:-10;
      ctx.fillStyle="#0b131b";ctx.fillRect(-width/2,dy-7,width,14);
      ctx.fillStyle=ink;ctx.fillText(label,0,dy);
      ctx.restore();
    }
    function draw(){
      if(panel.hidden||!raw||!size)return;
      gallery.layout(canvas);
      const delta=drag?.preview??shift,overlap=size-delta;
      input.max=2*size;
      if(document.activeElement!==input||drag)input.value=delta;
      $("assemblyMinus").disabled=delta===0;$("assemblyPlus").disabled=delta===2*size;
      $("assemblyOverlap").textContent=overlap<0?"Зазор "+(-overlap):"XOR "+overlap;
      const help=canvas.hidden?"Нажмите миниатюру. Слева пара верхнего ромба, справа — нижнего.":
        "Нажмите две цифры для обмена или тяните ромб по вертикали. Размеры в клетках.";
      hint.textContent=selected<0?help:
        "Выбрана часть "+order[selected]+". Нажмите другую цифру для обмена.";
      buttons.forEach((button,i)=>{
        button.textContent=order[i];button.style.setProperty("--piece",color(order[i]));
        button.setAttribute("aria-pressed",String(selected===i));
        button.setAttribute("aria-label",(i<2?"Верхний":"Нижний")+" ромб, "+(i%2?"низ":"верх")+", часть "+order[i]);
      });
      if(!drag)gallery.paint(plane,motion,size,shift,order);
      const W=canvas.clientWidth,H=canvas.clientHeight,d=devicePixelRatio;
      if(!W||!H)return;
      const a=Math.round(W*d),b=Math.round(H*d);
      if(canvas.width!==a)canvas.width=a;
      if(canvas.height!==b)canvas.height=b;
      ctx.setTransform(d,0,0,d,0,0);ctx.clearRect(0,0,W,H);
      ctx.font='12px "Zerk Teletype",monospace';ctx.textAlign="center";ctx.textBaseline="middle";
      const scale=Math.max(.001,Math.min((W-142)/size,(H-58)/(size+delta)));
      const r=size*scale/2,cx=W/2-10,cy=(H-24)/2,t=cy-r-delta*scale/2,bottom=2*cy-t;
      const left=cx-r,right=cx+r,first=t+r,last=bottom-r;
      geometry={scale,cy,left,right,t,bottom};
      const white="#dfebf2",guide="#4b6473",violet="#d2acff";
      XorPlayerScheme.regions(ctx,cx,first,r,last-first);
      // Downsample directly to the drawing. Dragging previews geometry only,
      // the full frame and all phases are recomposed once on release.
      if(raw.bits&&delta===shift&&raw.height===size+shift){
        const w=Math.max(1,Math.round(2*r*d)),h=Math.max(1,Math.round((bottom-t)*d));
        const image=ctx.createImageData(w,h),pixels=new Uint32Array(image.data.buffer);
        for(let j=0;j<h;j++){
          const row=Math.floor((j+.5)*raw.height/h)*size;
          for(let i=0;i<w;i++){
            const bit=raw.bits[row+Math.floor((i+.5)*size/w)];
            if(bit>=0)pixels[j*w+i]=bit?0xffd9f4f5:0xff25301e;
          }
        }
        ctx.putImageData(image,Math.round(left*d),Math.round(t*d));
      }
      for(const [mid,ink] of [[first,color(1)],[last,color(2)]]){
        ctx.beginPath();ctx.moveTo(cx,mid-r);ctx.lineTo(right,mid);ctx.lineTo(cx,mid+r);ctx.lineTo(left,mid);ctx.closePath();
        ctx.strokeStyle=ink;ctx.stroke();
        ctx.setLineDash([4,4]);line(left,mid,right,mid,white);ctx.setLineDash([]);
      }
      line(cx,t,left-47,t,guide);line(cx,bottom,left-47,bottom,guide);
      dimension(left-42,t,bottom-t,true,String(size+delta),white);
      line(left,last,left,bottom+24,guide);line(right,last,right,bottom+24,guide);
      dimension(left,bottom+19,right-left,false,String(size),white);
      for(const y of [first,last])line(right,y,right+45,y,guide);
      dimension(right+41,first,last-first,true,"Δ "+delta,white);
      const y0=Math.min(first+r,last-r),y1=Math.max(first+r,last-r);
      for(const y of [y0,y1])line(right+50,y,right+68,y,violet);
      dimension(right+63,y0,y1-y0,true,(overlap<0?"↕ ":"XOR ")+Math.abs(overlap),violet);
      handles=[];
      for(let slot=0;slot<4;slot++){
        const side=slot<2?-1:1,dir=slot%2?1:-1;
        const mid=slot<2?first:last,x=cx+side*(r+17),y=mid+dir*Math.max(16,r*.55);
        const n=order[slot],ink=color(n);
        handles.push({x,y});
        line(cx+side*r*.45,mid+dir*r*.55,x,y,ink);
        ctx.beginPath();ctx.arc(x,y,12,0,Math.PI*2);
        ctx.fillStyle=selected===slot?ink:"#0b131b";ctx.fill();
        ctx.strokeStyle=ink;ctx.stroke();ctx.fillStyle=selected===slot?"#0b131b":ink;
        ctx.fillText(n,x,y);
      }
    }
    function pointer(e){
      const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
      const slot=handles.findIndex(p=>Math.hypot(x-p.x,y-p.y)<16);
      return {x,y,slot};
    }
    canvas.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||!geometry)return;
      const {x,y,slot}=pointer(e),{scale,cy,left,right,t,bottom}=geometry;
      if(slot<0&&(x<left-5||x>right+48||y<t-8||y>bottom+8))return;
      drag={id:e.pointerId,slot,y,scale,sign:y<cy?-1:1};
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      const {y,slot}=pointer(e);
      canvas.style.cursor=slot>=0?"pointer":"ns-resize";
      if(drag?.id!==e.pointerId||drag.slot>=0)return;
      drag.preview=clamp(shift+Math.round(2*drag.sign*(y-drag.y)/drag.scale),0,2*size);
      draw();
    };
    canvas.onpointerup=e=>{
      if(drag?.id!==e.pointerId)return;
      const {slot,preview}=drag,target=pointer(e).slot;
      drag=null;
      if(slot>=0){
        if(target>=0&&target!==slot)swap(slot,target);
        else if(target===slot)select(slot);
      }else if(preview!==undefined)change(preview);
    };
    canvas.onlostpointercapture=canvas.onpointercancel=()=>{if(drag){drag=null;draw()}};
    buttons.forEach((button,i)=>button.onclick=()=>select(i));
    $("assemblyPairs").onclick=()=>change(shift,[1,2,3,4]);
    $("assemblyReset").onclick=()=>change(defaultShift(size),original);
    $("assemblyMinus").onclick=()=>change(shift-1);
    $("assemblyPlus").onclick=()=>change(shift+1);
    input.onchange=()=>{
      const value=input.valueAsNumber;
      input.value=Number.isFinite(value)?clamp(Math.round(value),0,2*size):shift;
      change(input.valueAsNumber);
    };
    input.onkeydown=e=>{e.stopPropagation();if(e.key==="Enter")input.blur()};
    $("assemblyClose").onclick=close;
    panel.onkeydown=e=>{if(e.key==="Escape"){e.stopPropagation();close()}};
    if(window.ResizeObserver)new ResizeObserver(draw).observe($("assemblyBody"));
    return {install,snapshot,copyTo:engine=>applyAssembly(engine,size,order.slice(),shift),
      get order(){return order},render(next,source,axes){raw=next;plane=source;motion=axes;draw()},
      clear(){drag=null;selected=-1;raw=plane=geometry=null;gallery.clear()}};
  }
  return {mount,compose};
})();
