// Позиции хранятся относительно свободного места окна, отдельно для узкого экрана.
(()=>{
  'use strict';
  const host=document.getElementById('scale-squares-25');
  // 1 px разделитель, шаг 4, знак 16, ручки 32. Размер включает обе стороны рамки.
  const buttons=host.querySelector('#sq-buttons');
  const sizeKey=kvCatalog.namespace+'buttons';
  try{
    const side=kvCatalog.start?.buttons??localStorage.getItem(sizeKey);
    if(['16','32','64','128'].includes(side))buttons.value=side;
  }catch{}
  function buttonSize(){
    host.dataset.buttons=buttons.value;
    host.style.setProperty('--button',buttons.value+'px');
    host.style.setProperty('--view-size',buttons.value+'px');
  }
  buttonSize();
  buttons.onchange=()=>{
    buttonSize();
    if(!kvCatalog.initial)try{localStorage.setItem(sizeKey,buttons.value)}catch{}
    host.dispatchEvent(new Event('settingchange'));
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
    'sq-redo':'M15 6H6A5 5 0 0 0 6 16M10 1L15 6L10 11',
    'sq-fit':'M1 6V1H6M10 1H15V6M15 10V15H10M6 15H1V10M5 11L8 5L11 11Z',
    'sq-edit':'M2 10L11 1L15 5L6 14L1 15Z M9 3L13 7',
    overview:'M1 1H10V10H1Z M6 6H15V15H6Z',
    back:'M8 2L2 8L8 14M2 8H15'
  };
  const halves={
    edge:'M1 14L8 2V14Z',iso:'M8 1V15L2 11.5V4.5Z',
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
      if(key==='edge'||key==='iso'){
        half.classList.add('sq-direction-half');
        const outline=path.cloneNode();
        outline.setAttribute('fill','none');
        svg.append(outline);
      }
    }
    return svg;
  }
  for(const b of host.querySelectorAll('button.btn')){
    if(b.id==='sq-enter')continue;
    const label=b.getAttribute('aria-label')||b.textContent;
    b.setAttribute('aria-label',label);
    const key=b.dataset.mode||b.dataset.shape||(b.hasAttribute('data-overview')?'overview':
      ['sq-back','sq-hide-overview'].includes(b.id)?'back':b.id);
    if(!icons[key])continue;
    const caption=document.createElement('span');
    caption.textContent=b.textContent;
    b.replaceChildren();
    b.append(buttonIcon(key),caption);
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
    'sq-scale-toggle':'Таблица','sq-axes':'Оси X, Y, Z','sq-pan':kvCatalog.classic?'Сдвиг поля · Shift — перенос кнопки':'Перемещение','sq-zen':'Дзен','sq-factor':'Масштаб',
    'sq-branch-add':'Пирамида от куба','sq-branch-undo':'Убрать пирамиду',
    'sq-part-save':'Сохранить в каталог','sq-part-reset':'Сбросить сдвиг','sq-cut-face':'Срез по грани',
    'sq-share':'Скопировать ссылку','sq-row-all':'Все ряды','sq-fit':'Целиком','sq-edit':'Правка'
  };
  function buttonName(b){
    const label=(b.getAttribute('aria-label')||b.textContent).trim().replace(/\s+/g,' ');
    if(shortNames[b.id])return shortNames[b.id];
    if(b.dataset.alternate)return label.split(' · ')[0];
    if(b.dataset.shape==='single')return '3D из таблицы';
    if(b.dataset.shape==='cross103')return 'Квадротрон 0.103 · Крест на центральных осях';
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
    if(b.id==='sq-grow'&&canHover.matches||b.closest('#sq-fill-menu'))return;
    if(b.hasAttribute('data-fill-source')&&!host.hasAttribute('data-table')&&b.getAttribute('aria-pressed')!=='false')return;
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
  // Квадрат палитры не сдвигает ползунок. На сенсорном экране он остаётся в ряду.
  const grow=host.querySelector('#sq-grow'),growUI=grow.parentElement,swatch=host.querySelector('#sq-grow-tint');
  const canHover=matchMedia('(hover:hover)');
  let swatchTimer=0;
  function placeSwatch(){
    if(!canHover.matches||!growUI.hasAttribute('data-swatch'))return;
    const r=grow.getBoundingClientRect(),size=swatch.offsetWidth;
    if(!r.width||!size)return;
    const corners=[[r.right,r.top-size],[r.right,r.bottom],[r.left-size,r.top-size],[r.left-size,r.bottom]];
    const fits=corners.filter(([x,y])=>x>=0&&y>=0&&x+size<=host.clientWidth&&y+size<=host.clientHeight);
    const [x,y]=fits.find(([x,y])=>{
      const hit=document.elementFromPoint(x+size/2,y+size/2);
      return hit===swatch||!hit?.closest('button,input,.sq-panel');
    })||fits[0]||[r.left,r.top>=size?r.top-size:r.bottom];
    swatch.style.left=x+'px';swatch.style.top=y+'px';
  }
  function showSwatch(){
    clearTimeout(swatchTimer);
    growUI.setAttribute('data-swatch','');placeSwatch();
  }
  function hideSwatch(){
    clearTimeout(swatchTimer);
    swatchTimer=setTimeout(()=>{
      if(!growUI.matches(':hover')&&!growUI.querySelector(':focus-visible')&&swatch.getAttribute('aria-expanded')!=='true')
        growUI.removeAttribute('data-swatch');
    },200);
  }
  growUI.addEventListener('pointerenter',showSwatch);
  growUI.addEventListener('pointerleave',hideSwatch);
  growUI.addEventListener('focusin',showSwatch);
  growUI.addEventListener('focusout',hideSwatch);
  new MutationObserver(()=>swatch.getAttribute('aria-expanded')==='true'?showSwatch():hideSwatch())
    .observe(swatch,{attributes:true,attributeFilter:['aria-expanded']});
  const levels=grow.closest('.sq-panel');
  new MutationObserver(placeSwatch).observe(levels,{attributes:true,attributeFilter:['style','hidden']});
  new ResizeObserver(placeSwatch).observe(levels);
  levels.addEventListener('scroll',placeSwatch,true);
  window.addEventListener('resize',placeSwatch);
  window.addEventListener('blur',hideName);
  window.addEventListener('keydown',hideName,true);
  // Списки хранят значения и прежние обработчики. Все варианты видны одновременно.
  const captions={
    'sq-step':['½ стороны','Без перекр.','Свой шаг'],
    'sq-rule':['Хотя бы 1','Нечёт.','≥ ½'],
    'color-mode':{rainbow:'Радуга'},
    'color-board':['1 · Нечёт.','2 · Чёт.']
  };
  for(const field of host.querySelectorAll('#controls-settings select,#sq-table-ranges select')){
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
      button.textContent=captions[id]?.[id==='color-mode'?option.value:i]??(id==='color-size'?option.value:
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
    host.addEventListener('positionsync',sync);
    sync();
  }
  const fieldTitle=host.querySelector('.sq-field-title');
  const panels=[...host.querySelectorAll('.sq-panel')];
  const limit=n=>Math.max(0,Math.min(1,n));
  const compact=matchMedia('(max-width: 1080px), (max-height: 530px)');
  const corner=host.querySelector('#sq-corner'),gear=host.querySelector('#sq-gear');
  const rail=host.querySelector('#sq-rail');
  const edges=['right','left','top','bottom'],edgeKey=kvCatalog.namespace+'rail-edge';
  let edge='right';
  try{
    const preferred=kvCatalog.start?.panels?.rail??localStorage.getItem(edgeKey);
    if(edges.includes(preferred))edge=preferred;
  }catch{}
  const railWidth=side=>edge===side?rail.offsetWidth+6:0;
  const topRail=()=>edge==='top'?rail.offsetTop+rail.offsetHeight+4:0;
  const bottomRail=()=>edge==='bottom'?host.clientHeight-rail.offsetTop+4:0;
  function positionRail(){
    // Оставляем место под фактическую ширину истории и настроек.
    if(kvCatalog.classic){
      const free=corner.offsetLeft-fieldTitle.offsetLeft-4;
      const below=fieldTitle.offsetTop>=corner.offsetTop+corner.offsetHeight;
      fieldTitle.style.setProperty('--header-room',(below?host.clientWidth-fieldTitle.offsetLeft-6:Math.max(0,free))+'px');
    }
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
  const space=host.querySelector('#sq-space');
  const portrait=()=>host.clientWidth<=host.clientHeight;
  const views=host.querySelector('#sq-views-panel'),rotation=host.querySelector('#sq-rotation-panel');
  const player=host.querySelector('#sq-player-panel');
  const bottomPanels=[views,rotation,player];
  const viewKey=views.querySelector('[data-mode="top"]');
  // Резервируем места даже для скрытых групп. Координаты перехода в 3D
  // сохраняются при смене режима и сворачивании соседних панелей.
  function bottomLayout(){
    const w=host.clientWidth,size=Number(buttons.value);
    const fieldWidth=4*size+6+38;
    const rowWidth=views.offsetWidth||Math.max(170,7*Math.min(size,26)+6),spinWidth=12*size+20;
    const compactRow=w<rowWidth+fieldWidth+72;
    const right=w-34-(compactRow?0:fieldWidth);
    const separateRow=compactRow||right<rowWidth+38+spinWidth+353+72;
    // С учётом второго ряда плеера и места под замок у кнопки ракурса.
    const bottom=host.clientHeight-bottomRail()-6-(separateRow?Math.max(65,player.offsetHeight)+6:0);
    const stacked=compactRow||rowWidth+38+spinWidth+34>right;
    const above=bottom-Math.min(size,(w-92)/12)-46;
    return {compactRow,right:stacked?w-40:right,bottom,above,stacked,rowWidth};
  }
  const topPanels=panels.filter(p=>['levels','build','section'].includes(p.dataset.panel));
  const docked=p=>!p.hidden&&p.hasAttribute('data-docked');
  function fieldInsets(){
    const header=Math.max(fieldTitle.offsetTop+fieldTitle.offsetHeight,corner.offsetTop+corner.offsetHeight)+4;
    const top=Math.max(topRail(),header,
      ...topPanels.map(p=>docked(p)?p.offsetTop+p.offsetHeight+6:0));
    const bottomSpace=host.clientHeight-fieldPanel.offsetTop;
    const fieldAtBottom=space.hidden&&!fieldPanel.hidden
      &&bottomSpace<=fieldPanel.offsetHeight+bottomRail()+1;
    // Кольца лежат над полем. Резервируем высоту одной кнопки ракурса.
    const lower=Math.max(bottomRail(),...bottomPanels.map(p=>{
      if(!docked(p))return 8;
      const top=p===views?p.offsetTop+p.offsetHeight-viewKey.offsetHeight:p.offsetTop;
      return host.clientHeight-top+6;
    }),
      fieldAtBottom?bottomSpace+4:0);
    const right=railWidth('right');
    const room=host.clientHeight-top-lower;
    // Если места мало, сначала освобождаем нижний отступ, сохраняя вершину под панелью.
    const keepTop=room>=64||kvCatalog.classic&&host.clientHeight-top>=64;
    host.style.setProperty('--field-top',(keepTop?top:header)+'px');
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
  const panKey=host.querySelector('#sq-pan');
  const nextEdge=side=>edges[(edges.indexOf(side)+1)%edges.length];
  host.addEventListener('cyclepan',()=>{
    const side=nextEdge(panKey.dataset.dockEdge||edge);
    saveDock(panKey,side===edge?null:{edge:side,at:.5});
    panKey.focus({preventScroll:true});
  });
  host.addEventListener('cyclerail',()=>{
    edge=nextEdge(edge);
    if(panKey.dataset.dockEdge)saveDock(panKey,null);
    if(!kvCatalog.initial)try{localStorage.setItem(edgeKey,edge)}catch{}
    arrangeRail();
  });
  const railObserver=new ResizeObserver(arrangeRail);
  for(const el of [host,rail,corner,fieldTitle])railObserver.observe(el);
  // Сохраняем сами кнопки с обработчиками. Метка помнит их исходное место.
  const perimeter=document.createElement('div');
  perimeter.id='sq-perimeter';host.append(perimeter);
  const zoomKeys=host.querySelector('#sq-zoom-keys');
  const historyKeys=host.querySelector('#sq-history-keys');
  // Ракурсы, замок и вращение всегда остаются в своих рядах, в том числе
  // при загрузке старой раскладки с вынесенными к краям кнопками.
  for(const b of host.querySelectorAll('#sq-views-panel button,#sq-shapes-panel button,#sq-rotation-panel button'))b.dataset.origin='view';
  const movable=[...host.querySelectorAll('#sq-corner>button,#sq-history-keys,#sq-rail>button,#sq-zoom-keys')];
  const panelGestures=new Map();
  const movableAt=el=>el.closest('.sq-zoom-keys,.sq-history-keys')||el.closest('button');
  for(const b of zoomKeys.children)b.dataset.origin='rail';
  for(const b of historyKeys.children)b.dataset.origin='menu';
  const origins=new Map();
  for(const b of movable){
    const parent=b.closest('#sq-corner,#sq-rail');
    const marker=document.createComment('');b.before(marker);
    origins.set(b,{parent,marker});
    b.dataset.origin=parent===rail?'rail':'menu';
  }
  const buttonId=b=>b.id||b.dataset.mode||b.dataset.shape||'wave'+b.dataset.wave;
  const relayout=new Map();
  const cornerKey=kvCatalog.namespace+'corner-buttons';
  const docks=kvCatalog.positions.corner={};
  let moving=null,skipClick=null;
  function pinButton(b,place){
    const id=buttonId(b);
    if(place){
      delete b.dataset.paired;docks[id]=place;b.dataset.dockEdge=place.edge;
      if(b.dataset.origin!=='menu'&&b.parentNode!==perimeter){
        b.style.setProperty('--c',getComputedStyle(b).getPropertyValue('--c'));
        perimeter.append(b);
      }
    }else{
      delete docks[id];delete b.dataset.dockEdge;
      if(b.parentNode===perimeter){
        origins.get(b).marker.after(b);b.style.removeProperty('--c');
      }
      b.style.removeProperty('left');b.style.removeProperty('top');
    }
  }
  try{
    const saved=kvCatalog.start?kvCatalog.start.panels?.corner:JSON.parse(localStorage.getItem(cornerKey));
    for(const b of movable){
      let place=saved?.[buttonId(b)];
      if(!place&&b===zoomKeys)place=saved?.['sq-factor']||saved?.['sq-more']||saved?.['sq-less']||saved?.['sq-face-bits']||saved?.['sq-text-toggle']||saved?.['sq-zen'];
      if(!place&&b===historyKeys)place=saved?.['sq-undo']||saved?.['sq-redo'];
      if(edges.includes(place?.edge)&&Number.isFinite(place.at))
        pinButton(b,{edge:place.edge,at:limit(place.at)});
      else if(b.id==='sq-parts-toggle'&&place?.edge==='free'&&Number.isFinite(place.x)&&Number.isFinite(place.y))
        pinButton(b,{edge:'free',x:limit(place.x),y:limit(place.y),right:!!place.right,below:!!place.below});
    }
  }catch{}
  // В 3D свободные кнопки идут к правому краю панели, в таблице
  // возвращаются на полосу. Закрепление вручную имеет приоритет.
  if(kvCatalog.classic){
    const tools=[host.querySelector('#sq-axes'),panKey];
    const placeTools=()=>{
      for(const b of tools){
        if(b.dataset.dockEdge)continue;
        if(!views.hidden){
          if(b.parentNode!==views)views.append(b);
        }else if(b.parentNode===views)origins.get(b).marker.after(b);
      }
    };
    for(const b of tools)b.addEventListener('dockchange',placeTools);
    new MutationObserver(placeTools).observe(views,{attributeFilter:['hidden']});
    placeTools();
  }
  function layoutButtons(){
    if(!host.clientWidth)return;
    const w=host.clientWidth,h=host.clientHeight,bar=corner.getBoundingClientRect();
    const taken=[bar,rail.getBoundingClientRect(),fieldTitle.getBoundingClientRect(),
      ...movable.filter(b=>b.hasAttribute('data-paired')).map(b=>b.getBoundingClientRect())];
    const avoid=[...panels.filter(p=>!p.hasAttribute('data-attached')),host.querySelector('#sq-map-nav')].map(p=>
      (p.hasAttribute('data-collapsed')?p.querySelector('#sq-cut'):p).getBoundingClientRect());
    const margins={left:0,right:0,bottom:0};
    for(const b of movable){
      const place=docks[buttonId(b)];
      if(!place||place.edge==='free'||!b.offsetWidth)continue;
      const bw=b.offsetWidth,bh=b.offsetHeight,side=place.edge;
      const horizontal=side==='top'||side==='bottom';
      const end=Math.max(0,horizontal?w-bw:h-bh),target=Math.round(place.at*end);
      const box=t=>{
        const left=horizontal?t:side==='left'?0:w-bw,top=horizontal?(side==='top'?0:h-bh):t;
        return {left,top,right:left+bw,bottom:top+bh,width:bw,height:bh};
      };
      // Ближайшее свободное место на выбранной стороне, включая углы.
      function free(blocks){
        const rects=blocks.filter(r=>r.width&&r.height);
        const spots=[target,0,end];
        for(const r of rects)spots.push(horizontal?r.left-bw-2:r.top-bh-2,horizontal?r.right+2:r.bottom+2);
        return spots.filter(t=>t>=0&&t<=end).sort((a,b)=>Math.abs(a-target)-Math.abs(b-target))
          .map(box).find(q=>rects.every(r=>q.right<=r.left||q.left>=r.right||q.bottom<=r.top||q.top>=r.bottom));
      }
      // Раскрытие панелей не сдвигает уже закреплённые значки групп.
      const rect=(!panelGestures.has(b)&&free(taken.concat(avoid)))||free(taken)||box(target);
      const menu=b.parentNode===corner;
      b.style.left=(rect.left-(menu?bar.left:0))+'px';b.style.top=(rect.top-(menu?bar.top:0))+'px';
      if(side!=='top')margins[side]=Math.max(margins[side],(horizontal?bh:bw)+2);
      taken.push(rect);
    }
    for(const [b,layout] of relayout)if(b.dataset.dockEdge)layout();
    for(const [side,px] of Object.entries(margins))host.style.setProperty('--dock-'+side,px+'px');
  }
  function saveDock(b,place){
    pinButton(b,place);
    b.dispatchEvent(new Event('dockchange'));
    if(!kvCatalog.initial)try{localStorage.setItem(cornerKey,JSON.stringify(docks))}catch{}
    layoutButtons();
    relayout.get(b)?.();
  }
  function finishButton(e){
    const g=moving;
    if(!g||e.pointerId!==g.id)return;
    moving=null;
    const b=g.button;
    if(g.pair){
      g.pair.finish(g,e);
      skipClick=b;
      return;
    }
    if(!g.ghost){
      if(e.type==='pointerup'&&e.pointerType==='touch'&&b.dataset.origin==='menu'){g.key.click();skipClick=b}
      return;
    }
    g.ghost.remove();b.removeAttribute('data-moving');
    skipClick=b;
    if(e.type!=='pointerup'){layoutButtons();return}
    const x=e.clientX,y=e.clientY,w=host.clientWidth,h=host.clientHeight;
    const bar=origins.get(b).parent.getBoundingClientRect();
    if(g.pinned&&!bar.width&&x>w/3&&x<2*w/3&&y>h/3&&y<2*h/3){saveDock(b,null);return}
    if(g.pinned&&bar.width&&x>=bar.left-4&&x<=bar.right+4&&y>=bar.top-4&&y<=bar.bottom+4){
      saveDock(b,null);return;
    }
    const distance={left:x,right:w-x,top:y,bottom:h-y};
    const side=edges.reduce((a,c)=>distance[a]<=distance[c]?a:c);
    const horizontal=side==='top'||side==='bottom';
    const size=b===zoomKeys||b===historyKeys?Math.max(b.offsetWidth,b.offsetHeight):horizontal?b.offsetWidth:b.offsetHeight;
    const at=limit(((horizontal?x:y)-size/2)/Math.max(1,(horizontal?w:h)-size));
    saveDock(b,{edge:side,at});
  }
  host.addEventListener('pointerdown',e=>{
    const button=movableAt(e.target);
    skipClick=null;
    if(!origins.has(button)||e.button!==0||!e.isPrimary||moving)return;
    // В I мышь сдвигает поле. Только Shift передаёт жест перестановке кнопки.
    if(button===panKey&&(e.pointerType==='touch'||kvCatalog.classic&&!e.shiftKey))return;
    const key=e.target.closest('button')||button;
    moving={button,key,id:e.pointerId,x:e.clientX,y:e.clientY,pinned:!!button.dataset.dockEdge,
      pair:panelGestures.get(button),rect:button.getBoundingClientRect()};
    key.setPointerCapture(e.pointerId);
  },true);
  host.addEventListener('pointermove',e=>{
    if(moving?.id!==e.pointerId)return;
    const {button,x,y}=moving;
    if(moving.pair){
      const dx=e.clientX-x,dy=e.clientY-y;
      if(!moving.dragged&&Math.hypot(dx,dy)<5)return;
      moving.dragged=true;
      moving.pair.move(moving.rect.left+dx,moving.rect.top+dy);
      return;
    }
    if(!moving.ghost){
      if(Math.hypot(e.clientX-x,e.clientY-y)<6)return;
      if(button.id==='sq-pan')button.dispatchEvent(new Event('dockpan'));
      const ghost=button.cloneNode(true);
      if(button===zoomKeys||button===historyKeys)for(const key of ghost.children)key.removeAttribute('id');
      ghost.removeAttribute('id');ghost.removeAttribute('data-dock-edge');
      ghost.setAttribute('aria-hidden','true');ghost.tabIndex=-1;
      ghost.classList.add('sq-drag-copy');ghost.style.cssText='';
      ghost.style.setProperty('--c',getComputedStyle(button).getPropertyValue('--c'));
      moving.ghost=ghost;perimeter.append(ghost);
      button.setAttribute('data-moving','');hideName();
    }
    moving.ghost.style.left=e.clientX+'px';moving.ghost.style.top=e.clientY+'px';
  },true);
  for(const type of ['pointerup','pointercancel','lostpointercapture'])host.addEventListener(type,finishButton,true);
  corner.addEventListener('touchend',e=>{if(e.cancelable)e.preventDefault()},{passive:false});
  host.addEventListener('click',e=>{
    if(e.detail&&skipClick&&skipClick===movableAt(e.target)){e.preventDefault();e.stopImmediatePropagation()}
    skipClick=null;
  },true);
  host.addEventListener('keydown',e=>{
    const b=e.target.closest('[data-dock-edge]');
    if(b&&e.altKey&&e.key==='Home'){e.preventDefault();saveDock(b,null);e.target.focus()}
  });
  const dockObserver=new ResizeObserver(layoutButtons);
  for(const el of [host,corner,rail,fieldTitle,...movable,...panels])dockObserver.observe(el);
  host.addEventListener('railchange',layoutButtons);
  // В месте касания продолжаем внешние стороны рамки вокруг общего угла.
  // Стык лежит вне прокручиваемых областей панели и боковой полосы.
  const inlineRotation=p=>kvCatalog.classic&&p===rotation;
  const joints=new WeakMap();
  function joinFrame(panel,x,y,flip){
    const joint=joints.get(panel);
    joint.style.left=Math.round(x)+'px';
    joint.style.top=Math.round(y)+'px';
    joint.toggleAttribute('data-flip',flip);
  }
  // Четыре возможных угла. Предпочитаем сторону, где группа помещается целиком.
  function attachPanel(panel,b,preferred){
    const r=b.getBoundingClientRect(),w=host.clientWidth,h=host.clientHeight;
    if(!r.width||panel.hidden)return;
    const left=r.left-railWidth('left'),right=w-r.right-railWidth('right');
    const above=r.top-Math.max(topRail(),corner.offsetHeight),below=h-r.bottom-bottomRail();
    const maxWidth=Math.max(0,left,right),maxHeight=Math.max(0,above,below);
    panel.setAttribute('data-attached','');
    panel.removeAttribute('data-docked');
    panel.removeAttribute('data-up');
    panel.style.maxWidth=maxWidth+'px';
    panel.style.maxHeight=maxHeight+'px';
    panel.style.setProperty('--attached-width',maxWidth+'px');
    const {width,height}=panel.getBoundingClientRect();
    // Удерживаем значок под указателем, пока сама панель меняет сторону.
    const toLeft=preferred?.right!=null&&Math.min(left,right)>=width?preferred.right:left>right;
    const toTop=preferred?.below!=null&&Math.min(above,below)>=height?preferred.below:above>below;
    let x=toLeft?r.left-width:r.right,y=toTop?r.top-height:r.bottom;
    if(inlineRotation(panel)){
      // Значок и пульт остаются в одной строке при переносе за значок.
      const header=Math.max(fieldTitle.getBoundingClientRect().bottom,corner.getBoundingClientRect().bottom,topRail());
      const rowHeight=Math.max(height,r.height);
      let row=Math.max(header,Math.min(h-rowHeight,r.top));
      // В верхней полосе могут уже находиться переключатели уровней.
      const occupied=movable.filter(el=>el!==b&&el.hasAttribute('data-paired'))
        .map(el=>el.getBoundingClientRect()).filter(a=>a.width&&a.right>Math.min(x,r.left)&&a.left<Math.max(x+width,r.right));
      if(row<header+rowHeight){
        for(const a of occupied.sort((a,b)=>a.top-b.top)){
          if(row<a.bottom&&row+rowHeight>a.top&&a.bottom+rowHeight<=h)row=a.bottom;
        }
      }
      y=row+Math.max(0,(r.height-height)/2);
      const top=row+Math.max(0,(height-r.height)/2);
      if(top!==r.top)b.style.top=(top-b.offsetParent.getBoundingClientRect().top)+'px';
    }else if(panel===rotation){
      const others=[views,fieldTitle].filter(p=>!p.hidden).map(p=>p.getBoundingClientRect());
      const free=(a,b)=>others.every(other=>a+width<=other.left||a>=other.right||b+height<=other.top||b>=other.bottom);
      if(!free(x,y)){
        const otherX=toLeft?r.right:r.left-width,otherY=toTop?r.bottom:r.top-height;
        if(otherX>=0&&otherX+width<=w&&free(otherX,y))x=otherX;
        else if(Math.min(above,below)>=height&&free(x,otherY))y=otherY;
      }
    }
    if(panel.dataset.panel==='section'){
      panel.toggleAttribute('data-from-right',x<r.left);
      panel.toggleAttribute('data-from-bottom',y<r.top);
    }
    panel.style.left=Math.max(0,x)+'px';panel.style.top=Math.max(0,y)+'px';
    panel.style.right=panel.style.bottom='auto';
    const rightCorner=x<r.left,bottomCorner=y<r.top;
    joinFrame(panel,rightCorner?r.left:r.right,bottomCorner?r.top:r.bottom,rightCorner!==bottomCorner);
  }
  const parts=host.querySelector('#sq-parts'),partsButton=host.querySelector('#sq-parts-toggle');
  // Этот список открывается с боковой полосы. При переносе списка за ним
  // идёт и кнопка. Её можно снова пристыковать обычной протяжкой к краю.
  function layoutParts(){
    const pos=docks[partsButton.id];
    if(pos?.edge!=='free')return attachPanel(parts,partsButton);
    const w=host.clientWidth,h=host.clientHeight,bw=partsButton.offsetWidth,bh=partsButton.offsetHeight;
    if(!bw||!bh)return;
    const x=Math.round(pos.x*(w-bw)),y=Math.round(pos.y*(h-bh));
    partsButton.style.left=x+'px';partsButton.style.top=y+'px';
    attachPanel(parts,partsButton,pos);
  }
  relayout.set(partsButton,layoutParts);
  const partsObserver=new ResizeObserver(layoutParts);
  for(const el of [parts,partsButton,host,rail])partsObserver.observe(el);
  let front=20;
  // Наведение не меняет сохранённое состояние. Даём пройти через общий угол.
  let dismissPreview=null;
  function previewGroup(button,panel,layout){
    const joint=document.createElement('span');
    joint.className='sq-frame-joint';
    joint.hidden=inlineRotation(panel);
    joint.setAttribute('aria-hidden','true');
    panel.after(joint);
    joints.set(panel,joint);
    button.classList.add('sq-group-toggle');
    let timer=0;
    function finish(close){
      clearTimeout(timer);
      if(!panel.hasAttribute('data-preview'))return;
      dismissPreview=null;
      panel.removeAttribute('data-preview');
      if(close){
        panel.hidden=true;
        button.setAttribute('aria-expanded','false');
        refreshInsets();
      }
    }
    const dismiss=()=>finish(true);
    button.addEventListener('pointerenter',e=>{
      clearTimeout(timer);
      if(e.pointerType==='touch'||e.buttons||moving||button.hidden||!panel.hidden)return;
      if(panel.dataset.panel==='section'&&!button.hasAttribute('data-cut-on'))return;
      dismissPreview?.();dismissPreview=dismiss;
      panel.setAttribute('data-preview','');
      panel.hidden=false;
      button.setAttribute('aria-expanded','true');
      if(panel===parts)panel.dispatchEvent(new Event('previewparts'));
      else panel.style.zIndex=String(++front);
      layout();hideName();
    });
    const hoverArea=[button,panel];
    if(panel===levels)hoverArea.push(host.querySelector('#sq-fill-menu'));
    for(const el of hoverArea){
      el.addEventListener('pointerenter',e=>{
        clearTimeout(timer);
        if(e.pointerType!=='touch'&&!moving&&!e.buttons&&!panel.hidden)panel.style.zIndex=String(++front);
      });
      el.addEventListener('pointerleave',()=>{
        if(panel.hasAttribute('data-preview'))timer=setTimeout(dismiss,170);
      });
      el.addEventListener('pointercancel',dismiss);
    }
    button.addEventListener('click',()=>finish(false),true);
    button.addEventListener('dockchange',dismiss);
    panel.addEventListener('pointerdown',e=>{
      if(e.button===0&&panel.hasAttribute('data-preview'))button.click();
    },true);
    new MutationObserver(()=>{if(button.hidden)dismiss()}).observe(button,{attributes:true,attributeFilter:['hidden']});
  }
  window.addEventListener('blur',()=>dismissPreview?.());
  window.addEventListener('keydown',e=>{
    if(e.key==='Escape'&&dismissPreview){dismissPreview();e.stopImmediatePropagation()}
  },true);
  function bindPanelDrag(panel,handle,tray,move,save){
    let drag,moved=false;
    // Хватаем всю группу за пустое место или обычную кнопку. Ползунки,
    // числовые поля и манипуляторы вращения оставляют жест себе.
    panel.addEventListener('click',e=>{
      if(moved&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
      moved=false;
    },true);
    panel.addEventListener('pointerdown',e=>{if(e.isPrimary&&!drag)moved=false},true);
    panel.onpointerdown=e=>{
      if(drag||e.button!==0||!e.isPrimary)return;
      if(moving?.id===e.pointerId||e.defaultPrevented)return;
      if(panel===views&&e.target.closest('#sq-pan'))return;
      if(e.target.closest('a,input,select,textarea,[role=slider],#sq-row-slider,[data-ring],[data-move]'))return;
      const target=e.target.closest('button,label')||panel;
      drag={id:e.pointerId,startX:e.clientX,startY:e.clientY,x:e.clientX-panel.offsetLeft,
        y:e.clientY-handle.getBoundingClientRect().top,scroll:!target.closest('button')&&!e.target.closest('.sq-row-count')};
      target.setPointerCapture(e.pointerId);
    };
    panel.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      const dx=e.clientX-drag.startX,dy=e.clientY-drag.startY;
      if(!moved&&Math.hypot(dx,dy)<5)return;
      if(!moved&&drag.scroll&&e.pointerType==='touch'&&tray.hasAttribute(Math.abs(dx)>=Math.abs(dy)?'data-scroll-x':'data-scroll-y'))return;
      moved=true;
      move(e.clientX-drag.x,e.clientY-drag.y);
    };
    panel.onlostpointercapture=e=>{
      if(drag?.id!==e.pointerId)return;
      drag=null;if(moved)save();
    };
  }
  previewGroup(partsButton,parts,layoutParts);
  bindPanelDrag(parts,parts,parts,(x,y)=>{
    const a=partsButton.getBoundingClientRect(),r=parts.getBoundingClientRect();
    const right=a.left>r.left,below=a.top>r.top;
    const w=Math.max(1,host.clientWidth-a.width),h=Math.max(1,host.clientHeight-a.height);
    const bx=right?Math.max(r.width,x+r.width):Math.min(w-r.width,x-a.width);
    const by=below?Math.max(r.height,y+r.height):Math.min(h-r.height,y-a.height);
    pinButton(partsButton,{edge:'free',x:limit(bx/w),y:limit(by/h),right,below});
    layoutParts();
  },()=>{
    if(!kvCatalog.initial)try{localStorage.setItem(cornerKey,JSON.stringify(docks))}catch{}
  });
  for(const panel of panels){
    const id=panel.dataset.panel;
    const topIndex=topPanels.indexOf(panel),topPanel=topIndex>=0;
    const headerless=!panel.querySelector('.sq-handle');
    const handle=headerless?panel:panel.querySelector('.sq-handle');
    const grip=panel.querySelector('.sq-grip');
    const visibility=host.querySelector('#sq-'+id+'-toggle');
    const anchor=id==='settings'?gear:visibility;
    if(visibility&&!anchor.dataset.dockEdge)anchor.setAttribute('data-paired','');
    if(anchor){
      relayout.set(anchor,layout);
      previewGroup(anchor,panel,layout);
    }
    const toggle=panel.querySelector('.sq-toggle');
    const tray=panel.querySelector('.sq-tray');
    // Прежние координаты остаются в отдельном ключе. Новые запоминаются после перетаскивания.
    const key=()=> kvCatalog.namespace+'panel:layout2:'+id+(compact.matches?(portrait()?':portrait':':landscape'):':wide');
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
        x=Math.max(34,x);y=Math.max(32,y);
        // Кнопка примыкает к панели сверху слева и тоже занимает место.
        if(kvCatalog.classic&&anchor&&!anchor.hidden&&x-anchor.offsetWidth<titleEnd){
          y=Math.max(y,fieldTitle.offsetTop+fieldTitle.offsetHeight+anchor.offsetHeight+4);
        }
        for(const previous of topPanels.slice(0,topIndex)){
          if(docked(previous))y=Math.max(y,previous.offsetTop+previous.offsetHeight+4);
          else if(previous.hidden){
            const b=host.querySelector('#sq-'+previous.dataset.panel+'-toggle');
            if(!b.hidden&&b.hasAttribute('data-paired'))y=Math.max(y,b.getBoundingClientRect().bottom+36);
          }
        }
      }else{
        const {right,bottom,above,stacked,rowWidth}=bottomLayout();
        // На узком экране держим объединённую панель выше остальных рядов.
        if(panel===player){
          x=34;y=height-panel.offsetHeight-4;
        }else if(panel===views){
          x=Math.max(34,right-panel.offsetWidth);
          y=(stacked?above:bottom)-panel.offsetHeight;
        }else{
          x=right-(stacked?0:rowWidth+38)-panel.offsetWidth;
          y=bottom-panel.offsetHeight;
        }
      }
      y=Math.max(topRail(),y);
      panel.style.left=x+'px';
      panel.style.top=y+'px';
      panel.style.right=panel.style.bottom='auto';
      let maxH=height-y;
      if(topPanel){
        if(compact.matches)maxH=Math.min(maxH,Math.max(72,maxH-Math.min(height*.32,Number(buttons.value)+148)));
        const below=topPanels.slice(topIndex+1).filter(docked).length;
        if(below)maxH=Math.max(Math.floor((maxH-4*below)/(1+below)),Math.min(134,maxH-48*below));
      }
      panel.style.maxHeight=Math.max(0,maxH)+'px';
    }
    let pos;
    const area=()=>{
      const w=Math.max(0,host.clientWidth-panel.offsetWidth);
      const x=Math.round(w*pos.x);
      const top=Math.max(topRail(),id==='settings'||x+panel.offsetWidth>corner.offsetLeft?corner.offsetTop+corner.offsetHeight+2:0,
        x<fieldTitle.offsetLeft+fieldTitle.offsetWidth?fieldTitle.offsetTop+fieldTitle.offsetHeight:0);
      return [w,Math.max(0,host.clientHeight-bottomRail()-handle.offsetHeight-top),top];
    };
    // Общая вершина у прямоугольника панели и квадрата переключателя.
    // Если ведут панель, меняем место кнопки. Если ведут кнопку, ведёт она.
    function placeButton(x,y){
      const bar=corner.getBoundingClientRect();
      anchor.setAttribute('data-paired','');
      anchor.style.left=(x-bar.left)+'px';anchor.style.top=(y-bar.top)+'px';
    }
    function attachCorner(right,below){
      if(id!=='section')return;
      panel.toggleAttribute('data-from-right',right);
      panel.toggleAttribute('data-from-bottom',below);
    }
    function layout(){
      if(panel===fieldPanel)refreshInsets();
      if(panel.hidden){
        if(anchor&&!anchor.hidden&&!anchor.dataset.dockEdge&&(visibility||pos.detached)){
          const w=host.clientWidth-anchor.offsetWidth,h=host.clientHeight-anchor.offsetHeight;
          // В старых раскладках у скрытых групп ещё нет координат кнопок.
          const slot=panels.indexOf(panel);
          const x=w*(pos.bx??0);
          let y=pos.by==null?Math.min(h,34+slot*(anchor.offsetHeight+2)):h*pos.by;
          // После сужения окна старая позиция свёрнутой кнопки может попасть на заголовок.
          if(kvCatalog.classic&&topPanel&&x<fieldTitle.offsetLeft+fieldTitle.offsetWidth&&y+anchor.offsetHeight>fieldTitle.offsetTop){
            y=Math.min(h,Math.max(y,fieldTitle.offsetTop+fieldTitle.offsetHeight+4));
          }
          placeButton(x,y);
        }
        return;
      }
      if(anchor&&(anchor.dataset.dockEdge||id==='settings'&&!pos.detached)){
        attachPanel(panel,anchor);refreshInsets();return;
      }
      if(visibility&&(pos.follow||panel.hasAttribute('data-preview'))){
        if(!pos.follow){
          const r=anchor.getBoundingClientRect();
          pos.bx=limit(r.left/Math.max(1,host.clientWidth-r.width));
          pos.by=limit(r.top/Math.max(1,host.clientHeight-r.height));
        }
        placeButton(pos.bx*(host.clientWidth-anchor.offsetWidth),pos.by*(host.clientHeight-anchor.offsetHeight));
        attachPanel(panel,anchor,pos);refreshInsets();return;
      }
      layoutPanel();
      if(!anchor||anchor.hidden)return;
      const bw=anchor.offsetWidth,bh=anchor.offsetHeight,w=host.clientWidth,h=host.clientHeight;
      let r=panel.getBoundingClientRect();
      // При переносе самой группы оставляем у края место для её значка.
      if(visibility&&pos.detached){
        if(w>=r.width+bw)panel.style.left=Math.max(pos.right?0:bw,Math.min(r.left,w-r.width-(pos.right?bw:0)))+'px';
        if(!inlineRotation(panel)&&h>=r.height+bh){
          panel.style.bottom='auto';
          panel.style.top=Math.max(pos.below?0:bh,Math.min(r.top,h-r.height-(pos.below?bh:0)))+'px';
        }
        r=panel.getBoundingClientRect();
      }
      if(panel===fieldPanel&&!pos.detached&&bottomLayout().compactRow&&r.height>32){
        const upper=Math.min(...bottomPanels.filter(docked).map(p=>p.offsetTop),h);
        panel.style.top=Math.max(bh,upper-r.height-36)+'px';panel.style.bottom='auto';
        r=panel.getBoundingClientRect();
      }
      if(panel===fieldPanel&&!pos.detached&&r.right+bw>w){
        panel.style.left=Math.max(0,w-r.width-bw)+'px';r=panel.getBoundingClientRect();
      }
      const atRight=((pos.right??(panel===fieldPanel&&!pos.detached))||r.left<bw)&&r.right+bw<=w;
      const below=(pos.below||r.top<bh)&&r.bottom+bh<=h;
      if(!atRight&&r.left<bw){panel.style.left=bw+'px';r=panel.getBoundingClientRect()}
      if(!inlineRotation(panel)&&!below&&r.top<bh){
        panel.style.bottom='auto';panel.style.top=bh+'px';panel.style.maxHeight=(h-bh)+'px';
        r=panel.getBoundingClientRect();
      }
      const x=atRight?r.right:r.left-bw;
      const y=inlineRotation(panel)?Math.max(0,Math.min(h-bh,r.top+(r.height-bh)/2)):below?r.bottom:r.top-bh;
      attachCorner(atRight,below);
      placeButton(x,y);
      joinFrame(panel,atRight?r.right:r.left,below?r.bottom:r.top,atRight!==below);
      pos.bx=limit(x/Math.max(1,w-bw));pos.by=limit(y/Math.max(1,h-bh));
    }
    function layoutPanel(){
      if(panel.hasAttribute('data-attached')){
        panel.removeAttribute('data-attached');panel.style.removeProperty('max-width');
        panel.style.removeProperty('--attached-width');
        panel.removeAttribute('data-from-right');panel.removeAttribute('data-from-bottom');
      }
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
      if(panel===views){
        pos.closed=pos.hidden=false;
        layout();refreshInsets();return;
      }
      if(visibility){
        // Меню таблицы можно свернуть до заголовка и отдельно убрать целиком.
        const hidden=visibility.hidden||(headerless?pos.closed:!!pos.hidden)||(id==='section'&&!visibility.hasAttribute('data-cut-on'));
        // При активном сечении оставляем «Сеч» у того же угла для выключения.
        const cutOn=id==='section'&&visibility.hasAttribute('data-cut-on');
        const foldedCut=cutOn&&pos.closed&&!visibility.hidden;
        if(id==='section'){
          if(foldedCut&&panel.hasAttribute('data-preview'))dismissPreview?.();
          const cut=panel.querySelector('#sq-cut');
          panel.toggleAttribute('data-cut-folded',foldedCut);
          panel.toggleAttribute('data-collapsed',foldedCut);
          cut.setAttribute('aria-expanded',String(cutOn&&!hidden));
          cut.setAttribute('aria-label',cutOn?'Выключить сечение':'Включить сечение');
          if(!cutOn||foldedCut)tray.scrollLeft=tray.scrollTop=0;
        }
        panel.hidden=hidden&&!foldedCut;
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
        const data=kvCatalog.start?kvCatalog.start.panels?.[id]:JSON.parse(localStorage.getItem(key()));
        if(data&&Number.isFinite(data.x)&&Number.isFinite(data.y))
          pos={x:limit(data.x),y:limit(data.y),closed:!!data.closed,hidden:!!data.hidden,bx:Number.isFinite(data.bx)?limit(data.bx):undefined,by:Number.isFinite(data.by)?limit(data.by):undefined,
            right:typeof data.right==='boolean'?data.right:undefined,below:data.below===true,
            follow:!!visibility&&!!data.follow&&Number.isFinite(data.bx)&&Number.isFinite(data.by),
            detached:!!data.detached,docked:headerless&&data.docked===true};
      }catch{}
      if(id==='settings')pos.closed=kvCatalog.resume?!kvCatalog.resume.settingsOpen:panel.hidden;
      kvCatalog.positions[id]=pos;
      fold();
    }
    function save(){
      kvCatalog.positions[id]=pos;
      if(!kvCatalog.initial)try{localStorage.setItem(key(),JSON.stringify(pos))}catch{}
    }
    function detach(){
      if(visibility&&!panel.hidden){
        const r=panel.getBoundingClientRect(),b=anchor.getBoundingClientRect();
        pos.right=b.left>r.left;pos.below=b.top>r.top;
      }
      if(anchor?.dataset.dockEdge){
        pinButton(anchor,null);
        if(!kvCatalog.initial)try{localStorage.setItem(cornerKey,JSON.stringify(docks))}catch{}
      }
      pos.docked=false;pos.detached=true;
    }
    function move(x,y){
      detach();pos.follow=false;
      const w=Math.max(0,host.clientWidth-panel.offsetWidth);
      if(w)pos.x=limit(x/w);
      const [,h,top]=area();
      if(h)pos.y=limit((y-top)/h);
      layout();
    }
    const raise=()=>panel.style.zIndex=String(++front);
    if(anchor)anchor.addEventListener('dockchange',()=>{
      pos.detached=false;pos.docked=headerless;pos.follow=false;
      if(id==='settings'&&!anchor.dataset.dockEdge)anchor.removeAttribute('data-paired');
      raise();layout();save();
    });
    panel.addEventListener('pointerdown',raise);
    panel.addEventListener('focusin',raise);
    if(id==='settings'){
      gear.onclick=()=>{
        if(pos.closed)raise();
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
    if(visibility){
      visibility.setAttribute('aria-description','Перетащить вместе с группой. Двойное нажатие закрепляет у ближайшего края окна, следующее переносит по часовой стрелке.');
      visibility.onclick=()=>{
        if(id==='section'&&!visibility.hasAttribute('data-cut-on')){
          if(!anchor.dataset.dockEdge){
            const r=anchor.getBoundingClientRect();
            moveByButton(r.left,r.top);
          }
          pos.closed=false;
          panel.querySelector('#sq-cut').click();
          raise();fold();save();return;
        }
        if(panel.hidden||panel.hasAttribute('data-cut-folded'))raise();
        if((headerless?pos.closed:pos.hidden)&&!anchor.dataset.dockEdge){
          const r=anchor.getBoundingClientRect();
          moveByButton(r.left,r.top);
        }
        if(headerless)pos.closed=!pos.closed;
        else pos.hidden=!pos.hidden;
        fold();save();
      };
      function moveByButton(x,y){
        if(!pos.follow||anchor.dataset.dockEdge){
          detach();pos.follow=true;
        }
        pos.bx=limit(x/Math.max(1,host.clientWidth-anchor.offsetWidth));
        pos.by=limit(y/Math.max(1,host.clientHeight-anchor.offsetHeight));
        raise();layout();
      }
      const borderOrder=['top','right','bottom','left'];
      function pinGroup(cycle){
        const r=anchor.getBoundingClientRect(),w=host.clientWidth,h=host.clientHeight;
        const top=inlineRotation(panel)&&pos.follow&&!cycle?pos.by*(h-r.height):r.top;
        const gap={left:r.left,right:w-r.right,top,bottom:h-r.bottom};
        let side=borderOrder.reduce((best,s)=>gap[s]<gap[best]?s:best);
        if(!cycle&&gap[side]>8)return;
        const current=anchor.dataset.dockEdge;
        if(cycle&&current)side=borderOrder[(borderOrder.indexOf(current)+1)%borderOrder.length];
        const horizontal=side==='top'||side==='bottom';
        const at=cycle&&current?docks[buttonId(anchor)].at:
          horizontal?r.left/Math.max(1,w-r.width):r.top/Math.max(1,h-r.height);
        saveDock(anchor,{edge:side,at:limit(at)});
      }
      let hideTimer=0,lastOpen=-Infinity;
      function cancelHide(){clearTimeout(hideTimer);hideTimer=0}
      panelGestures.set(visibility,{
        move(x,y){
          cancelHide();lastOpen=-Infinity;
          moveByButton(x,y);
        },
        finish(g,e){
          if(g.dragged){
            if(e.type==='pointerup')pinGroup(false);
            save();return;
          }
          if(e.type!=='pointerup')return;
          if(hideTimer||e.timeStamp-lastOpen<300){
            cancelHide();lastOpen=-Infinity;
            pinGroup(true);return;
          }
          if(id==='section'&&!visibility.hasAttribute('data-cut-on')){
            // Двойное нажатие на выключенном сечении только закрепляет значок.
            hideTimer=setTimeout(()=>{
              hideTimer=0;
              if(!visibility.hidden&&!visibility.hasAttribute('data-cut-on'))visibility.click();
            },300);
          }else if(panel.hidden||panel.hasAttribute('data-preview')||panel.hasAttribute('data-cut-folded')){
            lastOpen=e.timeStamp;visibility.click();
          }else{
            // Двойное нажатие закрепляет пару без промежуточного сворачивания.
            hideTimer=setTimeout(()=>{
              hideTimer=0;
              if(!panel.hidden&&!visibility.hidden)visibility.click();
            },300);
          }
        }
      });
      panel.addEventListener('pointerdown',cancelHide);
    }
    bindPanelDrag(panel,handle,tray,move,save);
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
    if(visibility)new MutationObserver(fold).observe(visibility,{
      attributes:true,attributeFilter:id==='section'?['hidden','data-cut-on']:['hidden']
    });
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
    if(anchor){observer.observe(corner);observer.observe(anchor)}
    if(headerless)for(const child of tray.children)observer.observe(child);
    host.addEventListener('railchange',layout);
    if(panel===fieldPanel)for(const other of bottomPanels)observer.observe(other);
    if(panel!==player&&bottomPanels.includes(panel))observer.observe(player);
    if(topPanel){
      const watchDock=new MutationObserver(layout);
      for(const [index,sibling] of topPanels.entries()){
        if(index===topIndex)continue;
        if(index<topIndex)observer.observe(sibling);
        watchDock.observe(sibling,{attributes:true,attributeFilter:['hidden','data-docked']});
      }
    }
  }
  host.dispatchEvent(new Event('controlsready'));
})();
