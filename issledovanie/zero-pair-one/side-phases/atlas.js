'use strict';
const el=id=>document.getElementById(id),fmt=n=>n.toLocaleString('ru-RU');
const query=new URLSearchParams(location.search);
const number=(key,defaultValue,max)=>{
  const v=Number(query.get(key));
  return query.has(key)&&Number.isInteger(v)&&v>=0&&v<=max?v:defaultValue;
};
let frame=number('t',11,32),slot=number('r',0,20),factor=number('f',4,4)===2?2:4;
let data,scene,sheet,current,timer=null,revision=0,fileName;
const thumbnails=[];
function button(text,title,handler){
  const b=document.createElement('button');
  b.type='button';b.textContent=text;b.title=title;b.setAttribute('aria-label',title);
  b.onclick=handler;
  return b;
}
function draw(canvas,x,y,w,h){
  canvas.width=w;canvas.height=h;
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingEnabled=false;
  ctx.drawImage(sheet,x,y,w,h,0,0,w,h);
}
function save(canvas,name){
  const a=document.createElement('a');
  a.download=name+'.png';a.href=canvas.toDataURL('image/png');a.click();
}
function pngName(){return 'sides-'+frame+(slot?'-r'+slot:'-five');}
function enlarge(canvas,title,suffix=''){
  pause();
  const art=el('zoomArt');
  art.width=canvas.width;art.height=canvas.height;
  art.getContext('2d').drawImage(canvas,0,0);
  el('zoomTitle').textContent=title+' · '+art.width+' × '+art.height;
  fileName=pngName()+suffix;el('zoom').showModal();
}
function link(){
  const params=new URLSearchParams({t:frame,r:slot,f:factor});
  el('permalink').href='?'+params;
  if(location.search!=='?'+params)history.replaceState(null,'','?'+params);
}
function phases(){
  if(!current)return;
  const box=el('phases');
  box.replaceChildren();box.classList.toggle('single',!!slot);
  box.style.setProperty('--n',factor);
  const {left,top,w,h}=current;
  const cw=Math.ceil(w/factor),ch=Math.ceil(h/factor);
  const y0=top+Math.ceil(h/4)*4*(factor===2?1:2);
  const whom=slot?'ромб № '+slot+' · кадр '+current.frame:'сборка · кадр '+frame;
  el('phaseTitle').textContent='Фазы · '+whom;
  el('note').textContent=cw+' × '+ch+' клеток в фазе · нажмите для увеличения';
  for(const b of document.querySelectorAll('[data-factor]'))b.setAttribute('aria-pressed',Number(b.dataset.factor)===factor);
  data.steps[factor].forEach((id,i)=>{
    const x=id%factor,y=Math.floor(id/factor);
    const title='Фаза '+(i+1)+' · ('+x+', '+y+') · '+whom;
    const c=document.createElement('canvas');
    draw(c,left+i%factor*cw,y0+Math.floor(i/factor)*ch,cw,ch);
    const b=button((i+1)+' · '+x+','+y,title,()=>enlarge(c,title,'-f'+factor+'-'+x+'-'+y));
    b.prepend(c);box.append(b);
  });
  link();
}
function choose(id){
  if(!sheet)return;
  const items=data.frames[frame];
  current=items.find(a=>a.slot===id)||items[0];
  slot=current.slot;
  el('full').setAttribute('aria-pressed',!slot);
  for(const b of el('pieces').querySelectorAll('button'))b.setAttribute('aria-pressed',Number(b.value)===slot);
  el('subject').textContent=slot?'Кадр '+current.frame+' · ромб № '+slot:
    frame<2?'Пять · кадр '+frame:'Пять · кадры '+Math.max(1,frame-4)+'–'+frame;
  const {left,top,w,h,one,zero}=current;
  draw(el('art'),left,top,w,h);
  el('art').classList.toggle('single',!!slot);
  el('art').hidden=false;el('poster').hidden=true;el('blank').hidden=frame!==0;
  el('stats').textContent=w+' × '+h+' · единиц '+fmt(one)+' · нулей '+fmt(zero);
  phases();
}
function pieces(){
  const box=el('pieces'),items=data.frames[frame].slice(1).sort((a,b)=>b.frame-a.frame||a.slot-b.slot);
  box.replaceChildren();
  for(let i=0;i<items.length;i+=4){
    const row=document.createElement('div'),label=document.createElement('strong');
    row.className='row';label.textContent=items[i].frame;
    label.title='Кадр '+items[i].frame;row.append(label);
    for(const a of items.slice(i,i+4)){
      const b=button('№ '+a.slot,'Кадр '+a.frame+', ромб № '+a.slot,()=>{pause();choose(a.slot);});
      const c=document.createElement('canvas');
      draw(c,a.left,a.top,a.w,a.h);
      b.value=a.slot;b.prepend(c);row.append(b);
    }
    box.append(row);
  }
}
function pause(){
  clearTimeout(timer);timer=null;el('play').textContent='Пуск';
}
function playNext(){
  if(frame===32){pause();return;}
  timer=setTimeout(()=>go(frame+1,true),600);
}
async function go(t,playing=false){
  if(!playing)pause();
  const rev=++revision;
  const image=new Image();
  image.src='frames/'+t+'.png';
  try{await image.decode();}
  catch{
    if(rev===revision){pause();el('stats').textContent='Не загрузился кадр '+t+'. Выберите его повторно.';}
    return;
  }
  if(rev!==revision)return;
  frame=t;sheet=image;
  el('number').textContent='Кадр '+t;el('seek').value=t;
  el('prev').disabled=t===0;el('next').disabled=t===32;
  thumbnails.forEach((b,i)=>b.setAttribute('aria-pressed',i===t));
  const rail=el('rail'),item=thumbnails[t];
  const bounds=item.getBoundingClientRect(),edge=rail.getBoundingClientRect();
  if(bounds.left<edge.left||bounds.right>edge.right)
    rail.scrollLeft+=bounds.left-edge.left+(bounds.width-edge.width)/2;
  const encoded=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify({...scene,frame:t}))));
  el('open').href='../../../mayatnik/romb-2.html?v=615#romb='+encoded.replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  pieces();choose(slot);
  if(playing&&timer!==null)playNext();
}
async function json(path){
  const r=await fetch(path);if(!r.ok)throw Error(path);
  return r.json();
}
async function start(){
  [data,scene]=await Promise.all([json('index.json'),json('scene.json')]);
  for(let i=0;i<=32;i++){
    const b=button(String(i),'Кадр '+i,()=>go(i));
    const s=document.createElement('span');
    s.style.backgroundPosition=(i%11*10)+'% '+(Math.floor(i/11)*50)+'%';
    b.prepend(s);thumbnails.push(b);el('rail').append(b);
  }
  el('seek').oninput=e=>go(Number(e.target.value));
  el('prev').onclick=()=>go(Math.max(0,frame-1));
  el('next').onclick=()=>go(Math.min(32,frame+1));
  el('play').onclick=()=>{
    if(timer!==null){pause();return;}
    el('play').textContent='Пауза';
    timer=setTimeout(()=>go(frame===32?0:frame+1,true),0);
  };
  for(const b of document.querySelectorAll('[data-go]'))b.onclick=()=>go(Number(b.dataset.go));
  for(const b of document.querySelectorAll('[data-factor]'))b.onclick=()=>{factor=Number(b.dataset.factor);phases();};
  el('full').onclick=()=>{pause();choose(0);};
  const inspect=()=>{if(current)enlarge(el('art'),el('subject').textContent);};
  el('large').onclick=el('art').onclick=inspect;
  el('art').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();inspect();}};
  el('png').onclick=()=>{pause();if(current) save(el('art'),pngName());};
  el('zoomPng').onclick=()=>save(el('zoomArt'),fileName);
  el('close').onclick=()=>el('zoom').close();
  el('zoom').onclick=e=>{if(e.target===el('zoom'))el('zoom').close();};
  await go(frame);
}
start().catch(()=>{el('stats').textContent='Данные не загрузились. Обновите страницу.';});
