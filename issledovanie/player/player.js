(() => {
  'use strict';
  const $=id=>document.getElementById(id), fmt=n=>n.toLocaleString('ru-RU');
  const field=$('field'),canvas=$('view'),ctx=canvas.getContext('2d'),tiles=$('targets');
  const speed=$('romb-speed'),slider=$('romb-frame-slider'),step=$('romb-step-size'),number=$('number');
  const worker=new Worker('reader.js?v=1');
  const query=new URLSearchParams(location.search);
  let position=1,source=1050673,mode='ranks',running=false,direction=1,loop=false,pick=null,solo=false;
  let busy=false,pending=null,serial=0,timeout,slow,shown=null,custom=null;
  const controls=RhombTransport.mountControls({byId:$,draftTwo:true,modern:true,
    stepRow:d=>advance(d),toggleAdjacent:()=>{},stepAdjacent:()=>{}});
  const bounded=(n,limit)=>Math.min(limit,Math.max(1,Number.isSafeInteger(n)?n:1));
  const limit=()=>mode==='ranks'?source:1800;
  const distance=()=>mode==='ranks'?bounded(Number(step.value),source):1;
  RhombTransport.mountStepEditor(step,$('romb-step-minus'),$('romb-step-plus'),true,distance,()=>source);
  const frames=()=>({actual:shown?.mode===mode?shown.position:position,target:position});
  let updateBrand;
  function syncFrameSlider(){
    const {actual,target}=frames(),w=slider.clientWidth;
    const percent=n=>100*(n-1)/Math.max(1,limit()-1);
    const left=$('romb-frame-control').offsetLeft;
    const x=RhombTransport.syncSliderOutline(controls.frameDecoration,w,percent(target));
    updateBrand?.(left+x,left+RhombTransport.sliderThumbX(w,percent(actual)));
  }
  updateBrand=RhombTransport.mountBrand({
    host:$('rhomb-pendulum'),byId:$,draftTwo:true,branded:true,controls,
    mountStrobeShortcuts:()=>null,fieldBoard:field,onFrameGuide:set=>set(0),
    getFrames:frames,syncFrameSlider
  });
  $('romb-reset').textContent='1';
  $('romb-reset').title='Сброс к началу записи';
  for(const [dir,b] of controls.playStepButtons){
    b.title=dir<0?'Шаг назад':'Шаг вперёд';
    b.setAttribute('aria-label',b.title);
  }
  const speedLabel=$('romb-speed-value');
  const speedText=speedLabel.appendChild(document.createElement('span'));
  function paintSpeed(value,x){
    const delay=RhombTransport.delayAt(value);
    speedText.textContent=value===117?'max':delay?fmt(+(1000/delay).toFixed(1)):'Кадр';
    speedLabel.style.left=x+'px';
    $('romb-hub-brand-anchor').style.setProperty('--speed-x',x+'px');
  }
  RhombTransport.bindSpeed(speed,speedLabel,true,(value,fraction,w)=>{
    if(value===null)setSpeed();
    else paintSpeed(value,RhombTransport.sliderThumbX(w,100*fraction));
  },true);
  function mark(button,value){
    button.classList.toggle('gz-on',value);
    button.setAttribute('aria-pressed',String(value));
  }
  function note(text=''){
    $('message').hidden=!text;
    $('message').textContent=text;
  }
  function setSpeed(){
    const delay=RhombTransport.delayAt(+speed.value);
    $('delay').textContent=delay?delay+' мс':'макс.';
    const percent=100*RhombTransport.speedPosition(+speed.value),w=speed.clientWidth;
    const x=RhombTransport.syncSliderOutline(controls.speedDecoration,w,percent);
    speed.style.setProperty('--speed-thumb-shift',((percent-100*speed.value/117)*Math.max(0,w-RhombTransport.hubSliderThumbWidth)/100)+'px');
    paintSpeed(+speed.value,x);
    try{localStorage.setItem('zerk.orbit.speed',speed.value);}catch{}
  }
  function sync(){
    const film=mode!=='ranks';
    for(const b of document.querySelectorAll('[data-mode]')){
      mark(b,b.dataset.mode===mode);
      b.disabled=b.dataset.mode!=='ranks'&&source<60644;
    }
    mark($('cycle'),loop);mark($('solo'),solo);
    $('key').disabled=source<1073;
    $('depthLabel').hidden=film;
    $('strideLabel').hidden=film;
    step.style.setProperty('--romb-step-digits',String(step.value.length));
    $('numberLabel').textContent=film?'Позиция':'Кадр';
    $('total').textContent='/ '+fmt(limit());
    slider.max=number.max=limit();
    slider.value=position;
    if(document.activeElement!==number)number.value=position;
    $('romb-step-minus').disabled=distance()===1;
    $('romb-step-plus').disabled=distance()>=source;
    syncFrameSlider();
  }
  function request(){
    clearTimeout(timeout);
    sync();
    const dpr=window.devicePixelRatio||1;
    const width=Math.max(1,Math.round(field.clientWidth*dpr)),height=Math.max(1,Math.round(field.clientHeight*dpr));
    pending={type:'draw',seq:++serial,width,height,position,mode,pick,solo,
      pairs:Number($('depth').value),paint:$('paint').value,custom};
    if(!busy)dispatch();
  }
  function dispatch(){
    if(!pending)return;
    busy=true;sent=performance.now();
    worker.postMessage(pending);pending=null;
    slow=setTimeout(()=>note('Переход к '+fmt(position)+'…'),350);
  }
  function play(value){
    running=value;
    $('romb-play').setAttribute('aria-pressed',String(value));
    clearTimeout(timeout);
    if(value&&!busy)advance(direction,true);
  }
  function advance(dir,auto=false){
    if(!auto)play(false);
    const next=position+dir*distance();
    if(autostop())return;
    position=next>limit()&&loop?1:next<1&&loop?limit():bounded(next,limit());
    request();
    function autostop(){
      if(!loop&&((position===1&&dir<0)||(position===limit()&&dir>0))){play(false);return true;}
      return false;
    }
  }
  function go(n,newMode=mode){
    play(false);
    if(mode!==newMode){mode=newMode;pick=null;solo=false;}
    position=bounded(n,limit());number.value=position;request();
  }
  function target(i){
    const b=document.createElement('button');
    b.innerHTML='<svg viewBox="0 0 100 100" preserveAspectRatio="none" aria-hidden="true"><path vector-effect="non-scaling-stroke" d="M50 0 100 50 50 100 0 50Z"/></svg><span></span>';
    b.onclick=()=>{if(i===0)solo=!solo;else pick=shown.views[i].id;request();};
    tiles.append(b);return b;
  }
  function display(msg){
    msg.mode=mode;
    shown=msg;
    syncFrameSlider();
    const {width,height,bitmap,views}=msg;
    if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
    tiles.hidden=false;
    ctx.clearRect(0,0,width,height);ctx.drawImage(bitmap,0,0);bitmap.close();
    while(tiles.childElementCount>views.length)tiles.lastChild.remove();
    views.forEach(({x,y,r,name,frame},i)=>{
      const button=tiles.children[i]||target(i);
      Object.assign(button.style,{left:100*x/width+'%',top:100*y/height+'%',width:200*r/width+'%',height:200*r/height+'%'});
      const text=name+(mode==='five'?' · '+fmt(frame):'');
      if(button.lastChild.textContent!==text)button.lastChild.textContent=text;
      button.setAttribute('aria-label',text+(i?' · поставить в центр':solo?' · показать все':' · показать отдельно'));
    });
    const main=views[0];
    $('center').textContent=main.name;
    $('detail').textContent='Кадр '+fmt(main.frame)+' · '+fmt(msg.occupied)+' клеток';
    $('stamp').textContent=mode==='ranks'?'Разрядов '+msg.pairCount+' · уровень до '+fmt(msg.maximum):
      'Видео '+String(Math.floor((position-1)/900)).padStart(2,'0')+':'+String(Math.floor((position-1)/15)%60).padStart(2,'0')+' · '+(pick===null?'авто':'центр закреплён');
    if(running)timeout=setTimeout(()=>advance(direction,true),Math.max(0,RhombTransport.delayAt(+speed.value)-(performance.now()-sent)));
  }
  let sent=0;
  worker.onmessage=({data:m})=>{
    if(m.type==='file'){
      const a=document.createElement('a');
      a.href=URL.createObjectURL(m.blob);a.download='romb-1073-1-'+m.n+'.zkr';
      a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
      $('recordStatus').textContent='Подготовлены кадры 1–'+fmt(m.n);return;
    }
    if(m.type==='opened'){
      source=m.source;pick=null;solo=false;step.value='1';
      $('records').close();go(1,'ranks');return;
    }
    if(m.type==='error'&&m.action!=='draw'){$('recordStatus').textContent=m.message;return;}
    clearTimeout(slow);busy=false;note();
    if(pending){m.bitmap?.close();dispatch();return;}
    if(m.type==='error'){play(false);note(m.message);return;}
    display(m);
  };
  worker.onerror=()=>{clearTimeout(slow);play(false);busy=false;note('Не удалось открыть модуль Ромба‑2. Обновите страницу.');};
  function download(e,n){
    e.preventDefault();$('recordStatus').textContent='Собираю запись…';
    worker.postMessage({type:'save',end:n});
  }
  $('partial').onclick=e=>download(e,shown?.end||1);
  $('file').onchange=e=>{
    const file=e.target.files[0];if(!file)return;
    e.target.value='';$('recordStatus').textContent='Открываю запись…';
    if(file.size>13000000){$('recordStatus').textContent='Файл больше полного прогона.';return;}
    worker.postMessage({type:'open',file});
  };
  $('reset').onclick=()=>worker.postMessage({type:'open'});
  $('save').onclick=()=>{
    play(false);$('recordStatus').textContent='';
    $('partial').textContent='Сохранить с 1 до '+fmt(shown?.end||1)+' · ZKR';
    $('records').showModal();
  };
  $('help').onclick=()=>{play(false);$('guide').showModal();};
  for(const b of document.querySelectorAll('[data-mode]'))b.onclick=()=>go(1,b.dataset.mode);
  $('romb-play').onclick=()=>play(!running);
  $('romb-reset').onclick=()=>{pick=null;solo=false;go(1);};
  $('start').onclick=()=>go(1);
  $('romb-step-back').onclick=()=>advance(-1);
  $('romb-step').onclick=()=>advance(1);
  $('cycle').onclick=()=>{loop=!loop;sync();};
  $('back').onclick=()=>{direction=-direction;$('back').firstChild.textContent=direction===1?'→':'←';};
  $('home').onclick=()=>{solo=false;pick=null;request();};
  $('solo').onclick=()=>{solo=!solo;request();};
  $('key').onclick=()=>{pick=null;go(1073,'ranks');};
  slider.oninput=()=>go(+slider.value);
  number.onfocus=()=>play(false);
  number.onchange=()=>go(+number.value);
  for(const input of [step,number])input.onkeydown=e=>{if(e.key==='Enter')input.blur();};
  step.oninput=()=>step.style.setProperty('--romb-step-digits',String(Math.max(1,step.value.length)));
  step.onchange=()=>{step.value=distance();sync();};
  speed.oninput=setSpeed;
  for(let n=1;n<=20;n++)$('depth').add(new Option(String(n),String(n)));
  $('depth').onchange=()=>{pick=null;request();};
  $('paint').onchange=()=>{
    custom=null;
    if($('paint').value==='saved'){
      try{custom=JSON.parse(localStorage.getItem('zerk.romb2.ink.v1'));}catch{}
      if(!custom){$('paint').value='mono';note('В этом браузере ещё нет сохранённой палитры Ромба‑2.');return;}
    }
    request();
  };
  $('screen').hidden=!document.fullscreenEnabled;
  $('screen').onclick=async()=>{
    try{if(document.fullscreenElement)await document.exitFullscreen();else await document.documentElement.requestFullscreen();}
    catch{note('Полный экран недоступен.');}
  };
  document.addEventListener('keydown',e=>{
    if(e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||e.target.matches('input,select'))return;
    if(e.code==='Space'&&e.target.matches('button,a')&&e.target.matches(':focus-visible'))return;
    const action={Space:()=>play(!running),ArrowLeft:()=>advance(-1),ArrowRight:()=>advance(1),
      Home:()=>go(1),End:()=>go(limit()),KeyF:()=>$('screen').click(),Escape:()=>{solo=false;request();}}[e.code];
    if(action){e.preventDefault();action();}
  });
  document.addEventListener('visibilitychange',()=>{if(document.hidden)play(false);});
  function resize(){
    // A long seek may still be drawing the old viewport when the phone rotates.
    tiles.hidden=true;
    setSpeed();request();
  }
  const observer=new ResizeObserver(resize);
  observer.observe(field);
  new ResizeObserver(setSpeed).observe(speed);
  try{speed.value=localStorage.getItem('zerk.orbit.speed')||'50';}catch{}
  if(['one','five'].includes(query.get('mode')))mode=query.get('mode');
  position=bounded(Number(query.get('frame')),limit());
  resize();
})();
