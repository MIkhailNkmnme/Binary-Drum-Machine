// Панель общей камеры и сечений для окон Excel · 3D.
'use strict';
window.createLevelDepthControls=function({panel,query,save,schedule,read,update,clearLayer}){
  const $=s=>panel.querySelector(s),bar=$('.ls-depth-tools'),body=$('.ls-depth-body');
  const axes='XYZ',colors=['#ff897e','#7ee8ac','#79c7ff'],halfPi=Math.PI/2;
  const clamp=(x,l,h)=>Math.min(h,Math.max(l,x));
  const group=(html,name='ls-direction')=>{
    const node=document.createElement('div');
    node.className=name; node.innerHTML=html;return node;
  };
  const button=(attr,text,hint)=>'<button type="button" '+attr+' title="'+hint+'" aria-label="'+hint+'">'+text+'</button>';
  const pressed=(node,value)=>node.setAttribute('aria-pressed',String(!!value));
  const menu=group('','ls-direction depth-menu');
  const fold=group(button('data-fold-tools','⌃','Свернуть пульт'));
  fold.classList.add('depth-fold');
  bar.append(fold);
  fold.onclick=()=>{
    const closed=panel.classList.toggle('depth-compact');
    const b=fold.firstElementChild;
    b.textContent=closed?'☰':'⌃';
    b.title=closed?'Открыть пульт':'Свернуть пульт';
    b.setAttribute('aria-label',b.title);
    b.setAttribute('aria-expanded',String(!closed));
    schedule();
  };
  const view=group('','depth-line');
  const views=$('[data-view]').parentElement;
  const names={front:'Спереди / сзади',side:'Справа / слева',top:'Сверху / снизу'};
  for(const b of views.children)if(names[b.dataset.view]){
    b.title=names[b.dataset.view]+' · повторное нажатие меняет сторону';
    b.textContent=({front:'Фронт',side:'Бок',top:'Верх'})[b.dataset.view]+' ⇄';
  }
  const extra=group(['Ромб','Ребро','Изо','Крест'].map((name,i)=>button('data-oblique="'+i+'"',name+' ⇄',name+' · прямой и обратный вид')).join(''));
  const rotation=group(button('data-roll="-1"','↺ 90°','Повернуть влево вокруг линии взгляда')+
    button('data-roll="1"','↻ 90°','Повернуть вправо вокруг линии взгляда')+
    button('data-spin','↻','Автовращение вокруг Y')+
    '<span class="depth-speed"><input type="number" data-speed value="0" min="-360" max="360" aria-label="Скорость вращения в градусах в секунду" title="Скорость вращения, °/с · верх — больше, низ — меньше"></span>'+
    button('data-lock','Замок','Закрепить ракурс, положение и масштаб'));
  const size=group(button('data-zoom="-1"','−','Уменьшить')+button('data-home','100%','Исходный объёмный вид')+button('data-zoom="1"','+','Увеличить'));
  view.append(views,extra,rotation,size);
  const shifts=group('','depth-line');
  for(let i=0;i<3;i++){
    const offset=group('<b style="color:'+colors[i]+'">'+axes[i]+'</b>'+
      button('data-shift="'+i+'" data-by="-0.5"','−','Сдвиг по '+axes[i]+' на −½')+
      '<input type="number" step="0.5" min="-65536" max="65536" value="0" data-offset="'+i+'" aria-label="Сдвиг по '+axes[i]+'">'+
      button('data-shift="'+i+'" data-by="0.5"','+','Сдвиг по '+axes[i]+' на +½'));
    shifts.append(offset);
  }
  shifts.prepend(group(button('data-axes','Оси','Показать оси и куб ракурсов')));
  shifts.append(group(button('data-zero','Сброс','Обнулить сдвиг')),Object.assign(document.createElement('small'),{textContent:'Тяните фон или нажимайте ↑ ↓ · биты вращают вид · метки X, Y, Z сдвигают на ½.'}));
  const cut=group('','depth-line depth-section');
  const selector=group([...axes].map((a,i)=>button('data-normal="'+i+'"',a,'Сечение поперёк '+a)).join(''));
  const bounds=group('','cut-bounds'),slider=group('','cut-slider');
  const track=group('','cut-track');
  slider.append(track);
  for(const [i,label] of ['От','До'].entries()){
    bounds.insertAdjacentHTML('beforeend','<label>'+label+
      '<input data-end="'+i+'" type="number" step="1" aria-label="'+label+'"></label>');
    track.insertAdjacentHTML('beforeend','<span class="cut-thumb">'+
      '<input data-slide="'+i+'" type="range" step="1" aria-label="'+label+' · ползунок"></span>');
  }
  const handles=[...track.querySelectorAll('input')];
  cut.append(selector,bounds,slider);
  cut.append(group(button('data-sweep="-1"','−','Сдвинуть весь срез на шаг назад')+
    button('data-sweep="1"','+','Сдвинуть весь срез на шаг вперёд')+
    button('data-crop','⛶','Вписать выбранные слои Y в окно')+
    button('data-planes','Грани','Показать плоскости и метки для перетаскивания')+
    button('data-entire','Все','Весь диапазон')));
  const stats=document.createElement('output');cut.append(stats);
  const panes={columns:$('.ls-column-switches'),row:$('.ls-row-turn'),winding:$('.ls-winding'),view,axes:shifts,cut};
  const labels={columns:'Столбцы',row:'Ряд',winding:'Ручн.',view:'Вид',axes:'Оси',cut:'Срез'};
  const trays={},tabs={};
  let viewOpen=query?.get('excelViewOpen')==='1',cutOpen=false,cutDrag=null;
  const cutHead=group('<span>✥ Срез</span>'+button('data-hide-cut','−','Свернуть окно и отключить срез'),'depth-cut-head');
  const cutTitle=cutHead.firstElementChild;
  const viewToggle=group(button('data-gizmo-view','Вид','Ракурсы, вращение и масштаб'),'depth-view-toggle');
  panel.append(viewToggle);
  viewToggle.hidden=true;
  viewToggle.onclick=()=>tabs.view.click();
  let active='',drag=null,anim=0,axisCanvas=null,axisIndex=null;
  function preview(canvas,index=null){
    if(canvas===axisCanvas&&index===axisIndex)return;
    axisCanvas=canvas;axisIndex=index;schedule();
  }
  const maps=new WeakMap();
  // Координаты задают долю свободного места вокруг блока 130 × 130.
  const gizmos=new Map();
  for(const item of (query?.get('excelGizmo')||'').split(';')){
    const [key,u,v]=item.split(',');
    if(/^[a-zA-Z]+[0-9]+$/.test(key)&&Number.isFinite(+u)&&Number.isFinite(+v))
      gizmos.set(key,[clamp(+u,0,1),clamp(+v,0,1)]);
  }
  const coarse=matchMedia('(hover: none)');
  function handleAt(canvas,e){
    const g=maps.get(canvas)?.gizmo;
    if(!g||!state.axes)return false;
    const box=canvas.getBoundingClientRect();
    return Math.abs(e.clientX-box.left-g.x+52)<=11&&Math.abs(e.clientY-box.top-g.y+52)<=11;
  }
  const state={shift:[0,0,0],roll:0,axes:true,locked:false,planes:true,crop:query?.get('excelCrop')==='1'};
  // Сдвиг на экране в долях высоты окна, независимо от ориентации осей и среза.
  state.panX=clamp(Number(query?.get('excelPanX'))||0,-20,20);
  state.panY=clamp(Number(query?.get('excelPanY'))||0,-20,20);
  let limits=[],normal=1,range=null;
  const parse=(key,len)=>{
    const parts=query?.get(key)?.split(',').map(Number);
    return parts?.length===len&&parts.every(Number.isFinite)?parts:null;
  };
  const pos=parse('excelPose',6);
  if(pos){
    state.shift=pos.slice(0,3).map(x=>clamp(Math.round(2*x)/2,-65536,65536));
    state.roll=Math.trunc(pos[3])&3;state.axes=!!pos[4];state.locked=!!pos[5];
  }
  let fitView=parse('excelFitView',3);
  function refit(){
    const {yaw,pitch}=read();
    fitView=[yaw,pitch,state.roll%2];
  }
  if(!fitView||Math.abs(fitView[1])>halfPi||![0,1].includes(fitView[2]))refit();
  const cutPosition=parse('excelCutPos',2)||[0,0];
  const slice=parse('excelCut',4);
  if(slice){
    normal=clamp(Math.trunc(slice[0]),0,2);range=slice.slice(1,3).map(Math.round);state.planes=!!slice[3];cutOpen=query?.get('excelCutOpen')!=='0';
  }
  bar.insertBefore(menu,$('[data-motion]').parentElement);
  for(const [key,node] of Object.entries(panes)){
    const tray=group('','depth-tray');trays[key]=tray;
    tray.append(node);
    if(key==='view'){
      tray.className='depth-view-box';panel.append(tray);
    }else if(key==='cut'){
      tray.className='depth-cut-box';
      tray.setAttribute('role','region');tray.setAttribute('aria-label','Срез');
      tray.prepend(cutHead);panel.append(tray);
    }else body.before(tray);
    menu.insertAdjacentHTML('beforeend',button('data-pane-key="'+key+'"',labels[key],labels[key]+' · раскрыть или свернуть'));
    const b=menu.lastElementChild;tabs[key]=b;
    b.onclick=()=>{
      if(key==='view'){viewOpen=!viewOpen;sync();schedule();save();return;}
      if(key==='cut'){
        if(!range){clearLayer();range=limits[normal].slice();}
        cutOpen=!cutOpen;
      }else active=active===key?'':key;
      sync();schedule();save();
    };
  }
  $('[data-return]').textContent='← Шкала';$('[data-table]').textContent='← Все';
  $('[data-return]').title='Вернуться к шкале';
  $('[data-table]').title='Сравнение построений в столбцах';
  $('[data-fit-depth]').title='Вписать и обнулить сдвиг';
  function sync(){
    for(const [key,node] of Object.entries(panes)){
      tabs[key].hidden=node.hidden;
      trays[key].hidden=node.hidden||(key==='view'?!viewOpen:key==='cut'?!cutOpen:active!==key);
      tabs[key].setAttribute('aria-expanded',String(!trays[key].hidden));
      pressed(tabs[key],!trays[key].hidden);
    }
    pressed(viewToggle.firstElementChild,viewOpen);
    viewToggle.firstElementChild.setAttribute('aria-expanded',String(viewOpen));
    tabs.columns.textContent='Столб. '+panes.columns.querySelectorAll('[data-column][aria-pressed=true]').length;
    const caption=range?'Срез '+axes[normal]+' · '+range.join('…'):'Срез';
    cutTitle.textContent='✥ '+caption;
    tabs.cut.textContent=cutOpen&&range?'Срез '+axes[normal]:'Срез';
    if(cutOpen&&range&&range.join('…').length<=6){
      const bounds=document.createElement('small');
      bounds.textContent=range.join('…');tabs.cut.append(bounds);
    }
    tabs.cut.title=caption+(cutOpen?' · свернуть и отключить':' · открыть и включить');
    tabs.cut.classList.toggle('has-cut',cutOpen&&!!range);
    pressed($('[data-planes]'),state.planes);
    $('[data-crop]').hidden=normal!==1;
    $('[data-crop]').disabled=state.locked;
    pressed($('[data-crop]'),state.crop);
    pressed($('[data-lock]'),state.locked);pressed($('[data-axes]'),state.axes);
    for(const b of view.querySelectorAll('button:not([data-lock])'))b.disabled=state.locked||read().flat;
    $('[data-fit-depth]').disabled=state.locked;
    for(const b of shifts.querySelectorAll('button:not([data-axes]),input'))b.disabled=state.locked;
    shifts.querySelectorAll('input').forEach((input,i)=>input.value=state.shift[i]);
    if(!range)return;
    const [low,high]=limits[normal];
    selector.querySelectorAll('button').forEach((b,i)=>pressed(b,i===normal));
    for(let i=0;i<2;i++){
      const field=bounds.querySelector('[data-end="'+i+'"]');
      field.min=low;field.max=high;field.value=range[i];
      const handle=handles[i];
      handle.min=i?range[0]:low;handle.max=i?high:range[1];handle.value=range[i];
      const position=high===low ? .5 : (range[i]-low)/(high-low);
      track.style.setProperty(i?'--to':'--from',position*100+'%');
      $('[data-sweep="'+(i?1:-1)+'"]').disabled=range[i]===(i?high:low);
    }
    const gap=(range[1]-range[0])/Math.max(1,high-low);
    track.style.setProperty('--gap',gap);
    stats.textContent='Слоёв '+(range[1]-range[0]+1);
  }
  function refresh(bounds){
    limits=bounds;
    if(range){
      const [min,max]=limits[normal];
      range[0]=clamp(range[0],min,max);range[1]=clamp(range[1],range[0],max);
    }
    sync();
  }
  function end(i,v){
    range[i]=clamp(Math.round(v),...limits[normal]);
    if(range[1]<range[0])range[1-i]=range[i];
    sync();schedule();
  }
  function shift(i,v){
    state.shift[i]=clamp(Math.round(v*2)/2,-65536,65536);sync();schedule();
  }
  const spin=$('[data-spin]'),speedInput=$('[data-speed]');
  const rates=[0,45,90,180];
  const speedValue=()=>clamp(Number(speedInput.value),-360,360);
  speedInput.value=clamp(Number(query?.get('excelSpeed'))||0,-360,360);
  function changeSpeed(direction){
    const current=speedValue();
    speedInput.value=direction>0
      ?rates.find(v=>v>current)??rates[0]
      :rates.findLast(v=>v<current)??rates.at(-1);
    if(!speedValue())stop();
    save();
  }
  function upperHalf(e){
    const rect=speedInput.getBoundingClientRect();
    return e.clientY<rect.top+rect.height/2;
  }
  speedInput.onpointermove=e=>speedInput.parentElement.dataset.half=upperHalf(e)?'up':'down';
  speedInput.onpointerleave=()=>delete speedInput.parentElement.dataset.half;
  speedInput.onclick=e=>changeSpeed(!e.detail||upperHalf(e)?1:-1);
  speedInput.onkeydown=e=>{
    if(e.key!=='ArrowUp'&&e.key!=='ArrowDown')return;
    e.preventDefault();e.stopPropagation();
    changeSpeed(e.key==='ArrowUp'?1:-1);
  };
  speedInput.onchange=()=>{
    speedInput.value=speedValue();
    if(!speedValue())stop();
    save();
  };
  function stop(){
    cancelAnimationFrame(anim);anim=0;pressed(spin,false);
  }
  function auto(){
    if(anim){stop();save();return;}
    if(!speedValue())changeSpeed(1);
    let last=performance.now();
    const tick=t=>{
      const speed=speedValue();
      update({yaw:(read().yaw+Math.min(t-last,100)*speed*Math.PI/180000)%(2*Math.PI)});
      last=t;anim=requestAnimationFrame(tick);
    };
    pressed(spin,true);anim=requestAnimationFrame(tick);
  }
  const paired=[[Math.PI/4,halfPi],[Math.PI/4,0],[-Math.PI/4,Math.asin(1/Math.sqrt(3))],[0,Math.PI/4]];
  function setView(a,b){
    if(state.locked)return;
    stop();
    const c=read(),reverse=Math.cos(c.yaw-a)>1-1e-9&&Math.abs(c.pitch-b)<1e-8&&!state.roll;
    state.roll=0;update({yaw:a+(reverse&&Math.abs(b)!==halfPi?Math.PI:0),pitch:reverse?-b:b});save();
  }
  function reset(){
    state.shift=[0,0,0];state.panX=state.panY=0;sync();schedule();
  }
  function panY(canvas,pixels,start){
    const map=maps.get(canvas);
    if(!map||state.locked)return;
    stop();
    const initial=clamp(start??state.panY,map.minY,map.maxY);
    state.panY=clamp(initial+pixels/map.h,map.minY,map.maxY);
    schedule();
  }
  view.addEventListener('click',e=>{
    const d=e.target.closest('button')?.dataset;if(!d)return;
    if('spin' in d)return auto();
    if('view' in d)return;
    if('lock' in d){stop();state.locked=!state.locked;}
    if('oblique' in d)return setView(...paired[+d.oblique]);
    if('roll' in d)state.roll=(state.roll+4+Number(d.roll))%4;
    if('zoom' in d)update({zoom:clamp(read().zoom*Math.pow(1.2,Number(d.zoom)),1,20)});
    if('home' in d){stop();reset();state.roll=0;update({yaw:-.82,pitch:.22,zoom:1,focus:.5});refit();}
    sync();schedule();save();
  });
  shifts.onclick=e=>{
    const d=e.target.closest('button')?.dataset;if(!d)return;
    if('axes' in d)state.axes=!state.axes;
    if('zero' in d)reset();
    if('shift' in d)shift(+d.shift,state.shift[d.shift]+Number(d.by));
    sync();schedule();save();
  };
  shifts.onchange=e=>{
    if(Number.isFinite(e.target.valueAsNumber))shift(+e.target.dataset.offset,e.target.valueAsNumber);
    sync();save();
  };
  cut.onclick=e=>{
    const d=e.target.closest('button')?.dataset;if(!d||!range)return;
    if('crop' in d){state.crop=!state.crop;reset();update({zoom:1,focus:.5});refit();}
    if('normal' in d||'entire' in d){normal=Number(d.normal??normal);range=limits[normal].slice();}
    if('planes' in d)state.planes=!state.planes;
    if('sweep' in d)range=range.map(x=>x+Number(d.sweep));
    sync();schedule();save();
  };
  // Обе границы используют одну шкалу, включая отрицательные X и Z.
  let slideDrag=null;
  function slideTo(e){
    if(slideDrag?.id!==e.pointerId||!cutOpen||!range)return;
    const {i,offset}=slideDrag,rect=track.getBoundingClientRect(),[low,high]=limits[normal];
    const ratio=(e.clientX-offset-rect.left)/Math.max(1,rect.width);
    const value=clamp(Math.round(low+ratio*(high-low)),i?range[0]:low,i?high:range[1]);
    if(value!==range[i])end(i,value);
  }
  slider.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||!cutOpen||!range)return;
    const centers=handles.map(input=>{
      const box=input.parentElement.getBoundingClientRect();
      return [box.left+box.width/2,box.top+box.height/2];
    });
    const distance=centers.map(([x,y])=>Math.hypot(x-e.clientX,y-e.clientY));
    const i=distance[0]<=distance[1]?0:1;
    slideDrag={id:e.pointerId,i,offset:distance[i]<=9?e.clientX-centers[i][0]:0};
    e.preventDefault();slider.setPointerCapture(e.pointerId);
    handles[i].focus({preventScroll:true});slideTo(e);
  };
  slider.onpointermove=slideTo;
  slider.onpointerup=slideTo;
  slider.onlostpointercapture=()=>{slideDrag=null;save();};
  cut.oninput=e=>{
    if(e.target.type==='range')end(+e.target.dataset.slide,e.target.valueAsNumber);
  };
  cut.onchange=e=>{
    if(e.target.type==='number'&&Number.isFinite(e.target.valueAsNumber))end(+e.target.dataset.end,e.target.valueAsNumber);
    sync();save();
  };
  function serialize(q){
    const {yaw,pitch}=read();
    if(yaw===fitView[0]&&pitch===fitView[1]&&state.roll%2===fitView[2])q.delete('excelFitView');
    else q.set('excelFitView',fitView.join(','));
    if(gizmos.size)q.set('excelGizmo',Array.from(gizmos,([key,p])=>[key,...p.map(n=>+n.toFixed(6))].join(',')).join(';'));
    else q.delete('excelGizmo');
    if(state.panX)q.set('excelPanX',state.panX);else q.delete('excelPanX');
    if(state.panY)q.set('excelPanY',state.panY);else q.delete('excelPanY');
    const pose=[...state.shift,state.roll,+state.axes,+state.locked].join(',');
    if(pose==='0,0,0,0,1,0')q.delete('excelPose');else q.set('excelPose',pose);
    if(speedValue())q.set('excelSpeed',speedValue());else q.delete('excelSpeed');
    if(viewOpen)q.set('excelViewOpen','1');else q.delete('excelViewOpen');
    if(range&&!cutOpen)q.set('excelCutOpen','0');else q.delete('excelCutOpen');
    if(cutPosition[0]!==0||cutPosition[1]!==0)q.set('excelCutPos',cutPosition.map(x=>+x.toFixed(5)).join(','));
    else q.delete('excelCutPos');
    if(range)q.set('excelCut',[normal,...range,+state.planes].join(','));else q.delete('excelCut');
    if(range&&state.crop)q.set('excelCrop','1');else q.delete('excelCrop');
  }

  function project(canvas,ctx,base,w,h,unit,origin,offset,rx,rz,rows,foot,focus){
    const transforms=[(x,y)=>[x,y],(x,y)=>[-y,x],(x,y)=>[-x,-y],(x,y)=>[y,-x]];
    const vectors=base.map(([x,y,d])=>[...transforms[state.roll](x,y),d]);
    const [dx,dy,dz]=state.shift;
    const center=[w/2,h/2].map((v,j)=>v+unit*(vectors[0][j]*dx+vectors[1][j]*dy+vectors[2][j]*dz));
    const step=vectors[1][1]*unit;
    const projected=unit*(Math.abs(vectors[0][1])*rx+Math.abs(vectors[2][1])*rz);
    const extra=Math.max(0,(Math.abs(step)*rows-h)/2+projected);
    const bias=extra?step*(rows-1)*(focus-.5):0;
    const limit=Math.max(0,h/2-1)+extra;
    const minY=Math.min(0,(bias-limit)/h),maxY=Math.max(0,(bias+limit)/h);
    const screenY=clamp(state.panY,minY,maxY)*h;
    center[0]+=state.panX*w;
    center[1]+=screenY+foot;
    const xy=([x,y,z])=>center.map((v,j)=>v+unit*((x-origin)*vectors[0][j]+(y-offset)*vectors[1][j]+z*vectors[2][j]));
    const records=[],map={records,vectors,unit,h,minY,maxY};
    maps.set(canvas,map);
    const shape=(points,fill,stroke)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
    };
    const tag=(x,y,text,color,action)=>{
      const width=12+text.length*6.5;
      x=clamp(x,width/2+3,w-width/2-3);y=clamp(y,13,h+foot-13);
      ctx.fillStyle='#08151ff5';ctx.fillRect(x-width/2,y-9,width,18);
      ctx.strokeStyle=color;ctx.strokeRect(x-width/2,y-9,width,18);
      ctx.fillStyle=color;ctx.fillText(text,x,y+.5);
      records.push({...action,x,y,rx:width/2+3,ry:12});
      return [x,y];
    };
    // Оси проходят через выбранный горизонтальный срез башни.
    function fieldAxes(activeAxis,row){
      const [x,y]=xy([0,row??offset,0]);
      const labels=[];
      const length=Math.hypot(w,h+foot);
      ctx.save();
      for(const i of [0,1,2].sort((a,b)=>Number(a===activeAxis)-Number(b===activeAxis))){
        const [u,v,d]=vectors[i],norm=Math.hypot(u,v),hot=i===activeAxis;
        ctx.strokeStyle=colors[i];ctx.lineWidth=hot?3:1.35;
        ctx.globalAlpha=hot||activeAxis==null?1:.65;
        if(norm<.015){
          ctx.beginPath();ctx.arc(x,y,7,0,Math.PI*2);ctx.stroke();
          labels.push([x+22,y-14,(d>0?'⊙':'⊗')+axes[i],i]);
          continue;
        }
        for(const sign of [-1,1]){
          const a=sign*u/norm,b=sign*v/norm;
          ctx.setLineDash(sign<0?[5,5]:[]);
          ctx.beginPath();ctx.moveTo(x,y);ctx.lineTo(x+length*a,y+length*b);ctx.stroke();
          const dist=Math.min(Math.max(70,Math.min(w,h)*.28),
            a?(a>0?w-18-x:15-x)/a:Infinity,b?(b>0?h+foot-13-y:13-y)/b:Infinity);
          if(dist<0)continue;
          let tx=x+dist*a,ty=y+dist*b;
          for(const [lx,ly] of labels)if(Math.abs(tx-lx)<33&&Math.abs(ty-ly)<21){
            tx-=a*33;ty-=b*33;
          }
          labels.push([tx,ty,(sign>0?'+':'−')+axes[i],i]);
        }
      }
      ctx.globalAlpha=1;ctx.setLineDash([]);ctx.lineWidth=1;
      for(const [u,v,text,i] of labels){
        ctx.fillStyle=i===activeAxis?colors[i]:'#091722';
        ctx.fillRect(u-14,v-9,28,18);ctx.strokeStyle=colors[i];ctx.strokeRect(u-14,v-9,28,18);
        ctx.fillStyle=i===activeAxis?'#091722':colors[i];ctx.fillText(text,u,v);
      }
      ctx.restore();
    }
    function overlay(row){
      if(w<62||h<62)return;
      ctx.save();ctx.font='bold 11px monospace';ctx.lineWidth=1;
      if(cutOpen&&range&&state.planes){
        const bounds=[[-rx,rx],[-.5,rows-.5],[-rz,rz]];
        if(normal!==1)bounds[1]=[limits[1][0]-.5,read().n+.5];
        const u=(normal+1)%3,v=(normal+2)%3;
        for(let i=0;i<2;i++){
          const color=i?'#ffcf70':'#71e3da',value=range[i]+(i?.5:-.5);
          const points=[[0,0],[0,1],[1,1],[1,0]].map(([a,b])=>{
            const p=[0,0,0];p[u]=bounds[u][a];p[v]=bounds[v][b];p[normal]=value;return xy(p);
          });
          shape(points,color+'13',color+'ce');
          const mid=points[0].map((val,j)=>(val+points[2][j])/2);
          const lateral=Math.abs(vectors[normal][0])>Math.abs(vectors[normal][1]);
          const j=lateral?1:0;
          const edge=(i?Math.max:Math.min)(...points.map(p=>p[j]));
          const pos=mid.slice();pos[j]=edge+(i?1:-1)*(lateral?24:35);
          const corner=points.find(p=>p[j]===edge);
          ctx.beginPath();ctx.moveTo(...pos);ctx.lineTo(...corner);ctx.strokeStyle=color;ctx.stroke();
          tag(...pos,(i?'до ':'от ')+range[i],color,{kind:'slice',axis:normal,index:i});
        }
      }
      if(state.axes&&w>131&&h>150){
        const key=canvas.parentElement.dataset.window;
        const floating=panel.classList.contains('ls-in-field');
        const head=floating?$('.ls-field-tools').offsetHeight:0;
        const tail=floating?$('.ls-depth-player').offsetHeight:0;
        const [u,v]=gizmos.get(key)||[1,0],width=Math.max(1,w-130-48);
        const top=Math.min(head,h+foot-131),height=Math.max(1,h+foot-130-top-tail);
        const cx=65+Math.round(width*u),cy=top+65+Math.round(height*v);
        map.gizmo={key,x:cx,y:cy,width,height,top};
        const over=canvas===axisCanvas;
        const moving=drag?.kind==='gizmo'&&drag.canvas===canvas;
        if(over&&!moving&&axisIndex!=='gizmo')fieldAxes(axisIndex,row);
        const local=(p,r)=>[cx+r*p[0],cy+r*p[1]];
        const arrows=vectors.map(([x,y,z],i)=>({i,x,y,z})).sort((a,b)=>a.z-b.z);
        const ends=[];
        for(const {i,x,y} of arrows){
          const hot=over&&axisIndex===i;
          ctx.lineWidth=hot?3:1;
          const length=Math.hypot(x,y);
          const t=length<.04?Math.PI*.25:Math.atan2(y,x);
          const a=[Math.cos(t),Math.sin(t)],p=local(a,47);
          if(length>=.04){
            ctx.strokeStyle=colors[i];ctx.setLineDash([3,3]);ctx.beginPath();ctx.moveTo(...local(a,-36));ctx.lineTo(cx,cy);ctx.stroke();
            ctx.setLineDash([]);ctx.beginPath();ctx.moveTo(cx,cy);ctx.lineTo(...p);ctx.stroke();
            const side=[-a[1],a[0]];
            shape([local(a,37),...[1,-1].map(s=>local(a.map((v,j)=>v+side[j]*s*.13),29))],colors[i]);
          }
          if(ends.some(e=>Math.hypot(e[0]-p[0],e[1]-p[1])<23))p[1]+=p[1]>cy?-23:23;
          ends.push(p);tag(...p,axes[i],colors[i],{kind:'axis',axis:i});
        }
        ctx.lineWidth=1;
        for(const {i,z} of arrows){
          if(Math.abs(z)<.01)continue;
          const side=Math.sign(z),a=vectors[(i+1)%3],b=vectors[(i+2)%3],t=vectors[i];
          const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([m,n])=>local([0,1].map(j=>t[j]*side+a[j]*m+b[j]*n),11));
          shape(points,over&&axisIndex===i?colors[i]:colors[i]+'b8','#d6ecf9');
          records.push({kind:'face',axis:i,side,points});
        }
        if(over||moving||coarse.matches){
          const hot=moving||axisIndex==='gizmo',x=cx-52,y=cy-52;
          ctx.fillStyle=hot?'#80e1cd':'#0e2838';
          ctx.strokeStyle='#80e1cd';ctx.lineWidth=1;
          ctx.fillRect(x-10,y-10,20,20);ctx.strokeRect(x-10.5,y-10.5,21,21);
          ctx.fillStyle=hot?'#071922':'#aff9ec';
          ctx.font='bold 16px system-ui';ctx.fillText('✥',x,y);
        }
      }
      ctx.restore();
    }
    return {vectors,center,screenY,overlay};
  }
  function pick(canvas,e){
    const map=maps.get(canvas);if(!map)return null;
    const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left,y=e.clientY-rect.top;
    return map.records.findLast(p=>{
      if(!p.points)return Math.abs(x-p.x)<=p.rx&&Math.abs(y-p.y)<=p.ry;
      const cross=p.points.map(([u,v],j)=>{
        const [a,b]=p.points[(j+1)%4];return (a-u)*(y-v)-(b-v)*(x-u);
      });
      return cross.every(z=>z>=0)||cross.every(z=>z<=0);
    });
  }
  function placeCut(x,y){
    const tray=trays.cut;
    if(tray.hidden)return;
    const box=body.getBoundingClientRect();
    const flat=panel.classList.contains('ls-full-left')?body.firstElementChild.getBoundingClientRect():null;
    const floating=panel.classList.contains('ls-in-field');
    const left=(flat?flat.right:box.left)+5;
    const top=(floating?$('.ls-field-tools').getBoundingClientRect().bottom:box.top)+5;
    const bottom=floating?$('.ls-depth-player').getBoundingClientRect().top:box.bottom;
    const right=viewToggle.hidden?box.right:viewToggle.getBoundingClientRect().left;
    const width=Math.max(0,right-left-5),height=Math.max(0,bottom-top-5);
    tray.style.maxWidth=width+'px';tray.style.maxHeight=height+'px';
    const dx=Math.max(0,width-tray.offsetWidth),dy=Math.max(0,height-tray.offsetHeight);
    if(x!==undefined){
      if(dx)cutPosition[0]=clamp((x-left)/dx,0,1);
      if(dy)cutPosition[1]=clamp((y-top)/dy,0,1);
    }
    tray.style.left=Math.round(left+dx*clamp(cutPosition[0],0,1))+'px';
    tray.style.top=Math.round(top+dy*clamp(cutPosition[1],0,1))+'px';
  }
  cutHead.lastElementChild.onclick=()=>tabs.cut.click();
  cutHead.onpointerdown=e=>{
    if(!e.isPrimary||e.button!==0||e.target.closest('button'))return;
    const r=trays.cut.getBoundingClientRect();
    cutDrag={id:e.pointerId,x:e.clientX-r.left,y:e.clientY-r.top};
    cutHead.setPointerCapture(e.pointerId);e.preventDefault();
  };
  cutHead.onpointermove=e=>{
    if(cutDrag?.id===e.pointerId)placeCut(e.clientX-cutDrag.x,e.clientY-cutDrag.y);
  };
  cutHead.onlostpointercapture=()=>{cutDrag=null;save();};
  // Один общий столбец у правой границы поля. Кнопка остаётся над прокруткой.
  function placeView(){
    const tray=trays.view;
    const canvas=Array.from(body.querySelectorAll('section > canvas')).findLast(
      c=>c.clientWidth&&c.clientHeight&&maps.has(c));
    viewToggle.hidden=!canvas;
    tray.hidden=!canvas||!viewOpen;
    if(canvas){
      const r=canvas.getBoundingClientRect();
      const left=Math.round(r.right-viewToggle.offsetWidth-5)+'px';
      const top=Math.round(r.top)+5;
      viewToggle.style.left=left;
      viewToggle.style.top=top+'px';
      if(viewOpen){
        const start=top+viewToggle.offsetHeight+2;
        tray.style.left=left;
        tray.style.top=start+'px';
        tray.style.maxHeight=Math.max(0,Math.floor(r.bottom)-start-5)+'px';
      }
    }
    if(cutOpen)placeCut();
  }
  function down(canvas,e){
    const map=maps.get(canvas);if(!map)return false;
    if(handleAt(canvas,e)&&e.button===0){
      const g=map.gizmo;
      drag={kind:'gizmo',canvas,id:e.pointerId,x:e.clientX,y:e.clientY,g,previous:gizmos.get(g.key)};
      preview(canvas,'gizmo');
      canvas.setPointerCapture(e.pointerId);e.preventDefault();return true;
    }
    const hit=pick(canvas,e)??(e.shiftKey||e.button===1?{kind:'pan'}:null);
    if(!hit)return false;
    if(hit.kind==='slice'&&!cutOpen)return false;
    if(state.locked&&hit.kind!=='slice')return true;
    stop();
    drag={...hit,id:e.pointerId,x:e.clientX,y:e.clientY,canvas,map,shift:state.shift.slice(),range:range?.slice(),start:read()};
    canvas.setPointerCapture(e.pointerId);e.preventDefault();return true;
  }
  function move(canvas,e){
    if(!drag){
      const hit=pick(canvas,e);
      const rect=canvas.getBoundingClientRect();
      const g=maps.get(canvas)?.gizmo;
      const over=state.axes&&g&&Math.abs(e.clientX-rect.left-g.x)<=65&&Math.abs(e.clientY-rect.top-g.y)<=65;
      const handle=over&&handleAt(canvas,e);
      preview(over?canvas:null,handle?'gizmo':over?hit?.axis:null);
      if(handle){canvas.style.cursor='grab';return true;}
      canvas.style.cursor=hit?'grab':state.locked?'default':'grab';
      return false;
    }
    if(drag.id!==e.pointerId)return true;
    const {map,axis,index,kind}=drag,dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<3)return true;
    drag.moved=true;canvas.style.cursor='grabbing';
    if(kind==='gizmo'){
      const {key,x,y,width,height}=drag.g;
      const u=clamp((x-65+dx)/width,0,1),v=clamp((y-65-drag.g.top+dy)/height,0,1);
      if(u!==1||v)gizmos.set(key,[u,v]);else gizmos.delete(key);
      schedule();return true;
    }
    if(kind==='face'){
      update({yaw:drag.start.yaw+dx*.018,pitch:clamp(drag.start.pitch+dy*.018,-halfPi,halfPi)});
      return true;
    }
    if(kind==='pan'){
      state.shift=map.vectors.map(([x,y],i)=>clamp(Math.round((drag.shift[i]+(dx*x+dy*y)/map.unit)*2)/2,-65536,65536));
      sync();schedule();return true;
    }
    const [x,y]=map.vectors[axis],len=x*x+y*y;
    const delta=len<.01?-dy/map.unit:(dx*x+dy*y)/(map.unit*len);
    if(kind==='slice')end(index,drag.range[index]+delta);
    else shift(axis,drag.shift[axis]+delta);
    return true;
  }
  function up(e,cancel=false){
    if(!drag||e&&drag.id!==e.pointerId)return false;
    const d=drag;drag=null;
    if(d.kind==='gizmo'){
      if(cancel){
        if(d.previous)gizmos.set(d.g.key,d.previous);else gizmos.delete(d.g.key);
      }
      if(d.canvas.hasPointerCapture(d.id))d.canvas.releasePointerCapture(d.id);
      const box=d.canvas.getBoundingClientRect();
      const [u,v]=gizmos.get(d.g.key)||[1,0];
      const inside=!cancel&&e&&Math.abs(e.clientX-box.left-65-u*d.g.width)<=65&&
        Math.abs(e.clientY-box.top-65-v*d.g.height)<=65;
      preview(inside?d.canvas:null,inside?'gizmo':null);
      d.canvas.style.cursor='grab';schedule();save();return true;
    }
    if(cancel){state.shift=d.shift;range=d.range||null;update(d.start);}
    else if(!d.moved&&(d.kind==='axis'||d.kind==='face')){
      const side=d.side||1;
      const [a,b]=[[side*halfPi,0],[0,-side*halfPi],[side===1?0:Math.PI,0]][d.axis];
      setView(a,b);
    }
    if(d.canvas.hasPointerCapture(d.id))d.canvas.releasePointerCapture(d.id);
    sync();schedule();save();return true;
  }
  return {state,project,down,move,up,stop,refresh,serialize,reset,setView,panY,placeView,refit,
    get fitView(){return fitView;},
    leave(canvas){if(axisCanvas===canvas)preview(null);},
    openRow(){active='row';sync();schedule();},
    closePanes(){active='';viewOpen=false;cutOpen=false;sync();},
    clearCut(){range=null;state.crop=false;cutOpen=false;},
    paint(){ $('[data-home]').textContent=Math.round(read().zoom*100)+'%'; },
    get cut(){return cutOpen&&range?{axis:normal,lo:range[0],hi:range[1]}:null;},
    escape(){if(drag)return up(null,true);if(cutOpen){tabs.cut.click();return true;}if(viewOpen){tabs.view.click();return true;}if(active){active='';sync();schedule();return true;}return false;}
  };
};
