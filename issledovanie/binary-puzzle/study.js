'use strict';
const el=id=>document.getElementById(id), fmt=n=>n.toLocaleString('ru-RU');
const samples=[0,1,2,3,4,5,6,7,8,16,64,336,500,1024,1025,1200,4096,5120,6256,6272,8192,47984];
const notes={5:'первое отличие',1025:'конец роста',6272:'кадр 393',47984:'финал'};
const W=1023;
let request=0,cache,classes;
for (const k of samples) el('step').add(new Option(fmt(k)+(notes[k]?' · '+notes[k]:''),String(k)));
el('step').value='6272';
function draw(id,values){
  const ctx=el(id).getContext('2d'),image=ctx.createImageData(W,W);
  const palette=[[5,11,16,255],[48,80,103,255],[236,247,254,255],[255,182,92,255],[239,140,216,255]];
  for(let k=0;k<values.length;k++)image.data.set(palette[values[k]],4*k);
  ctx.putImageData(image,0,0);
}
async function show(){
  const step=el('step').value,mirror=el('mirror').value==='1',ticket=++request;
  el('count').textContent='Загрузка…';
  try {
    if(cache?.step!==step){
      const response=await fetch('data/'+step+'.bin');
      if(!response.ok)throw Error();
      const data=new Uint8Array(await response.arrayBuffer());
      if(ticket!==request)return;
      if(data.length!==Math.ceil(W*W/2))throw Error();
      cache={step,data};
    }
    const at=i=>(cache.data[i>>1]>>(4*(i&1)))&15;
    const a=new Uint8Array(W*W),b=a.slice(),diff=a.slice();
    let bits=0,empty=0,ones=0,occupied=0;
    for(let y=0;y<W;y++)for(let x=0;x<W;x++){
      const i=y*W+x;
      a[i]=at(i)&3;
      b[i]=at(mirror?y*W+W-1-x:i)>>2;
      if(a[i])occupied++;
      if(a[i]===2)ones++;
      if(a[i]!==b[i]){
        if(a[i]&&b[i]){bits++;diff[i]=3;}
        else {empty++;diff[i]=4;}
      }
    }
    draw('cw',a);draw('ccw',b);draw('diff',diff);
    el('ccwLabel').textContent=mirror?'↺ Против · отражение':'↺ Против часовой';
    el('count').textContent=fmt(bits+empty)+' расхождений';
    el('breakdown').textContent='↻  Занято '+fmt(occupied)+'  ·  Единиц '+fmt(ones)+'  ·  Разные биты '+fmt(bits)+'  ·  Бит против пустоты '+fmt(empty);
  } catch {
    if(ticket!==request)return;
    el('count').textContent='Не удалось получить данные шага';
    el('breakdown').textContent='';
    for(const id of ['cw','ccw','diff'])el(id).getContext('2d').clearRect(0,0,W,W);
  }
}
function assemble(){
  if(!classes)return;
  const f=Number(el('factor').value),mode=el('mode').value;
  const {labels,forced,permutations}=classes[f][mode];
  const board=el('board'),groups=new Map();
  board.textContent='';
  board.style.gridTemplateColumns='repeat('+f+',1fr)';
  labels.forEach((g,i)=>{
    const cell=document.createElement('span');
    const count=labels.filter(x=>x===g).length;
    cell.title='x = '+(i%f)+', y = '+Math.floor(i/f)+' · вариантов '+count;
    if(count===1)cell.textContent='✓';
    else{
      if(!groups.has(g))groups.set(g,groups.size);
      const n=groups.get(g);
      cell.textContent=String.fromCharCode(65+n);
      cell.className='tie';cell.style.setProperty('--h',String((260+n*47)%360));
    }
    board.append(cell);
  });
  el('forced').textContent='Определено '+forced+' из '+(f*f);
  const quantity=permutations.length>14 ? 'более 10 в степени '+(permutations.length-1) : permutations;
  const lead=mode==='outline'?'Один снимок. ':mode==='history'?'Четырнадцать снимков от шага 1 до 1 025. ':'Для каждой клетки известен первый шаг заполнения. ';
  el('explain').textContent=lead+(permutations==='1'?'Остаётся одна перестановка.':'Возможных перестановок — '+quantity+'.');
}
el('step').onchange=el('mirror').onchange=show;
el('factor').onchange=el('mode').onchange=assemble;
show();
fetch('data/pieces.json').then(r=>r.json()).then(v=>{classes=v;assemble();}).catch(()=>{el('forced').textContent='Не удалось получить данные фаз';});
