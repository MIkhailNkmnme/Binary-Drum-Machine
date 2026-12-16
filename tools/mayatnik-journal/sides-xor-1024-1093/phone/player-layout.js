"use strict";
window.XorPlayerLayout=(()=>{
  const colors=["#85dcd5","#ffb35b","#ef8eca","#a99bff"];
  const moves={left:[-1,0],right:[1,0],up:[0,-1],down:[0,1]};
  const $=id=>document.getElementById(id);
  const clamp=(v,lo,hi)=>Math.min(hi,Math.max(lo,v));
  const minZoom=1/256,maxZoom=256,blockSide=256;

  // Source address of the upper left cell and the strides for the two screen axes.
  // Recompute from the original samples on every turn, including odd-sized phases.
  function raster(tile,pitch){
    const {dx,dy,width:w,height:h,step:s}=tile.grid;
    const origin=dy*pitch+dx,row=pitch*s,right=(w-1)*s,bottom=(h-1)*row;
    const [first,across,down]=[
      [origin,s,row],[origin+bottom,-row,s],
      [origin+bottom+right,-s,-row],[origin+right,row,-s]
    ][tile.turn];
    const width=tile.turn%2?h:w,height=tile.turn%2?w:h;
    return {first,across,down,width,height,x:tile.x-Math.floor(width/2),y:tile.y-Math.floor(height/2)};
  }

  // A zero is an occupied cell. Keep the bit separate from colour and transparency.
  // Only the visible rectangle is allocated, even for widely separated phases.
  function compose(tiles,frame,left,top,w,h,values,ink){
    const {raw,palette,inverted}=frame,flip=inverted?0xffffff:0;
    values.fill(-1);
    ink.fill(0);
    if(!raw.bits)return;
    for(const tile of tiles){
      const {first,across,down,width,height,x,y}=raster(tile,raw.width);
      const l=x-left,t=y-top,x0=Math.max(0,-l),x1=Math.min(width,w-l);
      const y0=Math.max(0,-t),y1=Math.min(height,h-t);
      if(x1<=x0||y1<=y0)continue;
      for(let j=y0;j<y1;j++){
        let source=first+j*down+x0*across,dest=(t+j)*w+l+x0;
        for(let i=x0;i<x1;i++,source+=across,dest++){
          const bit=raw.bits[source];
          if(bit<0)continue;
          if(values[dest]===-1){
            values[dest]=bit;
            const c=raw.pixels[source];
            ink[dest]=(palette.get(c)??c)^flip;
          }else{
            values[dest]^=bit;
            ink[dest]=(values[dest]?0xfff4f4f4:0xff141414)^flip;
          }
        }
      }
    }
  }

  // Each block is aligned with output pixels at every reduction level.
  // Visit only blocks containing phases, even if the view spans millions of cells.
  function reduce(tiles,f,left,top,width,height,sample,out,scratch){
    out.fill(0);
    const side=blockSide,span=side/sample,columns=Math.ceil(width/span);
    const blocks=new Set();
    for(const tile of tiles){
      const a=raster(tile,f.raw.width);
      const x=a.x-left,y=a.y-top;
      const endX=Math.min(columns,Math.ceil((x+a.width)/side));
      const endY=Math.min(Math.ceil(height/span),Math.ceil((y+a.height)/side));
      for(let j=Math.max(0,Math.floor(y/side));j<endY;j++){
        for(let i=Math.max(0,Math.floor(x/side));i<endX;i++)blocks.add(j*columns+i);
      }
    }
    const {bits,colors}=scratch;
    for(const block of blocks){
      const x=block%columns*span,y=Math.floor(block/columns)*span;
      const w=Math.min(span,width-x),h=Math.min(span,height-y),pitch=w*sample;
      compose(tiles,f,left+x*sample,top+y*sample,pitch,h*sample,bits,colors);
      // Resolve XOR per cell first. Empty cells contribute no colour or weight.
      for(let j=0;j<h;j++)for(let i=0;i<w;i++){
        let r=0,g=0,b=0,n=0;
        for(let row=0;row<sample;row++){
          let p=(j*sample+row)*pitch+i*sample;
          for(let col=0;col<sample;col++,p++){
            if(bits[p]<0)continue;
            const c=colors[p];
            r+=c&255;g+=c>>>8&255;b+=c>>>16&255;n++;
          }
        }
        if(n)out[(y+j)*width+x+i]=0xff000000|Math.round(r/n)|Math.round(g/n)<<8|Math.round(b/n)<<16;
      }
    }
  }

  function mount({frame,transport,onClose}){
    const dialog=$("layoutEditor"),canvas=$("layoutCanvas"),map=$("layoutMap");
    const phase=$("layoutPhase"),point=$("layoutPoint"),tip=$("layoutTip");
    const chooser=$("layoutChooser"),choices=$("layoutChoices");
    const buttons=Object.fromEntries([...dialog.querySelectorAll("[data-act]")].map(b=>[b.dataset.act,b]));
    for(const b of Object.values(buttons))b.title=b.getAttribute("aria-label");
    [...$("layoutLegend").children].forEach((item,i)=>item.style.color=colors[i]);
    const ctx=canvas.getContext("2d"),mini=map.getContext("2d");
    const cells=document.createElement("canvas"),cellCtx=cells.getContext("2d");
    let tiles=[],chosen=0,key,zoom=1,camera={x:0,y:0},view,overview,drag,hand=false;
    let image,ink,values,request=0,history=[];
    const scratch={bits:new Int8Array(blockSide**2),colors:new Uint32Array(blockSide**2)};
    const initialTip=tip.textContent;
    const selected=()=>tiles[chosen];
    const positions=()=>tiles.map(({x,y,turn})=>[x,y,turn]);
    function restore(list){
      if(!Array.isArray(list)||list.length!==tiles.length||!list.every(p=>Array.isArray(p)&&p.length===3&&
        p.every(Number.isSafeInteger)&&p[2]>=0&&p[2]<4))return;
      tiles.forEach((tile,i)=>{[tile.x,tile.y,tile.turn]=list[i]});
    }
    function save(){
      try{localStorage.setItem(key,JSON.stringify(positions()))}catch{
        tip.textContent="Память браузера недоступна. Сборка сохранится только до закрытия.";
        tip.hidden=false;
      }
    }
    function remember(previous){
      if(history.length>=64)history.shift();
      history.push({previous,chosen});
      save();
    }
    function center(){
      camera={x:selected().x,y:selected().y};
    }
    function select(index,focus=false){
      chosen=index;
      phase.textContent=phaseName(index);
      tip.hidden=true;
      if(focus)center();
      hand=false;
      schedule();
    }
    function size(surface){
      const w=Math.max(1,Math.round(surface.clientWidth*devicePixelRatio));
      const h=Math.max(1,Math.round(surface.clientHeight*devicePixelRatio));
      if(surface.width!==w)surface.width=w;
      if(surface.height!==h)surface.height=h;
      return [w,h];
    }
    function drawMap(){
      const [w,h]=size(map),d=devicePixelRatio;
      let l=Infinity,t=Infinity,r=-Infinity,b=-Infinity;
      for(const tile of tiles){
        l=Math.min(l,tile.x-tile.r);r=Math.max(r,tile.x+tile.r);
        t=Math.min(t,tile.y-tile.r);b=Math.max(b,tile.y+tile.r);
      }
      const scale=Math.max(1e-8,Math.min((w-10*d)/(r-l),(h-10*d)/(b-t)));
      const x=w/2-(l+r)/2*scale,y=h/2-(t+b)/2*scale;
      overview={x,y,scale};
      mini.clearRect(0,0,w,h);
      mini.save();
      mini.translate(x,y);
      mini.strokeStyle="#ffffff80";mini.lineWidth=d;
      mini.setLineDash([3*d,2*d]);
      mini.strokeRect(view.left*scale,view.top*scale,view.w*scale,view.h*scale);
      mini.setLineDash([]);
      // The selected outline is last so it stays legible on overlapping shapes.
      for(const tile of [...tiles.filter(tile=>tile!==selected()),selected()]){
        const active=tile===selected(),u=tile.x*scale,v=tile.y*scale,a=tile.r*scale;
        mini.beginPath();
        mini.moveTo(u,v-a);mini.lineTo(u+a,v);mini.lineTo(u,v+a);mini.lineTo(u-a,v);mini.closePath();
        mini.strokeStyle=colors[tile.turn];mini.lineWidth=(active?2:1)*d;
        if(active){
          mini.fillStyle=colors[tile.turn]+"40";mini.fill();
          mini.fillStyle="white";mini.fillRect(u-1.5*d,v-1.5*d,3*d,3*d);
        }
        mini.stroke();
      }
      mini.restore();
    }
    function render(){
      if(!dialog.open)return;
      const f=frame(),[width,height]=size(canvas);
      // Snap to screen pixels when enlarged, and to source cells when reduced.
      const origin=(c,length)=>zoom>1?Math.round((c+.5)*zoom-length/2)/zoom:
        Math.round(c)-Math.floor(length/2)/zoom-Math.floor(.5/zoom);
      const left=origin(camera.x,width),top=origin(camera.y,height);
      view={left,top,w:width/zoom,h:height/zoom};
      const x0=Math.floor(left),y0=Math.floor(top);
      const dx=(x0-left)*zoom,dy=(y0-top)*zoom;
      const w=zoom<1?width:Math.ceil((width-dx)/zoom);
      const h=zoom<1?height:Math.ceil((height-dy)/zoom);
      if(!image||image.width!==w||image.height!==h){
        cells.width=w;cells.height=h;
        image=cellCtx.createImageData(w,h);
        ink=new Uint32Array(image.data.buffer);values=new Int8Array(w*h);
      }
      if(zoom<1)reduce(tiles,f,left,top,w,h,1/zoom,ink,scratch);
      else compose(tiles,f,x0,y0,w,h,values,ink);
      if(zoom<=1)ctx.putImageData(image,0,0);
      else{
        cellCtx.putImageData(image,0,0);
        ctx.imageSmoothingEnabled=false;
        ctx.clearRect(0,0,width,height);
        ctx.drawImage(cells,dx,dy,w*zoom,h*zoom);
        if(zoom>=8){
          const {digitRows}=f.engine;
          const unit=zoom/8;
          for(let p=0;p<values.length;p++){
            const bit=values[p];
            if(bit<0)continue;
            const c=ink[p],glyph=digitRows[bit];
            const x=dx+p%w*zoom+Math.round(2.5*unit),y=dy+Math.floor(p/w)*zoom+Math.round(1.5*unit);
            ctx.fillStyle=299*(c&255)+587*(c>>>8&255)+114*(c>>>16&255)<128000?"white":"black";
            for(let j=0;j<5;j++)for(let i=0;i<3;i++)if(glyph[j]&(4>>i))ctx.fillRect(x+i*unit,y+j*unit,unit,unit);
          }
        }
      }
      const tile=selected();
      point.hidden=hand||f.playing;
      point.style.left=(tile.x-left+.5)*zoom/width*100+"%";
      point.style.top=(tile.y-top+.5)*zoom/height*100+"%";
      $("layoutPose").textContent=tile.x+", "+tile.y+" · "+tile.turn*90+"°";
      $("layoutPose").style.color=colors[tile.turn];
      $("layoutFrame").textContent="Кадр "+f.current;
      buttons.play.textContent=f.playing?"Ⅱ":"▶";
      buttons.play.title=f.playing?"Пауза":"Пуск";
      buttons.play.setAttribute("aria-label",buttons.play.title);
      buttons.minus.disabled=zoom<=minZoom;buttons.plus.disabled=zoom>=maxZoom;
      const level=Math.log2(zoom),ratio=zoom<1?"1/"+(1/zoom):String(zoom);
      buttons.center.textContent=level<0?"−"+(-level):level>0?"+"+level:"1×";
      buttons.center.title="Масштаб "+ratio+"×. Перейти к выбранной фазе";
      buttons.center.setAttribute("aria-label",buttons.center.title);
      $("layoutAverage").hidden=zoom>=1;
      buttons.undo.disabled=!history.length;
      if(buttons.pan.getAttribute("aria-pressed")!==String(hand)){
        buttons.pan.setAttribute("aria-pressed",String(hand));
        buttons.turn.disabled=hand;
        for(const name of Object.keys(moves)){
          const b=buttons[name];
          b.dataset.label??=b.title;
          b.title=hand?b.dataset.label.replace("на клетку","по полю обзора"):b.dataset.label;
          b.setAttribute("aria-label",b.title);
        }
      }
      drawMap();
    }
    function schedule(){
      if(!dialog.open||request)return;
      request=requestAnimationFrame(()=>{request=0;render()});
    }
    function hit(x,y,onMap){
      const {raw}=frame(),occupied=[],inside=[];
      for(let i=tiles.length-1;i>=0;i--){
        const tile=tiles[i];
        if(Math.abs(x-tile.x)+Math.abs(y-tile.y)<=tile.r)inside.push(i);
        if(onMap||!raw.bits)continue;
        const a=raster(tile,raw.width),u=Math.floor(x)-a.x,v=Math.floor(y)-a.y;
        if(u>=0&&u<a.width&&v>=0&&v<a.height&&raw.bits[a.first+u*a.across+v*a.down]>=0)occupied.push(i);
      }
      return occupied.length?occupied:inside;
    }
    function world(surface,event){
      const rect=surface.getBoundingClientRect();
      const u=(event.clientX-rect.left)*surface.width/rect.width;
      const v=(event.clientY-rect.top)*surface.height/rect.height;
      return surface===map?{x:(u-overview.x)/overview.scale,y:(v-overview.y)/overview.scale}:
        {x:view.left+u/zoom,y:view.top+v/zoom};
    }
    function changeZoom(direction,event){
      const next=clamp(zoom*2**direction,minZoom,maxZoom);
      if(next===zoom)return;
      if(event){
        const rect=canvas.getBoundingClientRect();
        const shift=1/zoom-1/next;
        camera.x+=((event.clientX-rect.left)/rect.width-.5)*canvas.width*shift;
        camera.y+=((event.clientY-rect.top)/rect.height-.5)*canvas.height*shift;
      }
      zoom=next;
      tip.hidden=true;
      schedule();
    }
    let wheelSum=0,lastWheel=-Infinity;
    canvas.addEventListener("wheel",e=>{
      if(e.ctrlKey||e.metaKey||!e.deltaY)return;
      e.preventDefault();
      if(drag)return;
      const first=e.timeStamp-lastWheel>180;
      if(first||Math.sign(wheelSum)!==Math.sign(e.deltaY))wheelSum=0;
      lastWheel=e.timeStamp;
      wheelSum+=e.deltaY;
      if(!first&&!e.deltaMode&&Math.abs(wheelSum)<40)return;
      changeZoom(-Math.sign(wheelSum),e);
      wheelSum=0;
    },{passive:false});
    canvas.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||drag||!view)return;
      e.preventDefault();
      canvas.focus({preventScroll:true});
      canvas.setPointerCapture(e.pointerId);
      const p=world(canvas,e),hits=hand?[]:hit(p.x,p.y,false);
      const active=hits.includes(chosen);
      if(hits.length&&!active)select(hits[0]);
      const target=hits.length?selected():camera;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,baseX:target.x,baseY:target.y,
        target,previous:positions(),hits,active,moved:false};
      tip.hidden=true;
    };
    function move(e){
      if(!drag||drag.id!==e.pointerId)return;
      const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
      if(!drag.moved&&Math.hypot(dx,dy)<(e.pointerType==="touch"?4:1))return;
      drag.moved=true;
      const direction=drag.target===camera?-1:1;
      const delta=pixels=>direction<0?-pixels/zoom:Math.round(pixels/zoom);
      drag.target.x=drag.baseX+delta(dx*canvas.width/canvas.clientWidth);
      drag.target.y=drag.baseY+delta(dy*canvas.height/canvas.clientHeight);
      schedule();
    }
    function endDrag(cancel){
      if(!drag)return;
      const {target,baseX,baseY,previous,hits,moved,active}=drag;
      drag=null;
      if(cancel){target.x=baseX;target.y=baseY}
      else if(target!==camera){
        if(target.x!==baseX||target.y!==baseY)remember(previous);
        else if(!moved&&active&&hits.length>1)select(hits[(hits.indexOf(chosen)+1)%hits.length]);
      }
      schedule();
    }
    canvas.onpointermove=move;
    canvas.onpointerup=e=>{if(e.pointerId===drag?.id){move(e);endDrag(false)}};
    canvas.onpointercancel=canvas.onlostpointercapture=e=>{if(e.pointerId===drag?.id)endDrag(true)};
    map.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||!overview||drag)return;
      const p=world(map,e),hits=hit(p.x,p.y,true);
      if(!hand&&hits.length)select(hits[(hits.indexOf(chosen)+1)%hits.length],true);
      else{camera={x:Math.round(p.x),y:Math.round(p.y)};schedule()}
    };
    // Keep the choices in the page, without a separate browser menu window.
    const phaseName=i=>i?"Фаза "+tiles[i].name:tiles[i].name;
    phase.onclick=()=>{
      endDrag(false);
      choices.replaceChildren(...tiles.map((tile,i)=>{
        const b=document.createElement("button");
        b.type="button";
        b.textContent=phaseName(i);
        b.title=b.textContent+" · "+tile.turn*90+"°";
        b.style.color=colors[tile.turn];
        b.setAttribute("aria-pressed",String(i===chosen));
        b.onclick=()=>{
          select(i,true);
          chooser.close();
          canvas.focus({preventScroll:true});
        };
        return b;
      }));
      chooser.showModal();
      choices.children[chosen].focus();
    };
    chooser.querySelector("header button").onclick=()=>chooser.close();
    chooser.onclick=e=>{
      if(e.target!==chooser)return;
      const r=chooser.getBoundingClientRect();
      if(e.clientX<r.left||e.clientX>r.right||e.clientY<r.top||e.clientY>r.bottom)chooser.close();
    };
    choices.onkeydown=e=>{
      const i=Array.prototype.indexOf.call(choices.children,e.target);
      if(i<0)return;
      const cols=getComputedStyle(choices).gridTemplateColumns.split(" ").length;
      const next={ArrowLeft:i-1,ArrowRight:i+1,ArrowUp:i-cols,ArrowDown:i+cols,Home:0,End:tiles.length-1}[e.key];
      if(next===undefined)return;
      e.preventDefault();
      choices.children[clamp(next,0,tiles.length-1)].focus();
    };
    function action(name){
      endDrag(false);
      tip.hidden=true;
      if(name==="close"){dialog.close();return}
      if(["back","play","next"].includes(name))transport(name);
      else if(name==="pan")hand=!hand;
      else if(name==="center")center();
      else if(hand&&moves[name]){
        const [dx,dy]=moves[name];
        camera.x+=dx*Math.max(1,Math.round(view.w/5));
        camera.y+=dy*Math.max(1,Math.round(view.h/5));
      }else if(hand&&name==="turn")return;
      else if(name==="plus"||name==="minus"){
        changeZoom(name==="plus"?1:-1);
      }else if(name==="undo"){
        const last=history.pop();
        if(last){restore(last.previous);select(last.chosen,true);save()}
      }else{
        const previous=positions(),tile=selected();
        if(name==="reset"){
          for(const t of tiles){t.x=t.startX;t.y=t.startY;t.turn=0}
          camera={x:0,y:0};
        }else if(name==="turn")tile.turn=(tile.turn+1)%4;
        else if(moves[name]){
          const [dx,dy]=moves[name];tile.x+=dx;tile.y+=dy;
        }else return;
        remember(previous);
      }
      schedule();
    }
    for(const [name,b] of Object.entries(buttons))b.onclick=()=>action(name);
    dialog.addEventListener("keydown",e=>{
      if(e.defaultPrevented||e.isComposing||e.altKey||e.target===phase)return;
      const command=e.metaKey||e.ctrlKey;
      const name=command?(e.code==="KeyZ"?"undo":null):
        ({ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down",KeyR:"turn",
          Equal:"plus",Minus:"minus",Space:e.target===canvas?"play":null})[e.code];
      if(!name)return;
      e.preventDefault();
      if(!e.repeat||Object.hasOwn(moves,name))action(name);
    });
    dialog.addEventListener("close",()=>{
      if(chooser.open)chooser.close();
      endDrag(false);
      cancelAnimationFrame(request);request=0;
      image=ink=values=view=overview=null;
      canvas.width=cells.width=1;
      onClose();
    });
    if(window.ResizeObserver){
      const observer=new ResizeObserver(schedule);
      observer.observe(canvas);observer.observe(map);
    }
    window.addEventListener("resize",schedule);
    return {
      get active(){return dialog.open},
      refresh:schedule,
      open(initial,id,scale){
        if(dialog.open)return;
        key="xor.phone.layout.1:"+id;
        tiles=initial.map(t=>({...t,turn:0,startX:t.x,startY:t.y}));
        try{restore(JSON.parse(localStorage.getItem(key)))}catch{}
        history=[];chosen=0;hand=false;
        center();zoom=clamp(scale,minZoom,maxZoom);
        phase.textContent=phaseName(0);
        tip.textContent=initialTip;tip.hidden=false;
        dialog.showModal();
        canvas.focus({preventScroll:true});
        render();
      }
    };
  }
  return {mount};
})();
