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

const original=$('photo'),phases=$('phaseTiles'),enlarged=$('enlarged');
const keys=['I','II','III','IV'];
const source=document.createElement('canvas');
const brush=source.getContext('2d',{willReadFrequently:true});
const modes=document.querySelectorAll('[data-grid]');
let grid=4,chosen=1;
function updateTile(){
  const tile=phases.children[chosen];
  if(!tile)return;
  for(const cell of phases.children)cell.setAttribute('aria-pressed',String(cell===tile));
  const sample=tile.firstChild;
  enlarged.width=sample.width;enlarged.height=sample.height;
  enlarged.getContext('2d').drawImage(sample,0,0);
  $('tileName').textContent=tile.title;
  $('tileFile').href=sample.toDataURL();
  $('tileFile').download='romb-'+(start+size*Number(slider.value))+'-'+(tile.dataset.part||'original')+'.png';
}
function split(){
  $('slice').hidden=grid===1;
  if(grid===1||!original.complete||!original.naturalWidth)return;
  source.width=source.height=size;
  brush.drawImage(original,0,0);
  const data=new Uint32Array(brush.getImageData(0,0,size,size).data.buffer);
  const {tiles,side}=window.diamondLayouts[grid];
  if(phases.childElementCount!==tiles.length){
    phases.replaceChildren();
    chosen=1;
    const pc=a=>(100*a/side)+'%';
    for(const [index,t] of tiles.entries()){
      const btn=document.createElement('button'),c=document.createElement('canvas');
      const name=t.path.length?'Фаза '+t.path.map(x=>keys[x-1]).join('·'):'Оригинал';
      btn.type='button';
      btn.append(c);
      btn.dataset.part=t.path.join('-');
      btn.title=name+' · '+t.w+' × '+t.h;
      btn.setAttribute('aria-label',btn.title);
      const d=2*t.r+1;
      Object.assign(btn.style,{left:pc(t.x-t.r),top:pc(t.y-t.r),width:pc(d),height:pc(d)});
      Object.assign(c.style,{left:pc((t.left-t.x+t.r)*side/d),top:pc((t.top-t.y+t.r)*side/d),
        width:pc(t.w*side/d),height:pc(t.h*side/d)});
      c.width=t.w;c.height=t.h;
      btn.onclick=()=>{chosen=index;updateTile()};
      phases.append(btn);
    }
  }
  for(const [index,t] of tiles.entries()){
    const ctx=phases.children[index].firstChild.getContext('2d'),image=ctx.createImageData(t.w,t.h);
    const dst=new Uint32Array(image.data.buffer);
    let k=0;
    for(let row=t.dy;row<size;row+=t.step)for(let col=t.dx;col<size;col+=t.step)dst[k++]=data[row*size+col];
    ctx.putImageData(image,0,0);
  }
  updateTile();
}
for(const btn of modes)btn.onclick=()=>{
  grid=Number(btn.dataset.grid);
  for(const b of modes)b.setAttribute('aria-pressed',String(btn===b));
  const path=grid===1?'shots':'phases-'+grid*grid;
  const name=['','Ромб','4 фазы','','16 фаз'][grid];
  $('phaseLoop').src=path+'.gif';
  $('phaseLoop').alt=name+' · лента снимков';
  $('phaseLabel').textContent=name+' · 5 снимков/с';
  $('largePhases').href=$('phaseGif').href=path+'.gif';
  $('phaseGif').textContent='GIF · '+name+' ↓';
  $('phaseZip').href=path+'.zip';
  $('phaseZip').textContent=grid===1?'Архив ромбов ↓':'PNG всех фаз ↓';
  $('explain').textContent=grid===4?'В центре оригинал. Вокруг него четыре фазы, а вокруг каждой из них ещё четыре. В архиве — 16 малых фаз каждого снимка.':
    grid===2?'Вокруг оригинала четыре сочетания чётных и нечётных строк и столбцов. В архиве — эти четыре фазы каждого снимка.':'Целый снимок без разбиения на фазы.';
  split();
};
original.addEventListener('load',split);
split();
