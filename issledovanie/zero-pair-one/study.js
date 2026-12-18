'use strict';
const by=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('ru-RU');
const base='../../mayatnik/romb-2.html#romb=';
const paint=document.body.dataset.page==='paint';
const params=new URLSearchParams(location.search);
async function load(name){
  const r=await fetch(name);
  if(!r.ok) throw Error(name);
  return r.json();
}
function link(id,scene) {
  const encoded=btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(scene))))
    .replaceAll('+','-').replaceAll('/','_').replace(/=+$/,'');
  by(id).href=base+encoded;
  by(id).hidden=false;
}
function view(name,label){
  by('field').src=by('large').href='frames/'+name+'.png';
  by('field').alt=label;
}
function paintStudy(scene,records){
  const buttons=[...by('paints').querySelectorAll('button')];
  function show(btn){
    const id=btn.dataset.id;
    const record=records.find(r=>r.id===id);
    for(const b of buttons)b.setAttribute('aria-pressed',String(btn===b));
    for(const row of by('paint-table').rows)row.classList.toggle('chosen',row.dataset.row===id);
    view(id,btn.textContent+' · кадр 160');
    by('measure').textContent='1 · '+fmt(record.one)+'     /     0 · '+fmt(record.zero)+'     /     ∅ · '+fmt(record.empty);
    link('launch',{...scene,settings:{...scene.settings,zeroPairEmpty:['both160','erase160'].includes(id),
      zeroVoidEmpty:['both160','void160'].includes(id)}});
    history.replaceState(null,'',(id==='both160'?'paint.html':'?rule='+id)+location.hash);
  }
  for(const b of buttons)b.onclick=()=>show(b);
  show(buttons.find(b=>b.dataset.id===params.get('rule'))||buttons[0]);
}
function graph(series){
  const svg=by('chart'),last=series.length-1,top=200000;
  const x=t=>78+t*889/last,y=v=>173-152*v/top;
  function add(type,attrs,label){
    const node=document.createElementNS(svg.namespaceURI,type);
    for(const [k,v] of Object.entries(attrs))node.setAttribute(k,v);
    if(label!=null)node.textContent=label;
    svg.append(node);return node;
  }
  for(const v of [0,100000,200000]){
    add('path',{d:'M78 '+y(v)+'H967',stroke:'#31505d'});
    add('text',{x:67,y:y(v)+5,'text-anchor':'end'},v?v/1000+' тыс.':'0');
  }
  for(const t of [0,358,513,1025,1537,2049]){
    add('path',{d:'M'+x(t)+' 21V173',stroke:'#27404b','stroke-dasharray':'3 4'});
    add('text',{x:x(t),y:199,'text-anchor':'middle'},fmt(t));
  }
  add('polyline',{points:series.map((v,t)=>x(t).toFixed(2)+','+y(v).toFixed(2)).join(' '),
    fill:'none',stroke:'#65e5cf','stroke-width':2});
  const mark=add('circle',{r:5,fill:'#ffcb74',stroke:'#09181f','stroke-width':2});
  return t=>{mark.setAttribute('cx',x(t));mark.setAttribute('cy',y(series[t]));};
}
function study(scene,data){
  const {shots,series}=data, picker=by('frames'),mark=graph(series);
  const controls=[...by('modes').querySelectorAll('button')];
  let mode=controls.find(b=>b.dataset.mode===params.get('view'))?.dataset.mode||'a';
  picker.replaceChildren(...shots.map(r=>new Option('Кадр '+fmt(r.t),String(r.t))));
  const start=shots.find(r=>String(r.t)===params.get('t'))?.t??scene.frame;
  picker.value=String(start);
  function show(){
    const index=picker.selectedIndex,r=shots[index],t=r.t;
    const control={...scene,frame:t,settings:{...scene.settings,zeroPairOne:false}};
    for(const b of controls)b.setAttribute('aria-pressed',String(b.dataset.mode===mode));
    view(mode+t,controls.find(b=>b.dataset.mode===mode).textContent+' · кадр '+t);
    by('prev').disabled=index===0;by('next').disabled=index===shots.length-1;
    by('legend').innerHTML=mode==='d'?
      '<i class="amber"></i>1 ↔ 0 &nbsp; <i class="mint"></i>1 ↔ ∅ &nbsp; <i class="lilac"></i>0 ↔ ∅':
      '<i></i>1 &nbsp; <i class="blue"></i>0 &nbsp; <i class="dark"></i>∅';
    by('measure').textContent='Кадр '+fmt(t)+'   /   Отличий '+fmt(r.diff)+'   /   Встреч 0 на 0 за проход '+fmt(r.hits);
    by('balance').replaceChildren();
    for(const values of [['Включено',r.ones,r.zeros,r.empty],['Выключено',r.refOnes,r.refZeros,r.refEmpty]]){
      const row=by('balance').insertRow();
      for(const v of values){
        const el=document.createElement(typeof v==='string'?'th':'td');
        el.textContent=typeof v==='number'?fmt(v):v;row.append(el);
      }
    }
    mark(t);
    link('launch',mode==='b'?control:{...scene,frame:t});
    by('launch').textContent=mode==='d'?'С правилом ↗':'В Маятник ↗';
    history.replaceState(null,'',(t===scene.frame&&mode==='a'?location.pathname:'?t='+t+'&view='+mode)+location.hash);
  }
  link('control',{...scene,settings:{...scene.settings,zeroPairOne:false}});
  for(const b of controls)b.onclick=()=>{mode=b.dataset.mode;show();};
  by('prev').onclick=()=>{picker.selectedIndex--;show();};
  by('next').onclick=()=>{picker.selectedIndex++;show();};
  picker.onchange=show;
  for(const btn of document.querySelectorAll('[data-t]'))btn.onclick=()=>{picker.value=btn.dataset.t;show();};
  show();
}
Promise.all([load(paint?'scene160.json':'scene.json'),load(paint?'paint.json':'data.json')])
  .then(([scene,data])=>{link('original',scene);(paint?paintStudy:study)(scene,data);})
  .catch(()=>{by('measure').textContent='Не удалось открыть данные. Обновите страницу или скачайте файлы ниже.';});
