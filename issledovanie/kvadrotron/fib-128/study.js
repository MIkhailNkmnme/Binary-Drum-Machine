(()=>{
 'use strict';
 const {bits,scene,frameAt,compareShift}=FibTapes;
 const {width:w,height:h,tracks,count}=scene;
 const $=id=>document.getElementById(id);
 const palette=['#405966','#55d5fe','#ff89a9','#ffda76','#c8adff','#91f2cb'];
 const names=['0','A','B','A+B','XOR','Различия'];
 const axis=$('axis'),slider=$('frame'),run=$('run'),buttons=[...document.querySelectorAll('[data-id]')];
 let id=1,diff=new URL(location.href).searchParams.get("shift")==="34",timer,frame=count-1;
 const tapes=Array.from({length:4},(_,q)=>{
  const line=document.createElement('div'),canvas=document.createElement('canvas'),label=document.createElement('span');
  line.className='line';canvas.width=w*8;canvas.height=h*8;
  line.append(label,canvas);$('tapes').append(line);
  canvas.onclick=e=>{
   const r=canvas.getBoundingClientRect();
   const x=Math.floor((e.clientX-r.left)*w/r.width),y=Math.floor((e.clientY-r.top)*h/r.height);
   if(x<h-1-y||x>=w-h+1+y)return;
   pause();seek(frameAt(x,y));
  };
  return {q,label,canvas,ctx:canvas.getContext('2d')};
 });
 function build(){
  for(const b of buttons)b.setAttribute('aria-pressed',String(+b.dataset.id===id));
  axis.disabled=id===1;
  $('diff').setAttribute('aria-pressed',String(diff));
  $('legend').innerHTML=(diff?[0,5]:id===3?[0,1,2,3]:[0,id]).map(i=>
   '<span style="color:'+palette[i]+'">■</span> '+(i===0?(diff?'совпало':id===3?'00':'0'):i===5?'различие':id===3?['','10','01','11'][i]:'1')).join('　')+'　□ пусто';
  for(const t of tapes){
   const track=tracks.findIndex(f=>f.id===id&&f.q===t.q&&(id===1||f.axis===axis.value));
   const title=tracks[track].name;
   t.label.textContent=names[id]+' '+'↑→↓←'[t.q];t.label.style.color=palette[id];
   t.canvas.setAttribute('aria-label',title);
   const [a,b]=scene.read(track).map(v=>diff?compareShift(v,34):v);
   const off=document.createElement('canvas');off.width=t.canvas.width;off.height=t.canvas.height;
   const ctx=off.getContext('2d');
   function paint(x,y,v,c,offset=0,size=8){
    if(v<0)return;
    ctx.fillStyle=palette[v?(diff?5:c):0];
    ctx.fillRect(x+offset,y,size,8);
   }
   for(let p=0;p<a.length;p++){
    const x=p%w*8,y=Math.floor(p/w)*8;
    if(!b)paint(x,y,a[p],id);
    else if(a[p]>=0&&b[p]>=0)paint(x,y,a[p]*2+b[p],[0,2,1,3][2*a[p]+b[p]]);
    else{paint(x,y,a[p],1,0,4);paint(x,y,b[p],2,4,4)}
   }
   t.image=off;
  }
  $('note').textContent=diff?'Зелёным отмечены различия через 34 кадра. Сравниваются только кадровые биты. Для A+B достаточно изменения одного из двух битов.':
   'Кадр 0 справа, 127 слева. Выберите клетку на ленте. Жёлтая линия отмечает вклад кадра. В A+B половина клетки означает одиночный бит.';
  $('spiral').href='../spiral-1.html?v=332&triangles=joined&wide=four&historyZoom=3&compact=1&bAxis='+axis.value+'#spiral/custom/1/128/both/127/'+bits;
  seek(frame);
 }
 function seek(value){
  frame=(value+count)%count;
  slider.value=frame;$('counter').textContent=frame+' / 127';
  for(const {ctx,image} of tapes){
   ctx.clearRect(0,0,w*8,h*8);ctx.drawImage(image,0,0);
   ctx.strokeStyle='#ffe591';ctx.lineWidth=1;
   for(let y=0;y<h;y++){
    const x=h-1-y+(count-1-frame);
    ctx.strokeRect(x*8+.5,y*8+.5,(frame===0&&!diff?2*y+2:1)*8-1,7);
   }
  }
 }
 function pause(){clearInterval(timer);timer=null;run.textContent='▶ Пуск'}
 run.onclick=()=>{
  if(timer){pause();return}
  run.textContent='Ⅱ Пауза';seek(frame+1);timer=setInterval(()=>seek(frame+1),150);
 };
 $('prev').onclick=()=>{pause();seek(frame-1)};
 $('next').onclick=()=>{pause();seek(frame+1)};
 slider.oninput=()=>{pause();seek(+slider.value)};
 for(const b of buttons)b.onclick=()=>{id=+b.dataset.id;build()};
 $('diff').onclick=()=>{
  diff=!diff;
  const url=new URL(location.href);
  if(diff)url.searchParams.set('shift','34');else url.searchParams.delete('shift');
  history.replaceState(null,'',url);build();
 };
 axis.onchange=build;
 $('bits').textContent=bits.match(/.{16}/g).join(' ');
 const lab='../serp-tapes/?v=6&src=custom&bits='+bits+'&z=8';
 $('best').href=lab+'&a=2&b=7&turn=1&s=-4';
 $('straight').href=lab+'&a=0&b=4&s=4';
 build();
})();
