/* One unshifted column per positive level. The palette's level zero is separate. */
(() => {
  'use strict';
  const maximum=65536;
  const key='zerk.romb.level-scale.1';
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  function readSettings() {
    try { return JSON.parse(localStorage.getItem(key)) || {}; } catch { return {}; }
  }

  // A positive row counts trailing ones, a negative row trailing zeros.
  // Both grow away from the line between +1 and -1.
  function branch(n) {
    const odd=n&1, value=n+odd;
    const depth=31-Math.clz32(value & -value);
    return odd ? depth : -depth;
  }

  function mount(host,editor) {
    const saved=readSettings();
    const query=editor ? null : new URLSearchParams(location.search);
    const integer=(v,lo,hi,fallback)=>Number.isInteger(+v) && +v>=lo && +v<=hi ? +v : fallback;
    let n=integer(query?.get('n') ?? saved.n,1,maximum,32);
    let height=integer(query?.get('h') ?? saved.h,18,96,32);
    let rows,depth,width,first,last,focus=1,drag,animation=0;
    let total=0, edited=false;
    const columns=new Map();
    const marked=new Uint8Array(maximum+1);
    const rowOf=new Int8Array(maximum+1);
    const board=document.createElement('section');
    board.className='level-scale-view';
    board.setAttribute('aria-labelledby','ls-title');
    board.innerHTML=`
      <header>
        <div><div class="ls-origin">Бит-маятник</div><h1 id="ls-title">Шкала вложенной чётности</h1></div>
        <a class="gz-hx" href="romb-2.html?v=1048" title="Открыть Бит-маятник" aria-label="Открыть Бит-маятник"><span>↗ Маятник</span></a>
        <button type="button" class="gz-hx" data-close title="Закрыть без применения" aria-label="Закрыть без применения"><span>×</span></button>
      </header>
      <div class="ls-tools">
        <label>Чисел <b>N</b> <input type="number" data-count min="1" max="${maximum}" step="1" inputmode="numeric"></label>
        <button class="gz-hx" data-peak type="button"><span></span></button>
        <label>Высота ряда <input data-height type="number" min="18" max="96" step="1" inputmode="numeric"> px</label>
        <label>К числу <input type="number" data-jump min="1" inputmode="numeric" placeholder="№"></label>
        <button class="gz-hx" data-all type="button" title="Выделить все числа" aria-label="Выделить все числа"><span>✓ Все</span></button>
        <button class="gz-hx" data-none type="button" title="Снять выделение" aria-label="Снять выделение"><span>× Снять</span></button>
      </div>
      <div class="ls-caption"><span>Ряд</span><span>Чисел</span><span data-span></span></div>
      <div class="ls-view" role="region" aria-label="Числа и ряды вложенной чётности">
        <div class="ls-sheet">
          <div class="ls-rows"></div>
          <div class="ls-plane" role="group" aria-label="Числа по порядку"></div>
        </div>
      </div>
      <footer>
        <output data-total aria-live="polite"></output>
        <label data-zero><input type="checkbox">Уровень 0</label>
        <output data-detail aria-live="off"></output>
        <button class="gz-hx" data-apply type="button" title="Показать в Маятнике только выбранные уровни" aria-label="Показать выбранные уровни"><span>✓ Показать</span></button>
      </footer>
      <p>Нажмите число или проведите вдоль шкалы. Слева можно выбрать весь ряд. Shift снимает выделение.</p>`;
    host.append(board);
    const get=selector=>board.querySelector(selector);
    const count=get('[data-count]'), size=get('[data-height]'), go=get('[data-jump]');
    const view=get('.ls-view'), sheet=get('.ls-sheet'), plane=get('.ls-plane'), labels=get('.ls-rows');
    const zero=get('[data-zero] input'), detail=get('[data-detail]'), amount=get('[data-total]');
    const peak=get('[data-peak]');
    for (const attr of ['close','apply','zero','peak']) get('[data-'+attr+']').hidden=!editor;
    get('a').hidden=!!editor;
    if (editor) {
      zero.checked=editor.visible(0);
      peak.hidden=!editor.peak || editor.peak>maximum;
      peak.firstElementChild.textContent='N = '+editor.peak;
      peak.title='Взять максимальный номер уровня текущего кадра';
      peak.setAttribute('aria-label',peak.title);
      peak.onclick=()=>{resize(editor.peak);save();};
      get('[data-close]').onclick=()=>host.close();
      get('[data-apply]').onclick=()=>{
        const ranges=[];
        for (let i=0;i<=n;i++) {
          if (!(i ? marked[i] : zero.checked)) continue;
          const prev=ranges.at(-1);
          if (prev && prev[1]===i-1) prev[1]=i;
          else ranges.push([i,i]);
        }
        editor.apply(ranges);
        host.close();
      };
    }
    function save() {
      try { localStorage.setItem(key,JSON.stringify({n,h:height})); } catch {}
      if (query) {
        const url=new URL(location.href);
        url.searchParams.set('n',n);
        url.searchParams.set('h',height);
        try { history.replaceState(history.state,'',url); } catch {}
      }
    }
    const arrow=r=>(r>0?'↑':'↓')+Math.abs(r);
    const rowIndex=r=>r>0 ? depth-r : depth-r-1;
    function describe(i) {
      const r=rowOf[i];
      detail.textContent=i+' = '+i.toString(2)+'₂   '+arrow(r);
    }
    function mark(i,value) {
      const delta=Number(value)-marked[i];
      if (!delta) return;
      marked[i]=Number(value);
      total+=delta;
      rows.get(rowOf[i]).selected+=delta;
    }
    function fill(value) {
      edited=true;
      zero.checked=value;
      for(let i=1;i<=n;i++) mark(i,value);
    }
    function refresh() {
      for(const [i,cell] of columns) cell.setAttribute('aria-pressed',String(!!marked[i]));
      for(const group of rows.values()) {
        const {selected,items,button}=group;
        button.setAttribute('aria-pressed',!selected ? 'false' : selected===items.length ? 'true' : 'mixed');
        button.title='Выбрано '+selected+' из '+items.length+' чисел';
        button.setAttribute('aria-label','Ряд '+button.firstElementChild.textContent+'. '+button.title);
      }
      amount.textContent='Выбрано '+total+' из '+n;
    }
    function selectRow(group,remove) {
      edited=true;
      if (total===n && !remove) fill(false);
      const add=!remove && group.selected!==group.items.length;
      for (const i of group.items) mark(i,add);
      refresh();
    }
    function resize(next) {
      if(drag) return;
      const previous=rows ? n : 0, all=previous>0 && total===previous;
      n=next;
      depth=31-Math.clz32(n+1);
      count.value=n;
      size.value=height;
      go.max=n;
      if (go.valueAsNumber>n) go.value='';
      focus=Math.min(focus,n);
      rows=new Map();
      total=0;
      for(let i=1;i<=n;i++) {
        const r=rowOf[i]=branch(i);
        if (!rows.has(r)) rows.set(r,{items:[],selected:0});
        const group=rows.get(r);
        group.items.push(i);
        if(i>previous) marked[i]=Number(edited ? all : !editor || editor.visible(i));
        group.selected+=marked[i];
        total+=marked[i];
      }
      labels.replaceChildren();
      for (const [r,group] of [...rows].sort(([a],[b])=>b-a)) {
        const button=group.button=document.createElement('button');
        button.type='button';
        button.style.gridRow=String(rowIndex(r)+1);
        button.dataset.sign=r>0?'up':'down';
        for(const text of [arrow(r),group.items.length]) {
          const part=document.createElement('span');
          part.textContent=text;
          button.append(part);
        }
        button.onclick=e=>selectRow(group,e.shiftKey);
        labels.append(button);
      }
      sheet.style.setProperty('--depth',depth);
      sheet.style.setProperty('--rows',rows.size);
      sheet.style.setProperty('--row',height+'px');
      plane.replaceChildren();
      columns.clear();
      describe(focus);
      layout();
    }
    // Scroll the real column positions. Keep only the visible numbers and
    // one neighbouring outline on each side in the document.
    function layout() {
      const room=view.clientWidth-labels.offsetWidth;
      width=Math.max(28,String(n).length*9+10,Math.min(54,Math.floor((room-1)/(n+1))));
      sheet.style.setProperty('--col',width+'px');
      plane.style.width=((n+1)*width+1)+'px';
      paint();
    }
    function paint() {
      const start=1+Math.floor(view.scrollLeft/width);
      const end=Math.ceil((view.scrollLeft+view.clientWidth-labels.offsetWidth)/width);
      first=clamp(start,1,n);
      last=clamp(end,first,n);
      get('[data-span]').textContent=first+'–'+last+' / '+n;
      const lo=Math.max(1,first-2), hi=Math.min(n,last+2);
      for(const [i,cell] of columns) if(i<lo || i>hi) {
        cell.parentElement.remove();
        columns.delete(i);
      }
      const tab=focus>=first && focus<=last ? focus : first;
      for(let i=lo;i<=hi;i++) {
        let cell=columns.get(i);
        if(!cell) {
          const r=rowOf[i], line=rowIndex(r);
          const base=depth+[-2,0,-3,1][(i-1)%4];
          const top=Math.max(0,Math.min(line,base));
          const bottom=Math.min(rows.size,Math.max(line+1,base+2));
          const col=document.createElement('div');
          col.className='ls-column';
          col.style.setProperty('--index',i-1);
          col.style.setProperty('--top',top);
          col.style.setProperty('--lines',bottom-top);
          col.style.setProperty('--line',line);
          cell=document.createElement('button');
          cell.type='button';
          cell.dataset.n=i;
          cell.textContent=i;
          cell.setAttribute('aria-label','Число '+i+', ряд '+arrow(r));
          cell.title=i+' = '+i.toString(2)+'₂';
          col.append(cell);
          plane.append(col);
          columns.set(i,cell);
        }
        cell.tabIndex=i===tab ? 0 : -1;
      }
      refresh();
    }
    function reveal(i,keyboard=false) {
      focus=i;
      const line=rowIndex(rowOf[i]);
      const room=view.clientWidth-labels.offsetWidth;
      const x=(i-1)*width;
      if(x<view.scrollLeft || x+width>view.scrollLeft+room)
        view.scrollLeft=x-(room-width)/2;
      if(line*height<view.scrollTop || (line+1)*height>view.scrollTop+view.clientHeight)
        view.scrollTop=line*height-(view.clientHeight-height)/2;
      paint();
      describe(i);
      if(keyboard) columns.get(i).focus({preventScroll:true});
    }
    function preview(i) {
      const low=Math.min(drag.start,i), high=Math.max(drag.start,i);
      for(let k=Math.min(low,drag.low);k<=Math.max(high,drag.high);k++)
        mark(k,k>=low && k<=high ? drag.add : !drag.fresh && !!drag.before[k]);
      drag.low=low;
      drag.high=high;
      focus=i;
      describe(i);
      refresh();
    }
    function move(x) {
      const box=plane.getBoundingClientRect();
      preview(clamp(1+Math.floor((x-box.left)/width),1,n));
    }
    function end(cancel) {
      if(!drag) return;
      if(cancel) {
        for(let k=1;k<=n;k++) mark(k,!!drag.before[k]);
        zero.checked=drag.zero;
        edited=drag.edited;
        focus=drag.start;
      }
      const id=drag.id;
      clearInterval(drag.timer);
      drag=null;
      if(plane.hasPointerCapture(id)) plane.releasePointerCapture(id);
      paint();
      describe(focus);
    }
    plane.onpointerdown=e=>{
      const i=Number(e.target.dataset.n);
      if(!i || !e.isPrimary || drag || e.button!==0) return;
      e.preventDefault();
      const fresh=total===n && !e.shiftKey;
      drag={id:e.pointerId,start:i,low:i,high:i,fresh,add:fresh || (!e.shiftKey && !marked[i]),before:marked.slice(),zero:zero.checked,edited};
      edited=true;
      if(fresh) fill(false);
      plane.setPointerCapture(e.pointerId);
      columns.get(i).focus({preventScroll:true});
      preview(i);
    };
    plane.onpointermove=e=>{
      if(!drag) {
        const i=Number(e.target.dataset.n);
        if(i) describe(i);
        return;
      }
      if(e.pointerId!==drag.id) return;
      clearInterval(drag.timer);
      const x=e.clientX, box=view.getBoundingClientRect();
      const dir=x<box.left+labels.offsetWidth+4 ? -1 : x>=box.right-4 ? 1 : 0;
      if(dir) drag.timer=setInterval(()=>{
        const previous=view.scrollLeft;
        view.scrollLeft+=dir*width;
        if(previous===view.scrollLeft) clearInterval(drag.timer);
        else move(x);
      },60);
      move(x);
    };
    plane.onpointerup=event=>{
      if(event.pointerId!==drag?.id) return;
      move(event.clientX);
      end(false);
    };
    plane.onpointercancel=plane.onlostpointercapture=event=>{
      if(event.pointerId===drag?.id) end(true);
    };
    plane.onclick=e=>{
      const i=Number(e.target.dataset.n);
      if(e.detail!==0 || !i || drag) return;
      edited=true;
      if(total===n && !e.shiftKey) fill(false);
      mark(i,!e.shiftKey && !marked[i]);
      refresh();
    };
    plane.onkeydown=e=>{
      if (drag) return;
      const i=Number(e.target.dataset.n);
      const to={ArrowLeft:i-1,ArrowRight:i+1,Home:1,End:n,PageUp:i-(last-first+1),PageDown:i+(last-first+1)}[e.key];
      if(!Number.isInteger(to)) return;
      e.preventDefault();
      reveal(clamp(to,1,n),true);
    };
    board.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape' && drag) { e.preventDefault(); end(true); }
    };
    get('[data-all]').onclick=()=>{fill(true);refresh();};
    get('[data-none]').onclick=()=>{fill(false);refresh();};
    function commit(input) {
      if(!input.value || !input.validity.valid) {
        input.reportValidity();
        return;
      }
      if(input===go) { reveal(input.valueAsNumber); return; }
      if(input===size) height=size.valueAsNumber;
      resize(input===count ? count.valueAsNumber : n);
      save();
    }
    size.oninput=()=>{
      if (size.value && size.validity.valid) {
        height=size.valueAsNumber;
        sheet.style.setProperty('--row',height+'px');
      }
    };
    for(const field of [count,size,go]) {
      field.onchange=()=>commit(field);
      field.onkeydown=e=>{
        if(e.key==='Enter') { e.preventDefault(); commit(field); }
      };
    }
    view.onscroll=()=>{
      if(!animation) animation=requestAnimationFrame(()=>{animation=0;paint();});
    };
    resize(n);
    const observer=new ResizeObserver(layout);
    observer.observe(view);
    if(editor) host.addEventListener('close',()=>{
      observer.disconnect();
      if(animation) cancelAnimationFrame(animation);
      if(drag) clearInterval(drag.timer);
      host.remove();
    },{once:true});
  }

  window.RhombLevelScale={
    open(editor) {
      const modal=document.createElement('dialog');
      modal.className='level-scale-modal';
      modal.setAttribute('aria-label','Шкала вложенной чётности');
      document.body.append(modal);
      modal.showModal();
      mount(modal,editor);
      modal.querySelector('[data-count]').focus({preventScroll:true});
    }
  };
  const page=document.getElementById('level-scale-page');
  if(page) mount(page);
})();
