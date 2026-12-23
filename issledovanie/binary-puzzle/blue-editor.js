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
  function editor(panel,onEdit,draft=false){
    panel.classList.add("blue-work");
    const button=(id,text,title)=>'<button type="button" class="gz-hx" data-blue="'+id+'" title="'+title+'" aria-label="'+title+'"><span class="gz-nm">'+text+'</span></button>';
    panel.innerHTML='<div class="blue-tools">'+
      '<select data-blue="zoom" aria-label="Участок миникарты"><option value="all">Весь ромб</option><option value="bottom">Низ</option><option value="left">Слева</option><option value="right">Справа</option></select>'+
      button("square","22 / 24","Оставить целый квадрат или собрать 24 детали снизу")+
      (draft?button("expand","⤢","Увеличить или уменьшить миникарту")+button("fold","−","Свернуть или развернуть миникарту"):"")+
      '</div><div class="blue-body"><canvas data-blue="map" aria-label="Выберите деталь и второе место одинаковой формы"></canvas>'+
      '<div class="blue-stats" data-blue="stats"></div><div class="blue-tools">'+
      '<select data-blue="source" aria-label="Выбранная деталь"></select><select data-blue="target" aria-label="С какой деталью поменять местами"></select></div>'+
      '<div class="blue-tools">'+button("mirror","↔","Отразить выбранную деталь относительно её оси")+
      button("undo","↶","Отменить изменение")+button("redo","↷","Вернуть изменение")+
      button("reset","Сброс","Вернуть начальную сборку из 24 деталей")+'</div>'+
      '<div class="blue-hint" data-blue="message" aria-live="polite"></div></div>';
    const el=k=>panel.querySelector('[data-blue="'+k+'"]'),canvas=el("map"),c=canvas.getContext("2d");
    let state,layout,selected=-1,frameKey,viewBox,notice="",stamp="",seams=0,actual=0;
    const past=[],future=[];
    const name=i=>names[state.slots[i]%N]+(state.slots[i]>=N?" ↔":"");
    const describe=i=>name(i)+" "+directions[layout.place[i][2]/90];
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
    function draw(){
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
      const options=[];
      for(let i=0;i<N;i++){
        const [l,t,d]=layout.place[i],angle=d/90;
        const [f,,,width,height]=pieces[i];
        const candidate=selected>=0&&fits(i,selected);
        if(candidate&&i!==selected){match++;options.push(i);}
        if(t>=703&&angle%2===0){if(angle===0)up++;else down++;}
        c.save();c.translate(l+.5,t+.5);c.rotate(angle*Math.PI/2);
        c.beginPath();c.moveTo((width-1)/2,-.5);c.lineTo(width-.5,height-.5);c.lineTo(-.5,height-.5);c.closePath();
        c.fillStyle=i===selected?"#ff8165":candidate?"#fff5bc":inks[Math.log2(f)];
        c.globalAlpha=selected<0||candidate?1:.39;c.fill();
        c.strokeStyle=i===selected?"white":"#05111b";c.lineWidth=i===selected?3:1.4;c.stroke();
        c.translate((width-1)/2,height*.66);c.rotate(-angle*Math.PI/2);
        c.fillStyle="#071520";c.textAlign="center";c.textBaseline="middle";
        const small=f===8,wide=el("zoom").value!=="all";
        c.font="bold "+(small?(wide?10:15):f===4?17:24)+"px system-ui";
        const label=small&&!wide?"":names[state.slots[i]%N].split("-").pop().replace(/^0/,"");
        c.fillText(label+directions[angle],0,0);
        if(state.slots[i]>=N){c.fillStyle="#cf3047";c.beginPath();c.arc(0,-height*.27,2.8,0,Math.PI*2);c.fill();}
        c.restore();
      }
      if(el("zoom").value==="all"){
        c.fillStyle="#ddf9f8";c.font="bold 58px system-ui";c.textAlign="center";
        c.fillText("↑ "+up+"   ↓ "+down,511,487);
        c.fillStyle="#a8bfcf";c.font="42px system-ui";c.fillText("внизу",511,552);
        if(selected>=0){c.fillStyle="#ffb598";c.fillText(describe(selected),511,621);}
      }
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
      el("message").textContent=notice||(selected<0?"Выберите треугольник на карте.":match?
        "Светлые места подходят для обмена.":"Такой контур один. Можно отразить деталь.");
      el("stats").textContent="Низ  ↑ "+up+"  ↓ "+down+"   ·   Разрывы  "+(actual?seams:"—");
      if(!draft){
        const count=[0,0,0,0];
        layout.place.forEach(p=>count[p[2]/90]++);
        el("stats").textContent+="\nВесь ромб  "+count.map((n,i)=>directions[i]+" "+n).join("    ");
      }
    }
    function sync(next,projection,cells,frame){
      if(!next||!projection){
        if(state){state=layout=null;selected=-1;stamp="";past.length=future.length=0;}
        return;
      }
      const key=JSON.stringify(next);
      if(stamp===key&&frame===frameKey&&layout===projection)return;
      if(state&&state!==next&&JSON.stringify(state)!==key){past.length=future.length=0;selected=-1;}
      state=next;layout=projection;stamp=key;frameKey=frame;
      seams=actual=0;
      const owner=layout.owner;
      for(let y=703;y<W;y++)for(let j=y*W+256,end=y*W+766;j<end;j++){
        if(!owner[j]||!owner[j+1]||owner[j]===owner[j+1])continue;
        const a=cells[j]&3,b=cells[j+1]&3;
        if(a&&b){actual++;if(a!==b)seams++;}
      }
      draw();
    }
    canvas.addEventListener("click",e=>{
      if(!layout)return;
      const r=canvas.getBoundingClientRect(),[x,y,k]=viewBox;
      const col=Math.floor(x+(e.clientX-r.left)*canvas.width/r.width/k);
      const row=Math.floor(y+(e.clientY-r.top)*canvas.height/r.height/k);
      choose((layout.owner[row*W+col]||0)-1);
    });
    el("zoom").onchange=draw;
    el("source").onchange=e=>{selected=Number(e.target.value);notice="";draw();};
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
    el("reset").onclick=()=>{selected=-1;notice="";commit(initial());};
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
    return {sync,choose};
  }
  window.RhombBlueEditor=editor;
})();
