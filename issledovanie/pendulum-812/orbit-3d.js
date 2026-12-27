// Кольца Кватроскопа I. Строки матрицы — вправо, вверх, к наблюдателю.
// В проекции SVG только вторая координата меняет знак.
function mountOrbit({basis,orient,stopSpin,blocked}){
 const panel=document.getElementById('orbit'),svg=panel.querySelector('svg');
 const handle=panel.querySelector('button'),tip=panel.querySelector('output');
 const names=['X / YZ','Y / XZ','Z / XY'],colors=['#ff897e','#82e3a8','#7cc6ff'];
 const root=panel.parentElement;
 let drag,active=null,position,painted;
 const short=matchMedia('(max-width:760px), (max-height:520px)');
 const dock=matchMedia('(max-width:740px) and (orientation:portrait)');
 const inline=document.documentElement.classList.contains('on-field');
 const docked=()=>inline&&dock.matches;
 if(inline){
   const open=document.createElement('button');
   open.type='button';open.id='open-orbit';open.title='Кольца вращения и выбор ракурса';
   open.innerHTML='<span>Виды</span>';
   open.onclick=()=>handle.click();
   document.getElementById('motion').append(open);
 }
 const key='zerk.romb2.3d.orbit.v1';
 let saved;
 try{saved=JSON.parse(localStorage.getItem(key))}catch{}
 if([saved?.x,saved?.y].every(v=>Number.isFinite(v)&&v>=0&&v<=1))position=saved;
 let collapsed=typeof saved?.collapsed==='boolean'?saved.collapsed:short.matches;
 function place(){
   const w=Math.max(0,root.clientWidth-panel.offsetWidth),h=Math.max(0,root.clientHeight-panel.offsetHeight);
   const inset=inline?(short.matches?70:86):12;
   const x=position?position.x*w:Math.max(0,w-inset);
   const y=position?position.y*h:h*.52;
   panel.style.left=x+'px';panel.style.top=y+'px';
 }
 function save(){
   try{localStorage.setItem(key,JSON.stringify({...position,collapsed}))}catch{}
 }
 function fold(){
   panel.toggleAttribute('data-collapsed',collapsed);
   handle.setAttribute('aria-expanded',String(!collapsed));
   handle.firstElementChild.textContent=collapsed?'Виды ＋':docked()?'Виды −':'⠿ Виды −';
   place();
 }
 handle.onclick=()=>{collapsed=!collapsed;fold();save()};
 fold();
 dock.addEventListener("change",fold);
 new ResizeObserver(place).observe(root);
 // В Кватроскопе Y направлен вниз. В Маятнике Y — высота.
 const views=[
   ['X / YZ','Слева','Справа',[-1,0,0],[1,0,0]],
   ['Y / XZ','Сверху','Снизу',[0,1,0],[0,-1,0]],
   ['Z / XY','Спереди','Сзади',[0,0,1],[0,0,-1]],
   ['45°','Ромб сверху','Ромб снизу',[0,1,0],[0,-1,0]],
   ['Ребро','Ребро XZ','Ребро с противоположной стороны',[1,0,1],[-1,0,-1]],
   ['Изо','Изометрия сверху','Изометрия снизу',[1,1,1],[-1,-1,-1]],
   ['Икс','Икс снизу','Икс сверху',[1,-2,1],[1,2,1]]
 ];
 function direction(i,reverse){
   const [x,y,z]=views[i][reverse?4:3],d=Math.hypot(x,z),n=Math.hypot(x,y,z);
   if(!d){
     const a=i===3?Math.SQRT1_2:1,b=i===3?Math.SQRT1_2:0;
     return [[a,0,-b],[-b*y,0,-a*y],[0,y,0]];
   }
   const v=d*n;
   return [[z/d,0,-x/d],[-x*y/v,d/n,-z*y/v],[x/n,y/n,z/n]];
 }
 function choose(i,reverse=active?.i===i&&!active.reverse){
   if(blocked())return;
   orient(direction(i,reverse));
   active={i,reverse};sync();
 }
 const buttons=views.map(([text,a,b],i)=>{
   const button=document.createElement('button');
   button.type='button';button.className='gz-hx';button.dataset.view=i;
   button.append(document.createElement('span'));button.firstChild.textContent=text;
   button.title=a+' / '+b+' · повторное нажатие меняет сторону';
   button.setAttribute('aria-label',text+' · '+button.title);
   if(i<3){button.dataset.ring=i;button.style.setProperty('--c',colors[i])}
   button.onclick=()=>choose(i);
   panel.append(button);return button;
 });
 function sync(){
   buttons.forEach((b,i)=>{
     const on=active?.i===i;
     b.setAttribute('aria-pressed',String(on));
     b.firstChild.textContent=views[i][0]+(on?(active.reverse?' −':' +'):'');
   });
   if(!drag)tip.textContent=active?views[active.i][active.reverse?2:1]:'';
 }
 sync();
 function clear(){if(active){active=null;sync()}}
 const parts=colors.map((color,i)=>{
   function path(group,hit=false){
     const p=document.createElementNS(svg.namespaceURI,'path');
     p.style.color=color;p.dataset.ring=i;
     if(hit)p.classList.add('hit');
     svg.querySelector('.'+group).append(p);
     return p;
   }
   return {back:[path('back',true),path('back')],front:[path('front',true),path('front')],face:path('planes')};
 });
 function paint(rows){
   const stamp=rows.join(';');
   if(stamp===painted)return;
   painted=stamp;
   const [r,u,z]=rows;
   const corners=r.map((x,i)=>{const s=z[i]>0?-27:27;return [s*x,-s*u[i]]});
   parts.forEach(({front,back,face},i)=>{
     const x=r[i],y=-u[i],len=Math.hypot(x,y);
     const a=len?y/len:1,b=len?-x/len:0;
     const start='M'+62*a+' '+62*b,end=' '+(-62*a)+' '+(-62*b);
     const arc='A62 '+62*Math.abs(z[i])+' '+Math.atan2(b,a)*180/Math.PI+' 0 ';
     const sweep=Number(z[i]<0);
     for(const path of front)path.setAttribute('d',start+(z[i]?arc+sweep:'L')+end);
     for(const path of back)path.setAttribute('d',z[i]?start+arc+(1-sweep)+end:'');
     const p=corners[(i+1)%3],q=corners[(i+2)%3];
     face.setAttribute('d','M0 0L'+p+' '+[p[0]+q[0],p[1]+q[1]]+' '+q+'Z');
   });
 }
 function light(i,angle){
   panel.querySelectorAll('[data-ring]').forEach(p=>p.toggleAttribute('data-lit',+p.dataset.ring===i));
   tip.textContent=names[i]+(angle==null?'':' · '+angle+'°');
 }
 panel.onpointerover=e=>{
   const ring=e.target.closest('[data-ring]');
   if(!drag&&ring)light(+ring.dataset.ring);
 };
 panel.onpointerout=()=>{
   if(drag)return;
   panel.querySelectorAll('[data-lit]').forEach(p=>p.removeAttribute('data-lit'));sync();
 };
 panel.onpointerdown=e=>{
   if(drag||!e.isPrimary||e.button!==0||blocked())return;
   skipClick=null;
   const part=e.target.closest('[data-ring]'),button=e.target.closest('button');
   if(!part&&button!==handle&&(docked()||button))return;
   const g=drag={id:e.pointerId,x:e.clientX,y:e.clientY,left:panel.offsetLeft,top:panel.offsetTop,button};
   if(part){
     stopSpin();
     const axis=g.axis=+part.dataset.ring;
     const [r,u,z]=g.start=basis(),j=(axis+1)%3,k=(axis+2)%3;
     const rect=svg.getBoundingClientRect(),cx=rect.left+rect.width/2,cy=rect.top+rect.height/2;
     g.face=part===parts[axis].face;
     if(!button&&!g.face&&Math.abs(z[axis])>=.24){
       g.at=(x,y)=>Math.atan2(r[j]*(cy-y)-u[j]*(x-cx),u[k]*(x-cx)-r[k]*(cy-y));
       g.last=g.at(e.clientX,e.clientY);g.sum=0;
     }else{
       const pixels=180/(rect.width*144/208);
       g.dx=button||g.face?pixels:-u[axis]*pixels;
       g.dy=button||g.face?-pixels:-r[axis]*pixels;
     }
     light(axis);
   }
   (button||panel).setPointerCapture(e.pointerId);
 };
 panel.onpointermove=e=>{
   const g=drag;if(!g||g.id!==e.pointerId)return;
   const dx=e.clientX-g.x,dy=e.clientY-g.y;
   if(!g.moved&&Math.hypot(dx,dy)<(e.pointerType==='touch'?6:3))return;
   g.moved=true;
   if(g.axis==null){
     if(docked())return;
     const fraction=(d,length)=>Math.max(0,Math.min(1,d/Math.max(1,length)));
     position={x:fraction(g.left+dx,root.clientWidth-panel.offsetWidth),y:fraction(g.top+dy,root.clientHeight-panel.offsetHeight)};
     place();return;
   }
   if(g.at){
     const next=g.at(e.clientX,e.clientY),delta=next-g.last;
     g.sum+=Math.atan2(Math.sin(delta),Math.cos(delta));g.last=next;
   }
   const angle=Math.round(g.at?g.sum*180/Math.PI:g.dx*dx+g.dy*dy);
   if(g.angle===angle)return;
   g.angle=angle;
   const i=g.axis,j=(i+1)%3,k=(i+2)%3;
   const [c,s]=orbitTrig(angle);
   // Полный оборот возвращает ровно исходный базис.
   orient(g.start.map(row=>{
     const next=row.slice();
     next[j]=c*row[j]+s*row[k];next[k]=c*row[k]-s*row[j];
     return next;
   }));
   light(i,angle);
 };
 // A drag on a key must not also activate its click shortcut on release.
 let skipClick=null;
 panel.addEventListener('click',e=>{
   if(e.detail&&skipClick&&skipClick.contains(e.target)){e.preventDefault();e.stopImmediatePropagation()}
   skipClick=null;
 },true);
 function finish(e){
   if(!drag||e.pointerId!==drag.id)return;
   const g=drag;drag=null;
   skipClick=g.moved?g.button:null;
   if(e.type==='pointerup'){
     if(g.moved&&g.axis==null&&!docked())save();
     // После вращения пальцем Chrome иногда не даёт click при следующем касании.
     if(!g.moved&&g.button===handle&&e.pointerType==='touch'){
       handle.click();skipClick=handle;
     }
     if(g.face&&!g.moved)choose(g.axis,g.axis===0?g.start[2][0]>0:g.start[2][g.axis]<0);
   }
   panel.onpointerout();
 }
 panel.onpointerup=panel.onpointercancel=panel.onlostpointercapture=finish;
 return {paint,clear,get busy(){return !!drag}};
}
function orbitTrig(degrees){
 const d=(degrees%360+360)%360;
 if(d%45===0){
   const h=Math.SQRT1_2,s=[0,h,1,h,0,-h,-1,-h];
   return [s[(d/45+2)%8],s[d/45]];
 }
 const a=degrees*Math.PI/180;
 return [Math.cos(a),Math.sin(a)];
}
// Общий пульт встроенного поля. Названия остаются доступны с клавиатуры
// и на сенсорном экране, где штатная подсказка title не открывается.
function mountViewIcons(){
 const tip=document.createElement('output');
 tip.id='control-tip';tip.hidden=true;
 document.body.append(tip);
 let timeout;
 const paths={
   field:'M3 3H21V21H3Z M9 3V21 M15 3V21 M3 9H21 M3 15H21',
   bi:'M12 1L22 12 12 23 2 12Z M2 12L12 15 22 12 12 9Z M12 1V9 M12 15V23',
   tips:'M3 3H21L12 12Z M3 21H21L12 12Z M12 3V21',
   tetra:'M12 2L22 17 9 22 2 16Z M12 2L9 22 M2 16L22 17',
   sierpinski:'M12 2L23 21H1Z M6.5 11.5H17.5L12 21Z M9.25 6.75H14.75L12 11.5Z M3.75 16.25H9.25L6.5 21Z M14.75 16.25H20.25L17.5 21Z',
   'edit-toggle':'M3 21L5 15 17 3 21 7 9 19Z M5 15L9 19 M14 6L18 10',
   'mirror-toggle':'M12 1V23 M8 5L2 18H8Z M16 5L22 18H16Z',
   'face-bg':'M2 10L12 4 22 10 12 16Z M2 15L12 21 22 15 M8 13L18 7 M5 11L15 5'
 };
 function icon(button,name,text){
   const path=paths[button.dataset.mode||button.id];
   const description=button.title;
   button.classList.remove('gz-hx','icon');
   button.classList.add('view-icon');
   button.dataset.userLabel='';
   button.setAttribute('aria-label',name);
   button.title=name+(description?' · '+description:'');
   if(path)button.innerHTML='<svg viewBox="0 0 24 24" aria-hidden="true"><path d="'+path+'"/></svg>';
   else{const label=document.createElement('span');label.textContent=text;button.replaceChildren(label)}
   const show=()=>{
     clearTimeout(timeout);
     tip.textContent=button.getAttribute('aria-label');
     tip.hidden=false;
     const r=button.getBoundingClientRect();
     tip.style.left=Math.max(2,Math.min(innerWidth-tip.offsetWidth-2,r.left+(r.width-tip.offsetWidth)/2))+'px';
     tip.style.top=(r.top<innerHeight/2?r.bottom+3:r.top-tip.offsetHeight-3)+'px';
   };
   const hide=()=>{clearTimeout(timeout);tip.hidden=true};
   button.addEventListener('pointerenter',e=>{if(e.pointerType==='mouse')show()});
   button.addEventListener('pointerleave',e=>{if(e.pointerType==='mouse')hide()});
   button.addEventListener('focus',()=>{if(button.matches(':focus-visible'))show()});
   button.addEventListener('blur',hide);
   button.addEventListener('pointerdown',e=>{if(e.pointerType!=='mouse'){show();timeout=setTimeout(hide,1200)}});
 }
 const get=id=>document.getElementById(id);
 const names={field:'Исходник',bi:'Бирамида',tips:'Общая вершина',tetra:'Тетраэдр',sierpinski:'Серпинский'};
 for(const b of document.querySelectorAll('nav [data-mode]'))if(names[b.dataset.mode])icon(b,names[b.dataset.mode]);
 icon(get('back'),'Вернуться в 2D','2D');
 icon(get('examples'),'Открыть отдельное окно 3D','↗');
 icon(get('growth'),'Построчный XOR','⊕↓');
 icon(get('edit-toggle'),'Разметка');
 icon(get('mirror-toggle'),'Оси зеркал');
 icon(get('face-bg'),'Фон граней');
 icon(get('zero'),'Нули','0');
 const opacity=get('opacity-step');
 icon(opacity,'Прозрачность','');
 opacity.onclick=()=>{
   const slider=get('opacity');
   slider.value=(Math.floor(slider.valueAsNumber/20)+1)*20%120;
   slider.dispatchEvent(new Event('input'));
   slider.dispatchEvent(new Event('change'));
 };
}
