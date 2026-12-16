"use strict";
window.XorVerticalFilm=(()=>{
  const $=id=>document.getElementById(id);
  const clamp=(x,min,max)=>Math.max(min,Math.min(x,max));

  // The engine reuses its rasters. Index the distinct (colour, bit) pairs
  // before requesting another frame. Index zero is reserved for empty space.
  function snapshot(raw,palette,inverted,number){
    const {pixels,bits}=raw,flip=inverted?0xffffff:0;
    let cells=new Uint8Array(pixels.length);
    const table=[0],indices=new Map();
    if(bits)for(let i=0;i<bits.length;i++){
      const bit=bits[i];
      if(bit<0)continue;
      const src=pixels[i],rgb=((palette.get(src)??src)^flip)&0xffffff;
      // Bits 25 and 24 encode presence and value independently of RGB.
      const value=rgb|((2+bit)<<24);
      let index=indices.get(value);
      if(index===undefined){
        index=table.push(value)-1;
        indices.set(value,index);
        if(index===256)cells=new Uint16Array(cells);
        if(index===65536)cells=new Uint32Array(cells);
      }
      cells[i]=index;
    }
    // Keep the native coordinate system for XOR, but skip exterior rows
    // without any cells (including the margins of the four-pendulum field).
    let a=0,b=cells.length;
    while(a<b&&!cells[a])a++;
    while(b>a&&!cells[b-1])b--;
    const start=a===b?0:Math.floor(a/raw.width),end=a===b?raw.height:Math.ceil(b/raw.width);
    return {number,cells,start,end,colors:Uint32Array.from(table)};
  }

  // A transparent XOR result still participates in the next overlap.
  // For multiple pins keep the parity of all bits and the latest source RGB.
  function overlap(bottom,top,mode,pass){
    const match=(((bottom^top)>>>24)&1)===pass;
    if(!match&&mode!=="both")return 0;
    return ((match&&mode!=="fixed"?top:bottom)|0xff000000)>>>0;
  }

  function mount({read,leave}){
    const dialog=$("verticalFilm"),stage=$("verticalStage"),canvas=$("verticalScreen");
    const ctx=canvas.getContext("2d"),notice=$("verticalNotice"),list=$("verticalPins");
    const travel=$("verticalTravel"),rate=$("verticalRate"),number=$("verticalNumber"),color=$("verticalColor");
    const buttons=Object.fromEntries([...dialog.querySelectorAll("[data-v]")].map(b=>[b.dataset.v,b]));
    for(const b of Object.values(buttons))b.title=b.getAttribute("aria-label");
    let pins=[],moving,previous,next,tail,orbit,width,height,limit,advance,mode=color.value,pass=1,zoom=1;
    let pixels,image,base,display,columns,rows,scale;
    let loading=false,playing=false,token=0,raf=0,clock=0,credit=0,offset=0,drag;
    function message(text=""){
      notice.hidden=!text;notice.textContent=text;
    }
    function size(){
      if(!dialog.open)return;
      scale=Math.min(stage.clientWidth/width,stage.clientHeight*zoom/(height*2));
      canvas.style.imageRendering=width*scale*devicePixelRatio<canvas.width?"auto":"pixelated";
      canvas.style.width=width*scale+"px";
      canvas.style.height=height*2*scale+"px";
    }
    function prepare(){
      // Work in native coordinates for each bit comparison. Very large boards
      // use a bounded preview grid, but the row offset is always in source cells.
      const factor=Math.min(1,Math.sqrt(1800000/(width*height)));
      const w=canvas.width=Math.ceil(width*factor),h=Math.ceil(height*factor);
      canvas.height=h*2;
      columns=Uint32Array.from({length:w},(_,i)=>Math.floor((i+.5)*width/w));
      rows=Int32Array.from({length:2*h},(_,i)=>Math.floor((i+.5-h)*height/h+height/2));
      image=ctx.createImageData(w,2*h);
      pixels=new Uint32Array(image.data.buffer);
      base=new Uint32Array(w*h);
      display=new Uint32Array(w*h);
      size();
    }
    function rebuild(){
      const on=mode==="fixed"?"центр":"въезжающий",off=mode==="both"?"центр":"прозрачно";
      $("verticalRuleInfo").textContent=pass+" → "+on+"   ·   "+(1-pass)+" → "+off;
      const w=canvas.width,first=Math.floor(canvas.height/4);
      base.fill(0);display.fill(0);
      for(const {cells,colors} of pins){
        for(let y=0;y<canvas.height/2;y++){
          const start=rows[first+y]*width;
          for(let x=0,i=y*w;x<w;x++,i++){
            const top=colors[cells[start+columns[x]]];
            if(!top)continue;
            const bottom=base[i];
            display[i]=bottom?overlap(bottom,top,mode,pass):top|0xff000000;
            base[i]=top^(bottom&0x1000000);
          }
        }
      }
      draw();
    }
    function draw(){
      const w=canvas.width,first=Math.floor(canvas.height/4),end=first+canvas.height/2;
      if(moving){
        limit=Math.max(0,Math.max(...pins.map(p=>p.end))-moving.start);
        advance=Math.max(1,moving.end-next.start);
        travel.max=String(limit+advance);
        offset=clamp(offset,-advance,limit);
      }
      pixels.fill(0);
      pixels.set(display,first*w);
      if(moving){
        // Each seam belongs to exactly one frame, before display sampling.
        const following=offset+advance;
        const after=following+next.end;
        for(let y=0;y<canvas.height;y++){
          const source=rows[y];
          let tile=moving,row=source-offset;
          if(row<moving.start){
            if(!previous)continue;
            tile=previous;row+=previous.end-moving.start;
          }else if(row>=moving.end){
            if(source<after){tile=next;row=source-following}
            else if(tail){tile=tail;row=source-after+tail.start}
            else continue;
          }
          if(row<tile.start||row>=tile.end)continue;
          const {cells,colors}=tile;
          const start=row*width,inside=y>=first&&y<end;
          for(let x=0,k=y*w,j=(y-first)*w;x<w;x++,k++,j++){
            const top=colors[cells[start+columns[x]]];
            if(!top)continue;
            const bottom=inside?base[j]:0;
            pixels[k]=bottom?overlap(bottom,top,mode,pass):top|0xff000000;
          }
        }
      }
      ctx.putImageData(image,0,0);
      travel.value=String(limit-offset);
      const label=offset===0?"Центр":(offset>0?"↓ ":"↑ ")+Math.abs(offset);
      $("verticalOffset").textContent=label;
      travel.setAttribute("aria-valuetext",label);
    }
    function controls(){
      buttons.play.textContent=playing?"Ⅱ":"▶";
      buttons.play.title=playing?"Пауза":"Пуск";
      buttons.play.setAttribute("aria-label",buttons.play.title);
      buttons.play.setAttribute("aria-pressed",String(playing));
      buttons.pin.disabled=loading||!moving||pins.some(p=>p.number===moving.number);
      buttons.replace.disabled=loading||!moving;
      buttons.prev.disabled=loading||!moving||moving.number===0;
      buttons.next.disabled=loading||!moving;
      buttons.up.disabled=buttons.down.disabled=buttons.align.disabled=travel.disabled=loading||!moving;
      buttons.invert.textContent=pass?"1 ↔ 0":"0 ↔ 1";
      buttons.invert.setAttribute("aria-pressed",String(!pass));
      buttons.zoom.textContent=zoom+"×";
      buttons.zoom.setAttribute("aria-pressed",String(zoom===2));
    }
    function updatePins(){
      list.replaceChildren(...pins.map(pin=>{
        const b=document.createElement("button");
        b.textContent="◆ "+pin.number+(pins.length>1?" ×":"");
        b.disabled=pins.length===1;
        b.title=b.disabled?"Закреплённый кадр "+pin.number:"Снять фиксацию кадра "+pin.number;
        b.setAttribute("aria-label",b.title);
        b.onclick=()=>{
          if(pins.length===1)return;
          pins=pins.filter(p=>p!==pin);
          updatePins();
        };
        return b;
      }));
      list.scrollLeft=list.scrollWidth;
      controls();rebuild();
    }
    function nextFrame(n){
      // Frame zero is the empty initial state, not an extra blank strip.
      return n===orbit.last?Math.max(1,orbit.start):n+1;
    }
    function schedule(){
      if(!raf&&dialog.open&&playing&&!loading&&moving)raf=requestAnimationFrame(tick);
    }
    function play(active){
      playing=active;clock=credit=0;
      cancelAnimationFrame(raf);raf=0;
      // Retry a failed prefetch before the next transition.
      if(active&&!loading&&moving&&!tail){load(moving.number,offset,true);return}
      controls();schedule();
    }
    function tick(now){
      raf=0;
      if(!playing||loading||!moving||!dialog.open)return;
      if(clock)credit+=Math.min(100,now-clock)*Number(rate.value)/1000;
      clock=now;
      // At normal speed show every row, even when the device misses a refresh.
      const distance=Number(rate.value)<=60?Math.min(1,Math.floor(credit)):Math.floor(credit);
      if(distance){
        credit%=1;
        offset-=Math.min(distance,advance);
        if(offset<=-advance){
          // The next tile is already at the centre. Keep the outgoing top
          // edge visible and carry any extra rows from a fast refresh.
          offset+=advance;
          previous=moving;moving=next;next=tail;tail=null;
          number.value=String(moving.number);
          draw();
          load(moving.number,offset,true);
          return;
        }
        draw();
      }
      schedule();
    }
    async function load(n,position=height,continuing=false){
      const id=++token;
      const active=()=>dialog.open&&id===token;
      cancelAnimationFrame(raf);raf=0;clock=credit=0;
      loading=true;drag=null;
      number.value=String(n);
      controls();
      if(!continuing)message("Кадр "+n+"…");
      // The renderer borrows one engine. Snapshot each frame before reading
      // the next. Reuse already prepared neighbours when stepping by hand.
      async function get(at){
        const cached=[moving,next,tail,previous,...pins].find(tile=>tile?.number===at);
        if(cached)return cached;
        const result=await read(at,active);
        if(active())return snapshot(result.raw,result.palette,result.inverted,at);
      }
      try{
        const current=await get(n);
        if(!active())return;
        const following=await get(nextFrame(n));
        if(!active())return;
        const last=await get(nextFrame(following.number));
        if(!active())return;
        if(!continuing)previous=null;
        moving=current;next=following;tail=last;
        offset=position;
        message();draw();
      }catch(error){
        if(!active())return;
        playing=false;
        if(moving)number.value=String(moving.number);
        message(error.message||"Не удалось рассчитать кадр.");
      }finally{
        if(active()){loading=false;controls();schedule()}
      }
    }
    function setRow(value){
      if(loading||!moving)return;
      play(false);
      offset=clamp(Math.round(value),-advance,limit);
      draw();
    }
    function action(name){
      if(buttons[name].disabled)return;
      switch(name){
        case "close":dialog.close();break;
        case "play":play(!playing);break;
        case "zoom":zoom=zoom===1?2:1;size();controls();break;
        case "invert":pass^=1;controls();rebuild();break;
        case "align":setRow(0);break;
        case "up":setRow(offset-1);break;
        case "down":setRow(offset+1);break;
        case "prev":load(Math.max(0,moving.number-1));break;
        case "next":load(nextFrame(moving.number));break;
        case "pin":
        case "replace":{
          const pinned=moving;
          pins=name==="replace"?[pinned]:[...pins,pinned];
          moving=null;
          updatePins();
          load(nextFrame(pinned.number));
          break;
        }
      }
    }
    for(const [name,b] of Object.entries(buttons))b.onclick=()=>action(name);
    color.onchange=()=>{mode=color.value;rebuild()};
    rate.onchange=()=>{credit=clock=0};
    number.onfocus=()=>play(false);
    number.onchange=()=>{
      const n=number.valueAsNumber;
      if(Number.isSafeInteger(n)&&n>=0&&n<=orbit.last)load(n,0);
      else number.value=String(moving?.number??nextFrame(pins.at(-1).number));
    };
    number.onkeydown=e=>{if(e.key==="Enter")number.blur()};
    travel.oninput=()=>setRow(limit-Number(travel.value));
    stage.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||!moving||loading)return;
      stage.setPointerCapture(e.pointerId);
      drag={id:e.pointerId,y:e.clientY,offset,playing,moved:false};
      play(false);
    };
    stage.onpointermove=e=>{
      if(e.pointerId!==drag?.id)return;
      const distance=e.clientY-drag.y;
      if(!drag.moved&&Math.abs(distance)<3)return;
      drag.moved=true;
      offset=clamp(drag.offset+Math.round(distance/scale),-advance,limit);
      draw();
    };
    stage.onpointerup=e=>{
      if(e.pointerId!==drag?.id)return;
      if(!drag.moved)play(!drag.playing);
      drag=null;
    };
    stage.onpointercancel=stage.onlostpointercapture=e=>{
      if(e.pointerId!==drag?.id||e.target!==stage)return;
      offset=drag.offset;play(drag.playing);drag=null;draw();
    };
    dialog.addEventListener("keydown",e=>{
      if(e.defaultPrevented||e.isComposing||e.altKey||e.metaKey||e.ctrlKey||
        e.target.closest("input,select"))return;
      const name=({ArrowUp:"up",ArrowDown:"down",ArrowLeft:"prev",ArrowRight:"next",
        Space:e.target.closest("button")?null:"play",Home:"align"})[e.code];
      if(!name)return;
      e.preventDefault();
      if(!e.repeat||name==="up"||name==="down")action(name);
    });
    dialog.addEventListener("close",()=>{
      ++token;cancelAnimationFrame(raf);raf=0;
      playing=loading=false;
      pins=[];moving=previous=next=tail=drag=base=display=image=pixels=columns=rows=null;
      list.replaceChildren();
      canvas.width=canvas.height=1;
      leave();
    });
    if(window.ResizeObserver)new ResizeObserver(size).observe(stage);
    window.addEventListener("resize",size);
    return {
      get active(){return dialog.open},
      open(source,cycle){
        if(dialog.open)return;
        mode=color.value;orbit=cycle;number.max=String(orbit.last);
        width=source.raw.width;height=source.raw.height;
        pins=[snapshot(source.raw,source.palette,source.inverted,source.current)];
        advance=limit=height;
        travel.max=String(2*limit);
        offset=height;
        dialog.showModal();
        canvas.focus({preventScroll:true});
        prepare();updatePins();
        playing=true;
        load(nextFrame(source.current));
      }
    };
  }
  return {mount};
})();
