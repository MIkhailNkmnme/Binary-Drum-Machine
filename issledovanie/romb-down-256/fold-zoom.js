// Keep the exported canvas at its original resolution. Only the visible
// cells need a text overlay, even at 48 CSS pixels per cell.
function foldZoom(plane,wrap,picture,nav,read,background,getGuides,slide,positionStrip) {
  const tools=document.createElement('div');
  tools.className='fold-zoom choices';
  tools.innerHTML=`<button id="foldLess" aria-label="Отдалить">−</button>
    <button id="foldHome" title="Вписать рисунок целиком">Вписать</button>
    <button id="foldMore" aria-label="Приблизить">+</button>`;
  nav.append(tools);
  const labels=document.createElement('canvas');
  labels.className='fold-digits';
  labels.setAttribute('aria-hidden','true');
  plane.append(labels);
  const ctx=labels.getContext('2d');
  let fit=1,unit=1,dx=0,dy=0,w=0,h=0,x=0,y=0,drag=null;
  const clamp=(a,b)=>Math.max(-b,Math.min(b,a));
  function digits() {
    const guides=getGuides(),map=!!plane.closest('.phase-map');
    labels.hidden=(map || unit<12) && !guides;
    if(labels.hidden) return;
    const W=plane.clientWidth,H=plane.clientHeight,ratio=window.devicePixelRatio||1;
    if(labels.width!==Math.round(W*ratio)) labels.width=Math.round(W*ratio);
    if(labels.height!==Math.round(H*ratio)) labels.height=Math.round(H*ratio);
    ctx.setTransform(ratio,0,0,ratio,0,0);
    ctx.clearRect(0,0,W,H);
    if(guides) guides(ctx,x,y,unit,W,H);
    if(map || unit<12)return;
    ctx.font='bold '+Math.floor(unit*.78)+'px monospace';
    ctx.textAlign='center';ctx.textBaseline='middle';
    const pixels=read(),empty=background();
    const endY=Math.min(h,Math.ceil((H-y)/unit)),endX=Math.min(w,Math.ceil((W-x)/unit));
    for(let j=Math.max(0,Math.floor(-y/unit));j<endY;j++) {
      for(let i=Math.max(0,Math.floor(-x/unit));i<endX;i++) {
        const word=pixels[j*w+i];
        if(!word || word===empty) continue;
        const bit=word&0x808080;
        ctx.fillStyle=bit?'#031019':'#c4e6f3';
        ctx.fillText(bit?'1':'0',x+(i+.5)*unit,y+(j+.5)*unit+.5);
      }
    }
  }
  function layout() {
    const W=plane.clientWidth,H=plane.clientHeight;
    // The empty margins at fit size must not force a recenter on the first wheel ticks.
    dx=clamp(dx,(unit-fit)*w/2);
    dy=clamp(dy,(unit-fit)*h/2);
    x=(W-unit*w)/2+dx;y=(H-unit*h)/2+dy;
    Object.assign(wrap.style,{left:x+'px',top:y+'px',width:w*unit+'px',height:h*unit+'px'});
    plane.classList.toggle('zoomed',unit>fit);
    $('foldHome').textContent=unit===fit?'Вписать':'Вписать · '+Math.round(unit*100)+'%';
    $('foldLess').disabled=unit===fit;
    $('foldMore').disabled=unit>=48;
    if(plane.classList.contains("with-strip"))positionStrip();
    digits();
  }
  function zoom(sign,clientX,clientY) {
    const b=plane.getBoundingClientRect();
    const next=sign===0?fit:Math.max(fit,Math.min(48,unit*(sign>0?1.35:1/1.35)));
    const factor=next/unit;
    dx=dx*factor+(clientX==null?0:clientX-b.left-plane.clientWidth/2)*(1-factor);
    dy=dy*factor+(clientY==null?0:clientY-b.top-plane.clientHeight/2)*(1-factor);
    unit=next;
    layout();
  }
  plane.addEventListener('wheel',event=>{
    const horizontal=event.shiftKey || Math.abs(event.deltaX)>Math.abs(event.deltaY);
    if(horizontal && !event.ctrlKey && slide(event.deltaX || event.deltaY)){
      event.preventDefault();return;
    }
    if(!event.deltaY) return;
    event.preventDefault();
    zoom(-Math.sign(event.deltaY),event.clientX,event.clientY);
  },{passive:false});
  $('foldMore').onclick=()=>zoom(1);
  $('foldLess').onclick=()=>zoom(-1);
  $('foldHome').onclick=()=>zoom(0);
  plane.ondblclick=event=>{event.preventDefault();$('twoPlay').click();};
  plane.onpointerdown=event=>{
    if(event.button!==0 || (unit<=fit && !plane.classList.contains("with-strip")) || !event.isPrimary) return;
    drag={id:event.pointerId,x:event.clientX,y:event.clientY,dx,dy};
  };
  plane.onpointermove=event=>{
    if(drag?.id!==event.pointerId) return;
    const mx=event.clientX-drag.x,my=event.clientY-drag.y;
    if(!plane.hasPointerCapture(drag.id)) {
      if(Math.abs(mx)+Math.abs(my)<4)return;
      plane.setPointerCapture(drag.id);
    }
    if(unit<=fit && slide(-mx)){
      drag.x=event.clientX;drag.y=event.clientY;return;
    }
    dx=drag.dx+mx;dy=drag.dy+my;
    layout();
  };
  plane.onpointerup=plane.onpointercancel=plane.onlostpointercapture=()=>{drag=null;};
  plane.onpointerleave=()=>{if(drag && !plane.hasPointerCapture(drag.id)) drag=null;};
  function resize(width,height) {
    const scale=Math.min(plane.clientWidth/width,plane.clientHeight/height);
    if(!scale)return;
    const reset=width!==w || height!==h || unit===fit;
    w=width;h=height;
    fit=scale<1?scale:Math.floor(scale);
    unit=reset?fit:Math.max(unit,fit);
    layout();
  }
  return {resize,digits,get scale(){return unit;},reset:()=>zoom(0)};
}
