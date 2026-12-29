'use strict';
// Shared by the stand-alone page and the Kvatroskop dialog.
// Romb-2 supplies its own transport when this view is embedded in the draft.
function mountFourWorkspace({dialog,canvas,num,el,standalone,listen,seek,share}){
 const make=(name,cls)=>{const node=document.createElement(name);node.className=cls;return node};
 const header=dialog.querySelector('header'),aside=dialog.querySelector('aside');
 const view=make('div','fk-view'),stage=canvas.parentElement;
 dialog.classList.add('fk-wide');
 view.append(stage);dialog.append(view);
 header.hidden=aside.hidden=true;
 const brand=make('nav','fk-brand');
 brand.setAttribute('aria-label','Вместе 4');
 brand.innerHTML='<a href="../../">Хаб</a><a href="../kvadrotron.html?v=27">Квадротрон</a><strong>Вместе 4</strong>'+
  '<button type="button" data-zen title="Дзен · Нажатие колёсика">Дзен</button>'+
  '<button type="button" data-home aria-label="Вернуть группы на места" title="Вернуть группы на места">↺</button>';
 view.append(brand);
 const key='kvadrotron:four:layout:1';
 let prefs={},level=4,mode=0;
 try{prefs=JSON.parse(localStorage.getItem(key))||{}}catch{}
 const save=()=>{try{localStorage.setItem(key,JSON.stringify(prefs))}catch{}};
 const groups=[],clamp=(n,max)=>Math.min(Math.max(n,0),Math.max(0,max));
 const narrow=()=>view.clientWidth<840;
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
   position(item);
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
  const w=view.clientWidth,h=view.clientHeight;
  const {node,body}=g;
  if(body)body.style.maxHeight=Math.max(36,h-32)+'px';
  const [x,y]=g.state.xy||g.place(w,h,node.offsetWidth,node.offsetHeight);
  const left=clamp(x,w-node.offsetWidth),top=clamp(y,h-node.offsetHeight);
  node.style.left=left+'px';node.style.top=top+'px';
  if(body){
   const above=body.scrollHeight>h-top-26&&top>h-top-26;
   node.toggleAttribute('data-above',above);
   body.style.maxHeight=Math.max(30,(above?top:h-top-24)-3)+'px';
   const edge=g.align==='end'?120-body.offsetWidth:g.align==='center'?(120-body.offsetWidth)/2:0;
   body.style.left=(clamp(left+edge,w-body.offsetWidth)-left)+'px';
  }
 }
 function layout(){
  for(const g of groups)position(g);
 }
 function expand(g,on){
  g.open=on;
  g.body.hidden=!on;
  g.ui.sync({open:on,pinned:!!g.state.pin});
  if(on)g.node.style.zIndex=++level;
 }
 function group(id,title,color,items,place,align='start',initial=false){
  const node=make('div','fk-group'),body=make('div','fk-body'),state=prefs[id]??={};
  node.style.setProperty('--c',color);node.dataset.group=id;
  body.id='four-'+id;body.append(...items);
  const g={node,body,state,place,align,initial};
  function toggle(on){
   if(on&&narrow())for(const other of groups)if(other!==g&&other.body&&!other.state.pin)expand(other,false);
   state.open=on;expand(g,on);layout();save();
  }
  const ui=g.ui=ZerkGroupHeader.create({title,dualPins:true,
   onToggle:()=>{if(!ui.head.dataset.dragged)toggle(!g.open)},
   onPin:()=>{state.pin=!state.pin;toggle(g.open||state.pin)}
  });
  ui.head.setAttribute('aria-controls',body.id);
  ui.head.title='Нажмите для раскрытия. Перетаскивайте за название.';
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
 scenes.append(el('back'),link('Кватроскоп','./?v=230'),link('Спирали','./?v=230#spiral/serp/512/131328/both/3505'),
  el('first'),el('pm'),el('pair'),el('prevset'),el('same'),el('example'),el('transfer'));
 if(!standalone){
  const page=link('Отдельная страница ↗','four.html?v=1');
  page.target='_blank';page.rel='noopener';
  const update=()=>{page.href='four.html?v=1&four='+encodeURIComponent(JSON.stringify(share()))};
  listen(page,'pointerdown',update);listen(page,'click',update);
  scenes.append(page);
 }
 const guide=el('guide');
 guide.className='gz-hx';guide.innerHTML='<span>Как считаем ↗</span>';
 scenes.append(guide);
 const tools=el('tools'),percent=make('span','fk-percent');
 tools.insertBefore(percent,el('in'));
 const search=dialog.querySelector('.fk-search');
 const layers=el('layers');
 const source=el('src').closest('.fk-row');
 const filter=dialog.querySelector('.fk-filter');
 group('scenes','Варианты','#9ac6ff',[scenes],(w)=>narrow()?[3,33]:[w/2-60,4],'center');
 group('layers','Слои','#7ceac3',[source,layers],()=>narrow()?[3,60]:[8,43],'start',true);
 const colors=group('colors','Цвета','#ffcc66',[filter],(w)=>[w-126,narrow()?33:8],'end',true);
 group('analysis','Дыры','#d5b0ff',[search],w=>[w-126,narrow()?60:colors.open&&!colors.state.xy?148:36],'end',true);
 group('zoom','Масштаб','#80d8ff',[tools],(w,h)=>narrow()?[3,87]:[w-126,h-75],'end',true);

 // Use the same controls and geometry as the Spiral player. Shadow DOM
 // keeps their IDs separate from the stream player in the parent document.
 const bar=make('div','fk-player');
 bar.dataset.floating='';bar.setAttribute('role','group');bar.setAttribute('aria-label','Плеер Вместе 4');
 view.append(bar);
 const root=bar.attachShadow({mode:'open'});
 root.innerHTML='<link rel="stylesheet" href="../../mayatnik/rhomb-transport.css?v=1260">'+
  '<link rel="stylesheet" href="stream.css?v=227">'+
  '<div id="sp-player"><button id="sp-grip" title="Переместить плеер · Двойной щелчок возвращает на место" aria-label="Переместить плеер">⠿</button><label>Кадр </label></div>';
 const byId=id=>root.getElementById(id),player=window.RhombTransport;
 const frame=byId('sp-player');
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
 const watcher=new ResizeObserver(()=>{layout();syncSpeed();sync()});
 for(const node of [view,bar,speed,slider])watcher.observe(node);
 listen(canvas,'dblclick',e=>{if(!e.button){e.preventDefault();toggle()}});
 listen(el('home'),'click',()=>{
  for(const g of groups){
   delete g.state.xy;
   if(g.body){delete g.state.pin;delete g.state.open;expand(g,g.initial&&!narrow())}
  }
  save();layout();
 });

 const zen=el('zen');
 function screen(n){
  mode=n;view.classList.toggle('fk-clean',mode===2);
  zen.setAttribute('aria-pressed',String(mode!==0));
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
  if(e.key==='Escape'&&mode){
   e.preventDefault();e.stopPropagation();screen(0);
   if(document.fullscreenElement===view)document.exitFullscreen().catch(()=>{});
   return;
  }
  if(target.closest('input,select,textarea')||![' ','ArrowLeft','ArrowRight'].includes(e.key))return;
  if(e.key===' '&&target.closest('button,a,[role=button]'))return;
  e.stopPropagation();e.preventDefault();
  if(e.key===' '){if(!e.repeat)toggle()}
  else manual(+num.value+(e.key==='ArrowRight'?1:-1)*stride());
 },true);
 layout();
 return {layout,pause,sync,scale:zoom=>{percent.textContent=+(zoom*100).toFixed(1)+'%'},
  destroy(){watcher.disconnect();dialog.classList.remove('fk-wide');if(document.fullscreenElement===view)document.exitFullscreen().catch(()=>{})}};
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
