'use strict';
// Черновик живёт только в диалоге. В историю попадает одно применение.
(()=>{
  const dlg=$('partsDialog'), canvas=$('partGrid'), ctx=canvas.getContext('2d');
  let kind, drawing, w,h, data, brush, points, ox,oy, scale, stroke;
  const undo=[], scroll=$('gridScroll');
  let pan=false;
  function panMode(on) {
    pan=on;
    selected($('partPan'),pan);
    canvas.style.cursor=pan?'grab':'crosshair';
  }
  $('partPan').onclick=()=>panMode(!pan);
  function error(text='') { $('partError').textContent=text; }
  function open(type,title) {
    stop();
    kind=type;
    drawing=type==='draw'||type==='edit';
    stroke=null;
    panMode(false);
    error();
    $('partsTitle').textContent=title;
    $('drawTools').hidden=!drawing;
    $('groupTools').hidden=type!=='group';
    $('editGrid').hidden=type==='group';
    $('routeTools').hidden=$('routePreview').hidden=type!=='route';
    $('routeRemove').hidden=type!=='route'||!layer().route;
    $('partsApply').disabled=false;
    $('partReadout').textContent='';
    dlg.showModal();
  }
  function fit(){
    scale=clamp(Math.floor(Math.min(($('gridScroll').clientWidth-4)/w,($('gridScroll').clientHeight-4)/h)),1,46);
    renderGrid();
  }
  function cell(e) {
    const rect=canvas.getBoundingClientRect();
    return [clamp(Math.floor((e.clientX-rect.left)/scale),0,w-1),
      clamp(Math.floor((e.clientY-rect.top)/scale),0,h-1)];
  }
  function dot(x,y,color,radius){
    ctx.fillStyle=color;
    ctx.beginPath();
    ctx.arc((x+ox+.5)*scale,(y+oy+.5)*scale,radius,0,Math.PI*2);
    ctx.fill();
  }
  function paint(x,y) {
    const bit=data[y*w+x], gap=scale>=6?1:0;
    ctx.fillStyle=bit===1?'#77e1d6':bit===0?'#ffc269':'#0a121b';
    ctx.fillRect(x*scale,y*scale,scale-gap,scale-gap);
    if(bit>=0 && scale>=12){
      ctx.fillStyle='#101920';
      ctx.fillText(String(bit),(x+.5)*scale,(y+.5)*scale);
    }
  }
  function renderGrid(){
    const max=Math.max(1,Math.min(64,Math.floor(4096/Math.max(w,h))));
    scale=clamp(scale,1,max);
    $('partLess').disabled=scale===1;
    const fits=w*scale<=scroll.clientWidth && h*scale<=scroll.clientHeight;
    $('partPan').disabled=fits;
    if (fits && pan) panMode(false);
    $('partMore').disabled=scale===max;
    const W=w*scale,H=h*scale;
    if(canvas.width!==W) canvas.width=W;
    if(canvas.height!==H) canvas.height=H;
    ctx.fillStyle='#0a121b';
    ctx.fillRect(0,0,W,H);
    if(scale>=6){
      ctx.fillStyle='#314651';
      for(let x=scale-1;x<W;x+=scale) ctx.fillRect(x,0,1,H);
      for(let y=scale-1;y<H;y+=scale) ctx.fillRect(0,y,W,1);
    }
    if(drawing){
      ctx.font=Math.min(24,scale-3)+'px monospace';
      ctx.textAlign='center';ctx.textBaseline='middle';
      for(let i=0;i<data.length;i++) if(data[i]>=0) paint(i%w,Math.floor(i/w));
      $('partUndo').disabled=!undo.length;
      $('partW').value=w;$('partH').value=h;
      $('partReadout').textContent=w+' × '+h+' · '+scale+' пикс./кл.';
    } else {
      ctx.fillStyle='#436474';
      ctx.fillRect(0,(oy+.5)*scale,W,1);ctx.fillRect((ox+.5)*scale,0,1,H);
      const mode=$('routeMode').value, plan=Phases.routePlan({mode,points});
      const end=plan.period||plan.length;
      const seek=$('routeSeek');
      seek.max=end;
      const k=+seek.value;
      const [x,y]=plan.at(k);
      $('routeInfo').textContent='Шаг '+k+' / '+end+' · '+x+', '+y;
      $('partReadout').textContent=plan.period?'Период '+end*layer().hold+' ход.':'Стоп на кадре '+(end*layer().hold+1);
      $('pointUndo').disabled=points.length<2;
      $('partsApply').disabled=points.length<2;
      ctx.strokeStyle='#77e1d6';ctx.lineWidth=1.5;ctx.beginPath();
      for (const [u,v] of points) ctx.lineTo((ox+u+.5)*scale,(oy+v+.5)*scale);
      if(mode==='loop') ctx.closePath();
      ctx.stroke();
      for(const [u,v] of points) dot(u,v,'#77e1d6',3);
      dot(0,0,'#ffc269',5);
      dot(x,y,'#fff',3.5);
    }
  }
  function choose(b) {
    brush=b;
    for(const el of document.querySelectorAll('[data-brush]')) selected(el,'.01'.indexOf(el.dataset.brush)-1===brush);
  }
  for(const el of document.querySelectorAll('[data-brush]')) el.onclick=()=>choose('.01'.indexOf(el.dataset.brush)-1);
  function backup(){
    undo.push({w,h,data:data.slice()});
    if(undo.length>32) undo.shift();
    $('partUndo').disabled=false;
  }
  function draw(snap) {
    open(snap?'edit':'draw',snap?'Рисунок · слой '+(project.active+1):'Новая деталь');
    w=snap?.w??9; h=snap?.h??Math.min(project.n,9);
    data=snap?Int8Array.from(snap.data,c=>'.01'.indexOf(c)-1):new Int8Array(w*h).fill(-1);
    undo.length=0;
    choose(1);
    fit();
  }
  $('newPart').onclick=()=>draw();
  $('editPart').onclick=()=>draw(layer().phase.snap);
  $('partClear').onclick=()=>{backup();data.fill(-1);renderGrid();};
  $('partUndo').onclick=()=>{
    if(!undo.length) return;
    ({w,h,data}=undo.pop()); fit(); error();
  };
  $('resizePart').onclick=()=>{
    const x=$('partW').valueAsNumber,y=$('partH').valueAsNumber;
    if(![x,y].every(n=>Number.isInteger(n)&&n>0&&n<=1024)) return error('Задайте размеры от 1 до 1024 клеток');
    if(w===x && h===y) return;
    backup();
    const next=new Int8Array(x*y).fill(-1);
    for(let j=0;j<Math.min(h,y);j++) next.set(data.subarray(j*w,j*w+Math.min(x,w)),j*x);
    w=x;h=y;data=next;fit();error();
  };
  function routeGrid(refit=true) {
    ox=Math.max(8,...points.map(p=>Math.abs(p[0])));
    oy=Math.max(6,...points.map(p=>Math.abs(p[1])));
    w=2*ox+1;h=2*oy+1;
    $('routeList').textContent=points.map(p=>'('+p.join(', ')+')').join(' → ');
    $('routeList').scrollLeft=$('routeList').scrollWidth;
    $('routeSeek').value=0;
    if (refit) fit(); else renderGrid();
  }
  $('routeEdit').onclick=()=>{
    open('route','Маршрут · слой '+(project.active+1));
    const route=layer().route;
    points=structuredClone(route?.points??[[0,0]]);
    $('routeMode').value=route?.mode??'loop';
    $('routeX').value=$('routeY').value=0;
    routeGrid();
  };
  function addPoint(x,y) {
    if(![x,y].every(n=>Number.isInteger(n)&&Math.abs(n)<=1024)) return error('Смещение от −1024 до 1024 клеток');
    if(points.length>=1024) return error('В маршруте до 1024 точек');
    const [u,v]=points.at(-1);
    if(x===u&&y===v) return error('Выберите другую клетку');
    points.push([x,y]);error();routeGrid(Math.abs(x)>ox || Math.abs(y)>oy);
  }
  $('pointAdd').onclick=()=>addPoint($('routeX').valueAsNumber,$('routeY').valueAsNumber);
  $('pointUndo').onclick=()=>{if(points.length>1)points.pop();error();routeGrid();};
  $('routeMode').onchange=$('routeSeek').oninput=renderGrid;
  $('partFit').onclick=fit;
  $('partLess').onclick=()=>{scale=Math.floor(scale/1.5);renderGrid();};
  $('partMore').onclick=()=>{scale=Math.ceil(scale*1.5);renderGrid();};
  function ink(x,y) {
    const n=Math.max(1,Math.abs(x-stroke.x),Math.abs(y-stroke.y));
    for(let i=1;i<=n;i++) {
      const u=stroke.x+Math.round((x-stroke.x)*i/n), v=stroke.y+Math.round((y-stroke.y)*i/n);
      data[v*w+u]=stroke.bit;paint(u,v);
    }
    stroke.x=x;stroke.y=y;
  }
  canvas.oncontextmenu=e=>e.preventDefault();
  canvas.onpointerdown=e=>{
    if(!e.isPrimary || stroke || (e.button!==0 && e.button!==2))return;
    const [x,y]=cell(e);
    if(pan) {
      canvas.setPointerCapture(e.pointerId);
      stroke={id:e.pointerId,pan:true,x:e.clientX+scroll.scrollLeft,y:e.clientY+scroll.scrollTop};
      return;
    }
    if(!drawing) return addPoint(x-ox,y-oy);
    canvas.setPointerCapture(e.pointerId);
    backup();error();
    stroke={x,y,bit:e.button===2?-1:brush,id:e.pointerId};
    ink(x,y);
  };
  canvas.onpointermove=e=>{
    const [x,y]=cell(e);
    if(stroke?.id===e.pointerId) {
      if(stroke.pan) {
        scroll.scrollLeft=stroke.x-e.clientX;scroll.scrollTop=stroke.y-e.clientY;
        return;
      }
      ink(x,y);
    }
    $('partReadout').textContent=drawing?'X '+x+' · Y '+y+' · '+w+' × '+h:'X '+(x-ox)+' · Y '+(y-oy);
  };
  canvas.onlostpointercapture=e=>{if(stroke?.id===e.pointerId)stroke=null;};
  canvas.onpointerleave=()=>{if(!drawing) renderGrid();};
  $('newGroup').onclick=()=>{
    open('group','Новая группа');
    $('groupList').replaceChildren(...project.layers.map((l,i)=>{
      const label=document.createElement('label'), box=document.createElement('input');
      box.type='checkbox';box.value=i;box.checked=l.visible;
      label.append(box,(i+1)+' · '+layerName(l));
      return label;
    }));
  };
  $('ungroup').onclick=()=>removeLayer(true);
  $('partsCancel').onclick=$('partsClose').onclick=()=>dlg.close();
  $('routeRemove').onclick=()=>{dlg.close();edit(()=>delete layer().route,false);};
  $('partsApply').onclick=()=>{
    const ids=kind==='group'?[...$('groupList').querySelectorAll(':checked')].map(b=>+b.value):null;
    if(ids && ids.length<2) return error('Выберите хотя бы два слоя');
    if(drawing && (w!==+$('partW').value || h!==+$('partH').value))
      return error('Примените размеры кнопкой «Размер»');
    if(drawing && !data.some(bit=>bit>=0)) return error('Нарисуйте хотя бы одну клетку 1 или 0');
    dlg.close();
    edit(()=>{
      if(kind==='route'){
        layer().route={mode:$('routeMode').value,points};
        return;
      }
      const phase={t:project.t,path:[]};
      if(drawing) {
        phase.snap=Phases.snapshot({w,h,bits:data});
        phase.drawn=true;
        if(kind==='edit'){
          layer().phase=phase;
          return;
        }
      } else {
        phase.ids=ids;
        phase.group=true;
        for(const i of ids) project.layers[i].visible=false;
      }
      project.layers.push({...source(),phase,path:'still',blend:'over'});
      project.active=project.paint=project.layers.length-1;
      project.view=Phases.view();
      resetCamera();
    },false);
  };
})();
