(() => {
  "use strict";
  const el=id=>document.getElementById("sl-"+id);
  const image=file=>new Promise((resolve,reject)=>{
    const img=new Image();
    img.onload=()=>resolve(img);
    img.onerror=reject;
    img.src=file+".png";
  });
  const showCuts=()=>{if(location.hash==="#sl-cuts")el("cuts").open=true;};
  showCuts();
  window.addEventListener("hashchange",showCuts);
  function sourcePixels(img){
    const canvas=document.createElement("canvas");canvas.width=canvas.height=1023;
    const ctx=canvas.getContext("2d");ctx.drawImage(img,0,0);
    return new Uint32Array(ctx.getImageData(0,0,1023,1023).data.buffer);
  }
  function playerLink(scene,state,frame){
    const settings={...scene.settings,phaseTips:state,phaseEditing:true,phaseTree:true,phaseDefault:false,
      treeLevels:3,phaseRecolor:false,allowReducedZoom:true,plainReducedZoom:false,fixedExactZoom:false,
      halfPhaseLayout:"free",seedAxis:false,passSource:"normal",step:16};
    const draft={...scene,settings,frame,lap:0,apexSide:-1,phase:{factor:2,page:1},scrollTop:0,cameras:[]};
    const raw=new TextEncoder().encode(JSON.stringify(draft));
    return "../../mayatnik/romb-2.html?v=1022#romb="+btoa(String.fromCharCode(...raw))
      .replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
  }
  function edit4112(pic,bitPic,scene){
    const api=window.RhombTipLayout;
    const canvas=document.getElementById("blue-field"),ctx=canvas.getContext("2d");
    const link=document.getElementById("blue-open");
    const colors=sourcePixels(pic);
    // The palette does not uniquely identify the bit. Count seams from the binary mask.
    const cells=Uint8Array.from(sourcePixels(bitPic),c=>!c?0:c===0xffecf2e1?2:1);
    const buffer=document.createElement("canvas"),ink=buffer.getContext("2d");
    const editor=window.RhombBlueEditor(document.getElementById("blue-controls"),paint,false,redraw);
    const params=new URLSearchParams(location.search);
    let projection,drag,scale,ox,oy,edges;
    function redraw(){
      ctx.clearRect(0,0,canvas.width,canvas.height);
      ctx.drawImage(buffer,0,0);
      editor.paintField(ctx,projection,edges,true,scale,ox,oy,canvas.width/(canvas.clientWidth||canvas.width));
    }
    function paint(state,first=false){
      edges=state.diagram||state.lines;
      projection=api.make({...state,diagram:false,lines:false});
      const result=projection.apply(colors,cells);
      const tiles=[{...result,at:[0,0],width:1023,height:1023},...projection.extras];
      const x=Math.min(...tiles.map(t=>t.at[0])),y=Math.min(...tiles.map(t=>t.at[1]));
      const w=Math.max(...tiles.map(t=>t.at[0]+t.width))-x,h=Math.max(...tiles.map(t=>t.at[1]+t.height))-y;
      scale=Math.min(1,2048/Math.max(w,h));ox=x*scale;oy=y*scale;
      canvas.width=buffer.width=Math.ceil(w*scale);
      canvas.height=buffer.height=Math.ceil(h*scale);
      ink.imageSmoothingEnabled=false;
      const tile=document.createElement("canvas");
      for(const t of tiles){
        tile.width=t.width;tile.height=t.height;
        const layer=tile.getContext("2d"),image=layer.createImageData(t.width,t.height);
        new Uint32Array(image.data.buffer).set(t.words);
        layer.putImageData(image,0,0);
        ink.drawImage(tile,(t.at[0]-x)*scale,(t.at[1]-y)*scale,t.width*scale,t.height*scale);
      }
      editor.sync(state,projection,result.freeCells,4112);
      redraw();
      link.href=playerLink(scene,state,4112);
      link.hidden=false;
      if(!first){
        const url=new URL(location.href);
        url.searchParams.set("map",btoa(JSON.stringify(state)));
        url.hash="edit4112";
        history.replaceState(history.state,"",url);
      }
    }
    function point(e){
      const r=canvas.getBoundingClientRect();
      return [Math.floor((ox+(e.clientX-r.left)*canvas.width/r.width)/scale),
        Math.floor((oy+(e.clientY-r.top)*canvas.height/r.height)/scale)];
    }
    canvas.onpointerdown=e=>{
      if(drag||e.button!==0)return;
      const start=point(e),i=editor.hit(start);
      drag={id:e.pointerId,i,start,x:e.clientX,y:e.clientY};
      canvas.setPointerCapture(e.pointerId);
    };
    canvas.onpointermove=e=>{
      if(drag?.id!==e.pointerId||drag.i<0)return;
      if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
      if(!drag.moved)editor.startDrag(drag.i,drag.start);
      drag.moved=true;
      editor.moveDrag(point(e));
    };
    canvas.onpointerup=canvas.onpointercancel=canvas.onlostpointercapture=e=>{
      if(drag?.id!==e.pointerId)return;
      const {moved,i}=drag;drag=null;
      if(moved)editor.endDrag(e.type==="pointerup"?point(e):null);
      else if(e.type==="pointerup")editor.choose(i);
    };
    let restored;
    try{restored=api.valid(JSON.parse(atob(params.get("map")||"")));}catch{}
    paint(restored?.view==="blue"?restored:api.initial(),true);
  }
  function board([data,second,firstPic,secondPic,scene,thirdPic,third]){
    const cv=el("board"),ctx=cv.getContext("2d"),pick=el("pick"),order=el("order");
    const byId=new Map(data.pieces.map(p=>[p.id,p]));
    const sources=[sourcePixels(firstPic),sourcePixels(secondPic),sourcePixels(thirdPic)];
    const buffers=ctx.createImageData(1023,1023),paint=new Uint32Array(buffers.data.buffer);
    let projection,source,info;
    function permutations(prefix,tail){
      if(!tail)order.add(new Option([...prefix].map(d=>[1,4,16,64][+d]).join(" → "),prefix));
      for(const d of tail)permutations(prefix+d,tail.replace(d,""));
    }
    permutations("","0123");
    const params=new URLSearchParams(location.search);
    for(const name of ["frame","order","view"]){
      const control=el(name),value=params.get(name);
      if([...control.options].some(o=>o.value===value))control.value=value;
    }
    for(const name of ["lines","lower","diagram"])
      if(params.has(name))el(name).checked=params.get(name)==="1";

    if(params.get("mark")==="0")el("mark").checked=false;
    data.pieces.forEach((p,i)=>{
      p.index=i;
      pick.add(new Option(p.id,p.id));
    });
    function highlight(p,color) {
      const [x,y,deg]=projection.place[p.index],{w,h}=p;
      ctx.save();ctx.translate(x+.5,y+.5);ctx.rotate(deg*Math.PI/180);
      ctx.beginPath();ctx.moveTo((w-1)/2,0);ctx.lineTo(w-.5,h-.5);ctx.lineTo(-.5,h-.5);ctx.closePath();
      ctx.fillStyle=color+"40";ctx.fill();ctx.strokeStyle="#030609";ctx.lineWidth=7;ctx.stroke();
      ctx.strokeStyle=color;ctx.lineWidth=4;ctx.stroke();ctx.restore();
    }
    function detail(id,p,reflect){
      const canvas=el(id),{w,h,f,origin:[x,y]}=p;
      canvas.width=w;canvas.height=h;
      const c=canvas.getContext("2d"),image=c.createImageData(w,h),words=new Uint32Array(image.data.buffer);
      for(let j=0;j<h;j++)for(let i=h-1-j;i<w-(h-1-j);i++)
        words[j*w+(reflect?w-1-i:i)]=source[(y+j*f)*1023+x+i*f];
      c.putImageData(image,0,0);
    }
    function render(){
      const a=byId.get(pick.value),record=info[a.index],mirror=el("mirror").checked;
      const b=byId.get(!mirror&&record.direct ? record.direct : record.partner)||a;
      if(projection.folded){
        ctx.clearRect(0,0,1023,1023);ctx.putImageData(buffers,-256,-256,256,256,511,511);
      }else ctx.putImageData(buffers,0,0);
      if(el("mark").checked && projection.tiled) {
        highlight(a,"#85ead0");
        if(a!==b)highlight(b,"#ffbf75");
      }
      el("first").textContent=a.id;el("second").textContent=b.id+(mirror?" ↔":"");
      detail("a",a,false);detail("b",b,mirror);
      el("note").textContent=a===b?"Собственная симметрия · 0 различий":
        mirror?"Зеркальная пара · 0 различий":record.direct?"Прямое совпадение · 0 различий":"Различаются без отражения";
      if(el("frame").value==="4112")el("note").textContent+=" по битам";
      el("info").textContent=a.count.toLocaleString("ru-RU")+" клеток · "+
        (a.flip?"В фильме вершина снизу. ":"В фильме вершина сверху. ")+
        (el("frame").value==="4112"?"Единиц подряд от вершины по оси ромба — "+record.slit+".":
          record.slit?"Белая ось ромба — "+record.slit+" кл.":"Без непрерывной белой оси.");
    }
    function rebuild(event){
      const frame=+el("frame").value,which=frame===4112?2:Number(frame===9920),view=el("view").value;
      const state={view,order:order.value,lines:el("lines").checked,
        lower:el("lower").checked,diagram:el("diagram").checked};
      if(event?.target===el("lower") && state.lower)pick.value="4-04";
      if(event){
        const url=new URL(location.href);
        url.hash="slots";
        for(const [key,value] of Object.entries({frame,view,order:state.order,lines:+state.lines,lower:+state.lower,diagram:+state.diagram}))
          url.searchParams.set(key,value);
        history.replaceState(history.state,"",url);
      }
      projection=window.RhombTipLayout.make(state);
      cv.width=cv.height=projection.folded?511:1023;
      el("lower").disabled=el("diagram").disabled=el("mark").disabled=!projection.tiled;
      order.disabled=!projection.tiled||state.lower;
      el("order-label").hidden=projection.tiled && state.lower;
      el("turn-note").hidden=!projection.tiled || !state.lower;
      el("lines").disabled=!projection.tiled || state.diagram;
      source=sources[which];info=[data.pieces,second.info,third.info][which];
      data.pieces.forEach((p,i)=>{
        const r=info[i];
        pick.options[i].text=(p.id==="O"?"Оригинал":p.id)+" · "+p.w+" × "+p.h+
          (r.partner?" ↔ "+r.partner:" · симметрия")+(r.direct?" = "+r.direct:"");
      });
      paint.set(projection.apply(source,null,new Set(which===2?third.conflicts:second.conflicts[which])).words);
      el("player").href=playerLink(scene,state,frame);el("player").hidden=false;
      el("player").textContent="Открыть в Черновике 2 · "+(which===2?"":"−")+frame+" ↗";
      render();
    }
    cv.addEventListener("click",event=>{
      if(!projection.tiled)return;
      const rect=cv.getBoundingClientRect(),x=Math.floor((event.clientX-rect.left)*cv.width/rect.width),
        y=Math.floor((event.clientY-rect.top)*cv.height/rect.height);
      const hit=data.pieces[projection.owner[y*1023+x]-1];
      if(hit){pick.value=hit.id;el("mark").checked=true;render();}
    });
    pick.value=el("lower").checked?"4-04":"16-01";
    for(const input of [pick,el("mark"),el("mirror")])input.onchange=render;
    for(const input of [order,el("frame"),el("view"),el("lines"),el("lower"),el("diagram")])input.onchange=rebuild;
    rebuild();
  }
  function joints([up,down]){
    const c=el("fit").getContext("2d"),input=el("slide");
    function paint(){
      const d=Number(input.value),y=d/2-512,scale=285/(-y+50);
      c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,680,670);
      c.translate(340,335);c.scale(scale,scale);
      // Far halves first. At y=0 the planes meet on their central columns.
      function plane(img,flip,far){
        const start=flip?d-511:0,slotY=flip?d-128:0,len=flip?128:129;
        const left=flip?!far:far;
        c.save();c.transform(1.65,flip?-.52:.52,0,1,0,-(d-1)/2);
        const source=left?0:128,dest=left?-127.5:.5;
        c.drawImage(img,source,0,127,img.height,dest,start-.5,127,img.height);
        if(!far){
          c.fillStyle=flip?"#ffbf75":"#85ead0";
          c.fillRect(-1.5,slotY-.5,3,len);
          const first=flip?0:len;
          c.drawImage(img,127,first,1,img.height-len,0-.5,start+first-.5,1,img.height-len);
        }
        c.restore();
      }
      for(const far of [true,false]){plane(up,false,far);plane(down,true,far);}
      if(d>257){c.fillStyle="#ff5353";c.fillRect(-5,129-d/2,10,d-257);}
      c.setTransform(1,0,0,1,0,0);
      c.font="bold 20px system-ui";c.fillStyle="#ffbf75";c.fillText("4-04 · 128",24,38);
      c.fillStyle="#85ead0";c.fillText("4-02 · 129",24,646);
      const both=Math.max(0,Math.min(129,d)-Math.max(0,d-128));
      el("fit-note").textContent=d+" кл. · "+(d>257?"конфликт в "+(d-257)+" кл.":d===257?
        "точный стык":d===0?"ромбы разделены":"обе прорези открыты в "+both+" кл.");
    }
    input.oninput=paint;paint();
  }
  const sceneRequest=fetch("../../tools/mayatnik-journal/level-bit-6-512/scene.json").then(r=>r.json());
  const frame4112=image("data/levels-4112");
  Promise.all([frame4112,image("data/original-4112"),sceneRequest]).then(([pic,mask,scene])=>edit4112(pic,mask,scene)).catch(()=>{
    document.getElementById("blue-controls").textContent="Не удалось открыть миникарту. Исходная схема доступна ниже.";
  });
  Promise.all([fetch("data/slots.json").then(r=>r.json()),fetch("data/second.json").then(r=>r.json()),
    image("data/original-7840"),image("data/original-9920"),
    sceneRequest,frame4112,fetch("data/4112.json").then(r=>r.json())])
    .then(board).catch(()=>{el("note").textContent="Не удалось загрузить сборку. Отдельные PNG доступны выше.";});
  Promise.all([image("data/slit-up"),image("data/slit-down")]).then(joints)
    .catch(()=>{el("fit-note").textContent="Не удалось загрузить ромбы";});
})();
