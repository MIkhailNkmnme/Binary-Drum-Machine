'use strict';
const $=id=>document.getElementById(id);
const model=PendulumOverlay,query=new URLSearchParams(location.search);
const labels={original:'Маятник',ca:'Автомат',color:'Окраска',bits:'Биты'};
const masks={2:'1',4:'2',6:'1 + 2',1:'0'};
const tones=['#344962','#f1f6ff','#135f63','#43ffcf','#9a4132','#ffb455'];
const palettes={original:tones.slice(0,2),bits:tones.slice(0,2),color:tones,ca:['#f8f7f2','#19314b','#d97706']};
const rgb=Object.fromEntries(Object.entries(palettes).map(([key,list])=>
  [key,list.map(hex=>hex.slice(1).match(/../g).map(v=>parseInt(v,16)))]));
const num=n=>n.toLocaleString('ru-RU');
const read=(key,fallback,min,max)=>{
  const n=Number(query.get(key));
  return query.has(key)&&Number.isInteger(n)&&n>=min&&n<=max?n:fallback;
};
let seed=/^[012]{1,127}$/.test(query.get('seed'))?query.get('seed'):model.seed;
let rows=read('rows',729,1,2187),frame=read('frame',seed.length+2,1,seed.length+2);
let code=read('code',588,0,2186),mode=Object.hasOwn(labels,query.get('mode'))?query.get('mode'):'color';
let mask=Object.hasOwn(masks,query.get('mask'))?Number(query.get('mask')):6;
let zoom=read('zoom',0,0,4);
if(![0,1,2,4].includes(zoom))zoom=0;
let field,active,items=[];
const codes=[...model.codes];
if(!codes.includes(code))codes.push(code);
const view=$('view'),pane=$('pane'),scratch=document.createElement('canvas');
function choice(parent,value,text,title,action){
  const b=document.createElement('button');
  b.type='button';b.className='gz-hx';b.value=value;
  b.title=title;b.setAttribute('aria-label',title);
  const span=document.createElement('span');span.textContent=text;b.append(span);
  b.onclick=action;$(parent).append(b);
}
function mark(parent,value){
  for(const b of $(parent).querySelectorAll('button')){
    const on=b.value===String(value);
    b.classList.toggle('gz-on',on);
    b.setAttribute('aria-pressed',on);
  }
}
if(codes.length>7)$('all').querySelector('h2').textContent='Семь правил и выбранный автомат';
for(const n of codes)choice('rules',n,n,'Правило '+n,()=>select(n,mode==='original'?'color':mode));
for(const [key,label] of Object.entries(labels))
  choice('modes',key,({original:'◇ Кадръ',ca:'△ CA',color:'◈ Цветъ',bits:'⊕ Биты'})[key],label,()=>select(code,key));
for(const [n,label] of Object.entries(masks))
  choice('masks',n,label,'Менять биты при '+label,()=>{
    mask=Number(n);mode='bits';compare(true);
  });
