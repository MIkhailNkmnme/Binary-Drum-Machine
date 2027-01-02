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
    let rows=null,mix=false,originalCamera=null;
    const size=document.createElement("div");
    size.id="romb-t3-size";
    size.innerHTML='<label title="Глубина конуса">H<input aria-label="Глубина троичного конуса" type="number" min="1" max="1024" required></label>'+
      '<label title="Число ходов">N<input aria-label="Число ходов троичного маятника" type="number" min="1" max="4096" required></label>';
    const [height,turns]=size.querySelectorAll("input");
    group.append(size);
    const colors=document.getElementById("romb-paint-group");
    const recipes=window.MayatnikRhombColorPresets;
    const settings=()=>style==="draft"?getPaint():recipes.find(p=>p.id===style)?.settings;
    // Свои триты используют тот же редактор, но не меняют палитру двоичного кадра.
    const custom=[null,null,null];
    try{
      const tones=JSON.parse(localStorage.getItem(key+".tones"));
      for(let i=0;i<3;i++)if(/^#[0-9a-f]{6}$/i.test(tones?.[i]))custom[i]=tones[i];
    }catch{}
    const strip=document.createElement("div");
    strip.id="romb-trit-palette";
    strip.className="gz-hx gz-pair romb-bit-palette";
    strip.setAttribute("role","group");strip.setAttribute("aria-label","Цвета троичного маятника");
    strip.hidden=true;
    document.getElementById("romb-color-presets").before(strip);
    function saveTones(){
      try{localStorage.setItem(key+".tones",JSON.stringify(custom))}catch{}
    }
    const editors=custom.map((_,i)=>{
      const picker=document.createElement("details");
      picker.className="romb-route-picker romb-color-picker";
      const name="Цвет трита "+i;
      picker.innerHTML='<summary class="gz-half"><span>'+i+'</span><span class="romb-color-swatch" aria-hidden="true"></span></summary>'+
        '<div class="romb-route-options romb-color-options" role="group"></div><input type="hidden" id="romb-trit-'+i+'">';
      const summary=picker.querySelector("summary"),panel=picker.querySelector("div"),input=picker.querySelector("input");
      summary.title=name;summary.setAttribute("aria-label",name);panel.setAttribute("aria-label",name);
      strip.append(picker);
      host.bindColorEditor(picker,summary,panel,()=>input,{bitEditor:true});
      input.onchange=()=>{
        custom[i]=input.value;saveTones();syncTones();redraw();
      };
      return {picker,input,swatch:summary.querySelector(".romb-color-swatch")};
    });
    function syncTones(){
      const tones=window.RhombTernaryPaint.tones(settings(),custom);
      editors.forEach(({input,swatch},i)=>{input.value=tones[i];swatch.style.backgroundColor=tones[i]});
    }
    function openColors(){
      const head=colors.querySelector(".zgh-head");
      if(head?.getAttribute("aria-expanded")==="false")head.click();
    }
    function useDraft(reset=false){
      if(!m)return;
      if(reset){custom.fill(null,0,reset==="bits"?2:3);saveTones()}
      if(style!=="draft"){style="draft";save()}
      syncTones();redraw();
    }
    function ordinaryChange(event){
      if(!m||strip.contains(event.target)||event.target.closest(".zgh-head"))return;
      if(event.type==="change"||event.target.closest("button"))useDraft();
    }
    for(const menu of [colors,document.getElementById("romb-boundary-group")]){
      menu?.addEventListener("change",ordinaryChange);
      menu?.addEventListener("click",ordinaryChange);
    }
    function state(){
      return m&&{height:m.H,turns:m.N,step:m.frame,rule:rows?.code??m.code,paint:style,
        ...(rows?{seedRow:rows.frame,sourceRule:m.code,mix:Number(mix)}:{})};
    }
    function save(){
      if(!m)return;
      const s=state();
      try{localStorage.setItem(key+".field",JSON.stringify(s))}catch{}
      if(!direct)return;
      const url=new URL(location.href);
      for(const k of ["seedRow","sourceRule","mix"])url.searchParams.delete(k);
      for(const [k,v] of Object.entries(s))url.searchParams.set(k,v);
      url.searchParams.set("ternary","field");
      url.searchParams.delete("all");url.searchParams.delete("fps");
      if(url.href!==location.href)history.replaceState(history.state,"",url);
    }
    function show(at,play){
      if(!m)return;
      const field=rows||m;
      if(field.frame!==at)field.seek(at);
      running=play;
      if(!play)save();
      update(field,m);redraw();
    }
    function fit(){scale=null;dx=dy=0;redraw()}
    function bind(at){
      const field=rows||m;
      if(backing.width!==field.W||backing.height!==field.H||!raster){
        backing.width=field.W;backing.height=field.H;raster=ctx.createImageData(field.W,field.H);
      }
      group.toggleAttribute("data-t3-rows",!!rows);
      canvas.setAttribute("aria-label",rows?"Рост из строки троичного маятника":"Троичный маятник на поле Ромба 2");
      host.bind(rows?m.H:m.N,show,at);
    }
    function toggleRows(){
      if(rows){
        rows=null;mix=false;
        ({scale,dx,dy}=originalCamera);originalCamera=null;
        bind(m.frame);
      }else{
        originalCamera={scale,dx,dy};
        rows=window.RhombTernaryPendulum.fromRows(m,m.code);
        fit();bind(1);
      }
    }
    function toggleMix(){
      if(!rows)return;
      const at=rows.frame;
      mix=!mix;
      rows=window.RhombTernaryPendulum.fromRows(m,rows.code,mix);
      fit();bind(at);
    }
    function open(code,config={}){
      if(!host.available(show))return false;
      const H=number(config.height,1024,number(saved?.height,1024,Math.min(1024,host.depth())));
      const N=number(config.turns,4096,number(saved?.turns,4096,Math.min(4096,2*H)));
      const at=number(config.step,N,Math.max(1,Math.min(N,host.frame())));
      style=config.paint==="raw"||recipes.some(p=>p.id===config.paint)?config.paint:"draft";
      strip.hidden=false;syncTones();
      const row=number(config.seedRow,H,0);
      const source=row&&window.RhombTernary.rules.includes(config.sourceRule)?config.sourceRule:code;
      m=window.RhombTernaryPendulum.create(source,H,N).seek(at);
      mix=!!row&&config.mix===1;
      rows=row?window.RhombTernaryPendulum.fromRows(m,code,mix):null;
      originalCamera=row?{scale:null,dx:0,dy:0}:null;
      height.value=H;turns.value=N;
      stage.setAttribute("data-t3-field","");
      group.setAttribute("data-t3-field","");
      fit();bind(row||at);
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
      strip.hidden=true;
      for(const {picker} of editors)picker.open=false;
      group.removeAttribute("data-t3-rows");
      rows=originalCamera=null;mix=false;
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
    function rule(n){
      if(rows){
        if(rows.code===n)return;
        const at=rows.frame;
        rows=window.RhombTernaryPendulum.fromRows(m,n,mix);
        show(at,running);return;
      }
      if(!m||m.code===n)return;
      m=window.RhombTernaryPendulum.create(n,m.H,m.N).seek(m.frame);
      show(m.frame,running);
    }
    function paint(context,rect,w,h,field=rows||m){
      const ratio=devicePixelRatio||1;
      const top=Math.max(0,-rect.top*ratio),bottom=Math.min(h,(innerHeight-rect.top)*ratio);
      const available=Math.min((w-72*ratio)/field.W,Math.max(1,bottom-top-124*ratio)/field.H);
      const fitScale=available>=1?Math.min(10,Math.floor(available)):1/Math.ceil(1/Math.max(1/8192,available));
      unit=scale??fitScale;
      const x=Math.round((w-unit*field.W)/2+dx),y=Math.round((top+bottom-unit*field.H)/2+dy);
      window.RhombTernaryPaint.render(field,settings(),raster.data,shades,custom);
      ctx.putImageData(raster,0,0);
      context.save();
      context.clearRect(0,0,w,h);
      context.imageSmoothingEnabled=unit<1;
      if(unit<1)context.imageSmoothingQuality="high";
      context.drawImage(backing,x,y,unit*field.W,unit*field.H);
      context.fillStyle="#ffa44d";
      if(rows){
        const length=rows.seed.length;
        const start=field.anchor-Math.floor(m.frame/2)-rows.frame+1;
        const left=x+start*unit,right=left+length*unit;
        context.fillRect(left,y-6*ratio,right-left,2*ratio);
        context.fillRect(left,y-6*ratio,ratio,5*ratio);
        context.fillRect(right-ratio,y-6*ratio,ratio,5*ratio);
      }else{
        const tip=x+(field.tip+.5)*unit;
        context.beginPath();context.moveTo(tip,y-2);context.lineTo(tip-5*ratio,y-10*ratio);
        context.lineTo(tip+5*ratio,y-10*ratio);context.fill();
      }
      if(unit>=8*ratio&&host.digits()){
        context.font=(Math.min(20*ratio,unit*.75))+"px monospace";
        context.textAlign="center";context.textBaseline="middle";
        for(let r=Math.max(0,Math.floor(-y/unit));r<Math.min(field.H,(h-y)/unit);r++)
          for(let c=Math.max(0,Math.floor(-x/unit));c<Math.min(field.W,(w-x)/unit);c++){
            const k=r*field.W+c,p=k*4;
            if(field.val[k]<0||!raster.data[p+3])continue;
            context.fillStyle=raster.data[p]*3+raster.data[p+1]*6+raster.data[p+2]>1280?"#091421":"#edf6ff";
            context.fillText(String(field.val[k]),x+(c+.5)*unit,y+(r+.5)*unit);
          }
      }
      context.restore();
      layout={x,y,scale:unit,width:unit*field.W,height:unit*field.H};
      return layout;
    }
    function zoom(factor,px=0,py=0,exact=false){
      const level=unit>=1?unit:2-Math.round(1/unit);
      const next=level+(factor>1?1:-1);
      scale=exact?factor:next>=1?Math.min(10,next):1/Math.min(2-next,Math.max((rows||m).W,m.H));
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
    return {open,close,paint,rule,zoom,fit,state,show,toggleRows,toggleMix,openColors,useDraft,custom,
      get rowMode(){return !!rows},get mixed(){return mix},get source(){return rows?m:null},
      get active(){return !!m},get running(){return running},
      pause(){if(running)host.move((rows||m).frame)},play:host.play,
      step(n){host.move(n?(rows||m).frame+n:1)},
      initial:q.get("ternary")==="field"?{height:Number(q.get("height")),turns:Number(q.get("turns")),step:Number(q.get("step")),rule:Number(q.get("rule")),paint:q.get("paint"),
        sourceRule:Number(q.get("sourceRule")),seedRow:Number(q.get("seedRow")),mix:Number(q.get("mix"))}:null};
  }
  return {mount};
})();
