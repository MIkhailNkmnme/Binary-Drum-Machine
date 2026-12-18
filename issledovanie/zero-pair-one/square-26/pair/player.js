'use strict';
const el=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ru-RU');
const args=new URLSearchParams(location.search);
const titles={one:'По кадру',pair:'По паре',fixed:'Без поворота пар'};
const names=['слева','сверху','справа','снизу'];
const options={mode:['one','pair','fixed','all'],size:['892','637'],blend:['over','xor','turn']};
const config={};
for(const [k,list] of Object.entries(options))config[k]=list.includes(args.get(k))?args.get(k):list[0];
let t=Math.max(0,Math.min(256,Math.floor(Number(args.get('t'))||0))),model,panels=[],timer=null;
const stats=new Map();
function stop(){
  clearInterval(timer);timer=null;el('play').textContent='Пуск';
}
function play(){
  stop();
  if(t===256)show(0);
  el('play').textContent='Пауза';
  timer=setInterval(()=>{show(t+1);if(t===256)stop();},1000/Number(el('speed').value));
}
function reset(){
  const n=Number(config.size);
  const modes=config.mode==='all'?Object.keys(titles):[config.mode];
  const scene=el('scene');
  scene.classList.toggle('trio',modes.length>1);scene.replaceChildren();
  panels=modes.map(mode=>{
    const figure=document.createElement('figure'),canvas=document.createElement('canvas');
    const label=document.createElement('figcaption');
    canvas.width=canvas.height=n;
    canvas.title='Открыть этот способ отдельно';
    canvas.onclick=()=>{if(panels.length>1){config.mode=mode;reset();}else if(timer)stop();else play();};
    figure.append(label,canvas);scene.append(figure);
    const ctx=canvas.getContext('2d'),image=ctx.createImageData(n,n);
    return {mode,label,canvas,ctx,image,rgba:new Uint32Array(image.data.buffer),player:model.player(mode,n,config.blend)};
  });
  for(const key of Object.keys(options))for(const b of document.querySelectorAll('[data-'+key+']')){
    b.setAttribute('aria-pressed',config[key]===b.dataset[key]);
  }
  el('message').textContent={
    over:'Новый бит закрывает прежний. Сквозь пустоты видны предыдущие ходы.',
    xor:'Две единицы дают ноль. Пустота пропускает прежний бит.',
    turn:'При новом обороте поле очищается. В неподвижной сборке остаётся текущая пара.'
  }[config.blend];
  show(t);
}
function show(value){
  t=Math.max(0,Math.min(256,value));
  for(const p of panels){
    const board=p.player.seek(t);
    for(let i=0;i<board.length;i++)p.rgba[i]=model.palette[board[i]];
    p.ctx.putImageData(p.image,0,0);
    p.label.textContent=t?titles[p.mode]+' · '+model.sides(t,p.mode).map(s=>names[s]).join(' и '):titles[p.mode]+' · старт';
  }
  el('range').value=t;
  el('num').textContent='Кадр '+t+' / 256';
  el('place').textContent=!t?'Стартовое поле пусто. Первый след появится на ходе 1.':
    'Пара '+(2*Math.ceil(t/2)-1)+'–'+2*Math.ceil(t/2)+(t%2?' · первый ход':' · замкнута')+
    (t>4?' · через пару с '+(t-4):'');
  const single=config.mode==='one'||config.mode==='all';
  const end=single?t:t-t%2;
  const m=model.contact(end);
  el('contact').textContent=!end?'Ожидаем два кадра':(end-1)+' ↔ '+end+' · '+fmt(m.same)+' из '+fmt(m.both)+' совпало · пустых связей '+(m.total-m.both);
  if(!stats.has(t))stats.set(t,model.across(t));
  const a=stats.get(t);
  el('across').textContent=t<5?'Первое сравнение на ходе 5':(t-4)+' ↔ '+t+' · '+fmt(a.same)+' из '+fmt(a.both)+' совпало';
  el('link').href='?'+new URLSearchParams({t,...config});
  for(const b of document.querySelectorAll('[data-jump]'))b.setAttribute('aria-pressed',Number(b.dataset.jump)===t);
}
async function read(name){
  const r=await fetch(name);if(!r.ok)throw Error(name);return r;
}
async function start(){
  const [bin,palette]=await Promise.all([read('all.bin'),read('colors.json')]);
  const bytes=new Uint8Array(await new Response(bin.body.pipeThrough(new DecompressionStream('gzip'))).arrayBuffer());
  if(bytes.length!==257*255*637)throw Error('Размер данных');
  model=createRings(bytes,await palette.json(),squareGeometry());
  el('range').disabled=el('play').disabled=false;
  el('range').oninput=e=>{stop();show(Number(e.target.value));};
  el('play').onclick=()=>timer?stop():play();
  el('speed').onchange=()=>{if(timer)play();};
  for(const key of Object.keys(options))for(const b of document.querySelectorAll('[data-'+key+']')){
    b.onclick=()=>{config[key]=b.dataset[key];reset();};
  }
  for(const b of document.querySelectorAll('[data-step],[data-jump]'))b.onclick=()=>{
    stop();show(b.dataset.step?t+Number(b.dataset.step):Number(b.dataset.jump));
  };
  el('save').onclick=()=>{
    stop();
    const c=document.createElement('canvas'),n=Number(config.size);
    c.width=n*panels.length;c.height=n;
    const ctx=c.getContext('2d');
    panels.forEach((p,i)=>ctx.drawImage(p.canvas,i*n,0));
    const a=document.createElement('a');
    a.href=c.toDataURL();a.download=['ring',config.mode,n,config.blend,t].join('-')+'.png';a.click();
  };
  reset();
  if(!args.has('t')&&!matchMedia('(prefers-reduced-motion: reduce)').matches)play();
}
async function pairs(){
  const list=await (await read('pairs.json')).json();
  function display(m){
    for(const b of el('pairs').children)b.setAttribute('aria-pressed',b.value===m.id);
    el('cases').replaceChildren();
    for(const [name,title] of [['ring','Кольцо 892'],['square','Квадрат 637'],['delta','Отличия 637']]){
      const figure=document.createElement('figure'),a=document.createElement('a'),img=new Image(),label=document.createElement('figcaption');
      a.href=img.src=name+'-'+m.id+'.png';img.alt=title+' · '+m.id;
      a.append(img);label.textContent=title;figure.append(a,label);el('cases').append(figure);
    }
    el('diff').textContent='Пересечение 637 · различаются '+fmt(m.conflicts)+' из '+fmt(m.common)+' позиций. Бит с битом — '+fmt(m.bitBit)+', бит с пустотой — '+fmt(m.bitVoid)+'.';
  }
  for(const m of list){
    const b=document.createElement('button');b.value=m.id;b.textContent=m.id.replace('-','–');
    b.onclick=()=>display(m);el('pairs').append(b);
  }
  display(list[2]);
}
start().catch(()=>{stop();el('place').textContent='Не удалось распаковать кадры. Откройте статическое сравнение под плеером.';});
pairs().catch(()=>{el('diff').textContent='Не удалось загрузить пробы.';});
