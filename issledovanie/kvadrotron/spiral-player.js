'use strict';
// Общая механика Ромба-2, оформление и стробоскоп Спиралей.
function mountSpiralPlayer(bar,host){
 const root=bar.attachShadow({mode:'open'});
 root.innerHTML=`<link rel="stylesheet" href="../../mayatnik/rhomb-transport.css?v=1260">
        <link rel="stylesheet" href="../kvadrotron/stream.css?v=227">
        <button type="button" id="sp-fold" aria-expanded="true" aria-label="Свернуть плеер">▼</button>
        <div id="sp-compare" role="group" aria-label="Раскраска спиралей">
          <select id="motion" aria-label="Движение"><option value="both">Навстречу</option><option value="mirror">Только B</option></select>
          <button data-compare="off" aria-pressed="true">Обычная</button>
          <button data-compare="prev" aria-pressed="false" title="XOR с предыдущим кадром">С пред.</button>
          <button data-compare="zero" aria-pressed="false" title="XOR с кадром 0">С 0</button>
          <button id="sp-details">Сведения</button>
        </div>
        <div id="sp-player">
    <div id="romb-frame-control" class="romb-frame-control">
      <div class="romb-play-reset">
        <button id="romb-play" aria-pressed="false" aria-keyshortcuts="Space"></button>
        <button id="romb-reset"><span aria-hidden="true">↺</span><span>Сброс</span></button>
      </div>
      <div class="romb-step-count">
        <button id="romb-step-back" title="Шаг назад · ←" aria-label="Шаг назад"></button>
        <button id="romb-step-minus"></button>
        <input id="romb-step-size" type="text" inputmode="numeric" maxlength="5" aria-label="Проходов за шаг" value="1">
        <button id="romb-step-plus"></button>
        <button id="romb-step" title="Шаг вперёд · →" aria-label="Шаг вперёд"></button>
      </div>
      <div class="romb-frame-scrubber">
        <div class="romb-frame-track">
          <input id="romb-frame-slider" class="romb-frame-slider" type="range" min="1" value="1" aria-label="Шаг потока">
        </div>
      </div>
      <div class="romb-frame-speed">
        <span id="romb-speed-value"></span>
        <div class="value-control"><input id="romb-speed" type="range" min="0" max="117" value="36" aria-label="Скорость воспроизведения"></div>
      </div>
    </div>

          <button type="button" id="sp-phases" aria-label="Показать все поля" title="Показать все поля" aria-pressed="false">▦</button>
          <button type="button" id="sp-zen-scale" aria-label="Приблизить до цифр или вписать поле" aria-pressed="false">1×1</button>
          <div id="sp-grip" tabindex="0" role="slider" aria-label="Положение плеера" aria-orientation="horizontal" aria-valuemin="0" aria-valuemax="100" aria-valuenow="0" title="Перетащите плеер по полю · Двойной щелчок вернёт в центр"><span aria-hidden="true">↔</span></div>
          <label>Кадр <span id="sp-mini-pane"></span><input data-step type="number" min="0" aria-label="Кадр спирали"></label>
          <div id="romb-strobe-group" role="group" aria-label="Стробоскоп">
            <span class="sp-strobe-name">ϟ Стробоскоп</span>
            <div id="romb-strobe-invert" role="group" aria-label="Каналы стробоскопа">
              <button type="button" id="romb-strobe-bits" aria-pressed="false" title="Поменять местами цвета нулей и единиц">ЧБ</button>
              <button type="button" id="romb-strobe-paint" aria-pressed="false" title="Инвертировать цвета клеток">Цвет</button>
            </div>
            <div id="romb-strobe-frequency" class="romb-strobe-frequency" role="group" aria-label="Смен на число кадров">
              <label title="Число смен инверсии"><input id="romb-strobe-numerator" type="number" min="1" max="9999" value="1" aria-label="Число смен инверсии"></label>
              <span aria-hidden="true">/</span>
              <label title="Число кадров. При 1 работает и на паузе"><input id="romb-strobe-denominator" type="number" min="1" max="9999" value="1" aria-label="Число кадров для заданного числа смен"></label>
            </div>
          </div>
        </div>

 <style>
 :host{container-type:inline-size;color-scheme:dark}
 #motion{background:#112733;color:#9cdef0;border:1px solid #48647a;font:600 11px system-ui;height:22px}
 #sp-compare{cursor:grab;touch-action:none}
 .stretch{position:absolute;top:0;bottom:0;width:9px;z-index:10;touch-action:none;cursor:ew-resize}
 .stretch:hover,.stretch:focus-visible{background:#84f2ff55}
 #west{left:-4px}#east{right:-4px}
 .stretch:after{content:"";height:23px;width:3px;position:absolute;left:3px;top:calc(50% - 12px);background:#7bdffa}
 :host([data-compact]) .stretch{display:none}
 </style>
 <div class="stretch" id="west" tabindex="0" role="separator" aria-orientation="vertical" aria-label="Ширина слева" title="Тяните для изменения ширины"></div>
 <div class="stretch" id="east" tabindex="0" role="separator" aria-orientation="vertical" aria-label="Ширина справа" title="Тяните для изменения ширины"></div>`;
 const byId=id=>root.getElementById(id),player=window.RhombTransport;
 const frame=root.querySelector('[data-step]'),slider=byId('romb-frame-slider'),play=byId('romb-play');
 const speed=byId('romb-speed'),speedText=byId('romb-speed-value'),strideInput=byId('romb-step-size');
 const back=byId('romb-step-back'),next=byId('romb-step'),minus=byId('romb-step-minus'),plus=byId('romb-step-plus');
 const controls=player.mountControls({byId,draftTwo:false,modern:true});
 slider.min=0;slider.setAttribute('aria-label','Сдвиг по битам');
 strideInput.maxLength=7;strideInput.setAttribute('aria-label','Битов за шаг');
 let count=1,step=0,timer=0,compare='off';
 const number=(x,min,max,d)=>Number.isSafeInteger(+x)?Math.min(max,Math.max(min,+x)):d;
 const maxStride=()=>Math.max(1,count-1);
 const stride=()=>number(strideInput.value,1,maxStride(),1);
 player.mountStepEditor(strideInput,minus,plus,true,stride,maxStride);
 strideInput.title='Битов за шаг · Колёсико или ↑ ↓';
 minus.title='Уменьшить шаг на один бит';plus.title='Увеличить шаг на один бит';
 for(const b of [minus,plus])b.setAttribute('aria-label',b.title);
 player.bindSpeed(speed,speedText,true,null,true);
 function syncStride(){
  strideInput.value=stride();minus.disabled=stride()===1;plus.disabled=stride()===maxStride();
 }
 function syncTrack(){
  if(!count)return;
  byId('romb-frame-inline-value').textContent=step+' / '+(count-1);
  player.syncSliderOutline(controls.frameDecoration,slider.clientWidth,100*step/maxStride());
 }
 function syncSpeed(){
  const value=speed.valueAsNumber,delay=player.delayAt(value);
  speedText.textContent=value===117?'Макс':value===116?'Экран':delay+' мс';
  speed.toggleAttribute('data-screen',value===116);
  speed.toggleAttribute('data-max',value===117);
  speed.setAttribute('aria-valuetext',speedText.textContent);
  const x=player.syncSliderOutline(controls.speedDecoration,speed.clientWidth,100*player.speedPosition(value));
  speed.style.setProperty('--speed-thumb-shift',(x-player.sliderThumbX(speed.clientWidth,100*value/117))+'px');
 }
 const observer=new ResizeObserver(()=>{syncTrack();syncSpeed()});
 observer.observe(slider);observer.observe(speed);
 const strobe=mountSpiralStrobe({root,byId,player,playing:()=>!!timer,delay:()=>player.delayAt(speed.valueAsNumber),draw:()=>host.paint()});
 const motion=byId('motion');
 motion.value=host.mode;
 motion.onchange=host.paint;
 for(const b of root.querySelectorAll('[data-compare]'))b.onclick=()=>{
   compare=b.dataset.compare;
   for(const item of root.querySelectorAll('[data-compare]'))item.setAttribute('aria-pressed',String(item===b));
   host.paint();
 };
 byId('sp-details').onclick=host.info;
 byId('sp-phases').onclick=host.all;
 byId('sp-zen-scale').onclick=host.zoom;
 strideInput.value=host.stride;
 function refresh(){
   frame.value=slider.value=step;syncTrack();
 }
 function playMode(on){
   cancelAnimationFrame(timer);timer=0;
   play.setAttribute('aria-pressed',String(on));play.title=on?'Пауза':'Пуск';
   play.setAttribute('aria-label',play.title);
   if(on){
     let due=performance.now();
     function tick(time){
       timer=requestAnimationFrame(tick);
       if(time<due)return;
       const rate=speed.valueAsNumber;
       due=time+(rate>=116?0:player.delayAt(rate));
       host.seek(step+stride());
     }
     timer=requestAnimationFrame(tick);
   }
   strobe.refresh();
 }
 function seek(n){playMode(false);host.seek(n)}
 function toggle(){playMode(!timer);if(!timer)host.save()}
 play.onclick=toggle;
 byId('romb-reset').onclick=()=>seek(0);
 back.onclick=()=>seek(step-stride());
 next.onclick=()=>seek(step+stride());
 frame.onchange=()=>seek(number(frame.value,0,count-1,step));
 frame.onkeydown=e=>{if(e.key==='Enter')frame.blur()};
 slider.oninput=()=>seek(+slider.value);
 strideInput.onchange=()=>{syncStride();host.save()};
 speed.oninput=()=>{syncSpeed();if(timer)playMode(true);else strobe.refresh()};
 document.addEventListener('keydown',e=>{
   if(e.defaultPrevented||e.ctrlKey||e.altKey||e.metaKey||document.querySelector('dialog[open]')||
      e.composedPath()[0].closest('input,select,textarea,button,[tabindex]'))return;
   if(e.code==='Space')toggle();
   else if(e.key==='ArrowRight')next.click();
   else if(e.key==='ArrowLeft')back.click();
   else return;
   e.preventDefault();
 });

 const key=host.key+':transport',fold=byId('sp-fold'),grip=byId('sp-grip');
 let rect={x:.5,y:1,w:452,compact:false};
 try{Object.assign(rect,JSON.parse(localStorage.getItem(key)))}catch{}
 const clip=(v,max=1)=>Math.min(max,Math.max(0,v));
 const area=()=>({w:innerWidth-60,h:innerHeight-12});
 function position(save=false){
   const {w,h}=area();
   bar.style.width=Math.min(w,rect.compact?272:Math.max(265,rect.w))+'px';
   bar.style.left=52+Math.round(rect.x*Math.max(0,w-bar.offsetWidth))+'px';
   bar.style.top=6+Math.round(rect.y*Math.max(0,h-bar.offsetHeight))+'px';
   for(const id of ['west','east'])byId(id).setAttribute('aria-valuenow',bar.offsetWidth);
   if(save)try{localStorage.setItem(key,JSON.stringify(rect))}catch{}
 }
 function collapse(on){
   rect.compact=on;
   bar.toggleAttribute('data-compact',on);
   fold.textContent=on?'▲':'▼';fold.setAttribute('aria-expanded',String(!on));
   fold.title=on?'Развернуть плеер':'Свернуть плеер';fold.setAttribute('aria-label',fold.title);
   position(true);
 }
 function reset(){rect.x=.5;rect.y=1;rect.w=452;position(true)}
 fold.onclick=()=>collapse(!rect.compact);
 for(const target of [grip,byId('sp-compare'),byId('west'),byId('east')]){
   const dir=target.id==='west'?-1:target.id==='east'?1:0;
   target.onpointerdown=e=>{
     if(e.button||e.target.closest('button,select,input'))return;
     e.preventDefault();target.setPointerCapture(e.pointerId);
     const start=bar.getBoundingClientRect(),left=start.left-52,top=start.top-6;
     target.onpointermove=ev=>{
       const dx=ev.clientX-e.clientX,dy=ev.clientY-e.clientY;
       const {w,h}=area();
       if(dir){
         rect.w=Math.min(dir<0?left+start.width:w-left,Math.max(265,start.width+dir*dx));
         rect.x=clip((left+(dir<0?start.width-rect.w:0))/Math.max(1,w-rect.w));
       }else{
         rect.x=clip((left+dx)/Math.max(1,w-start.width));
         rect.y=clip((top+dy)/Math.max(1,h-start.height));
       }
       position();
     };
     target.onlostpointercapture=()=>{target.onpointermove=null;position(true)};
   };
   target.ondblclick=e=>{if(!e.target.closest('button,select,input'))reset()};
   target.onkeydown=e=>{
     const dx=+(e.key==='ArrowRight')-+(e.key==='ArrowLeft'),dy=+(e.key==='ArrowDown')-+(e.key==='ArrowUp');
     if(!dx&&!dy||e.target!==target)return;
     e.preventDefault();
     if(dir)rect.w=Math.min(area().w,Math.max(265,rect.w+dir*dx*20));
     else{rect.x=clip(rect.x+dx*.05);rect.y=clip(rect.y+dy*.05)}
     position(true);
   };
 }
 collapse(rect.compact);
 window.addEventListener('resize',()=>position());
 new ResizeObserver(()=>position()).observe(bar);
 window.addEventListener('pagehide',()=>{playMode(false);host.save()});
 return {
   get playing(){return !!timer},get stride(){return stride()},get mode(){return motion.value},
   get compare(){return compare},get mono(){return strobe.mono},get rgb(){return strobe.rgb},
   stop(){playMode(false)},
   set(total,n){
     if(count!==total||!frame.max){count=total;slider.max=frame.max=count-1;syncStride()}
     step=n;strobe.frame(n);refresh();
   }
 };
}
