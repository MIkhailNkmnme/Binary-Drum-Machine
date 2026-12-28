(() => {
  'use strict';
  /* Слои Хаба v0.069 · общая библиотека кадров */
  const rhomb = document.getElementById('hubRhombSceneFrame');
  const triangle = document.getElementById('hubTriangleLayerFrame');
  const sceneLink = document.getElementById('hubRhombSceneLink');
  const fractalLink = document.getElementById('hubFractalSceneLink');
  const fractalButton = document.getElementById('hubFractalPreset');
  let fractalActive = false;
  const buttons = [...document.querySelectorAll('#hubSceneButtons [data-hub-scene]')];
  const triangleMenu = document.getElementById('hubTriangleMenu');
  const triangleMenuTitle = triangleMenu.querySelector('.hubSceneButton');
  const alignedFieldButtons = [...triangleMenu.querySelectorAll('[data-hub-aligned-field]')];
  const panel = document.getElementById('hubLayersPanel'), toggle = document.getElementById('hubLayersToggle');
  const rows = document.getElementById('hubLayerRows'), lengths = document.getElementById('hubTriangleLengths');
  const names = {rhomb:'Ромб', triangle:'2M', compare:'Треугъ'};
  const pairModel = window.MayatnikRhombTrianglePair;
  const key = 'zerk_hub_layers_v1';
  const blendMenu = document.getElementById('hubLayerBlend');
  const blendLabel = document.getElementById('hubLayerBlendLabel');
  const blendModes = {transparent:'Прозрачное',xor:'XOR',xnor:'XNOR',and:'AND',or:'OR'};
  const messageOrigin = location.protocol === 'file:' ? 'null' : location.origin;
  const targetOrigin = messageOrigin === 'null' ? '*' : messageOrigin;
  const state = {order:['rhomb','triangle','compare'], layers:{rhomb:{enabled:true,alpha:1},triangle:{enabled:false,alpha:.55},compare:{enabled:false,alpha:.55}}, length:'2', pair:pairModel.defaults, blend:'transparent', preset:''};
  let playing = false, zen = false;
  let openingSnapshot=null, readingSnapshot=location.hash.startsWith("#hub=");
  let cropShortcutAvailable = false;
  let bundle = null, triangleReady = false, compareQueue = Promise.resolve(), triangleSettings = null;
  try {
    const saved = JSON.parse(localStorage.getItem(key));
    if (saved) {
      if (saved.preset === 'fractal') state.preset = 'fractal';
      if (Object.hasOwn(blendModes,saved.blend)) state.blend = saved.blend;
      for (const id of Object.keys(names)) {
        state.layers[id].enabled = saved.layers?.[id]?.enabled === true;
        const alpha = saved.layers?.[id]?.alpha;
        if (Number.isFinite(alpha)) state.layers[id].alpha = Math.max(0,Math.min(1,alpha));
      }
      if (saved.order?.length === 3 && new Set(saved.order).size === 3 && saved.order.every(id => Object.hasOwn(names,id))) state.order = saved.order;
      if (['1','1.5','2','4','8','unlimited'].includes(saved.length)) state.length = saved.length;
      state.pair = pairModel.normalize(saved.pair);
    } else state.layers.compare.enabled = localStorage.getItem('zerk_hub_rhomb_triangles') === 'on';
  } catch { /* Optional preferences. */ }
  // Hidden scene switches must not leave the main field blank or load a hidden 2M layer.
  state.layers.rhomb.enabled = true;
  state.layers.triangle.enabled = false;
  const openingPreset = 'level-bit-6-512';
  const launch = new URLSearchParams(location.search);
  state.preset = '';
  if (launch.has('scene')) {state.layers.rhomb.enabled=false;state.layers.compare.enabled=true;}
  if (launch.get('preset') === 'fractal') {
    state.preset='fractal';state.layers.rhomb.enabled=true;state.layers.triangle.enabled=state.layers.compare.enabled=false;
  } else if (!launch.has('scene') && !launch.has('referenceFrame') &&
             (!launch.has('preset') || launch.get('preset') === openingPreset)) {
    state.preset=openingPreset;
    state.layers.rhomb.alpha=1;
    state.layers.compare.enabled=false;
  }
  fractalActive = state.preset === 'fractal';
  function save() { try { localStorage.setItem(key,JSON.stringify(state)); } catch { /* Optional preferences. */ } }
  function send(view,message,transfer=[]) { if(view.hasAttribute('src')) view.contentWindow?.postMessage(message,targetOrigin,transfer); }
  function sourceUrl(feed=false) {
    const fractal = !feed && state.preset === 'fractal';
    const params = new URLSearchParams(location.search);
    const url=new URL((fractal ? fractalLink : sceneLink).href); url.searchParams.set('hub','scene'); url.searchParams.set('v','726');
    if (!feed && openingSnapshot) {
      const {code,grid}=openingSnapshot;
      openingSnapshot=null;
      url.searchParams.set('snapshot','1');
      if (grid) url.searchParams.set('phaseGrid','1');
      url.hash='romb='+code+'&preset='+(grid ? openingPreset : 'snapshot');
      return url.href;
    }
    if (!feed && params.get('arrows')==='1') url.searchParams.set('arrows','1');
    if(fractal) url.searchParams.set('preset','fractal');
    if(feed) url.searchParams.set('triangleLayer','1');
    else if(state.preset === openingPreset) {
      // Take the frame, camera and ink from the same card as the Romb-2 gallery.
      url.searchParams.set('phaseGrid','1');
      url.hash='preset='+openingPreset;
    } else {
      url.searchParams.set('startFrame',fractal ? fractalLink.dataset.frame : '500');
      const reference = params.get('referenceFrame');
      if(reference && !fractal) url.searchParams.set('referenceFrame',reference);
      else if (!fractal && !params.has('scene')) url.searchParams.set('preset','pendulum');
    }
    return url.href;
  }
  function cloneTriangleSettings(settings) {
    let remaining = 10000;
    function copy(value, depth) {
      if (--remaining < 0 || depth > 16) throw new Error('Слишком большие настройки 2M');
      if (value === null || typeof value === 'boolean') return value;
      if (typeof value === 'number' && Number.isFinite(value)) return value;
      if (typeof value === 'string' && value.length <= 100000) return value;
      if (Array.isArray(value)) return value.map(item => copy(item, depth + 1));
      if (value && typeof value === 'object') {
        const result = {};
        for (const [name, item] of Object.entries(value)) {
          if (['__proto__','prototype','constructor'].includes(name)) throw new Error('Повреждены настройки 2M');
          result[name] = copy(item, depth + 1);
        }
        return result;
      }
      throw new Error('Повреждены настройки 2M');
    }
    if (!settings || typeof settings !== 'object' || Array.isArray(settings)) throw new Error('Нет настроек 2M');
    return copy(settings, 0);
  }
  function storedTriangleSettings() {
    if (triangleSettings) return cloneTriangleSettings(triangleSettings);
    try {
      const saved = JSON.parse(localStorage.getItem('zerk_hub_triangle_scene_settings'));
      return saved ? cloneTriangleSettings(saved) : null;
    } catch { return null; }
  }
  function captureScene() {
    const scene = {version:1, order:state.order.slice(), layers:{}, length:state.length, pair:{...state.pair}, blend:state.blend, preset:state.preset,
      compareSettings:window.HubTrianglePlayback.captureSettings()};
    for (const id of Object.keys(names)) scene.layers[id] = {...state.layers[id]};
    const settings = storedTriangleSettings();
    if (settings) scene.triangleSettings = settings;
    return scene;
  }
  function validateScene(scene) {
    if (!scene || scene.version !== 1 || !Array.isArray(scene.order) || scene.order.length !== 3 ||
        new Set(scene.order).size !== 3 || scene.order.some(id => !Object.hasOwn(names,id)) ||
        !['1','1.5','2','4','8','unlimited'].includes(scene.length)) throw new Error('Повреждены настройки слоёв Хаба');
    const layers = {};
    for (const id of Object.keys(names)) {
      const layer = scene.layers?.[id];
      if (!layer || typeof layer.enabled !== 'boolean' || !Number.isFinite(layer.alpha) ||
          layer.alpha < 0 || layer.alpha > 1) throw new Error('Повреждён слой Хаба: '+names[id]);
      layers[id] = {enabled:layer.enabled, alpha:layer.alpha};
    }
    if (scene.blend !== undefined && !Object.hasOwn(blendModes,scene.blend)) throw new Error("Неизвестный способ наложения Хаба");
    const restored = {version:1, order:scene.order.slice(), layers, length:scene.length, pair:pairModel.normalize(scene.pair), blend:scene.blend ?? "transparent", preset:[openingPreset,'fractal'].includes(scene.preset) ? scene.preset : '',
      compareSettings:window.HubTrianglePlayback.validateSettings(scene.compareSettings)};
    if (Object.hasOwn(scene,'triangleSettings')) restored.triangleSettings = cloneTriangleSettings(scene.triangleSettings);
    return restored;
  }
  function restoreScene(scene,persist=true) {
    // Validate the entire parent payload before changing controls or persistence.
    const restored = validateScene(scene);
    cancelBundle();
    state.order = restored.order; state.layers = restored.layers; state.length = restored.length; state.pair = restored.pair;
    state.blend = restored.blend; state.preset = restored.preset; fractalActive = state.preset === 'fractal';
    if (restored.triangleSettings) {
      triangleSettings = restored.triangleSettings;
      if (persist) try { localStorage.setItem('zerk_hub_triangle_scene_settings',JSON.stringify(triangleSettings)); } catch {}
      send(triangle,{type:'zerk-hub-frame-library-triangle-settings',settings:triangleSettings});
    }
    if (persist || restored.layers.compare.enabled) window.HubTrianglePlayback.restoreSettings(restored.compareSettings);
    sync(); if (persist) save();
    return captureScene();
  }
  const rowElements = new Map();
  for (const id of Object.keys(names)) {
    const row=document.createElement('div');row.className='hubLayerRow';
    const enabled=document.createElement('button');enabled.type='button';enabled.textContent=names[id];enabled.title='Включить или выключить слой';
    enabled.addEventListener('click',()=>changeLayer(id));
    const alpha=document.createElement('input');alpha.type='range';alpha.min='0';alpha.max='100';alpha.step='1';alpha.setAttribute('aria-label','Непрозрачность: '+names[id]);
    const number=document.createElement('output');
    alpha.addEventListener('input',()=>{state.layers[id].alpha=Number(alpha.value)/100;sync();save();});
    row.append(enabled,alpha,number);
    for(const [delta,glyph,label] of [[-1,'↓','Опустить слой'],[1,'↑','Поднять слой']]) {
      const button=document.createElement('button');button.type='button';button.textContent=glyph;button.title=label;
      button.addEventListener('click',()=>{const from=state.order.indexOf(id),to=from+delta;if(to<0||to>=3)return;[state.order[from],state.order[to]]=[state.order[to],state.order[from]];sync();save();});
      row.append(button);
    }
    rowElements.set(id,{row,enabled,alpha,number,down:row.children[3],up:row.children[4]}); rows.append(row);
  }
  for(const [value,label] of [['1','N−1'],['1.5','1,5N'],['2','2N−1'],['4','4N−1'],['8','8N−1'],['unlimited','∞']]) {
    const button=document.createElement('button');button.type='button';button.textContent=label;button.dataset.length=value;
    button.title='Минимальная ширина общего поля 2M: '+label;
    button.addEventListener('click',()=>{state.length=value;sync();save();});lengths.append(button);
  }
  // Keep the original controls and listeners; only place them in the common layer menu.
  const settings=document.getElementById('hubTriangleSettings');
  for(const child of [...document.getElementById('hubCompareViewMenu').children]) {
    if(child.id.startsWith('hubFour') || ['hubCompareCounts','hubCompareAreas','hubCompareEvents','hubCompareSpeed'].includes(child.id)) continue;
    settings.append(child);
  }
  function standardButton(button) {
    button.classList.add('gz-hx');
    if (!button.querySelector('.gz-nm')) {
      const label=document.createElement('span');label.className='gz-nm';label.textContent=button.textContent;button.replaceChildren(label);
    }
    return {type:'control',node:button};
  }
  const pairInputs = {};
  const pairItems = [
    ['gap', 'Зазор', 'Расстояние между основаниями в начальной позиции, в битах'],
    ['reach', 'Ход', 'Максимальный ход каждого Маятника от его начальной вершины, в битах']
  ].map(([name, caption, hint]) => {
    const label = document.createElement('label'), input = document.createElement('input');
    label.className = 'hubPairValue'; label.title = hint;
    input.type = 'number'; input.min = '0'; input.max = String(pairModel.limit); input.step = '1'; input.required = true;
    input.setAttribute('aria-label', hint);
    input.addEventListener('change', () => {
      if (input.validity.valid) {
        state.pair = {...state.pair, [name]:input.valueAsNumber};
        sync(); save();
      }
      input.value = state.pair[name];
    });
    pairInputs[name] = input;
    label.append(caption, input);
    return {type:'control',node:label};
  });
  const pairDirection = document.createElement('button');
  pairDirection.type = 'button';
  pairDirection.textContent = 'Навстречу';
  pairDirection.addEventListener('click', () => {
    state.pair = {...state.pair, inward:!state.pair.inward};
    sync(); save();
  });
  pairItems.push(standardButton(pairDirection));
  const groupDefinitions=Object.keys(names).map((id,index)=>{
    const item=rowElements.get(id), opacity=document.createElement('label');
    opacity.className='hubLayerOpacity';opacity.title='Непрозрачность: '+names[id];opacity.append(item.alpha,item.number);
    item.down.textContent='Опустить';item.up.textContent='Поднять';
    return {id,title:names[id],color:['#9dceef','#91db80','#dda0d2'][index],open:index===0,
      items:[standardButton(item.enabled), ...(id === 'triangle' ? pairItems : []),
        {type:'control',node:opacity},standardButton(item.up),standardButton(item.down)]};
  });
  groupDefinitions.push({id:'length',title:'Поле 2M',tip:'Минимальная ширина общего поля',color:'#edbd76',items:[...lengths.children].map(standardButton)});
  groupDefinitions.push({id:'triangle-settings',title:'Треугъ',tip:'Режим и палитра треугольников',color:'#bf94e8',items:[...settings.children].map(node=>({type:'control',node}))});
  const groupRail=window.ZerkGrozd.rail(document.getElementById('hubLayerGroups'),{
    key:'hub-layer-controls',oneCol:true,groups:groupDefinitions,
    headerFactory:group=>window.ZerkGroupHeader.create({title:group.title,className:'gz-hx gz-head',titleClass:'gz-nm',pinClass:'gz-pin',iconClass:'gz-mico',arrowClass:'gz-ar',dualPins:true})
  });
  function groupBacking(group) {
    const height=group.offsetHeight;if(!height)return;
    const ns='http://www.w3.org/2000/svg';let svg=group.querySelector(':scope > .hubLayerBacking');
    if(!svg){svg=document.createElementNS(ns,'svg');svg.classList.add('hubLayerBacking');svg.setAttribute('aria-hidden','true');group.prepend(svg);}
    svg.setAttribute('viewBox','0 0 124 '+height);
    const cells=[...group.querySelectorAll('.gz-head,.gz-wide > .gz-hx')].filter(node=>node.getClientRects().length);
    const ys=cells.map(node=>node.getBoundingClientRect().top-group.getBoundingClientRect().top+12);
    const left=['8,0',...ys.flatMap(y=>['6,'+(y-13),'0,'+y,'6,'+(y+13)]),'8,'+height];
    const right=['116,'+height,...ys.slice().reverse().flatMap(y=>['118,'+(y+13),'124,'+y,'118,'+(y-13)]),'116,0'];
    const shape=document.createElementNS(ns,'polygon');shape.setAttribute('points',left.concat(right).join(' '));shape.setAttribute('fill','#0e1116');
    const caps=document.createElementNS(ns,'path');caps.setAttribute('d','M12 9 22 1 H102 L112 9 M12 '+(height-9)+' 22 '+(height-1)+' H102 L112 '+(height-9));caps.setAttribute('fill','none');caps.setAttribute('stroke','currentColor');
    svg.replaceChildren(shape,caps);
  }
  const backingObserver=new ResizeObserver(entries=>entries.forEach(({target})=>groupBacking(target)));
  let miniHeaders={};try{miniHeaders=JSON.parse(localStorage.getItem('zerk_hub_layer_minis'))||{};}catch{}
  for(const group of groupRail.el.children){
    backingObserver.observe(group);
    const head=group.querySelector('.gz-head'),view=window.ZerkGroupHeader.parts(head);
    view.sync({mini:!!miniHeaders[group.dataset.id]});
    head.addEventListener('contextmenu',event=>{
      event.preventDefault();event.stopPropagation();
      miniHeaders[group.dataset.id]=!miniHeaders[group.dataset.id];view.sync({mini:miniHeaders[group.dataset.id]});
      try{localStorage.setItem('zerk_hub_layer_minis',JSON.stringify(miniHeaders));}catch{}
    });
  }
  panel.addEventListener('click',event=>{
    const button=event.target.closest('button.gz-hx');if(!button)return;
    button.classList.toggle('hubLayerOffHover',button.getAttribute('aria-pressed')==='false');
  });
  panel.addEventListener('pointerout',event=>{
    const button=event.target.closest('button.gz-hx');
    if(button&&!button.contains(event.relatedTarget))button.classList.remove('hubLayerOffHover');
  });
  groupRail.el.addEventListener('click',()=>requestAnimationFrame(()=>[...groupRail.el.children].forEach(groupBacking)));
  function changeLayer(id){state.layers[id].enabled=!state.layers[id].enabled;sync();save();}
  function syncPlayback(){
    window.HubRhombTriangles?.setActive(state.layers.compare.enabled);
    window.HubTrianglePlayback?.setPlaying(false);
    send(triangle,{type:'zerk-hub-triangle-layer',active:state.layers.triangle.enabled});
  }
  function cancelBundle(){
    if(bundle){bundle.triangle?.close();bundle.compare?.close();bundle=null;}
  }
  function invalidate(){
    cancelBundle();send(rhomb,{type:'zerk-hub-layers-invalidate'});
  }
  function dispatchTriangle(job){
    if(triangleReady && job.needTriangle)send(triangle,{type:'zerk-hub-layer-seek',request:job.request,frame:job.frame,step:job.step,length:state.length,pair:state.pair,grid:job.grid});
  }
  function finishBundle(job){
    if(bundle!==job || (job.needTriangle&&!job.triangle) || (job.needCompare&&!job.compare))return;
    bundle=null;
    send(rhomb,{type:'zerk-hub-layer-bundle',request:job.request,frame:job.frame,triangle:job.triangle,compare:job.compare},[job.triangle,job.compare].filter(Boolean));
  }
  function failBundle(job,error){
    if(bundle!==job)return;
    cancelBundle();send(rhomb,{type:'zerk-hub-layer-error',request:job.request,message:error.message || String(error)});
  }
  let fullAligned = false;
  function requestBundle(data){
    cancelBundle();
    const job=bundle={request:data.request,frame:data.frame,step:data.step,grid:data.grid,needTriangle:state.layers.triangle.enabled,needCompare:state.layers.compare.enabled,triangle:null,compare:null};
    dispatchTriangle(job);
    if(job.needCompare){
      compareQueue=compareQueue.then(async()=>{
        if(bundle!==job)return;
        try{
          const bitmap=await window.HubRhombTriangles.captureFrame(job.step,{...job.grid,fullAligned},()=>bundle===job);
          if(bundle!==job){bitmap?.close();return;}
          job.compare=bitmap;finishBundle(job);
        }catch(error){failBundle(job,error);}
      });
    }
    finishBundle(job);
  }
  function syncAlignedFields(){
    const active = state.layers.compare.enabled;
    const fields = active ? window.HubTrianglePlayback.alignedFields() : [];
    triangleMenuTitle.toggleAttribute('data-layer-active', active);
    for (const button of alignedFieldButtons) {
      button.setAttribute('aria-pressed', String(fields.includes(Number(button.dataset.hubAlignedField))));
    }
  }
  function sync(){
    if (readingSnapshot) return;
    cancelBundle();
    document.body.classList.add('hub-rhomb-active');rhomb.hidden=false;
    document.getElementById('hubFourFrame').hidden=true;
    if(!rhomb.hasAttribute('src'))rhomb.src=sourceUrl();
    if(state.layers.triangle.enabled&&!triangle.hasAttribute('src'))triangle.src=sourceUrl(true);
    for(const button of buttons)button.setAttribute('aria-pressed',String(state.layers[button.dataset.hubScene].enabled && (button.dataset.hubScene !== 'rhomb' || !fractalActive)));
    syncAlignedFields();
    fractalButton.setAttribute('aria-pressed',String(state.layers.rhomb.enabled && fractalActive));
    const multiple = Object.values(state.layers).filter(layer=>layer.enabled).length > 1;
    blendMenu.hidden = !multiple;
    if (!multiple) blendMenu.open = false;
    blendLabel.textContent = blendModes[state.blend];
    for (const button of blendMenu.querySelectorAll('[data-layer-blend]')) button.setAttribute('aria-pressed',String(button.dataset.layerBlend===state.blend));
    for(const id of state.order){
      const item=rowElements.get(id),layer=state.layers[id];
      item.alpha.disabled = multiple && state.blend !== 'transparent';
      item.alpha.title = item.alpha.disabled ? 'Непрозрачность применяется в режиме Прозрачное' : 'Непрозрачность: '+names[id];
      item.enabled.setAttribute('aria-pressed',String(layer.enabled));item.alpha.value=String(Math.round(layer.alpha*100));item.number.textContent=item.alpha.value+'%';
      item.row.style.order=String(state.order.indexOf(id));
      item.down.disabled=state.order.indexOf(id)===0;item.up.disabled=state.order.indexOf(id)===2;
    }
    for(const button of panel.querySelectorAll('[data-length]'))button.setAttribute('aria-pressed',String(button.dataset.length===state.length));
    for (const [name,input] of Object.entries(pairInputs)) if (input !== document.activeElement) input.value = state.pair[name];
    const direction = state.pair.inward ? 'Навстречу' : 'Врозь';
    pairDirection.firstElementChild.textContent = direction;
    pairDirection.title = 'Первый ход ' + direction.toLowerCase() + '. Нажмите, чтобы поменять направление';
    pairDirection.setAttribute('aria-pressed', String(state.pair.inward));
    send(rhomb,{type:'zerk-hub-rhomb-scene',active:true,triangles:state.layers.compare.enabled,layers:state.layers,order:state.order,blend:state.blend,length:state.length,pair:state.pair});
    syncPlayback();
  }
  function selectPreset(preset) {
    if (state.preset === preset) { changeLayer('rhomb'); return; }
    cancelBundle(); state.preset=preset; fractalActive=preset==='fractal';
    state.layers.rhomb.enabled=true; state.layers.triangle.enabled=state.layers.compare.enabled=false;
    rhomb.src=sourceUrl(); sync(); save();
  }
  for(const button of buttons)button.addEventListener('click',()=>button.dataset.hubScene==='rhomb' && state.preset==='fractal' ? selectPreset('') : changeLayer(button.dataset.hubScene));
  for (const button of alignedFieldButtons) button.addEventListener('click', () => {
    state.layers.compare.enabled = window.HubTrianglePlayback.toggleAlignedField(Number(button.dataset.hubAlignedField), state.layers.compare.enabled);
    sync(); save();
  });
  fractalButton.addEventListener('click',()=>selectPreset('fractal'));
  for (const button of blendMenu.querySelectorAll('[data-layer-blend]')) button.addEventListener('click',()=>{
    state.blend=button.dataset.layerBlend; blendMenu.open=false; sync(); save(); blendMenu.querySelector('summary').focus();
  });
  document.addEventListener('pointerdown',event=>{
    if(!blendMenu.contains(event.target))blendMenu.open=false;
  });
  blendMenu.addEventListener('toggle',()=>{if(blendMenu.open){panel.hidden=true;toggle.setAttribute('aria-expanded','false');}});
  blendMenu.addEventListener('keydown',event=>{if(event.key==='Escape'){blendMenu.open=false;event.stopPropagation();blendMenu.querySelector('summary').focus();}});
  toggle.addEventListener('click',()=>{panel.hidden=!panel.hidden;toggle.setAttribute('aria-expanded',String(!panel.hidden));});
  const lensButton=document.querySelector('[data-hub-view="lens"]');
  const phaseCountButton=document.querySelector('[data-hub-view="phases"]');
  const digitButton=document.querySelector('[data-hub-view="digits"]');
  // The averaging button belongs to the embedded scene. Its anchor is
  // the real minus button in the parent, also in the two-column layout.
  const minus=document.getElementById('hubZoomOut');
  function alignAverage(){
    const badge=rhomb.contentDocument?.getElementById('romb-current-average');
    const box=minus.getBoundingClientRect();
    if (!badge || !box.width) return;
    const frame=rhomb.getBoundingClientRect();
    badge.style.left='auto';
    badge.style.right=(frame.right-box.left+6)+'px';
    badge.style.top='var(--hub-average-y,'+(box.top-frame.top+box.height/2)+'px)';
    badge.style.bottom='auto';
    badge.style.transform='translateY(-50%)';
  }
  rhomb.addEventListener('load',alignAverage);
  new ResizeObserver(alignAverage).observe(lensButton.parentElement);
  window.addEventListener('resize',alignAverage);
  let lensOpen=false;
  function syncLens(){
    lensButton.setAttribute('aria-pressed',String(lensOpen));
    send(rhomb,{type:'zerk-hub-view',lens:lensOpen});
  }
  function closeLens(){
    if (!lensOpen) return false;
    lensOpen=false;
    syncLens();
    return true;
  }
  const zenButton=document.querySelector('[data-hub-view="zen"]');
  const screenRoot=document.documentElement;
  const fullElement=()=>document.fullscreenElement || document.webkitFullscreenElement;
  let zenFullscreen=false;
  async function changeZenScreen(open) {
    if (open) {
      // Leave a pre-existing fullscreen session under its owner's control.
      if (fullElement() || zenFullscreen) return;
      const request=screenRoot.requestFullscreen || screenRoot.webkitRequestFullscreen;
      zenFullscreen=true;
      try {
        if (!request) throw new Error();
        await request.call(screenRoot);
      } catch {
        zenFullscreen=false;
        if (zen) window.HubSnapshot.notify('Дзен включён. Браузер не разрешил открыть страницу на весь экран.');
      }
    } else if (zenFullscreen && fullElement()===screenRoot) {
      zenFullscreen=false;
      const exit=document.exitFullscreen || document.webkitExitFullscreen;
      try { await exit.call(document); } catch { /* The browser may already be exiting. */ }
    }
  }
  function onZenScreenChange() {
    if (!zenFullscreen) return;
    if (!fullElement()) {
      zenFullscreen=false;
      if (zen) setZen(false);
    } else if (!zen) {
      // A second press can precede the browser's entry event.
      changeZenScreen(false);
    }
  }
  document.addEventListener('fullscreenchange',onZenScreenChange);
  document.addEventListener('webkitfullscreenchange',onZenScreenChange);
  function setZen(value){
    const changed=zen!==value;
    zen=value;
    if (changed) changeZenScreen(zen);
    document.body.classList.toggle('hubLayerZen',zen);
    document.dispatchEvent(new Event('hubSceneChange'));
    zenButton.setAttribute('aria-pressed',String(zen));
    zenButton.title=zen?'Выйти из Дзена':'Включить Дзен на весь экран';
    zenButton.setAttribute('aria-label',zenButton.title);
    // Zen hides the control only. Closing the lens would clear its pinned point.
    send(rhomb,{type:'zerk-hub-view',zen});
  }
  rhomb.addEventListener('load',()=>document.body.classList.remove('hubPhaseView'));
  // The rail catches the first click during capture. Only a real navigation
  // reaches the link, so a pinned label never freezes the frame too early.
  const draftLink=document.getElementById('hubDraftSceneLink');
  function transferToDraft(event) {
    if (event.defaultPrevented || (event.type==='auxclick' && event.button!==1)) return;
    try {
      const hash=rhomb.contentWindow?.captureHubDraftHash?.();
      if (!hash) throw Error('Дождитесь загрузки кадра Хаба');
      draftLink.hash=hash;
    } catch (error) {
      event.preventDefault();
      window.HubSnapshot.notify(error.message || 'Не удалось передать кадр в Черновик 2');
    }
  }
  draftLink.addEventListener('click',transferToDraft);
  draftLink.addEventListener('auxclick',transferToDraft);
  const zoomReadout = document.getElementById('hubSceneZoomValue');
  const zoomBelow = document.getElementById('hubSceneZoomBelow');
  function updateZoomReadout(label) {
    const [n,d] = label.endsWith('%') ? [parseFloat(label),100] : label.split('/').map(Number);
    const unit=n===d;
    for (const [output,visible,value] of [[zoomReadout,n>=d,n/d],[zoomBelow,n<=d,d/n]]) {
      output.hidden=!visible;
      if (!visible) continue;
      const text=String(Number(value.toFixed(1)));
      output.textContent=text;
      output.toggleAttribute('data-unit',unit);
      output.toggleAttribute('data-pair',text.length===2);
      output.toggleAttribute('data-long',text.length>2);
      output.setAttribute('aria-label','Масштаб '+label);
    }
  }
  for(const button of document.querySelectorAll('#hubSceneViewButtons button')) {
    if (['plus','minus'].includes(button.dataset.hubView)) {
      button.setAttribute('aria-describedby', 'hubSceneZoomValue hubSceneZoomBelow');
    }
    const svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.setAttribute('viewBox','0 0 44 44');svg.setAttribute('aria-hidden','true');
    for(const points of ['22,1 43,22 22,43 1,22','22,5 39,22 22,39 5,22']){const p=document.createElementNS(svg.namespaceURI,'polygon');p.setAttribute('points',points);svg.append(p);}button.prepend(svg);
    button.addEventListener('click',()=>{
      if(['save','copy'].includes(button.dataset.hubView)){
        window.HubSnapshot.save(button.dataset.hubView,()=>{
          const scene=rhomb.contentWindow?.captureHubSnapshot?.();
          if (!scene) throw Error('Дождитесь загрузки поля');
          const hub=captureScene();
          if (!hub.layers.triangle.enabled) delete hub.triangleSettings;
          return {hub,scene,lens:lensOpen};
        });
        return;
      }
      if(button.dataset.hubView==='zen'){setZen(!zen);return;}
      if(button===phaseCountButton){
        send(rhomb,{type:'zerk-hub-view',togglePhases:true});
        return;
      }
      if(button.dataset.hubView==='center'){
        send(rhomb,{type:'zerk-hub-view',center:true});
        if(state.layers.triangle.enabled)send(triangle,{type:'zerk-hub-view',center:true});
        if(state.layers.compare.enabled)window.HubTrianglePlayback?.centerView();
        invalidate();
        return;
      }
      if(button===digitButton){
        send(rhomb,{type:'zerk-hub-toggle-digits'});
        return;
      }
      if(button===lensButton){lensOpen=!lensOpen;syncLens();return;}
      const factor=button.dataset.hubView==='plus'?1.3:1/1.3;
      send(rhomb,{type:'zerk-hub-view',factor});send(triangle,{type:'zerk-hub-view',factor});
      if(state.layers.compare.enabled)window.HubTrianglePlayback?.zoomBy(factor);
      invalidate();
    });
  }
  const watermark = document.getElementById('hubWatermark');
  const watermarkTools = window.ZerkaliusWatermark;

  function syncWatermark() {
    send(rhomb, {type:'zerk-hub-watermark', hidden:watermark.hidden});
  }

  const openWatermarkDialog = watermarkTools.mountCodeDialog(document.body, () => watermark.hidden, () => {
    watermark.hidden = true;
    syncWatermark();
  });

  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && !event.repeat) {
      if (closeLens()) { event.preventDefault(); return; }
      if (cropShortcutAvailable) {
        event.preventDefault();
        send(rhomb, {type:'zerk-hub-hide-crop'});
        return;
      }
      setZen(false); panel.hidden = true; toggle.setAttribute('aria-expanded', 'false');
    }
    if (!watermarkTools.isCodeShortcut(event)) return;
    event.preventDefault();
    openWatermarkDialog();
  });
  document.addEventListener('click', () => send(rhomb, {type:'zerk-hub-dismiss-vertex-outline'}), {capture:true});
  window.addEventListener('message',event=>{
    if(event.origin!==messageOrigin)return;
    if(event.source===rhomb.contentWindow && event.data?.type==='zerk-hub-snapshot-error'){
      window.HubSnapshot.notify('Не удалось восстановить кадр из ссылки');
      return;
    }
    if(event.source===triangle.contentWindow&&event.data?.type==='zerk-hub-frame-library-triangle-settings') {
      try { triangleSettings=cloneTriangleSettings(event.data.settings); } catch { /* Ignore an invalid feed snapshot. */ }
      return;
    }
    if(event.source===triangle.contentWindow&&event.data?.type==='zerk-hub-layer-frame') {
      if(bundle&&bundle.request===event.data.request&&bundle.frame===event.data.frame){bundle.triangle=event.data.bitmap;finishBundle(bundle);}
      else event.data.bitmap?.close();
      return;
    }
    if(event.source===triangle.contentWindow&&event.data?.type==='zerk-hub-layer-error'){
      if(bundle?.request===event.data.request)failBundle(bundle,new Error(event.data.message));return;
    }
    if(event.source!==rhomb.contentWindow)return;
    if (event.data?.type === 'zerk-hub-preset-field') {
      const field = event.data.field;
      if (field === 0) {
        if (!fullAligned) return;
      } else {
        if (!alignedFieldButtons.some(button => Number(button.dataset.hubAlignedField) === field)) return;
        window.HubTrianglePlayback.toggleAlignedField(field, false);
      }
      fullAligned = field !== 0;
      state.layers.rhomb.enabled = !fullAligned;
      state.layers.triangle.enabled = false;
      state.layers.compare.enabled = fullAligned;
      state.layers.compare.alpha = 1;
      sync();
      return;
    }
    if(event.data?.type==='zerk-hub-fractal-state'){fractalActive=event.data.active===true;fractalButton.setAttribute('aria-pressed',String(state.layers.rhomb.enabled&&fractalActive));buttons.find(button=>button.dataset.hubScene==='rhomb')?.setAttribute('aria-pressed',String(state.layers.rhomb.enabled&&!fractalActive));return;}
    if(event.data?.type==='zerk-hub-phase-view') { document.body.classList.toggle('hubPhaseView',event.data.open===true); return; }
    if(event.data?.type==='zerk-hub-phase-count') {
      const {count}=event.data;
      phaseCountButton.hidden=count!==21 && count!==85;
      phaseCountButton.setAttribute('aria-pressed',String(count===85));
      phaseCountButton.title=count===85 ? 'Оставить 21 фазу' : 'Показать все 85 фаз';
      phaseCountButton.setAttribute('aria-label','21 / 85 · '+phaseCountButton.title);
      return;
    }
    if(event.data?.type==='zerk-hub-digit-state') {
      const {available,enabled}=event.data;
      if (typeof available!=='boolean' || typeof enabled!=='boolean') return;
      if (!available && document.activeElement===digitButton) lensButton.focus({preventScroll:true});
      digitButton.hidden=!available;
      digitButton.setAttribute('aria-pressed',String(enabled));
      digitButton.title=(enabled?'Скрыть':'Показать')+' цифры 0 и 1 на поле и в лупе';
      return;
    }
    if(event.data?.type==='zerk-hub-zoom-value') {
      const label=event.data.label;
      if (typeof label !== 'string' || !/^(?:[1-9]\d*\/[1-9]\d*|\d+(?:\.\d+)?%)$/.test(label) || !parseFloat(label)) return;
      updateZoomReadout(label);
      return;
    }
    if(event.data?.type==='zerk-hub-crop-shortcut'){cropShortcutAvailable=event.data.available===true;return;}
    if(event.data?.type==='zerk-hub-frame-library-request') {
      const {request,action,scene}=event.data;
      if (!(typeof request==='string' && request.length<=200) && !Number.isSafeInteger(request)) return;
      try {
        if(action!=='capture'&&action!=='restore')throw new Error('Неизвестная операция библиотеки кадров');
        const result=action==='restore'?restoreScene(scene):captureScene();
        send(rhomb,{type:'zerk-hub-frame-library-result',request,scene:result});
      } catch(error) {
        send(rhomb,{type:'zerk-hub-frame-library-result',request,error:error.message||String(error)});
      }
      return;
    }
    if(event.data?.type==='zerk-hub-watermark-prompt'){openWatermarkDialog();return;}
    if(event.data?.type==='zerk-hub-reset-settings'){window.ZerkHubRhombSettings.resetAll();return;}
    if(event.data?.type==='zerk-hub-layer-request')requestBundle(event.data);
    if(event.data?.type==='zerk-hub-triangle-toggle')changeLayer('compare');
    if(event.data?.type==='zerk-hub-zen-toggle')setZen(!zen);
    if(event.data?.type==='zerk-hub-lens-close')closeLens();
    if(event.data?.type==='zerk-hub-rhomb-scene-close')setZen(false);
    if(event.data?.type==='zerk-hub-rhomb-transport'){playing=event.data.playing===true;syncPlayback();}
  });
  // Only the top-level visual viewport reports the browser's pinch scale.
  function syncPageZoom() {
    const scene = rhomb.contentDocument?.getElementById('rhomb-pendulum');
    scene?.toggleAttribute('data-romb-page-zoomed', window.visualViewport?.scale > 1);
    scene?.dispatchEvent(new Event('romb-hub-viewport'));
  }
  window.visualViewport?.addEventListener('resize', syncPageZoom);
  window.visualViewport?.addEventListener('scroll', syncPageZoom, {passive:true});
  rhomb.addEventListener('load',()=>{syncPageZoom();sync();setZen(zen);syncLens();syncWatermark();window.HubRhombTriangles?.update();});
  triangle.addEventListener('load',()=>{
    triangleReady=true;
    if(triangleSettings)send(triangle,{type:'zerk-hub-frame-library-triangle-settings',settings:triangleSettings});
    else send(triangle,{type:'zerk-hub-frame-library-triangle-capture'});
    syncPlayback();if(bundle)dispatchTriangle(bundle);
  });
  document.addEventListener('hubLayerViewChanged',()=>{syncAlignedFields();invalidate();});
  window.addEventListener('resize',invalidate);
  window.addEventListener('hashchange',event=>{
    if ([event.oldURL,event.newURL].some(url=>new URL(url).hash.startsWith('#hub='))) location.reload();
  });
  if (readingSnapshot) {
    window.HubSnapshot.read(location.hash).then(snapshot=>{
      openingSnapshot=snapshot;
      lensOpen=snapshot.lens;
      readingSnapshot=false;
      restoreScene(snapshot.hub,false);
    }).catch(()=>{
      openingSnapshot=null;
      readingSnapshot=lensOpen=false;
      window.HubSnapshot.notify('Ссылка на кадр повреждена или не поддерживается этим браузером');
      sync();
    });
  } else sync();
})();
