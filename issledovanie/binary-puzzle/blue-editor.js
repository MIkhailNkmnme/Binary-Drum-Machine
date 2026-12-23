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
  function triangle([k,q],i){
    const [,,,w,h]=pieces[i],e=w-2*h+1,x=k%W,y=Math.floor(k/W);
    const a=cos[q],b=sin[q];
    const point=(u,v)=>[x+a*u-b*v,y+b*u+a*v];
    return {x,y,q,w,h,area:h*(h+e),center:point(e/2,(h-1)*2/3),
      corners:[[0,0],[e,0],[1-h,h-1],[h-1+e,h-1]].map(([u,v])=>point(u,v)),
      contains([cx,cy]){
        const u=a*(cx-x)+b*(cy-y),v=a*(cy-y)-b*(cx-x);
        return v>=0&&v<h&&u>=-v&&u<=v+e;
      }};
  }
  function destinations(state,from){
    const places=api.bluePlaces(state),shapes=places.map(triangle),home=shapes[from];
    const targets=[],seen=new Set();
    // The first cell on a candidate's top row is an extreme point of
    // one of its pieces. Test all four rotations, not just vertical ones.
    for(const shape of shapes){
      if(shape.area>home.area)continue;
      for(const [x,y] of shape.corners)for(let q=0;q<4;q++){
        const key=(y*W+x)*4+q;
        if(seen.has(key))continue;
        seen.add(key);
        const t=triangle([y*W+x,q],from),ids=[];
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
    next[from]=[target.y*W+target.x,target.q];
    for(const i of target.ids){
      const [k,r]=places[i],dx=k%W-target.x,dy=Math.floor(k/W)-target.y;
      const x=home.x+cos[q]*dx-sin[q]*dy,y=home.y+sin[q]*dx+cos[q]*dy;
      next[i]=[y*W+x,(r+q)%4];
    }
    return api.valid({...state,[state.square?"places22":"places24"]:next});
  }
  function editor(panel,onEdit,draft=false,refreshField){
    panel.classList.add("blue-work");
    const button=(id,text,title)=>'<button type="button" class="gz-hx" data-blue="'+id+'" title="'+title+'" aria-label="'+title+'"><span class="gz-nm">'+text+'</span></button>';
    panel.innerHTML='<div class="blue-tools">'+
      '<select data-blue="zoom" aria-label="Участок миникарты"><option value="all">Весь ромб</option><option value="bottom">Низ</option><option value="left">Слева</option><option value="right">Справа</option></select>'+
      button("square","22 / 24","Оставить целый квадрат или собрать 24 детали снизу")+
      (draft?button("expand","⤢","Увеличить или уменьшить миникарту")+button("fold","−","Свернуть или развернуть миникарту"):"")+
      '</div><div class="blue-body"><canvas data-blue="map" aria-label="Выберите деталь и второе место одинаковой формы"></canvas>'+
      '<div class="blue-legend" aria-label="Весь ромб">'+
      '<span data-blue="turned"></span><span data-blue="mirrored"></span></div>'+
      '<div class="blue-stats" data-blue="stats"></div><div class="blue-tools">'+
      '<select data-blue="source" aria-label="Выбранная деталь"></select><select data-blue="target" aria-label="С какой деталью поменять местами"></select></div>'+
      '<div class="blue-tools">'+button("move","Перенос","Временно снять деталь и выбрать место для обмена с одной или несколькими деталями")+
      button("mirror","↔","Отразить выбранную деталь относительно её оси")+
      button("undo","↶","Отменить изменение")+button("redo","↷","Вернуть изменение")+
      button("reset","Сброс","Вернуть начальную сборку из 24 деталей")+'</div>'+
      '<div class="blue-hint" data-blue="message" aria-live="polite"></div></div>';
    const el=k=>panel.querySelector('[data-blue="'+k+'"]'),canvas=el("map"),c=canvas.getContext("2d");
    let state,layout,selected=-1,frameKey,viewBox,notice="",stamp="",seams=0,actual=0;
    const past=[],future=[];
    let moving=null;
    const backdrop=document.createElement("canvas");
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
    function drop(from,to){
      if(!layout)return;
      selected=from;
      if(to>=0 && to!==from && fits(from,to))return choose(to);
      notice=to>=0&&to!==from?"Размер не подходит. Выберите светлый контур.":"";
      draw();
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
    // Use the same placements as the map, but stroke in screen pixels. The
    // camera's rounded origin is also used for picking the exact source cell.
    function paintField(ctx,projection,show,editable,scale,ox,oy,ratio,drag){
      const active=editable ? drag?.piece ?? selected : -1;
      if(!show && active<0)return;
      const target=drag?.target ?? -1;
      ctx.save();
      ctx.setTransform(scale,0,0,scale,-ox,-oy);
      ctx.lineJoin="round";
      function path(i){
        const [l,t,d]=projection.place[i], [,,,w,h]=pieces[i];
        ctx.save();
        ctx.translate(l+.5,t+.5);
        ctx.rotate(d*Math.PI/180);
        ctx.beginPath();
        ctx.moveTo((w-1)/2,-.5);
        ctx.lineTo(w-.5,h-.5);
        ctx.lineTo(-.5,h-.5);
        ctx.closePath();
        ctx.restore();
      }
      function stroke(i,color,width){
        path(i);
        ctx.lineWidth=(width+1.4)*ratio/scale;
        ctx.strokeStyle="#061520";ctx.stroke();
        ctx.lineWidth=width*ratio/scale;
        ctx.strokeStyle=color;ctx.stroke();
      }
      if(show)for(let i=0;i<N;i++)stroke(i,inks[Math.log2(pieces[i][0])],1);
      if(active>=0){
        for(let i=0;i<N;i++)if(i!==active&&(moving?moving.targets.some(t=>t.ids.includes(i)):fits(active,i)))stroke(i,"#fff5bc",1.4);
        stroke(active,"#ff8165",2.6);
        if(target>=0&&target!==active)stroke(target,fits(active,target)?"#65ffab":"#ff5268",2.8);
        if(drag){
          ctx.translate(drag.dx/scale,drag.dy/scale);
          stroke(active,"#ffffff",1.7);
        }
      }
      ctx.restore();
    }
    // Arrows describe the slot. The mirror mark travels with the source
    // triangle, even when it moves to a slot pointing the other way.
    function mark(i,angle,width,height,small,wide){
      const flipped=angle===2, reflected=mirrored(i);
      const radius=small?(wide?5.5:8.6):height<100?13:19;
      c.globalAlpha=1;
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
      const [x,y,w,h]=windows[el("zoom").value];
      // Keep each side fully accessible on a narrow screen.
      const zoom=Math.min(1024/w,1024/h);
      canvas.classList.toggle("blue-portrait",h>w);
      canvas.width=Math.ceil(w*zoom);canvas.height=Math.ceil(h*zoom);
      viewBox=[x,y,zoom];
      c.setTransform(zoom,0,0,zoom,-x*zoom,-y*zoom);
      c.fillStyle="#101e2b";c.fillRect(256,256,511,511);
      let match=0,up=0,down=0;
      const options=[],count=[0,0,0,0],turned=[],reflected=[];
      for(let i=0;i<N;i++){
        const [l,t,d]=layout.place[i],angle=d/90;
        const [f,,,width,height]=pieces[i];
        count[angle]++;
        if(angle===2)turned.push(names[state.slots[i]%N]);
        if(mirrored(i))reflected.push(names[state.slots[i]%N]);
        const candidate=moving?moving.targets.some(t=>t.ids.includes(i)):selected>=0&&fits(i,selected);
        if(candidate&&i!==selected){match++;options.push(i);}
        if(t>=703&&angle%2===0){if(angle===0)up++;else down++;}
        if(moving?.from===i)continue;
        c.save();c.translate(l+.5,t+.5);c.rotate(angle*Math.PI/2);
        c.beginPath();c.moveTo((width-1)/2,-.5);c.lineTo(width-.5,height-.5);c.lineTo(-.5,height-.5);c.closePath();
        c.fillStyle=i===selected?"#ff8165":candidate?"#fff5bc":inks[Math.log2(f)];
        c.globalAlpha=selected<0||candidate?1:.39;c.fill();
        c.strokeStyle=i===selected?"white":mirrored(i)?"#ff3786":"#05111b";
        c.lineWidth=i===selected||mirrored(i)?3:1.4;c.stroke();
        mark(i,angle,width,height,f===8,el("zoom").value!=="all");
        c.restore();
      }
      if(moving){
        for(const t of moving.targets)outline(t,"#9effd6");
        outline(moving.home,"#ffb670",true,true);
        if(el("zoom").value==="all"){
          c.textAlign="center";c.fillStyle="#ffbd83";c.font="bold 44px system-ui";
          c.fillText("Временно",511,405);
          c.save();c.translate(511,502);c.rotate(moving.home.q*Math.PI/2);
          c.beginPath();c.moveTo(0,-60);c.lineTo(90,30);c.lineTo(-90,30);c.closePath();
          c.fillStyle=inks[Math.log2(pieces[moving.from][0])];c.fill();c.restore();
          c.fillText(name(moving.from),511,645);
        }
      }else if(el("zoom").value==="all"){
        c.textAlign="center";c.fillStyle="#a8bfcf";c.font="44px system-ui";
        c.fillText("Весь ромб · "+N,511,407);
        c.fillStyle="#ddf9f8";c.font="bold 54px system-ui";
        c.fillText("↑ "+count[0]+"    ↓ "+count[2],511,484);
        c.fillText("← "+count[3]+"    → "+count[1],511,555);
        if(selected>=0){c.fillStyle="#ffb598";c.font="bold 43px system-ui";c.fillText(describe(selected),511,641,470);}
      }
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
      for(const key of ["source","square","reset"])el(key).disabled=!!moving;
      el("square").setAttribute("aria-pressed",String(state.square));
      el("square").querySelector("span").textContent=state.square?"22 ↓":"24 ↓";
      const hint=selected<0
        ? (draft?"Перетащите треугольник на поле или выберите на карте.":"Выберите треугольник на карте.")
        : match?"Светлые места — для обмена. «Перенос» ищет и группы.":"Нажмите «Перенос» для поиска группы.";
      el("message").textContent=(selected>=0?detail(selected)+"\n":"")+(notice||hint);
      el("stats").textContent="Низ  ↑ "+up+"  ↓ "+down+"   ·   Разрывы  "+(actual?seams:"—");
      if(!draft){
        el("stats").textContent+="\nВесь ромб  "+count.map((n,i)=>directions[i]+" "+n).join("    ");
      }
      if(moving){
        backdrop.width=canvas.width;backdrop.height=canvas.height;
        backdrop.getContext("2d").drawImage(canvas,0,0);
        preview(null);
      }
      if(refresh)refreshField?.();
    }
    function sync(next,projection,cells,frame){
      if(!next||!projection){
        if(state){state=layout=moving=null;selected=-1;stamp="";past.length=future.length=0;}
        return;
      }
      const key=JSON.stringify(next);
      if(stamp===key&&frame===frameKey&&layout===projection)return;
      if(state&&state!==next&&(state.square!==next.square||state.slots.some((id,i)=>id!==next.slots[i])||
          JSON.stringify(api.bluePlaces(state))!==JSON.stringify(api.bluePlaces(next)))){
        past.length=future.length=0;selected=-1;moving=null;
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
      return col>=0&&col<W&&row>=0&&row<W?[col,row]:null;
    }
    const hit=p=>p?layout.owner[p[1]*W+p[0]]-1:-1;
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
      if(!moving||e.key!=="Escape"||panel.hidden)return;
      e.preventDefault();e.stopPropagation();cancelMove();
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
    el("reset").onclick=()=>{selected=-1;notice="";commit(draft?{...initial(),diagram:state.diagram}:initial());};
    el("square").onclick=()=>{selected=-1;notice="";commit({...state,square:!state.square});};
    if(draft){
      panel.classList.add("blue-floating");
      el("expand").onclick=()=>{panel.classList.remove("blue-folded");panel.classList.toggle("blue-expanded");};
      el("fold").onclick=()=>{
        const folded=panel.classList.toggle("blue-folded");
        el("fold").querySelector("span").textContent=folded?"◈":"−";
      };
      for(const evt of ["pointerdown","click","wheel","keydown","touchstart"])panel.addEventListener(evt,e=>e.stopPropagation());
    }
    return {sync,choose,select,drop,paintField};
  }
  window.RhombBlueEditor=editor;
})();
