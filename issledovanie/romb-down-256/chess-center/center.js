'use strict';
const $=id=>document.getElementById(id);
const fmt=n=>n.toLocaleString('ru-RU');
const state=q=>q===0?'∅':String(q%2);
const inside=(x,y,r)=>Math.abs(x-r)+Math.abs(y-r)<=r;
const base=(x,y,r)=>(x+y+r)%2===0?1:0;
const bg='#061019',gold='#ffce7b';
function square(g,x,y,s,q,center=false,count=false,highlight=false){
  const v=count?String(q):state(q);
  const gap=s>=12?1:0;
  g.fillStyle=q===0?'#142e40':q%2?'#7ce0d3':'#b6a0fb';
  g.fillRect(x+gap,y+gap,s-2*gap,s-2*gap);
  if(s>=14){
    g.fillStyle=q===0?'#aecad9':bg;
    g.font='bold '+Math.floor(s*.50)+'px Consolas, monospace';
    g.textAlign='center';g.textBaseline='middle';
    g.fillText(v,x+s/2,y+s/2+1,s-4);
  }
  if((center||highlight)&&s>=3){
    const w=s>=24?3:1;
    g.strokeStyle=center?gold:'#fff';
    g.lineWidth=w;
    g.strokeRect(x+w/2,y+w/2,s-w,s-w);
  }
}
function example(canvas,m){
  const g=canvas.getContext('2d'),r=m-1,n=r*2+1,s=46;
  g.fillStyle=bg;g.fillRect(0,0,480,406);
  for(let x=0;x<n;x++)square(g,240+(x-r)*s-s/2,4,s,base(x,r,r),x===r);
  g.strokeStyle=gold;g.lineWidth=2;g.beginPath();g.moveTo(240,55);g.lineTo(240,74);
  g.moveTo(234,68);g.lineTo(240,74);g.lineTo(246,68);g.stroke();
  for(let y=0;y<n;y++)for(let x=0;x<n;x++){
    if(inside(x,y,r))square(g,217+(x-r)*s,219+(y-r)*s,s,base(x,y,r),x===r&&y===r);
  }
}
example($('odd'),3);
example($('even'),4);
const board=$('board'),g=board.getContext('2d');
let m,n,r,field,cursor,moves,step,offset,selection;
const presets=[...document.querySelectorAll('[data-size]')];
for(const el of document.querySelectorAll('button'))el.classList.add('gz-hx');
function init(size){
  if(!Number.isInteger(size)||size<1||size>256)return;
  m=size;r=m-1;n=2*r+1;
  field=new Float64Array(n*n).fill(-1);
  for(let y=0;y<n;y++)for(let x=Math.abs(y-r);x<n-Math.abs(y-r);x++)field[y*n+x]=base(x,y,r);
  cursor=r*n+r;moves=[];selection=false;
  step=Math.min(116,Math.floor(560/n));offset=Math.floor((560-n*step)/2);
  board.width=board.height=560;
  $('viewport').classList.toggle('dense',step<14);
  $('viewport').scrollLeft=(560-$('viewport').clientWidth)/2;
  $('size').value=$('slide').value=m;
  $('extent').textContent=n+' × '+n;
  for(const el of presets){
    const on=Number(el.dataset.size)===m;
    el.classList.toggle('gz-on',on);el.setAttribute('aria-pressed',String(on));
  }
  paint();
}
function partner(i){return field.length-1-i}
function drawCell(i){
  if(field[i]<0)return;
  square(g,offset+i%n*step,offset+Math.floor(i/n)*step,step,field[i],i===r*n+r,
    $('mode').value==='count',selection&&(cursor===i||($('pair').value==='both'&&partner(cursor)===i)));
}
function describe(){
  const q=field[cursor];
  $('cell').textContent='('+cursor%n+', '+Math.floor(cursor/n)+')　·　кратность '+fmt(q)+'　·　бит '+state(q);
  $('detail').hidden=step>=14;
  if(step>=14)return;
  const lens=$('zoom').getContext('2d');
  lens.fillStyle=bg;lens.fillRect(0,0,196,196);
  for(let j=-3;j<=3;j++)for(let i=-3;i<=3;i++){
    const x=cursor%n+i,y=Math.floor(cursor/n)+j;
    if(inside(x,y,r))square(lens,(i+3)*28,(j+3)*28,28,field[y*n+x],x===r&&y===r,$('mode').value==='count',!i&&!j);
  }
}
function paint(){
  g.fillStyle=bg;g.fillRect(0,0,560,560);
  let total=0,odd=0,even=0,empty=0,unequal=0;
  for(let i=0;i<field.length;i++){
    const q=field[i];
    if(q<0)continue;
    total+=q;
    if(q===0)empty++;else if(q%2)odd++;else even++;
    if(i<partner(i)&&q%2!==field[partner(i)]%2)unequal++;
    drawCell(i);
  }
  const center=field[r*n+r];
  $('tally').textContent='1 × '+fmt(odd)+'　0 × '+fmt(even)+'　∅ × '+fmt(empty);
  $('result').textContent='Центр '+state(center)+'　·　итог '+state(total);
  $('pairs').textContent='Сумма единиц '+fmt(total)+' · пар с разной чётностью '+fmt(unequal)+' из '+fmt(r*m);
  $('explain').textContent=total===0?'Весь ромб пуст.':unequal%2?
    'Чётность центра и всей фигуры различается.':
    center===0?'Центр пуст. Сумма положительна и чётна.':'Чётность центра и всей фигуры совпадает.';
  $('undo').disabled=!moves.length;
  describe();
}
function selectCell(i){
  if(field[i]===undefined||field[i]<0)return;
  const old=cursor;cursor=i;selection=true;
  drawCell(old);drawCell(partner(old));drawCell(cursor);drawCell(partner(cursor));describe();
}
function change(){
  const delta=Number($('action').value),indices=[cursor];
  if(!delta)return;
  if($('pair').value==='both'&&cursor!==partner(cursor))indices.push(partner(cursor));
  if(indices.some(i=>field[i]+delta<0)){
    $('cell').textContent='В пустой клетке нечего вычитать. Ход пропущен.';
    return;
  }
  for(const i of indices)field[i]+=delta;
  moves.push({indices,delta});
  paint();
}
function locate(e){
  const rect=board.getBoundingClientRect();
  const x=Math.floor(((e.clientX-rect.left)*560/rect.width-offset)/step);
  const y=Math.floor(((e.clientY-rect.top)*560/rect.height-offset)/step);
  return inside(x,y,r)?y*n+x:-1;
}
board.onpointermove=e=>{const i=locate(e);if(i>=0&&i!==cursor)selectCell(i)};
board.onclick=e=>{const i=locate(e);if(i>=0){selectCell(i);change()}};
board.onkeydown=e=>{
  const move={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
  if(move){
    e.preventDefault();
    const x=cursor%n+move[0],y=Math.floor(cursor/n)+move[1];
    if(inside(x,y,r)){
      selectCell(y*n+x);
      const view=$('viewport'),left=offset+x*step;
      if(view.scrollWidth>view.clientWidth&&(left<view.scrollLeft||left+step>view.scrollLeft+view.clientWidth))
        view.scrollLeft=left-(view.clientWidth-step)/2;
    }
  }else if(e.key===' '||e.key==='Enter'){e.preventDefault();change()}
};
$('undo').onclick=()=>{
  const last=moves.pop();
  if(!last)return;
  for(const i of last.indices)field[i]-=last.delta;
  cursor=last.indices[0];paint();
};
$('reset').onclick=()=>init(m);
$('mode').onchange=$('pair').onchange=paint;
$('size').onchange=e=>{
  if(e.target.validity.valid)init(e.target.valueAsNumber);
  else e.target.value=m;
};
$('slide').oninput=e=>init(e.target.valueAsNumber);
presets.forEach(el=>el.onclick=()=>init(Number(el.dataset.size)));
$('save').onclick=()=>{
  const link=document.createElement('a');
  selection=false;paint();
  link.href=board.toDataURL();link.download='chess-'+n+'.png';link.click();
};
const requested=Number(new URLSearchParams(location.search).get('m'));
init(Number.isInteger(requested)&&requested>=1&&requested<=256?requested:4);
