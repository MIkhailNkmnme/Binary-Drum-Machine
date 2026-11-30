/* v0.941: выход из рамок записи. */
/* v0.940: отдельная группа живой записи с двумя рамками. */
/* v0.939: копии текущего рисунка / двоичного образца во впадинах. */
/* v0.936: живая окраска пустот по четырём одинаковым соседям. */
/* v0.669: варианты решётки и инверсии для обычного Маятника. */
/* Маятник v0.665 (меню полосой — v0.158; нижняя полоса — v0.327): page adapter for the shared ZerkGrozd rail.
   Original controls/listeners remain the source of truth. */
(() => {
  'use strict';
  if(window.mayPhoneStartupBlocked)return;
  const $ = id => document.getElementById(id), source = document.querySelector('.bar');
  if (!source || !window.ZerkGrozd || !window.ZerkMenuIcons) return;
  const mobileMenu=window.MayatnikMenuDock.mobileStrip();
  const toolSync = [];
  const buttonLayoutRestorers=[];
  const layoutValue=(values,key,fallback)=>{try{const value=JSON.parse(values[key]);if(value==null)return fallback;if(Array.isArray(fallback))return Array.isArray(value)?value:fallback;return typeof value==='object'&&!Array.isArray(value)?value:fallback;}catch{return fallback;}};
  // Stable group keys share one palette across headers, controls and detached lists.
  const GROUP_COLOURS=Object.freeze({
    'rail:phone':'#67d9da','rail:listening':'#c29bff','rail:flow':'#76d4ff',
    'rail:build':'#63d99b','rail:ochki':'#ffb347','rail:zoom':'#7cbcff','rail:mirrors':'#eb92e9',
    'rail:paint':'#ff9b50','rail:template':'#e3c56f','rail:gifscale':'#41d6bd','rail:library':'#d9b9ff',
    'rail:export':'#ffd166','rail:xorrom':'#c29bff','rail:horr':'#88db72','rail:edge':'#78a8ec',
    'pt:Очистка':'#ffe17a','pt:Оси':'#ff87cf','pt:Правка':'#d4c27b','pt:Точка Ось':'#d292ff',
    'pt:Аниматрица':'#88db72','pt:Продолжение':'#9ad985','pt:Виды поля':'#5cbce8','pt:Вид':'#91a5ff','pt:Зеркала':'#b48cff','pt:Шаблон':'#e3ad73',
    'pt:Видео':'#f49d99','pt:Площади':'#b99de9','pt:Слои':'#63cbb3','pt:Ручные оси':'#ffbf73',
    'pt:Шаблоны':'#ceb6ed','pt:Свёртки':'#91d4a1','pt:Ячейки':'#a4d374','pt:Наложение':'#75c9dc'
  });
  window.MayatnikGroupColours=GROUP_COLOURS;
  function menuVisualViewport(win=window){const v=win.visualViewport;return {left:v?.offsetLeft||0,top:v?.offsetTop||0,width:v?.width||win.innerWidth,height:v?.height||win.innerHeight};}
  function menuPopupBounds(owner,view,width,height){
    const available=Math.max(24,view.height-8),shown=Math.min(height,available),top=Math.max(view.top+4,Math.min(owner.bottom+2,view.top+view.height-shown-4));
    return {left:Math.max(view.left+4,Math.min(owner.left,view.left+view.width-width-4)),top,maxHeight:Math.max(24,view.top+view.height-top-4)};
  }
  function placeRomboAssemblyList(list,owner,view=menuVisualViewport()){
    const bounds=menuPopupBounds(owner.getBoundingClientRect(),view,120,Math.max(24,list.scrollHeight));
    list.style.left=bounds.left+'px';list.style.top=bounds.top+'px';list.style.setProperty('--may-rombo-list-height',bounds.maxHeight+'px');
  }
  function exactZoomFraction(width,columns,dpr){
    if(!Number.isFinite(width)||width<=0||!Number.isSafeInteger(columns)||columns<=0||!Number.isFinite(dpr)||dpr<=0)return '';
    const binary=value=>{const v=new DataView(new ArrayBuffer(8));v.setFloat64(0,value);const hi=v.getUint32(0),lo=v.getUint32(4),exponent=(hi>>>20)&2047;let n=(BigInt(hi&0xfffff)<<32n)|BigInt(lo),d=1n;if(exponent)n|=1n<<52n;const power=exponent?exponent-1075:-1074;if(power>=0)n<<=BigInt(power);else d<<=BigInt(-power);return [n,d];};
    const [wn,wd]=binary(width),[pn,pd]=binary(dpr);let n=wn*pn,d=wd*pd*BigInt(columns),a=n,b=d;while(b){const r=a%b;a=b;b=r;}return (n/a)+'/'+(d/a);
  }
  function frameZoomLabel(frame){
    return frame.dataset.pixelExact==='true'?((frame.dataset.zoomOverview==='true'?'Обзор ':'')+(frame.dataset.zoomExact||'')):exactZoomFraction(Number(frame.dataset.zoomWidth),Number(frame.dataset.zoomColumns),Number(frame.dataset.zoomDpr));
  }
  function frameAccuracyLabel(frame){
    if(frame.dataset.pixelExact!=='true')return '';
    return frame.dataset.pixelExactError||frame.dataset.zoomLossy==='true'?'Неточно':'Точно';
  }
  function renderFrameCaption(caption,parts){
    const text=parts.join(' · ');if(caption.dataset.captionText===text)return;caption.dataset.captionText=text;
    const exact={Точно:'Точно',Неточно:'Неточно',Маятник:'Маятнкъ',Перескок:'Прескокъ',строк:'стркъ',масштаб:'Масштбъ'};
    caption.replaceChildren(...parts.map(part=>{const span=document.createElement('span');span.className='may-frame-part';if(part==='Точно'||part==='Неточно')span.className+=part==='Точно'?' may-frame-exact':' may-frame-lossy';span.textContent=part.replace(/[А-Яа-яЁёЪъ]+/gu,word=>exact[word]||window.HubButtonText?.shortCaption(word)||word);return span;}));
  }
  let libraryMenuFold=null;
  const suppressPlayerTips=host=>{host.dataset.noTooltips='';const strip=()=>{for(const node of [host,...host.querySelectorAll('[title],[data-may-tip],[data-zz-tip]')])for(const attr of ['title','data-may-tip','data-zz-tip'])if(node.hasAttribute(attr))node.removeAttribute(attr);};strip();new MutationObserver(strip).observe(host,{subtree:true,childList:true,attributes:true,attributeFilter:['title','data-may-tip','data-zz-tip']});};
  // The library overlays the field behind controls; it never changes menu slots.
  const popupRight=()=>innerWidth;
  const tip = e => e.title || e.closest('label')?.title || e.getAttribute('aria-label') || e.textContent.trim();
  const icon = (e, kind) => { e.dataset.miIcon = kind; return ZerkMenuIcons.iconFor(e); };
  const name = e => ({bPngJournal:'PNG в журнал',ochkiSkipSpaces:'Без пробелов',ochkiEveryFrame:'Каждый кадр',ochkiHalf:'Полуинверсия',ochkiRowReverseMask:'Пустоты реверса',bOchkiSnake:'Змея',zFit:'Шрна по Оси',bTemplateDrag:'Двигать',bPaintSave:'Сохранить',bPaintOpen:'Открыть',bRowRun:'Построчно',bFrameWindow:'Кадр',bPaintMid:'Центр',bAutoVertical:'Столб',bDiag:'Диаг. .txt',edgeWrapTop:'Перескок',edgeBounceTop:'Отскок',edgeWidthTop:'Ширина',edgeMarkTop:'Роз.',edgeWidthCycle:'Ширина',edgeEndsTop:'Концы',edgeEndsMinus:'−',edgeEndsPlus:'+',edgeRhombTop:'Ромб',edgeCloseTop:'Краями'}[e.id] || ZerkMenuIcons.shortOf(e));   // v0.174: короткие — длинные обрезались
  const button = (id, kind) => {
    const e = $(id);if(!e)return null;
    return { type: 'toggle', name: name(e), icon: icon(e, kind), tip: tip(e),
      nameNow: () => id === 'bPlay' ? (e.getAttribute('aria-pressed') === 'true' ? 'Пауза' : 'Анимация')
        : id === 'bTemplatePaint'||id === 'bGifScale'||id === 'edgeWidthCycle' ? e.textContent : id === 'bAnimHl'||id === 'bBlackMirror' ? e.textContent.replace(/^Зеркало:\s*/, 'Зерк. ').replace(/^Аниматрица:\s*/, 'Аним. ') : id === 'bStep' ? e.textContent.trim() : id === 'zSnap' ? 'Кратный ×' + (e.dataset.base || 2) : name(e),
      on: () => e.matches('[aria-pressed="true"],.on'), disabled: () => e.disabled,
      click: () => e.click(), src: id };
  };
  const check = (id, kind) => {
    const e = $(id);if(!e)return null;
    return { type: 'toggle', name: name(e), icon: icon(e, kind), tip: tip(e),
      nameNow: () => id === 'sym' ? (e.checked ? 'Скрыть оси' : 'Показать оси') : id === 'noband' ? ['С полосами', 'Без полос', 'До треугольника'][+e.dataset.mode || 0] : name(e),
      on: () => e.checked, disabled: () => e.disabled, click: () => e.click(), src:id };
  };
  const select = (id, kind, names) => {
    const e = $(id);if(!e)return null;
    return { type: 'list', name: name(e), icon: icon(e, kind), tip: tip(e), get: () => e.value,
      options: [...e.options].map(o => ({ v: o.value, name: names?.[o.value] || o.textContent })),
      set: v => { e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); } };
  };
  const segments = (title, options) => ({type:'pair',cls:'may-segments'+(options.length===5?' gz-split gz-split5':options.length===4?' gz-split gz-split4':''),name:title,tip:title,mid:'',parts:options.map(o=>({label:o.name,tip:o.tip||title+' — '+o.name,on:o.on,click:o.pick}))});
  const selectSegments = (id,names) => {const e=$(id);return {...segments(tip(e),[...e.options].map(o=>({name:names?.[o.value]||o.textContent,tip:id==='ochkiMode'?'Поиск: '+o.textContent:undefined,on:()=>e.value===o.value,pick:()=>{if(e.disabled||o.disabled)return;e.value=o.value;e.dispatchEvent(new Event('change',{bubbles:true}));}}))),disabled:()=>e.disabled};};
  const ringSegments = (id,names) => {const e=$(id),now=()=>e.textContent.split(': ')[1];return {...segments(tip(e),names.map(name=>({name,on:()=>now()===name,pick:()=>{for(let n=0;n<names.length&&now()!==name;n++)e.click();}}))),src:id};};
  const control = id => {
    const e = $(id), node = e.closest('label') || e;
    if (id === 'speed') {
      const out = document.createElement('output'); out.htmlFor = id;
      const sync = () => { out.textContent = '×' + e.value; };
      e.addEventListener('input', sync); sync(); node.append(out);
    }
    return { type: 'control', node, tip: tip(e) };
  };
  // v0.174: «проверь кнопки, чтобы всё соответствовало логике как в хабе»: числа — ползунками (значение на дорожке),
  // связанные пары — одной кнопкой пополам, включатель с цветом — «кнопка | ●», включатель со своей скоростью — внутри ползунка
  const fire = e => { e.dispatchEvent(new Event('input', { bubbles: true })); e.dispatchEvent(new Event('change', { bubbles: true })); };
  const playerFirstFrame = frame => Number(frame.dataset.playerFirstFrame || frame.min);
  function seekFrame(requested){
    const frame=$('frame');
    if(frame.disabled)return;
    const low=playerFirstFrame(frame),high=Number(frame.max);
    const next=Math.max(low,Math.round(requested));
    if(next>high&&window.mayAnimatrix?.continueFrame?.(next))return;
    const value=String(Math.min(high,next));
    if(value!==frame.value){frame.value=value;fire(frame);}
  }
  const num = (id, o = {}) => { const e = $(id), lo = () => +e.min || 0, hi = () => o.max ? o.max() : +e.max, inf = o.inf;
    const cur = () => e.value === '' ? null : +e.value, put = v => { if (e.disabled) return; e.value = v == null ? '' : String(Math.round(v)); fire(e); };
    const lg = o.log, a = () => Math.max(1, lo()), F = v => lg ? Math.log(v / a()) / Math.log(hi() / a()) : (v - lo()) / ((hi() - lo()) || 1);
    return { type: 'value', name: o.name, tip: o.tip || tip(e), disabled: () => e.disabled, get: () => cur() == null || (inf && cur() === 0) ? (o.all || '∞') : (o.fmt ? o.fmt(cur()) : String(cur())),
      step: d => { const v = cur(), s = Math.abs(d) === 2 ? Math.max(1, Math.round((hi() - lo()) / 20)) : 1;
        if (v == null || (inf && v === 0)) { if (d < 0) put(o.fromInf ? o.fromInf() : hi()); return; }
        const n = v + Math.sign(d) * s; if (inf && (n < lo() || (o.allAtMax && n > hi()))) return put(null); put(Math.max(lo(), Math.min(hi(), n))); },
      zero: () => put(o.zero != null ? o.zero : lo()),
      ...(o.slider === false ? {} : { frac: () => { const v = cur(); return v == null || (inf && v === 0) ? 1 : Math.max(0, Math.min(1, F(v))); },
        setFrac: f => { if (o.allAtMax && f >= .999) return put(null); put(lg ? a() * Math.pow(hi() / a(), f) : lo() + f * (hi() - lo())); } }) }; };
  function colourInput(){
    const input=document.createElement('input');input.type='color';input.tabIndex=-1;input.setAttribute('aria-hidden','true');
    Object.assign(input.style,{position:'fixed',width:'12px',height:'12px',opacity:'0',pointerEvents:'none',left:'0',top:'0',padding:'0',border:'0'});
    document.body.append(input);return input;
  }
  function openColourPicker(input,anchor){
    const rect=anchor.getBoundingClientRect(),viewport=document.documentElement;
    if(!rect.width||!rect.height)return;
    const left=Math.max(0,Math.min(viewport.clientWidth-12,rect.left+(rect.width-12)/2));
    const top=Math.max(0,Math.min(viewport.clientHeight-12,rect.top+(rect.height-12)/2));
    input.style.left=left+'px';input.style.top=top+'px';
    // Commit the anchor layout before the native popup reads it.
    if(!input.getBoundingClientRect().width)return;
    try{input.showPicker();}catch(_){input.click();}
  }
  const picker=src=>{
    const input=colourInput();
    input.addEventListener('input',()=>{src.value=input.value;fire(src);});
    return (anchor,value=src.value)=>{input.value=value;openColourPicker(input,anchor);};
  };
  const tgl = id => { const e = $(id); return { tip: tip(e), on: () => e.type === 'checkbox' ? e.checked : e.matches('[aria-pressed="true"],.on'), click: () => e.click(), dis: () => e.disabled }; };
  const pair = (a, b, la, lb, o = {}) => ({ type: 'pair', cls: 'gz-split gz-bs' + (o.cls ? ' ' + o.cls : ''), name: o.name || la + ' · ' + lb, mid: '', tip: o.tip || (a.tip + ' · ' + b.tip),
    ...(o.dis ? { disabled: o.dis } : {}), parts: [{ label: la, tip: a.tip, on: a.on, click: a.click, ...(a.open ? { open: a.open, ink: a.ink } : {}) }, { label: lb, tip: b.tip, on: b.on, click: b.click, ...(b.open ? { open: b.open, ink: b.ink } : {}) }] });
  const withColour = (id, colId, label) => { if(!$(id))return null;if(!$(colId))colId='fillColour';const t = tgl(id), src = $(colId), open = picker(src);
    return {...pair(t, { tip: 'Цвет', on: t.on, open, ink: () => src.value }, label, '●', { cls: 'gz-wl', name: label, tip: t.tip + ' · справа — цвет' }),src:id,colourSource:colId}; };
  const both = (x, y) => () => x.dis() && y.dis();
  const rowsMax = () => Math.max(8, +$('rows').value || 512);
  const groups = [
    ...(window.mayPhone?[{id:'phone',title:'Обои',color:GROUP_COLOURS['rail:phone'],items:[
      {type:'list',name:'Сцена',icon:'M5 2h14v20H5z M8 5h8v12H8z',tip:'27 живых обоев. Выбор открывает собственное поле; прежняя работа сохраняется для возврата кнопкой «Маятник».',
        options:window.mayPhone.list().map((entry,index)=>({v:entry.id,name:(index+1)+'. '+entry.title+(entry.variant==='mono'?' · ЧБ':'')})),get:()=>window.mayPhone.get().id,set:id=>window.mayPhone.select(id)},
      {...segments('Представление обоев',[
        {name:'Обои',tip:'Авторская композиция исходного поля. Оси и раскраска доступны в представлении «Клетки».',on:()=>window.mayPhone.active()&&window.mayPhone.art(),pick:()=>window.mayPhone.view('art')},
        {name:'Клетки',tip:'Настоящие клетки рецепта; RGB хранится тремя независимыми битовыми масками.',on:()=>window.mayPhone.active()&&!window.mayPhone.art(),pick:()=>window.mayPhone.view('cells')}
      ]),disabled:()=>!window.mayPhone.active()},
      {type:'toggle',name:'Звук',icon:'M4 10v4h4l5 4V6l-5 4z M17 8q5 4 0 8',tip:'Робот или новый синтез из битов кадра. Звук включается только нажатием; при записи видео включите его до начала записи.',on:()=>window.mayPhone.get().sound,disabled:()=>!window.mayPhone.active(),click:()=>window.mayPhone.sound()},
      {type:'list',name:'Голос',icon:'M8 3h8v12H8z M5 10v3a7 7 0 0 0 14 0v-3 M12 20v3',tip:'Робот — синтезированный голос; Биты — инструментальная музыка из кадра.',options:[{v:'robot',name:'Робот'},{v:'bits',name:'Биты'}],get:()=>window.mayPhone.get().voice,set:v=>window.mayPhone.voice(v),disabled:()=>!window.mayPhone.active()},
      {type:'value',name:'Темп',tip:'60–180 BPM. Один шаг общего плеера равен одной шестнадцатой; обычные ×N и задержка кадра для обоев не используются.',get:()=>window.mayPhone.get().tempo+' BPM',disabled:()=>!window.mayPhone.active(),step:d=>window.mayPhone.tempo(window.mayPhone.get().tempo+Math.sign(d)*(Math.abs(d)===2?10:1)),zero:()=>window.mayPhone.tempo(137),frac:()=>(window.mayPhone.get().tempo-60)/120,setFrac:f=>window.mayPhone.tempo(60+120*f)},
      {type:'action',name:'Исходник',icon:'M4 12h16 M12 4v16',tip:'Кадр, из которого были сделаны исходные обои.',disabled:()=>!window.mayPhone.active(),click:()=>window.mayPhone.base()},
      {type:'action',name:'WAV',icon:'M12 3v12 M6 10l6 6 6-6 M4 20h16',tip:'Сохранить музыку на128 шагов, начиная с текущего кадра.',disabled:()=>!window.mayPhone.active(),click:()=>window.mayPhone.wav()},
      {type:'action',name:'Маятник',icon:'M18 5H8l-4 4 4 4 M4 9h10q6 0 6 6',tip:'Вернуться к работе, открытой до обоев. Для ссылочного опыта — открыть свой сохранённый Маятник.',disabled:()=>!window.mayPhone.active(),click:()=>window.mayPhone.leave()}
    ]}]:[]),
    { id: 'build', title: 'Поле', color: GROUP_COLOURS['rail:build'], open: true, items: [
      button('bBuild', 'field'), button('bRetriangle', 'tri'), button('bThird', 'tri'), button('bFour', 'plusRing'),
      num('steps', { name: 'Вершин', tip: 'Вершин (шагов маятника) · двойной щелчок — наименьшее', log: true, fmt: v => v + ' вершин' }),
      num('rows', { name: 'Строк', tip: 'Число строк поля. В Аниматрице смена высоты возвращает плеер к кадру 0. Двойной щелчок выбирает минимум.', log: true, fmt: v => v + ' строк' }),
    // v0.114: «объедини группы» — кнопки «Хорр» в «Анимации», отдельной группы «Хорр» нет; «Пара сразу» убрана («оставь только по очереди»).
    // v0.115: и «По очереди» убрана — «не нужна теперь, и так автоматом по очереди»
    // v0.247: «это объедини в одно меню» — «Поле» и «Анимация» одной группой «Поле» (кнопки анимации — после настроек поля)
      button('bRowRun', 'down'), check('third', 'tri'),   // «До N/3 — в правую рейку вверх»: вторая по счёту — правый столбец, первая строка   // «+1 / −1 вершина — объедини стрелки»: отдельной «+1 вершина» нет — это стрелки ползунка кадра
      // v0.248: «объедини 2 кнопки в одну, все»: размеры хорра (256 … 4096) — одной кнопкой-списком: выбор — построить N строк и вершин (или до N/3)
      { type: 'list', icon: icon(source.querySelector('button.pre'), 'field'), name: 'Хорр', tip: 'Выбрать высоту поля. В Аниматрице режим сохраняется. В Маятнике число вершин зависит от N, N/3 или 4N.',
        options: [...source.querySelectorAll('button.pre')].map(e => ({ v: e.dataset.n, name: e.textContent })),
        get: () => { const n = String(+$('rows').value || ''); return [...source.querySelectorAll('button.pre')].some(e => e.dataset.n === n) ? n : ''; },
        set: v => source.querySelector('button.pre[data-n="' + v + '"]')?.click() },
      { ...num('speed', { name: 'Анимация', tip: 'Скорость анимации', fmt: v => '×' + v, zero: 1 }), name: 'Анимация',   // «Анимация» — включатель внутри своего ползунка скорости
        head: { label: '▶ Анимация', on: () => $('bPlay').getAttribute('aria-pressed') === 'true', click: () => $('bPlay').click() } },
      num('frameT', { name: 'Кадр, с', tip: 'Сколько длится каждый кадр анимации · шаг 0,05 с · двойной щелчок — 0 (как успевает экран)', fmt: v => v ? String(+(v * .05).toFixed(2)).replace('.', ',') + ' с / кадр' : 'кадр — без паузы', zero: 0 }),   // v0.263
      button('bFrameDrift','arrowR'),num('frameDriftStep',{name:'Сдвиг/кадр',tip:'Сдвиг всего маятника вправо, битов на шаг плеера',fmt:v=>v+' бит / кадр'}),
      { ...num('frame', { name: 'Кадр', fmt: v => String(v), zero: 0 }), tip: 'Кадр = вершина · −N / +N — на столько вершин, какая скорость анимации (×N; в паре — пар) · бегунок: щелчок — ▶ пуск / ❚❚ пауза, тянуть — перемотка · двойной щелчок — к началу',
        // v0.317: «если ставлю ×2 — в стрелках кадра также пиши +2»: стрелки шагают на скорость анимации (подписи −N / +N обновляет toolSync ниже)
        step: d => { if (window.mayThirds?.on() && Math.abs(d) !== 2) { window.mayThirds.step(Math.sign(d)); return; }   // v0.318: «Трети»
          const e=$('frame'),N=Math.abs(d)===2?Math.max(1,Math.round((Number(e.max)-Number(e.min))/20)):Math.max(1,Number($('speed').value)||1);
          seekFrame(Number(e.value)+Math.sign(d)*N); },
        arrows: ['−1', '+1'] } ] },
    // v0.103: группа «Вид» целиком переехала в шапку («перемести всё в Вид сверху») — в рейке её нет
    { id: 'ochki', title: 'Очки', color: GROUP_COLOURS['rail:ochki'], items: [
      button('bOchki', 'eye'), button('bOchkiThrough','eye'), button('bOchkiSnake','eye'), button('bOchkiCode','text'), button('bManualSnake','eye'), button('bSnakeScanAll','eye'), button('bSnakeScanResume','play'), button('bSnakeScanPause','play'), check('ochkiInv', 'half'), check('ochkiRev', 'swap'), check('ochkiHalf', 'half'), check('ochkiRowReverseMask','swap'), check('ochkiOverlay', 'target'), check('frozen', 'pin'), ringSegments('bBlackMirror',['выкл','краска','всё']), ringSegments('bAnimHl',['выкл','столб','всё']),
      selectSegments('ochkiMode',{diag:'↘',antidiag:'↙',row:'→',col:'↓',all:'Все',v:'↘↗'}),selectSegments('ochkiPattern',{initial:'Нач.',ones:'111',zeros:'000',alternating:'1010'}),
      {type:'action',src:'ochkiSearchLog',name:'Лог поиска',icon:'M4 5h16v14H4z M8 9h8 M8 13h8',tip:'Лог поиска — найденные строки и номера кадров',click:()=>window.dispatchEvent(new Event('may-ochki-log-show'))}, check('ochkiSkipSpaces','text'), check('ochkiEveryFrame','play') ] },
    { id: 'zoom', title: 'Масштаб', color: GROUP_COLOURS['rail:zoom'], items: [
      button('zFit', 'corners'), pair(tgl('zTop'),tgl('zFitH'),'Верх','Вниз',{name:'Верх · Вниз',cls:'may-zoom-edges'}),
      button('zLock', 'pin'), button('zLimit', 'target'), button('zLines', 'line'), button('zVert', 'line'), button('zDiag', 'line'), button('zSnap', 'grid4'), button('zHoriz', 'line'), button('zCenterAxis', 'line'), button('zFitHeight', 'corners') ] },
    { id: 'mirrors', title: 'Зеркала', color: GROUP_COLOURS['rail:mirrors'], items: [
      { type: 'toggle', icon: '⋈', name: 'Зерк. ось', tip: 'Зеркальная ось: один конец на нижней границе последней строки (тянется вдоль низа), второй — поворот · отражение поля под полем',   // v0.177
        on: () => !!window.MayMirAxis?.on, click: () => window.MayMirAxis?.toggle() },
      { type: 'toggle', icon: '▱', name: 'Контур', tip: 'Контур: внешняя граница фигуры маятника линиями в 1 px · наведи на линию — она продолжится пунктиром в обе стороны',   // v0.186
        on: () => !!window.MayContour?.on, click: () => window.MayContour?.toggle() },
      check('sym', 'axes'), check('symV', 'axes'), check('symH', 'axes'), check('symD', 'axes'), check('symBits', 'grid4'),   // v0.133: какие оси и их длина / ширина
      check('symTriangles','tri'),button('bTriangleAxes','tri'),num('symTriangleRows',{name:'Высота ≥',tip:'Высота тотемов: строк от'}),
      { type: 'vpair', name: 'Строк', tip: 'Длина оси: строк от · до', parts: [{ ...num('symRowsMin', {}), name: 'строк ≥' }, { ...num('symRowsMax', { inf: true, fromInf: () => +$('symRowsMin').value || 2 }), name: '≤' }] },
      { type: 'vpair', name: 'Бит', tip: 'Ширина оси: бит от · до', parts: [{ ...num('symBitsMin', {}), name: 'бит ≥' }, { ...num('symBitsMax', { inf: true, fromInf: () => +$('symBitsMin').value || 2 }), name: '≤' }] }, button('bAxisLine', 'line'), button('bAxisMirror', 'down'), button('bAxisXor', 'half'), button('bAxisLinesClear', 'cross') ] },
    { id: 'paint', title: 'Раскраска', color: GROUP_COLOURS['rail:paint'], items: [
      withColour('bFill','fillColour','Заливка'),button('bPaintEmpty','colour'),withColour('bPitCopies','pitCopyColour','Копии в ямах'),{...select('pitCopySource','copy'),disabled:()=>$('pitCopySource').disabled},num('pitCopyLevels',{name:'Вложенность',zero:1}),control('pitCopySeed'),num('pitCopyRows',{name:'Строк образца',zero:32}),check('fillWholeColour','colour'),{...selectSegments('paintFrameMode',{off:'Выкл',colour:'Цвет',cells:'Биты'}),src:'paintFrameMode',cls:'may-segments gz-split gz-split3'},withColour('bAutoVertical','verticalFillColour','Столб'),
      button('bPaintSame','copy'),button('bPaintSymmetric','mirror'),withColour('bPaintIsolated1','isolatedOneColour','Одиночные 1'),withColour('bPaintIsolated0','isolatedZeroColour','Одиночные 0'),
      select('fillArea','grid4'),check('fillMirror','mirror'),
      button('bPaintMid','line'),withColour('midOneOn','midOneColour','Центр 1'),withColour('midZeroOn','midZeroColour','Центр 0'),check('midWide','line'),
      withColour('bAutoAll','autoFillColour','Авто поле'),check('autoFillPalette','colour'),withColour('bFillGrow','growFillColour','Рост'),check('growOwnColour','colour'),
      button('bRegions','grid4'),
      (()=>{const u=tgl('bFillUndo'),r=tgl('bFillRedo');return pair(u,r,'↶ Отмена','↷ Повтор',{dis:both(u,r)});})(),button('bPaintRestore','undo'),button('bFillClear','cross'),button('bPaintNew','reset'),
      window.mayPaintGroups?.resetColour?{type:'list',name:'Сброс цветов',tip:'Сбросить только цвет выбранной группы и выключить его автосмену; краска на поле сохраняется',get:()=>'',options:[['fill','Заливка'],['vertical','Столбы'],['centre','Центр'],['axes','Автооси'],['auto','Авто'],['grow','Рост'],['meet','Точка'],['pointAxis','ТочкаОсь']].map(([v,name])=>({v,name})),set:v=>window.mayPaintGroups.resetColour(v)}:null
    ] },
    { id: 'template', title: 'Шаблон', color: GROUP_COLOURS['rail:template'], items: [button('bAutoTpl','grid4'),button('bTemplateTake','colour'),button('bTemplateShow','eye'),button('bTemplateClone','copy'),button('bTemplateRemove','cross'),...(document.body.hasAttribute('data-may-template-axis-actions')?[]:[(()=>{const a=tgl('bTemplateFlipH'),b=tgl('bTemplateFlipV');return pair(a,b,'⇆ Отраз.','⇅ Отраз.',{dis:both(a,b),tip:'Отразить шаблон ↔ · ↕'});})()]),button('bMirrorLine','line'),button('bMirrorByLine','mirror'),button('bXor2','down'),(()=>{const u=tgl('bFillUndo'),r=tgl('bFillRedo');return pair(u,r,'↶ Отмена','↷ Повтор',{dis:both(u,r)});})(),(()=>{const a=tgl('bTemplateTaller'),b=tgl('bTemplateShorter');return pair(a,b,'+ Выше','− Ниже',{dis:both(a,b),tip:'Шаблон выше · ниже'});})(),button('bTemplateReturn','swap'),button('bTemplateReset','reset'),button('bTemplateTransfer','move'),button('bTemplateFall','down'),withColour('bTemplatePaint','fillColour','Прокрасть'),check('templateTrail','half'),check('templateProportional','corners'),/* v0.472: «Застыло — цвет» (templateLock) снята — замки выключены (LOCK_OFF в странице) */check('templateMask','corners'),num('xorStep',{name:'Шаг k',fmt:v=>'шаг k '+v}),num('templateHeight',{name:'Высота %',log:true,fmt:v=>'высота '+v+' %',zero:100}),num('templateDown',{name:'Вниз, строк',zero:0}),num('templateAlpha',{name:'Видимость %',fmt:v=>'видимость '+v+' %',zero:50}),...($('templatePickMode')?[{...selectSegments('templatePickMode'),src:'templatePickMode'}]:[]),button('bTemplateDrag','move'),button('bTemplateTrayPick','down'),button('bTemplateTrayAll','grid4')] },
    {id:'gifscale',title:'Гиф-Масштаб',color:GROUP_COLOURS['rail:gifscale'],items:[button('bGifScaleView','eye'),button('bGifScaleRecord','record'),button('bGifScaleStack','grid4')]},
    { id:'library',title:'Шаблоны',color:GROUP_COLOURS['rail:library'],items:[control('templateLibraryChoices'),button('bLibPage','grid4'),button('bTemplateImport','folder'),button('bTemplateExport','save')] },
    ...($('bLiveRec') ? [{ id: 'recording', title: 'Запись', color: GROUP_COLOURS['rail:export'], items: [
      button('bLiveRec', 'record'), button('bLiveFull', 'field'), button('bLiveInset', 'grid4'), button('bLiveHide', 'cross'), control('liveRecordStatus')
    ] }] : []),
    { id: 'export', title: 'Экспорт', color: GROUP_COLOURS['rail:export'], items: [
      button('bShareLink','link'),button('bPaintSave','save'),button('bPaintOpen','load'),button('bFrameWindow','corners'),
      button('bPng', 'image'), button('bPngJournal','image'), button('bRec', 'record'), button('bGif','record'), button('bTxt', 'save'), button('bDiag', 'steps') ] }
  ];
  if(window.MayatnikListening)groups.push({id:'listening',title:'Музыка',color:GROUP_COLOURS['rail:listening'],items:[
    {type:'toggle',name:'Слушать',icon:'M5 9h4l5-4v14l-5-4H5z M17 8q5 4 0 8',tip:'Открыть или закрыть видимый плеер YouTube: Elektronische Träume · KOBTRAX. Запуск вручную; закрытие останавливает ролик.',on:()=>window.MayatnikListening.isOpen(),click:()=>window.MayatnikListening.toggle(document.querySelector('.gz-group[data-id="listening"] .gz-soty > .gz-hx'))}
  ]});
  for(const group of groups)group.items=group.items.filter(Boolean);
  { const g0 = groups.find(x => x.id === 'build'); g0.items = g0.items.filter(it => it.name !== 'Хорр' && it.name !== 'Анимация' && it.name !== 'Кадр, с'); const fr = g0.items.find(it => it.name === 'Кадр'); if (fr) delete fr.thumb; }   // v0.339: бегунок кадра — линия, плей — своей кнопкой в середине   // v0.332: «Хорр» — в нижней полосе   // v0.395: «удали дубли» — «Анимация» и «Кадр, с» есть в нижней полосе (×N | время)
  if(window.mayFlow)groups.push(window.mayFlow.group());
  groups.push({id:'xorrom',title:'Xorrom',color:GROUP_COLOURS['rail:xorrom'],items:[]});
  groups.push({id:'horr',title:'Хорр',color:GROUP_COLOURS['rail:horr'],items:[]});
  groups.push({id:'edge',title:'Край',color:GROUP_COLOURS['rail:edge'],items:[
    button('edgeWrapTop','field'),
    button('edgeBounceTop','mirror'),button('edgeContinuous','steps'),
    (() => { const get = () => $('edgeWidthTop')?.value || '4', set = v => { const e = $('edgeWidthTop'); if (!e||e.disabled) return; e.value = v; e.dispatchEvent(new Event('change', { bubbles: true })); };
      return {...segments('Ширина', [2, 4, 6, 8].map(v => ({ name: v + 'N', tip: 'Ширина поля ' + v + 'N−1', on: () => get() === String(v), pick: () => set(String(v)) }))),disabled:()=>$('edgeWidthTop').disabled}; })(),
    button('edgeEndsTop','grid4'),
    button('edgeEndsMinus','minus'),
    button('edgeEndsPlus','plus')
  ]});
  // Standard label + circular colour samples; preserve each existing layout id.
  const flowColourItems=new Set(),flow=window.mayFlow;
  for(const [name,get,set,colourTip] of flow?[
    ['Солнце',()=>flow.rayColour,value=>flow.setRayColour(value),'Цвет луча: Солнце, свет сверху, Плотно и Свет 01.'],
    ['Вода',()=>flow.materialColour('water'),value=>flow.setMaterialColour('water',value),'Цвет воды и её поверхности, включая накопившуюся воду.'],
    ['Снег',()=>flow.materialColour('snow'),value=>flow.setMaterialColour('snow',value),'Цвет падающего и накопившегося снега.']
  ]:[]){
    const item=groups.find(g=>g.id==='flow')?.items.find(item=>item.name===name);if(!item)continue;
    const input=colourInput();
    input.addEventListener('input',()=>{if(!item.disabled?.())set(input.value);});
    const open=anchor=>{if(item.disabled?.())return;input.value=get();openColourPicker(input,anchor.querySelector('.gz-h1')||anchor);};
    Object.assign(item,pair(item,{tip:colourTip+' Сохраняется после обновления страницы.',on:item.on,open,ink:get},name,'●',{cls:'gz-wl',name,tip:item.tip+' · кружок справа — выбор цвета'}));
    flowColourItems.add(item);
  }
  const rail = ZerkGrozd.rail($('mayatnikRail'), { key: 'mayatnik', groups, headerFactory:g=>ZerkGroupHeader.create({title:g.title,dualPins:true,className:'gz-hx gz-head',titleClass:'gz-nm',pinClass:'gz-pin',iconClass:'gz-mico',arrowClass:'gz-ar'}) });
  // Active page: one common adapter. Older pages retain their existing Flow styling.
  if(!document.body.hasAttribute('data-may-number-standard'))for(const cell of rail.el.querySelectorAll('.gz-group[data-id="flow"] .gz-sl')){
    cell.classList.add('may-number-slider');cell.querySelectorAll(':scope > .gz-a:not(.gz-a2)').forEach((arrow,i)=>{arrow.dataset.dir=i?'right':'left';});
  }
  if(window.mayFlow){
    const focusState=new WeakMap();
    const syncFlowLists=()=>{
      for(const list of document.querySelectorAll('.gz-ladder'))if(list.owner?.closest('.gz-group[data-id="flow"]')){
        const disabled=list.owner.getAttribute('aria-disabled')==='true';
        list.classList.toggle('may-flow-disabled-list',disabled);list.inert=disabled;
      }
    };
    // grozd can finish a delayed hover after a stream has just been switched off.
    const listObserver=new MutationObserver(records=>{if(records.some(record=>[...record.addedNodes].some(node=>node.nodeType===1&&node.classList.contains('gz-ladder'))))syncFlowLists();});
    listObserver.observe(document.body,{childList:true});
    const syncFlow=()=>{
      rail.refresh();
      for(const item of groups.find(g=>g.id==='flow').items){
        const button=rail.el.querySelector('.gz-group[data-id="flow"] [data-pan="'+item.pan+'"]');if(!button)continue;
        const disabled=!!item.disabled?.(),reason=item.disabledReason?.();
        const title=(item.pan==='flow-status'?window.mayFlow.status:item.tip||item.name)+(disabled&&reason?' · Сейчас недоступно: '+reason:'');
        button.title=title;button.setAttribute('aria-label',title);button.dataset.mayTip=title;
        button.classList.toggle('gz-off-dis',disabled);button.setAttribute('aria-disabled',String(disabled));button.tabIndex=disabled?-1:0;
        if(item.type==='toggle')button.setAttribute('aria-pressed',String(item.on()));
        if(flowColourItems.has(item))button.querySelectorAll(':scope > .gz-half').forEach((half,index)=>{const label=item.parts[index].tip;half.title=label;half.setAttribute('aria-label',label);half.setAttribute('aria-disabled',String(disabled));});
        for(const child of button.querySelectorAll('[tabindex],button,input,select')){
          if(!focusState.has(child))focusState.set(child,{tab:child.getAttribute('tabindex'),disabled:!!child.disabled});
          const saved=focusState.get(child);
          if(disabled)child.tabIndex=-1;else if(saved.tab===null)child.removeAttribute('tabindex');else child.setAttribute('tabindex',saved.tab);
          if('disabled' in child)child.disabled=disabled||saved.disabled;
        }
        if(disabled&&button.contains(document.activeElement))button.closest('.gz-group').querySelector('.gz-head')?.focus({preventScroll:true});
      }
      // A list already opened by grozd keeps its guarded actions; hide it while its owner is disabled.
      syncFlowLists();
    };
    for(const type of ['pointerdown','pointerenter','click','dblclick','contextmenu','keydown'])rail.el.addEventListener(type,event=>{
      const cell=event.target.closest('.gz-group[data-id="flow"] [data-pan]');
      if(cell?.getAttribute('aria-disabled')!=='true'||event.key==='Tab')return;
      event.preventDefault();event.stopImmediatePropagation();
    },true);
    addEventListener('may-flow-state',syncFlow);syncFlow();
  }
  buttonLayoutRestorers.push(values=>rail.restoreLayout(layoutValue(values,'grozd:mayatnik',{})));
  addEventListener('may-listening-change',()=>rail.refresh());
  const railSourceButtons=new Map(),manualLegacyCells=new Map();
  function mountXorromMenu(rail,api=window.mayXorrom){
    const group=rail.el.querySelector('.gz-group[data-id="xorrom"]');
    if(!group||!api||!window.MayatnikXorromControls)return null;
    // Empty rail groups own a detached gzSoty: attach it before adding controls.
    const body=group.querySelector(':scope > .gz-soty')||group.gzSoty||document.createElement('div');
    body.classList.add('gz-soty');if(body.parentElement!==group)group.append(body);
    const controls=window.MayatnikXorromControls.mount(body,{api,after:()=>rail.refresh()});
    const settings=document.createElement('div');settings.className='mtp-live-controls';
    for(const node of [...body.children])if(!['start','stop','line'].includes(node.dataset.xorrom))settings.append(node);
    window.MayatnikMusicPanel?.registerControls(settings);
    const launch=document.createElement('button');launch.type='button';launch.className='gz-hx may-xorrom-control';const launchLabel=document.createElement('span');launchLabel.className='gz-nm';launchLabel.textContent=window.HubButtonText?.shortCaption('⚙ Настройки')||'⚙ Настройки';launch.append(launchLabel);launch.title='Открыть отдельное окно музыкальных настроек Xorrom';launch.setAttribute('aria-label',launch.title);launch.addEventListener('click',()=>window.MayatnikMusicPanel?.toggle(launch));body.append(launch);
    const syncPanel=()=>{const on=!!window.MayatnikMusicPanel?.isOpen();launch.classList.toggle('gz-on',on);launch.setAttribute('aria-pressed',String(on));};window.addEventListener('mayatnik-music-panel-change',syncPanel);syncPanel();
    return controls;
  }
  window.mayXorromControls=mountXorromMenu(rail);
  function mountGifLibraryControls(panelApi=window.MayatnikTemplatePanel){
    if(!panelApi)return;const host=document.createElement('div');host.className='mtp-live-controls mtp-gif-controls';
    const launch=document.createElement('button');launch.type='button';launch.className='gz-hx may-xorrom-control';launch.textContent='GIF · просмотр и настройки';launch.title='Открыть просмотр, все варианты и настройки GIF';launch.addEventListener('click',()=>$('bGifScaleView').click());host.append(launch);panelApi.registerControls('gif',host);return host;
  }
  mountGifLibraryControls();
  {const group=rail.el.querySelector('.gz-group[data-id="mirrors"]');if(group)manualLegacyCells.set('mirrors',[...group.querySelectorAll('.gz-soty > .gz-hx')]);}
  // v0.439: «Верх / Вниз» — одна стандартная кнопка, два независимых включателя.
  for(const [index,id] of ['zTop','zFitH'].entries()){
    const half=rail.el.querySelector('.may-zoom-edges .gz-h'+index),src=$(id);
    half.dataset.source=id;half.title=tip(src);half.tabIndex=0;half.setAttribute('role','button');half.setAttribute('aria-label',index?'Вниз':'Верх');
    const sync=()=>half.setAttribute('aria-pressed',src.getAttribute('aria-pressed')||'false');
    new MutationObserver(sync).observe(src,{attributes:true,attributeFilter:['aria-pressed']});sync();
    half.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();half.click();}});
  }
  // A closed diamond joins Верх/Вниз; it toggles both existing controls together.
  {
    const host=rail.el.querySelector('.may-zoom-edges'),ids=['zTop','zFitH'];
    const read=()=>ids.map(id=>$(id).getAttribute('aria-pressed')==='true');
    const joint=ZerkControlFrame.pairSwitch(host,{read,onToggle:target=>{for(const id of ids)if(($(id).getAttribute('aria-pressed')==='true')!==target)$(id).click();rail.refresh();}});
    const observer=new MutationObserver(joint.sync);for(const id of ids)observer.observe($(id),{attributes:true,attributeFilter:['aria-pressed']});
  }
  // Right-click toggles the compact group header and closes its contents.
  { const MINI = 'mayatnik-rail-mini', ICO = { 'Поле': '▦', 'Очки': '◎', 'Масштаб': '⤢', 'Зеркала': '⋈', 'Раскраска': '✎', 'Шаблон': '▣', 'Шаблоны': '▤', 'Экспорт': '⇩' };
    let minis = new Set(); try { minis = new Set(JSON.parse(localStorage.getItem(MINI) || '[]')); } catch (_) {}
    for (const box of rail.el.querySelectorAll('.gz-group')) { const head = box.querySelector(':scope > .gz-head'), nm = head?.querySelector('.gz-nm'); if (!nm) continue;
      const k = nm.textContent.trim(), displayName=k==='Очки'?'Поиск':k;nm.textContent=displayName;const ic = ZerkGroupHeader.parts(head).icon;ic.textContent = ICO[k] || [...k][0] || '◆';
      const sync = () => { box.classList.toggle('gz-mini', minis.has(k));ZerkGroupHeader.sync(head,{mini:minis.has(k)}); head.setAttribute('aria-label', displayName); };
      head.title = displayName+' \u00b7 '+'\u0429\u0435\u043b\u0447\u043e\u043a \u2014 \u043e\u0442\u043a\u0440\u044b\u0442\u044c \u00b7 \u0442\u044f\u043d\u0443\u0442\u044c \u2014 \u043f\u0435\u0440\u0435\u0441\u0442\u0430\u0432\u0438\u0442\u044c \u00b7 \u041f\u041a\u041c \u2014 \u0442\u0440\u0435\u0443\u0433\u043e\u043b\u044c\u043d\u0438\u043a / \u043f\u043e\u043b\u043d\u044b\u0439 \u0437\u0430\u0433\u043e\u043b\u043e\u0432\u043e\u043a';
      buttonLayoutRestorers.push(values=>{minis=new Set(layoutValue(values,MINI,[]));sync();});
      sync(); head.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation(); if(minis.has(k))minis.delete(k);else minis.add(k);
        try { localStorage.setItem(MINI, JSON.stringify([...minis])); } catch (_) {} sync();
        // Use grozd's own close route so its pinned/shut state survives refresh/F5.
        if(box.classList.contains('gz-open'))head.click();window.dispatchEvent(new Event('resize')); }); } }
  // v0.167: подсказки кнопок рейки — в title (их показывает mayatnik-tips.js рядом с кнопкой через 4 с)
  for (const g of groups) { const box = rail.el.querySelector('.gz-group[data-id="' + g.id + '"]'); if (!box) continue;
    const wide = t => ['value', 'list', 'control', 'vpair'].includes(t), a = g.items.filter(i => !wide(i.type)), b = g.items.filter(i => wide(i.type));
    const ca = box.querySelectorAll('.gz-soty > .gz-hx'), cb = box.querySelectorAll('.gz-wide > .gz-hx');
    a.forEach((it, i) => { if(ca[i]&&it.src)railSourceButtons.set(it.src,ca[i]);if(ca[i]&&it.colourSource&&['fillColour',...(window.MayatnikPaintGroups?.FIELDS||[]),'midZeroColour','midOneColour'].includes(it.colourSource)){const dot=ca[i].querySelector('.gz-h1');if(dot){dot.classList.add('may-auto-ink');window.MayatnikColourAuto?.adaptPalette(dot,it.colourSource,()=>$(it.colourSource).value,null,{paint:false});}}if (ca[i] && (it.tip || it.name)) ca[i].title = it.tip || it.name; }); b.forEach((it, i) => { if(cb[i]&&it.type==='list')cb[i].dataset.listTitle=it.name; if (cb[i] && it.type !== 'control' && it.type !== 'vpair' && (it.tip || it.name)) cb[i].title = it.tip || it.name; }); }
  // Declare history in the rail model so all layouts and legacy cell snapshots own it.
  {const cell=railSourceButtons.get('ochkiSearchLog');if(cell){cell.dataset.n='ochkiSearchLog';cell.setAttribute('aria-label','Лог поиска');}}
  {const cell=rail.el.querySelector('[data-list-title="Сброс цветов"]');if(cell)cell.dataset.n='paintColourReset';}
  // v0.327: «внизу сделай полосу для меню и в центр перемести» — полоса во всю ширину под полем, в её центре — ползунок «кадр» из «Поля»
  const bbCells = {};   // v0.355: ползунки «Поля», что уходят в список «Хорр»
  { const bar = document.createElement('div'); bar.id = 'mayBottomBar'; document.body.append(bar);
    const g = groups.find(x => x.id === 'build'), box = rail.el.querySelector('.gz-group[data-id="build"]'), i = g.items.filter(it => ['value', 'list', 'control', 'vpair'].includes(it.type)).findIndex(it => it.name === 'Кадр');
    { const wc = [...(box?.querySelectorAll('.gz-wide > .gz-hx') || [])], wi = g.items.filter(it => ['value', 'list', 'control', 'vpair'].includes(it.type)); for (const nm of ['Строк', 'Вершин', 'Показ']) { const j = wi.findIndex(it => it.name === nm); if (wc[j]) bbCells[nm] = wc[j]; } }   // v0.355
    // v0.358: «эти тоже» — кнопки «Поля» (Построить, N/3, 4N, Построчно, До N/3) — в список «Хорр»
    bbCells.btns = [...(box?.querySelectorAll('.gz-soty > .gz-hx') || [])].filter(c => ['Построить', 'N/3', '4N', 'Построчно', 'До N/3'].includes(c.querySelector('.gz-nm')?.textContent.trim()));
    const cell = box?.querySelectorAll('.gz-wide > .gz-hx')[i]; if (cell) { bar.style.setProperty('--c', g.color); bar.append(cell); } }
  // The frame player uses the same split X as the heat period.
  { const cell=$('mayBottomBar').querySelector('.gz-sl'),mid=cell?.querySelector('.gz-mid');
    if(mid){
      const frame=$('frame'),P=$('bPlay'),[previous,next]=cell.querySelectorAll(':scope > .gz-a:not(.gz-a2)');
      const thumb=document.createElement('span'),tail=document.createElement('span'),value=document.createElement('span');
      const glyph=document.createElement('span'),caption=document.createElement('span'),stopButton=document.createElement('button');
      cell.classList.add('may-frame-slider');
      cell.style.setProperty('background','transparent','important');
      cell.style.setProperty('clip-path','none','important');
      cell.style.setProperty('padding','0','important');
      cell.title='Кадр: щелчок — пуск / пауза; тянуть бегунок — перемотка; двойной щелчок — к началу';
      previous.classList.add('may-frame-prev');next.classList.add('may-frame-next');
      mid.hidden=true;mid.setAttribute('aria-hidden','true');mid.tabIndex=-1;
      thumb.className='may-frame-thumb';tail.className='may-frame-tail';value.className='may-frame-value';
      tail.tabIndex=0;tail.setAttribute('role','slider');tail.setAttribute('aria-label','Бегунок кадра');
      tail.title=cell.title;
      glyph.className='may-frame-play-glyph';glyph.setAttribute('aria-hidden','true');
      tail.append(value,glyph);
      thumb.append(tail);cell.append(thumb);caption.className='may-frame-caption';cell.parentElement.append(caption);
      stopButton.type='button';stopButton.className='may-frame-stop';stopButton.textContent='×';stopButton.hidden=true;
      stopButton.setAttribute('aria-label','Остановить и вернуться к началу');cell.append(stopButton);
      const track=MayatnikHeatPeriodControl.attachTrack(cell,'may-frame-track',{thumbFrame:true,inset:16});
      const startArrow=document.createElementNS(track.svg.namespaceURI,'path'),endArrow=document.createElementNS(track.svg.namespaceURI,'path');
      startArrow.setAttribute('class','may-frame-track-start');startArrow.setAttribute('d','M12 1L1 12L12 23');
      endArrow.setAttribute('class','may-frame-track-end');endArrow.setAttribute('d','M108 1L119 12L108 23');
      track.svg.append(startArrow,endArrow);
      const playing=()=>P.getAttribute('aria-pressed')==='true';
      const arrowBlocked=(arrow,on=playing())=>on||arrow===previous&&Number(frame.value)<=playerFirstFrame(frame);
      const syncArrows=on=>{
        for(const arrow of [previous,next]){
          const disabled=arrowBlocked(arrow,on);
          arrow.tabIndex=disabled?-1:0;
          arrow.setAttribute('aria-disabled',String(disabled));
          if(disabled&&document.activeElement===arrow)tail.focus({preventScroll:true});
        }
      };
      const playSync=()=>{
        const on=playing();
        cell.classList.toggle('may-frame-running',on);
        startArrow.setAttribute('d',on?'M1 1L12 12L1 23':'M12 1L1 12L12 23');
        endArrow.setAttribute('d',on?'M119 1L108 12L119 23':'M108 1L119 12L108 23');
        syncArrows(on);
        glyph.textContent=on?'Ⅱ':'▶';
        tail.setAttribute('aria-description',on?'Enter или пробел — пауза.':'Enter или пробел — пуск.');
      };
      const togglePlay=()=>{P.click();playSync();rail.refresh();side();};
      const resetFrame=()=>{if(playing())P.click();seekFrame(playerFirstFrame(frame));rail.refresh();side();};
      stopButton.addEventListener('pointerdown',event=>event.stopPropagation());
      stopButton.addEventListener('click',event=>{event.stopPropagation();resetFrame();});
      for(const [arrow,title] of [[previous,'На предыдущий кадр'],[next,'На следующий кадр']]){
        arrow.setAttribute('role','button');arrow.tabIndex=0;arrow.title=title;arrow.setAttribute('aria-label',title);
        arrow.addEventListener('click',event=>{
          if(arrowBlocked(arrow)){event.preventDefault();event.stopImmediatePropagation();}
        },true);
        arrow.addEventListener('keydown',event=>{
          if(event.key==='Enter'||event.key===' '){
            event.preventDefault();event.stopImmediatePropagation();
            if(!arrowBlocked(arrow))arrow.click();
          }
        },true);
      }
      new MutationObserver(()=>{playSync();side();}).observe(P,{attributes:true,attributeFilter:['aria-pressed']});playSync();
      const playPlace=()=>{
        if(window.mayFramePlace){window.mayFramePlace();return;}
        const bar=$('mayBottomBar'),ax=window.mayAxisX?.(),cur=parseFloat(bar.style.getPropertyValue('--axdx'))||0,C=cell.getBoundingClientRect(),BR=bar.getBoundingClientRect(),c0=C.left+C.width/2-cur;
        const grp=[...bar.children].filter(e=>e.matches('.may-bb-half, .gz-sl, #mayBbHorr')).map(e=>e.getBoundingClientRect()),L0=Math.min(...grp.map(r=>r.left))-cur,R0=Math.max(...grp.map(r=>r.right))-cur;
        const dx=Math.max(BR.left+4-L0,Math.min(BR.right-4-R0,Number.isFinite(ax)?ax-c0:0)),v=Math.round(dx)+'px';
        if(bar.style.getPropertyValue('--axdx')!==v){bar.style.setProperty('--axdx',v);window.mayBotPlace?.();}
      };
      window.mayPlayPlace=playPlace;
      let thumbWidth=44,scrubbing=false,suppressClick=false,pausedByClick=false;
      tail.addEventListener('pointerdown',event=>{
        if(event.button!==0||!event.isPrimary||frame.disabled||scrubbing)return;
        suppressClick=false;
        if(playing())return;
        event.preventDefault();event.stopPropagation();
        scrubbing=true;
        tail.focus({preventScroll:true});tail.setPointerCapture(event.pointerId);
        const x=event.clientX,y=event.clientY,span=track.travel(thumbWidth)*cell.getBoundingClientRect().width/120;
        const low=playerFirstFrame(frame),start=Math.max(low,Number(frame.value)),range=Number(frame.max)-low;
        const listeners=new AbortController(),options={signal:listeners.signal};
        let dragging=false,last=start;
        tail.addEventListener('pointermove',e=>{
          if(e.pointerId!==event.pointerId)return;
          const dx=e.clientX-x;
          if(Math.hypot(dx,e.clientY-y)>=4)suppressClick=true;
          if(!dragging){
            if(Math.abs(dx)<4)return;
            if(playing())return;
            dragging=true;
            cell.classList.add('may-frame-scrubbing');
          }
          const requested=Math.round(start+dx*range/Math.max(1,span));
          if(requested===last)return;
          last=requested;seekFrame(requested);rail.refresh();side();
        },options);
        const end=e=>{
          if(e.pointerId!==event.pointerId)return;
          suppressClick ||= e.type!=='pointerup'||Math.hypot(e.clientX-x,e.clientY-y)>=4;
          listeners.abort();scrubbing=false;cell.classList.remove('may-frame-scrubbing');
        };
        for(const type of ['pointerup','pointercancel','lostpointercapture'])tail.addEventListener(type,end,options);
      });
      tail.addEventListener('click',event=>{
        event.stopPropagation();
        if(frame.disabled||(event.detail!==0&&suppressClick))return;
        if(event.detail===2&&!pausedByClick&&!playing())resetFrame();
        else if(event.detail<2){pausedByClick=playing();togglePlay();}
      });
      tail.addEventListener('keydown',event=>{
        if(frame.disabled)return;
        const low=playerFirstFrame(frame),high=Number(frame.max),current=Number(frame.value);
        const target=event.key==='Home'?low:event.key==='End'?high:event.key==='ArrowLeft'?current-1:event.key==='ArrowRight'?current+1:null;
        if(target===null&&event.key!=='Enter'&&event.key!==' ')return;
        event.preventDefault();event.stopPropagation();
        if(target===null){togglePlay();return;}
        if(playing()||event.key==='ArrowLeft'&&current<=low)return;
        seekFrame(target);rail.refresh();side();
      });
      const vl=mid.querySelector('.gz-vl');
      const side=()=>{
        const low=playerFirstFrame(frame),high=Number(frame.max),current=Number(frame.value);
        const openEnded=frame.dataset.playerOpenEnded==='true';
        thumbWidth=Math.min(64,Math.max(44,20+String(openEnded?current:high).length*7));
        const fraction=openEnded ? 0.5 : high>low ? (Math.max(current,low)-low)/(high-low) : 0;
        const on=playing(),left=track.sync(fraction,thumbWidth,!on);
        cell.classList.toggle('may-frame-open-ended',openEnded);
        syncArrows(on);
        stopButton.hidden=on||current<=low;
        cell.classList.toggle('may-frame-at-start',current<=low);
        cell.classList.toggle('may-frame-at-end',!openEnded&&high>low&&current===high);
        for(const [prop,px]of [['--may-thumb-left',left],['--may-thumb-right',120-left-thumbWidth],['--may-thumb-width',thumbWidth]]){
          const length=px+'px';if(cell.style.getPropertyValue(prop)!==length)cell.style.setProperty(prop,length);
        }
        if(value.textContent!==frame.value)value.textContent=frame.value;
        const fontSize=Number(Math.min(11,(thumbWidth-14)/Math.max(1,frame.value.length)/.61).toFixed(2))+'px';
        if(value.style.fontSize!==fontSize)value.style.fontSize=fontSize;
        for(const [key,number]of [['aria-valuemin',low],['aria-valuemax',high],['aria-valuenow',Math.max(current,low)]])
          if(tail.getAttribute(key)!==String(number))tail.setAttribute(key,String(number));
        const valueText=current<low?'Кадр 0, поле пустое':openEnded?'Кадр '+current+', без заданного конца':'';
        if(valueText){if(tail.getAttribute('aria-valuetext')!==valueText)tail.setAttribute('aria-valuetext',valueText);}
        else tail.removeAttribute('aria-valuetext');
        const bar=cell.parentElement,c=cell.getBoundingClientRect(),b=bar.getBoundingClientRect(),y=c.bottom-b.top-bar.clientTop;
        const center=Math.round(c.left+c.width/2-b.left-bar.clientLeft);
        caption.style.left=center+'px';caption.style.top=y+'px';
        // Берём геометрию уже построенного поля: st.rows может быть fallback-значением GPU-пути.
        const field=window.mayField?.(),rows=Number(field?.H)||Number($('frame').dataset.fieldRows)||Number($('rows').value)||0,width=Number(field?.W)||Number($('frame').dataset.fieldWidth)||2*rows-1,factor=(width+1)/rows;
        const zoom=frameZoomLabel($('frame'));
        let type=$('frame').dataset.buildType||'Маятник';   // v0.717: режимы края — в подписи над кадром
        if($('edgeWrapTop')?.getAttribute('aria-pressed')==='true'){
          // v0.746: у «Перескока» в подписи — номер перескока (автор: «тут номер перескока учитывать»).
          const counts=window.mayEdgeCounts?.(),jumps=counts&&Number.isFinite(counts.jumps)?counts.jumps:null;
          type+=' · '+($('edgeBounceTop')?.getAttribute('aria-pressed')==='true'?'Отскок':'Перескок')+(jumps===null?'':' '+jumps);
        }
        if($('edgeEndsTop')?.getAttribute('aria-pressed')==='true')type+=' · Края';
        if($('edgeRhombTop')?.getAttribute('aria-pressed')==='true')type+=' · Ромбы';
        const reduced=$('frame').dataset.renderedReduced==='true',shownRows=Number($('frame').dataset.renderedRows)||rows,shownWidth=Number($('frame').dataset.renderedColumns)||width;
        renderFrameCaption(caption,[...type.split(' · '),...($('frame').dataset.apexWidth!==undefined?['по вершинам '+$('frame').dataset.apexWidth+' / '+$('frame').dataset.apexTargetWidth]:[]),rows+' строк',($('frame').dataset.apexWidth!==undefined?'поле ':([2,4,6,8].includes(factor)?factor+'N−1=':'ширина '))+width,...(reduced&&(shownRows!==rows||shownWidth!==width)?['показ '+shownRows+'×'+shownWidth]:[]),...(frameAccuracyLabel($('frame'))?[frameAccuracyLabel($('frame'))]:[]),...(zoom?['масштаб '+zoom]:[])]);if($('frame').dataset.pixelExactError)caption.setAttribute('aria-label',$('frame').dataset.pixelExactError);else caption.removeAttribute('aria-label');
      };
      const valueObserver=new MutationObserver(side);if(vl)valueObserver.observe(vl,{childList:true,characterData:true,subtree:true});valueObserver.observe(frame,{attributes:true,attributeFilter:['min','max','data-player-first-frame','data-player-open-ended','data-apex-width','data-apex-target-width','data-apex-min','data-apex-max','data-visible-field-width','data-build-type','data-field-width','data-field-rows','data-rendered-reduced','data-rendered-rows','data-rendered-columns','data-zoom-width','data-zoom-columns','data-zoom-dpr','data-pixel-exact','data-zoom-exact','data-zoom-overview','data-zoom-lossy','data-pixel-exact-error']});for(const id of ['edgeWrapTop','edgeEndsTop','edgeRhombTop']){const b=$(id);if(b)valueObserver.observe(b,{attributes:true,attributeFilter:['aria-pressed']});}
      new ResizeObserver(side).observe(cell);addEventListener('resize',()=>{playPlace();side();});playPlace();side();
    }
  }
  // v0.332: «это в нижнюю полоску также, выпадающим наверх списком, но объедини по 2 в кнопку»: «Хорр N» справа в полосе; щелчок — над ней
  // столбец кнопок по два размера (256 | 512, 1024 | 2024, 4096); щелчок по половине — построить этот размер (как кнопки «хорр» панели)
  { const pres = [...source.querySelectorAll('button.pre')], wrapH = rail.el.querySelector('.gz-group[data-id="horr"]');
    const b = wrapH.querySelector('.gz-head');b.querySelector('.gz-nm').append(' ',document.createElement('b'));
    b.title = 'Открыть меню «Хорр». В разделе «Размер» меняется высота поля, в том числе у Аниматрицы.';
    const pop = document.createElement('div'); pop.className = 'gz-wide';
    const cur = () => String(+$('rows').value || '');
    // v0.380: «один стандарт кнопок» — пары размеров и «N/3 | 4N» — стандартная пара grozd (gz-pair gz-split, как «✛ 2 ось | ∆3» в Хабе):
    // одна кнопка, косая черта посередине, у каждой половины своя кайма; включённая половина — кайма цветом (--gz-rI), прочая — 30 %
    const gzPair = (parts, buttons=false) => { const row = document.createElement('div'); row.className = 'gz-hx gz-pair gz-split';
      const hs = parts.map((pt, j) => { const h = document.createElement(buttons?'button':'span'); if(buttons)h.type='button';h.className = 'gz-half gz-h' + j; h.textContent = pt.label; h.title = pt.tip || ''; Object.assign(h.dataset, pt.data || {});
        h.onclick = ev => { ev.stopPropagation(); pt.click(); }; return h; });
      const pm = document.createElement('span'); pm.className = 'gz-pm'; row.append(hs[0], pm, ...hs.slice(1));
      row.gzSync = () => parts.forEach((pt, j) => { const on = !!pt.on(); hs[j].classList.toggle('gz-on', on); if(buttons&&hs[j].getAttribute('aria-pressed')!==String(on))hs[j].setAttribute('aria-pressed',String(on));row.style.setProperty('--gz-r' + j, on ? 'var(--c)' : 'color-mix(in srgb,var(--c) 30%,#000)'); });
      return row; };
    const section = (node, key) => { node.dataset.horrSection = key; return node; };
    { const host=document.createElement('div');host.className='may-rombo-controls';pop.append(section(host,'rombo'));
      const rombo=mountRomboControls(host,{after:()=>{rail.refresh();placeTools();}});toolSync.push(rombo.sync); }
    let redrawMeeting=null;
    const meetingControls=(id,label)=>{
      const panel=document.createElement('div'),toggle=document.createElement('button');
      panel.id=id;panel.className='may-meeting-controls';panel.hidden=true;
      panel.setAttribute('role','group');panel.setAttribute('aria-label',label);
      toggle.type='button';toggle.className='may-meeting-toggle';toggle.hidden=true;
      toggle.title=label;toggle.setAttribute('aria-label',label);
      toggle.setAttribute('aria-expanded','false');toggle.setAttribute('aria-controls',id);
      toggle.addEventListener('click',event=>{
        event.stopPropagation();
        toggle.setAttribute('aria-expanded',String(toggle.getAttribute('aria-expanded')!=='true'));
        redrawMeeting?.();
      });
      document.body.append(toggle,panel);
      return {panel,toggle};
    };
    const meetingLeft=meetingControls('mayMeetingSizes','Размер поля на линии встречи');
    const meetingRight=meetingControls('mayMeetingModes','Число вершин и продолжение на линии встречи');
    const meetingSizes=meetingLeft.panel,meetingModes=meetingRight.panel;
    const sizeRows = [];
    for (let i = 0; i < pres.length; i += 2) {
      const parts=pres.slice(i, i + 2).map(e=>({label:e.textContent,tip:e.title||('Построить '+e.textContent),data:{n:e.dataset.n},
        on:()=>cur()===e.dataset.n,click:()=>{e.click();sync();}}));
      const row=gzPair(parts),copy=gzPair(parts,true);
      sizeRows.push(row,copy);pop.append(section(row,'size'));meetingSizes.append(copy);
    }
    {
      const note=document.createElement('div');
      note.className='may-gpu-size-note';note.hidden=true;note.setAttribute('role','status');
      const syncGpuSizeNote=()=>{
        const message=window.mayBuildLargeStatus?.()||'';
        note.textContent=message;note.hidden=!message;
      };
      addEventListener('may-gpu-size-status',syncGpuSizeNote);syncGpuSizeNote();
      const parts=[8192,16384].map(rows=>({label:String(rows),tip:'Построить '+rows+' строк на видеокарте',
        data:{n:'mayGpuRows'+rows},on:()=>cur()===String(rows),click:async()=>{
          if(!window.mayBuildLarge){
            const url=new URL('Zerkalius-mayatnik-gpu.html',location.href);
            const pair=$('bPair').getAttribute('aria-pressed')==='true';
            url.search=new URLSearchParams({preview:String(rows),range:window.mayVMode?.get()||'n',mode:$('mode').value,pair:pair?'1':'0'}).toString();
            window.open(url,'_blank','noopener');
            return;
          }
          await window.mayBuildLarge(rows);
          sync();
        }}));
      const row=gzPair(parts,true);row.classList.add('may-gpu-sizes');
      row.setAttribute('role','group');row.setAttribute('aria-label','Большие поля на видеокарте');
      for(const [index,half] of [...row.querySelectorAll('button')].entries())
        half.setAttribute('aria-label',parts[index].tip);
      sizeRows.push(row);pop.append(section(row,'size'),section(note,'size'));
    }
    let customInput = null, syncRowsThumb = () => {};   // draft applies only with Enter / Задать
    { const cr = document.createElement('div'); cr.className = 'may-rows-custom';
      customInput = document.createElement('input'); customInput.type = 'number'; customInput.min = '8'; customInput.max = '4096'; customInput.step = '1';
      customInput.value = cur() || '128'; customInput.title = 'Любое число строк от 8 до 4096 · Enter — задать и перестроить поле';
      customInput.setAttribute('aria-label', 'Любое число строк');
      const apply = () => { const v = Math.max(8, Math.min(4096, Math.round(+customInput.value || 128))); customInput.value = String(v);
        const r=$('rows');
        if(window.mayBuildSize)window.mayBuildSize(v);
        else{
          const matrix=window.mayAnimatrix?.get().on;
          r.value=v;r.dispatchEvent(new Event('change',{bubbles:true}));
          if(!matrix)$('bBuild')?.click();
        }
        customInput.value=r.value;sync(); };
      const step = d => { const v = Math.max(8, Math.min(4096, Math.round(+customInput.value || 128) + d)); customInput.value = String(v); syncRowsThumb(); };
      const arrow = (d, tip) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'may-rows-step'; b.dataset.dir = d < 0 ? 'left' : 'right'; b.title = tip; b.setAttribute('aria-label', tip);
        b.onclick = ev => { ev.stopPropagation(); step(d); }; return b; };
      const cb = document.createElement('button'); cb.className = 'gz-hx'; cb.textContent = 'Задать'; cb.dataset.miShort = 'Задать';
      cb.title = 'Задать любое число строк от 8 до 4096 и перестроить поле';
      cb.onclick = ev => { ev.stopPropagation(); apply(); };
      customInput.onclick = ev => ev.stopPropagation();
      customInput.onkeydown = ev => { if (ev.key === 'Enter') { ev.preventDefault(); apply(); } };
      const line = document.createElement('div'); line.className = 'may-rows-line';
      line.append(arrow(-1, 'На 1 меньше'), customInput, arrow(1, 'На 1 больше'));
      const thumb = document.createElement('span'); thumb.className = 'may-rows-thumb'; thumb.tabIndex = 0;
      thumb.setAttribute('role', 'slider'); thumb.setAttribute('aria-label', 'Число строк: черновик, Enter — задать');
      thumb.setAttribute('aria-valuemin', '8'); thumb.setAttribute('aria-valuemax', '4096'); thumb.setAttribute('aria-orientation', 'horizontal');
      thumb.title = 'Тянуть — число строк от 8 до 4096 · Enter или Задать — перестроить поле';
      syncRowsThumb = () => { const v = Math.max(8, Math.min(4096, Math.round(+customInput.value || 128)));
        const x=32+(v-8)/(4096-8)*56;thumb.style.left=x+'px';thumb.setAttribute('aria-valuenow',String(v));
        if(document.body.hasAttribute('data-may-number-standard')){
          line.classList.add('may-number-draft');const natural=String(customInput.value).length*7+6,left=x-29,right=91-x,before=natural<=left||natural>right&&left>=right,room=Math.max(1,before?left:right),width=Math.min(natural,room);
          customInput.style.left=(before?x-5-width:x+5)+'px';customInput.style.width=width+'px';customInput.style.fontSize=Math.max(8,Math.min(11,11*room/natural))+'px';
        }
      };
      customInput.addEventListener('input', syncRowsThumb);
      thumb.addEventListener('click', ev => ev.stopPropagation());
      thumb.addEventListener('pointerdown', ev => { if (ev.button !== 0) return; ev.preventDefault(); ev.stopPropagation(); thumb.focus(); thumb.setPointerCapture(ev.pointerId);
        const at = event => { const r = line.getBoundingClientRect(), f = Math.max(0, Math.min(1, (event.clientX - r.left - 32) / 56));
          customInput.value = String(Math.round(8 + f * (4096 - 8))); syncRowsThumb(); };
        const move = event => { if (event.pointerId === ev.pointerId) at(event); }, end = event => { if (event.pointerId !== ev.pointerId) return;
          thumb.removeEventListener('pointermove', move); thumb.removeEventListener('pointerup', end); thumb.removeEventListener('pointercancel', end);
          if (thumb.hasPointerCapture(ev.pointerId)) thumb.releasePointerCapture(ev.pointerId); };
        thumb.addEventListener('pointermove', move); thumb.addEventListener('pointerup', end); thumb.addEventListener('pointercancel', end); });
      thumb.addEventListener('keydown', ev => { if (!['ArrowLeft', 'ArrowRight', 'ArrowDown', 'ArrowUp', 'Home', 'End', 'Enter'].includes(ev.key)) return;
        ev.preventDefault(); ev.stopPropagation(); if (ev.key === 'Enter') return apply();
        if (ev.key === 'Home' || ev.key === 'End') { customInput.value = ev.key === 'Home' ? '8' : '4096'; syncRowsThumb(); }
        else step((ev.key === 'ArrowLeft' || ev.key === 'ArrowDown' ? -1 : 1) * (ev.shiftKey ? 10 : 1)); });
      line.append(thumb); syncRowsThumb();
      cr.append(line, cb); pop.append(section(cr, 'size')); }
    // Лимит исходника независим от высоты поля; 0 означает все сохранённые строки.
    { const box=document.createElement('div');box.className='may-rows-custom';box.id='maySequenceRows';box.dataset.n='maySequenceRows';
      const input=document.createElement('input');input.type='number';input.min='0';input.max='4096';input.step='1';
      input.setAttribute('aria-label','Число строк своего исходника; 0 — все');input.title='Первые N строк своей последовательности. 0 — все. Высота поля не меняется. Enter — применить и вернуться к кадру 0.';
      const button=document.createElement('button');button.type='button';button.className='gz-hx';
      let lastLimit=null;
      const syncOwn=()=>{const state=window.maySequenceField?.get();if(!state)return;
        if(lastLimit!==state.limit){input.value=String(state.limit);lastLimit=state.limit;}
        button.textContent='Свои '+(state.limit||'все');
        button.title='Задать отдельный лимит строк своего исходника: 0 — все, 1–4096 — первые N. Кадр 0 содержит только исходник, остальное поле пустое. Строки библиотеки сохраняются.'+(state.on?' Использовано '+state.active+' из '+state.rows+'.':' Вступит в силу при включении своей последовательности.');
        button.setAttribute('aria-label',button.title);};
      const apply=()=>{const n=Math.max(0,Math.min(4096,Math.round(Number(input.value)||0)));input.value=String(n);window.maySequenceField?.setLimit(n);syncOwn();rail.refresh();};
      const arrow=d=>{const a=document.createElement('button');a.type='button';a.className='may-rows-step';a.dataset.dir=d<0?'left':'right';a.title=d<0?'На одну строку исходника меньше':'На одну строку исходника больше';a.setAttribute('aria-label',a.title);
        a.onclick=event=>{event.stopPropagation();input.value=String(Math.max(0,Math.min(4096,(Number(input.value)||0)+d)));};return a;};
      const line=document.createElement('div');line.className='may-rows-line';line.append(arrow(-1),input,arrow(1));box.append(line,button);
      input.onclick=event=>event.stopPropagation();input.onkeydown=event=>{event.stopPropagation();if(event.key==='Enter'){event.preventDefault();apply();}};
      button.onclick=event=>{event.stopPropagation();apply();};toolSync.push(syncOwn);syncOwn();pop.append(section(box,'size')); }
    { const rb = document.createElement('button'); rb.className = 'gz-hx'; rb.textContent = 'Рандом'; rb.dataset.miShort = 'Рандом';
      rb.title = 'Тест: очистить поле и заполнить квадрат N×N случайными битами (N = число строк); остальное поле пусто. Для проверки уменьшения и Поиска по наложению.';
      rb.onclick = ev => { ev.stopPropagation(); window.mayTestRandom?.(+$('rows').value || 128); sync(); }; pop.append(section(rb, 'fields')); }
    // Comparison sources share the ordinary field, editing tools and transport.
    // This replaces the old standalone XOR test action, without a second clock.
    { const api = () => window.mayComparison;
      const state = () => api()?.get?.() || { source: '', mirror: false };
      const rows = [], controls = [];
      const choose = source => { api()?.set?.(source); syncComparison(); rail.refresh(); };
      const pair = (id, title, parts) => {
        const row = gzPair(parts); row.id = id; row.dataset.n = id; row.setAttribute('role', 'group'); row.setAttribute('aria-label', title); row.title = title;
        const halves = [...row.querySelectorAll('.gz-half')];
        halves.forEach((half, i) => {
          half.id = parts[i].id; half.setAttribute('role', 'button'); half.tabIndex = 0; half.setAttribute('aria-label', parts[i].tip);
          half.addEventListener('keydown', event => {
            if (event.key !== 'Enter' && event.key !== ' ') return;
            event.preventDefault(); event.stopPropagation(); half.click();
          });
          controls.push({ half, on: parts[i].on });
        });
        rows.push(row); pop.append(section(row, id === 'mayCompareSources' ? 'fields' : 'overlay')); return row;
      };
      const legacy = document.createElement('button'); legacy.type = 'button'; legacy.className = 'gz-hx';
      legacy.id = 'mayCompareLegacy'; legacy.dataset.n = 'mayCompareLegacy'; legacy.textContent = 'Маятник';
      legacy.title = 'Обычный маятник: вернуться к прежнему построению и общему управлению'; legacy.setAttribute('aria-label', legacy.title);
      legacy.onclick = event => { event.stopPropagation(); choose(''); }; pop.append(section(legacy, 'fields'));
      const own=document.createElement('button');own.type='button';own.className='gz-hx';own.id='maySequenceField';own.dataset.n='maySequenceField';own.textContent='Своя последовательность';
      own.title='Свой маятник: строки текущей библиотеки становятся отдельным исходным рисунком. В разделе «Размер» задаются отдельно высота поля и число строк своего исходника. Остальные строки библиотеки сохраняются. Общий центр; промежутки между битами можно заполнить кнопкой «Инв. сверху». Кадр 0 — исходник с выбранным заполнением, остальное поле пустое; далее обычные шаги маятника.';own.setAttribute('aria-label',own.title);
      own.onclick=event=>{event.stopPropagation();window.maySequenceField?.set(!window.maySequenceField?.get().on);syncComparison();rail.refresh();};pop.append(section(own,'fields'));
      controls.push({half:own,on:()=>!!window.maySequenceField?.get().on,gz:true});
      const ownGrid=document.createElement('button');ownGrid.type='button';ownGrid.className='gz-hx';ownGrid.id='maySequenceOwnGrid';ownGrid.dataset.n='maySequenceOwnGrid';
      ownGrid.dataset.maySearchAliases='Своя решётка|Шаг через два|Исходник с первого хода';
      const gridIcon=document.createElement('i');gridIcon.className='gz-ic';gridIcon.style.backgroundImage=icon(ownGrid,'grid');gridIcon.setAttribute('aria-hidden','true');
      const gridLabel=document.createElement('span');gridLabel.className='gz-nm';gridLabel.textContent='Своя решётка';ownGrid.append(gridIcon,gridLabel);
      ownGrid.gzSync=()=>{const api=window.maySequenceField,state=api?.get(),supported=!!state?.variantsSupported,on=supported&&!!state.ownGrid;ownGrid.disabled=!supported;ownGrid.classList.toggle('gz-on',on);ownGrid.setAttribute('aria-pressed',String(on));
        ownGrid.title=!supported?'Своя решётка недоступна для сравнений и тестовых фигур.':'Своя решётка: '+(on?'включена':'выключена')+'. Обычный и свой Маятник: сдвиги через два столбца. Обычный начинает с центральной вершины, затем −2, +2, −4, +4…; свой — сразу со сдвига −2. Для ПравЛев порядок обратный; пара — ±2, ±4… Переключение возвращает кадр 0. Исходные строки сохраняются.';ownGrid.setAttribute('aria-label',ownGrid.title);};
      ownGrid.onclick=event=>{event.stopPropagation();const api=window.maySequenceField;api?.setOwnGrid(!api.get().ownGrid);ownGrid.gzSync();rail.refresh();};
      toolSync.push(ownGrid.gzSync);addEventListener('may-compare-change',ownGrid.gzSync);ownGrid.gzSync();pop.append(section(ownGrid,'fields'));
      const invAbove=document.createElement('button');invAbove.type='button';invAbove.className='gz-hx';invAbove.id='maySequenceInverseAbove';invAbove.dataset.n='maySequenceInverseAbove';
      invAbove.dataset.maySearchAliases='Инверсия сверху|Заполнить пустоты|Исходник без промежутков';
      const invIcon=document.createElement('i');invIcon.className='gz-ic';invIcon.style.backgroundImage=icon(invAbove,'down');invIcon.setAttribute('aria-hidden','true');
      const invLabel=document.createElement('span');invLabel.className='gz-nm';invLabel.textContent='Инв. сверху';invAbove.append(invIcon,invLabel);
      invAbove.gzSync=()=>{const api=window.maySequenceField,state=api?.get(),supported=!!state?.variantsSupported,on=supported&&!!state.inverseAbove;invAbove.disabled=!supported;invAbove.classList.toggle('gz-on',on);invAbove.setAttribute('aria-pressed',String(on));
        invAbove.title=!supported?'Инверсия сверху недоступна для сравнений и тестовых фигур.':'Инверсия сверху: '+(on?'включена':'выключена')+'. '+(state.on?'В кадре 0 заполняет внутренние промежутки выбранных исходных строк.':'После расчёта каждой строки обычного Маятника заполняет внутренние промежутки конуса.')+' Пустая клетка получает инверсию бита прямо сверху: 0→1, 1→0. Если сверху пусто, заполнения нет. Уже записанные биты сохраняются; на полностью заполненном фоне пустот нет. Переключение возвращает кадр 0; работает с шагом 1 и 2.';invAbove.setAttribute('aria-label',invAbove.title);};
      invAbove.onclick=event=>{event.stopPropagation();const api=window.maySequenceField;api?.setInverseAbove(!api.get().inverseAbove);invAbove.gzSync();rail.refresh();};
      toolSync.push(invAbove.gzSync);addEventListener('may-compare-change',invAbove.gzSync);invAbove.gzSync();pop.append(section(invAbove,'fields'));
      {
        const button=document.createElement('button');
        button.type='button';button.className='gz-hx';button.dataset.n='mayFrameZeroFill';
        button.dataset.listTitle='Пустоты 0';
        button.dataset.maySearchAliases='Инверсия кадра 0|Сверху|Слева|Справа|Снизу';
        const label=document.createElement('span');label.className='gz-nm';label.textContent='Пустоты 0';
        const glyph=document.createElement('i');glyph.className='gz-ic';glyph.style.backgroundImage=icon(button,'grid');glyph.setAttribute('aria-hidden','true');
        button.append(glyph,label);
        const choices=[['off','Выкл'],['above','Сверху'],['left','Слева'],['right','Справа'],['below','Снизу']];
        const state=()=>window.maySequenceField.frameZeroFill();
        button.gzSync=()=>{
          const {value,available}=state();
          button.disabled=!available;
          button.classList.toggle('gz-on',available&&value!=='off');
          button.title=available
            ? 'Пустоты кадра 0. '+choices.find(([id])=>id===value)[1]+'. Берётся инверсия соседнего бита исходного кадра, 0 → 1 и 1 → 0.'
            : 'Пустоты кадра 0 доступны для своего исходника, парного Маятника и Хода XOR с начальным конусом.';
          button.setAttribute('aria-label',button.title);
        };
        ZerkGrozd.listHover(button,{
          options:()=>state().available?choices.map(([id,name])=>({
            key:id,name,on:state().value===id,pick:()=>window.maySequenceField.setFrameZeroFill(id)
          })):[],
          color:()=>getComputedStyle(button).getPropertyValue('--c').trim()||'#93d971',
          after:()=>{button.gzSync();rail.refresh();}
        });
        button.addEventListener('pointerenter',event=>{if(button.disabled)event.stopImmediatePropagation();},true);
        toolSync.push(button.gzSync);
        addEventListener('may-compare-change',button.gzSync);
        button.gzSync();
        pop.append(section(button,'fields'));
      }
      { const button=document.createElement('button');button.type='button';button.id='mayApexWalk';button.dataset.n='mayApexWalk';button.className='gz-hx';
        const name=document.createElement('span');name.className='gz-nm';name.textContent='Ход XOR';button.append(name);
        button.dataset.maySearchAliases='Проход вершин|Расширяющийся маятник|XOR вершин';
        button.gzSync=()=>{const state=window.maySequenceField?.get(),on=!!state?.apexWalk;button.disabled=!state?.apexWalkSupported;button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));button.title='Ход XOR: расширяющийся проход; начало выбирается кнопками «С 0», «С −1», «Перескок 0». Размах растёт при развороте. Вершина переключается по XOR с 1, ниже старое ⊕ левый ⊕ правый от обновлённой вершины. Щелчок перестраивает поле. Для обычного Маятника без своего источника и Перескока.';button.setAttribute('aria-label',button.title);};
        button.onclick=e=>{e.stopPropagation();const api=window.maySequenceField;api?.setApexWalk(!api.get().apexWalk);button.gzSync();rail.refresh();};
        toolSync.push(button.gzSync);addEventListener('may-compare-change',button.gzSync);button.gzSync();pop.append(section(button,'fields'));
      }
      for(const [value,label,tip] of [['seed','С 0','Исходный конус в 0, вершина 1; затем −1, 0, +1… Второй ход в 0 гасит исходную вершину.'],['empty','С −1','Пустое поле; затем −1, 0, +1… Первый ход в 0 зажигает вершину.'],['skip','Перескок 0','Пустое поле, позиция 0 пропускается: −1, +1, −1, −2, −1, +1, +2… В 0 вершина не ставится.']]){
        const button=document.createElement('button');button.type='button';button.id='mayApexStart-'+value;button.dataset.n=button.id;button.className='gz-hx';const labelNode=document.createElement('span');labelNode.className='gz-nm';labelNode.textContent=label;button.append(labelNode);button.title=tip;button.setAttribute('aria-label',tip);
        button.gzSync=()=>{const state=window.maySequenceField?.get(),on=!!state?.apexWalk&&state.apexStart===value;button.disabled=!state?.apexWalkSupported;button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));};
        button.onclick=e=>{e.stopPropagation();window.maySequenceField?.setApexWalk(true,value);rail.refresh();};toolSync.push(button.gzSync);addEventListener('may-compare-change',button.gzSync);button.gzSync();pop.append(section(button,'fields'));
      }
      for(const [value,label,tip]of [['one','Одна сторона','Один расширяющийся проход.'],['both','Две сразу','Зеркальные вершины за один ход; общие нижние клетки пересчитываются один раз.'],['alternate','Две по очереди','Ходы попеременно: вершина первого прохода, затем зеркального.']]){
        const button=document.createElement('button');button.type='button';button.id='mayApexSides-'+value;button.dataset.n=button.id;button.className='gz-hx';const name=document.createElement('span');name.className='gz-nm';name.textContent=label;button.append(name);button.title=tip;button.setAttribute('aria-label',tip);
        button.gzSync=()=>{const state=window.maySequenceField?.get();button.disabled=!state?.apexWalkSupported;const on=!!state?.apexWalk&&state.apexSides===value;button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));};button.onclick=e=>{e.stopPropagation();const api=window.maySequenceField,state=api?.get();api?.setApexWalk(true,state.apexStart,value);rail.refresh();};toolSync.push(button.gzSync);addEventListener('may-compare-change',button.gzSync);button.gzSync();pop.append(section(button,'fields'));
      }
      for(const [value,label,tip]of [[false,'0 ×1','Две сразу: совпавшая в 0 вершина переключается один раз.'],[true,'0 ×2','Две сразу: совпавшая в 0 вершина получает два XOR с 1; её прежний бит сохраняется. Общий конус пересчитывается одним проходом.']]){
        const button=document.createElement('button');button.type='button';button.id='mayApexZero-'+Number(value);button.dataset.n=button.id;button.className='gz-hx';const name=document.createElement('span');name.className='gz-nm';name.textContent=label;button.append(name);button.title=tip;button.setAttribute('aria-label',tip);
        button.gzSync=()=>{const state=window.maySequenceField?.get();button.disabled=!state?.apexWalkSupported;const on=!!state?.apexWalk&&state.apexSides==='both'&&state.apexZeroTwice===value;button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));};button.onclick=e=>{e.stopPropagation();const api=window.maySequenceField,state=api?.get();api?.setApexWalk(true,state.apexStart,'both',value);rail.refresh();};toolSync.push(button.gzSync);addEventListener('may-compare-change',button.gzSync);button.gzSync();pop.append(section(button,'fields'));
      }
      pair('mayCompareSources', 'Построение: конусы 5.7 или всё поле 5.8', [
        { id: 'mayCompareCones', label: 'Конусы', tip: 'Конусы 5.7: XOR применяется внутри каждого нового конуса; конечное поле N × (2N−1)', on: () => state().source === 'cone', click: () => choose('cone') },
        { id: 'mayCompareField', label: 'Поле', tip: 'Всё поле 5.8: XOR применяется ко всему существующему полю N × (2N−1), без замыкания краёв', on: () => state().source === 'field', click: () => choose('field') }
      ]);
      const bothButton = document.createElement('button'); bothButton.type = 'button'; bothButton.className = 'gz-hx';
      bothButton.id = 'mayCompareBoth'; bothButton.dataset.n = 'mayCompareBoth'; bothButton.textContent = 'Обе стороны';
      bothButton.title = 'Обе стороны 5.9: та же вершина и её зеркало одним проходом, пересчёт раз в пару; поле N × (2N−1)';
      bothButton.setAttribute('aria-label', bothButton.title);
      bothButton.onclick = event => { event.stopPropagation(); choose('pair'); };
      pop.append(section(bothButton, 'fields'));
      controls.push({ half: bothButton, on: () => state().source === 'pair', gz: true });
      let overlayAnd = false;
      const opButton = document.createElement('button'); opButton.type = 'button'; opButton.className = 'gz-hx';
      opButton.id = 'mayCompareOp'; opButton.dataset.n = 'mayCompareOp'; opButton.textContent = 'XOR';
      opButton.title = 'Наложение трёх полей: XOR или AND. Щелчок переключает';
      opButton.setAttribute('aria-label', opButton.title);
      opButton.onclick = event => {
        event.stopPropagation(); overlayAnd = !overlayAnd; opButton.textContent = overlayAnd ? 'AND' : 'XOR';
        const match = /^(?:p|a)(12|23|31|123)$/.exec(state().source || '');
        if (match) choose((overlayAnd ? 'a' : 'p') + match[1]);
      };
      pop.append(section(opButton, 'overlay'));
      for (const [id, label, src, tip] of [
        ['mayCompareP12', 'Конусы+Обе', 'p12', 'Наложение 1–2: конусы 5.7 и обе стороны 5.9'],
        ['mayCompareP23', 'Обе+Поле', 'p23', 'Наложение 2–3: обе стороны 5.9 и всё поле 5.8'],
        ['mayCompareP31', 'Поле+Конусы', 'p31', 'Наложение 3–1: всё поле 5.8 и конусы 5.7'],
        ['mayCompareP123', 'Все три', 'p123', 'Наложение всех трёх полей: конусы 5.7, обе стороны 5.9, всё поле 5.8']
      ]) {
        const button = document.createElement('button'); button.type = 'button'; button.className = 'gz-hx';
        button.id = id; button.dataset.n = id; button.textContent = label; button.title = tip; button.setAttribute('aria-label', tip);
        const suffix = src.slice(1); button.onclick = event => { event.stopPropagation(); choose((overlayAnd ? 'a' : 'p') + suffix); };
        pop.append(section(button, 'overlay'));
        controls.push({ half: button, on: () => state().source === (overlayAnd ? 'a' : 'p') + suffix, gz: true });
      }
      
      pair('mayCompareMirror', 'Направление правого источника 5.8', [
        { id: 'mayCompareDirect', label: 'Прямо', tip: 'Правый источник 5.8 прямо, без горизонтального отражения', on: () => !state().mirror, click: () => { api()?.mirror?.(false); syncComparison(); rail.refresh(); } },
        { id: 'mayCompareReflected', label: 'Зеркл.', tip: 'Правый источник 5.8 зеркально по горизонтали', on: () => !!state().mirror, click: () => { api()?.mirror?.(true); syncComparison(); rail.refresh(); } }
      ]);
      function syncComparison() {
        for (const row of rows) row.gzSync();
        for (const {half,on,gz} of controls) {
          half.setAttribute('aria-pressed', String(!!on()));
          if (gz) half.classList.toggle('gz-on', !!on());
        }
        const selected = !state().source&&!state().sequence&&!state().animatrix; legacy.classList.toggle('gz-on', selected); legacy.setAttribute('aria-pressed', String(selected));
      }
      addEventListener('may-compare-change', syncComparison);
      b.addEventListener('click', syncComparison); syncComparison();
    }
    { const cb = document.createElement('button'); cb.className = 'gz-hx'; cb.textContent = 'Ковёр'; cb.dataset.miShort = 'Ковёр';
      cb.title = 'Тест: ковёр Серпинского — квадрат 3^k (центр каждого блока 3×3 выколот рекурсивно). Размер — ближайшая степень тройки, не больше числа строк.';
      cb.onclick = ev => { ev.stopPropagation(); window.mayTestCarpet?.(+$('rows').value || 243); sync(); }; pop.append(section(cb, 'fields')); }
    { const ab = document.createElement('button'); ab.className = 'gz-hx'; ab.textContent = 'Сборка'; ab.dataset.miShort = 'Сборка';
      ab.setAttribute('aria-pressed', 'false');
      ab.title = 'Включить сборку последнего теста: кадр 0 и дальше без остановки, пока не нажать паузу или «Сборку» ещё раз. Рядом с начальной 1 добавляется следующая, строки 1…n−1 пересчитываются по очереди. «Скорость» — темп, «Кадр, с» — пауза. Если теста ещё не было — сначала строит XOR.';
      const testTitle = ab.title, comparisonOn = () => !!(window.mayComparison?.get?.().source||window.maySequenceField?.get?.().on);
      const syncAb = on => { if (comparisonOn()) on = $('bPlay')?.getAttribute('aria-pressed') === 'true';
        ab.classList.toggle('on', !!on); ab.setAttribute('aria-pressed', String(!!on));
        ab.title = comparisonOn() ? 'Пуск или пауза выбранного построения: продолжить с текущего кадра обычным управлением маятника' : testTitle; };
      addEventListener('may-test-on', ev => syncAb(ev.detail));
      addEventListener('may-compare-change', () => syncAb(window.mayTestOn));
      if ($('bPlay')) new MutationObserver(() => syncAb(window.mayTestOn)).observe($('bPlay'), { attributes: true, attributeFilter: ['aria-pressed'] });
      syncAb(window.mayTestOn);
      ab.onclick = ev => { ev.stopPropagation();
        if (comparisonOn()) { $('bPlay')?.click(); syncAb(); sync(); return; }
        if (window.mayTestOn) window.mayTestStop?.();
        else { if (window.mayTestPrepare?.() == null) { window.mayTestXor?.(+$('rows').value || 128); window.mayTestPrepare?.(); } window.mayTestBuild?.(); }
        sync(); }; pop.append(section(ab, 'run')); }
    { const mkMode = label => { const b = document.createElement('button'); b.className = 'gz-hx'; b.dataset.n = 'testBuildMode';
        b.textContent = label; b.dataset.miShort = label;
        b.onclick = ev => { ev.stopPropagation(); window.mayTestBuildMode?.toggle?.();
          window.mayTestPrepare?.(); syncMode(); sync(); };
        return b; };
      const mbRows = mkMode('Сборка строк'), mbFrames = mkMode('Сборка кадров');
      const syncMode = () => { const fr = window.mayTestBuildMode?.get?.() === 'frames', comparison = !!(window.mayComparison?.get?.().source||window.maySequenceField?.get?.().on);
        // Comparisons use the existing «По стрк.» / common frame transport.
        // These two legacy test-only modes do not control those transports.
        mbRows.hidden = comparison || fr; mbFrames.hidden = comparison || !fr;
        mbRows.classList.toggle('on', !fr); mbFrames.classList.toggle('on', fr);
        mbRows.setAttribute('aria-pressed', String(!fr)); mbFrames.setAttribute('aria-pressed', String(fr));
        mbRows.setAttribute('aria-label', 'Сборка: строки'); mbFrames.setAttribute('aria-label', 'Сборка: кадры');
        mbRows.title = 'Режим сборки: строки — сверху вниз, каждый бит из двух диагональных сверху (над текущей пустота).';
        mbFrames.title = 'Режим сборки: кадры — каждый кадр добавляет единицу и перестраивает весь квадрат.'; };
      addEventListener('may-compare-change', syncMode);
      syncMode(); pop.append(section(mbRows, 'run'), section(mbFrames, 'run')); }
    { const sb = document.createElement('button'); sb.className = 'gz-hx'; sb.dataset.n = 'testStats'; sb.textContent = 'Счёт'; sb.dataset.miShort = 'Счёт';
      const syncStats = () => { const on = window.mayTestStats?.get?.() !== false;
        sb.classList.toggle('on', on); sb.classList.toggle('off', !on); sb.setAttribute('aria-pressed', String(on));
        sb.title = on ? 'Счёт 0/1/пусто и баланс по квадрату и периметру показан · щелчок — скрыть' : 'Счёт скрыт · щелчок — показать'; };
      sb.onclick = ev => { ev.stopPropagation(); window.mayTestStats?.toggle?.(); syncStats(); sync(); };
      syncStats(); pop.append(section(sb, 'run')); }
    { const fb = document.createElement('button'); fb.className = 'gz-hx'; fb.textContent = 'Запомнить'; fb.dataset.miShort = 'Запомнить'; fb.dataset.n = 'testFrameSave';
      fb.title = 'Сохранить текущий тестовый кадр (до 2 млн клеток) и потом начать с него кнопкой «С кадра».';
      fb.onclick = ev => { ev.stopPropagation(); const ok = window.mayTestFrameSave?.(); fb.title = ok ? 'Кадр сохранён' : 'Не удалось сохранить кадр'; setTimeout(() => { fb.title = 'Сохранить текущий тестовый кадр (до 2 млн клеток) и потом начать с него кнопкой «С кадра».'; }, 1200); sync(); };
      pop.append(section(fb, 'run')); }
    { const lb = document.createElement('button'); lb.className = 'gz-hx'; lb.textContent = 'С кадра'; lb.dataset.miShort = 'С кадра'; lb.dataset.n = 'testFrameLoad';
      lb.title = 'Начать с сохранённого тестового кадра: восстановить поле и кадр, дальше ▶ продолжит сборку.';
      lb.onclick = ev => { ev.stopPropagation(); const ok = window.mayTestFrameLoad?.(); lb.title = ok ? 'Кадр восстановлен' : 'Сохранённого кадра нет'; setTimeout(() => { lb.title = 'Начать с сохранённого тестового кадра: восстановить поле и кадр, дальше ▶ продолжит сборку.'; }, 1200); sync(); };
      pop.append(section(lb, 'run')); }
    const sync = () => { const n = cur(); b.querySelector('b').textContent = n;   // v0.374: число строк — всегда, и выставленное ползунком «Строк»
      if (customInput) { customInput.value = n; syncRowsThumb(); }
      for (const r of sizeRows) r.gzSync();   // v0.380
      };   // v0.379: «или-или — обводка одной кнопки, а не двух сразу»: каймой — только выбранная половина (CSS .may-hp-h.on), не вся кнопка   // v0.374: только кнопки размеров (не «N/3 | 4N»)
    $('rows').addEventListener('change', sync); $('rows').addEventListener('input', sync); for (const e of pres) e.addEventListener('click', () => setTimeout(sync));
    // v0.355: «эти сюда сверху» — «Строк», «Вершин», «Показ» из рейки «Поле» — наверху списка «Хорр»
    // v0.372: «ползунок с вершинами удали» — вершин ставит выбор «N/3 | 4N» (или N)
    bbCells['Вершин']?.remove();
    bbCells['Строк']?.remove();
    // v0.372: «убери До N/3 — там дубль; 2 кнопки в одну N/3 и 4N, какая выбрана — по той и строй»: «До N/3», «N/3», «4N» из сот убраны,
    // вместо них — одна кнопка из двух половин; выбранная горит, щелчок по горящей — снова N вершин; выбор — для кнопок размеров и «Построить»
    const nm = c => c.querySelector('.gz-nm')?.textContent.trim(); for (const c of (bbCells.btns || [])) if (['N/3', '4N', 'До N/3'].includes(nm(c))) c.remove();
    bbCells.btns = (bbCells.btns || []).filter(c => c.isConnected);
    { const V = () => window.mayVMode, pickV = v => { V()?.pick(v); vsync(); rail.refresh(); placeTools(); };
      const modeParts=[{ label: 'N/3', data: { v: 'n3' }, on: () => (V()?.get() || '') === 'n3', click: () => pickV('n3') }, { label: '4N', data: { v: '4n' }, on: () => (V()?.get() || '') === '4n', click: () => pickV('4n') }];
      const vm=gzPair(modeParts),meetingMode=gzPair(modeParts,true);
      vm.classList.add('may-hp-vm');meetingMode.classList.add('may-hp-vm');
      const continuation=document.createElement('button');
      continuation.type='button';continuation.className='gz-hx';continuation.dataset.n='meetingContinuationHorizon';
      continuation.title='Продолжение битов от точки встречи';
      continuation.setAttribute('aria-label',continuation.title);
      const glyph=document.createElement('i');glyph.className='gz-ic';glyph.style.backgroundImage=icon(continuation,'steps');glyph.setAttribute('aria-hidden','true');
      const label=document.createElement('span');label.className='gz-nm';label.textContent='Продолжение';continuation.append(glyph,label);
      continuation.onclick=()=>{const control=window.mayMeetingContinuation;control?.set(!control.get());placeTools();};
      const syncContinuation=()=>{
        const on=!!window.mayMeetingContinuation?.get();
        continuation.classList.toggle('gz-on',on);continuation.setAttribute('aria-pressed',String(on));
      };
      meetingModes.append(meetingMode,continuation);syncContinuation();
      function vsync() { vm.gzSync();meetingMode.gzSync();for (const h of [vm,meetingMode].flatMap(row=>[...row.querySelectorAll('.gz-half')])) {
        h.title = (h.dataset.v === 'n3' ? 'Вершин = N/3 с запасом — до гибели последней дыры' : window.mayComparison?.get().source ? 'Конечное поле: до последней вершины внутри рамки 2N−1' : 'Вершин = 4N — дальше новые конусы не достают до треугольника якоря') + ' · кнопки размеров строят так · щелчок — выбрать и построить, по горящей — снова N вершин'; } };
      let meetingState='';
      window.mayMeetingHorizon={
        hide(){
          for(const {panel,toggle} of [meetingLeft,meetingRight])panel.hidden=toggle.hidden=true;
          redrawMeeting=null;
        },
        place({left,top,width,height,x,y,fieldLeft,fieldRight,redraw}){
          const gutter=8,gap=12,buttonWidth=120,half=12,minHalf=gutter+buttonWidth+gap+half;
          if(width<2*minHalf||y<half||y+half>height||document.body.matches('.may-zen,.may-embed,.may-rombo-active'))return null;
          const center=Math.max(minHalf,Math.min(width-minHalf,x));
          const sizesX=Math.max(gutter,Math.min(fieldLeft-gap-buttonWidth,center-gap-buttonWidth-half));
          const modesX=Math.min(width-gutter-buttonWidth,Math.max(fieldRight+gap,center+gap+half));
          const start=sizesX+buttonWidth+gap,end=modesX-gap;
          redrawMeeting=redraw;
          continuation.hidden=!window.mayMeetingContinuation;
          syncContinuation();
          const position=({panel,toggle},panelX,dotX,rows)=>{
            const panelHeight=Math.min(rows*26-2,height-2*gutter);
            const panelTop=Math.max(gutter,Math.min(y-half,height-gutter-panelHeight));
            toggle.style.left=left+dotX+'px';toggle.style.top=top+y+'px';toggle.hidden=false;
            panel.style.left=left+panelX+'px';panel.style.top=top+panelTop+'px';
            panel.style.maxHeight=panelHeight+'px';panel.hidden=toggle.getAttribute('aria-expanded')!=='true';
            return panel.hidden
              ? {left:dotX-5,right:dotX+5,top:y-5,bottom:y+5}
              : {left:panelX,right:Math.max(panelX+buttonWidth,dotX+5),top:Math.min(panelTop,y-5),bottom:Math.max(panelTop+panelHeight,y+5)};
          };
          const sizePanel=position(meetingLeft,sizesX,start,meetingSizes.children.length);
          position(meetingRight,modesX,end,continuation.hidden?1:2);
          const state=cur()+':'+(V()?.get()||'');
          if(state!==meetingState){meetingState=state;sizeRows.forEach(row=>row.gzSync());vsync();}
          return {start,end,sizePanel};
        }
      };
      queueMicrotask(() => toolSync.push(vsync)); vsync(); pop.prepend(section(vm, 'size')); }   // v0.819: «N/3 | 4N» — в раздел «Размер», самым верхом (автор: «перемести в Размер в верх самый»)   // v0.375: toolSync объявлен ниже — при загрузке TDZ ронял всё меню (v0.372–v0.374)
    // v0.391: «по 2 в одну кнопку шириной по стандарту»: «Построить | Построчно» — одна пара (как «N/3 | 4N»); ячейки сот из рейки убраны
    { const bt = bbCells.btns || [], sot = bt[0]?.parentElement; for (const c of bt) c.remove(); if (sot && !sot.querySelector('.gz-hx')) sot.style.height = '0';
      const bB = $('bBuild'), bR = $('bRowRun');
      const rowRunTitle = 'Прогон строк: рассчитать конечный кадр и раскрывать готовое поле сверху вниз; повторное нажатие — остановить и вернуть прежний показ строк.';
      const bp = gzPair([{ label: 'Постро.', tip: bB?.title || 'Построить', on: () => false, click: () => { bB?.click(); rail.refresh(); } },
        { label: 'Прогон', tip: rowRunTitle, on: () => bR?.getAttribute('aria-pressed') === 'true', click: () => { bR?.click(); bp.gzSync(); rail.refresh(); } }]);
      bp.dataset.maySearchPrimary = ''; bp.dataset.maySearchAliases = 'Прогон строк|Построчно|По строкам';
      for (const half of bp.querySelectorAll('.gz-half')) { half.setAttribute('role', 'button'); half.tabIndex = 0; half.dataset.maySearchSkip = ''; half.setAttribute('aria-label', half.title); half.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); ev.stopPropagation(); half.click(); } }); } bp.title = 'Построить поле или включить прогон строк';
      bp.gzSync(); if (bR) new MutationObserver(() => bp.gzSync()).observe(bR, { attributes: true, attributeFilter: ['aria-pressed'] }); bp.querySelectorAll('.gz-half')[1]?.setAttribute('aria-label', rowRunTitle); pop.prepend(section(bp, 'build')); }
    // v0.397: «оставь две кнопки — ЛевПрав, ПравЛев — и в нижнее меню, в группу Хорр»: ход одной парой; выбор — и сразу построить
    { const M = $('mode'), go = m => { if (!M) return; M.value = m; M.dispatchEvent(new Event('change', { bubbles: true })); $('bBuild')?.click(); mp.gzSync(); rail.refresh(); };
      const mp = gzPair([{ label: 'ЛевПрав', tip: 'Ход лево-право: якорь, −1, +1, −2, +2… · щелчок — выбрать и построить', on: () => M?.value !== 'pendR', click: () => go('pend') },
        { label: 'ПравЛев', tip: 'Ход право-лево: якорь, +1, −1, +2, −2… · щелчок — выбрать и построить', on: () => M?.value === 'pendR', click: () => go('pendR') }]);
      mp.gzSync(); b.addEventListener('click', () => mp.gzSync()); pop.prepend(section(mp, 'build')); }
    // v0.661: отдельный ручной шаг настоящего расчёта, рядом с прогоном готового поля.
    { const row = document.createElement('button'); row.type = 'button'; row.id = 'mayRowBuild'; row.dataset.n = 'mayRowBuild'; row.className = 'gz-hx';
      row.dataset.maySearchAliases = 'Строка +1|Построчный шаг|Пересчёт строки';
      const glyph = document.createElement('i'); glyph.className = 'gz-ic'; glyph.style.backgroundImage = icon(row, 'steps'); glyph.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span'); label.className = 'gz-nm'; row.append(glyph, label);
      row.gzSync = () => { const state = window.mayRowBuild?.status(); row.disabled = !state || !!state.reason;
        label.textContent = state?.active ? `Стр. ${state.row}/${state.height}` : 'Строка +1';
        row.classList.toggle('gz-on', !!state?.active); row.setAttribute('aria-pressed', String(!!state?.active));
        row.title = state?.reason || 'Пересчитать одну строку следующего хода сверху вниз. После последней строки — следующий ход; после конца построения — снова с кадра 0. Переход к обычному транспорту отменяет незавершённый ход. Промежуточный ход не сохраняется.';
        if (state?.progress) row.title += ' · ' + state.progress;
        row.setAttribute('aria-label', 'Пересчитать следующую строку' + (state?.progress ? ' · ' + state.progress : '')); };
      row.onclick = event => { event.stopPropagation(); window.mayRowBuild?.step(); row.gzSync(); rail.refresh(); };
      toolSync.push(row.gzSync); row.gzSync();
      // v0.735: шаг строки и обратный шаг — в группу «Масштаб»
      const back = document.createElement('button'); back.type = 'button'; back.id = 'mayRowBuildBack'; back.dataset.n = 'mayRowBuildBack'; back.className = 'gz-hx';
      back.dataset.maySearchAliases = 'Строка -1|Обратный шаг строки|Назад по строкам';
      const backGlyph = document.createElement('i'); backGlyph.className = 'gz-ic'; backGlyph.style.backgroundImage = icon(back, 'steps'); backGlyph.setAttribute('aria-hidden', 'true');
      const backLabel = document.createElement('span'); backLabel.className = 'gz-nm'; backLabel.textContent = 'Строка −1'; back.append(backGlyph, backLabel);
      back.gzSync = () => { const state = window.mayRowBuild?.status(); back.disabled = !state?.active; back.classList.remove('gz-on'); back.setAttribute('aria-pressed', 'false');
        back.title = state?.active ? 'Вернуть поле на строку назад. На первой строке ход отменяется и кадр возвращается прежним.' : 'Строка −1: сначала начните шаг «Строка +1».';
        back.setAttribute('aria-label', back.title); };
      back.onclick = event => { event.stopPropagation(); window.mayRowBuild?.back(); row.gzSync(); back.gzSync(); rail.refresh(); };
      toolSync.push(back.gzSync); back.gzSync();
      const zoomBody = rail.el.querySelector('.gz-group[data-id="zoom"] > .gz-soty');
      if (zoomBody) { zoomBody.append(row, back); rail.refresh(); } else pop.append(section(row, 'build'), section(back, 'build')); }
    { const button=document.createElement('button');button.type='button';button.id='mayRowStepOutline';button.dataset.n='mayRowStepOutline';button.className='gz-hx';
      button.dataset.maySearchAliases='Рамка шага|Рамка новых битов|Выделение строки|Контуры отражения';
      const glyph=document.createElement('i');glyph.className='gz-ic';glyph.style.backgroundImage=icon(button,'outline');glyph.setAttribute('aria-hidden','true');
      const label=document.createElement('span');label.className='gz-nm';label.textContent='Рамка шага';button.append(glyph,label);
      button.gzSync=()=>{const api=window.mayRowStepOutline,on=!!api?.get();button.disabled=!api;button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));
        button.title='Рамка шага: '+(on?'включена — нажать, чтобы скрыть':'выключена — нажать, чтобы показать')+'. В отражениях Аниматрицы жёлтый контур отмечает источник следующего шага, голубой — цель. В «Строка +1» рамка отмечает рассчитанные биты. Настройка сохраняется.';button.setAttribute('aria-label',button.title);};
      button.onclick=event=>{event.stopPropagation();const api=window.mayRowStepOutline;api?.set(!api.get());button.gzSync();rail.refresh();};
      toolSync.push(button.gzSync);addEventListener('may-row-step-outline-change',button.gzSync);button.gzSync();pop.append(section(button,'build')); }
    // v0.634: opt-in continuation belongs to construction, with a stable control key.
    { const more = document.createElement('button'); more.type = 'button'; more.id = 'mayConeContinue'; more.dataset.n = 'mayConeContinue'; more.className = 'gz-hx';
      more.dataset.maySearchAliases = 'Продолжение Конусов|Снять предел|Без предела|Дальше последнего кадра';
      const glyph = document.createElement('i'); glyph.className = 'gz-ic'; glyph.style.backgroundImage = icon(more, 'steps'); glyph.setAttribute('aria-hidden', 'true');
      const label = document.createElement('span'); label.className = 'gz-nm'; label.textContent = 'Продолжать'; more.append(glyph, label);
      more.gzSync = () => { const api = window.mayConeContinue, state = api?.status?.(), supported = !!state?.supported, on = supported && !!api?.get?.();
        more.disabled = !supported; more.classList.toggle('gz-on', on); more.setAttribute('aria-pressed', String(on));
        more.title = supported ? 'Продолжать Конусы: снять предел 2N−1. Плеер и перетаскивание точки строят новые кадры за прежней границей. Выключение сохраняет уже открытые кадры.' : 'Продолжать Конусы: сначала выберите «Конусы» в подгруппе «Поля».';
        if (state?.error) more.title += ' ' + state.error; more.setAttribute('aria-label', 'Продолжать Конусы'); };
      more.onclick = event => { event.stopPropagation(); const api = window.mayConeContinue; api?.set?.(!api.get()); more.gzSync(); rail.refresh(); };
      for (const event of ['may-compare-change', 'may-cone-continue-change']) addEventListener(event, more.gzSync);
      b.addEventListener('click', more.gzSync); more.gzSync(); pop.append(section(more, 'build')); }
    wrapH.append(pop);sync(); }
  // v0.790: ромбы x/t раскрывают вниз полный список; повторный щелчок — следующий вариант.
  {
    const sp=$('speed'),ft=$('frameT');let popup=null,active=null;
    const values=input=>{const min=Number(input.min),max=Number(input.max),step=Number(input.step)||1;const all=Array.from({length:Math.floor((max-min)/step)+1},(_,i)=>min+i*step);return all.filter(value=>input===sp?value>=1&&value<=64:value%2===0);};
    const defaultValue=input=>input===sp?1:0;
    const label=(input,value)=>input===sp?'×'+value:value===0?'0 с · без паузы':({1:'1/20 с',2:'1/10 с',4:'1/5 с',10:'1/2 с',20:'1 с'}[value]||String(+(value*.05).toFixed(2)).replace('.',',')+' с');
    const make=(letter,input,name)=>{
      const svg=(node,width,path,cls)=>{const s=document.createElementNS('http://www.w3.org/2000/svg','svg'),p=document.createElementNS(s.namespaceURI,'path');s.classList.add(cls);s.setAttribute('viewBox','0 0 '+width+' 24');s.setAttribute('aria-hidden','true');p.setAttribute('d',path);s.append(p);node.append(s);};
      const box=document.createElement('div');box.className='may-bb-half may-transport-diamond';box.dataset.k=input===sp?'sp':'ft';box.dataset.noMini='';box.setAttribute('role','group');box.setAttribute('aria-label',name);
      const surface=document.createElement('div');surface.className='may-transport-surface';const button=document.createElement('button');button.type='button';button.className='may-transport-center';const glyph=document.createElement('span');glyph.className='may-transport-value';glyph.textContent=letter;button.append(glyph);button.setAttribute('aria-haspopup','menu');button.setAttribute('aria-expanded','false');
      svg(button,24,'M12 0L24 12 12 24 0 12Z','may-transport-outline');
      button.onclick=event=>{event.stopPropagation();if(event.detail>1)return;if(active?.button===button){const all=values(input),current=Number(input.value),next=all.find(value=>value>current)??all[0];setValue(input,next);}else open(button,input,name);};button.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();button.click();return;}if(event.key==='ArrowDown'){event.preventDefault();if(active?.button!==button)open(button,input,name);(popup?.querySelector('[aria-checked="true"]')||popup?.querySelector('[data-value]'))?.focus();}});
      button.ondblclick=event=>{
        event.preventDefault();event.stopPropagation();
        close();
        if(input===sp&&sp.disabled)$('bTurbo')?.click();
        setValue(input,defaultValue(input));
      };
      const arrow=direction=>{const b=document.createElement('button');b.type='button';b.className='may-transport-nudge';b.dataset.direction=String(direction);svg(b,24,direction<0?'M13 8L9 12 13 16':'M11 8L15 12 11 16','may-transport-chevron');svg(b,24,'M12 0L24 12 12 24 0 12Z','may-transport-outline');b.setAttribute('aria-label',(direction<0?'Уменьшить: ':'Увеличить: ')+name);b.onclick=event=>{event.stopPropagation();const value=Math.max(Number(input.min),Math.min(Number(input.max),Number(input.value)+direction*(Number(input.step)||1)));setValue(input,value);};return b;};
      surface.append(arrow(-1),button,arrow(1));box.append(surface);return box;
    };
    const bs=make('x',sp,'Вершин за кадр'),bf=make('t',ft,'Длительность кадра');
    function close(focus=false){const owner=active?.button;popup?.remove();popup=null;active=null;owner?.setAttribute('aria-expanded','false');if(focus)owner?.focus();}
    const optionShape=input=>input===sp?{width:270,height:216,columns:9}:{width:150,height:120,columns:5};
    function place(){
      if(!popup||!active)return;
      const r=active.button.getBoundingClientRect(),shape=optionShape(active.input),view=menuVisualViewport();
      const width=Math.max(24,Math.min(shape.width,view.width-8));
      const left=Math.max(view.left+4,Math.min(r.left+r.width/2-width/2,view.left+view.width-width-4));
      // Stay directly below the owner; a short viewport scrolls the list instead
      // of moving its top over the player. Only the final 24px must stay on-screen.
      const top=Math.max(view.top+4,Math.min(r.bottom+2,view.top+view.height-28));
      popup.style.setProperty('--transport-popup-width',width+'px');
      popup.style.left=left+'px';popup.style.top=top+'px';
      popup.style.maxHeight=Math.max(24,view.top+view.height-top-4)+'px';
    }
    function selected(){if(!popup||!active)return;const value=Number(active.input.value);if(popup.dataset.selectedValue===String(value))return;popup.dataset.selectedValue=String(value);for(const option of popup.querySelectorAll('[data-value]')){const on=Number(option.dataset.value)===value;option.setAttribute('aria-checked',String(on));option.classList.toggle('gz-on',on);option.tabIndex=on?0:-1;}}
    function setValue(input,value){input.value=String(value);fire(input);sync();rail.refresh();selected();popup?.querySelector('[aria-checked="true"]')?.scrollIntoView({block:'nearest'});}
    function open(button,input,name){
      close();active={button,input,name};const diamond=true,shape=optionShape(input),columns=shape.columns;
      popup=document.createElement('div');popup.style.setProperty('--transport-columns',String(columns));
      popup.style.setProperty('--transport-popup-height',shape.height+'px');
      popup.className='gz-ladder may-transport-options may-speed-options'+(input===ft?' may-delay-options':'');popup.dataset.noMini='';popup.setAttribute('role','menu');popup.setAttribute('aria-label',name);
      const grid=document.createElement('div');grid.className='may-speed-diamond'+(input===ft?' may-delay-diamond':'');grid.setAttribute('role','presentation');popup.append(grid);
      const positions=new Map(),sides=[],size=shape.columns;
      if(input===sp){
        positions.set(1,{left:120,top:0});
        const wings=[[],[]];
        for(let a=0;a<size;a++)for(let b=0;b<size;b++)if(a!==b)wings[a>b?0:1].push({left:(size-1+a-b)*15,top:(a+b)*12});
        for(const wing of wings)wing.sort((a,b)=>a.top-b.top||Math.abs(a.left-120)-Math.abs(b.left-120));
        for(let value=2;value<=64;value++)positions.set(value,wings[value%2][Math.floor((value-2)/2)]);
      }else{
      const powers=[2,4,8,16,32];
      powers.forEach((value,row)=>positions.set(value,{left:(size-1)*15,top:row*24}));
      // Edge-to-edge lattice, with powers of two on the central vertical.
      for(let a=0;a<size;a++)for(let b=0;b<size;b++){
        if(a===b||Math.abs(a-b)===size-1||(a+b===size&&Math.abs(a-b)===size-2))continue;
        sides.push({left:(size-1+a-b)*15,top:(a+b)*12});
      }
      sides.sort((a,b)=>a.top-b.top||a.left-b.left);
      values(input).filter(value=>!positions.has(value)).forEach((value,index)=>positions.set(value,sides[index]));
      }
      let row;values(input).forEach((value,index)=>{
        const option=document.createElement('button');option.type='button';option.className='may-transport-option';option.dataset.noMini='';option.dataset.value=String(value);option.setAttribute('role','menuitemradio');option.title=name+': '+label(input,value);option.setAttribute('aria-label',option.title);
        const text=document.createElement('span');text.textContent=input===sp?String(value):label(input,value).split(' · ')[0].replace(/\s/g,'').replace(/с$/,'');option.append(text);
        const position=positions.get(value);
        option.style.left=position.left+'px';option.style.top=position.top+'px';
        option.onclick=event=>{event.stopPropagation();setValue(input,value);close(true);};(diamond?grid:row).append(option);
      });
      suppressPlayerTips(popup);document.body.append(popup);button.setAttribute('aria-expanded','true');place();selected();popup.querySelector('[aria-checked="true"]')?.scrollIntoView({block:'nearest'});
      popup.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();document.activeElement?.click();return;}if(event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);return;}const delta={ArrowDown:columns,ArrowUp:-columns,ArrowRight:1,ArrowLeft:-1}[event.key]||0;if(delta){event.preventDefault();event.stopPropagation();const all=[...popup.querySelectorAll('[data-value]')],index=all.indexOf(document.activeElement);all[(index+delta+all.length)%all.length]?.focus();}});
    }
    const sync=()=>{
      for(const [box,input,name]of [[bs,sp,'Вершин за кадр'],[bf,ft,'Длительность кадра']]){
        const number=input===sp&&sp.disabled?1024:Number(input.value);
        const value=input===sp?'x'+number:'t'+String(+(number*.05).toFixed(2)).replace('.',',');
        const button=box.querySelector('.may-transport-center'),text=button.querySelector('.may-transport-value');
        if(text.textContent!==value)text.textContent=value;
        text.classList.toggle('may-transport-default',number===defaultValue(input));
        text.style.setProperty('--transport-value-scale',String(Math.min(1,14/(value.length*6.1))));
        const title=name+': '+label(input,number)+'. Нажать — список; двойной щелчок — исходное значение.';
        if(button.title!==title){button.title=title;button.setAttribute('aria-label',title);}
        for(const arrow of box.querySelectorAll('.may-transport-nudge'))
          arrow.disabled=input.disabled||(Number(arrow.dataset.direction)<0?number<=Number(input.min):number>=Number(input.max));
      }
      selected();place();
    };
    for(const input of [sp,ft])for(const event of ['input','change'])input.addEventListener(event,sync);
    document.addEventListener('pointerdown',event=>{if(popup&&!popup.contains(event.target)&&!active.button.contains(event.target))close();},true);
    document.addEventListener('keydown',event=>{if(popup&&event.key==='Escape'){event.preventDefault();event.stopPropagation();close(true);}},true);
    addEventListener('resize',place);window.visualViewport?.addEventListener('resize',place);window.visualViewport?.addEventListener('scroll',place);document.addEventListener('scroll',event=>{if(popup&&!popup.contains(event.target))place();},true);
    addEventListener('may-transport-change',sync);toolSync.push(sync);
    const bar=$('mayBottomBar'),slider=bar.querySelector(':scope > .gz-sl');
    if(slider){
      slider.before(bs);
      const stop=slider.querySelector(':scope > .may-frame-stop');
      if(stop)slider.before(stop);
      slider.after(bf);
    }else bar.append(bs,bf);
    sync();
    const hr=$('mayBbHorr');if(hr)bf.after(hr);
  }
  rail.el.querySelector('.gz-group[data-id="build"]')?.remove(); // Управление полем уже перенесено в нижний пульт.
  const status = $('mayatnikStatus');
  // v0.051: строки «Картинка…» и «Кадр…» — в подвал, к остальным надписям.
  status.append($('imageStats'));
  for (const id of ['stat', 'zoomV', 'konusInfo', 'symInfo', 'autoAxesInfo', 'triangleMapInfo', 'triangleInfo', 'fillInfo','paintCacheInfo','templateInfo','templateActions']) if($(id))status.append($(id));
  for(const [id,kind]of [['bTemplateQuickSave','save'],['bTemplateColour','colour']]){
    const e=$(id),mark=document.createElement('i');mark.className='gz-ic';mark.style.backgroundImage=icon(e,kind);mark.style.backgroundSize='contain';mark.style.backgroundRepeat='no-repeat';e.querySelector('span').prepend(mark);
  }
  // v0.071: «Шаблоны» — справа, у правого края поля.
  const railR=document.createElement('div');railR.id='mayatnikRailR';$('mayatnikRail').after(railR);const railRIn=document.createElement('div');railRIn.className='gz-rail';railR.append(railRIn);
  { const g=[...rail.el.querySelectorAll('.gz-group')].find(g=>g.querySelector('.gz-head .gz-nm')?.textContent.trim()==='Шаблоны'); if(g) railRIn.append(g); }
  // v0.074: шапку «Шаблонов» не тянуть — перетаскивание шапки переставляет группы в левой рейке и уносило группу туда.
  railR.addEventListener('pointerdown',e=>{if(e.target.closest('.gz-head'))e.stopPropagation();},true);
  railR.addEventListener('click',e=>{if(e.target.closest('.gz-head')){e.preventDefault();e.stopImmediatePropagation();}},true);
  for(const head of railR.querySelectorAll('.gz-head')){head.tabIndex=-1;head.setAttribute('aria-expanded','true');head.title='Шаблоны — список всегда открыт';}
  const sidebar=document.createElement('aside');sidebar.id='mayatnikSidebar';$('mayatnikRail').before(sidebar);sidebar.append($('mayatnikRail'));
  source.hidden = true;
  document.body.classList.add('mayatnik-menu-ready');
  document.documentElement.classList.remove('may-boot');   // v0.162: меню собрано — показать
  const help = $('mayHelp'), menu = $('mayMenu');
  $('mayAbout').onclick = () => window.open('instruction/index.html','_blank','noopener');
  help.onclick = () => {
    const on = help.getAttribute('aria-pressed') !== 'true';
    help.setAttribute('aria-pressed', String(on)); document.documentElement.classList.toggle('gz-help', on);
    if (!on) $('tip').style.display = 'none';
  };
  menu.onclick = () => {
    const closed = document.body.classList.toggle('mayatnik-menu-closed');
    menu.setAttribute('aria-expanded', String(!closed)); dispatchEvent(new Event('resize'));
  };
  // v0.646: disabled changes availability, never the position of a menu command.
  const relayout = () => { for (const soty of [...rail.el.querySelectorAll('.gz-soty'), ...railR.querySelectorAll('.gz-soty'), ...tools.querySelectorAll(':scope > .gz-group .gz-soty')]) {   // v0.232: и группы рейки, поднятые в шапку
    // Keep disabled commands in place while asynchronous actions are running.
    const cells = [...soty.children], shown = cells.filter(b => !b.classList.contains('may-merged-source'));
    const top = tools.contains(soty), key = (top ? 'u' : '') + shown.length + ':' + cells.map(b => +shown.includes(b)).join(''); if (soty.dataset.k === key) continue; soty.dataset.k = key;   // top — в шапке (v0.232)
    cells.forEach(b => { b.style.display = shown.includes(b) ? '' : 'none'; });
    // v0.072: справа («Шаблоны») кнопки в одну строку, без сдвига сот.
    const flat = railR.contains(soty), st = flat || top ? 0 : 13.5;   // v0.232: в шапке — столбцы ровные, правый не лезет вверх на соседей полосы
    if (flat) { cells.forEach(b => { b.style.left = b.style.top = ''; }); soty.style.height = ''; soty.style.display = shown.length ? '' : 'none'; continue; }   // v0.075: справа — в строку с шапкой
    shown.forEach((b, k) => { const col = k % 2, row = k >> 1; b.style.left = (col * 112) + 'px'; b.style.top = (row * 27 - col * st) + 'px'; });   // v0.181: «не оставляй пустоты справа вверху» — правый столбец на полкнопки ВЫШЕ (в выемку у заголовка), как в хабе
    soty.style.height = shown.length ? (Math.ceil(shown.length / 2) * 27 - 3) + 'px' : '0';
    soty.style.display = shown.length ? '' : 'none'; } };
  // v0.042: значки раскраски прямо на холсте, в левом верхнем углу; сдвиг и масштаб поля их не двигают.
  const tools = document.createElement('div'); tools.id = 'paintTools'; tools.setAttribute('aria-label', 'Раскраска на холсте');
  for(const id of ['bOchkiSnake','bPaintSame','bPaintSymmetric']){const cell=railSourceButtons.get(id),source=$(id);if(cell&&source){
    const sync=()=>{cell.setAttribute('aria-disabled',String(source.disabled));cell.setAttribute('aria-pressed',source.getAttribute('aria-pressed')||'false');if(cell.title!==source.title)cell.title=source.title;};
    toolSync.push(sync);sync();
  }}
  // v0.054: значки разбиты на группы с промежутками, над каждой группой — короткая подпись.
  const groupOf = {}; const ptGroup = name => { const g = document.createElement('div'); g.className = 'pt-g';g.dataset.mayColourKey='pt:'+name;if(GROUP_COLOURS[g.dataset.mayColourKey])g.style.setProperty('--c',GROUP_COLOURS[g.dataset.mayColourKey]);
    if(name==='👓 Очки')g.dataset.k=name;
    const l = ZerkGroupHeader.create({title:name==='👓 Очки'?'👓 Поиск':name,dualPins:true,className:'pt-l',titleClass:'may-group-title',pinClass:'pt-pin',iconClass:'pt-ico'}).head; const row = document.createElement('div'); row.className = 'pt-r';
    g.append(l, row); tools.append(g); return row; };
  // v0.478: одна «Раскраска» — группа paint в общей рейке; её исходные контролы и обработчики сохранены.
  if(window.MayatnikSynthesis){
    const synthesisRow=ptGroup('Синтез');synthesisRow.parentElement.dataset.k='Синтез';
    synthesisRow.parentElement.style.setProperty('--c','#63d9d0');
    window.MayatnikSynthesis.mount({host:synthesisRow,after:()=>{rail.refresh();placeTools();window.mayButtonStandardRefresh?.();}});
  }
  const gAnimatrix=ptGroup('Аниматрица');
  gAnimatrix.parentElement.dataset.k='Аниматрица';
  const animatrixHost=document.createElement('div');
  animatrixHost.className='may-animatrix-controls';gAnimatrix.append(animatrixHost);
  const animatrixControls=window.MayatnikAnimatrixControls?.mount({host:animatrixHost,api:()=>window.mayAnimatrix,
    after:()=>{rail.refresh();placeTools();window.mayButtonStandardRefresh?.();}});
  if(window.MayatnikWolfram){
    const row=ptGroup('Вольфрам');row.parentElement.dataset.k='Вольфрам';
    row.parentElement.style.setProperty('--c','#96b8ee');
    const controls=MayatnikWolfram.mount({host:row,api:()=>window.mayWolfram,
      after:()=>{rail.refresh();placeTools();window.mayButtonStandardRefresh?.();}});
    toolSync.push(controls.sync);
  }
  const gEdit = ptGroup('Очистка'), gAxis = ptGroup('Оси'),gHistory=ptGroup('Правка'), gMeet = ptGroup('Точка Ось');   // v0.318: «отдельная кнопка Точка Ось меню — туда все её кнопки и заливки»
  gHistory.parentElement.classList.add('pt-history');
  for (const id of ['bPaintMeet','bPaintAxis','bThirds','bTriTop']) groupOf[id] = gMeet;
  for (const id of ['bFillUndo','bFillRedo']) groupOf[id] = gHistory;
  for (const id of ['bFillClear','bPaintNew','bReset']) groupOf[id] = gEdit;   // v0.168: «Очистить всё поле» — из рейки «Поле» сюда
  for (const id of ['crossLabels','triangleMapAxes','triangleMapMask','triangleMapMirror','autoAxes','autoAxesPaint','sym','symV','symH','symD','symPlainV','symPlainH','symPlainD','symTriangles','bTriangleAxes','bFrameWindow','bAxisLine','bAxisMirror','bAxisXor','bAxisLinesClear','bRuler']) groupOf[id] = gAxis;
  for (const [id, kind] of [['bPaintMeet','axes'],['bPaintAxis','axes'],['bThirds','steps'],['bTriTop','tri'],['bFillUndo','undo'],['bFillRedo','forward'],['bFillClear','cross'],['bPaintNew','reset'],['bReset','cross'],['crossLabels','axes'],['triangleMapAxes','axes'],['triangleMapMask','half'],['triangleMapMirror','mirror'],['autoAxes','axes'],['autoAxesPaint','colour'],['sym','axes'],['symV','axes'],['symH','axes'],['symD','axes'],['symPlainV','axes'],['symPlainH','axes'],['symPlainD','axes'],['symTriangles','tri'],['bTriangleAxes','tri'],['bFrameWindow','corners'],['bAxisLine','select'],['bAxisMirror','down'],['bAxisXor','half'],['bAxisLinesClear','cross'],['bRuler','line']]) {
    const e = $(id);if(!e)continue;const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b'; b.dataset.n = id;
    const mark = document.createElement('i'); mark.style.backgroundImage = icon(e, kind); b.append(mark);
    b.onclick = () => e.click();
    // v0.050: правый клик по нажатому значку — выключить его режим.
    b.oncontextmenu = ev => { ev.preventDefault(); if (e.matches('[aria-pressed="true"]') || (e.type === 'checkbox' && e.checked)) e.click(); };
    toolSync.push(() => { b.title = tip(e) + (id === 'bAutoVertical' ? ' · сейчас: ' + e.textContent : ''); if (['bPaintMeet','bPaintAxis','bThirds','bTriTop'].includes(id)) b.setAttribute('aria-label', b.title); b.disabled = e.disabled;
      if (id === 'bPaintMeet' || id === 'bPaintAxis' || id === 'bTriTop') { const nm = b.querySelector(':scope > .gz-nm'); if (nm && nm.textContent !== e.dataset.miShort) nm.textContent = e.dataset.miShort; }   // v0.315: «Точка 1 / 0»
      const on=e.type === 'checkbox' ? e.checked : e.matches('[aria-pressed="true"]');b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on)); });
    // v0.121: «Симметрия» — включить и выключить оси симметрии (выключает и выбор оси с конусом, как «Скрыть оси»).
    if (id === 'sym') { const hide = $('mayHideAxes'); b.onclick = b.oncontextmenu = ev => { ev?.preventDefault?.(); if (!hide.hidden || e.checked) hide.click(); else if (ev.type === 'click') e.click(); };
      toolSync.push(() => { const on=!hide.hidden||e.checked;b.title = on ? 'Оси симметрии видны · щелчок — скрыть' : 'Показать оси симметрии'; b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on)); }); }
    groupOf[id].append(b);
  }
  // v0.176: «верхняя полоса — по логике хаба»: цвет — ● внутри своей кнопки (щелчок по ● — палитра), сырых полей нет
  const dotIn = (b, srcId, title) => { const src = $(srcId), open = picker(src), d = document.createElement('span'); d.className = 'pt-dot'; d.title = title || tip(src) || 'Цвет';
    d.addEventListener('click', ev => { ev.stopPropagation(); open(d); }); toolSync.push(() => { d.style.background = src.value; }); b.append(d); return d; };
  const ptBtn = (n, kind, src, onclick) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b'; b.dataset.n = n;
    const mark = document.createElement('i'); mark.style.backgroundImage = icon(src, kind); b.append(mark); b.onclick = onclick; return b; };
  { const G = $('bFillGrow'), bg = ptBtn('meetGrow', 'plus', G, () => G.click());   // v0.318: в «Точке Оси» — свои «Рост» (та же кнопка) и цвет заливки
    toolSync.push(() => { bg.title = tip(G); bg.setAttribute('aria-label', bg.title); bg.classList.toggle('on', G.getAttribute('aria-pressed') === 'true'); }); gMeet.append(bg);
  }
  for(const [id,key] of [['bPaintMeet','meetFillColour'],['bPaintAxis','axisFillColour'],['meetGrow','growFillColour']]){const b=gMeet.querySelector('[data-n="'+id+'"]');if(b&&$(key)){const d=dotIn(b,key);window.MayatnikColourAuto?.adaptPalette(d,key,()=>$(key).value,null,{paint:false});}}

  {
    const button=gAxis.querySelector('[data-n="autoAxesPaint"]');
    if(button){
      const separateColours=$('autoAxesZeroColour') && $('autoAxesOneColour');
      const colours=separateColours
        ? [['autoAxesZeroColour','0','Цвет нулей по автоосям'],['autoAxesOneColour','1','Цвет единиц по автоосям']]
        : [['axesFillColour','','Цвет автораскраски по автоосям']];
      button.classList.toggle('pt-bit-colours',Boolean(separateColours));
      for(const [id,bit,label] of colours){
        const source=$(id);
        if(!source)continue;
        const dot=dotIn(button,id,label);
        dot.textContent=bit;
        dot.tabIndex=0;
        dot.setAttribute('role','button');
        dot.setAttribute('aria-label',label);
        dot.addEventListener('contextmenu',event=>event.stopPropagation());
        dot.addEventListener('keydown',event=>{
          if(event.key!=='Enter' && event.key!==' ')return;
          event.preventDefault();
          event.stopPropagation();
          if(!event.repeat)dot.click();
        });
        window.MayatnikColourAuto?.adaptPalette(dot,id,()=>source.value,null,{paint:false});
      }
      toolSync.push(()=>button.setAttribute('aria-label',tip($('autoAxesPaint'))));
    }
  }

  if($('axisPalette')){const src=$('axisPalette'),b=ptBtn('axisPalette','axes',src,()=>{src.value=src.value==='purple-red'?'purple-black':'purple-red';src.dispatchEvent(new Event('change',{bubbles:true}));});
    toolSync.push(()=>{const title=src.value==='purple-red'?'Фиол / красн':'Фиол / чёрн';b.title=src.parentElement.title+' · сейчас '+src.selectedOptions[0].textContent;b.setAttribute('aria-label',b.title);const name=b.querySelector('.gz-nm');if(name)name.textContent=title;});gAxis.prepend(b);}
  if($('triangleMapSource')){const src=$('triangleMapSource'),b=ptBtn('triangleMapSource','tri',src,()=>{src.value=src.value==='time'?'static':'time';src.dispatchEvent(new Event('change',{bubbles:true}));});
    toolSync.push(()=>{const title=src.value==='time'?'По времени':'Карта 1093';b.title=src.title+' · сейчас '+title+' · щелчок — другой источник';b.setAttribute('aria-label',title);const name=b.querySelector('.gz-nm');if(name)name.textContent=title;});gAxis.prepend(b);}
  // v0.044: виды поля — значками на холсте, рядом с раскраской.
  const gModes = ptGroup('Виды поля'), gView = ptGroup('Вид'), gMir = ptGroup('Зеркала');   // v0.772: отдельная группа содержит только список переключения вида
  if($('crossMirror')){const src=$('crossMirror'),b=ptBtn('crossMirror','mirror',src,()=>src.click());gMir.append(b);
    toolSync.push(()=>{const status=window.mayCrossMirrors?.status();b.title=tip(src)+(status?.error?' · '+status.error:'');b.classList.toggle('on',src.checked);b.setAttribute('aria-pressed',String(src.checked));});}
  for(const id of ['crossMirrorMode','crossMirrorSector']){const src=$(id);if(!src)continue;const b=ptBtn(id,'mirror',src,()=>{src.selectedIndex=(src.selectedIndex+1)%src.options.length;src.dispatchEvent(new Event('change',{bubbles:true}));});
    b.oncontextmenu=ev=>{ev.preventDefault();src.selectedIndex=(src.selectedIndex+src.options.length-1)%src.options.length;src.dispatchEvent(new Event('change',{bubbles:true}));};gMir.append(b);
    toolSync.push(()=>{const title=(id==='crossMirrorSector'?'Сектор ':'')+src.selectedOptions[0].textContent;b.title=src.title+' · сейчас '+title;const nm=b.querySelector('.gz-nm');if(nm)nm.textContent=title;b.setAttribute('aria-label',b.title);});}
  {const e=$('bFoldCompare'),b=document.createElement('button');b.type='button';b.className='pt-b';b.dataset.n='bFoldCompare';b.title=e.title;
    const mark=document.createElement('i');mark.style.backgroundImage=icon(e,'swap');b.append(mark);b.onclick=()=>e.click();gView.append(b);
    toolSync.push(()=>b.classList.toggle('on',e.getAttribute('aria-pressed')==='true'));}
  {const e=$('bFoldHorizontal'),b=document.createElement('button');b.type='button';b.className='pt-b';b.dataset.n='bFoldHorizontal';b.title=e.title;
    const mark=document.createElement('i');mark.style.backgroundImage=icon(e,'swap');b.append(mark);b.onclick=()=>e.click();gView.append(b);
    toolSync.push(()=>b.classList.toggle('on',e.getAttribute('aria-pressed')==='true'));}
  // v0.125: «СвёрткаВерт» — рядом с горизонтальной
  {const e=$('bFoldVertical'),b=document.createElement('button');b.type='button';b.className='pt-b';b.dataset.n='bFoldVertical';b.title=e.title;
    const mark=document.createElement('i');mark.style.backgroundImage=icon(e,'down');b.append(mark);b.onclick=()=>e.click();gView.append(b);
    toolSync.push(()=>b.classList.toggle('on',e.getAttribute('aria-pressed')==='true'));}
  const VIEW_SHORT = { col: 'Перекрытия', bits: 'Биты', rgbNeighbours: 'RGB-соседи', bitContours: 'Контуры битов', digitsOnly: 'Цифры', romb0: 'Ромбы чёт', rombTri: 'Треуг.', romb1: 'Ромбы нечёт', romb2: 'Ромбы оба', rombAll: 'Ромбы всё', rombDirect: 'Ромбы прям', rombTight: 'Ромбы впл',rombJoin:'Ромб общий',rombJoin180:'Ромб 180°' };
  const viewIcons = { col: ['colour', 'Цвета перекрытий'], bits: ['grid4', 'Только биты'], rgbNeighbours: ['grid4', 'RGB-соседи: R — текущий бит, G — слева, B — справа'], bitContours: ['corners', 'Контуры битов'], digits: ['steps', 'Цифры 0/1'], digitsOnly: ['steps', 'Только цифры'], romb0: ['square', 'Ромбы · чётная'], rombTri: ['tri', 'Треугольники · половинки ромбов'], romb1: ['square', 'Ромбы · нечётная'], romb2: ['copy', 'Ромбы · обе рядом'],rombAll: ['square','Ромбы · всё поле'],rombDirect: ['square','Ромбы · прямо'],rombTight: ['square','Ромбы · вплотную'],rombJoin:['square','Ромб · соединённый'],rombJoin180:['square','Ромб · соединённый 180°'] };
  const viewSelect=$('view');
  // v0.103: «Без полос» (по кругу: полосы / без полос / до треугольника) и «Обводка» — из рейки «Вид» сюда; «Свёртка» — последней
  for (const [id, kind] of [['noband', 'half'], ['outline', 'corners'], ['fixLines', 'corners'], ['geomCenter', 'axes']]) {   // v0.132: «Центр» (подсветка столба) снят
    const e = $(id), b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b'; b.dataset.n = id;
    const mark = document.createElement('i'); mark.style.backgroundImage = icon(e, kind); b.append(mark); b.onclick = () => e.click();
    toolSync.push(() => { b.title = tip(e); b.classList.toggle('on', e.checked);
      if (id === 'noband') { const nm = b.querySelector('.gz-nm'); if (nm) nm.textContent = ['Полосы', 'Без полос', 'До треуг.'][+e.dataset.mode || 0]; } });
    gView.append(b); }
  // v0.205: «Зеркало ↑» — нижний треугольник между линиями «Застыло» вверх от точки встречи; по кругу: выкл / все / шахм. 1 / шахм. 2 / XOR / AND
  { const names = ['Зеркало ↑', 'Зерк. ↑ все', 'Зерк. ↑ шахм. 1', 'Зерк. ↑ шахм. 2', 'Зерк. ↑ XOR', 'Зерк. ↑ AND', 'Зерк. ↑ шахм. ход', 'Зерк. ↑ шахм. антиход', 'Зерк. ↑ ход | антиход', 'Зерк. ↑ антиход | ход'], Z = () => window.mayFixMirror, probe = document.createElement('button'); probe.title = 'Зеркало';
    const b = ptBtn('fixMirror', 'mirror', probe, () => { Z()?.set(((Z().get()) + 1) % 10); placeTools(); });
    b.oncontextmenu = ev => { ev.preventDefault(); Z()?.set((Z().get() + 9) % 10); placeTools(); };
    toolSync.push(() => { const m = Z()?.get() || 0; b.classList.toggle('on', m > 0); const nm = b.querySelector('.gz-nm'); if (nm && nm.textContent !== names[m]) nm.textContent = names[m];
      b.title = 'Зеркало вверх от точки встречи линий «Застыло»: нижний треугольник между диагоналями ложится на верхний, на каждом кадре · сейчас: ' + ['выкл', 'все биты', 'шахматка 1', 'шахматка 2', 'XOR верх ⊕ низ', 'AND верх ∧ низ', 'шахматка по ходу оси (на бите — 1, между — 2)', 'шахматка по антиходу оси'][m] + ' · щелчок — следующий, правый — предыдущий'; });
    gView.querySelector('[data-n="fixLines"]').after(b); }
  // v0.210: общие настройки всех зеркал — какой цвет отражать (только его) и как ложится отражение (копия / XOR / AND)
  { const M = () => window.mayMir, COL = [['', 'все цвета'], ['b', 'синие'], ['r', 'красные'], ['y', 'жёлтые'], ['k', 'чёрные'], ['w', 'белые']], OP = [['', 'копия'], ['xor', 'XOR'], ['and', 'AND']];
    const mk = (n, list, key, tipHead) => { const probe = document.createElement('button'); probe.title = 'Зеркало';
      const at = () => Math.max(0, list.findIndex(x => x[0] === (key === 'col' ? M()?.col() : M()?.op())));
      const b = ptBtn(n, 'mirror', probe, () => { M()?.set(key, list[(at() + 1) % list.length][0]); placeTools(); });
      b.oncontextmenu = ev => { ev.preventDefault(); M()?.set(key, list[(at() + list.length - 1) % list.length][0]); placeTools(); };
      toolSync.push(() => { const i = at(), nm = b.querySelector('.gz-nm'), t = 'Зерк. ' + list[i][1]; b.classList.toggle('on', i > 0); if (nm && nm.textContent !== t) nm.textContent = t;
        b.title = tipHead + ' · сейчас: ' + list[i][1] + ' · щелчок — следующий, правый — предыдущий'; });
      return b; };
    const bc = mk('mirCol', COL, 'col', 'Все зеркала (Зерк. краска / всё, Зеркало ↑, Зеркало вниз, Зерк. ось): отражается только пиксель выбранного цвета');
    const bo = mk('mirOp', OP, 'op', 'Все зеркала: копия — отражение поверх; XOR / AND — бит отражённого с битом под ним (белый и синий — 1, чёрный и красный — 0), результат чёрно-белый');
    // v0.211: «Загиб» — сразу под «Зеркалом ↑»: вышедшее за стороны поля отражается ещё раз внутрь
    // v0.212: «ЗагибВерт» — рядом, либо-либо с «Загибом»: через вертикали в точках встречи диагоналей зеркала со сторонами поля
    const fold = (n, k, tipT) => { const fp = document.createElement('button'); fp.title = n; const bf = ptBtn(n === 'Загиб' ? 'fixFold' : 'fixFoldV', 'mirror', fp, () => { const Z = window.mayFixMirror; Z?.setFold(Z.fold() === k ? 0 : k); placeTools(); });
      toolSync.push(() => { const on = window.mayFixMirror?.fold() === k; bf.classList.toggle('on', on); bf.title = tipT + ' · ' + (on ? 'вкл' : 'выкл'); }); return bf; };
    const bf = fold('Загиб', 1, 'Загиб: то, что «Зеркало ↑» вынесло за стороны поля, отражается ещё раз — через левую или правую сторону — внутрь');
    const bv = fold('Загиб Верт', 2, 'Загиб вертикальный: то, что «Зеркало ↑» вынесло за поле, отражается внутрь через вертикали — в точках, где диагонали зеркала встречают стороны поля');
    // v0.214: «Сдвиг кадром» — тянуть центр вверх-вниз значит листать кадры
    const kp = document.createElement('button'); kp.title = 'Кадр'; const bk = ptBtn('fixDragK', 'steps', kp, () => { const K = window.mayFixDragK; K?.set(!K.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixDragK?.get(); bk.classList.toggle('on', on); bk.title = 'Сдвиг кадром: тянешь зелёную горизонталь вверх-вниз — меняется кадр, точка встречи «Застыло» идёт за мышью (выкл — сдвиг центра на том же кадре) · ' + (on ? 'вкл' : 'выкл'); });
    // v0.216: ось зеркала — ход (дрожит вслед маятнику) / стоит / антиход
    const AX = ['Ось: ход', 'Ось: стоит', 'Ось: антиход'], ap = document.createElement('button'); ap.title = 'Ось';
    const ba = ptBtn('fixAxis', 'swap', ap, () => { const A = window.mayFixAxis; A?.set((A.get() + 1) % 3); placeTools(); });
    ba.oncontextmenu = ev => { ev.preventDefault(); const A = window.mayFixAxis; A?.set((A.get() + 2) % 3); placeTools(); };
    toolSync.push(() => { const i = window.mayFixAxis?.get() || 0, nm = ba.querySelector('.gz-nm'); ba.classList.toggle('on', i > 0); if (nm && nm.textContent !== AX[i]) nm.textContent = AX[i];
      ba.title = 'Ось «Зеркала ↑»: ход — за точкой встречи: при равном числе битов слева и справа — на границе между битами (2 пикселя), иначе на бите слева или справа от неё; стоит — на границе, толщиной 2 пикселя; антиход — 1 пиксель навстречу маятнику · сейчас: ' + AX[i].slice(5) + ' · щелчок — следующий, правый — предыдущий'; });
    // v0.291: «Пила» — красная пила в боковых секторах, отдельно от осей «Точки встречи»
    // v0.400: «Пила полная» — пила продолжается внутрь, голубым, до низа поля
    const sfp = document.createElement('button'); sfp.title = 'Пила полная'; const bSf = ptBtn('sawFull', 'zigzag', sfp, () => { const P = window.maySawFull; P?.set(!P.get()); placeTools(); });
    toolSync.push(() => { const api=window.maySawFull,on=!!api?.get(),reason=api?.reason?.()||'';bSf.classList.toggle('on',on);bSf.disabled=!!reason;bSf.title=reason||'Пила полная: та же пила, отражённая через главную диагональ — голубые зубцы внутри нижнего сектора, до низа поля · '+(on?'вкл':'выкл'); });
    // v0.281: «Площади» — треугольник ▼, секторы, зубец пилы — в клетках, совпадения
    const arp = document.createElement('button'); arp.title = 'Площади'; const bAr = ptBtn('areas', 'square', arp, () => { const A = window.mayAreas; A?.set(!A.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayAreas?.get(); bAr.classList.toggle('on', on); bAr.title = 'Площади в клетках: ▼ — самая большая сплошная область в нижнем секторе, секторы верх / низ / лево / право, зубец пилы; совпавшие — одним цветом и строкой «… = …» внизу слева · ' + (on ? 'вкл' : 'выкл'); });
    // v0.477: «Заморозка» — снимок ▼ площадей текущего кадра, контуры стоят на месте, пока маятник растёт; ещё раз — снять
    // v0.478: щелчок — добавить ▼ этого кадра к замороженным; снять все — «Очистить» в «Очистке» («снятие через очистить»)
    const afp = document.createElement('button'); afp.title = 'Заморозка'; const bAf = ptBtn('areaFreeze', 'pin', afp, () => { window.mayAreaFreeze?.add(); placeTools(); });
    toolSync.push(() => { const Z = window.mayAreaFreeze?.get(); bAf.classList.toggle('on', !!Z); bAf.title = Z ? 'Заморожено ▼: ' + Z.tris.length + ' (кадры ' + Z.ks.join(', ') + ') — контуры и площади стоят на месте, маятник растёт · щелчок — добавить ▼ этого кадра; правая треть — сбросить накопленные границы' : 'Заморозка: щелчок — запомнить ▼ площади этого кадра (контуры и h² останутся на месте, пока маятник растёт; следующие щелчки добавляют ▼ других кадров); правая треть включённой кнопки — сбросить границы · нужна точка встречи'; });
    // v0.486: чистое построение от вершины, отдельный сброс; ×2, затем ×3/2, ×4/3 — итог ×2, ×3, ×4 от снимка.
    const ovp = document.createElement('button'); ovp.title = 'Наложение'; const bOv = ptBtn('ovlStep', 'plus', ovp, () => { window.mayOvl?.step(); placeTools(); });
    const opp = document.createElement('button'); opp.title = 'Сдвиг'; const bOp = ptBtn('ovlPos', 'swap', opp, () => { window.mayOvl?.pos(); placeTools(); });
    const ohp = document.createElement('button'); ohp.title = 'Шаг'; const bOh = ptBtn('ovlH0', 'grid4', ohp, () => { window.mayOvl?.h0(); placeTools(); });
    const orp = document.createElement('button'); orp.title = 'Сброс наложения'; const bOr = ptBtn('ovlReset', 'reset', orp, () => { window.mayOvl?.reset(); placeTools(); });
    const ofp = document.createElement('button'); ofp.title = 'Фиксировать наложение'; const bOf = ptBtn('ovlFreeze', 'pin', ofp, () => { window.mayOvl?.freeze(); placeTools(); });
    var bVis = null;   // v0.566: одна кнопка-три по стандарту: 100 | 50 | 0 (строится после toolSync)
    const bOa = ptBtn('ovlAlpha', 'half', document.createElement('button'), () => { window.mayOvl?.opacity(); placeTools(); });
    bOa.hidden = true; bOa.tabIndex = -1;   // скрытая кнопка старого цикла — только для совместимости обработчиков
    const oop = document.createElement('button'); oop.title = 'Оригинал под наложение'; const bOo = ptBtn('ovlOriginal', 'target', oop, () => { window.mayOvl?.original(); placeTools(); });
    const ocp = document.createElement('button'); ocp.title = 'По вертикальной оси оригинала: центрировать наложение только по X. Y и масштаб сохраняются.'; const bOc = ptBtn('ovlCenter', 'axes', ocp, () => { if(!bOc.disabled)window.mayOvl?.center(); placeTools(); });bOc.title=ocp.title;bOc.setAttribute('aria-label',ocp.title);
    const oqp = document.createElement('button'); oqp.title = 'Уменьшение'; const bOq = ptBtn('ovlReduce', 'grid4', oqp, () => { if(!bOq.disabled)window.mayOvl?.reduce(); placeTools(); });
    bOq.dataset.miShort = 'Умен.';
    bOq.title = 'Уменьшение q×q: грубая сетка по делителям числа строк. Клетка — бит, только если все q×q бит одинаковы; смешанный блок пуст. Поиск находит по этой сетке.';
    bOq.setAttribute('aria-label', bOq.title);
    bOr.dataset.miShort = 'Сброс налож.'; bOr.title = 'Сброс наложения: убрать увеличенную копию и забыть её снимок. Поле, кадр, масштаб, краска и шаблоны сохраняются. Следующее включение возьмёт новый исходник.'; bOr.setAttribute('aria-label', bOr.title);
    toolSync.push(() => { const O = window.mayOvl?.get(); if (!O) return; const total = O.n+1, ratio = O.n ? total/O.n : 2;
      bOv.disabled = bOp.disabled = bOh.disabled = O.fixed; bOf.disabled = !O.n; bOo.disabled = !O.fixed;
      bOc.disabled=!O.centerable; bOq.disabled=O.fixed||(!O.n&&!O.q); bOr.disabled=!O.n&&!O.q;
      const qn=bOq.querySelector('.gz-nm'); if(qn){const t=O.q?'Умен. ×'+O.q:'Умен.'; if(qn.textContent!==t)qn.textContent=t;}
      bOq.classList.toggle('on',!!O.q);
      bOf.classList.toggle('on',O.fixed); bOf.setAttribute('aria-pressed',String(O.fixed));
      bOf.title = O.fixed ? 'Увеличенная копия закреплена на экране. Кадры, построение и масштаб оригинала её не меняют. Ещё раз — снять фиксацию и привязку оригинала; снимок остаётся. После F5 экранная фиксация не восстанавливается.' : 'Зафиксировать именно текущее увеличенное наложение на экране с сохранением выбранной видимости (по умолчанию 50%). Вершина сразу привязана; колесо, ± и жест притягивают масштаб к копии бит в бит. «Оригинал» совмещает сразу. После F5 фиксированный снимок не восстанавливается.';
      bOf.setAttribute('aria-label',bOf.title);
      if (bVis && bVis.gzSync) bVis.gzSync(O.alpha);
      { const na=bOa.querySelector?.('.gz-nm'); if(na){const t='Видимость '+O.alpha+'%';if(na.textContent!==t)na.textContent=t;}
        bOa.title='Видимость всего наложения до и после фиксации: '+O.alpha+'%. Щелчок — 0 → 25 → 50 → 75 → 100%. При 0% копия скрыта, фиксация и магнит сохраняются; при 50% оригинал виден сквозь копию; при 100% полная видимость. Пиксели снимка не меняются.'; bOa.setAttribute('aria-label',bOa.title); }
      bOo.classList.toggle('on',O.matched);bOo.setAttribute('aria-pressed',String(O.matched));bOo.title=(O.matched?'Сетка совмещена. ':'Магнит масштаба включается при фиксации. ')+'Бит в бит: совместить размер, центры и границы клеток оригинала с закреплённой копией и привязать последующее масштабирование колесом, ± и жестом к общей вершине. Кадр и значения битов не меняются. Другой кадр или мелкий исходный масштаб не обещают одинаковых цветов снимка и поля. Для RGB опора — центральная копия G. Предел масштаба 40; «Блок» сохраняется. '+(O.message||'');bOo.setAttribute('aria-label',bOo.title);
      bOv.classList.toggle('on', O.n > 0); bOv.title = (O.n ? 'Наложение: итог ×' + total + ' от снимка; переход ×' + O.n + ' → ×' + total + ' (ещё ×' + (+ratio.toFixed(4)).toString().replace('.', ',') + '). ' : 'Наложение: запомнить чистое построение в текущем масштабе и увеличить ×2 от вершины. ') + 'Один исходник с цветами и правками, без новых битов, осей, подписей и сглаживания. Вершина на оси остаётся на месте; сдвиги R/B действуют отдельно. В большом режиме в исходник входит видимая область. Следующие щелчки: ×3, ×4 и далее, без предела. «Сброс наложения» убирает копию; новое включение берёт свежий исходник; после F5 снимок берётся заново.';
      bOv.setAttribute('aria-label', bOv.title);
      const nb = bOv.querySelector('.gz-nm'); if (nb) { const t = O.n ? 'Налож. ×' + total : 'Наложение'; if (nb.textContent !== t) nb.textContent = t; }
      const np = bOp.querySelector('.gz-nm'); if (np) { const t = 'Сдвиг ' + O.pos; if (np.textContent !== t) np.textContent = t; } bOp.title = 'Сдвиг копии снимка: R — вправо на (k − 1)/2 клетки предыдущего размера, G — по центру, B — влево, RGB — копии по очереди R, G, B (непрозрачные участки верхней B закрывают нижние). k — отношение текущего шага; исходные цвета не меняются · сейчас ' + O.pos; bOp.setAttribute('aria-label', bOp.title);
      const nh = bOh.querySelector('.gz-nm'); if (nh) { const t = 'Шаг ' + O.h0; if (nh.textContent !== t) nh.textContent = t; } bOh.title = 'Шаг h0: 8 → 16 → 32 → 64 → 128. Задаёт длину цикла до выключения по числу строк в момент снимка; не обрезает снимок. Смена шага выключает наложение; следующее включение возьмёт новый снимок · сейчас ' + O.h0; bOh.setAttribute('aria-label', bOh.title); });
    // v0.566: «100 | 50 | 0» — одна стандартная кнопка из трёх половин, как «выкл | столбъ | всё».
    // В упрощённом окружении тестов DOM-элемент без append оставляем старую кнопку видимой.
    { const canTriple = (() => { try { return typeof document.createElement('span').append === 'function'; } catch (_) { return false; } })();
      if (canTriple) {
        const row = document.createElement('div'); row.className = 'gz-hx gz-pair gz-split gz-split3 may-vis-triple'; row.title = 'Видимость наложения: 100 | 50 | 0 %';
        row.setAttribute('aria-label', row.title);
        const parts = [[100, '100', 'Налож(100): видна только копия — при этой видимости её можно тащить мышью'],
                       [50, '50', 'Налож(50): копия полупрозрачна, видны и поле, и наложение'],
                       [0, '0', 'Налож(0): копия скрыта, настройки и фиксация сохраняются']];
        const hs = parts.map(([v, label, tip], j) => { const h = document.createElement('span'); h.className = 'gz-half gz-h' + j;
          h.textContent = label; h.title = tip; h.dataset.v = String(v);
          h.onclick = ev => { ev.stopPropagation(); window.mayOvl?.alpha?.(v); placeTools(); }; return h; });
        row.append(...hs);
        row.gzSync = a => { for (let j = 0; j < 3; j++) { const on = a === parts[j][0]; hs[j].classList.toggle('gz-on', on); hs[j].setAttribute('aria-pressed', String(on)); } };
        bVis = row;
      } else { bOa.hidden = false; bOa.tabIndex = 0; }
    }
    // v0.270: «Секторы» — фон четырёх секторов вокруг точки встречи
    const scp = document.createElement('button'); scp.title = 'Секторы'; const bSc = ptBtn('sectors', 'grid4', scp, () => { const S = window.maySectors; S?.set(!S.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.maySectors?.get(); bSc.classList.toggle('on', on); bSc.title = 'Секторы вокруг точки встречи «Застыло»: верхний — застыл, больше не меняется (синий); нижний — меняется на каждом шаге (красный); левый / правый — только когда маятник на своей стороне, через шаг (жёлтые; когда вершин по сторонам не поровну — правый зелёный) · ' + (on ? 'вкл' : 'выкл'); });
    // v0.261: «Карта тепла» — серии изменений подряд и остывание
    const htp = document.createElement('button'); htp.title = 'Тепло'; const bHt = ptBtn('heat', 'drop', htp, () => { const T = window.mayHeat; T?.set(!T.get()); placeTools(); });
    toolSync.push(() => { const available=window.mayHeat?.available?.()!==false;bHt.disabled=!available;bHt.setAttribute('aria-disabled',String(!available));const on = !!window.mayHeat?.get(); bHt.classList.toggle('on', on); bHt.title = 'Тепло: на каждом кадре смена бита повышает температуру на одну ступень, повтор понижает на одну. На паузе цвет сохраняется. Окраска: все, только 1, только 0 или чередование. ·' + (on ? 'вкл' : 'выкл'); bHt.setAttribute('aria-label',bHt.title); });
    // v0.259: «Вспышка вершины» — на каждом шаге конус новой вершины золотом на секунду
    const vfp = document.createElement('button'); vfp.title = 'Вспышка'; const bVf = ptBtn('vtxFlash', 'bolt', vfp, () => { const V = window.mayVtxFlash; V?.set(!V.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayVtxFlash?.get(); bVf.classList.toggle('on', on); bVf.title = 'Вспышка: конус нового хода, в Аниматрице — реально изменённые клетки. Работает в перескоке, отскоке и ромбах; затухает за 1,3 секунды · ' + (on ? 'вкл' : 'выкл'); });
    // v0.254: «Подписи строк» — у каждой строки справа номер, битов, сколько 1 и 0
    const rlp = document.createElement('button'); rlp.title = 'Строки'; const bRl = ptBtn('rowLab', 'bars', rlp, () => { const R = window.mayRowLab; R?.set(R.get() ? 0 : 2); placeTools(); });   // v0.371: «только таблица» — вкл / выкл
    toolSync.push(() => { const m = window.mayRowLab?.get() ? 2 : 0, on = m > 0; bRl.classList.toggle('on', on); bRl.title = 'Таблица строк: правая половина маятника спрятана, от оси — номер, сколько видно бит (нарастающим итогом), сколько 1 и 0 · ' + (on ? 'вкл' : 'выкл');
      const nm = bRl.querySelector('.gz-nm'), t = 'Таблица'; if (nm && nm.textContent !== t) nm.textContent = t; });
    // v0.252: «Точка встречи» — вертикаль, горизонталь и пунктир через точку встречи, отдельно от «Застыло» (при нём — на настоящей точке, без него — тянется руками)
    // v0.306: «очистка от зеркал от выделения шаблонов» — в «Очистке» ещё «Зеркала» (выключить все зеркала) и «Выделение» (снять выделение шаблона, как Esc)
    // v0.308: и «Окраска» (выключить живую окраску «Краски»); «Выделение» — у всех шаблонов: выбор и обводка
    for (const [n, kind, has, off, t] of [['clrPaint', 'colour', 'paint', 'paintOff', 'Снять все цвета: заливку кадра и застывшую краску, и выключить живую окраску — заливку и столбы, проход, центр краской, живые шахматки и автопокраску, повтор столбов; изменённые биты остаются'],
      ['clrMirrors', 'mirror', 'mirrors', 'mirrorsOff', 'Выключить все зеркала: Зеркало ↑ (с загибом), Зеркало ↓, «Зерк. ось», зеркало по своей оси и «Зерк. краска / всё»'],
      ['clrAxes', 'axes', 'axes', 'axesOff', 'Удалить все созданные оси, наборы N осей и линейку; скрыть найденные оси симметрии, зеркальные оси, линии застывания, точку встречи, центр, геоцентр и размеры. Биты, шаблоны и положение поля сохраняются. Одно действие «Отмена» возвращает оси.'],
      ['clrSel', 'select', 'sel', 'selOff', 'Снять выделение всех шаблонов на поле: выбор и обводку; сами шаблоны остаются']]) {
      const p = document.createElement('button'); p.title = t; const b = ptBtn(n, kind, p, () => { window.mayClear?.[off](); placeTools(); });
      toolSync.push(() => { b.title = t; b.disabled = !window.mayClear?.[has](); }); gEdit.append(b); }
    const tcp = document.createElement('button'); tcp.title = 'Точка'; const bTc = ptBtn('fixCross', 'axes', tcp, () => { const T = window.mayFixCross; T?.set(!T.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixCross?.get(); bTc.classList.toggle('on', on); bTc.title = 'Точка встречи: голубая вертикаль, зелёная горизонталь и пунктир диагоналей через точку встречи. При «Застыло» — на настоящей точке застывания; без него — тянется мышью в любую сторону · ' + (on ? 'вкл' : 'выкл'); });
    const mp = document.createElement('button'); mp.title = 'Размеры';
    const bMs = ptBtn('lineMeasures', 'ruler', mp, () => { const M=window.mayLineMeasures; M?.set(!M.get()); placeTools(); });
    gView.append(bMs);
    bMs.setAttribute('aria-label','Размеры линий в битах');
    toolSync.push(() => { const on=!!window.mayLineMeasures?.get(); bMs.classList.toggle('on',on); bMs.setAttribute('aria-pressed',String(on)); bMs.title='Размеры линий в битах: числа и все линии поверх битов; включение возвращает центральную ось после «Все оси» · '+(on?'вкл':'выкл'); });
    // v0.236: «Замок ↔» — ось «Застыло» не ходит по сторонам: стоит на столбце, где была при включении
    const lkp = document.createElement('button'); lkp.title = 'Замок'; const bLk = ptBtn('fixLock', 'pin', lkp, () => { const L = window.mayFixLock; L?.set(!L.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixLock?.get(); bLk.classList.toggle('on', on); bLk.title = 'Замок ↔: ось «Застыло» (и центр зеркал) стоит на своём столбце — не ходит влево-вправо ни со сменой кадров, ни при «Сдвиге кадром», ни при «Гориз» · ' + (on ? 'вкл' : 'выкл'); });
    // v0.220: «Во всю ширину» — вверх отражается вся строка, как если бы треугольник прошёл по горизонтали всё поле
    const wp = document.createElement('button'); wp.title = 'Ширина'; const bw = ptBtn('fixWide', 'corners', wp, () => { const W = window.mayFixWide; W?.set(!W.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixWide?.get(); bw.classList.toggle('on', on); bw.title = 'Во всю ширину: «Зеркало ↑» отражает вверх от горизонтали всю строку поля, а не только треугольник между диагоналями · ' + (on ? 'вкл' : 'выкл'); });
    // v0.221: «Вывернутое» — отражение через центр (точку встречи): правый низ — в левый верх, левый низ — в правый верх
    const rp = document.createElement('button'); rp.title = 'Вывернутое'; const br = ptBtn('fixRot', 'swap', rp, () => { const R = window.mayFixRot; R?.set(!R.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixRot?.get(); br.classList.toggle('on', on); br.title = 'Вывернутое зеркало: «Зеркало ↑» отражает через точку встречи — правый низ ложится в левый верх, левый низ — в правый верх · ' + (on ? 'вкл' : 'выкл'); });
    // v0.222: «Зеркало ↓» — нижние зеркала от точки встречи: боковые клинья через диагонали внутрь (по кругу: выкл / левая / правая / обе)
    const LOW = ['Зеркало ↓', 'Зерк. ↓ левая', 'Зерк. ↓ правая', 'Зерк. ↓ обе'], lp = document.createElement('button'); lp.title = 'Зеркало';
    const bl = ptBtn('fixLow', 'mirror', lp, () => { const Lw = window.mayFixLow; Lw?.set((Lw.get() + 1) % 4); placeTools(); });
    bl.oncontextmenu = ev => { ev.preventDefault(); const Lw = window.mayFixLow; Lw?.set((Lw.get() + 3) % 4); placeTools(); };
    toolSync.push(() => { const i = window.mayFixLow?.get() || 0, nm = bl.querySelector('.gz-nm'); bl.classList.toggle('on', i > 0); if (nm && nm.textContent !== LOW[i]) nm.textContent = LOW[i];
      bl.title = 'Зеркало ↓: ниже точки встречи «Застыло» боковые клинья отражаются через диагонали внутрь нижнего треугольника · сейчас: ' + ['выкл', 'левая диагональ', 'правая диагональ', 'обе'][i] + ' · Левая / Обе / Правая — выбрать отражение; повторный щелчок по выбранной части — выключить'; });
    window.mayFixLowNames = ['Выкл', 'Левая', 'Правая', 'Обе'];
    // v0.223: «Сверху вниз» — «Зеркало ↑» наоборот: верхний треугольник ложится в нижний
    const dp = document.createElement('button'); dp.title = 'Вниз'; const bd = ptBtn('fixDown', 'swap', dp, () => { const D = window.mayFixDown; D?.set(!D.get()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixDown?.get(); bd.classList.toggle('on', on); bd.title = 'Сверху вниз: «Зеркало ↑» наоборот — верхний треугольник (и вся строка при «Во всю ширину») отражается вниз от точки встречи · ' + (on ? 'вкл' : 'выкл'); });
    // v0.224: «Наружу» — «Зеркало ↓» наоборот: нижний треугольник через диагонали в боковые клинья
    const op = document.createElement('button'); op.title = 'Наружу'; const bn = ptBtn('fixLowOut', 'swap', op, () => { const Lw = window.mayFixLow; Lw?.setOut(!Lw.out()); placeTools(); });
    toolSync.push(() => { const on = !!window.mayFixLow?.out(); bn.classList.toggle('on', on); bn.title = 'Наружу: «Зеркало ↓» наоборот — нижний треугольник отражается через диагонали в боковые клинья · ' + (on ? 'вкл' : 'выкл'); });
    const visBtn = bVis || bOa;   // v0.567: в упрощённом окружении тестов тройка может не построиться
    gView.querySelector('[data-n="fixMirror"]').after(bTc, bSf, bSc, bAr, bAf, bOv, bOp, bOh, bOf, visBtn, bOa, bOo, bOc, bOq, bOr, bRl, bVf, bHt, bd, bf, bv, ba, bLk, bw, br, bk, bl, bn, bc, bo);
    window.mayFixAxisNames = AX;
    window.mayMirLists = { col: COL, op: OP }; }
  // v0.194: показ пикселей по цвету — пять кнопок: горит — пиксели этого цвета видны, погашена — скрыты (цветом пустоты)
  for (const [c, col, t] of [['b', '#4f9bff', 'синие (стал 1)'], ['r', '#ff5a4f', 'красные (стал 0)'], ['y', '#ffd35b', 'жёлтые'], ['k', '#5b6475', 'чёрные (0)'], ['w', '#e8edf5', 'белые (1)']]) {
    const probe = document.createElement('button'); probe.title = t; const b = ptBtn('px_' + c, 'eye', probe, () => { window.mayPx?.toggle(c); placeTools(); });
    const d = document.createElement('span'); d.className = 'pt-dot'; d.style.background = col; b.append(d);
    toolSync.push(() => { const on = !window.mayPx?.has(c); b.classList.toggle('on', on); b.title = 'Пиксели: ' + t + (on ? ' — видны, щелчок — скрыть' : ' — скрыты, щелчок — показать'); });
    gView.append(b); }
  gView.append(gView.querySelector('[data-n="bFoldHorizontal"]'),gView.querySelector('[data-n="bFoldVertical"]'));
  // v0.200: «из сведений переключение подсветки перенеси в вид» — легенда 1 · 0 · стал 1 · стал 0 (щелчок — цвета перекрытий вкл / выкл) — в «Вид», первой
  gView.prepend($('lg'));
  // v0.075: Xor-Next — в верхней панели, виден всегда; без шаблона бледный.
  { const g = ptGroup('Шаблон'), e = $('bXor2'), b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b'; b.dataset.n = 'bXor2';
    const mark = document.createElement('i'); mark.style.backgroundImage = icon(e, 'steps'); b.append(mark); b.onclick = () => e.click();
    toolSync.push(() => { b.title = tip(e) + (e.disabled ? ' · сначала выбери шаблон' : ''); b.disabled = e.disabled; }); g.append(b);
    // v0.091: «Сохранить» и «Цвет» выбранной фигуры — из «Сведений» сюда же, рядом с Xor-Next; без шаблона бледные.
    for (const [id, kind] of [['bTemplateQuickSave', 'save'], ['bTemplateColour', 'colour']]) {
      const e = $(id), b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b'; b.dataset.n = id;
      const mark = document.createElement('i'); mark.style.backgroundImage = icon(e, kind); b.append(mark); b.onclick = () => e.click();
      toolSync.push(() => { b.title = tip(e) + (e.disabled ? ' · сначала выбери шаблон' : ''); b.disabled = e.disabled; }); g.append(b); } }
  // v0.062: запись видео — на холсте отдельной группой.
  { const gRec = ptGroup('Видео'), e = $('bRec'), b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b'; b.dataset.n = 'bRec';
    const mark = document.createElement('i'); mark.style.backgroundImage = icon(e, 'record'); b.append(mark); b.onclick = () => e.click();
    toolSync.push(() => { b.title = tip(e); b.classList.toggle('on', e.matches('[aria-pressed="true"]')); }); gRec.append(b); }
  // v0.056: каждая группа в своей рамке; значки подписаны через один — сверху и снизу.
  {const e=$('bGif'),b=document.createElement('button');b.type='button';b.className='pt-b';b.dataset.n='bGif';const mark=document.createElement('i');mark.style.backgroundImage=icon(e,'record');b.append(mark);b.onclick=()=>e.click();toolSync.push(()=>{b.title=tip(e);b.disabled=e.disabled;b.classList.toggle('on',e.getAttribute('aria-pressed')==='true');});tools.querySelector('[data-n="bRec"]').parentElement.append(b);}
  const ptNames = { viewOverlay_contours:'Контуры',viewOverlay_digits:'Цифры',crossMirror:'Зеркала крестов',crossMirrorMode:'Слева → вправо',crossMirrorSector:'Сектор А1',crossLabels:'Секторы креста', lineMeasures:'Размеры', fixMirror:'Зеркало ↑', fixFold:'Загиб', fixFoldV:'Загиб Верт', fixDragK:'Сдвиг кадром', fixAxis:'Ось: ход', fixCross:'Точка встречи', sawFull:'Пила полная', rowLab:'Подписи', vtxFlash:'Вспышка', heat:'Тепло',   // v0.329: «Вид» — стандартной ширины, названия короче
    sectors:'Секторы', areas:'Площади', areaFreeze:'Заморозка', ovlStep:'Наложение', ovlPos:'Сдвиг G', ovlH0:'Шаг 8', ovlReset:'Сброс налож.', ovlFreeze:'Фиксировать', ovlAlpha:'Видимость 50%', ovlOriginal:'Оригинал', ovlCenter:'По оси', saw:'Пила', fixLock:'Замок ↔', fixWide:'Во всю ширину', fixRot:'Вывернутое', fixLow:'Зеркало ↓', fixDown:'Сверху вниз', fixLowOut:'Наружу', mirCol:'Зерк. все цвета', mirOp:'Зерк. копия', px_b:'Синие', px_r:'Красные', px_y:'Жёлтые', px_k:'Чёрные', px_w:'Белые', bReset:'Всё поле', clrPaint:'Окраска', clrMirrors:'Зеркала', clrAxes:'Все оси', clrSel:'Выделение', bFill:'Заливка', bAutoVertical:'Столбы', bPaintMid:'Центр', midBox:'1 · 0 · ⇔', bAutoAll:'Авто', bPaintMeet:'Точка', bPaintAxis:'ТочкаОсь', bThirds:'Трети', bTriTop:'▼ ← верх', meetGrow:'Рост', meetCol:'Цвет', bFillGrow:'Рост', fillMirror:'Зеркало', bFillUndo:'Отмена', bFillRedo:'Повтор', bFillClear:'Стереть', bPaintNew:'С нуля', triangleMapSource:'Карта 1093', triangleMapAxes:'Оси карты', triangleMapMask:'Маска узора', triangleMapMirror:'Зеркала ▼', autoAxes:'Автооси ▼', autoAxesPaint:'Автоокраска', sym:'Симметрия', symTriangles:'Тотемы', bTriangleAxes:'Оси пустот', bFrameWindow:'Кадр отдельно', symV:'Шахм ↕', symH:'Шахм ↔', symD:'Шахм ╲╱', symPlainV:'Оси ↕', symPlainH:'Оси ↔', symPlainD:'Оси ╲╱', bAxisLine:'Своя ось', bAxisMirror:'Вниз', bAxisXor:'Хор', bAxisLinesClear:'Убрать', bRuler:'Линейка', col:'Цвета', bits:'Биты', digits:'Цифры', digitsOnly:'Только цифры', cellInk:'Грани', geomCenter:'Геоцентр', fixLines:'Застыло', bFoldCompare:'Сгиб', bFoldHorizontal:'Свёртка ↔', bFoldVertical:'Свёртка ↕', noband:'Без полос', outline:'Обводка', midCol:'Центр', romb0:'Ромб 0', romb1:'Ромб 1', romb2:'Обе', zTop:'Верх', bRec:'Запись', bGif:'GIF', bXor2:'Xor-Next', bTemplateQuickSave:'Сохранить', bTemplateColour:'Перекрасить', viewCycle:'Виды поля', c_digitOneColour:'Цифра 1', c_digitZeroColour:'Цифра 0', c_bitOneColour:'Клетка 1', c_bitZeroColour:'Клетка 0', fontCycle:'Шрифт', sizeCtl:'Размер', midOneOn:'Центр 1', midZeroOn:'Центр 0', midWide:'⇔ 2-й уровень' };
  // v0.774: пункты списка «Вид» раскрываются сразу внутри группы «Виды поля», без вложенной кнопки.
  const viewModeButtons=new Map();
  for(const option of [...viewSelect.options].filter(o=>!o.hidden&&!o.disabled&&['col','bits','rgbNeighbours'].includes(o.value))){
    const [kind,description]=viewIcons[option.value]||['eye',option.title||option.textContent],id='viewMode_'+option.value;
    ptNames[id]=VIEW_SHORT[option.value]||option.textContent.trim();
    const b=ptBtn(id,kind,viewSelect,()=>{if(viewSelect.value===option.value)return;viewSelect.value=option.value;viewSelect.dispatchEvent(new Event('change',{bubbles:true}));rail.refresh();placeTools();});
    b.dataset.viewMode=option.value;b.title=description;b.setAttribute('aria-label',description);gModes.append(b);viewModeButtons.set(option.value,b);
    toolSync.push(()=>{const selected=viewSelect.value===option.value;b.hidden=option.hidden||option.disabled;b.classList.toggle('on',selected);b.classList.toggle('gz-on',selected);b.setAttribute('aria-pressed',String(selected));});
    if(option.value==='rgbNeighbours')for(const [key,label,kind]of [['contours','Контуры','corners'],['digits','Цифры','steps']]){
      const probe=document.createElement('button');probe.title=label;const overlay=ptBtn('viewOverlay_'+key,kind,probe,()=>{window.mayViewOverlay?.toggle(key);rail.refresh();placeTools();});
      overlay.dataset.viewMode='overlay-'+key;overlay.dataset.viewOverlay=key;overlay.title=key==='contours'?'Контуры битов поверх выбранного вида':'Цифры 0/1 поверх выбранного вида';overlay.setAttribute('aria-label',overlay.title);gModes.append(overlay);
      toolSync.push(()=>{const active=!!window.mayViewOverlay?.get(key);overlay.classList.toggle('on',active);overlay.classList.toggle('gz-on',active);overlay.setAttribute('aria-pressed',String(active));});
    }
  }
  // v0.073: значки заменены обычными длинными кнопками, как в меню: значок + название, по две строки в группе.
  // «Запись» и «Цвет» остаются маленькими, с подписью сверху.
  const longGroups=new Set(['Точка Ось','Правка','Очистка','Оси','Виды поля','Вид','Зеркала','Шаблон']);
  for (const g of tools.querySelectorAll('.pt-g'))if(longGroups.has(g.querySelector('.pt-l').textContent))g.classList.add('pt-long');
  for (const row of tools.querySelectorAll('.pt-r')) [...row.children].forEach((b, k) => {
    if (b === animatrixHost || b.id === 'lg' || b.classList.contains('may-vis-triple') || b.classList.contains('synthesis-button') || b.classList.contains('synthesis-info')) return;   // Custom controllers already own their labels.
    if (b.classList.contains('pt-b') && b.dataset.n !== 'bRec') {
      b.classList.add('gz-hx'); b.querySelector('i').classList.add('gz-ic');
      const nm = document.createElement('span'); nm.className = 'gz-nm'; nm.textContent = ptNames[b.dataset.n] || ''; b.append(nm); return; }
    const t = document.createElement('b'); t.className = 'pt-t up'; t.textContent = b.dataset.n ? (ptNames[b.dataset.n] || '') : 'Цвет'; b.append(t); });
  // v0.063: панель значков — в шапке, рядом с «Что это такое?», а не поверх холста.
  tools.insertBefore(gHistory.parentElement,gView.parentElement);
  // v0.103: «Вид» в шапке — компактно, в три ряда; цвета цифр и «показ строк» — сами поля, столбиком в конце группы
  gView.parentElement.classList.add('pt-view'); gMir.parentElement.classList.add('pt-view');
  { const done = b => { b.classList.add('gz-hx'); b.querySelector('i')?.classList.add('gz-ic'); const nm = document.createElement('span'); nm.className = 'gz-nm'; nm.textContent = ptNames[b.dataset.n] || ''; b.append(nm); return b; };   // эти встают после общей раздачи надписей
    for (const [id, title] of [['digitOneColour', 'Цвет цифры 1'], ['digitZeroColour', 'Цвет цифры 0'], ['bitOneColour', 'Цвет клетки 1'], ['bitZeroColour', 'Цвет клетки 0']]) {
      const b = ptBtn('c_' + id, 'colour', $(id), null), d = dotIn(b, id, title); b.onclick = () => d.click(); b.title = title + ' · щелчок — палитра'; gView.append(done(b)); }
    Object.assign(ptNames, { excelZeroColour: '0 Excel', excelZeroAuto: 'Цвет авто' });
    const paletteSource = document.createElement('span');
    const excelZero = done(ptBtn('excelZeroColour', 'colour', paletteSource, () => window.mayExcelDigits?.next()));
    const excelAuto = done(ptBtn('excelZeroAuto', 'reset', paletteSource, () => window.mayExcelDigits?.reset()));
    excelZero.querySelector('.gz-nm').dataset.userLabel = '';
    excelAuto.querySelector('.gz-nm').dataset.userLabel = '';
    const excelSwatch = document.createElement('span');
    excelSwatch.className = 'pt-dot';
    excelSwatch.setAttribute('aria-hidden', 'true');
    excelZero.append(excelSwatch);
    let paletteTitle = '';
    const syncExcelDigits = () => {
      const palette = window.mayExcelDigits?.get();
      const active = !!palette?.on;
      excelZero.disabled = !palette;
      excelAuto.disabled = !active;
      excelZero.classList.toggle('on', active);
      excelZero.classList.toggle('gz-on', active);
      excelZero.setAttribute('aria-pressed', String(active));
      const subject = palette?.background ? 'Цвет фона клетки 0' : 'Цвет цифры 0';
      const title = (active ? subject + ' — ' + palette.name + '. ' : subject + ' выбирается автоматически. ') + 'Щелчок выбирает следующий цвет.';
      const autoTitle = 'Вернуть автоматический ' + subject.toLowerCase();
      excelAuto.title = autoTitle;
      excelAuto.setAttribute('aria-label', autoTitle);
      if (paletteTitle !== title) {
        paletteTitle = title;
        excelZero.title = title;
        excelZero.setAttribute('aria-label', title);
      }
      excelSwatch.style.visibility = active ? '' : 'hidden';
      excelSwatch.style.backgroundColor = active ? palette.color : '';
    };
    toolSync.push(syncExcelDigits);
    addEventListener('may-excel-digits-change', syncExcelDigits);
    addEventListener('may-animatrix-change', syncExcelDigits);
    syncExcelDigits();
    gView.append(excelZero, excelAuto);
    const fnt = $('digitFont'), fb = ptBtn('fontCycle', 'steps', fnt, () => { fnt.selectedIndex = (fnt.selectedIndex + 1) % fnt.options.length; fnt.dispatchEvent(new Event('change', { bubbles: true })); });
    fb.oncontextmenu = ev => { ev.preventDefault(); const n = fnt.options.length; fnt.selectedIndex = (fnt.selectedIndex - 1 + n) % n; fnt.dispatchEvent(new Event('change', { bubbles: true })); };
    toolSync.push(() => { const t = fnt.selectedOptions[0]?.textContent || '', sh = { mono: 'Моно', sans: 'Без засечек', serif: 'С засечками' }[fnt.value] || t; fb.title = 'Шрифт цифр: ' + t + ' · щелчок — следующий, правый — предыдущий'; const nm = fb.querySelector('.gz-nm'); if (nm && nm.textContent !== sh) nm.textContent = sh; }); gView.append(done(fb));
    const sz = $('digitSize'), szSet = d => { const v = Math.max(+sz.min, Math.min(+sz.max, (+sz.value || 80) + d * (+sz.step || 5))); if (v === +sz.value) return; sz.value = v; fire(sz); };
    const sb = ptBtn('sizeCtl', 'plus', sz, () => szSet(1)); sb.oncontextmenu = ev => { ev.preventDefault(); szSet(-1); }; sb.addEventListener('wheel', ev => { ev.preventDefault(); szSet(ev.deltaY < 0 ? 1 : -1); }, { passive: false });
    toolSync.push(() => { const t = 'Цифры ' + sz.value + ' %'; sb.title = 'Размер цифр в клетке · щелчок — больше, правый — меньше, колесо'; const nm = sb.querySelector('.gz-nm'); if (nm && nm.textContent !== t) nm.textContent = t; }); gView.append(done(sb));
  }
  // The engine owns all parity settings; this adapter keeps only DOM references.
  function installParityMenu(parent){
    const describe=(node,text)=>{node.title=text;node.setAttribute('aria-label',text);};
    const api=()=>window.mayParity,refresh=()=>{sync();rail.refresh();placeTools();};
    const command=(label,help,run)=>{const b=document.createElement('button');b.type='button';b.className='gz-hx';
      const text=document.createElement('span');text.className='gz-nm';text.textContent=label;b.append(text);describe(b,help);
      b.addEventListener('click',event=>{event.stopPropagation();if(!b.disabled)run();});return b;};
    const pressed=(node,on)=>{node.classList.toggle('gz-on',on);node.setAttribute('aria-pressed',String(on));};
    const pairs=[],popups=[];
    const pair=(axis,index,title,prefix,keys)=>{
      const row=document.createElement('div');row.className='gz-hx gz-pair gz-split may-segments may-independent-selector may-parity-pair';row.setAttribute('role','group');
      // Only the two native buttons take focus; the common outline pass must keep this a group.
      row.dataset.mayStandardKey='1';
      describe(row,title+' — чётные и нечётные независимо; исходные биты неизменны.');
      const parts=['even','odd'].map((key,i)=>{const part=document.createElement('button');part.type='button';part.className='gz-half gz-h'+i;
        part.textContent=prefix+' '+['Чёт','Нечёт'][i];describe(part,title+' — '+['чётные','нечётные'][i]+'. Показать или скрыть независимо. Исходные биты неизменны.');
        part.addEventListener('click',event=>{event.stopPropagation();const value=api()?.get()||{},level=(value[{rows:'rowLevels',cells:'cellLevels',cols:'colLevels'}[axis]]||[])[index-1];
          if(index===0)api()?.set(keys[i],value[keys[i]]===false);else api()?.setLevel(axis,index,key,level?.[key]===false);refresh();});row.append(part);return part;});
      const cycle=document.createElement('button');cycle.type='button';cycle.className='may-parity-cycle';cycle.dataset.parityAction='cycle-'+axis+'-'+index;
      describe(cycle,title+' — по кольцу: только чётные → только нечётные → только чётные. Если видны оба или скрыты оба, первое нажатие оставляет только чётные. Исходные биты неизменны.');
      const ns='http://www.w3.org/2000/svg',svg=document.createElementNS(ns,'svg');svg.setAttribute('viewBox','0 0 18 24');svg.setAttribute('aria-hidden','true');
      const edge=document.createElementNS(ns,'polygon');edge.setAttribute('points','9,1 17,12 9,23 1,12');edge.setAttribute('class','may-parity-cycle-edge');
      const arrow=document.createElementNS(ns,'path');arrow.setAttribute('d','M6 15a4 4 0 1 0-1-5M3 7v4h4');arrow.setAttribute('class','may-parity-cycle-arrow');svg.append(edge,arrow);cycle.append(svg);
      cycle.addEventListener('click',event=>{event.stopPropagation();api()?.cycle(axis,index);refresh();});row.append(cycle);
      return {row,parts,axis,index,keys};
    };
    for(const [axis,title,prefix,keys]of [['cells','Клетки','Кл',['cellsEven','cellsOdd']],['rows','Строки','Стр',['rowsEven','rowsOdd']],['cols','Столбцы','Стл',['colsEven','colsOdd']]]){
      const item=pair(axis,0,title,prefix,keys);item.row.dataset.n='parity'+{cells:'Cells',rows:'Rows',cols:'Cols'}[axis];pairs.push(item);parent.append(item.row);
    }
    const fillHelp='Заполнение пустот скрытых строк копиями ближайшей видимой строки. Исходные биты неизменны.';
    const fill=command('Заполнить пустоты',fillHelp,()=>{api()?.set('rowFill',(api()?.get().rowFill||'none')==='none'?'above':'none');refresh();});fill.dataset.n='parityRowFill';parent.append(fill);
    for(const [axis,title,levelKey,prefix]of [['rows','Строки','rowLevels','Стр'],['cells','Клетки','cellLevels','Кл']]){
      const help='Вложенная чётность: '+title.toLowerCase()+'. Каждый следующий уровень заново нумерует и фильтрует только оставшиеся после предыдущего уровня элементы. Исходные биты неизменны.';
      const owner=command(prefix+' вложенно',help,()=>{});owner.dataset.n='parity'+(axis==='rows'?'Rows':'Cells')+'Levels';owner.dataset.listTitle=prefix+' вложенно';
      owner.setAttribute('aria-haspopup','true');owner.setAttribute('aria-expanded','false');
      const popup={owner,axis,levelKey,list:null,signature:'',pairs:[]};popups.push(popup);
      const options=()=>{const levels=api()?.get()[levelKey]||[];return [{name:'Добавить уровень'},...levels.flatMap((_,i)=>[{name:'Уровень '+(i+2)},{name:'Убрать уровень '+(i+2)}])];};
      const draw=list=>{
        popup.list=list;list.classList.add('may-button-options');owner.setAttribute('aria-expanded','true');const levels=api()?.get()[levelKey]||[],signature=String(levels.length);
        if(popup.signature!==signature||!list.querySelector('[data-parity-action]')){
          const focused=list.contains(document.activeElement)?document.activeElement.dataset.parityAction:null;
          list.replaceChildren();popup.pairs=[];popup.signature=signature;
          const add=command('+ Уровень','Добавить следующий уровень чётности '+title.toLowerCase()+'. Чётные и нечётные изначально включены. '+help,()=>{api()?.addLevel(axis);refresh();});add.dataset.parityAction='add';list.append(add);
          levels.forEach((_,i)=>{const index=i+1,item=pair(axis,index,title+' — уровень '+(index+1),String(index+1),null);popup.pairs.push(item);
            item.parts.forEach((part,j)=>part.dataset.parityAction='level-'+index+'-'+j);list.append(item.row);
            const remove=command('− Уровень '+(index+1),'Убрать уровень '+(index+1)+' чётности '+title.toLowerCase()+'. Остальные уровни сохраняются.',()=>{api()?.removeLevel(axis,index);refresh();});remove.dataset.parityAction='remove-'+index;list.append(remove);
          });
          if(focused)([...list.querySelectorAll('[data-parity-action]')].find(n=>n.dataset.parityAction===focused)||add).focus();
          [...list.children].forEach((row,i)=>{row.style.gridRow=String(i+1);row.style.gridColumn='1';});
        }
        popup.pairs.forEach(item=>item.parts.forEach((part,i)=>pressed(part,levels[item.index-1]?.[i?'odd':'even']!==false)));
      };
      popup.draw=draw;
      ZerkGrozd.listHover(owner,{options,after:refresh,color:()=>getComputedStyle(owner).getPropertyValue('--c').trim()||'#7cbcff',host:()=>owner.closest('.pt-g')||document.body,col:()=>owner.closest('.pt-col,.pt-r'),placement:'right',placed:draw,
        closed:()=>{popup.list=null;owner.setAttribute('aria-expanded','false');}});
      owner.addEventListener('keydown',event=>{if(event.key==='ArrowDown'){event.preventDefault();owner.click();popup.list?.querySelector('button')?.focus();}});
      parent.append(owner);
    }
    function sync(){const value=api()?.get()||{};
      pairs.forEach(item=>item.parts.forEach((part,i)=>pressed(part,value[item.keys[i]]!==false)));
      const fillOn=(value.rowFill||'none')!=='none';describe(fill,fillHelp+' Сейчас '+(fillOn?'включено. Нажать — выключить.':'выключено. Нажать — включить.'));pressed(fill,fillOn);
      for(const popup of popups){pressed(popup.owner,(value[popup.levelKey]||[]).length>0);if(popup.list?.isConnected)popup.draw(popup.list);}
    }
    toolSync.push(sync);sync();
  }
  installParityMenu(gView);
  // Contour selectors forward only to retained controls; source handlers own persistence/rendering.
  function contourSelector(id,title,choices){
    const source=$(id);if(!source)return;
    const unavailable=()=>!!source.disabled||!window.mayViewOverlay?.get('contours');
    const row=document.createElement('div');row.className='gz-hx gz-pair may-segments '+(choices.length===3?'gz-split3 may-mirror-three':choices.length===4?'gz-split4':'gz-split');row.dataset.n=id;row.title=title;row.setAttribute('role','group');row.setAttribute('aria-label',title);
    const parts=choices.map(([value,label,help],i)=>{const part=document.createElement('span');part.className='gz-half gz-h'+i;part.textContent=label;part.title=help;part.setAttribute('aria-label',help);part.setAttribute('role','button');part.tabIndex=0;
      part.addEventListener('click',event=>{event.stopPropagation();if(unavailable()||source.value===value)return;source.value=value;source.dispatchEvent(new Event('change',{bubbles:true}));rail.refresh();placeTools();});
      part.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();if(!unavailable())part.click();}});row.append(part);return part;});
    const sync=()=>{const disabled=unavailable();row.inert=disabled;row.setAttribute('aria-disabled',String(disabled));
      parts.forEach((part,i)=>{const on=source.value===choices[i][0];part.classList.toggle('gz-on',on);part.setAttribute('aria-pressed',String(on));part.setAttribute('aria-disabled',String(disabled));part.toggleAttribute('disabled',disabled);part.tabIndex=disabled?-1:0;});};
    toolSync.push(sync);sync();
    // v0.817: выбор контуров — под кнопкой «Контуры» в группе «Виды поля» (автор: «перемести под Контуры в Вид поля»).
    const anchor=gModes.querySelector('[data-view-overlay="contours"]');if(anchor)anchor.after(row);else gModes.append(row);
  }
  contourSelector('bitContourMode','Контуры битов: способ обводки',[
    ['single','Общ','Общий контур всех битов первым собственным цветом.'],
    ['same','Равн','Контуры одинаковых битов антицветом; между разными битами обводки нет.'],
    ['double','Двойн','Контуры одинаковых битов антицветом; между разными — две полосы, каждая со стороны своего бита.'],
    ['directional','1/0','Одна линия: между разными соседними битами слева и справа — цвет 1, между разными строками сверху и снизу — цвет 0. Между одинаковыми: 1–1 цвет 0, 0–0 цвет 1; граница всегда есть. На пересечении приоритет межстрочной линии.']
  ]);
  contourSelector('bitContourColours','Цвета контуров: авто или свои; общий контур всегда первым собственным цветом',[
    ['auto','Авто','Для Равн/Двойн — цвет противоположного бита. Для ↔1↕0 — антицвет между одинаковыми; между разными цвет 1 в строке и 0 между строками. Общий контур использует первый собственный цвет.'],
    ['custom','Свои','Собственные цвета из двух кружков: первый 0, второй 1. В ↔1↕0 это цвета линий по правилу 1–1 → 0, 0–0 → 1; в Равн/Двойн — контур своего бита. Общий контур использует первый.']
  ]);
  // v0.226: «и эту раздели в 2, отдели фоном или вложенностью, сделай по темам» — список «Вида» в два столбца (.pt-col), в них блоки по темам
  // своим фоном (.pt-sec, тема — в подсказке блока): слева — как выглядит поле, справа — «Застыло», зеркала и пиксели по цвету.
  // У блока поля 2 px сверху и снизу и нет зазора между блоками — шаг рядов (кнопка + зазор 4 px) тот же, зубцы рамки (zig) — против остриёв кнопок.
  // Independent effects share the last standard row of Field View.
  {const pair=document.createElement('div');pair.className='gz-hx gz-pair gz-split may-view-effects';pair.dataset.n='viewEffects';pair.setAttribute('role','group');pair.setAttribute('aria-label','Вспышка и тепло');
    for(const [i,n]of ['vtxFlash','heat'].entries()){const e=gView.querySelector('[data-n="'+n+'"]');if(!e)continue;e.classList.remove('pt-b','gz-hx');e.classList.add('gz-half','gz-h'+i);pair.append(e);}if(pair.children.length){gModes.append(pair);toolSync.push(()=>{for(const e of pair.children){const on=e.classList.contains('on');e.classList.toggle('gz-on',on);e.setAttribute('aria-pressed',String(on));}});}}
  function installHeatChoices(parent){
    const anchor=parent.querySelector('[data-n="viewEffects"]');if(!anchor)return;
    const describe=(node,text)=>{node.title=text;node.setAttribute('aria-label',text);};
    const api=()=>window.mayHeat,readMode=()=>api()?.getMode?.()||'all';
    const row=document.createElement('div');row.className='gz-hx gz-pair gz-split gz-split4 may-segments';row.dataset.n='heatMode';row.setAttribute('role','group');describe(row,'Какие биты окрашивать теплом');
    const choices=[['all','Все','Окрашивать теплом все биты'],['one','1','Окрашивать теплом только единицы'],['zero','0','Окрашивать теплом только нули'],['alternate','1↔0','Поочерёдно окрашивать единицы и нули через заданное число кадров']];
    const parts=choices.map(([mode,label,help],i)=>{const part=document.createElement('button');part.type='button';part.className='gz-half gz-h'+i;part.textContent=label;describe(part,help);part.onclick=event=>{event.stopPropagation();if(part.disabled)return;api()?.setMode?.(mode);sync();placeTools();};row.append(part);return part;});
    const box=document.createElement('div');box.className='gz-hx gz-control gz-val may-standard';box.dataset.n='heatPeriod';describe(box,'Период чередования нагрева единиц и нулей: от 1 до 64 кадров; действует в режиме 1↔0');
    const input=document.createElement('input');input.type='range';input.id='mayHeatPeriod';input.min='1';input.max='64';input.step='1';input.setAttribute('aria-label','Период чередования нагрева, кадров');
    const middle=document.createElement('label');middle.className='gz-mid';middle.htmlFor=input.id;const output=document.createElement('output');output.htmlFor=input.id;middle.append(input,output);
    const period=()=>Math.max(1,Math.min(64,Math.round(Number(api()?.getPeriod?.())||1)));
    const change=value=>{if(input.disabled)return;api()?.setPeriod?.(Math.max(1,Math.min(64,Math.round(Number(value)||1))));sync();};
    input.addEventListener('input',()=>change(input.value));
    const arrows=[-1,1].map(delta=>{const button=document.createElement('button');button.type='button';button.className='gz-a';const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(glyph.namespaceURI,'path');glyph.classList.add('may-control-chevron');glyph.setAttribute('viewBox','0 0 24 24');glyph.setAttribute('aria-hidden','true');path.setAttribute('d',delta<0?'M14 7L9 12 14 17':'M10 7L15 12 10 17');glyph.append(path);button.append(glyph);describe(button,delta<0?'Уменьшить период чередования нагрева на один кадр':'Увеличить период чередования нагрева на один кадр');
      let repeated=false,timer=0;const step=()=>{if(!button.disabled)change(period()+delta);};button.onclick=event=>{if(!repeated||!event.detail)step();repeated=false;};
      button.addEventListener('pointerdown',event=>{
        if(event.button!==0||button.disabled)return;
        repeated=false;clearTimeout(timer);
        const listeners=new AbortController();
        const stop=()=>{clearTimeout(timer);listeners.abort();};
        const again=()=>{
          if(button.disabled){stop();return;}
          repeated=true;step();timer=setTimeout(again,80);
        };
        timer=setTimeout(again,350);
        for(const name of ['pointerup','pointercancel','blur'])addEventListener(name,stop,{signal:listeners.signal});
      });return button;});
    box.append(arrows[0],middle,arrows[1]);const frame=MayatnikHeatPeriodControl.attach(box,arrows[0],middle,arrows[1],input,output);
    const hold=document.createElement('button');
    hold.type='button';
    hold.className='pt-b gz-hx';
    hold.dataset.n='heatHoldZero';
    const name=document.createElement('span');
    name.className='gz-nm';
    name.textContent='Только при 1';
    hold.append(name);
    describe(hold,'Расчёт тепла: на нуле сохранить уровень. При переходе 0→1 прибавить ступень, при 1→1 убавить.');
    hold.onclick=()=>{if(hold.disabled)return;api().setHoldZero(!api().holdsZero());sync();};
    anchor.after(row,box,hold);
    function sync(){
      const enabled=api()?.holdsZero?.()===true;
      hold.classList.toggle('on',enabled);
      hold.setAttribute('aria-pressed',String(enabled));
      const active=api()?.get?.()===true&&api()?.available?.()!==false;hold.disabled=!active;hold.classList.toggle('gz-off-dis',!active);hold.setAttribute('aria-disabled',String(!active));row.classList.toggle('gz-off-dis',!active);row.setAttribute('aria-disabled',String(!active));
      const mode=readMode(),available=active&&typeof api()?.setMode==='function';parts.forEach((part,i)=>{const on=mode===choices[i][0];part.classList.toggle('gz-on',on);part.setAttribute('aria-pressed',String(on));part.disabled=!available;part.setAttribute('aria-disabled',String(!available));});
      const disabled=!active||mode!=='alternate'||typeof api()?.setPeriod!=='function';box.classList.toggle('gz-off-dis',disabled);box.setAttribute('aria-disabled',String(disabled));input.disabled=disabled;arrows.forEach(button=>button.disabled=disabled);const value=String(period());if(input.value!==value)input.value=value;if(output.textContent!==value)output.textContent=value;frame.sync();}
    toolSync.push(sync);sync();
  }
  installHeatChoices(gModes);
  {
    const api=window.mayKraftShadows,help='Тени Kraftwerk: светлый кант и тёмная тень видимых единиц';
    const probe=document.createElement('button');probe.title=help;
    const b=ptBtn('kraftShadows','copy',probe,()=>{api.toggle();placeTools();});
    b.classList.add('gz-hx');b.querySelector('i').classList.add('gz-ic');
    const label=document.createElement('span');label.className='gz-nm';label.textContent='Тени';label.dataset.userLabel='';b.append(label);
    gModes.append(b);
    toolSync.push(()=>{
      const available=api.available(),on=available&&api.get();
      b.disabled=!available;b.classList.toggle('on',on);b.classList.toggle('gz-on',on);
      b.setAttribute('aria-pressed',String(on));
      b.title=available?help:help+' · для плоского поля на процессоре';
      b.setAttribute('aria-label',b.title);
    });
  }
  {
    const api=window.mayStaggeredGrid;
    const variants=[
      ['staggeredGrid','Встык',false,'Квадратные биты встык. Каждый второй ряд сдвинут на половину бита. Если в строке заняты обе решётки, вид сохраняет все столбцы.'],
      ['staggeredBlocks','Встык 2×2',true,'Каждый бит занимает четыре клетки с одинаковым значением. Ряды треугольника выровнены по общей оси.']
    ];
    for(const [id,name,blocks,help] of variants){
      const probe=document.createElement('button');probe.title=help;
      const b=ptBtn(id,'grid4',probe,()=>{api.toggle(blocks);placeTools();});
      b.classList.add('gz-hx');b.querySelector('i').classList.add('gz-ic');
      const label=document.createElement('span');label.className='gz-nm';label.textContent=name;label.dataset.userLabel='';b.append(label);
      gModes.append(b);
      toolSync.push(()=>{
        const available=api.available(),on=api.get()&&api.blocks()===blocks;
        b.disabled=!available;b.classList.toggle('on',on);b.classList.toggle('gz-on',on);
        b.setAttribute('aria-pressed',String(on));
        b.title=available?help:help+' Доступно в плоских видах «Биты», «Цвет» и «RGB-соседи».';
        b.setAttribute('aria-label',b.title);
      });
    }
  }
  { const owner=gModes.querySelector('[data-view-overlay="contours"]'),mode=gModes.querySelector('[data-n="bitContourMode"]'),colours=gModes.querySelector('[data-n="bitContourColours"]');
    if(owner&&mode&&colours){const group=document.createElement('div');group.className='may-contours-group';group.setAttribute('role','group');group.setAttribute('aria-label','Контуры: включение, способ обводки и цвета');
      const frame=document.createElementNS('http://www.w3.org/2000/svg','svg');frame.classList.add('may-contours-frame');frame.setAttribute('viewBox','0 0 124 80');frame.setAttribute('aria-hidden','true');frame.innerHTML='<path d="M14 1H110L123 14 117 27 123 40 117 53 123 66 110 79H14L1 66 7 53 1 40 7 27 1 14Z"/>';
      owner.before(group);group.append(frame,owner,mode,colours);
    }
  }
  { const VIEW_COLS = [
       [['Показ поля', '#7cbcff', ['lg', 'parityCells', 'parityRows', 'parityCols', 'parityRowFill', 'parityRowsLevels', 'parityCellsLevels', 'noband', 'outline', 'geomCenter', 'rowLab']],
       ['Сгиб и свёртки', '#73e4a5', ['bFoldCompare', 'bFoldHorizontal', 'bFoldVertical']],
       ['Цифры и клетки', '#ffd35b', ['c_digitOneColour', 'c_digitZeroColour', 'c_bitOneColour', 'c_bitZeroColour', 'excelZeroColour', 'excelZeroAuto', 'fontCycle', 'sizeCtl']]],
      [['«Застыло» и Зеркало ↑', '#b48cff', ['fixLines', 'fixCross', 'lineMeasures', 'sawFull', 'sectors', 'areas', 'fixMirror', 'fixDown', 'fixFold', 'fixFoldV', 'fixAxis', 'fixLock', 'fixWide', 'fixRot', 'fixDragK']],
       ['Зеркало ↓', '#ff87cf', ['fixLow', 'fixLowOut']],
       ['Все зеркала: цвет и наложение', '#ff9b50', ['mirCol', 'mirOp']],
       ['Пиксели по цвету: видны / скрыты', '#e8edf5', ['px_b', 'px_r', 'px_y', 'px_k', 'px_w']]] ];
    const pick = n => n === 'lg' ? $('lg') : n === 'vx' ? gView.querySelector(':scope > .pt-vx') : gView.querySelector(':scope > [data-n="' + n + '"]');
    const cols = VIEW_COLS.map(secs => { const col = document.createElement('div'); col.className = 'pt-col';
      for (const [t, c, ns] of secs) { const s = document.createElement('div'); s.className = 'pt-sec'; s.dataset.t = t; s.style.setProperty('--s', c);   // v0.392: «лишняя подсказка» — название блока не всплывает (было title)
        for (const n of ns) { const e = pick(n); if (e) s.append(e); } if (s.children.length) col.append(s); } return col; });
    const rest = [...gView.children]; if (rest.length) { const s = document.createElement('div'); s.className = 'pt-sec'; s.style.setProperty('--s', '#7cbcff'); s.append(...rest); cols[0].append(s); }   // новая кнопка без темы — в конец «Вида»
    cols[0].classList.add('pt-colv'); gView.append(cols[0]); gMir.append(cols[1]); gView.classList.add('pt-cols'); gMir.classList.add('pt-cols'); }   // v0.238: левый столбец — «Вид», правый — «Зеркала»
  const gAreas = ptGroup('Площади');
  gAreas.parentElement.dataset.k='Площади';gAreas.parentElement.classList.add('may-measure-group');gAreas.parentElement.querySelector('.may-group-title').textContent='МЕРИТЬ';

  for (const n of ['sawFull', 'sectors', 'areas', 'areaFreeze', 'ovlStep', 'ovlPos', 'ovlH0', 'ovlFreeze', 'ovlAlpha', 'ovlOriginal', 'ovlCenter', 'ovlReset', 'lineMeasures']) { const b = tools.querySelector('[data-n=' + n + ']'); if (b) gAreas.append(b); }
  // МАЯ-395/396: these measurements retain their live controls and compact preferences.
  for(const id of ['rowLab','geomCenter']){const node=tools.querySelector('[data-n="'+id+'"]');if(node)gAreas.append(node);}
  try{const key='mayatnik-control-mini-v464',saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved)){const next=new Set(saved);for(const id of ['rowLab','geomCenter'])if(next.has('group:Вид:data:'+id))next.add('group:Площади:data:'+id);if(next.size!==saved.length)localStorage.setItem(key,JSON.stringify([...next]));}}catch(_){}
  function mountMeasureChoices(row,apis=window){
    const doc=row.ownerDocument,moves=[],syncs=[];
    const half=(node,index)=>{node.classList.remove('pt-b','gz-hx');node.classList.add('gz-half','gz-h'+index);};
    const pair=(nodes,id,cls,label)=>{const box=doc.createElement('div');box.className='gz-hx gz-pair gz-split '+cls;box.dataset.n=id;box.setAttribute('role','group');box.setAttribute('aria-label',label);nodes[0].before(box);nodes.forEach((node,i)=>{half(node,i);box.append(node);});return box;};
    const sectors=row.querySelector('[data-n="sectors"]'),areas=row.querySelector('[data-n="areas"]');
    if(sectors&&areas){const box=pair([sectors,areas],'measureMode','may-segments may-measure-choice','Секторы или площади');
      for(const [node,api,other]of [[sectors,'maySectors','mayAreas'],[areas,'mayAreas','maySectors']]){const original=node.onclick;node.onclick=event=>{if(node.disabled)return;const target=apis[other];if(target?.get())target.set(false);original?.call(node,event);sync();};moves.push(['group:Площади:data:'+node.dataset.n,'group:Площади:data:measureMode']);}
      const sync=()=>{for(const [node,api]of [[sectors,'maySectors'],[areas,'mayAreas']]){const on=!!apis[api]?.get();node.classList.toggle('gz-on',on);node.setAttribute('aria-pressed',String(on));}box.classList.toggle('on',!!apis.maySectors?.get()||!!apis.mayAreas?.get());};syncs.push(sync);
    }
    const freeze=row.querySelector('[data-n="areaFreeze"]');
    if(freeze){const reset=doc.createElement('button');reset.type='button';reset.textContent='Сбр';reset.title='Сбросить накопленные границы заморозки';reset.setAttribute('aria-label',reset.title);reset.dataset.n='areaFreezeClear';
      const box=pair([freeze,reset],'areaFreezeControls','may-area-freeze','Заморозка и сброс накопленных границ');moves.push(['group:Площади:data:areaFreeze','group:Площади:data:areaFreezeControls']);
      const sync=()=>{const active=!!apis.mayAreaFreeze?.get();box.classList.toggle('is-active',active);box.classList.toggle('on',active);freeze.classList.toggle('gz-on',active);freeze.setAttribute('aria-pressed',String(active));reset.disabled=!active;reset.tabIndex=active?0:-1;};
      reset.onclick=event=>{event?.stopPropagation();if(reset.disabled)return;apis.mayAreaFreeze?.clear();sync();placeTools();};syncs.push(sync);
    }
    const sync=()=>{for(const run of syncs)run();};sync();toolSync.push(sync);
    try{const key='mayatnik-control-mini-v464',saved=JSON.parse(localStorage.getItem(key)||'[]');if(Array.isArray(saved)){const next=new Set(saved);for(const [from,to]of moves)if(next.has(from))next.add(to);if(next.size!==saved.length)localStorage.setItem(key,JSON.stringify([...next]));}}catch(_){}
    return {sync};
  }
  mountMeasureChoices(gAreas);
  // v0.490 (МАЯ-019): группа — только клиент реестра; настройки не пересчитывают поле и не меняют исходные пиксели.
  function installLayersMenu(api) {
    if(!api)return;
    Object.assign(ptNames,{layerSelect:'Слой',layerVisible:'Виден',layerTint:'Цвет',layerNative:'Родные',layerBack:'Назад',layerFront:'Вперёд',layerCapture:'Копия',layerRemove:'Удалить',layerReset:'Сброс слоя',layerCenter:'По оси'});
    const row=ptGroup('Слои'),group=row.parentElement;group.classList.add('pt-layers');group.dataset.k='Слои';
    const current=()=>api.get(),change=patch=>{const layer=current();if(layer)api.set(layer.id,patch);};
    const caption=(b,text)=>{const label=b.querySelector('.gz-nm');if(label&&label.textContent!==text)label.textContent=text;};
    const describe=(b,text)=>{b.title=text;b.setAttribute('aria-label',text);};
    const command=(id,kind,help,run)=>{const source=document.createElement('button');source.title=help;const b=ptBtn(id,kind,source,()=>{if(!b.disabled)run();});
      b.classList.add('gz-hx');b.querySelector('i')?.classList.add('gz-ic');const label=document.createElement('span');label.className='gz-nm';label.textContent=ptNames[id];b.append(label);describe(b,help);return b;};
    const pair=(left,right)=>{const p=document.createElement('div');p.className='gz-hx gz-pair gz-split may-layer-pair';p.dataset.n=left.dataset.n+'-'+right.dataset.n;
      for(const [i,b]of [left,right].entries()){b.className='gz-half gz-h'+i;p.append(b);}return p;};
    const choose=command('layerSelect','grid4','Выбрать содержательный слой: оригинал, наложение, фиксацию или шаблон.',()=>{});
    choose.onclick=()=>window.MayatnikTemplatePanel?.openTab('layers');choose.setAttribute('aria-controls','mayLayerPane');row.append(choose);
    const visible=command('layerVisible','eye','Показать или скрыть выбранный слой без изменения его исходника.',()=>{const layer=current();if(layer)change({visible:!layer.visible});});row.append(visible);
    const colour=colourInput();
    colour.addEventListener('input',()=>change({tint:colour.value}));
    const tint=command('layerTint','colour','Оттенки выбранного цвета для слоя. Исходные пиксели и родные цвета не переписываются.',()=>{const layer=current();if(!layer)return;colour.value=layer.tint||'#73e4a5';openColourPicker(colour,tint);});
    const native=command('layerNative','reset','Родные цвета выбранного слоя: снять цветовой оттенок.',()=>change({tint:null}));row.append(pair(tint,native));
    const valueControl=(key,label,type)=>{
      const box=document.createElement('div');box.className='gz-hx gz-control gz-val may-layer-value may-standard';box.dataset.n='layer-'+key;describe(box,label);
      const input=document.createElement('input');input.type=type;input.id='mayLayer-'+key;input.setAttribute('aria-label',label);input.step=type==='range'?'1':'any';
      if(type==='range'){input.min='0';input.max='100';box.classList.add('may-layer-opacity');}
      const mid=document.createElement('label');mid.className='gz-mid';mid.htmlFor=input.id;
      const tag=document.createElement('span');tag.className='may-layer-axis';tag.textContent=type==='range'?'':key.toUpperCase();mid.append(tag,input);
      let output=null;if(type==='range'){output=document.createElement('output');output.htmlFor=input.id;mid.append(output);}
      input.addEventListener(type==='range'?'input':'change',()=>{if(input.disabled||input.value.trim()==='')return;const n=Number(input.value);if(Number.isFinite(n))change({[key]:type==='range'?Math.max(0,Math.min(100,n)):n});});
      const arrows=[-1,1].map(delta=>{const b=document.createElement('button');b.type='button';b.className='gz-a';const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(glyph.namespaceURI,'path');glyph.classList.add('may-control-chevron');glyph.setAttribute('viewBox','0 0 24 24');glyph.setAttribute('aria-hidden','true');path.setAttribute('d',delta<0?'M14 7L9 12 14 17':'M10 7L15 12 10 17');glyph.append(path);b.append(glyph);describe(b,label+(delta<0?' — уменьшить на 1':' — увеличить на 1'));
        const step=()=>{const layer=current();if(!layer||b.disabled)return;const n=Number(layer[key])+delta;change({[key]:type==='range'?Math.max(0,Math.min(100,n)):n});};
        let repeated=false,timer=0;b.onclick=event=>{if(!repeated||!event?.detail)step();repeated=false;};
        b.addEventListener('pointerdown',event=>{if(event.button!==0||b.disabled)return;repeated=false;clearTimeout(timer);const again=()=>{repeated=true;step();timer=setTimeout(again,80);};timer=setTimeout(again,350);
          const stop=()=>clearTimeout(timer);addEventListener('pointerup',stop,{once:true});addEventListener('pointercancel',stop,{once:true});});return b;});
      box.append(arrows[0],mid,arrows[1]);const frame=ZerkControlFrame.attach(box,arrows[0],mid,arrows[1],{input,output,valueInThumb:type==='range'});row.append(box);return {box,input,arrows,output,frame};
    };
    const opacity=valueControl('opacity','Видимость выбранного слоя, от 0 до 100 процентов','range'),x=valueControl('x','Сдвиг выбранного слоя X, CSS px','number'),y=valueControl('y','Сдвиг выбранного слоя Y, CSS px','number');
    const center=command('layerCenter','axes','По вертикальной оси оригинала: центрировать выбранное наложение или фиксацию только по X. Y и масштаб сохраняются.',()=>{const layer=current();if(layer?.centerable)api.center(layer.id);});row.append(center);
    const back=command('layerBack','back','Назад: переместить выбранный слой на один уровень ниже.',()=>{const layer=current();if(layer)api.move(layer.id,-1);});
    const front=command('layerFront','forward','Вперёд: переместить выбранный слой на один уровень выше.',()=>{const layer=current();if(layer)api.move(layer.id,1);});row.append(pair(back,front));
    const capture=command('layerCapture','copy','Снимок-копия выбранного слоя: новая самостоятельная фиксация в текущем сеансе.',()=>{const layer=current();if(layer)api.capture(layer.id);});
    const remove=command('layerRemove','cross','Удалить выбранную допустимую копию. Оригинал, наложение и шаблоны не удаляются.',()=>{const layer=current();if(layer?.removable)api.remove(layer.id);});row.append(pair(capture,remove));
    const reset=command('layerReset','reset','Сброс выбранного слоя: родные цвета, видимость 100%, X=0, Y=0 и показать. Остальные слои не меняются.',()=>{const layer=current();if(layer)api.reset(layer.id);});row.append(reset);
    const sync=()=>{
      const layer=current(),layers=api.list(),index=layer?layers.findIndex(item=>item.id===layer.id):-1;
      choose.disabled=!layers.length;for(const b of [visible,tint,native,capture,reset])b.disabled=!layer;
      back.disabled=!layer||index<=0;front.disabled=!layer||index>=layers.length-1;remove.disabled=!layer?.removable;capture.disabled=!layer||layer.capturable===false;colour.disabled=!layer;
      center.disabled=!layer?.centerable;
      const selectedName=layer?.name||'Нет слоёв',label=choose.querySelector('.gz-nm');label.toggleAttribute('data-user-label',layer?.kind==='template');caption(choose,selectedName);describe(choose,'Выбранный слой: '+selectedName+'. Открыть Слои в Библиотеке.');
      visible.classList.toggle('gz-on',!!layer?.visible);visible.setAttribute('aria-pressed',String(!!layer?.visible));caption(visible,layer?.visible?'Виден':'Скрыт');
      tint.classList.toggle('gz-on',!!layer?.tint);native.classList.toggle('gz-on',!!layer&&!layer.tint);tint.setAttribute('aria-pressed',String(!!layer?.tint));native.setAttribute('aria-pressed',String(!!layer&&!layer.tint));
      for(const [key,control]of [['opacity',opacity],['x',x],['y',y]]){control.input.disabled=!layer;for(const arrow of control.arrows)arrow.disabled=!layer;
        if(document.activeElement!==control.input)control.input.value=String(layer?.[key]??(key==='opacity'?100:0));if(control.output)control.output.textContent=(layer?.opacity??100)+'%';control.frame.sync();}
    };
    const unsubscribe=api.subscribe(sync);addEventListener('pagehide',()=>unsubscribe?.(),{once:true});sync();
  }
  installLayersMenu(window.mayLayers);
  window.dispatchEvent(new Event('may-layers-ready'));
  // v0.491 (МАЯ-021): собираем существующие входы ручных инструментов, оставляя экранные ручки и окно Сгиба на прежних местах.
  function installManualAxesMenu(railButtons) {
    const row=ptGroup('Ручные оси');row.parentElement.dataset.k='Ручные оси';
    const ids=['zLines','zVert','zCenterAxis','zHoriz','zDiag','bAxisLine','bAxisMirror','bAxisXor','bAxisLinesClear','bRuler','bFoldCompare'];
    const nodes=new Map(ids.map(id=>[id,railButtons.get(id)||tools.querySelector('[data-n="'+id+'"]')]).filter(([,node])=>node));
    const zoom=railButtons.get('zLines')?.closest('.gz-group');if(zoom)manualLegacyCells.set(zoom.dataset.id,[...zoom.querySelectorAll('.gz-soty > .gz-hx')]);
    const heightFit=railButtons.get('zFitHeight'),widthFit=railButtons.get('zFit');
    if(heightFit&&widthFit){heightFit.dataset.n='zFitHeight';heightFit.dataset.mayPinGroup='zoom';heightFit.dataset.mayPinIndex=String(manualLegacyCells.get('zoom')?.indexOf(heightFit));widthFit.after(heightFit);}
    const moves=[];
    // zSnap остаётся в Масштабе: его прежний номер ячейки меняется, поэтому тоже получает стабильный ключ.
    for(const [id,node]of [...nodes,...(railButtons.has('zSnap')?[['zSnap',railButtons.get('zSnap')]]:[])]){
      const owner=node.closest('[data-id],.pt-g'),group=owner?.dataset.id||owner?.dataset.k||owner?.querySelector(':scope > .pt-l')?.firstChild?.textContent.trim()||'';
      const parent=node.parentElement,peers=manualLegacyCells.get(group)||[...parent.children].filter(n=>n.matches('button,.gz-hx,[role="button"]'));
      const before=node.dataset.n?'group:'+group+':data:'+node.dataset.n:'group:'+group+':parent:'+(parent.id||parent.className)+':slot:'+peers.indexOf(node);
      const after='group:'+(id==='zSnap'?group:'Ручные оси')+':data:'+id;moves.push([before,after]);node.dataset.n=id;
      if(id==='zSnap')continue;
      if(group==='zoom'){node.dataset.mayPinGroup=group;node.dataset.mayPinIndex=String(manualLegacyCells.get(group).indexOf(node));}
      row.append(node);node.style.left=node.style.top='';
    }
    // Сохраняем прежние данные перед переносом мини-состояний; настройки и места исходных групп не переименовываются.
    try{const key='mayatnik-control-mini-v464',raw=localStorage.getItem(key),saved=JSON.parse(raw||'[]');if(Array.isArray(saved)){
      const merged=new Set(saved);for(const [from,to]of moves)if(merged.has(from))merged.add(to);
      if(merged.size!==saved.length){if(!localStorage.getItem('mayatnik-manual-axes-mini-before-v491'))localStorage.setItem('mayatnik-manual-axes-mini-before-v491',raw);localStorage.setItem(key,JSON.stringify([...merged]));}
    }}catch(_){}
    return row;
  }
  function installNAxesMenu(row,api){
    if(!row||!api||row.querySelector('[data-n="nAxesToggle"]'))return;
    Object.assign(ptNames,{nAxesToggle:'N-ось',nAxesRemove:'Удалить N-оси'});
    const describe=(node,text)=>{node.title=text;node.setAttribute('aria-label',text);};
    const command=(id,kind,help,run)=>{const source=document.createElement('button');source.title=help;
      const b=ptBtn(id,kind,source,()=>{if(!b.disabled){run();sync();}});b.classList.add('gz-hx');b.querySelector('i')?.classList.add('gz-ic');
      const label=document.createElement('span');label.className='gz-nm';label.textContent=ptNames[id];b.append(label);describe(b,help);return b;};
    const toggle=command('nAxesToggle','axes','N-ось: щелчок по биту добавляет центральную ось и по N осей с каждой стороны до концов выбранной строки. Прежние наборы сохраняются.',()=>api.toggle());
    const box=document.createElement('div');box.className='gz-hx gz-control gz-val may-layer-value may-standard';box.dataset.n='nAxesCount';
    describe(box,'Число осей N с каждой стороны центральной: от 1 до 64, включая концы строки. Меняет выбранный набор и число осей для следующего набора.');
    const input=document.createElement('input');input.type='number';input.min='1';input.max='64';input.step='1';input.id='mayNAxesCount';input.value='3';input.setAttribute('aria-label',box.title);
    const mid=document.createElement('label');mid.className='gz-mid';mid.htmlFor=input.id;const tag=document.createElement('span');tag.className='may-layer-axis';tag.textContent='N';mid.append(tag,input);
    const change=value=>{const n=Number(value);if(!Number.isFinite(n))return;api.setN(Math.max(1,Math.min(64,Math.round(n))));sync();};
    input.addEventListener('change',()=>{if(input.value.trim())change(input.value);else sync();});
    const arrows=[-1,1].map(delta=>{const b=document.createElement('button');b.type='button';b.className='gz-a';const glyph=document.createElementNS('http://www.w3.org/2000/svg','svg'),path=document.createElementNS(glyph.namespaceURI,'path');glyph.classList.add('may-control-chevron');glyph.setAttribute('viewBox','0 0 24 24');glyph.setAttribute('aria-hidden','true');path.setAttribute('d',delta<0?'M14 7L9 12 14 17':'M10 7L15 12 10 17');glyph.append(path);b.append(glyph);describe(b,delta<0?'Уменьшить число осей на 1':'Увеличить число осей на 1');b.onclick=()=>change((Number(api.get().n)||3)+delta);return b;});
    box.append(arrows[0],mid,arrows[1]);ZerkControlFrame.attach(box,arrows[0],mid,arrows[1],{input});
    const remove=command('nAxesRemove','cross','Удалить выбранный набор N-осей. Остальные наборы сохраняются.',()=>api.removeSelected());
    row.append(toggle,box,remove);
    function sync(){const state=api.get()||{},on=!!state.enabled;toggle.classList.toggle('on',on);toggle.classList.toggle('gz-on',on);toggle.setAttribute('aria-pressed',String(on));
      input.value=String(Math.max(1,Math.min(64,Math.round(Number(state.n)||3))));remove.disabled=state.selectedId==null;
      remove.classList.toggle('gz-off-dis',remove.disabled);remove.setAttribute('aria-disabled',String(remove.disabled));}
    const unsubscribe=api.subscribe?.(sync);addEventListener('pagehide',()=>unsubscribe?.(),{once:true});toolSync.push(sync);sync();
  }
  function installTemplateAxesMenu(row){
    if(!row||row.querySelector('[data-n="templateAxes"]'))return;const doc=row.ownerDocument,win=doc.defaultView,pair=doc.createElement('div');pair.className='gz-hx gz-pair gz-split may-segments may-independent-selector';pair.dataset.n='templateAxes';pair.setAttribute('role','group');pair.setAttribute('aria-label','Ручные оси выбранного шаблона');
    const parts=[['manualV','Верт','Вертикальная ось выбранного шаблона'],['manualH','Гориз','Горизонтальная ось выбранного шаблона']].map(([key,label,title],i)=>{const b=doc.createElement('button');b.type='button';b.className='gz-half gz-h'+i;b.dataset.templateAxis=key;b.textContent=label;b.title=title+' — первое нажатие создаёт обе оси в центре, затем эта половина показывает или скрывает свою ось';b.setAttribute('aria-label',b.title);b.addEventListener('click',()=>{if(b.disabled)return;win.mayTemplateAxes?.toggle(key);sync();rail.refresh();placeTools();});pair.append(b);return b;});
    const operations=doc.createElement('div');operations.className='gz-hx gz-pair gz-split may-segments';operations.dataset.n='templateAxisOperation';operations.setAttribute('role','group');operations.setAttribute('aria-label','Операция поворота шаблона со старой фигурой');
    const operationParts=['xor','and'].map((op,i)=>{const b=doc.createElement('button');b.type='button';b.className='gz-half gz-h'+i;b.dataset.templateOperation=op;b.textContent=op.toUpperCase();b.title='Поворот шаблона: '+op.toUpperCase()+' со старой фигурой. Повтор отключает режим; 0 остаётся занятым битом, пустая клетка отличается от 0';b.setAttribute('aria-label',b.title);b.addEventListener('click',()=>{if(b.disabled)return;win.mayTemplateAxes?.toggleOperation(op);sync();rail.refresh();placeTools();});operations.append(b);return b;});
    function sync(){const api=win.mayTemplateAxes,state=api?.get()||{};for(const b of parts){const on=!!state[b.dataset.templateAxis];b.disabled=!state.enabled;b.setAttribute('aria-disabled',String(b.disabled));b.classList.toggle('gz-on',on);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));}for(const b of operationParts){const on=state.operation===b.dataset.templateOperation;b.disabled=!state.enabled||typeof api?.toggleOperation!=='function';b.setAttribute('aria-disabled',String(b.disabled));b.classList.toggle('gz-on',on);b.classList.toggle('on',on);b.setAttribute('aria-pressed',String(on));}}
    row.append(pair,operations);win.addEventListener('may-template-axes-change',sync);toolSync.push(sync);sync();return pair;
  }
  const manualAxesRow=installManualAxesMenu(railSourceButtons);installTemplateAxesMenu(manualAxesRow);
  installNAxesMenu(manualAxesRow,window.mayNAxes);
  function reconcileAxisMenus(rail,definitions,axisRow,manualRow){
    const box=rail.el.querySelector('.gz-group[data-id="mirrors"]'),definition=definitions.find(g=>g.id==='mirrors');if(!box||!definition)return;
    const narrow=manualLegacyCells.get('mirrors')||[...box.querySelectorAll('.gz-soty > .gz-hx')],wide=[...box.querySelectorAll('.gz-wide > .gz-hx')];
    const keys=['mayMirAxis','mayContour','sym','symV','symH','symD','symBits','symTriangles','bTriangleAxes','symTriangleRows','symRowsRange','symBitsRange','bAxisLine','bAxisMirror','bAxisXor','bAxisLinesClear'];
    const manual=new Set(['bAxisLine','bAxisMirror','bAxisXor','bAxisLinesClear']),moves=[];let ni=0,wi=0;
    definition.items.forEach((item,index)=>{const isWide=['value','list','control','vpair'].includes(item.type),slot=isWide?wi++:ni++,original=(isWide?wide:narrow)[slot],id=keys[index];
      if(!original||index<2)return;const row=manual.has(id)?manualRow:axisRow;if(!row)return;
      const target=row.querySelector('[data-n="'+id+'"]')||original,group=manual.has(id)?'Ручные оси':'Оси';
      const before=original.dataset.n?'group:mirrors:data:'+original.dataset.n:'group:mirrors:parent:'+(original.parentElement?.id||original.parentElement?.className|| (isWide?'gz-wide':'gz-soty'))+':slot:'+slot;
      target.dataset.n=id;
      if(target===original){row.append(target);target.style.left=target.style.top='';}else original.remove();
      if(!isWide){narrow[slot]=target;target.dataset.mayPinGroup='mirrors';target.dataset.mayPinIndex=String(slot);}
      moves.push([before,'group:'+group+':data:'+id]);
      moves.push(['group:mirrors:parent:'+(isWide?'gz-wide':'gz-soty')+':slot:'+slot,'group:'+group+':data:'+id]);
      if(manual.has(id))moves.push(['group:Оси:data:'+id,'group:Ручные оси:data:'+id]);
      // Manual commands may also have an older second proxy in the Оси row.
      if(manual.has(id))for(const duplicate of axisRow.querySelectorAll('[data-n="'+id+'"]'))if(duplicate!==target)duplicate.remove();
    });
    manualLegacyCells.set('mirrors',narrow);
    try{const key='mayatnik-control-mini-v464',raw=localStorage.getItem(key),saved=JSON.parse(raw||'[]');if(Array.isArray(saved)){const merged=new Set(saved);for(const [from,to]of moves)if(merged.has(from))merged.add(to);
      if(merged.size!==saved.length){if(!localStorage.getItem('mayatnik-axes-mini-before-v042'))localStorage.setItem('mayatnik-axes-mini-before-v042',raw);localStorage.setItem(key,JSON.stringify([...merged]));}}}catch(_){}
  }
  reconcileAxisMenus(rail,groups,gAxis,manualAxesRow);
  // v0.496: очистка доступна только в «Очистке»; прежние номера закрепов Раскраски остаются адресами тех же команд.
  function removePaintClearDuplicates(railButtons) {
    const box=railButtons.get('bPaintNew')?.closest('.gz-group');if(!box)return;
    const original=[...box.querySelectorAll('.gz-soty > .gz-hx')],legacy=[...original],moves=[];
    for(const [i,node]of original.entries()){
      const parent=node.parentElement,from=node.dataset.n?'group:paint:data:'+node.dataset.n:'group:paint:parent:'+(parent.id||parent.className)+':slot:'+i;
      if(!node.dataset.n)node.dataset.n='paint-slot:'+i;
      node.dataset.mayPinGroup='paint';node.dataset.mayPinIndex=String(i);
      let to='group:paint:data:'+node.dataset.n;
      for(const id of ['bPaintNew','bFillClear'])if(node===railButtons.get(id)){
        const proxy=gEdit.querySelector('[data-n="'+id+'"]');if(!proxy)continue;
        proxy.dataset.mayPinGroup='paint';proxy.dataset.mayPinIndex=String(i);
        legacy[i]=proxy;railButtons.set(id,proxy);to='group:Очистка:data:'+id;node.remove();
      }
      moves.push([from,to]);
    }
    manualLegacyCells.set('paint',legacy);
    try{const key='mayatnik-control-mini-v464',raw=localStorage.getItem(key),saved=JSON.parse(raw||'[]');if(Array.isArray(saved)){
      const merged=new Set(saved);for(const [from,to]of moves)if(merged.has(from))merged.add(to);
      if(merged.size!==saved.length){const backup='mayatnik-paint-clear-mini-before-v496';if(!localStorage.getItem(backup))localStorage.setItem(backup,raw);localStorage.setItem(key,JSON.stringify([...merged]));}
    }}catch(_){}
  }
  removePaintClearDuplicates(railSourceButtons);

  // v0.627: одна команда ведёт точку встречи и ось за кадром; прежний ключ раскладки и скрытые контролы сохранены.
  { const sources = ['fixCross','fixDragK','fixLines'].map(n => tools.querySelector('[data-n="' + n + '"]'));
    if (sources.every(Boolean)) { const help = 'Точка встречи и ось: следовать за кадром. Тяните сам центр вверх-вниз для смены кадров';
      ptNames.fixTri = 'Точка';
      const probe = document.createElement('button'); probe.title = help;
      const b = ptBtn('fixTri','axes',probe,() => { const follow = window.mayFixFollow; follow?.set(!follow.get()); placeTools(); });
      b.classList.add('gz-hx'); b.querySelector('i').classList.add('gz-ic');
      const label = document.createElement('span'); label.className = 'gz-nm'; label.textContent = ptNames.fixTri; b.append(label);
      b.title = help; b.setAttribute('aria-label',help);
      toolSync.push(() => { const on = !!window.mayFixFollow?.get(); b.classList.toggle('on',on); b.setAttribute('aria-pressed',String(on)); });
      gAxis.append(b); for (const source of sources) { source.style.display = 'none'; source.dataset.maySearchSkip = ''; }
      try{const key='mayatnik-control-mini-v464',raw=localStorage.getItem(key),saved=JSON.parse(raw||'[]'),next='group:Оси:data:fixTri';if(Array.isArray(saved)&&saved.includes('group:Вид:data:fixTri')&&!saved.includes(next)){if(!localStorage.getItem('mayatnik-point-mini-before-v810'))localStorage.setItem('mayatnik-point-mini-before-v810',raw);localStorage.setItem(key,JSON.stringify([...saved,next]));}}catch(_){}
    } }
  // v0.499: «Ось: 0, 1, −1 — как Стык, между ними ромб текущей»: [Ось | 0 | 1 | −1] — gz-tri, как в Хабе; 0 — стоит, 1 — ход, −1 — антиход.
  // Прежняя кнопка «Ось» спрятана и по-прежнему хранит режим (mayFixAxis: 0 — ход, 1 — стоит, 2 — антиход).
  { const src = tools.querySelector('[data-n="fixAxis"]');
    if (src) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b gz-hx gz-pair gz-tri'; b.dataset.n = 'fixAxis3';b.dataset.maySearchPrimary='';b.dataset.maySearchAliases='ход оси|антиход';
      const pm = document.createElement('span'); pm.className = 'gz-pm'; pm.textContent = 'Ось'; b.append(pm);
      [['0', 1, 'стоит — неподвижно на границе между битами'], ['1', 0, 'ход — за точкой встречи: на границе между битами либо на бите; в отдельных кадрах совпадает с режимом 0'], ['−1', 2, 'антиход — смещается навстречу маятнику']].forEach(([l, v, t], j) => {
        const sp = document.createElement('span'); sp.className = 'gz-half gz-h' + j; sp.textContent = l; b.append(sp);
        sp.onclick = e => { e.stopPropagation(); window.mayFixAxis?.set(v); placeTools(); };
        toolSync.push(() => { const on = (window.mayFixAxis?.get() || 0) === v; sp.classList.toggle('gz-on', on); b.style.setProperty('--gz-r' + j, on ? 'var(--c)' : 'color-mix(in srgb,var(--c) 30%,#000)'); sp.title = 'Ход оси «Зеркала ↑»: ' + l + ' — ' + t + '. Выбор снимает замок оси.'; }); });
      b.classList.add('gz-any'); b.title = 'Ход оси «Зеркала ↑»: 0 — стоит, 1 — ход, −1 — антиход';
      // v0.500: «в Оси» — переключатель живёт в группе «Оси», после «Своей оси»
      const after = gAxis.querySelector('[data-n="bAxisLine"]'); if (after) after.after(b); else gAxis.append(b); src.style.display = 'none';src.dataset.maySearchSkip='';for(const half of b.querySelectorAll('.gz-half'))half.dataset.maySearchSkip=''; } }
  // v0.501: «в одну кнопку Полосы, Треуг, Обвод» — [Полосы | Треуг | Обвод]: Полосы — режим 0 (щелчок — без полос / обратно),
  // Треуг — режим 2 «до треугольника» (щелчок — к нему / к «без полос»); не горят обе — «без полос». Обвод — обводка, вкл / выкл.
  { const nb = $('noband'), ol = $('outline'), sNb = tools.querySelector('[data-n="noband"]'), sOl = tools.querySelector('[data-n="outline"]');
    if (nb && ol && sNb && sOl) { const mode = () => +nb.dataset.mode || 0, go = i => { for (let n = 0; n < 3 && mode() !== i; n++) nb.dispatchEvent(new Event('change')); };
      const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b gz-hx gz-pair may-segments gz-split3 may-mirror-three may-band-flip'; b.dataset.n = 'bandTri';
      [['Полосы', () => mode() === 0, () => go(mode() === 0 ? 1 : 0), 'Полосы: показаны — щелчок убирает (без полос); убраны — щелчок возвращает'],
       ['Треуг', () => mode() === 2, () => go(mode() === 2 ? 1 : 2), 'До треугольника: без полос, стороны треугольника и в обычных видах · щелчок — вкл / выкл'],
       ['Обвод', () => ol.checked, () => ol.click(), 'Обводка: жёлтая ступенчатая линия по краю «шумной» зоны · щелчок — вкл / выкл']].forEach(([l, on, click, t], j) => {
        const sp = document.createElement('span'); sp.className = 'gz-half gz-h' + j; const caption=document.createElement('span');caption.className='may-band-caption';caption.textContent=l;sp.append(caption);sp.title = t; b.append(sp);
        sp.onclick = e => { e.stopPropagation(); click(); placeTools(); };
        toolSync.push(() => { const v = on(); sp.classList.toggle('gz-on', v); b.style.setProperty('--gz-r' + j, v ? 'var(--c)' : 'color-mix(in srgb,var(--c) 30%,#000)'); });
        if (!j) { const pm = document.createElement('span'); pm.className = 'gz-pm'; b.append(pm); } });
      sNb.before(b); sNb.style.display = sOl.style.display = 'none'; } }
  // v0.500: «в одну кнопку 5 цветов» — пиксели по цвету одной кнопкой из пяти частей; часть горит — пиксели этого цвета видны.
  { const parts = ['b', 'r', 'y', 'k', 'w'].map(c => tools.querySelector('[data-n="px_' + c + '"]')).filter(Boolean);
    if (parts.length === 5) { const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b gz-hx gz-pair gz-split gz-split5'; b.dataset.n = 'pxAll'; b.title = 'Пиксели по цвету: горит — видны, погашена — скрыты';
      parts.forEach((src, j) => { const sp = document.createElement('span'); sp.className = 'gz-half gz-h' + j; const d = src.querySelector('.pt-dot').cloneNode(); sp.append(d); b.append(sp);
        sp.onclick = e => { e.stopPropagation(); src.click(); placeTools(); };
        toolSync.push(() => { const on = src.classList.contains('on'); sp.classList.toggle('gz-on', on); b.style.setProperty('--gz-r' + j, on ? 'var(--c)' : 'color-mix(in srgb,var(--c) 30%,#000)'); sp.title = src.title; }); });
      parts[0].before(b); for (const p of parts) p.style.display = 'none'; } }
  // v0.500: «эти в 2 кнопки» — «Цифра 1 | 0» и «Клетка 1 | 0»: название по центру, по краям кружки цвета единиц и нулей (щелчок — палитра).
  // v0.502: «Клетка 1 | 0» снята — те же цвета, что левая половина палитры поля (#lg); прежние кнопки спрятаны.
  for (const n of ['c_bitOneColour', 'c_bitZeroColour']) { const e = tools.querySelector('[data-n="' + n + '"]'); if (e) e.style.display = 'none'; }
  for (const [nm, one, zero] of [['Цифра', 'digitOneColour', 'digitZeroColour']]) {
    const s1 = tools.querySelector('[data-n="c_' + one + '"]'), s0 = tools.querySelector('[data-n="c_' + zero + '"]'); if (!s1 || !s0) continue;
    const b = document.createElement('button'); b.type = 'button'; b.className = 'pt-b gz-hx gz-pair gz-split gz-mid gz-cpair'; b.dataset.n = 'c2_' + one;
    const pm = document.createElement('span'); pm.className = 'gz-pm'; pm.textContent = nm; b.append(pm);
    [[s1, nm + ' 1'], [s0, nm + ' 0']].forEach(([src, t], j) => { const sp = document.createElement('span'); sp.className = 'gz-half gz-h' + j; sp.title = 'Цвет: ' + t.toLowerCase() + ' · щелчок — палитра';
      const d = src.querySelector('.pt-dot'); sp.append(d); sp.onclick = e => { e.stopPropagation(); d.click(); }; b.append(sp); });
    s1.before(b); s1.style.display = s0.style.display = 'none'; }
  // v0.085: «Отмена» и «Повтор» в одну строку, между ними вертикальная черта.
  { const sep = document.createElement('span'); sep.className = 'pt-sep'; gHistory.firstElementChild.after(sep); }
  $('mayAbout').after(tools);
  // v0.441: кадр — наверху, «Отмена / ось / Повтор» — в нижней полосе.
  const frameBar=$('mayBottomBar'),footerBar=document.createElement('div');footerBar.id='mayFooterBar';document.body.append(footerBar);tools.append(frameBar);
  frameBar.style.setProperty('--axdx','0px');frameBar.setAttribute('aria-label','Управление кадром');
  suppressPlayerTips(frameBar);
  // v0.496: оставшаяся рейка шаблона входит в ту же библиотеку; пары и ползунки переносятся целиком.
  function mergeTemplateRail(row,railButtons) {
    const box=railButtons.get('bAutoTpl')?.closest('.gz-group');if(!box)return;
    const cells=[...box.querySelectorAll('.gz-soty > .gz-hx')],wide=[...box.querySelectorAll('.gz-wide > .gz-hx')],legacy=[...cells],moves=[];
    const before=row.querySelector('.gz-control:has(#templateLibraryChoices)');
    for(const [i,node]of [...cells,...wide].entries()){
      const peers=i<cells.length?cells:wide,slot=peers.indexOf(node),parent=node.parentElement;
      const from=node.dataset.n?'group:template:data:'+node.dataset.n:'group:template:parent:'+(parent.id||parent.className)+':slot:'+slot;
      const source=[...railButtons].find(([id,el])=>el===node)?.[0],existing=source?row.querySelector('[data-n="'+source+'"]'):null;
      const target=existing||node;
      if(!target.dataset.n)target.dataset.n=source||'template-'+(i<cells.length?'cell:':'wide:')+slot;
      if(i<cells.length){target.dataset.mayPinGroup='template';target.dataset.mayPinIndex=String(slot);legacy[slot]=target;}
      moves.push([from,'group:Шаблоны:data:'+target.dataset.n]);
      if(existing){node.remove();railButtons.set(source,target);}else{row.insertBefore(node,before);node.style.left=node.style.top='';}
    }
    manualLegacyCells.set('template',legacy);box.remove();
    try{
      const mark='mayatnik-template-rail-merge-v496',keys=['mayatnik-control-mini-v464','mayatnik-dd-grid','mayatnik-dd-order','mayatnik-dd-pins','mayatnik-dd-fold','mayatnik-dd-mini','mayatnik-dd-open','mayatnik-bot','mayatnik-botx','mayatnik-dd-up','grozd:mayatnik','mayatnik-rail-mini'];
      const raw=Object.fromEntries(keys.map(k=>[k,localStorage.getItem(k)]));
      const read=(k,def)=>{try{const v=JSON.parse(raw[k]);return v&&typeof v===typeof def&&Array.isArray(v)===Array.isArray(def)?v:def;}catch(_){return def;}};
      const write=(k,v)=>localStorage.setItem(k,JSON.stringify(v));
      if(!localStorage.getItem(mark+'-before'))localStorage.setItem(mark+'-before',JSON.stringify(raw));
      const minis=new Set(read(keys[0],[]));for(const [from,to]of moves)if(minis.has(from))minis.add(to);write(keys[0],[...minis]);
      if(!localStorage.getItem(mark)){
        const name='Шаблоны',old='gz:template',grid=read('mayatnik-dd-grid',{}),order=read('mayatnik-dd-order',[]),bot=read('mayatnik-bot',[]),bx=read('mayatnik-botx',{});
        const placed=Object.hasOwn(grid,name)||order.includes(name)||bot.includes(name)||Object.hasOwn(bx,name);
        for(const [key,data]of [['mayatnik-dd-grid',grid],['mayatnik-botx',bx]]){if(!placed&&Object.hasOwn(data,old)&&!Object.hasOwn(data,name))data[name]=data[old];delete data[old];write(key,data);}
        for(const key of ['mayatnik-dd-order','mayatnik-bot']){const list=read(key,[]);write(key,[...new Set(list.flatMap(k=>k===old?placed?[]:[name]:[k]))]);}
        const grozd=read('grozd:mayatnik',{}),pinned=grozd.pin?.includes('template');
        for(const key of ['mayatnik-dd-pins','mayatnik-dd-fold','mayatnik-dd-mini']){const list=read(key,[]),inherit=key==='mayatnik-dd-pins'?pinned:key==='mayatnik-dd-fold'?pinned&&grozd.shut?.includes('template'):read('mayatnik-rail-mini',[]).includes('Шаблон');write(key,[...new Set([...list.filter(k=>k!==old),...(list.includes(old)||inherit?[name]:[])])]);}
        if(raw['mayatnik-dd-open']===old||grozd.open==='template'&&!raw['mayatnik-dd-open'])localStorage.setItem('mayatnik-dd-open',name);
        write('mayatnik-dd-up',read('mayatnik-dd-up',[]).filter(id=>id!=='template'));
        localStorage.setItem(mark,'1');
      }
    }catch(_){}
  }
  // v0.124: «Дзен» и «?» — столбиком, одна над другой, у правого края шапки.
  // v0.125: столбик «Дзен» / «?» — в той же верхней полосе меню, последним.
  // v0.165: «шаблоны туда же» — список шаблонов (правая панель «Шаблоны») — выпадающей группой в полоске меню, с закрепом.
  // Кнопки рейки переносятся как есть (их обновление и щелчки остаются), правая панель больше не показывается.
  { const row = ptGroup('Шаблоны'), lib = railRIn.querySelector('.gz-group'); row.parentElement.classList.add('pt-lib');
    if (lib) { row.append(...lib.querySelectorAll('.gz-soty > .gz-hx'), ...lib.querySelectorAll('.gz-wide > *')); lib.remove(); }
    // v0.485: команды выбранного шаблона и библиотека — одна группа; переносим живые узлы с прежними обработчиками.
    const selected = [...tools.querySelectorAll('.pt-g')].find(g => g.querySelector('.pt-l')?.textContent === 'Шаблон');
    if (selected) { row.prepend(...selected.querySelector('.pt-r').children); selected.remove(); }
    row.parentElement.dataset.k = 'Шаблоны';
    mergeTemplateRail(row,railSourceButtons);
    row.prepend(...['bTemplateDrag','bTemplateTrayPick','bTemplateTrayAll','templatePickMode'].map(id=>railSourceButtons.get(id)).filter(Boolean));
    const source=$('bTemplateFindAll'),findAll=ptBtn('bTemplateFindAll','select',source,()=>{source.click();placeTools();});
    ptNames.bTemplateFindAll='Найти все';findAll.classList.add('gz-hx');findAll.querySelector('i').classList.add('gz-ic');
    const label=document.createElement('span');label.className='gz-nm';label.textContent=ptNames.bTemplateFindAll;findAll.append(label);
    findAll.title=source.title;findAll.setAttribute('aria-label',source.getAttribute('aria-label'));
    toolSync.push(()=>{const on=source.getAttribute('aria-pressed')==='true';findAll.disabled=source.disabled;findAll.setAttribute('aria-pressed',String(on));findAll.classList.toggle('on',on);findAll.classList.toggle('gz-on',on);});row.prepend(findAll);
    railR.style.setProperty('display', 'none', 'important'); }
  // v0.485: библиотека сохраняет своё место. Если сохранён только старый «Шаблон», наследуем его раскладку; исходные ключи остаются в резервной копии.
  try {
    const mark = 'mayatnik-template-merge-v485', old = 'Шаблон', name = 'Шаблоны';
    if (!localStorage.getItem(mark)) {
      const keys = ['mayatnik-dd-grid','mayatnik-dd-order','mayatnik-dd-pins','mayatnik-dd-fold','mayatnik-dd-mini','mayatnik-dd-open','mayatnik-bot','mayatnik-botx','mayatnik-control-mini-v464'];
      const saved = Object.fromEntries(keys.map(k => [k, localStorage.getItem(k)])), writes = [];
      const read = (k, fallback) => { try { const value = JSON.parse(saved[k]); return Array.isArray(fallback) ? Array.isArray(value) ? value : fallback : value && typeof value === 'object' && !Array.isArray(value) ? value : fallback; } catch (_) { return fallback; } };
      const grid = read(keys[0], {}), order = read(keys[1], []), bot = read('mayatnik-bot', []), bx = read('mayatnik-botx', {});
      const hasLibraryPlace = Object.hasOwn(grid, name) || order.includes(name) || bot.includes(name) || Object.hasOwn(bx, name);
      const inheritsPin = !read('mayatnik-dd-pins', []).includes(name) && read('mayatnik-dd-pins', []).includes(old);
      for (const k of ['mayatnik-dd-grid','mayatnik-botx']) { const data = read(k, {}); if (!hasLibraryPlace && Object.hasOwn(data, old) && !Object.hasOwn(data, name)) { data[name] = data[old]; writes.push([k, JSON.stringify(data)]); } }
      for (const k of ['mayatnik-dd-order','mayatnik-dd-pins','mayatnik-dd-fold','mayatnik-dd-mini','mayatnik-bot']) {
        const data = read(k, []); if (Array.isArray(data) && data.includes(old) && !data.includes(name) && (k === 'mayatnik-dd-pins' || k === 'mayatnik-dd-fold' && inheritsPin || !hasLibraryPlace)) { data.splice(data.indexOf(old) + 1, 0, name); writes.push([k, JSON.stringify(data)]); }
      }
      if (saved['mayatnik-dd-open'] === old) writes.push(['mayatnik-dd-open', name]);
      const miniKey = 'mayatnik-control-mini-v464', minis = read(miniKey, []);
      if (Array.isArray(minis)) { const merged = [...new Set([...minis, ...minis.filter(k => typeof k === 'string' && k.startsWith('group:' + old + ':')).map(k => 'group:' + name + ':' + k.slice(('group:' + old + ':').length))])]; if (merged.length !== minis.length) writes.push([miniKey, JSON.stringify(merged)]); }
      if (writes.length) { localStorage.setItem(mark + '-before', JSON.stringify(saved)); for (const [k,v] of writes) localStorage.setItem(k,v); }
      localStorage.setItem(mark, '1');
    }
  } catch (_) {}
  // Search data is displayed in the library table; retained source IDs serve legacy callbacks.
  { const box=$('ochkiBox');if(box){source.append(box);box.hidden=true;box.style.setProperty('display','none','important');} }
  // Status IDs remain available to calculation callbacks without a visible menu group.
  const infoRow=document.createElement('div');infoRow.hidden=true;infoRow.style.setProperty('display','none','important');document.body.append(infoRow);
  { const col = document.createElement('div'); col.id = 'mayCorner'; tools.append(col); col.append($('mayZen'), $('mayHelp')); }
  // v0.179: «Видео (Запись, GIF) — ромбами как в хабе, справа по середине высоты, и Дзен также»: столбик ромбов у правого края,
  // виден и в дзене (там «Дзен» — «Меню»); группы «Видео» в полосе и «Дзен» в углу шапки больше нет — ромбы жмут прежние кнопки
  { const col = document.createElement('div'); col.id = 'mayRhombs'; document.body.append(col);
    const mk = (id, src, label, parent = col) => { const b = document.createElement('button'); b.type = 'button'; b.id = id; b.textContent = label;
      if (parent === col) b.className = 'may-rh';
      b.addEventListener('click', () => $(src)?.click()); parent.append(b); return b; };
    // v0.417: + и − — отдельные ромбы над Дзеном.
    const zoomIn = mk('mayRhZoomIn', 'zIn', '+'), zoomOut = mk('mayRhZoomOut', 'zOut', '−');
    for (const b of [zoomIn, zoomOut]) b.classList.add('may-rh-zoom');
    const zoomButtons = [[zoomIn, 'zIn'], [zoomOut, 'zOut']];
    if (document.body.hasAttribute('data-may-frame-zoom')) {
      const frameZoomIn = mk('mayFrameZoomIn', 'zIn', '+', frameBar);
      const frameZoomOut = mk('mayFrameZoomOut', 'zOut', '−', frameBar);
      frameBar.classList.add('may-frame-has-zoom');
      frameBar.prepend(frameZoomOut);
      for (const b of [frameZoomIn, frameZoomOut]) {
        b.classList.add('may-frame-zoom');
        b.dataset.noMini = '';
      }
      zoomButtons.push([frameZoomIn, 'zIn'], [frameZoomOut, 'zOut']);
    }
    const zen = mk('mayRhZen', 'mayZen', '◎\nДзен'), rec = mk('mayRhRec', 'bRec', '⏺\nВидео'), gif = mk('mayRhGif', 'bGif', 'GIF');
    const sync = () => { const z = document.body.classList.contains('may-zen'), t = z ? '◎\nМеню' : '◎\nДзен'; if (zen.textContent !== t) zen.textContent = t;
      zen.title = z ? 'Вернуть меню (Esc, щелчок колёсиком по полю)' : tip($('mayZen')); zen.setAttribute('aria-pressed', String(z));
      for (const [b, id] of zoomButtons) { const e = $(id); b.disabled = !e || e.disabled; b.title = e ? tip(e) : ''; b.setAttribute('aria-label', b.title); }
      const r = $('bRec'), on = !!r && r.matches('[aria-pressed="true"],.on'); rec.classList.toggle('on', on); rec.title = r ? tip(r) : '';
      const g = $('bGif'); gif.disabled = !!g?.disabled; gif.classList.toggle('on', g?.getAttribute('aria-pressed') === 'true'); gif.title = g ? tip(g) : ''; };
    const mo = new MutationObserver(sync); mo.observe(document.body, { attributes: true, attributeFilter: ['class'] });
    for (const id of ['bRec', 'bGif', 'zIn', 'zOut']) if ($(id)) mo.observe($(id), { attributes: true, attributeFilter: ['aria-pressed', 'class', 'disabled', 'title'] });
    sync();
    const vg = [...tools.querySelectorAll('.pt-g')].find(g => g.querySelector('.pt-l')?.firstChild?.textContent.trim() === 'Видео'); if (vg) vg.remove(); }
  // One mirror group owns the existing engines; search and folding keep independent menus.
  if(window.MayatnikMirrorControls){
    const compactKey=node=>{const owner=node.closest('[data-id],.pt-g'),group=owner?.dataset.id||owner?.dataset.k||owner?.querySelector('.may-group-title')?.textContent.trim()||'';const parent=node.parentElement,peers=parent?[...parent.children].filter(n=>n.matches('button,.gz-hx,[role="button"]')):[];return node.dataset.n?'group:'+group+':data:'+node.dataset.n:'group:'+group+':parent:'+(parent?.id||parent?.className||'')+':slot:'+peers.indexOf(node);};
    const compactBefore=new Map([...tools.querySelectorAll('button.gz-hx,[data-n]'),...rail.el.querySelectorAll('.gz-hx')].map(node=>[node,compactKey(node)]));
    const ochki=rail.el.querySelector('.gz-group[data-id="ochki"]')||tools.querySelector('.gz-group[data-id="ochki"]');
    // Append the new command to legacy pin ordinals while keeping it beside Search in the DOM.
    if(ochki&&!manualLegacyCells.has('ochki')){
      const through=railSourceButtons.get('bOchkiThrough'),cells=[...ochki.querySelectorAll('.gz-soty > .gz-hx')];
      if(through)through.dataset.n='bOchkiThrough';
      manualLegacyCells.set('ochki',through&&cells.includes(through)?[...cells.filter(cell=>cell!==through),through]:cells);
    }
    const legacy=manualLegacyCells.get('mirrors')||[];
    if(legacy[0]){legacy[0].dataset.n='mayMirAxis';legacy[0].dataset.mayPinGroup='mirrors';legacy[0].dataset.mayPinIndex='0';}
    if(legacy[1]){legacy[1].dataset.n='mayContour';legacy[1].dataset.mayPinGroup='mirrors';legacy[1].dataset.mayPinIndex='1';
      // The source leaves grozd's positioned honeycomb for the normal view column.
      legacy[1].style.removeProperty('left');legacy[1].style.removeProperty('top');gView.append(legacy[1]);}
    // Mark the original two-half template mirror, which previously had no source ID.
    const templateFlip=[...tools.querySelectorAll('.gz-pair')].find(b=>b.title==='Отразить шаблон ↔ · ↕');
    const folds=ptGroup('Свёртки');folds.parentElement.dataset.k='Свёртки';
    for(const id of ['bFoldCompare','bFoldHorizontal','bFoldVertical','fixFold','fixFoldV']){const b=tools.querySelector('[data-n="'+id+'"]');if(b)folds.append(b);}
    const take=id=>id==='templateMirrorPair'?templateFlip:railSourceButtons.get(id)||tools.querySelector('[data-n="'+id+'"]')||(id==='mayMirAxis'?legacy[0]:null);
    const mirrorIds=new Set(window.MayatnikMirrorControls.profiles.flatMap(p=>p.nodes));
    // Застыло, pixel visibility and contour are view tools, rather than mirrors.
    for(const node of [...gMir.querySelectorAll('[data-n]')])if(!mirrorIds.has(node.dataset.n)&&!['fixAxis','fixCross','fixDragK','fixLines',...['b','r','y','k','w'].map(c=>'px_'+c)].includes(node.dataset.n))gView.append(node);
    // Keep original hidden sources connected, together with their compound visible controls.
    for(const id of ['fixAxis','fixCross','fixDragK','fixLines',...['b','r','y','k','w'].map(c=>'px_'+c)]){const node=gMir.querySelector('[data-n="'+id+'"]');if(node)gView.append(node);}
    // These display effects keep their original controls and saved values.
    for(const id of ['frozen','bAnimHl']){const node=railSourceButtons.get(id);if(!node)continue;const index=manualLegacyCells.get('ochki')?.indexOf(node);node.dataset.n=id;if(index>=0){node.dataset.mayPinGroup='ochki';node.dataset.mayPinIndex=String(index);}node.style.removeProperty('left');node.style.removeProperty('top');gView.append(node);}
    const mirrorMenu=window.MayatnikMirrorControls.mount({row:gMir,take,after:()=>{rail.refresh();placeTools();},listHover:(b,o)=>ZerkGrozd.listHover(b,o)});
    window.MayatnikMirrorControls.migrate(localStorage,[...compactBefore].filter(([node])=>node.isConnected).map(([node,from])=>[from,compactKey(node)]));
    toolSync.push(()=>mirrorMenu.sync());
    for(const node of [...gMir.querySelectorAll('.pt-col,.pt-sec')].reverse())if(!node.children.length)node.remove();
    const old=rail.el.querySelector('.gz-group[data-id="mirrors"]')||tools.querySelector('.gz-group[data-id="mirrors"]');
    if(old)old.remove();
    // Preserve moved source ordinals for existing Ctrl-drag field pins.
    for(const definition of groups){
      const id=definition.id,cells=manualLegacyCells.get(id);if(!cells)continue;
      for(const [index,node]of cells.entries())if(node?.closest('.may-mirror-group')){node.dataset.mayPinGroup=id;node.dataset.mayPinIndex=String(index);}
    }
    // Hide line-mounted duplicate mirror commands; the retained handlers still serve old references.
    const style=document.createElement('style');style.textContent='.may-mirror-group [hidden],.may-mirror-group [data-mirror-retained]{display:none!important} .may-mirror-group .pt-r{flex-direction:column;gap:2px!important} #zTopLine .ztl-mir,.zl-hd .zl-mir{visibility:hidden;pointer-events:none}';document.head.append(style);
  }
  function mountCleanupActions(row,api,makeButton){
    const buttons=new Map();
    function sync(){
      const active=new Map((api()?.present()||[]).map(action=>[action.id,action]));
      for(const [id,button]of buttons)if(!active.has(id)){button.remove();buttons.delete(id);}
      for(const [id,action]of active)if(!buttons.has(id)){
        const help='Очистить: '+action.label+'. Сохранённые библиотеки остаются.';
        const button=makeButton(row,'cleanup:'+id,action.label,help,async()=>{button.disabled=true;try{await api()?.run(id);}finally{sync();button.disabled=false;}},action.icon);
        button.dataset.cleanupAction=id;buttons.set(id,button);
      }
    }
    return {sync};
  }
  function mountViewActions(view,source,makeButton,after){
    const doc=view.ownerDocument,home=doc.createElement('div'),host=doc.createElement('div'),bindings=[];home.dataset.viewActionsHome='';host.className='may-view-actions';host.setAttribute('role','group');host.setAttribute('aria-label','Поворот и переворот поля');home.append(host);view.append(home);
    const sync=()=>{for(const [e,b]of bindings){const on=e.getAttribute('aria-pressed')==='true';b.classList.toggle('on',on);b.classList.toggle('gz-on',on);b.setAttribute('aria-pressed',String(on));b.disabled=e.disabled;b.title=e.title;b.setAttribute('aria-label',e.title);}};
    for(const [id,title]of [['bJoined180','180°'],['bJoined180Whole','Решётки'],['bViewUpsideDown','Вверх ногами'],['bViewSwing','Качанье'],['bBitLight','Битовый свет']]){const e=source(id);if(!e)continue;const b=makeButton(id,'swap',e,()=>{e.click();sync();after();});b.classList.add('gz-hx');b.querySelector('i')?.classList.add('gz-ic');const label=doc.createElement('span');label.className='gz-nm';label.textContent=title;b.append(label);host.append(b);bindings.push([e,b]);}
    source('view')?.addEventListener('change',sync);sync();return {home,host,sync,place(list){const row=list.querySelectorAll(':scope > .gz-hx').length+1;host.style.gridRow=row+' / span '+host.children.length;host.style.gridColumn='1';if(host.parentElement!==list)list.append(host);sync();},restore(){if(host.parentElement!==home)home.append(host);}};
  }
  const viewActions=mountViewActions(gView,$,ptBtn,()=>{rail.refresh();placeTools();});toolSync.push(viewActions.sync);
  // Cell selection uses only the page's original commands.
  {const ids=['bCellSelect','bRowSelect','bCellCollapseRows','bCellCollapseCols','bCellReveal','bCellClear','bFaceRotate','bFaceFlipY'];if(ids.some(id=>$(id))){const row=ptGroup('Ячейки');row.parentElement.dataset.k='Ячейки';for(const id of ids){const e=$(id);if(!e)continue;const b=document.createElement('button');b.type='button';b.className='pt-b gz-hx';b.dataset.n=id;const n=document.createElement('span');n.className='gz-nm';n.textContent=e.dataset.miShort||e.textContent;b.append(n);b.onclick=()=>{e.click();placeTools();};toolSync.push(()=>{b.disabled=e.disabled;b.classList.toggle('on',e.getAttribute('aria-pressed')==='true');b.setAttribute('aria-pressed',e.getAttribute('aria-pressed')||'false');b.title=e.title;});row.append(b);}if($('cellSelectionInfo'))row.append($('cellSelectionInfo'));}}
  // Cleanup lists only effects/material currently present on the canvas.
  {
    const command=(row,id,label,help,run,icon='reset')=>{if(!row)return null;const src=document.createElement('button');src.title=help;const b=ptBtn(id,icon,src,run);b.classList.add('gz-hx');b.querySelector('i').classList.add('gz-ic');const n=document.createElement('span');n.className='gz-nm';n.textContent=label;b.append(n);b.title=help;b.setAttribute('aria-label',help);row.append(b);return b;};
    if(window.mayMenuDefaults){const resetButtons=command(gEdit,'resetButtons','Сброс кнопок','Вернуть исходную раскладку, закрепления и размер кнопок. Поле, музыка и библиотеки сохраняются.',async()=>{resetButtons.disabled=true;try{await window.mayMenuDefaults.reset();}catch(error){resetButtons.title='Не удалось сбросить кнопки: '+error.message;console.error(error);}finally{resetButtons.disabled=false;}});}
    const railRow=id=>{const group=document.querySelector('.gz-group[data-id="'+id+'"]');return group?.querySelector('.gz-soty')||group?.querySelector('.gz-wide');};
    const groupRow=title=>[...tools.querySelectorAll('.pt-g')].find(g=>g.dataset.k===title||g.querySelector('.may-group-title')?.textContent===title)?.querySelector('.pt-r');
    const move=(id,row)=>{const b=gEdit.querySelector('[data-n="'+id+'"]');if(b&&row){row.append(b);b.style.left=b.style.top='';}};
    if(window.mayReset){
    for(const id of ['bFillClear','bPaintNew','clrPaint'])move(id,railRow('paint'));
    move('bReset',railRow('horr'));move('clrAxes',gAxis);move('clrMirrors',gMir);move('clrSel',railRow('template')||tools.querySelector('[data-n=bXor2]')?.closest('.pt-r')||groupRow('Шаблон'));
    const all=command(gEdit,'resetAll','Всё сразу','Сбросить текущую сцену и все настройки: чёрно-белый Хорр 512, по ширине оси, вверх, кратный ×2. Сохранённые библиотеки остаются.',async()=>{all.disabled=true;try{await window.mayReset?.all();}finally{all.disabled=false;rail.refresh();placeTools();}});
    const cleanup=mountCleanupActions(gEdit,()=>window.mayCleanup,command);toolSync.push(cleanup.sync);cleanup.sync();
      for(const [row,id,label,group]of [[gView,'resetView','Сброс вида','view'],[railRow('zoom'),'resetScale','Сброс масштаба','scale'],[gAreas,'resetMeasure','Сброс измерений','measure'],[gMeet,'resetPoint','Сброс точки','point'],[groupRow('Ячейки'),'resetCells','Сброс ячеек','cells'],[groupRow('Слои'),'resetLayers','Сброс слоёв','layers'],[railRow('ochki'),'resetOchki','Сброс находок','ochki'],[railRow('horr'),'resetTransport','Остановить всё','transport']])
      command(row,id,label,group==='ochki'?'Сброс находок — снять найденные подсветки, сохранив кнопки и настройки':label+' — только эта группа',()=>{window.mayReset?.group(group);rail.refresh();placeTools();});
    }
    // МАЯ-398: lineMeasures remains a direct control in Measure; the row-count popup was removed.
    addEventListener('may-reset-complete',()=>{rail.refresh();placeTools();});
  }
  function installInvertMenu(row,api=window.mayInvert,after=()=>{rail.refresh();placeTools();}){
    if(!row||!api||row.querySelector('[data-n="invertToggle"]'))return null;
    const doc=row.ownerDocument,win=doc.defaultView;
    const make=(id,label,kind,help,run)=>{const probe=doc.createElement('button');probe.title=help;const button=ptBtn(id,kind,probe,()=>{run();sync();after();});button.classList.add('gz-hx');button.querySelector('i')?.classList.add('gz-ic');const caption=doc.createElement('span');caption.className='gz-nm';caption.textContent=label;button.append(caption);button.title=help;button.setAttribute('aria-label',help);return button;};
    const toggle=make('invertToggle','Инверт','half','Инвертировать поле: поменять 0 и 1 или выбранные цвета нуля и единицы',()=>api.toggle());
    const auto=make('invertAuto','Автоинверт','swap','Автоинверт: чередовать фазу инверсии при смене кадра',()=>api.setAuto(!api.get().auto));
    const kind=doc.createElement('div');kind.className='gz-hx gz-pair gz-split may-segments';kind.dataset.n='invertKind';kind.setAttribute('role','group');kind.setAttribute('aria-label','Что инвертировать');
    const choices=[['bits','Биты'],['colour','Цвет']].map(([value,label],index)=>{const button=doc.createElement('button');button.type='button';button.className='gz-half gz-h'+index;button.textContent=label;button.setAttribute('aria-label',value==='bits'?'Инверсия битов: поменять 0 и 1':'Инверсия цвета: поменять местами выбранные цвета нуля и единицы');button.onclick=()=>{api.setKind(value);sync();after();};kind.append(button);return {value,button};});
    const sync=()=>{const state=api.get();for(const [button,on]of [[toggle,!!state.inverted],[auto,!!state.auto]]){button.classList.toggle('on',on);button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));}for(const {value,button}of choices){const on=state.kind===value;button.classList.toggle('gz-on',on);button.setAttribute('aria-pressed',String(on));}};
    const before=row.querySelector('[data-n="resetView"]');if(before)before.before(toggle,auto,kind);else row.append(toggle,auto,kind);
    win.addEventListener('may-invert-change',sync);win.addEventListener('pagehide',()=>win.removeEventListener('may-invert-change',sync),{once:true});toolSync.push(sync);sync();return {toggle,auto,kind,sync};
  }
  installInvertMenu(gView);
  // v0.630: five independent buttons open the original controls beside the main group.
  // МАЯ-407: an independent standard group owns the original overlay controls.
  function mountOverlayGroup(){
    const section=ptGroup('Наложение');section.parentElement.dataset.k='Наложение';
    const ids=['ovlStep','ovlPos','ovlH0','ovlFreeze','ovlVisibility','ovlAlpha','ovlOriginal','ovlCenter','ovlReduce','ovlReset','ovlReturn'],moves=[];
    const key=node=>{const group=node.closest('[data-id],.pt-g'),owner=group?.dataset.id||group?.dataset.k||group?.querySelector(':scope > .pt-l')?.title||group?.id||'';const parent=node.parentElement,peers=[...parent.children].filter(n=>n.matches('button,.gz-hx,[role="button"]'));return node.dataset.n?'group:'+owner+':data:'+node.dataset.n:'group:'+owner+':parent:'+(parent.id||parent.className)+':slot:'+peers.indexOf(node);};
    for(const id of ids){const node=id==='ovlVisibility'?tools.querySelector('.may-vis-triple'):tools.querySelector('[data-n="'+id+'"]');if(!node)continue;const from=key(node);if(id==='ovlVisibility')node.dataset.n=id;section.append(node);node.style.left=node.style.top='';moves.push([from,'group:Наложение:data:'+id],['group:zoom:data:'+id,'group:Наложение:data:'+id]);}
    // Copy compact preferences to their new owner; retain the original entries and the storage key.
    try{const storageKey='mayatnik-control-mini-v464',saved=JSON.parse(localStorage.getItem(storageKey)||'[]');if(Array.isArray(saved)){const next=new Set(saved);for(const [from,to]of moves)if(next.has(from))next.add(to);if(next.size!==saved.length)localStorage.setItem(storageKey,JSON.stringify([...next]));}}catch(_){}
  }
  mountOverlayGroup();
  function mountRomboControls(host,{api=()=>window.mayRombo,after=()=>{}}={}){
    const doc=host.ownerDocument,options=()=>api()?.options?.()||[];
    const assemblyName=id=>options().find(entry=>entry.id===id)?.label||'';
    const command=(id,label,help)=>{const b=doc.createElement('button');b.type='button';b.className='gz-hx';b.dataset.n=id;b.title=help;b.setAttribute('aria-label',help);const text=doc.createElement('span');text.className='gz-nm';text.textContent=label;b.append(text);host.append(b);return b;};
    const toggle=command('edgeRhombTop','Ромб','Ромб: центральная исходная область C и её нижняя сборка');
    const row=doc.createElement('div');row.className='may-rows-custom may-rombo-row';row.dataset.n='romboRow';
    const line=doc.createElement('div');line.className='may-rows-line';const input=doc.createElement('input');input.type='number';input.min='1';input.step='1';input.title='Строка горизонтальной оси ромба: от 1 до высоты поля. Enter — применить.';input.setAttribute('aria-label','Строка горизонтальной оси ромба');
    const label=doc.createElement('label');label.className='may-rombo-axis-label';label.append(line);row.append(label);host.append(row);
    const turn=command('romboAngle','Поворот 0°','Поворот ромба: 0°, 45°, 90°, 135°, 180°, 225°, 270°, 315°. Правый щелчок — назад.');
    const assembly=command('romboAssembly','Сборка','Выбрать сборку ромба из доступных исходных частей C, L и R.');
    assembly.setAttribute('aria-haspopup','true');
    const dedupe=command('romboSeam','Убрать дубль','Убрать повторную копию одной и той же исходной колонки на центральном шве готовой сборки.');
    dedupe.querySelector('.gz-nm').setAttribute('data-user-label','');
    const editor=command('triangleEditor','Детали','Сборка: найти треугольные участки между показанными осями исходного поля, двигать, примагничивать, вращать и отражать.');editor.onclick=event=>{event.stopPropagation();window.mayTriangleEditor?.toggle();};
    const fixed=command('romboFixed','Готовые','Вернуться к десяти готовым схемам Ромбо, сохранив собственную сборку.');fixed.onclick=event=>{event.stopPropagation();api()?.setMode?.('fixed');sync();after();};
    const diagram=command('romboDiagram','Схемы','Открыть схемы всех сборок ромба');diagram.onclick=event=>{event.stopPropagation();window.open('instruction/assets/rombo-assemblies.svg','_blank','noopener');};
    let lastRow=null;
    const permit=patch=>!window.mayPixelExact||window.mayPixelExact.canState(patch);
    const state=()=>api()?.get?.(),max=s=>Math.max(1,Math.round(Number(s?.maxRow)||1));
    const sync=()=>{const s=state(),available=!!s;for(const button of [toggle,turn,assembly,dedupe])button.disabled=!available;input.disabled=!available||s?.mode==='custom';for(const arrow of line.querySelectorAll('button'))arrow.disabled=!available;if(!s)return;
      const deduped=s.seam==='dedupe';dedupe.classList.toggle('gz-on',deduped);dedupe.setAttribute('aria-pressed',String(deduped));dedupe.disabled=!deduped&&(s.mode==='custom'||!s.dedupeAvailable||!permit({romboSeam:'dedupe'}));dedupe.classList.toggle('gz-off-dis',dedupe.disabled);dedupe.setAttribute('aria-disabled',String(dedupe.disabled));
      toggle.classList.toggle('gz-on',!!s.on);toggle.setAttribute('aria-pressed',String(!!s.on));
      const limit=max(s),value=Math.max(1,Math.min(limit,Math.round(Number(s.row)||limit)));input.max=String(limit);if(lastRow!==value){input.value=String(value);lastRow=value;}
      const angle=((Number(s.angle)||0)%360+360)%360;turn.querySelector('.gz-nm').textContent='Поворот '+angle+'°';turn.title='Поворот ромба на 45° вперёд; правый щелчок — назад. Только совместимые с точной сеткой положения.';turn.setAttribute('aria-label','Поворот ромба: '+angle+'°. Нажать — добавить 45°; правый щелчок — вычесть 45°.');
      toggle.disabled=!permit({edgeRhombOn:!s.on});turn.disabled=!permit({romboAngle:(angle+45)%360})&&!permit({romboAngle:(angle+315)%360});if(turn.disabled){turn.title=window.mayPixelExact?.policyFor({romboAngle:(angle+45)%360}).reason||'Поворот несовместим с точной сеткой.';turn.setAttribute('aria-label',turn.title);}
      const entries=options(),index=entries.findIndex(entry=>entry.id===s.assembly);assembly.querySelector('.gz-nm').textContent=s.mode==='custom'?'Своя сборка':'Сборка '+(index+1);assembly.dataset.listTitle=s.mode==='custom'?'Своя сборка':'Сборка '+(index+1);const visibleAssembly=assembly.querySelector(':scope > .may-list-label');if(visibleAssembly)visibleAssembly.textContent=assembly.dataset.listTitle;fixed.classList.toggle('gz-on',s.mode!=='custom');fixed.setAttribute('aria-pressed',String(s.mode!=='custom'));assembly.setAttribute('aria-label','Сборка '+(index+1)+' из '+entries.length+': '+assemblyName(s.assembly));diagram.querySelector('.gz-nm').textContent='Схемы '+entries.length;diagram.title='Открыть схемы всех '+entries.length+' сборок ромба';
      for(const arrow of line.querySelectorAll('button'))arrow.disabled=s.mode==='custom'||(Number(arrow.dataset.step)<0?value<=1:value>=limit);
    };
    const apply=value=>{const s=state();if(!s)return;api().setRow(Math.max(1,Math.min(max(s),Math.round(Number(value)||1))));lastRow=null;sync();after();};
    const arrow=direction=>{const b=doc.createElement('button');b.type='button';b.className='may-rows-step';b.dataset.dir=direction<0?'left':'right';b.dataset.step=String(direction);b.title='Сдвинуть ось ромба на одну строку '+(direction<0?'вверх':'вниз');b.setAttribute('aria-label',b.title);b.onclick=event=>{event.stopPropagation();apply((Number(state()?.row)||max(state()))+direction);};return b;};
    const caption=doc.createElement('span');caption.className='may-rombo-axis-caption';caption.textContent='Ось';line.append(arrow(-1),caption,input,arrow(1));input.onclick=event=>event.stopPropagation();input.onkeydown=event=>{event.stopPropagation();if(event.key==='Enter'){event.preventDefault();apply(input.value);}};input.addEventListener('change',()=>apply(input.value));
    toggle.onclick=event=>{event.stopPropagation();const s=state();if(s){api().set(!s.on);sync();after();}};
    dedupe.onclick=event=>{event.stopPropagation();const s=state();if(s&&!dedupe.disabled){api()?.setSeam?.(s.seam==='dedupe'?'between':'dedupe');sync();after();}};
    turn.onclick=event=>{event.stopPropagation();api()?.cycleAngle?.(1);sync();after();};turn.oncontextmenu=event=>{event.preventDefault();event.stopPropagation();api()?.cycleAngle?.(-1);sync();after();};
    let assemblyList=null;const placeAssembly=(list,owner)=>{assemblyList=list;list.classList.add('may-rombo-assembly-options');const entries=options();[...list.querySelectorAll(':scope > .gz-hx')].forEach((node,index)=>{const entry=entries[index],disabled=entry?.available===false;node.setAttribute('role','button');node.setAttribute('aria-disabled',String(disabled));node.tabIndex=disabled?-1:0;node.title=entry?.label+(disabled?' — '+entry.reason:'');node.classList.toggle('gz-off-dis',disabled);node.onkeydown=event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();event.stopPropagation();if(!disabled)node.click();}};});if(mobileMenu.matches)placeRomboAssemblyList(list,owner);};
    const reflowAssembly=()=>{if(assemblyList?.isConnected&&mobileMenu.matches)placeAssembly(assemblyList,assembly);};
    window.addEventListener('resize',reflowAssembly);window.visualViewport?.addEventListener('resize',reflowAssembly);window.visualViewport?.addEventListener('scroll',reflowAssembly);
    ZerkGrozd.listHover(assembly,{options:()=>options().map((entry,index)=>({name:(index+1)+'. '+entry.label,on:Number(state()?.assembly)===entry.id,pick:()=>{if(options().find(option=>option.id===entry.id)?.available===false)return;api()?.setAssembly?.(entry.id);sync();after();}})),color:()=>getComputedStyle(host).getPropertyValue('--c').trim()||'#73e4a5',host:()=>doc.body,col:()=>host,placed:placeAssembly,closed:()=>{assemblyList=null;}});
    window.addEventListener('may-rombo-change',sync);sync();return{sync,assemblyName};
  }
  function mountHorrSections(group, { storage = localStorage, after = () => {}, openGroup = () => {} } = {}) {
    if (!group) return null;
    const doc = group.ownerDocument, win = doc.defaultView;
    const sections = [['size', 'Размер', 'line'], ['build', 'Построение', 'steps'], ['fields', 'Поля', 'field'], ['rombo', 'Ромбо', 'tri'], ['overlay', 'Наложение', 'plusRing'], ['run', 'Прогон', 'play']];
    const key = 'mayatnik-horr-section-v1', openKey = 'mayatnik-horr-section-open-v1';
    const controls = [...group.querySelectorAll('[data-horr-section]')], host = controls[0]?.closest('.gz-wide');
    if (!host || !controls.length) return null;
    const valid = id => sections.some(([value]) => value === id);
    let selected = null, last = 'size'; group.mayHorrRevision = 0;
    try { const saved = storage.getItem(key); if (valid(saved)) last = saved; if (storage.getItem(openKey) === '1') selected = last; } catch (_) {}
    const main = doc.createElement('div'); main.className = 'gz-wide may-horr-main';
    const home = doc.createElement('div'); home.className = 'may-horr-home';
    host.before(main, home); home.append(host);
    // Moving the whole host preserves parents, sibling slots and mini keys of every setting.
    // The two common commands have explicit data-n keys, independent of their parent.
    const common = [...host.children].filter(node => !node.hasAttribute('data-horr-section') && node.matches('[data-n="bReset"],[data-n="resetTransport"]'));
    const popup = doc.createElement('div'); popup.className = 'may-horr-popup'; popup.dataset.id = 'horr'; popup.id = 'mayHorrPopup';
    popup.setAttribute('role', 'group'); popup.hidden = true; popup.mayHorrOwner = group; doc.body.append(popup);
    const buttons = new Map();
    for (const [id, name, kind] of sections) {
      const button = doc.createElement('button'); button.type = 'button'; button.className = 'gz-hx may-horr-trigger';
      button.dataset.n = 'horrSection:' + id; button.dataset.horrTrigger = id; button.title = name + ': открыть настройки';
      button.setAttribute('aria-label', name); button.setAttribute('aria-expanded', 'false'); button.setAttribute('aria-haspopup', 'true'); button.setAttribute('aria-controls', popup.id);
      const glyph = doc.createElement('i'); glyph.className = 'gz-ic'; glyph.style.backgroundImage = icon(button, kind); glyph.setAttribute('aria-hidden', 'true');
      const label = doc.createElement('span'); label.className = 'gz-nm'; label.textContent = name; button.append(glyph, label);
      const arrow = doc.createElementNS('http://www.w3.org/2000/svg', 'svg'); arrow.classList.add('may-horr-arrow'); arrow.setAttribute('viewBox', '0 0 8 16'); arrow.setAttribute('aria-hidden', 'true');
      const path = doc.createElementNS(arrow.namespaceURI, 'path'); path.setAttribute('d', 'M1 1L7 8L1 15'); arrow.append(path); button.append(arrow);
      button.addEventListener('click', event => { event.stopPropagation(); choose(selected === id ? null : id); });
      button.addEventListener('keydown', event => {
        const index = sections.findIndex(([value]) => value === id);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp' || event.key === 'Home' || event.key === 'End') {
          event.preventDefault(); event.stopPropagation();
          const next = event.key === 'Home' ? 0 : event.key === 'End' ? sections.length - 1 : (index + (event.key === 'ArrowDown' ? 1 : -1) + sections.length) % sections.length;
          buttons.get(sections[next][0]).focus({ preventScroll: true });
        } else if (event.key === 'ArrowRight' || event.key === 'ArrowLeft') {
          event.preventDefault(); event.stopPropagation(); choose(id);
          focusable()[0]?.focus({ preventScroll: true });
        }
      });
      buttons.set(id, button); main.append(button);
    }
    main.append(...common);
    const focusable = () => [...host.querySelectorAll('button,input,select,[tabindex]')].filter(node => !node.disabled && !node.closest('[hidden],[inert],[data-horr-inactive="true"]') && node.tabIndex >= 0 && node.getClientRects().length);
    function place() {
      const visible = selected && group.classList.contains('gz-open');
      if (!visible) { popup.hidden = true; if (host.parentNode !== home) home.append(host); return; }
      if (host.parentNode !== popup) popup.append(host);
      const button = buttons.get(selected), style = win.getComputedStyle(button);
      for (const name of ['--c', '--gz-w', '--gz-h', '--gz-n', '--gz-bg', '--gz-txt', '--gz-mut']) { const value = style.getPropertyValue(name); if (value) popup.style.setProperty(name, value); }
      popup.style.font = style.font; popup.setAttribute('aria-label', sections.find(([id]) => id === selected)[1]); popup.hidden = false;
      const edge = 14, maxHeight = Math.max(24, win.innerHeight - edge * 2), scroll = host.scrollHeight > maxHeight;
      popup.style.maxHeight = maxHeight + 'px'; popup.style.overflowY = scroll ? 'auto' : 'visible'; popup.style.overflowX = scroll ? 'hidden' : 'visible';
      popup.style.padding = scroll ? '14px 6px' : '0'; popup.style.width = scroll ? '148px' : '120px';
      const r = button.getBoundingClientRect(), width = scroll ? 148 : 120, right = r.right + 6, left = r.left - width - 6;
      const side = right + width <= win.innerWidth - edge || left < edge && win.innerWidth - r.right >= r.left ? 'right' : 'left';
      popup.dataset.side = side; button.dataset.listSide = side;
      const height = popup.getBoundingClientRect().height || Math.min(popup.scrollHeight, win.innerHeight - edge * 2);
      popup.style.left = Math.max(edge, Math.min(side === 'right' ? right : left, win.innerWidth - width - edge)) + 'px';
      popup.style.top = Math.max(edge, Math.min(r.top, win.innerHeight - height - edge)) + 'px';
    }
    const choose = (id, persist = true, refresh = true) => {
      if (id !== null && !valid(id)) return false;
      const previous = selected, focused = doc.activeElement, leaving = controls.find(node => node.contains(focused) && node.dataset.horrSection !== id);
      if (leaving) buttons.get(id || previous || last)?.focus({ preventScroll: true });
      selected = id;
      if (id) last = id;
      for (const node of controls) { const hidden = node.dataset.horrSection !== selected; node.dataset.horrInactive = String(hidden); node.inert = hidden; }
      for (const [value, button] of buttons) { button.setAttribute('aria-expanded', String(value === selected)); button.classList.toggle('gz-on', value === selected); }
      if (persist) { group.mayHorrRevision++; if (id) openGroup(); try { if (id) storage.setItem(key, id); storage.setItem(openKey, id ? '1' : '0'); } catch (_) {} }
      place(); if (refresh) { after(); place(); } return true;
    };
    const listContains=target=>[...doc.querySelectorAll('.gz-ladder')].some(list=>list.owner&&host.contains(list.owner)&&(target?list.contains(target):list.matches(':hover')));
    const outside = event => { if (selected && !main.contains(event.target) && !popup.contains(event.target) && !listContains(event.target) && !event.target.closest?.('[data-may-search-ui]')) choose(null); };
    const keys = event => {
      if (!selected || popup.hidden) return;
      const search = win.mayButtonSearch?.getState(); if (event.key === 'Escape' && (search?.open || search?.current)) return;
      if (event.key === 'Escape') { event.preventDefault(); event.stopImmediatePropagation(); const owner = buttons.get(selected); choose(null); owner.focus({ preventScroll: true }); }
      else if (popup.contains(event.target) && !event.target.matches('input,select,textarea')) {
        const items = focusable(), index = items.indexOf(event.target);
        if (event.key === 'ArrowDown' || event.key === 'ArrowUp') { event.preventDefault(); event.stopPropagation(); items[(index + (event.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length]?.focus(); }
        else if (event.key === 'ArrowLeft' && popup.dataset.side === 'right' || event.key === 'ArrowRight' && popup.dataset.side === 'left') { event.preventDefault(); event.stopPropagation(); buttons.get(selected).focus({ preventScroll: true }); }
      }
    };
    doc.addEventListener('pointerdown', outside, true); doc.addEventListener('keydown', keys, true);
    win.addEventListener('resize', place); doc.addEventListener('scroll', place, true);
    const observer = new win.MutationObserver(place); observer.observe(group, { attributes: true, attributeFilter: ['class', 'style'] });
    const sizeObserver = win.ResizeObserver ? new win.ResizeObserver(place) : null; sizeObserver?.observe(host); sizeObserver?.observe(group);
    choose(selected, false, false);
    return { get: () => selected, choose, buttons, popup, place,
      restoreLayout(value={}){last=valid(value.section)?value.section:'size';choose(value.open==='1'?last:null,false);},
      contains(owner, target) { return owner === group && !popup.hidden && ((target ? popup.contains(target) : popup.matches(':hover'))||listContains(target)); },
      reveal(target) { const node = target?.closest('[data-horr-section]'); if (!node || !controls.includes(node)) return null; const previous = selected, revision = group.mayHorrRevision; choose(node.dataset.horrSection, false); return () => { if (revision === group.mayHorrRevision) choose(previous, false); }; },
      destroy() { observer.disconnect(); sizeObserver?.disconnect(); doc.removeEventListener('pointerdown', outside, true); doc.removeEventListener('keydown', keys, true); doc.removeEventListener('scroll', place, true); win.removeEventListener('resize', place); choose(null, false, false); popup.remove(); }
    };
  }
  window.mayHorrSections = mountHorrSections(document.querySelector('.gz-group[data-id="horr"]'), { after: () => { rail.refresh(); placeTools(); }, openGroup: () => rail.open('horr') });
  function mountViewUtilities(view,doc=document){
    let row=doc.getElementById('mayInfoDiamond');if(!row){row=doc.createElement('div');row.id='mayInfoDiamond';row.className='gz-hx gz-pair gz-split gz-split3 may-view-utilities';row.dataset.noMini='';row.setAttribute('role','group');row.setAttribute('aria-label','Поиск кнопок, инструкция и подсказки');}
    const brand=doc.querySelector('header > .may-brand'),bar=doc.getElementById('mayMobileBar');
    // Standalone third branding row, directly below the Mayatnik title.
    const host=mobileMenu.matches&&bar?bar:brand;
    if(host&&row.parentElement!==host){if(host===brand)brand.querySelector('.may-brand-title').after(row);else host.append(row);}
    for(const [i,id,label,title]of [[0,'mayButtonSearchTrigger','⌕','Найти кнопку по названию или подсказке'],[1,'mayAbout','i','Инструкция по Маятнику'],[2,'mayHelp','?','Подсказки к кнопкам и координаты']]){
      const b=doc.getElementById(id);if(!b)continue;if(b.parentElement!==row)row.insertBefore(b,[...row.children].find(n=>Number(n.dataset.utilityPart)>i)||null);
      b.style.removeProperty('left');b.style.removeProperty('top');if(b.dataset.utilityPart===String(i))continue;b.dataset.utilityPart=String(i);b.className='gz-half gz-h'+i;b.title=title;b.setAttribute('aria-label',title);
      const width=i===1?48:45;
      const face=i===0?'M12 .5H44.3L36.7 23.5H12L.7 12Z':i===2?'M8.3 .5H33L44.3 12 33 23.5H.7Z':'M8.3 .5H47.3L39.7 23.5H.7Z',sides=i===0?'M12 .5L.7 12 12 23.5M44.3 .5L36.7 23.5':i===2?'M8.3 .5L.7 23.5M33 .5L44.3 12 33 23.5':'M8.3 .5L.7 23.5M47.3 .5L39.7 23.5';
      b.innerHTML='<svg class="may-utility-frame" viewBox="0 0 '+width+' 24" aria-hidden="true"><path class="may-utility-face" d="'+face+'"/><path class="may-utility-side" d="'+sides+'"/></svg>'+(i===0?'<svg class="may-utility-loupe" viewBox="0 0 24 24" aria-hidden="true"><circle cx="10" cy="10" r="4"/><path d="m13 13 5 5"/></svg>':'<span>'+label+'</span>');
    }return row;
  }
  // All canonical axes controls and cleanup actions now exist; keep the rail group/key.
  if(window.mayMeetingContinuation){
    const control=window.mayMeetingContinuation, row=ptGroup('Продолжение');
    row.parentElement.dataset.k='Продолжение';
    row.parentElement.classList.add('may-continuation-group');
    const probe=document.createElement('button');
    const describe=(button,title)=>{
      button.title=title;
      if(button.getAttribute('aria-label')!==title)button.setAttribute('aria-label',title);
    };
    const command=(key,kind,label,title,action)=>{
      const button=ptBtn(key,kind,probe,action);
      button.classList.add('gz-hx');
      button.querySelector('i').classList.add('gz-ic');
      const name=document.createElement('span');
      name.className='gz-nm';name.textContent=label;button.append(name);
      describe(button,title);
      return button;
    };
    const update=action=>()=>{action();placeTools();};
    const pressed=(button,state)=>{
      button.classList.toggle('gz-on',state===true);
      if(button.getAttribute('aria-pressed')!==String(state))button.setAttribute('aria-pressed',String(state));
    };
    const setLabel=(button,label)=>{
      const name=button.querySelector('.gz-nm');
      if(name.dataset.continuationLabel!==label){name.dataset.continuationLabel=label;name.textContent=label;}
    };
    const list=(key,kind,label,title,entries,current,set)=>{
      const owner=command(key,kind,label,title,null);
      owner.dataset.listTitle=label;
      ZerkGrozd.listHover(owner,{
        options:()=>entries.map(([value,name])=>({
          key:value,name,on:current()===value,
          pick:()=>{if(!owner.disabled&&current()!==value)set(value);}
        })),
        color:()=>getComputedStyle(owner).getPropertyValue('--c').trim(),
        host:()=>row.parentElement,
        col:()=>row,
        after:()=>placeTools()
      });
      return owner;
    };
    const toggle=command('meetingContinuation','steps','Включить','Включить продолжение битов от точки встречи',
      update(()=>control.set(!control.get())));
    const rectangle=command('meetingContinuationRectangle','square','Прямоугольник',
      'Начать Маятник с текущего рисунка в прямоугольнике постоянного размера',async()=>{
        rectangle.disabled=true;
        try{await control.startRectangle();}finally{rectangle.disabled=false;placeTools();}
      });
    const operation=list('meetingContinuationOperation','copy','Наложение','Наложение: A — бит Маятника, B — бит продолжения',
      control.modes,control.mode,control.setMode);
    const edge=list('meetingContinuationEdge','mirror','Нижний край','Нижний край: прямо, отражение от последней строки или перенос вверх в тот же столбец',
      control.edges,control.edge,control.setEdge);
    const directions=control.directions.map(([flag,label],index)=>{
      const button=document.createElement('button');
      button.type='button';button.className='gz-half gz-h'+(index%2);
      describe(button,'Продолжение: '+label.toLowerCase());
      button.append(document.createTextNode(label));
      button.onclick=update(()=>control.setDirection(control.direction()^flag));
      return {flag,button};
    });
    const pair=(label,items)=>{
      const line=document.createElement('div');
      line.className='gz-hx gz-pair gz-split may-continuation-pair';
      line.setAttribute('role','group');line.setAttribute('aria-label',label);
      line.append(...items.map(({button})=>button));
      return line;
    };
    const allMask=directions.reduce((mask,{flag})=>mask|flag,0);
    const all=command('meetingContinuationDirection','grid4','Все','Включить или выключить все направления продолжения',
      update(()=>control.setDirection(control.direction()===allMask?0:allMask)));
    const highlight=command('meetingContinuationHighlight','target','Пересечение','Подсветить клетки, где присутствуют и бит Маятника, и бит продолжения',
      update(()=>control.setHighlight(!control.highlight())));
    const axes=command('meetingContinuationAxes','axes','Скрыть оси','Скрыть точку встречи и оси',
      update(()=>control.setAxesHidden(!control.axesHidden())));
    const gif=command('meetingContinuationGif','record','4 GIF','Собрать четыре GIF по направлениям продолжения',()=>control.openGif());
    const squares=command('meetingContinuationSquareGif','grid4','GIF квадраты','Собрать GIF квадратов от точки оси по всем кадрам',()=>control.openSquareGif());
    const settings=[operation,pair('Вертикальные направления',directions.slice(0,2)),
      pair('Горизонтальные направления',directions.slice(2)),all,edge,highlight,axes];
    row.append(toggle,...settings,rectangle,gif,squares);
    toolSync.push(()=>{
      const on=control.get(),mask=control.direction(),hidden=control.axesHidden();
      const label=on?'Выключить':'Включить',axesLabel=hidden?'Показать оси':'Скрыть оси';
      const fixed=control.rectangle();
      setLabel(rectangle,fixed?'Обычное поле':'Прямоугольник');
      describe(rectangle,fixed?'Вернуться к обычному полю Маятника':'Начать Маятник с текущего рисунка в прямоугольнике постоянного размера');
      pressed(rectangle,fixed);
      setLabel(toggle,label);describe(toggle,label+' продолжение битов от точки встречи');pressed(toggle,on);
      for(const button of settings)button.hidden=!on;
      for(const {flag,button} of directions)pressed(button,!!(mask&flag));
      pressed(all,mask===allMask?true:mask?'mixed':false);
      edge.disabled=!(mask&1);
      highlight.disabled=!mask;pressed(highlight,control.highlight());
      setLabel(axes,axesLabel);describe(axes,(hidden?'Показать':'Скрыть')+' точку встречи и оси');pressed(axes,hidden);
    });
  }
  const axesPanel=window.MayatnikAxesPanel?.mount(gAxis,{icon,short:text=>window.HubButtonText?.shortCaption(text)||text,after:()=>{rail.refresh();placeTools();}});
  if(axesPanel)toolSync.push(axesPanel.sync);
  mountViewUtilities(gView);
  const brandRefresh=document.querySelector('.may-brand-title');
  if(brandRefresh){
    brandRefresh.setAttribute('role','button');brandRefresh.tabIndex=0;
    brandRefresh.title='Обновить страницу';brandRefresh.setAttribute('aria-label','Маятник: обновить страницу');
    brandRefresh.addEventListener('click',()=>window.location.reload());
    brandRefresh.addEventListener('keydown',event=>{if(event.key==='Enter'||event.key===' '){event.preventDefault();if(!event.repeat)brandRefresh.click();}});
  }
  // v0.158: «меню в одну полоску, с выпадающими списками для каждой группы» — в шапке видны только названия групп;
  // щелчок по названию раскрывает её кнопки списком под ним (открыт один), щелчок мимо или Esc — закрыть.
  // Пока какой-то список открыт, наведение на соседнее название переключает на него. Точка у названия — в группе что-то включено.
  { tools.classList.add('pt-dd'); let open = null, grid = null; const narrow = mobileMenu;   // grid — раскладка по сетке (v0.225)
    narrow.addEventListener('change', () => shut());
    // v0.163: (getClientRects, а не offsetParent: у fixed-списка на телефоне он null) рамка списка — зубцами по бокам (ряд 24 px, как кнопки), высота — целым числом рядов; рисунок — SVG фоном, тот же контур — clip-path
    // v0.447: the scoped SVG adapter draws the silhouette from real control bounds.
    const zig = r => { r.style.height = ''; r.style.clipPath = 'none'; r.style.backgroundImage = 'none'; };
    // v0.165: «у этих кнопок тоже закреп» — значок закрепа у названия группы, как в рейке: закреплённый список не закрывается
    // (щелчок мимо, Esc, открытие другой группы). На телефоне закреп не действует — там список один, на всю ширину.
    const PIN_DD = 'mayatnik-dd-pins', keyOf = g => g.dataset.k || g.querySelector('.pt-l').firstChild.textContent.trim();   // data-k — у «Правки»-кнопки (v0.229)
    let pins = new Set(); try { pins = new Set(JSON.parse(localStorage.getItem(PIN_DD) || '[]')); } catch (_) {}
    // v0.166: «если закреп сверну, то не убирай закреп-галку… только если закреп уберу» — щелчок по названию закреплённой группы
    // только сворачивает её (закреп горит), развернул снова — опять не закрывается; снимается закреп только значком
    const FOLD_DD = 'mayatnik-dd-fold'; let folds = new Set(); try { folds = new Set(JSON.parse(localStorage.getItem(FOLD_DD) || '[]')); } catch (_) {}
    const saveDd = () => { try { localStorage.setItem(PIN_DD, JSON.stringify([...pins])); localStorage.setItem(FOLD_DD, JSON.stringify([...folds])); } catch (_) {} };
    const pinned = g => !narrow.matches && pins.has(keyOf(g)) && !g.classList.contains('pt-btn'), stay = g => pinned(g) && !folds.has(keyOf(g)), groupsAll = () => [...tools.querySelectorAll('.pt-g')];
    const searchRevealGroups=new Set();
    const place = g => { const r = g.querySelector('.pt-r'); r.style.left = r.style.top = '';
      // v0.172: «ширину, где можно, сделай как у заголовка» — список не уже названия группы и не шире своих кнопок (CSS: width max-content)
      r.style.minWidth = narrow.matches ? '' : (g.querySelector('.pt-l').offsetWidth + 4) + 'px'; requestAnimationFrame(() => zig(r));
      // v0.460: фиксированный мобильный список привязан к своему заголовку, а не к левому краю окна.
      if (narrow.matches || !g.classList.contains('pt-bot')) { const h = g.querySelector('.pt-l').getBoundingClientRect();if(narrow.matches)r.style.maxHeight=Math.max(24,innerHeight-h.bottom-12)+'px';r.style.left = Math.max(4, Math.min(h.left, popupRight() - r.offsetWidth - 4)) + 'px'; r.style.top = (h.bottom + 2) + 'px'; return; }
      const b = r.getBoundingClientRect(); if (b.right > popupRight() - 4) r.style.left = Math.min(0, popupRight() - 4 - b.right) + 'px'; };
    // Списки стоят под своей шапкой; соседние раскрытые группы не сдвигают их вбок.
    const alignOpen = () => { for (const g of groupsAll()) if (g.classList.contains('pt-open')) place(g); };
    const setOpen = (g, on) => { g.classList.toggle('pt-open', on); g.classList.toggle('pt-pinned', pinned(g)); ZerkGroupHeader.sync(g.querySelector('.pt-l'),{open:on,pinned:pinned(g)}); if (on) place(g); requestAnimationFrame(() => requestAnimationFrame(alignOpen)); };
    const pinsSync = () => { for (const g of groupsAll()) { const on = stay(g) || g === open || searchRevealGroups.has(g); if (g.classList.contains('pt-open') !== on) setOpen(g, on); else {g.classList.toggle('pt-pinned', pinned(g));ZerkGroupHeader.sync(g.querySelector('.pt-l'),{pinned:pinned(g)});} } };
    addEventListener('resize', () => { grid?.relayout(); for (const g of groupsAll()) if (g.classList.contains('pt-open')) { place(g); zig(g.querySelector('.pt-r')); } requestAnimationFrame(alignOpen); });
    const shut = () => { if (!open) return; const g = open; open = null; if (!stay(g)) setOpen(g, false); };
    const show = (g,explicit=false) => { const k=keyOf(g);if(folds.has(k)){if(!explicit)return;folds.delete(k);saveDd();}if (open === g) return; shut(); open = g; if (!g.classList.contains('pt-open')) setOpen(g, true); };
    // Temporary discovery does not alter explicit folds, pins or saved opening.
    window.mayMenuSearchReveal=(target,control)=>{const releaseHorr=window.mayHorrSections?.reveal(control);if(releaseHorr)return releaseHorr;const g=target?.matches('.pt-g')?target:target?.closest('.pt-g');if(!g||g.classList.contains('pt-btn')||!g.querySelector('.pt-r'))return null;
      const releaseAnimatrix=animatrixControls?.reveal(control);
      searchRevealGroups.add(g);setOpen(g,true);let active=true;return()=>{if(!active)return;active=false;releaseAnimatrix?.();searchRevealGroups.delete(g);setOpen(g,stay(g)||g===open);};};
    // v0.229: «отм. и повт. сделай одной кнопкой пополам, и это кнопка в меню» — «Правка» не раскрывается списком: само название — кнопка пополам
    // «↶ Отм. | ↷ Повт.» uses the original history commands, fixed below the three branding rows.
    const ud = gHistory.parentElement, udL = ud.querySelector('.pt-l');
    { ud.classList.add('pt-btn'); ud.dataset.k = 'Правка'; udL.textContent = ''; udL.classList.add('gz-hx','gz-pair','gz-split','may-history-pair');
      const half = (src, glyph, name, index) => { const e = $(src), s = document.createElement('span'), a = document.createElement('span'), n = document.createElement('span');
        s.className = 'gz-half gz-h'+index+' may-history-half'; s.setAttribute('role', 'button'); s.setAttribute('aria-label',index===0?'Отмена':'Повтор'); s.tabIndex = 0; a.className = 'pt-ud-g'; a.textContent = glyph; n.className = 'may-history-name'; n.textContent = name; s.append(a, n);
        const go = () => { if (!e.disabled) { e.click(); placeTools(); } };
        s.addEventListener('click', go); s.addEventListener('keydown', ev => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); go(); } });
        toolSync.push(() => { const off = !!e.disabled; s.classList.toggle('dis', off); s.setAttribute('aria-disabled',String(off)); s.title = tip(e) + (off ? ' — пока нечего' : ''); }); return s; };
      udL.append(half('bFillUndo', '↶', 'Отмена',0), half('bFillRedo', '↷', 'Повтор',1)); }
    for (const g of groupsAll()) { const l = g.querySelector('.pt-l'), row = g.querySelector('.pt-r');
      l.tabIndex = 0; l.setAttribute('role', 'button'); l.setAttribute('aria-haspopup', 'true'); l.setAttribute('aria-expanded', 'false');
      if(g.classList.contains('pt-lib')&&window.MayatnikTemplatePanel){
        // Keep live commands in the standard movable group; the library has a separate launcher.
        for(const b of row.querySelectorAll('[data-n="bFillUndo"],[data-n="bFillRedo"],[data-may-source="bFillUndo"],[data-may-source="bFillRedo"]'))(b.closest('.gz-pair')||b).remove();
        for(const b of row.querySelectorAll('.gz-pair'))if(/Отм/.test(b.textContent)&&/Повт/.test(b.textContent))b.remove();
        row.querySelector('#templateLibraryChoices')?.closest('.gz-control')?.style.setProperty('display','none','important');
        const launcher=document.createElement('div'), launch=document.createElement('button');
        launcher.id='mayTemplateLauncher';launcher.setAttribute('data-no-mini','');
        launch.type='button';launch.id='bTemplatePanel';launch.setAttribute('aria-controls','mayatnikTemplatePanel');
        launcher.append(launch);document.body.append(launcher);
        launch.className='pt-l';launch.title='Битотека';launch.setAttribute('aria-label','Битотека');
        launch.innerHTML='<svg class="may-template-diamond" viewBox="0 0 24 48" aria-hidden="true"><path d="M23.5 1V47L1 24Z"/></svg><svg class="may-template-puzzle" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5h5V4a3 3 0 0 1 6 0v1h5v5h-1a3 3 0 0 0 0 6h1v5h-5v-1a3 3 0 0 0-6 0v1H4v-5H3a3 3 0 0 1 0-6h1Z"/></svg><svg class="may-template-hide" viewBox="0 0 24 24" aria-hidden="true"><path d="M4 4h16v16H4zM8 12h9m-4-4 4 4-4 4"/></svg>';

        const sync=()=>{const open=window.MayatnikTemplatePanel.isOpen(),on=String(open);launch.setAttribute('aria-expanded',on);launch.setAttribute('aria-pressed',on);launch.title=open?'Свернуть Битотеку вправо':'Открыть Битотеку';launch.setAttribute('aria-label',launch.title);};
        launch.onclick=()=>{window.MayatnikTemplatePanel.toggle();sync();};
        addEventListener('mayatnik-template-panel-change',sync);sync();
      }
      const pin = ZerkGroupHeader.parts(l).pin;
      pin.addEventListener('click', e => { e.stopPropagation(); const k = keyOf(g); folds.delete(k); if (pins.has(k)) pins.delete(k); else pins.add(k);
        saveDd(); if (!pins.has(k) && open !== g) setOpen(g, false); pinsSync(); });
      l.onclick = () => { if (pinned(g)) { const k = keyOf(g); if (stay(g)) { folds.add(k); if (open === g) open = null; setOpen(g, false); } else { folds.delete(k); setOpen(g, true); } saveDd(); return; }
        if (open === g && Date.now() - (g._hoverAt || 0) < 900) return;   // только что раскрылся наведением — щелчок его не захлопывает
        open === g ? shut() : show(g,true); };
      // Header and pin keyboard actions are provided by the shared view.
      l.onpointerenter = e => { if (e.pointerType === 'mouse' && !tools.classList.contains('pt-dragging') && open !== g && !g.classList.contains('pt-open')) { g._hoverAt = Date.now(); show(g); } };   // v0.170: «раскрывай сразу при наведении» — мышью без щелчка
      // v0.169: «не скрывается при уходе» — мышь ушла с названия и списка: незакреплённый список закрывается (с запасом 350 мс на переход)
      g._popupLeave = () => { clearTimeout(g._leave);
        g._leave = setTimeout(() => { if (open === g && !stay(g) && !g.matches(':hover') && groupHover?.active()!==g && !popupContains(g)) shut(); }, 350); };
      g.addEventListener('pointerleave', e => { if (e.pointerType === 'mouse') g._popupLeave(); });
      g.addEventListener('pointerenter', () => clearTimeout(g._leave));   // v0.159: на касании enter приходит перед щелчком и закрывал список
      toolSync.push(() => g.classList.toggle('pt-has-on', !!row.querySelector('.on'))); }
    udL.onclick = udL.onkeydown = udL.onpointerenter = null; udL.tabIndex = -1; udL.removeAttribute('role'); udL.removeAttribute('aria-haspopup'); udL.removeAttribute('aria-expanded');   // v0.229: списка нет — жмут половинки
    // v0.193: «дай менять местами» — группу полосы тянут за название вбок, она встаёт между соседями; порядок — в памяти браузера (mayatnik-dd-order)
    // v0.225: «дай двигать кнопки маятника вверху в любое место в сетке, но чтоб не перекрывались» — названия групп, ромбы и «?» тянут куда угодно
    // v0.461: единственная полоса приёма под заголовки, шаг вбок t = 12/√3 ≈ 6,93 px. Второго ряда нет.
    // Место занято — ближайшее свободное в том же ряду; продолжение доступно горизонтальной прокруткой.
    // Память — mayatnik-dd-grid { имя: [столбец, 0, очерёдность] }; старые ряды сохраняются отдельно перед уплотнением.
    // не влезло по ширине окна — место считается заново при раскладке (позже поставленное главнее), память при этом не трогается.
    // Двойной щелчок по пустому месту шапки — всё по умолчанию (прежнее — копией в mayatnik-dd-grid_pered_sbrosom), ещё раз — вернуть.
    // На телефоне сетки нет: полоса листается вбок, как была, порядок — по рядам сетки.
    // v0.232: на компьютере полоса всегда по сетке (без своей раскладки — подряд, как текст); «Правка» («↶ Отм. | ↷ Повт.») закреплена по середине
    // шапки, не тянется, остальные её обходят. «это тоже чтобы можно вверх» — группу левой рейки тянут за шапку в шапку страницы: там она
    // в сетке, кнопки — выпадающим списком под шапкой группы (mayatnik-dd-up — их id, место — в mayatnik-dd-grid как «gz:id»); оттуда — ниже шапки —
    // обратно в рейку. На телефоне такие группы — в рейке.
    { const ORDER = 'mayatnik-dd-order', GRID = 'mayatnik-dd-grid', BAK = 'mayatnik-dd-grid_pered_sbrosom', UPK = 'mayatnik-dd-up', head = tools.closest('header');
      const SX = 12 / Math.sqrt(3), SY = 28, GAP = 4, factory = groupsAll().map(keyOf);
      const ups = () => [...tools.querySelectorAll(':scope > .gz-group')], items = () => [...groupsAll(), frameBar, $('mayCorner'), ...ups()].filter(Boolean);
      const idOf = el => el===frameBar?'@frame':el.id === 'mayCorner' ? '?' : el.classList.contains('gz-group') ? 'gz:' + el.dataset.id : keyOf(el);
      const arrange = keys => { const gs = groupsAll(), at = k => { const i = keys.indexOf(keyOf(k)); return i < 0 ? keys.length + gs.indexOf(k) : i; }, end = gs[gs.length - 1].nextSibling;
        for (const g of [...gs].sort((a, b) => at(a) - at(b))) tools.insertBefore(g, end); };
      try { const k = JSON.parse(localStorage.getItem(ORDER) || 'null'); if (Array.isArray(k)) arrange(k); } catch (_) {}
      let gw = null; try { const v = JSON.parse(localStorage.getItem(GRID) || 'null'); if (v && typeof v === 'object' && !Array.isArray(v)) gw = v; } catch (_) {}
      let repairPending = true; try { repairPending = !localStorage.getItem('mayatnik-dd-single-row-v461'); } catch (_) {}
      const saveGrid = () => { if (gw && !Object.keys(gw).length) gw = null; try { if (gw) localStorage.setItem(GRID, JSON.stringify(gw)); else localStorage.removeItem(GRID); } catch (_) {} };
      const ok = p => Array.isArray(p) && Number.isFinite(p[0]) && Number.isFinite(p[1]), topT = () => Math.max(0, ...Object.values(gw || {}).map(p => +(p && p[2]) || 0));
      let up = []; try { const a = JSON.parse(localStorage.getItem(UPK) || '[]'); if (Array.isArray(a)) up = a.filter(x => typeof x === 'string'); } catch (_) {}
      const saveUp = () => { try { if (up.length) localStorage.setItem(UPK, JSON.stringify(up)); else localStorage.removeItem(UPK); } catch (_) {} };
      // v0.390: «все группы кнопок перемещать — верх, нижняя полоска и левый бок»: группы «внизу» (bot) — в нижней полосе у левого края, список — вверх.
      // Живут в шапке (её стили), стоят position: fixed над полосой; рейки — ещё и в up. Тянуть — как в шапке; отпустили над полосой — вниз, выше — наверх / в рейку
      let bot = []; try { const a = JSON.parse(localStorage.getItem('mayatnik-bot') || '[]'); if (Array.isArray(a)) bot = a.filter(x => typeof x === 'string'); } catch (_) {}
      const saveBot = () => { try { if (bot.length) localStorage.setItem('mayatnik-bot', JSON.stringify(bot)); else localStorage.removeItem('mayatnik-bot'); } catch (_) {} };
      try{if(!localStorage.getItem('mayatnik-horr-group-v441')){if(!up.includes('horr'))up.push('horr');if(!bot.includes('gz:horr'))bot.push('gz:horr');saveUp();saveBot();localStorage.setItem('mayatnik-horr-group-v441','1');}}catch(_){}
      try { if (!localStorage.getItem('mayatnik-areas-bottom-v427')) { if (!bot.includes('Площади')) bot.push('Площади'); saveBot(); localStorage.setItem('mayatnik-areas-bottom-v427', '1'); } } catch (_) { if (!bot.includes('Площади')) bot.push('Площади'); }
      const isBot = el => el!==ud&&el!==frameBar&&bot.includes(idOf(el)), barTop = () => footerBar.getBoundingClientRect().top;
      // v0.406: «в любое место нижней полосы группу поставить без наездов»: своё место — botX[id] (x на экране, куда отпустили); по порядку слева направо,
      // не налезая на соседние группы и на связку «×N | ползунок | время | Хорр», в пределах полосы
      let botX = {}; try { const o = JSON.parse(localStorage.getItem('mayatnik-botx') || '{}'); if (o && typeof o === 'object') botX = o; } catch (_) {}
      queueMicrotask(() => { window.mayBotPlace = placeBot; });   // v0.406: зовёт сдвиг связки нижней полосы (playPlace)
      const saveBotX = () => { try { localStorage.setItem('mayatnik-botx', JSON.stringify(botX)); } catch (_) {} };
      const placeBot = () => { const bar = footerBar, R = bar.getClientRects().length ? bar.getBoundingClientRect() : null;udPlace();
        const list = []; for (const el of items()) { if(el===ud||el.classList.contains('may-docked'))continue;if (d?.on && d.el === el) continue; if (!isBot(el) || narrow.matches || !R) { if (el.classList.contains('pt-bot')) { el.classList.remove('pt-bot'); el.style.bottom = ''; } continue; } list.push(el); }
        if (!R || !list.length) return;
        const busyX = [];
        let def = R.left + 8; const want = el => { const v = +botX[idOf(el)]; return Number.isFinite(v) ? v : def; };
        const occ = busyX.slice();
        for (const el of list.sort((p, q) => want(p) - want(q))) { el.classList.add('pt-bot'); const hd = el.querySelector(':scope > .pt-l, :scope > .gz-head') || el, h = hd.offsetHeight || 24, w = hd.offsetWidth || el.offsetWidth;
          let x = Math.max(R.left + 4, Math.min(R.right - w - 4, want(el))), guard = 0;
          for (let hit = occ.find(([a, b]) => x < b && x + w > a); hit && guard < 40; hit = occ.find(([a, b]) => x < b && x + w > a), guard++) x = hit[1] + 6 + w > R.right - 4 ? Math.max(R.left + 4, hit[0] - w - 6) : hit[1] + 6;
          occ.push([x - 6, x + w + 6]); def = x + w + 6;
          el.style.top = ''; el.style.left = Math.round(x) + 'px'; el.style.bottom = Math.round(innerHeight - R.bottom + (R.height - h) / 2) + 'px'; } };
      const railOrder = [...rail.el.querySelectorAll(':scope > .gz-group')].map(b => b.dataset.id);
      const boxOf = id => [...rail.el.children, ...tools.children].find(b => b.classList.contains('gz-group') && b.dataset.id === id);
      // обратно в рейку: по месту курсора (y) или на своё место по порядку рейки
      const toRail = (box, y) => { const kids = [...rail.el.querySelectorAll(':scope > .gz-group')], ri = railOrder.indexOf(box.dataset.id);
        const at = y == null ? kids.find(k => railOrder.indexOf(k.dataset.id) > ri) : kids.find(k => y < k.getBoundingClientRect().top + 12);
        rail.el.insertBefore(box, at || null); box.style.left = box.style.top = ''; box.style.removeProperty('--gdx'); box.classList.remove('pt-drag'); };
      const placeUps = () => { if(narrow.matches)return;for (const id of up) { const b = boxOf(id); if (!b) continue; if (narrow.matches) { if (b.parentElement !== rail.el) toRail(b); } else if (b.parentElement !== tools) tools.append(b); } };
      // порядок в DOM (телефон, Tab) — по рядам сетки
      const domSort = () => { if (!gw) return; const at = el => gw[idOf(el)], all = items(), a = all.filter(el => ok(at(el))).sort((x, y) => at(x)[1] - at(y)[1] || at(x)[0] - at(y)[0]);
        for (const el of [...a, ...all.filter(el => !ok(at(el)))]) tools.append(el); };
      const room = () => { const T = tools.getBoundingClientRect(), H = head.getBoundingClientRect(), pl = parseFloat(getComputedStyle(head).paddingLeft) || 0;
        return { W: tools.clientWidth, neg: Math.floor(Math.max(0, T.left - H.left - pl) / SX) }; };
      const busy = (row, x, w) => (row || []).some(([a, b]) => x < b + GAP && x + w + GAP > a);
      // Ближайшее к c0 свободное место шириной w в единственном ряду, не ближе GAP к занятым.
      const fit = (occ, w, c0, r0, B) => { let best = null, bd = Infinity;
        const end = Math.max(B.W, ...((occ[0] || []).map(p => p[1])), Math.max(0, c0) * SX) + w + GAP;
        for (let c = 0; c <= Math.ceil(end / SX); c++) { if (busy(occ[0], c * SX, w)) continue;
          const dd = Math.abs(c - c0); if (dd < bd) { bd = dd; best = [c, 0]; } }
        return best; };   // v0.461: верх принимает кнопки только в один ряд, продолжение — вправо.
      // подряд, как текст: первое свободное место не раньше курсора (раскладка по умолчанию и кнопки без своего места)
      const seq = (occ, w, B, [c0]) => { for (let c = Math.max(0, c0); ; c++) if (!busy(occ[0], c * SX, w)) return [c, 0]; };
      let shown = new Map(), sig = '', d = null, rd = null, rdown = null, swallow = false;
      const sigOf = () => tools.clientWidth + ':' + items().map(el => el.getClientRects().length ? el.offsetWidth : 0).join(',');
      const snap = () => { gw = {}; let i = 0; for (const [it, [c, r]] of shown) if (it !== ud) gw[idOf(it)] = [c, r, i++]; };   // своей раскладки ещё нет — снять с того, как стоит сейчас
      // Fourth fixed left control, directly below Hub, title and utilities.
      // The existing callback remains available to field/zoom layout updates.
      const udPlace = () => { const fixed=!narrow.matches;head.classList.toggle('may-history-left',fixed);ud.classList.toggle('may-history-fixed',fixed);ud.classList.remove('pt-bot');ud.style.left=ud.style.top=ud.style.bottom='';if(!fixed)return;
        const controlWidth=udL.getBoundingClientRect().width+'px';if(frameBar.style.getPropertyValue('--may-frame-width')!==controlWidth)frameBar.style.setProperty('--may-frame-width',controlWidth);
      };
      window.mayUdPlace = udPlace;
      let framePlaceRaf=0;
      const framePlace=(refresh=true)=>{
        if(narrow.matches)return;
        const T=tools.getBoundingClientRect(),B=frameBar.getBoundingClientRect(),C=frameBar.querySelector(':scope > .gz-sl').getBoundingClientRect();
        const offset=C.left+C.width/2-B.left,x=Math.round(tools.scrollLeft+innerWidth/2-T.left-offset)+'px';
        if(frameBar.style.left!==x){frameBar.style.left=x;if(refresh&&!framePlaceRaf)framePlaceRaf=requestAnimationFrame(()=>{framePlaceRaf=0;relayout();});}
      };
      window.mayFramePlace=framePlace;
      const relayout = (compact = false) => { const all = items();
        if (narrow.matches) { if (tools.classList.contains('pt-grid')) { tools.classList.remove('pt-grid'); head.classList.remove('may-grid'); tools.style.height = ''; for (const el of all) el.style.left = el.style.top = ''; }if(frameBar.parentElement!==tools)tools.append(frameBar);shown = new Map(); sig = '';placeBot(); alignOpen(); syncRailFlyouts(); window.mayButtonStandardRefresh?.(); return; }
        if(frameBar.parentElement!==tools)tools.append(frameBar);
        tools.classList.add('pt-grid'); head.classList.add('may-grid'); if (!tools.getClientRects().length) return;   // дзен — шапки нет
        const B = room(), occ = [], at = el => gw?.[idOf(el)], held = d?.on && d.el, vis = all.filter(el => el.getClientRects().length && el !== held && !isBot(el) && !el.classList.contains('may-docked'));
        shown = new Map();
        const put = (el, [c], w) => { (occ[0] ||= []).push([c * SX, c * SX + w]); shown.set(el, [c, 0, w]); el.style.left = Math.round(c * SX) + 'px'; el.style.top = '0px'; };
        if(vis.includes(frameBar)){framePlace(false);put(frameBar,[parseFloat(frameBar.style.left)/SX,0],frameBar.offsetWidth);}
        // v0.368: «верхнее меню сделай полосой одной»: все группы — в одну строку, порядок — как стояли (ряд, затем столбец), «Правку» над осью обходят
        const rest = vis.filter(el => el !== ud&&el!==frameBar), key = el => ok(at(el)) ? at(el)[0] + at(el)[1] * 1e-3 : 1e9 + rest.indexOf(el);   // v0.386: в одну строку — порядок по столбцу
        let c1 = 0; for (const el of rest.slice().sort((x, y) => key(x) - key(y))) { const w = el.offsetWidth, pos = !compact && ok(at(el)) ? fit(occ, w, at(el)[0], 0, B) : seq(occ, w, B, [c1]); put(el, pos, w); c1 = pos[0] + Math.ceil((w + GAP) / SX); }
        const T = tools.getBoundingClientRect(); for (const el of ups()) { const s = shown.get(el); if (!s) continue;   // список группы рейки — не за правый край окна
          const over = T.left + s[0] * SX + 244 - (innerWidth - 6); el.style.setProperty('--gdx', over > 0 ? -Math.ceil(over) + 'px' : '0px'); }
        tools.style.height = '42px'; sig = sigOf(); placeBot();
        // v0.462: после сдвига заголовков fixed-списки следуют за ними до следующей отрисовки контура.
        alignOpen(); syncRailFlyouts(); window.mayButtonStandardRefresh?.(); };
      tools.addEventListener('scroll', () => { framePlace(false); if (shown.has(frameBar)) shown.set(frameBar, [parseFloat(frameBar.style.left) / SX, 0, frameBar.offsetWidth]); reopen(); syncRailFlyouts(); window.mayButtonStandardRefresh?.(); }, { passive: true });
      tools.addEventListener('wheel', e => { if (narrow.matches || e.target.closest('.pt-r,.may-rail-list') || tools.scrollWidth <= tools.clientWidth) return; e.preventDefault(); e.stopPropagation(); tools.scrollLeft += Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY; }, { passive: false });
      const reopen = () => { for (const o of groupsAll()) if (o.classList.contains('pt-open')) place(o); requestAnimationFrame(alignOpen); };
      addEventListener('click', e => { if (swallow) { e.stopPropagation(); e.preventDefault(); swallow = false; } }, true);
      const ghost = document.createElement('div'), bg0 = document.createElement('div'), bg1 = document.createElement('div'); ghost.className = 'pt-ghost'; bg0.className = bg1.className = 'pt-gridbg';
      const showGrid = (B, w, c) => { const { W } = B; bg0.style.cssText = `left:0;top:0;width:${W}px;height:24px`;
        bg1.style.cssText = 'left:0;top:0;width:100%;height:100%';
        ghost.style.width = w + 'px'; ghost.style.display = ''; ghost.style.setProperty('--c', c || '#7cbcff'); tools.prepend(bg0); footerBar.prepend(bg1); tools.append(ghost); };
      const hideGrid = () => { ghost.remove(); bg0.remove(); bg1.remove(); $('mayatnikRail').classList.remove('may-drop'); document.body.classList.remove('may-raildrag'); };
      const occOf = skip => { const o = []; for (const [it, [c, r, w]] of shown) if (it !== skip) (o[r] ||= []).push([c * SX, c * SX + w]); return o; };
      const ghostAt = p => { ghost.style.left = Math.round(p[0] * SX) + 'px'; ghost.style.top = p[1] * SY + 'px'; };
      // движение и отпускание слушаются на окне: элемент едет за мышью поверх всего
      addEventListener('pointermove', e => { if (!d || d.dead || e.pointerId !== d.id) return; const el = d.el;
        if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 6) return; shut(); if (!gw) { d.fresh = true; snap(); } const r = el.getBoundingClientRect(); if (el.classList.contains('pt-bot')) { el.classList.remove('pt-bot'); el.style.bottom = ''; }
          Object.assign(d, { on: true, ox: d.x - r.left, oy: d.y - r.top, w: el.offsetWidth, B: room(), occ: occOf(el) });
          tools.classList.add('pt-dragging'); el.classList.add('pt-drag'); showGrid(d.B, d.w, getComputedStyle(el).getPropertyValue('--c').trim()); }
        e.preventDefault(); const T = tools.getBoundingClientRect(), x = e.clientX - d.ox - T.left + tools.scrollLeft, y = e.clientY - d.oy - T.top;
        el.style.left = (e.clientX - d.ox) + 'px'; el.style.top = (e.clientY - d.oy) + 'px';
        d.bot = e.clientY > barTop() - 6;   // v0.390: над нижней полосой — вниз
        d.down = !d.bot && el.classList.contains('gz-group') && e.clientY > head.getBoundingClientRect().bottom + 24;   // группу рейки опустили ниже шапки — обратно в рейку
        $('mayatnikRail').classList.toggle('may-drop', d.down); $('mayFooterBar')?.classList.toggle('may-bbdrop', d.bot); ghost.style.display = d.down || d.bot ? 'none' : '';
        d.acceptTop = e.clientY >= T.top - 6 && e.clientY <= T.top + 30;
        d.at = d.acceptTop ? fit(d.occ, d.w, Math.round(x / SX), 0, d.B) : null;
        ghost.style.display = d.acceptTop && !d.bot ? '' : 'none'; if (d.at) ghostAt(d.at); });
      const end = e => { if (!d || e.pointerId !== d.id) return; const { el, on: moved, at, dead, fresh, down, bot: toBot } = d; $('mayFooterBar')?.classList.remove('may-bbdrop');
        d = e.type === 'esc' ? { id: d.id, dead: true } : null;   // Esc — отмена; щелчок от отпускания потом проглотить
        if (dead) { swallow = e.type === 'pointerup'; setTimeout(() => { swallow = false; }, 0); return; }
        if (!moved) return; const dropLeft = el.getBoundingClientRect().left; if (e.type === 'pointerup') { swallow = true; setTimeout(() => { swallow = false; }, 0); }
        tools.classList.remove('pt-dragging'); el.classList.remove('pt-drag'); hideGrid();
        if (e.type === 'pointerup' && (toBot || down || at)) { const id = idOf(el); bot = bot.filter(x => x !== id); if (toBot) { bot.push(id); botX[id] = Math.round(dropLeft); saveBotX(); if (el.classList.contains('gz-group') && !up.includes(el.dataset.id)) { up.push(el.dataset.id); saveUp(); } } saveBot(); }   // v0.390
        if (e.type === 'pointerup' && toBot) { if (fresh) gw = null; }
        else if (e.type === 'pointerup' && down) { if (fresh) gw = null; else if (gw) delete gw[idOf(el)]; up = up.filter(x => x !== el.dataset.id); saveUp(); saveGrid(); toRail(el, e.clientY); }
        else if (e.type === 'pointerup' && at) { gw[idOf(el)] = [at[0], at[1], topT() + 1]; saveGrid(); domSort(); } else if (fresh) gw = null;
        relayout(); reopen(); };
      addEventListener('pointerup', end, true); addEventListener('pointercancel', end, true);
      addEventListener('keydown', e => { if (e.key === 'Escape' && d?.on) end({ pointerId: d.id, type: 'esc' }); }, true);
      const start = (el, e) => { if (e.button !== 0 || narrow.matches || el === ud) return; d = { el, x: e.clientX, y: e.clientY, id: e.pointerId, on: false }; };
      for (const g of groupsAll()) g.querySelector('.pt-l').addEventListener('pointerdown', e => start(g, e));
      { const c = $('mayCorner'); c.addEventListener('pointerdown', e => start(c, e)); }
      // группа рейки в шапке: шапку группы тянет сетка (перестановку в рейке grozd тут не начинает); щелчок мимо — незакреплённая сворачивается
      tools.addEventListener('pointerdown', e => { const h = e.target.closest('.gz-head'), box = h?.parentElement; if (!h || box?.parentElement !== tools) return;
        e.stopPropagation(); if (!e.target.closest('.gz-pin')) start(box, e); }, true);
      addEventListener('pointerdown', e => { for (const b of ups()) if (b.classList.contains('gz-open') && !b.classList.contains('gz-pinned') && !b.contains(e.target) && !popupContains(b,e.target) && !e.target.closest?.('.gz-ladder')) rail.close(); }, true);
      // группа рейки едет за мышью (grozd, .gz-drag): над шапкой — пунктиром место в сетке; отпустили там — группа наверх
      rail.el.addEventListener('pointerdown', e => { const h = e.target.closest('.gz-head'); rdown = null; if (h && e.button === 0 && !narrow.matches) { const r = h.getBoundingClientRect(); rdown = { ox: e.clientX - r.left, oy: e.clientY - r.top }; } }, true);
      addEventListener('pointermove', e => { if (!rdown) return; const box = rail.el.querySelector(':scope > .gz-group.gz-drag'); if (!box) return;
        if (!rd) { rd = { box, w: box.querySelector('.gz-head').offsetWidth, B: room(), occ: occOf(null) }; document.body.classList.add('may-raildrag'); showGrid(rd.B, rd.w, getComputedStyle(box).getPropertyValue('--c').trim()); }
        box.style.left = (e.clientX - rdown.ox) + 'px';   // grozd в столбце тянет только вверх-вниз — вбок ведём сами
        const T = tools.getBoundingClientRect(), over = e.clientY >= T.top - 6 && e.clientY <= T.top + 30;
        rd.at = over ? fit(rd.occ, rd.w, Math.round((e.clientX - rdown.ox - T.left + tools.scrollLeft) / SX), 0, rd.B) : null;
        rd.bot = e.clientY > barTop() - 6; $('mayFooterBar')?.classList.toggle('may-bbdrop', rd.bot); if (rd.bot) rd.at = null;   // v0.390: группу рейки — вниз
        ghost.style.display = over && !rd.bot ? '' : 'none'; if (over && !rd.bot) ghostAt(rd.at); }, true);
      addEventListener('pointerup', ev => { const rox = rdown?.ox || 0; rdown = null; if (!rd) return; const { box, at, bot: toBot } = rd; rd = null; hideGrid(); $('mayFooterBar')?.classList.remove('may-bbdrop');
        if (toBot) { const dropX = Math.round(ev.clientX - rox); setTimeout(() => { const id = 'gz:' + box.dataset.id; botX[id] = dropX; saveBotX(); if (!up.includes(box.dataset.id)) up.push(box.dataset.id); if (!bot.includes(id)) bot.push(id); saveUp(); saveBot(); tools.append(box); domSort(); relayout(); }, 0); return; }   // v0.390
        if (!at) return;
        setTimeout(() => { if (!gw) snap(); gw['gz:' + box.dataset.id] = [at[0], at[1], topT() + 1]; if (!up.includes(box.dataset.id)) up.push(box.dataset.id);   // grozd уже вернул её в рейку — переносим
          saveUp(); saveGrid(); tools.append(box); domSort(); relayout(); }, 0); }, true);
      // двойной щелчок по пустому месту шапки: своя раскладка есть — по умолчанию (копия остаётся), нет — вернуть копию
      head.addEventListener('dblclick', e => { if (e.target !== head && e.target !== tools) return; let ord = null; try { ord = localStorage.getItem(ORDER); } catch (_) {}
        if (gw || ord || up.length) { try { localStorage.setItem(BAK, JSON.stringify({ grid: gw, order: ord, up })); localStorage.removeItem(ORDER); } catch (_) {}
          for (const b of ups()) toRail(b); gw = null; up = []; saveUp(); saveGrid(); arrange(factory); tools.append($('mayCorner')); }
        else { let b = null; try { b = JSON.parse(localStorage.getItem(BAK) || 'null'); } catch (_) {} if (!b) return;
          gw = b.grid && typeof b.grid === 'object' && !Array.isArray(b.grid) ? b.grid : null; up = Array.isArray(b.up) ? b.up : []; saveGrid(); saveUp();
          try { if (b.order) { localStorage.setItem(ORDER, b.order); const k = JSON.parse(b.order); if (Array.isArray(k)) arrange(k); } localStorage.removeItem(BAK); } catch (_) {} placeUps(); domSort(); }
        shut(); relayout(); reopen(); });
      const repairSavedRows = () => {
        if (!repairPending || narrow.matches || !tools.querySelector('.may-standard')) return;
        repairPending = false;
        try {
          if (gw) localStorage.setItem('mayatnik-dd-grid-before-v461', JSON.stringify(gw));
          relayout(true);
          if (gw) { for (const [el, [c]] of shown) if (el !== frameBar && el !== ud) gw[idOf(el)] = [c, 0, gw[idOf(el)]?.[2] || 0]; saveGrid(); }
          localStorage.setItem('mayatnik-dd-single-row-v461', '1');
        } catch (_) {}
      };
      let dock=null;
      grid = { relayout, tick: () => { dock?.refresh(); if (!narrow.matches && !d?.on && !rd) { repairSavedRows(); if (sigOf() !== sig) relayout(); } },
        touch: k => { if (gw && ok(gw[k])) { gw[k][2] = topT() + 1; saveGrid(); } relayout(); } };   // правый щелчок (ромб ↔ название): тот, кого меняли, остаётся на месте, соседи уступают
      narrow.addEventListener('change', () => { placeUps(); relayout(); }); placeUps(); domSort(); relayout(); toolSync.push(grid.tick);
      const placeHorizontalStrips=()=>{
        const desktop=!narrow.matches,step=window.MayatnikMenuDock.DX;
        const columnLeft=2,left=desktop?(columnLeft+step)+'px':'';
        const brand=head.querySelector(':scope > .may-brand');if(brand)brand.style.setProperty('--may-brand-left',columnLeft+'px');
        // The brand occupies one column; horizontal strips start immediately after that column.
        // Shorten the physical strips too, including their backgrounds and controls.
        for(const strip of [head,footerBar]){strip.style.marginLeft=left;strip.style.marginRight=desktop?'4px':'';}
      };
      placeHorizontalStrips();relayout();
      // v0.509: capture group dragging before the legacy rail/free-bottom handlers.
      dock=window.MayatnikMenuDock?.mount({groups:()=>[...items().filter(g=>g!==ud&&g!==frameBar),...rail.el.querySelectorAll(':scope > .gz-group')],idOf,header:head,tools,footer:footerBar,rail:rail.el,rightEdge:popupRight,leftEdge:()=>2,sideColumnsLeft:true,singleLeftColumn:true,
        sideTop:()=>{const brand=head.querySelector(':scope > .may-brand');return brand?.getClientRects().length?brand.getBoundingClientRect().bottom+2:30;},
        excluded:[ud,frameBar,$('mayTemplateLauncher')],moveToTools:g=>{if(g.classList.contains('gz-group')&&!up.includes(g.dataset.id)){up.push(g.dataset.id);saveUp();}if(g.parentElement!==tools)tools.append(g);g.style.removeProperty('--gdx');},onLayout:()=>{
          placeHorizontalStrips();
          relayout();reopen();}});
      buttonLayoutRestorers.push(values=>{gw=layoutValue(values,GRID,null);up=layoutValue(values,UPK,[]);bot=layoutValue(values,'mayatnik-bot',[]);botX=layoutValue(values,'mayatnik-botx',{});repairPending=false;arrange(layoutValue(values,ORDER,[]));placeUps();domSort();shown=new Map();sig='';dock?.restoreLayout(layoutValue(values,'mayatnik-menu-dock-v509',{}));relayout();}); }
    // Group headers toggle their compact form. History keeps its separate mini mode.
    { const MINI = 'mayatnik-dd-mini', ICO = { 'Точка Ось': '⊹', 'Очистка': '⌫', 'Оси': '✛', 'Правка': '↶', 'Вид': '◉', 'Зеркала': '⋈', 'Шаблон': '▣', 'Шаблоны': '▤', 'Видео': '⏺' };
      ICO['\u042f\u0447\u0435\u0439\u043a\u0438']='\u042f\u0427\u041a';ICO['Аниматрица']='▦';
      let minis = new Set(); try { minis = new Set(JSON.parse(localStorage.getItem(MINI) || '[]')); } catch (_) {}
      const glyph = k => ICO[k] || ([...k][0] && /[^\p{L}\p{N}]/u.test([...k][0]) ? [...k][0] : k.slice(0, 1));
      for (const g of groupsAll()) { const l = g.querySelector('.pt-l'), k = keyOf(g), ic = ZerkGroupHeader.parts(l).icon;ic.textContent = glyph(k);ic.classList.toggle('may-header-abbrev',ic.textContent.length>1);if(!ic.parentNode)l.append(ic);
        const sync = () => { const on = minis.has(k); g.classList.toggle('pt-mini', on);ZerkGroupHeader.sync(l,{mini:on}); l.title = g.classList.contains('pt-btn') ? 'Правка: ↶ отмена · ↷ повтор · закреплена четвёртой слева · правый щелчок — ' + (on ? 'развернуть' : 'свернуть в ромб') : (k==='👓 Очки'?'👓 Поиск':k)+' \u00b7 '+'\u0429\u0435\u043b\u0447\u043e\u043a \u2014 \u043e\u0442\u043a\u0440\u044b\u0442\u044c \u00b7 \u0442\u044f\u043d\u0443\u0442\u044c \u2014 \u043f\u0435\u0440\u0435\u0441\u0442\u0430\u0432\u0438\u0442\u044c \u00b7 \u041f\u041a\u041c \u2014 \u0442\u0440\u0435\u0443\u0433\u043e\u043b\u044c\u043d\u0438\u043a / \u043f\u043e\u043b\u043d\u044b\u0439 \u0437\u0430\u0433\u043e\u043b\u043e\u0432\u043e\u043a'; };
        buttonLayoutRestorers.push(values=>{minis=new Set(layoutValue(values,MINI,[]));sync();});
        sync(); l.addEventListener('contextmenu', e => { e.preventDefault(); e.stopPropagation();
          if(minis.has(k))minis.delete(k);else minis.add(k);if(!g.classList.contains('pt-btn')){folds.add(k);if(open===g)open=null;g._hoverAt=0;setOpen(g,false);saveDd();}
          try { localStorage.setItem(MINI, JSON.stringify([...minis])); } catch (_) {} sync(); grid?.touch(k); for (const o of groupsAll()) if (o.classList.contains('pt-open')) place(o); requestAnimationFrame(alignOpen); }); }
    }
    grid.relayout();   // v0.225: ромбы v0.209 уже свёрнуты — ширины верные
    narrow.addEventListener('change', pinsSync); requestAnimationFrame(() => {
      pinsSync();
      try { const key = localStorage.getItem('mayatnik-dd-open'); const g = groupsAll().find(g => keyOf(g) === key && !g.classList.contains('pt-btn')); if (g && !stay(g)) show(g); } catch (_) {}
    });
    const saveMenuOpen=()=>{if(window.mayBackupRestoring)return;try{localStorage.setItem('mayatnik-dd-open',open?keyOf(open):'');}catch(_){}};window.mayMenuFlush=saveMenuOpen;addEventListener('pagehide',saveMenuOpen);
    buttonLayoutRestorers.push(values=>{pins=new Set(layoutValue(values,PIN_DD,[]));folds=new Set(layoutValue(values,FOLD_DD,[]));open=null;for(const g of groupsAll())if(!g.classList.contains('pt-btn'))setOpen(g,stay(g));const target=groupsAll().find(g=>keyOf(g)===values['mayatnik-dd-open']&&!g.classList.contains('pt-btn'));if(target&&!stay(target))show(target);pinsSync();});
    addEventListener('may-field-template-selected', () => {
      open = null;
      searchRevealGroups.clear();
      for (const group of groupsAll()) {
        clearTimeout(group._leave);
        if (!group.classList.contains('pt-open')) continue;
        if (pinned(group)) folds.add(keyOf(group));
        setOpen(group, false);
      }
      saveDd();
      saveMenuOpen();
      rail.collapseAll();
      groupHover?.clear();
      for (const group of document.querySelectorAll('.may-mobile-open')) group.classList.remove('may-mobile-open');
      if (window.MayatnikTemplatePanel?.isOpen()) window.MayatnikTemplatePanel.setOpen(false);
      if (window.MayatnikMusicPanel?.isOpen()) window.MayatnikMusicPanel.close();
      placeTools();
    });
    addEventListener('pointerdown', e => { if(e.target.closest?.('[data-may-search-ui]'))return;if (open && !open.contains(e.target) && !popupContains(open, e.target)) shut(); }, true);
    addEventListener('keydown', e => { if (e.key === 'Escape') shut(); });
    tools.addEventListener('scroll', shut, { passive: true }); }
  // v0.190: «те кнопки, в которых список, — покажи выводом всех в соседний столбец при наведении, и у таких кнопок стрелки обводкой справа».
  // Наведение на кнопку-список — столбец всех вариантов справа от столбца, где она (список группы полосы или рейка); нынешний — обводкой,
  // щелчок — выбрать. Щелчок, правый и колесо по самой кнопке — как прежде. В полосе столбец лежит в группе: пока мышь на нём, список не закрывается.
  // v0.191: столбец — общий из grozd (ZerkGrozd.listHover; им же — списки рейки «Ход», «Поле», «Поиск», «Серии», «Область» и хаба);
  // здесь — кнопки полосы и кнопки рейки «по кругу» (Зеркало, Аниматрица).
  { const after = () => { rail.refresh(); placeTools(); };
    const mountSegments=(b,options)=>{const palette=b.querySelector(':scope > .pt-dot');b.classList.add('may-segments','gz-pair');if(b.dataset.n==='fixLow')b.classList.add('may-independent-selector');b.replaceChildren();const nodes=options().map((o,i)=>{const part=document.createElement('span');part.className='gz-half';part.textContent=b.dataset.n==='mirOp'?['Zrk','Xr','And'][i]:({Левая:'Лев',Правая:'Прав',копия:'Коп.'})[o.name]||o.name;part.title=b.dataset.n==='fixLow'?'Зеркало ↓ — '+o.name+'. Включить или выключить эту сторону независимо от другой; две включённые части — обе стороны.':b.title+' — '+o.name;b.append(part);return part;});if(palette)b.append(palette);
      b.addEventListener('click',e=>{if(e.target.closest('.pt-dot'))return;e.preventDefault();e.stopImmediatePropagation();const i=nodes.indexOf(e.target.closest('.gz-half'));if(i>=0)options()[i].pick();after();},true);
      toolSync.push(()=>options().forEach((o,i)=>{nodes[i].classList.toggle('gz-on',!!o.on);nodes[i].setAttribute('aria-pressed',String(!!o.on));}));};
    const reg = (b, options) => { if(b&&['fixLow','mirOp'].includes(b.dataset.n)){mountSegments(b,options);return;} if (b) ZerkGrozd.listHover(b, { options, after, color: () => getComputedStyle(b).getPropertyValue('--c').trim() || '#7cbcff',
      host: () => b.closest('.pt-g') || document.body, col: () => b.closest('.pt-col, .pt-r, .gz-rail, .gz-soty, .gz-wide') }); };   // v0.226: в «Виде» — правее своего столбца; v0.232: в группе рейки, поднятой в шапку, — правее её списка
    const fromSelect = (sel, nameOf = o => o.textContent, iconOf = null) => () => [...sel.options].filter(o=>!o.hidden&&!o.disabled).map(o => ({ key:o.value, name: nameOf(o), icon: iconOf?.(o), on: o.value === sel.value,
      pick: () => { if (sel.value === o.value) return; sel.value = o.value; sel.dispatchEvent(new Event('change', { bubbles: true })); } }));
    const viewIcon = new Map(Object.entries(viewIcons).map(([v, [kind, t]]) => { const p = document.createElement('button'); p.title = t; return [v, icon(p, kind)]; }));
    reg(tools.querySelector('[data-n="viewCycle"]'), fromSelect($('view'), o => (viewIcons[o.value] || [, o.textContent])[1], o => viewIcon.get(o.value)));
    reg(tools.querySelector('[data-n="fontCycle"]'), fromSelect($('digitFont')));
    // One exclusive 1/0 control; selecting the active half turns the mode off.
    // Set the final state once: cycling through another active state paints it.
    {
      const source=$('bPaintAxis'),button=tools.querySelector('[data-n="bPaintAxis"]');
      const state=()=>window.mayPaintAxis.get();
      const options=()=>[1,2].map((mode,i)=>({name:'Ось '+(i?'0':'1'),on:state()===mode,pick:()=>{
        if(source.disabled)return;
        const target=state()===mode?0:mode;
        window.mayPaintAxis.set(target);
      }}));
      mountSegments(button,options);
      const parts=[...button.querySelectorAll(':scope > .gz-half')];
      parts.forEach((part,i)=>{part.setAttribute('aria-label','ТочкаОсь: краска по битам '+(i?'0':'1')+'. Повторное нажатие выключает режим.');part.title=part.getAttribute('aria-label');});
      toolSync.push(()=>{parts.forEach(part=>{part.setAttribute('aria-disabled',String(source.disabled));});});
    }
    reg(tools.querySelector('[data-n="fixLow"]'), () => [1,2].map(i => ({ name:window.mayFixLowNames[i], on: !!((window.mayFixLow?.get() || 0) & i), pick: () => window.mayFixLow?.set((window.mayFixLow.get() || 0) ^ i) })));   // v0.222
    reg(tools.querySelector('[data-n="fixAxis"]'), () => window.mayFixAxisNames.map((name, i) => ({ name: name.slice(5), on: (window.mayFixAxis?.get() || 0) === i, pick: () => window.mayFixAxis?.set(i) })));   // v0.216
    { const M = () => window.mayMir, L = () => window.mayMirLists;   // v0.210
      reg(tools.querySelector('[data-n="mirCol"]'), () => L().col.map(([v, name]) => ({ name, on: M()?.col() === v, pick: () => M()?.set('col', v) })));
      reg(tools.querySelector('[data-n="mirOp"]'), () => L().op.map(([v, name]) => ({ name, on: M()?.op() === v, pick: () => M()?.set('op', v) }))); }
    { const Z = () => window.mayFixMirror; reg(tools.querySelector('[data-n="fixMirror"]'), () => ['Выкл', 'Все биты', 'Шахматка 1', 'Шахматка 2', 'XOR', 'AND', 'Шахм. ход', 'Шахм. антиход', 'Ход | антиход', 'Антиход | ход'].map((name, i) => ({ name, on: (Z()?.get() || 0) === i, pick: () => Z()?.set(i) }))); }
    { const e = $('noband'), mode = () => +e.dataset.mode || 0;   // три положения по кругу: каждое change — следующее
      reg(tools.querySelector('[data-n="noband"]'), () => ['Полосы', 'Без полос', 'До треуг.'].map((name, i) => ({ name, on: mode() === i,
        pick: () => { for (let n = 0; n < 3 && mode() !== i; n++) e.dispatchEvent(new Event('change')); } }))); }
    // рейка: кнопки «по кругу» — кнопка находится по месту пункта в группе, как подсказки выше
    const ring = {}; // These modes are now segmented controls, without hover lists.
    for (const g of groups) { const box = rail.el.querySelector('.gz-group[data-id="' + g.id + '"]'); if (!box) continue;
      const wide = t => ['value', 'list', 'control', 'vpair'].includes(t), a = g.items.filter(i => !wide(i.type)), ca = box.querySelectorAll('.gz-soty > .gz-hx');
      a.forEach((it, i) => { const cell=railSourceButtons.get(it.src)||ca[i];if (it.src === 'zSnap' && cell && window.mayZSnap) {
          const Z=window.mayZSnap,current=()=>Z.on()?Z.base():1;
          cell.classList.add('may-snap-control');cell.replaceChildren();
          const label=document.createElement('span');label.className='gz-nm';label.textContent='Кратность';cell.append(label);
          const parts=[['1','Плавный масштаб',()=>Z.set(0)],['◀','Уменьшить кратность на 1',()=>Z.set(Math.max(1,current()-1))],['','Текущая кратность',null],['▶','Увеличить кратность на 1',()=>Z.set(Math.min(10,current()+1))]];
          const nodes=parts.map(([text,title,act])=>{const p=document.createElement('span');p.className='may-snap-part';p.textContent=text;p.title=title;if(act){p.tabIndex=0;p.setAttribute('role','button');p.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();act();rail.refresh();placeTools();}});}cell.append(p);return p;});
          cell.prepend(nodes[1]);
          // Stop the old whole-button toggle; the live source is retained for state and pins.
          cell.addEventListener('click',e=>{e.preventDefault();e.stopImmediatePropagation();const i=nodes.indexOf(e.target.closest('.may-snap-part'));parts[i]?.[2]?.();rail.refresh();placeTools();},true);
          toolSync.push(()=>{const value=String(current());if(nodes[2].textContent!==value)nodes[2].textContent=value;nodes[0].classList.toggle('gz-on',current()===1);nodes[2].classList.toggle('gz-on',current()>1);cell.title='Кратность масштаба: '+value+' · 1 — плавно; 2–10 — степени основания · стрелки меняют на 1';});
        } });
      a.forEach((it, i) => { const cell=railSourceButtons.get(it.src)||ca[i],names = ring[it.src], e = $(it.src); if (!names || !cell || !e) return; const now = () => e.textContent.split(': ')[1];
        reg(cell, () => names.map(name => ({ name, on: now() === name, pick: () => { for (let n = 0; n < names.length && now() !== name; n++) e.click(); } }))); }); } }
  // One centre control; keep the retained source inputs and their handlers.
  { const one=railSourceButtons.get('midOneOn'),zero=railSourceButtons.get('midZeroOn');if(one&&zero){
    zero.classList.add('may-merged-source');zero.style.setProperty('display','none','important');one.classList.remove('gz-pair','gz-split','gz-bs','gz-wl');one.classList.add('may-center-control');one.replaceChildren();one.title='Центр: 0 и 1 включаются независимо; цветные круги меняют их цвета; Центр включает или выключает оба';
    const part=(cls,text,title,run)=>{const n=document.createElement('span');n.className=cls;n.dataset.noMini='';n.textContent=text;n.title=title;n.tabIndex=0;n.setAttribute('role','button');n.setAttribute('aria-label',title);n.addEventListener('click',e=>{e.stopPropagation();run(n);rail.refresh();placeTools();});n.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();e.stopPropagation();n.click();}});one.append(n);return n;};
    const c0=picker($('midZeroColour')),c1=picker($('midOneColour'));
    const sw0=part('may-center-swatch','','Цвет центра 0',c0),bit0=part('may-center-bit','0','Включить или выключить центр 0',()=>$('midZeroOn').click());
    const label=part('may-center-label','Центр','Включить или выключить оба бита центра',()=>{const on=!($('midZeroOn').checked&&$('midOneOn').checked);for(const id of ['midZeroOn','midOneOn'])if($(id).checked!==on)$(id).click();});
    const bit1=part('may-center-bit','1','Включить или выключить центр 1',()=>$('midOneOn').click()),sw1=part('may-center-swatch','','Цвет центра 1',c1);
    for(const [dot,id]of [[sw0,'midZeroColour'],[sw1,'midOneColour']])window.MayatnikColourAuto?.adaptPalette(dot,id,()=>$(id).value);
    one.addEventListener('click',e=>{if(e.target===one)label.click();});
    toolSync.push(()=>{for(const [n,id]of [[bit0,'midZeroOn'],[bit1,'midOneOn']]){n.classList.toggle('gz-on',$(id).checked);n.setAttribute('aria-pressed',String($(id).checked));}for(const [n,id]of [[sw0,'midZeroColour'],[sw1,'midOneColour']])if(n.dataset.colour!==$(id).value){n.dataset.colour=$(id).value;n.style.backgroundColor=$(id).value;}one.classList.toggle('gz-on',$('midZeroOn').checked||$('midOneOn').checked);});
  }}
  // v0.776: три основы отображения выбираются по одной; контуры и цифры — независимые надстройки.
  const bitViewPalette=['lgBitZero','lgBitOne'];
  const viewPaletteSources={col:['lgOverOne','lgOverZero'],bits:bitViewPalette,'overlay-contours':['bitContourColour1','bitContourColour2'],'overlay-digits':['digitZeroColour','digitOneColour']},viewPalettePickers=new Map();
  $('lg').style.setProperty('display','none','important');
  tools.querySelector('[data-n="c2_digitOneColour"]')?.style.setProperty('display','none','important');
  const rgbChoices=[[0,'Чёрный','#000000'],[4,'Красный','#ff0000'],[2,'Зелёный','#00ff00'],[1,'Синий','#0000ff'],[6,'Жёлтый','#ffff00'],[5,'Пурпурный','#ff00ff'],[3,'Голубой','#00ffff'],[7,'Белый','#ffffff']];
  const rgbHint='RGB-соседи: R — ячейка, G — слева, B — справа. Щелчок включает или снимает цветовой фильтр; пустой выбор показывает все цвета.';
  const rgbActive=()=>$('view').value==='rgbNeighbours'&&!!window.mayRGBNeighbours;
  function syncRGBPalette(panel){
    const active=rgbActive();
    panel.dataset.active=String(active);
    const api=window.mayRGBNeighbours,counts=api?.counts?.()||[],selected=api?.filters?.()||[];
    const unavailable=' Доступно в режиме «RGB-соседи».';
    for(const chip of panel.querySelectorAll('.may-rgb-choice')){
      const code=Number(chip.dataset.rgbCode),choice=rgbChoices.find(x=>x[0]===code),count=counts[code]||0,on=selected.includes(code);
      chip.setAttribute('aria-pressed',String(on));chip.classList.toggle('gz-on',on);
      chip.disabled=!active||api.canToggleFilter?.(code)===false;
      const state=on?'Выбран. ':selected.length?'Не выбран. ':'Фильтр не задан: показаны все цвета. ';
      chip.title=active?`${choice[1]} · RGB ${code.toString(2).padStart(3,'0')} · ${count.toLocaleString('ru-RU')} клеток. ${state}${rgbHint}`:choice[1]+'.'+unavailable;
      if(active&&chip.disabled)chip.title+=' Недоступно: поле станет сплошным чёрным или белым.';
      chip.setAttribute('aria-label',chip.title);
    }
    const mode=api?.bw?.()||0;
    for(const option of panel.querySelectorAll('.may-rgb-bw-option')){
      const optionMode=Number(option.dataset.mode),on=optionMode===mode;
      option.setAttribute('aria-pressed',String(on));option.classList.toggle('gz-on',on);
      option.disabled=!active||api.canSetBW?.(optionMode)===false;
      option.title=optionMode===1?'ЧБ: выбранные цвета белые, остальные биты чёрные.':optionMode===0?'Цвт: цветной режим RGB без чёрно-белого преобразования.':'БЧ: выбранные цвета чёрные, остальные биты белые.';
      if(!active)option.title+=unavailable;else if(option.disabled)option.title+=' Недоступно: поле станет сплошным чёрным или белым.';
      option.setAttribute('aria-label',option.title);
    }
  }
  function syncViewSwatches(row){
    const palette=row.dataset.viewOverlay==='contours'?window.mayBitContourPalette?.():null;
    for(const [index,dot] of [...row.querySelectorAll('.may-view-swatch')].entries()){
      const src=$(dot.dataset.source),colour=palette?palette.colours[index]:src.value;
      if(palette){
        dot.style.visibility=colour?'':'hidden';dot.disabled=!colour;
        const title=palette.auto?'Цвет линии «Авто». Изменение включает «Свои».':src.title;
        dot.title=title;dot.setAttribute('aria-label',title);
      }
      if(colour&&dot.dataset.colour!==colour){dot.dataset.colour=colour;dot.style.backgroundColor=colour;}
    }
  }
  function decorateViewPalette(list,owner){
    if(!owner?.dataset.viewMode)return;
    const options=[...$('view').options].filter(o=>!o.hidden&&!o.disabled&&['col','bits','rgbNeighbours'].includes(o.value));
    list.querySelectorAll(':scope > .gz-hx, :scope > .may-contours-group > .gz-hx').forEach((row,i)=>{
      const mode=row.dataset.viewMode||options[i]?.value,ids=viewPaletteSources[mode];
      if(mode==='rgbNeighbours'){
        let panel=row.nextElementSibling?.classList.contains('may-rgb-panel')?row.nextElementSibling:null;
        if(!panel){
          panel=document.createElement('div');panel.className='may-rgb-panel may-rgb-palette';panel.dataset.noMini='';panel.setAttribute('role','group');panel.setAttribute('aria-label','Цветовые фильтры RGB');panel.title=rgbHint;
          const bw=document.createElement('div');bw.className='may-rgb-bw';bw.setAttribute('role','group');bw.setAttribute('aria-label','Режим отображения RGB');
          for(const [mode,label] of [[1,'ЧБ'],[0,'Цвт'],[2,'БЧ']]){
            const option=document.createElement('button');option.type='button';option.className='may-rgb-bw-option';option.dataset.mode=String(mode);option.setAttribute('aria-pressed','false');
            option.innerHTML='<svg viewBox="0 0 36 24" aria-hidden="true"><path d="M1 12 18 1 35 12 18 23Z"/></svg><span>'+label+'</span>';
            option.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(option.disabled)return;window.mayRGBNeighbours?.setBW?.(mode);syncRGBPalette(panel);});bw.append(option);
          }
          panel.append(bw);
          const grid=document.createElement('div');grid.className='may-rgb-grid';panel.append(grid);
          for(const [index,[code,name,colour]]of rgbChoices.entries()){
            const inverted=index>=4,chip=document.createElement('button');chip.type='button';chip.className='may-view-swatch may-rgb-choice';chip.dataset.rgbCode=String(code);chip.setAttribute('aria-label',name);chip.setAttribute('aria-pressed','false');
            const triangle=document.createElementNS('http://www.w3.org/2000/svg','svg');triangle.setAttribute('viewBox','0 0 28 24');triangle.setAttribute('width','28');triangle.setAttribute('height','24');triangle.setAttribute('aria-hidden','true');
            const shape=document.createElementNS(triangle.namespaceURI,'polygon');shape.setAttribute('points',inverted?'14,22 26,2 2,2':'14,2 26,22 2,22');shape.setAttribute('fill',colour);triangle.append(shape);
            for(const cls of ['may-rgb-check-back','may-rgb-check']){const check=document.createElementNS(triangle.namespaceURI,'path');check.setAttribute('class',cls);check.setAttribute('d',inverted?'M9 9 12 12 18 6':'M9 15 12 18 18 12');triangle.append(check);}
            chip.append(triangle);
            chip.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation();});chip.addEventListener('click',e=>{e.preventDefault();e.stopPropagation();if(chip.disabled)return;window.mayRGBNeighbours?.toggleFilter?.(code);syncRGBPalette(panel);});grid.append(chip);
          }
          row.after(panel);
        }
        syncRGBPalette(panel);return;
      }
      if(!ids)return;
      if(!row.classList.contains('may-view-palette')){
        row.classList.add('may-view-palette');row.querySelector('.gz-ic')?.style.setProperty('display','none','important');
        ids.forEach((id,j)=>{const src=$(id),dot=document.createElement('button');dot.type='button';dot.className='may-view-swatch';dot.dataset.noMini='';dot.dataset.source=id;dot.title=src.title||src.getAttribute('aria-label');dot.setAttribute('aria-label',dot.title);
          if(!viewPalettePickers.has(id))viewPalettePickers.set(id,picker(src));
          dot.addEventListener('keydown',e=>{if(e.key==='Enter'||e.key===' ')e.stopPropagation();});
          dot.addEventListener('click',e=>{e.stopPropagation();if(viewModeButtons.has(mode)&&$('view').value!==mode){$('view').value=mode;$('view').dispatchEvent(new Event('change',{bubbles:true}));rail.refresh();placeTools();return;}viewPalettePickers.get(id)(dot,mode==='overlay-contours'?window.mayBitContourPalette?.().colours[j]:undefined);});
          if(j)row.append(dot);else row.prepend(dot);
        });
      }
      syncViewSwatches(row);
    });
  }
   window.addEventListener('may-rgb-neighbours-update',()=>document.querySelectorAll('.may-rgb-palette').forEach(syncRGBPalette));
   $('view').addEventListener('change',()=>document.querySelectorAll('.may-rgb-palette').forEach(syncRGBPalette));
   decorateViewPalette(gModes,viewModeButtons.get('rgbNeighbours'));
   const rgbPanel=gModes.querySelector('.may-rgb-palette');
   if(rgbPanel)toolSync.push(()=>{if(rgbPanel.dataset.active!==String(rgbActive()))syncRGBPalette(rgbPanel);});
   {
     const bit=viewModeButtons.get('bits'),rgb=viewModeButtons.get('rgbNeighbours');
     if(bit&&rgb){
       const pair=document.createElement('div');pair.className='gz-hx gz-pair gz-split may-segments may-bit-rgb-pair';
       pair.dataset.n='bitRgbView';pair.dataset.mayStandardKey='1';pair.setAttribute('role','group');pair.setAttribute('aria-label','Бит или RGB-соседи');
       const dots=[...bit.querySelectorAll(':scope > .may-view-swatch')];
       bit.before(pair);
       for(const [index,mode,label] of [[0,bit,'Бит'],[1,rgb,'RGB']]){
         mode.classList.remove('pt-b','gz-hx','may-view-palette');mode.classList.add('gz-half','gz-h'+index);
         mode.querySelector(':scope > .gz-ic')?.remove();
         const text=mode.querySelector('.gz-nm');text.textContent=label;text.dataset.userLabel='';
         pair.append(mode);
       }
       pair.append(...dots);
       toolSync.push(()=>syncViewSwatches(pair));
     }
   }
   const contourSwatches=gModes.querySelector('[data-view-overlay="contours"]');
   if(contourSwatches)toolSync.push(()=>syncViewSwatches(contourSwatches));
  function nameListButton(b){
    const names={viewCycle:'Виды поля',fontCycle:'Шрифт',fixMirror:'Зеркало ↑',fixAxis:'Ось',mirCol:'Цвет зеркал',noband:'Полосы',layerSelect:'Слои',paintColourReset:'Сброс цветов'};
    const title=b.dataset.listTitle||names[b.dataset.n]||b.querySelector('.gz-nm')?.textContent.trim()||b.title||'Варианты';b.dataset.listTitle=title;b.classList.add('may-named-list');b.setAttribute('aria-label',title);
    let label=b.querySelector(':scope > .may-list-label');if(!label){label=document.createElement('span');label.className='may-list-label';label.textContent=title;b.append(label);}return title;
  }
  function decorateListHeading(list,owner){
    // v0.726: заголовок списка убран — список стоит у своей кнопки, подпись у неё уже есть
    const title=owner.dataset.listTitle||nameListButton(owner);const heading=list.querySelector(':scope > .may-list-heading');if(heading)heading.remove();
    list.classList.remove('may-titled-list');list.classList.remove('may-area-options');list.setAttribute('aria-label',title);
  }
  function listLayout(owner,count){
    const column=owner.closest('.pt-r, .may-rail-list')||owner.closest('.gz-soty, .gz-wide')||owner;
    const r=owner.getBoundingClientRect(),c=column.getBoundingClientRect();
    const n=count??owner.gzList.options().length,layout=window.MayatnikMenuOptions.layout(n,r,c.width?c:r,popupRight(),innerHeight);
    if(owner.dataset.listTitle==='Область'){const full=window.MayatnikMenuOptions.geometry(n).chainHeight+52;layout.scroll=full>layout.maxHeight;layout.top=Math.max(14,Math.min(r.top,innerHeight-Math.min(full,layout.maxHeight)-14));}
    return layout;
  }
  function setListSide(owner,side){if(owner.dataset.listSide!==side){owner.dataset.listSide=side;owner.classList.toggle('may-list-left',side==='left');}}
  function syncListButton(owner){
    if(!window.MayatnikMenuOptions)return;
    if(/^parity(?:Rows|Cells)Levels$/.test(owner.dataset.n))owner.setAttribute('aria-label',owner.title);
    else window.MayatnikMenuOptions.syncOwner(owner);
    if(owner.getClientRects().length)setListSide(owner,listLayout(owner).side);
  }
  let activeList=null;
  // v0.497: only the popup escapes group stacking contexts; its owner stays in place.
  function popupContains(group, target) {
    if(window.mayHorrSections?.contains(group,target)||animatrixControls?.contains(group,target))return true;
    if(window.MayatnikColourAuto?.contains(group,target))return true;
    const list=activeList?.group===group && activeList.list;
    return !!(list?.isConnected && (target ? list.contains(target) : list.matches(':hover')));
  }
  const clearListUnder = () => {if(activeList?.owner.dataset.n==='viewCycle')viewActions.restore();window.MayatnikMenuOptions?.restore(activeList?.owner);const group=activeList?.group;activeList=null;group?._popupLeave?.();document.querySelectorAll('.may-list-hidden, .may-list-dim').forEach(el => el.classList.remove('may-list-hidden', 'may-list-dim'));scheduleGroups();};
  // v0.482: «дрожание всех списков»: grozd пристраивает открытый список каждые 400 мс и зовёт эту функцию; прежде она снимала затемнение со всех,
  // мерила колонку (браузер успевал применить снятие) и ставила заново — переход opacity .12s заставлял кнопки под списком вспыхивать на каждом такте.
  // Теперь затемнение меняется только у тех, кому его надо снять или добавить.
  const hideListUnder = (list, owner) => {
    decorateViewPalette(list,owner);decorateListHeading(list,owner);if(owner.dataset.n==='viewCycle')viewActions.place(list);
    const group = owner.closest('.pt-g, .gz-group, .may-hp-pop');
    if(list.parentNode!==document.body){
      // Shared grozd has already copied owner font/variables and installed option handlers.
      document.body.append(list);
    }
    if(!list.classList.contains('may-popup-portal')){
      list.classList.add('may-popup-portal');
      list.addEventListener('pointerleave',()=>group?._popupLeave?.());
    }
    const column=owner.closest('.pt-r, .may-rail-list')||owner.closest('.gz-soty, .gz-wide')||owner;
    const bounds=column.getBoundingClientRect(),c=bounds.width?bounds:owner.getBoundingClientRect();
    if(window.MayatnikMenuOptions){
      const g=listLayout(owner,list.querySelectorAll(':scope > .gz-hx').length+(owner.dataset.n==='viewCycle'?viewActions.host.children.length:0));setListSide(owner,g.side);
      list.dataset.optionColumns=String(g.cols);if(!/^parity(?:Rows|Cells)Levels$/.test(owner.dataset.n))window.MayatnikMenuOptions.decorate(list,owner);
      Object.assign(list.style,{width:g.width+'px',gridTemplateRows:g.gridTemplateRows,gridTemplateColumns:g.gridTemplateColumns,gridAutoColumns:'120px',top:g.top+'px',left:g.left+'px',maxHeight:g.maxHeight+'px',maxWidth:Math.max(1,Math.min(g.width,popupRight()-g.left-4))+'px'});
      list.style.setProperty('width',g.width+'px','important');list.style.setProperty('max-width',Math.max(1,Math.min(g.width,popupRight()-g.left-4))+'px','important');
      list.style.setProperty('overflow-y',g.scroll?'auto':'visible','important');list.style.setProperty('overflow-x',g.scrollX?'auto':g.scroll?'hidden':'visible','important');
    }else{
    // v0.481: окончательная геометрия списка задаётся здесь; адаптер контура её больше не сдвигает своим таймером.
    const count=list.querySelectorAll(':scope > .gz-hx').length+(owner.dataset.n==='viewCycle'?viewActions.host.children.length:0),maxRows=Math.max(1,Math.floor((innerHeight-54)/26)),space=Math.max(innerWidth-c.right-6,c.left-6),maxCols=Math.max(1,Math.floor((space+6)/126)),cols=Math.min(maxCols,Math.ceil(count/Math.min(7,maxRows))),rows=Math.ceil(count/cols),width=cols*126-6;
    Object.assign(list.style,{width:width+'px',gridTemplateRows:`repeat(${rows},24px)`,gridAutoColumns:'120px',top:Math.max(14,Math.min(owner.getBoundingClientRect().top,innerHeight-Math.min(rows,maxRows)*26-38))+'px',maxHeight:(maxRows*26+24)+'px'});
    list.style.setProperty('overflow-y',rows>maxRows?'auto':'visible','important');
    list.style.setProperty('overflow-x',rows>maxRows?'hidden':'visible','important');
    const right=c.right+6,left=c.left-width-6;
    const x=right+width<=innerWidth-4?right:left>=4?left:Math.max(4,Math.min(right,innerWidth-width-4));
    list.style.left=x+'px';list.style.maxWidth=Math.min(width,Math.max(24,innerWidth-x-4))+'px';
    }
    activeList={list,group,owner};scheduleGroups();
  };
  for (const b of document.querySelectorAll('.gz-lst')) if (b.gzList) {
    // Native rail lists have no source click handler; tool buttons already cycle themselves.
    if(b.classList.contains('gz-list'))b.gzList.cycleOnClick=b.dataset.n!=='paintColourReset';
    nameListButton(b);if(!/^parity(?:Rows|Cells)Levels$/.test(b.dataset.n))window.MayatnikMenuOptions?.install(b);syncListButton(b);
    b.addEventListener('pointerenter',()=>syncListButton(b),true);
    if(/^parity(?:Rows|Cells)Levels$/.test(b.dataset.n)){const placed=b.gzList.placed,closed=b.gzList.closed;
      Object.assign(b.gzList,{placement:'right',placed:(list,owner)=>{placed?.(list,owner);hideListUnder(list,owner);},closed:(...args)=>{closed?.(...args);clearListUnder();}});b.setAttribute('aria-label',b.title);}
    else if(b.dataset.n==='layerSelect'){const closed=b.gzList.closed;b.gzList.closed=(...args)=>{closed?.(...args);clearListUnder();};}
    else if(b.dataset.n==='romboAssembly'){const placed=b.gzList.placed,closed=b.gzList.closed;Object.assign(b.gzList,{placement:()=>mobileMenu.matches?'below':'right',placed:(list,owner)=>{hideListUnder(list,owner);placed?.(list,owner);},closed:(...args)=>{closed?.(...args);clearListUnder();}});}
    else Object.assign(b.gzList, {placement:'right', placed:hideListUnder, closed:clearListUnder});
    // v0.446: an inset, shorter chevron complements the existing right edge.
    if(!b.querySelector(':scope > .may-list-inner-arrow')){
      const arrow=document.createElementNS('http://www.w3.org/2000/svg','svg');arrow.classList.add('may-list-inner-arrow');
      arrow.setAttribute('viewBox','0 0 8 16');arrow.setAttribute('aria-hidden','true');arrow.setAttribute('focusable','false');
      const line=document.createElementNS(arrow.namespaceURI,'path');line.setAttribute('d','M1 1L7 8L1 15');arrow.append(line);b.append(arrow);
    }
  }
  const syncLists=()=>{for(const b of document.querySelectorAll('.gz-lst'))if(b.gzList)syncListButton(b);};
  toolSync.push(syncLists);addEventListener('resize',syncLists);
  // Сведения и действия выбранной фигуры — сворачиваемая панель справа внизу.
  const infoPanel=document.createElement('details');infoPanel.id='mayatnikInfoPanel';infoPanel.open=true;
  const infoTitle=document.createElement('summary');infoTitle.textContent='Сведения';
  // v0.091: скрытые исходные «Сохранить»/«Цвет» с полем цвета — в группу «Шаблон» шапки, чтобы окно цвета открывалось там.
  tools.querySelector('[data-n="bTemplateColour"]')?.parentElement.parentElement.append($('templateActions'));
  infoPanel.append(infoTitle,status);infoRow.append(infoPanel);
  try { infoPanel.open=localStorage.getItem('mayatnik-info-closed')!=='1'; } catch (_) {}   // v0.437: помнить свёрнутые «Сведения».
  infoPanel.addEventListener('toggle',()=>{try{localStorage.setItem('mayatnik-info-closed',infoPanel.open?'0':'1');}catch(_){}});
  // v0.116: «сдвинь ширину под шаблоны ровно» — «Сведения» той же ширины и с тем же правым краем, что и панель «Шаблоны» (она по содержимому)
  if(0)toolSync.push(()=>{const r=railRIn.getBoundingClientRect();if(!r.width||innerWidth<=600){infoPanel.style.width=infoPanel.style.right='';return;}   // v0.182: панель в выпадающей группе — ширину не подгонять
    const w=Math.max(260,Math.round(r.width))+'px',right=Math.max(0,Math.round(innerWidth-r.right))+'px';if(infoPanel.style.width!==w)infoPanel.style.width=w;if(infoPanel.style.right!==right)infoPanel.style.right=right;});
  // v0.100 (правило кнопок): ползунок без подписи — значение на самой дорожке по центру, по краям шевроны «<» «>»
  // (щелчок — шаг, удержание — подряд), бегунок — ромб цветом группы, дорожка — тонкий пунктир. Как ползунки групп Zazerkalius.
  for (const id of ['frame', 'speed']) {
    const el = $(id), label = el?.closest('label'); if (!label) continue;
    const name = [...label.childNodes].filter(n => n.nodeType === 3).map(n => n.textContent.trim()).join(' ').trim();
    for (const n of [...label.childNodes]) if (n.nodeType === 3) n.remove();   // подпись — только в подсказке
    if (!label.title) label.title = name; label.classList.add('may-slide');
    const out = label.querySelector('output'); if (out) out.classList.add('may-slide-v');
    const step = d => { const v = Math.max(+el.min, Math.min(+el.max, +el.value + d)); if (v === +el.value) return;
      el.value = v; el.dispatchEvent(new Event('input', { bubbles: true })); el.dispatchEvent(new Event('change', { bubbles: true })); };
    const chev = (side, d) => { const b = document.createElement('button'); b.type = 'button'; b.className = 'may-chev ' + side; b.tabIndex = -1;
      b.setAttribute('aria-label', d < 0 ? 'Назад на 1' : 'Вперёд на 1'); b.title = (d < 0 ? 'Назад' : 'Вперёд') + ' на 1 · удержание — подряд'; let hold = 0, rep = 0;
      const end = () => { clearTimeout(hold); clearInterval(rep); hold = rep = 0; };
      b.addEventListener('pointerdown', e => { if (e.button !== 0) return; e.preventDefault(); step(d); hold = setTimeout(() => { rep = setInterval(() => step(d), 60); }, 350); });
      for (const t of ['pointerup', 'pointerleave', 'pointercancel', 'blur']) b.addEventListener(t, end);
      b.addEventListener('click', e => e.preventDefault());   // щелчок по кнопке внутри label не должен уводить фокус в ползунок
      return b; };
    label.prepend(chev('l', -1)); label.append(chev('r', 1));
    // v0.451 (ПЛ01/ПЛ02/ПЛ04): дорожка, ромб-бегунок, число между половинами; у кадра — число под бегунком
    const track = document.createElement('span'); track.className = 'may-track';
    const dia = document.createElement('i'); dia.className = 'may-dia'; const tv = document.createElement('b'); tv.className = 'may-tv'; dia.append(tv);
    const val = out || Object.assign(document.createElement('span'), { className: 'may-slide-v' });
    if (id === 'frame') val.classList.add('may-frame-v');
    el.before(track); track.append(dia, val, el);
    let last = '';
    const sync = () => { const lo = +el.min || 0, hi = +el.max || 1, w = track.clientWidth, k = el.value + '|' + w + '|' + hi; if (k === last) return; last = k;
      const x = w * (+el.value - lo) / ((hi - lo) || 1); dia.style.left = x + 'px'; track.style.setProperty('--tx', x + 'px'); label.style.setProperty('--tx', x + 'px');
      tv.textContent = el.value; if (!out) val.textContent = el.value; };
    el.addEventListener('input', sync); el.addEventListener('change', sync); setInterval(sync, 120);
    if (window.ResizeObserver) new ResizeObserver(sync).observe(track); sync();
  }
  // v0.451 (КНП-016): раскрытый бегунок (±4 px) ловит нажатие раньше шеврона и скрытого ползунка — тянется от места захвата, без прыжка
  document.addEventListener('pointerdown', e => {
    if (e.button !== 0) return; const sl = e.target.closest?.('label.may-slide'); if (!sl) return;
    const d = sl.querySelector('.may-dia'), input = sl.querySelector('input[type=range]'); if (!d || !input) return;
    const r = d.getBoundingClientRect(); if (e.clientX < r.left - 4 || e.clientX > r.right + 4 || e.clientY < r.top || e.clientY > r.bottom) return;
    e.preventDefault(); e.stopPropagation();
    const track = input.parentElement, lo = +input.min || 0, hi = +input.max || 1, x0 = e.clientX, v0 = +input.value, px = track.clientWidth / ((hi - lo) || 1);
    const move = ev => { const v = Math.max(lo, Math.min(hi, Math.round(v0 + (ev.clientX - x0) / px))); if (v !== +input.value) { input.value = String(v); input.dispatchEvent(new Event('input', { bubbles: true })); } };
    const up = () => { removeEventListener('pointermove', move); removeEventListener('pointerup', up); removeEventListener('pointercancel', up); input.dispatchEvent(new Event('change', { bubbles: true })); };
    addEventListener('pointermove', move); addEventListener('pointerup', up); addEventListener('pointercancel', up); input.focus({ preventScroll: true });
  }, true);
  // v0.451: тающий контур шеврона наружу при нажатии
  document.addEventListener('pointerdown', e => { const b = e.target.closest?.('label.may-slide > .may-chev'); if (!b) return; b.classList.remove('echo'); void b.offsetWidth; b.classList.add('echo'); });
  document.addEventListener('animationend', e => { if (e.animationName === 'mayStepEcho') e.target.classList.remove('echo'); });
  // v0.173: «везде двойной клик по ползункам — в 0»: двойной щелчок по ползунку (дорожке, его подписи со стрелками, значению рейки)
  // ставит 0, а если 0 меньше наименьшего — наименьшее (скорость — 1). У значений рейки — их кнопка «0».
  document.addEventListener('dblclick', e => {
    const t = e.target; if (!t.closest) return;
    const val = t.closest('.gz-val'); if (val) { const z = val.querySelector('.gz-z'); if (z) { e.preventDefault(); z.click(); } return; }
    const host = t.closest('label.may-slide, .zerk-range-wrap') || t, r = host.matches?.('input[type=range]') ? host : host.querySelector?.('input[type=range]');
    if (!r || r.disabled) return; e.preventDefault();
    const lo = r.min === '' ? 0 : +r.min, hi = r.max === '' ? 100 : +r.max, v = String(Math.max(lo, Math.min(hi, 0)));
    if (r.value === v) return; r.value = v; r.dispatchEvent(new Event('input', { bubbles: true })); r.dispatchEvent(new Event('change', { bubbles: true }));
  }, true);
  { const fb = rail.el.querySelector('.gz-al'); if (fb) toolSync.push(() => { const N = window.mayThirds?.on() ? '⅓' : Math.max(1, +$('speed').value || 1), as = fb.querySelectorAll(':scope > .gz-a:not(.gz-a2)');   // v0.317: подписи стрелок кадра — −N / +N; v0.318 — при «Третях» ±⅓
    if (as[0] && as[0].textContent !== '−' + N) as[0].textContent = '−' + N; if (as[1] && as[1].textContent !== '+' + N) as[1].textContent = '+' + N; }); }
  // v0.454 (Р02): слева заголовки остаются на месте, кнопки группы — одним столбцом вниз под шапкой, остальное сдвигается.
  function syncRailFlyouts() {
    for (const box of document.querySelectorAll('#mayatnikRail .gz-group, #mayatnikRailR .gz-group, #paintTools > .gz-group')) {
      const left = !!box.closest('#mayatnikRail'), sideStack = box.matches('.may-menu-side-stack.may-dock-side'); let list = box.querySelector(':scope > .may-rail-list');
      if (!list) { list = document.createElement('div'); list.className = 'may-rail-list';
        list.append(...box.querySelectorAll(':scope > .gz-soty, :scope > .gz-wide')); box.append(list); }
      if (!list) continue;
      if ((!left && !sideStack) || mobileMenu.matches) {
        list.removeAttribute('style');
        if (box.classList.contains('gz-open')) {
          const h = box.querySelector(':scope > .gz-head').getBoundingClientRect(), up = !mobileMenu.matches && box.classList.contains('pt-bot');
          const max = Math.max(24, up ? h.top - 14 : innerHeight - h.bottom - 16);
          if (!up) { list.style.setProperty('left', Math.max(4, Math.min(h.left, innerWidth - 124)) + 'px', 'important'); list.style.setProperty('top', (h.bottom + 2) + 'px', 'important'); }
          list.style.maxHeight = max + 'px';
          // v0.464: внешняя скобка не обрезается overflow:auto у короткого списка;
          // у длинного списка для неё есть место внутри прокручиваемого содержимого.
          const scroll = list.scrollHeight > max + 1;
          list.style.overflowY = scroll ? 'auto' : 'visible';
          list.style.overflowX = scroll ? 'hidden' : 'visible';
          if (scroll) list.style.setProperty(up ? 'padding-top' : 'padding-bottom', '14px', 'important');
        }
        if (left) box.querySelector(':scope > .gz-head').setAttribute('aria-expanded', String(box.classList.contains('gz-open')));
        continue;
      }
      list.removeAttribute('style');
      const head = box.querySelector(':scope > .gz-head'); head.setAttribute('aria-expanded', String(box.classList.contains('gz-open')));
      if (!box.classList.contains('gz-open')) continue;
      // Side docks also keep the list in flow. Floating !important viewport coordinates
      // would offset its relative box and put every control outside the dock's clip.
      for (const key of ['left', 'top', 'width', 'maxWidth', 'gridTemplateRows', 'gridAutoColumns']) if (list.style[key]) list.style[key] = '';
    }
    pushStrip();
  }
  // v0.454 (Р02): в верхней полосе раскрытая группа раскрывается вниз и отодвигает вниз группы, стоящие под ней в той же полосе; при закрытии они возвращаются
  function pushStrip() {
    const tools = $('paintTools'); if (!tools) return;
    const els = [...tools.querySelectorAll(':scope > .gz-group, :scope > .pt-g')].filter(g => !g.classList.contains('pt-bot') && !g.classList.contains('pt-btn') && !g.classList.contains('pt-drag'));
    const want = new Map(els.map(g => [g, 0])), cur = g => parseFloat(g.dataset.pushY) || 0;
    // v0.458: в верхней полосе группы под раскрытой не сдвигаем — уезжали вниз за список («слетело»); список ложится поверх (Р06)
    if (false && innerWidth > 600) for (const o of els) {
      if (!o.matches('.pt-open, .gz-open')) continue;
      const head = o.querySelector(':scope > .pt-l, :scope > .gz-head'), parts = [...o.querySelectorAll(':scope > .pt-r, :scope > .may-rail-list, :scope > .gz-soty, :scope > .gz-wide')].map(e => e.getBoundingClientRect()).filter(r => r.width && r.height);
      if (!head || !parts.length) continue;
      const hr = head.getBoundingClientRect(), L = Math.min(...parts.map(r => r.left)) - 4, R = Math.max(...parts.map(r => r.right)) + 4, H = Math.round(Math.max(...parts.map(r => r.bottom)) - hr.bottom + 4), nat = hr.bottom - cur(o);
      for (const g of els) { if (g === o) continue; const r = g.getBoundingClientRect(), top = r.top - cur(g);
        if (top >= nat - 1 && r.left < R && r.right > L) want.set(g, Math.max(want.get(g), H)); }
    }
    for (const [g, dy] of want) if (cur(g) !== dy) { g.dataset.pushY = dy; g.style.translate = dy ? '0 ' + dy + 'px' : ''; }
  }
  // v0.437: цельная зубчатая подложка включает и нижние ползунки; скрытие не меняет раскладку и закрепы.
  const groupSelector = '#paintTools > .pt-g, #paintTools > .gz-group, #mayatnikRail .gz-group, #mayatnikRailR .gz-group';
  // Sequential layout reveal is mounted after this menu by mayatnik-menu-accordion.js.
  const groupRanks = new WeakMap(), groupOpen = new WeakMap(); let groupRank = 0, groupFrame = 0, groupHover=null;
  const overlaps = (a, b) => a.left < b.right - 1 && b.left < a.right - 1 && a.top < b.bottom - 1 && b.top < a.bottom - 1;
  function groupBackdrop(group, open) {
    const host = group.closest('#mayatnikRail') ? group.querySelector(':scope > .may-rail-list') : group;
    if (!host) return;
    let svg = host.querySelector(':scope > .may-group-backdrop');
    if (!open) { svg?.remove(); return; }
    const cells = [...host.querySelectorAll('.gz-hx')].filter(el => el.getClientRects().length && !el.parentElement.closest('.gz-hx'));
    const base = host.getBoundingClientRect(), columns = new Map();
    for (const cell of cells) {
      const r = cell.getBoundingClientRect(), x = Math.round(r.left - base.left + host.scrollLeft);
      if (!columns.has(x)) columns.set(x, []);
      columns.get(x).push({x, y:r.top - base.top + host.scrollTop, w:r.width, h:r.height, n:parseFloat(getComputedStyle(cell).getPropertyValue('--gz-n')) || 9});
    }
    const polygons = []; let width = 0, height = 0;
    for (const rows of columns.values()) {
      rows.sort((a,b) => a.y - b.y); const first = rows[0], last = rows[rows.length-1], points = [[first.x+first.n,first.y]];
      for (const r of rows) points.push([r.x+r.w-r.n,r.y], [r.x+r.w,r.y+r.h/2], [r.x+r.w-r.n,r.y+r.h]);
      points.push([last.x+last.n,last.y+last.h]);
      for (const r of [...rows].reverse()) points.push([r.x+r.n,r.y+r.h], [r.x,r.y+r.h/2], [r.x+r.n,r.y]);
      polygons.push('<polygon points="' + points.map(p=>p.join(',')).join(' ') + '"/>');
      for (const r of rows) { width=Math.max(width,r.x+r.w);height=Math.max(height,r.y+r.h); }
    }
    if (!svg) { svg=document.createElementNS('http://www.w3.org/2000/svg','svg');svg.classList.add('may-group-backdrop');svg.setAttribute('aria-hidden','true');host.prepend(svg); }
    const content=polygons.join('');if(svg._shape!==content){svg.innerHTML=content;svg._shape=content;}
    svg.setAttribute('width',String(Math.ceil(width)));svg.setAttribute('height',String(Math.ceil(height)));
  }
  function overlapRegions(lower,upper){const regions=[];for(const a of lower)for(const b of upper){const left=Math.max(a.left,b.left),top=Math.max(a.top,b.top),right=Math.min(a.right,b.right),bottom=Math.min(a.bottom,b.bottom);if(right>left&&bottom>top)regions.push({left,top,width:right-left,height:bottom-top});}return regions;}
  function syncGroupOverlap() {
    groupFrame=0;
    if(groupHover?.active()){document.querySelectorAll('.may-overlap-shade').forEach(shade=>shade.remove());return;}
    const entries=[];
    for(const group of document.querySelectorAll(groupSelector)){
      const open=group.matches('.pt-open,.gz-open')&&!group.hasAttribute('data-library-folded');if(open&&groupOpen.get(group)===false)groupRanks.set(group,++groupRank);groupOpen.set(group,open);
      const cells=[...group.querySelectorAll('.pt-l,.gz-head,.pt-b,.gz-hx,.gz-control')].filter(e=>e.getClientRects().length&&!e.parentElement.closest('.pt-b,.gz-hx'));
      const rects=cells.map(e=>e.getBoundingClientRect());if(activeList?.group===group&&activeList.list.isConnected)rects.push(activeList.list.getBoundingClientRect());
      entries.push({group,open,rects,rank:groupRanks.get(group)||0,listOwner:activeList?.group===group});
    }
    entries.sort((a,b)=>Number(!!b.listOwner)-Number(!!a.listOwner)||Number(b.open)-Number(a.open)||b.rank-a.rank);
    const above=[];
    for(const entry of entries){
      const group=entry.group,base=group.getBoundingClientRect(),regions=overlapRegions(entry.rects,above),content=regions.map(r=>'<rect x="'+(r.left-base.left)+'" y="'+(r.top-base.top)+'" width="'+r.width+'" height="'+r.height+'"/>').join('');
      let shade=group.querySelector(':scope > .may-overlap-shade');
      if(!content)shade?.remove();else{if(!shade){shade=document.createElementNS('http://www.w3.org/2000/svg','svg');shade.classList.add('may-overlap-shade');shade.setAttribute('aria-hidden','true');group.append(shade);}if(shade._shape!==content){shade.innerHTML=content;shade._shape=content;}}
      if(entry.open)above.push(...entry.rects);
    }
  }
  const scheduleGroups = () => { if(!groupFrame)groupFrame=requestAnimationFrame(syncGroupOverlap); };
  // Rail groups use Grozd's own commands; only Mayatnik adds mouse hover opening.
  for(const group of document.querySelectorAll('#paintTools > .gz-group,#mayatnikRail .gz-group,#mayatnikRailR .gz-group')){
    const head=group.querySelector(':scope > .gz-head');if(!head)continue;
    group._hoverOpen=()=>{clearTimeout(group._leave);if(mobileMenu.matches||group.matches('.gz-pinned,.gz-open,.gz-drag')||tools.classList.contains('pt-dragging')||document.body.classList.contains('may-raildrag'))return;group._hoverAt=Date.now();rail.open(group.dataset.id);};
    group._popupLeave=()=>{clearTimeout(group._leave);group._leave=setTimeout(()=>{if(group.classList.contains('gz-open')&&!group.classList.contains('gz-pinned')&&!group.matches(':hover')&&groupHover?.active()!==group&&!popupContains(group))rail.close();},350);};
    head.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')group._hoverOpen();});
    head.addEventListener('click',event=>{if(!mobileMenu.matches&&event.pointerType!=='touch'&&!head.dataset.dragged&&event.detail>0&&!event.target.closest('.gz-pin')&&group.classList.contains('gz-open')&&Date.now()-(group._hoverAt||0)<900)event.stopImmediatePropagation();},true);
    group.addEventListener('pointerenter',event=>{if(event.pointerType==='mouse')group._hoverOpen();});
    group.addEventListener('pointerleave',event=>{if(event.pointerType==='mouse')group._popupLeave();});
    addEventListener('pagehide',()=>clearTimeout(group._leave),{once:true});
  }
  let lastHoveredGroup=null;
  groupHover=window.ZerkMenuGroupFocus?.mount({groups:()=>document.querySelectorAll(groupSelector),
    blocksPointer:(event,target,current)=>window.mayAssistantSurface?.blocksPointer(event,target,current)||false,
    ownerOf:target=>activeList?.list.contains(target)?activeList.group:(target.closest('.may-horr-popup')?.mayHorrOwner||target.closest(groupSelector)),
    ownerAtPoint:(event,current)=>window.ZerkMenuGroupFocus.outlineOwner(document.querySelectorAll(groupSelector),event.clientX,event.clientY,current),
    onChange:group=>{const previous=lastHoveredGroup;lastHoveredGroup=group;if(previous&&previous!==group)previous._popupLeave?.();if(group){group._hoverOpen?.();groupRanks.set(group,++groupRank);}scheduleGroups();}});
  for (const host of [tools,rail.el]) {
    for(const event of ['pointerdown','focusin'])host.addEventListener(event,e=>{const group=e.target.closest('.pt-g, .gz-group');if(group){groupRanks.set(group,++groupRank);scheduleGroups();}},true);
    new MutationObserver(records=>{if(records.some(r=>r.target.matches?.('.pt-g, .gz-group') && /\b(?:pt-open|gz-open)\b/.test(r.oldValue||'')!==r.target.matches('.pt-open, .gz-open')))scheduleGroups();}).observe(host,{subtree:true,attributes:true,attributeOldValue:true,attributeFilter:['class']});
  }
  addEventListener('may-gif-live-state',()=>rail.refresh());
  addEventListener('may-phone-change',()=>rail.refresh());
  const placeTools = () => { for (const f of toolSync) f(); syncRailFlyouts(); libraryMenuFold?.syncHeads(); scheduleGroups(); };
  rail.el.addEventListener('click', () => requestAnimationFrame(syncRailFlyouts));
  $('mayatnikRail').addEventListener('scroll', () => requestAnimationFrame(syncRailFlyouts), {passive:true});
  addEventListener('resize', placeTools); placeTools();
  // v0.048: любую кнопку рейки — Ctrl + тянуть на холст: там встаёт её копия и держится на месте при сдвиге и масштабе.
  // Копия нажимает настоящую кнопку; тянуть копию — переставить, правая кнопка — убрать.
  const PIN_KEY = 'mayatnik-pins';
  let pins = []; try { pins = JSON.parse(localStorage.getItem(PIN_KEY) || '[]'); } catch (_) {}
  const savePins = () => { try { localStorage.setItem(PIN_KEY, JSON.stringify(pins.map(({ g, i, x, y }) => ({ g, i, x, y })))); } catch (_) {} };
  const cellOf = (g, i) => manualLegacyCells.get(g)?.[i] || document.querySelectorAll(`#mayatnikRail .gz-group[data-id="${g}"] .gz-soty > .gz-hx, #paintTools > .gz-group[data-id="${g}"] .gz-soty > .gz-hx`)[i] || null;   // v0.491: прежние номера zoom сохраняют свои живые узлы после переноса
  function makePin(pin) {
    const src = cellOf(pin.g, pin.i); if (!src) return null;
    const el = src.cloneNode(true); el.hidden=false;el.classList.add('may-pin'); el.style.display = ''; el.removeAttribute('tabindex'); el.title = (src.title || '') + ' · тянуть — переставить, правая кнопка — убрать';
    document.body.append(el); pin.el = el; pin.src = src;
    el.addEventListener('pointerdown', e => {
      if (e.button !== 0) return; e.preventDefault(); el.setPointerCapture(e.pointerId);
      const x0 = e.clientX, y0 = e.clientY, px = pin.x, py = pin.y; let moved = false;
      const mv = ev => { if (Math.hypot(ev.clientX - x0, ev.clientY - y0) > 3) moved = true; if (moved) { pin.x = px + ev.clientX - x0; pin.y = py + ev.clientY - y0; placePins(); } };
      const upv = () => { el.removeEventListener('pointermove', mv); el.removeEventListener('pointerup', upv); if (moved) savePins(); else src.click(); };
      el.addEventListener('pointermove', mv); el.addEventListener('pointerup', upv);
    });
    el.addEventListener('contextmenu', e => { e.preventDefault(); el.remove(); pins = pins.filter(p => p !== pin); savePins(); });
    return el;
  }
  function placePins() { const r = $('wrap').getBoundingClientRect();
    for (const p of pins) { if (!p.el) continue; p.el.style.left = (r.left + p.x) + 'px'; p.el.style.top = (r.top + p.y) + 'px';
      if (p.src) { const on=p.src.matches('.on,.gz-on,[aria-pressed="true"]'),off=p.src.disabled||p.src.matches('.gz-off-dis,[aria-disabled="true"]');
        p.el.classList.toggle('gz-on',on);p.el.classList.toggle('on',on);p.el.classList.toggle('gz-off-dis',off);p.el.disabled=!!off;p.el.setAttribute('aria-pressed',String(on));p.el.setAttribute('aria-disabled',String(!!off));
        const n = p.src.querySelector('.gz-nm'), m = p.el.querySelector('.gz-nm'); if (n && m && m.textContent !== n.textContent) m.textContent = n.textContent; } } }
  pins = pins.filter(p => makePin(p)); placePins();
  buttonLayoutRestorers.push(values=>{for(const pin of pins)pin.el?.remove();pins=layoutValue(values,PIN_KEY,[]).filter(pin=>pin&&typeof pin.g==='string'&&Number.isInteger(pin.i)&&Number.isFinite(pin.x)&&Number.isFinite(pin.y)).map(pin=>({g:pin.g,i:pin.i,x:pin.x,y:pin.y}));pins=pins.filter(pin=>makePin(pin));placePins();});
  let suppressClick = false;
  for (const host of [rail.el, tools]) host.addEventListener('click', e => { if (suppressClick) { suppressClick = false; e.stopPropagation(); e.preventDefault(); } }, true);
  const ctrlPin = e => {
    const cell = e.target.closest('.gz-soty > .gz-hx,[data-may-pin-group]'); if (!cell || !(e.ctrlKey || e.metaKey) || e.button !== 0) return;
    e.preventDefault(); e.stopPropagation();
    const g = cell.dataset.mayPinGroup||cell.closest('.gz-group').dataset.id, i = cell.dataset.mayPinIndex!=null?Number(cell.dataset.mayPinIndex):(manualLegacyCells.get(g)||[...cell.parentElement.children]).indexOf(cell), r0 = cell.getBoundingClientRect();
    const ghost = cell.cloneNode(true); ghost.classList.add('may-pin', 'may-pin-ghost'); document.body.append(ghost);
    const dx = e.clientX - r0.left, dy = e.clientY - r0.top;
    const mv = ev => { ghost.style.left = (ev.clientX - dx) + 'px'; ghost.style.top = (ev.clientY - dy) + 'px'; }; mv(e);
    const upv = ev => { removeEventListener('pointermove', mv); removeEventListener('pointerup', upv); ghost.remove(); suppressClick = true; setTimeout(() => { suppressClick = false; }, 0);
      const r = $('wrap').getBoundingClientRect();
      if (ev.clientX >= r.left && ev.clientX <= r.right && ev.clientY >= r.top && ev.clientY <= r.bottom) {
        const pin = { g, i, x: ev.clientX - dx - r.left, y: ev.clientY - dy - r.top }; if (makePin(pin)) { pins.push(pin); savePins(); placePins(); } } };
    addEventListener('pointermove', mv); addEventListener('pointerup', upv);
  };
  rail.el.addEventListener('pointerdown', ctrlPin, true); tools.addEventListener('pointerdown', ctrlPin, true);   // v0.232: и из групп рейки в шапке
  setInterval(() => { rail.refresh(); relayout(); placeTools(); placePins(); }, 200);
  // v0.438: сокращаем только отображение; ключи раскладки, исходные элементы и данные не меняются.
  for(const group of tools.querySelectorAll('.pt-g'))if(!group.dataset.k)group.dataset.k=group.querySelector('.pt-l')?.firstChild?.textContent.trim()||'';
  const shortCaption = window.HubButtonText.shortCaption;
  const captionSources=new WeakMap(),captionAria=new WeakSet();
  const captionOwner=node=>{
    const parent=node.parentElement;
    if(!parent||parent.closest('.bar,script,style,textarea,select,input,svg,canvas,.gz-ic,.gz-mico,.zgh-icon,.zgh-arrow,.pt-ico,.pt-ud-g,.template-entry>.gz-nm,.may-option-symbol,[data-user-label],[contenteditable]'))return null;
    return parent.closest('button,[role="button"],.gz-hx,.pt-l,.may-hp-h,.pt-t3,.pt-half');
  };
  const captionsIn=root=>{
    const owners=new Set();
    const visit=node=>{
      const owner=captionOwner(node);if(!owner)return;
      const old=captionSources.get(node),full=old&&node.data===old.short?old.full:node.data,short=shortCaption(full);
      captionSources.set(node,{full,short});if(node.data!==short)node.data=short;owners.add(owner);
    };
    if(root.nodeType===Node.TEXT_NODE)visit(root);
    else {const walker=document.createTreeWalker(root,NodeFilter.SHOW_TEXT);while(walker.nextNode())visit(walker.currentNode);}
    for(const owner of owners){
      if(owner.hasAttribute('aria-label')&&!captionAria.has(owner))continue;
      const walker=document.createTreeWalker(owner,NodeFilter.SHOW_TEXT),parts=[];
      while(walker.nextNode())if(captionOwner(walker.currentNode)===owner)parts.push(captionSources.get(walker.currentNode)?.full||walker.currentNode.data);
      const full=parts.join('').trim();if(full){owner.setAttribute('aria-label',full);captionAria.add(owner);if(!owner.title)owner.title=full;}
    }
  };
  const comparisonGuideTips=new WeakMap();
  const comparisonGuideSync=()=>{
    const on=!!window.mayComparison?.get().source;
    for(const node of document.querySelectorAll('[data-n="fixLines"]')){
      if(!comparisonGuideTips.has(node))comparisonGuideTips.set(node,node.title);
      const title=on?'Общая геометрия конусов для выбранного поля. Это линии построения; фактическое застывание рассчитывает «Неизменные».':comparisonGuideTips.get(node);
      if(node.title!==title)node.title=title;
    }
  };
  toolSync.push(comparisonGuideSync);addEventListener('may-compare-change',comparisonGuideSync);comparisonGuideSync();
  captionsIn(document.body);
  new MutationObserver(records=>{
    for(const record of records)if(record.type==='characterData')captionsIn(record.target);else for(const node of record.addedNodes)captionsIn(node);
  }).observe(document.body,{subtree:true,childList:true,characterData:true});
  new ResizeObserver(() => dispatchEvent(new Event('resize'))).observe($('wrap'));
  const mobileBar=mobileMenu.connect(tools.closest('header'),[...tools.closest('header').children].filter(n=>!n.matches('dialog,.bar,script,style,.may-brand')).concat([sidebar,railR,$('mayRhombs'),$('zerkHubBtn'),$('mayInfoDiamond')]));
  mobileBar.addEventListener('click',e=>{if(!mobileMenu.matches)return;const h=e.target.closest('.gz-head,.pt-l'),g=h?.parentElement;if(!g)return;for(const other of mobileBar.querySelectorAll('.may-mobile-open'))if(other!==g)other.classList.remove('may-mobile-open');g.classList.add('may-mobile-open');syncRailFlyouts();},true);
  mobileBar.addEventListener('scroll',()=>{syncRailFlyouts();dispatchEvent(new Event('may-mobile-menu-scroll'));},{passive:true});
  addEventListener('may-mobile-menu-scroll',()=>{for(const g of tools.querySelectorAll('.pt-open')){const r=g.querySelector('.pt-r'),h=g.querySelector('.pt-l')?.getBoundingClientRect();if(r&&h){r.style.left=Math.max(4,Math.min(h.left,innerWidth-r.offsetWidth-4))+'px';r.style.top=(h.bottom+2)+'px';}}});
  const collectLateMenu=()=>{mountViewUtilities(gView);mobileMenu.add([$('zerkHubBtn')]);};
  new MutationObserver(collectLateMenu).observe(document.body,{childList:true});collectLateMenu();
  window.mayMobileMenu=mobileMenu;
  const mountLibraryFold=()=>window.MayatnikLibraryMenuFold?.mount({groups:()=>document.querySelectorAll('#paintTools .pt-g,#paintTools .gz-group,#mayatnikRail .gz-group,#mayatnikRailR .gz-group'),panel:()=>window.MayatnikMusicPanel?.isOpen()?window.MayatnikMusicPanel.getElement():$('mayatnikTemplatePanel'),popups:()=>[...(activeList?[{node:activeList.list,group:activeList.group}]:[]),...[...document.querySelectorAll('.may-horr-popup,.may-animatrix-popup')].map(node=>({node,group:node.mayHorrOwner||node.mayAnimatrixOwner}))],onLayout:()=>{syncRailFlyouts();libraryMenuFold?.syncHeads();scheduleGroups();window.mayFramePlace?.();}});
  libraryMenuFold=mountLibraryFold();
  window.mayMenuApplyButtonLayout=values=>{
    // Rebuild only the menu's temporary panel mask; the library itself stays open.
    libraryMenuFold?.destroy();clearListUnder();groupHover?.clear();
    window.mayButtonStandardReloadMinis?.(layoutValue(values,'mayatnik-control-mini-v464',[]));
    for(const restore of buttonLayoutRestorers)restore(values);
    window.mayHorrSections?.restoreLayout({section:values['mayatnik-horr-section-v1'],open:values['mayatnik-horr-section-open-v1']});
    window.mayButtonStandardRefresh?.();placeTools();placePins();window.mayFramePlace?.();
    libraryMenuFold=mountLibraryFold();
  };
  addEventListener('pagehide',()=>libraryMenuFold?.destroy(),{once:true});
  dispatchEvent(new Event('resize'));
})();
