'use strict';
const $ = id => document.getElementById(id);
const params=new URLSearchParams(location.search);
const projectHash=location.hash.startsWith('#project=') ? location.hash.slice(9) : '';
const passExample=!projectHash && params.has('pass') && params.has('n');
const sharedProject=!!projectHash || passExample;
const salutDemo = !sharedProject && params.get('salut')==='1';
const axisDemo = !sharedProject && !salutDemo && /^[01.]{1,256}$/.test(params.get('axis')||'');
const key = 'zerkalius.bitfield.v1'+(salutDemo?'.salut':'');
const palettes = [
  ['#080f16','#1a3542','#8fffea','#38a6ec'],
  ['#120e18','#432039','#ffe39b','#fa516a'],
  ['#0c0920','#362461','#fcb0ec','#8978ff'],
  ['#000000','#000000','#ffffff','#ffffff']
];
const source = () => ({
  phase:null, contact:'mix', visible:true, colors:null, x:0, y:0, turn:0, mirror:false, extra:0, seed:'1', rule:90, mode:'xor', growth:0, path:'pend', hold:1, shift:0, flip:false, blend:'xor'
});
const initial = () => ({
  version:6, paintMix:'after', marks:[], onlyMarks:false, digits:false, time:Phases.temporal(), view:Phases.view(), paint:-1, n:64, layers:[source()], active:0, colors:[...palettes[0]], gradient:true,
  t:1, duration:'fixed', finals:false, fps:6, cycles:16, loop:true, reverse:false, tab:'build'
});
const options = {
  paintMix:['after','top','lower','mean','add','xor'],
  n:[8,16,32,64,128,256], rule:[90,30,60,110,126,150], mode:['xor','or','and','xnor'],
  growth:[0,1,2,4,8,16], hold:[1,2,4,8], path:['pend','pendR','right','left','still'],
  contact:['mix','under','erase','zeros'], flip:[false,true], blend:['xor','over','or','and','xnor'], fps:[1,2,4,6,8,12,16,24]
};
const names = {
  paintMix:['По итогу','Верхний','Нижний','Среднее','Сумма','XOR RGB'],
  path:['↙ ↗ Маятник','↘ ↖ Маятник','→','←','• Стоп'],
  flip:['↑ Сверху','↓ Снизу'], growth:['Сразу','1','2','4','8','16'],
  contact:['Смешать','Нижний','Стереть','0+0 → П'], blend:['XOR','Поверх','OR','AND','XNOR']
};
const width = (p = project) => Phases.width(p);
const firstFrame = (p = project) => Phases.hasSalut(p) ? 0 : 1;
// Конец отрезка воспроизведения и положение ползунка независимы.
// В открытых режимах шкала расширяется по мере продвижения.
let research=null, cycle=null, searchKey='', scanState='idle', scaleEnd=0;
const hits=new Map();
const limitPasses = p => Math.floor(Phases.maxT/width(p));
const maxFrame = p => p.duration==='fixed' ? width(p)*p.cycles :
  (p.duration==='repeat' && cycle ? cycle.repeat : null);
