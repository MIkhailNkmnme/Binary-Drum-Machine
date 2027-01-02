/* Рейка Хаба и три образца. Сам переход выполняет исходная ссылка. */
(() => {
  "use strict";
  const icons = {
    "Комбинаторика": "M3 4H21M3 12H21M3 20H21M6 1V7H11V1ZM13 9V15H18V9ZM8 17V23H13V17Z",
    "Ромбовый Маятник": "M12 2 22 12 12 22 2 12Z M5 12Q8 6 12 12T19 12",
    "Черновик 2": "M9 4 17 12 9 20 1 12Z M14 8Q14 4 18 4T21 9L15 16H22",
    "Маятник 3D": "M12 2 21 7V17L12 22 3 17V7ZM3 7 12 12 21 7M12 12V22",
    "Кресты 3D": "M12 1V23M2 6L22 18M2 18L22 6M8 4H16M8 20H16M2 10L6 3M18 21L22 14M2 14L6 21M18 3L22 10",
    "Пары 2D": "M2 4H9V11H2ZM15 4H22V11H15ZM2 15H9V21H2ZM15 15H22V21H15ZM12 1V23M3 16L8 20M16 5L21 10",
    "Квадроромб": "M12 2 22 12 12 22 2 12ZM2 12H22M12 2V22M7 7 17 17M17 7 7 17",
    "Стыковка": "M2 4 10 12 2 20M22 4 14 12 22 20M5 12H19",
    "Кватроскоп I": "M12 2 22 7V17L12 22 2 17V7ZM2 7 12 12 22 7M12 12V22M9 7H15M12 7V14M9 14H15",
    "Кватроскоп II": "M12 2 22 7V17L12 22 2 17V7ZM2 7 12 12 22 7M12 12V22M7 5 17 10V20M17 5 7 10V20",
    "0.103": "M2 8 8 11V5L12 3 16 5V11L22 8V15L16 18V21H8V18L2 15ZM8 11 12 13 16 11M12 13V21",
    "Из центра": "M12 2 22 7V17L12 22 2 17V7ZM12 8 16 10V14L12 16 8 14V10ZM2 7 8 10M16 10 22 7M12 16V22",
    "Спираль 1": "M22 21H3V3H21V17H7V7H17V13H11V11",
    "Спираль 3": "M11 2H2V22H11M2 9H11M2 16H11M6 2V22M14 4H19L21 6V10L19 12H15M19 12L21 14V18L19 20H14",
    "Четыре спирали": "M10 10H2V2H10V6H6M14 10V2H22V10H18V6M14 14H22V22H14V18H18M10 14V22H2V14H6V18",
    "Поиск": "M16 9A7 7 0 1 1 2 9 7 7 0 0 1 16 9ZM14 14 22 22M6 9H12M9 6V12",
    "Окружения": "M2 2H22V22H2ZM2 9H22M2 15H22M9 2V22M15 2V22M12 11V13",
    "ABCDEF": "M12 2 2 17 12 22 22 17ZM12 2V22M7 10 12 13 17 10M5 14 12 18 19 14",
    "Ромб 3D": "M12 2 22 9 12 16 2 9ZM2 9V15L12 22 22 15V9M12 16V22M7 6 17 13M17 6 7 13",
    "Букварь": "M12 6Q7 3 2 4V19Q7 18 12 21 17 18 22 19V4Q17 3 12 6V21M5 15 7 9 9 15M6 13H8M15 9H19M15 9V15H19V12H15",
    "Середины": "M9 2H2V9M15 2H22V9M2 15V22H9M22 15V22H15M12 6 18 12 12 18 6 12ZM11 12H13",
    "Фазы": "M2 2H10V10H2ZM14 2H22V10H14ZM2 14H10V22H2ZM14 14H22V22H14ZM2 2L10 10M14 22L22 14",
    "Справочник": "M5 2H19V22H5ZM8 2V22M11 9Q11 5 15 6 18 8 14 11V13M14 16V17",
    "Каталог": "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z",
    "Кватроскоп": "M12 2 22 7V17L12 22 2 17V7ZM2 7 12 12 22 7M12 12V22M7 5 17 10V20M17 5 7 10V20",
    "Каталог Квадротрона": "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z",
    "Квадротрон": "M12 2 22 12 12 22 2 12ZM12 7 17 12 12 17 7 12ZM12 2V7M2 12H7M17 12H22M12 17V22",
    "Спирали": "M22 21H3V3H21V17H7V7H17V13H11V11",
    "Спираль": "M22 21H3V3H21V17H7V7H17V13H11V11",
    "Спираль 0": "M13 19H2V4H18V10H7V14H10M19 13a3 4 0 1 0 .01 0",
    "Плеер": "M5 3 20 12 5 21Z",
    "Плеер Ромба": "M12 2 22 12 12 22 2 12ZM10 8 16 12 10 16Z",
    "Битполевой": "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM17.5 14V21M14 17.5H21",
    "Фрактальный Маятник": "M12 2 22 12 12 22 2 12ZM12 2V22M2 12H22M7 7 17 17M7 17 17 7",
    "Треугольник": "M12 3 22 20H2ZM7 11.5H17L12 20Z",
    "Зазеркалиус": "M12 2V22M3 5 9 12 3 19ZM21 5 15 12 21 19Z",
    "Музыка и голоса": "M8 17V6L20 3V14M8 10 20 7M8 17a3 3 0 1 1-6 0 3 3 0 0 1 6 0M20 14a3 3 0 1 1-6 0 3 3 0 0 1 6 0",
    "Глсъ": "M3 10V14M7 6V18M12 3V21M17 7V17M21 10V14",
    "Обои": "M2 4H22V20H2ZM2 17 9 10 15 16 18 13 22 17M16 8h1",
    "Обои 4K": "M2 7V3H9M15 3H22V7M2 17V21H9M15 21H22V17M7 8 4 13H10M9 9V16M14 8V16M19 8 14 12 19 16",
    "Исследование": "M16 10A7 7 0 1 1 2 10 7 7 0 0 1 16 10M14 15 21 22M5 11 8 8 10 12 13 9",
    "Журнал картинок": "M6 3H22V17H6ZM6 14 12 8 16 12 18 10 22 14M2 7V21H18",
    "Ромбъ 4K ↗": "M3 6H13M3 6V21H19V12M13 2H22V11M22 2 12 12M9 10 5 14 10 19 14 15",
    "Вольфрам": "M12 2 21 8 18 19 6 19 3 8ZM3 8H21L6 19 12 2 18 19Z",
    "Зеркалиус · Вольфрам": "M1 6 6 19 12 8 18 19 23 6M12 2V5M12 14V22",
    "Блог": "M4 17 5 12 16 2 22 8 11 18 4 19ZM13 5 19 11M3 22H21",
    "Редакторам": "M3 3H16V8M3 3V21H12M7 8H12M7 12H10M12 19 13 15 20 8 23 11 16 18Z",
    "Сравнение": "M2 5H10V19H2ZM14 5H22V19H14ZM5 12H19M8 9 5 12 8 15M16 9 19 12 16 15",
    "Битмультфильмы": "M2 4H22V20H2ZM6 4V20M18 4V20M2 9H6M18 9H22M2 15H6M18 15H22M10 9 15 12 10 15Z",
    "Музыкальный ковёр": "M2 4H21V19H2ZM2 9H21M2 14H21M7 4V19M12 4V19M17 4V19M2 21V22M8 21V22M15 21V22M21 21V22",
    "Просмотр GIF": "M2 12Q12-2 22 12 12 26 2 12ZM10 9 15 12 10 15Z",
    "Битотека": "M3 4H8V20H3ZM12 4V20M16 5 21 19M3 8H8M3 16H8",
    "АзъБукъ": "M1 19 6 5 11 19M3 14H9M21 5H14V19H18Q22 19 22 15T18 11H14",
    "Код": "M7 6 1 12 7 18M17 6 23 12 17 18M14 3 10 21",
    "Борт-журнал": "M4 2H21V22H4ZM8 2V22M2 7H5M2 12H5M2 17H5M12 8H18M12 12H18",
    "Зеркль": "M11 3a8 8 0 1 0 .1 0M8 11 13 6M10 15 16 9M11 19V22M7 22H15",
    "Зеркалиус": "M12 2 20 9 12 22 4 9ZM4 9H20M12 2 9 9 12 22 15 9Z",
    "Генезис": "M12 21V13M12 13Q2 14 3 4 12 4 12 13ZM12 16Q12 7 21 7 22 16 12 16Z",
    "Ядро GPU + синт": "M5 5H19V19H5ZM8 2V5M12 2V5M16 2V5M8 19V22M12 19V22M16 19V22M2 8H5M2 16H5M19 8H22M19 16H22M7 13 10 10 13 14 17 10",
    "Модуль сетки": "M3 3H10V10H3ZM14 3H21V10H14ZM3 14H10V21H3ZM14 14H21V21H14Z",
    "Кубиты": "M5 5C11-1 25 14 19 19S-1 11 5 5ZM19 5C25 11 10 25 5 19S12-1 19 5ZM12 11V13",
    "Слои сгиба": "M2 8 12 3 22 8 12 13ZM2 12 12 17 22 12M2 16 12 21 22 16",
    "ASCII-арт": "M4 3H2V21H4M20 3H22V21H20M7 9H17M7 15H17M11 6 9 18M15 6 13 18",
    "Бирамида": "M12 2 22 12 12 22 2 12ZM2 12 12 15 22 12 12 9ZM12 2V9M12 15V22",
    "Обои Lively": "M2 4H22V18H2ZM2 12Q6 5 12 12T22 12M12 18V21M7 21H17",
    "Хаб с конусом": "M3 17 12 2 21 17M3 17a9 4 0 1 0 18 0 9 4 0 1 0-18 0M12 2V17",
    "Пирамида": "M12 2 2 18 15 22 22 16ZM12 2 15 22M2 18 10 14 22 16",
    "Синхрофазотрон": "M2 12C2 2 8 4 12 12S22 22 22 12 16 2 12 12 2 22 2 12ZM3 6 7 4 6 8",
    "Маятник": "M4 3H20M12 3 7 16M10 18a3 3 0 1 0-6 0 3 3 0 1 0 6 0M13 20Q19 19 21 14M17 14H21V18",
    "Маятник · Синтез": "M2 12H6L9 4 13 20 17 8 19 12H22",
    "Шаблоны Маятника": "M3 4H18V18H3ZM6 15 11 7 15 15ZM7 21H21V8",
    "Сетки": "M3 3H21V21H3ZM9 3V21M15 3V21M3 9H21M3 15H21",
    "Матрёшки": "M12 2C6 2 7 9 5 12Q-1 22 12 22T19 12C17 9 18 2 12 2ZM12 10Q7 13 9 18H15Q17 13 12 10Z",
    "Синхроромб": "M1 12 8 4 15 12 8 20ZM9 12 16 4 23 12 16 20Z",
    "Оси XOR": "M12 2V22M2 12H22M5 5 19 19M19 5 5 19",
    "Стенд": "M2 4H22V17H2ZM7 22 12 17 17 22M6 13V10M11 13V7M16 13V9",
    "Bit-Byte": "M2 5H22V19H2ZM7 5V19M12 5V19M17 5V19M2 12H22M4.5 8V9M14.5 15V16"
  };
  const svgNS="http://www.w3.org/2000/svg";
  const span=224;
  const clamp=(n,lo,hi)=>Math.max(lo,Math.min(n,hi));

  // Геометрия варианта Г из витрины. Единицы SVG общие для кривой и ромбов.
  function spiral(column) {
    const panel=column.parentElement, grid=column.firstElementChild;
    const buttons=[...grid.querySelectorAll("a.hubPg:not([hidden])")];
    const items=[], key="hub.spiral.1."+panel.id;
    let saved={}, scale=1;
    try { saved=JSON.parse(localStorage.getItem(key)) || {}; } catch {}
    function register(el,x,y) {
      const r=el.classList.contains("core")?34:27;
      const id=el.dataset.pin || el.dataset.ru || el.getAttribute("aria-label");
      const [dx,dy]=Array.isArray(saved[id])?saved[id]:[];
      const item={el,id,x,y,r,dx:0,dy:0};
      if (Number.isFinite(dx) && Number.isFinite(dy)) {
        item.dx=clamp(dx,r-x,span-r-x);
        item.dy=clamp(dy,r-y,height+160-r-y);
      }
      items.push(item);
    }
    const groups=[...grid.querySelectorAll(".kvGroup")];
    const turns=groups.length||Math.ceil(buttons.length/8);
    const strand=document.createElementNS(svgNS,'svg');
    strand.classList.add('hubRailStrand');
    strand.setAttribute('aria-hidden','true');
    const heading=groups.length?42:0;
    const pitch=254+heading, height=pitch*(turns-1)+238+heading;
    strand.setAttribute('viewBox','0 0 '+span+' '+height);
    grid.prepend(strand);
    const lines=[];
    let index=0;
    const place=(x,y,core=false)=>{
      const button=buttons[index++];
      button.classList.toggle('core',core);
      register(button,x,y);
    };
    const draw=(d,opacity,width)=>{
      const line=document.createElementNS(svgNS,'path');
      line.setAttribute('d',d);
      line.setAttribute('stroke','currentColor');
      line.setAttribute('opacity',opacity);
      line.setAttribute('stroke-width',width);
      line.setAttribute('fill','none');
      strand.append(line);return line;
    };
    for(let turn=0;turn<turns;turn++){
      const n=(groups.length?groups[turn].querySelectorAll("a.hubPg:not([hidden])").length:Math.ceil((buttons.length-index)/(turns-turn)))-1;
      const cx=span/2,cy=106+heading+pitch*turn;
      place(cx,cy,true);
      const arc=n===7?300:290;
      const start=index-1, samples=[];
      for(let step=0;step<=n*16;step++){
        const t=step/16;
        const radius=t<1 ? 57*t : 57+46*(t-1)/Math.max(1,n-1);
        const angle=(90-arc+arc*(t-1)/Math.max(1,n-1))*Math.PI/180;
        const x=cx+radius*Math.cos(angle),y=cy+radius*Math.sin(angle);
        samples.push([x,y,t]);
        if(step && step%16===0)place(x,y);
      }
      const glow=draw('',.1,6),curve=draw('',.72,1.6);
      lines.push(()=>{
        // Сохраняем исходную кривую. Смещение делят лишь соседние участки.
        const d=samples.map(([x,y,t],i)=>{
          const j=Math.floor(t),a=items[start+j],b=items[start+Math.min(j+1,n)],f=t-j;
          const px=x+a.dx*(1-f)+b.dx*f,py=y+a.dy*(1-f)+b.dy*f;
          return (i?'L':'M')+px.toFixed(2)+' '+py.toFixed(2);
        }).join('');
        glow.setAttribute('d',d);curve.setAttribute('d',d);
      });
      if(turn+1<turns){
        // Направляем стрелку в промежуток между верхними ромбами следующего витка.
        const narrow=Math.ceil((buttons.length-index)/(turns-turn-1))===7;
        const x=narrow?cx-30:cx+5, end=cy+pitch;
        const stem='M'+cx+' '+(cy+103)+'C'+cx+' '+(cy+143)+' '+x+' '+(cy+143)+' '+x+' '+(cy+178)+'Q'+x+' '+(end-48)+' '+cx+' '+end;
        const halo=draw('',.11,6),bridge=draw('',.8,1.6);
        const arrow=draw('M'+(x-5)+' '+(cy+182)+'l5 5 5-5',1,1.8);
        lines.push(()=>{
          const a=items[start+n],b=items[start+n+1];
          const same=a.dx===b.dx&&a.dy===b.dy;
          const d=same?stem:'M'+cx+' '+(cy+103)+'L'+(cx+b.dx-a.dx)+' '+(end+b.dy-a.dy);
          for(const path of [halo,bridge]){
            path.setAttribute('d',d);
            path.setAttribute('transform','translate('+a.dx+' '+a.dy+')');
          }
          arrow.setAttribute('opacity',same?1:0);
          arrow.setAttribute('transform','translate('+a.dx+' '+a.dy+')');
        });
      }
    }
    const entry=draw("",.55,1.3);
    const reset=document.createElement("button");
    reset.type="button";
    reset.className="hubRailReset";
    reset.textContent="↺";
    reset.setAttribute("aria-label",panel.querySelector("summary").textContent+" · Вернуть кнопки на места");
    panel.append(reset);
    function paint() {
      for (const {el,x,y,r,dx,dy} of items) {
        el.style.left=(x+dx-r)*scale+"px";
        el.style.top=(y+dy-r)*scale+"px";
        el.style.setProperty("--diameter",2*r*scale+"px");
      }
      for (const line of lines) line();
      const top=items.reduce((a,b)=>a.y+a.dy<b.y+b.dy?a:b);
      entry.setAttribute("d","M"+span/2+" 0 L"+(top.x+top.dx)+" "+(top.y+top.dy));
      // При сдвиге вниз добавляем место под последним ромбом.
      const bottom=Math.max(height,...items.map(it=>it.y+it.dy+it.r));
      grid.style.height=bottom*scale+"px";
      reset.hidden=!items.some(it=>it.dx || it.dy);
    }
    function save() {
      try {
        if (reset.hidden) localStorage.removeItem(key);
        else localStorage.setItem(key,JSON.stringify(Object.fromEntries(items.map(it=>[it.id,[it.dx,it.dy]]))));
      } catch {}
    }
    reset.onclick=()=>{
      for (const it of items) it.dx=it.dy=0;
      paint();
      save();
      column.scrollTop=0;
    };
    function start(link,whole) {
      const moving=items.filter(it=>whole || it.el===link).map(it=>({it,x:it.dx,y:it.dy}));
      if (!moving.length) return;
      const bounds=(pos,limit)=>[
        Math.max(...moving.map(m=>m.it.r-m.it[pos]-m[pos])),
        Math.min(...moving.map(m=>limit-m.it.r-m.it[pos]-m[pos]))
      ];
      const bx=bounds("x",span), by=bounds("y",height+160);
      function move(dx,dy) {
        for (const {it,x,y} of moving) {
          it.dx=x+clamp(dx/scale,...bx);
          it.dy=y+clamp(dy/scale,...by);
        }
        paint();
      }
      function finish(cancel) {
        // У полностью перекрытой кнопки нельзя было бы ухватить ромб снова.
        const overlap=!whole && items.some(b=>{
          const a=moving[0].it;
          return a!==b && Math.abs(a.x+a.dx-b.x-b.dx)+Math.abs(a.y+a.dy-b.y-b.dy)<a.r+b.r+2;
        });
        if (cancel || overlap) move(0,0);
        else save();
      }
      return {move,finish};
    }
    const head=panel.querySelector("summary");
    const leader=document.createElementNS(svgNS,"svg");
    leader.classList.add("hubRailLeader");
    leader.setAttribute("aria-hidden","true");
    const path=document.createElementNS(svgNS,"path");
    const bridge=path.cloneNode();
    bridge.setAttribute("stroke","transparent");
    bridge.setAttribute("stroke-width","26");
    bridge.setAttribute("pointer-events","stroke");
    leader.append(bridge,path);
    panel.append(leader);
    function fit(left,width,gap) {
      const h=head.offsetHeight, x=head.offsetWidth/2, end=left+width/2;
      scale=width/span;
      column.style.left=left+"px";
      column.style.top=(h+gap)+"px";
      column.style.width=width+"px";
      strand.style.height=height*scale+"px";
      groups.forEach((g,i)=>g.querySelector("h2").style.top=(i*pitch+2)*scale+"px");
      leader.style.top=h+"px";
      leader.style.height=gap+"px";
      path.setAttribute("d","M"+x+" 0 C"+x+" "+gap/2+" "+end+" "+gap/2+" "+end+" "+gap);
      bridge.setAttribute("d",path.getAttribute("d"));
      paint();
    }
    return {panel,column,head,fit,start,height};
  }

  function arrange(rail,layouts) {
    const gap=20, h=layouts[0].head.offsetHeight;
    const spread=Math.min(20,rail.clientWidth*.06);
    const room=rail.clientHeight-h-gap;
    const tallest=Math.max(...layouts.map(l=>l.height));
    const width=Math.min(218,rail.clientWidth-2*spread,Math.max(148,Math.floor(room*span/tallest)));
    const center=(rail.clientWidth-width)/2;
    const back=layouts.filter(l=>!l.panel.hasAttribute("data-current"));
    layouts.forEach(l=>{
      const i=back.indexOf(l);
      const offset=i<0?0:spread*(2*i/Math.max(1,back.length-1)-1);
      l.fit(center-l.panel.offsetLeft+offset,width,gap);
    });
    rail.style.setProperty("--stack-top",(h+gap)+"px");
    rail.style.setProperty("--stack-width",(width+2*spread)+"px");
    rail.style.setProperty("--stack-height",Math.min(room,tallest*width/span)+"px");
  }

  function stackPosition(rail,refresh) {
    const key="hub.rail.position.1";
    let x=0,y=0;
    try {
      const pos=JSON.parse(localStorage.getItem(key));
      if (Number.isFinite(pos?.x) && Number.isFinite(pos?.y)) {
        x=pos.x; y=pos.y;
      }
    } catch {}
    function place() {
      const width=rail.clientWidth+52;
      x=clamp(x,0,Math.max(0,innerWidth-width-6));
      y=clamp(y,0,Math.max(0,rail.parentElement.clientHeight-245));
      rail.style.setProperty("--move-x",x+"px");
      rail.style.setProperty("--move-y",y+"px");
      rail.toggleAttribute("data-moved",!!(x || y));
    }
    const reset=document.createElement("button");
    reset.className="hubRailHome";
    reset.type="button";
    reset.textContent="↺";
    reset.setAttribute("aria-label","Вернуть меню в левый верхний угол");
    reset.onclick=()=>{
      x=y=0;
      try { localStorage.removeItem(key); } catch {}
      refresh();
    };
    rail.append(reset);
    function grab() {
      const sx=x,sy=y;
      return {
        move(dx,dy) {
          x=sx+dx; y=sy+dy;
          rail.setAttribute("data-grabbed","");
          place();
        },
        finish(cancel) {
          rail.removeAttribute("data-grabbed");
          if (cancel) { x=sx; y=sy; }
          else try { localStorage.setItem(key,JSON.stringify({x,y})); } catch {}
          refresh();
        }
      };
    }
    return {place,grab};
  }
  function mount(rail) {
    const live=rail.classList.contains("hubRailScroll");
    if (live && window.mountHubCompactRail && new URLSearchParams(location.search).get("rail")!=="spiral") {
      window.mountHubCompactRail(rail,icons);
      return;
    }
    const links=[...rail.querySelectorAll("a[href]")];
    if (!links.length) return;
    let layouts;
    if (live) {
      for (const link of links) {
        const label=link.querySelector(".hubPgText");
        if (!label) continue;
        label.setAttribute("data-user-label","");
        label.textContent=link.dataset.ru || link.getAttribute("aria-label");
        const icon=icons[label.textContent];
        if (icon) link.querySelector(".hubPgIcon path")?.setAttribute("d",icon);
        const diamond=document.createElement("span");
        diamond.className="hubRailDiamond";
        diamond.setAttribute("aria-hidden","true");
        link.append(diamond);
      }
      layouts=[...rail.querySelectorAll(".hubRailWindow")].filter(c=>c.querySelector("a.hubPg:not([hidden])")).map(spiral);
      rail.style.setProperty("--rail-columns",layouts.length);
      rail.parentElement.classList.add("hubRailReady");
    }
    let preview=null, hideTimer;
    // The live columns scroll independently. Keep a label attached to the
    // visible diamond even when its own column is narrower than the text.
    function placeLabel(link) {
      if (!live || !link) return;
      const label=link.querySelector(".hubPgText");
      if (!label) return;
      label.textContent=link.dataset.ru || link.getAttribute("aria-label");
      const box=link.getBoundingClientRect(), windowBox=link.closest(".hubRailWindow").getBoundingClientRect();
      const middle=box.top+box.height/2;
      label.toggleAttribute("data-offscreen",middle<windowBox.top || middle>windowBox.bottom);
      const right=innerWidth-box.right-8, left=box.left-8;
      // Measure before wrapping so a later scroll cannot flip the same label.
      label.style.maxWidth="";
      const flip=left>right && right<label.getBoundingClientRect().width;
      label.toggleAttribute("data-left",flip);
      label.style.maxWidth=Math.min(342,flip ? left : right)+"px";
      const size=label.getBoundingClientRect();
      label.style.left=(flip ? box.left-4-size.width : box.right+4)+"px";
      label.style.top=(middle-size.height/2)+"px";
    }
    function showPreview(link) {
      clearTimeout(hideTimer);
      preview?.removeAttribute("data-preview");
      preview=link;
      placeLabel(preview);
      preview?.setAttribute("data-preview","");
    }
    const hint="Первое нажатие закрепляет стрелку, повторное открывает страницу";
    links.forEach(link=>link.setAttribute("aria-description",hint));
    let pinned=null;
    function pin(link) {
      if (live) showPreview(null);
      pinned?.removeAttribute("data-pinned");
      pinned?.setAttribute("aria-description",hint);
      pinned=link;
      placeLabel(pinned);
      pinned?.setAttribute("data-pinned","");
      pinned?.setAttribute("aria-description","Стрелка закреплена. Нажмите, чтобы открыть страницу");
    }
    let drag=null, suppressClick=false;
    let closeHover;
    if (live) {
      function reposition() {
        placeLabel(pinned || preview || rail.querySelector("a:focus-visible"));
      }
      rail.addEventListener("scroll",reposition,true);
      const position=stackPosition(rail,layout);
      function layout() {
        position.place();
        if (rail.hasAttribute("data-stack")) arrange(rail,layouts);
        reposition();
      }
      layout();
      window.addEventListener("resize",layout);
      new ResizeObserver(layout).observe(rail);
      const columnOf=target=>target?.closest?.(".hubRailWindow");
      rail.addEventListener("pointerover",event=>{
        if (event.pointerType==="touch" || drag || pinned) return;
        const link=event.target.closest("a.hubPg");
        if (!link) return;
        showPreview(link);
      });
      rail.addEventListener("pointerout",event=>{
        if (!event.target.closest("a.hubPg") || event.relatedTarget?.closest?.("a.hubPg")) return;
        clearTimeout(hideTimer);
        hideTimer=setTimeout(()=>showPreview(null),220);
      });
      // Заголовки управляют одной стопкой. Задние слои видны,
      // но не участвуют в выборе ссылок мышью или клавиатурой.
      let current=null,locked=null,closeTimer;
      function select(group) {
        clearTimeout(closeTimer);
        if (current===group) return;
        pin(null);
        current=group;
        rail.toggleAttribute("data-stack",!!group);
        for (const {panel,head,column} of layouts) {
          panel.open=!!group;
          panel.toggleAttribute("data-current",group===panel);
          head.setAttribute("aria-expanded",String(group===panel));
          column.inert=group!==panel;
        }
        if (group) layout();
      }
      closeHover=()=>{ locked=null; select(null); };
      rail.addEventListener("pointerenter",()=>clearTimeout(closeTimer));
      rail.addEventListener("pointerleave",()=>{
        if (!drag && !pinned) closeTimer=setTimeout(()=>select(locked),420);
      });
      for (const {panel,head,column} of layouts) {
        head.setAttribute("aria-expanded","false");
        head.dataset.count=column.querySelectorAll("a.hubPg").length;
        const icon=column.querySelector(".hubPgIcon")?.cloneNode(true);
        if (icon) {
          icon.setAttribute("class","hubRailEmblem");
          head.append(icon);
        }
        head.addEventListener("pointerenter",event=>{
          if (event.pointerType==="mouse" && !event.buttons && !drag) select(panel);
        });
        head.addEventListener("click",event=>{
          event.preventDefault();
          locked=locked===panel && current===panel?null:panel;
          select(locked);
        });
        head.addEventListener("focus",()=>{
          if (head.matches(":focus-visible")) select(panel);
        });
        panel.addEventListener("toggle",()=>{
          if (!panel.open && current===panel) closeHover();
        });
      }
      // Сам ромб перемещается отдельно, Shift тянет всю ветвь.
      // Пустое место оставляем для прокрутки длинных колонок.
      rail.addEventListener("dragstart",event=>event.preventDefault());
      rail.addEventListener("pointerdown",event=>{
        if (drag || event.button!==0 || !event.isPrimary) return;
        suppressClick=false;
        const heading=layouts.find(l=>l.head.contains(event.target));
        const column=heading?.column || columnOf(event.target);
        if (!column || event.target.closest(".hubPgText,button")) return;
        const link=event.target.closest("a.hubPg");
        const motion=heading ? position.grab() : link && layouts.find(l=>l.column===column)?.start(link,event.shiftKey);
        if (!motion && (event.pointerType!=="mouse" || column.scrollHeight<=column.clientHeight)) return;
        event.target.setPointerCapture(event.pointerId);
        drag={column,link,heading,motion,target:event.target,id:event.pointerId,x:event.clientX,y:event.clientY,top:column.scrollTop};
      });
      window.addEventListener("pointermove",event=>{
        if (!drag || drag.id!==event.pointerId) return;
        const dx=event.clientX-drag.x, dy=event.clientY-drag.y;
        if (!drag.moved && Math.hypot(dx,dy)<5) return;
        if (!drag.moved) {
          drag.moved=true;
          clearTimeout(closeTimer);
          locked=drag.column.parentElement;
          select(locked);
          pin(null);
          drag.link?.setAttribute("data-moving","");
          drag.column.setAttribute("data-dragging","");
        }
        if (drag.motion) drag.motion.move(dx,drag.heading?dy:dy+drag.column.scrollTop-drag.top);
        else drag.column.scrollTop=drag.top-dy;
      });
      function finish(event) {
        if (!drag || (event && drag.id!==event.pointerId)) return;
        const current=drag;
        drag=null;
        suppressClick=!!current.moved;
        if (current.moved) current.motion?.finish(event?.type!=="pointerup");
        current.link?.removeAttribute("data-moving");
        current.column.removeAttribute("data-dragging");
        if (current.target.hasPointerCapture(current.id)) current.target.releasePointerCapture(current.id);
      }
      window.addEventListener("pointerup",finish,true);
      window.addEventListener("pointercancel",finish,true);
      rail.addEventListener("lostpointercapture",finish,true);
      window.addEventListener("blur",()=>{ finish(); showPreview(null); });
      rail.addEventListener("keydown",event=>{
        if (event.key==="Escape") finish();
        const step={ArrowUp:[0,-1],ArrowDown:[0,1],ArrowLeft:[-1,0],ArrowRight:[1,0]}[event.key];
        if (!step || drag || event.ctrlKey || event.metaKey || event.altKey) return;
        const link=event.target.closest("a.hubPg");
        if (!link) return;
        const motion=layouts.find(l=>l.column.contains(link))?.start(link,false);
        if (!motion) return;
        event.preventDefault();
        const k=event.shiftKey?8:1;
        motion.move(k*step[0],k*step[1]);
        motion.finish(false);
        placeLabel(link);
      });
      rail.addEventListener("focusin",event=>{
        if (event.target.matches("a:focus-visible")) {
          placeLabel(event.target);
          showPreview(null);
          if (pinned && pinned!==event.target) pin(null);
        }
      });
    }
    function activate(event) {
      if (suppressClick && event.detail) {
        suppressClick=false;
        event.preventDefault();
        event.stopPropagation();
        return;
      }
      const link=event.target.closest("a[href]");
      if (!link || !rail.contains(link) || event.defaultPrevented) return;
      if (event.target.closest(".hubPgText,b") || link===pinned) return;
      // Intercept before the inline library action or the browser opens a tab.
      event.preventDefault();
      event.stopPropagation();
      pin(link);
    }
    rail.addEventListener("click",activate,true);
    rail.addEventListener("auxclick",event=>{ if (event.button===1) activate(event); },true);
    rail.addEventListener("keydown",event=>{
      if (event.key==="Escape") { pin(null); closeHover?.(); }
      if (event.key==="Enter" && event.repeat) event.preventDefault();
    });
    // Measure the actual typeset label, including changes after font loading.
    // The diagonal leans towards the longer row within this section.
    if (live || rail.closest(".all,.fan")) {
      const labels=links.map(a=>a.querySelector(".hubPgText,b")).filter(Boolean);
      const observer=new ResizeObserver(()=>{
        const widths=labels.map(label=>label.offsetWidth);
        for (let i=0;i<labels.length;i++) {
          const link=labels[i].parentElement;
          const next=labels[i+1]?.parentElement;
          const longer=next?.parentElement===link.parentElement && widths[i+1]>widths[i];
          link.toggleAttribute("data-flare",longer);
        }
      });
      labels.forEach(label=>observer.observe(label));
    }
  }
  // hub-pages builds the link contents again at DOMContentLoaded.
  document.addEventListener("DOMContentLoaded",()=>{
    document.querySelectorAll("[data-page-rail]").forEach(mount);
  },{once:true});
})();
