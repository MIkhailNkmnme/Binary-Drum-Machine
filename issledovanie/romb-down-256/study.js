const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('ru-RU');
const video=$('film');
const {firstFrame,height,shots,deltas}=document.body.dataset;
const start=Number(firstFrame),size=Number(height),changes=JSON.parse(deltas);
if(video) video.ontimeupdate=()=>{$('frame').textContent='Кадр '+fmt(Math.min(start+Math.floor(video.currentTime*50),Math.max(...Object.keys(changes))-1))};
for(const b of document.querySelectorAll('[data-t]')){
  b.onclick=()=>{
    const t=Number(b.dataset.t);
    $('second').src='f'+t+'.png';
    $('diff').src='diff'+t+'.png';
    $('next').textContent='Кадр '+fmt(t);
    $('result').textContent='Различий '+fmt(changes[t]);
    for(const item of document.querySelectorAll('[data-t]'))item.setAttribute('aria-pressed',String(b===item));
  };
}
const rail=$('rail'),slider=$('photoIndex');
function choose(n,scroll){
  const btn=rail.children[n-1];
  const file=btn.querySelector('img').src;
  $('photo').src=file;
  $('save').href=file;
  $('where').textContent='Снимок '+n+' · кадр '+fmt(start+n*size);
  slider.value=n;
  for(const item of rail.children)item.setAttribute('aria-pressed',String(item===btn));
  if(scroll)rail.scrollLeft=btn.offsetLeft-rail.firstElementChild.offsetLeft-(rail.clientWidth-btn.clientWidth)/2;
}
for(let n=1;n<=Number(shots);n++){
  const frame=start+n*size;
  const b=document.createElement('button'),img=document.createElement('img');
  b.type='button';
  img.loading='lazy';img.width=img.height=size;img.alt='';
  img.src='shots/romb-'+String(n).padStart(5,'0')+'-f'+frame+'.png';
  b.title='Снимок '+n+' · кадр '+fmt(frame);
  b.setAttribute('aria-label',b.title);
  b.append(img,document.createTextNode(String(frame)));
  b.onclick=()=>choose(n,false);
  rail.append(b);
}
slider.oninput=()=>choose(Number(slider.value),true);
choose(1,false);