const line = () => Phases.timeline(project,maxFrame(project));
function passLabel(length) {
  const w=width(), full=Math.floor(length/w), rest=length%w;
  return rest ? full+' + '+rest+'/'+w : String(full);
}
function cycleFrame(t) {
  stop();
  project.onlyMarks=false;
  project.finals=false;
  project.time=Phases.temporal();
  project.t=t;
  sync();
}
function showMatches() {
  const labels={horizontal:'Лево ↔ право',vertical:'Верх ↕ низ',inverse:'Инверсия'};
  $('cycleViews').replaceChildren(...Object.entries(labels).map(([kind,label])=>{
    const row=document.createElement('div'), item=hits.get(kind);
    row.className='row';
    const title=document.createElement('span');
    title.textContent=label;
    row.append(title);
    if (item) {
      if (item.identical) {
        title.textContent+=' *';
        title.title='Одинаковые поля, симметричные сами себе';
      }
      for (const t of [item.before,item.t]) {
        row.append(button(String(t),'Перейти к кадру '+t+' без фильтра времени',()=>cycleFrame(t)));
      }
    } else row.append(scanState==='done' ? 'нет' : research ? '…' : 'не завершено');
    return row;
  }));
}
function displayLimits() {
  const end=maxFrame(project);
  $('duration').value=project.duration;
  $('passesRow').hidden=project.duration!=='fixed';
  $('cycles').max=limitPasses(project);
  $('cycles').value=project.cycles;
  $('cyclePanel').hidden=project.duration!=='repeat';
  $('loopRow').hidden=project.duration!=='fixed';
  $('last').disabled=line().open;
  $('lengthInfo').textContent=end==null ?
    (project.duration==='forever' ? '∞ · '+width()+' ходов за проход' : 'До первого точного повтора') :
    'Кадры '+firstFrame()+' — '+end+' · ширина '+width();
  $('findCycle').disabled=!!research;
  $('cancelCycle').disabled=!research;
  $('cycleInfo').hidden=!cycle;
  if (!cycle) return;
  $('cycleStart').textContent=cycle.start;
  $('cyclePrefix').textContent=cycle.start-firstFrame();
  $('cyclePeriod').textContent=cycle.period;
  $('cyclePasses').textContent=passLabel(cycle.period);
  $('cycleInitial').textContent=cycle.initial?'Да':'Нет';
  $('goStart').firstChild.textContent='▶ '+cycle.start;
  $('goRepeat').firstChild.textContent='▶ '+cycle.repeat;
  showMatches();
}
function endResearch() {
  research?.terminate();
  research=null;
}
function failResearch(reason) {
  endResearch();
  scanState='error';
  $('searchInfo').textContent=reason;
  displayLimits();
}
function startResearch() {
  endResearch();
  cycle=null;
  hits.clear();
  scaleEnd=0;
  scanState='search';
  $('searchInfo').textContent='Расчёт с кадра '+firstFrame()+'…';
  const task=research=new Worker('cycle.js?v=10');
  task.onerror=()=>{if (research===task) failResearch('Ошибка расчёта цикла');};
  task.onmessage=({data})=>{
    if (task!==research) return;
    const {stage,t}=data;
    const info=$('searchInfo');
    if (stage==='hit') {
      hits.set(data.kind,data);
      showMatches();
      return;
    }
    scanState=stage;
    if (stage==='found') {
      cycle=data.cycle;
      if (playing && project.t>=cycle.repeat) stop();
      // Если фильтр оставил бы ноль кадров, вернём покадровую шкалу.
      if (project.finals && cycle.repeat<width()) project.finals=false;
      normalizeTime(Math.min(project.t,cycle.repeat));
      info.textContent='Повтор на кадре '+cycle.repeat;
      displayLimits();
      syncTime();
      refresh();
    } else if (stage==='done') {
      endResearch();
      info.textContent='Точный повтор на кадре '+cycle.repeat;
      displayLimits();
    } else if (stage==='error') failResearch(data.reason);
    else if (stage==='search') info.textContent='Поиск периода · кадр '+t;
    else if (stage==='offset') info.textContent='Сдвиг на период · '+t;
    else if (stage==='locate') info.textContent='Ищу начало · кадр '+t;
    else if (stage==='views') info.textContent='Повтор на '+cycle.repeat+' · сравнение '+t+' / '+cycle.repeat+
      (data.from>1?' · от '+data.from:'');
  };
  task.postMessage({n:project.n,layers:project.layers});
  displayLimits();
}
function syncResearch() {
  const next=project.duration==='repeat' ? JSON.stringify([project.n,project.layers],
    (k,v)=>k==='colors'?undefined:v) : '';
  if (next!==searchKey) {
    searchKey=next;
    endResearch();
    cycle=null;
    hits.clear();
    scaleEnd=0;
    if (next) startResearch();
  }
  displayLimits();
}
const layer = () => project.layers[project.active];
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
function validAxis(a) {
  return a && [1,2].includes(a.step) && (a.start===0 || (a.step===2 && a.start===1)) &&
    ['left','right'].includes(a.side);
}
function readProject(text) {
  const p = JSON.parse(text);
  const check = ok => { if (!ok) throw new Error('Не удалось прочитать проект'); };
  const int = (x,min,max) => Number.isInteger(x) && x>=min && x<=max;
  const path = a => Array.isArray(a) && a.length<=10 && a.every(x=>int(x,0,3));
  const colors = a => Array.isArray(a) && a.length===4 && a.every(c=>typeof c==='string' && /^#[a-f0-9]{6}$/i.test(c));
  check([1,2,3,4,5,6].includes(p.version) && Array.isArray(p.layers) && int(p.layers.length,1,Phases.limit));
  if (p.version===1) {
    p.layers = p.layers.map(l=>({...source(),...l,phase:null}));
    Object.assign(p,{version:2,time:Phases.temporal(),view:Phases.view(),paint:-1,digits:false});
  }
  p.version=6;
  p.paintMix ??= 'after';
  check(options.paintMix.includes(p.paintMix));
  check(typeof p.digits==="boolean");
  check(int(p.active,0,p.layers.length-1) && ['build','paint','play','phase'].includes(p.tab));
  for (const k of ['n','fps']) check(options[k].includes(p[k]));
  p.duration ??= 'fixed';
  check(['fixed','forever','repeat'].includes(p.duration) && int(p.cycles,1,limitPasses(p)));
  for (const k of ['gradient','finals','loop','reverse']) check(typeof p[k] === 'boolean');
  check([1,2,4,8,16,32,64].includes(p.time.period) && int(p.time.offset,1,p.time.period));
  p.marks ??= [];
  p.onlyMarks ??= false;
  check(Array.isArray(p.marks) && p.marks.every((t,i)=>int(t,firstFrame(p),Phases.maxT) && (!i || t>p.marks[i-1])));
  check(typeof p.onlyMarks==='boolean' && (!p.onlyMarks || (!p.finals && p.time.period===1 && p.marks.includes(p.t))));
  check(Number.isInteger(p.t) && Phases.timeline(p).snap(p.t)===p.t);
  const v = p.view;
  check(int(p.paint,-1,p.layers.length-1) && int(v.source,-1,p.layers.length-1) && path(v.path));
  check(int(v.depth,1,3) && int(v.a,0,4**v.depth-1) && int(v.b,0,4**v.depth-1));
  check(['field','single','grid','overlay','xor','axis'].includes(v.mode));
  if (v.axis!==undefined) check(validAxis(v.axis) && ['parent','a','manual'].includes(v.axis.input) &&
    typeof v.axis.manual==='string' && (v.axis.all===undefined || typeof v.axis.all==='boolean') && /^[01.]{0,256}$/.test(v.axis.manual));
  check(colors(p.colors) && p.layers.filter(l=>!l.phase).length<=4);
  for (const [i,l] of p.layers.entries()) {
    check(l.salut===undefined || typeof l.salut==='boolean');
    l.contact ??= 'mix';
    if (l.barrier!==undefined) check(l.barrier && int(l.barrier.id,0,i-1) && ['stop','bounce'].includes(l.barrier.mode));
    for (const k of ['contact','path','rule','mode','growth','hold','flip','blend']) check(options[k].includes(l[k]));
    check(typeof l.seed==='string' && /^[01.]+$/.test(l.seed) && l.seed.length<=width(p));
    check(int(l.shift,1-p.n,p.n-1) && int(l.turn,0,3) && int(l.x,-1024,1024) && int(l.y,-1024,1024));
    check(int(l.extra,0,p.n) && typeof l.visible==='boolean' && typeof l.mirror==='boolean');
    check(l.colors===null || colors(l.colors));
    if (l.route!==undefined) {
      const r=l.route;
      check(r && ['loop','bounce','stop'].includes(r.mode) && Array.isArray(r.points) && int(r.points.length,2,1024));
      check(r.points.every((pt,j)=>Array.isArray(pt) && pt.length===2 && pt.every(v=>int(v,-1024,1024)) &&
        (j ? pt.some((v,k)=>v!==r.points[j-1][k]) : pt.every(v=>v===0))));
    }
    if (!l.phase) continue;
    const s = l.phase;
    check(path(s.path) && (s.path.length || s.snap || s.group || s.axis) && int(s.t,0,Phases.maxT));
    if (s.axis!==undefined) check(validAxis(s.axis) && !s.group && !s.drawn && !s.romb);
    if (s.romb) check(s.snap && int(s.romb.frame,0,Phases.maxT) && typeof s.romb.link==='string' &&
      (!s.romb.link || s.romb.link.startsWith('#romb=')));
    if (s.drawn) check(s.drawn===true && !s.path.length && s.snap);
    if (s.group) check(s.group===true && !s.path.length && !s.snap && !l.extra && Array.isArray(s.ids) &&
      s.ids.length>=2 && s.ids.every((id,j)=>!j || id>s.ids[j-1]));
    if (s.snap) {
      const {w,h,data} = s.snap;
      check(int(w,1,1024) && int(h,1,1024) && typeof data==='string' && data.length===w*h && /^[01.]+$/.test(data));
    } else if (s.ids) {
      check(Array.isArray(s.ids) && int(s.ids.length,1,i) && s.ids.every(k=>int(k,0,i-1)));
    } else check(int(s.source,0,i-1));
  }
  return p;
}

let project = initial(), worker, timer, notice, playing = false, lastSave = '', slots = [];
const historyStack = [], cache = new Map();
function message(text, transient = true) {
  clearTimeout(notice);
  $('message').textContent = text;
  if (transient) notice = setTimeout(() => $('message').textContent = '', 3500);
}
let linkedCamera;
if (sharedProject) {
  try {
    if (passExample) {
      const n=Number(params.get('n')),pass=Number(params.get('pass'));
      if (!options.n.includes(n) || !Number.isSafeInteger(pass) || pass<1 || pass>128) throw Error();
      Object.assign(project,{n,t:pass*(2*n-1),cycles:128,finals:true});
    } else {
      const raw=atob(projectHash.replace(/-/g,'+').replace(/_/g,'/'));
      const payload=JSON.parse(new TextDecoder().decode(Uint8Array.from(raw,c=>c.charCodeAt(0))));
      project=readProject(JSON.stringify(payload.project));
      const camera=payload.camera;
      if (camera && [camera.zoom,camera.x,camera.y].every(Number.isFinite) &&
          camera.zoom>=1 && camera.zoom<=128) linkedCamera=camera;
    }
    $('axisDemoNote').hidden=false;
    message('Проект по ссылке · автосохранение отключено');
  } catch {
    message('Не удалось открыть ссылку. Проверьте, скопирована ли она целиком.',false);
  }
} else try {
  const saved = axisDemo ? null : localStorage.getItem(key);
  if (saved) project = readProject(saved);
  else if (salutDemo) {project.layers[0].salut=true;project.t=0;project.digits=true;}
} catch { message('Не удалось восстановить проект из браузера'); }
// Пример по ссылке не должен заменить автосохранение основного проекта.
if (axisDemo) {
  const manual=params.get('axis'), step=params.get('step')==='2'?2:1;
  project.n=options.n.find(n=>n>=manual.length);
  project.tab='phase';
  project.digits=manual.length<=24 && (step===2 || innerWidth>=740);
  project.view.mode='axis';
  project.view.axis={input:'manual',manual,all:params.get('all')==='1',step,start:Number(step===2 && params.get('start')==='1'),side:'left'};
  $('axisDemoNote').hidden=false;
}
function save() {
  if (axisDemo || sharedProject) return;
  const value = JSON.stringify(project);
  if (value === lastSave) return;
  try { localStorage.setItem(key,value); lastSave = value; }
  catch { message('Автосохранение недоступно. Сохраните JSON.'); }
}
window.addEventListener('pagehide', save);
function button(text, title, click) {
  const b = document.createElement('button');
  b.textContent = text;
  b.title = title;
  b.setAttribute('aria-label',title);
  b.onclick = click;
  return b;
}
function hex(b) {
  b.className = 'gz-hx';
  const span = document.createElement('span');
  span.className = 'gz-nm';
  span.textContent = b.textContent;
  b.replaceChildren(span);
  b.setAttribute('aria-label',b.title);
  return b;
}
function selected(b,on) {
  b.classList.toggle('gz-on',on);
  b.setAttribute('aria-pressed',String(on));
}
document.querySelectorAll('button').forEach(hex);
for (const [id, values] of Object.entries(options)) {
  values.forEach((v,i) => {
    const label = names[id]?.[i] ?? String(v).toUpperCase();
    const opt = new Option(HubButtonText.shortCaption(label), String(v));
    opt.title = label;
    $(id).add(opt);
  });
}
for (const opt of $('preset').options) {
  opt.title = opt.text;
  opt.text = HubButtonText.shortCaption(opt.text);
}
let signature = '';
function configure() {
  // Индексы деталей не влияют на историю исходных генераторов.
  const settings = {n:project.n,layers:project.layers.filter(l=>!l.phase).map(
    ({seed,rule,mode,growth,path,hold,shift,salut})=>({seed,rule,mode,growth,path,hold,shift,salut}))};
  const next = JSON.stringify(settings);
  invalidate();
  if (signature===next && worker) return;
  signature = next;
  worker?.terminate();
  cache.clear();
  worker = new Worker('engine.js?v=4');
  worker.onerror = () => { signature = ''; stop(); message('Ошибка расчёта поля',false); };
  worker.onmessage = ({data:{t,frames}}) => {
    cache.set(t,{frames});
    if (cache.size > (project.n>=128 ? 20 : 64)) {
      const old = [...cache.keys()].find(x=>!slots.some(slot=>slot.t===x) && x!==project.t);
      if (old!==undefined) cache.delete(old);
    }
    if (t===project.t) show(scene());
    for (const slot of slots) if (slot.t===t) drawSlot(slot);
  };
  worker.postMessage({project:settings,times:[]});
}
function rgb(hex) {
  return hex.slice(1).match(/../g).map(s => parseInt(s,16));
}
function image(src) {
  const {w,h,bits,ink} = src;
  const out = new ImageData(Math.max(1,w),Math.max(1,h));
  const base = project.colors.map(rgb);
  const table = project.layers.map(l=>l.colors ? l.colors.map(rgb) : base);
  for (let y=0,i=0;y<h;y++) {
    const f = project.gradient && h>1 ? y/(h-1) : 0;
    for (let x=0;x<w;x++,i++) {
      const v = bits[i], c = table[ink[i]];
      if (v>=0 && src.rgb) {
        const color=src.rgb[i];
        out.data[i*4]=color>>16;
        out.data[i*4+1]=(color>>8)&255;
        out.data[i*4+2]=color&255;
        out.data[i*4+3]=255;
        continue;
      }
      for (let k=0;k<3;k++) out.data[i*4+k] = v<0 ? base[0][k] : v===0 ? c[1][k] : c[2][k]*(1-f)+c[3][k]*f;
      out.data[i*4+3] = 255;
    }
  }
  return out;
}
function put(canvas,img) {
  if (canvas.width!==img.width || canvas.height!==img.height) {
    canvas.width = img.width;
    canvas.height = img.height;
  }
  canvas.getContext('2d').putImageData(img,0,0);
}
function scene(t = project.t) {
  const item = cache.get(t);
  if (!item) return null;
  if (!item.scene) {
    let j = 0;
    const frames = project.layers.map(l=>l.phase ? null : item.frames[j++]);
    item.scene = Phases.assemble(project,frames,t);
  }
  return item.scene;
}
function drawSlot(slot) {
  const data = scene(slot.t);
  if (data && slot.rendered!==data) {
    put(slot.canvas,image(data.main));
    slot.rendered = data;
  }
}
function invalidate() {
  Phases.clearContacts();
  for (const item of cache.values()) item.scene = null;
}
function samplePath(k) {
  const v = project.view;
  return v.path.concat(Phases.pathFor(k,v.depth));
}
function inspection(data) {
  const v = project.view, src = v.source<0 ? data.main : data.pieces[v.source];
  const parent = Phases.sample(src,v.path);
  const a = Phases.sample(src,samplePath(v.a)), b = Phases.sample(src,samplePath(v.b));
  return {src,parent,a,b};
}
function overlay(a,b) {
  const out = image(Phases.compare(a,b,'over'));
  const u = image(a), v = image(b);
  for (let y=0;y<Math.min(a.h,b.h);y++) for (let x=0;x<Math.min(a.w,b.w);x++) {
    const p = a.w*y+x, q = b.w*y+x;
    if (a.bits[p]<0 || b.bits[q]<0) continue;
    for (let k=0;k<3;k++) out.data[(out.width*y+x)*4+k] = (u.data[p*4+k]+v.data[q*4+k])/2;
  }
  return out;
}
function gallery(src) {
  const v = project.view, side = 2**v.depth, box = $('gallery');
  box.style.setProperty('--side',side);
  if (box.childElementCount!==side*side) {
    box.replaceChildren(...Array.from({length:side*side},(_,i)=>{
      const tile = button('', 'Открыть фазу '+(i+1),()=>changeView({a:i,mode:'single'}));
      tile.append(document.createElement('canvas'),document.createElement('span'));
      return tile;
    }));
  }
  for (let i=0;i<side*side;i++) {
    const tile = box.children[i], path = samplePath(i), pic = Phases.sample(src,path);
    const label = (i===v.a?'А ':i===v.b?'Б ':'')+(i+1);
    tile.lastChild.textContent = label;
    tile.title = 'Фаза '+Phases.name(path)+' · '+pic.w+' × '+pic.h;
    tile.setAttribute('aria-label',tile.title);
    tile.disabled = !pic.w || !pic.h;
    tile.className = i===v.a ? 'a' : i===v.b ? 'b' : '';
    put(tile.firstChild,image(pic));
  }
}
function axisOptions() {
  return project.view.axis ?? {step:1,start:0,side:'left',input:'parent',manual:''};
}
function axisLabel(a) {
  return 'Ось XOR · '+(a.step===1?'весь':a.start===0?'I':'II');
}
function axisRow(column) {
  // Все три вершины лежат на Y=0. Между полями — пустые столбцы.
  const parts=[column, column.split('').filter((_,i)=>i%2===0).join(''),
    column.split('').filter((_,i)=>i%2===1).join('')].map(Phases.pyramid);
  const h=column.length, gap=Math.max(2,Math.ceil(h/8));
  const w=h ? parts.reduce((n,p)=>n+p.w,2*gap) : 0;
  const bits=new Int8Array(w*h).fill(-1);
  let x=0;
  for (const part of parts) {
    for (let y=0;y<part.h;y++) bits.set(part.bits.subarray(y*part.w,(y+1)*part.w),y*w+x);
    x+=part.w+gap;
  }
  return {w,h,bits,ink:new Uint8Array(w*h),axisRow:true};
}
function axisPreview(parent,a,forLayer=false) {
  const opt=axisOptions(), manual=opt.input==='manual', src=opt.input==='a'?a:parent;
  const {x,bits:column}=manual ? {bits:opt.manual} : Phases.axisColumn(src,{side:opt.side,step:1,start:0});
  const bits=opt.step===1 ? column : column.split('').filter((_,i)=>i%2===opt.start).join('');
  const pick=opt.step===1?0:1+opt.start;
  const names=['Весь','I · с 1-й','II · со 2-й'];
  $('axisSelected').textContent='Для слоя · '+names[pick];
  for (const b of $('axisHeaders').children) {
    const i=+b.dataset.axisPick;
    selected(b,i===pick);
    b.disabled=column.length<(i===2?2:1);
    b.firstChild.textContent=names[i]+(innerWidth>740?' · '+(i===0?column.length:i===1?Math.ceil(column.length/2):Math.floor(column.length/2)):'');
  }
  $('axisSideRow').hidden=manual || !src.w || src.w%2!==0;
  $('axisBits').value=bits;
  const h=bits.length, w=2*h-1;
  const info=manual?'Ввод':(opt.input==='a'?'А · ':'')+'X '+x+' из 0…'+(src.w-1);
  const warning=!h ? (manual && !opt.manual?'Введите столбец сверху вниз':'Нет строк для этой фазы') :
    h>256 ? 'Для слоя выберите более короткую фазу' : h>project.n ? 'Для слоя нужно N ≥ '+h :
    project.layers.length>=Phases.limit ? 'Все слои заняты' : '';
  $('axisInfo').textContent=(!h?'':info+' · '+h+' строк · '+w+' × '+h)+
    (warning?(h?' · ':'')+warning:!/[01]/.test(bits)?' · пустой столбец':'');
  $('axisSnap').disabled=!!warning || !/[01]/.test(bits);
  $('axisLive').disabled=!!warning || manual ||
    (project.view.source<0 && !project.layers.some(l=>l.visible));
  return !forLayer && opt.all!==false ? axisRow(column) : Phases.pyramid(bits);
}
function render(data) {
  $('contactInfo').textContent=layer().visible ? 'Пересечений · '+data.pieces[project.active].hits : 'Слой скрыт';
  const v = project.view, main = v.mode==='field' && v.source<0 && !v.path.length;
  const {src,parent,a,b} = inspection(data);
  const multi = v.mode==='grid';
  const pic = v.mode==='axis' ? axisPreview(parent,a) : v.mode==='field' || multi ? parent : v.mode==='single' ? a :
    Phases.compare(a,b,v.mode==='xor'?'xor':'over',project.paintMix);
  const valid = Boolean(pic.w && pic.h);
  if (v.mode==='overlay') pic.pair = [a,b];
  $('axisHeaders').hidden=!pic.axisRow;
  $('viewport').hidden = multi;
  $('gallery').hidden = !multi;
  $('returnField').hidden = main;
  $('field').hidden = false;
  $('png').disabled = !valid;
  if (multi) gallery(src);
  else {
    put($('field'),v.mode==='overlay' ? overlay(a,b) : image(pic));
  }
  display = multi ? null : pic;
  const title = pic.axisRow ? 'Ось XOR · все рядом' : v.mode==='axis' ? axisLabel(axisOptions()) : main ? (firstFrame() ? '2N − 1' : '2N') : v.mode==='grid' ? (4**v.depth)+' фаз' :
    v.mode==='single' ? Phases.name(samplePath(v.a)) : v.mode==='overlay' ? 'А + Б' :
    v.mode==='xor' ? 'А XOR Б' : (v.source<0 ? 'Поле' : 'Слой '+(1+v.source));
  $('size').textContent = title+' · '+pic.w+' × '+pic.h;
  $('phasePath').textContent = 'А · '+Phases.name(samplePath(v.a))+' · '+a.w+' × '+a.h+
    '   /   Б · '+Phases.name(samplePath(v.b))+' · '+b.w+' × '+b.h;
  $('deeper').disabled = Math.min(a.w,a.h)<2;
  $('pair').firstChild.textContent = v.mode==='xor' ? '+ А XOR Б' : '+ А | Б';
  $('pair').title = v.mode==='xor' ? 'Собрать два живых слоя А и Б с XOR, скрыть источники' : 'Поставить живые слои А и Б рядом, скрыть источники';
  $('link').disabled = $('freeze').disabled = !a.w || !a.h || project.layers.length>=Phases.limit ||
    (v.source<0 && !project.layers.some(l=>l.visible));
  $('pair').disabled = $('link').disabled || !b.w || !b.h || project.layers.length+2>Phases.limit;
  for (const btn of document.querySelectorAll('[data-depth]')) {
    btn.disabled = 2**Number(btn.dataset.depth)>Math.min(parent.w,parent.h);
  }
  let ones = 0, zeros = 0;
  for (const bit of pic.bits) { if (bit===1) ones++; if (bit===0) zeros++; }
  $('numbers').textContent = !valid ? 'Нет клеток' : v.mode==='overlay' ? 'Наложение 50 / 50' : '1 × '+ones+'   ·   0 × '+zeros;
  const part = data.pieces[project.active], handle = $('handle');
  handle.hidden = !main || !layer().phase || !layer().visible || project.tab!=='build' || !part.w || !part.h;
  if (!handle.hidden) Object.assign(handle.style,{
    left:100*part.x/data.main.w+'%',top:100*part.y/data.main.h+'%',
    width:100*part.w/data.main.w+'%',height:100*part.h/data.main.h+'%'
  });
  if (layer().phase) $('detail').textContent = 'Слой '+(project.active+1)+' · '+part.w+' × '+part.h+' · '+layer().turn*90+'°';
  // Сначала обновляем подписи, на узком экране они могут занять вторую строку.
  layoutBoard();
  if (digitFitPending && !multi && valid && !pic.axisRow) {
    if (project.t===0) digitFitPending=false;
    else fitDigits();
  }
}
function markFrames(...frames) {
  project.marks=[...new Set([...project.marks,...frames])].sort((a,b)=>a-b);
}
function toggleMark(t) {
  edit(()=>{
    if (project.marks.includes(t)) project.marks=project.marks.filter(x=>x!==t);
    else markFrames(t);
  },false);
}
function syncMarks() {
  const end=maxFrame(project) ?? Phases.maxT;
  const available=project.marks.filter(t=>t<=end).length;
  $('markCount').textContent=available===project.marks.length ? available : available+' / '+project.marks.length;
  $('onlyMarks').disabled=!available;
  $('clearMarks').disabled=!project.marks.length;
  selected($('onlyMarks'),project.onlyMarks);
  $('marks').replaceChildren(...project.marks.map(t=>{
    const b=hex(button(String(t),t>end?'Кадр за границей длительности':'К опорному кадру '+t,
      ()=>project.onlyMarks ? jump(t) : cycleFrame(t)));
    b.disabled=t>end;
    b.dataset.frame=t;
    return b;
  }));
}
function showMark(t) {
  const on=project.marks.includes(t);
  selected($('pin'),on);
  $('pin').firstChild.textContent=on?'◆':'◇';
  $('pin').title=on?'Убрать опорный кадр '+t:'Отметить кадр '+t+' как опорный';
  $('pin').setAttribute('aria-label',$('pin').title);
  $('toggleMark').setAttribute('aria-label',$('pin').title);
  $('toggleMark').firstChild.textContent=on?'− Снять':'+ Отметить';
  const list=$('marks');
  const active=list.querySelector('[aria-pressed=true]');
  if (active) selected(active,false);
  if (on) {
    const b=list.querySelector('[data-frame="'+t+'"]');
    if (b) {
      selected(b,true);
      const y=b.offsetTop;
      if (y<list.scrollTop || y+b.offsetHeight>list.scrollTop+list.clientHeight) list.scrollTop=y;
    }
  }
}
$('pin').onclick=$('toggleMark').onclick=()=>toggleMark(project.t);
$('clearMarks').onclick=()=>edit(()=>project.marks=[],false);
$('markCycle').onclick=()=>{if (cycle) edit(()=>markFrames(cycle.start,cycle.repeat),false);};
$('onlyMarks').onclick=()=>{
  setTime(1,1,false,!project.onlyMarks);
};
$('frameLayer').onclick=()=>{
  const data=scene();
  if (!data || project.layers.length>=Phases.limit) return;
  const phase={path:[],t:project.t,snap:Phases.snapshot(data.main)};
  edit(()=>{
    markFrames(phase.t);
    project.layers.push({...source(),phase,path:'still',blend:'over'});
    project.active=project.paint=project.layers.length-1;
    project.tab='build';
    project.view=Phases.view();
    resetCamera();
  });
};

function show(data) {
  $('frameLayer').disabled=project.layers.length>=Phases.limit;
  render(data);
  if (playing) {
    clearTimeout(timer);
    timer = setTimeout(() => move(project.reverse ? -1 : 1,true),1000/project.fps);
  }
}
function refresh() {
  const {t,n} = project, w = width(), end = maxFrame(project);
  const {step,first,last,count:available,open,at,position,marked} = line();
  const pos = position(t);
  showMark(t);
  if (open && (!scaleEnd || pos>=scaleEnd-8)) {
    scaleEnd=Math.min(available,Math.max(pos+Math.max(64,Math.ceil(w/step)),scaleEnd*2));
  }
  const total=open ? Math.min(available,scaleEnd) : available;

  $('size').textContent = w + ' × ' + n + (firstFrame() ? '   ·   2N − 1' : '   ·   2N');
  $('now').textContent = 'Кадр ' + t + ' / ' + (end ?? (project.duration==='forever' ? '∞' : '…'));
  $('progress').textContent = t===0 ? 'Кадр 0 · Салют 10/01' : 'Проход ' + Math.ceil(t/w) + '   ·   ' + ((t-1)%w+1) + ' / ' + w;
  const l = layer();
  if(l.route) {
    const [dx,dy]=Phases.travel(l,t,project),plan=Phases.motionPlan(project,l);
    const label=plan.hit===0 ? 'Наложение в начале' : plan.hit!=null ? (plan.period?'Отскок':'Стоп')+' у преграды' : {loop:'Круг',bounce:'Отскок',stop:'До конца'}[l.route.mode];
    $('routeStatus').textContent=label+' · X '+dx+' · Y '+dy+' · '+(plan.period ?
      plan.period*l.hold+' ход.' : 'стоп '+(1+plan.length*l.hold));
  }
  $('detail').textContent = t===0 ? (l.salut ? 'Исходный треугольник · '+n+' строк' : 'До первого хода') : 'Слой ' + (1+project.active) + '   ·   ' + (l.growth ? Math.min(n,t*l.growth) : n) +
    ' строк   ·   ' + (l.path === 'still' ? 'стоит' : 'позиция ' + (1+Math.floor((t-1)/l.hold)%w));
  $('seek').max = total;
  $('seek').value = pos;
  Object.assign($('frame'),{min:first,max:last,step:marked?'any':step,value:t});
  selected($('each'),!project.finals && !marked);
  selected($('finals'),project.finals);
  const passes = end==null ? Infinity : Math.floor(end/w);
  $('ends').textContent = passes ? Array.from({length:Math.min(passes,5)},(_,i) => (i+1)*w).join(' → ') + (passes > 5 ? ' → …' : '') : 'Меньше одного прохода';
  $('finals').disabled=!passes;
  const count = Math.min(total,Math.max(3,Math.min(15,Math.floor($('strip').clientWidth/94) | 1)));
  const start = clamp(pos-Math.floor(count/2),1,total-count+1);
  if (slots.length !== count || slots.some((s,i)=>s.t!==at(start+i))) {
    slots = Array.from({length:count},(_,i) => {
      const time = at(start+i), canvas = document.createElement('canvas');
      const b = button(String(time),'Кадр '+time+' · Shift + щелчок меняет отметку',
        e=>e.shiftKey ? toggleMark(time) : jump(time));
      b.classList.toggle('marked',project.marks.includes(time));
      b.prepend(canvas);
      return {t:time,canvas,b};
    });
    $('strip').replaceChildren(...slots.map(s => s.b));
  }
  const missing = new Set([t]);
  if (cache.has(t)) show(scene());
  else { $('axisSnap').disabled=$('axisLive').disabled=true; $('frameLayer').disabled=true; display = null; $('gallery').hidden = $('digits').hidden = $('handle').hidden = true; $('link').disabled = $('freeze').disabled = $('png').disabled = true; $('field').hidden = true; $('numbers').textContent = 'Расчёт…'; }
  for (const slot of slots) {
    slot.b.setAttribute('aria-current',String(slot.t === t));
    const bits = cache.get(slot.t);
    if (bits) drawSlot(slot);
    if (!bits) { slot.canvas.width = w; slot.canvas.height = n; missing.add(slot.t); }
  }
  const times = [...missing].filter(x=>!cache.has(x));
  worker.postMessage({times});
  if (!playing) save();
}

function stop() {
  clearTimeout(timer);
  playing = false;
  $('toggle').firstChild.textContent = '▶';
  $('toggle').title = 'Воспроизвести';
  $('toggle').setAttribute('aria-label','Воспроизвести');
  selected($('toggle'),false);
  save();
}
function normalizeTime(t=project.t) {
  const range = line();
  project.onlyMarks=!!range.marked;
  project.time = {period:range.period,offset:range.offset};
  project.t = range.snap(t);
}
function jump(t,auto = false) {
  if (!auto) stop();
  normalizeTime(t);
  refresh();
}
function move(direction,auto = false) {
  const range=line();
  let index=range.position(project.t)+direction;
  if (auto && (index<1 || index>range.count)) {
    if (project.duration!=='fixed' || !project.loop) return stop();
    index=direction>0 ? 1 : range.count;
  }
  jump(range.at(clamp(index,1,range.count)),auto);
}
function setTime(period,offset,finals=project.finals,onlyMarks=false) {
  stop();
  project.onlyMarks=onlyMarks;
  project.time = {period,offset};
  project.finals = finals;
  scaleEnd=0;
  normalizeTime();
  sync();
}
function syncTime() {
  syncMarks();
  const {period,offset,count,unit,at,marked,open} = line();
  $('last').disabled=open;
  const total = Math.floor((maxFrame(project) ?? Phases.maxT)/unit);
  $('period').replaceChildren(...[1,2,4,8,16,32,64].filter(n=>n<=total).map(n=>new Option('× '+n,n)));
  $('period').value = period;
  $('offset').replaceChildren(...Array.from({length:period},(_,i)=>new Option(i+1,i+1)));
  $('offset').value = offset;
  $('offset').disabled = period===1;
  $('clock').firstChild.textContent = marked ? '◆ '+count : 'T '+offset+'/'+period;
  selected($('clock'),marked || period>1);
  selected($('odd'),period===2 && offset===1);
  selected($('even'),period===2 && offset===2);
  selected($('allTimes'),!marked && period===1);
  $('odd').disabled = $('even').disabled = total<2;
  $('sequence').textContent = Array.from({length:Math.min(5,count)},(_,i)=>at(i+1)).join(' → ')+(count>5?' …':'');
}
$('period').onchange = () => setTime(+$('period').value,1);
$('offset').onchange = () => setTime(project.time.period,+$('offset').value);
$('odd').onclick = () => setTime(2,1);
$('even').onclick = () => setTime(2,2);
$('allTimes').onclick = () => setTime(1,1);
$('each').onclick = () => setTime(project.time.period,project.time.offset,false);
$('finals').onclick = () => setTime(project.time.period,project.time.offset,true);
function toggle() {
  if (playing) return stop();
  playing = true;
  $('toggle').firstChild.textContent = 'Ⅱ';
  $('toggle').title = 'Пауза';
  $('toggle').setAttribute('aria-label','Пауза');
  selected($('toggle'),true);
  if (line().open && project.reverse && project.t===line().first) {
    stop();
    return message('Для обратного хода выберите более поздний кадр');
  }
  if (!line().open && (project.duration!=='fixed' || !project.loop) &&
      project.t === (project.reverse ? line().first : line().last)) {
    project.t = project.reverse ? line().last : line().first;
  }
  refresh();
}
function edit(fn,rebuild = true) {
  stop();
  historyStack.push(JSON.stringify(project));
  if (historyStack.length > 40) historyStack.shift();
  fn();
  if (firstFrame() && project.marks[0]===0) project.marks.shift();
  syncResearch();
  normalizeTime();
  if (rebuild) configure();
  else invalidate();
  sync();
}
function layerName(l) {
  const s=l.phase;
  if (!s) return 'R'+l.rule;
  if (s.axis) return axisLabel(s.axis)+(s.snap?' · кадр '+s.t:' · живая');
  if (s.group) return 'Группа '+s.ids.map(id=>id+1).join('+');
  if (s.romb) return 'Ромб 2 · кадр '+s.romb.frame;
  if (s.drawn) return 'Деталь '+s.snap.w+' × '+s.snap.h;
  return Phases.name(s.path);
}
function sync() {
  const l = layer();
  $('undo').disabled = !historyStack.length;
  $('newPart').disabled=project.layers.length>=Phases.limit;
  $('newGroup').disabled=$('newPart').disabled || project.layers.length<2;
  $('editPart').hidden=!l.phase?.snap;
  $('ungroup').hidden=!l.phase?.group;
  selected($('routeEdit'),!!l.route);
  $('routeStatus').hidden=!l.route;
  $('count').textContent = project.layers.length + ' / ' + Phases.limit;
  $('add').disabled = project.layers.length >= Phases.limit || (!l.phase && project.layers.filter(o=>!o.phase).length>=4);
  $('remove').disabled = project.layers.length === 1;
  $('add').title = $('add').disabled ? 'До четырёх исходных слоёв и двенадцати слоёв всего' : 'Добавить копию слоя';
  $('mix').hidden = $('contactPanel').hidden = project.active === 0;
  $('blend').disabled=['under','erase'].includes(l.contact);
  const walls=$('barrier');
  walls.replaceChildren(new Option('Нет',''));
  project.layers.slice(0,project.active).forEach((item,i)=>{
    const valid=Phases.rigid(item) && !item.route;
    if (valid || l.barrier?.id===i) walls.add(new Option('Слой '+(i+1)+(valid?'':' · пауза'),i));
  });
  $('barrierPanel').hidden=!l.barrier && !(l.route && Phases.rigid(l) && project.active);
  walls.value=String(l.barrier?.id ?? '');
  $('responseRow').hidden=!l.barrier;
  $('response').value=l.barrier?.mode ?? 'stop';
  $('barrierHint').hidden=walls.length>1 && (!l.barrier || (l.route && Phases.rigid(l) &&
    Phases.rigid(project.layers[l.barrier.id]) && !project.layers[l.barrier.id].route));
  $('layers').replaceChildren(...project.layers.map((item,i) => {
    const b = hex(button(String(i+1),'Слой ' + (i+1) + ' · ' + (item.phase ? layerName(item) : item.seed),() => {
      project.active = i;
      project.paint = layer().phase || layer().colors ? i : -1;
      sync();
    }));
    b.classList.toggle('muted',!item.visible);
    b.classList.toggle('derived',!!item.phase);
    b.classList.toggle('group',!!item.phase?.group);
    selected(b,i === project.active);
    return b;
  }));
  for (const id of Object.keys(options)) $(id).value = String(project[id] ?? l[id]);
  for (const k of ['loop','reverse','gradient']) $(k).checked = project[k];
  for (const b of document.querySelectorAll('[data-tab]')) {
    const on = b.dataset.tab === project.tab;
    $(b.dataset.tab).hidden = !on;
    selected(b,on);
  }
  $('preset').value = l.salut && !l.phase ? 'salut' : '';
  $('preset').title = $('preset').selectedOptions[0]?.title || '';
  $('seed').maxLength = width();
  $('seed').value = l.seed;
  $('bits').replaceChildren(...[...l.seed].map((bit,i) => {
    const b = button(bit === '.' ? '·' : bit,'Клетка ' + (i+1) + ' · сменить пустоту, единицу и ноль',() => edit(() => {
      const next = {'.':'1','1':'0','0':'.'}[bit];
      l.seed = l.seed.slice(0,i) + next + l.seed.slice(i+1);
    }));
    b.className = bit === '.' ? '' : bit === '1' ? 'one' : 'zero';
    return b;
  }));
  for (const [sign,side] of [['−',-1],['+',1]]) {
    const b = button(sign,side > 0 ? 'Добавить пустую клетку справа' : 'Убрать крайнюю клетку справа',() => edit(() => {
      l.seed = side > 0 ? l.seed + '.' : l.seed.slice(0,-1);
    }));
    b.disabled = side > 0 ? l.seed.length >= width() : l.seed.length === 1;
    $('bits').append(b);
  }
  Object.assign($('shift'),{min:1-project.n,max:project.n-1,value:l.shift});
  project.colors.forEach((c,i) => $('color'+i).value = c);
  $('color3').disabled = !project.gradient;
  $('paintInfo').textContent = project.paintMix==='after'
    ? 'Цвет по итоговому биту. Градиент по высоте поля.'
    : 'Каждый слой окрашен до наложения. На пересечении меняется цвет, правило битов остаётся прежним.';
  syncPhase();
  syncResearch();
  syncTime();
  slots = [];
  refresh();
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => {
  chooseTab(b.dataset.tab);
};
$('add').onclick = () => edit(() => {
  project.layers.push({...structuredClone(layer()),visible:true,flip:!layer().flip});
  project.active = project.layers.length-1;
  project.paint = layer().phase ? project.active : -1;
});
$('barrier').onchange=()=>edit(()=>{
  if ($('barrier').value==='') delete layer().barrier;
  else layer().barrier={id:+$('barrier').value,mode:$('response').value};
},false);
$('response').onchange=()=>edit(()=>layer().barrier.mode=$('response').value,false);
$('remove').onclick = ()=>removeLayer();
$('seed').onchange = e => {
  const value = e.target.value.trim();
  if (!/^[01.]+$/.test(value) || value.length > width()) {
    e.target.value = layer().seed;
    return message('Введите 1, 0 или точку для пустой клетки');
  }
  edit(() => layer().seed = value);
};
$('shift').onchange = e => edit(() => {
  layer().shift = clamp(Math.round(Number(e.target.value)),1-project.n,project.n-1);
});
for (const [id,values] of Object.entries(options)) $(id).onchange = e => {
  const value = values[e.target.selectedIndex];
  if (id === 'n' && project.layers.some(l => l.seed.length > 2*value-firstFrame())) {
    $(id).value = project.n;
    return message('Исходная строка длиннее нового поля');
  }
  edit(() => {
    const oldW = width();
    if (id in project) project[id] = value;
    else layer()[id] = value;
    if (id === 'n') {
      resetCamera();
      if (project.finals) project.t = (project.t/oldW)*width();
      for (const l of project.layers) { l.shift = clamp(l.shift,1-value,value-1); l.extra = Math.min(value,l.extra); }
    }
    project.cycles = Math.min(project.cycles,limitPasses(project));
  },id !== 'fps' && id !== 'paintMix');
};
$('preset').onchange = e => {
  const preset = e.target.value;
  if (!preset) return;
  edit(() => {
    const base = source();
    if (preset === 'salut') {
      base.salut=true;
      project.finals=project.onlyMarks=false;
      project.time=Phases.temporal();
      project.digits=true;
    }
    if (preset === 'lace') Object.assign(base,{rule:150,seed:'1...1'});
    if (preset === 'chaos') base.rule = 30;
    project.layers = [base];
    if (preset === 'mirror') project.layers.push({...source(),flip:true,path:'pendR'});
    project.active = 0;
    project.cycles=Math.min(project.cycles,limitPasses(project));
    project.t = line().first;
    project.view = Phases.view(); project.paint = -1; resetCamera();
  });
};
for (const id of ['gradient','reverse','loop']) $(id).onchange = e => edit(() => project[id] = e.target.checked,false);
['Пустота','Ноль','Единица','Единица внизу'].forEach((name,i) => {
  const row = document.createElement('div'), label = document.createElement('label'), input = document.createElement('input');
  row.className = 'row';
  input.type = 'color';
  input.id = label.htmlFor = 'color' + i;
  label.textContent = name;
  input.onchange = () => edit(() => paintColors()[i] = input.value,false);
  row.append(label,input);
  $('colors').append(row);
});
palettes.forEach((colors,i) => {
  const b = button('','Палитра ' + (i+1),() => edit(() => paintColors().splice(0,4,...colors),false));
  for (const c of colors) {
    const sample = document.createElement('i');
    sample.style.background = c;
    b.append(sample);
  }
  $('palettes').append(b);
});
$('undo').onclick = () => {
  if (!historyStack.length) return;
  stop();
  const previous = readProject(historyStack.pop());
  if (previous.n!==project.n || JSON.stringify(previous.view)!==JSON.stringify(project.view)) resetCamera();
  project = previous;
  syncResearch(); normalizeTime();
  configure();
  sync();
};
$('reset').onclick = () => edit(() => { project = initial(); resetCamera(); });
$('first').onclick = () => jump(line().first);
$('last').onclick = () => jump(line().last);
$('back').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('toggle').onclick = toggle;
$('seek').oninput = e => jump(line().at(Number(e.target.value)));
$('frame').onchange = e => {
  const t=e.target.valueAsNumber;
  if (Number.isSafeInteger(t) && t>=firstFrame()) {
    if (project.onlyMarks && !project.marks.includes(t)) cycleFrame(Math.min(t,maxFrame(project) ?? Phases.maxT));
    else jump(t);
  }
  else e.target.value=project.t;
};
document.addEventListener('keydown',e => {
  if (document.querySelector('dialog[open]') || e.target.matches('#axisManual,#axisBits')) return;
  if (e.defaultPrevented || e.isComposing || e.altKey || e.metaKey || e.ctrlKey) return;
  const direction = e.key==='ArrowRight' || e.key==='ArrowUp' ? 1 :
    e.key==='ArrowLeft' || e.key==='ArrowDown' ? -1 : 0;
  if (direction) {
    // В раскрытом списке стрелки перемещают выделение до подтверждения.
    if (e.target.matches('select') && CSS.supports('selector(:open)') && e.target.matches(':open')) return;
    e.preventDefault();
    // Сначала применяем ввод, чтобы шаг считался от набранного кадра.
    if (e.target.matches('input,select,textarea')) e.target.blur();
    move(direction);
    return;
  }
  if (e.target.matches('input,select,textarea')) return;
  if (e.code === 'Space' && (!e.target.closest('button') || e.target.closest('#strip,.transport'))) {
    e.preventDefault();
    toggle();
  }
});

function download(blob,ext,t) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'zerkalius-' + t + '.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}
$('shareProject').onclick=async()=>{
  const rect=$('viewport').getBoundingClientRect();
  const camera={zoom,x:panX/(rect.width||1),y:panY/(rect.height||1)};
  const payload=new TextEncoder().encode(JSON.stringify({project,camera}));
  if (payload.length>1400000) return message('Для столь большого проекта используйте ↓ JSON.');
  let binary='';
  for(let i=0;i<payload.length;i+=8192) binary+=String.fromCharCode(...payload.subarray(i,i+8192));
  const url=new URL(location.pathname,location.origin);
  url.hash='project='+btoa(binary).replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  try {
    await navigator.clipboard.writeText(url.href);
    message('Ссылка на проект скопирована');
  } catch {
    $('projectURL').value=url.href;
    $('projectLink').showModal();
    $('projectURL').select();
  }
};
window.addEventListener('hashchange',e=>{
  if (projectHash || new URL(e.newURL).hash.startsWith('#project=')) location.reload();
});
$('save').onclick = () => download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),'json',project.t);
$('png').onclick = () => {
  const t = project.t, out = document.createElement('canvas');
  const grid = project.view.mode==='grid';
  const side = 2**project.view.depth;
  const cells = grid ? Array.from($('gallery').querySelectorAll('canvas')) : [$('field')];
  const w = Math.max(...cells.map(c=>c.width)), h = Math.max(...cells.map(c=>c.height));
  const size = grid ? side : 1, gap = grid ? 1 : 0;
  const scale = Math.max(1, Math.ceil(1600/(Math.max(w,h)*size)));
  out.width = ((w+gap)*size-gap)*scale;
  out.height = ((h+gap)*size-gap)*scale;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.fillStyle = project.colors[0]; ctx.fillRect(0,0,out.width,out.height);
  cells.forEach((c,i)=>ctx.drawImage(c,(i%size)*(w+gap)*scale,Math.floor(i/size)*(h+gap)*scale,c.width*scale,c.height*scale));
  out.toBlob(blob=>download(blob,'png',t));
};
$('open').onclick = () => $('file').click();
$('file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 16*1024*1024) return message('Размер файла проекта превышает 16 МиБ');
    const data = readProject(await file.text());
    edit(() => { project = data; resetCamera(); });
  } catch { message('Нужен JSON Битполевого конструктора версий 1–6'); }
};
function changeView(changes,tab) {
  Object.assign(project.view,changes);
  if (tab) project.tab = tab;
  resetCamera();
  display = null;
  sync();
}
function chooseTab(tab) {
  if (tab==='phase' && project.view.mode==='field') {
    const data = scene();
    const picks = data ? occupiedChoices(inspection(data).src,project.view.path,project.view.depth) : {};
    changeView({...picks,mode:'grid'},tab);
  }
  else if (tab==='build') changeView(Phases.view(),tab);
  else { project.tab = tab; sync(); }
}
function occupiedChoices(src,parent,depth) {
  const found = [];
  for (let k=0;k<4**depth && found.length<2;k++) {
    const path = parent.concat(Phases.pathFor(k,depth));
    if (Phases.sample(src,path).bits.includes(1)) found.push(k);
  }
  const a = found[0] ?? 0;
  return {a,b:found[1] ?? (a===0?1:0)};
}
function layerOptions() {
  return [new Option('Поле',-1),...project.layers.map((l,i)=>new Option((i+1)+' · '+layerName(l),i))];
}
function syncPhase() {
  const v = project.view, l = layer(), s = l.phase;
  $('pickSource').replaceChildren(...layerOptions());
  $('pickSource').value = v.source;
  const axis=axisOptions();
  $('axisPanel').hidden=$('axisExit').hidden=v.mode!=='axis';
  $('axisHeaders').hidden=v.mode!=='axis'||axis.all===false;
  $('axisLive').disabled=$('axisSnap').disabled=true;
  $('axisSide').value=axis.side;
  $('axisInput').value=axis.input;
  $('axisManualRow').hidden=axis.input!=='manual';
  if ($('axisManual').value!==axis.manual) $('axisManual').value=axis.manual;
  selected($('axisAll'),axis.all!==false);
  selected($('axisOne'),axis.all===false);
  $('axisStarts').hidden=axis.step!==2 && axis.all===false;
  for (const b of document.querySelectorAll('[data-axis-step]')) selected(b,+b.dataset.axisStep===axis.step);
  for (const b of document.querySelectorAll('[data-axis-start]')) selected(b,axis.step===2 && +b.dataset.axisStart===axis.start);
  for (const [id,key] of [['pickA','a'],['pickB','b']]) {
    $(id).replaceChildren(...Array.from({length:4**v.depth},(_,i)=>new Option((i+1)+' · '+Phases.name(Phases.pathFor(i,v.depth)),i)));
    $(id).value = v[key];
  }
  document.querySelectorAll('[data-depth]').forEach(b=>selected(b,+b.dataset.depth===v.depth));
  document.querySelectorAll('[data-view]').forEach(b=>selected(b,b.dataset.view===v.mode));
  $('up').disabled = !v.path.length && v.mode==='grid';
  $('pair').disabled = $('link').disabled = $('freeze').disabled = true;
  $('piece').hidden = !s;
  for (const el of document.querySelectorAll('.generator')) el.hidden = !!s;
  selected($('visible'),l.visible);
  selected($('solo'),l.visible && project.layers.filter(z=>z.visible).length===1 && project.layers.length>1);
  $('solo').disabled = project.layers.length===1;
  $('mirror').disabled = !s;
  $('rule').disabled = $('growth').disabled = !!s && !l.extra;
  if (s) {
    $('extra').parentElement.hidden=!!s.group;
    $('origin').textContent = s.group || s.drawn || s.romb || s.axis ? layerName(l) : (s.snap ? 'Кадр '+s.t : s.ids ? 'Слои '+s.ids.map(k=>k+1).join('+') : 'Слой '+(s.source+1))+
      ' → '+Phases.name(s.path);
    selected($('mirror'),l.mirror);
    for (const id of ['x','y','extra']) Object.assign($(id),{min:id==='extra'?0:-1024,max:id==='extra'?project.n:1024,value:l[id]});
  }
  const paint = project.layers[project.paint];
  $('paintLayer').replaceChildren(...layerOptions());
  $('paintLayer').value = project.paint;
  $('ownRow').hidden = !paint;
  $('own').checked = !!paint?.colors;
  $('colorTitle').textContent = paint ? 'Слой '+(project.paint+1) : 'Цвета поля';
  $('color0').parentNode.hidden = !!paint;
  (paint?.colors || project.colors).forEach((c,i)=>$('color'+i).value = c);
}
function shiftLayer(id,value) {
  layer()[id] = clamp(Math.round(value),id==='extra'?0:-1024,id==='extra'?project.n:1024);
}
function newPiece(freeze,pair=false) {
  const data = scene();
  if (!data || project.layers.length+(pair?2:1)>Phases.limit) return;
  const v = project.view, path = samplePath(v.a);
  const {a,b} = inspection(data);
  if (!a.w || !a.h) return;
  const phase = {path,t:project.t};
  if (freeze) phase.snap = Phases.snapshot(a);
  else if (v.source<0) phase.ids = project.layers.flatMap((l,i)=>l.visible?[i]:[]);
  else phase.source = v.source;
  edit(()=>{
    const first = {...source(),phase,path:'still',blend:'over'};
    if (pair) {
      const second = structuredClone(first);
      second.phase.path = samplePath(v.b);
      const xor = v.mode==='xor';
      const w = width(), top = Math.floor((project.n-Math.max(a.h,b.h))/2);
      const left = Math.floor((w-(xor ? Math.max(a.w,b.w) : a.w+b.w))/2);
      first.x = left-Math.floor((w-a.w)/2);
      second.x = left+(xor ? 0 : a.w)-Math.floor((w-b.w)/2);
      first.y = top-Math.floor((project.n-a.h)/2);
      second.y = top-Math.floor((project.n-b.h)/2);
      if (xor) second.blend = 'xor';
      for (const item of project.layers) item.visible = false;
      project.layers.push(first,second);
    } else project.layers.push(first);
    project.active = project.paint = project.layers.length-1;
    project.tab = 'build';
    project.view = Phases.view();
    resetCamera();
  });
}
function removeLayer(unpack=false) {
  const k = project.active;
  const dependent=project.layers.findIndex(l=>l.barrier?.id===k);
  if (dependent>=0) return message('Сначала снимите преграду у слоя '+(dependent+1));
  const uses = project.layers.findIndex(l=>l.phase && !l.phase.snap &&
    (l.phase.ids?.includes(k) || l.phase.source===k));
  if (uses>=0) return message('Этот источник нужен живому слою '+(uses+1));
  edit(()=>{
    if (unpack) for (const id of layer().phase.ids) project.layers[id].visible=true;
    project.layers.splice(k,1);
    for (const l of project.layers) {
      if (l.barrier?.id>k) l.barrier.id--;
      const s = l.phase;
      if (!s || s.snap) continue;
      if (s.ids) s.ids = s.ids.map(i=>i>k ? i-1 : i);
      else if (s.source>k) s.source--;
    }
    project.active = Math.max(0,k-1);
    project.paint = layer().phase ? project.active : -1;
    project.view = Phases.view();
    resetCamera();
  });
}
function paintColors() {
  const l = project.layers[project.paint];
  if (!l) return project.colors;
  return l.colors ??= [...project.colors];
}
$('paintLayer').onchange = () => { project.paint = +$('paintLayer').value; sync(); };
$('own').onchange = () => edit(()=>project.layers[project.paint].colors = $('own').checked ? [...project.colors] : null,false);
function setAxis(changes) {
  changeView({mode:'axis',axis:{...axisOptions(),...changes}});
}
$('axisInput').onchange=()=>setAxis({input:$('axisInput').value});
$('axisSide').onchange=()=>setAxis({side:$('axisSide').value});
$('axisManual').oninput=e=>{
  const value=e.target.value.replace(/\s/g,'');
  if (/[^01.]/.test(value)) {
    e.target.value=axisOptions().manual;
    return message('Введите 1, 0 или точку для пустой клетки');
  }
  setAxis({manual:value});
};
$('axisBits').onclick=e=>e.target.select();
$('axisExit').onclick=()=>changeView({mode:'grid'});
for (const b of document.querySelectorAll('[data-axis-step]'))
  b.onclick=()=>setAxis({step:+b.dataset.axisStep,start:0});
