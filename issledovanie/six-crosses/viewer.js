'use strict';
const el=id=>document.getElementById(id);
const canvas=el('cube'),ctx=canvas.getContext('2d');
const params=new URLSearchParams(location.search);
const colors=['#6ca0c8','#71e6d9','#ff8191','#ffc273','#b1a2fc'];
const modes=['before','after','diff','shared'];
const key=p=>p.join();
let data,points=[],yaw,pitch,zoom,drag,frame,hits=[],hint;
function home(){yaw=-.55;pitch=.39;zoom=1;schedule()}
function schedule(){if(!frame)frame=requestAnimationFrame(draw)}
function build(mask,paired=false,visits=new Map()){
  const bits=new Map();
  data.dirs.forEach((_,i)=>{
    const a=i>>1;
    for(const s of paired?[0,1]:[(mask>>i)&1]){
      for(const [r,e,o,v] of data.seed){
        const p=[0,0,0];
        p[a]=i%2?-r:r;
        p[(a+1+s)%3]=e;
        p[(a+2-s)%3]=o;
        const k=key(p);
        if(bits.has(k)&&bits.get(k)!==v)throw Error('Конфликт битов');
        bits.set(k,v);
        visits.set(k,(visits.get(k)||0)+1);
      }
    }
  });
  return bits;
}
function transform(bits,axes){
  const out=new Map();
  for(const [k,v] of bits){
    const p=k.split(',').map(Number);
    out.set(key(axes.map(a=>Math.sign(a)*p[Math.abs(a)-1])),v);
  }
  return out;
}
const value=v=>v===undefined?'пусто':String(v);
const selected=name=>document.querySelector('input[name='+name+']:checked').value;
const pretty=n=>n.toLocaleString('ru-RU');
let sponge=null,spongePainter;
let rows=32,cubeSide=63,table,models,voxels=null,paint,sharedView=false,saveTimer;
function saveCamera(){
  clearTimeout(saveTimer);
  saveTimer=setTimeout(()=>{
    params.set('camera',[yaw,pitch,zoom].join(','));
    history.replaceState(null,'','?'+params+location.hash);
  },120);
}
let joined=false,combinedModel,match='all',combination;
let folded=null,showCube=false,layer=0;
function downloadCsv(parts,filename){
  const a=document.createElement('a');
  a.href=URL.createObjectURL(new Blob(parts,{type:'text/csv'}));
  a.download=filename;a.click();setTimeout(()=>URL.revokeObjectURL(a.href),30000);
}
function setupRecovery(){
  showCube=params.get('merge')==='1';
  layer=Number(params.get('layer'))||0;
  if(![0,1,2,3].includes(layer))layer=0;
  el('compareMode').onclick=()=>{showCube=false;update()};
  el('mergeMode').onclick=()=>{showCube=true;layer=0;update()};
  for(const b of el('layers').querySelectorAll('button'))b.onclick=()=>{
    layer=Number(b.dataset.layer);update();
  };
  el('saveCube').onclick=()=>downloadCsv([folded.file],'cube-'+rows+'.csv');
  el('loadCube').onclick=()=>el('cubeFile').click();
  el('cubeFile').onchange=async e=>{
    e.stopPropagation();
    const file=e.target.files[0];e.target.value='';
    if(!file)return;
    try{
      if(file.size>2000000)throw Error('Слишком большой файл');
      const text=await file.text(),result=Reversible.decode(text);
      Reversible.verify(result,combinedModel.get(result.n).cells);
      folded={file:text,result,loaded:true};
      rows=result.n;layer=0;showCube=true;
      document.querySelector('input[name=arms][value="12"]').checked=true;
      document.querySelector('input[name=figure][value="4"]').checked=true;
      el('cubeError').textContent='';update();
    }catch(err){
      combinedModel.get(rows);el('cubeError').textContent=err.message;
    }
  };
}
function restore(n,cells,conflicts){
  if(folded?.result.n!==n){
    const file=Reversible.encode(cells),result=Reversible.decode(file);
    Reversible.verify(result,cells);
    folded={file,result,loaded:false};
    el('cubeError').textContent='';
  }
  const {result,loaded}=folded;
  voxels=Reversible.expand(result,layer);
  for(const b of el('layers').querySelectorAll('button')){
    const i=Number(b.dataset.layer);
    b.setAttribute('aria-pressed',String(i===layer));
    b.querySelector('b').textContent=pretty(i?result.counts[i-1]:result.occupied);
  }
  el('proofCount').textContent=(loaded?'Из файла · ':'')+'N = '+n+' · расхождений 0';
  el('cubeStats').textContent='В объединении '+pretty(result.ones)+' единиц и '+pretty(result.occupied-result.ones)+' нулей. Разрешено конфликтов · '+pretty(conflicts)+'.';
  el('tip').textContent=hint=layer?'Из куба восстановлена фигура '+layer+'. Наведите на клетку, чтобы увидеть тройку.':
    'Один бит на занятую клетку. Наведите на кубик, чтобы увидеть, из каких значений он получен.';
  el('legend').innerHTML='<span><b style="background:'+colors[1]+'"></b>Единица</span><span><b style="background:'+colors[0]+'"></b>Ноль</span>';
}
function describePoint(x,y,z,code){
  const digits=Combined.types[code].bits.join(' ');
  const prefix='('+[x,y,z].join(', ')+') → ';
  if(!showCube||!code)return prefix+digits;
  const bit=folded.result.cube.get(Reversible.canonical(x,y,z));
  return prefix+digits+' → '+bit+(layer?' · №'+layer+' = '+Combined.types[code].bits[layer-1]:'');
}
function inspectPoint(){
  if(!joined)return;
  const p=[...el('lookup').querySelectorAll('input')].map(i=>i.valueAsNumber);
  el('pointInfo').textContent=p.every(x=>Number.isInteger(x)&&Math.abs(x)<=Math.floor(cubeSide/2))?
    describePoint(...p,showCube?(folded.result.original.get(Reversible.canonical(...p))||0):combinedModel.lookup(...p)):'Вне куба фигуры';
}
function initializeCombined(){
  setupRecovery();
  const names=Combined.groups;
  const options=['all',...Combined.types.slice(1).map(t=>t.pattern)];
  if([...names,...options].includes(params.get('match')))match=params.get('match');
  for(const [i,name] of names.entries()){
    const b=document.createElement('button');
    b.type='button';b.dataset.match=name;
    b.style.setProperty('--tone',i?colors[Combined.color[i]]:'#e3f3fa');
    b.append(Combined.names[i],document.createElement('b'));
    b.onclick=()=>{match=name;update()};
    el('classes').append(b);
  }
  for(const value of options)el('bits').add(new Option(value,value));
  el('bits').onchange=e=>{match=e.target.value;update()};
  el('lookup').onsubmit=e=>{e.preventDefault();inspectPoint()};
  el('focusCells').onclick=()=>{
    let r=0;
    for(let i=0;i<voxels.length;i+=5)r=Math.max(r,Math.abs(voxels[i]),Math.abs(voxels[i+1]),Math.abs(voxels[i+2]));
    zoom=Math.min(512,(sponge?.side||cubeSide)/(2*r+1));schedule();saveCamera();
  };
  el('exportCells').onclick=()=>{
    const parts=[showCube?'x,y,z,bit\r\n':'x,y,z,different_axes,one_axis,antennas\r\n'];
    let part='';
    for(let i=0;i<voxels.length;i+=5){
      const b=Combined.types[voxels[i+4]].bits;
      part+=voxels[i]+','+voxels[i+1]+','+voxels[i+2]+','+(showCube?voxels[i+3]:b.join(',').replaceAll('·',''))+'\r\n';
      if(part.length>500000){parts.push(part);part=''}
    }
    parts.push(part);
    downloadCsv(parts,showCube?'expanded-'+rows+'-'+layer+'.csv':'three-N'+rows+'-'+match.replaceAll('·','_')+'.csv');
  };
}
function combine(n){
  combinedModel??=Combined.make(models,[table.cross,table.line,table.antenna]);
  combination=combinedModel.get(n);
  const {hist,cells,counts,pairs}=combination;
  if(!showCube)voxels=Combined.filter(cells,match);
  points=[];sharedView=false;
  el('count4').textContent=pretty(counts[0]);
  const group=Combined.groups.indexOf(match);
  for(const [i,b] of [...el('classes').children].entries()){
    b.setAttribute('aria-pressed',String(i===group));
    b.lastChild.textContent=pretty(counts[i]);
  }
  const options=el('bits').options;
  options[0].textContent='Все комбинации';
  for(let i=1;i<27;i++)options[i].textContent=Combined.types[i].pattern.split('').join(' ')+'　·　'+pretty(hist[i]);
  el('bits').value=group<0?match:'all';
  el('pairCounts').innerHTML=pairs.map(([same,diff],i)=>'<tr><td>'+['1 + 2','1 + 3','2 + 3'][i]+'</td><td>'+pretty(same)+'</td><td>'+pretty(diff)+'</td></tr>').join('');

  if(!showCube)el('tip').textContent=hint='Показано '+pretty(voxels.length/5)+' из '+pretty(counts[0])+'. Наведите на клетку, чтобы прочитать тройку.';
  el('legend').innerHTML=['Все три','Равная пара','Одна фигура','Конфликт'].map((name,i)=>
    '<span><b style="background:'+colors[Combined.color[i+1]]+'"></b>'+name+'</span>').join('');
  el('comparisonBox').hidden=showCube;el('restoreBox').hidden=!showCube;
  el('compareMode').setAttribute('aria-pressed',String(!showCube));
  el('mergeMode').setAttribute('aria-pressed',String(showCube));
  if(showCube)restore(n,cells,counts[4]);
  el('focusCells').disabled=el('exportCells').disabled=!voxels.length;
  if(el('sponge').checked)sponge={side:Menger.size(cubeSide),alpha:1-el('alpha').valueAsNumber/100,solid:[]};
  inspectPoint();
}
function figure(n,mode,op){
  const index=Number(selected('figure'))-1;
  el('count4').textContent='Вместе';
  if(!joined)el('paired').textContent=[
    'Фигура 1 · Чётные и нечётные части делятся по разным поперечным осям.',
    'Фигура 2 · Обе чётности делятся по одной поперечной оси каждой копии.',
    'Фигура 3 · Чётные поперёк, нечётные вдоль антенны. В каждом направлении вторая антенна повёрнута на 90°.'
  ][index];
  const fixed=!joined&&el('sponge').checked&&el('nine').checked;
  el('count3').textContent=pretty(table.antenna[fixed?3:n].occupied);
  el('count1').textContent=pretty(table.cross[fixed?5:n].occupied);
  el('count2').textContent=pretty(table.line[fixed?5:n].occupied);
  el('n').value=el('slider').value=n;
  el('prev').disabled=n===1;
  el('next').disabled=n===256;
  if(joined)return combine(n);
  const stats=[table.cross,table.line,table.antenna][index][n];
  voxels=models[index].view(n,mode,data.transforms[op].axes);
  sharedView=mode==='shared';
  points=[];
  const label=sharedView?'Общих позиций '+pretty(stats.shared)+' · конфликтов 0':
    mode==='diff'?'Все '+pretty(stats.side**3)+' позиций совпали.':'Наведите на кубик, чтобы увидеть координаты, бит и число наложений.';
  const legend=sharedView?[[3,'Две копии'],[2,'Центр · 12']]:mode==='diff'?[]:[[1,'Единица'],[0,'Ноль']];
  if(el('sponge').checked){
    const side=Menger.size(cubeSide),only=el('only').checked;
    const full=mode==='before'?voxels:models[index].build(n);
    const check=Menger.classify(full,side,only);
    sponge=full===voxels?check:Menger.classify(voxels,side,only);
    sponge.side=side;sponge.alpha=1-el('alpha').valueAsNumber/100;
    voxels=sponge.cells;
    el('fit').innerHTML='Губка · '+pretty(side)+'³ · шаг '+Math.round(Math.log(side)/Math.log(3))+
      '<br>В пустотах · <b>'+pretty(stats.occupied-check.total)+'</b>'+
      '<br>В материале · <b style="color:var(--pink)">'+pretty(check.total)+'</b>'+
      (check.total?' · нулей '+pretty(check.counts[0])+', единиц '+pretty(check.counts[1]):'');
    if(only)legend.length=0;
    if(check.total&&mode!=='diff')legend.push([2,'В материале']);
    legend.push([4,'Губка']);
  }
  summary(stats,stats.symmetries/2,stats.symmetries,0,legend,label);
  if(sponge)el('score').textContent='Симметрия сохранена';
}
function compareSix(mode,op,mask){
  voxels=null;
  const stats=data.variants[mask],visits=new Map();
  const pre=build(mask,false,visits),post=transform(pre,data.transforms[op].axes);
  points=[];
  let count=0,changed=0;
  for(const k of new Set([...pre.keys(),...post.keys()])){
    const a=pre.get(k),b=post.get(k);
    if(a!==b){
      count++;
      if(a!==undefined&&b!==undefined)changed++;
    }
    const n=visits.get(k)||0;
    const color=mode==='shared'?(n>2?2:n===2?3:undefined):mode==='diff'?(a===b?undefined:a===undefined?3:b===undefined?2:1):mode==='after'?b:a;
    if(color!==undefined)points.push({p:k.split(',').map(Number),color,text:'('+k+')　'+(mode==='shared'?'бит '+a+' · крестов '+n:value(a)+' → '+value(b))});
  }
  if(stats.mismatch[op]!==count||pre.size!==stats.zeros+stats.ones||(mode==='shared'&&points.length!==stats.shared))throw Error('Расхождение с независимой проверкой');
  const legend=mode==='shared'?[[3,'Два креста'],[2,'Центр · 6']]:mode==='diff'?[[2,'Исчезло'],[3,'Появилось']]:[[1,'Единица'],[0,'Ноль']];
  if(mode==='diff'&&changed)legend.push([1,'Смена бита']);
  const label=mode==='shared'?'Общих позиций '+stats.shared+' · конфликтов 0':mode==='diff'?'Исчезло '+(count-changed)/2+' · появилось '+(count-changed)/2+' · сменили бит '+changed:'Наведите на клетку, чтобы увидеть координаты и состояние до и после.';
  summary(stats,stats.rot,stats.all,count,legend,label);
}
function summary(stats,rot,all,count,legend,label){
  el('rot').textContent=rot+' / 24';
  el('all').textContent=all+' / 48';
  el('score').textContent=count?'Различий · '+pretty(count):'Полное совпадение';
  el('score').style.color=count?'var(--amber)':'var(--teal)';
  el('counts').textContent='Единиц '+pretty(stats.ones)+' · нулей '+pretty(stats.zeros)+' · общих клеток '+pretty(stats.shared);
  el('legend').innerHTML=legend.map(([i,name])=>'<span><b style="background:'+colors[i]+'"></b>'+name+'</span>').join('');
  el('tip').textContent=hint=label;
}
function update(persist=true){
  const mask=+el('mask').value,op=+el('axis').value,mode=selected('view');
  const paired=selected('arms')==='12',on=paired&&el('sponge').checked;
  sponge=null;
  el('overlay').hidden=!paired;
  el('extras').hidden=el('fit').hidden=!on;
  joined=paired&&selected('figure')==='4';
  document.querySelector('main').classList.toggle('joined',joined);
  el('joint').hidden=!joined;
  el('overlay').querySelector('a').href=joined?'#together':'#menger';
  if(!joined&&on&&el('nine').checked)rows=selected('figure')==='3'?3:5;
  const n=paired?rows:32;
  const antenna=paired&&selected('figure')==='3';
  cubeSide=joined||antenna?table.antenna[n].side:2*n-1;
  el('arms12').textContent=selected('figure')==='3'?'12 антенн':'12 крестов';
  el('title').textContent=joined?'Три фигуры':antenna?'Двенадцать антенн':paired?'Двенадцать крестов':'Шесть крестов';
  el('dimensions').textContent='N = '+n+'　·　'+Array(3).fill(pretty(cubeSide)).join(' × ');
  el('single').hidden=paired;
  el('comparison').hidden=!paired;
  el('paired').hidden=!paired;
  if(paired)figure(n,mode,op);
  else compareSix(mode,op,mask);
  el('rangeLink').href=antenna?'antennas.csv?v=1':'range.html?v=2&n='+n;
  el('rangeLink').textContent=antenna?'Проверка N = 1…256 · CSV':'Сравнить срезы ↗';
  el('singleLink').textContent=antenna?'Одна антенна ↗':'Один крест ↗';
  el('singleLink').href='../../mayatnik/excel-3d.html?v=1337&excelRulesOpen=1&excelMode=snakes&excelCross=1&excelMoves=0&n='+n+
      '&excelTurn='+Math.floor(Math.log2(n))+'&excelRules='+(antenna?'1X1Y':paired&&selected('figure')==='2'?'1Z1Z':'1Z1X');
  for(const k of ['sponge','nine','only']){
    if(el(k).checked)params.set(k,'1');else params.delete(k);
  }
  if(joined){
    el('singleLink').href='#together';el('singleLink').textContent='Результаты ↓';
    el('rangeLink').href='combined.csv';el('rangeLink').textContent='Все N · CSV';
    params.set('match',match);
    if(showCube){
      el('singleLink').href='#recovery';el('rangeLink').href='recovery.csv';
      el('title').textContent=layer?'Восстановлена фигура '+layer:'Каркас Зеркалиуса';
    }
  }else params.delete('match');
  if(joined&&showCube){params.set('merge','1');params.set('layer',layer)}
  else{params.delete('merge');params.delete('layer')}
  el('minimum').href='minimum.html?v=1&n='+rows;
  params.set('v','13');params.set('arms',paired?'12':'6');
  params.set('figure',selected('figure'));params.set('n',rows);
  params.set('m',mask+1);params.set('op',op);params.set('view',mode);
  if(persist)history.replaceState(null,'','?'+params+location.hash);
  schedule();
}
function draw(){
  frame=0;
  const {width:w,height:h}=canvas.getBoundingClientRect(),d=Math.min(2,devicePixelRatio);
  canvas.width=Math.round(w*d);canvas.height=Math.round(h*d);
  ctx.setTransform(d,0,0,d,0,0);
  const c=Math.cos(yaw),s=Math.sin(yaw),u=Math.cos(pitch),v=Math.sin(pitch);
  const axes=[[c,s*v,-s*u],[s,-c*v,c*u],[0,-u,-v]];
  const extent=i=>axes.reduce((n,b)=>n+Math.abs(b[i]),0);
  const side=sponge?.side||cubeSide,half=side/2;
  const scale=zoom*Math.min((w-48)/extent(0),(h-48)/extent(1))/side;
  const project=([x,y,z])=>[w/2+(x*c+y*s)*scale,h/2+((x*s-y*c)*v-z*u)*scale,(-x*s+y*c)*u-z*v];
  const path=(pts,close=false)=>{
    ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);if(close)ctx.closePath();ctx.stroke();
  };
  ctx.strokeStyle='#335364';ctx.lineWidth=1;
  for(let i=0;i<3;i++)for(const a of [-half,half])for(const b of [-half,half]){
    const p=[a,b];p.splice(i,0,-half);
    const start=project(p);p[i]=half;path([start,project(p)]);
  }
  const faces=[];
  if(voxels){
    hits=[];
    if(sponge){
      spongePainter??=voxelPainter(true);
      spongePainter(ctx,w,h,d,scale,axes,voxels,sharedView,side,sponge);
    }else if(voxels.length){
      if(!paint){
        try{paint=voxelPainter()}
        catch(error){console.warn('Резервная отрисовка',error);paint=voxelPainter(true)}
      }
      paint(ctx,w,h,d,scale,axes,voxels,sharedView,side);
    }
  }else drawSix(axes,scale,faces,project,d,w,h);
  ctx.setTransform(d,0,0,d,0,0);
  for(let i=0;i<3;i++)for(const sign of [-1,1]){
    const p=[0,0,0];p[i]=sign*(half+15/scale);
    const [x,y]=project(p);
    ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 13px monospace';
    ctx.strokeStyle='#06131d';ctx.lineWidth=4;
    const label=(sign>0?'+':'−')+'XYZ'[i];
    ctx.strokeText(label,x,y);ctx.fillStyle='#e4f5ff';ctx.fillText(label,x,y);
  }
  if(!(voxels||hits).length){
    ctx.fillStyle='#70ead8';ctx.font='bold 20px system-ui';ctx.fillText(joined?'Нет таких клеток':sponge&&el('only').checked&&selected('view')!=='diff'?'В материале · 0':'0 различий',w/2,h/2);
  }
  const route=new URLSearchParams({v:1,n:selected('arms')==='12'?rows:32,mode:joined?(showCube?String(layer||4):'all'):selected('figure'),match,menger:Number(!!sponge),fade:el('alpha').value,from:[yaw,pitch,scale/Math.min(w,h)].join(',')});
  el('space').hidden=!voxels;
  el('space').href='space.html?'+route;
  canvas.onpointermove=e=>{
    if(drag){
      yaw+=(e.clientX-drag.x)*.009;pitch+=(e.clientY-drag.y)*.009;
      drag={x:e.clientX,y:e.clientY};schedule();saveCamera();return;
    }
    if(voxels){
      const i=pickVoxel(voxels,axes,(e.offsetX-w/2)/scale,(e.offsetY-h/2)/scale,scale,w,h);
      el('tip').textContent=i<0?hint:joined?describePoint(voxels[i],voxels[i+1],voxels[i+2],voxels[i+4]):'('+voxels.subarray(i,i+3).join(', ')+') · бит '+voxels[i+3]+' · копий '+voxels[i+4]+(sponge?(sponge.solid[i/5]?' · в материале':' · в пустоте'):'');
      return;
    }
    for(let i=hits.length-1;i>=0;i--){
      const {q:[x,y],text}=hits[i],dx=e.offsetX-x,dy=e.offsetY-y;
      if(Math.abs(dx)>scale||Math.abs(dy)>scale)continue;
      if(faces.some(({f})=>ctx.isPointInPath(f,dx*d,dy*d))){el('tip').textContent=text;return}
    }
    el('tip').textContent=hint;
  };
}
function drawSix(axes,scale,faces,project,d,w,h){
  // Глубина возрастает от зрителя. У каждой клетки рисуем только обращённые к нему грани.
  axes.forEach((axis,i)=>{
    if(Math.abs(axis[2])<1e-10)return;
    const a=axes[(i+1)%3],b=axes[(i+2)%3],sign=-Math.sign(axis[2]);
    const f=new Path2D();
    for(const [dx,dy] of [[1,1],[-1,1],[-1,-1],[1,-1]]){
      const at=j=>(axis[j]*sign+a[j]*dx+b[j]*dy)*scale/2;
      f.lineTo(at(0),at(1));
    }
    f.closePath();
    faces.push({f,shade:[.13,.32,0][i]});
  });
  hits=points.map(p=>({...p,q:project(p.p)})).sort((a,b)=>b.q[2]-a.q[2]);
  ctx.strokeStyle='#04101c';ctx.lineWidth=Math.min(.62,scale*.09);
  for(const {q:[x,y],color} of hits){
    if(x<-scale||x>w+scale||y<-scale||y>h+scale)continue;
    ctx.setTransform(d,0,0,d,d*x,d*y);
    for(const {f,shade} of faces){
      ctx.fillStyle=colors[color];ctx.fill(f);
      if(shade){ctx.fillStyle='rgba(0,12,24,'+shade+')';ctx.fill(f)}
      ctx.stroke(f);
    }
  }
}
function slice(bits,id){
  const t=el(id);
  for(let z=2;z>=-2;z--){
    const row=t.insertRow();
    for(let y=-2;y<=2;y++){
      const v=bits.get(key([2,y,z])),td=row.insertCell();
      td.title='(2,'+y+','+z+') · '+value(v);
      if(v!==undefined){td.className=v?'one':'zero';td.textContent=v}
    }
  }
}
function init([result,stats,antennas]){
  data=result;
  table=CrossGeometry.table(stats);
  table.antenna=CrossGeometry.table(antennas).antenna;
  models=[CrossGeometry.make(false,table.cross),CrossGeometry.make(true,table.line),CrossGeometry.make(false,table.antenna,true)];
  const mask=el('mask'),axis=el('axis');
  data.variants.forEach(({mask:m,rot})=>{
    const code=data.dirs.map((_,i)=>'XYZ'[((i>>1)+1+((m>>i)&1))%3]).join('').match(/../g).join(' ');
    mask.add(new Option('№ '+(m+1)+'　'+code+'　· '+rot+'/24',m));
  });
  const label=a=>(a<0?'−':'')+'XYZ'[Math.abs(a)-1];
  const names={'1,2,3':'Исходное положение','1,-3,2':'90° вокруг X','3,2,-1':'90° вокруг Y','-2,1,3':'90° вокруг Z','2,3,1':'120° по диагонали','1,-2,-3':'180° вокруг X','-1,-2,-3':'Инверсия центра'};
  for(const det of [1,-1]){
    const group=document.createElement('optgroup');group.label=det===1?'Повороты':'Смена ориентации';axis.append(group);
    data.transforms.forEach(({axes,det:d},i)=>{
      if(det===d)group.append(new Option((names[key(axes)]||'')+' ('+axes.map(label).join(', ')+')',i));
    });
  }
  const num=(k,def,min,max)=>params.has(k)&&Number.isInteger(+params.get(k))&&+params.get(k)>=min&&+params.get(k)<=max?+params.get(k):def;
  // Старые ссылки на одну из 64 сборок сохраняют режим шести крестов.
  const legacy=params.get('v')==='1'||params.has('m');
  const paired=params.has('arms')?params.get('arms')==='12':!legacy;
  document.querySelector('input[name=arms][value="'+(paired?12:6)+'"]').checked=true;
  mask.value=num('m',1,1,64)-1;
  rows=num('n',32,1,256);
  document.querySelector('input[name=figure][value="'+num('figure',1,1,4)+'"]').checked=true;
  for(const id of ['sponge','nine','only'])el(id).checked=params.get(id)==='1';
  el('alpha').value=num('transparency',62,0,100);
  el('alphaValue').textContent=el('alpha').value+'%';
  el('alpha').oninput=()=>{
    const t=el('alpha').valueAsNumber;
    el('alphaValue').textContent=t+'%';
    if(sponge)sponge.alpha=1-t/100;
    params.set('transparency',t);saveCamera();schedule();
  };
  el('overlay').onchange=e=>{if(e.target.id!=='alpha')update()};
  initializeCombined();
  let queued=0;
  function setRows(x,persist=true){
    cancelAnimationFrame(queued);queued=0;
    if(Number.isInteger(x)&&x!==rows)el('nine').checked=false;
    if(Number.isInteger(x))rows=Math.max(1,Math.min(256,x));
    update(persist);
  }
  el('comparison').onchange=e=>{
    if(e.target.name==='figure'){cancelAnimationFrame(queued);queued=0;update()}
    else if(e.target.id==='n'||e.target.id==='slider')setRows(e.target.valueAsNumber);
  };
  el('n').onkeydown=e=>{if(e.key==='Enter')e.target.blur()};
  el('slider').oninput=e=>{
    el('n').value=e.target.value;
    if(!queued)queued=requestAnimationFrame(()=>setRows(el('slider').valueAsNumber,false));
  };
  el('prev').onclick=()=>setRows(rows-1);
  el('next').onclick=()=>setRows(rows+1);
  axis.value=num('op',data.transforms.findIndex(t=>key(t.axes)==='1,-3,2'),0,47);
  if(modes.includes(params.get('view')))document.querySelector('[value="'+params.get('view')+'"][name=view]').checked=true;
  const pre=build(0);
  slice(pre,'before');slice(build(0,true),'after');
  el('home').onclick=()=>{home();saveCamera()};
  function resize(factor){zoom=Math.min(512,Math.max(.5,zoom*factor));schedule();saveCamera()}
  el('in').onclick=()=>resize(1.25);el('out').onclick=()=>resize(.8);
  canvas.onwheel=e=>{e.preventDefault();resize(e.deltaY<0?1.1:1/1.1)};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY}};
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();saveCamera();
    yaw+=(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*.1;
    pitch+=(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*.1;schedule();
  };
  document.querySelector('aside').onchange=()=>update();
  new ResizeObserver(schedule).observe(canvas);
  home();
  const view=(params.get('camera')||'').split(',').map(Number);
  if(view.length===3&&view.every(Number.isFinite)&&view[2]>=.5&&view[2]<=512)[yaw,pitch,zoom]=view;
  update();
}
Promise.all([fetch('results.json?v=2').then(r=>r.json()),fetch('range.csv?v=1').then(r=>r.text()),fetch('antennas.csv?v=1').then(r=>r.text())]).then(init).catch(e=>{el('score').textContent='Ошибка загрузки';console.error(e)});
