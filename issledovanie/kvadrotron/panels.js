// Позиции хранятся относительно свободного места окна, отдельно для узкого экрана.
(()=>{
  'use strict';
  const host=document.getElementById('scale-squares-25');
  const panels=[...host.querySelectorAll('.sq-panel')];
  const limit=n=>Math.max(0,Math.min(1,n));
  const compact=matchMedia('(max-width: 860px), (max-height: 530px)');
  let front=20;
  for(const panel of panels){
    const id=panel.dataset.panel;
    const grip=panel.querySelector('.sq-grip');
    const toggle=panel.querySelector('.sq-toggle');
    const tray=panel.querySelector('.sq-tray');
    const key=()=> 'kvadrotron:panel:'+id+(compact.matches?':compact':':wide');
    const initial=()=>({
      x:Number(id==='settings'||id==='scale'),
      y:Number(id==='levels'||id==='scale'),
      closed:compact.matches||id==='settings'||(id==='levels'&&host.clientWidth<1100)
    });
    let pos,drag;
    const area=()=>[Math.max(0,host.clientWidth-panel.offsetWidth-12),Math.max(0,host.clientHeight-panel.offsetHeight-12)];
    function layout(){
      const [w,h]=area();
      panel.style.left=(6+Math.round(w*pos.x))+'px';
      panel.style.top=(6+Math.round(h*pos.y))+'px';
      panel.style.right=panel.style.bottom='auto';
    }
    function fold(){
      tray.hidden=pos.closed;
      panel.toggleAttribute('data-closed',pos.closed);
      toggle.textContent=pos.closed?'+':'−';
      toggle.setAttribute('aria-expanded',String(!pos.closed));
      toggle.title=(pos.closed?'Развернуть':'Свернуть')+' группу «'+panel.getAttribute('aria-label')+'»';
      toggle.setAttribute('aria-label',toggle.title);
      layout();
    }
    function load(){
      pos=initial();
      try{
        const data=JSON.parse(localStorage.getItem(key()));
        if(data&&Number.isFinite(data.x)&&Number.isFinite(data.y))
          pos={x:limit(data.x),y:limit(data.y),closed:!!data.closed};
      }catch{}
      fold();
    }
    function save(){try{localStorage.setItem(key(),JSON.stringify(pos))}catch{}}
    function move(x,y){
      const [w,h]=area();
      if(w)pos.x=limit((x-6)/w);
      if(h)pos.y=limit((y-6)/h);
      layout();
    }
    const raise=()=>panel.style.zIndex=String(++front);
    panel.addEventListener('pointerdown',raise);
    panel.addEventListener('focusin',raise);
    toggle.onclick=()=>{pos.closed=!pos.closed;fold();save()};
    grip.onpointerdown=e=>{
      if(e.button!==0||drag)return;
      drag={id:e.pointerId,x:e.clientX-panel.offsetLeft,y:e.clientY-panel.offsetTop};
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove=e=>{
      if(drag?.id===e.pointerId)move(e.clientX-drag.x,e.clientY-drag.y);
    };
    grip.onlostpointercapture=()=>{drag=null;save()};
    grip.onkeydown=e=>{
      const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!v)return;
      e.preventDefault();
      const d=e.shiftKey?1:16;
      move(panel.offsetLeft+d*v[0],panel.offsetTop+d*v[1]);save();
    };
    grip.ondblclick=()=>{pos=initial();fold();save()};
    grip.onclick=e=>{if(e.detail===0)toggle.click()};
    load();
    compact.addEventListener('change',load);
    const observer=new ResizeObserver(layout);
    observer.observe(panel);observer.observe(host);
  }
})();