for (const b of document.querySelectorAll('[data-axis-start]'))
  b.onclick=()=>setAxis({step:2,start:+b.dataset.axisStart});
$('axisAll').onclick=()=>setAxis({all:true});
$('axisOne').onclick=()=>setAxis({all:false});
for (const b of $('axisHeaders').children) b.onclick=()=>{
  const i=+b.dataset.axisPick;
  setAxis({step:i?2:1,start:i===2?1:0});
};
function addAxis(freeze) {
  const v=project.view, data=scene();
  if (!data || v.mode!=='axis') return;
  const {parent,a}=inspection(data), result=axisPreview(parent,a,true);
  if ($(freeze?'axisSnap':'axisLive').disabled) return;
  const {input,step,start,side}=axisOptions();
  const phase={axis:{step,start,side},path:input==='a'?samplePath(v.a):v.path.slice(),t:project.t};
  if (freeze) phase.snap=Phases.snapshot(result);
  else if (v.source<0) phase.ids=project.layers.flatMap((l,i)=>l.visible?[i]:[]);
  else phase.source=v.source;
  edit(()=>{
    for (const l of project.layers) l.visible=false;
    project.layers.push({...source(),phase,path:'still',blend:'over'});
    project.active=project.paint=project.layers.length-1;
    project.tab='build';
    project.view=Phases.view();
    resetCamera();
  });
}
$('axisLive').onclick=()=>addAxis(false);
$('axisSnap').onclick=()=>addAxis(true);
$('pickSource').onchange = () => changeView({path:[],depth:1,a:0,b:1,mode:project.view.mode==='axis'?'axis':'grid',source:+$('pickSource').value});
$('root').onclick = $('returnField').onclick = () => changeView(Phases.view());
$('up').onclick = () => {
  const v = project.view;
  if (v.mode!=='grid') return changeView({mode:'grid'});
  const a = v.path.at(-1)??0;
  changeView({path:v.path.slice(0,-1),depth:1,a,b:a===0?1:0,mode:'grid'});
};
$('deeper').onclick = () => changeView({path:samplePath(project.view.a),depth:1,a:0,b:1,mode:'grid'});
$('swap').onclick = () => changeView({a:project.view.b,b:project.view.a});
$('pickA').onchange = () => changeView({a:+$('pickA').value,mode:project.view.mode==='field'?'single':project.view.mode});
$('pickB').onchange = () => changeView({b:+$('pickB').value});
for (const b of document.querySelectorAll('[data-depth]')) b.onclick = () => {
  const depth = +b.dataset.depth, data = scene();
  const picks = data ? occupiedChoices(inspection(data).src,project.view.path,depth) : {a:0,b:1};
  changeView({depth,...picks,mode:project.view.mode==='axis'?'axis':'grid'});
};
for (const b of document.querySelectorAll('[data-view]')) b.onclick = () => {
  if (b.dataset.view==='axis' && project.view.mode==='single') setAxis({input:'a'});
  else changeView({mode:b.dataset.view});
};
$('link').onclick = () => newPiece(false);
$('pair').onclick = () => newPiece(false,true);
$('freeze').onclick = () => newPiece(true);
$('rotate').onclick = () => edit(()=>layer().turn=(layer().turn+1)%4,false);
$('mirror').onclick = () => edit(()=>layer().mirror=!layer().mirror,false);
$('center').onclick = () => edit(()=>layer().x=layer().y=0,false);
$('split').onclick = () => changeView({...Phases.view(),source:project.active,mode:'grid'},'phase');
$('timeTab').onclick = $('clock').onclick = () => chooseTab('play');
$('spatialTab').onclick = () => chooseTab('phase');
$('visible').onclick = () => edit(()=>layer().visible=!layer().visible,false);
$('solo').onclick = () => edit(()=>{
  const solo = layer().visible && project.layers.filter(l=>l.visible).length===1;
  // При выходе из соло не накладываем на группу её участников повторно.
  const members=new Set(project.layers.flatMap(l=>l.phase?.group ? l.phase.ids : []));
  project.layers.forEach((l,i)=>l.visible=solo ? !members.has(i) : i===project.active);
},false);
for (const id of ['x','y','extra']) $(id).onchange = () => edit(()=>shiftLayer(id,+$(id).value),false);
let display, drag, zoom = 1, panX = 0, panY = 0, cell = 1;
// Ожидание расчёта кадра временно очищает display, но не меняет вид.
let digitFitPending = true, zoomBase = 0;
function resetCamera() {
  digitFitPending = true;
  zoomBase = 0; zoom = 1; panX = panY = 0;
}
function layoutBoard() {
  const area = $('viewport'), canvas = $('digits');
  const visible = display && display.w && display.h;
  selected($('digitsButton'),project.digits);
  canvas.hidden = !visible || !project.digits;
  $('zoomIn').disabled = $('zoomOut').disabled = $('fit').disabled = !visible;
  if (!visible) return;
  const {w,h,bits} = display;
  const W = area.clientWidth, H = area.clientHeight;
  if (!W || !H) return;
  if (linkedCamera) {
    zoom=linkedCamera.zoom;
    panX=linkedCamera.x*W;
    panY=linkedCamera.y*H;
    linkedCamera=null;
    digitFitPending=false;
  }
  // Один бит занимает одинаковое целое число физических пикселей по обеим осям.
  const dpr = window.devicePixelRatio || 1;
  const fit=Math.min(W/w,H/h)*.94;
  if (!zoomBase) zoomBase = Math.max(1,Math.floor(fit*dpr));
  cell = display.axisRow && zoom===1 && fit*dpr<1 ? fit : Math.round(zoomBase*zoom)/dpr;
  const xMax = Math.max(0,(w*cell-W)/2), yMax = Math.max(0,(h*cell-H)/2);
  panX = clamp(panX,-xMax,xMax);
  panY = clamp(panY,-yMax,yMax);
  const rect=area.getBoundingClientRect();
  const x = Math.round((rect.left+(W-w*cell)/2+panX)*dpr)/dpr-rect.left;
  const y = Math.round((rect.top+(H-h*cell)/2+panY)*dpr)/dpr-rect.top;
  // Раздельные перенос и масштаб не дают браузеру округлять края холста по отдельности.
  Object.assign($('board').style,{transform:'translate('+x+'px,'+y+'px)',width:w*cell+'px',height:h*cell+'px'});
  $('field').style.transform='scale('+cell+')';
  area.classList.toggle('pannable',xMax>0 || yMax>0);
  $('zoomOut').disabled = zoom<=1;
  $('zoomIn').disabled = zoom>=128;
  if (canvas.hidden) return;
  const ratio = Math.min(2,window.devicePixelRatio || 1);
  // Keep this overlay at the exact CSS size used by the board. A font
  // swap or a wrapped readout can resize the viewport without window.resize.
  canvas.style.width = W+'px';
  canvas.style.height = H+'px';
  canvas.width = Math.round(W*ratio); canvas.height = Math.round(H*ratio);
  const tiny = cell<8 && Phases.hasSalut(project) && !display.pair;
  if (cell<(tiny?6:8)) return;
  const ctx = canvas.getContext('2d');
  ctx.scale(canvas.width/W,canvas.height/H);
  ctx.font = 'bold '+Math.floor(Math.min(36,cell*.74))+'px monospace';
  ctx.textAlign = 'center';
  ctx.textBaseline = 'alphabetic';
  const metrics = ctx.measureText('01');
  const baseline = (metrics.actualBoundingBoxAscent-metrics.actualBoundingBoxDescent)/2;
  const pixels = $('field').getContext('2d').getImageData(0,0,w,h).data;
  for (let r=Math.max(0,Math.floor(-y/cell));r<Math.min(h,Math.ceil((H-y)/cell));r++) {
    for (let c=Math.max(0,Math.floor(-x/cell));c<Math.min(w,Math.ceil((W-x)/cell));c++) {
      const i = r*w+c, p = 4*i;
      if (bits[i]<0) continue;
      ctx.fillStyle = pixels[p]*.299+pixels[p+1]*.587+pixels[p+2]*.114>139?'#061117':'#fff';
      let label = String(bits[i]);
      if (display.pair) {
        const [a,b] = display.pair.map(src=>c<src.w && r<src.h ? src.bits[r*src.w+c] : -1);
        if (a>=0 && b>=0 && a!==b) label = a+'/'+b;
      }
      if (tiny) {
        const left=Math.round(x+(c+.5)*cell-1.5),top=Math.round(y+(r+.5)*cell-2.5);
        ctx.fillRect(left+Number(!!bits[i]),top,1,5);
        if (!bits[i]) {
          ctx.fillRect(left+2,top,1,5);
          ctx.fillRect(left+1,top,1,1);
          ctx.fillRect(left+1,top+4,1,1);
        }
      } else ctx.fillText(label,x+(c+.5)*cell,y+(r+.5)*cell+baseline,cell*.93);
    }
  }
}
function magnify(value,px=0,py=0) {
  digitFitPending = false;
  if (zoomBase) {
    const before=Math.round(zoomBase*zoom);
    const step=Math.round(zoomBase*value);
    const target=value>zoom ? Math.max(before+1,step) : value<zoom ? Math.min(before-1,step) : step;
    zoom=clamp(target/zoomBase,1,128);
    panX = px+(panX-px)*zoomBase*zoom/before;
    panY = py+(panY-py)*zoomBase*zoom/before;
  }
  layoutBoard();
  if (project.digits && cell<(Phases.hasSalut(project) && !display?.pair ? 6 : 8)) message('Увеличьте поле для показа цифр');
}
function fitDigits() {
  digitFitPending = project.digits && !(display?.w && display.h);
  if (project.digits && !digitFitPending && cell>0 && cell<12) magnify(zoom*16/cell);
}
$('digitsButton').onclick = () => {
  project.digits = !project.digits;
  if (project.view.mode==='grid' && project.digits) changeView({mode:'single'});
  layoutBoard();
  if (project.digits) fitDigits();
  else fitBoard();
  save();
};
$('zoomIn').onclick = () => magnify(zoom*1.5);
$('zoomOut').onclick = () => magnify(zoom/1.5);
function fitBoard() {
  resetCamera();
  digitFitPending = false;
  layoutBoard();
}
$('fit').onclick = fitBoard;
$('viewport').addEventListener('wheel',e=>{
  if (!display || !zoomBase || e.ctrlKey) return;
  e.preventDefault();
  const box = $('viewport').getBoundingClientRect();
  magnify(zoom*(e.deltaY<0?1.25:.8),e.clientX-box.left-box.width/2,e.clientY-box.top-box.height/2);
},{passive:false});
$('viewport').onpointerdown = e => {
  if (!display || drag || e.button!==0) return;
  const moving = !e.shiftKey && e.target===$('handle');
  if (!moving && !$('viewport').classList.contains('pannable')) return;
  stop();
  drag = {id:e.pointerId,moving,x:e.clientX,y:e.clientY,px:panX,py:panY,
    left:layer().x,top:layer().y,before:JSON.stringify(project)};
  $('viewport').setPointerCapture(e.pointerId);
};
$('viewport').onpointermove = e => {
  if (!drag || drag.id!==e.pointerId) return;
  const dx = e.clientX-drag.x, dy = e.clientY-drag.y;
  if (drag.moving) {
    shiftLayer('x',drag.left+dx/cell);
    shiftLayer('y',drag.top+dy/cell);
    $('x').value = layer().x; $('y').value = layer().y;
    Phases.clearContacts();
    cache.get(project.t).scene = null;
    render(scene());
  } else {
    panX = drag.px+dx; panY = drag.py+dy;
    layoutBoard();
  }
};
$('viewport').onlostpointercapture = e => {
  if (!drag || e.pointerId!==drag.id) return;
  if (drag.moving && JSON.stringify(project)!==drag.before) {
    historyStack.push(drag.before);
    if (historyStack.length>40) historyStack.shift();
    invalidate();
    sync();
  }
  drag = null;
};

