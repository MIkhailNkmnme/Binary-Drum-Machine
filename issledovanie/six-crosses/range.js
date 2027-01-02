'use strict';
const el=id=>document.getElementById(id),query=new URLSearchParams(location.search);
const num=n=>n.toLocaleString('ru-RU');
const cache=[new Map(),new Map()];
function branch(n,line){
  const map=cache[+line];
  if(map.has(n))return map.get(n);
  if(n===1)return [[0,0,1]];
  const bit=n%2,axis=line?0:bit,child=branch((n-bit)/2,line);
  const step=1+Math.max(...child.map(p=>p[axis]));
  const out=[[0,0,bit]];
  for(const p of child)for(const s of [-1,1]){
    const q=p.slice();q[axis]+=s*step;out.push(q);
  }
  map.set(n,out);
  return out;
}
// Значения 0 и 1 кодируем как 1 и 2, пустая клетка остаётся равной 0.
function slice(n,z,line){
  const r=n-1,w=2*n-1,cells=new Uint8Array(w*w);
  function put(x,y,v){
    const k=(r-y)*w+r+x;
    if(cells[k]&&cells[k]!==v+1)throw Error('Конфликт битов');
    cells[k]=v+1;
  }
  for(let t=Math.abs(z);t<=r;t++){
    for(const [a,b,v] of branch(t+1,line)){
      if(t===Math.abs(z)){put(a,b,v);put(b,a,v)}
      for(const s of [-t,t]){
        if(a===z){put(s,b,v);put(b,s,v)}
        if(b===z){put(s,a,v);put(a,s,v)}
      }
    }
  }
  return cells;
}
function draw(mode,row,z){
  const box=el(mode),canvas=box.querySelector('canvas'),out=box.querySelector('.readout');
  const w=row.side,r=row.n-1,cells=slice(row.n,z,mode==='line');
  const unit=Math.floor(1024/w),px=unit*w;
  canvas.width=canvas.height=px;
  const ctx=canvas.getContext('2d');
  ctx.fillStyle='#041019';ctx.fillRect(0,0,px,px);
  let count=0;
  for(let k=0;k<cells.length;k++)if(cells[k]){
    ctx.fillStyle=cells[k]===1?'#578bbb':'#75edda';
    const gap=unit>=14?2:0;
    ctx.fillRect((k%w)*unit,Math.floor(k/w)*unit,unit-gap,unit-gap);
    count++;
  }
  box.querySelector('b').textContent=num(row.occupied);
  box.querySelector('output').textContent=row.symmetries+' / 48';
  box.querySelector('.numbers').textContent='Единиц '+num(row.ones)+' · нулей '+num(row.zeros)+' · пустых '+num(row.empty);
  const label='В срезе '+num(count)+' из '+num(cells.length);
  out.textContent=label;
  canvas.onpointerleave=()=>{out.textContent=label};
  canvas.onpointermove=e=>{
    const rect=canvas.getBoundingClientRect();
    const col=Math.floor(w*(e.clientX-rect.left)/rect.width),j=Math.floor(w*(e.clientY-rect.top)/rect.height);
    if(col<0||j<0||col>=w||j>=w)return;
    out.textContent='('+[col-r,r-j,z].join(', ')+') · '+['пусто','0','1'][cells[j*w+col]];
  };
}
const stats={cross:[],line:[]};
function clampInt(raw,lo,hi,fallback){
  const x=Number(raw);
  return raw!==null&&raw!==''&&Number.isInteger(x)?Math.min(hi,Math.max(lo,x)):fallback;
}
let n=clampInt(query.get('n'),1,256,32),z=clampInt(query.get('z'),1-n,n-1,0);
function show(){
  const a=stats.cross[n],b=stats.line[n];
  z=clampInt(z,1-n,n-1,0);
  el('nr').value=el('n').value=n;
  for(const id of ['z','zr']){
    const ctrl=el(id);
    ctrl.min=1-n;ctrl.max=n-1;ctrl.value=z;ctrl.disabled=n===1;
  }
  el('size').textContent='Куб '+a.side+'³ · Z = '+z;
  draw('cross',a,z);draw('line',b,z);
  el('delta').textContent='N = '+n+' · '+(b.occupied===a.occupied?'Сборки совпадают.':'Во второй сборке на '+num(b.occupied-a.occupied)+' больше занятых клеток.')+' В каждой сборке до объединения битов — '+num(a.visits)+'. Расхождений при проверке симметрии — '+(a.errors+b.errors)+'.';
  query.set('n',n);query.set('z',z);
  history.replaceState(null,'','?'+query+location.hash);
}
fetch('range.csv?v=1').then(response=>response.text()).then(text=>{
  const [header,...rows]=text.trim().split(/\r?\n/),names=header.split(',').slice(1);
  for(const raw of rows){
    const [mode,...numbers]=raw.split(',');
    const row=Object.fromEntries(names.map((k,j)=>[k,Number(numbers[j])]));
    stats[mode][row.n]=row;
  }
  for(const id of ['n','nr','z','zr']){
    el(id).addEventListener(id.endsWith('r')?'input':'change',event=>{
      if(id[0]==='n')n=clampInt(event.target.value,1,256,n);
      else z=clampInt(event.target.value,1-n,n-1,z);
      show();
    });
  }
  show();
}).catch(e=>{el('delta').textContent='Ошибка проверки данных';console.error(e)});
