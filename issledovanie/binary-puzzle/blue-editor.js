// Shared by the study and the live draft. Only a permutation of equal shapes
// plus optional reflections is saved. Each new frame supplies its own bits.
(() => {
  "use strict";
  const api=window.RhombTipLayout, grid=window.RhombBlueLayout;
  if(!api||!grid)return;
  const {pieces,fits,initial}=api,N=pieces.length,W=1023;
  const names=pieces.map(([f],i)=>f===1?"О":f*f+"-"+String(i+1-pieces.findIndex(t=>t[0]===f)).padStart(2,"0"));
  const windows={all:[0,0,W,W],bottom:[256,703,511,320],left:[0,256,256,511],right:[767,256,256,511]};
  const inks=["#89aecc","#ffd079","#c3a6fb","#58dfc2"];
  const directions=["↑","→","↓","←"];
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
      '<div class="blue-tools">'+button("mirror","↔","Отразить выбранную деталь относительно её оси")+
      button("undo","↶","Отменить изменение")+button("redo","↷","Вернуть изменение")+
      button("reset","Сброс","Вернуть начальную сборку из 24 деталей")+'</div>'+
      '<div class="blue-hint" data-blue="message" aria-live="polite"></div></div>';
    const el=k=>panel.querySelector('[data-blue="'+k+'"]'),canvas=el("map"),c=canvas.getContext("2d");
    let state,layout,selected=-1,frameKey,viewBox,notice="",stamp="",seams=0,actual=0;
    const past=[],future=[];
    const mirrored=i=>state.slots[i]>=N;
    const name=i=>names[state.slots[i]%N]+(mirrored(i)?" ↔":"");
    const describe=i=>name(i)+" "+directions[layout.place[i][2]/90]+" "+layout.place[i][2]+"°";
    const detail=i=>describe(i)+(mirrored(i)?" · зеркально":" · без отражения");
    function commit(next,keep=false){
      if(!keep){
        past.push(state);if(past.length>60)past.shift();
        future.length=0;
      }
      state=next;
      onEdit(state);
    }
    function choose(i){
      if(!layout)return;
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
      selected=i;notice="";draw();
    }
    function drop(from,to){
      if(!layout)return;
      selected=from;
      if(to>=0 && to!==from && fits(from,to))return choose(to);
      notice=to>=0&&to!==from?"Размер не подходит. Выберите светлый контур.":"";
      draw();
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
        for(let i=0;i<N;i++)if(i!==active&&fits(active,i))stroke(i,"#fff5bc",1.4);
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
        const candidate=selected>=0&&fits(i,selected);
        if(candidate&&i!==selected){match++;options.push(i);}
        if(t>=703&&angle%2===0){if(angle===0)up++;else down++;}
        c.save();c.translate(l+.5,t+.5);c.rotate(angle*Math.PI/2);
        c.beginPath();c.moveTo((width-1)/2,-.5);c.lineTo(width-.5,height-.5);c.lineTo(-.5,height-.5);c.closePath();
        c.fillStyle=i===selected?"#ff8165":candidate?"#fff5bc":inks[Math.log2(f)];
        c.globalAlpha=selected<0||candidate?1:.39;c.fill();
        c.strokeStyle=i===selected?"white":mirrored(i)?"#ff3786":"#05111b";
        c.lineWidth=i===selected||mirrored(i)?3:1.4;c.stroke();
        mark(i,angle,width,height,f===8,el("zoom").value!=="all");
        c.restore();
      }
      if(el("zoom").value==="all"){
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
      b.disabled=!match;
      el("mirror").disabled=selected<0;
      el("mirror").setAttribute("aria-pressed",String(selected>=0&&state.slots[selected]>=N));
      el("undo").disabled=!past.length;el("redo").disabled=!future.length;
      el("square").setAttribute("aria-pressed",String(state.square));
      el("square").querySelector("span").textContent=state.square?"22 ↓":"24 ↓";
      const hint=selected<0
        ? (draft?"Перетащите треугольник на поле или выберите на карте.":"Выберите треугольник на карте.")
        : match?"Светлые места подходят для обмена.":"Такой контур один. Можно отразить деталь.";
      el("message").textContent=(selected>=0?detail(selected)+"\n":"")+(notice||hint);
      el("stats").textContent="Низ  ↑ "+up+"  ↓ "+down+"   ·   Разрывы  "+(actual?seams:"—");
      if(!draft){
        el("stats").textContent+="\nВесь ромб  "+count.map((n,i)=>directions[i]+" "+n).join("    ");
      }
      if(refresh)refreshField?.();
    }
    function sync(next,projection,cells,frame){
      if(!next||!projection){
        if(state){state=layout=null;selected=-1;stamp="";past.length=future.length=0;}
        return;
      }
      const key=JSON.stringify(next);
      if(stamp===key&&frame===frameKey&&layout===projection)return;
      if(state&&state!==next&&(state.square!==next.square||state.slots.some((id,i)=>id!==next.slots[i]))){
        past.length=future.length=0;selected=-1;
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
    function hit(e){
      if(!layout)return -1;
      const r=canvas.getBoundingClientRect(),[x,y,k]=viewBox;
      const col=Math.floor(x+(e.clientX-r.left)*canvas.width/r.width/k);
      const row=Math.floor(y+(e.clientY-r.top)*canvas.height/r.height/k);
      return col>=0&&col<W&&row>=0&&row<W?layout.owner[row*W+col]-1:-1;
    }
    canvas.addEventListener("click",e=>choose(hit(e)));
    canvas.addEventListener("pointermove",e=>{
      const i=hit(e);
      const tip=i>=0?detail(i):"";
      if(canvas.title!==tip)canvas.title=tip;
    });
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