for(const n of [0,1,2,4])choice('zoom',n,n?n+'×':'↔ Впсать',n?n+'×':'Вписать',()=>{
  zoom=n;resize();saveURL();
});
for(const link of document.querySelectorAll('aside a'))link.onclick=()=>select(code,link.dataset.view);
function saveURL(){
  const p=new URLSearchParams({code,seed,rows});
  $('back').href='./?'+p;
  for(const [key,value] of Object.entries({frame,mode,mask,zoom}))p.set(key,value);
  history.replaceState(null,'','?'+p+location.hash);
}
function raster(canvas,values,kind){
  const {W,H}=field;
  if(canvas.width!==W)canvas.width=W;
  if(canvas.height!==H)canvas.height=H;
  const ctx=canvas.getContext('2d'),image=ctx.createImageData(W,H),pixels=image.data;
  const colors=rgb[kind],empty=[3,10,18];
  for(let i=0,j=0;i<values.length;i++,j+=4){
    const c=colors[values[i]]||empty;
    pixels[j]=c[0];pixels[j+1]=c[1];pixels[j+2]=c[2];pixels[j+3]=255;
  }
  ctx.putImageData(image,0,0);
}
function thumbnail(canvas,values,kind){
  raster(scratch,values,kind);
  canvas.width=Math.min(field.W,720);
  canvas.height=Math.max(1,Math.round(field.H*canvas.width/field.W));
  const ctx=canvas.getContext('2d');
  ctx.imageSmoothingQuality='high';
  ctx.drawImage(scratch,0,0,canvas.width,canvas.height);
}
function drawings(n){
  const ca=ternaryGrid(n,seed,rows).cells;
  return {original:field.val,ca,...model.combine(field.val,ca,mask)};
}
function compare(onlyBits=false){
  if(!onlyBits){
    field=model.frame(seed.length,rows,frame);
    thumbnail($('original'),field.val,'original');
    $('geometry').textContent='X = 0…'+(field.W-1)+', T = 0…'+(rows-1)+
      '. Начало слева вверху. Центр ('+(field.W-1)/2+', '+(rows-1)/2+').';
    $('gallery').replaceChildren();
    items=codes.map(n=>{
      const heading=document.createElement('h3'),group=document.createElement('div');
      group.className='trio';$('gallery').append(heading,group);
      const previews={};
      for(const key of ['ca','color','bits']){
        const a=document.createElement('a'),caption=document.createElement('span');
        a.href='#focus';a.onclick=()=>select(n,key);caption.textContent=labels[key];
        const canvas=document.createElement('canvas');
        canvas.setAttribute('aria-label','Увеличить · '+labels[key]+' · '+n);
        a.append(caption,canvas);group.append(a);previews[key]=canvas;
      }
      return {n,heading,previews};
    });
  }
  for(const {n,heading,previews} of items){
    const d=drawings(n);
    heading.innerHTML=n+'　<small>Изменено '+num(d.up+d.down)+' битов при '+masks[mask]+'</small>';
    for(const key of onlyBits?['bits']:['ca','color','bits'])thumbnail(previews[key],d[key],key);
    if(n===code)active=d;
  }
  select(code,mode);
}
function resize(){
  view.style.imageRendering=zoom?'pixelated':'auto';
  view.style.width=zoom?field.W*zoom+'px':'100%';
  pane.scrollLeft=(pane.scrollWidth-pane.clientWidth)/2;
  pane.scrollTop=0;mark('zoom',zoom);
}
function select(n,key){
  if(code!==n)active=drawings(n);
  code=n;mode=key;
  const {W,H}=field,{up,down,counts}=active,total=counts.reduce((a,b)=>a+b);
  const oldLeft=pane.scrollLeft,oldTop=pane.scrollTop;
  raster(view,active[mode],mode);resize();
  pane.scrollLeft=oldLeft;pane.scrollTop=oldTop;
  thumbnail($('ca'),active.ca,'ca');
  $('heading').textContent=labels[mode]+(mode==='original'?'':' · '+code)+'　'+W+' × '+H;
  $('baseCount').textContent='Кадр '+frame+' · '+num(total)+' битов';
  $('ruleName').textContent='Автомат '+code+' · '+ternaryGrid(code,seed,1).f.join('');
  $('stats').innerHTML='<span>Пустот <b>'+num(W*H-total)+'</b></span>'+
    counts.map((v,i)=>'<span>Трит '+i+' на <b>'+num(v)+'</b> битах</span>').join('')+
    '<span>При инверсии '+masks[mask]+'　<b>'+num(up+down)+'</b> замен</span><span>0 → 1　<b>'+num(up)+'</b></span><span>1 → 0　<b>'+num(down)+'</b></span>';
  $('explain').textContent={
    original:'Исходный кадр. Тёмно-синим показан ноль, белым единица, почти чёрным пустота.',
    ca:'Верхняя строка содержит зерно. В каждой следующей строке состояние зависит от суммы трёх соседей сверху.',
    color:'Трит выбирает цвет, бит задаёт яркость. В каждой паре слева ноль, справа единица. Все биты сохранены.',
    bits:'При состоянии '+masks[mask]+' меняем 0 ↔ 1 в копии кадра. Пустоты остаются пустыми. Повтор той же инверсии вернёт исходник.'
  }[mode];
  $('legend').replaceChildren();
  const swatch=c=>'<i style="background:'+c+'"></i>';
  const pal=palettes[mode];
  for(let i=0;i<(mode==='color'?3:pal.length);i++){
    const s=document.createElement('span');
    s.innerHTML=mode==='color'?'Трит '+i+' '+swatch(pal[2*i])+swatch(pal[2*i+1]):swatch(pal[i])+' '+i;
    $('legend').append(s);
  }
  if(mode!=='ca')$('legend').insertAdjacentHTML('beforeend','<span>'+swatch('#030a12')+' пусто</span>');
  $('inspect').textContent='Наведите или нажмите, чтобы сверить клетку';
  mark('rules',code);mark('modes',mode);mark('masks',mask);
  for(const item of items)for(const [k,c] of Object.entries(item.previews))
    c.parentElement.setAttribute('aria-current',String(item.n===code&&k===mode));
  saveURL();
}
function inspect(e){
  const r=view.getBoundingClientRect(),x=Math.floor((e.clientX-r.left)*field.W/r.width),t=Math.floor((e.clientY-r.top)*rows/r.height);
  if(x<0||x>=field.W||t<0||t>=rows)return;
  const i=t*field.W+x,b=field.val[i];
  $('inspect').textContent='X '+x+'　T '+t+'　Трит '+active.ca[i]+'　'+
    (b<0?'Пусто':'Бит '+b+'　Окраска '+(active.color[i]&1)+'　Инверсия '+active.bits[i]);
}
view.onpointermove=view.onpointerdown=inspect;
function download(blob,ext){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(blob);a.download=['pend',frame,code,seed,rows,mode,mask].join('_')+'.'+ext;
  a.click();setTimeout(()=>URL.revokeObjectURL(a.href),10000);
}
$('png').onclick=()=>view.toBlob(blob=>download(blob,'png'));
$('txt').onclick=()=>{
  const data=mode==='color'?field.val:active[mode],lines=[];
  for(let i=0;i<data.length;i+=field.W)lines.push(data.subarray(i,i+field.W).join('').replaceAll('-1','.'));
  download(new Blob([lines.join('\n')],{type:'text/plain'}),'txt');
};
function limit(){
  const max=$('seed').value.length+2;
  if(+$('frame').value===+$('frame').max||+$('frame').value>max)$('frame').value=max;
  $('frame').max=max;$('limit').textContent='из '+max;
}
$('seed').value=seed;$('rows').value=rows;limit();$('frame').value=frame;
$('seed').oninput=limit;
$('settings').onsubmit=e=>{
  e.preventDefault();
  seed=$('seed').value;rows=$('rows').valueAsNumber;frame=$('frame').valueAsNumber;
  compare();resize();
};
compare();resize();
