/* Two complementary masks of the same source coordinates at each level bit. */
(() => {
  'use strict';
  // Store a joined pair as a single point, or two points when pulled apart.
  function bindPair({panel,columns,container=panel,key,frame,handle,onPlace}) {
    const homes=new Map();
    let drag=null,moved=false;
    const validPoint=p=>Number.isFinite(p?.x) && Number.isFinite(p?.y);
    const clamp=(v,limit)=>Math.max(0,Math.min(Math.round(v),limit));
    function placePanel(position,active=-1) {
      const area=frame();
      if (!area) return;
      const name=key();
      if (!homes.has(name)) {
        let saved;
        try {saved=JSON.parse(localStorage.getItem(name));} catch {}
        homes.set(name,validPoint(saved) && (!saved.second || validPoint(saved.second)) ? saved : null);
      }
      position??=homes.get(name) || area.initial;
      const width=columns[0].offsetWidth, pitch=columns[1].offsetLeft-columns[0].offsetLeft;
      const maxX=area.width-width, maxY=columns.map(c=>area.height-c.offsetHeight);
      const points=[position,position.second || position].map((p,i)=>({
        x:clamp(p.x,maxX),y:clamp(p.y,maxY[i])
      }));
      const [left,right]=points;
      const gap=right.x-left.x-pitch, rise=right.y-left.y;
      const overlap=Math.abs(right.x-left.x)<width &&
        rise<columns[0].offsetHeight && -rise<columns[1].offsetHeight;
      const joined=!position.second || (Math.abs(gap)<=14 && Math.abs(rise)<=14) ||
        (active<0 && overlap);
      if (joined) {
        const anchor=active===0 ? right : left;
        left.x=clamp(anchor.x-(active===0 ? pitch : 0),maxX-pitch);
        left.y=clamp(anchor.y,Math.min(...maxY));
        right.x=left.x+pitch;
        right.y=left.y;
      }
      columns.forEach((column,i)=>{
        column.style.setProperty('--panel-x',points[i].x-area.x-i*pitch+'px');
        column.style.setProperty('--panel-y',points[i].y-area.y+'px');
      });
      panel.toggleAttribute('data-joined',joined);
      onPlace?.();
      return joined ? left : {...left,second:right};
    }
    const fitPanel=new ResizeObserver(()=>{if (!drag) placePanel();});
    fitPanel.observe(container);
    for (const column of columns) fitPanel.observe(column);
    panel.addEventListener('pointerdown',event=>{
      if (!event.isPrimary || event.button!==0) return;
      moved=false;
      const column=columns.find(c=>c.contains(event.target));
      if (!column || event.target.closest('input,select,textarea,.level-interval,.level-depth-list')) return;
      const start=placePanel();
      const index=columns.indexOf(column);
      if (!start) return;
      const together=!start.second && event.target.closest(handle);
      event.target.setPointerCapture(event.pointerId);
      drag={id:event.pointerId,x:event.clientX,y:event.clientY,start,index,together,
        second:start.second || {x:start.x+columns[1].offsetLeft-columns[0].offsetLeft,y:start.y}};
    },true);
    panel.addEventListener('dragstart',event=>{
      if (drag) {event.preventDefault();event.stopPropagation();}
    },true);
    panel.addEventListener('pointermove',event=>{
      if (drag?.id!==event.pointerId) return;
      const dx=event.clientX-drag.x,dy=event.clientY-drag.y;
      if (!moved && Math.hypot(dx,dy)<5) return;
      moved=true;
      panel.toggleAttribute('data-moving',true);
      const {index,start,second,together}=drag;
      columns[index].setAttribute('data-dragging','');
      const shift=p=>({x:p.x+dx,y:p.y+dy});
      drag.current=together ? placePanel(shift(start)) : placePanel(index===0 ?
        {...shift(start),second} : {...start,second:shift(second)},index);
    },true);
    function finishDrag(event) {
      if (drag?.id!==event.pointerId) return;
      if (event.type==='pointerup' && drag.current) {
        const position=placePanel(drag.current) || drag.start;
        homes.set(key(),position);
        try {localStorage.setItem(key(),JSON.stringify(position));} catch {}
      } else placePanel();
      columns[drag.index].removeAttribute('data-dragging');
      drag=null;
      panel.removeAttribute('data-moving');
    }
    for (const type of ['pointerup','pointercancel','lostpointercapture'])
      panel.addEventListener(type,finishDrag,true);
    panel.addEventListener('click',event=>{
      if (!moved || !event.detail) return;
      moved=false;
      event.preventDefault();
      event.stopImmediatePropagation();
    },true);
    return ()=>{if (!drag) placePanel();};
  }
  const clearance=2;

  // All rows use the same one-digit pitch. The logical range can be much
  // larger than the screen, so keep only the visible checkboxes in the DOM.
  function numberRow(rail,{label,name,min,max,state,apply,active,moveRange,queue,startFresh}) {
    const row=document.createElement('div'), cells=document.createElement('div');
    row.className='number-row';
    row.setAttribute('role','group');
    row.setAttribute('aria-label',label);
    const caption=document.createElement('span');
    caption.textContent=label;
    caption.setAttribute('aria-hidden','true');
    cells.className='number-cells';
    row.append(caption,cells);
    rail.append(row);
    let first=min, count=0, last=min, drag, edgeTimer, focus=min;
    const pitch=11;
    row.style.setProperty('--number-step',pitch+'px');
    const clamp=n=>Math.max(min,Math.min(last-count+1,n));
    const at=x=>first+Math.min(count-1,Math.max(0,Math.floor((x-cells.getBoundingClientRect().left)/pitch)));
    function paint() {
      const current=active();
      for (let i=0;i<count;i++) {
        const cell=cells.children[i], n=first+i;
        const touched=drag && n>=drag.lo && n<=drag.hi;
        const leaving=drag?.move && n>=drag.move[0] && n<=drag.move[1];
        const checked=String(touched ? drag.add : !drag?.fresh && !leaving && state(n));
        if (cell.dataset.number!==String(n)) {
          cell.dataset.number=n;
          cell.textContent=String(n).split('').join('\n');
          cell.title=name+' '+n;
          cell.setAttribute('aria-label',cell.title);
        }
        if (cell.getAttribute('aria-checked')!==checked) cell.setAttribute('aria-checked',checked);
        cell.toggleAttribute('data-current',current===n);
        const tab=n===focus ? 0 : -1;
        if (cell.tabIndex!==tab) cell.tabIndex=tab;
      }
    }
    function refresh() {
      if (drag || !row.clientWidth) return;
      last=Math.max(min,max());
      count=Math.min(last-min+1,100,Math.max(1,Math.floor((row.clientWidth-caption.offsetWidth-4)/pitch)));
      first=clamp(first);
      if (focus<first || focus>=first+count) focus=first;
      while (cells.childElementCount>count) cells.lastChild.remove();
      while (cells.childElementCount<count) {
        const cell=document.createElement('span');
        cell.setAttribute('role','checkbox');
        cells.append(cell);
      }
      paint();
    }
    new ResizeObserver(refresh).observe(row);
    function reveal(n) {
      if (drag || !count || !Number.isFinite(n)) return;
      first=clamp(n-Math.floor(count/2));
      refresh();
    }
    function extend(n) {
      if (drag.move) {
        const [a,b]=drag.move;
        const dx=Math.max(min-a,Math.min(n-drag.start,Math.max(0,last-(b===0xffffffff ? a : b))));
        drag.lo=a+dx;
        drag.hi=b===0xffffffff ? b : b+dx;
      } else {
        // Include skipped cells on fast pointer moves, also on reversing direction.
        drag.lo=Math.min(drag.lo,n);
        drag.hi=Math.max(drag.hi,n);
      }
      paint();
    }
    function scroll(by,x) {
      const next=clamp(first+by);
      if (next===first) return;
      first=next;
      if (drag) extend(at(x));
      else refresh();
    }
    cells.addEventListener('wheel',e=>{
      const delta=e.deltaX || e.deltaY;
      if (!delta || !count) return;
      e.preventDefault();
      e.stopPropagation();
      scroll(Math.sign(delta)*Math.min(10,count),e.clientX);
    },{passive:false});
    cells.onpointerdown=e=>{
      if (!e.isPrimary || e.button!==0 || drag || !count) return;
      e.preventDefault();
      e.stopPropagation();
      const start=at(e.clientX);
      const move=e.altKey && moveRange?.(start);
      const fresh=!move && !e.shiftKey && !!startFresh?.();
      drag={id:e.pointerId,start,lo:start,hi:start,move,fresh,add:!!move || fresh || (!e.shiftKey && state(start)!==true)};
      focus=start;
      cells.setPointerCapture(e.pointerId);
      cells.children[start-first].focus({preventScroll:true});
      extend(start);
    };
    cells.onpointermove=e=>{
      if (drag?.id!==e.pointerId) return;
      clearInterval(edgeTimer);
      if (queue?.()?.over(e)) return;
      const box=cells.getBoundingClientRect(), x=e.clientX;
      const dir=x<box.left ? -1 : x>=box.right ? 1 : 0;
      if (dir) edgeTimer=setInterval(()=>scroll(dir,x),60);
      extend(at(x));
    };
    function finish(e) {
      if (!drag || (e.pointerId!==undefined && e.pointerId!==drag.id)) return;
      clearInterval(edgeTimer);
      const done=drag;
      if (e.type==='pointerup' && !queue?.()?.drop(e,{level:done.start})) {
        extend(at(e.clientX));
        apply(done.lo,done.hi,done.add,done.move);
      }
      drag=null;
      queue?.()?.cancelDrop();
      if (cells.hasPointerCapture(done.id)) cells.releasePointerCapture(done.id);
      refresh();
    }
    cells.onpointerup=cells.onpointercancel=cells.onlostpointercapture=finish;
    cells.onkeydown=e=>{
      if (drag) {
        if (e.key==='Escape') { e.preventDefault(); finish(e); }
        return;
      }
      const n=Number(e.target.dataset.number);
      if (!Number.isInteger(n)) return;
      const dest={ArrowLeft:n-1,ArrowRight:n+1,Home:min,End:last,PageUp:n-count,PageDown:n+count}[e.key];
      if (!Number.isFinite(dest) && ![' ','Enter'].includes(e.key)) return;
      e.preventDefault();
      e.stopPropagation();
      if (dest===undefined) {
        apply(n,n,!e.shiftKey && (!!startFresh?.() || state(n)!==true));
        refresh();
        return;
      }
      focus=Math.max(min,Math.min(last,dest));
      if (focus<first || focus>=first+count) reveal(focus);
      else paint();
      cells.children[focus-first].focus({preventScroll:true});
    };
    return {refresh,reveal};
  }

  // Keep the display sequence independent of the saved palette and of the
  // simulation clock. Player mode advances only when a new frame is displayed.
  function createQueue(rail,storage,activate) {
    const bar=document.createElement('div');
    bar.className='level-queue';
    bar.id='romb-level-queue';
    bar.setAttribute('role','group');
    bar.setAttribute('aria-label','Очередь показа уровней и разрядов');
    const lane=document.createElement('div');
    lane.className='level-lane';
    lane.dataset.hint='Перетащите сюда уровни и разряды';
    lane.title='Перетащите номер уровня или миниатюру разряда. Можно повторять и менять порядок.';
    const key=storage && storage+'.queue';
    let items=[], index=-1, running=false, timed=false, timer, stamp, enabled=false;
    const valid=part=>part && (Number.isInteger(part.level) && part.level>=0 && part.level<=0xffffffff ||
      Number.isInteger(part.depth) && part.depth>=1 && part.depth<=32 && [0,1].includes(part.side));
    if (key) try {
      const saved=JSON.parse(localStorage.getItem(key));
      if (Array.isArray(saved?.items)) items=saved.items.filter(valid).map(part=>
        part.level===undefined ? {depth:part.depth,side:part.side} : {level:part.level});
      timed=!!saved?.timed;
      running=!!saved?.running && !!items.length;
      if (running) index=0;
    } catch {}
    function save() {
      if (key) try { localStorage.setItem(key,JSON.stringify({items,timed,running})); } catch {}
    }
    function control(label,title,click) {
      const button=document.createElement('button');
      button.type='button';
      button.className='gz-hx';
      button.title=title;
      button.setAttribute('aria-label',title);
      button.textContent=label;
      button.onclick=click;
      bar.append(button);
      return button;
    }
    const auto=control('Автошаг','Включить или выключить циклический показ очереди',()=>{
      running=!running;
      show(running ? Math.max(0,index) : -1);
      clock();
      save();
    });
    const mode=control('Плеер','Выбрать такт очереди',()=>{
      timed=!timed;
      clock();
      save();
    });
    const prev=control('‹','Предыдущий элемент очереди',()=>step(-1));
    bar.append(lane);
    const next=control('›','Следующий элемент очереди',()=>step(1));
    const remove=control('×','Убрать выбранный элемент или последний, если ничего не выбрано',()=>erase(index));
    rail.append(bar);
    lane.addEventListener('wheel',e=>{
      if (lane.scrollWidth<=lane.clientWidth) return;
      e.preventDefault();
      lane.scrollLeft+=(e.deltaX || e.deltaY)*(e.deltaMode===1 ? 16 : 1);
    },{passive:false});
    function reveal(chosen) {
      if (!chosen) return;
      const dx=chosen.offsetLeft-lane.scrollLeft;
      if (dx<0) lane.scrollLeft=chosen.offsetLeft;
      else if (dx+chosen.offsetWidth>lane.clientWidth) lane.scrollLeft+=dx+chosen.offsetWidth-lane.clientWidth;
    }
    function show(i,inFrame=false) {
      const old=lane.children[index];
      if (old) old.setAttribute('aria-pressed','false');
      index=i;
      const chosen=lane.children[index];
      if (chosen) {
        chosen.setAttribute('aria-pressed','true');
        reveal(chosen);
      }
      activate(enabled ? items[index] ?? null : null,inFrame);
    }
    function step(by,inFrame=false) {
      if (!items.length) return;
      const start=index<0 && by<0 ? 0 : index;
      show((start+by+items.length)%items.length,inFrame);
    }
    function clock() {
      clearInterval(timer);
      if (running && timed && enabled) timer=setInterval(()=>step(1),1000);
      auto.setAttribute('aria-pressed',String(running));
      mode.textContent=timed ? 'Кадр' : 'Плеер';
      mode.title=timed ? 'Кадр · смена раз в секунду. Нажмите для синхронизации с плеером' :
        'Плеер · следующий элемент при смене кадра. Нажмите для показа на одном кадре';
      mode.setAttribute('aria-label',mode.title);
    }
    function erase(i) {
      if (!items.length) return;
      if (i<0) i=items.length-1;
      items.splice(i,1);
      if (index>i) index--;
      if (!items.length) running=false;
      rebuild(Math.min(index,items.length-1));
    }
    function rebuild(active) {
      lane.replaceChildren();
      for (const [i,part] of items.entries()) {
        const b=document.createElement('button');
        b.type='button';
        b.className='gz-hx';
        b.textContent=part.depth ? 'Р'+part.depth+(part.side ? 'Н' : 'Ч') : 'У'+part.level;
        b.title=(part.depth ? 'Разряд '+part.depth+' · '+(part.side ? 'нечётные' : 'чётные') :
          'Уровень '+part.level)+' · нажмите для показа, перетащите для перестановки, Delete убирает из очереди';
        b.setAttribute('aria-label',b.title);
        b.setAttribute('aria-pressed','false');
        b.onclick=()=>show(index===i && !running ? -1 : i);
        b.onkeydown=e=>{
          if (e.key==='Delete') {e.preventDefault(); e.stopPropagation(); erase(i);}
        };
        bindDrag(b,part,i);
        lane.append(b);
      }
      for (const button of [prev,next,remove,auto]) button.disabled=!items.length;
      show(active);
      clock();
      if (enabled) save();
    }
    function over(e) {
      const box=lane.getBoundingClientRect();
      const hit=enabled && e.clientX>=box.left && e.clientX<box.right && e.clientY>=box.top && e.clientY<box.bottom;
      lane.toggleAttribute('data-drop',hit);
      return hit;
    }
    function drop(e,part,from=-1) {
      const hit=over(e);
      lane.removeAttribute('data-drop');
      if (!hit) return false;
      const current=items[index];
      const before=Array.from(lane.children).findIndex(b=>{
        const rect=b.getBoundingClientRect();
        return e.clientX<rect.left+rect.width/2;
      });
      let at=before<0 ? items.length : before;
      if (from>=0) {
        items.splice(from,1);
        if (from<at) at--;
      }
      items.splice(at,0,from<0 ? {...part} : part);
      rebuild(items.indexOf(current));
      if (!running) reveal(lane.children[at]);
      return true;
    }
    function bindDrag(button,part,from=-1) {
      let drag, suppress=false;
      button.addEventListener('click',e=>{
        if (suppress && e.detail) { e.preventDefault(); e.stopImmediatePropagation(); }
        suppress=false;
      },true);
      button.addEventListener('pointerdown',e=>{
        if (!enabled || e.button!==0 || !e.isPrimary) return;
        suppress=false;
        drag={id:e.pointerId,x:e.clientX,y:e.clientY};
        button.setPointerCapture(e.pointerId);
      });
      button.addEventListener('pointermove',e=>{
        if (drag?.id!==e.pointerId || Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4) return;
        suppress=true;
        over(e);
      });
      button.addEventListener('pointerup',e=>{
        if (drag?.id!==e.pointerId) return;
        drag=null;
        if (suppress || (from<0 && over(e))) {
          suppress=true;
          drop(e,part,from);
        }
      });
      button.addEventListener('lostpointercapture',()=>{
        drag=null;
        lane.removeAttribute('data-drop');
      });
    }
    rebuild(index);
    return {
      over,drop,bindDrag,
      cancelDrop(){lane.removeAttribute('data-drop');},
      stop(){
        if (!running && index<0) return;
        running=false;
        show(-1);
        clock();
        save();
      },
      enable(value){
        if (enabled===value) return;
        enabled=value;
        stamp=null;
        show(index);
        clock();
      },
      frame(kind,number,revision) {
        if (!enabled) return;
        const next=kind+'/'+number+'/'+(kind==='Кадр' ? revision : '');
        if (next===stamp) return;
        const first=stamp===null;
        stamp=next;
        if (!first && !timed && running) step(1,true);
      }
    };
  }

  function mount({board,settings,traceFieldOutline,previewStorage,levelGroups,levelDock,afterReturn,levelRail,activateStep,paletteBounds,grid,gridItems,redraw,options,select,setMix,setActive,onOpenChange,colour,bitAt,originalInk,outsideParity}) {
    const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
    const desk=grid ? window.RhombRanks : null;
    const root=el('section',{id:'romb-parity-strip'});
    root.setAttribute('aria-label','Чётные и нечётные уровни по разрядам');
    root.setAttribute('role','region');
    root.tabIndex=-1;
    root.innerHTML=`
      <header><button type="button" class="gz-hx" data-overview aria-pressed="false" title="Вместить все разряды на поле">Все ромбы</button>
        <button type="button" class="gz-hx" data-window title="Перенести ленту в отдельное окно">В отдельное окно</button>
        <button type="button" class="gz-hx" data-return hidden>К полю</button>
        <span class="parity-play" hidden>
          <button type="button" class="gz-hx" data-target="romb-step-back" aria-label="Шаг назад">◀</button>
          <button type="button" class="gz-hx" data-target="romb-play" aria-label="Пуск или пауза">▶</button>
          <button type="button" class="gz-hx" data-target="romb-step" aria-label="Шаг вперёд">▶</button>
        </span>
        <output>Ожидание кадра</output>
        <span class="parity-filter"><output data-selected hidden></output>
          <button type="button" data-all title="Снять фильтр разряда на исходном поле">Все части</button></span>
        <button type="button" data-up title="Свернуть ленту и вернуться к полю">К полю</button>
        <button type="button" data-close title="Закрыть ленту, сохранив выбранную часть на поле">Закрыть</button></header>
      <div class="parity-rows">
        <table aria-label="Разряды по уровням">
          <thead><tr><th scope="col">Нечётные</th><th scope="col">Чётные</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    const css=el('style',{textContent:`
      #romb-parity-strip{margin:0;box-sizing:border-box;--row:var(--menu-height,15px);
        background:#0b1721;color:#d4e5ea;
        font:11px/15px "Zerk Teletype",monospace;display:flex;flex-direction:column;overflow:hidden;outline:none}
      #romb-parity-strip[hidden],#romb-parity-strip [hidden]{display:none!important}
      #romb-parity-strip header{flex:none;margin:0;background:#102431;display:flex;align-items:center;
        justify-content:center;gap:2px 5px;flex-wrap:wrap;padding:2px;border-bottom:1px solid #386374}
      #romb-parity-strip .parity-filter{display:flex;align-items:center;gap:4px}
      #romb-parity-strip header output{color:var(--edge,#a4d1df)}
      #romb-parity-strip .parity-rows{flex:1;min-height:0;container-type:size;padding:2px;overflow:auto;overflow-anchor:none;
        font:inherit;
        scrollbar-width:thin;scrollbar-color:#54788c #0c1721;overscroll-behavior:contain}
      #romb-parity-strip table{table-layout:fixed;width:100%;border-spacing:0;border-collapse:separate;
        font:inherit;text-align:center;color:inherit}
      #romb-parity-strip :is(table,tbody){display:block;width:100%}
      #romb-parity-strip tbody tr{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px}
      #romb-parity-strip thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
      #romb-parity-strip tbody :is(td,th){padding:0;vertical-align:middle;border-bottom:3px solid #0b1721}
      #romb-parity-strip tbody th{grid-column:1/-1;background:#0d202c;color:#aac9d8;font:inherit}
      #romb-parity-strip .parity-side{background:#112633;vertical-align:top}
      #romb-parity-strip [data-bit="0"],#romb-parity-strip .parity-zero{--edge:#76cfef}
      #romb-parity-strip [data-bit="1"]{--edge:#ffcf7d}
      #romb-parity-strip .parity-rows button,#romb-colour-presets button{cursor:pointer;position:relative;
        color:var(--edge,#9ce8ed);border:0;background:linear-gradient(#354c62,#121e2b 50%,#354c62);
        font:12px/1.25 "Zerk Teletype",monospace;min-height:28px;padding:4px 14px;
        clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,10px 100%,0 50%)}
      #romb-parity-strip .parity-rows button:is(:hover,:focus-visible),#romb-colour-presets button:is(:hover,:focus-visible){box-shadow:inset 0 0 0 1px currentColor}
      #romb-parity-strip .parity-rows button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}
      #romb-parity-strip .parity-rows button{min-height:var(--row);padding:0 7px;min-width:0;
        font:400 11px/15px "Zerk Teletype",monospace;background:#1d3646;
        clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 50%,calc(100% - 5px) 100%,5px 100%,0 50%)}
      #romb-parity-strip .parity-side button{display:block;width:100%;margin-bottom:1px;padding-inline:5px;font:inherit}
      @container (max-width:420px){#romb-parity-strip .parity-name{display:none}}
      #romb-parity-strip .parity-side:has(button[aria-pressed=true]){box-shadow:inset 0 0 0 1px var(--edge)}
      /* Each pair may occupy the entire scroll area below the live controls.
         The narrower of the available width and height limits both halves. */
      #romb-parity-strip .parity-side canvas{display:block;
        width:min(100%,calc(max(1px,100cqh - var(--row) - 4px) * var(--ratio)));
        height:auto;margin:0 auto;image-rendering:pixelated;cursor:pointer;
        background:#344b59;outline:1px solid #213745;outline-offset:-1px}
      #romb-parity-strip .parity-side button[aria-pressed=true]+canvas{outline:2px solid var(--edge);outline-offset:-2px}
      #romb-parity-strip .parity-side canvas+canvas{margin-top:4px}
      #romb-colour-presets{box-sizing:border-box;width:min(408px,96vw);max-height:80dvh;overflow:auto;border:1px solid #548096;
        padding:12px;background:#0c1721;color:#d4e5ea;font:13px/1.5 "Zerk Teletype",monospace}
      #romb-colour-presets::backdrop{background:#07141ba8}
      #romb-colour-presets header,#romb-colour-presets .level-saved span{display:flex;gap:4px;align-items:center;margin-bottom:5px}
      #romb-colour-presets strong,#romb-colour-presets .level-saved button:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
      #romb-colour-presets .level-saved button:last-child{color:#ffac92}
      #romb-colour-presets .level-saved:empty::before{content:'Сохраните первую палитру в этом браузере.'}
      @media (pointer:coarse){#romb-parity-strip{--row:27px}#romb-colour-presets button{min-height:34px}}
    `});
    document.head.append(css);
    const rows=root.querySelector('.parity-rows'), body=rows.querySelector('tbody'), caption=root.querySelector('output');
    const selected=root.querySelector('[data-selected]');
    const all=root.querySelector('[data-all]');
    const groups=Array.from(settings.querySelectorAll('.level-branch'));
    const up=root.querySelector('[data-up]'), closeButton=root.querySelector('[data-close]');
    if (grid) {
      all.remove();
      up.remove();
      closeButton.remove();
      settings.hidden=true;
    } else {
      groups[0].append(all,up,closeButton);
      groups[1].append(settings.querySelector('.parity-zero'));
    }
    const panel=el('div',{className:'parity-panel'});
    panel.append(root.querySelector('header'),settings);
    rows.before(panel);
    // Keep the live controls, including the field's handlers and selected values.
    for (const group of groups) {
      const title=group.querySelector('.level-branch-title');
      title.classList.add('romb-group-title');
      group.classList.add('romb-control-group');
      group.dataset.rombGroup='bit-'+group.dataset.bit;
      group.setAttribute('role','group');
      group.setAttribute('aria-label',title.textContent);
      for (const button of group.querySelectorAll('button')) button.classList.add('gz-hx');
    }
    if (!grid) window.MayatnikRhombGroups.mount(groups,'romb-parity-groups');
    root.hidden=true;
    board.append(root);
    let popup=null, observer, resize;
    const move=root.querySelector('[data-window]');
    const stackButton=el('button',{className:'gz-hx',type:'button',textContent:'В столбец',
      title:'Под оригиналом от 1 до 4 столбцов в его масштабе с прокруткой вниз. Повторно — компактная лента'});
    stackButton.setAttribute('aria-pressed','false');
    stackButton.setAttribute('aria-controls',root.id);
    if (levelDock) {
      stackButton.dataset.mark='▥';
      stackButton.setAttribute('aria-label','В столбец');
      move.dataset.mark='↗';
      levelDock.append(stackButton,move);
    }
    const blocked=el('span',{className:'parity-blocked',role:'status',hidden:true,textContent:'Разрешите всплывающие окна для этого сайта.'});
    move.after(blocked);
    let controlsOnly=false;
    const isOpen=()=>!root.hidden && !controlsOnly;
    const overview=root.querySelector('[data-overview]'), back=root.querySelector('[data-return]');
    const transport=root.querySelector('.parity-play');
    for (const button of transport.querySelectorAll('button')) {
      const target=document.getElementById(button.dataset.target);
      button.onclick=()=>target?.click();
      if (target && target.id==='romb-play') {
        const syncPlay=()=>{
          const active=target.getAttribute('aria-pressed')==='true';
          button.textContent=active ? 'Пауза' : 'Пуск';
          button.setAttribute('aria-pressed',String(active));
        };
        new MutationObserver(syncPlay).observe(target,{attributeFilter:['aria-pressed']});
        syncPlay();
      }
    }
    const sourceRow=el('tr'), original=el('td',{className:'parity-side parity-original'});
    original.setAttribute('aria-label','Исходное поле');
    sourceRow.append(original);
    body.append(sourceRow);
    let expanded=false, fieldScale=1, autoFit=true, focusBox=null;
    let displayW=0, displayH=0, panX=0, panLimit=0, scrollHeightKey=0;
    function setScale(scale,fit,width=0,height=0) {
      if (!(scale>0) || !Number.isFinite(scale)) return;
      if (fieldScale===scale && autoFit===fit && displayW===width && displayH===height) return;
      if (width!==displayW) panX=0;
      if (height!==displayH) scrollHeightKey=0;
      displayW=width;
      displayH=height;
      fieldScale=scale;
      autoFit=fit;
      if (isOpen() && (onField() || options().parityOnly)) arrange();
    }
    const currentPart=el('output',{className:'parity-current'});
    currentPart.setAttribute('aria-live','polite');
    const onField=()=>!!grid && !popup && !expanded && isOpen();
    let columnMode=false, stack=null, mixOnly=false;
    const stacked=()=>columnMode && onField() && !mixOnly;
    function syncMixLayout(mixing) {
      const only=onField() && (desk ? desk.solo || (columnMode && mixing) : mixing);
      if (mixOnly===only) return;
      mixOnly=only;
      root.toggleAttribute('data-mix-only',only);
      root.toggleAttribute('data-column',stacked());
      stackButton.disabled=only;
      stackButton.setAttribute('aria-pressed',String(stacked()));
      stack=null;
      inlineKey='';
      panX=scrollHeightKey=0;
      rows.scrollTop=0;
      if (only) {
        currentPart.remove();
        nearby.clear();
      }
    }
    // Two independent masks select the union on the main field. A deliberate
    // queue step temporarily restores the individual previews.
    const rankRows=[];
    let mixButton, rankState, lockedGrid=null;
    const marked=(masks,side,n)=>!!bitAt(masks[side],n);
    function changeRanks(side,lo,hi,add) {
      queue?.stop();
      const {masks,enabled}=options().rankMix;
      const next=masks.slice();
      for (let n=lo;n<=hi;n++) {
        const bit=1<<(n-1);
        next[side]=(add ? next[side]|bit : next[side]&~bit)>>>0;
      }
      setMix(next,enabled || !!desk);
    }
    function refreshRanks() {
      if (!mixButton) return;
      const o=rankState=options();
      if (mixButton.getAttribute('aria-pressed')!==String(o.mixing)) {
        mixButton.setAttribute('aria-pressed',String(o.mixing));
        mixButton.title=desk ? 'Выбирать несколько разрядов для общего поля' : o.mixing ? 'Вернуть миниатюры и одиночный разряд' :
          'Скрыть миниатюры и показать только отмеченные разряды';
      }
      for (const row of rankRows) row.refresh();
    }
    if (levelRail) {
      rankState=options();
      const scales=el('div',{className:'rank-scales'});
      levelRail.append(scales);
      mixButton=el('button',{type:'button',className:'rank-mix gz-hx',textContent:'Микс'});
      mixButton.setAttribute('aria-label','Микс разрядов на основном поле');
      mixButton.onclick=()=>{
        const enable=!options().mixing;
        queue?.stop();
        const masks=options().rankMix.masks.slice(), part=options().parityOnly;
        if (desk && enable && part && !masks.some(Boolean)) masks[part.side]=(1<<(part.depth-1))>>>0;
        setMix(masks,enable);
      };
      for (const side of [1,0]) {
        const label=side ? 'Нечётные' : 'Чётные';
        const row=numberRow(scales,{
          label,name:label+' · разряд',min:1,max:()=>cards.length,
          active:()=>{
            const part=rankState.parityOnly;
            return part?.side===side ? part.depth : null;
          },
          state:n=>marked(rankState.rankMix.masks,side,n),
          apply:(lo,hi,add)=>changeRanks(side,lo,hi,add)
        });
        rankRows.push(row);
        if (side) {
          const tools=el('div',{className:'rank-actions'});
          const lock=el('button',{type:'button',className:'rank-mix gz-hx',textContent:'Фикс'});
          lock.setAttribute('aria-label','Закрепить размеры и места миниатюр при воспроизведении');
          lock.setAttribute('aria-pressed',String(!!desk?.dedicated));
          lock.onclick=()=>{
            if (!snapshot) return;
            lockedGrid=lockedGrid ? null : {depth:cards.length,ratio:aspect()};
            lock.setAttribute('aria-pressed',String(!!lockedGrid));
            root.toggleAttribute('data-grid-fixed',!!lockedGrid);
            inlineKey='';
            if (!lockedGrid) sync(snapshot,unlockedDepth);
            else arrange();
            redraw?.();
          };
          const openRanks=el('button',{type:'button',className:'rank-mix gz-hx',textContent:'Разряды ↗'});
          openRanks.setAttribute('aria-label','Открыть это поле в плеере разрядов и XOR');
          openRanks.onclick=()=>board.dispatchEvent(new CustomEvent('romb-open-ranks'));
          tools.append(lock,mixButton);
          if (desk) desk.mount({tools,levelRail,options,setMix,lock,openRanks,
            resetGeometry(){lockedGrid=null;inlineKey='';},
            refresh(){
            inlineKey='';
            if (snapshot) sync(snapshot,unlockedDepth);
            redraw?.();
          }});
          else lock.remove();
          scales.append(tools);
        }
      }
    }
    const queue=levelRail && createQueue(levelRail,previewStorage,activateStep);
    stackButton.onclick=()=>{
      columnMode=!columnMode;
      stackButton.setAttribute('aria-pressed',String(columnMode));
      rows.scrollTop=rows.scrollLeft=0;
      generation++;
      if (root.hidden) open();
      else syncLayout();
    };
    const gallery=()=>!controlsOnly && (!popup || expanded);
    // Floating columns stay in the same layout slots. Only their painted
    // positions change, so dragging does not move or resize the rhombs.
    const header=panel.querySelector('header'), filter=selected.parentElement;
    const columns=groups.map(group=>{
      const column=el('div',{className:'parity-column'});
      group.before(column);
      column.append(el('header'),group);
      return column;
    });
    function splitHeader(split) {
      header.hidden=split;
      for (const column of columns) column.firstChild.hidden=!split || controlsOnly;
      if (split && (controlsOnly || grid)) {
        header.append(caption,filter);
        if (grid) {
          overview.remove();
          levelDock.prepend(stackButton,move);
          afterReturn.after(blocked);
        } else {
          afterReturn.after(overview,move);
          columns[1].firstChild.after(blocked);
        }
      } else if (split) {
        columns[0].firstChild.append(overview,caption);
        columns[1].firstChild.append(move,blocked,filter);
      } else {
        header.prepend(overview,move,blocked);
        header.append(caption,filter);
      }
    }
    // The two palette columns and the two bit columns share a centre line.
    // Follow the tab until the user chooses a position for the controls.
    function besideLevels() {
      const box=paletteBounds(), edge=levelGroups.dataset.edge;
      const w=panel.offsetWidth, h=panel.offsetHeight;
      const x=box.left+(box.width-w)/2, y=box.top+(box.height-h)/2;
      const sides={
        top:{x,y:box.bottom+2},bottom:{x,y:box.top-h-2},
        left:{x:box.right+2,y},right:{x:box.left-w-2,y}
      };
      const order=[edge,'top','left','right','bottom'];
      return order.map(key=>sides[key]).find(p=>p && p.x>=-2 && p.y>=0 &&
        p.x+w<=root.clientWidth+2 && p.y+h<=root.clientHeight) || sides[edge] || sides.top;
    }
    const placePanel=grid ? ()=>{} : bindPair({
      panel,columns,container:root,handle:'header,.zgh-head',
      key:()=> 'romb-parity-panel-position'+(controlsOnly ? '-controls' : ''),
      frame:()=>popup || expanded || root.hidden ? null : {
        x:0,y:0,width:root.clientWidth-4,height:root.clientHeight,
        initial:controlsOnly ? besideLevels() : {x:0,y:0}
      }
    });
    function resetRail(){
      root.removeAttribute("data-rail-below");
      levelRail.style.removeProperty('--rail-gutter');
      levelRail.style.removeProperty('margin-top');
      levelRail.style.removeProperty('margin-right');
    }
    function syncLayout(){
      setActive(isOpen());
      root.toggleAttribute('data-controls-only',controlsOnly);
      root.toggleAttribute('data-external',!!popup);
      rows.hidden=controlsOnly;
      panel.hidden=onField();
      if (!onField()) currentPart.remove();
      root.toggleAttribute('data-on-field',onField());
      syncMixLayout(options().mixing);
      if (levelRail) {
        if (!onField()) resetRail();
        if (onField() || popup) {
          rows.before(levelRail);
        }
        else afterReturn.before(levelRail);
      }
      root.toggleAttribute('data-column',stacked());
      if (!onField() || stacked()) {
        scrollBar.hidden=true;
        scrollHeightKey=0;
        panX=0;
      }
      if (!stacked()) stack=null;
      if (!onField()) {
        if (fieldArea) redraw?.();
        fieldArea=mainOutline=null;
      }
      splitHeader(!popup && !expanded);
      root.toggleAttribute('data-gallery',gallery());
      sourceRow.hidden=!gallery();
      queue?.enable(onField());
      if (!gallery()) {
        focusBox?.removeAttribute('data-focus-size');
        focusBox=null;
        root.removeAttribute('data-comparing');
        body.style.removeProperty('width');
        body.style.removeProperty('height');
      }
      overview.textContent=expanded ? 'Настройки' : popup ? 'Все ромбы' : 'Во всё поле';
      if (controlsOnly) {
        overview.title='Показать все разряды без панели настроек';
        placePanel();
        return;
      }
      overview.title=expanded ? 'Вернуть настройки ленты' : 'Вместить все разряды на поле без панели настроек';
      placePanel();
      arrange();
    }
    function setOverview(value){
      expanded=value;
      generation++;
      if (popup && !expanded) {
        nearby.clear();
        // Table rows regain their boxes when leaving the overview.
        for (const card of cards) {
          observer.unobserve(card.node);
          observer.observe(card.node);
        }
      }
      root.toggleAttribute('data-overview',value);
      overview.setAttribute('aria-pressed',String(value));
      back.hidden=transport.hidden=!value;
      settings.hidden=!!grid || value;
      rows.scrollTop=0;
      syncLayout();
    }
    overview.onclick=()=>{
      if (controlsOnly || root.hidden) open();
      setOverview(!expanded);
    };
    back.onclick=()=>{close();showField();};
    // The selected side follows the field zoom. Place the original next
    // to it, then lay out the remaining pairs in mirrored columns.
    function compareParts(only,w,h,ratio,pairs) {
      const chosen=cards[only.depth-1].sides[only.side].box;
      const width=Math.max(...bounds.map(b=>b.width)), height=bounds.reduce((sum,b)=>sum+b.height,0);
      const zoom=autoFit ? Math.min(fieldScale,w*.62/width,Math.max(1,h-2)/height) : fieldScale;
      const fullW=Math.max(1,width*zoom),fullH=Math.max(1,height*zoom);
      const mainW=Math.min(w*.72,fullW+2),mainH=Math.min(h,fullH+2);
      const sideW=(w-mainW)/2;
      let tile=0, perColumn=1;
      for (let cols=1;cols<=pairs.length;cols++) {
        const n=Math.ceil(pairs.length/cols);
        const size=Math.min(sideW/cols,h/(ratio*n),fullW*.8+2);
        if (size>tile) {tile=size;perColumn=n;}
      }
      const tileH=tile*ratio;
      body.style.width=w+'px';
      body.style.height=h+'px';
      placeTile(chosen,sideW,(h-mainH)/2,mainW,mainH);
      const ordered=[...pairs].sort((a,b)=>Number(b.includes(chosen))-Number(a.includes(chosen)));
      ordered.forEach((sides,i)=>{
        const col=Math.floor(i/perColumn), n=Math.min(perColumn,pairs.length-col*perColumn);
        // Fill each column from its middle out, keeping opposite sides aligned.
        const k=i%perColumn, row=Math.floor((n-1)/2)+(k%2 ? (k+1)/2 : -k/2);
        const y=(h-n*tileH)/2+row*tileH;
        sides.forEach((box,side)=>{
          if (!box) return;
          const x=side ? sideW-(col+1)*tile : w-sideW+col*tile;
          placeTile(box===chosen ? original : box,x,y,tile,tileH);
        });
      });
      const sourceRows=bounds.map(b=>Math.max(1,b.height*zoom)+'px').join(' ');
      const key=[fullW,fullH,mainW,mainH,sourceRows].join('/');
      if (focusBox!==chosen || chosen.dataset.focusSize!==key) {
        focusBox?.removeAttribute('data-focus-size');
        focusBox=chosen;
        chosen.dataset.focusSize=key;
        chosen.style.setProperty('--source-rows',sourceRows);
        chosen.style.setProperty('--source-width',fullW+'px');
        chosen.style.setProperty('--source-height',fullH+'px');
        chosen.scrollLeft=(chosen.scrollWidth-chosen.clientWidth)/2;
        chosen.scrollTop=(chosen.scrollHeight-chosen.clientHeight)/2;
      }
    }
    // Reuse the real field for the current part. Thumbnails only occupy
    // the side columns and lower rows, in odd/even pairs of equal size.
    let fieldArea=null, previewLimit=2048;
    let mainOutline=null, inlineKey='';
    function setMainOutline(outline) {
      if (!onField() || mainOutline===outline) return;
      const resetTrack=mainOutline?.track!==outline?.track;
      mainOutline=outline;
      if (resetTrack && snapshot) sync(snapshot,cards.length,true);
    }
    const tileSizes=new WeakMap();
    function placeTile(box,x,y,w,h) {
      tileSizes.set(box,{w,h});
      box.style.setProperty('--tile-x',x+'px');
      box.style.setProperty('--tile-y',y+'px');
      box.style.setProperty('--tile-w',w+'px');
      box.style.setProperty('--tile-h',h+'px');
    }
    function updateArea(area) {
      // Keep the players at fixed positions even while scrolling the column.
      area.upperPlayerEnd=root.getBoundingClientRect().top;
      if (!fieldArea || Object.keys(area).some(key=>area[key]!==fieldArea[key])) {
        fieldArea=area;
        redraw?.();
      }
    }
    // Only rasterise pairs near the scroll window. Offscreen slots keep their
    // full height, so playing a frame never resets the reader's position.
    function visibleStack() {
      if (!stack || !stacked()) return;
      const {items,pitch,columns}=stack;
      const start=Math.max(0,Math.floor(rows.scrollTop/pitch)-1);
      const end=Math.ceil((rows.scrollTop+rows.clientHeight)/pitch)+1;
      // The first row contains the main drawing alone.
      const rowStart=row=>row===0 ? 0 : 1+(row-1)*columns;
      const visible=new Set(items.slice(rowStart(start),rowStart(end)).map(item=>item.card));
      for (const card of nearby) if (!visible.has(card)) {
        nearby.delete(card);
        card.generation=-1;
        for (const side of card.sides) for (const canvas of side.canvases)
          if (canvas.width>1 || canvas.height>1) canvas.width=canvas.height=1;
      }
      for (const card of visible) nearby.add(card);
      schedule();
    }
    // The transparent centre passes input through to the canvas. Keep the
    // scrollbar interactive without adding an input layer over the drawing.
    const scrollBar=el('div',{className:'parity-scroll',hidden:true,title:'Прокрутить поле и миниатюры'});
    const scrollSpace=scrollBar.appendChild(el('div'));
    root.append(scrollBar);
    scrollBar.addEventListener('scroll',()=>{
      if (!scrollBar.hidden) rows.scrollTop=scrollBar.scrollTop;
    },{passive:true});
    rows.addEventListener('scroll',()=>{
      if (stacked()) visibleStack();
      else if (onField()) arrange();
    },{passive:true});
    rows.addEventListener('wheel',e=>{
      if (!onField() || stacked() || e.ctrlKey || scrollBar.hidden) return;
      e.preventDefault();
      e.stopPropagation();
      rows.scrollTop+=e.deltaY*(e.deltaMode===1 ? 16 : e.deltaMode===2 ? rows.clientHeight : 1);
    },{passive:false});
    function pan(dx,dy) {
      if (!onField() || stacked()) return;
      panX=Math.max(-panLimit,Math.min(panLimit,panX+dx));
      rows.scrollTop-=dy;
      arrange();
    }
    function stackColumns(chosen,frame,left,right,w,h,ratio) {
      // The column keeps the original as its first row.
      const items=[];
      for (const card of cards) for (const side of [1,0]) {
        const {box}=card.sides[side];
        if (box.hidden) continue;
        items.push({box,card});
      }
      if (!items.length) return;
      const first=items.find(item=>item.box===chosen)?.card ?? items[0].card;
      items.unshift({box:original,card:first});
      // Every canvas uses the full source extent, including transparent
      // corners. Narrow ranks therefore retain the original cell size.
      const requested=autoFit ? Infinity : Math.max(...bounds.map(b=>b.turns%2 ? b.height : b.width))*fieldScale;
      const width=Math.max(1,Math.floor(Math.min(right-left,h/ratio,requested)));
      const height=Math.max(1,Math.round(width*ratio)), pitch=height+clearance;
      const x=Math.max(0,Math.round((left+right-width)/2));
      const limit=Math.min(2048,Math.max(128,Math.ceil(Math.max(width,height)*(devicePixelRatio||1))));
      if (limit!==previewLimit || stack?.items[0].card!==first) generation++;
      previewLimit=limit;
      const columns=Math.max(1,Math.min(4,Math.floor((right-left+clearance)/(width+clearance))));
      const lines=1+Math.ceil((items.length-1)/columns);
      const visibleLines=Math.min(lines,Math.max(1,Math.floor((h+clearance)/pitch)));
      const resized=stack?.pitch!==pitch || stack?.columns!==columns;
      const oldRow=stack ? Math.round(rows.scrollTop/stack.pitch) : 0;
      const anchor=stack?.chosen!==chosen ? 0 : resized ?
        (oldRow ? 1+Math.floor((oldRow-1)*stack.columns/columns) : 0) : null;
      stack={items,pitch,columns,chosen};
      // Reserve whole rows between the two players. The scroll viewport
      // must not be used as the available height on the next resize.
      rows.style.setProperty('--stack-height',(visibleLines*pitch-clearance+4)+'px');
      body.style.width=w+'px';
      body.style.height=(pitch*lines-clearance)+'px';
      items.forEach(({box},i)=>{
        if (bounds.length!==1) box.removeAttribute('data-outlined');
        const row=i ? 1+Math.floor((i-1)/columns) : 0;
        const col=i ? (i-1)%columns : 0;
        const count=i ? Math.min(columns,items.length-i+col) : 1;
        const dx=(col-(count-1)/2)*(width+clearance);
        placeTile(box,Math.round(x+dx),row*pitch,width,height);
      });
      if (anchor!==null) rows.scrollTop=Math.min(anchor,lines-visibleLines)*pitch;
      visibleStack();
      const viewport=rows.getBoundingClientRect();
      updateArea({column:true,left:frame.left+rows.clientLeft+2+left,right:frame.left+rows.clientLeft+2+right,
        top:viewport.top+2,bottom:viewport.bottom-2,playerTop:root.getBoundingClientRect().bottom});
    }
    // Compare full rows on both sides with layouts that also use the space
    // below the drawing. Count the B/W reference as one extra slot.
    function fitThumbnails(count,width,height,fieldW,fieldH,ratio) {
      const side=(width-fieldW)/2;
      let best={pitch:0};
      // Keep tall strips in one row while each tile has at least 48px plus its gap.
      const singlePitch=Math.min(side/(count+1),height/ratio);
      if (ratio>=2 && singlePitch>=48+clearance)
        return {cols:count+1,rows:1,pitch:singlePitch,sideCount:count,lower:0};
      for (let cols=1;cols<=count+1;cols++) {
        const rows=Math.ceil((count+1)/cols);
        const pitch=Math.min(side/cols,height/(rows*ratio));
        if (pitch>best.pitch) best={cols,rows,pitch,sideCount:count,lower:0};
      }
      if (height>fieldH) for (let cols=0;cols<=count;cols++) {
        const across=cols ? side/cols : Infinity;
        if (across<=best.pitch) continue;
        for (let rows=cols ? 1 : 0;rows<=(cols ? Math.ceil(count/cols) : 0);rows++) {
          const sideCount=Math.min(count,cols*rows), rest=count-sideCount;
          for (let lower=1;lower<=Math.max(1,rest);lower++) {
            const perRow=Math.ceil(rest/lower);
            const pitch=Math.min(across,width/(2*perRow+1),
              (height-fieldH)/(lower*ratio),height/((rows+lower)*ratio));
            if (pitch>=best.pitch) best={cols,rows,pitch,sideCount,lower,perRow};
          }
        }
      }
      if (best.pitch*Math.min(1,ratio)>clearance+1) return best;
      // No room beside or under a full-width 1:1 field. Keep the zoom and
      // scroll to whole rows below it, preserving a hit target on every tile.
      const perRow=Math.max(1,Math.min(count,Math.floor((width/64-1)/2)));
      return {cols:0,rows:0,sideCount:0,perRow,lower:Math.ceil(count/perRow),
        pitch:Math.min(width/(2*perRow+1),height/ratio)};
    }
    let lastPitch=0;
    function aroundField(only,w,h,ratio,pairs) {
      const chosen=only ? cards[only.depth-1].sides[only.side].box : original;
      // The caption stays on the selected tile in both inline layouts.
      if (only) {
        const label='Разряд '+only.depth+' · '+(only.side?'нечётные':'чётные');
        if (currentPart.parentElement!==chosen) chosen.append(currentPart);
        if (currentPart.textContent!==label) currentPart.textContent=label;
      } else currentPart.remove();
      const frame=rows.getBoundingClientRect();
      // A mix occupies the space otherwise reserved for the palette groups.
      // Short panels can end above the thumbnails but still cover the number rail.
      const railTop=root.getBoundingClientRect().top;
      let gutter=0,railGutter=0,belowPanels=0;
      for (const group of mixOnly ? [] : gridItems) {
        if (group.hidden || group.parentElement!==grid) continue;
        const r=group.getBoundingClientRect();
        if (!r.width || r.bottom<=railTop || r.top>=frame.bottom) continue;
        const a=r.left-frame.left-rows.clientLeft-2, b=r.right-frame.left-rows.clientLeft-2;
        const inset=Math.min(b+3,w-a+3);
        railGutter=Math.max(railGutter,inset);
        belowPanels=Math.max(belowPanels,Math.ceil(r.bottom-railTop)+2);
        if (r.bottom>frame.top && inset<=w*.32+3) gutter=Math.max(gutter,inset);
      }
      // Unequal control columns must not pull the main drawing off axis.
      if (levelRail) {
        // Keep room for two 127px buttons. On phones start below both panels.
        const wrap=railGutter>0 && w-2*railGutter<254;
        root.toggleAttribute("data-rail-below",wrap);
        const lens=wrap && document.getElementById('romb-lens')?.getBoundingClientRect();
        const zoomSpace=lens?.width ? Math.max(0,frame.right-lens.left+2) : 0;
        levelRail.style.marginRight=zoomSpace ? zoomSpace+'px' : '';
        levelRail.style.setProperty('--rail-gutter',(wrap ? 0 : railGutter)+'px');
        levelRail.style.marginTop=(wrap ? belowPanels : 0)+'px';
      }
      const left=gutter, right=w-gutter;
      if (stacked()) return stackColumns(chosen,frame,left,right,w,h,ratio);
      // The camera's fit box stays independent of the number of thumbnails.
      const width=Math.max(1,right-left), cx=w/2;
      const fitWidth=mixOnly ? Math.max(1,width-2) : Math.min(width*.48,h*.74/ratio);
      const fitHeight=mixOnly ? Math.max(1,h-2) : fitWidth*ratio;
      const fixed=!!lockedGrid && !mixOnly;
      const fieldW=displayW && !(fixed && autoFit) ? displayW+2 : fitWidth;
      const fieldH=displayH && !(fixed && autoFit) ? displayH+2 : fitHeight;
      // Reserve stable thumbnail slots. The main raster may extend under
      // them, and every edge can still be panned back into the clear opening.
      panLimit=Math.max(0,(fieldW-(mixOnly ? width : fitWidth))/2);
      panX=Math.max(-panLimit,Math.min(panLimit,panX));
      const {cols,rows:sideRows,pitch,sideCount,lower,perRow}=mixOnly
        ? {rows:0,pitch:0,lower:0}
        : fitThumbnails(pairs.length,width,h,fitWidth,fitHeight,ratio);
      const rowH=pitch*ratio;
      const below=Math.max(fitHeight,h-lower*rowH);
      const top=Math.max(0,(below-fieldH)/2);
      const limit=Math.min(2048,Math.max(128,Math.ceil(2*Math.max(pitch,rowH)*(devicePixelRatio||1))));
      if (previewLimit!==limit || lastPitch!==pitch) generation++;
      previewLimit=limit;
      lastPitch=pitch;
      body.style.width=w+'px';
      const scrollHeight=Math.ceil(Math.max(h,Math.max(fieldH,below)+lower*rowH));
      body.style.height=scrollHeight+'px';
      if (scrollHeightKey!==scrollHeight) {
        scrollHeightKey=scrollHeight;
        rows.scrollTop=Math.max(0,(fieldH-below)/2);
      }
      const offsetY=Math.min(rows.scrollTop,Math.max(0,fieldH-below));
      const sideTop=(Math.min(h,below)-sideRows*rowH)/2+offsetY;
      function tile(box,centre,y) {
        const size=Math.max(1,pitch-clearance/Math.min(1,ratio));
        placeTile(box,centre-size/2,y+(pitch-size)*ratio/2,size,Math.max(1,size*ratio));
      }
      function placeSide(box,i,sign) {
        const offset=fitWidth/2+(i%cols+.5)*pitch;
        tile(box,cx+sign*offset,sideTop+Math.floor(i/cols)*rowH);
      }
      if (!mixOnly) {
        if (lower) tile(original,cx,below+offsetY);
        else placeSide(original,pairs.length,1);
        pairs.forEach((pair,i)=>{
          if (i<sideCount) {
            placeSide(pair[1],i,-1);
            placeSide(pair[0],i,1);
          } else {
            const k=i-sideCount, y=below+offsetY+Math.floor(k/perRow)*rowH;
            const distance=(k%perRow+1)*pitch;
            tile(pair[1],cx-distance,y);
            tile(pair[0],cx+distance,y);
          }
        });
      }
      scrollBar.hidden=rows.scrollHeight<=rows.clientHeight;
      if (!scrollBar.hidden) {
        scrollBar.style.height=rows.clientHeight+'px';
        scrollSpace.style.height=rows.scrollHeight+'px';
        scrollBar.scrollTop=rows.scrollTop;
      }
      const x=frame.left+rows.clientLeft+2+cx, y=frame.top+2+top-rows.scrollTop;
      const visibleTop=Math.max(frame.top+2,y);
      const halfView=Math.min(width/2,fieldW/2+Math.abs(panX));
      updateArea({column:false,mixOnly,fixed,left:x-halfView,right:x+halfView,top:visibleTop,
        bottom:Math.max(visibleTop,Math.min(frame.bottom-2,y+fieldH)),playerTop:frame.bottom,
        fitWidth,fitHeight,viewportHeight:Math.max(1,Math.min(h,below)-2),centerX:x+panX,centerY:y+fieldH/2});
    }
    const aspect=()=>bounds.reduce((sum,b)=>sum+(b.turns%2 ? b.width/b.height : b.height/b.width),0);
    function arrange(){
      if (!isOpen() || !cards.length || !bounds.length) return;
      const only=options().parityOnly;
      const compare=!!(only && cards[only.depth-1]);
      if (!gallery()) return;
      if (!stacked() && !mixOnly) for (const card of cards) nearby.add(card);
      schedule();
      const count=cards.length;
      const pairs=cards.map(card=>card.sides.map(side=>side.box));
      const w=rows.clientWidth-4;
      const railHeight=(levelRail?.offsetHeight || 0)+(parseFloat(levelRail?.style.marginTop)||0);
      const h=(stacked() ? root.clientHeight-railHeight : rows.clientHeight)-4;
      if (w<1 || h<1) return;
      const ratio=lockedGrid?.ratio || aspect();
      root.toggleAttribute('data-comparing',compare);
      const mono=onField() && !stacked();
      const selectable=mono && !mixOnly;
      original.tabIndex=selectable || (!grid && compare) ? 0 : -1;
      original.setAttribute('role',selectable || !grid ? 'button' : 'img');
      if (selectable) original.setAttribute('aria-pressed',String(options().monochrome));
      else original.removeAttribute('aria-pressed');
      original.toggleAttribute('data-selected',selectable && options().monochrome);
      original.title=mono ? 'ЧБ · показать все исходные биты на основном поле' :
        grid ? 'Основное поле' : 'Вернуть оригинал на основное поле';
      original.setAttribute('aria-label',original.title);
      if (onField()) {
        focusBox?.removeAttribute('data-focus-size');
        focusBox=null;
        return aroundField(compare ? only : null,w,h,ratio,pairs);
      }
      if (compare) return compareParts(only,w,h,ratio,pairs);
      focusBox?.removeAttribute('data-focus-size');
      focusBox=null;
      let best=0, columns=3, lines=1;
      for (let c=3;c<=2*count+1;c++) {
        const top=Math.floor((c-1)/2), below=Math.floor(c/2);
        const n=1+Math.ceil((count-top)/below);
        const size=Math.min(w/c,h/(ratio*n));
        if (size>best) {best=size;columns=c;lines=n;}
      }
      body.style.setProperty('--tracks',2*columns);
      body.style.setProperty('--lines',lines);
      body.style.width=Math.floor(best*columns)+'px';
      body.style.height=Math.floor(best*ratio*lines)+'px';
      const place=(box,x,y)=>{
        box.style.gridColumn=(columns+2*x)+' / span 2';
        box.style.gridRow=y;
      };
      place(original,0,1);
      const top=Math.floor((columns-1)/2), below=Math.floor(columns/2);
      pairs.forEach((pair,i)=>{
        const k=i-top;
        const row=k<0 ? 1 : 2+Math.floor(k/below);
        const offset=k<0 ? i+1 : k%below+.5;
        if (pair[1]) place(pair[1],-offset,row);
        if (pair[0]) place(pair[0],offset,row);
      });
    }
    function observeRows(view) {
      observer=new view.IntersectionObserver(visibleCards,{root:rows,rootMargin:'100px 0px'});
      resize=new view.ResizeObserver(arrange);
      resize.observe(rows);
      resize.observe(root);
      if (levelRail) resize.observe(levelRail);
      for (const card of cards) observer.observe(card.node);
    }
    // Move the live controls and canvases together. Only viewport observers
    // and the animation clock belong to the window currently hosting them.
    function transfer(child) {
      const scroll=columnMode ? 0 : rows.scrollTop, controlsScroll=settings.scrollTop;
      observer.disconnect();
      resize.disconnect();
      nearby.clear();
      if (raf) (popup || window).cancelAnimationFrame(raf);
      raf=0;
      popup=child;
      stackButton.hidden=!!child;
      if (!child && expanded) setOverview(false);
      (child ? child.document.body : board).append(root);
      move.removeAttribute('data-serp-short');
      move.textContent=child ? 'Вернуть на поле' : 'В отдельное окно';
      const action=child ? 'Вернуть ленту на основное поле' : 'Перенести ленту в отдельное окно';
      if (levelDock) move.setAttribute('aria-description',action);
      if (levelDock && !child) move.removeAttribute('title');
      else move.title=action;
      blocked.hidden=true;
      syncLayout();
      observeRows(child || window);
      rows.scrollTop=scroll;
      settings.scrollTop=controlsScroll;
      if (grid && !root.hidden) {
        if (snapshot) sync(snapshot,cards.length);
        redraw?.();
      }
      if (!root.hidden) root.focus({preventScroll:true});
    }
    function dock() {
      const child=popup;
      if (!child) return;
      transfer(null);
      if (!child.closed) child.close();
    }
    move.onclick=()=>{
      if (popup) return dock();
      if (root.hidden) open();
      const width=Math.min(screen.availWidth,expanded ? root.offsetWidth : 320);
      const height=Math.min(screen.availHeight,Math.max(360,root.offsetHeight));
      const child=window.open('','_blank','popup,resizable=yes,width='+width+',height='+height);
      if (!child) { blocked.hidden=false; return; }
      const doc=child.document;
      window.ZerkColor.install(doc);
      doc.title='Лента разрядов · Ромб-2';
      if (grid) doc.addEventListener('keydown',exitStrip);
      doc.documentElement.lang='ru';
      doc.documentElement.className='romb-draft-two';
      doc.body.id='rhomb-pendulum';
      for (const key of ['rombButtonHeight','rombFace']) {
        const value=document.documentElement.dataset[key];
        if (value) doc.documentElement.dataset[key]=value;
      }
      const sheets=Array.from(document.querySelectorAll('link[rel="stylesheet"]'))
        .filter(sheet=>/\/(grozd|group-header|rhomb-serp-controls)\.css$/.test(new URL(sheet.href).pathname));
      const ready=Promise.all(sheets.map(sheet=>new Promise(done=>{
        const link=doc.createElement('link');
        link.rel='stylesheet';
        link.href=sheet.href;
        link.onload=link.onerror=done;
        doc.head.append(link);
      })));
      doc.head.append(el('style',{textContent:css.textContent+`
        @font-face{font-family:"Zerk Teletype";src:url("../_fonts/ZerkTeletype.ttf") format("truetype")}
        html,body{margin:0;height:100%;overflow:hidden;background:#0b1721;color-scheme:dark}
        html body#rhomb-pendulum #romb-parity-strip{inset:0;width:100%;height:100%}
      `}));
      const savedScroll=columnMode ? 0 : rows.scrollTop, savedSettings=settings.scrollTop;
      const startFromControls=controlsOnly;
      controlsOnly=false;
      transfer(child);
      if (startFromControls) onOpenChange(true);
      ready.then(()=>{
        if (popup!==child || child.closed) return;
        rows.scrollTop=savedScroll;
        settings.scrollTop=savedSettings;
        const formatter=document.querySelector('script[src*="/serp-button-text.js"]');
        if (!formatter) return;
        const script=doc.createElement('script');
        script.src=formatter.src;
        doc.head.append(script);
      });
      child.addEventListener('pagehide',()=>{if (popup===child) transfer(null);},{once:true});
    };
    function showControls(){
      if (isOpen() || levelGroups.hidden) return;
      controlsOnly=!grid;
      root.hidden=false;
      syncLayout();
    }
    function close(plain=false){
      if (root.hidden) return;
      const wasOpen=isOpen();
      // Capture the centre before disabling the queue clears its current step.
      setActive(false,plain===true);
      root.hidden=true;
      queue?.enable(false);
      if (expanded) setOverview(false);
      clear();
      if (levelRail) {
        resetRail();
        afterReturn.before(levelRail);
      }
      blocked.hidden=true;
      dock();
      if (wasOpen) {
        if (!grid) showControls();
        onOpenChange(false);
      }
    }
    function open(){
      if (isOpen()) return desk?.focused ? desk.toggleGallery() : close();
      controlsOnly=false;
      root.hidden=false;
      syncLayout();
      showField();
      root.focus({preventScroll:true});
      onOpenChange(true);
    }
    // Focus often moves to the canvas, the player or the launcher while the strip stays open.
    function exitStrip(event){
      if (event.key!=='Escape' || event.defaultPrevented || event.isComposing || event.repeat ||
          !isOpen() || event.target.ownerDocument?.querySelector('dialog[open]') ||
          board.closest('.romb-zen:not(.romb-zen-controls)')) return;
      if (!root.contains(event.target) &&
          event.target.closest?.('input:not([type=range]),textarea,select,[contenteditable=true],details[open]')) return;
      event.preventDefault();
      event.stopPropagation();
      if (desk?.pinning) desk.cancelPin();
      else if (desk && onField()) desk.leave();
      else close();
    }
    if (grid) document.addEventListener('keydown',exitStrip);
    root.addEventListener('keydown',event=>{
      if (event.key==='Escape') exitStrip(event);
      if (event.key==='Escape' || event.target.closest('input,select,details')) event.stopPropagation();
    });
    root.addEventListener('dblclick',event=>event.stopPropagation());
    window.addEventListener('pagehide',close);
    function showField(){
      const box=board.getBoundingClientRect();
      if (document.fullscreenElement!==board && !board.closest('.romb-zen') &&
          (box.top>=innerHeight/2 || box.bottom<=innerHeight/2)) {
        board.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    function choose(part){
      if (desk?.take(part)) return;
      const old=options().parityOnly;
      // A click in a lower row must bring the chosen picture back into view.
      if (onField() && !stacked() && fieldArea &&
          (fieldArea.centerY<fieldArea.top || fieldArea.centerY>=fieldArea.bottom)) {
        rows.scrollTop=Math.max(0,(scrollHeightKey-rows.clientHeight+4)/2);
      }
      queue?.stop();
      if (grid && part && options().mixing) {
        const {side,depth}=part;
        changeRanks(side,depth,depth,!marked(options().rankMix.masks,side,depth));
      } else {
        select(!grid && gallery() && part && old?.depth===part.depth && old.side===part.side ? null : part);
      }
      showField();
    }
    if (!grid) {
      all.onclick=()=>choose(null);
      original.setAttribute('role','button');
      original.onclick=()=>{ if (gallery() && options().parityOnly) choose(null); };
    } else {
      original.onclick=event=>{
        if (!onField() || stacked() || mixOnly) return;
        event.stopPropagation();
        choose(null);
      };
    }
    original.addEventListener('keydown',event=>{
      if (event.key==='Enter' || event.key===' ') {
        event.preventDefault();
        event.stopPropagation();
        original.click();
      }
    });
    if (!grid) {
      up.onclick=()=>{close();showField();};
      closeButton.onclick=()=>root.hidden ? open() : close();
    }
    if (grid) {
      const updateGrid=()=>{if (onField()) arrange();};
      grid.addEventListener('romb-tab-layout',updateGrid);
      grid.addEventListener('scroll',updateGrid);
    }
    // One shared rectangle for both sides and all depths. Only exterior
    // empty rows and columns are omitted from the preview, never zero bits.
    function extent({W,H,val}){
      let left=W,right=-1,top=H,bottom=-1;
      for (let y=0;y<H;y++) {
        const row=y*W;
        let x=0;
        while (x<W && val[row+x]<0) x++;
        if (x===W) continue;
        left=Math.min(left,x);
        top=Math.min(top,y);
        bottom=y;
        x=W-1;
        while (val[row+x]<0) x--;
        right=Math.max(right,x);
      }
      if (right<0) return {left:0,top:0,width:1,height:1};
      return {left,top,width:right-left+1,height:bottom-top+1};
    }
    let bounds=[];
    let snapshot=null, generation=0, raf=0;
    const cards=[], nearby=new Set();
    observeRows(window);
    function visibleCards(entries,source){
      if (source!==observer || gallery()) return;
      for (const entry of entries) {
        const card=entry.target.card;
        if (!card || cards[card.depth-1]!==card) continue;
        if (entry.isIntersecting && !card.node.hidden) nearby.add(card);
        else {
          nearby.delete(card);
          card.generation=-1;
          for (const canvas of card.node.querySelectorAll('canvas')) canvas.width=canvas.height=1;
        }
      }
      schedule();
    }
    function schedule(){
      if (mixOnly || raf || !nearby.size || !snapshot || !isOpen()) return;
      raf=(popup || window).requestAnimationFrame(()=>{
        raf=0;
        // Paint small sets together, yielding between pairs on large fields.
        const deadline=performance.now()+10;
        for (const card of nearby) if (card.generation!==generation) {
          draw(card);
          card.generation=generation;
          nearby.delete(card);
          nearby.add(card);
          if (performance.now()>=deadline) { schedule(); break; }
        }
      });
    }
    function add(depth) {
      const node=el('tr'), title=el('th',{scope:'row'});
      const step=2**depth;
      title.title='Разряд '+depth+' · Шаг '+step;
      title.textContent=title.title;
      const sides=[0,1].map(side=>{
        const box=el('td',{className:'parity-side'});
        box.dataset.bit=side;
        const button=el('button',{type:'button'});
        const name=side?'Нечётные':'Чётные';
        const count=document.createTextNode('');
        const total=el('span',{className:'parity-total'});
        total.append(count);
        button.append(el('span',{className:'parity-name',textContent:name+' · '}),total);
        button.dataset.label=name+' · разряд '+depth;
        button.title=button.dataset.label+(queue ? ' · выбрать для поля или микса, перетащить в очередь' : '');
        queue?.bindDrag(button,{depth,side});
        button.onclick=()=>choose({depth,side});
        box.append(button);
        return {box,button,count,canvases:[]};
      });
      // Keep array indices equal to the bit while matching the controls above.
      node.append(title,sides[1].box,sides[0].box);
      const card={depth,node,sides,generation:-1};
      node.card=card;
      cards.push(card);
      body.append(node);
      observer.observe(node);
    }
    const shapes=new WeakMap(), originalCanvases=[];
    let shapeIndex=0;
    function outlineFor(box) {
      if (shapes.has(box)) return shapes.get(box);
      const svg=tag=>document.createElementNS('http://www.w3.org/2000/svg',tag);
      const layer=svg('svg'), path=svg('path'), clip=svg('clipPath'), edge=svg('use');
      const id='romb-preview-edge-'+(++shapeIndex);
      layer.classList.add('parity-outline');
      layer.setAttribute('aria-hidden','true');
      layer.setAttribute('preserveAspectRatio','none');
      path.id=id;
      path.setAttribute('vector-effect','non-scaling-stroke');
      clip.id=id+'-clip';
      clip.setAttribute('clipPathUnits','objectBoundingBox');
      edge.setAttribute('href','#'+id);
      clip.append(edge);
      layer.append(clip,path);
      box.append(layer);
      box.style.setProperty('--outline-clip','url(#'+clip.id+')');
      const shape={layer,path,edge};
      shapes.set(box,shape);
      return shape;
    }
    // The mask has already been split by bit and filtered by the palette.
    // Alpha, not RGB, distinguishes a black cell from an empty corner.
    function previewOutline({image,words}) {
      const {width:w,height:h}=image;
      let left=w,right=0,top=h,bottom=0;
      const start=new Int32Array(h).fill(w), end=new Int32Array(h);
      const first=new Int32Array(w).fill(h), last=new Int32Array(w);
      for (let y=0,k=0;y<h;y++) {
        for (let x=0;x<w;x++,k++) {
          if (!(words[k]>>>24)) continue;
          if (start[y]===w) start[y]=x;
          end[y]=x+1;
          if (first[x]===h) first[x]=y;
          last[x]=y+1;
        }
        if (!end[y]) continue;
        left=Math.min(left,start[y]);
        right=Math.max(right,end[y]);
        top=Math.min(top,y);
        bottom=y+1;
      }
      if (!bottom) return null;
      // Bridge internal pattern holes without filling the open corners.
      const outline=traceFieldOutline({left,top,right,bottom},(x,y)=>
        x>=start[y] && x<end[y] && y>=first[x] && y<last[x]);
      return {outline,left,top,w,h};
    }
    // All ranks, including an empty one, have the same outer boundary.
    // Before the main camera is ready use the unsplit source, never a rank mask.
    const sourceOutlines=new WeakMap();
    function fieldOutline() {
      const area=bounds[0], outline=mainOutline;
      if (area===outline?.track) return outline;
      if (!sourceOutlines.has(area)) {
        const {left,top,width,height}=area, {W,val}=snapshot.sources[0];
        const right=left+width,bottom=top+height;
        const edge=traceFieldOutline({left,top,right,bottom},(x,y)=>
          x>=left && x<right && y>=top && y<bottom && val[y*W+x]>=0);
        sourceOutlines.set(area,edge);
      }
      return sourceOutlines.get(area);
    }
    // A preview pixel may span several source cells. Measure intersections in
    // integer units of the two grids, before rounding the final colour channels.
    const sumsBySide=[];
    function previewTarget(canvas,box,index,width,height,turns) {
      const rotated=turns%2;
      const W=rotated ? height : width, H=rotated ? width : height;
      const size=onField() && !stacked() && tileSizes.get(box);
      const ctx=canvas.getContext('2d');
      if (!size) {
        // Preserve the column and separate-window raster, including its
        // sampling origin before a quarter turn. No colour buffers here.
        const sample=Math.max(1,Math.ceil(Math.max(W,H)/(onField() ? previewLimit : 2048)));
        const w=Math.ceil(W/sample), h=Math.ceil(H/sample), image=ctx.createImageData(w,h);
        return {ctx,image,words:new Uint32Array(image.data.buffer),W,H,w,h,sample,turns};
      }
      const dpr=devicePixelRatio || 1;
      const span=bounds.length>1 ? size.h*H/W/bounds.reduce((total,b)=>
        total+(b.turns%2 ? b.width/b.height : b.height/b.width),0) : size.h;
      const w=Math.min(W,previewLimit,Math.max(1,Math.round(size.w*dpr)));
      const h=Math.min(H,previewLimit,Math.max(1,Math.round(span*dpr)));
      const image=ctx.createImageData(w,h);
      const target={ctx,image,words:new Uint32Array(image.data.buffer),W,H,w,h};
      if (w<W || h<H) {
        const length=w*h*5;
        let sums=sumsBySide[index];
        if (!sums || sums.length<length) sums=sumsBySide[index]=new Float64Array(length);
        else sums.fill(0,0,length);
        target.sums=sums;
      }
      return target;
    }
    function addPreview(target,x,y,word) {
      const {W,H,w,h,sums}=target;
      if (!sums) {
        const {sample,turns}=target;
        if (sample>1) {
          x=turns===1 || turns===2 ? w-1-Math.floor((W-1-x)/sample) : Math.floor(x/sample);
          y=turns===2 || turns===3 ? h-1-Math.floor((H-1-y)/sample) : Math.floor(y/sample);
        }
        target.words[y*w+x]=word;
        return;
      }
      const x0=x*w, y0=y*h, x1=x0+w, y1=y0+h;
      for (let v=Math.floor(y0/H);v*H<y1;v++) {
        const dy=Math.min(y1,(v+1)*H)-Math.max(y0,v*H);
        for (let u=Math.floor(x0/W);u*W<x1;u++) {
          const weight=dy*(Math.min(x1,(u+1)*W)-Math.max(x0,u*W));
          const a=weight*(word>>>24), p=(v*w+u)*5;
          sums[p]+=(word&255)*a;
          sums[p+1]+=((word>>>8)&255)*a;
          sums[p+2]+=((word>>>16)&255)*a;
          sums[p+3]+=a;
          sums[p+4]+=weight;
        }
      }
    }
    function paintPreview(target,box) {
      const {sums,words}=target;
      if (sums) for (let p=0,i=0;p<words.length;p++,i+=5) {
        const a=sums[i+3];
        if (a) words[p]=Math.round(sums[i]/a) | Math.round(sums[i+1]/a)<<8 |
          Math.round(sums[i+2]/a)<<16 | Math.round(a/sums[i+4])<<24;
      }
      const {image,ctx}=target, canvas=ctx.canvas;
      const inline=onField() && bounds.length===1 && !!traceFieldOutline;
      const common=inline && fieldOutline();
      const shape=inline ? (common ? {outline:common,w:common.cols,h:common.rows} : null) :
        traceFieldOutline && bounds.length===1 ? previewOutline(target) : null;
      box.toggleAttribute('data-outlined',inline && !!shape);
      if (canvas.width!==image.width) canvas.width=image.width;
      if (canvas.height!==image.height) canvas.height=image.height;
      ctx.putImageData(image,0,0);
      if (!inline) {
        if (shape) {
          ctx.save();
          ctx.translate(shape.left,shape.top);
          ctx.strokeStyle='rgb(197 197 197 / 52%)';
          ctx.lineWidth=Math.max(1,image.width/(canvas.clientWidth || image.width));
          ctx.stroke(new Path2D(shape.outline.d));
          ctx.restore();
        }
        return;
      }
      const entry=outlineFor(box);
      if (!shape) return;
      const {cols,rows,d}=shape.outline;
      entry.layer.setAttribute('viewBox','0 0 '+cols+' '+rows);
      entry.edge.setAttribute('transform','scale('+1/cols+' '+1/rows+')');
      if (entry.path.getAttribute('d')!==d) entry.path.setAttribute('d',d);
    }
    function draw({depth,sides}){
      // One pass per visible pair. The full-resolution mask on the field never
      // uses preview pixels. Large previews combine cells only for display.
      const inline=onField(), colours=new Map();
      const counts=[0,0];
      snapshot.sources.forEach(({W,val,ink},block)=>{
        const {left,top,width,height,turns=0}=bounds[block];
        const images=sides.map(({box,canvases},side)=>box.hidden ? null :
          previewTarget(canvases[block],box,side,width,height,turns));
        // Draw the reference during the same scan as the first pair.
        let centre;
        const sourceDepth=stacked() ? stack?.items[0].card.depth : cards[0]?.depth;
        const mainCopy=stacked();
        const level=stacked() ? options().queueLevel : undefined;
        const mono=inline && (!stacked() || options().monochrome);
        if (gallery() && depth===sourceDepth) {
          centre=previewTarget(originalCanvases[block],original,2,width,height,turns);
        }
        if (!centre && !images[0] && !images[1]) return;
        const totals=[0,0];
        for (let y=0;y<height;y++) {
          for (let x=0,k=(top+y)*W+left;x<width;x++,k++) {
            const bit=val[k];
            if (bit<0) continue;
            const n=ink[k], side=bitAt(n,depth), target=images[side];
            if (!target && !centre) continue;
            const key=n*2+bit;
            let word=inline ? originalInk(snapshot.sources[block],k) : colours.get(key);
            if (word===undefined) {word=colour(n,bit);colours.set(key,word);}
            const px=turns===1 ? height-1-y : turns===2 ? width-1-x : turns===3 ? y : x;
            const py=turns===1 ? x : turns===2 ? height-1-y : turns===3 ? width-1-x : y;
            if (target) {
              totals[side]++;
              if (word) addPreview(target,px,py,word);
            }
            if (centre && (!mainCopy || !outsideParity(n))) {
              // Read the binary source even when the palette hides this level.
              const sourceWord=mono ? (bit ? 0xffffffff : 0xff000000) :
                level!==undefined ? originalInk(snapshot.sources[block],k,true) :
                inline ? word : originalInk(snapshot.sources[block],k);
              if (sourceWord) addPreview(centre,px,py,sourceWord);
            }
          }
        }
        if (centre) paintPreview(centre,original);
        images.forEach((target,side)=>{
          if (!target) return;
          counts[side]+=totals[side];
          paintPreview(target,sides[side].box);
          target.ctx.canvas.dataset.cells=String(totals[side]);
        });
      });
      sides.forEach(({box,button,count},side)=>{
        if (box.hidden) return;
        const value=fmt.format(counts[side]);
        if (count.data!==value) {
          count.data=value;
          button.setAttribute('aria-label',button.dataset.label+' · '+value);
        }
      });
    }
    function clear(){
      observer?.disconnect();
      nearby.clear();
      if (raf) (popup || window).cancelAnimationFrame(raf);
      raf=0;
      focusBox=null;
      root.removeAttribute('data-comparing');
      currentPart.remove();
      sumsBySide.length=0;
      originalCanvases.length=0;
      original.removeAttribute('data-outlined');
      shapes.delete(original);
      original.replaceChildren();
      mainOutline=stack=null;
      inlineKey='';
      body.replaceChildren(sourceRow);
      cards.length=0;
      snapshot=null;
      bounds=[];
      caption.textContent='Ожидание кадра';
    }
    const fmt=new Intl.NumberFormat('ru-RU');
    let unlockedDepth=1;
    function sync(current,maxDepth,refreshTrack=false){
      if (!refreshTrack) unlockedDepth=maxDepth;
      if (desk && !lockedGrid && desk.fixed && current?.sources.length) {
        lockedGrid={depth:Math.max(8,maxDepth),ratio:0};
        root.setAttribute('data-grid-fixed','');
      }
      if (lockedGrid) maxDepth=lockedGrid.depth;
      const o=options(), only=o.parityOnly;
      syncMixLayout(o.mixing);
      refreshRanks();
      if (!root.hidden) {
        selected.hidden=!only;
        if (only) {
          selected.dataset.bit=only.side;
          const label='Разряд '+only.depth+' · '+(only.side?'нечётные':'чётные');
          if (selected.textContent!==label) selected.textContent=label;
        }
        if (!grid) all.setAttribute('aria-pressed',String(!only));
      }
      if (o.mode!=='levels' || !isOpen() || !current?.sources.length) {
        if (snapshot) clear();
        return;
      }
      const previous=bounds;
      const track=onField() && current.sources.length===1 && mainOutline?.track;
      const source=current.sources[0];
      if (track && track.left+track.width<=source.W && track.top+track.height<=source.H) bounds=[track];
      else if (current!==snapshot || refreshTrack || previous[0]?.turns!==undefined) bounds=current.sources.map(extent);
      if (lockedGrid && !lockedGrid.ratio) {
        lockedGrid.ratio=track || (bounds[0].width>1 && bounds[0].height>1) ? aspect() : source.H/source.W;
      }
      const layoutChanged=refreshTrack || cards.length!==maxDepth || previous.length!==bounds.length ||
        bounds.some((b,i)=>b.width!==previous[i].width || b.height!==previous[i].height);
      snapshot=current;
      generation++;
      if (!onField()) caption.textContent=current.kind+' '+current.number+' · 1–'+maxDepth;
      // Moving a drawing inside an unchanged extent does not move the
      // control groups. Resizes and group drags already call arrange().
      const key=onField() ? [Number(columnMode),only?.side,only?.depth,o.queueLevel,o.mixing,o.monochrome,...o.rankMix.masks].join('/') : '';
      if (key && key===inlineKey && !layoutChanged && (stacked() ? stack : fieldArea && !fieldArea.column)) {
        schedule();
        return;
      }
      inlineKey=key;
      while (cards.length>maxDepth) {
        const card=cards.pop();
        observer.unobserve(card.node);
        nearby.delete(card);
        card.node.remove();
      }
      while (cards.length<maxDepth) add(cards.length+1);
      if (layoutChanged) {
        refreshRanks();
        while (originalCanvases.length>bounds.length) originalCanvases.pop().remove();
        for (const [i,b] of bounds.entries()) {
          if (!originalCanvases[i]) originalCanvases.push(original.appendChild(el('canvas',{width:1,height:1})));
          originalCanvases[i].style.setProperty('--ratio',String(b.width/b.height));
        }
        // A total below 1fr leaves the rest of the cell unused. Normalise
        // relative to the shortest block to fill every available row.
        const weights=bounds.map(b=>b.turns%2 ? b.width/b.height : b.height/b.width);
        const minWeight=Math.min(...weights);
        body.style.setProperty('--blocks-layout',weights.map(weight=>'minmax(0,'+weight/minWeight+'fr)').join(' '));
      }
      for (const {depth,sides} of cards) {
        sides.forEach(({box,button,canvases},side)=>{
          box.style.setProperty('--blocks',current.sources.length);
          const pressed=String(o.mixing ? marked(o.rankMix.masks,side,depth) : only?.depth===depth && only.side===side);
          box.toggleAttribute('data-selected',pressed==='true');
          if (button.getAttribute('aria-pressed')!==pressed) button.setAttribute('aria-pressed',pressed);
          if (!layoutChanged) return;
          while (canvases.length>current.sources.length) canvases.pop().remove();
          current.sources.forEach(({W,H},block)=>{
            if (!canvases[block]) {
              const canvas=el('canvas',{width:1,height:1});
              canvas.onclick=button.onclick;
              box.append(canvas);
              canvases.push(canvas);
            }
            const canvas=canvases[block];
            const {width,height}=bounds[block];
            canvas.style.aspectRatio=width+' / '+height;
            canvas.style.setProperty('--ratio',String(width/height));
            canvas.setAttribute('aria-label',button.dataset.label+' · '+W+' × '+H+(current.sources.length>1?' · блок '+(block+1):''));
          });
        });
      }
      if (grid || layoutChanged || only || focusBox || gallery()) arrange();
      schedule();
    }
    return {sync,clear,open,close,isOpen,setScale,pan,showControls,setMainOutline,queue,
      viewport:()=>onField() && rows.clientWidth ? fieldArea : null,
      reposition(){if (controlsOnly) placePanel();}
    };
  }
  window.RhombParityStrip={mount,bindPair,numberRow};
})();
