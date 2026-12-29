// Both diagrams use the generator from Spiral and its search presets.
(()=>{
 'use strict';
 const el=id=>document.getElementById(id);
 const depth=el('rule-depth'),row=el('rule-row'),col=el('rule-col');
 const params=new URLSearchParams(location.search);
 const fmt=n=>n.toLocaleString('ru-RU');
 const bounded=(v,max,fallback)=>Number.isInteger(+v)&&+v>=1?Math.min(+v,max):fallback;
 let n,side,mid,pitch,boards;
 const presets=[4,5,8,16,40,256,512].map(k=>{
  const b=document.createElement('button'),label=document.createElement('span');
  b.className='gz-hx';b.type='button';label.textContent=k;b.append(label);
  b.onclick=()=>load(k,true);
  el('rule-presets').append(b);return b;
 });
 const offset=y=>Math.abs(mid-y);
 function link(kind,count){
  return '../kvadrotron/?v=252&pane=source&empty=0#spiral/'+kind+'/'+n+'/'+count+'/both/0';
 }
 function makeBoard(id,kind){
  const rows=KvSearchSource.sierpinski(kind,n),canvas=el(id+'-board');
  const base=document.createElement('canvas');
  const width=side*pitch;
  canvas.width=canvas.height=base.width=base.height=width;
  const ctx=base.getContext('2d'),gap=pitch>=18?2:pitch>=6?1:0;
  ctx.textAlign='center';ctx.textBaseline='middle';
  ctx.font='bold '+Math.floor(.49*pitch)+'px Consolas,monospace';
  let ones=0;
  for(let y=0;y<side;y++){
   const line=rows[y],start=offset(y);
   for(let j=0;j<line.length;j++){
    const x=start+j,one=line[j]==='1';
    if(y>mid&&one)ones++;
    ctx.fillStyle=one?'#8ee4c8':'#526977';
    ctx.fillRect(x*pitch+gap,y*pitch+gap,pitch-gap*2,pitch-gap*2);
    if(side<=17){
     ctx.fillStyle=one?'#091822':'#fff';
     ctx.fillText(line[j],(x+.5)*pitch,(y+.5)*pitch);
    }
   }
  }
  el(id+'-link').href=link(kind,n*n+mid*mid);
  canvas.onclick=e=>{
   const rect=canvas.getBoundingClientRect();
   const y=Math.floor((e.clientY-rect.top)*side/rect.height),x=Math.floor((e.clientX-rect.left)*side/rect.width);
   const j=x-offset(y);
   if(!rows[y]?.[j])return;
   row.value=y+1;col.value=j+1;inspect();
  };
  return {id,rows,base,ctx:canvas.getContext('2d'),ones};
 }
 function draw(board,y,j){
  const {id,rows,base,ctx}=board;
  ctx.clearRect(0,0,base.width,base.height);ctx.drawImage(base,0,0);
  const mark=(r,k,color)=>{
   if(rows[r]?.[k]===undefined)return;
   const size=Math.max(pitch,Math.ceil(side*pitch/45)),w=Math.max(2,Math.ceil(size*.06));
   const left=(offset(r)+k+.5)*pitch-size/2,top=(r+.5)*pitch-size/2;
   ctx.strokeStyle='#071621';ctx.lineWidth=w*2;ctx.strokeRect(left+w,top+w,size-2*w,size-2*w);
   ctx.strokeStyle=color;ctx.lineWidth=w;ctx.strokeRect(left+w,top+w,size-2*w,size-2*w);
  };
  const result=rows[y][j];
  let note;
  if(!y)note='Вершина · 1';
  else if(y>mid&&id==='mirror'){
   const from=2*mid-y;
   mark(from,j,'#62d4ff');
   note='Копия из ряда '+(from+1)+' · бит '+(j+1)+' = '+result;
  }else{
   const left=y>mid?j:j-2,right=left+2;
   const prev=rows[y-1],a=prev[left]??'0',b=prev[right]??'0';
   mark(y-1,left,'#62d4ff');mark(y-1,right,'#62d4ff');
   const name=k=>prev[k]===undefined?'край':'№'+(k+1);
   note='Ряд '+y+' · '+name(left)+' и '+name(right)+' · '+a+' ⊕ '+b+' = '+result;
  }
  mark(y,j,'#ffdb75');
  el(id+'-result').textContent=note;
 }
 function inspect(){
  const y=bounded(row.value,side,1)-1;
  col.max=side-2*offset(y);
  const j=bounded(col.value,+col.max,1)-1;
  row.value=y+1;col.value=j+1;
  for(const board of boards)draw(board,y,j);
 }
 function load(value,update){
  n=bounded(value,512,4);mid=n-1;side=2*mid+1;
  pitch=Math.max(1,Math.floor(780/side));
  depth.value=n;row.max=side;
  for(const b of presets)b.setAttribute('aria-pressed',String(+b.textContent===n));
  el('rule90-link').href=link('serp90',n*n);
  boards=[makeBoard('mirror','serp-rhomb'),makeBoard('down','serp-down')];
  const [mirror,down]=boards;
  const total=mid*mid;
  el('rule-report').textContent='В каждом ромбе '+fmt(n*n+total)+' бит · '+fmt(side)+' рядов. '+
    (!mid?'При одном ряде есть только вершина.':
    'Под серединой '+fmt(total)+' бит. Единиц слева '+fmt(mirror.ones)+', справа '+fmt(down.ones)+'. '+
    (!down.ones?'Весь нижний треугольник справа состоит из нулей. «Пустоты · Источник» скрывают их.':
    'Внизу справа '+fmt(total-down.ones)+' нулей.'));
  row.value=Math.min(n+1,side);col.value=1;inspect();
  if(update){
   const url=new URL(location.href);
   url.searchParams.set('depth',n);url.hash='sources';
   history.replaceState(history.state,'',url);
  }
 }
 depth.onchange=()=>load(depth.value,true);
 row.onchange=col.onchange=inspect;
 for(const input of [depth,row,col])input.onkeydown=e=>{if(e.key==='Enter')input.blur()};
 load(params.get('depth'),false);
})();
