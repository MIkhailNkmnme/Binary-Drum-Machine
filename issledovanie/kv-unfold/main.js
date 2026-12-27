(()=>{
 'use strict';
 const id=s=>document.getElementById(s),names=['Оригинал','Верх','Низ','Лево','Право','▼ Вверх'];
 const full=a=>a[3]===15,hits=a=>a.filter(full).length;
 const percent=(n,d)=>d?(100*n/d).toFixed(1).replace('.',',')+' %':'—';
 const step=id('step'),cache=new Map(),modes=[];
 let mode=1,set,bytes,series,timer=0;
 for(let i=1;i<names.length;i++){
  const b=document.createElement('button'),span=document.createElement('span');
  b.className='gz-hx';span.textContent=names[i];b.append(span);id('modes').append(b);
  b.onclick=()=>{mode=i;render()};modes.push(b);
 }
 function display(canvas,output,f,m){
  const W=set.N?255:190,H=set.N?127:64,anchor=set.N?127:95;
  const count=W*H,offset=(6*f+m)*Math.ceil(count/4);
  const list=set.frames[f][m];
  output.textContent=hits(list)+' из '+list.length+' · '+percent(hits(list),list.length);
  const scale=6,pad=3;
  canvas.width=(W+2*pad)*scale;canvas.height=(H+2*pad)*scale;
  const c=canvas.getContext('2d');
  c.scale(scale,scale);c.translate(pad,pad);
  for(let i=0;i<count;i++){
   const bit=(bytes[offset+(i>>2)]>>(2*(i%4)))&3;
   if(!bit)continue;
   c.fillStyle=bit===2?'#569ece':'#1c3041';c.fillRect(i%W,Math.floor(i/W),1,1);
  }
  c.translate(anchor+.5,.5);
  if(id('points').checked){
   c.fillStyle='#ffffffac';
   for(const [s,positions] of study.positions[f%4])for(let j=0;j<positions.length;j+=3){
    for(const x of [0,s])for(const y of [0,s])
     c.fillRect((positions[j]+x)/2-.17,(positions[j+1]+y)/2-.17,.34,.34);
   }
  }
  for(const [x,y,h,bits] of list){
   if(bits!==15&&id('only').checked)continue;
   const r=h-1,ps=[[x-r,y],[x,y+r],[x+r,y],[x,y-r]];
   c.lineWidth=bits===15?.56:.3;c.strokeStyle=bits===15?'#68ffc0':'#ffb579';
   c.beginPath();for(const p of ps)c.lineTo(...p);c.closePath();c.stroke();
   ps.forEach(([u,v],j)=>{c.fillStyle=bits>>j&1?'#fff':'#fe645f';c.fillRect(u-.55,v-.55,1.1,1.1)});
  }
 }
 function draw(){
  if(!bytes)return;
  const f=+step.value-1;
  id('frame').textContent='Кадр '+(f+1)+' / 64';
  id('name').textContent=names[mode];
  display(id('a'),id('left'),f,0);display(id('b'),id('right'),f,mode);
  Array.from(id('plot').children).forEach((b,i)=>b.classList.toggle('active',i===f));
  id('focus').textContent='Кадр '+(f+1)+' · '+hits(set.frames[f][0])+' → '+series[f]+' полных совпадений. Высота столбца показывает их число после впрямления.';
 }
 function render(){
  if(!bytes)return;
  modes.forEach((b,i)=>{b.setAttribute('aria-pressed',i+1===mode);b.classList.toggle('gz-on',i+1===mode)});
  series=set.frames.map(f=>hits(f[mode]));
  const max=Math.max(...series,1);
  id('plot').replaceChildren(...series.map((n,i)=>{
   const b=document.createElement('button');
   b.title='Кадр '+(i+1)+' · '+n;b.setAttribute('aria-label',b.title);
   b.style.setProperty('--v',n*100/max+'%');b.onclick=()=>go(i+1);return b;
  }));
  const totals=[];
  id('stats').replaceChildren(...names.map((name,i)=>{
   const tr=document.createElement('tr'),holes=set.frames.flatMap(f=>f[i]),n=hits(holes);
   totals.push([n,percent(n,holes.length)]);
   if(mode===i)tr.className='sel';
   for(const value of [name,holes.length,n,totals[i][1],set.frames.filter(f=>f[i].some(full)).length]){
    const td=document.createElement('td');td.textContent=value;tr.append(td);
   }
   return tr;
  }));
  id('summary').textContent=names[mode]+' · Число полных совпадений за серию '+totals[0][0]+' → '+totals[mode][0]+'. Доля среди дыр '+totals[0][1]+' → '+totals[mode][1]+'.';
  draw();
 }
 function stop(){clearInterval(timer);timer=0;id('play').firstChild.textContent='▶ Пуск'}
 function go(k){stop();step.value=(k+63)%64+1;draw()}
 async function load(){
  stop();bytes=null;
  const i=id('source').selectedIndex*2+id('side').selectedIndex;
  const selected=set=study.sets[i];
  if(!cache.has(i)){
   const packed=Uint8Array.from(atob(selected.field),ch=>ch.charCodeAt(0));
   const stream=new Blob([packed]).stream().pipeThrough(new DecompressionStream('gzip'));
   cache.set(i,new Uint8Array(await new Response(stream).arrayBuffer()));
  }
  if(set===selected){bytes=cache.get(i);render()}
 }
 function refresh(){load().catch(()=>id('focus').textContent='Не удалось открыть данные поля. Для просмотра нужен браузер с распаковкой gzip.')}
 for(const key of ['source','side'])id(key).onchange=refresh;
 for(const key of ['only','points'])id(key).onchange=draw;
 step.oninput=()=>go(+step.value);
 id('prev').onclick=()=>go(+step.value-1);id('next').onclick=()=>go(+step.value+1);
 id('peak').onclick=()=>{if(bytes)go(series.indexOf(Math.max(...series))+1)};
 id('play').onclick=()=>{
  if(timer)return stop();
  id('play').firstChild.textContent='Ⅱ Пауза';timer=setInterval(()=>{step.value=+step.value%64+1;draw()},600);
 };
 refresh();
})();
