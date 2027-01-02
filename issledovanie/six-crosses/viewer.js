'use strict';
const el=id=>document.getElementById(id);
const canvas=el('cube'),ctx=canvas.getContext('2d');
const params=new URLSearchParams(location.search);
const colors=['#6ca0c8','#71e6d9','#ff8191','#ffc273'];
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
function update(){
  const mask=+el('mask').value,op=+el('axis').value;
  const mode=document.querySelector('input[name=view]:checked').value;
  const paired=document.querySelector('input[name=arms]:checked').value==='12';
  el('title').textContent=paired?'Двенадцать крестов':'Шесть крестов';
  el('single').hidden=paired;
  el('paired').hidden=!paired;
  const stats=paired?data.twelve:data.variants[mask],visits=new Map();
  const pre=build(mask,paired,visits),post=transform(pre,data.transforms[op].axes);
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
  el('rot').textContent=stats.rot+' / 24';
  el('all').textContent=stats.all+' / 48';
  el('score').textContent=count?'Различий · '+count:'Полное совпадение';
  el('score').style.color=count?'var(--amber)':'var(--teal)';
  el('counts').textContent='Единиц '+stats.ones+' · нулей '+stats.zeros+' · общих клеток '+stats.shared;
  const legend=mode==='shared'?[[3,'Два креста'],[2,'Центр · '+(paired?12:6)]]:mode==='diff'?[[2,'Исчезло'],[3,'Появилось']]:[[1,'Единица'],[0,'Ноль']];
  if(mode==='diff'&&changed)legend.push([1,'Смена бита']);
  el('legend').innerHTML=legend.map(([i,label])=>'<span><b style="background:'+colors[i]+'"></b>'+label+'</span>').join('');
  hint=mode==='shared'?'Общих позиций '+stats.shared+' · конфликтов 0':mode==='diff'?'Исчезло '+(count-changed)/2+' · появилось '+(count-changed)/2+' · сменили бит '+changed:'Наведите на клетку, чтобы увидеть координаты и состояние до и после.';
  el('tip').textContent=hint;
  params.set('arms',paired?'12':'6');
  params.set('m',mask+1);params.set('op',op);params.set('view',mode);
  history.replaceState(null,'','?'+params+location.hash);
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
  const scale=zoom*Math.min((w-48)/extent(0),(h-48)/extent(1))/63;
  const project=([x,y,z])=>[w/2+(x*c+y*s)*scale,h/2+((x*s-y*c)*v-z*u)*scale,(-x*s+y*c)*u-z*v];
  const path=(pts,close=false)=>{
    ctx.beginPath();for(const [x,y] of pts)ctx.lineTo(x,y);if(close)ctx.closePath();ctx.stroke();
  };
  ctx.strokeStyle='#335364';ctx.lineWidth=1;
  for(let i=0;i<3;i++)for(const a of [-31.5,31.5])for(const b of [-31.5,31.5]){
    const p=[a,b];p.splice(i,0,-31.5);
    const start=project(p);p[i]=31.5;path([start,project(p)]);
  }
  // Глубина возрастает от зрителя. У каждой клетки рисуем только обращённые к нему грани.
  const faces=[];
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
  ctx.setTransform(d,0,0,d,0,0);
  ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 13px monospace';
  for(let i=0;i<3;i++)for(const sign of [-1,1]){
    const p=[0,0,0];p[i]=sign*35;
    const [x,y]=project(p);
    ctx.strokeStyle='#06131d';ctx.lineWidth=4;
    const label=(sign>0?'+':'−')+'XYZ'[i];
    ctx.strokeText(label,x,y);ctx.fillStyle='#e4f5ff';ctx.fillText(label,x,y);
  }
  if(!hits.length){
    ctx.fillStyle='#70ead8';ctx.font='bold 20px system-ui';ctx.fillText('0 различий',w/2,h/2);
  }
  canvas.onpointermove=e=>{
    if(drag){
      yaw+=(e.clientX-drag.x)*.009;pitch+=(e.clientY-drag.y)*.009;
      drag={x:e.clientX,y:e.clientY};schedule();return;
    }
    for(let i=hits.length-1;i>=0;i--){
      const {q:[x,y],text}=hits[i],dx=e.offsetX-x,dy=e.offsetY-y;
      if(Math.abs(dx)>scale||Math.abs(dy)>scale)continue;
      if(faces.some(({f})=>ctx.isPointInPath(f,dx*d,dy*d))){el('tip').textContent=text;return}
    }
    el('tip').textContent=hint;
  };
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
function init(result){
  data=result;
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
  axis.value=num('op',data.transforms.findIndex(t=>key(t.axes)==='1,-3,2'),0,47);
  if(modes.includes(params.get('view')))document.querySelector('[value="'+params.get('view')+'"][name=view]').checked=true;
  const pre=build(0);
  slice(pre,'before');slice(build(0,true),'after');
  el('home').onclick=home;
  function resize(factor){zoom=Math.min(9,Math.max(.5,zoom*factor));schedule()}
  el('in').onclick=()=>resize(1.25);el('out').onclick=()=>resize(.8);
  canvas.onwheel=e=>{e.preventDefault();resize(e.deltaY<0?1.1:1/1.1)};
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY}};
  canvas.onlostpointercapture=()=>{drag=null};
  canvas.onkeydown=e=>{
    if(!['ArrowLeft','ArrowRight','ArrowUp','ArrowDown'].includes(e.key))return;
    e.preventDefault();
    yaw+=(Number(e.key==='ArrowRight')-Number(e.key==='ArrowLeft'))*.1;
    pitch+=(Number(e.key==='ArrowDown')-Number(e.key==='ArrowUp'))*.1;schedule();
  };
  document.querySelector('aside').onchange=update;
  new ResizeObserver(schedule).observe(canvas);
  home();update();
}
fetch('results.json?v=2').then(r=>r.json()).then(init).catch(e=>{el('score').textContent='Ошибка загрузки';console.error(e)});
