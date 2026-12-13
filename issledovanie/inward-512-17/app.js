"use strict";
(() => {
  const el=id=>document.getElementById(id);
  const fmt=n=>n.toLocaleString("ru-RU");
  const sim=inwardField(), levels=[2,4,8,16,32,64];
  const between=(x,min,max)=>Math.max(min,Math.min(max,Math.floor(x)));
  const params=new URLSearchParams(location.search);
  let frame=between(Number(params.get("frame")??17)||0,0,257);
  let q=levels.includes(+params.get("q"))?+params.get("q"):2;
  let number=between(+params.get("n")||1,1,q*q);
  let assembly, lastGrid="";
  function url(t=frame,k=q,n=number){
    return "?frame="+t+"&q="+k+"&n="+n;
  }
  function link(parent,label,href,action,current=false){
    const a=document.createElement("a");
    a.textContent=label;
    a.href=href;
    if(current)a.setAttribute("aria-current","true");
    a.onclick=e=>{
      if(e.metaKey||e.ctrlKey||e.altKey||e.shiftKey)return;
      e.preventDefault();
      action();
    };
    parent.append(a);
    return a;
  }
  // All images share a palette. A transparent pixel means absent, not zero.
  function paint(canvas,data,width,stride=1,id=1){
    const dx=(id-1)%stride, dy=Math.floor((id-1)/stride);
    const w=Math.ceil(width/stride),h=Math.ceil(data.length/width/stride);
    canvas.width=w;
    canvas.height=h;
    const ctx=canvas.getContext("2d"), image=ctx.createImageData(w,h), bytes=image.data;
    let ones=0,zeros=0;
    for(let y=dy,j=0;y*width<data.length;y+=stride,j++){
      for(let x=dx,i=j*w*4;x<width;x+=stride,i+=4){
        const bit=data[y*width+x];
        if(bit<0)continue;
        if(bit)ones++;else zeros++;
        bytes[i]=bit?225:33;
        bytes[i+1]=bit?242:98;
        bytes[i+2]=bit?236:126;
        bytes[i+3]=255;
      }
    }
    ctx.putImageData(image,0,0);
    return {ones,zeros,w,h};
  }
  function fieldView(){
    if(frame<sim.frame)sim.reset();
    while(sim.frame<frame)sim.step();
    const [a,b]=sim.centers;
    const raw=paint(el("field"),sim.field(),1023);
    assembly=sim.assembly();
    const all=paint(el("assembly"),assembly,1046);
    el("axes").replaceChildren();
    for(const [label,x] of [["B",b],["A",a]]){
      const mark=document.createElement("span");
      mark.textContent=label;
      mark.style.left=(x+.5)/1023*100+"%";
      el("axes").append(mark);
    }
    el("centers").textContent=frame?"B "+b+" →　← "+a+" A　·　"+fmt(raw.ones)+" единиц":"Поле до первого шага";
    el("total").textContent=frame%2?fmt(all.ones)+" единиц　·　"+fmt(all.zeros)+" нулей":"Чётный кадр · сборка пуста";
    document.querySelectorAll(".blank").forEach(s=>s.hidden=Boolean(frame%2));
    el("frame").value=frame;
    el("stepsList").replaceChildren();
    for(const [label,t] of [["◀",frame-1],["▶",frame+1],...[0,1,16,17,18,64,255,256,257].map(t=>[t,t])]){
      if(t<0||t>257)continue;
      const a=link(el("stepsList"),label,url(t),()=>change(t),t===frame);
      a.title="Кадр "+t;
      a.setAttribute("aria-label",a.title);
    }
  }
  function phaseView(){
    el("number").max=q*q;
    el("number").value=number;
    const dx=(number-1)%q,dy=Math.floor((number-1)/q);
    const steps=[];
    let order=0;
    for(let bit=1;bit<q;bit*=2){
      const child=Number(!!(dx&bit))+2*Number(!!(dy&bit));
      steps.push(child+1);
      order=order*4+child;
    }
    const p=paint(el("phase"),assembly,1046,q,number);
    el("phaseTitle").textContent="Фаза "+number+" из "+fmt(q*q);
    el("size").textContent=p.w+" × "+p.h;
    el("count").textContent=fmt(p.ones)+" единиц　·　"+fmt(p.zeros)+" нулей";
    el("sample").textContent="Старт ("+dx+", "+dy+"). Берём каждую "+q+"-ю клетку по горизонтали и каждую "+q+"-ю строку. Шаг одинаков по обеим осям.";
    el("png").hidden=!(p.ones+p.zeros);
    el("png").download="inward-"+frame+"-q"+q+"-phase-"+number+".png";
    el("png").href=el("phase").toDataURL("image/png");
    el("path").textContent="Кадр "+frame+"　/　Сетка 1/"+q+"　/　№ "+number+" из "+fmt(q*q)+"　/　Смещение ("+dx+", "+dy+")　/　Путь "+steps.join(".")+"　/　Порядок "+(order+1);
    el("scales").replaceChildren();
    for(const k of levels)link(el("scales"),"1/"+k,url(frame,k,1),()=>change(frame,k,1),q===k);
    const page=Math.floor((number-1)/64),pages=Math.ceil(q*q/64);
    el("pager").replaceChildren();
    if(pages>1){
      if(page)link(el("pager"),"◀",url(frame,q,page*64),()=>change(frame,q,page*64)).title="Предыдущие 64 фазы";
      el("pager").append("Стр. "+(page+1)+" / "+pages);
      if(page+1<pages)link(el("pager"),"▶",url(frame,q,page*64+65),()=>change(frame,q,page*64+65)).title="Следующие 64 фазы";
    }
    const grid=el("grid"), key=[frame,q,page].join("/");
    if(lastGrid!==key){
      grid.replaceChildren();
      grid.style.setProperty("--cols",Math.min(q*q,8));
      for(let i=page*64+1;i<=Math.min(q*q,page*64+64);i++){
        const a=link(grid,"№ "+i,url(frame,q,i),()=>change(frame,q,i));
        const canvas=document.createElement("canvas");
        const item=paint(canvas,assembly,1046,q,i);
        a.title="Фаза "+i+" · ("+(i-1)%q+", "+Math.floor((i-1)/q)+") · "+fmt(item.ones)+" единиц";
        a.prepend(canvas);
      }
      lastGrid=key;
    }
    [...grid.children].forEach((a,i)=>a.setAttribute("aria-current",String(i===(number-1)%64)));
  }
  function change(t,k=q,n=number){
    frame=t;q=k;number=n;
    if(!assembly||sim.frame!==frame)fieldView();
    phaseView();
    for(const [i,tr] of [...el("rows").rows].entries()){
      tr.classList.toggle("active",i===frame);
      tr.querySelector("a").href=url(i)+"#steps";
    }
    history.replaceState(null,"",url()+location.hash);
  }
  for(const row of inwardFrames){
    const tr=el("rows").insertRow(), t=row[0];
    link(tr.insertCell(),t,url(t)+"#steps",()=>{
      change(t);
      el("steps").scrollIntoView();
    });
    for(const val of row.slice(1))tr.insertCell().textContent=fmt(val);
  }
  el("frame").onchange=e=>{
    change(between(e.target.valueAsNumber||0,0,257));
    e.target.value=frame;
  };
  el("number").onchange=e=>change(frame,q,between(e.target.valueAsNumber||1,1,q*q));
  change(frame);
  fetch("scene.json").then(r=>{
    if(!r.ok)throw Error("scene.json "+r.status);
    return r.arrayBuffer();
  }).then(bytes=>{
    const code=btoa(String.fromCharCode(...new Uint8Array(bytes))).replace(/\+/g,"-").replace(/\//g,"_").replace(/=+$/,"");
    el("open").href="../../mayatnik/romb-2.html#romb="+code;
    el("open").hidden=false;
  }).catch(()=>{
    el("open").textContent="Маятник → Заготовки → Навстречу · 17";
    el("open").hidden=false;
  });
})();
