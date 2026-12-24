/* Keep every positive level in order. The palette handles zero separately. */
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
    const remembered=saved.fit!==undefined;
    let n=integer(query?.get('n') ?? (remembered ? saved.n : null),1,maximum,256);
    let height=integer(query?.get('h') ?? saved.h,12,96,20);
    let rowHeight=height, perBand=n, bands=1, compact=false, previousLayout='';
    let rows,width,first,last,focus=1,drag,animation=0;
    let sections=[];
    let total=0, edited=false;
    const columns=new Map();
    const marked=new Uint8Array(maximum+1);
    const rowOf=new Int8Array(maximum+1);
    const board=document.createElement('section');
    board.className='level-scale-view';
    board.setAttribute('aria-labelledby','ls-title');
    board.innerHTML=`
      <header>
        <h1 id="ls-title">Шкала вложенной чётности</h1>
        <a class="gz-hx" href="romb-2.html?v=1050" title="Открыть Бит-маятник" aria-label="Открыть Бит-маятник"><span>↗ Маятник</span></a>
        <button type="button" class="gz-hx" data-close title="Закрыть без применения" aria-label="Закрыть без применения"><span>×</span></button>
      </header>
      <div class="ls-tools">
        <label title="Количество чисел">N <input type="number" aria-label="Количество чисел" data-count min="1" max="${maximum}" step="1" inputmode="numeric"></label>
        <button class="gz-hx" data-peak type="button"><span></span></button>
        <label title="Подобрать ширину и высоту по размеру окна"><input type="checkbox" data-fit>Вписать</label>
        <label>Высота <input data-height type="number" min="12" max="96" step="1" inputmode="numeric" title="Высота ряда в пикселях"></label>
        <label>К числу <input type="number" data-jump min="1" inputmode="numeric" placeholder="№"></label>
        <button class="gz-hx" data-all type="button" title="Выделить все числа" aria-label="Выделить все числа"><span>✓ Все</span></button>
        <button class="gz-hx" data-none type="button" title="Снять выделение" aria-label="Снять выделение"><span>× Снять</span></button>
      </div>
      <div class="ls-caption"><span>Ряд</span><span title="Чисел в ряду по всей шкале">Всего</span><span data-span></span></div>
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
      <p>Щелчок — число, протягивание — диапазон, кнопка слева — весь ряд. Shift снимает выделение.</p>`;
    host.append(board);
    const get=selector=>board.querySelector(selector);
    const count=get('[data-count]'), size=get('[data-height]'), go=get('[data-jump]');
    const view=get('.ls-view'), sheet=get('.ls-sheet'), plane=get('.ls-plane'), labels=get('.ls-rows');
    const zero=get('[data-zero] input'), detail=get('[data-detail]'), amount=get('[data-total]');
    const peak=get('[data-peak]'), fit=get('[data-fit]');
    fit.checked=query?.has('fit') ? query.get('fit')!=='0' : query?.has('h') ? false : saved.fit!==false;
    fit.onchange=()=>{ layout(); save(); };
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
      try { localStorage.setItem(key,JSON.stringify({n,h:height,fit:fit.checked})); } catch {}
      if (query) {
        const url=new URL(location.href);
        url.searchParams.set('n',n);
        url.searchParams.set('fit',fit.checked?'1':'0');
        if(fit.checked) url.searchParams.delete('h');
        else url.searchParams.set('h',height);
        try { history.replaceState(history.state,'',url); } catch {}
      }
    }
    const arrow=r=>(r>0?'↑':'↓')+Math.abs(r);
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
        const {selected,items,buttons}=group;
        for (const button of buttons) {
          button.setAttribute('aria-pressed',!selected ? 'false' : selected===items.length ? 'true' : 'mixed');
          button.title='Во всех полосах выбрано '+selected+' из '+items.length+' чисел';
          button.setAttribute('aria-label','Ряд '+button.firstElementChild.textContent+'. '+button.title);
        }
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
      previousLayout='';
      describe(focus);
      layout();
    }
    const bandOf=i=>Math.floor((i-1)/perBand);
    const slotOf=i=>(i-1)%perBand+(compact?1:0);
    function arrangeRows(trim) {
      const ordered=[...rows.keys()].sort((a,b)=>b-a);
      let offset=0;
      sections=[];
      for (let b=0;b<bands;b++) {
        // When height is scarce, omit only rows with no numbers in this band.
        // Keep the original row identifiers and totals for selection.
        const present=new Set();
        if(trim) for(let i=b*perBand+1;i<=Math.min(n,(b+1)*perBand);i++) present.add(rowOf[i]);
        const order=trim ? ordered.filter(r=>present.has(r)) : ordered;
        sections.push({offset,order,depth:order.filter(r=>r>0).length});
        offset+=order.length+1;
      }
      return offset-1;
    }
    function buildBands() {
      labels.replaceChildren();
      plane.replaceChildren();
      columns.clear();
      for (const group of rows.values()) group.buttons=[];
      for(let b=0;b<bands;b++) {
        const {offset,depth,order}=sections[b];
        if(b) {
          const rule=document.createElement('div');
          rule.className='ls-split';
          rule.style.setProperty('--at',offset-1);
          rule.textContent=(b*perBand+1)+'–'+Math.min(n,(b+1)*perBand);
          plane.append(rule);
        }
        const axis=document.createElement('div');
        axis.className='ls-axis';
        axis.style.setProperty('--at',offset+depth);
        plane.append(axis);
        for(const [row,r] of order.entries()) {
          const group=rows.get(r);
          const button=document.createElement('button');
          group.buttons.push(button);
          button.type='button';
          button.style.gridRow=String(offset+row+1);
          button.dataset.sign=r>0?'up':'down';
          for(const text of [arrow(r),group.items.length]) {
            const part=document.createElement('span');
            part.textContent=text;
            button.append(part);
          }
          button.onclick=e=>selectRow(group,e.shiftKey);
          labels.append(button);
        }
      }
    }
    function layout() {
      if(drag) return;
      const room=Math.max(1,view.clientWidth-labels.offsetWidth-1);
      const digits=String(n).length;
      const available=parseFloat(getComputedStyle(board).maxHeight)-board.offsetHeight+view.offsetHeight-6;
      // In one row consecutive numbers are at least four columns apart.
      // Fit a horizontal label over up to three slots, keeping its centre fixed.
      compact=fit.checked && n<=1024;
      bands=1;
      perBand=n;
      rowHeight=height;
      let font=14;
      if(compact) {
        const capacity=step=>Math.max(4,4*Math.floor((room/step-2)/4));
        const minBands=Math.ceil(n/capacity((digits*5.6+3)/3));
        const idealBands=Math.ceil(n/capacity(Math.max(9,3*digits)));
        const maxBands=Math.max(1,Math.floor((available+12)/(12*(rows.size+1))));
        bands=Math.max(minBands,Math.min(idealBands,maxBands));
        if(bands>1) perBand=4*Math.ceil(n/(4*bands));
        bands=Math.ceil(n/perBand);
        width=Math.min(36,Math.floor(100*room/(perBand+2))/100);
        font=clamp(Math.floor((3*width-3)/(.62*digits)),9,14);
      } else {
        width=Math.max(28,digits*9+10,Math.min(46,Math.floor(room/(n+1))));
      }
      const trim=compact && bands>1 && (bands*(rows.size+1)-1)*12>available;
      const lines=arrangeRows(trim);
      if(fit.checked) rowHeight=clamp(Math.floor(available/lines),12,26);
      font=Math.min(font,rowHeight-3);
      if(document.activeElement!==size || fit.checked) size.value=rowHeight;
      sheet.style.setProperty('--rows',lines);
      sheet.style.setProperty('--row',rowHeight+'px');
      sheet.style.setProperty('--col',width+'px');
      sheet.style.setProperty('--number-size',font+'px');
      const labelWidth=Math.min(3*width-1,Math.max(width-1,Math.ceil(digits*font*.62)+2));
      sheet.style.setProperty('--number-width',labelWidth+'px');
      plane.style.width=((perBand+(compact?2:1))*width+1)+'px';
      const key=[compact,perBand,bands,trim].join('/');
      if(key!==previousLayout) {
        previousLayout=key;
        buildBands();
      }
      paint();
    }
    // Only the visible columns need elements on long, unwrapped scales.
    function paint() {
      const start=1+Math.floor(view.scrollLeft/width);
      const end=Math.ceil((view.scrollLeft+view.clientWidth-labels.offsetWidth)/width);
      first=compact ? 1 : clamp(start,1,n);
      last=compact ? n : clamp(end,first,n);
      get('[data-span]').textContent=compact ? '1–'+perBand+(bands>1?'  /  '+n:'') : first+'–'+last+' / '+n;
      const lo=Math.max(1,first-2), hi=Math.min(n,last+2);
      for(const [i,cell] of columns) if(i<lo || i>hi) {
        cell.parentElement.remove();
        columns.delete(i);
      }
      const tab=focus>=first && focus<=last ? focus : first;
      for(let i=lo;i<=hi;i++) {
        let cell=columns.get(i);
        if(!cell) {
          const {offset,depth,order}=sections[bandOf(i)];
          const r=rowOf[i], line=order.indexOf(r);
          const base=depth+[-2,0,-3,1][(i-1)%4];
          const top=Math.max(0,Math.min(line,base));
          const bottom=Math.min(order.length,Math.max(line+1,base+2));
          const col=document.createElement('div');
          col.className='ls-column';
          col.style.setProperty('--index',slotOf(i));
          col.style.setProperty('--offset',offset);
          col.style.setProperty('--levels',order.length);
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
        cell.toggleAttribute('data-found',i===go.valueAsNumber);
      }
      refresh();
    }
    function reveal(i,keyboard=false) {
      focus=i;
      const section=sections[bandOf(i)];
      const line=section.offset+section.order.indexOf(rowOf[i]);
      const room=view.clientWidth-labels.offsetWidth;
      const x=slotOf(i)*width;
      if(x<view.scrollLeft || x+width>view.scrollLeft+room)
        view.scrollLeft=x-(room-width)/2;
      if(line*rowHeight<view.scrollTop || (line+1)*rowHeight>view.scrollTop+view.clientHeight)
        view.scrollTop=line*rowHeight-(view.clientHeight-rowHeight)/2;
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
    function move(x,y) {
      // A label in compact mode can be wider than its numbered column.
      const hit=document.elementFromPoint(x,y);
      if(hit?.dataset.n && plane.contains(hit)) return preview(Number(hit.dataset.n));
      const box=plane.getBoundingClientRect();
      const line=(y-box.top)/rowHeight;
      let b=0;
      while(b+1<bands && line>=sections[b+1].offset) b++;
      const slot=clamp(Math.floor((x-box.left)/width)-(compact?1:0),0,perBand-1);
      preview(Math.min(n,b*perBand+slot+1));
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
      layout();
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
      const x=e.clientX, y=e.clientY, box=view.getBoundingClientRect();
      const dx=x<box.left+labels.offsetWidth+4 ? -1 : x>=box.right-4 ? 1 : 0;
      const dy=y<box.top+3 ? -1 : y>=box.bottom-3 ? 1 : 0;
      if(dx || dy) drag.timer=setInterval(()=>{
        const left=view.scrollLeft, top=view.scrollTop;
        view.scrollBy(dx*width,dy*rowHeight);
        if(left===view.scrollLeft && top===view.scrollTop) clearInterval(drag.timer);
        else move(x,y);
      },60);
      move(x,y);
    };
    plane.onpointerup=event=>{
      if(event.pointerId!==drag?.id) return;
      move(event.clientX,event.clientY);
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
      const to={ArrowLeft:i-1,ArrowRight:i+1,Home:1,End:n,PageUp:i-(compact?perBand:last-first+1),PageDown:i+(compact?perBand:last-first+1)}[e.key];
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
      if(input===go && !input.value) { paint(); return; }
      if(!input.value || !input.validity.valid) {
        input.reportValidity();
        return;
      }
      if(input===go) { reveal(input.valueAsNumber); return; }
      if(input===size) { fit.checked=false; height=size.valueAsNumber; }
      resize(input===count ? count.valueAsNumber : n);
      save();
    }
    size.oninput=()=>{
      if (size.value && size.validity.valid) {
        fit.checked=false;
        height=size.valueAsNumber;
        layout();
      }
    };
    for(const field of [count,size,go]) {
      field.onchange=()=>commit(field);
      field.onkeydown=e=>{
        if(e.key==='Enter') { e.preventDefault(); commit(field); }
      };
    }
    view.onscroll=()=>{
      if(!compact && !animation) animation=requestAnimationFrame(()=>{animation=0;paint();});
    };
    resize(n);
    const observer=new ResizeObserver(layout);
    observer.observe(view);
    window.addEventListener('resize',layout);
    if(editor) host.addEventListener('close',()=>{
      window.removeEventListener('resize',layout);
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