$('duration').onchange=()=>{
  const mode=$('duration').value;
  edit(()=>{
    project.duration=mode;
    scaleEnd=0;
    if (mode==='repeat') {project.onlyMarks=false; project.t=firstFrame();}
  },false);
};
$('cycles').onchange=()=>{
  const n=$('cycles').valueAsNumber;
  if (!Number.isSafeInteger(n) || n<1 || n>limitPasses(project)) {
    $('cycles').value=project.cycles;
    return message('Укажите число проходов от 1 до '+limitPasses(project));
  }
  if (n!==project.cycles) edit(()=>project.cycles=n,false);
};
$('findCycle').onclick=()=>{
  stop(); startResearch(); syncTime(); refresh();
};
$('cancelCycle').onclick=()=>{
  endResearch();
  scanState='cancelled';
  $('searchInfo').textContent=cycle?'Повтор на '+cycle.repeat+' · сравнение остановлено':'Поиск остановлен';
  displayLimits();
};
$('goStart').onclick=()=>cycleFrame(cycle.start);
$('goRepeat').onclick=()=>cycleFrame(cycle.repeat);

new ResizeObserver(() => {
  if (!display || $('viewport').hidden) return;
  if (zoom===1) zoomBase=0;
  layoutBoard();
}).observe($('viewport'));
let resizeTimer;
window.addEventListener('resize',() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(() => { zoomBase=0; refresh(); },120);
});
configure();
sync();
