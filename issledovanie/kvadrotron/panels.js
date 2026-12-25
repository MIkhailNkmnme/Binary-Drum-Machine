// Позиции хранятся относительно свободного места окна, отдельно для узкого экрана.
(()=>{
  'use strict';
  const host=document.getElementById('scale-squares-25');
  // 1 px разделитель, шаг 4, знак 16, ручки 32. Размер включает обе стороны рамки.
  const buttons=host.querySelector('#sq-buttons');
  const sizeKey='kvadrotron:buttons';
  try{
    const side=localStorage.getItem(sizeKey);
    if(['32','64','128'].includes(side))buttons.value=side;
  }catch{}
  function buttonSize(){
    host.dataset.buttons=buttons.value;
    host.style.setProperty('--button',buttons.value+'px');
  }
  buttonSize();
  buttons.onchange=()=>{
    buttonSize();
    try{localStorage.setItem(sizeKey,buttons.value)}catch{}
  };
  const icons={
    grid:'M1 1H15V15H1Z M1 6H15M1 10H15M6 1V15M10 1V15',
    top:'M2 7H14V15H2Z M8 0V5M5 2L8 5L11 2',
    side:'M7 2H15V14H7Z M0 8H5M2 5L5 8L2 11',
    space:'M8 1L15 5V12L8 15L1 12V5Z M1 5L8 8L15 5M8 8V15',
    layers:'M1 2H15M1 6H15M1 10H15M1 14H15',
    cross:'M6 1H10V6H15V10H10V15H6V10H1V6H6Z',
    'sq-home':'M3 7A6 6 0 1 1 4 13M3 2V7H8',
    'sq-undo':'M1 6H10A5 5 0 0 1 10 16M6 1L1 6L6 11',
    'sq-fit':'M1 6V1H6M10 1H15V6M15 10V15H10M6 15H1V10M5 11L8 5L11 11Z',
    'sq-edit':'M2 10L11 1L15 5L6 14L1 15Z M9 3L13 7',
    overview:'M1 1H10V10H1Z M6 6H15V15H6Z',
    back:'M8 2L2 8L8 14M2 8H15'
  };
  for(const b of host.querySelectorAll('button.btn')){
    if(b.id==='sq-enter')continue;
    const label=b.getAttribute('aria-label')||b.title||b.textContent;
    b.title=label;b.setAttribute('aria-label',label);
    const key=b.dataset.mode||b.dataset.shape||(b.hasAttribute('data-overview')?'overview':
      ['sq-back','sq-hide-overview'].includes(b.id)?'back':b.id);
    if(!icons[key]&&!b.dataset.layer)continue;
    const caption=document.createElement('span');
    caption.textContent=b.textContent;
    b.replaceChildren();
    if(b.dataset.layer){
      const n=document.createElement('b');
      n.textContent=b.dataset.layer;
      b.append(n);
    }else{
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
      svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');
      const path=document.createElementNS(ns,'path');
      path.setAttribute('d',icons[key]);svg.append(path);b.append(svg);
    }
    b.append(caption);
  }
  const fieldTitle=host.querySelector('.sq-field-title');
  const panels=[...host.querySelectorAll('.sq-panel')];
  const limit=n=>Math.max(0,Math.min(1,n));
  const compact=matchMedia('(max-width: 860px), (max-height: 530px)');
  let front=20;
  for(const panel of panels){
    const id=panel.dataset.panel;
    const handle=panel.querySelector('.sq-handle');
    const grip=panel.querySelector('.sq-grip');
    const toggle=panel.querySelector('.sq-toggle');
    const tray=panel.querySelector('.sq-tray');
    const key=()=> 'kvadrotron:panel:'+id+(compact.matches?':compact':':wide');
    const initial=()=>({
      x:Number(id==='settings'||id==='scale'),
      y:Number(id==='levels'||id==='scale'),
      closed:compact.matches||id==='settings'||(id==='levels'&&host.clientWidth<(host.querySelector('#sq-space').hidden?1100:1460))
    });
    let pos,drag;
    const area=()=>{
      const w=Math.max(0,host.clientWidth-panel.offsetWidth);
      const x=Math.round(w*pos.x);
      const top=x<fieldTitle.offsetLeft+fieldTitle.offsetWidth
        ?fieldTitle.offsetTop+fieldTitle.offsetHeight:0;
      return [w,Math.max(0,host.clientHeight-handle.offsetHeight-top),top];
    };
    function layout(){
      const [w,h,top]=area();
      // Координаты относятся только к заголовку, независимо от высоты содержимого.
      const above=Math.round(h*pos.y),below=h-above;
      const up=!pos.closed&&above>below&&tray.scrollHeight>below;
      panel.toggleAttribute('data-up',up);
      panel.style.maxHeight=(handle.offsetHeight+(up?above:below))+'px';
      panel.style.left=Math.round(w*pos.x)+'px';
      panel.style.top=up?'auto':(top+above)+'px';
      panel.style.bottom=up?below+'px':'auto';
      panel.style.right='auto';
    }
    function fold(){
      tray.hidden=pos.closed;
      if(!pos.headerAnchor){
        // Перенос сохранённых позиций из прежней системы координат.
        const [,h]=area();
        panel.style.maxHeight='100%';
        if(h&&!pos.closed)pos.y*=Math.max(0,h+handle.offsetHeight-panel.offsetHeight)/h;
        pos.headerAnchor=true;
      }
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
          pos={x:limit(data.x),y:limit(data.y),closed:!!data.closed,headerAnchor:!!data.headerAnchor};
      }catch{}
      fold();
    }
    function save(){try{localStorage.setItem(key(),JSON.stringify(pos))}catch{}}
    function move(x,y){
      const w=Math.max(0,host.clientWidth-panel.offsetWidth);
      if(w)pos.x=limit(x/w);
      const [,h,top]=area();
      if(h)pos.y=limit((y-top)/h);
      layout();
    }
    const raise=()=>panel.style.zIndex=String(++front);
    panel.addEventListener('pointerdown',raise);
    panel.addEventListener('focusin',raise);
    toggle.onclick=()=>{pos.closed=!pos.closed;fold();save()};
    handle.onpointerdown=e=>{
      if(toggle.contains(e.target))return;
      if(e.button!==0||drag)return;
      drag={id:e.pointerId,x:e.clientX-panel.offsetLeft,y:e.clientY-handle.getBoundingClientRect().top};
      handle.setPointerCapture(e.pointerId);
    };
    handle.onpointermove=e=>{
      if(drag?.id===e.pointerId)move(e.clientX-drag.x,e.clientY-drag.y);
    };
    handle.onlostpointercapture=()=>{drag=null;save()};
    grip.onkeydown=e=>{
      const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!v)return;
      e.preventDefault();
      const d=e.shiftKey?1:16;
      move(panel.offsetLeft+d*v[0],handle.getBoundingClientRect().top+d*v[1]);save();
    };
    handle.ondblclick=e=>{if(!toggle.contains(e.target)){pos=initial();fold();save()}};
    grip.onclick=e=>{if(e.detail===0)toggle.click()};
    load();
    compact.addEventListener('change',load);
    const observer=new ResizeObserver(layout);
    observer.observe(panel);observer.observe(host);observer.observe(fieldTitle);
  }
})();
