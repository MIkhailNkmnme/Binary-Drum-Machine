'use strict';
// Shared by the stand-alone page and the Kvatroskop dialog.
// Romb-2 supplies its own transport when this view is embedded in the draft.
function mountFourWorkspace({dialog,canvas,num,el,standalone,listen,seek,waiting,escapeFind,assemblyFrame,assemblyExample,drawField,showRectangle,assemblyCamera,revealSign,share,setPitch,adjust,xorModes,selectXor,scheme,setPalette,repaint}){
 const make=(name,cls)=>{const node=document.createElement(name);node.className=cls;return node};
 const header=dialog.querySelector('header'),aside=dialog.querySelector('aside');
 const view=make('div','fk-view sp-view'),stage=canvas.parentElement;
 dialog.classList.add('fk-wide');
 view.append(stage);dialog.append(view);
 header.hidden=aside.hidden=true;
 const brand=make('nav','fk-brand');
 brand.setAttribute('aria-label','Квадроромб');
 brand.innerHTML='<a href="../../">Хаб</a><a href="../kvadrotron.html?v=57">Квадротрон</a><strong>Квадроромб <small>v0.270</small></strong>'+
  '<button type="button" data-home aria-label="Вернуть группы на места" title="Вернуть группы на места">↺</button>';
 const turn=el('turn');
 turn.classList.remove('gz-hx');
 brand.insertBefore(turn,brand.lastElementChild);
 const average=el('average');
 el('tools').remove();
 const keys=make('div','sp-zoom');
 keys.setAttribute('role','group');keys.setAttribute('aria-label','Масштаб и Дзен');
 fillZoomStrip(keys);
 view.append(brand,keys,average);
 const key='kvadrotron:four:layout:1';
 let prefs={},level=4,mode=0;
 try{prefs=JSON.parse(localStorage.getItem(key))||{}}catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}};
 const groups=[],clamp=(n,max)=>Math.min(Math.max(n,0),Math.max(0,max));
 const strip=mountSpiralStrip(keys,prefs.strip??={},'zoomKeys','right',save,layout);
 let insetX=0,insetY=0,roomW=0,roomH=0;
 function placeAverage(){
  if(average.hidden)return;
  const r=el('smaller').getBoundingClientRect(),edge=keys.dataset.edge;
  const w=average.offsetWidth,h=average.offsetHeight;
  const slim=view.clientWidth<640&&(edge==='left'||edge==='right');
  const x=slim?(edge==='left'?3:view.clientWidth-w-3):
   edge==='left'?r.right+3:edge==='right'?r.left-w-3:r.left+(r.width-w)/2;
  const y=slim?keys.offsetTop-h-3:
   edge==='top'?r.bottom+3:edge==='bottom'?r.top-h-3:r.top+(r.height-h)/2;
  // Prefer the minus key. If a panel occupies that spot, slide along
  // the strip or use its free end, keeping player controls accessible.
  const limitX=view.clientWidth-w,limitY=stage.clientHeight-h;
  const boxes=[brand,keys,...groups.flatMap(g=>g.open?[g.node,g.body]:[g.node])].map(n=>n.getBoundingClientRect());
  const sides=view.querySelector('.fk-assembly')?.shadowRoot;
  if(sides)for(const node of sides.querySelectorAll('article:not([hidden]),#empty:not([hidden])')){
   boxes.push(node.getBoundingClientRect());
  }
  let best=Infinity;
  function tryAt(px,py){
   px=clamp(px,limitX);py=clamp(py,limitY);
   const distance=(x-px)**2+(y-py)**2;
   if(distance>=best||boxes.some(b=>px+w>b.left&&py+h>b.top&&px<b.right&&py<b.bottom))return;
   best=distance;average.style.left=px+'px';average.style.top=py+'px';
  }
  tryAt(x,y);
  if(best===0)return;
  for(const box of boxes){
   tryAt(x,box.top-3-h);tryAt(x,box.bottom+3);
   tryAt(box.left-3-w,y);tryAt(box.right+3,y);
  }
  if(!Number.isFinite(best)){
   for(const box of boxes){
    tryAt(insetX+4,box.bottom+3);
    tryAt(insetX+roomW-w-4,box.bottom+3);
   }
  }
  if(!Number.isFinite(best)){
   average.style.left=clamp(x,limitX)+'px';average.style.top=clamp(y,limitY)+'px';
  }
 }
 function dock(){
  const edge=keys.dataset.edge,vertical=edge==='left'||edge==='right';
  const w=view.clientWidth,h=stage.clientHeight;
  const rect=keys.getBoundingClientRect();
  strip.start=0;
  strip.length=vertical?rect.height:rect.width;
  strip.travel=Math.max(0,(vertical?h:w)-strip.length);
  strip.offset=strip.position()*strip.travel;
  keys.style.left=(vertical?(edge==='left'?0:w-rect.width):strip.offset)+'px';
  keys.style.top=(vertical?strip.offset:edge==='top'?0:h-rect.height)+'px';
  insetX=edge==='left'?rect.width+2:0;
  insetY=edge==='top'?rect.height+2:0;
  roomW=w-(vertical?rect.width+2:0);
  roomH=h-(vertical?0:rect.height+2);
  brand.style.left=(insetX+4)+'px';brand.style.top=(insetY+(w<900?1:4))+'px';
  for(const side of ['left','top','right','bottom']){
   view.style.setProperty('--rail-'+side,(side===edge?(vertical?rect.width:rect.height)+2:0)+'px');
  }
  view.style.setProperty('--fk-room',roomW+'px');
  view.style.setProperty('--fk-left',insetX+'px');
  view.style.setProperty('--fk-bottom',(edge==='bottom'?rect.height+2:0)+'px');
 }
 const narrow=()=>view.clientWidth<900;
 const caption=window.HubButtonText.shortCaption;
 const icons={scenes:'◇',layers:'▤',colors:'◈',xor:'⊕',analysis:'⊡'};
 // One contour for the header and every visible 120 × 24 row, including
 // the split row. The two open brackets sit outside the button hit areas.
 function contour(g,above,height){
  const {outline}=g;
  const stamp=[above,height,g.state.mini].join('/');
  if(outline.dataset.shape===stamp)return;
  outline.dataset.shape=stamp;
  const top=above?-height-2:0,last=above?0:height+2;
  const right=[],left=[];
  for(let y=top;y<=last;y+=26){
   right.push([122,y+12]);left.push([-2,y+12]);
   if(y<last){right.push([116,y+25]);left.push([4,y+25])}
  }
  const points=[[12,top],[108,top],...right,[119,last+25],[108,last+36],
   [12,last+36],[1,last+25],...left.reverse()];
  outline.firstChild.setAttribute('points',points.map(p=>p.join(',')).join(' '));
  outline.lastChild.setAttribute('d','M1 '+(top+12)+'l11 -11h96l11 11M1 '+(last+25)+'l11 11h96l11 -11');
 }
 function draggable(grip,item){
  let drag;
  const raise=()=>{item.node.style.zIndex=++level};
  listen(grip,'pointerdown',e=>{
   if(e.button||!e.isPrimary||e.target.closest('.zgh-pin'))return;
   raise();
   const {left,top}=item.node.getBoundingClientRect();
   drag={id:e.pointerId,x:e.clientX,y:e.clientY,left,top};
   grip.setPointerCapture(e.pointerId);
  });
  listen(grip,'pointermove',e=>{
   if(drag?.id!==e.pointerId)return;
   const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
   if(!drag.moved&&Math.hypot(dx,dy)<4)return;
   drag.moved=true;grip.dataset.dragged='1';
   item.state.xy=[drag.left+dx,drag.top+dy];
   position(item);placeAverage();
  });
  const end=e=>{
   if(drag?.id!==e.pointerId)return;
   if(drag.moved){
    item.state.xy=[item.node.offsetLeft,item.node.offsetTop];save();
    setTimeout(()=>delete grip.dataset.dragged,0);
   }
   drag=null;
  };
  for(const type of ['pointerup','pointercancel','lostpointercapture'])listen(grip,type,end);
 }
 function position(g){
  const w=roomW,h=roomH;
  const {node,body}=g;
  if(body){
   node.classList.toggle('fk-stack',g.column||g.id==='analysis'&&el('analysis').hidden);
   body.style.maxHeight=Math.max(36,h-32)+'px';
  }
  const [x,y]=g.state.xy||g.place(w,h,node.offsetWidth,node.offsetHeight);
  const left=clamp(g.state.xy?x-insetX:x,w-node.offsetWidth);
  const cap=g.open&&node.classList.contains('fk-stack')?13:0;
  const top=clamp(g.state.xy?y-insetY:y,h-node.offsetHeight-cap);
  node.style.left=(insetX+left)+'px';node.style.top=(insetY+top)+'px';
  if(body){
   const column=node.classList.contains('fk-stack');
   const above=body.scrollHeight+(column?13:0)>h-top-26&&top>h-top-26;
   node.toggleAttribute('data-above',above);
   if(column&&g.open){
    const room=above?top:h-top-37;
    const rows=Math.max(1,Math.floor(room/26));
    body.style.maxHeight=(rows*26-2)+'px';
    contour(g,above,body.offsetHeight);
   }else body.style.maxHeight=Math.max(30,(above?top:h-top-24)-3)+'px';
   const edge=g.align==='end'?120-body.offsetWidth:g.align==='center'?(120-body.offsetWidth)/2:0;
   body.style.left=(clamp(left+edge,w-body.offsetWidth)-left)+'px';
  }
 }
 function layout(){
  dock();
  for(const g of groups)position(g);
  view.dispatchEvent(new Event('spiraldock'));placeAverage();
 }
 function expand(g,on){
  g.open=on;
  g.body.hidden=!on;
  g.node.toggleAttribute('data-open',on);
  g.ui.sync({open:on,pinned:!!g.state.pin,mini:!!g.state.mini});
  if(on)g.node.style.zIndex=++level;
 }
 function group(id,title,color,items,place,align='start',initial=false){
  const node=make('div','fk-group'),body=make('div','fk-body'),state=prefs[id]??={};
  node.style.setProperty('--c',color);node.dataset.group=id;
  body.id='four-'+id;body.append(...items);
  const outline=document.createElementNS('http://www.w3.org/2000/svg','svg');
  outline.setAttribute('aria-hidden','true');
  for(const shape of ['polygon','path'])outline.append(document.createElementNS(outline.namespaceURI,shape));
  node.append(outline);
  const g={node,body,state,place,align,initial,outline,id,column:['colors','scenes','xor'].includes(id)};
  function toggle(on){
   if(on&&!state.pin)for(const other of groups)if(other!==g&&other.body&&other.open&&!other.state.pin){
    other.state.open=false;expand(other,false);
   }
   state.open=on;expand(g,on);layout();save();
  }
  const ui=g.ui=ZerkGroupHeader.create({title:caption(title),icon:icons[id],dualPins:true,
   onToggle:()=>{if(!ui.head.dataset.dragged)toggle(!g.open)},
   onPin:()=>{state.pin=!state.pin;toggle(g.open||state.pin)}
  });
  ui.head.setAttribute('aria-controls',body.id);
  ui.head.setAttribute('aria-label',title);
  ui.head.title=title+' · Нажмите для раскрытия. Тяните за заголовок. Правая кнопка сворачивает заголовок в ромб.';
  listen(ui.head,'contextmenu',e=>{
   e.preventDefault();state.mini=!state.mini;ui.sync({mini:state.mini});layout();save();
  });
  // A toggled-off control stays unlit until the pointer actually leaves.
  for(const button of body.querySelectorAll('button.gz-hx')){
   listen(button,'pointerdown',()=>{button.toggleAttribute('data-was-on',button.getAttribute('aria-pressed')==='true')});
   listen(button,'pointerleave',()=>button.removeAttribute('data-was-on'));
  }
  node.append(ui.head,body);view.append(node);groups.push(g);
  draggable(ui.head,g);
  expand(g,state.open??(initial&&!narrow()));
  return g;
 }
 const scenes=make('div','fk-scenes');
 const link=(text,href)=>{
  const a=make('a','gz-hx');a.href=href;
  const label=document.createElement('span');label.textContent=text;a.append(label);return a
 };
 scenes.append(el('back'),link('Кватроскоп','./?v=270'),link('Спирали','./?v=270#spiral/serp/512/131328/both/3505'),
  el('first'),el('pm'),el('pair'),el('prevset'),el('same'),el('example'),el('transfer'));
 if(!standalone){
  const page=link('Отдельная страница ↗','four.html?v=270');
  page.target='_blank';page.rel='noopener';
  const update=()=>{
   const url=new URL('four.html?v=270',location.href);
   url.searchParams.set('four',JSON.stringify(share()));
   if(rectangle.coordinates)url.searchParams.set('rect',rectangle.coordinates);
   for(const [key,value] of new URLSearchParams(location.search))if(key.startsWith('four-'))url.searchParams.set(key,value);
   page.href=url.href;
  };
  listen(page,'pointerdown',update);listen(page,'click',update);
  scenes.append(page);
 }
 const guide=el('guide');
 guide.className='gz-hx';guide.innerHTML='<span>Как считаем ↗</span>';
 scenes.append(guide);
 const names={pm:'Ромб-2 · ±3',pair:'±K · 0°',prevset:'Серп · K, K−1',transfer:'Черновик 2 ↗'};
 for(const button of scenes.children){
  const label=button.firstElementChild,full=label.textContent;
  button.title=button.title||full;button.setAttribute('aria-label',full);
  const action=Object.keys(names).find(key=>button.hasAttribute('data-'+key));
  label.textContent=caption(names[action]||(full==='Отдельная страница ↗'?'Страница ↗':full));
 }
 const search=dialog.querySelector('.fk-search');
 const searchButton=el('search');
 searchButton.firstElementChild.textContent=caption('Поиск · выкл');
 const layers=el('layers');
 const source=el('src').closest('.fk-row');
 const filter=dialog.querySelector('.fk-filter');
 for(const button of filter.querySelectorAll('.gz-half')){
  const label=button.firstElementChild;
  button.setAttribute('aria-label',button.title);label.textContent=caption(label.textContent);
 }
 group('scenes','Варианты','#9ac6ff',[scenes],(w)=>narrow()?[3,35]:[w/2-60,4],'center');
 group('layers','Слои','#7ceac3',[source,layers],()=>narrow()?[3,61]:[8,46],'start',true);
 const xorList=make('div','fk-xor');
 const xorButtons=xorModes.map(({mask,label})=>{
  const button=make('button','gz-hx'),text=document.createElement('span');
  button.type='button';button.dataset.xor=mask;
  button.setAttribute('aria-label',mask===15?'Все 4 · A ⊕ B ⊕ C ⊕ D':label);
  button.append(text);xorList.append(button);
  listen(button,'click',()=>selectXor(mask));
  return button;
 });
 const xorGroup=group('xor','XOR','#cbb1ff',[xorList],
  (w,h)=>narrow()?[3,87]:view.classList.contains('fk-assembling')?[8,74]:h<364?[306,46]:[8,248],'start',true);
 function syncXor(active,totals){
  const mode=xorModes.find(m=>m.mask===active);
  const title=mode?'XOR · '+mode.label:'XOR';
  if(xorGroup.ui.title.textContent!==title){
   xorGroup.ui.title.textContent=title;
   xorGroup.ui.head.setAttribute('aria-label',title);
  }
  xorButtons.forEach((button,i)=>{
   const {mask,label}=xorModes[i],on=active===mask;
   const total=totals[i].toLocaleString('ru-RU');
   const line=label+' · '+total;
   if(button.firstChild.textContent!==line)button.firstChild.textContent=line;
   if(button.getAttribute('aria-pressed')!==String(on)){
    button.setAttribute('aria-pressed',on);
    button.title=on?'Вернуть обычное наложение':'XOR включённых слоёв · '+(mask===15?'A ⊕ B ⊕ C ⊕ D':label)+' · Число единиц';
   }
  });
 }
 const paletteButton=make('button','gz-hx');
 paletteButton.type='button';paletteButton.dataset.palette='';
 paletteButton.innerHTML='<span>Палитра</span>';
 paletteButton.title='Настроить цвета наложений, XOR, фона, контуров и находок';
 filter.append(paletteButton);
 const colors=group('colors','Цвета','#ffcc66',[filter],(w)=>[w-126,narrow()?35:8],'end',true);
 group('analysis','Дыры','#d5b0ff',[search],w=>[w-126,narrow()?61:colors.open&&!colors.state.xy?colors.body.offsetHeight+50:36],'end',true);

 const areaButton=make('button','fk-area-toggle gz-hx');
 areaButton.type='button';areaButton.innerHTML='<span>◇ Окружения</span>';
 view.append(areaButton);
 const areaItem={node:areaButton,state:prefs.areaButton??={},place:w=>narrow()?[w-126,165]:[w-258,92]};
 groups.push(areaItem);draggable(areaButton,areaItem);
 const areas=mountFourEnclosures({view,toggle:areaButton,scheme,listen,draw:drawField,canvas,reveal:revealSign});

 const signButton=make('button','fk-sign-toggle gz-hx'),signPanel=make('div','fk-signs');
 signButton.type='button';signButton.innerHTML='<span>⌕ Знаки</span>';
 signButton.title='Поиск букв, цифр и символов по всему полю · Перетащите кнопку для перемещения';
 signButton.setAttribute('aria-expanded','false');
 signPanel.hidden=true;view.append(signButton,signPanel);
 const signItem={node:signButton,state:prefs.signButton??={},place:w=>narrow()?[w-126,139]:[w-258,64]};
 const signBox={node:signPanel,state:prefs.signBox??={},place:(w,h,sw)=>[w-sw-(narrow()?6:46),narrow()?195:250]};
 const signs=FourSigns.mount({panel:signPanel,toggle:signButton,canvas,scheme,read:assemblyFrame,listen,
  draw:drawField,reveal:revealSign,stop:()=>pause(),layout});
 groups.push(signItem,signBox);draggable(signButton,signItem);draggable(signs.grip,signBox);

 const rectangle=FourRectangle.mount({view,brand,canvas,listen,read:assemblyFrame,draw:drawField,showRectangle,pause:()=>pause(),signs,signPanel});
 const assemblyButton=make('button','fk-assembly-toggle gz-hx');
 assemblyButton.type='button';
 assemblyButton.innerHTML='<span>△ Сборка</span>';
 assemblyButton.title='Треугольники на поле и сборка по бокам · Перетащите кнопку для перемещения';
 assemblyButton.setAttribute('aria-expanded','false');view.append(assemblyButton);
 const assemblyItem={node:assemblyButton,state:prefs.assembly??={},place:w=>narrow()?[w-126,113]:[w-258,36]};
 groups.push(assemblyItem);draggable(assemblyButton,assemblyItem);
 const assembly=FourAssembly.mount(assemblyButton,{view,read:assemblyFrame,drawField,
  example:k=>{assemblyExample(k);setPitch(null)},
  focus(on){
   view.classList.toggle('fk-assembling',on);
   for(const g of groups)if(g.body)expand(g,on?false:g.state.open??(g.initial&&!narrow()));
   layout();assemblyCamera(on);
  }
 });
 listen(assemblyButton,'click',()=>{
  if(!assemblyButton.dataset.dragged&&!assembly.close())assembly.open();
 });

 const findButton=make('button','fk-find-toggle gz-hx');
 findButton.type='button';findButton.innerHTML='<span>⌕ Поиск</span>';
 findButton.title='Поиск последовательностей · Перетащите кнопку для перемещения';
 findButton.setAttribute('aria-expanded','false');view.append(findButton);
 const findItem={node:findButton,state:prefs.find??={},place:w=>[w-(narrow()?126:258),narrow()?87:8]};
 groups.push(findItem);draggable(findButton,findItem);
 listen(findButton,'click',e=>{
  if(findButton.dataset.dragged){e.preventDefault();e.stopImmediatePropagation()}
 },true);
 // Use the same controls and geometry as the Spiral player. Shadow DOM
 // keeps their IDs separate from the stream player in the parent document.
 const bar=make('div','fk-player');
 bar.dataset.floating='';bar.setAttribute('role','group');bar.setAttribute('aria-label','Плеер Квадроромб');
 view.append(bar);
 const root=bar.attachShadow({mode:'open'});
 root.innerHTML='<link rel="stylesheet" href="../../mayatnik/rhomb-transport.css?v=1260">'+
  '<link rel="stylesheet" href="stream.css?v=237">'+
  '<div id="sp-player"><button id="sp-grip" title="Переместить плеер · Двойной щелчок возвращает на место" aria-label="Переместить плеер">⠿</button><label>Кадр </label></div>';
 const byId=id=>root.getElementById(id),player=window.RhombTransport;
 const frame=byId('sp-player');
 // The spare square above the drag handle is a manual colour switch.
 const strobe=document.createElement('button');
 strobe.id='four-strobe';strobe.type='button';
 strobe.setAttribute('aria-label','Стробоскоп · Поменять цвета 0 и 1 местами');
 strobe.innerHTML='<svg viewBox="0 0 24 24" width="20" height="20" aria-hidden="true"><path fill="currentColor" d="M14 1 3 14h8l-2 9L21 9h-8z"/></svg>';
 function syncStrobe(){
  strobe.setAttribute('aria-pressed',String(!!prefs.invert));
  strobe.title=prefs.invert?'Стробоскоп · Вернуть обычные цвета':'Стробоскоп · Поменять цвета 0 и 1 местами';
 }
 listen(strobe,'click',()=>{
  prefs.invert=!prefs.invert;
  syncStrobe();save();repaint();
 });
 syncStrobe();frame.prepend(strobe);
 frame.prepend(document.getElementById('kv-player-template').content.cloneNode(true));
 listen(num,'keydown',e=>{if(e.key==='Enter')num.blur()});
 num.dataset.step='';frame.querySelector('label').append(num);
 const item={node:bar,state:prefs.player??={},place:(w,h,b,t)=>[(w-b)/2,h-t-7]};
 groups.push(item);draggable(byId('sp-grip'),item);
 listen(byId('sp-grip'),'dblclick',()=>{delete item.state.xy;layout();save()});
 const controls=player.mountControls({byId,draftTwo:false,modern:true});
 const slider=byId('romb-frame-slider'),speed=byId('romb-speed'),speedText=byId('romb-speed-value');
 const play=byId('romb-play'),step=byId('romb-step-size'),minus=byId('romb-step-minus'),plus=byId('romb-step-plus');
 const back=byId('romb-step-back'),next=byId('romb-step');
 slider.min=0;slider.setAttribute('aria-label','Кадр К');
 step.setAttribute('aria-label','Кадров за шаг');
 const limit=()=>+num.max||1;
 const stride=()=>Math.max(1,Math.min(limit(),Math.trunc(+step.value)||1));
 player.mountStepEditor(step,minus,plus,true,stride,limit);
 player.bindSpeed(speed,speedText,true,null,true);
 if(prefs.speed!=null)speed.value=prefs.speed;
 step.value=prefs.step||1;
 let playing=false,timer=0;
 function syncSpeed(){
  const v=+speed.value,delay=player.delayAt(v);
  speedText.textContent=v===117?'Макс':v===116?'Экран':delay+' мс';
  speed.toggleAttribute('data-screen',v===116);speed.toggleAttribute('data-max',v===117);
  speed.setAttribute('aria-valuetext',speedText.textContent);
  const x=player.syncSliderOutline(controls.speedDecoration,speed.clientWidth,100*player.speedPosition(v));
  speed.style.setProperty('--speed-thumb-shift',(x-player.sliderThumbX(speed.clientWidth,100*v/117))+'px');
 }
 function syncStep(){
  step.value=stride();minus.disabled=stride()===1;plus.disabled=stride()===limit();
 }
 function sync(){
  const n=+num.value;
  slider.max=limit();slider.value=n;
  back.disabled=!n;next.disabled=n>=limit();
  byId('romb-frame-inline-value').textContent=n+' / '+limit();
  for(const zone of root.querySelectorAll('.romb-frame-zone'))zone.disabled=zone.dataset.direction==='back'?back.disabled:next.disabled;
  player.syncSliderOutline(controls.frameDecoration,slider.clientWidth,100*n/limit());
  if(!step.matches(':focus'))syncStep();
 }
 function schedule(){
  clearTimeout(timer);
  if(playing)timer=setTimeout(()=>{
   if(waiting()){schedule();return}
   seek(Math.min(limit(),+num.value+stride()));
   if(+num.value>=limit())pause();else schedule();
  },player.delayAt(+speed.value));
 }
 function setPlaying(on){
  playing=on;
  play.setAttribute('aria-pressed',String(on));play.setAttribute('aria-label',on?'Пауза':'Пуск');
  play.title=(on?'Пауза':'Пуск')+' · Пробел или двойной щелчок по полю';
  if(on&&+num.value>=limit())seek(0);
  schedule();
 }
 const pause=()=>setPlaying(false),toggle=()=>setPlaying(!playing);
 function manual(n){pause();seek(clamp(n,limit()))}
 play.onclick=toggle;byId('romb-reset').onclick=()=>manual(0);
 back.onclick=()=>manual(+num.value-stride());next.onclick=()=>manual(+num.value+stride());
 slider.oninput=()=>manual(+slider.value);
 step.onchange=()=>{syncStep();prefs.step=stride();save()};
 speed.oninput=()=>{syncSpeed();prefs.speed=+speed.value;save();schedule()};
 pause();
 let wasNarrow=narrow();
 const watcher=new ResizeObserver(()=>{
  if(wasNarrow!==narrow()){
   wasNarrow=narrow();
   for(const g of groups)if(g.body&&g.state.open===undefined&&g.initial&&!assembly.active)expand(g,!wasNarrow);
  }
  layout();syncSpeed();sync();
 });
 for(const node of [view,stage,bar,speed,slider])watcher.observe(node);
 // In clean mode, allow time for a double click before showing controls.
 let reveal=0,press;
 listen(canvas,'pointerdown',e=>{
  clearTimeout(reveal);press=e.button===0?[e.clientX,e.clientY]:null;
 });
 listen(canvas,'pointerup',e=>{
  if(mode===2&&press&&Math.hypot(e.clientX-press[0],e.clientY-press[1])<5)
   reveal=setTimeout(()=>{if(mode===2)screen(1)},400);
  press=null;
 });
 listen(canvas,'dblclick',e=>{if(!e.button){clearTimeout(reveal);e.preventDefault();toggle()}});
 listen(el('home'),'click',()=>{
  strip.reset();areas.reset();
  for(const g of groups){
   delete g.state.xy;
   if(g.body){delete g.state.pin;delete g.state.open;delete g.state.mini;expand(g,g.initial&&!narrow())}
  }
  save();layout();
 });

 const zen=el('zen'),lens=el('lens'),overview=el('overview'),fit=el('fit');
 function scale(u,all,limit){
  const reduced=u<1;
  if(average.hidden===reduced){average.hidden=!reduced;placeAverage()}
  const divisor=Math.round(1/u);
  const label=reduced&&u===1/divisor?'1/'+divisor:Number.isInteger(u)?(u>1?'+':'')+u:
   u<.01?'<0,01':u<1&&u>.995?'<1':u>1&&u<1.005?u.toFixed(3).replace('.',','):u.toFixed(u<10?2:1).replace('.',',');
  if(fit.firstElementChild.textContent!==label){
   fit.firstElementChild.textContent=label;
   fit.setAttribute('aria-label','Масштаб · '+label+' пикс. на клетку');
  }
  overview.setAttribute('aria-pressed',String(all));
  el('smaller').disabled=u<=1/limit;
  el('larger').disabled=u>=96;
 }
 const toggleOverview=()=>setPitch(overview.getAttribute('aria-pressed')==='true'?0:null);
 el('smaller').title='Уменьшить · ниже 1:1 с усреднением цветов';
 listen(el('larger'),'click',()=>average.hidden?adjust(1):setPitch(1));
 listen(el('smaller'),'click',()=>adjust(-1));
 listen(fit,'click',()=>setPitch(0));
 listen(overview,'click',toggleOverview);
 listen(el('digits'),'click',()=>setPitch(24));
 // HubOptics samples the actual canvas, including rotation and colour filters.
 const optics=window.HubOptics({host:view,canvas,singleLens:true,phaseCanvasAt:()=>canvas,
  redraw:()=>optics.refresh(),sizeKey:key+':lens-size',digitMinScale:Infinity});
 const defaults={...scheme},inkNames=Object.keys(defaults);
 const editor=FieldPalette.mount(view,paletteButton,'kvadrotron:four:palette:v1',{
  id:'fk-palette',label:'Палитра Квадроромба',defaults,right:Math.min(308,Math.max(0,innerWidth-308)),
  titles:{bits:'Биты',lines:'Контуры',areas:'Области',find:'Поиск'},
  build(tab,{line,hint}){
   if(tab==='bits'){
    line('Наложение',['one','1 × 1'],['two','2 × 1']);
    line('',['three','3 × 1','Наложение · 3 × 1'],['four','4 × 1','Наложение · 4 × 1']);
    line('Только нули',['zero','0','Ноль наложения']);
    line('XOR',['xor0','0'],['xor1','1']);
    hint('Ноль занимает клетку. Цвет остатка заменяет скрытые клетки, а при выключенном «Фоне» и пустые места.');
    return 'one';
   }
   if(tab==='lines'){
    line('Слои',...Array.from('ABCD',id=>['layer'+id,id]));
    line('Граница',['solid','Сплошная'],['broken','С разрывом']);
    line('Вершины',['rim','Обводка']);
    line('Клетки',['grid','Сетка']);
    hint('Цвета слоёв видны на подписях и контурах дыр. Сетка появляется при увеличении.');
    return 'layerA';
   }
   if(tab==='areas'){
    line('Окружения',['area0','0 в 1'],['area1','1 в 0']);
    line('Область',['wall','Внутри'],['edge','Край']);
    line('Выделение',['focus','Текущее']);
    line('Углы',['cut','Прореха']);
    hint('Для просмотра внешней области нажмите «Граница» в окне «Окружения».');
    return 'area0';
   }
   line('Поиск',['match','Находки'],['active','Текущая']);
   line('Знаки',['sign','Выделение']);
   line('Обводка',['outline','Снаружи'],['border','Внутри']);
   hint('У найденных знаков остаются индивидуальные цвета. Здесь настраиваются рамки и выделение своего знака.');
   return 'match';
  },
  onChange(values){
   inkNames.forEach((key,i)=>scheme[key]=values[i]);
   areas.setPalette();setPalette();
  }
 });
 if(new URLSearchParams(location.search).get('four-palette')==='1')editor.show(true);
 listen(dialog,'cancel',e=>{
  if(mode!==2&&editor.visible()){e.preventDefault();editor.show(false)}
 });
 function showLens(open){
  if(open){
   if(mode===2)screen(1);
   const box=lens.getBoundingClientRect(),edge=keys.dataset.edge;
   const r=Math.min(optics.capture().diameter,innerWidth,innerHeight)/2;
   const x=edge==='left'?box.right+r+6:edge==='right'?box.left-r-6:box.left+box.width/2;
   const y=edge==='top'?box.bottom+r+6:edge==='bottom'?box.top-r-6:box.top+box.height/2;
   const within=(p,span)=>Math.max(r,Math.min(span-r,p))/span;
   optics.restore({center:[within(x,innerWidth),within(y,innerHeight)],aim:[.5,.5]});
  }
  lens.setAttribute('aria-pressed',String(open));
  optics.show(open);
 }
 listen(lens,'click',()=>showLens(!optics.lensVisible));
 function screen(n){
  clearTimeout(reveal);
  if(n===2&&optics.lensVisible)showLens(false);
  if(n===2&&!signPanel.hidden&&canvas.classList.contains('fk-picking'))signs.escape();
  if(n===2)rectangle.clean();
  mode=n;view.classList.toggle('fk-clean',mode===2);
  zen.setAttribute('aria-pressed',String(mode!==0));
  zen.setAttribute('aria-label',mode?'Дзен · Скрыть кнопки':'Дзен · На весь экран с кнопками');
  zen.title=mode?'Скрыть кнопки · Нажатие колёсика. Esc — выйти':'Дзен · Нажатие колёсика';
  layout();
 }
 function toggleZen(){
  if(mode){screen(mode===1?2:1);return}
  screen(1);
  if(view.requestFullscreen&&document.fullscreenEnabled)view.requestFullscreen({navigationUI:'hide'}).catch(()=>{});
 }
 listen(zen,'click',toggleZen);
 listen(view,'pointerdown',e=>{
  if(e.button===1&&!e.composedPath()[0].closest('a,input,select')){
   e.preventDefault();e.stopPropagation();toggleZen();
  }
 });
 listen(view,'auxclick',e=>{if(e.button===1&&!e.target.closest('a'))e.preventDefault()});
 listen(document,'fullscreenchange',()=>{if(mode&&document.fullscreenElement!==view)screen(0)});
 listen(document,'keydown',e=>{
  if(!view.isConnected||e.ctrlKey||e.metaKey||e.altKey)return;
  const target=e.composedPath()[0];
  if(spiralPickerOpen(target))return;
  if(e.key==='Escape'&&mode!==2&&editor.visible()){
   e.preventDefault();e.stopPropagation();editor.show(false);return;
  }
  if(target.closest('#fk-palette'))return;
  if(e.key==='Escape'&&mode!==2&&(rectangle.escape()||areas.escape()||signs.escape()||escapeFind()||assembly.close())){
   e.preventDefault();e.stopPropagation();return;
  }
  if(e.target.closest('.fk-finder,.fk-signs,.fk-areas'))return;
  if(e.key==='Escape'&&optics.lensVisible){
   e.preventDefault();e.stopPropagation();showLens(false);lens.focus({preventScroll:true});return;
  }
  if(e.key==='Escape'&&mode){
   e.preventDefault();e.stopPropagation();screen(0);
   if(document.fullscreenElement===view)document.exitFullscreen().catch(()=>{});
   return;
  }
  if(target.closest('input,select,textarea'))return;
  if(!e.shiftKey&&['KeyL','KeyO','KeyZ'].includes(e.code)){
   e.stopPropagation();e.preventDefault();
   if(e.repeat)return;
   if(e.code==='KeyL')showLens(!optics.lensVisible);
   if(e.code==='KeyO')toggleOverview();
   if(e.code==='KeyZ')toggleZen();
   return;
  }
  if(target.closest('.sp-zoom,#hub-bit-lens')||![' ','ArrowLeft','ArrowRight'].includes(e.key))return;
  if(e.key===' '&&target.closest('button,a,[role=button]'))return;
  e.stopPropagation();e.preventDefault();
  if(e.key===' '){if(!e.repeat)toggle()}
  else manual(+num.value+(e.key==='ArrowRight'?1:-1)*stride());
 },true);
 layout();
 function setBackground(color){
  if(view.style.getPropertyValue('--fk-bg')===color)return;
  view.style.setProperty('--fk-bg',color);optics.setVoidColor(color);
 }
 return {setBackground,assembly,rectangle,signs,areas,find:{view,heading:brand,toggle:findButton},refreshAssembly:assembly.refresh,layout,pause,sync,syncXor,scale,get inverted(){return !!prefs.invert},refreshLens(){if(optics.lensVisible)optics.refresh()},
  destroy(){
   rectangle.destroy();editor.destroy();areas.destroy();clearTimeout(reveal);optics.show(false);watcher.disconnect();dialog.classList.remove('fk-wide');
   if(document.fullscreenElement===view)document.exitFullscreen().catch(()=>{});
  }};
}

if(document.querySelector('main#kv-four')){
 const field=document.getElementById('kv-four');
 let current;
 function openPreset(){
  const preset=['#four45','#fourpm'].includes(location.hash)?location.hash:'#four';
  current?.close();
  current=kvFour(field,{rows:384,limit:767,direction:'pend',n:3,preset,standalone:true});
 }
 openPreset();
 window.addEventListener('hashchange',()=>{
  if(['','#four','#four45','#fourpm'].includes(location.hash))openPreset();
 });
}
