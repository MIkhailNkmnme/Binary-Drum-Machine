// Позиции хранятся относительно свободного места окна, отдельно для узкого экрана.
(()=>{
  'use strict';
  const host=document.getElementById('scale-squares-25');
  // 1 px разделитель, шаг 4, знак 16, ручки 32. Размер включает обе стороны рамки.
  const buttons=host.querySelector('#sq-buttons');
  const sizeKey='kvadrotron:buttons';
  try{
    const side=kvCatalog.initial?.buttons??localStorage.getItem(sizeKey);
    if(['16','32','64','128'].includes(side))buttons.value=side;
  }catch{}
  function buttonSize(){
    host.dataset.buttons=buttons.value;
    host.style.setProperty('--button',buttons.value+'px');
  }
  buttonSize();
  buttons.onchange=()=>{
    buttonSize();
    if(!kvCatalog.initial)try{localStorage.setItem(sizeKey,buttons.value)}catch{}
  };
  const square='M1 1H15V15H1Z',hourglass='M1 2H15L1 14H15Z';
  const icons={
    edge:'M1 14L8 2L15 14ZM8 2V14',
    iso:'M8 1L14 4.5V11.5L8 15L2 11.5V4.5ZM2 4.5L8 8L14 4.5M8 8V15',
    xdown:hourglass,xup:hourglass,
    diamond:'M8 1L15 8L8 15L1 8Z',
    'sq-axes':'M1 15L8 8H15M13 6L15 8L13 10M8 8V1M6 3L8 1L10 3M1 12V15H4',
    grid:'M1 1H15V15H1Z M1 6H15M1 10H15M6 1V15M10 1V15',
    top:square,bottom:square,side:square,right:square,front:square,rear:square,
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
  const halves={
    front:'M1 1L15 15H1Z',rear:'M1 1H15V15Z',
    side:'M1 1H8V15H1Z',right:'M8 1H15V15H8Z',
    top:'M1 1H15V8H1Z',bottom:'M1 8H15V15H1Z',
    diamond:'M1 8L8 1L15 8Z',
    xdown:'M1 14L8 8L15 14Z',xup:'M1 2H15L8 8Z'
  };
  function buttonIcon(key){
    const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');
    svg.setAttribute('viewBox','0 0 16 16');svg.setAttribute('aria-hidden','true');
    const path=document.createElementNS(ns,'path');
    path.setAttribute('d',icons[key]);svg.append(path);
    if(halves[key]){
      path.setAttribute('fill',key==='diamond'?'#ffdc98':'var(--c,#c6e1ff)');
      path.setAttribute('stroke-linejoin','round');
      const half=document.createElementNS(ns,'path');
      half.setAttribute('d',halves[key]);
      half.setAttribute('fill','#000');half.setAttribute('stroke','none');
      if(key==='diamond')half.classList.add('sq-diamond-half');
      svg.append(half);
    }
    return svg;
  }
  for(const b of host.querySelectorAll('button.btn')){
    if(b.id==='sq-enter')continue;
    const label=b.getAttribute('aria-label')||b.textContent;
    b.setAttribute('aria-label',label);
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
    }else b.append(buttonIcon(key));
    b.append(caption);
    if(b.dataset.alternate){
      const alt=b.dataset.alternate,icon=buttonIcon(alt==='back'?'rear':alt);
      const text=document.createElement('span');
      text.textContent=b.dataset.altText;
      icon.classList.add('sq-alt');text.classList.add('sq-alt');
      b.append(icon,text);
    }
  }
  // Одна подпись вне прокручиваемой панели. Длинные пояснения остаются в aria-label.
  const caption=document.createElement('span');
  caption.id='sq-button-name';caption.hidden=true;caption.setAttribute('aria-hidden','true');
  const shortNames={
    'sq-axes':'Оси X, Y, Z','sq-pan':'Перемещение','sq-zen':'Дзен','sq-factor':'Масштаб',
    'sq-lock':'Фиксация','sq-branch-add':'Пирамида от куба','sq-branch-undo':'Убрать пирамиду',
    'sq-part-save':'Сохранить в каталог','sq-part-reset':'Сбросить сдвиг','sq-cut-face':'Срез по грани',
    'sq-share':'Скопировать ссылку','sq-row-all':'Все ряды','sq-fit':'Целиком','sq-edit':'Правка'
  };
  function buttonName(b){
    const label=(b.getAttribute('aria-label')||b.textContent).trim().replace(/\s+/g,' ');
    if(shortNames[b.id])return shortNames[b.id];
    if(b.dataset.alternate)return label.split(' · ')[0];
    if(b.dataset.shape||b.dataset.mapLayout)return b.textContent.trim();
    if(b.closest('#sq-axis-planes'))return label.split(' · ').slice(0,2).join(' · ');
    if(b.closest('#sq-corner'))return label.match(/«([^»]+)»/)?.[1]||label;
    if(b.dataset.direction||b.dataset.face||b.closest('.sq-choices'))return label;
    return label.split(' · ')[0];
  }
  let namedButton=null;
  function hideName(){
    namedButton=null;caption.hidden=true;
  }
  function showName(b){
    if(!b||b===namedButton)return;
    const text=buttonName(b);
    if(!text)return;
    namedButton=b;
    const parent=b.closest('dialog')||host;
    if(caption.parentNode!==parent)parent.append(caption);
    caption.textContent=text;caption.hidden=false;
    caption.style.borderColor=getComputedStyle(b).getPropertyValue('--c')||'#8fbada';
    const r=b.getBoundingClientRect(),w=caption.offsetWidth,h=caption.offsetHeight;
    const width=document.documentElement.clientWidth,height=document.documentElement.clientHeight;
    // От каждого угла идём наружу. Предпочитаем сторону со свободным местом.
    const left=r.left-w-4,right=r.right+4,up=r.top-h-3,down=r.bottom+3;
    const xs=r.left>width-r.right?[left,right]:[right,left];
    const ys=r.top>height-r.bottom?[up,down]:[down,up];
    const x=xs.find(v=>v>=3&&v+w<=width-3)??Math.min(width-w-3,Math.max(3,r.left));
    const y=ys.find(v=>v>=3&&v+h<=height-3)??Math.max(3,Math.min(height-h-3,r.top));
    caption.style.left=x+'px';caption.style.top=y+'px';
  }
  host.addEventListener('pointerover',e=>{
    if(e.pointerType!=='touch'&&!e.buttons)showName(e.target.closest('button'));
  },true);
  host.addEventListener('pointerout',e=>{
    if(namedButton&&!namedButton.contains(e.relatedTarget))hideName();
  },true);
  host.addEventListener('focusin',e=>{
    if(e.target.matches('button:focus-visible'))showName(e.target);
  });
  for(const event of ['pointerdown','pointercancel','focusout','scroll','click','close'])
    host.addEventListener(event,hideName,true);
  window.addEventListener('resize',hideName);
  window.addEventListener('blur',hideName);
  window.addEventListener('keydown',hideName,true);
  // Списки хранят значения и прежние обработчики. Все варианты видны одновременно.
  const captions={
    'sq-step':['½ стороны','Без перекр.','Свой шаг'],
    'sq-rule':['Хотя бы 1','Нечёт.','≥ ½'],
    'color-mode':['Исходная','ЧБ-серая','Своя'],
    'color-board':['1 · Нечёт.','2 · Чёт.']
  };
  for(const field of host.querySelectorAll('#controls-settings select')){
    const label=field.labels[0],id=field.id;
    const title=id==='columns-256'?'Столбцы':label.firstChild.textContent.trim();
    const group=document.createElement('div'),heading=document.createElement('span');
    const row=document.createElement('div');
    group.className='sq-setting';
    group.hidden=label.hidden;
    group.setAttribute('role','group');
    group.setAttribute('aria-label',title);
    heading.className='sq-setting-name';heading.textContent=title;
    row.className='sq-choices';
    const range=id==='rows-256'||id==='columns-256';
    row.toggleAttribute('data-range',range);
    row.toggleAttribute('data-wide',!!captions[id]);
    label.replaceWith(group);
    field.hidden=true;
    group.append(heading,field,row);
    function populate(){
     row.replaceChildren();
     for(const [i,option] of Array.from(field.options).entries()){
      const button=document.createElement('button');
      button.type='button';button.className='btn';
      button.setAttribute('aria-label',title+' · '+option.text);
      button.textContent=captions[id]?.[i]??(id==='color-size'?option.value:
        range?option.text.replace('–','–\n'):option.text);
      button.onclick=()=>{
        if(field.selectedIndex===i)return;
        field.selectedIndex=i;
        field.dispatchEvent(new Event('change',{bubbles:true}));
      };
      row.append(button);
     }
    }
    populate();
    if(range)host.addEventListener('rangeschange',populate);
    const sync=()=>Array.from(row.children).forEach((button,i)=>{
      button.setAttribute('aria-pressed',String(i===field.selectedIndex));
    });
    field.addEventListener('change',sync);
    if(range)host.addEventListener('positionsync',sync);
    sync();
  }
  const fieldTitle=host.querySelector('.sq-field-title');
  const panels=[...host.querySelectorAll('.sq-panel')];
  const limit=n=>Math.max(0,Math.min(1,n));
  const compact=matchMedia('(max-width: 1080px), (max-height: 530px)');
  const corner=host.querySelector('#sq-corner'),gear=host.querySelector('#sq-gear');
  const rail=host.querySelector('#sq-rail');
  const edges=['right','left','top','bottom'],edgeKey='kvadrotron:rail-edge';
  let edge='right';
  try{
    const preferred=kvCatalog.initial?.panels?.rail??localStorage.getItem(edgeKey);
    if(edges.includes(preferred))edge=preferred;
  }catch{}
  const railWidth=side=>edge===side?rail.offsetWidth+6:0;
  const topRail=()=>edge==='top'?rail.offsetTop+rail.offsetHeight+4:0;
  const bottomRail=()=>edge==='bottom'?host.clientHeight-rail.offsetTop+4:0;
  function positionRail(){
    host.dataset.rail=edge;
    kvCatalog.positions.rail=edge;
    const left=(host.clientWidth-rail.offsetWidth)/2;
    const header=Math.max(left<fieldTitle.offsetLeft+fieldTitle.offsetWidth?fieldTitle.offsetTop+fieldTitle.offsetHeight:0,
      host.clientWidth-left>corner.offsetLeft?corner.offsetTop+corner.offsetHeight:0);
    host.style.setProperty('--rail-head',header+'px');
    host.style.setProperty('--rail-clear',topRail()+'px');
  }
  positionRail();
  const fieldPanel=host.querySelector('[data-panel="scale"]');
  const portrait=()=>host.clientWidth<=host.clientHeight;
  const bottomViews=()=>portrait()||Number(buttons.value)>32;
  const topPanels=panels.filter(p=>['levels','build','section'].includes(p.dataset.panel));
  const docked=p=>!p.hidden&&p.hasAttribute('data-docked');
  function fieldInsets(){
    const views=panels.find(p=>p.dataset.panel==='views');
    const top=Math.max(topRail(),corner.offsetTop+corner.offsetHeight+4,
      ...topPanels.map(p=>docked(p)?p.offsetTop+p.offsetHeight+6:0));
    const dockedViews=!views.hidden&&views.hasAttribute('data-docked');
    const lower=Math.max(bottomRail(),bottomViews()&&dockedViews?host.clientHeight-views.offsetTop+6:8);
    const right=!bottomViews()&&dockedViews?host.clientWidth-views.offsetLeft+6:railWidth('right');
    const room=host.clientHeight-top-lower;
    host.style.setProperty('--field-top',(room>=64?top:0)+'px');
    host.style.setProperty('--field-bottom',(room>=64?lower:0)+'px');
    host.style.setProperty('--field-left',railWidth('left')+'px');
    host.style.setProperty('--field-right',(right<host.clientWidth/2?right:38)+'px');
  }
  let insetFrame;
  function refreshInsets(){
    if(!insetFrame)insetFrame=requestAnimationFrame(()=>{insetFrame=0;fieldInsets()});
  }
  function arrangeRail(){
    positionRail();
    host.dispatchEvent(new Event('railchange'));
    refreshInsets();
  }
  host.addEventListener('cyclerail',()=>{
    edge=edges[(edges.indexOf(edge)+1)%edges.length];
    if(!kvCatalog.initial)try{localStorage.setItem(edgeKey,edge)}catch{}
    arrangeRail();
  });
  const railObserver=new ResizeObserver(arrangeRail);
  for(const el of [host,rail,corner,fieldTitle])railObserver.observe(el);
  let front=20;
  for(const panel of panels){
    const id=panel.dataset.panel;
    const topIndex=topPanels.indexOf(panel),topPanel=topIndex>=0;
    const headerless=!panel.querySelector('.sq-handle');
    const handle=headerless?panel:panel.querySelector('.sq-handle');
    const grip=panel.querySelector('.sq-grip');
    const visibility=host.querySelector('#sq-'+id+'-toggle');
    if(visibility){
      // Рамку получает только связанный элемент, а не тот, под которым указатель.
      for(const [source,target] of [[visibility,panel],[panel,visibility]]){
        const clear=()=>target.removeAttribute('data-linked');
        source.addEventListener('pointerenter',e=>{
          if(e.pointerType!=='touch')target.setAttribute('data-linked','');
        });
        source.addEventListener('pointerleave',clear);
        source.addEventListener('pointercancel',clear);
        window.addEventListener('blur',clear);
      }
    }
    const toggle=panel.querySelector('.sq-toggle');
    const tray=panel.querySelector('.sq-tray');
    // Прежние координаты остаются в отдельном ключе. Новые запоминаются после перетаскивания.
    const key=()=> 'kvadrotron:panel:layout2:'+id+(compact.matches?(portrait()?':portrait':':landscape'):':wide');
    const initial=()=>({
      x:1,y:id==='scale'?1:0,docked:headerless,
      closed:!headerless&&compact.matches
    });
    function dock(){
      const free=host.clientWidth-panel.offsetWidth;
      const height=host.clientHeight-bottomRail();
      let x,y;
      if(topPanel){
        // Центр поля с учётом полосы сборки слева.
        const right=corner.offsetLeft-panel.offsetWidth-6;
        x=Math.max(0,Math.min(Math.round(free/2)+32,right));
        const titleEnd=fieldTitle.offsetLeft+fieldTitle.offsetWidth;
        y=6+(x<titleEnd?fieldTitle.offsetTop+fieldTitle.offsetHeight:0);
        if(right<0||x<titleEnd){
          y=Math.max(y,corner.offsetTop+corner.offsetHeight+4);
          x=Number(buttons.value)>32?0:Math.max(0,Math.round(free/2));
        }
        for(const previous of topPanels.slice(0,topIndex)){
          if(docked(previous))y=Math.max(y,previous.offsetTop+previous.offsetHeight+4);
        }
      }else if(compact.matches&&bottomViews()){
        x=Math.max(0,free-(Number(buttons.value)>32?38:6));
        const overlaps=fieldPanel.offsetLeft+fieldPanel.offsetWidth>=x&&fieldPanel.offsetLeft<x+panel.offsetWidth;
        const bottom=fieldPanel.hidden?0:overlaps
          ?Math.max(32,Math.min(fieldPanel.offsetHeight,height-fieldPanel.offsetTop)):32;
        y=Math.max(0,height-panel.offsetHeight-bottom-8);
      }else{
        x=Math.max(0,free-railWidth('right')-(compact.matches?0:26));
        y=Math.max(0,Math.round((height-panel.offsetHeight)/2));
      }
      y=Math.max(topRail(),y);
      panel.style.left=x+'px';
      panel.style.top=y+'px';
      panel.style.right=panel.style.bottom='auto';
      let maxH=height-y;
      if(topPanel){
        if(compact.matches)maxH=Math.min(maxH,Math.max(72,maxH-Math.min(height*.32,Number(buttons.value)+148)));
        const below=topPanels.slice(topIndex+1).filter(docked).length;
        if(below)maxH=Math.floor((maxH-4*below)/(1+below));
      }
      panel.style.maxHeight=Math.max(0,maxH)+'px';
    }
    let pos,drag;
    const area=()=>{
      const w=Math.max(0,host.clientWidth-panel.offsetWidth);
      const x=Math.round(w*pos.x);
      const top=Math.max(topRail(),id==='settings'||x+panel.offsetWidth>corner.offsetLeft?corner.offsetTop+corner.offsetHeight+2:0,
        x<fieldTitle.offsetLeft+fieldTitle.offsetWidth?fieldTitle.offsetTop+fieldTitle.offsetHeight:0);
      return [w,Math.max(0,host.clientHeight-bottomRail()-handle.offsetHeight-top),top];
    };
    function layout(){
      if(panel.hidden)return;
      if(headerless){
        panel.toggleAttribute('data-docked',!!pos.docked);
        refreshInsets();
      }
      if(pos.docked){dock();return}
      if(headerless){
        const [w,,top]=area();
        panel.style.maxHeight='calc(100% - '+(top+bottomRail())+'px)';
        panel.style.left=Math.round(w*pos.x)+'px';
        panel.style.top=(top+Math.round(pos.y*Math.max(0,host.clientHeight-bottomRail()-panel.offsetHeight-top)))+'px';
        panel.style.right=panel.style.bottom='auto';
        return;
      }
      const [w,h,top]=area();
      // Координаты относятся только к заголовку, независимо от высоты содержимого.
      const above=Math.round(h*pos.y),below=h-above;
      const up=!pos.closed&&above>below&&tray.scrollHeight>below;
      panel.toggleAttribute('data-up',up);
      panel.style.maxHeight=(handle.offsetHeight+(up?above:below))+'px';
      panel.style.left=Math.round(w*pos.x)+'px';
      panel.style.top=up?'auto':(top+above)+'px';
      panel.style.bottom=up?(below+bottomRail())+'px':'auto';
      panel.style.right='auto';
    }
    function fold(){
      if(visibility){
        // Поле можно свернуть до заголовка и отдельно убрать целиком.
        const hidden=visibility.hidden||(headerless?pos.closed:!!pos.hidden);
        panel.hidden=hidden;
        visibility.setAttribute('aria-expanded',String(!hidden));
        visibility.setAttribute('aria-label',(hidden?'Показать':'Скрыть')+' группу «'+panel.getAttribute('aria-label')+'»');
        if(headerless){layout();refreshInsets();return}
      }
      if(id==='settings'){
        panel.hidden=pos.closed;
        gear.setAttribute('aria-expanded',String(!pos.closed));
        layout();return;
      }
      tray.hidden=pos.closed;
      toggle.textContent=pos.closed?'+':'−';
      toggle.setAttribute('aria-expanded',String(!pos.closed));
      toggle.setAttribute('aria-label',(pos.closed?'Развернуть':'Свернуть')+' группу «'+panel.getAttribute('aria-label')+'»');
      layout();
    }
    function load(){
      pos=initial();
      try{
        const data=kvCatalog.initial?kvCatalog.initial.panels?.[id]:JSON.parse(localStorage.getItem(key()));
        if(data&&Number.isFinite(data.x)&&Number.isFinite(data.y))
          pos={x:limit(data.x),y:limit(data.y),closed:!!data.closed,hidden:!!data.hidden,docked:headerless&&data.docked===true};
      }catch{}
      if(id==='settings')pos.closed=panel.hidden;
      kvCatalog.positions[id]=pos;
      fold();
    }
    function save(){
      kvCatalog.positions[id]=pos;
      if(!kvCatalog.initial)try{localStorage.setItem(key(),JSON.stringify(pos))}catch{}
    }
    function move(x,y){
      pos.docked=false;
      const w=Math.max(0,host.clientWidth-panel.offsetWidth);
      if(w)pos.x=limit(x/w);
      const [,h,top]=area();
      if(h)pos.y=limit((y-top)/h);
      layout();
    }
    const raise=()=>panel.style.zIndex=String(++front);
    panel.addEventListener('pointerdown',raise);
    panel.addEventListener('focusin',raise);
    if(id==='settings'){
      gear.onclick=()=>{
        pos.closed=!pos.closed;fold();
        (pos.closed?gear:toggle).focus({preventScroll:true});
      };
      toggle.onclick=()=>gear.click();
      window.addEventListener('keydown',e=>{
        if(e.key==='Escape'&&!panel.hidden&&!host.querySelector('#sq-catalog').open&&e.target.id!=='color-hex'){
          e.preventDefault();e.stopPropagation();gear.click();
        }
      },true);
    }else if(toggle)toggle.onclick=()=>{pos.closed=!pos.closed;fold();save()};
    if(visibility)visibility.onclick=()=>{
      if(headerless)pos.closed=!pos.closed;
      else pos.hidden=!pos.hidden;
      fold();save();
    };
    let moved=false;
    if(headerless)panel.addEventListener('click',e=>{
      if(moved&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
      moved=false;
    },true);
    handle.onpointerdown=e=>{
      if(topPanel&&(!e.target.closest('.sq-options,#sq-row-all')||e.target.closest('input'))){moved=false;return}

      if(toggle?.contains(e.target)||e.target.closest('a'))return;
      if(e.button!==0||drag)return;
      moved=false;
      drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX-panel.offsetLeft,y:e.clientY-handle.getBoundingClientRect().top};
      const target=headerless?e.target.closest('button,label')||panel:handle;
      target.setPointerCapture(e.pointerId);
    };
    handle.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      if(headerless&&e.pointerType==='touch'&&!moved){
        const horizontal=Math.abs(e.clientX-drag.startX)>=Math.abs(e.clientY-drag.startY);
        if(e.target.id!=='sq-row-all'&&tray.hasAttribute(horizontal?'data-scroll-x':'data-scroll-y'))return;
      }
      if(headerless&&!moved&&Math.hypot(e.clientX-drag.startX,e.clientY-drag.startY)<5)return;
      moved=true;
      move(e.clientX-drag.x,e.clientY-drag.y);
    };
    handle.onlostpointercapture=()=>{drag=null;if(moved)save()};
    (grip||panel).onkeydown=e=>{
      if(headerless&&(!e.altKey||e.target.closest('input')))return;
      const v={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!v)return;
      e.preventDefault();
      const d=e.shiftKey?1:16;
      move(panel.offsetLeft+d*v[0],handle.getBoundingClientRect().top+d*v[1]);save();
    };
    if(!headerless)handle.ondblclick=e=>{if(!toggle.contains(e.target)){pos=initial();fold();save()}};
    if(grip)grip.onclick=e=>{if(e.detail===0)toggle.click()};
    load();
    if(id==='section')new MutationObserver(fold).observe(visibility,{attributes:true,attributeFilter:['hidden']});
    compact.addEventListener('change',load);
    matchMedia('(orientation:portrait)').addEventListener('change',()=>{if(compact.matches)load()});
    const observer=new ResizeObserver(()=>{
      layout();
      if(headerless){
        tray.toggleAttribute('data-scroll-x',tray.scrollWidth>tray.clientWidth);
        tray.toggleAttribute('data-scroll-y',tray.scrollHeight>tray.clientHeight);
      }
    });
    observer.observe(panel);observer.observe(host);observer.observe(fieldTitle);
    if(headerless)observer.observe(tray.firstElementChild);
    host.addEventListener('railchange',layout);
    if(id==='views')observer.observe(fieldPanel);
    if(topPanel){
      observer.observe(corner);
      const watchDock=new MutationObserver(layout);
      for(const [index,sibling] of topPanels.entries()){
        if(index===topIndex)continue;
        if(index<topIndex)observer.observe(sibling);
        watchDock.observe(sibling,{attributes:true,attributeFilter:['hidden','data-docked']});
      }
    }
  }
})();
