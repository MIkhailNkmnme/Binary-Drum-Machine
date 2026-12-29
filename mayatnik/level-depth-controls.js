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
    b.textContent=names[b.dataset.view].split(' / ')[0]+' ⇄';
  }
  const extra=group(['Ромб','Ребро','Изо','Крест'].map((name,i)=>button('data-oblique="'+i+'"',name+' ⇄',name+' · прямой и обратный вид')).join(''));
  const rotation=group(button('data-roll="-1"','↺ 90°','Повернуть влево вокруг линии взгляда')+
    button('data-roll="1"','↻ 90°','Повернуть вправо вокруг линии взгляда')+
    button('data-spin','↻','Автовращение вокруг Y')+
    '<label><input type="number" data-speed value="30" min="-360" max="360" aria-label="Скорость вращения">°/с</label>'+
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
  shifts.append(group(button('data-zero','Сброс','Обнулить сдвиг')),Object.assign(document.createElement('small'),{textContent:'Тяните метки X, Y, Z · шаг ½. Shift + мышь — перенос.'}));
  const cut=group('','depth-line depth-section');
  const selector=group([...axes].map((a,i)=>button('data-normal="'+i+'"',a,'Сечение поперёк '+a)).join(''));
  cut.append(selector);
  for(let i=0;i<2;i++){
    const label=i?'До':'От';
    cut.append(group('<b style="color:'+(i?'#ffcf70':'#71e3da')+'">'+label+'</b>'+
      '<input data-end="'+i+'" type="number" step="1" aria-label="'+label+'">'+
      '<input data-slide="'+i+'" type="range" step="1" aria-label="'+label+' · ползунок">'));
  }
  cut.append(group(button('data-sweep="-1"','−','Сдвинуть весь срез на шаг назад')+
    button('data-sweep="1"','+','Сдвинуть весь срез на шаг вперёд')+
    button('data-crop','Крупно','Вписать выбранные слои Y в окно')+
    button('data-planes','Грани','Показать плоскости и метки для перетаскивания')+
    button('data-entire','Все','Весь диапазон')+
    button('data-uncut','×','Выключить сечение')));
  const stats=document.createElement('output');cut.append(stats);
  const panes={columns:$('.ls-column-switches'),row:$('.ls-row-turn'),winding:$('.ls-winding'),view,axes:shifts,cut};
  const labels={columns:'Столбцы',row:'Ряд',winding:'Вручную',view:'Вид',axes:'Оси',cut:'Срез'};
  const trays={},tabs={};
  let active='',drag=null,anim=0;
  const maps=new WeakMap();
  const state={shift:[0,0,0],roll:0,axes:true,locked:false,planes:true,crop:query?.get('excelCrop')==='1'};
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
  const slice=parse('excelCut',4);
  if(slice){
    normal=clamp(Math.trunc(slice[0]),0,2);range=slice.slice(1,3).map(Math.round);state.planes=!!slice[3];active='cut';
  }
  bar.insertBefore(menu,$('[data-motion]').parentElement);
  for(const [key,node] of Object.entries(panes)){
    const tray=group('','depth-tray');trays[key]=tray;
    tray.append(node);body.before(tray);
    menu.insertAdjacentHTML('beforeend',button('data-pane-key="'+key+'"',labels[key],labels[key]+' · раскрыть или свернуть'));
    const b=menu.lastElementChild;tabs[key]=b;
    b.onclick=()=>{
      if(key==='cut'&&!range){
        clearLayer();range=limits[normal].slice();active='cut';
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
      trays[key].hidden=node.hidden||active!==key;
      tabs[key].setAttribute('aria-expanded',String(!trays[key].hidden));
      pressed(tabs[key],!trays[key].hidden);
    }
    tabs.columns.textContent='Столбцы '+panes.columns.querySelectorAll('[data-column][aria-pressed=true]').length;
    tabs.cut.textContent=range?'Срез '+axes[normal]+' '+range.join('…'):'Срез';
    tabs.cut.classList.toggle('has-cut',!!range);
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
      for(const input of [$('[data-end="'+i+'"]'),$('[data-slide="'+i+'"]')]){
        input.min=low;input.max=high;input.value=range[i];
      }
      $('[data-sweep="'+(i?1:-1)+'"]').disabled=range[i]===(i?high:low);
    }
    stats.textContent=(normal===1?'Ряды '+(range[0]+1)+'–'+(range[1]+1)+' · ':'')+'слоёв '+(range[1]-range[0]+1);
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
  const spin=$('[data-spin]');
  function stop(){
    cancelAnimationFrame(anim);anim=0;pressed(spin,false);
  }
  function auto(){
    if(anim){stop();save();return;}
    let last=performance.now();
    const tick=t=>{
      const speed=clamp(Number($('[data-speed]').value),-360,360);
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
    state.shift=[0,0,0];sync();schedule();
  }
  view.addEventListener('click',e=>{
    const d=e.target.closest('button')?.dataset;if(!d)return;
    if('spin' in d)return auto();
    if('view' in d)return;
    if('lock' in d){stop();state.locked=!state.locked;}
    if('oblique' in d)return setView(...paired[+d.oblique]);
    if('roll' in d)state.roll=(state.roll+4+Number(d.roll))%4;
    if('zoom' in d)update({zoom:clamp(read().zoom*Math.pow(1.2,Number(d.zoom)),1,20)});
    if('home' in d){stop();reset();state.roll=0;update({yaw:-.82,pitch:.22,zoom:1,focus:.5});}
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
    if('uncut' in d){range=null;active='';state.crop=false;}
    if('crop' in d){state.crop=!state.crop;reset();update({zoom:1,focus:.5});}
    if('normal' in d||'entire' in d){normal=Number(d.normal??normal);range=limits[normal].slice();}
    if('planes' in d)state.planes=!state.planes;
    if('sweep' in d)range=range.map(x=>x+Number(d.sweep));
    sync();schedule();save();
  };
  cut.oninput=e=>{
    if(e.target.type==='range')end(+e.target.dataset.slide,e.target.valueAsNumber);
  };
  cut.onchange=e=>{
    if(e.target.type==='number'&&Number.isFinite(e.target.valueAsNumber))end(+e.target.dataset.end,e.target.valueAsNumber);
    sync();save();
  };
  function serialize(q){
    const pose=[...state.shift,state.roll,+state.axes,+state.locked].join(',');
    if(pose==='0,0,0,0,1,0')q.delete('excelPose');else q.set('excelPose',pose);
    if(range)q.set('excelCut',[normal,...range,+state.planes].join(','));else q.delete('excelCut');
    if(range&&state.crop)q.set('excelCrop','1');else q.delete('excelCrop');
  }

  function project(canvas,ctx,base,w,h,unit,origin,offset,rx,rz,rows,foot){
    const transforms=[(x,y)=>[x,y],(x,y)=>[-y,x],(x,y)=>[-x,-y],(x,y)=>[y,-x]];
    const vectors=base.map(([x,y,d])=>[...transforms[state.roll](x,y),d]);
    const [dx,dy,dz]=state.shift;
    const center=[w/2,h/2].map((v,j)=>v+unit*(vectors[0][j]*dx+vectors[1][j]*dy+vectors[2][j]*dz));
    const xy=([x,y,z])=>center.map((v,j)=>v+unit*((x-origin)*vectors[0][j]+(y-offset)*vectors[1][j]+z*vectors[2][j]));
    const records=[];maps.set(canvas,{records,vectors,unit});
    const shape=(points,fill,stroke)=>{
      ctx.beginPath();points.forEach(([x,y],i)=>i?ctx.lineTo(x,y):ctx.moveTo(x,y));ctx.closePath();
      if(fill){ctx.fillStyle=fill;ctx.fill();}
      if(stroke){ctx.strokeStyle=stroke;ctx.stroke();}
    };
    const tag=(x,y,text,color,action)=>{
      const width=12+text.length*6.5;
      x=clamp(x,width/2+3,w-width/2-3);y=clamp(y,13,h-13);
      ctx.fillStyle='#08151ff5';ctx.fillRect(x-width/2,y-9,width,18);
      ctx.strokeStyle=color;ctx.strokeRect(x-width/2,y-9,width,18);
      ctx.fillStyle=color;ctx.fillText(text,x,y+.5);
      records.push({...action,x,y,rx:width/2+3,ry:12});
      return [x,y];
    };
    function overlay(){
      if(w<62||h<62)return;
      ctx.save();ctx.font='bold 11px monospace';ctx.lineWidth=1;
      if(range&&state.planes){
        const bounds=[[-rx,rx],[-.5,rows-.5],[-rz,rz]];
        if(normal!==1)bounds[1]=[-.5,read().n+.5];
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
        const cx=65,cy=h+foot-66;
        const local=(p,r)=>[cx+r*p[0],cy+r*p[1]];
        const arrows=vectors.map(([x,y,z],i)=>({i,x,y,z})).sort((a,b)=>a.z-b.z);
        const ends=[];
        for(const {i,x,y} of arrows){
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
        for(const {i,z} of arrows){
          if(Math.abs(z)<.01)continue;
          const side=Math.sign(z),a=vectors[(i+1)%3],b=vectors[(i+2)%3],t=vectors[i];
          const points=[[-1,-1],[1,-1],[1,1],[-1,1]].map(([m,n])=>local([0,1].map(j=>t[j]*side+a[j]*m+b[j]*n),11));
          shape(points,colors[i]+'b8','#d6ecf9');
          records.push({kind:'face',axis:i,side,points});
        }
      }
      ctx.restore();
    }
    return {vectors,center,overlay};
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
  function down(canvas,e){
    const map=maps.get(canvas);if(!map)return false;
    const hit=pick(canvas,e)??(e.shiftKey||e.button===1?{kind:'pan'}:null);
    if(!hit)return false;
    if(state.locked&&hit.kind!=='slice')return true;
    stop();
    drag={...hit,id:e.pointerId,x:e.clientX,y:e.clientY,canvas,map,shift:state.shift.slice(),range:range?.slice(),start:read()};
    canvas.setPointerCapture(e.pointerId);e.preventDefault();return true;
  }
  function move(canvas,e){
    if(!drag){canvas.style.cursor=pick(canvas,e)?'grab':state.locked?'default':'grab';return false;}
    if(drag.id!==e.pointerId)return true;
    const {map,axis,index,kind}=drag,dx=e.clientX-drag.x,dy=e.clientY-drag.y;
    if(!drag.moved&&Math.hypot(dx,dy)<3)return true;
    drag.moved=true;canvas.style.cursor='grabbing';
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
    if(cancel){state.shift=d.shift;range=d.range||null;update(d.start);}
    else if(!d.moved&&(d.kind==='axis'||d.kind==='face')){
      const side=d.side||1;
      const [a,b]=[[side*halfPi,0],[0,-side*halfPi],[side===1?0:Math.PI,0]][d.axis];
      setView(a,b);
    }
    if(d.canvas.hasPointerCapture(d.id))d.canvas.releasePointerCapture(d.id);
    sync();schedule();save();return true;
  }
  return {state,project,down,move,up,stop,refresh,serialize,reset,setView,
    openRow(){active='row';sync();schedule();},
    clearCut(){range=null;state.crop=false;if(active==='cut')active='';},
    paint(){ $('[data-home]').textContent=Math.round(read().zoom*100)+'%'; },
    get cut(){return range?{axis:normal,lo:range[0],hi:range[1]}:null;},
    escape(){if(drag)return up(null,true);if(active){active='';sync();schedule();return true;}return false;}
  };
};
