(()=>{
'use strict';
const {sizes,build,cellAt,layout,levels,region,catalog,colors,tone}=SerpStudy;
const $=id=>document.getElementById(id),all=s=>[...document.querySelectorAll(s)];
const titles={A:'A',B:'B',AB:'A+B',XOR:'XOR'},modes=Object.keys(titles);
const clamp=(x,a,b)=>Math.min(b,Math.max(a,x)),fmt=x=>x.toLocaleString('ru-RU'),dims=w=>w+' × '+w;
const params=new URLSearchParams(location.search);
const number=(k,f)=>params.has(k)&&Number.isSafeInteger(+params.get(k))?+params.get(k):f;
let n=sizes.includes(number('n'))?number('n'):32,kind=params.get('src')==='serp90'?'serp90':'serp';
let mode=modes.includes(params.get('field'))?params.get('field'):'XOR',step=number('t',0),width=number('w',17),level=number('p',2);
let selected=number('cell',-1),digits=params.get('digits')==='1',data,grid,split,crop,book,entries;
let playing,sequence,page=0,only=false,results=[],linkTimeout;
const perPage=16;
function button(parent,label,fn){
 const b=document.createElement('button');b.type='button';b.textContent=label;b.onclick=fn;$(parent).append(b);return b;
}
function mark(b,on){b.setAttribute('aria-pressed',String(on))}
function url(){
 const a=new URL(location.href);
 a.hash='';a.search=new URLSearchParams({src:kind,n,field:mode,t:step,w:width,p:level,digits:Number(digits)});
 if(selected>=0)a.searchParams.set('cell',selected);
 return a;
}
function point(c,evt){
 const r=c.getBoundingClientRect();
 return [(evt.clientX-r.left)/r.width*c.width,(evt.clientY-r.top)/r.height*c.height];
}
function paint(c,side,value,opts={}){
 const u=Math.max(2,Math.floor((opts.res||720)/side)),size=u*side;
 if(c.width!==size)c.width=c.height=size;
 const ctx=c.getContext('2d');
 ctx.fillStyle='#0b1721';ctx.fillRect(0,0,size,size);
 const gap=opts.lines&&u>=12?1:0;
 ctx.textAlign='center';ctx.textBaseline='middle';
 ctx.font='bold '+Math.floor(u*.49)+'px monospace';
 const frames=[];
 for(let k=0;k<side*side;k++){
  const v=value(k);
  if(!v)continue;
  const x=k%side*u,y=Math.floor(k/side)*u;
  const col=tone(opts.field||mode,v);
  ctx.fillStyle=col;ctx.fillRect(x+gap,y+gap,u-gap*2,u-gap*2);
  if(opts.lines&&digits&&u>=16&&!/^·+$/.test(v)){
   ctx.fillStyle=(col==='#526977'||col==='#1d1d1d')?'#fff':'#07131d';
   ctx.fillText(v,x+u/2,y+u*.52,u*.86);
  }
  if(opts.highlight) {
   const hue=opts.highlight(k);
   if(hue)frames.push([x,y,hue]);
  }
 }
 function outline(x,y,w,hue,line){
  ctx.strokeStyle=hue;ctx.lineWidth=line;ctx.strokeRect(x+line/2,y+line/2,w-line,w-line);
 }
 if(opts.box)outline(crop.start*u,crop.start*u,width*u,'#ffdb75',Math.min(u*.27,5));
 for(const [x,y,hue] of frames)outline(x,y,u,hue,Math.min(u*.35,Math.max(3,u*.06)));
}
function source(){
 const c=$('source'),w=data.rows.at(-1).length,u=Math.floor(960/w/2)*2;
 c.width=c.height=u*w;
 const ctx=c.getContext('2d'),focus=grid[selected];ctx.fillStyle='#0b1721';ctx.fillRect(0,0,c.width,c.height);
 ctx.font='bold '+Math.floor(u*.52)+'px monospace';ctx.textAlign='center';ctx.textBaseline='middle';
 const boxes=[];
 data.source.forEach(({x,y,value},i)=>{
  const left=(x+(w-data.rows[y].length)/2)*u,top=(y+(w-n)/2)*u;
  const gap=u>=20?1:0;
  ctx.fillStyle=value==='1'?'#7ae7be':'#384e60';ctx.fillRect(left+gap,top+gap,u-2*gap,u-2*gap);
  if(digits&&u>=15){ctx.fillStyle=value==='1'?'#07131d':'white';ctx.fillText(value,left+u/2,top+u/2)}
  if(focus&&(focus.a===i||focus.b===i)){
   ctx.strokeStyle=focus.a===focus.b?'#ffdb75':focus.a===i?colors.A:colors.B;
   ctx.lineWidth=Math.max(2,u*.18);ctx.strokeRect(left,top,u,u);
  }
  boxes.push([left,top]);
 });
 c.onclick=e=>{
  const [x,y]=point(c,e),i=boxes.findIndex(([a,b])=>x>=a&&x<a+u&&y>=b&&y<b+u);
  if(i<0)return;
  const k=data.path[(i+(mode==='B'?step:data.bits.length-step))%data.bits.length];
  pick(mode==='B'?data.mirror(k):k);
 };
}
function phases(target=$('phases'),clean=false){
 const {nx,ny,xs,ys,points}=split,s=data.side;
 const gap=12,u=Math.floor((920-(ny-1)*gap)/s),side=s*u+(ny-1)*gap;
 target.width=target.height=side;
 const ctx=target.getContext('2d');
 ctx.fillStyle='#0b1721';ctx.fillRect(0,0,side,side);
 const ox=(ny-nx)*gap/2,coords=[];
 ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.floor(u*.5)+'px monospace';
 const orderX=[],orderY=[];
 xs.forEach(({r},i)=>orderX[r]=i);ys.forEach(({r},i)=>orderY[r]=i);
 for(const [k,p] of points.entries()){
  const x=ox+p.x*u+gap*orderX[p.rx],y=p.y*u+gap*orderY[p.ry],v=grid[k][mode],color=tone(mode,v);
  coords.push([x,y]);ctx.fillStyle=color;
  const pad=!clean&&u>=15?1:0;
  ctx.fillRect(x+pad,y+pad,u-2*pad,u-2*pad);
  if(!clean&&digits&&u>=16&&!/^·+$/.test(v)){
   ctx.fillStyle=(color==='#526977'||color==='#1d1d1d')?'#fff':'#09151d';ctx.fillText(v,x+u/2,y+u/2,u*.86);
  }
 }
 if(clean)return;
 if(selected>=0){
  const [x,y]=coords[selected];ctx.lineWidth=Math.min(6,u*.28);ctx.strokeStyle='#ffdb75';ctx.strokeRect(x+1,y+1,u-2,u-2);
 }
 target.onclick=e=>{
  const [x,y]=point(target,e),k=coords.findIndex(([a,b])=>x>=a&&x<a+u&&y>=b&&y<b+u);
  if(k>=0)pick(k);
 };
 $('phase-title').textContent=titles[mode]+' · '+(level?'Фаз '+2**level:'Целая спираль');
 $('phase-grid').textContent=nx+' × '+ny;
 $('step-text').textContent=level?'Шаг '+level+'. Разделили '+(level%2?'строки':'столбцы')+'. Теперь внутри фазы берём каждую '+nx+'-ю клетку по горизонтали и каждую '+ny+'-ю по вертикали.':'До разбиения все клетки находятся на исходных местах.';
 const k=selected<0?(s*s-1)/2:selected,p=points[k];
 $('location').textContent=(selected<0?'Центр':'Клетка')+' ('+grid[k].x+', '+grid[k].y+') → остатки ('+p.rx+', '+p.ry+') → внутри фазы ('+p.col+', '+p.row+').';
 $('back').disabled=$('join').disabled=level===0;$('advance').disabled=level===levels(s);
 for(const b of all('[data-level]'))mark(b,+b.dataset.level===level);
}
function pick(k){stop();selected=selected===k?-1:k;draw()}
function draw(){
 const {side,bits}=data;
 grid=data.coords.map((_,k)=>cellAt(data,k,step));
 source();
 const hi=k=>k===selected?'#ffdb75':null;
 paint($('whole'),side,k=>grid[k][mode],{lines:true,box:true,highlight:hi});
 paint($('middle'),width,i=>grid[crop.keys[i]][mode],{lines:true,highlight:i=>hi(crop.keys[i])});
 for(const id of modes){
  paint($('mini-'+id),width,i=>grid[crop.keys[i]][id],{field:id,res:300});
 }
 for(const b of all('[data-mode]'))mark(b,b.dataset.mode===mode);
 mark($('digits'),digits);
 $('middle-name').textContent='Середина '+titles[mode];$('middle-name').style.color=colors[mode];
 $('full-name').textContent='Поле '+titles[mode];$('middle-size').textContent=dims(width);
 $('frame').value=$('cursor').value=step;
 $('save-phase').disabled=step!==0;$('save-json').hidden=step!==0;
 $('note').textContent=step?'Сохранение фаз доступно на кадре 0.':'';
 $('save').title=step?'Выгрузить тот же участок на кадре 0':'Сохранить выбранный центр';
 document.querySelector('.zero').style.setProperty('--swatch',tone(mode,'0'));
 document.querySelector('.one').style.setProperty('--swatch',colors[mode]);
 $('meaning').textContent={A:'A идёт вверх и вправо.',B:'B идёт влево и вниз.',AB:'00 серый, 01 розовый, 10 голубой, 11 жёлтый. Один вход светло-серый.',XOR:'Совпадение даёт 0, различие даёт 1. Нужны оба входа.'}[mode];
 const c=grid[selected],addr=i=>i<0?'·':bits[i]+' (строка '+data.source[i].y+', столбец '+data.source[i].x+')';
 $('clear').hidden=!c;
 $('info').textContent=c?'('+c.x+', '+c.y+')　 A '+addr(c.a)+'　 B '+addr(c.b)+'　 XOR '+c.XOR:'Выберите клетку, чтобы проследить её до исходной строки и фазы.';
 $('open').href='../?v=270&overview=1&digits='+Number(digits)+'&square=0&empty=0&grid=1'+([2,4,6].includes(level)?'&levels='+2**level:'')+'#spiral/'+kind+'/'+n+'/'+bits.length+'/both/'+step;
 phases();
 const id=book.byStep[step],frames=book.entries[id].frames;
 $('matches').textContent='Текущий центр XOR · '+frames.length+' раз. Кадры '+frames.slice(0,12).join(', ')+(frames.length>12?'…':'');
 for(const b of all('#patterns button'))mark(b,+b.dataset.id===id);
 if(!playing&&!sequence)history.replaceState(null,'',url().search+location.hash);
}
function renderPage(){
 $('patterns').replaceChildren();
 const limit=Math.ceil(entries.length/perPage);
 page=clamp(page,0,Math.max(0,limit-1));$('older').disabled=!page;$('newer').disabled=page+1>=limit;
 $('page-info').textContent=limit?'Страница '+(page+1)+' из '+limit:'Повторов нет';
 for(const id of entries.slice(page*perPage,(page+1)*perPage)){
  const {text,frames}=book.entries[id];
  const b=button('patterns','',()=>{
   stop();mode='XOR';step=frames[(frames.indexOf(step)+1)%frames.length];draw();$('middle').scrollIntoView({block:'center'});
  });
  const c=document.createElement('canvas');b.className='pattern';b.dataset.id=id;
  paint(c,width,i=>text[i],{res:220,field:'XOR'});
  b.append(c,document.createTextNode('№ '+frames[0]+' ×'+frames.length));b.title='Кадры '+frames.join(', ');
  mark(b,book.byStep[step]===id);
 }
}
function filter(){
 entries=book.entries.map((_,i)=>i).filter(i=>!only||book.entries[i].frames.length>1);
 mark($('repeats'),only);page=0;renderPage();
}
function zoom(w,reset=false){
 stop();width=clamp(w|1,1,data.side);
 crop=region(data.side,width);book=catalog(data,width);
 $('width').value=width;$('width-label').textContent=width;
 $('less').disabled=width===1;$('more').disabled=width===data.side;
 for(const b of all('#widths button'))mark(b,+b.textContent===width);
 const repeats=book.entries.filter(e=>e.frames.length>1).length;
 $('counts').textContent='В центре '+dims(width)+' за '+fmt(data.bits.length)+' кадров получено '+fmt(book.entries.length)+' разных узоров. Повторяются '+fmt(repeats)+'. Выберите узор, чтобы открыть его кадр. Повторный выбор ведёт к следующему совпадению.';
 if(reset||!repeats)only=false;
 filter();draw();
}
function choose(s,k,frame=0,w,phase=2){
 stop();n=s;kind=k;data=build(s,k);
 const {bits,side,ones}=data;
 step=clamp(frame,0,bits.length-1);level=clamp(phase,0,levels(side));split=layout(side,level);
 if(selected>=side**2||selected<0)selected=-1;
 $('frame').max=$('cursor').max=bits.length-1;
 $('max').textContent='/ '+(bits.length-1);$('width').max=side;
 $('seq').textContent=data.rows.slice(0,4).join(' · ')+(s>4?' · …':'');
 $('source-size').textContent=s+' стр.';$('full-size').textContent=dims(side);
 $('numbers').textContent='Битов '+fmt(bits.length)+'　/　Единиц '+fmt(ones)+'　/　Нулей '+fmt(bits.length-ones)+'　/　Пустых клеток в A '+fmt(side*side-bits.length);
 for(const b of all('[data-n]'))mark(b,+b.dataset.n===n);
 for(const b of all('[data-kind]'))mark(b,b.dataset.kind===kind);
 $('widths').replaceChildren();$('levels').replaceChildren();
 for(const size of new Set([3,5,7,9,11,17,25,side]))if(size<=side)button('widths',size,()=>zoom(size));
 for(let i=0;i<=levels(side);i++)button('levels',2**i,()=>{stop();changeLevel(i)}).dataset.level=i;
 zoom(w??Math.min(side,n<16?7:n<32?9:n<64?17:25),true);
}
function changeLevel(l){level=l;split=layout(data.side,l);draw()}
function stop(){clearInterval(playing);clearInterval(sequence);playing=sequence=null;$('play').textContent='Пуск';$('run').textContent='Разобрать'}
function move(t){step=(t+data.bits.length)%data.bits.length;draw()}
function sequenceStart(dir){
 if(sequence){stop();draw();return}
 stop();
 const max=levels(data.side);
 if(dir>0&&level===max)changeLevel(0);
 $('run').textContent='Стоп';
 sequence=setInterval(()=>{
  const l=clamp(level+dir,0,max);
  if(!l||l===max)stop();
  changeLevel(l);
 },1150);
}
function save(data,name){
 const a=document.createElement('a');a.download=name;a.href=URL.createObjectURL(data);a.click();
 setTimeout(()=>URL.revokeObjectURL(a.href),15000);
}
function name(){return kind+'-'+n+'-t'+step+'-'+mode}
const json=value=>new Blob([JSON.stringify(value)],{type:'application/json'});
$('save').onclick=()=>{
 const c=document.createElement('canvas');
 paint(c,width,i=>data.coords[crop.keys[i]][mode],{res:1800});
 c.toBlob(blob=>save(blob,kind+'-'+n+'-t0-'+mode+'-'+width+'.png'));
};
$('save-phase').onclick=()=>{
 const c=document.createElement('canvas');phases(c,true);
 c.toBlob(blob=>save(blob,name()+'-phases-'+2**level+'.png'));
};
$('save-json').onclick=e=>{
 e.preventDefault();if(step)return;save(json({kind,n,step,side:data.side,field:mode,source:data.rows,nx:split.nx,ny:split.ny,points:split.points,cells:grid}),name()+'-phases.json');
};
$('link').onclick=async()=>{
 const link=url().href;
 try{await navigator.clipboard.writeText(link);$('link').textContent='Готово';clearTimeout(linkTimeout);linkTimeout=setTimeout(()=>$('link').textContent='Ссылка',1600)}
 catch{window.prompt('Ссылка на выбранный кадр',link)}
};
$('back').onclick=()=>{stop();changeLevel(level-1)};
$('advance').onclick=()=>{stop();changeLevel(level+1)};
$('run').onclick=()=>sequenceStart(1);
$('join').onclick=()=>sequenceStart(-1);
$('digits').onclick=()=>{digits=!digits;draw()};
$('clear').onclick=()=>pick(-1);
$('repeats').onclick=()=>{only=!only;filter()};
$('older').onclick=()=>{page--;renderPage()};
$('newer').onclick=()=>{page++;renderPage()};
$('less').onclick=()=>zoom(width-2);
$('more').onclick=()=>zoom(width+2);
$('width').oninput=()=>{$('width-label').textContent=$('width').value};
$('width').onchange=()=>zoom(+$('width').value);
$('zero').onclick=()=>{stop();move(0)};
$('prev').onclick=()=>{stop();move(step-1)};
$('next').onclick=()=>{stop();move(step+1)};
$('frame').onchange=()=>{stop();move(clamp(Math.trunc(+$('frame').value),0,data.bits.length-1))};
$('cursor').oninput=()=>{stop();move(+$('cursor').value)};
$('play').onclick=()=>{
 if(playing){stop();draw();return}
 stop();$('play').textContent='Пауза';playing=setInterval(()=>move(step+1),300);
};
document.addEventListener('visibilitychange',()=>{if(document.hidden){stop();draw()}});
for(const id of ['whole','middle']){
 const c=$(id);
 c.onclick=e=>{
  const [x,y]=point(c,e),s=id==='whole'?data.side:width;
  const k=Math.min(s-1,Math.floor(y*s/c.height))*s+Math.min(s-1,Math.floor(x*s/c.width));
  pick(id==='whole'?k:crop.keys[k]);
 };
}
for(const id of modes){
 const b=button('small',titles[id],null);b.dataset.mode=id;
 const c=document.createElement('canvas');c.id='mini-'+id;b.prepend(c);
}
for(const b of all('[data-mode]'))b.onclick=()=>{mode=b.dataset.mode;draw()};
for(const b of all('[data-kind]'))b.onclick=()=>{selected=-1;choose(n,b.dataset.kind,step,width,level)};
for(const i of sizes)button('sizes',i,()=>{selected=-1;choose(i,kind)}).dataset.n=i;
for(const b of all('#pairs button'))b.onclick=()=>{
 selected=-1;mode='XOR';choose(64,'serp90',+b.textContent,9);only=true;filter();
 $('middle').scrollIntoView({block:'center'});
};
function examples(){
 const d=build(64,'serp90'),keys=region(d.side,11).keys;
 for(const [a,b] of [[528,3568],[1880,2216]]){
  const row=document.createElement('div');row.className='compare-row';
  const fields=[a,b].map(t=>keys.map(k=>cellAt(d,k,t).XOR));
  for(const [i,title] of ['№ '+a,'№ '+b,'Отличия'].entries()){
   const f=document.createElement('figure'),c=document.createElement('canvas'),cap=document.createElement('figcaption');
   cap.textContent=title;
   paint(c,11,k=>i===2?fields[0][k]===fields[1][k]?'·':'11':fields[i][k],{res:352,field:i===2?'AB':'XOR'});
   const ctx=c.getContext('2d');ctx.strokeStyle='#91dfff';ctx.lineWidth=3;ctx.strokeRect(32,32,288,288);
   c.style.cursor='default';f.append(c,cap);row.append(f);
  }
  $('comparison').append(row);
 }
}
examples();
function table(){
 for(const src of ['serp','serp90']){
  const column=document.createElement('div'),h=document.createElement('h3');
  h.textContent=src==='serp'?'Сжатый':'Правило 90';column.append(h);
  for(const r of results.filter(item=>item.kind===src)){
   const b=document.createElement('button'),img=new Image(),text=document.createElement('span'),strong=document.createElement('strong');
   b.className='preview';img.src='centers/'+src+'-'+r.n+'-XOR.png';img.loading='lazy';img.alt='';img.width=74;img.height=74;
   strong.textContent=r.n+' стр. · '+fmt(r.length)+' бит';
   text.append(strong,r.first?'Все кадры различимы при '+dims(r.first):'Даже целые поля повторяются');
   b.append(img,text);column.append(b);
   b.onclick=()=>{selected=-1;mode='XOR';choose(r.n,src,0,r.width);$('kinds').scrollIntoView()};
  }
  $('collection-grid').append(column);
 }
}
choose(n,kind,step,width,level);
results=JSON.parse($('summary').textContent);table();
})();
