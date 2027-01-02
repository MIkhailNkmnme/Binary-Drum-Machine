'use strict';
const el=id=>document.getElementById(id),canvas=el('grid'),ctx=canvas.getContext('2d');
const params=new URLSearchParams(location.search),form=el('controls');
const colors=[el('c0'),el('c1'),el('c2')];
let cells,experiment;
for(const k of ['code','rows','seed']){
  const input=el(k);
  if(params.has(k)){
    input.value=params.get(k);
    if(!input.validity.valid)input.value=input.defaultValue;
  }
}
function presets(group,field,values){
  for(const value of values){
    const b=document.createElement('button');
    b.type='button';b.textContent=value;
    b.onclick=()=>{el(field).value=value;form.requestSubmit()};
    el(group).append(b);
  }
}
presets('rules','code',[1635,993,600,1599,2040,1749,588]);
presets('seeds','seed',['1','2','1001100','1001001','100110010011001']);
function paint(){
  const {width,height}=canvas,img=ctx.createImageData(width,height);
  const palette=colors.map(input=>input.value.slice(1).match(/../g).map(v=>parseInt(v,16)));
  for(let i=0;i<cells.length;i++){
    const c=palette[cells[i]];
    img.data[i*4]=c[0];img.data[i*4+1]=c[1];img.data[i*4+2]=c[2];img.data[i*4+3]=255;
  }
  ctx.putImageData(img,0,0);
}
function zoom(){
  const unit=+el('zoom').value,pane=el('scroll');
  canvas.style.width=unit?canvas.width*unit+'px':'100%';
  pane.scrollLeft=(pane.scrollWidth-pane.clientWidth)/2;
}
function build(){
  const seed=el('seed').value,code=el('code').valueAsNumber,rows=el('rows').valueAsNumber;
  const w=2*rows+seed.length,mid=Math.floor(w/2),even=w%2===0;
  const f=Array.from({length:7},(_,s)=>Math.floor(code/3**s)%3);
  cells=new Uint8Array(w*rows);
  cells.set(Array.from(seed,Number),rows);
  let mirrored=0,axis=0;
  for(let t=0;t<rows;t++){
    const start=t*w,end=start+w;
    if(t){
      let left=cells[start-1],self=cells[start-w];
      for(let i=start;i<end;i++){
        const right=cells[i===end-1?start-w:i-w+1];
        cells[i]=f[left+self+right];
        left=self;self=right;
      }
    }
    let j=0;
    while(j<mid&&cells[start+j]===cells[end-1-j])j++;
    if(j===mid)mirrored++;
    if(cells[start+mid])axis++;
  }
  experiment={code,seed,rows};
  canvas.width=w;canvas.height=rows;
  paint();zoom();el('scroll').scrollTop=0;
  el('size').textContent=w+' × '+rows;
  el('rule').textContent=f.join('');
  el('mirrors').textContent=mirrored+' / '+rows;
  el('center').textContent=even?'Между клетками':axis+' / '+rows;
  el('dual').textContent=f.every((v,i)=>v+f[6-i]===2)?'Да':'Нет';
  const rev=[...seed].reverse().join('');
  el('note').textContent=(rev===seed?'Зерно зеркально. ':'Зерно несимметрично. Обратная запись '+rev+'. ')+
    (even?'При чётной длине единственной центральной клетки нет. ':'')+
    (f[0]?'Однородный фон меняется по правилу. ':'')+'T = 0…'+(rows-1)+'.';
  el('inspect').textContent='X → пространство　 T ↓ время';
  for(const k of ['rules','seeds'])for(const b of el(k).children)
    b.setAttribute('aria-pressed',String(b.textContent===(k==='rules'?String(code):seed)));
  history.replaceState(null,'','?'+new URLSearchParams(experiment));
}
canvas.onpointermove=e=>{
  const r=canvas.getBoundingClientRect();
  const x=Math.floor((e.clientX-r.left)*canvas.width/r.width),t=Math.floor((e.clientY-r.top)*canvas.height/r.height);
  if(x>=0&&x<canvas.width&&t>=0&&t<canvas.height)
    el('inspect').textContent='X = '+(x-(canvas.width-1)/2)+'　 T = '+t+'　 Состояние '+cells[t*canvas.width+x];
};
form.onsubmit=e=>{e.preventDefault();build()};
el('zoom').onchange=zoom;
for(const c of colors)c.onchange=paint;
el('save').onclick=()=>canvas.toBlob(blob=>{
  const link=document.createElement('a');
  link.href=URL.createObjectURL(blob);link.download='ca_'+experiment.code+'_'+experiment.seed+'_'+experiment.rows+'.png';
  link.click();setTimeout(()=>URL.revokeObjectURL(link.href),10000);
});
build();
