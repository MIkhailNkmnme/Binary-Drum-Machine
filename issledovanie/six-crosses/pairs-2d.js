'use strict';
(()=>{
  const $=id=>document.getElementById(id),canvas=$('field'),ctx=canvas.getContext('2d');
  const axes='XYZ',m=AxisPairs,rev=Reversible,fmt=n=>n.toLocaleString('ru-RU');
  let base,r,axis,ds=[],cap=0,selected=0,lines,back,dirty=true,points=[],zoom=1,dx=0,dy=0,view;
  const plane=()=>$('plane').value,layer=()=>$('layer').value;
  const slot=()=>({name:axes[selected%3],d:ds[Math.floor(selected/3)]});
  function fit(){zoom=1;dx=dy=0;paint()}
  function showPair(i){
    if(i<0||i>=cap)return;
    selected=i;
    const {name}=slot();
    if(!plane().includes(name))$('plane').value=name==='Y'?'XY':'XZ';
    if(layer()!=='4'){$('layer').value='4';dirty=true}
    zoom=1;dx=dy=0;
    details();paint();
  }
  // Срез проходит через (0,0,0). Исходные фигуры инвариантны к
  // перестановкам осей, ориентированные пары накладываем после среза.
  function project(){
    const f=Number(layer()),cells=rev.expand(layer()==='after'?back.base:base,f>=1&&f<=3?f:0);
    points=[];
    for(let j=0;j<cells.length;j+=5)if(cells[j+2]===0)points.push(cells[j],cells[j+1],cells[j+3]);
    dirty=false;
  }
  function paint(){
    if(!base||!back)return;
    if(dirty)project();
    const w=canvas.clientWidth,h=canvas.clientHeight,dpr=window.devicePixelRatio||1;
    canvas.width=Math.round(w*dpr);canvas.height=Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    const scale=Math.min(39,(Math.min(w,h)-42)/(2*r+1))*zoom;
    const ox=w/2+dx,oy=h/2+dy;
    view={ox,oy,scale};
    const [u,v]=plane(),{name,d}=slot();
    $('slice').textContent=[...axes].find(a=>a!==u&&a!==v)+' = 0';
    const span=scale*(r+.5);
    ctx.fillStyle='#0a1d29';ctx.fillRect(ox-span,oy-span,2*span,2*span);
    ctx.strokeStyle='#234251';ctx.lineWidth=1;
    ctx.beginPath();ctx.moveTo(ox-span,oy);ctx.lineTo(ox+span,oy);ctx.moveTo(ox,oy-span);ctx.lineTo(ox,oy+span);ctx.stroke();
    ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold '+Math.max(10,Math.min(22,scale*.68))+'px Consolas, monospace';
    const side=scale>=6?scale-1:Math.max(1,scale);
    function tile(x,y,b,extra,active){
      const px=ox+scale*x,py=oy-scale*y;
      if(px< -side||py< -side||px>w+side||py>h+side)return;
      const empty=b==='.',fill=empty?'#112632':extra?(extra<0?'#73ecda':'#ffcf7d'):b?'#89c9ed':'#24455a';
      ctx.fillStyle=fill;ctx.fillRect(px-side/2,py-side/2,side,side);
      if(empty&&side>=4){
        ctx.strokeStyle='#68899c';ctx.setLineDash([2,2]);ctx.strokeRect(px-side/2,py-side/2,side,side);ctx.setLineDash([]);
      }
      if(scale>=10){
        ctx.fillStyle=empty||(!b&&!extra)?'#bee9ff':'#072134';
        ctx.fillText(empty?'·':String(b),px,py+.4);
      }
      if(!x&&!y){ctx.fillStyle='#fc78b6';ctx.fillRect(px-side/2,py+side/2-3,side,3)}
      if(active){
        const edge=Math.max(7,side+2);
        ctx.strokeStyle='#fff';ctx.lineWidth=2;ctx.strokeRect(px-edge/2,py-edge/2,edge,edge);ctx.lineWidth=1;
      }
    }
    for(let j=0;j<points.length;j+=3)tile(points[j],points[j+1],points[j+2],0,false);
    if(!['1','2','3'].includes(layer())){
      for(const a of plane())for(const dist of ds)for(const sign of [-1,1]){
        const c=layer()==='4'?lines[axes.indexOf(a)][r+sign*dist]:'.';
        tile(a===u?sign*dist:0,a===v?sign*dist:0,c,sign,dist===d&&name===a);
      }
    }
    ctx.font='bold 13px Consolas,monospace';ctx.fillStyle='#cbe3f1';
    for(const s of [-1,1]){
      const prefix=s===1?'+':'−';
      ctx.fillText(prefix+u,ox+s*(span+11),oy);ctx.fillText(prefix+v,ox,oy-s*(span+11));
    }
    $('coord').textContent=scale<1?'Обзор · увеличьте срез':(2*r+1)+' × '+(2*r+1);
  }
  function details(){
    const matrix=$('matrix'),trace=$('trace');
    matrix.replaceChildren();trace.replaceChildren();
    $('picker').hidden=!cap;$('focus').disabled=!cap;
    if(!cap){matrix.textContent='На осях пока нет пустот. Первые пары появляются при N = 6.';return}
    const {name,d}=slot(),a=axes.indexOf(name),row=lines[a],lo=row[r-d],hi=row[r+d];
    $('index').max=cap;$('index').value=selected+1;
    $('detail').textContent=name+'(−'+d+') '+(lo==='.'?'·':lo)+'   '+name+'(+'+d+') '+(hi==='.'?'· → пусто':hi+' → '+hi);
    const table=document.createElement('table'),head=table.insertRow();
    for(const title of ['±d','X','Y','Z'])head.appendChild(document.createElement('th')).textContent=title;
    const start=Math.max(0,Math.min(ds.length-4,Math.floor(selected/3)-1));
    for(let j=start;j<Math.min(ds.length,start+4);j++){
      const tr=table.insertRow(),dist=ds[j];
      tr.insertCell().textContent=dist;
      for(let k=0;k<3;k++){
        const td=tr.insertCell(),i=3*j+k;
        td.dataset.i=i;td.tabIndex=0;
        td.setAttribute('role','button');td.setAttribute('aria-label','Бит '+(i+1)+' на оси '+axes[k]+' ±'+dist);
        if(selected===i)td.className='active';
        td.appendChild(document.createElement('em')).textContent=i+1;
        const pair=td.appendChild(document.createElement('span'));pair.className='pair';
        for(const sign of [-1,1]){
          const b=lines[k][r+sign*dist],cell=pair.appendChild(document.createElement('i'));
          cell.textContent=b==='.'?'·':b;cell.className=b==='.'?'hole':sign<0?'neg':'pos';
        }
        td.onclick=()=>showPair(i);
        td.onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();showPair(i)}};
      }
    }
    matrix.append(table);
    const indexes=[];
    if(r<=11)for(let i=-r;i<=r;i++)indexes.push(i);
    else{
      const start=Math.max(1,Math.min(d-4,r-8));
      for(let i=start+8;i>=start;i--)indexes.push(-i);
      indexes.push(null,0,null);
      for(let i=start;i<=start+8;i++)indexes.push(i);
    }
    for(const [title,s] of [[name+' до',axis],['Запись',row],['Возврат',back.axis]]){
      const strip=trace.appendChild(document.createElement('div'));strip.className='strip';
      strip.appendChild(document.createElement('span')).textContent=title;
      for(const i of indexes){
        const t=strip.appendChild(document.createElement('span'));
        if(i===null){t.className='tile gap';t.textContent='…';continue}
        const b=s[r+i];
        t.title=name+' = '+i;t.textContent=b==='.'?'·':b;
        t.className='tile '+(b==='.'?'hole':axis[r+i]==='.'?(i<0?'neg':'pos'):b==='1'?'one':'zero')+(Math.abs(i)===d?' active':'')+(i===0?' center':'');
      }
    }
  }
  function update(reset=false,follow=false){
    $('error').textContent='';
    const n=Number($('n').value);
    if(!Number.isInteger(n)||n<1||n>256){$('error').textContent='Введите целое N от 1 до 256. Показан предыдущий срез.';$('save').hidden=true;return}
    if(base?.n!==n){
      base=rev.decodeRay(RayMinimum.ray(n));r=base.radius;axis=m.layout(base);ds=[];
      for(let d=1;d<=r;d++)if(axis[r+d]==='.')ds.push(d);
      cap=ds.length*3;dirty=true;zoom=1;dx=dy=0;selected=axes.indexOf(plane()[0]);
      $('size').value=n;
      const s=2*r+1;
      $('sideBits').textContent='(сторона куба — '+fmt(s)+(s%10===3&&s%100!==13?' бита)':' бит)');
      $('sideBits').title='После заполнения. До записи на оси занято '+fmt(s-2*ds.length)+' из '+fmt(s)+' позиций.';$('back').href='axis-pairs.html?v=2&n='+n;
      $('volume').href='volume.html?v=4&n='+n;
      history.replaceState(null,'','?v=2&n='+n);
    }
    const bits=$('bits').value;
    const bad=/[^01]/.test(bits)?'Вводите только 0 и 1':bits.length>cap?'Для сообщения не хватает '+(bits.length-cap)+' бит. Запись приостановлена.':'';
    $('error').textContent=bad;
    const len=bad?0:bits.length;
    $('limit').textContent='до '+fmt(cap)+' бит';
    $('step').max=len;if(reset)$('step').value=len;
    const k=Math.min(len,Number($('step').value));
    if(follow){selected=Math.max(0,k-1);if(layer()!=='4'){$('layer').value='4';dirty=true}}
    $('progress').textContent=k+' / '+len;
    $('prev').disabled=k===0;$('next').disabled=k===len;
    const file=m.encode(axis,bits.slice(0,k));lines=file.split('\n');back=m.restore(file);
    if(back.axis!==axis||back.bits!==bits.slice(0,k)||back.base.n!==n)throw Error('Расхождение при чтении');
    $('save').href='data:text/plain;charset=utf-8,'+encodeURIComponent(file);$('save').hidden=!!bad;
    $('out').textContent=back.bits||'—';
    $('verify').textContent=bad?'Показана исходная фигура без записи.':'Из трёх осей восстановлено N = '+back.base.n+'. Ось и записанные биты совпали.';
    if(follow&&!plane().includes(slot().name))$('plane').value=slot().name==='Y'?'XY':'XZ';
    details();paint();
  }
  $('layer').onchange=()=>{dirty=true;fit()};
  $('plane').onchange=()=>{
    if(!plane().includes(slot().name))selected=3*Math.floor(selected/3)+axes.indexOf(plane()[0]);
    details();fit();
  };
  $('size').oninput=()=>{$('n').value=$('size').value;update(true)};
  $('n').oninput=$('bits').oninput=()=>update(true);
  $('step').oninput=()=>{zoom=1;dx=dy=0;update(false,true)};
  for(const [id,delta] of [['prev',-1],['next',1]])$(id).onclick=()=>{
    $('step').value=Number($('step').value)+delta;$('step').oninput();
  };
  $('index').onchange=()=>{const i=Number($('index').value)-1;if(Number.isInteger(i)&&i>=0&&i<cap)showPair(i);else $('index').value=selected+1};
  $('fit').onclick=fit;
  $('focus').onclick=()=>{
    showPair(selected);
    const {name,d}=slot();
    zoom=28/view.scale;dx=plane()[0]===name?-28*d:0;dy=plane()[1]===name?28*d:0;paint();
  };
  function load(n,bits){
    $('n').value=n;$('bits').value=bits;$('layer').value='4';$('plane').value='XY';
    selected=0;dirty=true;zoom=1;dx=dy=0;update(true);
  }
  $('demo').onclick=()=>load(6,'100110');
  $('open').onkeydown=e=>{if(e.key==='Enter'||e.key===' '){e.preventDefault();$('file').click()}};
  $('file').onchange=async()=>{
    const f=$('file').files[0];$('file').value='';if(!f)return;
    try{
      if(f.size>40000)throw Error('Файл слишком большой');
      const read=m.restore(await f.text());load(read.base.n,read.bits);
    }catch(e){$('error').textContent=e.message}
  };
  let drag;
  canvas.onpointerdown=e=>{canvas.setPointerCapture(e.pointerId);drag={x:e.clientX,y:e.clientY,dx,dy}};
  canvas.onpointermove=e=>{
    if(drag){dx=drag.dx+e.clientX-drag.x;dy=drag.dy+e.clientY-drag.y;paint();return}
    const [x,y]=locate(e);
    if(Math.max(Math.abs(x),Math.abs(y))<=r)$('coord').textContent=plane()[0]+' = '+x+'   '+plane()[1]+' = '+y;
  };
  function locate(e){return [Math.round((e.offsetX-view.ox)/view.scale),Math.round((view.oy-e.offsetY)/view.scale)]}
  canvas.onpointercancel=()=>{drag=null};
  canvas.onpointerup=e=>{
    const tap=drag&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4;drag=null;
    if(!tap||layer()!=='4')return;
    const [x,y]=locate(e);if(x&&y)return;
    const j=ds.indexOf(Math.abs(x||y));if(j<0)return;
    selected=3*j+axes.indexOf(plane()[x?0:1]);details();paint();
  };
  canvas.onwheel=e=>{
    e.preventDefault();
    const ratio=Math.max(1/zoom,Math.min(64/view.scale,Math.exp(-e.deltaY*.002)));
    dx+=(e.offsetX-view.ox)*(1-ratio);dy+=(e.offsetY-view.oy)*(1-ratio);zoom*=ratio;paint();
  };
  new ResizeObserver(fit).observe(canvas);
  const n=Number(new URLSearchParams(location.search).get('n')||6);
  if(location.hash==='#transfer'){
    try{
      const file=sessionStorage.getItem('pairs-2d-transfer');
      sessionStorage.removeItem('pairs-2d-transfer');
      if(!file)throw Error('Откройте TXT с осями для загрузки сообщения.');
      const read=m.restore(file);load(read.base.n,read.bits);
    }catch(err){load(6,'100110');$('error').textContent='Показан пример. '+err.message}
  }else load(n>=1&&n<=256&&Number.isInteger(n)?n:6,n<6?'':n>=10?'1001100':'100110');
})();
