(()=>{
 'use strict';
 const $=id=>document.getElementById(id),url=new URL(location.href);
 const canvas=$('carpet'),cursor=$('cursor'),run=$('run');
 const fmt=n=>n.toLocaleString('ru-RU');
 const max=Carpet.maxLevel,level=url.searchParams.get('n');
 let n=/^\d+$/.test(level)&&+level<=max?+level:5;
 let rows,point,timer,highlight=false,grid=false;
 const steps=Array.from({length:max+1},(_,i)=>{
  const b=document.createElement('button');b.textContent=i;b.title='Шаг '+i+' · '+3**i+' × '+3**i;
  b.onclick=()=>{select(i);pause()};
  $('steps').append(b);return b;
 });
 function draw(c,lines,fresh){
  const size=lines.length,ctx=c.getContext('2d');
  c.width=c.height=size;
  const image=ctx.createImageData(size,size),pixels=image.data;
  let i=0;
  for(let y=0;y<size;y++)for(let x=0;x<size;x++){
   const one=lines[y][x]==='1',mark=fresh&&x%3===1&&y%3===1&&lines[y-1][x-1]==='1';
   pixels[i++]=one?0:mark?255:147;
   pixels[i++]=one?135:mark?204:167;
   pixels[i++]=one?104:mark?112:178;
   pixels[i++]=255;
  }
  ctx.putImageData(image,0,0);
 }
 function select(i){
  n=i;point=null;cursor.hidden=true;
  $('value').textContent=$('reason').textContent='';
  rows=Carpet.build(n);
  const w=rows.length,p=Math.max(1,n);
  draw(canvas,rows,highlight);
  draw($('before'),Carpet.build(p-1),false);draw($('after'),n?rows:Carpet.build(p),false);
  $('from').textContent='Шаг '+(p-1);
  $('to').textContent='Шаг '+p;
  $('size').textContent='Шаг '+n+' · '+w+' × '+w;
  $('ones').textContent=fmt(8**n);$('zeros').textContent=fmt(9**n-8**n);$('total').textContent=fmt(w*w);
  $('bounds').textContent='Оси от 0 до '+(w-1)+'. Центр ('+(w-1)/2+', '+(w-1)/2+').';
  $('explain').textContent=n?'Восемь копий предыдущего ковра окружают нулевой блок '+w/3+' × '+w/3+'. На этом шаге заменяем центры единичных блоков нулями. Число замен — '+fmt(8**(n-1))+'.':'Сейчас есть только одна зелёная клетка. На следующем шаге из неё получится восемь единиц вокруг одного нуля.';
  $('grid').disabled=$('fresh').disabled=n===0;
  $('guide').hidden=!grid||!n;$('newKey').hidden=!highlight||!n;
  steps.forEach((b,k)=>b.setAttribute('aria-pressed',String(k===n)));
  $('spiral').hidden=!n;
  $('spiral').href='../spiral-1.html?v=333&grid=0&digits=0&overview=1#spiral/serp-carpet/'+n+'/'+w*w+'/both/0';
  url.searchParams.set('n',n);history.replaceState(null,'',url);
 }
 function pause(){
  clearInterval(timer);timer=null;
  run.textContent=n===max?'▶ С начала':'▶ Пуск';
 }
 run.onclick=()=>{
  if(timer){pause();return}
  if(n===max)select(0);
  run.textContent='Ⅱ Пауза';
  timer=setInterval(()=>{select(n+1);if(n===max)pause()},1100);
 };
 $('grid').onclick=()=>{
  grid=!grid;$('guide').hidden=!grid;$('grid').setAttribute('aria-pressed',String(grid));
 };
 $('fresh').onclick=()=>{
  highlight=!highlight;$('fresh').setAttribute('aria-pressed',String(highlight));
  $('newKey').hidden=!highlight;draw(canvas,rows,highlight);
 };
 function inspect(x,y){
  pause();
  const w=rows.length,clamp=v=>Math.max(0,Math.min(w-1,v));
  x=clamp(x);y=clamp(y);point=[x,y];
  cursor.style.left=100*(x+.5)/w+'%';cursor.style.top=100*(y+.5)/w+'%';
  cursor.style.width=cursor.style.height=100/w+'%';cursor.hidden=false;
  const first=Carpet.zeroAt(n,x,y),digits=v=>v.toString(3).padStart(n,'0');
  $('value').textContent='('+x+', '+y+') · бит №'+(y*w+x)+' = '+rows[y][x];
  $('reason').textContent='В троичной системе ('+digits(x)+', '+digits(y)+'). '+(first?
   'На шаге '+first+' клетка попала в центр блока и стала нулём.':
   'Клетка ни разу не попала в центр блока и осталась единицей.');
 }
 canvas.onclick=e=>{
  const box=canvas.getBoundingClientRect(),w=rows.length;
  inspect(Math.floor((e.clientX-box.left)*w/box.width),Math.floor((e.clientY-box.top)*w/box.height));
 };
 canvas.onkeydown=e=>{
  const dir={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key];
  if(!dir)return;
  e.preventDefault();const [x,y]=point||[0,0];inspect(x+dir[0],y+dir[1]);
 };
 select(n);pause();
})();
