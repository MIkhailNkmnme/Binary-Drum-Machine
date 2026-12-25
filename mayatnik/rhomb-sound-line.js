// A movable probe in screen coordinates. Read the projected bit plane at
// cell resolution, never the colours, antialiasing, overlays or DOM pixels.
window.RhombSoundLine = (() => {
  "use strict";
  const ns="http://www.w3.org/2000/svg", key="romb-sound-line-v1";
  const clamp=(n,a,b)=>Math.max(a,Math.min(b,n));
  const dist=(a,b)=>Math.hypot(b.x-a.x,b.y-a.y);
  function create({redraw,report,audio,resume}) {
    let enabled=false,points,drag,box,revision=0,previous,stamp,voices=new Set();
    const svg=document.createElementNS(ns,"svg");
    svg.id="romb-sound-probe";
    svg.setAttribute("role","group");
    svg.setAttribute("aria-label","Линия звука");
    svg.style.display="none";
    function attach(){(document.fullscreenElement || document.body).append(svg);}
    attach();
    document.addEventListener("fullscreenchange",()=>{attach();if (enabled) redraw();});
    function node(tag,parent,attrs) {
      const n=document.createElementNS(ns,tag);
      for (const [k,v] of Object.entries(attrs)) n.setAttribute(k,v);
      parent.append(n);
      return n;
    }
    const shadow=node("line",svg,{stroke:"#05141e","stroke-width":3});
    const line=node("line",svg,{stroke:"#9afaff","stroke-width":1.4});
    const arm=node("line",svg,{stroke:"#ffc873","stroke-dasharray":"2 2"});
    const hit=node("line",svg,{"data-grip":"move",stroke:"transparent","stroke-width":15});
    function handle(type,label,shape,fill) {
      const g=node("g",svg,{"data-grip":type,tabindex:0,role:"button","aria-label":label});
      node("title",g,{}).textContent=label;
      node("circle",g,{r:13,fill:"transparent"});
      node("path",g,{d:shape,fill,stroke:"#06121f","stroke-width":2,"paint-order":"stroke"});
      return g;
    }
    const diamond="M0 -6 L6 0 0 6 -6 0Z";
    const a=handle("a","Начало · тяните для изменения длины и наклона",diamond,"#9afaff");
    const b=handle("b","Конец · тяните для изменения длины и наклона",diamond,"#ffdc89");
    const mid=handle("move","Перенести линию · стрелки сдвигают её",diamond,"#fff");
    const turn=handle("turn","Повернуть вокруг середины · Shift для шага 15°","M0 -6A6 6 0 1 1 -5 -3L-8 -3L-3 -8L0 -2L-3 -3A4 4 0 1 0 0 -4Z","#ffcc6b");
    function middle([p,q]) {return {x:(p.x+q.x)/2,y:(p.y+q.y)/2};}
    function limit(p) {return {x:clamp(p.x,12,innerWidth-12),y:clamp(p.y,12,innerHeight-12)};}
    function save(){
      try{localStorage.setItem(key,JSON.stringify(points.map(p=>[p.x/innerWidth,p.y/innerHeight])));}catch{}
    }
    function initial(){
      try {
        const pts=JSON.parse(localStorage.getItem(key));
        if (pts?.length===2 && pts.every(v=>v.length===2 && v.every(t=>Number.isFinite(t)&&t>=0&&t<=1))) {
          const pair=pts.map(([x,y])=>limit({x:x*innerWidth,y:y*innerHeight}));
          if (dist(...pair)>=36) return pair;
        }
      } catch {}
    }
    function centered(){
      const {left,right,top,bottom}=box;
      const x=(left+right)/2,y=(top+bottom)/2,d=Math.max(30,(bottom-top)*.36);
      return [limit({x,y:y-d}),limit({x,y:y+d})];
    }
    function segment(n,p,q){
      for(const [k,v] of Object.entries({x1:p.x,y1:p.y,x2:q.x,y2:q.y})) n.setAttribute(k,v);
    }
    function place(n,p){n.setAttribute("transform","translate("+p.x+" "+p.y+")");}
    function draw(){
      const [p,q]=points,m=middle(points),k=35/dist(p,q);
      let t={x:m.x+(q.y-p.y)*k,y:m.y-(q.x-p.x)*k};
      if (t.x<12 || t.y<12 || t.x>innerWidth-12 || t.y>innerHeight-12) t={x:2*m.x-t.x,y:2*m.y-t.y};
      for(const n of [shadow,line,hit]) segment(n,p,q);
      segment(arm,m,t);place(turn,t);place(a,p);place(b,q);place(mid,m);
    }
    function move(kind,from,x,y,snap){
      const [p,q]=from,m=middle(from);
      if (kind==="move") {
        x=clamp(x,12-Math.min(p.x,q.x),innerWidth-12-Math.max(p.x,q.x));
        y=clamp(y,12-Math.min(p.y,q.y),innerHeight-12-Math.max(p.y,q.y));
        points=from.map(v=>({x:v.x+x,y:v.y+y}));
      } else if(kind==="turn") {
        const r=dist(p,q)/2;
        const angle=snap?Math.round(x*12/Math.PI)*Math.PI/12:x;
        const dx=r*Math.cos(angle),dy=r*Math.sin(angle);
        if (m.x-Math.abs(dx)<2 || m.x+Math.abs(dx)>innerWidth-2 ||
            m.y-Math.abs(dy)<2 || m.y+Math.abs(dy)>innerHeight-2) return;
        points=[{x:m.x-dx,y:m.y-dy},{x:m.x+dx,y:m.y+dy}];
      } else {
        const i=kind==="a"?0:1, v=from[i],dest=limit({x:v.x+x,y:v.y+y});
        if (dist(dest,from[1-i])<36) return;
        points=from.slice();points[i]=dest;
      }
      revision++;draw();redraw();
    }
    svg.addEventListener("pointerdown",e=>{
      const kind=e.target.closest("[data-grip]")?.dataset.grip;
      if (!kind || !points || !e.isPrimary || e.button!==0 || drag) return;
      e.stopPropagation();e.preventDefault();resume();
      svg.setPointerCapture(e.pointerId);
      const [p,q]=points,m=middle(points);
      drag={id:e.pointerId,kind,points,x:e.clientX,y:e.clientY,m,
        angle:Math.atan2(q.y-p.y,q.x-p.x)-Math.atan2(e.clientY-m.y,e.clientX-m.x)};
    });
    svg.addEventListener("pointermove",e=>{
      if (e.pointerId!==drag?.id) return;
      e.stopPropagation();
      const {kind,points:from,m,angle,x,y}=drag;
      if (kind==="turn") move(kind,from,angle+Math.atan2(e.clientY-m.y,e.clientX-m.x),0,e.shiftKey);
      else move(kind,from,e.clientX-x,e.clientY-y);
    });
    for(const name of ["pointerup","pointercancel","lostpointercapture"]) svg.addEventListener(name,e=>{
      if (e.pointerId!==drag?.id) return;
      e.stopPropagation();drag=null;save();
    });
    svg.addEventListener("click",e=>e.stopPropagation());
    svg.addEventListener("keydown",e=>{
      const kind=e.target.dataset.grip;
      if (!kind || !e.key.startsWith("Arrow")) return;
      e.stopPropagation();e.preventDefault();resume();
      const x=Number(e.key==="ArrowRight")-Number(e.key==="ArrowLeft");
      const y=Number(e.key==="ArrowDown")-Number(e.key==="ArrowUp");
      if (kind==="turn") {
        const [p,q]=points;
        move(kind,points,Math.atan2(q.y-p.y,q.x-p.x)+(x+y)*(e.shiftKey?15:1)*Math.PI/180,0);
      } else move(kind,points,x*(e.shiftKey?10:1),y*(e.shiftKey?10:1));
      save();
    });
    window.addEventListener("resize",()=>{
      if (!enabled) return;
      points=initial();drag=null;previous=stamp=null;redraw();
    });
    function clear(){
      previous=stamp=null;
      for (const {osc,gain} of voices) {
        const t=osc.context.currentTime;
        gain.gain.cancelScheduledValues(t);
        gain.gain.setTargetAtTime(0,t,.003);
        osc.stop(t+.015);
      }
      voices.clear();
    }
    function set(on){
      if (enabled===on) return;
      enabled=on;drag=null;clear();
      if (!on) svg.style.display="none";
      else {points=initial();box=null;}
      redraw();
    }
    function center(){
      if (!box) return;
      points=centered();draw();save();revision++;redraw();
    }
    // A run of L adjacent ones represents half a period of L cells.
    // At +7 the virtual reader crosses 4096 cells per second. There is no
    // score or note grid. Only runs with a new one trigger a soft pulse.
    function play(runs,count){
      const {context,master,shift}=audio();
      if (!runs.size || context?.state!=="running") return;
      const t=context.currentTime;
      for (const [length,run] of runs) {
        const hz=16*2**shift/length;
        if (hz<20 || hz>=Math.min(20000,context.sampleRate/2) || voices.size>=96) continue;
        const osc=context.createOscillator(),gain=context.createGain();
        const pan=context.createStereoPanner?.();
        const level=.23*run.n/count;
        osc.frequency.value=hz;
        gain.gain.setValueAtTime(0,t);
        gain.gain.linearRampToValueAtTime(level,t+.006);
        gain.gain.exponentialRampToValueAtTime(.00001,t+.092);
        osc.connect(gain);
        if (pan) {
          pan.pan.value=clamp(2*run.x/run.n/innerWidth-1,-1,1);
          gain.connect(pan).connect(master);
        } else gain.connect(master);
        const voice={osc,gain};voices.add(voice);
        osc.onended=()=>{voices.delete(voice);osc.disconnect();gain.disconnect();pan?.disconnect();};
        osc.start(t);osc.stop(t+.1);
      }
    }
    function scan(camera,visible,read,frame,motion){
      if (!enabled || document.hidden) return;
      if (!camera || !visible || visible.right<=visible.left || visible.bottom<=visible.top) {
        svg.style.display="none";box=null;previous=stamp=null;report("Нет поля");return;
      }
      const first=!box;
      box=visible;
      if (!points) points=centered();
      if (first || svg.style.display==="none") {svg.style.display="block";draw();}
      const [p,q]=points,start=camera.point(p),end=camera.point(q);
      const dx=end.x-start.x,dy=end.y-start.y;
      const steps=Math.max(1,Math.ceil(Math.max(Math.abs(dx),Math.abs(dy))));
      const current=[frame,motion,revision].join("/");
      const changed=stamp!=null && stamp!==current;
      // A repaint alone only updates the reference. Never start notes for a
      // camera move, a changed palette, the first frame or an empty region.
      stamp=current;
      const bits=new Uint8Array(steps+1), runs=new Map();
      let lastU,lastV,n=0,ones=0,length=0,added=0,sumX=0,total=0;
      function finish(){
        if (added) {
          const item=runs.get(length) || {n:0,x:0};
          item.n+=added;item.x+=sumX;runs.set(length,item);
          total+=added;
        }
        length=added=sumX=0;
      }
      for(let i=0;i<=steps;i++){
        const f=i/steps,u=Math.floor(start.x+dx*f),v=Math.floor(start.y+dy*f);
        if (u===lastU && v===lastV) continue;
        lastU=u;lastV=v;
        const x=p.x+(q.x-p.x)*f,y=p.y+(q.y-p.y)*f;
        if (x>=box.left && x<box.right && y>=box.top && y<box.bottom && read(u,v)===1){
          bits[n]=1;ones++;length++;
          if (changed && !previous?.[n]) {added++;sumX+=x;}
        } else if (length) finish();
        n++;
      }
      finish();previous=bits;
      if (total) play(runs,total);
      const angle=Math.round(Math.atan2(q.y-p.y,q.x-p.x)*180/Math.PI);
      report(ones+"/"+n+" · "+angle+"°");
    }
    return {set,center,clear,scan,get active(){return enabled;}};
  }
  return {create};
})();
