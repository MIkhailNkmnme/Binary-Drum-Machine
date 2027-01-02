/* Троичный режим основного холста. Двоичное поле и его камера остаются у Ромба. */
window.RhombTernaryField=(()=>{
  "use strict";
  function mount({host,group,getPaint,shades,redraw,update,key}){
    const {canvas,stage}=host;
    const backing=document.createElement("canvas"),ctx=backing.getContext("2d");
    const originalLabel=canvas.getAttribute("aria-label");
    const q=new URLSearchParams(location.search);
    let saved=null;
    try{saved=JSON.parse(localStorage.getItem(key+".field"))}catch{}
    const number=(n,max,other)=>Number.isInteger(n)&&n>=1&&n<=max?n:other;
    const direct=["field","pendulum"].includes(q.get("ternary"));
    let m=null,raster=null,scale=null,unit=1,dx=0,dy=0,drag=null,style="draft",running=false,layout=null;
    const size=document.createElement("div");
    size.id="romb-t3-size";
    size.innerHTML='<label title="Глубина конуса">H<input aria-label="Глубина троичного конуса" type="number" min="1" max="1024" required></label>'+
      '<label title="Число ходов">N<input aria-label="Число ходов троичного маятника" type="number" min="1" max="4096" required></label>';
    const [height,turns]=size.querySelectorAll("input");
    const select=document.createElement("select");
    select.id="romb-t3-paint";select.title="Раскраска троичного поля";select.setAttribute("aria-label",select.title);
    select.add(new Option("Раскраска","draft"));select.add(new Option("0 1 2","raw"));
    for(const item of window.MayatnikRhombColorPresets)select.add(new Option(item.name,item.id));
    group.append(size,select);
    function state(){
      return m&&{height:m.H,turns:m.N,step:m.frame,rule:m.code,paint:style};
    }
    function save(){
      if(!m)return;
      const s=state();
      try{localStorage.setItem(key+".field",JSON.stringify(s))}catch{}
      if(!direct)return;
      const url=new URL(location.href);
      for(const [k,v] of Object.entries(s))url.searchParams.set(k,v);
      url.searchParams.set("ternary","field");
      url.searchParams.delete("all");url.searchParams.delete("fps");
      if(url.href!==location.href)history.replaceState(history.state,"",url);
    }
    function show(at,play){
      if(!m)return;
      if(m.frame!==at)m.seek(at);
      running=play;
      if(!play)save();
      update(m,running);redraw();
    }
    function fit(){scale=null;dx=dy=0;redraw()}
    function open(code,config={}){
      if(!host.available(show))return false;
      const H=number(config.height,1024,number(saved?.height,1024,Math.min(1024,host.depth())));
      const N=number(config.turns,4096,number(saved?.turns,4096,Math.min(4096,2*H)));
      const at=number(config.step,N,Math.max(1,Math.min(N,host.frame())));
      select.value=config.paint||saved?.paint||"draft";
      if(!select.value)select.value="draft";
      style=select.value;
      m=window.RhombTernaryPendulum.create(code,H,N).seek(at);
      height.value=H;turns.value=N;
      backing.width=m.W;backing.height=m.H;raster=ctx.createImageData(m.W,m.H);
      stage.setAttribute("data-t3-field","");
      group.setAttribute("data-t3-field","");
      canvas.setAttribute("aria-label","Троичный маятник на поле Ромба 2");
      fit();host.bind(N,show,at);
      return true;
    }
    function close(release=true){
      if(!m)return;
      save();saved=state();
      if(direct){
        const u=new URL(location.href);
        for(const k of Object.keys(saved))u.searchParams.delete(k);
        u.searchParams.set("ternary","1");
        history.replaceState(history.state,"",u);
      }
      if(drag&&canvas.hasPointerCapture(drag.id))canvas.releasePointerCapture(drag.id);
      m=raster=drag=layout=null;running=false;backing.width=0;
      stage.removeAttribute("data-t3-field");
      group.removeAttribute("data-t3-field");
      canvas.setAttribute("aria-label",originalLabel);
      if(release)host.release(show);
      update(null,false);redraw();
    }
    function resize(){
      if(!m)return;
      const H=height.valueAsNumber,N=turns.valueAsNumber;
      if(!height.checkValidity()||!turns.checkValidity()){
        height.value=m.H;turns.value=m.N;return;
      }
      open(m.code,{height:H,turns:N,step:m.frame===m.N?N:Math.min(m.frame,N),paint:style});
    }
    height.onchange=turns.onchange=resize;
    for(const input of [height,turns])input.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==="Enter")input.blur();
    };
    select.onchange=()=>{style=select.value;save();redraw()};
    function useDraft(){
      if(m&&style!=="draft"){select.value="draft";select.onchange()}
    }
    const colors=document.getElementById("romb-paint-group");
    colors?.addEventListener("change",useDraft);
    colors?.addEventListener("click",e=>{
      if(e.target.closest("button")&&!e.target.closest(".zgh-head"))useDraft();
    });
    function rule(n){
      if(!m||m.code===n)return;
      m=window.RhombTernaryPendulum.create(n,m.H,m.N).seek(m.frame);
      show(m.frame,running);
    }
    function paint(context,rect,w,h){
      const ratio=devicePixelRatio||1;
      const top=Math.max(0,-rect.top*ratio),bottom=Math.min(h,(innerHeight-rect.top)*ratio);
      const available=Math.min((w-72*ratio)/m.W,Math.max(1,bottom-top-124*ratio)/m.H);
      const fitScale=available>=1?Math.min(10,Math.floor(available)):1/Math.ceil(1/Math.max(1/8192,available));
      unit=scale??fitScale;
      const x=Math.round((w-unit*m.W)/2+dx),y=Math.round((top+bottom-unit*m.H)/2+dy);
      const settings=style==="draft"?getPaint():window.MayatnikRhombColorPresets.find(p=>p.id===style)?.settings;
      window.RhombTernaryPaint.render(m,settings,raster.data,shades);
      ctx.putImageData(raster,0,0);
      context.save();
      context.clearRect(0,0,w,h);
      context.imageSmoothingEnabled=unit<1;
      if(unit<1)context.imageSmoothingQuality="high";
      context.drawImage(backing,x,y,unit*m.W,unit*m.H);
      context.fillStyle="#ffa44d";
      const tip=x+(m.tip+.5)*unit;
      context.beginPath();context.moveTo(tip,y-2);context.lineTo(tip-5*ratio,y-10*ratio);
      context.lineTo(tip+5*ratio,y-10*ratio);context.fill();
      if(unit>=8*ratio&&host.digits()){
        context.font=(Math.min(20*ratio,unit*.75))+"px monospace";
        context.textAlign="center";context.textBaseline="middle";
        for(let r=Math.max(0,Math.floor(-y/unit));r<Math.min(m.H,(h-y)/unit);r++)
          for(let c=Math.max(0,Math.floor(-x/unit));c<Math.min(m.W,(w-x)/unit);c++){
            const k=r*m.W+c,p=k*4;
            if(m.val[k]<0||!raster.data[p+3])continue;
            context.fillStyle=raster.data[p]*3+raster.data[p+1]*6+raster.data[p+2]>1280?"#091421":"#edf6ff";
            context.fillText(String(m.val[k]),x+(c+.5)*unit,y+(r+.5)*unit);
          }
      }
      context.restore();
      layout={x,y,scale:unit,width:unit*m.W,height:unit*m.H};
      return layout;
    }
    function zoom(factor,px=0,py=0,exact=false){
      const level=unit>=1?unit:2-Math.round(1/unit);
      const next=level+(factor>1?1:-1);
      scale=exact?factor:next>=1?Math.min(10,next):1/Math.min(2-next,Math.max(m.W,m.H));
      dx=px-(px-dx)*scale/unit;dy=py-(py-dy)*scale/unit;
      redraw();return true;
    }
    function point(e){
      const r=canvas.getBoundingClientRect();
      return {x:(e.clientX-r.left)*canvas.width/r.width,y:(e.clientY-r.top)*canvas.height/r.height};
    }
    canvas.addEventListener("wheel",e=>{
      if(!m||!layout||!e.deltaY)return;
      e.preventDefault();e.stopImmediatePropagation();
      const p=point(e);
      zoom(e.deltaY<0?2:.5,p.x-(layout.x+layout.width/2-dx),p.y-(layout.y+layout.height/2-dy));
    },{capture:true,passive:false});
    canvas.addEventListener("pointerdown",e=>{
      if(!m||e.button!==0||drag)return;
      e.stopImmediatePropagation();
      canvas.setPointerCapture(e.pointerId);drag={...point(e),id:e.pointerId};
    },true);
    canvas.addEventListener("pointermove",e=>{
      if(!m||!layout)return;
      if(drag?.id===e.pointerId){
        const p=point(e);
        e.stopImmediatePropagation();dx+=p.x-drag.x;dy+=p.y-drag.y;
        drag={...p,id:e.pointerId};redraw();
      }
    },true);
    canvas.addEventListener("lostpointercapture",e=>{if(drag?.id===e.pointerId)drag=null});
    window.addEventListener("pagehide",()=>{if(m)save()});
    return {open,close,paint,rule,zoom,fit,state,show,
      get active(){return !!m},get running(){return running},
      pause(){if(running)host.move(m.frame)},play:host.play,
      step(n){host.move(n?m.frame+n:1)},
      initial:q.get("ternary")==="field"?{height:Number(q.get("height")),turns:Number(q.get("turns")),step:Number(q.get("step")),rule:Number(q.get("rule")),paint:q.get("paint")}:null};
  }
  return {mount};
})();
