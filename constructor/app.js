'use strict';
const $ = id => document.getElementById(id);
const key = 'zerkalius.bitfield.v1';
const palettes = [
  ['#080f16','#1a3542','#8fffea','#38a6ec'],
  ['#120e18','#432039','#ffe39b','#fa516a'],
  ['#0c0920','#362461','#fcb0ec','#8978ff'],
  ['#000000','#000000','#ffffff','#ffffff']
];
const source = () => ({
  seed:'1', rule:90, mode:'xor', growth:0, path:'pend', hold:1, shift:0, flip:false, blend:'xor'
});
const initial = () => ({
  version:1, n:64, layers:[source()], active:0, colors:[...palettes[0]], gradient:true,
  t:1, finals:false, fps:6, cycles:16, loop:true, reverse:false, tab:'build'
});
const options = {
  n:[8,16,32,64,128], rule:[90,30,60,110,126,150], mode:['xor','or','and','xnor'],
  growth:[0,1,2,4,8,16], hold:[1,2,4,8], path:['pend','pendR','right','left','still'],
  flip:[false,true], blend:['xor','over','or','and','xnor'], cycles:[1,2,4,8,16,32,64], fps:[1,2,4,6,8,12,16,24]
};
const names = {
  path:['↙ ↗ Маятник','↘ ↖ Маятник','→','←','• Стоп'],
  flip:['↑ Сверху','↓ Снизу'], growth:['Сразу','1','2','4','8','16'],
  blend:['XOR','Поверх','OR','AND','XNOR']
};
const width = (p = project) => 2*p.n - 1;
const maxFrame = p => width(p)*p.cycles;
const stride = () => project.finals ? width() : 1;
const layer = () => project.layers[project.active];
const clamp = (v,a,b) => Math.min(b, Math.max(a, v));
function readProject(text) {
  const p = JSON.parse(text);
  const check = ok => { if (!ok) throw new Error('Не удалось прочитать проект'); };
  check(p.version === 1 && Array.isArray(p.layers) && p.layers.length >= 1 && p.layers.length <= 4);
  check(Number.isInteger(p.active) && p.layers[p.active] && ['build','paint','play'].includes(p.tab));
  for (const k of ['n','cycles','fps']) check(options[k].includes(p[k]));
  for (const k of ['gradient','finals','loop','reverse']) check(typeof p[k] === 'boolean');
  check(Number.isInteger(p.t) && p.t >= 1 && p.t <= maxFrame(p) && (!p.finals || !(p.t % width(p))));
  check(Array.isArray(p.colors) && p.colors.length === 4 && p.colors.every(c => /^#[a-f0-9]{6}$/i.test(c)));
  for (const l of p.layers) {
    for (const k of ['path','rule','mode','growth','hold','flip','blend']) check(options[k].includes(l[k]));
    check(typeof l.seed === 'string' && /^[01.]+$/.test(l.seed) && l.seed.length <= width(p));
    check(Number.isInteger(l.shift) && Math.abs(l.shift) < p.n);
  }
  return p;
}

let project = initial(), worker, timer, notice, playing = false, lastSave = '', slots = [];
const historyStack = [], cache = new Map(), requested = new Set();
function message(text, transient = true) {
  clearTimeout(notice);
  $('message').textContent = text;
  if (transient) notice = setTimeout(() => $('message').textContent = '', 3500);
}
try {
  const saved = localStorage.getItem(key);
  if (saved) project = readProject(saved);
} catch { message('Не удалось восстановить проект из браузера'); }
function save() {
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
function configure() {
  worker?.terminate();
  cache.clear();
  requested.clear();
  worker = new Worker('engine.js?v=1');
  worker.onerror = () => { stop(); message('Ошибка расчёта поля',false); };
  worker.onmessage = ({data:{t,bits}}) => {
    requested.delete(t);
    cache.set(t,bits);
    if (cache.size > 64) {
      const old = [...cache.keys()].find(x => !slots.some(slot => slot.t === x) && x !== project.t);
      cache.delete(old);
    }
    if (t === project.t) show(bits);
    for (const slot of slots) if (slot.t === t) { draw(slot.canvas,bits); slot.rendered = bits; }
  };
  worker.postMessage({project,times:[]});
}

function draw(canvas,bits) {
  const ctx = canvas.getContext('2d'), w = width(), h = project.n;
  if (canvas.width !== w || canvas.height !== h) { canvas.width = w; canvas.height = h; }
  const img = ctx.createImageData(w,h);
  const colors = project.colors.map(hex => hex.slice(1).match(/../g).map(s => parseInt(s,16)));
  let ones = 0, zeros = 0;
  for (let y = 0; y < h; y++) {
    const f = project.gradient ? y/(h-1) : 0;
    const ink = colors[2].map((c,i) => Math.round(c*(1-f) + colors[3][i]*f));
    for (let x = 0; x < w; x++) {
      const i = y*w + x, v = bits[i], rgb = v === 1 ? ink : colors[1+v];
      if (v === 1) ones++;
      if (v === 0) zeros++;
      img.data[i*4] = rgb[0]; img.data[i*4+1] = rgb[1]; img.data[i*4+2] = rgb[2]; img.data[i*4+3] = 255;
    }
  }
  ctx.putImageData(img,0,0);
  if (canvas === $('field')) $('numbers').textContent = '1 × ' + ones + '   ·   0 × ' + zeros;
}
function show(bits) {
  draw($('field'),bits);
  $('field').hidden = false;
  $('png').disabled = false;
  if (playing) {
    clearTimeout(timer);
    timer = setTimeout(() => move(project.reverse ? -1 : 1,true),1000/project.fps);
  }
}
function refresh() {
  const {t,n} = project, w = width(), step = stride(), end = maxFrame(project);
  const pos = t/step, total = end/step;
  $('board').style.setProperty('--ratio',w/n);
  $('size').textContent = w + ' × ' + n + '   ·   2N − 1';
  $('now').textContent = 'Кадр ' + t + ' / ' + end;
  $('progress').textContent = 'Проход ' + Math.ceil(t/w) + '   ·   ' + ((t-1)%w+1) + ' / ' + w;
  const l = layer();
  $('detail').textContent = 'Слой ' + (1+project.active) + '   ·   ' + (l.growth ? Math.min(n,t*l.growth) : n) +
    ' строк   ·   ' + (l.path === 'still' ? 'стоит' : 'позиция ' + (1+Math.floor((t-1)/l.hold)%w));
  $('seek').max = total;
  $('seek').value = pos;
  Object.assign($('frame'),{min:step,max:end,step,value:t});
  selected($('each'),!project.finals);
  selected($('finals'),project.finals);
  $('ends').textContent = Array.from({length:Math.min(project.cycles,5)},(_,i) => (i+1)*w).join(' → ') + (project.cycles > 5 ? ' → …' : '');
  const count = Math.min(total,Math.max(3,Math.min(15,Math.floor($('strip').clientWidth/94) | 1)));
  const start = clamp(pos-Math.floor(count/2),1,total-count+1);
  if (slots.length !== count || slots[0].t !== start*step || slots[0].step !== step) {
    slots = Array.from({length:count},(_,i) => {
      const time = (start+i)*step, canvas = document.createElement('canvas');
      const b = button(String(time),'Кадр ' + time,() => jump(time));
      b.prepend(canvas);
      return {t:time,step,canvas,b};
    });
    $('strip').replaceChildren(...slots.map(s => s.b));
  }
  const missing = new Set([t]);
  if (cache.has(t)) show(cache.get(t));
  else { $('png').disabled = true; $('field').hidden = true; $('numbers').textContent = 'Расчёт…'; }
  for (const slot of slots) {
    slot.b.setAttribute('aria-current',String(slot.t === t));
    const bits = cache.get(slot.t);
    if (bits && slot.rendered !== bits) { draw(slot.canvas,bits); slot.rendered = bits; }
    if (!bits) { slot.canvas.width = w; slot.canvas.height = n; missing.add(slot.t); }
  }
  const times = [...missing].filter(x => !requested.has(x) && !cache.has(x));
  if (times.length) {
    times.forEach(x => requested.add(x));
    worker.postMessage({times});
  }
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
function jump(t,auto = false) {
  if (!auto) stop();
  const step = stride();
  project.t = clamp(Math.ceil(t/step)*step,step,maxFrame(project));
  refresh();
}
function move(direction,auto = false) {
  let t = project.t + direction*stride();
  if (auto && (t < 1 || t > maxFrame(project))) {
    if (!project.loop) return stop();
    t = direction > 0 ? stride() : maxFrame(project);
  }
  jump(t,auto);
}
function toggle() {
  if (playing) return stop();
  playing = true;
  $('toggle').firstChild.textContent = 'Ⅱ';
  $('toggle').title = 'Пауза';
  $('toggle').setAttribute('aria-label','Пауза');
  selected($('toggle'),true);
  if (!project.loop && project.t === (project.reverse ? stride() : maxFrame(project))) {
    project.t = project.reverse ? maxFrame(project) : stride();
  }
  refresh();
}
function edit(fn,rebuild = true) {
  stop();
  historyStack.push(JSON.stringify(project));
  if (historyStack.length > 40) historyStack.shift();
  fn();
  if (rebuild) configure();
  sync();
}
function sync() {
  const l = layer();
  $('undo').disabled = !historyStack.length;
  $('count').textContent = project.layers.length + ' / 4';
  $('add').disabled = project.layers.length === 4;
  $('remove').disabled = project.layers.length === 1;
  $('mix').hidden = project.active === 0;
  $('layers').replaceChildren(...project.layers.map((item,i) => {
    const b = hex(button(String(i+1),'Слой ' + (i+1) + ' · ' + item.seed,() => {
      project.active = i;
      sync();
    }));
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
  $('preset').value = '';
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
  slots = [];
  refresh();
}
for (const b of document.querySelectorAll('[data-tab]')) b.onclick = () => {
  project.tab = b.dataset.tab;
  sync();
};
$('add').onclick = () => edit(() => {
  project.layers.push({...layer(),flip:!layer().flip});
  project.active = project.layers.length-1;
});
$('remove').onclick = () => edit(() => {
  project.layers.splice(project.active,1);
  project.active = Math.max(0,project.active-1);
});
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
  if (id === 'n' && project.layers.some(l => l.seed.length > 2*value-1)) {
    $(id).value = project.n;
    return message('Исходная строка длиннее нового поля');
  }
  edit(() => {
    const oldW = width();
    if (id in project) project[id] = value;
    else layer()[id] = value;
    if (id === 'n') {
      if (project.finals) project.t = (project.t/oldW)*width();
      for (const l of project.layers) l.shift = clamp(l.shift,1-value,value-1);
    }
    project.t = Math.min(project.t,maxFrame(project));
  },id !== 'cycles' && id !== 'fps');
};
$('preset').onchange = e => {
  const preset = e.target.value;
  if (!preset) return;
  edit(() => {
    const base = source();
    if (preset === 'lace') Object.assign(base,{rule:150,seed:'1...1'});
    if (preset === 'chaos') base.rule = 30;
    project.layers = [base];
    if (preset === 'mirror') project.layers.push({...source(),flip:true,path:'pendR'});
    project.active = 0;
    project.t = stride();
  });
};
for (const id of ['gradient','reverse','loop']) $(id).onchange = e => edit(() => project[id] = e.target.checked,false);
['Пустота','Ноль','Единица','Единица внизу'].forEach((name,i) => {
  const row = document.createElement('div'), label = document.createElement('label'), input = document.createElement('input');
  row.className = 'row';
  input.type = 'color';
  input.id = label.htmlFor = 'color' + i;
  label.textContent = name;
  input.onchange = () => edit(() => project.colors[i] = input.value,false);
  row.append(label,input);
  $('colors').append(row);
});
palettes.forEach((colors,i) => {
  const b = button('','Палитра ' + (i+1),() => edit(() => project.colors = [...colors],false));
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
  project = readProject(historyStack.pop());
  configure();
  sync();
};
$('reset').onclick = () => edit(() => project = initial());
$('each').onclick = () => { stop(); project.finals = false; jump(project.t,true); };
$('finals').onclick = () => { stop(); project.finals = true; jump(project.t,true); };
$('first').onclick = () => jump(stride());
$('last').onclick = () => jump(maxFrame(project));
$('back').onclick = () => move(-1);
$('next').onclick = () => move(1);
$('toggle').onclick = toggle;
$('seek').oninput = e => jump(Number(e.target.value)*stride());
$('frame').onchange = e => jump(Number(e.target.value));
document.addEventListener('keydown',e => {
  if (e.target.matches('input,select,textarea') || e.altKey || e.metaKey || e.ctrlKey) return;
  if (e.code === 'Space' && (!e.target.closest('button') || e.target.closest('#strip,.transport'))) toggle();
  else if (e.key === 'ArrowRight') move(1);
  else if (e.key === 'ArrowLeft') move(-1);
  else return;
  e.preventDefault();
});

function download(blob,ext,t) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = 'zerkalius-' + t + '.' + ext;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href),30000);
}
$('save').onclick = () => download(new Blob([JSON.stringify(project,null,2)],{type:'application/json'}),'json',project.t);
$('png').onclick = () => {
  const t = project.t, out = document.createElement('canvas'), scale = Math.ceil(1600/width());
  out.width = width()*scale;
  out.height = project.n*scale;
  const ctx = out.getContext('2d');
  ctx.imageSmoothingEnabled = false;
  ctx.drawImage($('field'),0,0,out.width,out.height);
  out.toBlob(blob => download(blob,'png',t));
};
$('open').onclick = () => $('file').click();
$('file').onchange = async e => {
  const file = e.target.files[0];
  e.target.value = '';
  if (!file) return;
  try {
    if (file.size > 1000000) throw new Error();
    const data = readProject(await file.text());
    edit(() => project = data);
  } catch { message('Нужен JSON Битполевого конструктора версии 1'); }
};
let resizeTimer;
window.addEventListener('resize',() => {
  clearTimeout(resizeTimer);
  resizeTimer = setTimeout(refresh,120);
});
configure();
sync();
