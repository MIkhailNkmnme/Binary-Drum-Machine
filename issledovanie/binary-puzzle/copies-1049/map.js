(() => {
  "use strict";
  const by=id=>document.getElementById(id),W=1023,C=511,N=W*W;
  const map=by("map").getContext("2d"),overlay=by("overlay").getContext("2d"),marks=by("marks").getContext("2d");
  const fmt=n=>n.toLocaleString("ru-RU"),xy=k=>"("+(k%W)+", "+Math.floor(k/W)+")";
  const sourceLabels=["Без копирования","Слева","Справа","Зеркально внутрь","Из «Трёх серпов»"];
  const originColors=["#395567","#63dcc0","#bc9cff","#ffc265","#ff7893"];
  const tierLabels=["Центральный квадрат","Уровень 1","Уровень 4","Уровень 16","Уровень 64"];
  const tierColors=["#25394c","#89aecc","#ffd079","#c3a6fb","#58dfc2"];
  const fields=["repeat-all-1049-join.png","inwards-1049-join.png"];
  const addresses=new Uint16Array(N),groups=new Uint8Array(N);
  const atlas=map.createImageData(W,W),shade=overlay.createImageData(W,W);
  const pixels=new Uint32Array(atlas.data.buffer),mask=new Uint32Array(shade.data.buffer);
  const api=window.RhombTipLayout;
  const layout=api.make({...api.initial(),square:true});
  const {tag,sideMap}=window.RhombThreeSides(),swaps=sideMap();
  const tiers=[0,...api.pieces.map(p=>1+Math.log2(p[0]))];
  const names=["Центр",...api.pieces.map(([f],i)=>f===1?"Оригинал":f*f+"-"+String(i+1-api.pieces.findIndex(p=>p[0]===f)).padStart(2,"0"))];
  let inside=true,slots=false,ready=false,selected=-1,filter=-1;
  const composition=Array.from({length:86},()=>new Uint32Array(5));
  const within=(x,y)=>Math.abs(x-C)+Math.abs(y-C)<=C;
  function each(fn){
    for(let y=0;y<W;y++)for(let x=Math.abs(y-C);x<W-Math.abs(y-C);x++)fn(y*W+x);
  }
  function code(j){const n=addresses[j];return !inside&&n>32768?0:n;}
  function type(n){return !n?0:n<=16384?1:n<=32768?2:n-32766;}
  function donor(n){
    const local=(n-1)%16384,v=Math.floor(Math.sqrt(local)),u=local-v*v-v;
    return n<=16384?(639-u)*W+128+v:(639+u)*W+894-v;
  }
  function mirror(k){const x=k%W;return k+(x<511?512:1534)-2*x;}
  function word(hex){
    const rgba=new Uint8Array([parseInt(hex.slice(1,3),16),parseInt(hex.slice(3,5),16),parseInt(hex.slice(5),16),255]);
    return new Uint32Array(rgba.buffer)[0];
  }
  function triangle(ctx,t){
    ctx.save();ctx.translate(t.x+.5,t.y+.5);ctx.rotate(t.q*Math.PI/2);
    const e=t.w-2*t.h+1;
    ctx.beginPath();ctx.moveTo(e/2,-.5);ctx.lineTo(.5-t.h,t.h-.5);ctx.lineTo(t.h-.5+e,t.h-.5);ctx.closePath();
    ctx.restore();
  }
  function donorOutline(side){
    const x=side?767:256,tip=side?895:128;
    map.beginPath();map.moveTo(x,511.5);map.lineTo(tip,639.5);map.lineTo(x,767.5);map.closePath();
    map.lineWidth=9;map.strokeStyle="#081119";map.stroke();
    map.lineWidth=5;map.strokeStyle=originColors[side+1];map.stroke();
    map.textAlign="center";map.textBaseline="middle";map.fillStyle="#fff";map.font="bold 40px system-ui";
    map.fillText(side?"П":"Л",side?810:213,639);
  }
  function render(){
    if(!ready)return;
    const labels=slots?tierLabels:sourceLabels,colors=slots?tierColors:originColors;
    const inks=colors.map(word),counts=labels.map(()=>0);
    composition.forEach(row=>row.fill(0));
    each(j=>{
      composition[layout.owner[j]][type(code(j))]++;
      const g=slots?tiers[layout.owner[j]]:type(code(j));
      groups[j]=g;counts[g]++;pixels[j]=inks[g];
    });
    map.putImageData(atlas,0,0);
    if(slots){
      layout.shapes.forEach((t,i)=>{
        triangle(map,t);map.strokeStyle="#081119";map.lineWidth=2;map.stroke();
        map.fillStyle="#081119";map.textAlign="center";map.textBaseline="middle";
        map.font="bold "+(t.h>=100?35:t.h>=60?21:13)+"px system-ui";
        map.fillText(i?Number(names[i+1].split("-")[1]):"О",...t.center);
      });
      map.font="bold 42px system-ui";map.fillStyle="#ebf6ff";
      map.fillText("85 мест",511,490);map.font="30px system-ui";map.fillText("центр 511 × 511",511,546);
    }else{
      donorOutline(0);donorOutline(1);
    }
    const list=by("legend");list.replaceChildren();
    labels.forEach((text,i)=>{
      if(!counts[i])return;
      const button=document.createElement("button");
      button.type="button";button.dataset.group=i;
      button.style.setProperty("--swatch",colors[i]);
      const icon=document.createElement("i"),n=document.createElement("span");
      n.textContent=fmt(counts[i]);
      button.append(icon,document.createTextNode(text),n);
      button.onclick=()=>{selected=-1;filter=filter===i?-1:i;focus();};
      list.append(button);
    });
    focus();
  }
  function dot(ctx,j,color){
    const x=j%W+.5,y=Math.floor(j/W)+.5;
    ctx.beginPath();ctx.arc(x,y,ctx===marks?16:10,0,2*Math.PI);
    ctx.lineWidth=ctx===marks?12:8;ctx.strokeStyle="#07131b";ctx.stroke();
    ctx.lineWidth=ctx===marks?7:4;ctx.strokeStyle=color;ctx.stroke();
  }
  function focus(){
    if(!ready)return;
    overlay.clearRect(0,0,W,W);marks.clearRect(0,0,W,W);
    by("clear").hidden=filter<0&&selected<0;
    for(const b of by("legend").children)b.setAttribute("aria-pressed",String(+b.dataset.group===filter));
    const title=by("title"),route=by("route");
    if(filter>=0){
      const dim=word("#050d15");mask.fill(0);
      each(j=>{if(groups[j]!==filter)mask[j]=dim;});
      for(let k=3;k<shade.data.length;k+=4)if(shade.data[k])shade.data[k]=205;
      for(const ctx of [overlay,marks])ctx.putImageData(shade,0,0);
      title.textContent=(slots?tierLabels:sourceLabels)[filter];
      route.textContent=slots?"Подсвечены все места этого размера. Нажмите на одно из них.":[
        "Остались значения исходной раскладки «Бока ↓», в том числе оба образца.",
        "Копии из треугольника Л под горизонтальной осью.",
        "Копии из треугольника П под горизонтальной осью.",
        "Копии через вертикальную границу центрального квадрата.",
        "При отражении получался белый цвет. Взята клетка до обмена боковин."
      ][filter];return;
    }
    if(selected<0){
      title.textContent="Выберите клетку на карте или поле";
      route.textContent=slots?"Показаны номера мест внутри каждого уровня. Нажмите строку, чтобы выделить уровень.":"Л и П — образцы для копий. Нажмите строку, чтобы выделить её на поле.";
      return;
    }
    const j=selected,id=layout.owner[j],n=code(j);
    if(id){
      for(const ctx of [overlay,marks]){
        triangle(ctx,layout.shapes[id-1]);ctx.lineWidth=ctx===marks?9:5;ctx.strokeStyle="#0b1620";ctx.stroke();
        ctx.lineWidth=ctx===marks?5:2;ctx.strokeStyle="#fff";ctx.stroke();
      }
    }
    let k=j;
    const lines=[];
    title.textContent=names[id]+" "+xy(j)+" · "+sourceLabels[type(n)];
    if(n===32769){
      k=mirror(j);
      for(const ctx of [overlay,marks])dot(ctx,k,"#61dfff");
      lines.push("Отражение из "+xy(k));
    }
    if(n===32770){
      lines.push("До обмена боковин, та же координата.");
    }else{
      if(code(k)>0&&code(k)<=32768){
        const v=code(k);k=donor(v);
        lines.push((v<=16384?"Левый":"Правый")+" образец "+xy(k));
      }
      if(k!==j)for(const ctx of [overlay,marks])dot(ctx,k,"#ffc265");
      if(swaps.has(k)){
        k=swaps.get(k);
        lines.push("До обмена боковин "+xy(k));
      }
    }
    const t=tag[k];
    if(t>=0)lines.push("Уровень "+[4,16,64][Math.floor(t/N)]+" · исходная клетка "+xy(t%N));
    else lines.push((k<256*W?"Верхняя часть":"Центральный квадрат")+" · "+xy(k));
    if(slots){
      lines.push("Состав места");
      composition[id].forEach((count,i)=>{
        if(count)lines.push(sourceLabels[i]+" · "+fmt(count));
      });
    }
    route.textContent=lines.join("\n");
    for(const ctx of [overlay,marks])dot(ctx,j,"#ffffff");
  }
  function choose(x,y){
    if(!ready||!within(x,y))return;
    selected=y*W+x;filter=-1;focus();
  }
  for(const canvas of [by("map"),by("overlay")]){
    canvas.onclick=e=>{
      const r=canvas.getBoundingClientRect();
      choose(Math.floor(W*(e.clientX-r.left)/r.width),Math.floor(W*(e.clientY-r.top)/r.height));
    };
    canvas.onkeydown=e=>{
      const d={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[e.key];
      if(e.key==="Escape")by("clear").click();
      if(!d)return;
      e.preventDefault();
      const j=selected<0?C*W+C:selected;
      choose(j%W+d[0],Math.floor(j/W)+d[1]);
    };
  }
  by("clear").onclick=()=>{selected=filter=-1;focus();};
  function mode(showSlots){
    slots=showSlots;filter=-1;
    by("slots").setAttribute("aria-pressed",String(slots));
    by("sources").setAttribute("aria-pressed",String(!slots));render();
  }
  by("slots").onclick=()=>mode(true);
  by("sources").onclick=()=>mode(false);
  function variant(){
    inside=location.hash!=="#outside";filter=-1;
    by("tab-inside").setAttribute("aria-current",String(inside));
    by("tab-outside").setAttribute("aria-current",String(!inside));
    by("picture").src=by("full").href=fields[+inside];
    by("picture").alt=inside?"Ромб с заполнением до центра":"Ромб с копиями на четырёх внешних сторонах";
    by("intro").textContent=inside?"Ещё 29 632 белые клетки заполнены внутри центрального квадрата.":"Копии на четырёх сторонах занимают 192 398 клеток. Внутренние треугольники пока белые.";
    by("white").textContent="Белых клеток · "+fmt(inside?16177:45809);
    render();
  }
  window.addEventListener("hashchange",variant);
  for(const link of document.querySelectorAll(".steps a[href^='#']"))link.addEventListener("click",()=>window.scrollTo(0,0));
  variant();
  fetch("origins.bin").then(response=>{
    if(!response.ok)throw Error("map");
    return response.arrayBuffer();
  }).then(bytes=>{
    if(bytes.byteLength!==523265*2)throw Error("length");
    const view=new DataView(bytes);let i=0;
    each(j=>{addresses[j]=view.getUint16(i,true);i+=2;});
    ready=true;render();
  }).catch(()=>{
    by("title").textContent="Не удалось открыть карту.";
    by("route").textContent="Обновите страницу для загрузки данных. Обе картинки доступны ниже.";
  });
})();
