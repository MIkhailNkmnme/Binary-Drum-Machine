// Shared by the study and the live draft. The saved arrangement contains
// placements and reflections. Each new frame supplies its own bits.
(() => {
  "use strict";
  const api=window.RhombTipLayout, grid=window.RhombBlueLayout;
  if(!api||!grid)return;
  const {pieces,fits,initial}=api,N=pieces.length,W=1023;
  const names=pieces.map(([f],i)=>f===1?"О":f*f+"-"+String(i+1-pieces.findIndex(t=>t[0]===f)).padStart(2,"0"));
  const windows={all:[0,0,W,W],bottom:[256,703,511,320],left:[0,256,256,511],right:[767,256,256,511]};
  const inks=["#89aecc","#ffd079","#c3a6fb","#58dfc2"];
  const directions=["↑","→","↓","←"];
  const cos=[1,0,-1,0],sin=[0,1,0,-1];
  const triangle=api.blueTriangle;
  // Dragging keeps the grabbed bit under the pointer. All collisions are
  // determined from complete integer row intervals, never the painted outline.
  function landing(state,shapes,from,dx,dy){
    const home=shapes[from],core=api.blueCore(state.square);
    const t=triangle([home.x+dx,home.y+dy,home.q],from);
    const valid=p=>Math.abs(p.x)<=32768&&Math.abs(p.y)<=32768&&!core.blocked(p);
    if(!valid(t))return {t};
    const ids=[],occupied=[t],parked=[];
    shapes.forEach((p,i)=>{
      if(i===from)return;
      if(t.intersects(p))ids.push(i);
      else occupied.push(p);
    });
    const next=api.bluePlaces(state).slice();
    next[from]=[t.x,t.y,t.q];
    const clear=p=>valid(p)&&!occupied.some(p.intersects);
    // Translate a whole group into the vacated triangle whenever it fits.
    // Otherwise keep each triangle intact, starting with the largest one.
    ids.sort((i,j)=>shapes[j].area-shapes[i].area);
    for(const i of ids){
      const old=shapes[i];
      let p=triangle([old.x-dx,old.y-dy,old.q],i);
      if(!clear(p)){
        if(fits(from,i))p=home;
        else p=null;
        if(!p||!clear(p)){
          p=null;
          // Try spare space around the former position. These are candidate
          // translations only. Every accepted spot is checked cell for cell.
          const step=old.h,cx=home.x-Math.floor((old.left+old.right)/2)+old.x,
            cy=home.y-Math.floor((old.top+old.bottom)/2)+old.y;
          for(let ring=0;ring<=12&&!p;ring++){
            for(let a=-ring;a<=ring&&!p;a++)for(let b=-ring;b<=ring;b++){
              if(Math.max(Math.abs(a),Math.abs(b))!==ring)continue;
              const candidate=triangle([cx+a*step,cy+b*step,old.q],i);
              if(clear(candidate)){p=candidate;break;}
            }
          }
          if(!p){
            // Detached cells have no fixed frame edge. Use a clear strip
            // beyond the occupied extent if the immediate area is full.
            const right=Math.max(W,...occupied.map(s=>s.right+1));
            p=triangle([right+old.x-old.left,old.y,old.q],i);
            if(!clear(p))return {t};
          }
        }
      }
      occupied.push(p);parked.push(p);
      next[i]=[p.x,p.y,p.q];
    }
    return {t,ids,parked,next};
  }
  // A separate grip keeps map selection and panel movement independent.
  function movable(panel,grip){
    const key="romb.blue.map.position.v1";
    let pos,drag;
    try{
      const v=JSON.parse(localStorage.getItem(key));
      if(Array.isArray(v)&&v.length===2&&v.every(Number.isFinite))pos=v;
    }catch{}
    function place(){
      const root=panel.offsetParent;
      if(!root||!pos)return;
      const x=Math.max(0,Math.min(pos[0],root.clientWidth-panel.offsetWidth));
      const y=Math.max(0,Math.min(pos[1],root.clientHeight-panel.offsetHeight));
      Object.assign(panel.style,{left:x+"px",top:y+"px",right:"auto",bottom:"auto"});
    }
    grip.onpointerdown=e=>{
      if(e.button!==0||drag)return;
      e.preventDefault();
      drag={id:e.pointerId,x:e.clientX-panel.offsetLeft,y:e.clientY-panel.offsetTop,prev:pos};
      grip.setPointerCapture(e.pointerId);
    };
    grip.onpointermove=e=>{
      if(drag?.id!==e.pointerId)return;
      pos=[e.clientX-drag.x,e.clientY-drag.y];
      place();
    };
    function reset(){
      pos=null;
      for(const prop of ["left","top","right","bottom"])panel.style.removeProperty(prop);
      try{localStorage.removeItem(key);}catch{}
    }
    function stop(e){
      if(drag?.id!==e.pointerId)return;
      const prev=drag.prev;
      drag=null;
      if(e.type!=="pointerup"){pos=prev;return pos?place():reset();}
      if(!pos)return;
      pos=[panel.offsetLeft,panel.offsetTop];
      try{localStorage.setItem(key,JSON.stringify(pos));}catch{}
    }
    grip.onpointerup=grip.onpointercancel=grip.onlostpointercapture=stop;
    grip.ondblclick=reset;
    if(window.ResizeObserver){
      const observer=new ResizeObserver(place);
      observer.observe(panel);observer.observe(panel.parentElement);
    }
    window.addEventListener("resize",place);
    return place;
  }
  function destinations(state,from){
    const places=api.bluePlaces(state),shapes=places.map(triangle),home=shapes[from];
    const targets=[],seen=new Set();
    // The first cell on a candidate's top row is an extreme point of
    // one of its pieces. Test all four rotations, not just vertical ones.
    for(const shape of shapes){
      if(shape.area>home.area)continue;
      for(const [x,y] of shape.corners)for(let q=0;q<4;q++){
        const key=[x,y,q].join(',');
        if(seen.has(key))continue;
        seen.add(key);
        const t=triangle([x,y,q],from),ids=[];
        let area=0;
        for(let i=0;i<N;i++){
          const item=shapes[i];
          if(i===from||item.area>t.area||!item.corners.every(t.contains))continue;
          ids.push(i);
          area+=item.area;
        }
        // The original pieces are disjoint. Convex containment plus the
        // exact number of cells proves there are no gaps or partial pieces.
        if(area===t.area)targets.push({...t,ids});
      }
    }
    return {from,home,targets,places,target:null};
  }
  function exchange(state,move,target){
    const {home,from,places}=move;
    const next=places.slice(),q=(home.q-target.q+4)%4;
    next[from]=[target.x,target.y,target.q];
    for(const i of target.ids){
      const {x:tx,y:ty,q:r}=triangle(places[i],i),dx=tx-target.x,dy=ty-target.y;
      const x=home.x+cos[q]*dx-sin[q]*dy,y=home.y+sin[q]*dx+cos[q]*dy;
      next[i]=[x,y,(r+q)%4];
    }
    return api.valid({...state,[state.square?"places22":"places24"]:next});
  }
  function editor(panel,onEdit,draft=false,refreshField){
    panel.classList.add("blue-work");
    const button=(id,text,title)=>'<button type="button" class="gz-hx" data-blue="'+id+'" title="'+title+'" aria-label="'+title+'"><span class="gz-nm">'+text+'</span></button>';
    const levels=[0,1,4,16,64],key="romb.blue.level."+(draft?"draft":"study");
    let level=0,expanded=true;
    try{
      const saved=Number(localStorage.getItem(key));
      if(levels.includes(saved))level=saved;
      expanded=localStorage.getItem(key+".open")!=="0";
    }catch{}
    const bright=i=>!level||pieces[i][0]**2===level;
    panel.innerHTML=(draft?'<div class="blue-grip" data-blue="grip" title="Перетащите миникарту · двойной щелчок возвращает её вправо">✥ Карта 85</div>':"")+'<div class="blue-tools">'+
      '<select data-blue="zoom" aria-label="Участок миникарты"><option value="all">Весь ромб</option><option value="bottom">Низ</option><option value="left">Слева</option><option value="right">Справа</option></select>'+
      button("square","22 / 24","Оставить целый квадрат или собрать 24 детали снизу")+
      (draft?button("expand","⤢","Увеличить или уменьшить миникарту")+button("fold","−","Свернуть или развернуть миникарту"):"")+
      '</div><div class="blue-body"><div class="blue-tools blue-levels">'+
      button("levels","Уровни","Развернуть или свернуть выбор уровня")+
      '<div data-blue="tiers" role="group" aria-label="Выделение уровня">'+
      levels.map(n=>button("level-"+n,n||"Все",n?"Выделить уровень "+n+" на карте и на поле":"Показать все 85 деталей с обычной яркостью")).join("")+
      '</div></div><div class="blue-tools blue-weave">'+
      button("weave","Три серпа","Собрать три стороны чередованием клеток уровней 4, 16 и 64. Правая вершина 4-04 сохраняется")+
      button("sideSwap","Бока ↓","Отдельный вариант трёх серпов. Обменять верхние боковые части квадрата с наружными нижними треугольниками")+
      button("edges","Контуры","Показать или скрыть границы всех 85 мест на поле")+
      '</div><div class="blue-tools">'+
      button("outside","Снаружи","Копии на внешних сторонах по схеме кадра −1049")+
      button("inside","До центра","Добавить зеркальные копии и восстановление внутри квадрата")+
      '</div><canvas data-blue="map" aria-label="Выберите деталь и второе место одинаковой формы"></canvas>'+
      '<div class="blue-legend" aria-label="Весь ромб">'+
      '<span data-blue="turned"></span><span data-blue="mirrored"></span></div>'+
      '<div class="blue-stats" data-blue="stats"></div><div class="blue-tools">'+
      '<select data-blue="source" aria-label="Выбранная деталь"></select><select data-blue="target" aria-label="С какой деталью поменять местами"></select></div>'+
      '<div class="blue-tools">'+button("move","Перенос","Временно снять деталь и выбрать место для обмена с одной или несколькими деталями")+
      button("mirror","↔","Отразить выбранную деталь относительно её оси")+
      button("undo","↶","Отменить изменение")+button("redo","↷","Вернуть изменение")+
      button("original","Исходная","Все 85 деталей до перестановок · 1 + 4 + 16 + 64")+
      button("reset","Сброс","Вернуть сборку по полосам с 24 деталями внизу")+'</div>'+
      '<div class="blue-hint" data-blue="message" aria-live="polite"></div></div>';
    const el=k=>panel.querySelector('[data-blue="'+k+'"]'),canvas=el("map"),c=canvas.getContext("2d");
    let state,layout,selected=-1,frameKey,viewBox,notice="",stamp="",seams=0,actual=0;
    const past=[],future=[];
    let moving=null,held=null,placePanel;
    function showLevels(){
      el("tiers").hidden=!expanded;
      el("levels").setAttribute("aria-expanded",String(expanded));
      el("levels").querySelector("span").textContent=expanded?"Уровни":"Уровни · "+(level||"Все");
      for(const [j,n] of levels.entries()){
        const item=el("level-"+n);
        item.setAttribute("aria-pressed",String(n===level));
        item.style.setProperty("--tier",j?inks[j-1]:"#ecf6ff");
      }
    }
    el("levels").onclick=()=>{
      expanded=!expanded;showLevels();
      try{localStorage.setItem(key+".open",expanded?"1":"0");}catch{}
      placePanel?.();
    };
    for(const n of levels)el("level-"+n).onclick=()=>{
      if(held)return;
      level=n;
      if(!moving&&selected>=0&&!bright(selected))selected=-1;
      notice="";
      try{localStorage.setItem(key,String(n));}catch{}
      showLevels();draw();
    };
    showLevels();
    const backdrop=document.createElement("canvas"),texture=document.createElement("canvas");
    const tex=texture.getContext("2d");
    let fieldImage;
    function mapTexture(){
      if(!fieldImage){
        texture.width=texture.height=W;
        fieldImage=tex.createImageData(W,W);
      }
      new Uint32Array(fieldImage.data.buffer).set(layout.words);
      tex.putImageData(fieldImage,0,0);
      for(const t of layout.extras){
        const image=tex.createImageData(t.width,t.height);
        new Uint32Array(image.data.buffer).set(t.words);
        t.preview??=document.createElement("canvas");
        t.preview.width=t.width;t.preview.height=t.height;
        t.preview.getContext("2d").putImageData(image,0,0);
      }
    }
    const mirrored=i=>state.slots[i]>=N;
    const name=i=>names[state.slots[i]%N]+(mirrored(i)?" ↔":"");
    const describe=i=>name(i)+" "+directions[layout.place[i][2]/90]+" "+layout.place[i][2]+"°";
    const detail=i=>describe(i)+(mirrored(i)?" · зеркально":" · без отражения");
    function commit(next,keep=false){
      moving=null;
      if(!keep){
        past.push(state);if(past.length>60)past.shift();
        future.length=0;
      }
      state=next;
      onEdit(state);
    }
    function choose(i){
      if(!layout)return;
      if(moving){
        if(i===moving.from)return cancelMove();
        const target=moving.targets.find(t=>t.ids.includes(i));
        if(target)finishMove(target);
        return;
      }
      notice="";
      if(i<0||selected===i){selected=-1;draw();return;}
      if(selected<0||!fits(selected,i)){selected=i;draw();return;}
      const slots=state.slots.slice(),a=selected;
      notice=name(a)+" ⇄ "+name(i);
      [slots[a],slots[i]]=[slots[i],slots[a]];
      selected=-1;
      commit({...state,slots});
    }
    function select(i){
      moving=null;
      selected=i;notice="";draw();
    }
    function startDrag(i,point){
      if(!layout||!point)return;
      held={from:i,point};
      select(i);
    }
    function moveDrag(point){
      if(!held||!point)return;
      const dx=point[0]-held.point[0],dy=point[1]-held.point[1];
      if(dx===held.dx&&dy===held.dy)return;
      const result=landing(state,layout.shapes,held.from,dx,dy);
      Object.assign(held,{dx,dy,result});
      el("message").textContent=!result.next?"Сюда перенести нельзя."
        :result.ids.length?"В свободное место перейдёт деталей · "+result.ids.length
        :"Свободно · отпустите деталь";
      refreshField?.();
    }
    function endDrag(point){
      if(!held)return;
      if(point)moveDrag(point);
      const {result,dx,dy,from}=held;
      held=null;
      const next=point&&(dx||dy)&&result?.next&&api.valid({...state,[state.square?"places22":"places24"]:result.next});
      if(!next){notice=point&&(dx||dy)?"Перенос отменён.":"";draw();return;}
      notice=name(from)+" · "+(result.ids.length?"перемещено вместе с ней "+result.ids.length:"перенесена");
      commit(next);
    }
    function cancelMove(){
      moving=null;notice="";draw();
    }
    function finishMove(target){
      const next=exchange(state,moving,target);
      if(!next){el("message").textContent="Контур не совпал. Выберите другое место.";return;}
      notice=target.ids.length===1?"Обмен · "+name(moving.from)+" ⇄ "+name(target.ids[0])
        :"На свободное место перешло деталей · "+target.ids.length;
      selected=moving.from;
      commit(next);
    }
    function outline(t,color,dashed=false,thick=false){
      const e=t.w-2*t.h+1;
      c.save();c.translate(t.x+.5,t.y+.5);c.rotate(t.q*Math.PI/2);
      c.beginPath();c.moveTo(e/2,-.5);c.lineTo(t.h-.5+e,t.h-.5);c.lineTo(.5-t.h,t.h-.5);c.closePath();
      const unit=1/viewBox[2];
      c.lineJoin="round";
      if(dashed)c.setLineDash([10*unit,6*unit]);
      c.lineWidth=(thick?11:5)*unit;c.strokeStyle="#04101a";c.stroke();
      c.lineWidth=(thick?6:2.5)*unit;c.strokeStyle=color;c.stroke();c.restore();
    }
    function preview(point){
      if(!moving)return;
      const {home,targets,from}=moving;
      c.save();c.setTransform(1,0,0,1,0,0);c.clearRect(0,0,canvas.width,canvas.height);c.drawImage(backdrop,0,0);c.restore();
      let target=null,best=Infinity;
      if(point)for(const t of targets){
        if(!t.contains(point))continue;
        const dist=(point[0]-t.center[0])**2+(point[1]-t.center[1])**2;
        if(dist<best){target=t;best=dist;}
      }
      moving.target=target;
      if(target)outline(target,"#40ff88",false,true);
      else if(point&&!home.contains(point)){
        const x=home.x+point[0]-home.center[0],y=home.y+point[1]-home.center[1];
        outline({...home,x,y},"#ff647c",true,true);
      }
      const status=target ? "Отдать сюда · забрать "+target.ids.length+" шт."
        : !targets.length ? "Нет точного совпадения."
        : "Выберите контур · мест "+targets.length;
      const message="Временно снята "+name(from)+"\n"+status;
      if(el("message").textContent!==message)el("message").textContent=message;
    }
    function sidePaths(ctx,external){
      ctx.beginPath();
      for(const sign of [-1,1]){
        const x=511.5+sign*255.5,y=external?639.5:383.5;
        ctx.moveTo(x,y-127.5);
        ctx.lineTo(x+sign*(external?128:-128),y);
        ctx.lineTo(x,y+127.5);
        ctx.closePath();
      }
    }
    // Use the same placements as the map, but stroke in screen pixels. The
    // camera's rounded origin is also used for picking the exact source cell.
    function paintField(ctx,projection,show,editable,scale,ox,oy,ratio){
      const active=editable?selected:-1;
      const move=editable&&held?.result;
      if(!show&&active<0&&!move&&!level)return;
      ctx.save();
      ctx.setTransform(scale,0,0,scale,-ox,-oy);
      ctx.lineJoin="round";
      const shapes=projection.shapes;
      function path(t){
        const e=t.w-2*t.h+1;
        ctx.save();
        ctx.translate(t.x+.5,t.y+.5);ctx.rotate(t.q*Math.PI/2);
        ctx.beginPath();ctx.moveTo(e/2,-.5);
        ctx.lineTo(t.h-.5+e,t.h-.5);ctx.lineTo(.5-t.h,t.h-.5);ctx.closePath();
        ctx.restore();
      }
      function stroke(t,color,width,dash=false){
        path(t);
        const unit=ratio/scale;
        ctx.setLineDash(dash?[6*unit,4*unit]:[]);
        ctx.lineWidth=(width+1.4)*unit;
        ctx.strokeStyle="#061520";ctx.stroke();
        ctx.lineWidth=width*unit;
        ctx.strokeStyle=color;ctx.stroke();
      }
      // Display-only tint after composition, including playback. The binary
      // mask, palette, positions and count of seams stay untouched.
      for(let i=0;i<N;i++){
        if(!bright(i)){
          path(shapes[i]);ctx.fillStyle="rgba(5,16,26,.80)";ctx.fill();
        }
        if(show)stroke(shapes[i],bright(i)?inks[Math.log2(pieces[i][0])]:"#344b58",1);
      }
      if(show&&projection.sideSwap){
        ctx.save();
        for(const external of [false,true]){
          sidePaths(ctx,external);
          ctx.lineWidth=1.6*ratio/scale;ctx.strokeStyle="#ff966d";ctx.stroke();
        }
        ctx.restore();
      }
      if(move){
        const src=shapes[held.from];
        ctx.save();path(src);ctx.clip();
        ctx.clearRect(src.left,src.top,src.right-src.left+1,src.bottom-src.top+1);ctx.restore();
        stroke(src,"#ffb670",2,true);
        for(const i of move.ids||[])stroke(shapes[i],"#ffb670",2);
        for(const p of move.parked||[])stroke(p,"#7adfff",2,true);
        stroke(move.t,move.next?"#65ffab":"#ff5268",2.8);
      }else if(active>=0){
        for(let i=0;i<N;i++)if(i!==active&&(moving?moving.targets.some(t=>t.ids.includes(i)):fits(active,i)))stroke(shapes[i],"#fff5bc",1.4);
        stroke(shapes[active],"#ff8165",2.6);
      }
      ctx.restore();
    }
    // Arrows describe the slot. The mirror mark travels with the source
    // triangle, even when it moves to a slot pointing the other way.
    function mark(i,angle,width,height,small,wide){
      const flipped=angle===2, reflected=mirrored(i);
      const radius=small?(wide?5.5:8.6):height<100?13:19;
      c.globalAlpha=bright(i) ? 1 : .24;
      c.translate((width-1)/2,height*.66);
      if(reflected){
        c.beginPath();
        // A sideways label runs along the altitude. Keep its dot to one side.
        const side=angle%2===1;
        c.arc(side?-height*.41:0,side?0:-height*.4,Math.min(15,height*.15),0,Math.PI*2);
        c.lineWidth=small?2:3;c.strokeStyle="#40102e";c.stroke();
        c.fillStyle="#ff3786";c.fill();
      }
      c.rotate(-angle*Math.PI/2);
      const label=small&&!wide?"":names[state.slots[i]%N].split("-").pop().replace(/^0/,"");
      const size=small?10:height<100?18:30;
      c.font="bold "+size+"px system-ui";
      c.fillStyle="#071520";c.textAlign="right";c.textBaseline="middle";
      if(label && angle%2===1)c.translate((angle===1?1:-1)*height*.1,0);
      const offset=label?(c.measureText(label).width+size*.14)/2:0;
      if(label)c.fillText(label,offset-radius-size*.14,0);
      c.translate(offset,0);
      c.rotate(angle*Math.PI/2);
      if(flipped){
        c.beginPath();c.arc(0,0,radius,0,Math.PI*2);c.fill();
      }
      const r=radius*(flipped ? .58 : .78);
      c.strokeStyle=flipped?"#ffffff":"#071520";
      c.lineWidth=radius*.24;c.lineCap=c.lineJoin="round";
      c.beginPath();c.moveTo(0,r);c.lineTo(0,-r);
      c.moveTo(-r*.75,-r*.12);c.lineTo(0,-r);c.lineTo(r*.75,-r*.12);c.stroke();
    }
    function draw(refresh=true){
      if(!layout)return;
      let [x,y,w,h]=windows[el("zoom").value];
      if(el("zoom").value==="all"){
        x=Math.min(0,...layout.shapes.map(t=>t.left));
        y=Math.min(0,...layout.shapes.map(t=>t.top));
        w=Math.max(W,...layout.shapes.map(t=>t.right+1))-x;
        h=Math.max(W,...layout.shapes.map(t=>t.bottom+1))-y;
      }
      // Keep each side fully accessible on a narrow screen.
      const zoom=Math.min(1024/w,1024/h);
      canvas.classList.toggle("blue-portrait",h>w);
      canvas.width=Math.ceil(w*zoom);canvas.height=Math.ceil(h*zoom);
      viewBox=[x,y,zoom];
      c.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
      c.fillStyle="#101e2b";c.fillRect(256,256,511,511);
      if(state.weave)mapTexture();
      if(state.sideSwap){
        c.save();sidePaths(c,false);c.clip();c.drawImage(texture,0,0);c.restore();
        sidePaths(c,false);c.strokeStyle="#ff966d";c.lineWidth=3;c.stroke();
      }
      const original=!state.weave&&state.square&&state.slots.every((id,i)=>id===i&&layout.place[i].every((v,j)=>v===pieces[i][j+5]));
      let match=0,up=0,down=0;
      const options=[],count=[0,0,0,0],turned=[],reflected=[];
      for(let i=0;i<N;i++){
        const [l,t,d]=layout.place[i],angle=d/90;
        const [f,,,width,height]=pieces[i];
        if(bright(i)){
          count[angle]++;
          if(angle===2)turned.push(names[state.slots[i]%N]);
          if(mirrored(i))reflected.push(names[state.slots[i]%N]);
        }
        const candidate=moving?moving.targets.some(t=>t.ids.includes(i)):selected>=0&&fits(i,selected);
        if(candidate&&i!==selected){match++;options.push(i);}
        const shape=layout.shapes[i];
        if(shape.top>=703&&shape.bottom<W&&shape.left>=256&&shape.right<=766&&angle%2===0){
          if(angle===0)up++;else down++;
        }
        if(moving?.from===i)continue;
        c.save();c.translate(l+.5,t+.5);c.rotate(angle*Math.PI/2);
        c.beginPath();c.moveTo((width-1)/2,-.5);c.lineTo(width-.5,height-.5);c.lineTo(-.5,height-.5);c.closePath();
        c.fillStyle=i===selected?"#ff8165":candidate?"#fff5bc":inks[Math.log2(f)];
        c.globalAlpha=!bright(i) ? .18 : (level||selected<0||candidate||i===selected ? 1 : .39);c.fill();
        if(state.weave&&i!==selected&&!candidate){
          c.save();c.clip();
          c.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
          c.globalAlpha*=.88;
          c.drawImage(texture,0,0);
          for(const t of layout.extras)c.drawImage(t.preview,...t.at);
          c.restore();
        }
        c.strokeStyle=i===selected?"white":mirrored(i)?"#ff3786":"#05111b";
        c.lineWidth=i===selected||mirrored(i)?3:1.4;c.stroke();
        mark(i,angle,width,height,f===8,el("zoom").value!=="all");
        c.restore();
      }
      if(state.sideSwap){
        sidePaths(c,true);c.strokeStyle="#ff966d";c.lineWidth=3;c.stroke();
      }
      if(moving){
        for(const t of moving.targets)outline(t,"#9effd6");
        outline(moving.home,"#ffb670",true,true);
        if(el("zoom").value==="all"){
          c.textAlign="center";c.fillStyle="#ffbd83";c.font="bold 44px system-ui";
          c.fillText("Временно",511,405,240);
          c.save();c.translate(511,502);c.rotate(moving.home.q*Math.PI/2);
          c.beginPath();c.moveTo(0,-60);c.lineTo(90,30);c.lineTo(-90,30);c.closePath();
          c.fillStyle=inks[Math.log2(pieces[moving.from][0])];c.fill();c.restore();
          c.fillText(name(moving.from),511,645);
        }
      }else if(el("zoom").value==="all"){
        c.textAlign="center";c.fillStyle="#a8bfcf";c.font="44px system-ui";
        c.fillText(level?"Уровень · "+level:state.copies===1?"Снаружи":state.copies===2?"До центра":state.sideSwap?"Бока ↓ · 85":state.weave?"Три серпа · 85":original?"Исходная · 85":"Весь ромб · "+N,511,407,state.sideSwap?240:480);
        c.fillStyle="#ddf9f8";c.font="bold 54px system-ui";
        c.fillText("↑ "+count[0]+"    ↓ "+count[2],511,484);
        c.fillText("← "+count[3]+"    → "+count[1],511,555);
        if(original&&selected<0){
          c.font="bold 48px system-ui";
          ["1","4","16","64"].forEach((n,j)=>{
            c.fillStyle=level&&Number(n)!==level?"#506071":inks[j];c.fillText(n,349+108*j,639);
            if(j<3){c.fillStyle="#a8bfcf";c.fillText("+",403+108*j,639);}
          });
        }
        if(selected>=0){c.fillStyle="#ffb598";c.font="bold 43px system-ui";c.fillText(describe(selected),511,641,470);}
      }
      panel.querySelector(".blue-legend").setAttribute("aria-label",level?"Уровень "+level:"Весь ромб");
      el("turned").textContent="180° · "+turned.length;
      el("turned").title="Вершиной вниз · "+(turned.join(", ")||"нет");
      el("mirrored").textContent="Зеркально · "+reflected.length;
      el("mirrored").title="Отражены · "+(reflected.join(", ")||"нет");
      const a=el("source"),b=el("target");
      a.length=b.length=0;
      a.add(new Option("Деталь…",-1));
      for(let i=0;i<N;i++)a.add(new Option(describe(i),i));
      a.value=String(selected);
      b.add(new Option("Обмен…",-1));
      for(const i of options)b.add(new Option(describe(i),i));
      b.disabled=!match||!!moving;
      el("move").disabled=selected<0;
      el("move").setAttribute("aria-pressed",String(!!moving));
      el("move").querySelector("span").textContent=moving?"Отмена":"Перенос";
      el("move").title=moving?"Вернуть деталь на место · Esc":"Снять деталь и выбрать место для обмена";
      el("move").setAttribute("aria-label",el("move").title);
      el("mirror").disabled=selected<0||!!moving;
      el("mirror").setAttribute("aria-pressed",String(selected>=0&&state.slots[selected]>=N));
      el("undo").disabled=!past.length||!!moving;el("redo").disabled=!future.length||!!moving;
      for(const key of ["source","square","reset","original"])el(key).disabled=!!moving;
      el("square").disabled=!!moving||!!state.weave;
      el("weave").disabled=el("sideSwap").disabled=el("edges").disabled=!!moving;
      el("sideSwap").setAttribute("aria-pressed",String(!!state.sideSwap&&!state.copies));
      el("outside").disabled=el("inside").disabled=!!moving;
      el("outside").setAttribute("aria-pressed",String(state.copies===1));
      el("inside").setAttribute("aria-pressed",String(state.copies===2));
      el("weave").setAttribute("aria-pressed",String(!!state.weave&&!state.sideSwap));
      el("weave").title=state.weave&&!state.sideSwap?"Вернуть обычное содержимое деталей":"Чередовать клетки трёх уровней в исходных 85 местах карты с 22 нижними деталями";
      el("weave").setAttribute("aria-label",el("weave").title);
      el("edges").setAttribute("aria-pressed",String(!!(state.lines||state.diagram)));
      el("square").setAttribute("aria-pressed",String(state.square));
      el("original").setAttribute("aria-pressed",String(original));
      el("square").querySelector("span").textContent=(up+down)+" ↓";
      const hint=selected<0
        ? (draft?"Перетащите треугольник на поле или выберите на карте.":"Выберите треугольник на карте.")
        : match?"Светлые места — для обмена. «Перенос» ищет и группы.":"Нажмите «Перенос» для поиска группы.";
      el("message").textContent=(selected>=0?detail(selected)+"\n":"")+(notice||hint);
      el("stats").textContent="Низ  ↑ "+up+"  ↓ "+down+"   ·   Разрывы  "+(actual?seams:"—");
      if(!draft){
        el("stats").textContent+="\n"+(level?"Уровень "+level:"Весь ромб")+"  "+count.map((n,i)=>directions[i]+" "+n).join("    ");
      }
      if(moving){
        backdrop.width=canvas.width;backdrop.height=canvas.height;
        backdrop.getContext("2d").drawImage(canvas,0,0);
        preview(null);
      }
      placePanel?.();
      if(refresh)refreshField?.();
    }
    function sync(next,projection,cells,frame){
      if(!next||!projection){
        if(state){state=layout=moving=held=null;selected=-1;stamp="";past.length=future.length=0;}
        return;
      }
      const key=JSON.stringify(next);
      if(stamp===key&&frame===frameKey&&layout===projection)return;
      if(state&&state!==next&&(state.square!==next.square||state.slots.some((id,i)=>id!==next.slots[i])||
          (state.copies||0)!==(next.copies||0)||!!state.weave!==!!next.weave||!!state.sideSwap!==!!next.sideSwap||JSON.stringify(api.bluePlaces(state))!==JSON.stringify(api.bluePlaces(next)))){
        past.length=future.length=0;selected=-1;moving=held=null;
      }
      state=next;layout=projection;stamp=key;frameKey=frame;
      seams=actual=0;
      const owner=layout.owner;
      for(let y=703;y<W;y++)for(let j=y*W+256,end=y*W+766;j<end;j++){
        if(!owner[j]||!owner[j+1]||owner[j]===owner[j+1])continue;
        const a=cells[j]&3,b=cells[j+1]&3;
        if(a&&b){actual++;if(a!==b)seams++;}
      }
      draw(false);
    }
    function mapPoint(e){
      if(!layout)return null;
      const r=canvas.getBoundingClientRect(),[x,y,k]=viewBox;
      const col=Math.floor(x+(e.clientX-r.left)*canvas.width/r.width/k);
      const row=Math.floor(y+(e.clientY-r.top)*canvas.height/r.height/k);
      return [col,row];
    }
    const hit=p=>p&&layout?layout.shapes.findIndex(t=>t.contains(p)):-1;
    canvas.addEventListener("click",e=>{
      const point=mapPoint(e);
      if(!moving)return choose(hit(point));
      if(hit(point)===moving.from)return cancelMove();
      preview(point);
      if(moving.target)finishMove(moving.target);
    });
    canvas.addEventListener("pointermove",e=>{
      const point=mapPoint(e);
      if(moving){canvas.title="";preview(point);return;}
      const i=hit(point);
      const tip=i>=0?detail(i):"";
      if(canvas.title!==tip)canvas.title=tip;
    });
    canvas.addEventListener("pointerleave",()=>{if(moving)preview(null);});
    el("move").onclick=()=>{
      if(moving)return cancelMove();
      if(selected<0||!layout)return;
      moving=destinations(state,selected);
      notice="";
      draw();
    };
    panel.ownerDocument.addEventListener("keydown",e=>{
      if((!moving&&!held)||e.key!=="Escape"||panel.hidden)return;
      e.preventDefault();e.stopPropagation();held=null;cancelMove();
    },true);
    el("zoom").onchange=draw;
    el("source").onchange=e=>select(Number(e.target.value));
    el("target").onchange=e=>choose(Number(e.target.value));
    el("mirror").onclick=()=>{
      if(selected<0)return;
      const slots=state.slots.slice();slots[selected]=(slots[selected]+N)%(2*N);
      notice="";commit({...state,slots});
    };
    function travel(from,to){
      if(!from.length)return;
      selected=-1;notice="";to.push(state);commit(from.pop(),true);
    }
    el("undo").onclick=()=>travel(past,future);
    el("redo").onclick=()=>travel(future,past);
    el("weave").onclick=()=>{
      if(!layout||moving||held)return;
      selected=-1;el("zoom").value="all";
      const plain=state.weave&&!state.sideSwap;
      notice=plain?"":"Клетки трёх уровней · номера показывают места. ↶ вернёт прежнюю сборку.";
      commit(plain?{...state,weave:false}:state.sideSwap?{...state,sideSwap:false,copies:0}:{...initial(),square:true,weave:true});
    };
    el("sideSwap").onclick=()=>{
      if(!layout||moving||held)return;
      selected=-1;el("zoom").value="all";
      notice=state.sideSwap&&!state.copies?"":"Две пары треугольников · поворот на 180°. ↶ вернёт предыдущую сборку.";
      const base=state.weave?state:{...initial(),square:true,weave:true};
      commit({...base,sideSwap:!!state.copies||!state.sideSwap,copies:0});
    };
    function setCopies(mode){
      if(!state||moving||held)return;
      selected=-1;el("zoom").value="all";
      const next=state.copies===mode?0:mode;
      notice=next?"Схема −1049 · цвета текущего кадра. ↶ вернёт предыдущую сборку.":"Бока ↓ · без копий";
      commit(state.sideSwap?{...state,copies:next}:api.copies(next));
    }
    el("outside").onclick=()=>setCopies(1);
    el("inside").onclick=()=>setCopies(2);
    el("edges").onclick=()=>{
      if(!layout||moving||held)return;
      commit({...state,diagram:!(state.diagram||state.lines),lines:false});
    };
    el("original").onclick=()=>{
      if(!layout||moving)return;
      selected=-1;notice="";el("zoom").value="all";
      commit({...api.original(),diagram:state.diagram,lines:state.lines});
    };
    el("reset").onclick=()=>{selected=-1;notice="";commit(draft?{...initial(),diagram:state.diagram}:initial());};
    el("square").onclick=()=>{selected=-1;notice="";commit({...state,square:!state.square});};
    if(draft){
      panel.classList.add("blue-floating");
      placePanel=movable(panel,el("grip"));
      el("expand").onclick=()=>{panel.classList.remove("blue-folded");panel.classList.toggle("blue-expanded");};
      el("fold").onclick=()=>{
        const folded=panel.classList.toggle("blue-folded");
        el("fold").querySelector("span").textContent=folded?"◈":"−";
      };
      for(const evt of ["pointerdown","click","wheel","keydown","touchstart"])panel.addEventListener(evt,e=>e.stopPropagation());
    }
    return {sync,choose,select,hit,startDrag,moveDrag,endDrag,paintField,setCopies};
  }
  window.RhombBlueEditor=editor;
})();
