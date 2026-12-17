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
    if(tile.part!=null)pitch=w;
    const origin=dy*pitch+dx,row=pitch*s,right=(w-1)*s,bottom=(h-1)*row;
    const [first,across,down]=[
      [origin,s,row],[origin+bottom,-row,s],
      [origin+bottom+right,-s,-row],[origin+right,row,-s]
    ][tile.turn];
    const width=tile.turn%2?h:w,height=tile.turn%2?w:h;
    return {first,across,down,width,height,x:tile.x-Math.floor(width/2),y:tile.y-Math.floor(height/2)};
  }

  // In u=x+y, v=x-y the two diamonds are rectangles. Project onto the
  // sampled cell lattice before adding the half-cell clearance for contact.
  function snapShape(tile,raw){
    const {dx,dy,step,width,height}=tile.grid;
    if(tile.part!=null)raw={width,height};
    const r=(raw.width-1)/2,span=r/step;
    const boxes=(tile.part!=null?[(height-1)/2]:[r,raw.height-1-r]).map(row=>{
      let x=(r-dx)/step,y=(row-dy)/step,w=width,h=height;
      for(let i=0;i<tile.turn;i++)[x,y,w,h]=[h-1-y,x,h,w];
      x+=tile.x-Math.floor(w/2);y+=tile.y-Math.floor(h/2);
      return [x+y,x-y].map(c=>[Math.ceil(c-span)-.5,Math.floor(c+span)+.5]);
    });
    const edges=[],tips=[];
    for(const [i,box] of boxes.entries()){
      const other=boxes[1-i]??[[Infinity,Infinity],[Infinity,Infinity]];
      for(const k of [0,1])for(const c of box[k]){
        let [a,b]=box[1-k];
        // Omit the portion of this edge buried inside the other diamond.
        if(c>other[k][0]&&c<other[k][1]){
          const [lo,hi]=other[1-k];
          if(lo<=a)a=Math.max(a,hi);
          if(hi>=b)b=Math.min(b,lo);
        }
        if(b>a)edges.push({k,c,a,b});
      }
      for(const u of box[0])for(const v of box[1]){
        if(other[0][0]<u&&u<other[0][1]&&other[1][0]<v&&v<other[1][1])continue;
        // Use the nearest vertex cell for a point-to-point snap.
        const du=u===box[0][0]?1:-1,dv=v===box[1][0]?1:-1;
        let a=u+du/2,b=v+dv/2;
        if((a+b)%2){
          if(box[0][1]-box[0][0]>1)a+=du;
          else if(box[1][1]-box[1][0]>1)b+=dv;
          else continue;
        }
        tips.push([(a+b)/2,(a-b)/2]);
      }
    }
    const grid=raster(tile,raw.width);
    return {boxes,edges,tips,center:[tile.x,tile.y],bounds:[
      [grid.x-.5,grid.x+grid.width-.5],[grid.y-.5,grid.y+grid.height-.5]
    ]};
  }

  function snapTargets(tiles,moving,raw,camera){
    return {shape:snapShape(moving,raw),origin:[moving.x,moving.y],
      axes:[Math.round(camera.x),Math.round(camera.y)],
      others:tiles.filter(t=>t!==moving).map(t=>snapShape(t,raw))};
  }

  // Solve from the unmodified pointer displacement on every move. This lets
  // a phase slide along a guide and leave it without accumulating offsets.
  function snapPosition(targets,x,y,tolerance){
    const {shape,origin,axes,others}=targets;
    const delta=[x-origin[0],y-origin[1]],aligned=[null,null];
    let vertex=null,edge=null;
    function align(k,d,line,border=false){
      if(Math.abs(d)<=tolerance&&(!aligned[k]||Math.abs(d)<Math.abs(aligned[k].d)))
        aligned[k]={d,line,border};
    }
    for(const k of [0,1])align(k,axes[k]-origin[k]-delta[k],axes[k]);
    for(const other of others){
      for(const k of [0,1]){
        const c=other.center[k];
        align(k,c-origin[k]-delta[k],c);
        for(const from of shape.bounds[k])for(const to of other.bounds[k])
          align(k,to-from-delta[k],to,true);
      }
      for(const [px,py] of shape.tips)for(const [qx,qy] of other.tips){
        const dx=qx-px-delta[0],dy=qy-py-delta[1],dist=dx*dx+dy*dy;
        if(dist<=tolerance*tolerance&&(!vertex||dist<vertex.dist))vertex={dx,dy,dist,qx,qy};
      }
      for(const a of shape.edges)for(const b of other.edges){
        if(a.k!==b.k)continue;
        const sign=a.k?-1:1,d=b.c-a.c-delta[0]-sign*delta[1];
        if(Math.abs(d)>Math.SQRT2*tolerance)continue;
        // The normal displacement can be odd. Split it between the two
        // integer axes and measure the actual shared segment after rounding.
        const dx=Math.round(d/2),dy=sign*(d-dx),dist=dx*dx+dy*dy;
        const shift=delta[0]+dx-sign*(delta[1]+dy);
        const start=Math.max(a.a+shift,b.a),end=Math.min(a.b+shift,b.b);
        if(end<=start||dist>tolerance*tolerance)continue;
        if(!edge||dist<edge.dist||dist===edge.dist&&end-start>edge.end-edge.start)
          edge={dx,dy,dist,start,end,c:b.c,sign};
      }
    }
    const guides={lines:[],point:null,segment:null};
    const shift=vertex?[vertex.dx,vertex.dy]:edge?[edge.dx,edge.dy]:aligned.map(a=>a?.d??0);
    for(const [k,a] of aligned.entries()){
      if(a&&a.d===shift[k])guides.lines.push({k,line:a.line,border:a.border});
    }
    if(vertex)guides.point=[vertex.qx,vertex.qy];
    if(edge&&shift[0]===edge.dx&&shift[1]===edge.dy){
      const at=t=>[(edge.c+t)/2,edge.sign*(edge.c-t)/2];
      guides.segment=[at(edge.start),at(edge.end)];
    }
    return {x:x+shift[0],y:y+shift[1],guides};
  }

  // A zero is an occupied cell. Keep the bit separate from colour and transparency.
  // Only the visible rectangle is allocated, even for widely separated phases.
  function compose(tiles,frame,left,top,w,h,values,ink){
    const {raw,palette,inverted}=frame,flip=inverted?0xffffff:0;
    values.fill(-1);
    ink.fill(0);
    if(!raw.bits)return;
    for(const tile of tiles){
      const part=frame.sheets?.[tile.part],plane=part?.bits??raw.bits;
      const {first,across,down,width,height,x,y}=raster(tile,raw.width);
      const l=x-left,t=y-top,x0=Math.max(0,-l),x1=Math.min(width,w-l);
      const y0=Math.max(0,-t),y1=Math.min(height,h-t);
      if(x1<=x0||y1<=y0)continue;
      for(let j=y0;j<y1;j++){
        let source=first+j*down+x0*across,dest=(t+j)*w+l+x0;
        for(let i=x0;i<x1;i++,source+=across,dest++){
          const bit=plane[source];
          if(bit<0)continue;
          if(values[dest]===-1){
            values[dest]=bit;
            const original=part?(part.top+Math.floor(source/part.width))*raw.width+part.left+source%part.width:source;
            const c=raw.pixels[original];
            ink[dest]=(palette.get(c)??c)^flip;
          }else{
            values[dest]^=bit^Number(!!part&&frame.model==="sidesAll");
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

  function drawGuides(ctx,guides,scale,ox,oy,small=false){
    if(!guides)return;
    const d=devicePixelRatio,{width,height}=ctx.canvas;
    const project=([x,y])=>[ox+x*scale,oy+y*scale];
    ctx.save();
    ctx.lineCap="round";
    function stroke(color,width){
      ctx.strokeStyle="#04121be6";ctx.lineWidth=(width+2)*d;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=width*d;ctx.stroke();
    }
    for(const {k,line,border} of guides.lines){
      const p=(k?oy:ox)+line*scale;
      ctx.beginPath();
      if(k){ctx.moveTo(0,p);ctx.lineTo(width,p)}
      else{ctx.moveTo(p,0);ctx.lineTo(p,height)}
      ctx.setLineDash((small?[3,3]:[8,5]).map(n=>n*d));
      stroke(border?"#ffcf54":"#64f8ff",1);
    }
    ctx.setLineDash([]);
    if(guides.segment){
      const [a,b]=guides.segment.map(project);
      ctx.beginPath();ctx.moveTo(...a);ctx.lineTo(...b);stroke("#ffcf54",small?2:2.5);
    }
    if(guides.point){
      const p=project(guides.point);
      ctx.beginPath();ctx.arc(...p,(small?3:7)*d,0,Math.PI*2);stroke("#ff8bcc",2);
      ctx.beginPath();ctx.arc(...p,1.5*d,0,Math.PI*2);ctx.fillStyle="white";ctx.fill();
    }
    ctx.restore();
  }

  function mount({frame:readFrame,transport,freeze,onClose,onViewChange,assemblyParts,phaseGrid}){
    let partsMode=false,phaseTiles,partTiles,partsKey,phaseKey,initialScale,initialPhases;
    let cache={},revision=0;
    const partsButton=$("layoutParts"),phasesButton=$("layoutPhases");
    function bounds(list,f){
      const boxes=list.map(t=>raster(t,f.raw.width));
      const x=Math.min(...boxes.map(b=>b.x)),y=Math.min(...boxes.map(b=>b.y));
      return {x,y,width:Math.max(...boxes.map(b=>b.x+b.width))-x,
        height:Math.max(...boxes.map(b=>b.y+b.height))-y};
    }
    function frame(){
      const f=readFrame();
      if(cache.raw!==f.raw)cache={raw:f.raw};
      return buildFrame(f,cache);
    }
    // Neighboring frames borrow the engine but never the displayed frame's buffers.
    function buildFrame(f,buffers){
      const pieces=()=>buffers.sheets??=assemblyParts(f.raw,f.current);
      if(partsMode)return {...f,sheets:pieces()};
      if(!partTiles||!partTiles.some(t=>t.x!==t.startX||t.y!==t.startY||t.turn))return f;
      if(!buffers.composite){
        // Re-sample the edited assembly before extracting each phase. Keep
        // the source colours here. The chosen palette is applied at display.
        const {x:left,y:top,width,height}=bounds(partTiles,f);
        if(width*height>Math.max(16777216,f.raw.width*f.raw.height*1.5)){
          tip.textContent="Части слишком далеко друг от друга. Сблизьте их для пересчёта фаз.";
          tip.hidden=false;return f;
        }
        const bits=new Int8Array(width*height),pixels=new Uint32Array(width*height);
        compose(partTiles,{...f,sheets:pieces(),palette:new Map(),inverted:false},left,top,width,height,bits,pixels);
        buffers.composite={width,height,bits,pixels};
        if(buffers===cache)for(const t of phaseTiles)t.grid=phaseGrid(buffers.composite,t.pathSteps);
      }
      return {...f,raw:buffers.composite};
    }
    const dialog=$("layoutEditor"),canvas=$("layoutCanvas"),map=$("layoutMap");
    const phase=$("layoutPhase"),point=$("layoutPoint"),tip=$("layoutTip");
    const chooser=$("layoutChooser"),choices=$("layoutChoices");
    const motion=window.XorLayoutMotion,panel=$("routePanel");
    let draft,preview,running=false,lastTime=0;
    const buttons=Object.fromEntries([...dialog.querySelectorAll("[data-act]")].map(b=>[b.dataset.act,b]));
    for(const b of Object.values(buttons))b.title=b.getAttribute("aria-label");
    [...$("layoutLegend").children].forEach((item,i)=>item.style.color=colors[i]);
    const ctx=canvas.getContext("2d"),mini=map.getContext("2d");
    const cells=document.createElement("canvas"),cellCtx=cells.getContext("2d");
    let tiles=[],chosen=0,key,zoom=1,camera={x:0,y:0},view,overview,drag,hand=false;
    let image,ink,values,request=0,history=[];
    let magnet=true,guides=null,guideTimer;
    const magnetKey="xor.phone.layout.magnet";
    try{magnet=localStorage.getItem(magnetKey)!=="0"}catch{}
    function clearGuides(){
      clearTimeout(guideTimer);
      guides=null;
    }
    function fadeGuides(){
      if(guides)guideTimer=setTimeout(()=>{guides=null;schedule()},700);
    }
    const scratch={bits:new Int8Array(blockSide**2),colors:new Uint32Array(blockSide**2)};
    const initialTip=tip.textContent;
    const selected=()=>tiles[chosen];
    const positions=()=>tiles.map(({x,y,turn,route})=>route?[x,y,turn,{...route}]:[x,y,turn]);
    function restore(list){
      if(!Array.isArray(list)||list.length!==tiles.length||!list.every(p=>Array.isArray(p)&&(p.length===3||p.length===4)&&
        p.slice(0,3).every(Number.isSafeInteger)&&p[2]>=0&&p[2]<4))return;
      tiles.forEach((tile,i)=>{
        [tile.x,tile.y,tile.turn]=list[i];
        tile.route=tile.path=null;
      });
      tiles.forEach((tile,i)=>{
        const r=list[i][3];
        if(motion.valid(tiles,i,r))install(tile,{...r},plan(tile,r));
      });
    }
    function save(){
      const list=positions();
      savedHere.set(key,list);
      try{localStorage.setItem(key,JSON.stringify(list))}catch{
        tip.textContent="Память браузера недоступна. Сборка сохранится до перезагрузки страницы.";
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
      closeRoutes();
      clearGuides();
      chosen=index;
      phase.textContent=phaseName(index);
      tip.hidden=true;
      if(focus)center();
      hand=false;
      schedule();
    }
    function plan(tile,r){
      const raw=frame().raw;
      return motion.plan(r,i=>snapShape({...(i===null?tile:tiles[i]),x:0,y:0},raw).boxes);
    }
    function install(tile,r,path){
      tile.path=path;
      tile.route=path?r:null;
    }
    function rebase(tile,r){
      const ref=tiles[r.anchor];
      r.x=tile.x-(ref?.x??0);r.y=tile.y-(ref?.y??0);r.travel=0;
    }
    function updatePaths(moved){
      for(const t of tiles){
        if(!t.route||t!==moved&&tiles[t.route.anchor]!==moved)continue;
        if(t===moved)rebase(t,t.route);
        install(t,t.route,plan(t,t.route));
      }
    }
    function pauseRoutes(){
      if(!running)return;
      running=false;
      save();
      schedule();
    }
    function runRoutes(){
      if(!tiles.some(t=>t.route)){openRoutes();return}
      freeze();
      closeRoutes();
      clearGuides();
      tip.hidden=true;
      running=true;
      lastTime=performance.now();
      motion.advance(tiles,0);
      schedule();
    }
    function closeRoutes(){
      panel.hidden=true;
      buttons.route.setAttribute("aria-expanded","false");
      draft=preview=null;
      schedule();
    }
    function openRoutes(){
      pauseRoutes();freeze();clearGuides();
      tip.hidden=true;
      const t=selected();
      draft=t.route?{...t.route}:{mode:"axis",direction:0,bounce:true,reverse:false,
        length:Math.max(1,Math.round(t.r/2)),speed:30,anchor:null};
      $("routeTitle").textContent="Ход · "+phaseName(chosen);
      $("routeLength").value=draft.length;
      $("routeSpeed").value=draft.speed;
      $("routeRemove").disabled=!t.route;
      panel.hidden=false;
      buttons.route.setAttribute("aria-expanded","true");
      updatePreview();
    }
    function updatePreview(){
      if(!draft)return;
      const axis=draft.mode==="axis";
      const ref=tiles.findIndex((t,i)=>motion.canFollow(tiles,chosen,i));
      if(axis){draft.anchor=null;draft.reverse=false}
      else if(draft.anchor===null)draft.anchor=ref;
      $("routeAxis").hidden=!axis;
      $("routeBorder").hidden=axis;
      for(const b of panel.querySelectorAll("[data-mode]")){
        b.disabled=b.dataset.mode!=="axis"&&ref<0;
        b.setAttribute("aria-pressed",String(b.dataset.mode===draft.mode));
      }
      for(const b of panel.querySelectorAll("[data-dir]"))
        b.setAttribute("aria-pressed",String(+b.dataset.dir===draft.direction));
      $("routeTarget").textContent=axis?"":phaseName(draft.anchor)+" ▦";
      $("routeReverse").textContent=draft.reverse?"↺ Против":"↻ По часовой";
      $("routeReverse").setAttribute("aria-pressed",String(draft.reverse));
      $("routeBounce").setAttribute("aria-pressed",String(draft.bounce));
      $("routeCycle").setAttribute("aria-pressed",String(!draft.bounce));
      draft.speed=+$("routeSpeed").value;
      if(axis)draft.length=+$("routeLength").value;
      else if(!$("routeLength").checkValidity()||!draft.length)draft.length=64;
      rebase(selected(),draft);
      const valid=motion.valid(tiles,chosen,draft);
      preview=valid?plan(selected(),draft):null;
      $("routeStart").disabled=$("routeApply").disabled=!preview;
      $("routeInfo").textContent=!valid?"Целая длина 1–65536, скорость 1–8192.":!preview?
        "Грань слишком короткая. Выберите другую фазу.":(axis?"От текущего положения":
        draft.bounce?"По ближайшей грани":"По всему контуру")+" · "+
        (draft.bounce?2*(preview.size-1):preview.size)+" шагов за цикл";
      schedule();
    }
    function drawPath(context,scale,ox,oy,small){
      if(!preview)return;
      const d=devicePixelRatio,ref=tiles[draft.anchor];
      const point=(x,y)=>[ox+(x+(ref?.x??0))*scale,oy+(y+(ref?.y??0))*scale];
      context.save();
      context.beginPath();
      for(const [i,l] of preview.legs.entries()){
        if(!i)context.moveTo(...point(l.x,l.y));
        else context.lineTo(...point(l.x,l.y));
        context.lineTo(...point(l.x+l.dx*(l.length-1),l.y+l.dy*(l.length-1)));
      }
      if(preview.legs.length>1)context.closePath();
      context.strokeStyle="#07131c";context.lineWidth=3*d;context.stroke();
      context.setLineDash(small?[3*d,2*d]:[7*d,4*d]);
      context.strokeStyle="#9dfff0";context.lineWidth=1.5*d;context.stroke();
      context.beginPath();context.arc(...point(...motion.position(draft,preview)),(small?3:5)*d,0,Math.PI*2);
      context.fillStyle="#ffcf54";context.fill();context.restore();
    }
    function assignRoute(start){
      if(!preview)return;
      const previous=positions();
      install(selected(),draft,preview);
      motion.advance(tiles,0);
      remember(previous);
      closeRoutes();
      if(start)runRoutes();
    }
    for(const b of panel.querySelectorAll("[data-mode]"))
      b.onclick=()=>{draft.mode=b.dataset.mode;updatePreview()};
    for(const b of panel.querySelectorAll("[data-dir]"))
      b.onclick=()=>{draft.direction=+b.dataset.dir;updatePreview()};
    $("routeCycle").onclick=()=>{draft.bounce=false;updatePreview()};
    $("routeBounce").onclick=()=>{draft.bounce=true;updatePreview()};
    $("routeReverse").onclick=()=>{draft.reverse=!draft.reverse;updatePreview()};
    $("routeLength").oninput=$("routeSpeed").oninput=updatePreview;
    $("routeTarget").onclick=()=>pickPhase(true);
    $("routeClose").onclick=closeRoutes;
    $("routeStart").onclick=()=>assignRoute(true);
    $("routeApply").onclick=()=>assignRoute(false);
    $("routeRemove").onclick=()=>{
      const previous=positions();
      install(selected(),null,null);remember(previous);closeRoutes();
    };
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
        const editing=tile===selected()&&preview;
        const route=editing?draft:tile.route,path=editing?preview:tile.path;
        if(!path)continue;
        const ref=tiles[route.anchor];
        for(const leg of path.legs){
          const x=leg.x+(ref?.x??0),y=leg.y+(ref?.y??0);
          const x2=x+leg.dx*(leg.length-1),y2=y+leg.dy*(leg.length-1);
          l=Math.min(l,Math.min(x,x2)-tile.r);r=Math.max(r,Math.max(x,x2)+tile.r);
          t=Math.min(t,Math.min(y,y2)-tile.r);b=Math.max(b,Math.max(y,y2)+tile.r);
        }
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
        if(tile.part==null||tile.triangle==null&&tile.grid.width===tile.grid.height){
          mini.moveTo(u,v-a);mini.lineTo(u+a,v);mini.lineTo(u,v+a);mini.lineTo(u-a,v);
        }else{
          const w=scale*tile.grid.width/2,h=scale*tile.grid.height/2;
          const corners=tile.triangle==null?[[-1,-1],[1,-1],[1,1],[-1,1]]:[[-1,-1],[1,-1],[0,1]];
          mini.save();mini.translate(u,v);mini.rotate(tile.turn*Math.PI/2);
          for(let [x,y] of corners){
            for(let i=0;i<tile.triangle;i++)[x,y]=[-y,x];
            mini.lineTo(x*w,y*h);
          }
          mini.restore();
        }
        mini.closePath();
        mini.strokeStyle=colors[tile.turn];mini.lineWidth=(active?2:1)*d;
        if(active){
          mini.fillStyle=colors[tile.turn]+"40";mini.fill();
          mini.fillStyle="white";mini.fillRect(u-1.5*d,v-1.5*d,3*d,3*d);
        }
        mini.stroke();
      }
      mini.restore();
      drawPath(mini,scale,x,y,true);
      drawGuides(mini,guides,scale,x,y,true);
    }
    // Both surfaces sample the original cells. Never re-use a screenshot of the editor.
    function paintTiles(surface,ctx,camera,zoom){
      const f=frame(),[width,height]=size(surface);
      // Snap to screen pixels when enlarged, and to source cells when reduced.
      const origin=(c,length)=>zoom>1?Math.round((c+.5)*zoom-length/2)/zoom:
        Math.round(c)-Math.floor(length/2)/zoom-Math.floor(.5/zoom);
      const left=origin(camera.x,width),top=origin(camera.y,height);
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
      return {left,top,width,height};
    }
    function render(){
      if(!dialog.open)return;
      if(running){
        const now=performance.now(),elapsed=now-lastTime;
        if(elapsed<1000/30){schedule();return}
        lastTime=now;
        motion.advance(tiles,Math.min(elapsed,250)/1000);
        schedule();
      }
      const {left,top,width,height}=paintTiles(canvas,ctx,camera,zoom);
      view={left,top,w:width/zoom,h:height/zoom};
      const f=readFrame();
      drawPath(ctx,zoom,(.5-left)*zoom,(.5-top)*zoom,false);
      drawGuides(ctx,guides,zoom,(.5-left)*zoom,(.5-top)*zoom);
      const tile=selected();
      buttons.route.classList.toggle("assigned",!!tile.route);
      buttons.run.setAttribute("aria-pressed",String(running));
      buttons.run.textContent=running?"Ⅱ":"▷";
      buttons.run.title=running?"Остановить движение фаз":"Запустить движение фаз на неподвижном кадре";
      buttons.run.setAttribute("aria-label",buttons.run.title);
      buttons.snap.setAttribute("aria-pressed",String(magnet));
      const note=$("layoutSnap");
      const kind=guides?.point?"Вершины":guides?.segment||guides?.lines.some(a=>a.border)?"Граница":
        guides?.lines.length===2?"Оси X и Y":guides?.lines.length?(guides.lines[0].k?"Горизонталь":"Вертикаль"):"";
      note.hidden=!kind;
      if(note.textContent!==kind)note.textContent=kind;
      note.style.color=guides?.point?"#ff8bcc":kind==="Граница"?"#ffcf54":"#64f8ff";
      point.hidden=hand||f.playing||running;
      point.style.left=(tile.x-left+.5)*zoom/width*100+"%";
      point.style.top=(tile.y-top+.5)*zoom/height*100+"%";
      $("layoutPose").textContent=tile.x+", "+tile.y+" · "+tile.turn*90+"°";
      $("layoutPose").style.color=colors[tile.turn];
      $("layoutFrame").textContent=f.model==="sidesPair"&&f.current?"Кадры "+(f.current-1)+" | "+f.current:"Кадр "+f.current;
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
      const {raw,sheets}=frame(),occupied=[],inside=[];
      for(let i=tiles.length-1;i>=0;i--){
        const tile=tiles[i];
        if(Math.abs(x-tile.x)+Math.abs(y-tile.y)<=tile.r)inside.push(i);
        if(onMap||!raw.bits)continue;
        const a=raster(tile,raw.width),u=Math.floor(x)-a.x,v=Math.floor(y)-a.y;
        if(u>=0&&u<a.width&&v>=0&&v<a.height&&(sheets?.[tile.part]?.bits??raw.bits)[a.first+u*a.across+v*a.down]>=0)occupied.push(i);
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
      clearGuides();
      e.preventDefault();
      canvas.focus({preventScroll:true});
      canvas.setPointerCapture(e.pointerId);
      const p=world(canvas,e),hits=hand?[]:hit(p.x,p.y,false);
      if(hits.length){pauseRoutes();closeRoutes()}
      const active=hits.includes(chosen);
      if(hits.length&&!active)select(hits[0]);
      const target=hits.length?selected():camera;
      drag={id:e.pointerId,x:e.clientX,y:e.clientY,baseX:target.x,baseY:target.y,
        target,previous:positions(),hits,active,moved:false};
      if(magnet&&target!==camera)drag.targets=snapTargets(tiles,target,frame().raw,camera);
      tip.hidden=true;
      schedule();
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
      guides=null;
      if(drag.targets&&!e.altKey){
        const pixels=e.pointerType==="touch"?12:8;
        const tolerance=Math.min(pixels*devicePixelRatio/zoom,Math.max(1,drag.target.r/5));
        const result=snapPosition(drag.targets,drag.target.x,drag.target.y,tolerance);
        drag.target.x=result.x;drag.target.y=result.y;guides=result.guides;
      }
      schedule();
    }
    function endDrag(cancel){
      if(!drag)return;
      const {target,baseX,baseY,previous,hits,moved,active}=drag;
      drag=null;
      if(cancel){target.x=baseX;target.y=baseY;clearGuides()}
      else if(target!==camera){
        if(target.x!==baseX||target.y!==baseY){updatePaths(target);remember(previous)}
        else if(!moved&&active&&hits.length>1)select(hits[(hits.indexOf(chosen)+1)%hits.length]);
        fadeGuides();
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
    const phaseName=i=>i&&!partsMode?"Фаза "+tiles[i].name:tiles[i].name;
    phase.onclick=()=>pickPhase(false);
    function pickPhase(reference){
      endDrag(false);
      const current=reference?draft.anchor:chosen;
      $("layoutChoiceTitle").textContent=partsMode?(reference?"По границе какой части?":"Выбор части"):reference?"По границе какой фазы?":"Выбор фазы";
      choices.replaceChildren(...tiles.map((tile,i)=>{
        const b=document.createElement("button");
        b.type="button";
        b.textContent=phaseName(i);
        b.title=b.textContent+" · "+tile.turn*90+"°";
        b.style.color=colors[tile.turn];
        b.disabled=reference&&!motion.canFollow(tiles,chosen,i);
        b.setAttribute("aria-pressed",String(i===current));
        b.onclick=()=>{
          chooser.close();
          if(reference){draft.anchor=i;updatePreview();return}
          select(i,true);
          canvas.focus({preventScroll:true});
        };
        return b;
      }));
      chooser.showModal();
      choices.children[current].focus();
    }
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
      let j=clamp(next,0,tiles.length-1);
      while(choices.children[j]?.disabled)j+=next>i?1:-1;
      choices.children[j]?.focus();
    };
    function action(name){
      endDrag(false);
      clearGuides();
      tip.hidden=true;
      if(name==="close"){dialog.close();return}
      if(name==="run"){
        if(running)pauseRoutes();
        else if(draft)assignRoute(true);
        else runRoutes();
        return;
      }
      if(name==="route"){if(panel.hidden)openRoutes();else closeRoutes();return}
      if(!["pan","center","plus","minus","snap"].includes(name)&&!(hand&&moves[name])){
        pauseRoutes();closeRoutes();
      }
      if(["back","play","next"].includes(name))transport(name);
      else if(name==="snap"){
        magnet=!magnet;
        try{localStorage.setItem(magnetKey,magnet?"1":"0")}catch{}
      }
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
          for(const t of tiles){t.x=t.startX;t.y=t.startY;t.turn=0;install(t,null,null)}
          camera={x:0,y:0};
        }else if(name==="turn")tile.turn=(tile.turn+1)%4;
        else if(moves[name]){
          const [dx,dy]=moves[name];tile.x+=dx;tile.y+=dy;
        }else return;
        if(name!=="reset")updatePaths(tile);
        remember(previous);
        if(magnet&&name!=="reset"){
          const targets=snapTargets(tiles,tile,frame().raw,camera);
          guides=snapPosition(targets,tile.x,tile.y,0).guides;
          fadeGuides();
        }
      }
      schedule();
    }
    for(const [name,b] of Object.entries(buttons))b.onclick=()=>action(name);
    dialog.addEventListener("keydown",e=>{
      if(e.key==="Escape"&&!panel.hidden){e.preventDefault();closeRoutes();return}
      if(panel.contains(e.target))return;
      if(e.defaultPrevented||e.isComposing||e.altKey||e.target===phase)return;
      const command=e.metaKey||e.ctrlKey;
      const name=command?(e.code==="KeyZ"?"undo":null):
        ({ArrowLeft:"left",ArrowRight:"right",ArrowUp:"up",ArrowDown:"down",KeyR:"turn",
          Equal:"plus",Minus:"minus",Space:e.target===canvas?"play":null})[e.code];
      if(!name)return;
      e.preventDefault();
      if(!e.repeat||Object.hasOwn(moves,name))action(name);
    });
    const output=$("layoutOutput"),toggle=$("layoutToggle");
    let contextKey,selectionKey,applied=false,available=false,pan;
    let previewCenter,previewZoom;
    // The same positions remain usable when browser storage is disabled.
    const savedHere=new Map();
    function rememberLayer(){
      const choice={parts:partsMode,enabled:applied};
      savedHere.set(selectionKey,choice);
      try{localStorage.setItem(selectionKey,JSON.stringify(choice))}catch{}
    }
    function readLayer(key){
      if(savedHere.has(key))return savedHere.get(key);
      try{
        const choice=JSON.parse(localStorage.getItem(key));
        if(typeof choice?.parts==="boolean"&&typeof choice.enabled==="boolean")return choice;
      }catch{}
      return null;
    }
    function resetView(){
      previewCenter=previewZoom=null;
    }
    function drawOutput(){
      if(!applied||dialog.open||output.hidden||!tiles.length)return;
      const [w,h]=size(output);
      const f=frame();
      const {x,y,width,height}=bounds(tiles,f);
      previewCenter??={x:x+Math.floor(width/2),y:y+Math.floor(height/2)};
      const fit=Math.min(w/Math.max(1,width),h/Math.max(1,height));
      previewZoom??=clamp(2**Math.floor(Math.log2(fit)),minZoom,8);
      paintTiles(output,output.getContext("2d"),previewCenter,previewZoom);
      return {zoom:previewZoom,height};
    }
    function drawThumbnail(canvas,raw,current){
      const source=readFrame();
      const f=raw===source.raw&&current===source.current?frame():buildFrame({...source,raw,current},{});
      // The first phase tile is the main field. Its grid and rotation still
      // apply, but surrounding phases must not affect the crop or the pixels.
      const main=partsMode?partTiles:[phaseTiles[0]];
      const {x,y,width,height}=bounds(main,f);
      const sample=clamp(2**Math.ceil(Math.log2(Math.max(width,height)/192)),1,blockSide);
      const w=canvas.width=clamp(Math.ceil(width/sample),1,1024);
      const h=canvas.height=clamp(Math.ceil(height/sample),1,1024);
      const ctx=canvas.getContext("2d"),image=ctx.createImageData(w,h);
      const pixels=new Uint32Array(image.data.buffer);
      if(sample===1)compose(main,f,x,y,w,h,new Int8Array(w*h),pixels);
      else reduce(main,f,x,y,w,h,sample,pixels,scratch);
      ctx.putImageData(image,0,0);
    }
    function changeOutputZoom(dir,e){
      const previous=previewZoom;
      if(!dir||!previous)resetView();
      else{
        previewZoom=clamp(previous*2**dir,minZoom,8);
        if(e){
          const rect=output.getBoundingClientRect(),shift=1/previous-1/previewZoom;
          previewCenter.x+=((e.clientX-rect.left)/rect.width-.5)*output.width*shift;
          previewCenter.y+=((e.clientY-rect.top)/rect.height-.5)*output.height*shift;
        }
      }
      onViewChange();
    }
    output.addEventListener("wheel",e=>{
      if(e.ctrlKey||e.metaKey||!e.deltaY)return;
      e.preventDefault();
      changeOutputZoom(-Math.sign(e.deltaY),e);
    },{passive:false});
    output.onpointerdown=e=>{
      if(e.button||!e.isPrimary||!previewCenter)return;
      output.setPointerCapture(e.pointerId);
      pan={id:e.pointerId,x:e.clientX,y:e.clientY,origin:{...previewCenter}};
    };
    output.onpointermove=e=>{
      if(pan?.id!==e.pointerId)return;
      previewCenter={x:pan.origin.x-(e.clientX-pan.x)*devicePixelRatio/previewZoom,
        y:pan.origin.y-(e.clientY-pan.y)*devicePixelRatio/previewZoom};
      drawOutput();
    };
    output.onlostpointercapture=()=>{pan=null};
    output.ondblclick=()=>transport("play");
    toggle.onclick=()=>{
      applied=!applied;
      rememberLayer();
      onViewChange();
    };
    const entry="xorLayoutEditor";
    window.addEventListener("popstate",()=>{
      if(dialog.open&&!window.history.state?.[entry])dialog.close();
    });
    dialog.addEventListener("close",()=>{
      if(chooser.open)chooser.close();
      pauseRoutes();closeRoutes();
      endDrag(false);
      clearGuides();
      cancelAnimationFrame(request);request=0;
      save();
      available=applied=true;
      revision++;
      rememberLayer();
      resetView();
      view=overview=null;
      canvas.width=1;
      if(window.history.state?.[entry])window.history.back();
      onClose();
    });
    if(window.ResizeObserver){
      const observer=new ResizeObserver(schedule);
      observer.observe(canvas);observer.observe(map);
    }
    window.addEventListener("resize",schedule);
    function initTiles(initial){
      return initial.map(t=>({...t,turn:0,startX:t.x,startY:t.y,route:null,path:null}));
    }
    function chooseLayer(parts,show=true){
      if(chooser.open)chooser.close();
      pauseRoutes();closeRoutes();endDrag(false);clearGuides();
      partsMode=parts;
      cache.composite=null;
      if(parts&&!partTiles){
        const f=frame(),cx=Math.floor(f.raw.width/2),cy=Math.floor(f.raw.height/2);
        partTiles=initTiles(f.sheets.map(({name,width,height,left,top,triangle},part)=>({
          part,triangle,name,x:left+Math.floor(width/2)-cx,y:top+Math.floor(height/2)-cy,
          r:Math.max(width,height)/2,grid:{dx:0,dy:0,width,height,step:1}
        })));
      }
      if(!parts){
        // Parts may have moved since the dialog opened. Rebuild the defaults
        // from their new extent before restoring any hand-placed phases.
        const source=readFrame();
        phaseTiles=initTiles(initialPhases(partTiles?bounds(partTiles,source):source.raw));
        frame();
      }
      key=parts?partsKey:phaseKey;
      tiles=parts?partTiles:phaseTiles;
      if(!tiles[0].loaded){
        try{restore(savedHere.get(key)??JSON.parse(localStorage.getItem(key)))}catch{}
        tiles[0].loaded=true;
      }
      history=[];chosen=0;hand=false;
      if(!show)return;
      partsButton.setAttribute("aria-pressed",String(parts));
      phasesButton.setAttribute("aria-pressed",String(!parts));
      phase.title=parts?"Выбрать часть сборки":"Выбрать поле или фазу";
      phase.textContent=phaseName(0);
      tip.textContent=parts?"Выберите часть на поле или в списке. Перетащите её, сдвиньте стрелками или поверните. «Фазы» покажут результат.":initialTip;
      tip.hidden=false;
      camera={x:0,y:0};
      zoom=clamp(initialScale,minZoom,maxZoom);
      if(parts){
        const {raw}=readFrame();
        const fit=Math.min(canvas.clientWidth*devicePixelRatio/raw.width,canvas.clientHeight*devicePixelRatio/raw.height);
        zoom=clamp(2**Math.floor(Math.log2(fit)),minZoom,maxZoom);
      }
      canvas.focus({preventScroll:true});
      render();
    }
    partsButton.onclick=()=>{if(!partsMode)chooseLayer(true)};
    phasesButton.onclick=()=>{if(partsMode)chooseLayer(false)};
    function prepare(id,base,initial,opening){
      const context=base+"/"+id;
      if(contextKey!==context){
        contextKey=context;
        // The choice follows the assembly across depths. Phase positions
        // still belong to their own depth, since the number of tiles changes.
        const path=context.slice(0,context.lastIndexOf(":"));
        selectionKey="xor.phone.applied.2:"+path;
        phaseKey="xor.phone.layout.1:"+id;
        partsKey="xor.phone.parts.1:"+base;
        phaseTiles=partTiles=null;
        cache={};
        revision++;
        tiles=[];key=null;
        resetView();
        const choice=readLayer(selectionKey)??readLayer("xor.phone.applied.1:"+context)??
          [1,2,3].map(d=>readLayer("xor.phone.applied.1:"+path+":"+d)).find(c=>c?.enabled);
        available=!!choice;
        applied=!!choice?.enabled;
        partsMode=!!choice?.parts;
      }
      if(!tiles.length&&(opening||applied)){
        initialPhases=initial;
        const parts=partsMode;
        let saved=savedHere.has(partsKey);
        try{saved||=!!localStorage.getItem(partsKey)}catch{}
        if(saved||parts)chooseLayer(true,false);
        if(!parts)chooseLayer(false,false);
      }
    }
    return {
      get active(){return dialog.open},
      get showing(){return applied&&!output.hidden},
      get showingParts(){return this.showing&&partsMode},
      get filmKey(){return this.showing?revision:""},
      drawThumbnail,
      selectDepth(depth){
        if(!this.showing)return;
        partsMode=depth===0;
        rememberLayer();
        contextKey=null;
      },
      refresh:schedule,
      resetView,changeOutputZoom,drawOutput,
      show(id,base,initial,suspended){
        if(dialog.open)return false;
        if(!suspended)prepare(id,base,initial,false);
        toggle.hidden=suspended||!available;
        toggle.setAttribute("aria-pressed",String(applied));
        const caption=applied?"Исходный вид":"Моя сборка";
        if(toggle.textContent!==caption)toggle.textContent=caption;
        output.hidden=suspended||!applied;
        return !output.hidden;
      },
      open(initial,id,scale,base){
        if(dialog.open)return;
        prepare(id,base,initial,true);
        initialScale=scale;
        dialog.showModal();
        try{
          if(!window.history.state?.[entry])window.history.pushState({...window.history.state,[entry]:true},"");
        }catch{}
        chooseLayer(partsMode);
      }
    };
  }
  return {mount};
})();
