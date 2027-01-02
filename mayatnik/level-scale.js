/* Keep every positive level in order. The palette handles zero separately. */
(() => {
  'use strict';
  const revision=document.currentScript && new URL(document.currentScript.src).searchParams.get('v');

  const sizes=[1,4,16,64,256];
  const maximum=65536;
  // Projection addresses use 5 bits per digit. Scale addresses have their
  // own range, with room for 34 levels and the final contour's extra row.
  const scaleBase=1<<24;
  const scaleId=(i,row,tail=0)=>scaleBase+i*128+row+64*tail;
  // Reserve a separate address range for temporary zeros in the projection.
  // The widest projection (N=65536, staggered Excel) fits in 8 position bits.
  const paddingBase=1<<26;
  const owner=id=>id>=paddingBase ? (id-paddingBase)>>8 : id>=scaleBase ? (id-scaleBase)>>7 : id>>5;
  const key='zerk.romb.level-scale.1';
  const clamp=(x,lo,hi)=>Math.min(hi,Math.max(lo,x));
  // Step one starts at the rightmost cell. Only visited cells have a value.
  function ringRow(width,tick) {
    if(tick===0) return {head:0,blank:width,gap:-1,at:k=>k===0 ? 1 : ''};
    const head=width-1-(tick-1)%width;
    const blank=Math.max(0,width-tick);
    // The rightmost slot can hold 1 or be empty, never 0. In a pair
    // the only other slot is always empty, including after wrapping.
    const gap=width===2 ? 1-head : head===width-1 ? -1 : width-1;
    return {head,blank,gap,at:k=>k===head ? 1 : k<blank || k===gap ? '' : 0};
  }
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

  // The sign selects the side of the axis. Both sides share a colour at the same depth.
  const levelColors=[
    '#1162ce','#da480c','#00915c','#9139ce','#cf1561','#0089a6','#aa7300','#44339f',
    '#587f10','#ac3625','#007676','#7553ac','#c45189','#386b98','#725536','#384558'
  ];
  const hueStep=180*(3-Math.sqrt(5));
  function colorLevel(element,row) {
    const level=Math.abs(row);
    element.style.setProperty('--level-color',level===0 ? '#657783' : levelColors[level-1]);
    element.style.setProperty('--level',level);
  }

  const bandKeys=['bands','step'];
  function viewParams(s) {
    return {n:s.n,h:s.h,fit:+s.fit,vertical:+s.vertical,up:+s.upward,bands:s.bands,step:s.step};
  }

  function dockSearch(strip,box) {
    const storageKey=key+'.searchPanel';
    let prefs;
    try { prefs=JSON.parse(localStorage.getItem(storageKey)); } catch {}
    let position=Number.isFinite(prefs?.position) ? clamp(prefs.position,0,1) : 0;
    let width=Number.isFinite(prefs?.width) ? prefs.width : null;
    const dock=document.createElement('div');
    dock.className='ls-search-dock';
    const edge=document.createElement('div');
    edge.className='ls-divider';
    edge.tabIndex=0;
    edge.setAttribute('role','separator');
    edge.setAttribute('aria-orientation','vertical');
    edge.setAttribute('aria-label','Ширина поиска');
    edge.title='Ширина поиска. Двойной щелчок возвращает исходную ширину';
    dock.append(box,edge);
    strip.prepend(dock);
    const title=box.querySelector('.ls-search-title strong');
    const buttons=box.querySelectorAll('[data-dock]');
    const limit=()=>Math.max(158,strip.clientWidth-100);
    function apply() {
      const side=position===0?'left':position===1?'right':'free';
      dock.dataset.place=side;
      dock.style.setProperty('--place',(position*100)+'%');
      if(width===null) dock.style.removeProperty('--panel-width');
      else dock.style.setProperty('--panel-width',width+'px');
      for(const b of buttons) b.setAttribute('aria-pressed',String(b.dataset.dock===side));
      edge.setAttribute('aria-valuemin',158);
      edge.setAttribute('aria-valuemax',limit());
      edge.setAttribute('aria-valuenow',dock.offsetWidth);
    }
    function remember() {
      try { localStorage.setItem(storageKey,JSON.stringify({position,width})); } catch {}
    }
    function pin(next) {
      position=next;
      apply();
      if(next===0 || next===1) strip.scrollLeft=next===1 ? strip.scrollWidth : 0;
      remember();
    }
    for(const b of buttons) b.onclick=()=>pin(b.dataset.dock==='left'?0:1);
    function handle(node,resize) {
      let drag=null;
      node.onpointerdown=e=>{
        if(!e.isPrimary || e.button!==0) return;
        e.preventDefault();
        const rect=dock.getBoundingClientRect();
        drag={x:e.clientX,grab:e.clientX-rect.left,width:rect.width,position};
        node.setPointerCapture(e.pointerId);
      };
      node.onpointermove=e=>{
        if(!drag || !node.hasPointerCapture(e.pointerId)) return;
        const dx=e.clientX-drag.x;
        if(resize) {
          const left=drag.position*(strip.clientWidth-drag.width);
          const free=drag.position>0 && drag.position<1;
          const max=free ? Math.max(158,strip.clientWidth-left-1) : limit();
          width=clamp(Math.round(drag.width+dx*(drag.position===1?-1:1)),158,max);
          if(free) position=clamp(left/Math.max(1,strip.clientWidth-width),0,.999);
        } else {
          if(Math.abs(dx)<3 && !drag.moved) return;
          drag.moved=true;
          const x=e.clientX-strip.getBoundingClientRect().left-drag.grab;
          const room=Math.max(1,strip.clientWidth-drag.width);
          position=x<=12?0:x>=room-12?1:x/room;
          strip.scrollLeft=0;
        }
        apply();
      };
      node.onlostpointercapture=()=>{
        if(!drag) return;
        drag=null;
        pin(position);
      };
    }
    handle(title,false);
    handle(edge,true);
    edge.ondblclick=()=>{width=null;apply();remember();};
    edge.onkeydown=e=>{
      if(!['Home','ArrowLeft','ArrowRight'].includes(e.key)) return;
      e.preventDefault();
      const delta=(e.key==='ArrowLeft'?-1:1)*(position===1?-1:1)*(e.shiftKey?48:12);
      width=e.key==='Home'?null:clamp(dock.offsetWidth+delta,158,limit());
      apply();
      remember();
    };
    apply();
    const observer=new ResizeObserver(()=>{
      if(!dock.offsetWidth) return;
      edge.setAttribute('aria-valuemax',limit());
      edge.setAttribute('aria-valuenow',dock.offsetWidth);
      if(position===1) strip.scrollLeft=strip.scrollWidth;
    });
    observer.observe(dock);
    strip.closest('dialog')?.addEventListener('close',()=>observer.disconnect(),{once:true});
  }

  // Each pane owns its viewport and cell geometry. Only the level, first
  // bit, selection and navigation are shared across matching numbers.
  function mount(host,editor) {
    const root=document.createElement('div');
    root.className='level-scale-view ls-workspace';
    const strip=document.createElement('div');
    strip.className='ls-panes';
    root.append(strip);
    host.append(root);
    const panels=[];
    const query=editor ? null : new URLSearchParams(location.search);
    const prefs=readSettings();
    const roles=['scale','trail','unitTrace','bitParity','accumulate','bits','ones'];
    const initial=[4,3,3,3,4,5,4];
    let weights=String(query?.get('widths') ?? (query?.has('display') ? initial : prefs.widths ?? initial)).split(',').map(Number);
    // Keep widths saved when there were only three panes.
    if(weights.length===3) weights.splice(1,0,...initial.slice(1,5));
    if(weights.length===6) weights.splice(2,0,initial[2]);
    if(weights.length!==roles.length || !weights.every(x=>Number.isFinite(x) && x>=.001 && x<=10000)) weights=[...initial];
    const lockRows=query?.has('lockRows') ? query.get('lockRows')==='1'
      : !query?.has('vertical') && !query?.has('bands') && !!prefs.lockRows;
    const team={save,selection,jump,search,shareView,syncOnesProgress,lockRows};
    root.addEventListener('keydown',e=>{
      if(e.key!=='Escape' || !team.range) return;
      e.preventDefault();
      e.stopPropagation();
      team.range.clear();
    },true);
    for(const role of roles) {
      const panel=mountPanel(host,editor,strip,team,role);
      panels.push(panel);
      if(role==='scale') team.scale=panel;
    }
    const [scale,trace,unitTrace,parity,run,bits,ones]=panels;
    const companions=[trace,parity,run];
    team.refreshScaleSearch=bits.refreshScaleSearch;
    team.moveUnit=unitTrace.setStage;
    team.enableExcel=scale.enableExcel;
    const header=scale.board.querySelector('header');
    const switches=document.createElement('div');
    switches.className='ls-direction ls-switches';
    const lock=document.createElement('button');
    lock.type='button';
    lock.dataset.lockRows='';
    lock.textContent='Строка в строку';
    lock.title='Закрепить одну вертикальную полосу и общий масштаб во всех полях и поиске';
    const reopen=document.createElement('button');
    reopen.type='button';
    reopen.textContent='Шкала';
    reopen.title='Вернуть окно шкалы';
    reopen.hidden=true;
    const fold=document.createElement('button');
    fold.type='button';
    let folded=query?.has('mini') ? query.get('mini')==='1' : !query?.has('display') && !!prefs.folded;
    function foldTools() {
      root.toggleAttribute('data-folded',folded);
      fold.textContent=folded?'⌄':'⌃';
      fold.title=folded?'Развернуть все настройки':'Свернуть все настройки';
      fold.setAttribute('aria-label',fold.title);
      fold.setAttribute('aria-expanded',String(!folded));
    }
    fold.onclick=()=>{
      folded=!folded;
      foldTools();
      save();
    };
    foldTools();
    switches.append(fold,reopen,bits.toggle,ones.toggle,bits.searchToggle,bits.topRestore,lock);
    let maximized=null, scaleClosed=false;
    const paneToggles=[null,...['trail','unit-trace','bit-parity','accumulate'].map(key=>
      scale.board.querySelector('[data-'+key+']')),bits.toggle,ones.toggle];
    function showScale() {
      maximized=null;
      scaleClosed=false;
      arrange();
    }
    reopen.onclick=showScale;
    team.showScale=()=>{ if(scaleClosed || (maximized && maximized!==scale)) showScale(); };
    panels.forEach((p,i)=>{
      const actions=document.createElement('span');
      actions.className='ls-window-actions';
      const expand=document.createElement('button'), close=document.createElement('button');
      expand.type=close.type='button';
      expand.onclick=()=>{
        maximized=maximized===p ? null : p;
        arrange();
      };
      close.textContent='×';
      close.title='Закрыть окно «'+p.name+'»';
      close.setAttribute('aria-label',close.title);
      close.onclick=()=>{
        maximized=null;
        if(i===0) { scaleClosed=true; arrange(); }
        else paneToggles[i].click();
      };
      p.setWindowState=full=>{
        if(expand.getAttribute('aria-pressed')===String(full)) return;
        expand.textContent=full?'❐':'□';
        expand.title=full?'Вернуть прежние размеры':'Развернуть окно «'+p.name+'»';
        expand.setAttribute('aria-label',expand.title);
        expand.setAttribute('aria-pressed',String(full));
      };
      actions.append(expand,close);
      p.board.querySelector('.ls-pane-title').append(actions);
    });
    for(const button of paneToggles.slice(1)) button.addEventListener('click',()=>{
      maximized=null;
    },true);
    function applyRowLock(enable,openAll=false) {
      team.lockRows=enable;
      lock.setAttribute('aria-pressed',String(enable));
      for(const p of panels) p.lockView(enable,openAll);
      if(openAll && bits.searchBox.hidden) bits.toggleSearch(true);
    }
    lock.onclick=()=>{
      if(panels.some(p=>p.dragging())) return;
      const enable=!team.lockRows;
      applyRowLock(enable,enable);
      save();
    };
    const shared=document.createElement('div');
    shared.className='ls-common';
    shared.setAttribute('role','group');
    shared.setAttribute('aria-label','Общие настройки всех таблиц');
    shared.append(scale.sizeBox,scale.viewBox);
    const heading=header.querySelector('h1');
    if(/^\d+$/.test(revision)) {
      const version=document.createElement('small');
      version.textContent='v0.'+revision;
      heading.append(' ',version);
    }
    heading.after(switches,shared,scale.jumpBox);
    for(const p of panels.slice(1)) {
      p.sizeBox.remove();
      p.viewBox.remove();
    }
    root.append(header);
    dockSearch(strip,bits.searchBox);
    const dock=bits.searchBox.parentElement;
    const searchExpand=dock.querySelector('[data-search-expand]');
    searchExpand.onclick=()=>{
      const full=dock.toggleAttribute('data-full');
      searchExpand.textContent=full?'❐':'□';
      searchExpand.title=full?'Вернуть размер поиска':'Развернуть поиск';
      searchExpand.setAttribute('aria-label',searchExpand.title);
      strip.scrollLeft=0;
    };
    dock.querySelector('[data-search-close]').onclick=()=>bits.toggleSearch(false);
    root.onkeydown=e=>e.stopPropagation();
    for(const p of panels.slice(1)) p.board.querySelector('header').remove();
    bits.searchToggle.onclick=()=>{
      if(!bits.settings().binary && bits.searchBox.hidden) {
        if(scale.hasScaleBits()) bits.useScale();
        else bits.toggle.click();
      }
      bits.toggleSearch(bits.searchBox.hidden);
    };
    // The right edge of each pane except the last is a shared row ruler.
    const rulers=panels.slice(0,-1).map(panel=>{
      const ruler=document.createElement('div');
      ruler.className='ls-ruler';
      ruler.hidden=true;
      ruler.setAttribute('aria-label','Номера строк после поля «'+panel.name+'»');
      ruler.innerHTML='<strong>№</strong><div></div>';
      panel.field.append(ruler);
      return ruler;
    });
    const searchRuler=rulers[0].cloneNode(true);
    searchRuler.setAttribute('aria-label','Номера строк поиска');
    bits.searchBox.after(searchRuler);
    // Keep decimal labels at the right of the scale. The binary ruler
    // travels with the projection, even when the scale pane is closed.
    const binaryRuler=rulers[0].cloneNode(true);
    binaryRuler.classList.add('ls-binary-ruler');
    binaryRuler.setAttribute('aria-label','Двоичные номера строк');
    binaryRuler.firstElementChild.textContent='№₂';
    bits.field.prepend(binaryRuler);
    const projectionSheet=bits.field.querySelector('.ls-sheet');
    const allRulers=[...rulers,searchRuler,binaryRuler];
    const listBox=bits.searchBox.querySelector('[data-lines]');
    let anchorPane=scale;
    let numbered=false,rangeKey='';
    function alignRows() {
      if(!numbered) return;
      const {n,upward}=scale.settings();
      const {side,top,room,origin}=anchorPane.rowGeometry();
      const start=upward?origin-side:origin;
      const step=upward?-side:side;
      // Anchor the stripe pattern to row 1 even when the viewport starts mid-row.
      const firstEdge=Math.max(0,upward ? origin-n*side : origin-side);
      const lastEdge=Math.min(room,upward ? origin+side : origin+n*side);
      strip.style.setProperty('--stripe-top',(top+firstEdge)+'px');
      strip.style.setProperty('--stripe-height',Math.max(0,lastEdge-firstEdge)+'px');
      strip.style.setProperty('--stripe-offset',((start-firstEdge)%(2*side))+'px');
      strip.style.setProperty('--stripe-step',side+'px');
      // Slot 0 belongs to number 1. Only the row labels include slot −1.
      const low=clamp(Math.floor((upward?origin-room:-origin)/side),-1,n-1);
      const high=clamp(Math.ceil((upward?origin:room-origin)/side),low+1,n);
      const labelsEvery=side>=12 ? 1 : Math.ceil(12/side);
      const next=[low,high,side,upward].join('/');
      if(rangeKey!==next) {
        rangeKey=next;
        const fragment=document.createDocumentFragment();
        for(let i=low;i<high;i++) {
          const cell=document.createElement('span');
          cell.style.setProperty('--i',i);
          if((i+1)%labelsEvery===0) cell.textContent=i+1;
          cell.title='№ '+(i+1);
          fragment.append(cell);
        }
        for(const ruler of allRulers) {
          if(ruler!==binaryRuler) ruler.lastElementChild.replaceChildren(fragment.cloneNode(true));
        }
        for(const cell of fragment.children) {
          if(!cell.textContent) continue;
          cell.textContent=Number(cell.textContent).toString(2);
          cell.title+=' = '+cell.textContent+'₂';
        }
        binaryRuler.lastElementChild.replaceChildren(fragment);
      }
      for(const node of [...allRulers,bits.searchBox]) {
        node.style.setProperty('--row-px',side+'px');
        node.style.setProperty('--row-start',start+'px');
        node.style.setProperty('--row-step',step+'px');
        node.style.setProperty('--row-room',room+'px');
      }
      for(const ruler of [...rulers,binaryRuler]) {
        ruler.style.setProperty('--row-top',top+'px');
        ruler.style.setProperty('--label-height',labelsEvery*side+'px');
      }
      if(bits.searchBox.hidden) return;
      const head=bits.searchBox.hasAttribute('data-matrix')?16:0;
      const offset=anchorPane.field.getBoundingClientRect().top-bits.searchBox.getBoundingClientRect().top;
      searchRuler.style.setProperty('--row-top',(top+offset)+'px');
      searchRuler.style.setProperty('--label-height',labelsEvery*side+'px');
      bits.searchBox.style.setProperty('--row-top',(top+offset-head)+'px');
      bits.searchBox.style.setProperty('--row-header',head+'px');
      listBox.scrollTop=0;
    }
    const bars=panels.slice(1).map((panel,index)=>{
      const bar=document.createElement('div');
      bar.className='ls-divider';
      bar.tabIndex=0;
      bar.setAttribute('role','separator');
      bar.setAttribute('aria-orientation','vertical');
      bar.setAttribute('aria-label','Ширина таблицы «'+panel.name+'»');
      bar.title='Потяните для изменения ширины. Двойной щелчок возвращает исходные размеры';
      panel.board.before(bar);
      let drag=null;
      function start(x) {
        const right=index+1;
        let left=index;
        while(left>0 && panels[left].board.hidden) left--;
        const a=panels[left].board.getBoundingClientRect().width;
        const b=panels[right].board.getBoundingClientRect().width;
        return {left,right,a,total:a+b,weight:weights[left]+weights[right],x};
      }
      function change({left,right,a,total,weight},dx) {
        const minimum=i=>parseFloat(getComputedStyle(panels[i].board).minWidth);
        weights[left]=weight*clamp(a+dx,minimum(left),total-minimum(right))/total;
        weights[right]=weight-weights[left];
        arrange();
      }
      bar.onpointerdown=e=>{
        if(!e.isPrimary || e.button!==0) return;
        e.preventDefault();
        bar.setPointerCapture(e.pointerId);
        drag=start(e.clientX);
      };
      bar.onpointermove=e=>{ if(drag && bar.hasPointerCapture(e.pointerId)) change(drag,e.clientX-drag.x); };
      bar.onlostpointercapture=()=>{ if(drag) { drag=null; save(); } };
      bar.ondblclick=()=>{ weights=[...initial]; save(); };
      bar.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight','Home'].includes(e.key)) return;
        e.preventDefault();
        if(e.key==='Home') weights=[...initial];
        else change(start(0),(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?48:12));
        save();
      };
      return bar;
    });
    // Share distance in number slots, not pixels. A pane may use a different
    // cell pitch, start at the bottom, or run along the horizontal axis.
    const scroller=document.createElement('div');
    scroller.className='ls-shared-scroll';
    scroller.tabIndex=0;
    scroller.setAttribute('aria-label','Общая прокрутка по номерам');
    const runway=document.createElement('div');
    scroller.append(runway);
    strip.append(scroller);
    let position=null, pitch=20, extent=0, expected=0, pending=0;
    function moveAll(next) {
      position=clamp(next,0,extent);
      for(const p of panels) if(!p.board.hidden) p.scrollToSlot(position);
      scroller.scrollTop=position*pitch;
      expected=scroller.scrollTop;
      alignRows();
    }
    function measure() {
      pending=0;
      if(!root.isConnected) return;
      const shown=panels.filter(p=>!p.board.hidden);
      const common=scale.settings();
      anchorPane=shown[0] || scale;
      numbered=shown.length>0 && common.vertical && shown.every(p=>p.singleBand());
      // Reserve 1–256 for the whole travel of N. Larger typed values still fit.
      const digits=Math.max(3,String(common.n).length);
      binaryRuler.hidden=!numbered || bits.board.hidden;
      binaryRuler.style.setProperty('--binary-digits',Math.max(9,common.n.toString(2).length));
      rulers.forEach((ruler,i)=>{
        ruler.hidden=!numbered || panels[i].board.hidden || (i!==0 && panels[i]===shown.at(-1));
        panels[i].board.toggleAttribute('data-row-ruler',!ruler.hidden || (panels[i]===bits && !binaryRuler.hidden));
        ruler.style.setProperty('--row-digits',digits);
      });
      searchRuler.hidden=!numbered || bits.searchBox.hidden;
      searchRuler.parentElement.style.setProperty('--search-index',searchRuler.hidden?'0px':(6+digits*7)+'px');
      root.toggleAttribute('data-row-sync',numbered);
      bits.searchBox.toggleAttribute('data-aligned',numbered && !bits.searchBox.hidden);
      const commonSide=numbered && common.fit ? Math.min(...shown.map(p=>p.autoSide())) : null;
      if(commonSide!==team.commonSide || numbered!==team.rowSync) {
        team.rowSync=numbered;
        team.commonSide=commonSide;
        for(const p of shown) p.layout();
      }
      // Keep the row rulers in sync, reserving a scrollbar only for wide fields.
      root.toggleAttribute('data-wide',numbered && shown.some(p=>p.overflowsWidth()));
      // Use the free left margin of a centred sheet, or stay at the viewport edge.
      if(!binaryRuler.hidden) binaryRuler.style.left=projectionSheet.offsetLeft+'px';
      const list=shown.map(p=>p.metrics());
      const first=list.find(x=>x.limit>0);
      extent=Math.max(0,...list.map(x=>x.limit));
      pitch=first?.side || 20;
      scroller.style.visibility=first?'visible':'hidden';
      if(first) {
        scroller.style.marginTop=anchorPane.field.offsetTop+'px';
        scroller.style.height=anchorPane.field.clientHeight+'px';
        runway.style.height=(scroller.clientHeight+Math.ceil(extent*pitch))+'px';
      }
      moveAll(position ?? first?.slot ?? 0);
    }
    team.measure=()=>{ if(!pending) pending=requestAnimationFrame(measure); };
    team.flushMeasure=()=>{
      if(pending) cancelAnimationFrame(pending);
      measure();
    };
    team.startColumn=()=>{
      team.flushMeasure();
      moveAll(0);
    };
    team.busy=()=>panels.some(p=>p.dragging());
    team.fromPane=(slot)=>{ if(!pending && extent) moveAll(slot); };
    scroller.onscroll=()=>{
      if(scroller.scrollTop!==expected) moveAll(scroller.scrollTop/pitch);
    };
    listBox.addEventListener('wheel',e=>{
      if(!numbered || !extent || e.ctrlKey || e.shiftKey || !e.deltaY) return;
      e.preventDefault();
      const unit=e.deltaMode===1 ? pitch : e.deltaMode===2 ? scroller.clientHeight : 1;
      moveAll(position+e.deltaY*unit/pitch);
    },{passive:false});
    for(const p of panels) {
      p.field.addEventListener('wheel',e=>{
        if(!extent || e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY)) return;
        e.preventDefault();
        const unit=e.deltaMode===1 ? pitch : e.deltaMode===2 ? scroller.clientHeight : 1;
        moveAll(position+e.deltaY*unit/pitch);
      },{passive:false});
      let touch;
      p.field.addEventListener('touchstart',e=>{
        touch=e.touches.length===1 ? {x:e.touches[0].clientX,y:e.touches[0].clientY,pos:position} : null;
      },{passive:true});
      p.field.addEventListener('touchmove',e=>{
        if(!touch || !extent || e.touches.length!==1 || p.dragging()) return;
        const dx=touch.x-e.touches[0].clientX,dy=touch.y-e.touches[0].clientY;
        if(Math.abs(dx)>=Math.abs(dy)) return;
        e.preventDefault();
        moveAll(touch.pos+dy/pitch);
      },{passive:false});
    }
    function arrange() {
      const state=scale.settings();
      const visibleRoles={scale:!scaleClosed,trail:state.display==='excel' && state.trail,
        unitTrace:state.display==='excel' && state.unitTrace,
        bitParity:state.bitParity,accumulate:state.accumulate,bits:bits.settings().binary,ones:ones.settings().ones};
      if(maximized && !visibleRoles[maximized.board.dataset.pane]) maximized=null;
      reopen.hidden=!scaleClosed;
      let previous=false;
      panels.forEach((p,i)=>{
        const visible=visibleRoles[roles[i]] && (!maximized || maximized===p);
        if(!visible && team.range?.board===p.board) team.range.clear();
        p.setWindowState(maximized===p);
        const opening=visible && p.board.hidden;
        p.board.hidden=!visible;
        if(opening) p.layout();
        p.board.style.flexGrow=weights[i];
        if(i) bars[i-1].hidden=!visible || !previous;
        if(visible) previous=true;
      });
      const shown=panels.filter(p=>!p.board.hidden);
      for(const p of panels) {
        p.board.toggleAttribute('data-inward-left',shown.length>1 && p===shown.at(-1));
        p.board.toggleAttribute('data-inward-right',shown.length>1 && p===shown[0]);
      }
      team.measure();
      for(const bar of bars) if(!bar.hidden) {
        const x=bar.offsetLeft+bar.offsetWidth/2;
        bar.setAttribute('aria-valuenow',Math.round(100*x/strip.scrollWidth));
      }
    }
    function selection(source,marked,n) {
      for(const p of panels) if(p.board!==source) p.receiveSelection(marked,n);
    }
    function jump(source,i) {
      for(const p of panels) if(p.board!==source && !p.board.hidden) p.go(i,source===null);
      // Keep the pending workspace measurement from restoring an older scroll offset.
      if(source===null && bits.singleBand() && bits.metrics().limit) {
        position=bits.metrics().slot;
        if(!pending) moveAll(position);
      }
    }
    function search(matches,current,active,scaleHits,scaleSearch) {
      root.toggleAttribute('data-search-active',active);
      for(const p of panels) if(p.board.dataset.pane!=='bits' && p.board.dataset.pane!=='ones')
        p.highlight(matches,current,scaleHits,scaleSearch);
    }
    // Mirror the current prefix without changing the right pane's length control.
    function syncOnesProgress() {
      const main=scale.settings(), trace=unitTrace.settings();
      const excel=main.display==='excel';
      const active=excel && main.unitTrace;
      // The first row has one stationary digit. Its neighbour is a visual
      // marker, never an input to bit arithmetic, search or selection.
      const step=trace.unitStep || main.stage;
      root.toggleAttribute('data-initial-gap',active && trace.cycle && step===1);
      if(excel) root.dataset.emptySide=step%2 ? 'before' : 'after';
      else delete root.dataset.emptySide;
      ones.setTraceProgress(active ? trace.unitStep || trace.stage : null,active && trace.cycle);
    }
    function shareView() {
      if(!team.ready) return;
      const state=scale.settings();
      for(const p of panels.slice(1)) p.setView(state);
    }
    function sync(source) {
      shareView();
      const main=scale.settings(), b=bits.settings();
      const sender=panels.find(p=>p.board===source);
      const stage=sender && sender!==ones ? sender.settings().stage : main.stage;
      const msb=sender===trace ? trace.settings().msb : b.msb;
      const mode=main.display==='excel'?'excel':'numbers';
      scale.sync(main.display,stage,msb);
      bits.sync(mode,stage,msb);
      // Sync the trace before its dependent pane, including steps beyond the last split.
      unitTrace.sync(mode,stage,msb,main);
      const {unitStep,cycle}=unitTrace.settings();
      for(const pane of companions) pane.sync(mode,stage,msb,main,unitStep,main.unitTrace && cycle);
      syncOnesProgress();
      if(!b.binary && !bits.searchBox.hidden) {
        if(scale.hasScaleBits()) bits.useScale();
        else bits.toggleSearch(false);
      }
      root.toggleAttribute('data-bits-open',b.binary);
      arrange();
    }
    function save(source) {
      if(!team.ready) return;
      sync(source);
      const s=scale.settings(),b=bits.settings(),o=ones.settings();
      const {binary,serial,padZeros,checker,lift,flow,packed,funnel,crossAxis,msb}=b;
      const state={...s,cycle:unitTrace.settings().cycle,swing:trace.settings().swing,parityMode:parity.settings().parityMode,unitStep:unitTrace.settings().unitStep,lockRows:team.lockRows,topRow:b.topRow,topMode:b.topMode,topCamera:b.topCamera,binary,serial,padZeros,checker,lift,flow,packed,funnel,crossAxis,msb,ones:o.ones,
        oddRows:o.oddRows,byBits:o.byBits,onesStep:o.onesStep,
        widths:weights,folded,alignments:Object.fromEntries(panels.map(p=>[p.board.dataset.pane,p.settings().align]))};
      for(const pane of panels.slice(1)) {
        const {bands,step}=pane.settings();
        state[pane.board.dataset.pane+'View']={bands,step};
      }
      try { localStorage.setItem(key,JSON.stringify(state)); } catch {}
      if(!query) return;
      const url=new URL(location.href),q=url.searchParams;
      for(const [k,v] of Object.entries(viewParams(s))) q.set(k,v);
      for(const role of roles.slice(1)) {
        for(const k of ['n','h','fit','vertical','up']) q.delete(role+'_'+k);
        for(const k of bandKeys) q.set(role+'_'+k,state[role+'View'][k]);
      }
      q.set('lockRows',Number(team.lockRows));
      q.set('mini',Number(folded));
      if(s.building) q.set('build','1');
      else q.delete('build');
      if(s.currentStep>1) q.set('currentStep',s.currentStep);
      else q.delete('currentStep');
      for(const [name,mode] of Object.entries(state.alignments)) {
        if(mode) q.set(name+'_align',mode);
        else q.delete(name+'_align');
      }
      q.set('widths',weights.map(w=>Number(w.toFixed(6))).join(','));
      q.delete('powers');
      if(b.topMode==='volume') q.set('topCamera',b.topCamera);
      else q.delete('topCamera');
      for(const [k,v] of Object.entries({display:s.display,stage:s.stage,trail:+s.trail,swing:+state.swing,cycle:+state.cycle,unitTrace:+s.unitTrace,unitStep:state.unitStep,topRow:b.topRow,topMode:b.topMode,bitParity:+s.bitParity,parityMode:state.parityMode,accumulate:+s.accumulate,binary:+binary,
        serial:+serial,padZeros:+padZeros,checker:+checker,lift:+lift,flow,pack:+packed,funnel:+funnel,cross:+crossAxis,first:msb?'msb':'lsb',
        ones:+o.ones,oddRows:+o.oddRows,byBits:+o.byBits,onesStep:o.onesStep,
        added:+s.added,stair:+s.stair,colors:+s.colors})) q.set(k,v);
      try { history.replaceState(history.state,'',url); } catch {}
    }
    applyRowLock(lockRows);
    team.ready=true;
    sync();
    panels.forEach(p=>p.layout());
    bits.updateHighlights();
    const pattern=bits.searchBox.querySelector('[data-pattern]');
    if(editor){
      mountExcelDepth(root,scale,query,()=>save(scale.board),pattern);
    }else{
      scale.board.querySelector('[data-excel-depth]').onclick=()=>{
        scale.enableExcel();
        save(scale.board);
        const url=depthPageUrl('excel-3d.html');
        try{sessionStorage.setItem(key+'.depthSearch',pattern.value);}catch{}
        location.assign(url);
      };
    }
  }

  const defaultSearchRows=256;
  function initialWithXor(count) {
    const rows=ZZ_INITIAL_ROWS.slice(0,count);
    while(rows.length<count) {
      const previous=rows.at(-1);
      // Each new bit is the XOR of its two neighbours, with zero outside the row.
      let next='';
      for(let i=0;i<=previous.length;i++)
        next+=Number(previous[i-1]||0)^Number(previous[i]||0);
      rows.push(next);
    }
    return rows;
  }

  function mountSequencePicker(pattern,searchNow,saved,searchInput=null) {
    const picker=document.createElement('div');
    picker.className='ls-sequences';
    picker.setAttribute('role','group');
    picker.setAttribute('aria-label','Последовательности Маятника');
    picker.innerHTML=`
      <select aria-label="Последовательность Маятника" title="Выберите последовательность Маятника">
        <option value="serp">Серп · сжатые 90</option>
        <option value="initial">Начальная + XOR</option>
        <option value="fib">Фибоначчи</option>
        <option value="90">Правило 90</option>
        <option value="30">Правило 30</option>
        <option value="60">Правило 60</option>
        <option value="102">Правило 102</option>
        <option value="150">Правило 150</option>
        <option value="custom">Своё правило</option>
        <optgroup label="Серии">
          <option value="1s">11111…</option>
          <option value="0s">00000…</option>
          <option value="alternating">101010…</option>
        </optgroup>
      </select>
      <div data-custom hidden>
        <input type="number" min="0" max="255" value="90" aria-label="Номер правила" title="Правило от 0 до 255">
        <input type="text" inputmode="numeric" value="1" aria-label="Начальная строка" title="Начальная строка из нулей и единиц">
      </div>
      <div class="ls-sequence-actions">
        <label><span>Строк</span><input type="number" min="1" max="2048" required></label>
        <button type="button" title="Заменить содержимое поля выбранной последовательностью и начать поиск">Вставить</button>
      </div>
      <small role="alert" hidden></small>`;
    pattern.before(picker);
    const select=picker.querySelector('select'), custom=picker.querySelector('[data-custom]');
    if(searchInput)select.prepend(new Option('Строки из поиска','search'));
    const [rule,seed,count]=picker.querySelectorAll('input');
    const label=picker.querySelector('label span'), error=picker.querySelector('small');
    const series={'1s':'1','0s':'0',alternating:'10'};
    const lengths={rows:defaultSearchRows,bits:5,...saved?.lengths};
    if(saved) {
      select.value=saved.value;
      rule.value=saved.rule;
      seed.value=saved.seed;
    }
    let unit;
    function configure() {
      if(unit && count.validity.valid) lengths[unit]=count.valueAsNumber;
      count.closest('label').hidden=select.value==='search';
      unit=series[select.value] ? 'bits' : 'rows';
      custom.hidden=select.value!=='custom';
      label.textContent=unit==='bits'?'Бит':'Строк';
      count.max=unit==='bits'?4096:2048;
      count.value=lengths[unit];
      error.hidden=true;
    }
    select.onchange=configure;
    configure();
    picker.querySelector('button').onclick=()=>{
      if(select.value!=='search'&&!count.reportValidity())return;
      const value=select.value, length=count.valueAsNumber;
      let rows;
      try {
        if(value==='search'){
          const text=searchInput.value.trim();
          if(!text)throw Error('Поле поиска пусто. Вставьте строки вручную или выберите последовательность.');
          rows=text.split(/\r?\n/);
        }else if(value==='fib') rows=zzFibonacciRows(length);
        else if(value==='initial') rows=initialWithXor(length);
        else if(series[value]) {
          const word=series[value];
          rows=[word.repeat(Math.ceil(length/word.length)).slice(0,length)];
        } else if(value==='serp') rows=MayatnikSequences.sierpinski(length);
        else rows=MayatnikSequences.elementary({
          rule:value==='custom'?rule.value:value,seed:value==='custom'?seed.value:'1',count:length
        });
      } catch(e) {
        error.textContent=e.message;
        error.hidden=false;
        return;
      }
      error.hidden=true;
      pattern.value=rows.join('\n');
      pattern.setSelectionRange(0,0);
      pattern.scrollTop=pattern.scrollLeft=0;
      searchNow();
      pattern.focus({preventScroll:true});
    };
    return ()=>{
      if(count.validity.valid) lengths[unit]=count.valueAsNumber;
      return {value:select.value,rule:rule.value,seed:seed.value,lengths};
    };
  }

  function lightMatch(el,row,current) {
    el.toggleAttribute('data-hit',!!row);
    el.toggleAttribute('data-current-hit',!!row && row===current);
    if(row) el.style.setProperty('--match',row.color);
    else el.style.removeProperty('--match');
  }

  function cubeFaces(axes,unit) {
    const faces=[];
    for(let j=0;j<3;j++) {
      const normal=axes[j],u=axes[(j+1)%3],v=axes[(j+2)%3];
      if(Math.abs(normal[2])<1e-8) continue;
      const sign=Math.sign(normal[2]);
      const points=[[1,1],[-1,1],[-1,-1],[1,-1]].map(([a,b])=>
        [0,1].map(k=>unit*(sign*normal[k]+a*u[k]+b*v[k])/2));
      faces.push({points,light:[.68,1,.85][j],label:false,weight:Math.abs(normal[2])});
    }
    faces.reduce((a,b)=>a.weight>b.weight?a:b).label=true;
    return faces;
  }

  // Мелкие кубики одного кадра отличаются только окраской. Повторно используем
  // грани и один контур для попадания мышью, сохраняя порядок по глубине.
  function smallCubes(ctx,faces,unit,ratio,points,pick,flat){
    const outline=new Path2D();
    const shapes=faces.map(({points,light})=>{
      const face=new Path2D();
      for(const [x,y] of points)face.lineTo(x,y);
      face.closePath();outline.addPath(face);
      return {face,light};
    });
    const size=2*Math.ceil((unit+1)*ratio);
    const w=ctx.canvas.width,h=ctx.canvas.height;
    const frame=flat?ctx.getImageData(0,0,w,h):ctx.createImageData(w,h),dst=frame.data;
    const tile=document.createElement('canvas');
    tile.width=tile.height=size;
    const g=tile.getContext('2d',{willReadFrequently:true});
    g.lineJoin='round';
    const images=new Map();
    pick.cellAt=(x,y)=>{
      for(let j=points.length-1;j>=0;j--){
        const p=points[j],dx=x-p.px,dy=y-p.py;
        if(Math.abs(dx)<=unit&&Math.abs(dy)<=unit&&ctx.isPointInPath(outline,dx*ratio,dy*ratio))return p;
      }
    };
    function stamp(px,py,fill,stroke,width,alpha){
      // Полупиксельный шаг сохраняет плавность при наклоне.
      const x=Math.round(px*ratio*2),y=Math.round(py*ratio*2);
      const left=(x>>1)-size/2,top=(y>>1)-size/2;
      const key=fill+stroke+width+':'+alpha+':'+(x&1)+(y&1);
      let src=images.get(key);
      if(!src){
        g.resetTransform();g.clearRect(0,0,size,size);
        g.setTransform(ratio,0,0,ratio,(size+(x&1))/2,(size+(y&1))/2);
        g.lineWidth=width;g.strokeStyle=stroke;g.globalAlpha=alpha;
        for(const {face,light} of shapes){
          g.fillStyle=fill;g.fill(face);
          if(light<1){g.fillStyle='rgba(0,8,18,'+(1-light)+')';g.fill(face)}
          g.stroke(face);
        }
        src=g.getImageData(0,0,size,size).data;
        images.set(key,src);
      }
      // Композиция source-over в одном буфере вместо тысяч вызовов drawImage.
      const start=Math.max(0,-left),end=Math.min(size,w-left),bottom=Math.min(size,h-top);
      for(let j=Math.max(0,-top);j<bottom;j++){
        let a=4*(j*size+start),b=4*((j+top)*w+left+start);
        for(let k=start;k<end;k++,a+=4,b+=4){
          const opacity=src[a+3];
          if(!opacity)continue;
          const behind=dst[b+3]*(1-opacity/255),total=opacity+behind;
          for(let c=0;c<3;c++)dst[b+c]=(src[a+c]*opacity+dst[b+c]*behind)/total;
          dst[b+3]=total;
        }
      }
    }
    stamp.finish=()=>ctx.putImageData(frame,0,0);
    return stamp;
  }

  // Нечётный ряд — голубой, чётный — оранжевый. У нуля каждый канал ровно вдвое темнее.
  const rowRGB=[0xfeac72,0x74defe].flatMap(rgb=>[rgb>>1,rgb]);
  const rowPaint=rowRGB.map(rgb=>'#'+rgb.toString(16).padStart(6,'0'));
  const rowFill=(row,bit)=>rowPaint[2*(row&1)+(bit&1)];
  const rowInk=bit=>bit&1?'#081824':'#ffffff';
  const finalRowColor='#ff83db';

  // При наклоне один куб закрывает части нескольких других. Каждый пиксель
  // задаёт луч. Пересекаем его с силуэтом куба один раз, а не с каждой гранью.
  // Простой вид использует тот же контур. Для него нужен только ближний
  // куб, поэтому не накапливаем биты и не рисуем отдельные грани.
  function drawProjection(ctx,points,faces,unit,ratio,pick,highlight,solid=false,rowOffset=null){
    if(!points.length)return;
    const edges=[];
    let tx=0,ty=0,halfWidth=0,halfHeight=0;
    for(const face of faces)for(let j=0;j<4;j++){
      let [x,y]=face.points[j],[u,v]=face.points[(j+1)%4];
      if(face.label){tx+=x/4;ty+=y/4}
      halfWidth=Math.max(halfWidth,Math.abs(x));
      halfHeight=Math.max(halfHeight,Math.abs(y));
      if(y===v)continue;
      if(y>v){[x,u]=[u,x];[y,v]=[v,y]}
      edges.push({x:x*ratio,y:y*ratio,end:v*ratio,slope:(u-x)/(v-y)});
    }
    let left=ctx.canvas.width,top=ctx.canvas.height,right=0,bottom=0;
    for(const p of points){
      left=Math.min(left,Math.floor((p.px-halfWidth)*ratio));
      top=Math.min(top,Math.floor((p.py-halfHeight)*ratio));
      right=Math.max(right,Math.ceil((p.px+halfWidth)*ratio));
      bottom=Math.max(bottom,Math.ceil((p.py+halfHeight)*ratio));
    }
    left=Math.max(0,left);top=Math.max(0,top);
    const w=Math.min(ctx.canvas.width,right)-left,h=Math.min(ctx.canvas.height,bottom)-top;
    if(w<=0||h<=0)return;
    const image=ctx.createImageData(w,h),data=image.data;
    const front=new Uint32Array(w*h),changes=solid?null:new Uint8Array(w*h+1);
    const dy=halfHeight*ratio;
    for(let id=0;id<points.length;id++){
      const p=points[id],cx=p.px*ratio-left,cy=p.py*ratio-top;
      const end=Math.min(h,Math.ceil(cy+dy-.5));
      for(let row=Math.max(0,Math.ceil(cy-dy-.5));row<end;row++){
        const y=row+.5-cy;
        let lo=Infinity,hi=-Infinity;
        for(const e of edges){
          if(y<e.y||y>=e.end)continue;
          const x=cx+e.x+(y-e.y)*e.slope;
          lo=Math.min(lo,x);hi=Math.max(hi,x);
        }
        // Полуоткрытый интервал по центрам пикселей. Соседние кубы
        // не удваивают общий край, два совпавших следа гасят друг друга.
        const a=row*w+Math.max(0,Math.ceil(lo-.5)),b=row*w+Math.min(w,Math.ceil(hi-.5));
        if(a>=b)continue;
        front.fill(id+1,a,b);
        if(changes&&p.bit){changes[a]^=1;changes[b]^=1}
      }
    }
    let bit=0;
    for(let k=0;k<front.length;k++){
      if(changes){bit^=changes[k];changes[k]=bit;}
      const id=front[k];
      if(!id)continue;
      const edge=unit>=5&&(k%w===0||front[k-1]!==id||front[k-w]!==id||
        k%w===w-1||!front[k+1]||!front[k+w]);
      const point=points[id-1];
      const rgb=edge&&point.finalRow?0xff83db:solid?(edge?point.edge:point.rgb):
        rowOffset!==null?(edge?0x081824:rowRGB[2*((point.i+rowOffset)&1)+bit]):point.i===highlight?(edge?0x66e2ff:0x156986):bit?(edge?0x66d4a6:0x155746):(edge?0x3d6175:0x193042);
      data[4*k]=rgb>>16;data[4*k+1]=(rgb>>8)&255;data[4*k+2]=rgb&255;data[4*k+3]=255;
    }
    ctx.putImageData(image,left,top);
    function pixel(x,y){
      const col=Math.floor(x)-left,row=Math.floor(y)-top;
      return col<0||col>=w||row<0||row>=h?-1:row*w+col;
    }
    pick.ray=(x,y)=>{
      const k=pixel(x,y);
      if(!front[k])return null;
      const p=points[front[k]-1];
      return solid?p:{i:p.i,bit:changes[k]};
    };
    if(unit<10)return;
    // Подпись ставим внутри однородной области. У границ доступна подсказка под указателем.
    const radius=Math.min(10,unit*.22)*ratio;
    const anchors=solid?[[0,0],[tx,ty]]:[[tx,ty],[0,0]];
    anchors.push(...faces.filter(f=>!f.label).map(f=>
      f.points.reduce(([a,b],[x,y])=>[a+x/4,b+y/4],[0,0])));
    for(let j=0;j<points.length;j++){
      for(const [ox,oy] of anchors){
        const x=points[j].px+ox,y=points[j].py+oy,k=pixel(x*ratio,y*ratio);
        if(front[k]!==j+1)continue;
        const inside=(a,b)=>{
          const p=pixel(x*ratio+a,y*ratio+b);
          return front[p]===j+1&&(solid||changes[p]===changes[k]);
        };
        if(!inside(radius,0)||!inside(-radius,0)||!inside(0,radius)||!inside(0,-radius))continue;
        ctx.fillStyle=solid?points[j].ink:rowOffset!==null?rowInk(changes[k]):changes[k]?'#d0ffe0':'#bfd4e2';
        ctx.fillText(solid?points[j].digit:String(changes[k]),x,y,unit*.8);
        break;
      }
    }
  }

  // Excel starts in the future +1 column. Even numbers move right on step 1.
  function excelPoint(row,flat,twist) {
    const d=Math.abs(row),sign=Math.sign(-row);
    if(twist&&!flat&&d){
      // Use each number's reached level, not the global slider. The two
      // squares share the edge from (0,0) to (1,0) in the XZ plane.
      const corner=(d-1)%4;
      const x=corner<2?Number(row<0):Number(row>0);
      return {x,z:corner===1||corner===2?sign:0};
    }
    return {x:sign*(flat?d:Math.ceil(d/2))+Number(row>0),z:flat?0:sign*Math.floor(d/2)};
  }
  // Общие координаты для 3D и таблицы витков. Вид сверху: +X вправо, +Z вниз.
  const spiralRing=k=>Math.floor((Math.sqrt(k)+1)/2);
  // В двух зеркальных «Змеях» единица задаёт ось. Первый ход делает число 2.
  const mirroredSnake=kind=>kind==='snakes'||kind==='snakesBack';
  const snakeAxis=(i,kind)=>i===1&&mirroredSnake(kind);
  const moveCount=(i,kind)=>mirroredSnake(kind)?Math.floor(i/2):i;
  const centerValue=(i,k,kind)=>i-k*(mirroredSnake(kind)?2:1);
  function squarePoint(k){
    if(!k)return {x:0,z:0};
    const r=spiralRing(k),d=k-(2*r-1)**2+1;
    const x=d<=2*r?r:d<=4*r?3*r-d:d<=6*r?-r:d-7*r;
    const z=d<=2*r?d-r:d<=4*r?r:d<=6*r?5*r-d:-r;
    return {x,z};
  }
  function spiralPoint(i,k,kind){
    if(kind==='stairs'){
      const {x,z}=squarePoint(k);
      return {x:-x,z:-z};
    }
    if(!k)return {x:0,z:0};
    // Половина периметра за 4r ходов. Вторая ветвь занимает противоположные
    // клетки. Из угла витка идём на одну клетку наружу, затем вдоль края.
    const r=spiralRing(2*k),t=k-2*r*(r-1)-1,side=r%2?1:-1;
    const x=side*(r-Math.max(0,t-2*r+1)),z=side*Math.min(r,1-r+t);
    const sign=kind==='snakes'?-1:1;
    const facing=(i-1)%4<2?1:-1;
    return i%2 ? {x:-facing*x,z:-facing*sign*z} : {x:-facing*z,z:facing*sign*x};
  }
  // Ручной поворот последней пары не должен задевать ни одну из ветвей.
  function snakeBend(i,kind,turn){
    const end=moveCount(i,kind);
    if(!end)return null;
    const a=spiralPoint(i,end-1,kind),b=spiralPoint(i,end,kind);
    const x=a.x-turn*(b.z-a.z),z=a.z+turn*(b.x-a.x);
    for(let k=end-2;k>=0;k--){
      const p=spiralPoint(i,k,kind);
      if((x===p.x&&z===p.z)||(x===-p.x&&z===-p.z))return null;
    }
    return {x,z};
  }
  function depthPageUrl(name){
    const url=new URL(name,location.href);
    url.search=location.search;
    url.hash=location.hash;
    if(revision)url.searchParams.set('v',revision);
    url.searchParams.delete('excel3d');
    url.searchParams.set('display','excel');
    return url;
  }
  function saveDepthParams(q,depth){
    const excelMode=depth.mode();
    if(excelMode)q.set('excelMode',excelMode);
    const layer=depth.spiralLayer();
    if(layer!=null)q.set('excelLayer',layer);
    else q.delete('excelLayer');
    if(depth.showSpiralOnes())q.set('excelOnes','1');
    else if(mirroredSnake(excelMode))q.set('excelOnes','0');
    else q.delete('excelOnes');
    if(excelMode==='split'||excelMode==='right'||excelMode==='down')q.set('excelPhase',depth.phase());
    else q.delete('excelPhase');
    if(excelMode==='twist') q.set('twist','1');
    else q.delete('twist');
    const turn=depth.turn();
    if(turn){
      q.set('excelTurn',turn.index);
      q.set('excelTurns',turn.limit);
    }else{
      q.delete('excelTurn');
      q.delete('excelTurns');
    }
    if(depth.motionEnabled()===false)q.set('excelMoves','0');
    else q.delete('excelMoves');
    const folds=depth.folds();
    if(folds)q.set('excelFold',folds);
    else q.delete('excelFold');
    const winding=depth.winding();
    if(winding)q.set('excelWinding',winding);
    else q.delete('excelWinding');
    depth.saveRows(q);
    const camera=depth.snapshot();
    if(camera)q.set('excelCamera',camera);
  }
  // У отдельной страницы свои число рядов и шаг. Строить семь панелей шкалы здесь не нужно.
  function mountDepthPage(root){
    const query=new URLSearchParams(location.search);
    if(!query.has('excelMode')&&!query.has('twist'))query.set('excelMode','snakes');
    const count=Number(query.get('n'));
    let n=Number.isInteger(count)&&count>=1&&count<=maximum?count:8;
    const maxStage=()=>31-Math.clz32(n+1);
    let stage=clamp(Math.trunc(Number(query.get('stage'))||0),0,maxStage());
    const scale={
      settings:()=>({n,stage}),maxStage,
      setStage(k){stage=clamp(k,0,maxStage())},
      setDepthCount(count){n=count;stage=Math.min(stage,maxStage())},
      excelRow:i=>clamp(branch(i),-stage,stage)
    };
    const pattern={value:query.get('search')||''};
    if(!pattern.value)try{pattern.value=sessionStorage.getItem(key+'.depthSearch')||'';}catch{}
    const save=()=>{
      const url=new URL(location.href),q=url.searchParams;
      q.set('n',n);q.set('stage',stage);
      saveDepthParams(q,depth);
      history.replaceState(history.state,'',url);
    };
    const depth=mountExcelDepth(root,scale,query,save,pattern,true);
  }
  // Строки и позиции с нуля. Цель — первая закрытая строка. Вхождение
  // не пересекает край ряда. Для каждой части поиск начинается снизу заново.
  function* findRowParts(rows,open){
    const target=rows[open];
    if(!target)return [];
    let work=0;
    for(let size=target.length;size>=1;size--){
      if(target.length%size)continue;
      const gap=Number(size===1),words=[],needed=new Map();
      let capacity=0;
      for(let row=open-1;row>=0&&capacity<target.length;row--){
        if(++work%8192===0)yield;
        capacity+=size*Math.floor((rows[row].length+gap)/(size+gap));
      }
      if(capacity<target.length)continue;
      for(let start=0;start<target.length;start+=size){
        const word=target.slice(start,start+size);
        words.push(word);
        needed.set(word,(needed.get(word)||0)+1);
      }
      // Не запускаем перебор, если даже без конкуренции за клетки не хватает
      // вхождений одного слова. Одноразрядные части разделяет хотя бы одна клетка.
      let possible=true;
      for(const [word,count] of needed){
        let left=count;
        for(let row=open-1;row>=0&&left;row--){
          const bits=rows[row];
          for(let col=0;left;col+=size+gap){
            if(++work%8192===0)yield;
            col=bits.indexOf(word,col);
            if(col<0)break;
            if(size===target.length)return [{row,col,size}];
            left--;
          }
        }
        if(left){possible=false;break}
      }
      if(!possible)continue;
      // Первая полная сборка. Если раннее вхождение перекрыло единственное
      // место другой части, возвращаемся и пробуем следующее. Одинаковые
      // части берём в порядке обхода, без перестановок одних и тех же клеток.
      const parts=[],taken=new Map(),last=new Map(),previous=[];
      let row=open-1,col=0;
      while(parts.length<words.length){
        const word=words[parts.length];
        for(;row>=0;row--,col=0){
          const bits=rows[row],mask=taken.get(row);
          while(true){
            if(++work%8192===0)yield;
            col=bits.indexOf(word,col);
            if(col<0||!mask)break;
            const lo=Math.max(0,col-gap);
            const conflict=mask.subarray(lo,col+size+gap).indexOf(1);
            if(conflict<0)break;
            col=lo+conflict+1+gap;
          }
          if(col<0)continue;
          const used=mask||new Uint8Array(bits.length);
          used.fill(1,col,col+size);
          taken.set(row,used);
          const part={row,col,size};
          parts.push(part);
          previous.push(last.get(word));
          last.set(word,part);
          break;
        }
        if(row<0){
          if(!parts.length)break;
          const part=parts.pop();
          row=part.row;col=part.col+1;
          taken.get(row).fill(0,part.col,part.col+size);
          last.set(words[parts.length],previous.pop());
        }else{
          const prior=last.get(words[parts.length]);
          row=prior?.row??open-1;
          col=prior?prior.col+size+gap:0;
        }
      }
      if(parts.length===words.length)return parts;
    }
    return [];
  }
  function mountExcelDepth(root,scale,query,save,matchInput,standalone=false) {
    const panel=document.createElement(standalone?'section':'dialog');
    const isOpen=()=>standalone||panel.open;
    panel.className='ls-depth';
    panel.setAttribute('aria-label','Excel · чередование шагов по X и Z');
    panel.innerHTML=`
      <div class="ls-depth-brand">
          <a href="../index.html" title="Вернуться в Хаб Зеркалиуса">← Хаб</a>
          <button type="button" data-return>← Шкала</button>
          <button type="button" data-depth-reload title="Обновить страницу">Excel · 3D <span>· v0.1344</span></button>
      </div>
      <div class="ls-depth-tools">
        <button type="button" data-unfold-view>← Развёртка</button>
        <div class="ls-window-buttons" role="group" aria-label="Окна"></div>
        <div class="ls-direction ls-count">
          <span data-count-label>Чисел</span>
          <span class="ls-count-stepper">
            <button type="button" data-count-less aria-label="Меньше чисел">◀</button>
            <input data-numbers type="number" min="1" max="65536" step="1" aria-label="Чисел">
            <button type="button" data-count-more aria-label="Больше чисел">▶</button>
          </span>
        </div>
        <div class="ls-direction"><button type="button" data-view="iso">Объём</button>
          <button type="button" data-view="front">Спереди</button>
          <button type="button" data-view="side">Сбоку</button>
          <button type="button" data-view="top">Сверху</button></div>
        <div class="ls-direction" role="group" aria-label="Построение">
          <button type="button" data-depth-mode="all">Все рядом</button>
          <button type="button" data-depth-mode="flat" title="Исходная плоская шкала Excel по X">Исходная</button>
          <button type="button" data-depth-mode="xz">X/Z</button>
          <button type="button" data-depth-mode="twist">Закрутка</button>
          <button type="button" data-depth-mode="parity" title="Чётное число оставляет 0, нечётное — 1">Закрутка 0/1</button>
          <button type="button" data-depth-mode="decrement" title="При выходе число уменьшается на 1. В клетке остаётся бит его чётности">−1</button>
          <button type="button" data-depth-mode="spiral" title="−1 по квадратной спирали · новый виток без перезаписи следа 0/1">Спираль</button>
          <button type="button" data-depth-mode="stairs" title="Одна спираль от −X для всех чисел · конечные нули касаются рёбрами">Лестница</button>
          <button type="button" data-depth-mode="sides" title="Старты по кругу · влево, вперёд, вправо, назад">4 стороны</button>
          <button type="button" data-depth-mode="snakes" title="По одной единице в обе стороны. Первая ветвь начиная с 2 · −Z, +X, +Z, −X. Повороты внутри ряда в обратном порядке">Две змеи · 3-й ряд −Z</button>
          <button type="button" data-depth-mode="snakesBack" title="По одной единице в обе стороны. Первая ветвь начиная с 2 · +Z, +X, −Z, −X. Повороты внутри ряда в обратном порядке">Две змеи · 3-й ряд +Z</button>
          <button type="button" data-depth-mode="manual" title="Настроить выход и повороты отдельно для чётных и нечётных рядов">Вручную</button>
          <button type="button" data-depth-mode="split" title="Нижняя 1 уходит влево, верхний 0 даёт две единицы">Деление 0</button>
          <button type="button" data-depth-mode="right" title="Если прямо над 1 стоит 0, единица уходит вправо, ноль спускается на её место">1 вправо</button>
          <button type="button" data-depth-mode="down" title="При двух единицах нижняя идёт вниз, оставляет 0 и на следующем ходу идёт вправо">1 вниз</button>
          <button type="button" data-depth-mode="chain" title="Прежний захват +1 · 1 → 01 → 011 → 0111">Цепочка</button>
        </div>
        <div class="ls-direction">
          <button type="button" data-motion title="Показать или скрыть строки движения в −1">Ходы −1</button>
          <button type="button" data-trace aria-label="Скрывать следы в освобождённых клетках">След 0</button>
          <button type="button" data-spiral-ones hidden aria-label="Скрывать единицы спирали">1</button>
          <button type="button" data-snake-chess hidden title="Две змеи · шахматки и ходы по виткам">Шахм.</button>
          <button type="button" data-xor-glasses title="Показать XOR битов в 3D. У движущегося числа берётся бит чётности.">XOR</button>
          <button type="button" data-xor-mode>Луч</button>
          <button type="button" data-simple-depth aria-label="Простой вид 3D" title="Простой вид 3D · сплошной цвет без теней и прозрачности">Простой</button></div>
      </div>
      <button type="button" data-fit-depth hidden aria-label="Вписать">⛶</button>
      <div class="ls-depth-body"></div>
      <div class="depth-line ls-depth-player" role="group" aria-label="Плеер">
        <div class="ls-direction"><button type="button" data-back aria-label="Предыдущий шаг">−</button>
          <button type="button" data-play aria-label="Пуск по шагам">▶</button>
          <button type="button" data-next aria-label="Следующий шаг">+</button></div>
        <div class="ls-depth-progress">
          <div class="ls-direction ls-depth-steps" role="group" aria-label="Шаг шкалы"></div>
          <div class="ls-round" inert>
            <input data-turn type="number" min="0" step="1" aria-label="Текущий ход" title="Текущий ход">
            <input data-turn-slider type="range" min="0" step="1" aria-label="Номер хода">
            <output aria-label="Всего ходов" title="Всего ходов"></output>
          </div>
        </div>
      </div>`;
    root.append(panel);
    const get=s=>panel.querySelector(s),steps=get('.ls-depth-steps'),input=get('[data-numbers]');
    const prev=get('[data-back]'),next=get('[data-next]'),play=get('[data-play]'),trace=get('[data-trace]');
    const modeButtons=[...panel.querySelectorAll('[data-depth-mode]')];
    const body=get('.ls-depth-body'),player=get('.ls-depth-player');
    const countSteps=[8,16,32,64,128,256,512,1024];
    const less=get('[data-count-less]'),more=get('[data-count-more]');
    // Боковые кнопки меняют число на один. В поле ↑ и ↓ оставляют переход по ступеням.
    function countTarget(up,byPreset=false){
      const count=input.valueAsNumber;
      if(!byPreset){
        const next=count+(up?1:-1);
        return Number.isInteger(next)&&next>=Number(input.min)&&next<=Number(input.max)?next:undefined;
      }
      const target=up?countSteps.find(n=>n>count):countSteps.findLast(n=>n<count);
      if(!fromBits())return target;
      if(up)return count<sourceRows.length?Math.min(target??sourceRows.length,sourceRows.length):undefined;
      return target??(count>1?1:undefined);
    }
    function syncCount(){
      for(const button of [less,more]){
        const target=countTarget(button===more);
        button.disabled=input.disabled||target===undefined;
        button.title=button.disabled?'':get('[data-count-label]').textContent+' · '+target;
      }
    }
    function stepCount(up,byPreset=false){
      const target=countTarget(up,byPreset);
      if(input.disabled||target===undefined)return;
      input.value=target;
      input.dispatchEvent(new Event('change'));
    }
    less.onclick=()=>stepCount(false);
    more.onclick=()=>stepCount(true);
    input.oninput=syncCount;
    input.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();stepCount(e.key==='ArrowUp',true);
    };
    let playerX=query?.has('excelPlayerX')?clamp(+query.get('excelPlayerX')||0,0,1):null,playerDrag=null;
    const grip=document.createElement('span');
    grip.className='ls-player-grip';
    grip.title='Переместить плеер вдоль нижнего края';
    grip.textContent='⠿';
    player.prepend(grip);
    player.append(grip.cloneNode(true));
    function placePlayer(){
      const width=player.getBoundingClientRect().width;
      const space=Math.max(0,panel.clientWidth-width);
      const area=panel.classList.contains('ls-in-field')?primaryField():panel;
      const rect=area.getBoundingClientRect();
      const x=playerX===null?rect.left+(rect.width-width)/2:space*playerX;
      const left=clamp(x,0,space);
      player.style.left=left+'px';
      if(!sources.hidden){
        const right=flatColumn.getBoundingClientRect().right;
        const overlap=left<right&&left+width>right-showStrip.offsetWidth;
        showStrip.style.bottom=(overlap?player.offsetHeight+2:0)+'px';
        const coversFlat=left<right-showStrip.offsetWidth;
        const slim=flatColumn.classList.contains('ls-slim-flat');
        const inset=coversFlat?player.offsetHeight+2:0;
        finalLine.style.marginBottom=(!slim&&!stripOpen&&builder.hidden?inset:0)+'px';
        flatColumn.style.setProperty('--flat-inset-bottom',(!stripOpen||flatColumn.classList.contains('ls-flat-rail')?inset:0)+'px');
        const overBits=coversFlat&&(slim||numbered||panel.clientWidth<=850);
        slices.style.setProperty('--strip-inset',(overBits?player.offsetHeight+2:0)+'px');
      }
      if(playerDrag)schedule();
      if(!motion.hidden){
        const table=motion.getBoundingClientRect();
        const overlap=left<table.right&&left+width>table.left;
        motion.style.setProperty('--player-overlap',(overlap?player.offsetHeight:0)+'px');
      }
      return space;
    }
    player.addEventListener('pointerdown',e=>{
      if(!e.isPrimary||e.button!==0||e.target.closest('input,button'))return;
      const space=placePlayer();
      if(!space)return;
      playerDrag={id:e.pointerId,x:e.clientX,start:parseFloat(player.style.left)/space,space};
      player.setPointerCapture(e.pointerId);
      e.preventDefault();
    });
    player.addEventListener('pointermove',e=>{
      if(playerDrag?.id!==e.pointerId)return;
      playerX=clamp(playerDrag.start+(e.clientX-playerDrag.x)/playerDrag.space,0,1);
      placePlayer();
    });
    player.addEventListener('lostpointercapture',e=>{
      if(playerDrag?.id!==e.pointerId)return;
      playerDrag=null;save();
    });
    const variants=modeButtons.slice(1).map(button=>({kind:button.dataset.depthMode,title:button.textContent}));
    const short={all:'Все',flat:'Исх.',xz:'X/Z',twist:'Закр.',parity:'Закр. 01',decrement:'−1',
      spiral:'Спираль',stairs:'Лестница',sides:'4 стороны',snakes:'Змеи · 3 −Z',snakesBack:'Змеи · 3 +Z',manual:'Вручную',split:'0→11',right:'1→',down:'1↓',chain:'Цепь'};
    for(const button of modeButtons){
      const full=button.textContent;
      button.title=button.title?full+' · '+button.title:full;
      button.setAttribute('aria-label',full);
      button.textContent=short[button.dataset.depthMode];
    }
    const layout=variants.slice();
    // Keep old excelMode=queue links readable without adding a panel or a button.
    variants.push({kind:'queue',title:'По очереди'});
    const foldOrder=['flat','xz','twist','parity','decrement','split','right','down','spiral','stairs','sides','snakes','chain','snakesBack','manual'];
    const folded=new Set((query?.get('excelFold')||'').split('.').filter(key=>/^[a-z]+(?:\d|1[0-4])$/i.test(key)));
    const switches=modeButtons[0].parentElement;
    switches.className='ls-column-switches';
    body.before(switches);
    function toggleColumn(key){
      if(folded.has(key))folded.delete(key);
      else folded.add(key);
      hover=null;
      refresh();save();
    }
    function titleState(button,label,open){
      button.setAttribute('aria-expanded',String(open));
      button.title=(open?'Свернуть':'Развернуть')+' · '+label;
      button.setAttribute('aria-label',button.title);
    }
    const windowButtons=get('.ls-window-buttons');
    const windowColors=['#74d6ff','#86e5be','#ccadff','#ff94b4','#ffda73','#ffa667','#98da72',
      '#8dabff','#69f1d2','#f4a979','#e2a3f5','#dfdd91','#89badd','#b4e6eb','#e6a39a'];
    const columns=layout.map(({kind,title})=>{
      const section=document.createElement('section');
      section.innerHTML='<button type="button" class="ls-window-title"></button><small></small><canvas role="img"></canvas>';
      section.firstElementChild.onclick=()=>mode==='all'?selectMode(kind):toggleColumn(section.dataset.window);
      const key='all'+foldOrder.indexOf(kind);
      const toggle=modeButtons.find(button=>button.dataset.depthMode===kind);
      toggle.dataset.column=kind;
      toggle.onclick=()=>toggleColumn(key);
      const restore=document.createElement('button');
      restore.type='button';
      restore.onclick=()=>toggleColumn(restore.dataset.reopen);
      windowButtons.append(restore);
      body.append(section);
      return {kind,title,section,key,toggle,restore,
        heading:section.firstElementChild,note:section.querySelector('small'),canvas:section.lastElementChild};
    });
    const canvases=columns.map(col=>col.canvas),views={iso:[-.82,.22],front:[0,0],side:[-Math.PI/2,0],top:[0,Math.PI/2]};
    const turnInput=get('[data-turn]'),slider=get('[data-turn-slider]');
    // Центр бегунка проходит расстояние между крайними засечками.
    let tickKey='';
    function syncTurnScale(){
      if(slider.parentElement.inert)return;
      const max=Number(slider.max)-Number(slider.min),width=slider.getBoundingClientRect().width;
      const key=width+'/'+max;
      if(tickKey===key||!width)return;
      tickKey=key;
      const travel=Math.max(1,width-parseFloat(getComputedStyle(slider).getPropertyValue('--thumb')));
      let stride=1;
      while(max>stride&&travel*stride/max<6)stride*=2;
      slider.style.setProperty('--tick',travel*stride/Math.max(1,max)+'px');
    }
    const initial=query?.get('excelMode');
    let mode=initial==='all'||variants.some(item=>item.kind===initial)?initial:
      query?.has('excelTurn')?'chain':query?.get('twist')==='1'?'twist':query?.get('excel3d')==='1'?'xz':'all';
    const maxTurns=Number(input.max);
    const onesButton=get('[data-spiral-ones]');
    const glasses=get('[data-xor-glasses]'),xorMode=get('[data-xor-mode]');
    const simpleButton=get('[data-simple-depth]');
    let simple=query?.get('excelSimple')==='1';
    simpleButton.onclick=()=>{
      simple=!simple;
      simpleButton.setAttribute('aria-pressed',String(simple));
      schedule();save();
    };
    const xorTip=document.createElement('output');
    xorTip.className='ls-xor-tip';xorTip.hidden=true;panel.append(xorTip);
    let xorOn=['ray','cell'].includes(query?.get('excelXor')),xorRay=query?.get('excelXor')!=='cell';
    glasses.onclick=()=>{xorOn=!xorOn;refresh();save()};
    xorMode.onclick=()=>{xorRay=!xorRay;xorOn=true;refresh();save()};
    let showSpiralOnes=query?.has('excelOnes')?query.get('excelOnes')==='1':mirroredSnake(mode);
    onesButton.onclick=()=>{
      showSpiralOnes=!showSpiralOnes;
      if(showSpiralOnes&&isSpiral(mode))showTrace=true;
      hover=null;refresh();save();
    };
    const savedBits=query?.has('excelBits')||query?.get('excelBuilder')==='1';
    let turn=clamp(Math.trunc(Number(query?.get('excelTurn')??scale.settings().stage)||0),0,savedBits?2*maxTurns+1:maxTurns);
    let turns=clamp(Math.trunc(Number(query?.get('excelTurns'))||scale.settings().n),Math.max(1,turn),maxTurns);
    const isSnake=kind=>kind==='snakes'||kind==='snakesBack'||kind==='manual';
    // Две тройки: направление выхода, обход, смена выхода через два ряда.
    // Направления по часовой стрелке при виде сверху: +X, +Z, −X, −Z.
    const defaultWinding='202302';
    const savedWinding=query?.get('excelWinding')||'';
    const windingValues=Array.from(/^(?:[0-3][01][0-3]){2}$/.test(savedWinding)?savedWinding:defaultWinding,Number);
    const winding=()=>windingValues.join('');
    const manualControls=document.createElement('div');
    manualControls.className='ls-winding';
    body.before(manualControls);
    const manualColumn=columns.find(col=>col.kind==='manual');
    const windingNames=['+X','+Z','−X','−Z'];
    for(const [group,label] of ['Чётные · 2, 4, 6…','Нечётные · 3, 5, 7…'].entries()){
      const line=document.createElement('div');
      line.className='ls-winding-row';
      line.innerHTML='<strong>'+label+'</strong>';
      for(const [field,[caption,choices]] of [
        ['Выход',windingNames],
        ['Закрутка',['↺','↻']],
        ['След. выход',['0°','↻90°','180°','↺90°']]
      ].entries()){
        const slot=group*3+field;
        const block=document.createElement('div');
        block.className='ls-direction';
        block.setAttribute('role','group');
        block.setAttribute('aria-label',label+' · '+caption);
        block.innerHTML='<span>'+caption+'</span>';
        choices.forEach((choice,value)=>{
          const b=document.createElement('button');
          b.type='button';b.textContent=choice;b.dataset.slot=slot;b.dataset.value=value;
          b.title=field===0?'Выход из центра первого ряда группы по '+choice:
            field===1?(value?'По часовой стрелке':'Против часовой стрелки')+' при виде сверху':
            'На сколько повернуть выход следующего ряда этой же группы · '+choice;
          b.setAttribute('aria-label',b.title);
          block.append(b);
        });
        line.append(block);
      }
      manualControls.append(line);
    }
    const resetWinding=document.createElement('button');
    resetWinding.type='button';resetWinding.textContent='Сбросить';
    resetWinding.title='Вернуть начальные направления обеих групп';
    manualControls.append(resetWinding);
    manualControls.onclick=e=>{
      const b=e.target.closest('button');
      if(!b)return;
      if(b===resetWinding)windingValues.splice(0,6,...Array.from(defaultWinding,Number));
      else windingValues[Number(b.dataset.slot)]=Number(b.dataset.value);
      motionKey='';
      refresh();save();
    };
    function refreshWinding(){
      manualControls.hidden=mode!=='manual'&&(mode!=='all'||manualColumn.section.hidden);
      if(manualControls.hidden)return;
      for(const b of manualControls.querySelectorAll('[data-slot]')){
        b.setAttribute('aria-pressed',String(windingValues[b.dataset.slot]===Number(b.dataset.value)));
      }
    }
    const isSpiral=kind=>kind==='spiral'||kind==='stairs'||kind==='sides'||isSnake(kind);
    // В старых ссылках развёртка могла быть свёрнута отдельно от 3D.
    for(const {kind} of variants)if(isSpiral(kind))folded.delete(kind+'0');
    // В «Змеях» ряды начинаются с 1. В URL сохраняем прежние идентификаторы слоёв.
    const rowNumber=(i,kind)=>mirroredSnake(kind)?i:i+1;
    let hasRows=false;
    const rotatable=columns.filter(col=>isSpiral(col.kind));
    const rowAngles=new Map(rotatable.map(col=>[col.kind,new Map()]));
    const bends=new Map(['snakes','snakesBack'].map(kind=>[kind,new Map()]));
    function setBend(kind,i,turn){
      const point=snakeBend(i,kind,turn);
      if(point)bends.get(kind).set(i,{turn,point});
    }
    const savedBends=query?.get('excelBends')||'';
    for(const item of savedBends.split(',')){
      const [kind,row,q]=item.split('.');
      if(bends.has(kind)&&Number.isInteger(+row)&&+row>=2&&+row<=maxTurns+1&&Math.abs(+q)===1)
        setBend(kind,+row-1,+q);
    }
    for(const item of (query?.get('excelRots')||'').split(',')){
      const [kind,row,q]=item.split('.');
      if(Number.isInteger(+row)&&+row>=2&&+row<=maxTurns+1&&(!snakeAxis(+row-1,kind)||query?.has('excelBits'))&&/^[123]$/.test(q))rowAngles.get(kind)?.set(+row-1,+q);
    }
    const [initialKind,initialRow]=(query?.get('excelRow')||'').split('.');
    const unfoldView=get('[data-unfold-view]');
    const savedFlat=query?.get('excelUnfold');
    let unfoldKind=[mode,savedFlat,initialKind].find(isSpiral)||'snakes';
    unfoldView.onclick=()=>{
      folded.delete(unfoldKind+'1');
      motionEnabled=false;
      onlyRow=false;
      tools3d.closePanes();
      selectMode(unfoldKind,true);
    };
    const initialLayer=Number(query?.get('excelLayer')||NaN);
    let onlyRow=Number.isInteger(initialLayer)&&initialLayer>=0;
    let rowKind=initialKind,rowIndex=Number.isInteger(+initialRow)&&+initialRow>0?+initialRow-1:onlyRow?initialLayer:null;
    // Направление среза независимо от камеры башни.
    const slices=document.createElement('div');
    slices.className='ls-strip-panel';slices.hidden=true;
    slices.innerHTML=`
      <div class="ls-slice-divider" role="separator" aria-label="Высота выбранного ряда" aria-orientation="horizontal" tabindex="0"></div>
      <div class="ls-strip-line">
        <div class="ls-strip-scroll" tabindex="0" aria-label="Выбранный ряд развёртки">
          <div><canvas role="img"></canvas></div>
        </div>
      </div>`;
    const stripScroll=slices.querySelector('.ls-strip-scroll'),stripCanvas=stripScroll.querySelector('canvas');
    const slicePanel=document.createElement('div');
    slicePanel.className='ls-row-slices';slicePanel.hidden=true;
    slicePanel.setAttribute('role','region');slicePanel.setAttribute('aria-label','Слой 3D');
    slicePanel.innerHTML=`
      <div class="ls-layer-head"><span></span><button type="button" aria-label="Свернуть слой">−</button></div>
      <div class="ls-slice-pad" role="group" aria-label="Управление срезом">
        <button type="button" data-slice-prev title="На ряд выше" aria-label="На ряд выше">↑</button>
        <button type="button" data-slice-side><b class="ls-slice-label"></b></button>
        <button type="button" data-slice-next title="На ряд ниже" aria-label="На ряд ниже">↓</button>
        <button type="button" data-slice-fit title="Вписать только срез" aria-label="Вписать срез"></button>
        <button type="button" data-slice-depth="xor" title="XOR битов от текущего ряда до края по направлению взгляда" aria-label="XOR вглубь">XOR</button>
        <button type="button" data-slice-depth="ones" title="Количество единиц на каждом луче в десятичной записи" aria-label="Сколько единиц">Σ1</button>
        <button type="button" data-slice-arrows title="Направление раскрытия текущего ряда от центра" aria-label="Стрелки раскрытия">↔</button>
      </div>
      <canvas role="img"></canvas>`;
    panel.append(slicePanel);
    const layerHead=slicePanel.firstElementChild,layerTitle=layerHead.firstElementChild;
    const layerToggle=document.createElement('button');
    layerToggle.type='button';layerToggle.textContent='Слой';layerToggle.dataset.layerToggle='';
    layerToggle.title='Вид выбранного ряда 3D сверху или снизу';
    let layerOpen=query?.get('excelLayerOpen')!=='0',stripOpen=query?.get('excelStripOpen')!=='0';
    const layerPos=(query?.get('excelLayerPos')||'0,1').split(',').map(Number);
    let layerX=clamp(layerPos[0]||0,0,1),layerY=clamp(Number.isFinite(layerPos[1])?layerPos[1]:1,0,1);
    function positionLayer(x,y){
      if(slicePanel.hidden)return;
      const area=canvases[1].getBoundingClientRect();
      const field=panel.classList.contains('ls-in-field');
      const left=area.left+4;
      const top=area.top+4+(field?fieldTools.offsetTop+fieldTools.offsetHeight:0);
      const bottom=Math.min(area.bottom,player.getBoundingClientRect().top)-4;
      const width=Math.max(0,area.width-8),height=Math.max(0,bottom-top);
      const side=Math.min(350,Math.max(220,Math.min(width*.4,height*.53)));
      // На узком поле оставляем доступ к масштабу и плееру под окном слоя.
      const compact=width<260&&panel.clientWidth<=540;
      const room=compact?bottom-get('.depth-scale').getBoundingClientRect().bottom-4:height;
      const narrow=panel.clientWidth<=850&&panel.clientHeight<480;
      const w=Math.min(width,side,narrow?Math.max(132,width/3):width);
      const h=Math.min(height,side+32,Math.max(100,room));
      const dx=width-w,dy=height-h;
      if(x!==undefined){
        if(dx)layerX=clamp((x-left)/dx,0,1);
        if(dy)layerY=clamp((y-top)/dy,0,1);
      }
      Object.assign(slicePanel.style,{width:w+'px',height:h+'px',left:left+dx*layerX+'px',top:top+dy*layerY+'px'});
    }
    layerHead.onpointerdown=e=>{
      if(e.button!==0||!e.isPrimary||e.target.closest('button'))return;
      const r=slicePanel.getBoundingClientRect(),x=e.clientX-r.left,y=e.clientY-r.top;
      layerHead.setPointerCapture(e.pointerId);e.preventDefault();
      layerHead.onpointermove=ev=>{
        if(ev.pointerId===e.pointerId)positionLayer(ev.clientX-x,ev.clientY-y);
      };
    };
    layerHead.onlostpointercapture=()=>{layerHead.onpointermove=null;save()};
    layerHead.lastElementChild.onclick=layerToggle.onclick=()=>{
      layerOpen=slicePanel.hidden;
      if(layerOpen)folded.delete(mode+'1');
      refresh();save();
    };
    // Пользовательские ряды не меняют числа и поиск основной шкалы.
    const sources=document.createElement('div');
    sources.className='ls-flat-sources';
    sources.innerHTML=`<button type="button" data-show-strip title="Развернуть выбранный ряд" aria-label="Развернуть выбранный ряд">
        <svg width="24" height="24" viewBox="0 0 24 24" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="1.7" stroke-linejoin="round">
          <path d="M7 9l5-5 5 5M12 4v8"/><path d="M2 14h20v6H2zM9 14v6m6-6v6"/>
        </svg>
      </button>
      <button type="button" data-seq-reset aria-label="Числряд" title="Основная последовательность 1, 2, 3…">Числ<br>ряд</button>
      <button type="button" data-seq-edit title="Своя последовательность, генератор или строки из поиска">Своя</button>
      <button type="button" data-seq-build title="Построение строк" aria-label="Построение строк">Постр.</button>
      <button type="button" data-bit-numbers aria-label="Показать номера битов" title="Номера битов · сверху сквозной номер, снизу строка и позиция слева. Наведите на бит для подробностей.">№</button>
      <button type="button" data-row-text aria-label="Показать текст рядов" title="Исходные строки серым на фоне поля · без переноса при смене шага">Текстъ</button>
      <button type="button" data-row-colors aria-label="Цвет битов по чётности ряда" title="Цвет по рядам · нечётные голубые, чётные оранжевые. Нули тёмные, единицы яркие.">
        <span aria-hidden="true">0</span><span aria-hidden="true">1</span><span aria-hidden="true">0</span><span aria-hidden="true">1</span>
      </button>`;
    const textToggle=sources.querySelector('[data-row-text]');
    let showRowText=query?.get('excelRowText')==='1';
    textToggle.onclick=()=>{showRowText=!showRowText;refresh();save()};
    const rowColors=sources.querySelector('[data-row-colors]');
    [...rowColors.children].forEach((cell,i)=>{
      cell.style.background=rowFill(i<2?1:2,i);
      cell.style.color=rowInk(i);
    });
    let colorRows=query?.get('excelRowColors')==='1';
    rowColors.onclick=()=>{colorRows=!colorRows;refresh();save()};
    const bitNumbers=sources.querySelector('[data-bit-numbers]');
    let numbered=query?.get('excelBitNumbers')==='1';
    bitNumbers.onclick=()=>{numbered=!numbered;refresh();save()};
    const showStrip=sources.querySelector('[data-show-strip]');
    showStrip.onclick=()=>{stripOpen=!stripOpen;refresh();save()};
    const flatHead=document.createElement('div');
    flatHead.className='ls-flat-heading';
    columns[0].heading.before(flatHead);
    flatHead.append(columns[0].heading,sources);
    const brand=get('.ls-depth-brand'),toolbar=get('.ls-depth-tools');
    get('[data-depth-reload]').onclick=()=>location.reload();
    const editor=document.createElement('dialog');
    editor.className='ls-source-dialog';
    editor.innerHTML=`<strong>Последовательность для «Змей»</strong>
      <textarea aria-label="Свои двоичные строки" spellcheck="false" placeholder="11&#10;010&#10;1000"></textarea>
      <small>Одна строка — один ряд. В чётных строках ось проходит между битами.</small>
      <output role="alert"></output>
      <div class="ls-direction"><button type="button" data-seq-use>Построить</button>
      <button type="button" data-seq-cancel>Отмена</button></div>`;
    panel.append(editor);
    const draft=editor.querySelector('textarea'),warning=editor.querySelector('output');
    mountSequencePicker(draft,()=>{warning.textContent=''},null,matchInput);
    const picker=editor.querySelector('.ls-sequences');
    picker.querySelector('button').title='Вставить последовательность в поле ниже';
    const countRows=picker.querySelector('.ls-sequence-actions input');
    countRows.value=Math.min(2048,scale.settings().n);
    let stripCache='',stripCells=[];
    let sourceRows=null,sourceLimit=0,sourceKey='',previousStep=null;
    function parseSource(value){
      const rows=value.trim().split(/\r?\n/).map(s=>s.replace(/[\s-]/g,'')).filter(Boolean);
      if(!rows.length)throw Error('Вставьте двоичные строки или выберите последовательность.');
      const bad=rows.findIndex(s=>/[^01]/.test(s));
      if(bad>=0)throw Error('Строка '+(bad+1)+' содержит символы кроме 0 и 1.');
      if(rows.length>maxTurns||rows.some(s=>s.length>2*maxTurns+1))throw Error('До '+maxTurns+' рядов и '+(2*maxTurns+1)+' бит в строке.');
      return rows;
    }
    // Число видимых строк меняется независимо от сохранённого текста.
    let sourceCount=0;
    // Плеер задаёт ширину в битах. Переносятся только отображаемые строки.
    let lines=[],owners=[],starts=[],lineWidth=0;
    // Ноль означает полностью открытую последовательность. starts хранит
    // сквозное смещение первого бита каждого ряда, начиная с нуля.
    let openRows=0,wrapBreak=0;
    const visibleRows=()=>openRows||lines.length;
    function wrapBits(){
      if(!fromBits()||lineWidth===turn&&(openRows||!wrapBreak))return;
      const rows=[],ids=[],offsets=[];
      // Граница проходит после последнего открытого бита. Если перенос
      // пересёк её внутри исходной строки, две части переносим отдельно.
      const end=lineWidth&&openRows?starts[openRows]:0;
      const splitAt=lineWidth?end:wrapBreak;
      wrapBreak=0;
      let total=0;
      for(let i=0;i<sourceCount;i++){
        const bits=sourceRows[i];
        function append(lo,hi){
          let width=(hi-lo)%turn||turn;
          for(let start=lo;start<hi;){
            rows.push(bits.slice(start,start+width));
            ids.push(i);offsets.push(total+start);
            start+=width;
            width=turn;
          }
        }
        const cut=splitAt-total;
        if(cut>0&&cut<bits.length&&(bits.length-cut)%turn){
          append(0,cut);append(cut,bits.length);
          wrapBreak=splitAt;
        }else append(0,bits.length);
        total+=bits.length;
      }
      // Находим ряд, содержащий прежний последний бит, включая границы среза.
      function remap(row){
        if(!lineWidth||row==null)return row;
        if(!lines[row-1])return null;
        const after=starts[row-1]+lines[row-1].length;
        let lo=0,hi=offsets.length;
        while(lo<hi){
          const mid=Math.floor((lo+hi)/2);
          if(offsets[mid]<after)lo=mid+1;else hi=mid;
        }
        return lo;
      }
      rowIndex=remap(rowIndex);
      cutEnd=remap(cutEnd);
      if(end)openRows=remap(openRows);
      if(openRows>=rows.length)openRows=0;
      lines=rows;owners=ids;starts=offsets;lineWidth=turn;
      stripCache='';
    }
    function setSourceCount(count){
      sourceCount=sourceRows?clamp(count,1,sourceRows.length):0;
      sourceLimit=0;
      for(let i=0;i<sourceCount;i++)sourceLimit=Math.max(sourceLimit,sourceRows[i].length);
      openRows=wrapBreak=lineWidth=0;lines=[];owners=[];starts=[];
    }
    function setSource(rows,key){
      sourceRows=rows;sourceKey=key;
      stripCache='';
      setSourceCount(rows?.length||0);
    }
    function bitsKey(rows,previous){
      const key=rows.join('.');
      if(key.length<=1800)return key;
      const id=previous?.startsWith('@build-')?previous:(previous===undefined?'@':'@build-')+Date.now().toString(36);
      try{sessionStorage.setItem('ls.bits.'+id,rows.join('\n'));return id}catch{return ''}
    }
    function readBits(key){
      return key.startsWith('@')?sessionStorage.getItem('ls.bits.'+key):key.replaceAll('.','\n');
    }
    const savedSource=query?.get('excelBits');
    if(savedSource)try{
      const text=readBits(savedSource);
      if(text){
        setSource(parseSource(text),savedSource);draft.value=text;
        const count=Number(query.get('excelSourceCount'));
        if(Number.isInteger(count)&&count>0)setSourceCount(count);
      }
    }catch{}
    const fromBits=()=>!!sourceRows&&mirroredSnake(mode);
    const depthSettings=()=>fromBits()?{...scale.settings(),n:visibleRows()}:scale.settings();
    const rowEnd=(i,kind)=>fromBits()?Math.floor((lines[i-1]?.length||0)/2):
      rulesActive()?ruleEnd(i):numberCross()?crossEnd(i):moveCount(i,kind);
    // Все нечётные части раскрываются одновременно. Предыдущий ряд может быть длиннее.
    const maxEnd=(n,kind)=>fromBits()?Math.floor(turn/2):
      rulesActive()?ruleLimit(n):crossEven(n)?Math.max(rowEnd(n,kind),moveCount(n-1,kind)):moveCount(n,kind);
    get('[data-seq-edit]').onclick=()=>{
      stop();warning.textContent='';
      picker.querySelector('small').hidden=true;
      if(!draft.value.trim()&&matchInput.value.trim()){
        draft.value=matchInput.value.trim();
        const select=picker.querySelector('select');
        select.value='search';select.onchange();
      }
      editor.showModal();draft.focus();
    };
    get('[data-seq-cancel]').onclick=()=>editor.close();
    editor.onkeydown=e=>e.stopPropagation();
    editor.oncancel=e=>e.stopPropagation();
    get('[data-seq-use]').onclick=()=>{
      try{
        const rows=parseSource(draft.value);
        leaveBuilder();
        if(!fromBits())previousStep=turn;
        startBits(rows,bitsKey(rows));
        editor.close();refresh();save();
      }catch(e){warning.textContent=e.message}
    };
    function startBits(rows,key){
      setSource(rows,key);
      if(!mirroredSnake(mode))mode='snakes';
      folded.delete(mode+'1');
      rowKind=mode;rowIndex=1;onlyRow=false;cutEnd=null;hover=null;
      zoom=flatZoom=sliceZoom=1;focus=.5;flatPan=slicePanX=slicePanY=0;tools3d.reset();tools3d.clearCut();
      turn=sharedStep=sourceLimit;showSpiralOnes=showTrace=true;
    }
    get('[data-seq-reset]').onclick=()=>{
      if(!fromBits())return;
      leaveBuilder();
      stop();setSource(null,'');turn=sharedStep=previousStep??moveCount(scale.settings().n,mode);
      previousStep=null;onlyRow=false;rowIndex=null;cutEnd=null;tools3d.clearCut();refresh();save();
    };
    const flatColumn=columns[0].section;
    const finalLine=document.createElement('label');
    finalLine.className='ls-final-line';
    finalLine.hidden=true;
    finalLine.innerHTML='<input type="text" readonly spellcheck="false" autocomplete="off"><span></span>';
    const finalText=finalLine.firstElementChild;
    finalText.onmousedown=e=>{if(e.button===0)e.preventDefault()};
    finalText.onclick=()=>{finalText.focus();finalText.select()};
    const boundary=document.createElement('div');
    boundary.className='ls-row-boundary';
    boundary.hidden=true;
    boundary.tabIndex=0;
    boundary.setAttribute('role','slider');
    boundary.setAttribute('aria-label','Последний открытый ряд');
    boundary.setAttribute('aria-orientation','vertical');
    boundary.setAttribute('aria-valuemin','1');
    boundary.title='Тяните вверх, чтобы скрыть ряды, вниз — открыть · ↑ ↓ по одному · двойной щелчок открывает всё';
    flatColumn.append(finalLine,boundary);
    let rowDrag=null,edgeY=0,rowUnit=1;
    function revealRows(count){
      count=clamp(count,1,lines.length);
      const visibleBefore=visibleRows();
      if(count===visibleBefore)return;
      openRows=count===lines.length?0:count;
      if(rowIndex>count)rowIndex=count;
      // Оставляем границу доступной и при увеличенной развёртке.
      const h=canvases[0].clientHeight;
      const y=edgeY+(count-visibleBefore)*rowUnit;
      const target=clamp(y,Math.min(50,h/3),Math.max(h-44,h*2/3));
      if(h)flatPan=boundFlatPan(flatPan+(target-y)/h);
      edgeY=target;
      refresh();
    }
    boundary.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0||rowDrag)return;
      e.preventDefault();e.stopPropagation();stop();
      rowDrag={id:e.pointerId,y:e.clientY,row:visibleRows(),unit:rowUnit};
      boundary.focus({preventScroll:true});
      boundary.setPointerCapture(e.pointerId);
    };
    boundary.onpointermove=e=>{
      if(rowDrag?.id!==e.pointerId)return;
      revealRows(rowDrag.row+Math.round((e.clientY-rowDrag.y)/rowDrag.unit));
    };
    boundary.onlostpointercapture=e=>{
      if(rowDrag?.id!==e.pointerId)return;
      rowDrag=null;save();
    };
    boundary.ondblclick=()=>{stop();revealRows(lines.length);save()};
    boundary.onkeydown=e=>{
      const i=visibleRows();
      const keys={ArrowUp:i-1,ArrowDown:i+1,Home:1,End:lines.length};
      if(!Object.hasOwn(keys,e.key))return;
      e.preventDefault();e.stopPropagation();stop();revealRows(keys[e.key]);save();
    };
    const counter=input.closest('.ls-count'),countSlot=document.createComment('Чисел');
    counter.before(countSlot);
    // В построении изменяется только заготовка. В развёртку попадают подтверждённые ряды.
    const buildToggle=get('[data-seq-build]'),builder=document.createElement('div');
    builder.className='ls-builder';
    builder.hidden=true;
    builder.innerHTML=`<label><span></span><input type="text" inputmode="numeric" autocomplete="off" aria-label="Следующий ряд" title="Введите 0 и 1. Enter добавит ряд" placeholder="01…" spellcheck="false"></label>
      <div>
        <button type="button" data-invert title="Инвертировать биты">Инв.</button>
        <button type="button" data-build-reverse title="Развернуть порядок битов">Рев.</button>
        <button type="button" data-build-left title="Циклический сдвиг на бит влево" aria-label="Сдвиг влево">←</button>
        <button type="button" data-build-right title="Циклический сдвиг на бит вправо" aria-label="Сдвиг вправо">→</button>
        <button type="button" data-append title="Добавить заготовку справа к предыдущему ряду">К<br>пред.</button>
        <button type="button" data-restart title="Вернуть в заготовку последний ряд">↺</button>
        <button type="button" data-delete-row aria-label="Удалить выбранный ряд">−</button>
        <button type="button" data-commit title="Добавить следующий ряд" aria-label="Добавить следующий ряд">+</button>
      </div>
      <output hidden role="alert">Нет места для сохранения. При обновлении построение потеряется.</output>`;
    flatColumn.append(builder,slices);
    const preview=builder.querySelector('input'),appendBits=builder.querySelector('[data-append]');
    const commitBits=builder.querySelector('[data-commit]'),deleteRow=builder.querySelector('[data-delete-row]');
    const invertBits=builder.querySelector('[data-invert]'),reverseBits=builder.querySelector('[data-build-reverse]');
    const shiftLeft=builder.querySelector('[data-build-left]'),shiftRight=builder.querySelector('[data-build-right]');
    preview.maxLength=2*maxTurns+1;
    let built=['0'],buildKey=query?.get('excelBuild')||'',priorSource=null;
    if(buildKey)try{
      const values=readBits(buildKey).split('\n');
      const pending=values.pop();
      if(!/^[01]*$/.test(pending)||pending.length>preview.maxLength)throw Error();
      built=parseSource(values.join('\n'));
      preview.value=pending;
    }catch{buildKey=''}
    function updatePreview(bits){
      if(preview.value!==bits)preview.value=bits;
      builder.querySelector('span').textContent='№'+(built.length+1);
      const tooLong=built.at(-1).length+bits.length>preview.maxLength;
      invertBits.disabled=reverseBits.disabled=!bits;
      shiftLeft.disabled=shiftRight.disabled=bits.length<2;
      appendBits.disabled=!bits||tooLong;
      commitBits.disabled=!bits||built.length>=maxTurns;
      appendBits.title=tooLong?'Предел длины — '+preview.maxLength+' бит':'Добавить заготовку справа к предыдущему ряду';
    }
    updatePreview(buildKey?preview.value:'0');
    preview.oninput=()=>{
      const raw=preview.value,caret=preview.selectionStart;
      const bits=raw.replace(/[^01]/g,'');
      if(raw!==bits){
        const pos=raw.slice(0,caret).replace(/[^01]/g,'').length;
        preview.value=bits;
        preview.setSelectionRange(pos,pos);
      }
      editPreview(bits);
    };
    preview.onkeydown=e=>{
      if(e.key!=='Enter'||e.isComposing)return;
      e.preventDefault();
      if(!e.repeat&&!commitBits.disabled){commitBits.click();preview.select()}
    };
    function editPreview(bits){
      updatePreview(bits);
      buildKey=bitsKey([...built,bits],buildKey);
      builder.querySelector('output').hidden=!!buildKey;
      save();
    }
    function rememberSource(){
      priorSource={rows:sourceRows,key:sourceKey,count:sourceCount,openRows,wrapBreak,turn,row:rowIndex,mode};
    }
    function leaveBuilder(){
      if(!priorSource)return;
      const prev=priorSource;
      priorSource=null;
      setSource(prev.rows,prev.key);
      setSourceCount(prev.count);openRows=prev.openRows;wrapBreak=prev.wrapBreak;
      turn=sharedStep=prev.turn;rowIndex=prev.row;rowKind=mode=prev.mode;
      cutEnd=null;onlyRow=false;hover=null;tools3d.clearCut();
    }
    buildToggle.onclick=()=>{
      stop();
      if(priorSource)leaveBuilder();
      else{
        rememberSource();
        startBits(built,'');
        chessOpen=false;rowIndex=built.length;
      }
      refresh();save();
    };
    invertBits.onclick=()=>editPreview(preview.value.replace(/[01]/g,b=>b==='0'?'1':'0'));
    reverseBits.onclick=()=>editPreview([...preview.value].reverse().join(''));
    shiftLeft.onclick=()=>editPreview(preview.value.slice(1)+preview.value[0]);
    shiftRight.onclick=()=>editPreview(preview.value.at(-1)+preview.value.slice(0,-1));
    appendBits.onclick=()=>editPreview(built.at(-1)+preview.value);
    builder.querySelector('[data-restart]').onclick=()=>editPreview(built.at(-1));
    function applyBuiltRows(selected,bits){
      setSource(built,'');
      rowKind=mode;rowIndex=selected;turn=sharedStep=sourceLimit;
      cutEnd=null;onlyRow=false;hover=null;tools3d.clearCut();
      refresh();editPreview(bits);
    }
    commitBits.onclick=()=>{
      stop();
      built.push(preview.value);
      applyBuiltRows(built.length,preview.value);
    };
    deleteRow.onclick=()=>{
      stop();
      const selected=owners[currentSliceRow(1,lines.length)-1]+1;
      const wasLastCopy=preview.value===built.at(-1);
      built.splice(selected-1,1);
      if(!built.length)built.push('0');
      applyBuiltRows(Math.min(selected,built.length),wasLastCopy?built.at(-1):preview.value);
    };
    const divider=slices.firstElementChild,flipSlice=slicePanel.querySelector('[data-slice-side]');
    const upSlice=slicePanel.querySelector('[data-slice-prev]'),downSlice=slicePanel.querySelector('[data-slice-next]');
    const sliceCanvas=slicePanel.querySelector('canvas'),sliceLabel=slicePanel.querySelector('.ls-slice-label');
    const depthButtons=[...slicePanel.querySelectorAll('[data-slice-depth]')];
    const arrowButton=slicePanel.querySelector('[data-slice-arrows]');
    let sliceDepth=depthButtons.find(b=>b.dataset.sliceDepth===query?.get('excelSliceDepth'))?.dataset.sliceDepth||'';
    let sliceArrows=query?.get('excelSliceArrows')==='1';
    function syncSliceOptions(){
      for(const button of depthButtons)button.setAttribute('aria-pressed',String(sliceDepth===button.dataset.sliceDepth));
      arrowButton.setAttribute('aria-pressed',String(sliceArrows));
    }
    for(const button of depthButtons)button.onclick=()=>{
      sliceDepth=sliceDepth===button.dataset.sliceDepth?'':button.dataset.sliceDepth;
      syncSliceOptions();schedule();save();
    };
    arrowButton.onclick=()=>{sliceArrows=!sliceArrows;syncSliceOptions();schedule();save()};
    syncSliceOptions();
    // Координаты в долях рабочей области относительно её центра.
    // После смены масштаба точка под мышью остаётся на прежнем месте.
    const zoomAt=(pan,at,factor)=>{
      const next=at+(pan-at)*factor;
      return Math.abs(next)<1e-12?0:next;
    };
    const readPan=name=>clamp(Number(query?.get(name))||0,-20,20);
    let slicePanX=readPan('excelSliceX'),slicePanY=readPan('excelSliceY');
    let sliceHit=()=>null;
    let sliceZoom=clamp(Number(query?.get('excelSliceZoom'))||1,.25,20);
    const sliceFit=get('[data-slice-fit]');
    sliceFit.onclick=()=>{sliceZoom=1;slicePanX=slicePanY=0;schedule();save()};
    canvases[0].ondblclick=()=>{
      if(slices.hidden||tools3d.state.locked)return;
      flatZoom=1;flatPan=0;schedule();save();
    };
    sliceCanvas.addEventListener('wheel',e=>{
      if(e.ctrlKey||e.metaKey||!e.deltaY)return;
      e.preventDefault();e.stopPropagation();
      const rect=sliceCanvas.getBoundingClientRect();
      const next=clamp(sliceZoom*(e.deltaY<0?1.2:1/1.2),.25,20);
      slicePanX=zoomAt(slicePanX,(e.clientX-rect.left)/rect.width-.5,next/sliceZoom);
      slicePanY=zoomAt(slicePanY,(e.clientY-rect.top)/rect.height-.5,next/sliceZoom);
      sliceZoom=next;
      schedule();save();
    },{passive:false});
    let flatZoom=clamp(Number(query?.get('excelFlatZoom'))||1,.25,20);
    let flatPan=Number(query?.get('excelFlatPan'))||0,flatHalfHeight=0;
    // Крайние ряды могут дойти до середины окна. Ось X остаётся по центру.
    const boundFlatPan=pan=>clamp(pan,-flatHalfHeight*flatZoom,flatHalfHeight*flatZoom);
    function zoomFlat(from,pan,anchor,next){
      flatZoom=clamp(next,.25,20);
      flatPan=boundFlatPan(zoomAt(pan,anchor,flatZoom/from));
      schedule();
    }
    // Отдельные пропорции для каждого набора видимых полей.
    const layouts=new Map(),dividers=[];
    for(const item of (query?.get('excelWidths')||'').split(';')){
      const [key,raw]=item.split(':');
      if(!raw||!/^[a-z0-9.]+$/i.test(key))continue;
      const widths=raw.split(',').map(Number);
      if(widths.length===key.split('.').length&&widths.every(w=>w>0&&w<1e6))layouts.set(key,widths);
    }
    let flatShare=clamp(Number(query?.get('excelFlatWidth'))||40,16,84);
    let sliceDirection=query?.get('excelSliceView')==='bottom'?-1:1;
    let sliceShare=clamp(+(query?.get('excelSliceHeight')||14),8,75);
    function sizeSlices(value){
      sliceShare=clamp(Math.round(value)||14,8,75);
      slices.style.flexBasis=sliceShare+'%';
      divider.setAttribute('aria-valuenow',String(sliceShare));
      divider.setAttribute('aria-valuemin','8');divider.setAttribute('aria-valuemax','75');
    }
    sizeSlices(sliceShare);
    divider.onpointerdown=e=>{
      if(!e.isPrimary||e.button!==0)return;
      e.preventDefault();divider.setPointerCapture(e.pointerId);
      const y=e.clientY,share=sliceShare,height=flatColumn.clientHeight;
      divider.onpointermove=ev=>{
        if(ev.pointerId===e.pointerId)sizeSlices(share+(y-ev.clientY)*100/height);
      };
    };
    divider.onlostpointercapture=()=>{divider.onpointermove=null;save()};
    divider.ondblclick=()=>{sizeSlices(14);save()};
    divider.onkeydown=e=>{
      if(!['ArrowUp','ArrowDown'].includes(e.key))return;
      e.preventDefault();e.stopPropagation();sizeSlices(sliceShare+(e.key==='ArrowUp'?5:-5));save();
    };
    // Границы включают оба указанных ряда. Первая определяет направление взгляда.
    let cutEnd=query?.has('excelCutEnd')?Number(query.get('excelCutEnd')):null;
    if(!Number.isInteger(cutEnd)||onlyRow)cutEnd=null;
    const rulerButtons=['start','end','close'].map(name=>{
      const b=document.createElement('button');
      b.type='button';b.className='ls-ruler-handle';b.dataset.rulerHandle=name;b.hidden=true;
      flatColumn.append(b);
      return b;
    });
    const [firstArrow,lastArrow,closeArrow]=rulerButtons;
    closeArrow.textContent='×';
    closeArrow.title='Убрать вторую границу выреза';
    closeArrow.setAttribute('aria-label',closeArrow.title);
    const rangeActive=()=>cutEnd!==null&&isSpiral(mode);
    function flipRuler(){
      if(rangeActive()){
        const start=currentSliceRow(Number(mirroredSnake(mode)),depthSettings().n);
        rowIndex=cutEnd;cutEnd=start;rowKind=mode;
      }
      sliceDirection*=-1;
      refresh();save();
    }
    flipSlice.onclick=flipRuler;
    function removeEnd(){
      cutEnd=null;refresh();save();
    }
    closeArrow.onclick=removeEnd;
    function startRange(){
      if(rangeActive())return;
      const first=Number(mirroredSnake(mode)),n=depthSettings().n;
      rowIndex=currentSliceRow(first,n);rowKind=mode;
      if(rowIndex+sliceDirection>n||rowIndex+sliceDirection<first)sliceDirection*=-1;
      cutEnd=clamp(rowIndex+sliceDirection,first,n);
      onlyRow=false;tools3d.clearCut();
      refresh();save();
    }
    function setBoundary(isEnd,i){
      const first=Number(mirroredSnake(mode)),n=depthSettings().n;
      i=clamp(i,first,n);
      if(!isEnd){
        rowIndex=i;rowKind=mode;
      }else cutEnd=i;
      if(rangeActive()&&rowIndex!==cutEnd)sliceDirection=Math.sign(cutEnd-rowIndex);
      refresh();
    }
    let arrowUnit=1;
    for(const b of [firstArrow,lastArrow]){
      let press=null;
      function cancelPress(){
        if(!press)return;
        clearTimeout(press.timer);press=null;
      }
      b.oncontextmenu=e=>e.preventDefault();
      b.onpointerdown=e=>{
        if(!e.isPrimary||e.button!==0||press)return;
        e.preventDefault();e.stopPropagation();
        const first=Number(mirroredSnake(mode)),n=depthSettings().n;
        const p=press={id:e.pointerId,y:e.clientY,end:b===lastArrow,unit:arrowUnit,
          row:b===lastArrow?cutEnd:currentSliceRow(first,n)};
        b.focus({preventScroll:true});b.setPointerCapture(e.pointerId);
        if(!p.end&&!rangeActive())p.timer=setTimeout(()=>{
          if(press!==p)return;
          p.held=true;p.end=true;
          startRange();
        },450);
      };
      b.onpointermove=e=>{
        const p=press;
        if(!p||p.id!==e.pointerId)return;
        const dy=e.clientY-p.y;
        if(!p.moved&&Math.abs(dy)<5)return;
        clearTimeout(p.timer);p.moved=true;
        let delta=Math.round(dy/p.unit);
        if(p.held&&!delta)delta=Math.sign(dy)||sliceDirection;
        setBoundary(p.end,p.row+delta);
      };
      b.onpointerup=e=>{
        const p=press;
        if(!p||e.pointerId!==p.id)return;
        cancelPress();
        if(!p.moved&&!p.held)flipRuler();
        else save();
      };
      b.onlostpointercapture=b.onpointercancel=()=>{if(press){cancelPress();save()}};
      b.onclick=e=>{if(e.detail===0)flipRuler()};
      b.onkeydown=e=>{
        if(e.key==='Insert'||e.shiftKey&&e.key==='Enter'){
          e.preventDefault();startRange();
        }else if(e.key==='ArrowUp'||e.key==='ArrowDown'){
          e.preventDefault();e.stopPropagation();
          const i=b===lastArrow?cutEnd:currentSliceRow(Number(mirroredSnake(mode)),depthSettings().n);
          setBoundary(b===lastArrow,i+(e.key==='ArrowUp'?-1:1));save();
        }
      };
    }
    function rowCut(){
      if(!rangeActive())return null;
      return {axis:1,lo:Math.min(rowIndex,cutEnd),hi:Math.max(rowIndex,cutEnd)};
    }
    function sliceStep(delta){
      const first=Number(mirroredSnake(mode)),n=depthSettings().n;
      selectRow(mode,clamp((rowIndex??first)+delta,first,n));
    }
    upSlice.onclick=()=>sliceStep(-1);
    downSlice.onclick=()=>sliceStep(1);
    sliceCanvas.onpointermove=e=>{
      const cell=sliceHit(e);
      sliceCanvas.style.cursor=cell?'pointer':'default';
      sliceCanvas.title=cell?'Ряд '+rowNumber(cell.row,mode)+' · X '+cell.x+' · Z '+cell.z+' · бит '+cell.digit+
        (sliceDepth?' · единиц '+cell.ones+' · XOR '+(cell.ones%2):''):'';
    };
    sliceCanvas.onclick=e=>{
      const cell=sliceHit(e);
      if(cell)selectRow(mode,cell.row);
    };
    const spiralLayer=()=>onlyRow&&hasRows?rowIndex:null;
    // В одной горизонтальной плоскости A и B — разные концы одной пары.
    // Центр не принадлежит ни одной из ветвей, его показываем один раз.
    const chessToggle=get('[data-snake-chess]');
    const chessPanel=document.createElement('aside');
    chessPanel.className='ls-snake-chess';
    chessPanel.hidden=true;
    chessPanel.setAttribute('aria-label','Шахматки двух змей');
    chessPanel.innerHTML=`
      <div class="ls-chess-head"><strong>✥ Две змеи · шахматки</strong><button type="button" aria-label="Закрыть шахматки" data-chess-close>×</button></div>
      <div class="ls-chess-filter">
        <button data-mask="1" title="Ветвь A · нечётные ряды">A₁</button>
        <button data-mask="2" title="Ветвь A · чётные ряды">A₂</button>
        <button data-mask="4" title="Ветвь B · нечётные ряды">B₁</button>
        <button data-mask="8" title="Ветвь B · чётные ряды">B₂</button>
        <button data-mask="16" title="Центр ряда">Ось</button>
      </div>
      <div class="ls-chess-filter">
        <button data-mask="32" title="Чётная сумма X + Z">X+Z 0</button>
        <button data-mask="64" title="Нечётная сумма X + Z">X+Z 1</button>
        <button data-chess-reset title="Включить все группы">Все</button>
      </div>
      <small>₁ нечётный ряд · ₂ чётный ряд</small>
      <div class="ls-chess-plan"><canvas width="320" height="320" role="img"></canvas><div>
        <strong data-chess-row></strong>
        <output data-chess-step></output>
        <output data-chess-size></output>
        <button data-chess-solo></button>
        <button data-chess-demo title="Показать переход на второй виток в ряду 10">3×3 → 5×5</button>
      </div></div>
      <small data-chess-legend></small>
      <div class="ls-chess-steps"></div>`;
    panel.append(chessPanel);
    const part=k=>chessPanel.querySelector(k);
    const maskButtons=[...chessPanel.querySelectorAll('[data-mask]')];
    const chessCanvas=part('canvas'),planCtx=chessCanvas.getContext('2d');
    const chessColors=['#63dcff','#65e6ae','#ffb45f','#ff8c9e'];
    const branchIndex=(i,k)=>(k<0?2:0)+(i%2?0:1);
    const chessColor=(i,k)=>k?chessColors[branchIndex(i,k)]:'#ffe48c';
    let chessOpen=query?.has('excelChess')||false;
    let chessMask=chessOpen?clamp(parseInt(query.get('excelChess'),10),0,127):127;
    if(!Number.isInteger(chessMask))chessMask=127;
    const chessActive=()=>chessOpen&&mirroredSnake(mode);
    function chessVisible(i,k,p){
      if(!chessActive())return true;
      if(!(chessMask&(k?1<<branchIndex(i,k):16)))return false;
      if((chessMask&96)===96)return true;
      const {x,z}=p||decrementPoint(i,k,false,mode);
      return !!(chessMask&(((x+z)&1)?64:32));
    }
    function changeChess(){
      stripCache='';refresh();save();
    }
    chessToggle.onclick=part('[data-chess-close]').onclick=()=>{
      chessOpen=!chessOpen;
      if(chessOpen)showTrace=showSpiralOnes=true;
      changeChess();
    };
    for(const b of maskButtons){
      const bit=Number(b.dataset.mask);
      if(bit<16)b.style.setProperty('--tone',chessColors[Math.log2(bit)]);
      b.onclick=()=>{chessMask^=bit;changeChess()};
    }
    part('[data-chess-reset]').onclick=()=>{chessMask=127;showTrace=showSpiralOnes=true;changeChess()};
    const demo=part('[data-chess-demo]');
    const solo=part('[data-chess-solo]');
    solo.onclick=()=>{
      if(rowIndex===null||rowKind!==mode){rowKind=mode;rowIndex=currentSliceRow(1,depthSettings().n)}
      onlyRow=!onlyRow;
      if(onlyRow){cutEnd=null;tools3d.clearCut()}
      refresh();save();
    };
    demo.onclick=()=>{
      stop();
      if(depthSettings().n<10)scale.setDepthCount(10);
      cutEnd=null;chessMask=127;showTrace=showSpiralOnes=true;onlyRow=true;rowIndex=10;rowKind=mode;
      folded.delete(mode+'1');tools3d.clearCut();tools3d.refit();stripCache='';
      step(4);
    };
    const pairSteps=Array.from({length:6},(_,k)=>{
      const b=document.createElement('button');b.type='button';b.textContent=k;
      b.title=k?'Показать ход '+k:'До первого хода';
      b.onclick=()=>{stop();step(k)};
      part('.ls-chess-steps').append(b);return b;
    });
    const handle=part('.ls-chess-head');
    handle.onpointerdown=e=>{
      if(e.button||e.target.closest('button'))return;
      const r=chessPanel.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;
      handle.setPointerCapture(e.pointerId);
      handle.onpointermove=ev=>{
        chessPanel.style.setProperty('--chess-left',clamp(ev.clientX-dx,0,Math.max(0,innerWidth-r.width))+'px');
        chessPanel.style.setProperty('--chess-top',clamp(ev.clientY-dy,0,Math.max(0,innerHeight-r.height))+'px');
      };
      handle.onlostpointercapture=()=>{handle.onpointermove=null};
    };
    function syncChess(n){
      chessToggle.hidden=!mirroredSnake(mode);
      chessPanel.hidden=!chessActive();
      chessToggle.setAttribute('aria-pressed',String(chessActive()));
      if(chessPanel.hidden)return;
      part('[data-chess-legend]').textContent=numberCross()?
        'Вид сверху · в клетке показано её значение':'Вид сверху · цифра на ветви — ход';
      for(const b of maskButtons)b.setAttribute('aria-pressed',String(!!(chessMask&Number(b.dataset.mask))));
      demo.hidden=fromBits();
      solo.textContent=onlyRow?'Все ряды':'Только ряд';
      solo.setAttribute('aria-pressed',String(onlyRow));
      const i=currentSliceRow(1,n),end=rowEnd(i,mode),k=Math.min(turn,end);
      for(const [j,b] of pairSteps.entries()){
        b.disabled=fromBits()?j===0||j>sourceLimit:j>maxEnd(n,mode);
        b.title=fromBits()?'Ширина в битах · '+j:j?'Показать ход '+j:'До первого хода';
        b.setAttribute('aria-pressed',String(turn===j));
      }
      const zeros=[];
      const endDistance=pairDistance(i,k);
      const layout=numberCross()&&!rulesActive()?crossStep(i,k):null;
      let r=layout?Math.max(layout.parts-1,layout.pairs*2):spiralRadius(mode,k);
      if(rulesActive()){
        const shape=ruleShape(i,k);
        r=Math.max(shape.x,shape.z);
      }
      if(crossZerosActive())crossZeros(i,n,(_,j,p)=>{zeros.push(p);r=Math.max(r,Math.abs(p.x),Math.abs(p.z))});
      const size=2*r+1;
      part('[data-chess-row]').textContent='Ряд '+i;
      part('[data-chess-step]').textContent=fromBits()?'Битов '+lines[i-1].length+' / '+turn:(numberCross()?'Ход ':'Пар ')+k+' / '+end;
      part('[data-chess-size]').textContent=rulesActive()?
        (ruleShape(i,k).steps.map(s=>s.axis).join(' → ')||'Центр'):crossActive()?'Крест · '+(fromBits()?bitAxis(i):layout?.pairs&&layout.parts>1?'Z → X':i%2?'X':'Z'):'Виток '+r+' · '+size+'×'+size;
      const ctx=planCtx,half=Math.max(2,r),unit=320/(half*2+1);
      ctx.clearRect(0,0,320,320);
      if(unit>=2)for(let y=-half;y<=half;y++)for(let x=-half;x<=half;x++){
        ctx.fillStyle=(x+y)&1?'#183244':'#102331';
        ctx.fillRect((x+half)*unit,(y+half)*unit,unit-1,unit-1);
      }
      ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold '+Math.max(1,Math.floor(unit*.46))+'px monospace';
      const labels=[];
      if(zeros.length){
        ctx.fillStyle='#31576c';
        for(const {x,z} of zeros){
          const u=(x+half)*unit,v=(z+half)*unit;
          ctx.fillRect(u,v,Math.max(1,unit-1),Math.max(1,unit-1));
          if(unit>15){
            ctx.fillStyle='#d4edff';ctx.fillText('0',u+unit/2,v+unit/2);ctx.fillStyle='#31576c';
          }
        }
        labels.push('Нулей по Y '+zeros.length);
      }
      const isTip=j=>rulesActive()?Math.abs(j)%2===1:layout&&layout.parts>1?
        Math.abs(Math.abs(j)%(2*layout.half)-layout.half)===2*layout.pairs:Math.abs(j)===endDistance;
      pairedCells(mode,i,k,showTrace?1:Math.max(1,k),(id,j,trail,value)=>{
        if(!showSpiralOnes&&(trail?value%2===1:value===1))return;
        const p=decrementPoint(id,j,false,mode);
        if(!chessVisible(id,j,p))return;
        const x=(p.x+half)*unit,y=(p.z+half)*unit;
        ctx.fillStyle=chessColor(id,j);
        ctx.globalAlpha=trail ? .76 : 1;
        const gap=unit>=4?1:0;
        ctx.fillRect(x+gap,y+gap,Math.max(1,unit-2*gap),Math.max(1,unit-2*gap));ctx.globalAlpha=1;
        if(unit>=6&&j&&isTip(j)){
          ctx.strokeStyle='#fff';ctx.lineWidth=3;ctx.strokeRect(x+2,y+2,unit-4,unit-4);
        }
        const mark=numberCross()?value:j?Math.abs(j):'·';
        if(unit>15) {ctx.fillStyle='#071722';ctx.fillText(mark,x+unit/2,y+unit/2,unit*.9)}
        if(!j||isTip(j))labels.push((j?j>0?'A':'B':'Ось')+' ('+p.x+', '+p.z+')');
      });
      chessCanvas.setAttribute('aria-label','Ряд '+i+' · ход '+k+' · '+labels.join(' · '));
    }
    function saveRows(q){
      if(cross)q.set('excelCross','1');else q.delete('excelCross');
      const rememberRules=cross||!recursiveCross||ruleOpen||ruleCode()!=='1Z1X';
      if(rememberRules)q.set('excelRules',ruleCode());else q.delete('excelRules');
      if(altRules)q.set('excelAltRules',altRules);else q.delete('excelAltRules');
      if(!recursiveCross)q.set('excelRulesOff','1');else q.delete('excelRulesOff');
      if(compareTurn!==null)q.set('excelCompareTurn',compareTurn);else q.delete('excelCompareTurn');
      if(ruleOpen)q.set('excelRulesOpen','1');else q.delete('excelRulesOpen');
      if(fillCrossY)q.set('excelCrossZeros','1');else q.delete('excelCrossZeros');
      if(bitAxes.join('')!=='XZ')q.set('excelBitAxes',bitAxes.join(''));else q.delete('excelBitAxes');
      if(commonBitAxis)q.set('excelBitCommon',commonBitAxis);else q.delete('excelBitCommon');
      if(singleBits)q.set('excelBitSingle','1');else q.delete('excelBitSingle');
      if(crossSigns[0]<0)q.set('excelOddX','-1');else q.delete('excelOddX');
      if(crossSigns[1]<0)q.set('excelEvenZ','-1');else q.delete('excelEvenZ');
      if(simple)q.set('excelSimple','1');else q.delete('excelSimple');
      if(rangeActive())q.set('excelCutEnd',cutEnd);else q.delete('excelCutEnd');
      if(chessActive())q.set('excelChess',chessMask);else q.delete('excelChess');
      if(docks.size)q.set('excelDock',Array.from(docks,([id,d])=>id+'.'+d.side+Math.round(d.ratio*1000)).join(','));
      else q.delete('excelDock');
      const original=priorSource||{key:sourceKey,rows:sourceRows,count:sourceCount};
      if(original.key)q.set('excelBits',original.key);else q.delete('excelBits');
      if(original.key&&original.count<original.rows.length)q.set('excelSourceCount',original.count);
      else q.delete('excelSourceCount');
      if(buildKey)q.set('excelBuild',buildKey);else q.delete('excelBuild');
      if(priorSource){
        q.set('excelBuilder','1');
        q.set('excelBeforeTurn',priorSource.turn);
      }else{
        q.delete('excelBuilder');q.delete('excelBeforeTurn');
      }
      if(priorSource&&sourceCount<built.length)q.set('excelBuildCount',sourceCount);
      else q.delete('excelBuildCount');
      if(!isSpiral(mode))q.set('excelUnfold',unfoldKind);else q.delete('excelUnfold');
      q.delete('excelFlatX');
      if(playerX!==null)q.set('excelPlayerX',+playerX.toFixed(6));else q.delete('excelPlayerX');
      for(const [key,value] of [['excelSliceX',slicePanX],['excelSliceY',slicePanY]]){
        if(Math.abs(value)>1e-9)q.set(key,value);else q.delete(key);
      }
      if(sliceDepth)q.set('excelSliceDepth',sliceDepth);else q.delete('excelSliceDepth');
      if(sliceArrows)q.set('excelSliceArrows','1');else q.delete('excelSliceArrows');
      if(sliceZoom!==1)q.set('excelSliceZoom',sliceZoom);else q.delete('excelSliceZoom');
      if(flatZoom!==1)q.set('excelFlatZoom',flatZoom);else q.delete('excelFlatZoom');
      if(flatPan)q.set('excelFlatPan',flatPan);else q.delete('excelFlatPan');
      if(layouts.size)q.set('excelWidths',Array.from(layouts,([key,widths])=>key+':'+widths.join(',')).join(';'));
      else q.delete('excelWidths');
      if(flatShare!==40)q.set('excelFlatWidth',flatShare);else q.delete('excelFlatWidth');
      if(sliceDirection<0)q.set('excelSliceView','bottom');else q.delete('excelSliceView');
      if(sliceShare!==14)q.set('excelSliceHeight',sliceShare);else q.delete('excelSliceHeight');
      if(!layerOpen)q.set('excelLayerOpen','0');else q.delete('excelLayerOpen');
      if(openRows)q.set('excelOpenRows',openRows);else q.delete('excelOpenRows');
      if(openRows&&wrapBreak)q.set('excelWrapBreak',wrapBreak);else q.delete('excelWrapBreak');
      if(showRowText)q.set('excelRowText','1');else q.delete('excelRowText');
      if(colorRows)q.set('excelRowColors','1');else q.delete('excelRowColors');
      if(numbered)q.set('excelBitNumbers','1');else q.delete('excelBitNumbers');
      if(!stripOpen)q.set('excelStripOpen','0');else q.delete('excelStripOpen');
      if(layerX!==0||layerY!==1)q.set('excelLayerPos',[+layerX.toFixed(6),+layerY.toFixed(6)].join(','));else q.delete('excelLayerPos');
      tools3d.serialize(q);
      if(xorOn)q.set('excelXor',xorRay?'ray':'cell');
      else q.delete('excelXor');
      const turns=[];
      for(const [kind,angles] of rowAngles)for(const [i,angle] of angles)turns.push(kind+'.'+(i+1)+'.'+angle);
      if(turns.length)q.set('excelRots',turns.join(','));
      else q.delete('excelRots');
      const ends=[];
      for(const [kind,rows] of bends)for(const [i,b] of rows)ends.push(kind+'.'+(i+1)+'.'+b.turn);
      if(ends.length)q.set('excelBends',ends.join(','));
      else q.delete('excelBends');
      if(rowIndex!==null&&hasRows)q.set('excelRow',rowKind+'.'+(rowIndex+1));
      else q.delete('excelRow');
    }
    function selectRow(kind,i){
      rowKind=kind;rowIndex=i;
      if(isSpiral(kind))unfoldKind=kind;
      if(i===null)onlyRow=false;
      hover=null;refresh();save();
      if(i!==null)revealMotionRow(i);
    }
    function syncRowSelection(n){
      const active=rotatable.filter(col=>mode==='all'?!col.section.hidden:col.kind===mode);
      hasRows=!!active.length;
      if(!hasRows)return;
      if(!active.some(col=>col.kind===rowKind))rowKind=active.find(col=>col.kind==='manual')?.kind||active[0].kind;
      const first=Number(mirroredSnake(rowKind));
      if(rowIndex>n){rowIndex=null;onlyRow=false;}
      if(rowIndex!==null)rowIndex=clamp(rowIndex,first,n);
      if(rangeActive()){
        rowIndex=clamp(rowIndex??first,first,n);
        cutEnd=clamp(cutEnd,first,n);
        if(cutEnd!==rowIndex)sliceDirection=Math.sign(cutEnd-rowIndex);
      }
    }
    const subtracts=kind=>kind==='decrement'||isSpiral(kind);
    const useTurns=()=>mode==='all'||mode==='chain'||mode==='queue'||subtracts(mode);
    const pairMode=kind=>kind==='split'||kind==='right'||kind==='down';
    const phaseNames=()=>mode==='down'?['Старт','1 ↓','След 0','1 →','0 ↓']:
      ['До хода','Выход 1',mode==='right'?'0 вниз':'Деление 0'];
    // [идентификатор, X, Y, бит]. Свободная клетка не входит в массив.
    function pairFrames(upper){
      let cells=[[0,0,0,upper],[1,0,1,1]];
      const frames=[cells];
      for(;;){
        const [,x,y]=cells.find(([id])=>id===1);
        const above=cells.find(([,u,v])=>u===x&&v===y-1);
        if(!above)break;
        const down=above[3]===1,tx=x+Number(!down),ty=y+Number(down);
        if(cells.some(([,u,v])=>u===tx&&v===ty))break;
        cells=cells.map(p=>p[0]===1?[1,tx,ty,1]:p);
        frames.push(cells);
        cells=down?[...cells,[cells.length,x,y,0]]:cells.map(p=>p===above?[p[0],x,y,0]:p);
        frames.push(cells);
      }
      return frames;
    }
    const paths={down:pairFrames(1),right:pairFrames(0)};
    const pairEnd=()=>paths[mode]?paths[mode].length-1:2;
    let splitPhase=clamp(Math.trunc(Number(query?.get('excelPhase')??(paths[mode]?0:2))||0),0,pairEnd());
    let transition=null;
    function visiblePhase(){
      if(!transition)return splitPhase;
      const {from,to,start}=transition;
      const t=clamp((performance.now()-start)/(370*Math.abs(to-from)),0,1);
      if(t>=1){transition=null;return to;}
      schedule();
      return from+(to-from)*t;
    }
    function pairAt(kind,phase){
      const frames=paths[kind],lo=Math.floor(phase),t=phase-lo;
      if(!t)return frames[lo];
      // Между фазами смещаются только существующие кубики. След возникает в конце фазы.
      return frames[lo].map(([id,x,y,bit])=>{
        const [,u,v]=frames[lo+1].find(p=>p[0]===id);
        return [id,x+(u-x)*t,y+(v-y)*t,bit];
      });
    }
    const currentStep=()=>pairMode(mode)?splitPhase:useTurns()?turn:scale.settings().stage;
    const firstStep=()=>fromBits()?1:0;
    const lastStep=()=>fromBits()?sourceLimit:pairMode(mode)?pairEnd():mode==='chain'?turns:useTurns()?maxEnd(scale.settings().n,mode):scale.maxStage();
    const chainBit=i=>turn>0&&i===0?'0':'1';
    const queueX=i=>i>0&&i<=turn?(i%2?-1:1):0;
    // Четыре входа на широкую спираль. Пятый шаг всех длинных путей — (2,1).
    // До этой точки используем только соседние клетки внутри первого витка.
    const entriesXZ=[
      [[0,-1],[1,-1],[1,0],[1,1],[2,1]],
      [[-1,0],[-1,1],[0,1],[1,1],[2,1]],
      [[0,1],[1,1],[1,2],[2,2],[2,1]],
      [[1,0],[1,1],[1,2],[2,2],[2,1]]
    ];
    // Короткие ряды заканчиваются до общего входа.
    const shortXZ=[null,null,[[0,1],[-1,1]],[[1,0],[1,1],[0,1]]];
    function widePoint(i,k){
      if(k<=5){
        const [x,z]=(shortXZ[i]||entriesXZ[i%4])[k-1];
        return {x,z};
      }
      // Два участка длины 2p+1. Предыдущие пары занимают 2p² шагов.
      const p=Math.floor(Math.sqrt((k-1)/2)),sign=p%2?-1:1;
      const t=k-2*p*p,len=2*p+1;
      return {x:sign*(p-Math.min(t,len)),z:sign*(Math.max(0,t-len)-p)};
    }
    function manualPoint(i,k){
      const {x,z}=squarePoint(k);
      // Число 1 стоит во втором видимом ряду. Один ряд группы на каждые два числа.
      const slot=i%2?0:3;
      const direction=(windingValues[slot]+Math.floor((i-1)/2)*windingValues[slot+2])%4;
      const side=windingValues[slot+1]?z:-z;
      switch(direction){
        case 0:return {x,z:side};
        case 1:return {x:-side,z:x};
        case 2:return {x:-x,z:-side};
        case 3:return {x:side,z:-x};
      }
    }
    // В кресте номер ряда выбирает ось, знак шага — сторону центра.
    let cross=query?.get('excelCross')==='1';
    let fillCrossY=query?.get('excelCrossZeros')==='1';
    const crossSigns=[query?.get('excelOddX')==='-1'?-1:1,query?.get('excelEvenZ')==='-1'?-1:1];
    const crossActive=()=>cross&&mirroredSnake(mode);
    const crossZerosActive=()=>crossActive()&&fillCrossY;
    const numberCross=()=>crossActive()&&!fromBits();
    // В «Своя» чётность берём со шкалы после переноса. Порядок осей как у crossSigns.
    const bitAxes=[...(/^[XYZ]{2}$/.test(query?.get('excelBitAxes'))?query.get('excelBitAxes'):'XZ')];
    let commonBitAxis=/^[XYZ]$/.test(query?.get('excelBitCommon'))?query.get('excelBitCommon'):'';
    let singleBits=query?.get('excelBitSingle')==='1';
    const bitAxis=i=>singleBits?(commonBitAxis||bitAxes[0]):bitAxes[1-i%2];
    const verticalBits=()=>crossActive()&&fromBits()&&turn>1&&(bitAxis(1)==='Y'||bitAxis(2)==='Y');
    const crossEven=i=>numberCross()&&i>0&&i%2===0;
    // На одном уровне все концы равны. Значения 0 и 1 больше не делятся.
    // Два равных конца и один бит дают единственное решение n = 2q + b.
    const readRules=key=>/^([01])([XYZ])([01])([XYZ])$/.exec(query?.get(key)||'');
    const savedRules=readRules('excelRules');
    // До 0.1336 обычный крест с закрытой панелью сохранялся без excelRules.
    const oldVersion=Number(query?.get('v'));
    const legacyCross=cross&&!savedRules&&oldVersion>0&&oldVersion<=1335&&query?.has('excelTurn');
    let recursiveCross=!legacyCross&&query?.get('excelRulesOff')!=='1',ruleOpen=query?.get('excelRulesOpen')==='1';
    const otherTurn=query?.get('excelCompareTurn');
    let compareTurn=/^\d+$/.test(otherTurn)&&Number.isSafeInteger(+otherTurn)?+otherTurn:null;
    const ruleAxes=[savedRules?.[2]||'Z',savedRules?.[4]||'X'];
    const ruleOn=[savedRules?.[1]!=='0',savedRules?.[3]!=='0'];
    const oneAxis=()=>ruleAxes[0]===ruleAxes[1];
    // Обе рекурсивные схемы используют один ход, но помнят свои оси и галочки.
    const alt=readRules('excelAltRules');
    let altRules=alt&&(alt[2]===alt[4])!==oneAxis()?alt[0]:null;
    const rulesActive=()=>numberCross()&&recursiveCross;
    const ruleCode=()=>Number(ruleOn[0])+ruleAxes[0]+Number(ruleOn[1])+ruleAxes[1];
    const ruleTitle=()=>ruleOn.map((on,p)=>on?(p?'Неч. 1 · ':'Чёт. 0 · ')+ruleAxes[p]:'').filter(Boolean).join(' / ')||'Деление выключено';
    function ruleEnd(i){
      let k=0;
      while(i>1&&ruleOn[i%2]){i=Math.floor(i/2);k++}
      return k;
    }
    // Для d ходов минимальное число начинается с 1 и содержит d разрешённых битов.
    function ruleLimit(n){
      let k=0;
      if(ruleOn.some(Boolean))for(let i=1;(i=i*2+Number(!ruleOn[0]))<=n;)k++;
      return k;
    }
    // Нечётные позиции — концы ветвей. Между ними остались биты предыдущих делений.
    function ruleDigit(i,d,j){
      if(!d||j%2)return i>>d;
      const level=j?d-splitCount(Math.abs(j)):0;
      return (i>>level)&1;
    }
    // Оставляем место под оба поддерева только на оси данного деления.
    // При повторе оси шаг удваивается, при смене оси другие координаты сохраняются.
    const shapes=new Map();
    function ruleShape(i,d){
      const code=(1<<d)|(i&((1<<d)-1));
      if(shapes.has(code))return shapes.get(code);
      const sizes={X:1,Y:1,Z:1},steps=[];
      for(let level=d-1;level>=0;level--){
        const parity=(i>>level)&1,axis=ruleAxes[parity];
        steps[level]={axis,delta:sizes[axis]*crossSigns[1-parity]};
        sizes[axis]*=2;
      }
      const shape={steps,radius:(1<<d)-1,x:sizes.X-1,y:sizes.Y-1,z:sizes.Z-1};
      shapes.set(code,shape);
      return shape;
    }
    function rulePoint(i,j){
      const d=Math.min(turn,ruleEnd(i)),{steps}=ruleShape(i,d);
      const p={x:0,y:0,z:0};
      for(let level=0;j&&level<d;level++){
        const sign=Math.sign(j),{axis,delta}=steps[level];
        p[axis.toLowerCase()]+=sign*delta;
        j-=sign*(1<<(d-1-level));
      }
      return p;
    }
    // Каждому исходному ряду выделяем собственный диапазон Y без наложений.
    let lastStack=null;
    function ruleStack(n,k,bitRows=null){
      if(lastStack?.n===n&&lastStack.k===k&&lastStack.bitRows===bitRows)return lastStack;
      const centers=new Int32Array(n+1),heights=new Int32Array(n+1);
      let height=0,flat=0,reach=0;
      for(let i=1;i<=n;i++){
        let half;
        if(bitRows){
          // У чётной длины в центре остаётся одна пустая клетка.
          half=bitAxis(i)==='Y'?Math.floor(bitRows[i-1].length/2):0;
        }else{
          const shape=ruleShape(i,Math.min(k,ruleEnd(i)));
          half=shape.y;
          flat=Math.max(flat,shape.radius);
          reach=Math.max(reach,shape.x,shape.z);
        }
        centers[i]=height+half+1;
        heights[i]=half;
        height+=2*half+1;
      }
      return lastStack={n,k,bitRows,centers,heights,height,flat,reach};
    }
    function ruleCells(i,d,emit,ones=true,trace=showTrace){
      const r=(1<<d)-1;
      for(let j=-r;j<=r;j++){
        const trail=j!==0&&!(j&1),value=ruleDigit(i,d,j);
        if(trail&&!trace||!ones&&value===1)continue;
        emit(i,j,trail,value);
      }
    }
    function ruleText(i,d,mark){
      const r=(1<<d)-1,out=[];
      for(let j=-r;j<=r;j++){
        const value=ruleDigit(i,d,j);
        if(value>1)out.push('<strong>'+value+'</strong>');
        else if(j===0&&value===0&&mark)out.push('<strong data-common-zero>0</strong>');
        else out.push(value);
      }
      return out.join('');
    }

    // Для дополнительных нулей учитываем и внутренние уровни Y, и соседние ряды.
    function ruleZeros(i,n,emit){
      const bits=fromBits();
      const {centers,heights}=ruleStack(n,turn,bits?lines:null);
      const center=i===0?0:i>n?centers[n]+heights[n]+1:centers[i],half=heights[i]||0;
      const used=new Set(),extra=new Map();
      for(let id=Math.max(1,i-1);id<=Math.min(n,i+1);id++){
        const visit=(_,j,trail,value)=>{
          const p=decrementPoint(id,j,false,mode),y=centers[id]+p.y-center;
          if(id===i)used.add([p.x,y,p.z].join());
          if(value!==1||!chessVisible(id,j,p))return;
          for(const dest of [y-1,y+1])if(Math.abs(dest)<=half){
            extra.set([p.x,dest,p.z].join(),{x:p.x,y:dest,z:p.z});
          }
        };
        if(bits)pairedCells(mode,id,rowEnd(id,mode),1,visit);
        else ruleCells(id,Math.min(turn,ruleEnd(id)),visit);
      }
      for(const [key,p] of extra)if(!used.has(key))emit(i,0,p);
    }
    // Каждый ход делит все чётные части по Z, затем нечётные выпускают пары по X.
    // Число делений равно количеству конечных нулей в двоичной записи.
    const splitCount=i=>i?31-Math.clz32(i&-i):0;
    const crossEnd=i=>splitCount(i)+Math.floor(i/(i&-i||1)/2);
    function crossStep(i,k){
      const splits=Math.min(k,splitCount(i)),parts=2**splits,pairs=k-splits;
      const value=i/parts-2*pairs;
      // Плоская ветвь занимает 4*pairs+1 клеток. Между ветвями ровно один 0.
      const half=2*pairs+1;
      return {splits,parts,pairs,value,half,radius:parts*half-1};
    }
    const pairDistance=(i,k)=>rulesActive()?(1<<k)-1:numberCross()?crossStep(i,k).radius:k;
    // Для каждого возможного числа ветвей достаточно самого большого ряда этого типа.
    function crossReach(n,k,flat=false){
      if(rulesActive()){
        const stack=ruleStack(n,k);
        return flat?stack.flat:stack.reach;
      }
      let reach=0;
      for(let p=1;p<=n;p*=2){
        const q=Math.floor(n/p),i=p*(q-(q%2===0?1:0));
        const {parts,pairs,radius}=crossStep(i,Math.min(k,crossEnd(i)));
        reach=Math.max(reach,flat?radius:Math.max(parts-1,2*pairs));
      }
      return reach;
    }
    const spiralRadius=(kind,k)=>crossActive()?(numberCross()?2*k:k):kind==='sides'?Math.ceil(Math.sqrt(k/2)):spiralRing(mirroredSnake(kind)?2*k:k);
    function decrementPoint(i,k,flat,kind){
      if(!flat&&rulesActive())return rulePoint(i,k);
      // Кратные half чётные позиции — разделители на Z. Остальные лежат
      // на ветви с нечётной координатой Z и симметричны относительно X=0.
      if(!flat&&k&&crossEven(i)){
        const pairs=Math.min(Math.floor(i/(i&-i)/2),Math.max(0,turn-splitCount(i)));
        const half=2*pairs+1,offset=Math.abs(k)%(2*half);
        const z=Math.sign(k)*(2*Math.floor(Math.abs(k)/(2*half))+Number(offset!==0));
        return {x:(k-z*half)*crossSigns[0],z:z*crossSigns[1]};
      }
      if(!flat&&crossActive()){
        const axis=fromBits()?bitAxis(i):i%2?'X':'Z';
        const d=k*crossSigns[1-i%2];
        return {x:axis==='X'?d:0,y:axis==='Y'?d:0,z:axis==='Z'?d:0};
      }
      if(k<0){
        const p=decrementPoint(i,-k,flat,kind);
        return {x:-p.x,z:-p.z};
      }
      const p=(!flat&&!fromBits()&&k===moveCount(i,kind)&&bends.get(kind)?.get(i)?.point)||basePoint(i,k,flat,kind);
      if(flat||!k)return p;
      switch(rowAngles.get(kind)?.get(i)){
        case 1:return {x:-p.z,z:p.x};
        case 2:return {x:-p.x,z:-p.z};
        case 3:return {x:p.z,z:-p.x};
        default:return p;
      }
    }
    function basePoint(i,k,flat,kind){
      const side=i%2?-1:1;
      if(flat&&fromBits())return {x:k-(lines[i-1].length%2?0:.5),z:0};
      if(flat)return {x:side*k,z:0};
      if(isSpiral(kind)&&k){
        if(kind==='sides')return widePoint(i,k);
        if(kind==='manual')return manualPoint(i,k);
        if(kind==='stairs'||isSnake(kind))return spiralPoint(i,k,kind);
        const {x,z}=squarePoint(k);
        return {x:side*x,z:side*z};
      }
      const corner=k%4;
      return {x:corner===1||corner===2?side:0,z:corner>=2?side:0};
    }
    const twisted=kind=>kind==='twist'||kind==='parity';
    const rowAt=(i,stage)=>mode==='all'?clamp(branch(i||2),-stage,stage):scale.excelRow(i||2);
    const kindAt=index=>mode==='all'?columns[index].kind:mode;
    function fieldTrack(weight,index,manual=false){
      // При ручном сдвиге оставляем место только для шкалы номеров.
      const min=index===0&&isSpiral(mode)?(manual?'var(--depth-square)':'min(var(--brand-width),74%)'):'0';
      return 'minmax('+min+','+weight+'fr)';
    }
    function describeColumns(n,stage,limit){
      const all=mode==='all',split=pairMode(mode),phases=phaseNames();
      const unfolded=isSpiral(mode);
      sources.hidden=!unfolded;
      textToggle.hidden=!fromBits();
      textToggle.setAttribute('aria-pressed',String(showRowText));
      finalLine.hidden=!unfolded;
      boundary.hidden=!fromBits()||lines.length<2;
      if(!boundary.hidden){
        boundary.setAttribute('aria-valuemax',lines.length);
        boundary.setAttribute('aria-valuenow',n);
        boundary.setAttribute('aria-valuetext','Открыто '+n+' из '+lines.length);
      }
      if(unfolded)syncFinalLine(n);
      bitNumbers.setAttribute('aria-pressed',String(numbered));
      rowColors.setAttribute('aria-pressed',String(colorRows));
      if(unfolded&&counter.parentElement!==flatHead)flatHead.append(counter);
      if(!unfolded&&counter.parentElement!==toolbar)countSlot.after(counter);
      windowButtons.classList.toggle("many",all);
      flatHead.classList.toggle('with-sources',!sources.hidden);
      if(isSpiral(mode))unfoldKind=mode;
      unfoldView.hidden=isSpiral(mode);
      unfoldView.title='Открыть развёртку и 3D · '+short[unfoldKind];
      get('[data-seq-reset]').setAttribute('aria-pressed',String(!fromBits()));
      get('[data-seq-edit]').setAttribute('aria-pressed',String(fromBits()&&!priorSource));
      builder.hidden=!priorSource||!fromBits();
      buildToggle.setAttribute('aria-pressed',String(!builder.hidden));
      slices.hidden=!unfolded;
      if(!unfolded)for(const b of rulerButtons)b.hidden=true;
      slices.classList.toggle('ls-strip-closed',!stripOpen);
      showStrip.setAttribute('aria-expanded',String(stripOpen));
      showStrip.title=stripOpen?'Свернуть выбранный ряд':'Развернуть выбранный ряд';
      showStrip.setAttribute('aria-label',showStrip.title);
      syncCross();
      layerToggle.hidden=!isSpiral(mode);
      slicePanel.hidden=layerToggle.hidden||!layerOpen||folded.has(mode+'1');
      layerToggle.setAttribute('aria-expanded',String(!slicePanel.hidden));
      layerToggle.setAttribute('aria-pressed',String(!slicePanel.hidden));
      switches.hidden=!all;
      body.classList.toggle('ls-depth-all',all);
      body.classList.toggle('ls-depth-flat',mode==='flat');
      body.classList.toggle('ls-depth-split',split);
      const tracks=[];
      for(const [index,col] of columns.entries()){
        const key=all?col.key:mode+index;
        const open=!folded.has(key);
        if(all){
          col.toggle.setAttribute('aria-pressed',String(open));
          col.toggle.title=(open?'Скрыть':'Показать')+' · '+col.title;
        }

        const present=all||index<(split?3:mode==='flat'?1:2);
        col.section.hidden=!present||!open;
        col.canvas.hidden=col.section.hidden;
        col.heading.hidden=!all;
        col.restore.hidden=!present||(unfolded&&index===0);
        col.section.classList.toggle('ls-phase-current',split&&index===(paths[mode]?1:splitPhase));
        if(!present)continue;
        const kind=kindAt(index);
        const title=crossActive()?'Крест':all?col.title:variants.find(item=>item.kind===kind).title;
        const label=paths[mode]?['Старт','Ход','Итог'][index]:split?phases[index]:kind==='flat'?'Исходная · X':all?title:index===0?'Excel · X':'3D · '+title;
        col.section.dataset.window=key;
        const tint=windowColors[index];
        col.section.style.setProperty('--window-color',tint);
        col.toggle.style.setProperty('--window-color',tint);
        const name=crossActive()&&index?'3D · Крест':all?short[kind]:split?label:index?'3D · '+(short[kind]||title):'Исх. X';
        col.restore.dataset.reopen=key;
        if(col.restore.textContent!==name)col.restore.textContent=name;
        col.restore.style.setProperty('--window-color',tint);
        col.restore.setAttribute('aria-pressed',String(open));
        titleState(col.restore,name,open);
        if(!open)continue;
        const share=isSpiral(mode)?flatShare:40;
        const weight=all||split||mode==='flat'?1:index===0?share/20:(100-share)/20;
        tracks.push(fieldTrack(weight,index));
        col.heading.textContent=all?short[kind]:split?label:kind==='flat'||index===0?'Исх. X':'3D · '+(short[kind]||title);
        if(all){
          col.heading.removeAttribute('aria-expanded');
          col.heading.title='Открыть отдельно · '+title;
          col.heading.setAttribute('aria-label',col.heading.title);
        }
        col.canvas.setAttribute('aria-label',index===0&&unfolded?'Развёртка':label);
        col.note.hidden=!open||(!all&&!split);
        if(split){
          const notes=mode==='down'?['1 над 1',Math.ceil(splitPhase/2)+' / 2 · '+phases[splitPhase],'Внизу 0 и 1']:
            mode==='right'?['0 над 1',phases[splitPhase],'Сверху пусто']:['0 над 1','1 ушла влево','Две новые 1'];
          col.note.textContent=notes[index];
          continue;
        }
        if(!all)continue;

        if(pairMode(kind)){
          const count=kind==='down'?2:1;
          col.note.textContent='Ход '+Math.min(turn,count)+' / '+count+(turn>=count?' · готово':'');
          continue;
        }
        const perTurn=subtracts(kind)||kind==='chain';
        const total=perTurn?moveCount(n,kind):limit;
        const reached=perTurn?Math.min(turn,total):stage;
        col.note.textContent=(perTurn?'Ход ':'Шаг ')+reached+' / '+total+(turn>=total?' · готово':'');
      }
      const selectedAll=tracks.length===columns.length;
      modeButtons[0].setAttribute('aria-pressed',String(selectedAll));
      modeButtons[0].title=selectedAll?'Снять все галочки':'Показать все столбцы';
      body.classList.toggle('ls-no-columns',!tracks.length);
      body.style.setProperty('--depth-tracks',tracks.join(' ')||'minmax(0,1fr)');
    }
    const [a,b,q,t,f]=String(query?.get('excelCamera')||'').split(',').map(Number);
    let [yaw,pitch]=Number.isFinite(a)&&Number.isFinite(b)?[a,clamp(b,-Math.PI/2,Math.PI/2)]:views.iso;
    const minZoom=.1,maxZoom=20;
    let zoom=q>=minZoom&&q<=maxZoom?q:1,showTrace=mode==='stairs'?t===1:t!==0,focus=f>=0&&f<=1?f:.5,hover=null,drag=null,frame=0,timer=0;
    if(zoom<1)focus=.5;
    // Пример с лестницей открывается только с концами. Не меняем след в других режимах.
    let otherTrace=mode==='stairs';
    const motionButton=get('[data-motion]');
    const motion=document.createElement('aside');
    motion.className='ls-motion';
    motion.innerHTML='<div class="ls-motion-title">'+
      '<span>Направление · след · результат</span>'+
      '<div class="ls-m-jump" hidden><button type="button" data-m-start title="К началу таблицы">↖</button>'+
      '<label>К числу <input type="number" min="1" step="1" aria-label="Число в таблице ходов"></label>'+
      '<button type="button" data-m-go title="Перейти к последнему ходу числа">↵</button></div></div>'+
      '<div class="ls-motion-scroll" tabindex="0" aria-label="Ходы каждого числа">'+
      '<div class="ls-motion-grid" role="table" aria-label="Движение чисел до нуля"></div></div>';
    const vacant=document.createElement('div');
    vacant.className='ls-vacant';
    vacant.dataset.window='empty';
    vacant.hidden=true;
    body.append(motion,vacant);
    motionButton.textContent='Ходы';
    motionButton.setAttribute('aria-label','Ходы −1');
    const viewport=motion.querySelector('.ls-motion-scroll'),grid=viewport.firstElementChild;
    let motionEnabled=query?.get('excelMoves')!=='0';
    let motionKey='',motionCount=0,followTurn=false;
    const jump=motion.querySelector('.ls-m-jump'),jumpNumber=jump.querySelector('input');
    jump.querySelector('[data-m-start]').onclick=()=>{
      viewport.scrollTo(0,0);
      selectRow(motionMode(),1);
    };
    function jumpToMove(){
      if(!jumpNumber.value||!jumpNumber.validity.valid){jumpNumber.focus();return}
      const i=jumpNumber.valueAsNumber,kind=motionMode();
      stop();selectRow(kind,i);step(rowEnd(i,kind));
      const {height,start}=motionLayout();
      viewport.scrollTop=Math.max(0,(i-start)*height-viewport.clientHeight/2);
    }
    jump.querySelector('[data-m-go]').onclick=jumpToMove;
    jumpNumber.onkeydown=e=>{if(e.key==='Enter'){e.preventDefault();jumpToMove()}};
    const headerHeight=26;
    function motionLayout(){
      const digits=String(motionCount).length;
      const start=mirroredSnake(motionMode())?1:motionCount>=2||isSpiral(motionMode())?0:1,rows=motionCount+1-start;
      return {
        start,rows,
        height:clamp(Math.floor((viewport.clientHeight-headerHeight)/rows),19,28),
        width:(mirroredSnake(motionMode())?76:58)+digits*8,
        pinned:numberCross()?72:isSpiral(motionMode())?90+digits*24:48+digits*16
      };
    }
    const motionMode=()=>hasRows?rowKind:mode;
    function refreshMotion(n){
      const pairs=mirroredSnake(motionMode());
      motion.querySelector('.ls-motion-title span').textContent=rulesActive()?ruleTitle():numberCross()?'Деление пополам по Z · нечётные по X':pairs?'Две единицы · остаток в центре':'Направление · след · результат';
      grid.setAttribute('aria-label',pairs?'Выход единиц парами':'Движение чисел до нуля');
      const available=!fromBits()&&(mode==='all'||subtracts(mode));
      const caption=crossActive()?'Ходы · Крест':isSpiral(motionMode())?'Ходы · '+short[motionMode()]:'Ходы −1';
      motionButton.title=caption;
      motionButton.setAttribute('aria-label',caption);
      motionButton.hidden=motionButton.disabled=!available;
      motion.hidden=!available||!motionEnabled;
      motionButton.setAttribute('aria-expanded',String(!motion.hidden));
      motionButton.setAttribute('aria-pressed',String(available&&motionEnabled));
      titleState(motionButton,caption,motionEnabled);
      body.classList.toggle('ls-with-motion',!motion.hidden);
      const full=numberCross();
      jump.hidden=!full;
      grid.classList.toggle('ls-cross-grid',full);
      if(full&&jumpNumber.max!==String(n)){
        jumpNumber.max=n;
        jumpNumber.value=n;
      }
      motionCount=n;
    }
    function motionDirection(i,k){
      const kind=motionMode();
      const from=decrementPoint(i,k-1,false,kind),to=decrementPoint(i,k,false,kind);
      if(from.x!==to.x)return to.x>from.x?'+X':'−X';
      return to.z>from.z?'+Z':'−Z';
    }
    // До 256 показываем каждую цифру. Для больших рядов длинные повторы
    // сворачиваем только в таблице. Ширина столбца зависит от всех его рядов.
    let crossWidths=null;
    function crossEdges(n){
      if(crossWidths?.n===n)return crossWidths.edges;
      const edges=[0],sizes=[];
      if(rulesActive()){
        const end=ruleLimit(n);
        for(let k=1;k<=end;k++){
          const digits=(1<<k)*(String(n>>k).length+1)-1;
          edges.push(edges[k-1]+Math.max(80,24+8*digits));
        }
        crossWidths={n,edges};
        return edges;
      }
      for(let i=1;i<=Math.min(n,256);i++){
        const end=crossEnd(i);
        for(let k=1;k<=end;k++){
          const {parts,value,radius}=crossStep(i,k);
          const digits=2*radius+1+parts*(String(value).length-1);
          sizes[k]=Math.max(sizes[k]||0,digits);
        }
      }
      for(let k=1;k<sizes.length;k++){
        edges.push(edges[k-1]+Math.max(80,24+8*sizes[k],n>256?432:0));
      }
      crossWidths={n,edges};
      return edges;
    }
    function crossMotionCell(i,k){
      if(rulesActive()){
        const q=i>>(k-1),bit=q%2;
        return {tip:'Число '+i+' · ход '+k+' · '+ruleAxes[bit]+' · '+q+' → '+(q>>1)+' | '+bit+' | '+(q>>1),
          body:ruleText(i,k,k<=turn)};
      }
      const {parts,pairs,value}=crossStep(i,k);
      const compact=i>256&&(parts>2||pairs>3);
      const v=value>1?'<strong>'+value+'</strong>':'1';
      const len=compact?Math.min(3,pairs):pairs,skip=len<pairs?'…':'';
      const wing='10'.repeat(len)+skip+v+skip+'01'.repeat(len);
      const tip='Число '+i+' · ход '+k+' · '+(parts===1?'±X · остаток '+value:
        'по Z '+parts+' × '+i/parts+(pairs?' · по X '+pairs+' пар · остаток '+value:''));
      if(parts===1)return {tip,body:wing};
      const mark=k<=turn?' data-common-zero':'';
      const gap='<strong'+mark+'>0</strong>';
      const side=compact&&parts>2?wing+'…':(wing+'0').repeat(parts/2-1)+wing;
      return {tip,body:side+gap+(compact&&parts>2?'…'+wing:side)};
    }
    function drawMotion(){
      if(motion.hidden||!motionEnabled||!isOpen()||!viewport.clientWidth)return;
      const {height,width,pinned,start,rows}=motionLayout(),n=motionCount;
      const total=maxEnd(n,motionMode()),full=numberCross();
      const edges=full?crossEdges(n):null;
      function edge(k){
        if(!full)return k*width;
        const m=Math.min(k,edges.length-1);
        return edges[m]+(k-m)*432;
      }
      function columnAt(x){
        if(!full)return Math.floor(x/width)+1;
        let lo=1,hi=total;
        while(lo<hi){
          const mid=Math.floor((lo+hi)/2);
          if(edge(mid)<=x)lo=mid+1;else hi=mid;
        }
        return lo;
      }
      grid.style.width=(pinned+edge(total))+'px';
      grid.style.height=(headerHeight+rows*height)+'px';
      grid.style.setProperty('--row-h',height+'px');
      grid.style.setProperty('--move-w',width+'px');
      grid.style.setProperty('--pin-w',pinned+'px');
      if(followTurn){
        const right=edge(turn),left=edge(Math.max(0,turn-1)),visible=Math.max(1,viewport.clientWidth-pinned);
        if(right-left>visible)viewport.scrollLeft=(left+right-visible)/2;
        else if(!turn||left<viewport.scrollLeft)viewport.scrollLeft=left;
        else if(right>viewport.scrollLeft+visible)viewport.scrollLeft=right-visible;
        followTurn=false;
      }
      // Only mount visible cells. N can be 65536, so a full table is quadratic.
      const first=Math.max(1,columnAt(viewport.scrollLeft)-1);
      const last=Math.min(total,columnAt(viewport.scrollLeft+viewport.clientWidth)+1);
      const top=Math.max(start,start+Math.floor(viewport.scrollTop/height)-1);
      const bottom=Math.min(n,top+Math.ceil(viewport.clientHeight/height)+1);
      const kind=motionMode();
      const key=[kind,numberCross(),n,turn,height,first,last,top,bottom].join('/');
      if(motionKey!==key){
        motionKey=key;
        const gap='<i aria-hidden="true" style="flex:0 0 '+edge(first-1)+'px"></i>';
        const attrs=k=>' data-k="'+k+'" class="'+(k===turn?'now':k>turn?'future':'')+'"'+
          (full?' style="--move-w:'+(edge(k)-edge(k-1))+'px"':'');
        const numbered=isSpiral(motionMode());
        const heading=full?'Число':mirroredSnake(kind)?'Число → центр':numbered?'Ряд · № → сейчас':'№ → сейчас';
        let html='<div role="row" class="ls-m-head"><b role="columnheader">'+heading+'</b>'+gap;
        for(let k=first;k<=last;k++)html+='<button type="button"'+attrs(k)+'>Ход '+k+'</button>';
        html+='</div>';
        for(let i=top;i<=bottom;i++){
          const moves=rowEnd(i,kind);
          const rowLabel=full?String(i):(numbered&&!mirroredSnake(kind)?rowNumber(i,kind)+' · ':'')+i+' → '+centerValue(i,Math.min(moves,turn),kind);
          html+='<div role="row" data-source="'+i+'" style="top:'+(headerHeight+(i-start)*height)+'px">'+
            '<b role="rowheader">'+rowLabel+'</b>'+gap;
          for(let k=first;k<=Math.min(moves,last);k++){
            if(full){
              const {tip,body}=crossMotionCell(i,k);
              html+='<span role="cell"'+attrs(k)+' title="'+tip+'"><span>'+body+'</span></span>';
              continue;
            }
            const value=centerValue(i,k,kind),direction=motionDirection(i,k);
            if(mirroredSnake(kind)){
              const axis='±'+direction.slice(1);
              html+='<span role="cell"'+attrs(k)+' title="Ход '+k+' · '+k+' + '+value+' + '+k+' = '+i+'"><em>'+axis+
                '</em><b data-bit="1">1</b><strong'+(value===0&&k<=turn?' data-common-zero':'')+'>'+value+'</strong><b data-bit="1">1</b></span>';
              continue;
            }
            const bit=(value+1)%2;
            const tip='Ход '+k+' · '+(value+1)+' → '+value+' · '+direction+' · след '+bit;
            html+='<span role="cell"'+attrs(k)+' title="'+tip+'"><em>'+direction+
              '</em><b data-bit="'+bit+'">'+bit+'</b><strong>'+value+'</strong></span>';
          }
          html+='</div>';
        }
        grid.innerHTML=html;
      }
      const previous=grid.querySelector('[data-source].selected');
      const marked=hover??(isSpiral(motionMode())?rowIndex:null);
      const current=marked===null||(hover!==null&&pairMode(kindAt(hoverIndex)))?null:grid.querySelector('[data-source="'+marked+'"]');
      if(previous!==current){
        previous?.classList.remove('selected');
        current?.classList.add('selected');
      }
    }
    function revealMotionRow(i){
      if(motion.hidden||!motionEnabled||i===null)return;
      const {height,start}=motionLayout();
      const first=(i-start)*height,last=first+height+headerHeight;
      if(first<viewport.scrollTop)viewport.scrollTop=first;
      else if(last>viewport.scrollTop+viewport.clientHeight)viewport.scrollTop=last-viewport.clientHeight;
    }
    viewport.onscroll=drawMotion;
    grid.onpointermove=e=>{
      const row=e.target.closest('[data-source]');
      const value=row?Number(row.dataset.source):null;
      if(value===hover)return;
      hover=value;
      hoverIndex=mode==='all'?columns.findIndex(col=>col.kind===(manualControls.hidden?'decrement':'manual')):1;
      schedule();
    };
    viewport.onpointerleave=()=>{hover=null;schedule();};
    grid.onclick=e=>{
      const source=e.target.closest('[data-source]');
      if(source&&isSpiral(motionMode()))selectRow(motionMode(),Number(source.dataset.source));
      const cell=e.target.closest('[data-k]');
      if(cell){stop();step(Number(cell.dataset.k));}
    };
    motionButton.onclick=()=>{
      motionEnabled=!motionEnabled;
      refresh();save();
    };
    // A finished column may show a smaller step than the shared counter.
    // Keep the shared step when expanding and collapsing that column.
    let sharedStep=turn;
    const picks=columns.map(()=>[]);
    let flatFrame='';
    let hoverIndex=0;
    const snapshot=()=>isOpen()?[yaw,pitch,zoom,+showTrace,focus].join(','):'';
    function stop(){
      clearInterval(timer);timer=0;
      play.textContent='▶';play.setAttribute('aria-label','Пуск по шагам');
    }
    function refresh(){
      flatFrame=lastSlice='';
      const progress=useTurns(),extend=mode==='chain',split=pairMode(mode),phases=phaseNames();
      if(progress&&!extend)turn=clamp(turn,firstStep(),lastStep());
      wrapBits();
      const {n,stage}=depthSettings(),limit=scale.maxStage();
      input.disabled=split;trace.disabled=split;
      input.max=fromBits()?sourceRows.length:maxTurns;
      input.title=fromBits()?'Первые строки из списка · всего '+sourceRows.length:'';
      for(const button of panel.querySelectorAll('[data-view]'))button.disabled=mode==='flat';
      play.disabled=progress&&!extend&&lastStep()===firstStep();
      get('[data-count-label]').textContent=fromBits()?'Рядов':mode==='chain'?'Ходов':'Чисел';
      input.value=mode==='chain'?turns:fromBits()?sourceCount:n;
      input.setAttribute('aria-label',get('[data-count-label]').textContent);
      syncCount();
      steps.inert=progress;
      slider.parentElement.inert=!progress;

      // Сохраняем левый край рабочей области при закрытии соседних окон.
      const wasSplit=isSpiral(mode)&&flatColumn.dataset.window===mode+'0'&&vacant.hidden;
      const closing=wasSplit&&((folded.has(mode+'1')&&!canvases[1].hidden)||(!motionEnabled&&!motion.hidden));
      const keepWidth=closing?flatColumn.getBoundingClientRect().width:0;
      describeColumns(n,Math.min(turn,limit),limit);
      if(numbered&&isSpiral(mode))indexFlatRows(n);
      refreshWinding();
      syncRowSelection(n);
      if(!builder.hidden){
        deleteRow.disabled=built.length===1&&built[0]==='0';
        const original=owners[currentSliceRow(1,n)-1];
        deleteRow.title=deleteRow.disabled?'Начальный ряд 0':(built[original].length>turn?'Удалить исходный ряд №':'Удалить ряд №')+(original+1);
      }
      syncChess(n);
      refreshMotion(n);
      vacant.hidden=slices.hidden||!canvases[1].hidden||!motion.hidden;
      if(keepWidth>0&&keepWidth<body.clientWidth-1){
        const {nodes,key}=visibleFields();
        if(nodes.length===2)layouts.set(key,[keepWidth,body.clientWidth-1-keepWidth]);
      }
      let extent=1;
      for(const [i,col] of columns.entries()){
        if(col.section.hidden||col.canvas.hidden||!i)continue;
        const kind=kindAt(i);
        extent=Math.max(extent,numberCross()?crossReach(n,maxEnd(n,kind)):isSpiral(kind)?spiralRadius(kind,maxEnd(n,kind)):Math.max(1,limit));
      }
      const onlySnakes=mode==='all'?columns.filter(c=>!c.section.hidden&&!c.canvas.hidden).every(c=>mirroredSnake(c.kind)):mirroredSnake(mode);
      tools3d.refresh([[mode==='chain'?0:-extent,mode==='chain'?turns:extent],crossZerosActive()?[0,n+1]:[Number(onlySnakes),n],[-extent,extent]]);
      if(progress){
        slider.min=turnInput.min=firstStep();
        slider.max=lastStep();turnInput.max=extend?maxTurns:lastStep();
        slider.title=turnInput.title=fromBits()?'Ширина переноса в битах · строк на поле '+n:'Текущий ход';
        turnInput.setAttribute('aria-label',fromBits()?'Ширина переноса в битах':'Текущий ход');
        slider.value=turnInput.value=turn;
        slider.style.setProperty('--played',(100*(turn-firstStep())/Math.max(1,Number(slider.max)-firstStep()))+'%');
        get('.ls-round output').textContent=lastStep();
      }
      prev.disabled=currentStep()===firstStep();next.disabled=currentStep()>=(extend?maxTurns:lastStep());
      const count=split?phases.length:limit+1;
      const labels=split?mode:mode==='flat'?'flat':'xz';
      if(steps.childElementCount!==count||steps.dataset.labels!==labels){
        steps.dataset.labels=labels;
        steps.replaceChildren();
        for(let k=0;k<count;k++){
          const button=document.createElement('button');
          const axis=mode==='flat'||k%2?'X':'Z';
          button.type='button';button.textContent=split?phases[k]:k===0?'0':k+' '+axis;
          button.title=split?phases[k]:k===0?'Исходный ряд':axis==='X'?'По горизонтали':'По глубине';
          button.onclick=()=>{stop();step(k);};
          steps.append(button);
        }
      }
      for(const [k,button] of [...steps.children].entries())button.setAttribute('aria-pressed',String(k===currentStep()));
      trace.setAttribute('aria-pressed',String(!showTrace));
      xorTip.hidden=true;
      simpleButton.hidden=glasses.hidden=xorMode.hidden=mode==='flat';
      simpleButton.setAttribute('aria-pressed',String(simple));
      glasses.setAttribute('aria-pressed',String(xorOn));
      xorMode.textContent=xorRay?'Луч':'Яч.';
      xorMode.title=xorRay?'XOR всей цепочки вдоль взгляда. Нажмите для XOR внутри каждой ячейки.':
        'XOR внутри каждой ячейки. Нажмите для XOR вдоль взгляда.';
      xorMode.setAttribute('aria-label',xorMode.title);
      trace.textContent=isSpiral(mode)&&!showSpiralOnes?'След 0':
        mode==='parity'||subtracts(mode)||mode==='all'?'След 0/1':'След 0';
      onesButton.hidden=!isSpiral(mode)&&mode!=='all';
      onesButton.setAttribute('aria-pressed',String(!showSpiralOnes));
      onesButton.title=(showSpiralOnes?'Скрыть':'Показать')+' единицы в спирали · след и текущее число 1';
      trace.title=(showTrace?'Скрыть':'Показать')+' следы в освобождённых клетках';
      hover=null;schedule();
    }
    function step(k){
      if(pairMode(mode)){
        const nextPhase=clamp(k,0,pairEnd());
        if(paths[mode]){
          folded.delete(mode+'1');
          transition=nextPhase!==splitPhase&&!matchMedia('(prefers-reduced-motion: reduce)').matches
            ?{from:splitPhase,to:nextPhase,start:performance.now()}:null;
        }
        splitPhase=nextPhase;
        refresh();save();return;
      }
      if(useTurns()){
        turn=clamp(k,firstStep(),mode==='chain'?maxTurns:lastStep());
        turns=Math.max(turns,turn);
      }else scale.setStage(k);
      sharedStep=currentStep();
      followTurn=true;
      refresh();save();
    }
    // Вдоль оси Y один верхний куб перекрывает колонку. Внизу те же клетки в плоскости XY.
    function drawFront(ctx,cells,rows,w,h,top,pick,highlight){
      const height=h-top;
      const unit=Math.min(82,(height-30)/rows,(w-10)/2);
      if(unit<4)return;
      const left=w/2-unit,base=top+22+(height-22-unit*rows)/2;
      ctx.save();
      ctx.fillStyle='#0a1721';ctx.fillRect(0,top,w,height);
      ctx.fillStyle='#a6c6da';ctx.font='600 11px system-ui';
      ctx.fillText('Спереди',w/2,top+12,w-4);
      ctx.strokeStyle='#426071';ctx.setLineDash([3,3]);ctx.lineWidth=1;
      for(let r=0;r<rows;r++)for(let x=0;x<2;x++)ctx.strokeRect(left+x*unit,base+r*unit,unit,unit);
      ctx.setLineDash([]);ctx.font='bold '+clamp(Math.floor(unit*.45),7,20)+'px monospace';
      for(const [i,x,y,value] of cells){
        const u=left+x*unit,v=base+y*unit,path=new Path2D();
        path.rect(u,v,unit,unit);
        ctx.fillStyle=i===highlight?'#ffe48c':!value?'#91a6b2':i===0?'#008a61':levelColors[0];
        ctx.fill(path);ctx.strokeStyle='#081824';ctx.stroke(path);
        ctx.fillStyle=i===highlight||!value?'#101820':'#fff';
        ctx.fillText(String(value),u+unit/2,v+unit/2,unit*.85);
        pick.push({i,path});
      }
      ctx.restore();
    }
    // У шкал и поля «Ряд» одна нумерация. Координаты в CSS-пикселях.
    // Одна и та же пара симметричных клеток для 3D, развёртки и срезов.
    function pairedCells(kind,i,moved,first,emit,includeOnes=showSpiralOnes,trace=showTrace){
      if(fromBits()){
        const bits=lines[i-1],mid=Math.floor(bits.length/2),odd=bits.length%2;
        if(odd)emit(i,0,false,+bits[mid]);
        for(let k=first;k<=moved;k++){
          emit(i,-k,k<moved,+bits[mid-k]);
          emit(i,k,k<moved,+bits[mid+k-1+odd]);
        }
        return;
      }
      if(rulesActive())return ruleCells(i,moved,emit,includeOnes,trace);
      if(numberCross()){
        const {splits,parts,pairs,value,half}=crossStep(i,moved);
        for(let z=1-parts;z<parts;z+=2){
          const c=z*half;
          if(z>1-parts&&(trace||z===1))emit(i,c-half,z!==1,0);
          if(includeOnes||value!==1||!c)emit(i,c,false,value);
          for(let j=Math.max(1,first-splits);j<=pairs;j++){
            const d=2*j;
            if(trace){
              emit(i,c-d+1,true,0);
              emit(i,c+d-1,true,0);
            }
            if(includeOnes){
              emit(i,c-d,j<pairs,1);
              emit(i,c+d,j<pairs,1);
            }
          }
        }
        return;
      }
      emit(i,0,false,centerValue(i,moved,kind));
      if(!includeOnes)return;
      for(let k=first;k<=moved;k++){
        emit(i,k,k<moved,1);
        emit(i,-k,k<moved,1);
      }
    }
    // Для параллельных и вертикальных рядов проверяем занятость каждой клетки.
    function crossZeros(y,n,emit){
      if(rulesActive()||verticalBits()||(fromBits()&&bitAxis(1)===bitAxis(2)))return ruleZeros(y,n,emit);
      const centerTaken=y>=1&&y<=n&&(!fromBits()||lines[y-1].length%2);
      const used=new Set();
      function visit(id,k,trail,value){
        if(value!==1||(!k&&centerTaken))return;
        const point=decrementPoint(id,k,false,mode),key=point.x+','+point.z;
        if(used.has(key)||!chessVisible(id,k,point))return;
        used.add(key);
        emit(id,k,point);
      }
      for(const id of [y-1,y+1]){
        if(id<1||id>n)continue;
        const moved=Math.min(turn,rowEnd(id,mode));
        pairedCells(mode,id,moved,showTrace?1:Math.max(1,moved),visit,true);
      }
    }
    // Первый куб определяет яркость и ряд для щелчка. Для XOR и суммы
    // учитываем также закрытые кубы на том же луче, включая текущий ряд.
    function projectSlice(current,first,n){
      const cells=new Map(),seen=new Map(),skipped=new Map();
      let radius=0;
      function emit(id,k,trail,value,count=1,zeroY=null){
        if(!showSpiralOnes&&(trail?value%2===1:value===1))return;
        const {x,z,y=0}=zeroY||decrementPoint(id,k,false,mode);
        if(!zeroY&&!chessVisible(id,k,{x,z}))return;
        const key=x+','+z;
        const bit=value&1,front=cells.get(key);
        if(front){
          if(sliceDepth)front.ones+=bit*count;
          if(front.row!==id||(y-front.y)*sliceDirection>=0)return;
        }
        const digit=trail||xorOn?bit:value;
        const onAxis=mirroredSnake(mode)&&!fromBits()&&k===0&&value===0;
        const color=xorOn||trail?bit?'#155746':'#193042':
          onAxis?'#e99aff':isSnake(mode)&&id?(id%2?'#74dfff':'#ffad72'):
          value?levelColors[Math.abs(branch(id))-1]:'#91a6b2';
        radius=Math.max(radius,Math.abs(x),Math.abs(z));
        const paint=!zeroY&&chessActive()&&!xorOn;
        cells.set(key,{x,z,digit,color:paint&&!onAxis?chessColor(id,k):color,light:!paint&&(trail||xorOn),row:id,ones:front?.ones??bit*count,y});
      }
      const last=rangeActive()?cutEnd:sliceDirection>0?n:first;
      for(let i=current;i>=first&&i<=n&&(i-last)*sliceDirection<=0;i+=sliceDirection){
        const moved=Math.min(turn,rowEnd(i,mode));
        let start=showTrace?1:Math.max(1,moved);
        // В одинаково повёрнутых рядах уже пройденная часть пути закрыта.
        // Конец может быть загнут вручную, проверяем его отдельно.
        if(showTrace&&!fromBits()&&!rulesActive()){
          const key=numberCross()?splitCount(i):mode==='sides'&&i<=4?-i-1:(rowAngles.get(mode)?.get(i)||0)*8+i%8;
          const done=seen.get(key)||0;
          start=Math.max(1,Math.min(done+1,moved));
          seen.set(key,Math.max(done,moved-1));
          // Одинаковые начала пути не перебираем заново для каждого слоя.
          // Запоминаем, сколько раз пропущены шаги 1…start−1 у каждой фазы.
          if(sliceDepth&&start>1){
            let group=skipped.get(key);
            if(!group){group={id:i,ends:[]};skipped.set(key,group)}
            const end=start-1;
            if(end>=group.ends.length)group.id=i;
            group.ends[end]=(group.ends[end]||0)+1;
          }
        }
        if(crossZerosActive())crossZeros(i,n,(_,k,p)=>emit(i,k,true,0,1,p));
        if(rulesActive())ruleCells(i,moved,emit,showSpiralOnes);
        else if(mirroredSnake(mode))pairedCells(mode,i,moved,start,emit);
        else{
          if(showTrace&&moved)emit(i,0,true,i);
          for(let k=start;k<moved;k++)emit(i,k,true,i-k);
          emit(i,moved,false,i-moved);
        }
      }
      // При обратном проходе число вхождений шага k равно числу
      // пропущенных путей, у которых последний шаг не меньше k.
      for(const {id,ends} of skipped.values()){
        let count=0;
        for(let k=ends.length-1;k>0;k--){
          count+=ends[k]||0;
          if(numberCross()){
            // Центры и разделители уже учтены. Возвращаем только пропущенные пары на X.
            const {parts,splits,half}=crossStep(id,Math.min(turn,crossEnd(id)));
            if(k<=splits)continue;
            const d=2*(k-splits);
            for(let z=1-parts;z<parts;z+=2){
              emit(id,z*half-d,true,1,count);
              emit(id,z*half+d,true,1,count);
            }
          }else if(mirroredSnake(mode)){
            const d=pairDistance(id,k);
            emit(id,d,true,1,count);
            emit(id,-d,true,1,count);
          }else emit(id,k,true,id-k,count);
        }
      }
      return {cells,radius};
    }
    // Стрелки лежат на границах соседних клеток. Точки берём из траектории
    // самого ряда, в том числе после поворота ряда или загиба конца.
    function drawSliceArrows(ctx,i,cx,cy,unit){
      const moved=Math.min(turn,rowEnd(i,mode));
      const branches=mirroredSnake(mode)?[1,-1]:[1];
      const countMode=sliceDepth==='ones';
      const length=Math.min(22,unit*(countMode ? .29 : .42));
      const weight=clamp(unit*(countMode ? .055 : .075),.85,2.6);
      ctx.save();
      ctx.lineCap='round';ctx.lineJoin='round';
      for(const side of branches){
        const path=new Path2D();
        function arrow(from,to){
          const a=decrementPoint(i,from,false,mode),b=decrementPoint(i,to,false,mode);
          const x=cx+(a.x+b.x)*unit/2,y=cy+(a.z+b.z)*unit*sliceDirection/2;
          const dx=b.x-a.x,dy=(b.z-a.z)*sliceDirection;
          if(!chessVisible(i,to,b))return;
          const norm=Math.hypot(dx,dy);
          if(!norm)return;
          const u=dx*length/norm,v=dy*length/norm;
          path.moveTo(x-u*.5,y-v*.5);path.lineTo(x+u*.5,y+v*.5);
          path.moveTo(x+u*.05-v*.34,y+v*.05+u*.34);
          path.lineTo(x+u*.5,y+v*.5);
          path.lineTo(x+u*.05+v*.34,y+v*.05-u*.34);
        }
        if(rulesActive()){
          for(let depth=0;depth<moved;depth++){
            const stride=1<<(moved-depth);
            for(let parent=stride-(1<<moved);parent<(1<<moved);parent+=2*stride){
              arrow(parent,parent+side*stride/2);
            }
          }
        }else if(crossEven(i)&&moved){
          const {parts,pairs,half}=crossStep(i,moved);
          for(let z=1;z<parts;z++){
            const c=side*z*half;
            arrow(c-side*half,c);
            if(z%2)for(let d=1;d<=2*pairs;d++){
              arrow(c+d-1,c+d);
              arrow(c-d+1,c-d);
            }
          }
        }else{
          const lengthInCells=pairDistance(i,moved);
          for(let k=1;k<=lengthInCells;k++)arrow((k-1)*side,k*side);
        }
        ctx.strokeStyle='#04121e';ctx.lineWidth=weight+Math.min(2.5,unit*(countMode ? .07 : .11));ctx.stroke(path);
        ctx.strokeStyle=side>0?'#ffe164':'#77f2ff';ctx.lineWidth=weight;ctx.stroke(path);
      }
      ctx.restore();
    }
    let lastSlice='';
    function currentSliceRow(first,n){
      return clamp(rowIndex??first,first,n);
    }
    function drawSliceDirection(ctx,x,y,length,width,accent,direction){
      const wing=Math.min(width*.41,length*.58),shaft=wing*.46;
      const neck=-Math.min(wing,length*.5);
      ctx.save();
      ctx.translate(x,y);
      ctx.scale(1,direction);
      ctx.beginPath();
      ctx.moveTo(-shaft,-length);ctx.lineTo(shaft,-length);
      ctx.lineTo(shaft,neck);ctx.lineTo(wing,neck);ctx.lineTo(0,0);
      ctx.lineTo(-wing,neck);ctx.lineTo(-shaft,neck);ctx.closePath();
      ctx.fillStyle=ctx.strokeStyle=accent;
      ctx.globalAlpha=.38;ctx.fill();
      ctx.globalAlpha=.68;ctx.lineWidth=1;ctx.stroke();
      ctx.restore();
    }
    const selectedFill=commonZero=>commonZero?'#e99aff':'#ffe48c';
    stripScroll.onscroll=schedule;
    stripScroll.onwheel=e=>{
      if(e.ctrlKey||e.metaKey||!e.deltaY||stripScroll.scrollWidth<=stripScroll.clientWidth)return;
      e.preventDefault();stripScroll.scrollLeft+=e.deltaY;
    };
    // Считаем полные ряды до фильтров и отсечения холстом. В своей последовательности
    // достаточно смещений исходных строк, даже если ширина переноса равна единице.
    const bitStarts=[],leftCells=[];
    function indexFlatRows(n){
      let total=0;
      if(fromBits()){
        for(let id=0;id<sourceCount;id++){
          bitStarts[id]=total;
          total+=sourceRows[id].length;
        }
        return;
      }
      const paired=mirroredSnake(mode);
      for(let i=Number(paired);i<=n;i++){
        const moved=Math.min(turn,rowEnd(i,mode));
        const radius=paired?pairDistance(i,moved):moved;
        bitStarts[i]=total;
        leftCells[i]=(paired||i%2)?-radius:0;
        total+=1+(paired?2:1)*radius;
      }
    }
    function bitAddress(i,x){
      const row=rowNumber(i,mode);
      if(!fromBits()){
        const col=x-leftCells[i]+1;
        return {serial:bitStarts[i]+col,row,col};
      }
      const id=owners[i-1],width=lines[i-1].length;
      const col=x+(width-1)/2+1;
      const serial=starts[i-1]+col;
      return {serial,row,col,sourceRow:id+1,sourceCol:serial-bitStarts[id]};
    }
    function drawBitLabel(ctx,x,y,unit,digit,address){
      ctx.save();
      ctx.font='bold '+Math.min(48,Math.floor(unit*.4))+'px monospace';
      ctx.fillText(digit,x,y,unit*.87);
      ctx.font='bold '+clamp(Math.floor(unit*.22),9,24)+'px monospace';
      const dy=Math.min(49,unit*.33);
      ctx.fillText('№'+address.serial,x,y-dy,unit*.89);
      ctx.fillText(address.row+'·'+address.col,x,y+dy,unit*.89);
      ctx.restore();
    }
    // При закрытых рядах под границей виден только текст первого из них.
    let matchSource=null,matchIndex=0,sourceParts=[],searchFrame=0;
    function searchParts(n){
      cancelAnimationFrame(searchFrame);
      searchFrame=0;sourceParts=[];
      if(!n)return;
      const search=findRowParts(lines,n);
      // Большой перебор не должен мешать перетаскиванию. При новом положении
      // старый поиск отменяется, частичную сборку не показываем.
      function advance(){
        const step=search.next();
        if(!step.done){searchFrame=requestAnimationFrame(advance);return}
        sourceParts=step.value;
        if(searchFrame){
          searchFrame=0;flatFrame='';
          syncFinalLine(n);schedule();
        }
      }
      advance();
    }
    function syncFinalLine(i){
      const preview=fromBits()&&i<lines.length;
      if(preview)i++;
      if(matchSource!==lines||matchIndex!==(preview?i:0)){
        matchSource=lines;matchIndex=preview?i:0;
        searchParts(preview?i-1:0);
      }
      let text;
      if(fromBits())text=lines[i-1];
      else{
        const cells=[],moved=Math.min(turn,rowEnd(i,mode));
        const add=(id,k,trail,value)=>cells.push({x:decrementPoint(id,k,true,mode).x,value:trail?value%2:value});
        if(mirroredSnake(mode))pairedCells(mode,i,moved,1,add,true,true);
        else for(let k=0;k<=moved;k++)add(i,k,k<moved,i-k);
        const values=cells.sort((a,b)=>a.x-b.x).map(cell=>cell.value);
        text=values.join(values.some(v=>v>1)?' ':'');
      }
      if(finalText.value!==text){
        finalText.value=text;
        finalText.scrollLeft=0;
      }
      const number=rowNumber(i,mode);
      const label=(preview?'Следующий ряд ':'Последний ряд ')+number;
      let info='';
      if(preview){
        info=searchFrame?' · Ищу совпадения':sourceParts.length?' · '+sourceParts.length+' × '+sourceParts[0].size+' · ряд и позиция '+
          sourceParts.slice(0,24).map(p=>(p.row+1)+'.'+(p.col+1)).join(' → ')+(sourceParts.length>24?' …':'')
          :' · Не удалось собрать весь ряд';
      }
      finalText.setAttribute('aria-label',label);
      finalText.title=label+info+' · щёлкните, чтобы выделить всю строку';
      finalLine.lastElementChild.textContent=number;
    }
    // Фоновый текст нумеруется по исходному списку. Перенос относится
    // только к кубикам. Они рисуются поверх текста в том же поле.
    function drawRowText(ctx,w,h,cy,offset,unit){
      if(unit<1)return;
      const first=Math.max(1,Math.ceil(offset-cy/unit-.5));
      const end=Math.min(owners[visibleRows()-1]+1,Math.floor(offset+(h-cy)/unit+.5));
      const digits=String(sourceCount).length;
      ctx.save();
      ctx.beginPath();ctx.rect(0,0,w,h);ctx.clip();
      ctx.textAlign='left';
      ctx.font='500 '+Math.min(17,unit*.78)+'px monospace';
      ctx.fillStyle='#73777b';
      for(let i=first;i<=end;i++){
        ctx.fillText(String(i).padStart(digits)+'  '+sourceRows[i-1],6,cy+(i-offset)*unit);
      }
      ctx.restore();
    }
    function drawStrip(i,n){
      const w=stripScroll.clientWidth;
      if(!stripOpen||!w)return;
      const number=rowNumber(i,mode),moved=Math.min(turn,rowEnd(i,mode));
      const key=[mode,i,moved,numbered,showTrace,showSpiralOnes,chessActive()?chessMask:-1,bends.get(mode)?.get(i)?.turn].join('/');
      const changed=stripCache!==key;
      if(changed){
        stripCache=key;
        stripCells=[];
        const emit=(id,k,trail,value)=>{
          if(!showSpiralOnes&&(trail?value%2===1:value===1))return;
          if(!chessVisible(id,k))return;
          const x=decrementPoint(id,k,true,mode).x;
          const zero=mirroredSnake(mode)&&!fromBits()&&!trail&&id>0&&value===0;
          stripCells.push({x,digit:trail?value%2:value,fill:chessActive()&&!zero?chessColor(id,k):selectedFill(zero)});
        };
        if(mirroredSnake(mode))pairedCells(mode,i,moved,showTrace?1:Math.max(1,moved),emit);
        else{
          if(showTrace)for(let k=0;k<moved;k++)emit(i,k,true,i-k);
          emit(i,moved,false,i-moved);
        }
        stripCells.sort((a,b)=>a.x-b.x);
        stripCanvas.setAttribute('aria-label','Ряд '+number+' · '+(stripCells.map(p=>p.digit).join(' ')||'нет видимых битов'));
      }
      const first=stripCells[0]?.x??0,span=(stripCells.at(-1)?.x??0)-first+1;
      const unit=clamp(Math.floor(Math.min(stripScroll.offsetHeight-12,(w-8)/span)),numbered?46:26,96);
      const width=Math.max(w,span*unit+8);
      stripCanvas.parentElement.style.width=width+'px';
      if(changed)stripScroll.scrollLeft=(width-w)/2;
      const h=stripScroll.clientHeight,dpr=Math.min(2,devicePixelRatio||1);
      stripCanvas.style.width=w+'px';
      if(stripCanvas.width!==Math.round(w*dpr))stripCanvas.width=Math.round(w*dpr);
      if(stripCanvas.height!==Math.round(h*dpr))stripCanvas.height=Math.round(h*dpr);
      const ctx=stripCanvas.getContext('2d');
      ctx.setTransform(dpr,0,0,dpr,0,0);ctx.clearRect(0,0,w,h);
      ctx.textAlign='center';ctx.textBaseline='middle';
      if(!stripCells.length){
        ctx.fillStyle='#94b9ca';ctx.font='12px system-ui';ctx.fillText('Нет видимых битов',w/2,h/2);return;
      }
      const left=(width-span*unit)/2-stripScroll.scrollLeft,y=(h-unit)/2;
      ctx.font='bold '+Math.floor(unit*.52)+'px monospace';
      for(const p of stripCells){
        const x=left+(p.x-first)*unit;
        if(x+unit<0)continue;
        if(x>w)break;
        ctx.fillStyle=colorRows?rowFill(number,p.digit):p.fill;ctx.fillRect(x,y,unit,unit);
        ctx.strokeStyle=i===n?finalRowColor:'#be8414';ctx.strokeRect(x+.5,y+.5,unit-1,unit-1);
        ctx.fillStyle=colorRows?rowInk(p.digit):'#081824';
        if(numbered)drawBitLabel(ctx,x+unit/2,h/2,unit,p.digit,bitAddress(i,p.x));
        else ctx.fillText(p.digit,x+unit/2,h/2,unit*.86);
      }
    }
    function drawSlices(n){
      if(slices.hidden&&slicePanel.hidden)return;
      const first=Number(mirroredSnake(mode)),current=currentSliceRow(first,n);
      if(!slices.hidden){
        drawStrip(current,n);
      }
      if(slicePanel.hidden)return;
      positionLayer();
      const map=sliceCanvas,w=map.clientWidth,h=map.clientHeight;
      if(!w||!h)return;
      const ratio=Math.min(2,window.devicePixelRatio||1);
      const key=[current,cutEnd,sliceDirection,sliceDepth,sliceArrows,sliceZoom,slicePanX,slicePanY,w,h,ratio].join('/');
      if(key===lastSlice)return;
      lastSlice=key;
      sliceFit.textContent=Math.round(sliceZoom*100)+'%';
      const top=sliceDirection===1;
      upSlice.disabled=current<=first;downSlice.disabled=current>=n;
      flipSlice.dataset.direction=top?'↓':'↑';
      flipSlice.title=top?'Смотреть снизу к верхним рядам':'Смотреть сверху к нижним рядам';
      const {cells,radius}=projectSlice(current,first,n);
      const label='Ряд '+rowNumber(current,mode)+(rangeActive()||sliceDepth?'→'+rowNumber(rangeActive()?cutEnd:top?n:first,mode):'');
      flipSlice.setAttribute('aria-label',label+(top?' · вид сверху. ':' · вид снизу. ')+flipSlice.title);
      sliceLabel.textContent=rowNumber(current,mode);
      flipSlice.classList.toggle('long-row',sliceLabel.textContent.length>3);
      layerTitle.textContent='✥ Слой '+rowNumber(current,mode)+(rangeActive()?'→'+rowNumber(cutEnd,mode):'')+(top?' · сверху':' · снизу');
      map.setAttribute('aria-label',label+(top?' · вид сверху':' · вид снизу')+' · дальние кубики затемнены');
      const span=numberCross()?crossReach(n,turn):spiralRadius(mode,Math.min(turn,maxEnd(n,mode)));
      const side=2*Math.max(radius,span)+1;
      const inset=Math.min(w*.22,flipSlice.offsetWidth+6);
      const unit=Math.max(.01,Math.min(84,(w-2*inset)/side,(h-10)/side)*sliceZoom);
      const cx=w*(.5+slicePanX),cy=h*(.5+slicePanY);
      sliceHit=e=>{
        const box=map.getBoundingClientRect();
        const x=Math.round((e.clientX-box.left-cx)/unit);
        const z=Math.round((e.clientY-box.top-cy)*sliceDirection/unit);
        return cells.get(x+','+z);
      };
      if(map.width!==Math.round(w*ratio))map.width=Math.round(w*ratio);
      if(map.height!==Math.round(h*ratio))map.height=Math.round(h*ratio);
      const ctx=map.getContext('2d');
      ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
      ctx.textAlign='center';ctx.textBaseline='middle';
      if(!cells.size){
        ctx.font='12px system-ui';ctx.fillStyle='#93adbd';
        ctx.fillText('Нет видимых битов',cx,cy,w);return;
      }
      if(unit>=5){
        ctx.strokeStyle='#213849';ctx.lineWidth=.7;
        const edge=side*unit/2;
        for(let k=0;k<=side;k++){
          const a=k*unit-edge;
          ctx.beginPath();
          ctx.moveTo(cx+a,cy-edge);ctx.lineTo(cx+a,cy+edge);
          ctx.moveTo(cx-edge,cy+a);ctx.lineTo(cx+edge,cy+a);ctx.stroke();
        }
      }
      ctx.font='bold '+clamp(Math.floor(unit*.5),7,23)+'px monospace';
      for(const {x,z,color,digit,light,row,ones} of cells.values()){
        const u=cx+x*unit,v=cy+sliceDirection*z*unit;
        const gap=unit>=5?1:0;
        const result=sliceDepth==='xor'?ones%2:sliceDepth==='ones'?ones:digit;
        const shade=sliceDepth==='ones'?Number(result>0):result;
        ctx.globalAlpha=colorRows||row===current?1:sliceDepth ? .64 : .38;
        ctx.fillStyle=colorRows?rowFill(rowNumber(row,mode),shade):sliceDepth?(result?'#146354':'#203849'):color;
        ctx.fillRect(u-unit/2+gap/2,v-unit/2+gap/2,Math.max(1,unit-gap),Math.max(1,unit-gap));
        if(row===n&&unit>=5){
          ctx.strokeStyle=finalRowColor;ctx.lineWidth=Math.min(2,unit/5);
          ctx.strokeRect(u-unit/2+1,v-unit/2+1,unit-2,unit-2);
        }
        if(unit>=10){
          ctx.fillStyle=colorRows?rowInk(shade):sliceDepth?(result?'#dcfff0':'#a4c8de'):light?'#d9ffef':'#071922';
          ctx.fillText(String(result),u,v,unit*(sliceArrows&&row===current ? .55 : .87));
        }
      }
      ctx.globalAlpha=1;
      if(sliceArrows)drawSliceArrows(ctx,current,cx,cy,unit);
    }
    function visibleFields(){
      const nodes=columns.filter(c=>!c.section.hidden).map(c=>c.section);
      if(!motion.hidden&&!matchMedia('(max-width:620px)').matches)nodes.push(motion);
      if(!vacant.hidden)nodes.push(vacant);
      return {nodes,key:nodes.map(el=>el===motion?'moves':el.dataset.window).join('.')};
    }
    function beginSizing(index){
      const {nodes,key}=visibleFields();
      if(!nodes[index+1])return null;
      return {index,key,before:layouts.get(key),widths:nodes.map(el=>el.getBoundingClientRect().width)};
    }
    function sizeFields(state,dx){
      if(!state)return;
      const {key,index:i,widths}=state;
      const left=widths[i],right=widths[i+1],pair=left+right;
      const unfold=i===0&&isSpiral(mode);
      const min=Math.min(unfold?80:Math.min(110,left),pair/3,right);
      const next=widths.slice();
      const lower=unfold?parseFloat(getComputedStyle(panel).getPropertyValue('--depth-square')):min;
      next[i]=clamp(left+dx,lower,pair-min);
      next[i+1]=pair-next[i];
      layouts.set(key,next.map(w=>+w.toFixed(3)));
      schedule();
    }
    function cancelSizing(state){
      if(!state)return;
      if(state.before)layouts.set(state.key,state.before);else layouts.delete(state.key);
      schedule();
    }
    function createDivider(index){
      const bar=document.createElement('div');
      bar.className='ls-field-divider';
      bar.tabIndex=0;
      bar.setAttribute('role','separator');
      bar.setAttribute('aria-orientation','vertical');
      bar.title='Тяните для изменения ширины · двойной щелчок вернёт ширину по умолчанию';
      let active=null;
      bar.onpointerdown=e=>{
        if(e.button!==0||!e.isPrimary)return;
        active={id:e.pointerId,x:e.clientX,start:beginSizing(index)};
        bar.setPointerCapture(e.pointerId);
        bar.classList.add('moving');
        e.preventDefault();
      };
      bar.onpointermove=e=>{
        if(active?.id===e.pointerId)sizeFields(active.start,e.clientX-active.x);
      };
      bar.onpointercancel=()=>{cancelSizing(active?.start)};
      bar.onlostpointercapture=()=>{
        active=null;bar.classList.remove('moving');save();
      };
      bar.ondblclick=()=>{layouts.delete(visibleFields().key);schedule();save()};
      bar.onkeydown=e=>{
        if(!['ArrowLeft','ArrowRight'].includes(e.key))return;
        e.preventDefault();e.stopPropagation();
        sizeFields(beginSizing(index),(e.key==='ArrowLeft'?-1:1)*(e.shiftKey?1:10));save();
      };
      panel.append(bar);
      return bar;
    }
    function placeDividers(nodes){
      const rects=nodes.map(el=>el.getBoundingClientRect());
      for(let i=0;i<Math.max(dividers.length,nodes.length-1);i++){
        const bar=dividers[i]??=createDivider(i);
        const a=rects[i],b=rects[i+1];
        bar.hidden=!b;
        if(!b)continue;
        const top=Math.max(a.top,b.top);
        bar.style.left=(a.right+b.left)/2+'px';
        bar.style.top=top+'px';
        bar.style.height=Math.max(0,Math.min(a.bottom,b.bottom)-top)+'px';
        const name=el=>el===vacant?'Свободное поле':el===motion?'Ходы':el.querySelector('canvas').getAttribute('aria-label');
        bar.setAttribute('aria-label','Ширина полей «'+name(nodes[i])+'» и «'+name(nodes[i+1])+'»');
        bar.setAttribute('aria-valuenow',Math.round(100*a.width/(a.width+b.width)));
      }
    }
    function drawRowBands(ctx,unit,w,h,offset,cy){
      // Фон продолжается за пределы данных с тем же шагом и чётностью.
      ctx.save();
      ctx.fillStyle=unit<1?'#0d1b27':'#0b1823';
      ctx.fillRect(0,0,w,h);
      if(unit>=1){
        const start=2*Math.floor((offset-cy/unit+.5)/2);
        ctx.fillStyle='#0f1f2c';
        for(let i=start;i<offset+(h-cy)/unit+.5;i+=2){
          const top=Math.round(cy+(i-.5-offset)*unit);
          const bottom=Math.round(cy+(i+.5-offset)*unit);
          ctx.fillRect(0,top,w,bottom-top);
        }
      }
      ctx.restore();
    }
    function drawRowScale(ctx,pick,kind,n,first,unit,offset,cy,gutter,w,h,highlight,points){
      const yAt=i=>cy+(i-offset)*unit;
      const size=Math.min(13,Math.max(10,Math.floor(unit*.49)));
      const step=Math.max(1,Math.ceil((size+3)/unit));
      const right=w-gutter/2;
      const start=Math.ceil(offset-cy/unit);
      const end=Math.min(fromBits()&&openRows?n:Infinity,Math.floor(offset+(h-cy)/unit));
      const live=highlight!==null&&highlight>=first&&highlight<=n;
      const current=slices.hidden?(live?highlight:null):currentSliceRow(first,n);
      const topEdge=panel.classList.contains('ls-full-left')&&w-gutter<windowButtons.getBoundingClientRect().right
        ?Math.min(windowButtons.getBoundingClientRect().bottom,Math.max(0,h-18)):0;
      const bottomEdge=Math.max(topEdge+18,Math.min(h,showStrip.offsetTop||h));
      const y=current===null?null:clamp(yAt(current),topEdge+9,bottomEdge-9);
      const accent=live?'#66e2ff':'#ffcb54';
      // Наконечник, линия шкалы и пунктир лежат на одной границе ряда.
      const lineY=current===null?null:clamp(Math.round(yAt(current-sliceDirection*.5)),topEdge,bottomEdge-1);
      const handles=[];
      const canvas=canvases[0];
      arrowUnit=unit;
      function marker(i,dir,color,button){
        const edgeY=clamp(Math.round(yAt(i-dir*.5)),topEdge,bottomEdge-1);
        const room=dir>0?edgeY-topEdge:bottomEdge-edgeY;
        const length=room<17?26:Math.min(36,room-1);
        // У края переносим стрелку рядом со шкалой, чтобы её можно было нажать.
        const tip=dir>0?Math.max(edgeY+.5,topEdge+length):Math.min(edgeY+.5,bottomEdge-length);
        let x=room<17?right-gutter:right;
        const mid=tip-dir*length/2;
        if(handles.some(a=>a.x===x&&Math.abs(a.mid-mid)<length))x-=gutter;
        const left=canvas.offsetLeft+x-gutter/2,top=canvas.offsetTop+mid-length/2;
        const label=(button===lastArrow?'Конец':'Начало')+' · ряд '+rowNumber(i,kind)+' · '+(dir>0?'↓':'↑');
        button.hidden=false;
        button.setAttribute('aria-label',label);
        button.title=label+' · щелчок меняет направление, тяните для перемещения'+(rangeActive()?'':' · удерживайте для выреза');
        Object.assign(button.style,{left:left+'px',top:top+'px',width:gutter+'px',height:length+'px'});
        if(button===lastArrow){
          closeArrow.hidden=false;
          closeArrow.style.left=(left-27)+'px';
          closeArrow.style.top=(canvas.offsetTop+clamp(mid-12,topEdge,bottomEdge-24))+'px';
        }
        handles.push({i,dir,color,x,mid,length,edgeY});
      }
      if(!slices.hidden){
        marker(current,sliceDirection,accent,firstArrow);
        if(rangeActive())marker(cutEnd,-sliceDirection,'#79eadc',lastArrow);
      }
      lastArrow.hidden=closeArrow.hidden=slices.hidden||!rangeActive();
      firstArrow.hidden=slices.hidden;
      ctx.save();
      const ticks=[];
      ctx.fillStyle='#102434';
      ctx.fillRect(w-gutter,0,gutter,h);
      // Полоса привязана к номеру ряда, даже если подписи идут с пропусками.
      ctx.fillStyle='#19374a';
      for(let i=start-1;i<=end+1&&unit>=1;i++){
        if(i%2)continue;
        const a=Math.round(yAt(i-.5)),b=Math.round(yAt(i+.5));
        ctx.fillRect(w-gutter,a,gutter,b-a);
      }
      if(!slices.hidden){
        ctx.fillStyle='#643253';
        ctx.fillRect(w-gutter,yAt(n-.5),gutter,unit);
        ctx.fillStyle=finalRowColor;
        ctx.fillRect(w-gutter,yAt(n+.5)-1,gutter,2);
      }
      ctx.font='600 '+size+'px monospace';
      // Сохраняем равный шаг и у выбранной строки. Стрелка лежит под подписями.
      const anchor=current!==null&&current>=start&&current<=end?current:first;
      if(handles.length===2){
        ctx.fillStyle='rgba(104,227,207,.12)';
        const [a,b]=handles;
        ctx.fillRect(w-gutter,Math.min(a.edgeY,b.edgeY),gutter,Math.abs(a.edgeY-b.edgeY));
      }
      for(const m of handles)drawSliceDirection(ctx,m.x,m.mid+m.dir*m.length/2,m.length,gutter,m.color,m.dir);
      const last=handles[1];
      const lastY=last?clamp(yAt(last.i),topEdge+9,bottomEdge-9):null;
      for(let i=anchor+Math.ceil((start-anchor)/step)*step;i<=end;i+=step){
        if(i===current||i===last?.i)continue;
        const pos=yAt(i);
        if(pos<topEdge+size/2||pos>bottomEdge-size/2)continue;
        if(y!==null&&Math.abs(y-pos)<size+1||last&&Math.abs(lastY-pos)<size+1)continue;
        const underArrow=handles.some(m=>m.x===right&&Math.abs(m.mid-pos)<(m.length+size)/2);
        const marked=rowKind===kind&&rowIndex===i;
        if(underArrow){
          ctx.strokeStyle='#07121a';ctx.lineWidth=2.5;
          ctx.strokeText(rowNumber(i,kind),right,pos,gutter-3);
        }
        const real=i>=first&&i<=n;
        ctx.fillStyle=underArrow?'#ffffff':marked?'#ffcb54':i===n&&!slices.hidden?finalRowColor:real?'#98b9cb':'#7897ab';
        ctx.fillText(rowNumber(i,kind),right,pos,gutter-3);
        if(real)ticks.push({i,pos});
      }
      function boundary(i,pos,line,color){
        ctx.save();
        ctx.font='bold '+(size+1)+'px monospace';
        ctx.fillStyle=color;ctx.fillRect(w-gutter,line,gutter,1);
        const rowY=yAt(i);
        if(rowY>=topEdge&&rowY<=bottomEdge){
          let edge=0;
          for(const p of points)if(p.i===i)edge=Math.max(edge,p.px+unit/2);
          if(edge>0&&edge<w-gutter){
            ctx.strokeStyle=color;ctx.lineWidth=1;ctx.setLineDash([4,3]);
            ctx.beginPath();ctx.moveTo(w-gutter,line+.5);
            ctx.lineTo(edge,line+.5);ctx.stroke();
          }
        }
        const label=rowNumber(i,kind);
        ctx.strokeStyle='#07121a';ctx.lineWidth=2.5;ctx.setLineDash([]);
        ctx.strokeText(label,right,pos,gutter-2);
        ctx.fillText(label,right,pos,gutter-2);
        ctx.restore();
      }
      if(y!==null)boundary(current,y,lineY,accent);
      if(last&&last.i!==current){
        const pos=Math.abs(y-lastY)<size+1?y+sliceDirection*(size+2):lastY;
        boundary(last.i,clamp(pos,topEdge+8,bottomEdge-8),last.edgeY,last.color);
        ticks.unshift({i:last.i,pos:lastY});
      }
      ctx.restore();
      if(y!==null)ticks.unshift({i:current,pos:y});
      pick.gutter=gutter;
      pick.ruler=(x,y)=>{
        if(x<w-gutter)return;
        for(const tick of ticks)if(Math.abs(y-tick.pos)<=size/2+1)return {i:tick.i};
        const i=Math.round(offset+(y-cy)/unit);
        return i>=first&&i<=n?{i}:null;
      };
      return live?y:null;
    }
    function draw(){
      frame=0;
      if(!isOpen())return;
      // Слева поле начинается у верхней кромки окна. Высота панели справа
      // меняется при открытии групп и переносе кнопок на новую строку.
      const fields=visibleFields();
      const manual=layouts.get(fields.key);
      const widths=manual??(vacant.hidden?null:[flatShare,100-flatShare]);
      const grid=widths?widths.map((weight,i)=>fieldTrack(weight,i,!!manual)).join(' '):'';
      if(body.style.gridTemplateColumns!==grid)body.style.gridTemplateColumns=grid;
      // При свёрнутом 3D панель управления остаётся над таблицей ходов.
      const fullLeft=!slices.hidden&&fields.nodes.length>1;
      const slim=fullLeft&&flatColumn.clientWidth<brand.offsetWidth;
      flatColumn.classList.toggle('ls-slim-flat',slim);
      flatColumn.classList.toggle('ls-flat-rail',slim&&flatColumn.clientWidth<80);
      panel.classList.toggle('ls-full-left',fullLeft);
      const compact=panel.clientWidth<=540||panel.clientWidth<=850&&panel.clientHeight<480;
      const inField=fullLeft&&!compact&&(!vacant.hidden||canvases[1].clientWidth>=180);
      panel.classList.toggle('ls-empty-field',!vacant.hidden);
      panel.classList.toggle('ls-in-field',inField);
      const header=windowButtons.getBoundingClientRect();
      const headerRight=header.right;
      panel.classList.toggle('ls-header-wrap',panel.clientWidth-headerRight<460);
      panel.style.setProperty('--header-right',Math.ceil(headerRight)+'px');
      if(inField){
        const rect=primaryField().getBoundingClientRect();
        panel.style.setProperty('--field-top',(rect.left<headerRight?header.bottom+2:0)+'px');
        panel.style.setProperty('--field-left',rect.left+'px');
        panel.style.setProperty('--field-width',rect.width+'px');
      }else if(fullLeft){
        const inset=flatColumn.offsetWidth+1+'px';
        if(panel.style.getPropertyValue('--flat-inset')!==inset)panel.style.setProperty('--flat-inset',inset);
        const lift=(body.getBoundingClientRect().top-panel.getBoundingClientRect().top)+'px';
        if(panel.style.getPropertyValue('--flat-lift')!==lift)panel.style.setProperty('--flat-lift',lift);
      }
      placePlayer();
      syncTurnScale();
      placeDividers(fields.nodes);
      let guideY=null;
      tools3d.paint();
      const {n,stage:scaleStage}=depthSettings();
      const all=mode==='all',stage=all?Math.min(turn,scale.maxStage()):scaleStage;
      const half=Math.max(1,stage);
      const live=paths[mode]?visiblePhase():0;
      for(const button of panel.querySelectorAll('[data-view]')){
        const [a,b]=views[button.dataset.view];
        button.setAttribute('aria-pressed',String(Math.abs(Math.cos(yaw-a))>1-1e-9&&Math.abs(pitch)===Math.abs(b)));
      }
      for(const [index,canvas] of canvases.entries()){
        if(columns[index].section.hidden||canvas.hidden)continue;
        const flat=index===0&&!pairMode(mode),w=canvas.clientWidth,h=canvas.clientHeight;
        const xor=xorOn&&!flat,through=xor&&xorRay;
        const kind=kindAt(index),chain=kind==='chain',queue=kind==='queue',twist=twisted(kind);
        const decrement=subtracts(kind),spiral=isSpiral(kind),split=pairMode(kind);
        const cut=flat||split?null:rowCut()||tools3d.cut;
        const roll=flat?0:tools3d.state.roll;
        const shift=flat?[0,0,0]:tools3d.state.shift;
        const layer=spiral&&kind===rowKind&&!flat?spiralLayer():null;
        const crop=cut?.axis===1&&tools3d.state.crop&&!chain&&layer===null;
        const verticalZeros=!flat&&crossZerosActive();
        const firstY=verticalZeros?0:Number(mirroredSnake(kind)),lastY=verticalZeros?n+1:n;
        const stack=flat?null:rulesActive()?ruleStack(n,turn):verticalBits()?ruleStack(n,turn,lines):null;
        const yCenter=i=>!stack?i:i<1?0:i>n?stack.height+1:stack.centers[i];
        const stackLo=layer??(crop?cut.lo:firstY),stackHi=layer??(crop?cut.hi:lastY);
        const yStart=stack?yCenter(stackLo)-(stack.heights[stackLo]||0):0;
        // При перемещении границы открытые ячейки сохраняют координаты и масштаб.
        const rows=flat&&fromBits()?lines.length:stack?yCenter(stackHi)+(stack.heights[stackHi]||0)-yStart+1:crop?cut.hi-cut.lo+1:layer!==null?1:kind==='down'?3:split?2:chain?1:lastY+1-firstY;
        const origin=paths[kind]?0.5:split?-0.5:chain?turn*focus:queue||decrement||!stage?0:.5;
        const hoveredKind=kindAt(hoverIndex);
        const highlight=slices.hidden&&hover!==null&&(hoveredKind==='chain')===chain&&(pairMode(hoveredKind))===split?hover:null;
        if(!w||!h)continue;
        const ctx=canvas.getContext('2d'),ratio=Math.min(2,window.devicePixelRatio||1);
        // Поворот башни не меняет отдельную развёртку. Её холст и карта
        // попаданий остаются действительны до смены данных, размеров или масштаба.
        if(flat&&!slices.hidden){
          const key=[w,h,ratio,flatZoom,flatPan,headerRight,header.bottom,canvas.offsetTop,showStrip.offsetTop].join('/');
          if(flatFrame===key)continue;
          flatFrame=key;
        }
        if(canvas.width!==Math.round(w*ratio)||canvas.height!==Math.round(h*ratio)){
          canvas.width=Math.round(w*ratio);canvas.height=Math.round(h*ratio);
        }
        ctx.setTransform(ratio,0,0,ratio,0,0);ctx.clearRect(0,0,w,h);
        ctx.textAlign='center';ctx.textBaseline='middle';ctx.lineJoin='round';
        const angle=flat?0:yaw,tilt=flat?0:pitch;
        const frontInset=paths[kind]&&Math.abs(Math.cos(tilt))<1e-8;
        const foot=!flat&&!split&&tools3d.state.axes&&w>131&&w<320&&h>320&&(!compact||h<480)?130:0;
        const mainH=frontInset?h*.4:h-foot;
        const phase=paths[kind]?(all?Math.min(2*turn,paths[kind].length-1):[0,live,pairEnd()][index]):0;
        const cells=paths[kind]?pairAt(kind,phase):null;
        const c=Math.cos(angle),s=Math.sin(angle),sp=Math.sin(tilt),cp=Math.cos(tilt);
        const axes=[[c,s*sp,s*cp],[0,cp,-sp],[-s,c*sp,c*cp]];
        const lastVisible=Math.min(n,(layer??(cut?.axis===1?cut.hi:n))+Number(verticalZeros));
        let reach=spiral?spiralRadius(kind,Math.min(turn,maxEnd(lastVisible,kind)))+.5:1.5;
        if(!flat&&!fromBits()&&bends.has(kind))for(const [i,{point}] of bends.get(kind)){
          if(i>n||(layer!==null&&layer!==i)||turn<moveCount(i,kind))continue;
          reach=Math.max(reach,Math.abs(point.x)+.5,Math.abs(point.z)+.5);
        }
        if(numberCross())reach=crossReach(lastVisible,turn,flat)+.5;
        const rx=split?1:decrement?(flat&&!numberCross()?Math.min(turn,maxEnd(n,kind))+.5:reach):chain?(turn+1)/2:queue?1.5:flat?half:Math.ceil(half/2);
        const rz=flat?0:decrement?reach:chain||queue||split ? .5:Math.floor(half/2)+.5;
        // Размер ребра зависит от ракурса при вписывании, а не от поворота камеры.
        const [fitYaw,fitPitch,fitRoll]=flat?[0,0,0]:tools3d.fitView;
        const fc=Math.abs(Math.cos(fitYaw)),fs=Math.abs(Math.sin(fitYaw));
        const width=2*(rx*fc+rz*fs);
        const height=Math.max(1,rows)*Math.cos(fitPitch)+2*Math.abs(Math.sin(fitPitch))*(rx*fs+rz*fc);
        const insetY=flat&&fullLeft?Math.min(h*.25,brand.offsetHeight)
          :inField&&index===1?Math.min(h*.25,Math.max(player.offsetHeight,fieldTools.offsetTop+toolbar.offsetHeight+6)):0;
        const rail=flat&&slim&&w<80;
        const gutter=rail?w:flat&&spiral&&w>=80?get('[data-seq-edit]').offsetWidth:0;
        const independent=flat&&!slices.hidden;
        // Под вписанным полем оставляем место для записи и нижнего ряда кнопок.
        const toolRows=independent&&w-gutter<counter.offsetWidth+(textToggle.hidden?5:6)*(gutter+2)+4?2:1;
        const footer=independent?finalLine.offsetHeight+(slim?0:toolRows*(gutter+2))+4:0;
        const bottomInset=Math.min(h*.36,footer);
        const fitH=paths[kind]&&Math.abs(Math.cos(fitPitch))<1e-8?h*.4:h-foot-insetY*(flat?1:2)-bottomInset;
        const sliceRow=independent?currentSliceRow(firstY,n):null;
        // На узком телефоне правая колонка бывает шириной всего в две кнопки.
        const zoomInset=!flat&&spiral&&w<180?Math.min(w/2,get('.depth-scale').offsetWidth+5):0;
        const cellWidth=w-gutter-zoomInset;
        const fitUnit=Math.min(split?120:70,rail?70:Math.max(.001,(cellWidth-(zoomInset?4:20))/(fitRoll%2?height:width)),Math.max(.001,(fitH-14)/(fitRoll%2?width:height)));
        const unit=fitUnit*(independent?flatZoom:zoom);
        const offset=stack?yStart+(rows-1)*(layer===null?focus:.5):layer??(split?(rows-1)/2:(crop?cut.lo:firstY)+(independent?.5:focus)*(rows-1));
        const scene=flat?null:tools3d.project(canvas,ctx,axes,w,mainH,unit,origin,offset,rx,rz,rows,foot,focus,zoomInset);
        const basis=scene?.vectors||axes;
        let [cx,cy]=scene?.center||[cellWidth/2,mainH/2];
        if(independent){
          flatHalfHeight=(rows-1)*unit/(2*h*flatZoom);
          flatPan=boundFlatPan(flatPan);
          cy+=flatPan*h+(insetY-bottomInset)/2;
        }else if(flat){
          cx+=tools3d.state.panX*w;
          cy+=tools3d.state.panY*h;
        }
        const faces=cubeFaces(basis,unit);
        const points=[],pick=picks[index]=[];
        pick.viewport={w:w-gutter,h:mainH,top:independent?(insetY-bottomInset)/2:foot};
        if(rail){
          guideY=drawRowScale(ctx,pick,kind,n,firstY,unit,offset,cy,gutter,w,h,highlight,[]);
          continue;
        }
        const paired=mirroredSnake(kind);
        // On an axial view a trail and a number may share the entire face.
        // Keep the nearest number, or a bit if only trails occupy this ray.
        const alongY=Math.abs(cp)<1e-8;
        const seenTrails=!rulesActive()&&!verticalZeros&&!xor&&spiral&&layer===null&&alongY&&showTrace?new Map():null;
        const alongZ=Math.abs(sp)<1e-8&&Math.abs(s)<1e-8;
        const alongX=Math.abs(sp)<1e-8&&Math.abs(c)<1e-8;
        const rays=!flat&&(alongY||alongZ||alongX)?new Map():null;
        const panMargin=Math.abs(roll%2?cx-w/2:flat?cy-mainH/2:scene.screenY);
        const radius=cp<.001?lastY:Math.ceil((((roll%2?w:h)+2*panMargin)/(2*unit)+2*(spiral?reach:half)+2+Math.abs(shift[0])+Math.abs(shift[2]))/cp);
        function add(i,row,trail,value=i,y=i,zeroY=null){
          // Фильтруем до выбора ближайшего кубика, не сдвигая путь и не закрывая дальние нули.
          if(spiral&&!showSpiralOnes&&(trail?value%2===1:value===1))return;
          const {x,z,y:dy=0}=zeroY?zeroY:decrement?decrementPoint(i,row,flat,kind):
            chain?{x:i,z:0}:queue||split?{x:row,z:0}:excelPoint(row,flat,twist);
          if(cut){
            const coord=cut.axis===0?x:cut.axis===1?(chain?0:y):z;
            if(coord<cut.lo||coord>cut.hi)return;
          }
          if(paired&&!zeroY&&!chessVisible(i,row,flat?null:{x,z}))return;
          if(stack)y=yCenter(y)+dy;
          const u=x-origin,v=chain?0:y-offset;
          const px=cx+(basis[0][0]*u+basis[1][0]*v+basis[2][0]*z)*unit;
          const py=cy+(basis[0][1]*u+basis[1][1]*v+basis[2][1]*z)*unit;
          if(px<-unit||px>w+unit||py<-unit||py>h+unit)return;
          const point={px,py,d:(s*u+c*z)*cp-v*sp,i,trail,value};
          if(spiral&&!slices.hidden&&i===n&&!zeroY)point.finalRow=true;
          if(independent&&numbered)point.flatX=x;
          if(paired&&!zeroY&&chessActive()&&!xor)point.chess=chessColor(i,row);
          if(xor)point.bit=chain?+chainBit(i):trail&&kind!=='parity'&&!decrement?0:value&1;
          if(!rays){points.push(point);return;}
          const key=alongY?x+','+z:(chain?0:y)+','+(alongZ?x:z);
          const old=rays.get(key);
          if(xor&&old){
            const front=point.d>old.d?point:old;
            if(through)front.bit=old.bit^point.bit;
            rays.set(key,front);
            return;
          }
          if(!old||(!stack&&!verticalZeros&&old.trail!==trail?old.trail:point.d>old.d))rays.set(key,point);
        }
        if(cells){
          for(const [id,x,y,value] of cells)add(id,x,false,value,y);
        }else if(split){
          // Both daughters share the upper zero's ID, but occupy different rows.
          const phase=all?(turn?2:0):index;
          add(1,phase?-1:0,false);
          add(0,0,false,Number(phase===2));
          if(phase===2)add(0,0,false,1,1);
        }else if(chain){
          const start=turn&&!showTrace?1:0;
          if(alongX&&!cut)add(s>0?turn:start,0,false);
          else for(let i=start;i<=turn;i++)add(i,0,false);
        }else for(let yIndex=layer??(stack?firstY:Math.max(n>=2||spiral?firstY:1,Math.floor(offset-shift[1]-radius)));yIndex<=(layer??(stack?lastY:Math.min(lastY,offset-shift[1]+radius)));yIndex++){
          if(stack&&cp>=.001&&Math.abs(yCenter(yIndex)-offset+shift[1])>radius+(stack.heights[yIndex]||0))continue;
          const i=seenTrails&&sp<0?lastY+firstY-yIndex:yIndex;
          if(cut?.axis===1&&(i<cut.lo||i>cut.hi))continue;
          if(verticalZeros){
            crossZeros(i,n,(_,k,p)=>add(clamp(i,1,n),k,true,0,i,p));
            if(i<1||i>n)continue;
          }
          if(decrement){
            const end=rowEnd(i,kind),moved=Math.min(turn,end);
            if(paired){
              if(fromBits()||!moved||!showSpiralOnes){
                pairedCells(kind,i,moved,showTrace?1:Math.max(1,moved),add);continue;
              }
              // В развёртке ±k, в объёме противоположные точки одного витка.
              let start=showTrace?1:moved;
              if(seenTrails){
                const key=numberCross()?splitCount(i):(rowAngles.get(kind).get(i)||0)*4+i%4;
                start=Math.min(moved,1+(seenTrails.get(key)||0));
                seenTrails.set(key,Math.max(moved-1,seenTrails.get(key)||0));
              }else if(unit<3&&layer===null&&n>512&&!xor)start=moved;
              pairedCells(kind,i,moved,start,add);
              continue;
            }
            if(seenTrails){
              // От ближних слоёв к дальним. Совпадающие части пути можно пропускать
              // только у рядов той же фазы, чётности и с тем же ручным поворотом.
              const angle=rowAngles.get(kind).get(i)||0;
              const key=kind==='sides'&&i<=4?-i-1:angle*8+i%8;
              const seen=seenTrails.get(key)||0;
              for(let k=seen;k<moved;k++)add(i,k,true,i-k);
              if(moved>seen)seenTrails.set(key,moved);
            }else if(showTrace&&(unit>=3||spiral&&(layer!==null||n<=512))){
              // В общей клетке рисуем один кубик с обеими цифрами.
              const first=flat||spiral?0:Math.max(0,moved-3);
              for(let k=first;k<moved;k++)add(i,k,true,i-k);
            }
            add(i,moved,false,i-moved);
            continue;
          }
          // Number 0 follows 2, as in addScaleZeros. A trail is a vacated cell.
          const row=queue?queueX(i):rowAt(i,stage);
          if(queue){
            if(row&&showTrace&&unit>=3)add(i,0,true);
          }else if(i&&showTrace&&unit>=3){
            // After a full turn, the number occupies one of the four
            // visited cells again. Only the other three can hold a trail bit.
            const start=row<0?0:1;
            const first=twist&&!flat?Math.max(start,Math.abs(row)-3):start;
            for(let k=first;k<Math.abs(row);k++)add(i,Math.sign(row)*k,true);
          }
          add(i,row,false);
        }
        if(rays)for(const point of rays.values())points.push(point);
        points.sort((a,b)=>a.d-b.d);
        ctx.font='bold '+clamp(Math.floor(unit*.54),7,22)+'px monospace';
        // Соединяем правый номер с ближайшим к шкале краем ряда в объёме.
        function connectRow(){
          if(all||flat||guideY===null||!spiral||highlight===null)return;
          let edge=null;
          for(const p of points)if(p.i===highlight&&(!edge||p.px<edge.px))edge=p;
          if(!edge)return;
          const x=edge.px-unit*(Math.abs(basis[0][0])+Math.abs(basis[1][0])+Math.abs(basis[2][0]))/2;
          if(x<2)return;
          ctx.save();ctx.strokeStyle='#66e2ff';ctx.lineWidth=1.4;
          const startY=guideY+canvases[0].getBoundingClientRect().top-canvas.getBoundingClientRect().top;
          ctx.setLineDash([5,4]);ctx.beginPath();ctx.moveTo(0,clamp(startY,1,h-1));
          ctx.lineTo(x,edge.py);ctx.stroke();ctx.restore();
        }
        const planeRow=scene&&spiral&&!slicePanel.hidden?currentSliceRow(Number(paired),n):null;
        const planeY=planeRow===null?null:yCenter(planeRow)-sliceDirection*((stack?.heights[planeRow]||0)+.5);
        const tinted=colorRows&&!slices.hidden&&spiral;
        if(through&&!rays){
          drawProjection(ctx,points,faces,unit,ratio,pick,spiral?highlight:null,false,tinted?rowNumber(0,kind):null);
          if(frontInset)drawFront(ctx,cells,rows,w,h,mainH,pick,highlight);
          connectRow();scene?.overlay(layer??(spiral&&rowKind===kind?rowIndex:null),planeY);
          continue;
        }
        if(gutter)drawRowBands(ctx,unit,w-gutter,h,offset,cy);
        if(independent){
          const bottom=cy+(n+.5-offset)*unit;
          ctx.fillStyle='rgba(255,131,219,.14)';
          ctx.fillRect(0,bottom-unit,w-gutter,unit);
          if(fromBits()&&showRowText)drawRowText(ctx,w-gutter,h,cy,offset,unit);
          // Если под рядом свободно, поднимаем подпись к нему. При прокрутке
          // и увеличении она остаётся доступна под холстом, вне зоны кнопок.
          if(!boundary.hidden){
            edgeY=bottom;rowUnit=unit;
            const pinned=bottom<insetY||bottom>h;
            boundary.classList.toggle('ls-pinned',pinned);
            Object.assign(boundary.style,{top:canvas.offsetTop+(pinned?h:bottom)+'px',width:(w-gutter)+'px'});
          }
          const gap=h-bottom;
          const required=openRows&&fromBits()?finalLine.offsetHeight:footer;
          const lift=gap>=required+4&&bottom>=insetY?gap-4:0;
          finalLine.classList.toggle('ls-under-row',!!lift);
          finalLine.style.transform='translateY('+(-lift)+'px)';
        }
        const solid=simple&&!flat;
        const palette=solid?new Map():null;
        function rgb(color){
          if(!palette.has(color))palette.set(color,parseInt(color.slice(1),16));
          return palette.get(color);
        }
        if(tinted)for(const face of faces)face.light=1;
        if(!solid&&unit<3)pick.tiny=points;
        const stamp=!solid&&unit>=3&&unit<10&&points.length>1000&&!frontInset
          ?smallCubes(ctx,faces,unit,ratio,points,pick,flat):null;
        for(const point of points){
          const {px,py,i,value}=point;
          const trail=xor||point.trail;
          // Keep the source row for selection and the pre-move value for its trail.
          const one=xor?point.bit:trail&&(kind==='parity'||decrement)&&value%2===1;
          const over=spiral&&i===highlight;
          const inSlice=i===sliceRow;
          const selected=spiral&&rowKind===kind&&rowIndex===i;
          const active=selected||i===highlight||((chain||queue)&&turn>0&&highlight===null&&i===turn);
          const base=chain?chainBit(i)==='0':!value;
          const snake=isSnake(kind)&&i>0;
          // Центральный ноль выделяем отдельно от нулей между единицами.
          const commonZero=paired&&!fromBits()&&!trail&&i>0&&value===0;
          const color=active?'#ffe48c':snake?(i%2?'#74dfff':'#ffad72'):base?'#91a6b2':split&&i===0?'#008a61':levelColors[chain?0:Math.abs(branch(i))-1];
          const digit=xor?point.bit:trail?+one:value;
          const fill=tinted?rowFill(rowNumber(i,kind),digit):point.chess&&!commonZero&&!over?point.chess:inSlice&&!over?selectedFill(commonZero):commonZero?'#e99aff':over?'#66e2ff':one?'#155746':trail?'#193042':color;
          if(!solid&&unit<3){
            ctx.fillStyle=fill;
            ctx.fillRect(px-unit/2,py-unit/2,Math.max(1,unit),Math.max(1,unit));continue;
          }
          const stroke=point.finalRow&&!flat?finalRowColor:tinted?(inSlice||selected?'#ffde77':'#081824'):inSlice?(over?'#238aa1':'#be8414'):selected?'#ffcb54':over?'#cefbff':active?'#fff2bd':one?'#66d4a6':trail?'#3d6175':'#081824';
          if(unit>=10){
            point.ink=tinted?rowInk(digit):point.chess||inSlice||over?'#081824':one?'#d0ffe0':trail?'#9eb9ca':active||base||snake?'#101820':'#ffffff';
            point.digit=xor?String(point.bit):chain?chainBit(i):trail?String(+one):String(value);
          }
          if(solid){
            point.rgb=rgb(fill);
            point.edge=rgb(stroke);
            continue;
          }
          const alpha=!point.finalRow&&!tinted&&!over&&!xor&&trail&&!flat ? (kind==='parity'||decrement ? .78:.45) : 1;
          const lineWidth=point.finalRow&&!flat?Math.min(2,unit/4):active?1.6:.75;
          if(stamp){stamp(px,py,fill,stroke,lineWidth,alpha);continue}
          const path=new Path2D();
          ctx.globalAlpha=alpha;
          let tx=0,ty=0;
          for(const face of faces){
            const poly=new Path2D();
            for(const [x,y] of face.points){
              poly.lineTo(px+x,py+y);
              if(face.label){tx+=x/4;ty+=y/4;}
            }
            poly.closePath();path.addPath(poly);
            ctx.fillStyle=fill;ctx.fill(poly);
            ctx.fillStyle='rgba(0,8,18,'+(flat?0:1-face.light)+')';ctx.fill(poly);
            ctx.strokeStyle=stroke;
            ctx.lineWidth=lineWidth;ctx.stroke(poly);
          }
          if(unit>=10){
            ctx.fillStyle=point.ink;
            if(point.flatX!=null&&unit>=30)drawBitLabel(ctx,px+tx,py+ty,unit,point.digit,bitAddress(i,point.flatX));
            else ctx.fillText(point.digit,px+tx,py+ty,unit*.83);
          }
          ctx.globalAlpha=1;
          pick.push({i,path,bit:point.bit,flatX:point.flatX});
        }
        if(solid)drawProjection(ctx,points,faces,unit,ratio,pick,highlight,true);
        if(frontInset)drawFront(ctx,cells,rows,w,h,mainH,pick,highlight);
        stamp?.finish();
        if(independent&&sourceParts.length){
          // Рамка охватывает ровно найденный интервал, включая начальные нули.
          ctx.save();
          const edge=Math.min(3,unit*.16);
          ctx.lineWidth=edge;ctx.strokeStyle='#53ff93';ctx.fillStyle='rgba(25,255,129,.32)';
          for(const {row,col,size} of sourceParts){
            const x=cx+(col-lines[row].length/2)*unit;
            const y=cy+(row+.5-offset)*unit;
            ctx.fillRect(x,y,size*unit,unit);
            ctx.strokeRect(x+edge/2,y+edge/2,size*unit-edge,unit-edge);
            if(unit>12){
              ctx.save();
              ctx.strokeStyle='#065031';ctx.lineWidth=1;
              ctx.strokeRect(x+edge,y+edge,size*unit-2*edge,unit-2*edge);
              ctx.restore();
            }
          }
          ctx.restore();
        }
        if(independent){
          const bottom=cy+(n+.5-offset)*unit;
          ctx.fillStyle=finalRowColor;
          ctx.fillRect(0,bottom-1,w-gutter,2);
        }
        if(gutter)guideY=drawRowScale(ctx,pick,kind,n,firstY,unit,offset,cy,gutter,w,h,highlight,points);
        else connectRow();
        scene?.overlay(layer??(spiral&&rowKind===kind?rowIndex:null),planeY);
      }
      tools3d.placeView();
      drawSlices(n);
      drawMotion();
      placeEdgeButtons();
    }
    function schedule(){if(!frame&&isOpen())frame=requestAnimationFrame(draw);}
    function open(){
      if(panel.open)return;
      scale.enableExcel();
      if(!useTurns()&&!pairMode(mode))sharedStep=currentStep();
      panel.showModal();refresh();
    }
    if(standalone){
      get('[data-return]').onclick=()=>{save();location.assign(depthPageUrl('level-scale.html'));};
    }else{
      scale.board.querySelector('[data-excel-depth]').onclick=()=>{open();save();};
      get('[data-return]').onclick=()=>panel.close();
    }
    function restorePan(){
      if(drag.flat){
        flatZoom=drag.zoom;flatPan=drag.pan;cancelSizing(drag.resize);
        describeColumns(depthSettings().n,turn,scale.maxStage());
      }else{
        tools3d.state.panX=drag.startX;
        tools3d.state.panY=drag.startY;
      }
    }
    panel.onclose=()=>{stop();tools3d.stop();drag=null;save();};
    panel.oncancel=e=>{
      if(e.target!==panel)return;
      e.preventDefault();
      if(rangeActive())removeEnd();
    };
    (standalone?document:panel).addEventListener('keydown',e=>{
      if(editor.open||e.defaultPrevented)return;
      if(e.key==='Escape'&&drag?.tower){
        e.preventDefault();e.stopPropagation();
        restorePan();
        drag.canvas.releasePointerCapture(drag.id);drag=null;schedule();save();return;
      }
      if(e.key==='Escape'&&rangeActive()){e.preventDefault();e.stopPropagation();removeEnd();return;}
      if(e.key==='Escape'&&tools3d.escape()){e.preventDefault();e.stopPropagation();return;}
      if(e.target.matches('input,select,textarea'))return;
      if((e.key==='ArrowUp'||e.key==='ArrowDown')&&!e.altKey&&!e.ctrlKey&&!e.metaKey&&!tools3d.state.locked){
        const visible=(canvas,i)=>i>0&&canvas.offsetWidth&&canvas.offsetHeight;
        const canvas=visible(canvases[hoverIndex],hoverIndex)?canvases[hoverIndex]:canvases.find(visible);
        if(!canvas||pairMode(mode))return;
        e.preventDefault();e.stopPropagation();xorTip.hidden=true;
        tools3d.panY(canvas,(e.key==='ArrowDown'?1:-1)*(e.shiftKey?64:16));
        save();return;
      }
      if(e.key==='ArrowRight'||e.key==='ArrowLeft'){
        e.preventDefault();e.stopPropagation();stop();moveStep(e.key==='ArrowRight'?1:-1);
      }
    });
    input.onchange=()=>{
      if(!input.value||!input.validity.valid){refresh();return;}
      stop();
      const count=input.valueAsNumber;
      if(fromBits()){
        const complete=turn===sourceLimit;
        setSourceCount(count);
        turn=complete?sourceLimit:Math.min(turn,sourceLimit);
      }else{
        if(mode!=='chain')scale.setDepthCount(count);
        turns=count;
        turn=Math.min(turn,turns);
      }
      sharedStep=currentStep();
      focus=.5;zoom=1;tools3d.refit();refresh();save();
    };
    function moveStep(direction){
      const k=currentStep();
      step(k+direction*(paths[mode]&&k%2===0?2:1));
    }
    prev.onclick=()=>{stop();moveStep(-1);};
    next.onclick=()=>{stop();moveStep(1);};
    play.onclick=()=>{
      if(timer){stop();return;}
      if(currentStep()===lastStep()){
        step(firstStep());
        transition=null;
      }
      play.textContent='Ⅱ';play.setAttribute('aria-label','Пауза');
      timer=setInterval(()=>{
        if(document.hidden)return;
        step(currentStep()+1);
        if(currentStep()>=lastStep())stop();
      },1000);
    };
    modeButtons[0].onclick=()=>{
      const clear=columns.every(col=>!folded.has(col.key));
      for(const {key} of columns){
        if(clear)folded.add(key);
        else folded.delete(key);
      }
      refresh();save();
    };
    function selectMode(nextMode,keepTurn=false){
      stop();
      if(mode==='all')sharedStep=turn;
      transition=null;
      if(pairMode(nextMode))splitPhase=nextMode==='split'?2:0;
      if((nextMode==='stairs')!==(mode==='stairs'))[showTrace,otherTrace]=[otherTrace,showTrace];
      if(mode!==nextMode)cutEnd=null;
      mode=nextMode;
      if(useTurns()){
        turn=fromBits()?(keepTurn?Math.min(sharedStep,sourceLimit):sourceLimit):mode==='chain'?sharedStep:Math.min(sharedStep,scale.settings().n);
        turns=Math.max(turns,turn);
      }else if(!pairMode(mode))scale.setStage(Math.min(sharedStep,scale.maxStage()));
      refresh();save();
    };
    slider.oninput=()=>{stop();sharedStep=turn=slider.valueAsNumber;followTurn=true;refresh();};
    slider.onchange=save;
    turnInput.onchange=()=>{
      if(!turnInput.value||!turnInput.validity.valid){turnInput.value=turn;return;}
      stop();step(turnInput.valueAsNumber);
    };
    trace.onclick=()=>{showTrace=!showTrace;refresh();save();};
    for(const button of panel.querySelectorAll('[data-view]'))button.onclick=()=>{
      if(button.dataset.view==='iso'){tools3d.stop();tools3d.state.roll=0;[yaw,pitch]=views.iso;schedule();save();}
      else tools3d.setView(...views[button.dataset.view]);
    };
    get('[data-fit-depth]').onclick=()=>{zoom=1;focus=.5;tools3d.refit();tools3d.reset();schedule();save();};
    function zoomBy(factor,u=0,v=0){
      const next=clamp(zoom*factor,minZoom,maxZoom);
      const state=tools3d.state;
      if(state.locked||zoom===next)return;
      state.panX=zoomAt(state.panX,u,next/zoom);
      state.panY=zoomAt(state.panY,v,next/zoom);
      zoom=next;
      focus=zoom<=1?.5:clamp(focus,.5/zoom,1-.5/zoom);
    }
    const tools3d=window.createLevelDepthControls({panel,query,save,schedule,zoomBy,minZoom,maxZoom,
      read:()=>({yaw,pitch,zoom,flat:mode==='flat',n:depthSettings().n}),
      update:p=>{
        yaw=p.yaw??yaw;pitch=p.pitch??pitch;zoom=p.zoom??zoom;
        focus=zoom<=1?.5:clamp(p.focus??focus,.5/zoom,1-.5/zoom);schedule();
      },
      clearLayer:()=>{cutEnd=null;onlyRow=false;syncRowSelection(depthSettings().n);lastSlice='';}
    });
    brand.after(windowButtons);
    windowButtons.append(motionButton,chessToggle);
    // Управление в начале панели 3D, вне списка перемещаемых кнопок.
    const layerTools=document.createElement('div');
    layerTools.className='ls-layer-tools';
    layerTools.setAttribute('role','group');
    layerTools.setAttribute('aria-label','Слой, срез и крест');
    const crossTools=document.createElement('div');
    crossTools.className='ls-cross-tools';
    crossTools.innerHTML=`<button type="button" data-cross-rows title="Крест">Крест</button>
      <div><button type="button" data-rule-open aria-label="Настройки креста">⚙</button><button type="button" data-cross-odd></button><button type="button" data-cross-even></button>
        <button type="button" data-cross-zeros aria-label="Нули над и под единицами по оси Y">0↕</button></div>`;
    const crossToggle=crossTools.querySelector('[data-cross-rows]');
    const crossAxes=crossTools.querySelectorAll('[data-cross-odd],[data-cross-even]');
    const crossZeroButton=crossTools.querySelector('[data-cross-zeros]');
    const settingsButton=crossTools.querySelector('[data-rule-open]');
    const rulesPanel=document.createElement('aside');
    rulesPanel.className='ls-cross-settings';
    rulesPanel.hidden=true;
    rulesPanel.setAttribute('aria-label','Правила креста');
    rulesPanel.innerHTML='<header><strong>✥ Рекурсивный крест</strong>'+
      '<button type="button" data-rule-close aria-label="Закрыть настройки" title="Закрыть настройки без изменения режима">×</button></header>'+
      '<div data-bit-rules hidden>'+
      '<div class="ls-rule-modes" role="group" aria-label="Оси рядов">'+
      '<button type="button" data-bit-pair title="Отдельные оси для нечётных и чётных рядов">По рядам</button>'+
      '<button type="button" data-bit-single title="Одна общая ось для всех рядов">Одна ось</button></div>'+
      ['Нечётные ряды','Чётные ряды','Все ряды'].map((label,index)=>
        '<div class="ls-rule-line" data-bit-group="'+index+'"><span>'+label+'</span>'+
        ['X','Y','Z'].map(axis=>'<button type="button" data-bit-axis="'+axis+'" title="'+label+' по оси '+axis+'" aria-label="'+label+' по оси '+axis+'">'+axis+'</button>').join('')+'</div>'
      ).join('')+
      '<small>Номер ряда берётся со шкалы после переноса. Знак направления меняется кнопками «Неч.» и «Чёт.» рядом с ⚙.</small></div>'+
      '<div data-number-rules><div class="ls-rule-modes" role="group" aria-label="Вид креста">'+
      '<button type="button" data-rules-apply title="1 · Разные оси для чётных и нечётных частей">Рекурсивный</button>'+
      '<button type="button" data-rules-single title="2 · Одна ось для чётных и нечётных частей">Одноосный</button>'+
      '<button type="button" data-rules-default title="Обычный крест для сравнения">Обычный</button></div>'+
      '<div class="ls-rule-head"><span>На каждом ходу</span><span>Центр</span><span>Ось раскрытия</span></div>'+
      ['Чётные','Нечётные'].map((label,p)=>
        '<div class="ls-rule-line" data-parity="'+p+'">'+
        '<label><input type="checkbox" data-enabled>'+label+'</label>'+
        '<button type="button" data-mid title="Центр '+p+' · включить или выключить группу" aria-label="'+label+' · центр '+p+'">'+p+'</button>'+
        ['X','Y','Z'].map(axis=>'<button type="button" data-axis="'+axis+'" aria-label="'+label+' по '+axis+'">'+axis+'</button>').join('')+'</div>'
      ).join('')+
      '<small data-rule-help></small></div>'+
      '<output></output>';
    panel.append(rulesPanel);
    const ruleLines=[...rulesPanel.querySelectorAll('[data-parity]')];
    const previewRules=rulesPanel.querySelector('output');
    const bitRules=rulesPanel.querySelector('[data-bit-rules]');
    const numberRules=rulesPanel.querySelector('[data-number-rules]');
    const bitPair=bitRules.querySelector('[data-bit-pair]'),bitSingle=bitRules.querySelector('[data-bit-single]');
    const bitGroups=bitRules.querySelectorAll('[data-bit-group]');
    bitPair.onclick=()=>{singleBits=false;changeCross()};
    bitSingle.onclick=()=>{singleBits=true;commonBitAxis||=bitAxes[0];changeCross()};
    bitGroups.forEach((group,index)=>{
      for(const button of group.querySelectorAll('[data-bit-axis]'))button.onclick=()=>{
        if(index===2)commonBitAxis=button.dataset.bitAxis;
        else bitAxes[index]=button.dataset.bitAxis;
        changeCross();
      };
    });
    function syncBitRules(){
      const single=singleBits;
      rulesPanel.querySelector('header strong').textContent='✥ Крест · Своя';
      bitPair.setAttribute('aria-pressed',String(!single));
      bitSingle.setAttribute('aria-pressed',String(single));
      bitGroups.forEach((group,index)=>{
        group.hidden=(index===2)!==single;
        const selected=index===2?bitAxis(1):bitAxes[index];
        for(const b of group.querySelectorAll('[data-bit-axis]'))b.setAttribute('aria-pressed',String(b.dataset.bitAxis===selected));
      });
      const i=currentSliceRow(1,lines.length);
      previewRules.textContent='Ряд '+i+' · '+(crossSigns[1-i%2]>0?'+':'−')+bitAxis(i)+' · битов '+lines[i-1].length;
    }
    const ordinaryButton=rulesPanel.querySelector('[data-rules-default]');
    const recursiveButton=rulesPanel.querySelector('[data-rules-apply]');
    const singleButton=rulesPanel.querySelector('[data-rules-single]');
    function selectRuleMode(single){
      if(single!==oneAxis()){
        const code=altRules||(single?'1Z1Z':'1Z1X');
        altRules=ruleCode();
        for(let p=0;p<2;p++){
          ruleOn[p]=code[2*p]==='1';
          ruleAxes[p]=code[2*p+1];
        }
      }
      useRuleSettings(true);
    }
    function useRuleSettings(enabled){
      stop();
      if(enabled!==recursiveCross){
        const previous=turn,finished=turn>0&&turn===lastStep();
        recursiveCross=enabled;
        // Первое сравнение готовых фигур. Далее каждый режим помнит свой ход, включая 0.
        turn=compareTurn??(finished?lastStep():previous);
        compareTurn=previous;
      }
      changeCross();
    }
    function toggleRuleWindow(){
      ruleOpen=!ruleOpen;
      syncCross();save();
    }
    settingsButton.onclick=rulesPanel.querySelector('[data-rule-close]').onclick=toggleRuleWindow;
    ordinaryButton.onclick=()=>useRuleSettings(false);
    recursiveButton.onclick=()=>selectRuleMode(false);
    singleButton.onclick=()=>selectRuleMode(true);
    ruleLines.forEach((line,p)=>{
      const box=line.querySelector('input');
      box.onchange=()=>{ruleOn[p]=box.checked;useRuleSettings(true)};
      line.querySelector('[data-mid]').onclick=()=>box.click();
      for(const b of line.querySelectorAll('[data-axis]'))b.onclick=()=>{
        const axis=b.dataset.axis;
        if(oneAxis())ruleAxes.fill(axis);
        else{
          if(axis===ruleAxes[1-p])altRules=ruleCode();
          ruleAxes[p]=axis;
        }
        useRuleSettings(true);
      };
    });
    const ruleHandle=rulesPanel.querySelector('header');
    ruleHandle.onpointerdown=e=>{
      if(e.button||e.target.closest('button'))return;
      const r=rulesPanel.getBoundingClientRect(),dx=e.clientX-r.left,dy=e.clientY-r.top;
      ruleHandle.setPointerCapture(e.pointerId);
      ruleHandle.onpointermove=ev=>{
        rulesPanel.style.setProperty('--rules-x',clamp(ev.clientX-dx,0,Math.max(0,innerWidth-r.width))+'px');
        rulesPanel.style.setProperty('--rules-y',clamp(ev.clientY-dy,0,Math.max(0,innerHeight-r.height))+'px');
      };
      ruleHandle.onlostpointercapture=()=>{ruleHandle.onpointermove=null};
    };
    function syncRulePanel(){
      settingsButton.hidden=!crossActive();
      rulesPanel.hidden=!crossActive()||!ruleOpen;
      settingsButton.setAttribute('aria-expanded',String(!rulesPanel.hidden));
      settingsButton.setAttribute('aria-pressed',String(!rulesPanel.hidden));
      bitRules.hidden=!fromBits();
      numberRules.hidden=fromBits();
      if(fromBits()){
        crossToggle.title='Крест · нечётные ряды по '+bitAxis(1)+', чётные по '+bitAxis(2);
        settingsButton.title='Настройки · '+crossToggle.title;
        if(!rulesPanel.hidden)syncBitRules();
        return;
      }
      const name=!recursiveCross?'Обычный крест':oneAxis()?'Одноосный крест':'Рекурсивный крест';
      settingsButton.title='Настройки · '+name+(recursiveCross?' · '+ruleTitle():'');
      crossToggle.title=recursiveCross?name+' · каждый остаток делится заново · '+ruleTitle():
        name+' · чётные части делятся по Z, нечётные выпускают пары единиц по X';
      if(rulesPanel.hidden)return;
      rulesPanel.querySelector('header strong').textContent='✥ '+name;
      rulesPanel.querySelector('[data-rule-help]').textContent=recursiveCross?
        (oneAxis()?'2 · Одна ось '+ruleAxes[0]+' для обеих чётностей. Выбор оси меняет оба ряда. ':
          '1 · Разные оси. На каждом ходу чётность части определяет ось деления. ')+
        'В центре остаётся бит чётности, по краям — равные части. Без галочки деление останавливается.':
        'Чётные части делятся пополам по Z. Нечётные отдают по единице в обе стороны по X. Для настройки осей выберите «Рекурсивный» или «Одноосный».';
      ordinaryButton.setAttribute('aria-pressed',String(!recursiveCross));
      recursiveButton.setAttribute('aria-pressed',String(recursiveCross&&!oneAxis()));
      singleButton.setAttribute('aria-pressed',String(recursiveCross&&oneAxis()));
      ruleLines.forEach((line,p)=>{
        for(const control of line.querySelectorAll('input,button'))control.disabled=!recursiveCross;
        line.querySelector('input').checked=ruleOn[p];
        line.querySelector('[data-mid]').setAttribute('aria-pressed',String(ruleOn[p]));
        for(const b of line.querySelectorAll('[data-axis]'))b.setAttribute('aria-pressed',String(ruleAxes[p]===b.dataset.axis));
      });
      const i=currentSliceRow(1,scale.settings().n);
      if(!recursiveCross){
        const end=crossEnd(i);
        previewRules.textContent='Ряд '+i+' · '+(turn>=end?'готово · ход '+end:'ход '+turn+' из '+end);
        return;
      }
      const k=Math.min(ruleEnd(i),turn),v=i>>k;
      const text=v<=1?'готово · ход '+k:!ruleOn[v%2]?'остаток '+v+' остановлен':
        'по '+ruleAxes[v%2]+'   '+v+' → '+(v>>1)+' | '+(v%2)+' | '+(v>>1);
      previewRules.textContent='Ряд '+i+' · '+(v>1&&ruleOn[v%2]?'далее ':'')+text;
    }
    function syncCross(){
      syncRulePanel();
      crossTools.hidden=!mirroredSnake(mode);
      crossToggle.setAttribute('aria-pressed',String(crossActive()));
      crossTools.lastElementChild.hidden=!crossActive();
      crossZeroButton.setAttribute('aria-pressed',String(fillCrossY));
      crossZeroButton.title=fillCrossY?'Убрать дополнительные нули по Y':'Заполнить нулями свободные клетки над и под каждой 1 по Y';
      crossAxes.forEach((button,index)=>{
        const axis=fromBits()?bitAxis(index+1):rulesActive()?ruleAxes[1-index]:index?'Z':'X',direction=(crossSigns[index]>0?'+':'−')+axis;
        button.hidden=rulesActive()&&!ruleOn[1-index];
        button.textContent=(index?'Чёт.':'Неч.')+'\n'+direction;
        button.title=(index?'Чётные':'Нечётные')+(rulesActive()?' остатки · ':' ряды · ')+direction+' · развернуть порядок битов';
        button.setAttribute('aria-label',button.title);
      });
    }
    function changeCross(){
      motionKey=stripCache='';
      shapes.clear();lastStack=crossWidths=null;followTurn=true;
      refresh();sharedStep=currentStep();save();
    }
    crossToggle.onclick=()=>{cross=!cross;changeCross()};
    crossZeroButton.onclick=()=>{fillCrossY=!fillCrossY;changeCross()};
    crossAxes.forEach((b,index)=>b.onclick=()=>{crossSigns[index]*=-1;changeCross()});
    layerTools.append(layerToggle,get('[data-pane-key="cut"]'),crossTools);
    toolbar.prepend(layerTools);
    const fieldTools=document.createElement('div');
    fieldTools.className='ls-field-tools';
    toolbar.before(fieldTools);
    fieldTools.append(toolbar,...panel.querySelectorAll(':scope > .depth-tray'));
    // Координата вдоль стороны окна хранится как доля доступной длины.
    const edgeItems=new Map(),docks=new Map();
    for(const token of (query?.get('excelDock')||'').split(',')){
      const m=/^([a-z0-9]+)\.([tblr])(\d{1,4})$/i.exec(token);
      if(m&&!/^(?:strip|moves|volume|view\d+|col\d+)$/.test(m[1])&&+m[3]<=1000)docks.set(m[1],{side:m[2],ratio:+m[3]/1000});
    }
    const primaryField=()=>!vacant.hidden?vacant:columns[1].section.hidden?body:columns[1].section;
    const flatField=()=>canvases[0];
    const base=(side,ratio)=>({side,ratio});
    let movingEdge=null;
    function edgeBounds(item){
      const r=item.area().getBoundingClientRect();
      const {width:w,height:h}=item.el.getBoundingClientRect();
      const gutter=item.area===flatField?get('[data-seq-edit]').offsetWidth:0;
      const left=r.left+2,top=r.top+2;
      return {left,top,right:Math.max(left,r.right-gutter-w-2),bottom:Math.max(top,r.bottom-h-2),w,h};
    }
    function nearestEdge(item,x,y){
      const {left,top,right,bottom,w,h}=edgeBounds(item);
      x=clamp(x-w/2,left,right);y=clamp(y-h/2,top,bottom);
      const dx=Math.min(x-left,right-x),dy=Math.min(y-top,bottom-y);
      if(dx<dy)return base(x-left<right-x?'l':'r',(y-top)/Math.max(1,bottom-top));
      return base(y-top<bottom-y?'t':'b',(x-left)/Math.max(1,right-left));
    }
    function placeEdgeButtons(){
      const occupied=[brand,windowButtons,player,get(".depth-view-stack"),get(".depth-scale"),get("[data-fit-depth]")].map(el=>el.getBoundingClientRect());
      if(!finalLine.hidden)occupied.push(finalLine.getBoundingClientRect());
      const pinned=[];
      for(const item of edgeItems.values()){
        const {el,id}=item;
        const dock=item===movingEdge?.item?movingEdge.dock:docks.get(id)??item.initial;
        const enabled=dock&&(el!==counter||!sources.hidden)&&
          !(item.area===flatField&&flatColumn.classList.contains('ls-slim-flat'));
        el.classList.toggle('ls-docked',!!enabled);
        if(!el.offsetWidth||!el.offsetHeight)continue;
        if(enabled)pinned.push({item,dock});
        else occupied.push(el.getBoundingClientRect());
      }
      // Перетаскиваемый элемент занимает свободное место, остальные остаются на месте.
      pinned.sort((a,b)=>Number(a.item===movingEdge?.item)-Number(b.item===movingEdge?.item));
      for(const {item,dock} of pinned){
        const {el}=item;
        const {left,top,right,bottom,w,h}=edgeBounds(item);
        const vertical=dock.side==='l'||dock.side==='r';
        const x=vertical?(dock.side==='l'?left:right):left+(right-left)*dock.ratio;
        const y=vertical?top+(bottom-top)*dock.ratio:(dock.side==='t'?top:bottom);
        const free=(a,b)=>!occupied.some(r=>a<r.right+1&&a+w+1>r.left&&b<r.bottom+1&&b+h+1>r.top);
        let px=x,py=y;
        if(!free(px,py)){
          let best=Infinity;
          const tryPoint=(a,b)=>{
            if(a<left||a>right||b<top||b>bottom)return;
            const distance=Math.abs(a-x)+Math.abs(b-y);
            if(distance<best&&free(a,b)){best=distance;px=a;py=b}
          };
          for(const r of occupied){
            for(const a of [r.left-w-2,r.right+2]){
              tryPoint(a,top);tryPoint(a,bottom);
            }
            for(const b of [r.top-h-2,r.bottom+2]){
              tryPoint(left,b);tryPoint(right,b);
            }
          }
          for(const a of [left,right])for(const b of [top,bottom])tryPoint(a,b);
        }
        el.style.setProperty('--edge-x',px+'px');
        el.style.setProperty('--edge-y',py+'px');
        occupied.push({left:px,top:py,right:px+w,bottom:py+h});
      }
    }
    function edgeButton(el,id,area,initial){
      const item={el,id,area,initial};
      el.dataset.edgeKey=id;
      edgeItems.set(id,item);
      let pressed=null,swallow=false;
      el.addEventListener('pointerdown',e=>{
        if(e.button!==0||!e.isPrimary||el===counter&&sources.hidden)return;
        swallow=false;
        if(area===flatField&&flatColumn.classList.contains('ls-slim-flat'))return;
        pressed={id:e.pointerId,x:e.clientX,y:e.clientY,target:e.target.closest('button,input')||el};
        pressed.target.setPointerCapture(e.pointerId);
      });
      el.addEventListener('pointermove',e=>{
        if(pressed?.id!==e.pointerId)return;
        if(!movingEdge&&Math.hypot(e.clientX-pressed.x,e.clientY-pressed.y)<5)return;
        el.classList.add('ls-dragging');
        movingEdge={item,dock:nearestEdge(item,e.clientX,e.clientY)};
        swallow=true;schedule();
      });
      function finish(e){
        if(pressed?.id!==e.pointerId)return;
        pressed=null;
        if(movingEdge?.item!==item)return;
        if(e.type==='pointerup')docks.set(id,movingEdge.dock);
        movingEdge=null;el.classList.remove('ls-dragging');schedule();save();
      }
      for(const event of ['pointerup','pointercancel','lostpointercapture'])el.addEventListener(event,finish);
      el.addEventListener('click',e=>{
        if(swallow&&e.detail){e.preventDefault();e.stopImmediatePropagation()}
        swallow=false;
      },true);
      el.addEventListener('contextmenu',e=>{
        if(!docks.has(id)||e.target.matches('input'))return;
        e.preventDefault();docks.delete(id);schedule();save();
      });
    }
    edgeButton(get('[data-seq-reset]'),'num',flatField,base('b',0));
    edgeButton(get('[data-seq-edit]'),'own',flatField,base('b',0));
    edgeButton(buildToggle,'build',flatField,base('b',.16));
    edgeButton(counter,'count',flatField,base('b',.5));
    edgeButton(bitNumbers,'bitnums',flatField,base('b',.32));
    edgeButton(rowColors,'rowcolors',flatField,base('b',.32));
    edgeButton(textToggle,'rowtext',flatField,base('b',.68));
    function edgeGroup(selector,prefix,area){
      panel.querySelectorAll(selector).forEach((el,i)=>edgeButton(el,prefix+i,area));
    }
    edgeGroup('.ls-slice-pad button','slice',()=>sliceCanvas);
    edgeGroup('.depth-cut-box .depth-line button','cut',()=>get('.depth-cut-box'));
    edgeGroup('.ls-depth-tools button:not(.ls-count button,.ls-layer-tools button,[data-reopen],[data-unfold-view])','tool',primaryField);
    panel.addEventListener('pointermove',e=>{
      if(e.buttons&&docks.size&&e.target.closest('.ls-layer-head,.depth-cut-head'))schedule();
    });
    for(const [index,canvas] of canvases.entries()){
      const hitAt=(e,tip=true)=>{
        const ctx=canvas.getContext('2d'),rect=canvas.getBoundingClientRect();
        const x=(e.clientX-rect.left)*canvas.width/rect.width,y=(e.clientY-rect.top)*canvas.height/rect.height;
        const pick=picks[index];
        const u=e.clientX-rect.left,v=e.clientY-rect.top;
        let hit=pick.ruler?.(u,v);
        if(hit===undefined){
          if(pick.tiny){
            let distance=10;
            for(const t of pick.tiny){
              const d=(t.px-u)**2+(t.py-v)**2;
              if(d<=distance){distance=d;hit=t;}
            }
          }else if(pick.cellAt)hit=pick.cellAt(u,v);
          else hit=pick.findLast(t=>ctx.isPointInPath(t.path,x,y))??pick.ray?.(x,y);
        }
        xorTip.hidden=!tip||(hit?.bit==null&&hit?.flatX==null);
        if(!xorTip.hidden){
          if(hit.flatX!=null){
            const a=bitAddress(hit.i,hit.flatX);
            let text='Бит №'+a.serial+' · строка '+a.row+' · позиция '+a.col;
            if(a.sourceRow!=null&&(a.sourceRow!==a.row||a.sourceCol!==a.col||sourceRows[a.sourceRow-1].length>lineWidth))
              text+=' · исходная строка '+a.sourceRow+' · позиция '+a.sourceCol;
            xorTip.textContent=text;
          }else xorTip.textContent='XOR = '+hit.bit;
          xorTip.style.left=Math.max(0,Math.min(innerWidth-xorTip.offsetWidth-4,e.clientX+14))+'px';
          xorTip.style.top=Math.max(0,e.clientY-xorTip.offsetHeight-8)+'px';
        }
        return hit?.i??null;
      };
      canvas.onpointerup=e=>{
        if(tools3d.up(e))return;
        if(drag?.id!==e.pointerId||drag.moved||!isSpiral(kindAt(index)))return;
        const hit=hitAt(e);
        if(hit!==null)selectRow(kindAt(index),hit);
      };
      canvas.onpointerdown=e=>{
        xorTip.hidden=true;
        if(!e.isPrimary||e.button>1)return;
        if(!index&&!pairMode(mode)){
          if(slices.hidden)return;
          const rect=canvas.getBoundingClientRect(),x=e.clientX-rect.left;
          const ruler=rect.width-x<=picks[index].gutter;
          tools3d.stop();
          drag={id:e.pointerId,x:e.clientX,y:e.clientY,canvas,tower:true,ruler,
            resize:ruler?beginSizing(0):null,
            flat:true,pan:flatPan,zoom:flatZoom};
          hover=null;canvas.setPointerCapture(e.pointerId);e.preventDefault();return;
        }
        if(tools3d.down(canvas,e))return;
        tools3d.stop();
        const tower=!pairMode(mode)&&!tools3d.state.locked&&hitAt(e,false)===null;
        drag={id:e.pointerId,x:e.clientX,y:e.clientY,yaw,pitch,tower,canvas,startX:tools3d.state.panX,startY:tools3d.state.panY};hover=null;
        canvas.setPointerCapture(e.pointerId);
      };
      canvas.onpointermove=e=>{
        if(!drag&&tools3d.move(canvas,e)){
          xorTip.hidden=true;
          if(hover!==null){hover=null;schedule()}
          return;
        }
        if(drag){
          if(e.pointerId!==drag.id)return;
          if(!drag.moved&&Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<4)return;
          drag.moved=true;
          if(tools3d.state.locked)return;
          const dx=e.clientX-drag.x,dy=e.clientY-drag.y;
          if(drag.ruler){
            drag.gesture??=Math.abs(dx)>Math.abs(dy)?'width':'ignore';
            if(drag.gesture==='width'){
              canvas.style.cursor='ew-resize';
              sizeFields(drag.resize,dx);return;
            }
            return;
          }
          if(drag.tower){
            canvas.style.cursor=drag.flat?'ns-resize':'move';
            if(drag.flat){
              flatPan=boundFlatPan(drag.pan+dy/canvas.clientHeight);
              schedule();
            }else{
              const limit=Math.max(Math.abs(drag.startX),zoom/2-20/canvas.clientWidth);
              tools3d.state.panX=clamp(drag.startX+dx/canvas.clientWidth,-limit,limit);
              tools3d.panY(canvas,dy,drag.startY);
            }
            return;
          }
          const [u,v]=[[dx,dy],[dy,-dx],[-dx,-dy],[-dy,dx]][tools3d.state.roll];
          yaw=drag.yaw+u*.012;
          pitch=clamp(drag.pitch+v*.012,-Math.PI/2,Math.PI/2);
        }else{
          const hit=hitAt(e);
          if(!index&&!slices.hidden){
            const x=e.clientX-canvas.getBoundingClientRect().left;
            const ruler=canvas.clientWidth-x<=picks[index].gutter;
            canvas.style.cursor=ruler?'pointer':tools3d.state.locked?'default':'ns-resize';
            canvas.title=!xorTip.hidden?'':ruler?'Щёлкните для выбора ряда · тяните в стороны для изменения ширины':'Тяните вверх или вниз · щёлкните для выбора ряда';
          }
          if(index&&!pairMode(mode)&&!tools3d.state.locked){
            canvas.style.cursor=hit===null?'move':'grab';
          }
          if(!slices.hidden){hoverIndex=index;return;}
          if(hit===hover&&index===hoverIndex)return;
          hoverIndex=index;hover=hit;
          if(!pairMode(kindAt(index)))revealMotionRow(hit);
        }
        schedule();
      };
      canvas.onpointerleave=()=>{tools3d.leave(canvas);xorTip.hidden=true;hover=null;schedule();};
      canvas.onpointercancel=e=>{
        if(drag?.tower){restorePan();schedule()}
        tools3d.up(e,true);drag=null;
      };
      canvas.onlostpointercapture=e=>{tools3d.up(e);drag=null;save();};
      canvas.addEventListener('wheel',e=>{
        if(e.ctrlKey||e.metaKey||!e.deltaY)return;
        e.preventDefault();e.stopPropagation();
        if(tools3d.state.locked)return;
        const rect=canvas.getBoundingClientRect();
        const viewport=picks[index]?.viewport;
        if(!viewport)return;
        const {w,h,top}=viewport;
        if(!w||!h)return;
        const u=clamp((e.clientX-rect.left)/w,0,1)-.5;
        const v=clamp((e.clientY-rect.top-top)/h,0,1)-.5;
        const factor=e.deltaY<0?1.2:1/1.2;
        if(!index&&!slices.hidden){
          if(e.clientX-rect.left>=w)return;
          const next=clamp(flatZoom*factor,.25,20);
          zoomFlat(flatZoom,flatPan,v,next);
        }else{
          zoomBy(factor,u,v);schedule();
        }
        save();
      },{passive:false});
    }
    const observer=new ResizeObserver(schedule);
    observer.observe(panel);
    observer.observe(body);
    observer.observe(canvases[0]);
    observer.observe(canvases[1]);
    observer.observe(flatColumn);
    observer.observe(player);
    observer.observe(slider);
    observer.observe(fieldTools);
    observer.observe(slices);
    observer.observe(sliceCanvas);
    observer.observe(stripScroll);
    if(fromBits()&&!query?.has('excelTurn'))turn=sharedStep=sourceLimit;
    if(query?.get('excelBuilder')==='1'){
      rememberSource();
      priorSource.turn=clamp(Math.trunc(Number(query.get('excelBeforeTurn')??(sourceRows?sourceLimit:turn)))||0,0,maxTurns);
      priorSource.row=null;
      if(!mirroredSnake(mode))rowKind=mode='snakes';
      setSource(built,'');
      const count=Number(query.get('excelBuildCount'));
      if(Number.isInteger(count)&&count>0)setSourceCount(count);
      if(!query.has('excelTurn'))turn=sharedStep=sourceLimit;
      if(rowIndex===null&&turn===sourceLimit)rowIndex=sourceCount;
    }
    const savedOpenRows=Number(query?.get('excelOpenRows'));
    if(sourceRows&&Number.isSafeInteger(savedOpenRows)&&savedOpenRows>0){
      openRows=savedOpenRows;
      const savedBreak=Number(query.get('excelWrapBreak'));
      if(Number.isSafeInteger(savedBreak)&&savedBreak>0)wrapBreak=savedBreak;
    }
    root.closest('dialog')?.addEventListener('close',()=>{stop();observer.disconnect();},{once:true});
    if(standalone){
      if(!useTurns()&&!pairMode(mode))sharedStep=currentStep();
      refresh();
    }
    return {snapshot,spiralLayer,winding,saveRows,showSpiralOnes:()=>showSpiralOnes,folds:()=>[...folded].join("."),mode:()=>mode,phase:()=>splitPhase,motionEnabled:()=>motionEnabled,turn:()=>useTurns()?{index:turn,limit:turns}:null};
  }

  // X points right and Z down in the existing top view. Store physical cells,
  // never a padded rectangle: a missing entry is different from a zero.
  function mountCrossComparison(panel,arms,initial,changeZoom,save) {
    const root=panel.querySelector('.ls-volumes');
    const panes=[...root.querySelectorAll('.ls-volume')];
    const canvases=panes.map(p=>p.querySelector('canvas'));
    const status=root.querySelector('.ls-volume-result');
    const detail=root.querySelector('.ls-volume-detail');
    const equalButton=root.querySelector('[data-equal]');
    const xorButton=root.querySelector('[data-depth-xor]');
    const home=[-.56,.49];
    const [a,b,z,e,f,depth]=String(initial||'').split(',').map(Number);
    let yaw=Number.isFinite(a)&&initial?a:home[0],pitch=Number.isFinite(b)?clamp(b,-Math.PI/2,Math.PI/2):home[1];
    let zoom=z>=.5&&z<=4?z:1,equal=e!==0,xor=depth===1;
    let scenes=[],selected=1,hover=null,drag=null,frame=0;
    const snapshot=()=>[yaw,pitch,zoom,+equal,+panel.hasAttribute('data-full'),+xor].join(',');
    const key=(x,z)=>x+','+z;
    const cellKey=p=>key(p.x,p.z);
    function build(rows,group,hit) {
      const layers=[],projection=new Map(),points=[];
      let ones=0;
      for(let r=1;r<=selected;r++) {
        const y=Math.floor((r-1)/group);
        const layer=layers[y]??=new Map();
        for(const [position,{bit,id}] of rows[r]) {
          const [dx,dz]=arms[position%4],distance=1+Math.floor(position/4);
          const p={x:dx*distance,y,z:dz*distance,bit,id,r,hit:hit(id)};
          layer.set(cellKey(p),p);
          points.push(p);
          ones+=bit;
        }
      }
      // Fold the actual layers independently, including cells whose XOR is zero.
      for(const layer of layers) for(const [k,p] of layer) {
        let out=projection.get(k);
        if(!out) {
          out={x:p.x,y:0,z:p.z,bit:0,terms:[]};
          projection.set(k,out);
        }
        out.bit^=p.bit;
        out.terms.push(p);
      }
      return {layers,points,ones,projection};
    }
    function update(rows,n,reference,hit) {
      selected=n;
      scenes=[build(rows,1,hit),build(rows,4,hit)];
      const expected=new Map();
      for(const [pos,entry] of reference) {
        const [x,z]=arms[pos%4],d=1+Math.floor(pos/4);
        expected.set(key(x*d,z*d),entry.bit);
      }
      const keys=new Set([...expected.keys(),...scenes[0].projection.keys(),...scenes[1].projection.keys()]);
      let different=0;
      for(const k of keys) if(scenes.some(s=>s.projection.get(k)?.bit!==expected.get(k))) different++;
      const ones=[...expected.values()].reduce((a,v)=>a+v,0);
      status.textContent=different?'XOR · различий с крестом '+different:
        'XOR совпадает · '+keys.size+' поз. · 1 × '+ones+' · 0 × '+(keys.size-ones);
      status.toggleAttribute('data-error',different>0);
      hover=null;
      draw();
    }
    function draw() {
      if(root.hidden||!scenes.length||panel.hidden) return;
      equalButton.setAttribute('aria-pressed',String(equal));
      xorButton.setAttribute('aria-pressed',String(xor));
      for(const button of root.querySelectorAll('[data-camera]'))button.disabled=xor;
      const c=xor?1:Math.cos(yaw),s=xor?0:Math.sin(yaw);
      const sp=xor?1:Math.sin(pitch),cp=xor?0:Math.abs(pitch)===Math.PI/2?0:Math.cos(pitch);
      const axes=[[c,s*sp,s*cp],[0,cp,-sp],[-s,c*sp,c*cp]];
      const project=(x,y,z)=>[c*x-s*z,(s*x+c*z)*sp+y*cp,(s*x+c*z)*cp-y*sp];
      const extent=i=>axes.reduce((v,t)=>v+Math.abs(t[i]),0)/2;
      const boxes=scenes.map((scene,i)=>{
        const canvas=canvases[i],w=canvas.clientWidth,h=canvas.clientHeight;
        let x0=Infinity,x1=-Infinity,y0=Infinity,y1=-Infinity;
        const cells=[];
        for(const p of xor?scene.projection.values():scene.points) {
          const [x,y,d]=project(p.x,p.y,p.z);
          x0=Math.min(x0,x);x1=Math.max(x1,x);y0=Math.min(y0,y);y1=Math.max(y1,y);
          cells.push({p,x,y,d});
        }
        cells.sort((l,r)=>l.d-r.d);
        const fit=cells.length?Math.max(.1,Math.min((w-26)/(x1-x0+2*extent(0)),(h-22)/(y1-y0+2*extent(1)))):Infinity;
        return {w,h,cells,fit,mx:(x0+x1)/2,my:(y0+y1)/2};
      });
      const shared=Math.min(...boxes.map(t=>t.fit));
      for(const [i,{w,h,cells,fit,mx,my}] of boxes.entries()) {
        const scene=scenes[i],canvas=canvases[i],ctx=canvas.getContext('2d');
        const count=scene.points.length;
        const total=xor?scene.projection.size:count;
        const ones=xor?[...scene.projection.values()].reduce((n,p)=>n+p.bit,0):scene.ones;
        const stats='Слоёв '+scene.layers.length+(xor?' · Позиций ':' · Битов ')+total+' · 1 × '+ones+' · 0 × '+(total-ones);
        panes[i].querySelector('small').textContent=stats;
        canvas.setAttribute('aria-label',panes[i].querySelector('strong').textContent+' · '+stats);
        if(!w||!h)continue;
        const ratio=Math.min(2,window.devicePixelRatio||1);
        const width=Math.round(w*ratio),height=Math.round(h*ratio);
        if(canvas.width!==width||canvas.height!==height){canvas.width=width;canvas.height=height;}
        ctx.setTransform(ratio,0,0,ratio,0,0);
        ctx.clearRect(0,0,w,h);
        ctx.textAlign='center';ctx.textBaseline='middle';
        const unit=Math.min(66,equal?shared:fit)*zoom;
        const originX=w/2-mx*unit,originY=h/2-my*unit;
        scene.pick=[];
        if(!cells.length) {
          ctx.fillStyle='#9bbac8';ctx.font='13px system-ui';ctx.fillText('Пусто',w/2,h/2);
          continue;
        }
        const faces=cubeFaces(axes,unit);
        ctx.font='bold '+Math.max(1,Math.min(23,Math.floor(unit*.49)))+'px monospace';
        ctx.lineJoin='round';
        for(const {p,x,y} of cells) {
          const px=originX+x*unit,py=originY+y*unit;
          if(px<-unit||px>w+unit||py<-unit||py>h+unit)continue;
          const active=hover?(xor?cellKey(p)===cellKey(hover):p.id===hover.id):!xor&&p.r===selected;
          const color=active?'#ffdf70':p.hit?'#93f5bc':p.bit?'#77d9fa':'#e09770';
          if(unit<3) {
            ctx.fillStyle=color;ctx.fillRect(px-unit/2,py-unit/2,Math.max(1,unit),Math.max(1,unit));
            continue;
          }
          const path=new Path2D();
          for(const face of faces) {
            const poly=new Path2D();
            let tx=0,ty=0;
            for(const [x,y] of face.points){poly.lineTo(px+x,py+y);tx+=x;ty+=y;}
            poly.closePath();path.addPath(poly);
            ctx.fillStyle=color;ctx.fill(poly);
            ctx.fillStyle='rgba(0,10,25,'+(1-face.light)+')';ctx.fill(poly);
            ctx.lineWidth=unit>9 ? .85 : .45;ctx.strokeStyle='#0b2536';ctx.stroke(poly);
            if(unit>=17&&face.label){
              ctx.fillStyle='#082032';ctx.fillText(p.bit,px+tx/4,py+ty/4);
            }
          }
          scene.pick.push({path,p});
        }
      }
      detail.textContent=hover?(xor?'X '+hover.x+' · Z '+hover.z+' · '+hover.terms.map(p=>p.bit).join(' ⊕ ')+' = '+hover.bit:
        'Строка '+hover.r+' · бит '+hover.bit+' · X '+hover.x+' · Z '+hover.z+' · Y '+(hover.r-1)+' / '+Math.floor((hover.r-1)/4)):
        xor?'Вид сверху · XOR по Y · пустые клетки пропущены':
        'Строка '+selected+' '+arms[(selected-1)%4][2]+' · Y '+(selected-1)+' / '+Math.floor((selected-1)/4);
    }
    function schedule(){
      if(!frame)frame=requestAnimationFrame(()=>{frame=0;draw();});
    }
    function clear(){if(hover){hover=null;schedule();}}
    canvases.forEach((canvas,i)=>{
      canvas.onpointerdown=event=>{
        if(xor||event.button!==0||!event.isPrimary)return;
        clear();drag={x:event.clientX,y:event.clientY,yaw,pitch,id:event.pointerId};
        canvas.setPointerCapture(event.pointerId);
      };
      canvas.onpointermove=event=>{
        if(drag){
          if(event.pointerId!==drag.id)return;
          yaw=drag.yaw+(event.clientX-drag.x)*.012;
          pitch=clamp(drag.pitch+(event.clientY-drag.y)*.012,-Math.PI/2,Math.PI/2);
          schedule();return;
        }
        const ctx=canvas.getContext('2d'),rect=canvas.getBoundingClientRect();
        const x=(event.clientX-rect.left)*canvas.width/rect.width,y=(event.clientY-rect.top)*canvas.height/rect.height;
        const p=scenes[i]?.pick?.findLast(t=>ctx.isPointInPath(t.path,x,y))?.p??null;
        if(p!==hover){hover=p;schedule();}
      };
      canvas.onlostpointercapture=()=>{if(drag){drag=null;save();}};
      canvas.onpointerleave=clear;
      canvas.addEventListener('wheel',event=>{
        if(event.ctrlKey||event.metaKey||!event.deltaY)return;
        event.preventDefault();event.stopPropagation();
        changeZoom(zoom*(event.deltaY<0?1.2:1/1.2));save();
      },{passive:false});
    });
    for(const button of root.querySelectorAll('[data-camera]'))button.onclick=()=>{
      const view=button.dataset.camera;
      [yaw,pitch]=view==='top'?[0,Math.PI/2]:view==='front'?[0,0]:home;
      hover=null;draw();save();
    };
    equalButton.onclick=()=>{equal=!equal;draw();save();};
    xorButton.onclick=()=>{xor=!xor;hover=null;draw();save();};
    const observer=new ResizeObserver(schedule);
    for(const canvas of canvases)observer.observe(canvas);
    panel.closest('dialog')?.addEventListener('close',()=>observer.disconnect(),{once:true});
    return {update,snapshot,initialZoom:zoom,full:f===1,resize(value){zoom=value;schedule();}};
  }

  // Read the same occupied cells as the projection. Empty slots are distinct
  // from zero, including where two ones have cancelled each other.
  function mountTopView(strip,initial,jump,save,initialMode,initialCamera) {
    const panel=document.createElement('section');
    panel.className='ls-top-view';
    panel.hidden=true;
    panel.setAttribute('aria-label','Шахматка — вид сверху');
    panel.innerHTML=`
      <div class="ls-top-controls">
        <strong title="Потяните за заголовок, чтобы переместить окно. Двойной щелчок вернёт его вниз">Шахматка · Вид сверху</strong>
        <div class="ls-direction">
          <button type="button" data-smaller title="Уменьшить клетки" aria-label="Уменьшить клетки">−</button>
          <button type="button" data-fit-top title="Автомасштаб" aria-label="Автомасштаб">Авто</button>
          <button type="button" data-larger title="Увеличить клетки" aria-label="Увеличить клетки">+</button>
        </div>
        <div class="ls-direction ls-top-mode">
          <button type="button" data-mode="triangle" title="Единицы через клетку, внизу XOR по столбцам">Треугольник</button>
          <button type="button" data-mode="cross" title="Биты по четырём лучам от центра">Крест</button>
          <button type="button" data-mode="volume" title="Сравнить в 3D по строкам и по оборотам" aria-label="3D · Сравнить по строкам и по оборотам">3D</button>
        </div>
        <div class="ls-direction">
          <button type="button" data-prev title="Предыдущая строка" aria-label="Предыдущая строка">‹</button>
          <button type="button" data-play title="Пуск по кругу" aria-label="Пуск по кругу" aria-pressed="false">▶</button>
          <button type="button" data-next title="Следующая строка" aria-label="Следующая строка">›</button>
        </div>
        <input type="range" min="1" max="256" step="1" aria-label="Строка для вида сверху" title="Выберите строку ползунком или колёсиком">
        <output></output>
        <span class="ls-window-actions">
          <button type="button" data-pin-top title="Вернуть вниз" aria-label="Вернуть вниз">↓</button>
          <button type="button" data-expand-top title="Развернуть вид сверху" aria-label="Развернуть вид сверху">□</button>
          <button type="button" data-close-top title="Закрыть вид сверху" aria-label="Закрыть вид сверху">×</button>
        </span>
      </div>
      <div class="ls-top-scroll">
      <div class="ls-triangle" title="XOR по столбцам. Две единицы дают 0. Пустые клетки пропускаются.">
        <strong></strong><canvas role="img"></canvas>
      </div>
      <div class="ls-crosses">
      <div class="ls-top-line"><strong></strong><div></div></div>
      <div class="ls-top-line" title="XOR по каждому лучу на одинаковом расстоянии от центра. Пустые клетки пропускаются."><strong></strong><div></div></div>
      </div>
      <section class="ls-volumes" aria-label="Сравнение двух построений креста" hidden>
        <div class="ls-volume-tools">
          <div class="ls-direction">
            <button type="button" data-camera="iso" title="Вернуть исходный ракурс">Объём</button>
            <button type="button" data-camera="top" title="Вид по оси Y">Сверху</button>
            <button type="button" data-camera="front" title="Вид вдоль оси Z">Спереди</button>
          </div>
          <div class="ls-direction">
            <button type="button" data-equal aria-pressed="true" title="Одинаковый размер кубика в обоих окнах. Выключите, чтобы вписать каждую фигуру отдельно">Один масштаб</button>
            <button type="button" data-depth-xor aria-pressed="false" title="Сложить биты по глубине Y для каждой позиции X и Z. Пустые клетки пропускаются">XOR по Y</button>
          </div>
          <span class="ls-volume-result"></span>
        </div>
        <div class="ls-volume-pair">
          <div class="ls-volume"><strong>По строкам · 1 луч в слое</strong><small></small>
            <canvas role="img" aria-label="По строкам"></canvas></div>
          <div class="ls-volume"><strong>По оборотам · до 4 лучей в слое</strong><small></small>
            <canvas role="img" aria-label="По оборотам"></canvas></div>
        </div>
        <div class="ls-volume-foot">
          <span class="ls-volume-detail"></span><span><b>1</b> единица · <b>0</b> ноль · <b>■</b> выбор</span>
          <span>Тяните для поворота · Колесо для масштаба</span>
        </div>
      </section></div>`;
    strip.after(panel);
    const slider=panel.querySelector('input'), counter=panel.querySelector('output');
    const lines=panel.querySelectorAll('.ls-top-line');
    const arms=[[1,0,'→'],[0,1,'↓'],[-1,0,'←'],[0,-1,'↑']];
    let selected=initial, rows=[],radius=0, matches, current;
    const triangle=panel.querySelector('.ls-triangle'), canvas=triangle.querySelector('canvas');
    const modes=panel.querySelectorAll('.ls-top-mode button');
    let mode=['cross','volume'].includes(initialMode)?initialMode:'triangle';
    let zoom=1, collapsed=false;
    const restore=document.createElement('button');
    restore.type='button';
    restore.textContent='Вид сверху';
    restore.hidden=true;
    const floating=()=>panel.hasAttribute('data-floating') || panel.hasAttribute('data-full');
    const availableHeight=()=>floating() ? Math.max(32,scroll.clientHeight-22) : window.innerHeight*.32;
    const volumes=panel.querySelector('.ls-volumes');
    const comparison=mountCrossComparison(panel,arms,initialCamera,setZoom,save);
    function drawTriangle() {
      const width=2*selected-1, xor=new Uint8Array(width);
      const fit=Math.max(1,Math.min(floating()?32:18,Math.floor((scroll.clientWidth-144)/width),
        Math.floor(availableHeight()/(selected+1))));
      const size=Math.max(1,Math.round(fit*zoom));
      const resultY=selected*size+4, resultH=Math.max(size,12);
      const w=width*size, h=resultY+resultH;
      const ratio=Math.max(1,Math.min(Math.ceil(window.devicePixelRatio || 1),Math.floor(4096/w)));
      canvas.width=w*ratio;
      canvas.height=h*ratio;
      canvas.style.width=w+'px';
      canvas.style.height=h+'px';
      const ctx=canvas.getContext('2d');
      ctx.scale(ratio,ratio);
      ctx.fillStyle='#193442';
      ctx.fillRect(0,0,w,resultY-4);
      ctx.font='bold '+Math.floor(size*.8)+'px monospace';
      ctx.textAlign='center';
      ctx.textBaseline='middle';
      function cell(col,y,height,bit,color) {
        const x=col*size;
        ctx.fillStyle=color;
        ctx.fillRect(x,y,size-(size>=6 ? 1 : 0),height);
        if(size>=8) {
          ctx.fillStyle='#071a27';
          ctx.fillText(bit,x+size/2,y+height/2);
        }
      }
      // The first 1 is centred over the gap in row 2. Blank cells never enter XOR.
      for(let row=1;row<=selected;row++) {
        for(let col=selected-row;col<selected+row;col+=2) {
          xor[col]^=1;
          cell(col,(row-1)*size,size,1,row===selected ? '#79f0d4' : '#8dd6ff');
        }
      }
      for(let col=0;col<width;col++) {
        cell(col,resultY,resultH,xor[col],xor[col] ? '#ffdf70' : '#94a9b8');
      }
      const label=selected===1 ? 'XOR 1' : 'XOR 1–'+selected;
      triangle.firstElementChild.textContent=label;
      triangle.firstElementChild.style.lineHeight=resultH+'px';
      canvas.setAttribute('aria-label','Треугольник из '+selected+' стр. '+label+' = '+xor.join(''));
    }
    function draw() {
      counter.textContent=selected+' / '+slider.max;
      panel.dataset.topMode=mode;
      volumes.hidden=mode!=='volume';
      title.textContent=mode==='volume'?'Шахматка · 3D':'Шахматка · Вид сверху';
      for(const button of modes) button.setAttribute('aria-pressed',String(button.dataset.mode===mode));
      if(mode==='triangle') { drawTriangle(); return; }
      const sum=new Map();
      const matchOf=id=>current?.bitSet.has(id) ? current : matches?.get(id);
      for(let i=1;i<=selected;i++) {
        for(const [position,{bit,id}] of rows[i]) {
          const entry=sum.get(position) || {bit:0};
          entry.bit^=bit;
          const match=matchOf(id);
          if(match && (!entry.match || match===current)) entry.match=match;
          sum.set(position,entry);
        }
      }
      if(mode==='volume') {
        comparison.update(rows,selected,sum,id=>!!matchOf(id));
        return;
      }
      function line(el,label,values) {
        el.firstElementChild.textContent=label;
        const cells=document.createDocumentFragment();
        const center=radius+1;
        const origin=document.createElement('i');
        origin.title='Центр';
        origin.setAttribute('aria-hidden','true');
        cells.append(origin);
        for(const [position,{bit,id,match}] of values) {
          const [dx,dy,arrow]=arms[position%4],distance=1+Math.floor(position/4);
          const cell=document.createElement('span');
          cell.style.gridColumn=center+dx*distance;
          cell.style.gridRow=center+dy*distance;
          cell.title=label+' · '+arrow+' '+distance+' · '+bit;
          cell.textContent=bit;
          cell.dataset.bit=bit;
          lightMatch(cell,id===undefined ? match : matchOf(id),current);
          cells.append(cell);
        }
        el.lastElementChild.replaceChildren(cells);
      }
      line(lines[0],'Строка '+selected+' '+arms[(selected-1)%4][2],rows[selected]);
      line(lines[1],'XOR 1–'+selected,sum);
    }
    const scroll=panel.querySelector('.ls-top-scroll'), play=panel.querySelector('[data-play]');
    const expand=panel.querySelector('[data-expand-top]');
    const title=panel.querySelector('strong');
    const pin=panel.querySelector('[data-pin-top]');
    const smaller=panel.querySelector('[data-smaller]'), larger=panel.querySelector('[data-larger]');
    const auto=panel.querySelector('[data-fit-top]');
    function resizeDrawing(center=false) {
      if(panel.hidden || !scroll.clientWidth) return;
      const unit=Math.min(floating()?48:16,Math.floor(availableHeight()/(2*radius+1)),
        Math.floor((scroll.clientWidth-68)/(2*(2*radius+1))));
      panel.style.setProperty('--cross-size',Math.max(3,Math.round(Math.max(9,unit)*zoom))+'px');
      if(mode==='triangle') drawTriangle();
      if(mode==='volume') comparison.resize(zoom);
      if(center) {
        scroll.scrollLeft=(scroll.scrollWidth-scroll.clientWidth)/2;
        scroll.scrollTop=mode==='cross' ? (scroll.scrollHeight-scroll.clientHeight)/2 : 0;
      }
    }
    function setZoom(value) {
      zoom=clamp(value,.5,4);
      smaller.disabled=zoom===.5;
      larger.disabled=zoom===4;
      auto.textContent=zoom===1?'Авто':Math.round(zoom*100)+'%';
      resizeDrawing(true);
    }
    smaller.onclick=()=>{setZoom(zoom/2);save();};
    larger.onclick=()=>{setZoom(zoom*2);save();};
    auto.onclick=()=>{setZoom(1);save();};
    function fullScreen(full) {
      panel.toggleAttribute('data-full',full);
      expand.textContent=full?'❐':'□';
      expand.title=full?'Вернуть прежний размер':'Развернуть вид сверху';
      expand.setAttribute('aria-label',expand.title);
      resizeDrawing(true);
    }
    if(mode==='volume'){
      setZoom(comparison.initialZoom);
      if(comparison.full)fullScreen(true);
    }
    expand.onclick=()=>{fullScreen(!panel.hasAttribute('data-full'));save();};
    title.ondblclick=pin.onclick=()=>{
      panel.removeAttribute('data-floating');
      fullScreen(false);save();
    };
    panel.querySelector('[data-close-top]').onclick=()=>{
      pause();
      collapsed=panel.hidden=true;
      restore.hidden=false;
    };
    restore.onclick=()=>{
      collapsed=panel.hidden=false;
      restore.hidden=true;
      draw();
      resizeDrawing(true);
    };
    // Pulling the top edge floats the view above the tables. The opposite
    // edge stays fixed, even when the tables take back the space underneath.
    function dragWindow(handle,edge) {
      handle.onpointerdown=e=>{
        if(e.button!==0 || !e.isPrimary || panel.hasAttribute('data-full')) return;
        const box=panel.getBoundingClientRect();
        handle.setPointerCapture(e.pointerId);
        handle.onpointermove=move=>{
          if(!handle.hasPointerCapture(move.pointerId)) return;
          const dx=move.clientX-e.clientX, dy=move.clientY-e.clientY;
          if(Math.abs(dx)+Math.abs(dy)<2 && !panel.hasAttribute('data-floating')) return;
          const w=window.innerWidth,h=window.innerHeight;
          let {left,right,top,bottom}=box;
          if(edge==='move') {
            left=clamp(left+dx,0,Math.max(0,w-box.width));
            top=clamp(top+dy,0,Math.max(0,h-box.height));
            right=left+box.width;
            bottom=top+box.height;
          } else {
            if(edge.includes('n')) top=clamp(top+dy,0,bottom-132);
            if(edge.includes('s')) bottom=clamp(bottom+dy,top+132,h);
            if(edge.includes('w')) left=clamp(left+dx,0,right-300);
            if(edge.includes('e')) right=clamp(right+dx,left+300,w);
          }
          panel.setAttribute('data-floating','');
          for(const [key,value] of Object.entries({left,top,width:right-left,height:bottom-top}))
            panel.style.setProperty('--float-'+key,value+'px');
        };
        handle.onlostpointercapture=()=>{ handle.onpointermove=null; };
      };
    }
    dragWindow(title,'move');
    for(const edge of ['n','s','w','e','nw','ne','sw','se']) {
      const handle=document.createElement('i');
      handle.className='ls-resize-edge';
      handle.dataset.edge=edge;
      handle.title='Потяните границу, чтобы изменить размер окна';
      handle.style.cursor=edge+'-resize';
      panel.append(handle);
      dragWindow(handle,edge);
    }
    for(const button of modes) button.onclick=()=>{
      pause();
      mode=button.dataset.mode;
      draw();
      resizeDrawing(true);
      save();
    };
    new ResizeObserver(()=>resizeDrawing(mode==='cross')).observe(scroll);
    let timer=0, wheel=0, lastWheel=0;
    function select(next) {
      selected=clamp(next,1,rows.length-1);
      slider.value=selected;
      draw();
      jump(null,selected);
    }
    function pause() {
      clearInterval(timer);
      timer=0;
      play.textContent='▶';
      play.title='Пуск по кругу';
      play.setAttribute('aria-label',play.title);
      play.setAttribute('aria-pressed','false');
    }
    function step(delta) {
      pause();
      select(selected+delta);
      save();
    }
    slider.oninput=()=>{ pause(); select(slider.valueAsNumber); };
    slider.onchange=save;
    panel.querySelector('[data-prev]').onclick=()=>step(-1);
    panel.querySelector('[data-next]').onclick=()=>step(1);
    play.onclick=()=>{
      if(timer) { pause(); save(); return; }
      play.textContent='Ⅱ';
      play.title='Пауза';
      play.setAttribute('aria-label',play.title);
      play.setAttribute('aria-pressed','true');
      select(selected);
      timer=setInterval(()=>{
        if(!panel.isConnected || panel.hidden) { pause(); return; }
        if(!document.hidden) select(selected===rows.length-1 ? 1 : selected+1);
      },125);
    };
    panel.addEventListener('wheel',e=>{
      if(scroll.contains(e.target) && scroll.scrollHeight>scroll.clientHeight) return;
      if(e.ctrlKey || e.shiftKey || !e.deltaY || Math.abs(e.deltaX)>Math.abs(e.deltaY)) return;
      e.preventDefault();
      if(e.timeStamp-lastWheel>200 || wheel*e.deltaY<0) wheel=0;
      lastWheel=e.timeStamp;
      wheel+=e.deltaMode ? Math.sign(e.deltaY) : e.deltaY/60;
      if(Math.abs(wheel)>=1) {
        const delta=Math.trunc(wheel);
        wheel-=delta;
        step(delta);
      }
    },{passive:false});
    return {
      restore,
      selected:()=>selected,
      mode:()=>mode,
      camera:comparison.snapshot,
      highlight(bits,hit) {
        matches=bits;
        current=hit;
        if(!panel.hidden) draw();
      },
      hide(){ pause(); panel.hidden=restore.hidden=true; },
      update(n,visit,reverseRow) {
        const last=Math.min(256,n);
        const previousRadius=radius;
        if(last===1) pause();
        play.disabled=last===1;
        selected=Math.min(selected,last);
        slider.max=last;
        slider.value=selected;
        rows=[null];
        radius=4;
        for(let i=1;i<=last;i++) {
          // Rotate whole rows around a common empty centre. Preserve spacing
          // between bits and keep different arms disjoint in the XOR sum.
          const cells=[];
          visit(i,(x,bit,id)=>cells.push({x,bit:Number(bit),id}));
          const direction=reverseRow(i) ? -1 : 1;
          cells.sort((a,b)=>direction*(a.x-b.x));
          const row=new Map(), arm=(i-1)%4;
          for(const {x,bit,id} of cells) {
            const offset=Math.abs(x-cells[0].x);
            row.set(4*offset+arm,{bit,id});
            radius=Math.max(radius,offset+1);
          }
          rows.push(row);
        }
        panel.style.setProperty('--slots',radius*2+1);
        panel.style.setProperty('--center',radius+1);
        const recenter=panel.hidden || previousRadius!==radius;
        restore.hidden=!collapsed;
        if(collapsed) return;
        panel.hidden=false;
        draw();
        resizeDrawing(recenter);
      }
    };
  }

  // A patch stores only changed rows. Bits keep the IDs of their original
  // words, while p is a physical grid position including checkerboard gaps.
  function mountBitEditor(board,plane,caption,tools,baseRow,geometry,redraw,resume,enabled) {
    const toggle=document.createElement('button');
    toggle.type='button';
    toggle.className='ls-edit-toggle';
    plane.setAttribute('aria-label','Двоичная проекция. В режиме «Тетрис» щелчок поднимает бит, Shift с протяжкой выделяет группу, стрелки перемещают выделение.');
    toggle.textContent='Тетрис';
    toggle.title='Ручной режим. Щелчок поднимает бит. Потяните бит для переноса или пустую клетку для выделения рамкой.';
    caption.before(toggle);
    const controls=document.createElement('div');
    controls.className='ls-direction ls-group ls-edit-tools';
    controls.innerHTML=`
      <strong aria-live="polite">Вручную</strong>
      <button type="button" data-box title="Проведите рамку от любой клетки. Также работает Shift с протяжкой">Выделить</button>
      <button type="button" data-rise title="Поднять выделение до первой преграды">До упора ↑</button>
      <div class="ls-pair">
        <button type="button" data-undo title="Отменить ход (Ctrl+Z)">↶</button>
        <button type="button" data-redo title="Вернуть ход (Ctrl+Y)">↷</button>
      </div>
      <button type="button" data-reset title="Вернуть исходную раскладку битов">Сброс</button>`;
    tools.prepend(controls);
    const get=key=>controls.querySelector('[data-'+key+']');
    const status=controls.querySelector('strong');
    let editing=resume?.editing ?? enabled, boxMode=false, gesture=null, frame=null;
    let signature=resume?.signature, changed=new Map(resume?.rows || []);
    const selected=new Map(), positions=new Map(), undo=[], redo=[];
    const drafts=new Map();
    const view=plane.closest('.ls-view');
    function indexRows() {
      positions.clear();
      for(const cells of changed.values()) for(const cell of cells) positions.set(cell.id,cell);
    }
    indexRows();
    const row=i=>changed.get(i) ?? baseRow(i);
    const active=()=>editing || changed.size>0;
    function buttons(message) {
      plane.tabIndex=editing?0:-1;
      toggle.setAttribute('aria-pressed',String(editing));
      board.toggleAttribute('data-editing',editing);
      controls.hidden=!editing;
      status.textContent=message || (selected.size?'Выбрано '+selected.size:'Вручную');
      get('box').setAttribute('aria-pressed',String(boxMode));
      get('rise').disabled=!selected.size;
      get('reset').disabled=!changed.size;
      get('undo').disabled=!undo.length;
      get('redo').disabled=!redo.length;
    }
    function paintSelection(message) {
      for(const el of plane.querySelectorAll('[data-code]'))
        el.toggleAttribute('data-picked',selected.has(+el.dataset.code));
      buttons(message);
    }
    function sync(key) {
      if(signature!==key) {
        finish(true);
        if(changed.size) {
          drafts.set(signature,changed);
          if(drafts.size>8) drafts.delete(drafts.keys().next().value);
        }
        signature=key;
        changed=drafts.get(key) || new Map();
        drafts.delete(key);
        selected.clear();
        indexRows();
        undo.length=redo.length=0;
        buttons();
      }
    }
    function apply(patch) {
      for(const [i,cells] of patch) {
        if(cells) changed.set(i,cells);
        else changed.delete(i);
      }
      indexRows();
      redraw();
      paintSelection();
    }
    function commit(after) {
      const before=new Map();
      for(const i of after.keys()) before.set(i,changed.get(i));
      undo.push({before,after});
      if(undo.length>100) undo.shift();
      redo.length=0;
      apply(after);
    }
    function historyStep(back) {
      finish(true);
      const change=(back?undo:redo).pop();
      if(!change) return;
      selected.clear();
      (back?redo:undo).push(change);
      apply(back?change.before:change.after);
    }
    // i runs along the numbered rows, p across the field. The direction
    // of i reverses when the first number is at the bottom.
    function delta(dx,dy) {
      const {vertical,upward}=geometry();
      return vertical ? {di:upward?-dy:dy,dp:dx} : {di:dx,dp:dy};
    }
    function canMove(di,dp) {
      const {n,perBand,width}=geometry();
      const occupied=new Map();
      for(const bit of selected.values()) {
        const i=bit.i+di,p=bit.p+dp;
        if(i<1 || i>n || p<1 || p>width ||
            Math.floor((i-1)/perBand)!==Math.floor((bit.i-1)/perBand)) return false;
        if(!occupied.has(i)) occupied.set(i,new Set(row(i).filter(b=>!selected.has(b.id)).map(b=>b.p)));
        if(occupied.get(i).has(p)) return false;
      }
      return true;
    }
    function shift(dx,dy,fly=false) {
      if(!selected.size || (!dx && !dy)) return;
      const {di,dp}=delta(dx,dy);
      if(!canMove(di,dp)) { paintSelection('Занято или край'); return; }
      const after=new Map();
      function target(i) {
        if(!after.has(i)) after.set(i,row(i).filter(b=>!selected.has(b.id)));
        return after.get(i);
      }
      for(const bit of selected.values()) {
        target(bit.i);
        const next={...bit,i:bit.i+di,p:bit.p+dp};
        target(next.i).push(next);
        selected.set(next.id,next);
      }
      for(const cells of after.values()) cells.sort((a,b)=>a.p-b.p);
      commit(after);
      if(fly && !window.matchMedia('(prefers-reduced-motion: reduce)').matches) {
        const distance=-dy*geometry().side;
        for(const el of plane.querySelectorAll('[data-picked]'))
          el.animate([{transform:'translateY('+distance+'px)'},{transform:'translateY(0)'}],
            {duration:Math.min(300,80-dy*18),easing:'ease-out'});
      }
    }
    function rise() {
      if(!selected.size) return;
      const {di,dp}=delta(0,-1);
      let steps=0;
      while(canMove((steps+1)*di,(steps+1)*dp)) steps++;
      if(steps) shift(0,-steps,true);
      else paintSelection('Упор');
    }
    function point(event,band) {
      const {sections,n,perBand,side,vertical,upward,width}=geometry();
      const rect=plane.getBoundingClientRect();
      const x=event.clientX-rect.left, y=event.clientY-rect.top;
      const along=Math.floor((upward?rect.bottom-event.clientY:vertical?y:x)/side);
      const across=Math.floor((vertical?x:y)/side);
      if(band===undefined) band=sections.findIndex(s=>across>s.offset && across<=s.offset+width);
      if(band<0 || !sections[band]) return null;
      const p=across-sections[band].offset;
      const last=Math.min(perBand,n-band*perBand);
      return {band,i:band*perBand+clamp(along,0,last-1)+1,p:clamp(p,1,width),
        valid:along>=0 && along<last && p>=1 && p<=width,
        x:Math.floor(x/side),y:Math.floor(y/side)};
    }
    function preview(e) {
      const g=gesture, here=point(e,g.start.band);
      if(!here) return;
      const {side,vertical,upward,sections,perBand}=geometry();
      const dx=here.x-g.start.x, dy=here.y-g.start.y;
      if(!g.moved && (Math.hypot(e.clientX-g.x,e.clientY-g.y)<Math.min(4,side) || (!dx && !dy))) return;
      g.moved=true;
      if(g.box) {
        const i0=Math.min(here.i,g.start.i),i1=Math.max(here.i,g.start.i);
        const p0=Math.min(here.p,g.start.p),p1=Math.max(here.p,g.start.p);
        selected.clear();
        for(let i=i0;i<=i1;i++) for(const b of row(i))
          if(b.p>=p0 && b.p<=p1) selected.set(b.id,b);
        if(!frame) {
          frame=document.createElement('div');
          frame.className='ls-pick-box';
          plane.append(frame);
        }
        const a=upward?perBand-(i1-1)%perBand:(i0-1)%perBand;
        const b=sections[here.band].offset+p0;
        Object.assign(frame.style,{left:(vertical?b:a)*side+'px',top:(vertical?a:b)*side+'px',
          width:(vertical?p1-p0+1:i1-i0+1)*side+'px',height:(vertical?i1-i0+1:p1-p0+1)*side+'px'});
        paintSelection();
      } else {
        g.dx=dx; g.dy=dy;
        const {di,dp}=delta(dx,dy);
        const valid=canMove(di,dp);
        for(const el of plane.querySelectorAll('[data-picked]')) {
          el.style.transform=here.valid ? 'translate('+dx*side+'px,'+dy*side+'px)' : '';
          el.toggleAttribute('data-blocked',!valid);
        }
        buttons(valid ? null : 'Занято или край');
      }
    }
    function finish(cancel=false) {
      const g=gesture;
      if(!g) return;
      gesture=null;
      clearInterval(g.timer);
      if(plane.hasPointerCapture(g.id)) plane.releasePointerCapture(g.id);
      frame?.remove();
      frame=null;
      for(const el of plane.querySelectorAll('[data-picked]')) {
        el.style.removeProperty('transform');
        el.removeAttribute('data-blocked');
      }
      if(cancel) {
        selected.clear();
        for(const bit of g.previous) selected.set(bit.id,bit);
      } else if(g.box) {
        if(!g.moved && g.bit) selected.set(g.bit.id,g.bit);
        boxMode=false;
      } else if(g.moved) shift(g.dx,g.dy);
      else { rise(); return; }
      paintSelection();
    }
    function capture(e) {
      if(!editing || (e.type==='pointerdown' && !e.isPrimary)) return;
      if(e.type==='pointerdown') {
        if(e.button!==0 || gesture) return;
        const start=point(e);
        e.stopImmediatePropagation();
        if(!start?.valid) return;
        e.preventDefault();
        plane.focus({preventScroll:true});
        const bit=row(start.i).find(b=>b.p===start.p);
        if((e.ctrlKey || e.metaKey) && bit) {
          if(!selected.delete(bit.id)) selected.set(bit.id,bit);
          paintSelection();
          return;
        }
        const box=boxMode || !bit || e.shiftKey;
        gesture={id:e.pointerId,start,bit,box,x:e.clientX,y:e.clientY,previous:[...selected.values()]};
        if(box || !selected.has(bit.id)) selected.clear();
        if(!box) selected.set(bit.id,bit);
        paintSelection();
        plane.setPointerCapture(e.pointerId);
        return;
      }
      if(!gesture || gesture.id!==e.pointerId) return;
      e.stopImmediatePropagation();
      if(e.type==='pointermove') {
        preview(e);
        clearInterval(gesture.timer);
        if(!gesture.moved) return;
        const rect=view.getBoundingClientRect(), {side,vertical}=geometry();
        const labels=view.querySelector('.ls-rows');
        const dx=e.clientX<rect.left+(vertical?0:labels.offsetWidth)+6 ? -1 : e.clientX>rect.right-6 ? 1 : 0;
        const dy=e.clientY<rect.top+(vertical?labels.offsetHeight:0)+6 ? -1 : e.clientY>rect.bottom-6 ? 1 : 0;
        if(dx || dy) gesture.timer=setInterval(()=>{
          const x=view.scrollLeft,y=view.scrollTop;
          if(!plane.isConnected) { finish(true); return; }
          view.scrollBy(dx*side,dy*side);
          if(x===view.scrollLeft && y===view.scrollTop) clearInterval(gesture.timer);
          else preview(e);
        },65);
      }
      else {
        if(e.type==='pointerup') preview(e);
        finish(e.type!=='pointerup');
      }
    }
    for(const type of ['pointerdown','pointermove','pointerup','pointercancel','lostpointercapture'])
      plane.addEventListener(type,capture,true);
    plane.addEventListener('keydown',e=>{
      if(!editing) return;
      const arrow={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(e.key==='Escape') {
        if(gesture) finish(true);
        else { selected.clear(); boxMode=false; paintSelection(); }
      } else if(gesture) return;
      else if((e.ctrlKey || e.metaKey) && ['KeyZ','KeyY'].includes(e.code))
        historyStep(e.code==='KeyZ' && !e.shiftKey);
      else if(arrow && selected.size) shift(...arrow);
      else if(e.key==='Enter' && selected.size) rise();
      else return;
      e.preventDefault();
      e.stopImmediatePropagation();
    },true);
    toggle.onclick=()=>{
      finish(true);
      editing=!editing;
      selected.clear();
      boxMode=false;
      buttons();
      redraw();
      if(editing) { tools.scrollLeft=0; plane.focus({preventScroll:true}); }
    };
    get('box').onclick=()=>{ boxMode=!boxMode; buttons(); };
    get('rise').onclick=rise;
    get('undo').onclick=()=>historyStep(true);
    get('redo').onclick=()=>historyStep(false);
    get('reset').onclick=()=>{
      selected.clear();
      commit(new Map([...changed.keys()].map(i=>[i,undefined])));
    };
    buttons();
    return {
      active, row, sync, position:id=>positions.get(id), picked:id=>selected.has(id),
      stopEditing() {
        editing=boxMode=false;
        selected.clear();
        buttons();
      },
      editing:()=>editing, dragging:()=>!!gesture,
      snapshot:()=>({editing,signature,rows:[...changed]})
    };
  }

  function mountPanel(host,editor,strip,team,role) {
    const unitPane=role==='unitTrace', parityPane=role==='bitParity', trailPane=role==='trail';
    const primary=role==='scale', bitPane=role==='bits', onePane=role==='ones';
    const main=!bitPane && !onePane, companion=main && !primary;
    const name={scale:'Шкала',trail:'След битов',unitTrace:'След единиц',bitParity:'Чётность единиц',
      accumulate:'Накопление · 1, 11, 111…',bits:'Биты',ones:'1111'}[role];
    // F5 restores this tab. A newly opened link keeps its own parameters.
    const sessionKey=key+'.reload.'+role;
    let resume=null;
    if(!editor && performance.getEntriesByType('navigation')[0]?.type==='reload') {
      try {
        const state=JSON.parse(sessionStorage.getItem(sessionKey));
        if(state?.url===location.href) resume=state;
      } catch {}
    }
    const saved=resume?.settings ?? readSettings();
    const query=editor ? null : new URLSearchParams(location.search);
    const localView=!primary && !resume && !query?.has('display') ? saved[role+'View'] : null;
    if(!primary && query) {
      for(const k of bandKeys) {
        const value=query.get(role+'_'+k) ?? localView?.[k];
        if(value!=null) query.set(k,value);
      }
    }
    if(resume) {
      const s=resume.settings;
      for(const [name,value] of Object.entries({
        n:s.n,h:s.h,fit:+s.fit,vertical:+s.vertical,up:+s.upward,display:s.display,stage:s.stage,swing:+!!s.swing,cycle:+(s.cycle!==false),
        topRow:s.topRow||1,topMode:s.topMode||'triangle',topCamera:s.topCamera||'',unitTrace:+!!s.unitTrace,unitStep:s.unitStep||0,bitParity:+!!s.bitParity,parityMode:s.parityMode || 'both',accumulate:+!!s.accumulate,
        binary:+s.binary,serial:+!!s.serial,padZeros:+!!s.padZeros,checker:+!!s.checker,lift:+!!s.lift,ones:+!!s.ones,byBits:+!!s.byBits,oddRows:+!!(s.oddRows ?? s.powers),onesStep:s.onesStep||0,trail:+s.trail,flow:s.flow,first:s.msb?'msb':'lsb',cross:+s.crossAxis,
        funnel:+s.funnel,pack:+s.packed,added:+s.added,stair:+s.stair,colors:+s.colors,
        bands:s.bands,step:s.step
      })) query.set(name,value);
    }
    if(localView && !query) for(const k of bandKeys) saved[k]=localView[k];
    const integer=(v,lo,hi,fallback)=>Number.isInteger(+v) && +v>=lo && +v<=hi ? +v : fallback;
    const remembered=saved.fit!==undefined;
    let n=integer(query?.get('n') ?? (remembered ? saved.n : null),1,maximum,256);
    const requestedSide=integer(query?.get('h') ?? saved.h,1,256,16);
    let height=sizes.reduce((a,b)=>Math.abs(b-requestedSide)<Math.abs(a-requestedSide)?b:a);
    let perBand=n, bands=1, compact=false, previousLayout='',autoSide=height;
    let vertical=query?.has('vertical') ? query.get('vertical')==='1' : query?.get('display')!=='excel' && !!saved.vertical;
    let upward=vertical && (query?.has('up') ? query.get('up')==='1' : !!saved.upward);
    const requestedDisplay=query?.get('display') ?? saved.display;
    let display=['excel','parity','mask','mirror'].includes(requestedDisplay) ? requestedDisplay : 'numbers';
    if(onePane || (!primary && display!=='excel')) display='numbers';
    let stage=display==='excel' ? integer(query?.get('stage') ?? (query?.has('display') ? 0 : saved.stage),0,16,0) : 0;
    let trail=primary && (query?.has('trail') ? query.get('trail')==='1' : !query?.has('display') && !!saved.trail);
    let unitTrace=primary && (query?.has('unitTrace') ? query.get('unitTrace')==='1' : !query?.has('display') && !!saved.unitTrace);
    // Above the last Excel level only the trace continues. Zero means follow Excel.
    let cycle=unitPane && (query?.has('cycle') ? query.get('cycle')==='1' : query?.has('display') || saved.cycle!==false);
    let unitStep=unitPane ? integer(query?.get('unitStep') ?? (query?.has('display') ? 0 : saved.unitStep),0,Number.MAX_SAFE_INTEGER,0) : 0;
    const unitTick=()=>unitStep || stage;
    let traceTick=null;
    const rotating=()=>cycle && (onePane ? traceTick!==null : unitTick()>0);
    const unitLength=i=>rotating() ? i : Math.min(i,Math.max(1,unitTick()));
    const unitCount=i=>rotating() ? 1 : unitLength(i);
    const originVacant=i=>!cycle && i%2===0 && (onePane ? traceTick : unitTick())===1;
    function traceWord(i) {
      if(!rotating()) {
        const count=unitCount(i);
        return originVacant(i) ? '01' : count<=6 ? '1'.repeat(count) : '1×'+count;
      }
      const {head,at}=ringRow(i,unitTick());
      if(i>8) return '1 в '+(head+1);
      return Array.from({length:i},(_,k)=>at(k)==='' ? '·' : at(k)).join('');
    }
    function unitRow(i) {
      if(!stage) return 0;
      const count=unitLength(i);
      return i%2 ? count : -Math.max(1,count-1);
    }
    let bitParity=primary && (query?.has('bitParity') ? query.get('bitParity')==='1' : !query?.has('display') && !!saved.bitParity);
    let accumulationOpen=primary &&
      (query?.has('accumulate') ? query.get('accumulate')==='1' : !query?.has('display') && !!saved.accumulate);
    const accumulate=role==='accumulate';
    const showBitParity=()=>accumulate || parityPane;
    const wantedParity=query?.get('parityMode') ?? (query?.has('display') ? null : saved.parityMode);
    let parityMode=['bits','trace','both'].includes(wantedParity) ? wantedParity : 'both';
    const activeParity=()=>display==='excel' ? parityMode : 'bits';
    const comparing=()=>parityPane && activeParity()==='both';
    let swing=trailPane && (query?.has('swing') ? query.get('swing')==='1' : !query?.has('display') && !!saved.swing);
    const scaleTrail=()=>primary && display==='excel';
    const showTrail=()=>trailPane && display==='excel';
    const swinging=()=>swing && showTrail();
    // On the first return the initial cell is already present: 1, 01, 10.
    // Subsequent crossings extend the destination side by one cell.
    const swingLimit=i=>i===1 ? 0 : i;
    function swingState(i) {
      const move=Math.min(unitStep || stage,swingLimit(i));
      const left=Math.max(1,Math.floor(move/2)), right=Math.ceil(move/2);
      const row=move===0 ? 0 : move%2 ? -right : left;
      return {move,left,right,row};
    }
    const readEdges=()=>showTrail() || unitPane;
    const unsplit=()=>display==='excel' && stage===0;
    let rows,side,first,last,focus=1,drag,animation=0;
    let sections=[];
    let total=0, edited=false, initialized=0;
    const columns=new Map();
    const levels=new Map();
    let selectingLevels=false;
    const marked=new Uint8Array(maximum+1);
    const rowOf=unitPane || trailPane ? new Int32Array(maximum+1) : new Int8Array(maximum+1);
    const board=document.createElement('section');
    board.className='level-scale-view';
    board.dataset.pane=role;
    if(companion) board.hidden=true;
    board.setAttribute('aria-label',name);
    board.innerHTML=`
      <header>
        <h1 id="ls-title">Шкала вложенной чётности</h1>
        <div class="ls-level-bar">
          <div class="ls-levels" role="group" aria-label="Уровни дерева"><span>Уровни дерева</span></div>
          <button class="gz-hx" data-all type="button"><span>ВСЕ</span></button>
        </div>
        <button class="gz-hx" data-peak type="button"><span></span></button>
        <a class="gz-hx" href="romb-2.html?v=1249" title="Открыть Бит-маятник" aria-label="Открыть Бит-маятник"><span>↗ Маятник</span></a>
        <button type="button" class="gz-hx" data-close title="Закрыть без применения" aria-label="Закрыть без применения"><span>×</span></button>
      </header>
      <div class="ls-tools">
        <div class="ls-direction ls-group" role="group" aria-label="Размер">
          <strong>Размер</strong>
          <label title="Количество чисел">N <input type="number" aria-label="Количество чисел" data-count min="1" max="${maximum}" step="1" inputmode="numeric"><input type="range" data-count-range min="1" max="256" aria-label="Количество чисел до 256"></label>
          <label>Масштаб <select data-height aria-label="Размер клетки в пикселях">${sizes.map(x=>'<option value="'+x+'">'+x+'×'+x+'</option>').join('')}</select><input type="range" data-height-range min="0" max="4" step="1" aria-label="Масштаб клеток"></label>
        </div>
        <div class="ls-direction ls-group" role="group" aria-label="Вид">
          <strong>Вид</strong>
          <button type="button" data-direction="horizontal">Горизонтально</button>
          <button type="button" data-direction="vertical">Вертикально</button>
          <button type="button" data-up title="Вертикальные полосы с началом внизу">↑ Снизу вверх</button>
          <label title="Подобрать ширину и высоту по размеру окна"><input type="checkbox" data-fit>Вписать</label>
        </div>
        <div class="ls-direction ls-group ls-layout" role="group" aria-label="Полосы">
          <strong>Полосы</strong>
          <button type="button" data-bands="single" title="Одна полоса от 1 до N">Одна</button>
          <button type="button" data-bands="auto" title="Подобрать число полос по размеру окна">Авто</button>
          <div class="ls-pair"><button type="button" data-bands="step" title="Задать количество чисел в каждой полосе">Шаг</button><input type="number" data-step min="1" max="256" aria-label="Чисел в полосе" inputmode="numeric"></div>
          <input type="range" data-step-range min="1" max="256" aria-label="Шаг разбивки">
        </div>
        <div class="ls-direction ls-group" role="group" aria-label="Ячейки">
          <strong>Ячейки</strong>
          <button type="button" data-display="excel" title="Начать с уровня 0 — все числа подряд">Excel</button>
          <button type="button" data-bit-parity aria-pressed="false" title="Сравнить чётность единиц в записи числа и в следе на текущем шаге. Нечётное количество даёт 1, чётное даёт 0">Чётность единиц</button>
          <div class="ls-pair"><button type="button" data-display="parity" title="1 — нечётные, 0 — чётные">0/1</button><button type="button" data-display="mask" title="1 — есть номер, 0 — пусто внутри границ">Маска</button></div>
          <div class="ls-mirror">
            <button type="button" data-display="mirror" title="Красный пунктир — ось симметрии, тёмная граница — зеркальный контур">Симметрия</button>
            <label title="Подсветить добавленные при отражении биты"><input type="checkbox" data-added aria-label="Подсветить добавленные при отражении биты"></label>
          </div>
          <button type="button" data-digit-colors aria-pressed="false" title="Закрасить области до границ. На уровне 0 — свой цвет у каждого числа, далее по разрядам">Цвета разрядов</button>
          <div class="ls-pair">
            <button type="button" data-stair title="Синяя линия по серединам исходных строк" aria-pressed="false">Лесенка</button>
            <button type="button" data-accumulate aria-pressed="false" title="Накопление. Каждое следующее число добавляет единицу. В рамке — чётность всей записи">1, 11, 111…</button>
          </div>
        </div>
        <div class="ls-direction ls-group" role="group" aria-label="Проекция">
          <strong>Проекция</strong>
          <button type="button" data-binary aria-pressed="false" title="Показать биты под числами и выбрать направление проекции">Биты</button>
          <button type="button" data-serial aria-pressed="false" title="Сверху бит, снизу сквозной номер. Единицы — 1, 3, 5… Нули — 2, 4, 6…">1, 3 / 2, 4</button>
          <button type="button" data-checker aria-pressed="false" title="Биты через клетку, каждый второй ряд со сдвигом на одну клетку">Шахматка</button>
          <button type="button" data-unit-trace hidden aria-pressed="false" title="След единиц. На каждом шаге добавляется одна единица. Предел равен номеру строки. У 1 остаётся 1, у 2 предел 11, у 3 — 111">След единиц</button>
          <button type="button" data-trail hidden title="При разъезде на месте числа стоит 1, во всех пройденных клетках остаётся 0">След битов</button>
          <div class="ls-first" hidden>
            <button type="button" data-first="lsb">С младшего</button>
            <button type="button" data-first="msb">Со старшего</button>
          </div>
        </div>
        <div class="ls-direction ls-group ls-flow" role="group" aria-label="Направление">
          <strong>Направление</strong>
          <button type="button" data-flow="parity">Неч ↑ Чёт ↓</button>
          <button type="button" data-flow="reverse">Неч ↓ Чёт ↑</button>
          <button type="button" data-flow="up">Все ↑</button>
          <button type="button" data-flow="down">Все ↓</button>
        </div>
        <div class="ls-direction ls-group ls-shift" role="group" aria-label="Сдвиг">
          <strong>Сдвиг</strong>
          <button type="button" data-lift aria-pressed="false" title="Шахматка вверх. Первый бит остаётся, второй поднимается на строку, третий на две и так далее">↑ Вверх</button>
          <button type="button" data-funnel title="В каждом ряду сохранить первый бит и убрать промежутки между остальными">Воронка</button>
          <button type="button" data-pack title="Убрать пустоты в начале каждой записи, сохранив все биты">К началу</button>
          <button type="button" data-cross title="Первый бит по одну сторону оси, остальные по другую">Через ось</button>
        </div>
        <div class="ls-direction ls-group" role="group" aria-label="Единицы">
          <strong>Единицы</strong>
          <button type="button" data-ones aria-pressed="false" title="Показать или скрыть таблицу единиц">1111</button>
          <button type="button" data-by-bits aria-pressed="false" title="По клетке на каждый бит, включая нули. Выключите для длины по номеру строки">По битам</button>
          <button type="button" data-odd-rows aria-pressed="false" title="Сверху единица, снизу нечётный номер. В каждой строке снова с 1, 3, 5…">1, 3, 5…</button>
          <label class="ls-ones-control" hidden>След
            <input type="range" data-ones-step min="1" step="1" aria-label="Длина следа единиц">
            <output data-ones-count></output>
          </label>
        </div>
        <div class="ls-direction ls-group" role="group" aria-label="Переход">
          <strong>Переход</strong>
          <label>№ <input type="number" data-jump min="1" inputmode="numeric" aria-label="Перейти к номеру"><input type="range" data-jump-range min="1" max="256" value="1" aria-label="Перейти к числу"></label>
          <button type="button" data-search-toggle aria-expanded="false">Поиск</button>
        </div>
      </div>
      <div class="ls-search" role="search" aria-label="Поиск по строкам" hidden>
        <div class="ls-search-options">
        <div class="ls-search-title">
          <button type="button" data-dock="left" aria-label="Закрепить поиск слева" title="Закрепить слева">◀</button>
          <strong title="Перетащите панель поиска">Поиск</strong>
          <button type="button" data-dock="right" aria-label="Закрепить поиск справа" title="Закрепить справа">▶</button>
          <span class="ls-window-actions">
            <button type="button" data-search-expand title="Развернуть поиск" aria-label="Развернуть поиск">□</button>
            <button type="button" data-search-close title="Закрыть поиск" aria-label="Закрыть поиск">×</button>
          </span>
        </div>
        <div class="ls-direction" role="group" aria-label="Где искать">
          <button type="button" data-skip-first aria-pressed="false" title="Искать каждую введённую строку со второго бита. Например, 10110 → 0110">Без 1-го бита</button>
          <button type="button" data-color-hits aria-pressed="true" title="Сразу закрашивать найденные строки и совпадения их цветом">Цвет строки</button>
          <button type="button" data-scope="all" title="По всем режимам, направлениям и шагам, включая 120 вариантов змейки">Все</button>
          <button type="button" data-scope="pair" title="Две змейки от середины. Отдельный поиск по нечётным и чётным линиям">Две змейки</button>
          <button type="button" data-scope="scale" title="По клеткам шкалы в режимах «Симметрия», «Маска» и «0/1». Пустоты пропускаются.">Шкала</button>
          <button type="button" data-scope="grid">Проекция</button>
          <button type="button" data-scope="diagonals" title="Четыре направления по диагоналям видимых битов. Пустые клетки пропускаются.">Диагонали</button>
          <button type="button" data-scope="snake" title="Сквозной поиск по рядам проекции без пустот">Змейка</button>
          <button type="button" data-scope="word" title="От старшего бита к младшему без ведущих нулей">В числе</button>
          <button type="button" data-scope="parity" title="По порядку чисел, нечётное — 1, чётное — 0">Чётность</button>
        </div>
        <div class="ls-direction" data-snake-options role="group" aria-label="Порядок чтения рядов" hidden>
          <button type="button" data-trace="rows" title="Обход по рядам">Ряды</button>
          <button type="button" data-trace="columns" title="Обход по столбцам">Столбцы</button>
          <button type="button" data-side="left" aria-label="Слева направо">Слева →</button>
          <button type="button" data-side="right" aria-label="Справа налево">Справа ←</button>
          <button type="button" data-reverse title="Поменять направление по вертикали">Сверху ↓</button>
          <button type="button" data-overlap title="Обе змейки проходят через средний бит или два средних бита каждой строки">Нахлёст</button>
          <button type="button" data-edges title="Попеременно от двух краёв к середине">С краёв</button>
          <button type="button" data-center title="Попеременно от середины к краям. Повторное нажатие возвращает обычную змейку">Из центра</button>
        </div>
        <textarea rows="2" cols="14" data-pattern aria-label="По одной последовательности в строке" autocomplete="off" spellcheck="false" placeholder="111&#10;00"></textarea>
        <label>Шаг <input type="number" min="1" max="65536" value="2" data-gap title="1 — подряд, 2 — через один"></label>
        <div class="ls-direction" data-axes role="group" aria-label="Направление поиска">
          <button type="button" data-axis="both" title="По обеим осям">Обе</button>
          <button type="button" data-axis="x" aria-label="По горизонтали">↔</button>
          <button type="button" data-axis="y" aria-label="По вертикали">↕</button>
          <button type="button" data-axis="diagonals" title="Обе диагонали в обоих направлениях">Диаг.</button>
          <button type="button" data-axis="dr" aria-label="Диагональ ↘ и обратно" title="Слева сверху направо вниз и обратно">↘</button>
          <button type="button" data-axis="dl" aria-label="Диагональ ↙ и обратно" title="Справа сверху налево вниз и обратно">↙</button>
        </div>
        <div class="ls-direction">
          <button type="button" data-back aria-label="Предыдущее совпадение">‹</button>
          <output data-result aria-live="polite"></output>
          <button type="button" data-next aria-label="Следующее совпадение">›</button>
        </div>
        <div class="ls-direction"><button type="button" data-clear-search>Очистить</button></div>
        <small data-match-info hidden></small>
        </div>
        <div data-lines role="group" aria-label="Все введённые строки"></div>
      </div>
      <div class="ls-field">
        <div class="ls-view" role="region" aria-label="Числа и ряды вложенной чётности">
          <div class="ls-sheet">
            <div class="ls-rows"><div class="ls-row-labels"></div></div>
            <div class="ls-zero-row" aria-label="Строка 0"></div>
            <div class="ls-plane" tabindex="-1" role="group" aria-label="Числа по порядку"></div>
          </div>
        </div>
      </div>
      <span class="ls-tip" aria-hidden="true" hidden></span>
      <footer>
        <label data-zero><input type="checkbox">Уровень 0</label>
        <button class="gz-hx" data-apply type="button" title="Показать в Маятнике только выбранные уровни" aria-label="Показать выбранные уровни"><span>✓ Показать</span></button>
      </footer>`;
    strip.append(board);
    const get=selector=>board.querySelector(selector);
    get('footer').hidden=!primary || !editor;
    const sizeBox=get('[data-count]').closest('.ls-group');
    const viewBox=get('[data-direction]').closest('.ls-group');
    const jumpBox=get('[data-jump]').closest('.ls-group');
    jumpBox.classList.add('ls-jump');
    const tools=get('.ls-tools');
    const groupFor=selector=>get(selector).closest('.ls-group');
    const cellControls=groupFor('[data-display]');
    const bitControls=groupFor('[data-binary]');
    const unitControls=groupFor('[data-ones]');
    cellControls.hidden=!primary;
    bitControls.hidden=onePane;
    unitControls.hidden=!onePane;
    jumpBox.hidden=!primary;
    if(main) {
      bitControls.classList.add('ls-trail-options');
      const excel=cellControls.querySelector('[data-display="excel"]');
      const pair=document.createElement('div');
      pair.className='ls-excel-pair';
      excel.before(pair);
      pair.append(excel);
      if(primary){
        const depth=document.createElement('button');
        depth.type='button';
        depth.dataset.excelDepth='';
        depth.textContent='3D';
        depth.title='Excel в 3D · шаги по горизонтали и в глубину';
        depth.setAttribute('aria-label',depth.title);
        pair.append(depth);
      }
      pair.append(get('[data-trail]'),get('[data-unit-trace]'));
      bitControls.querySelector('strong').textContent='Порядок битов';
      get('[data-binary]').hidden=true;
      get('[data-serial]').hidden=true;
      get('[data-search-toggle]').hidden=true;
    } else {
      get('header').hidden=true;
      get('h1').removeAttribute('id');
    }
    let unitSlider,unitOutput,swingButton,swingBack,swingNext,cycleButton,unitPrev,unitNext;
    const parityButtons=[];
    if(unitPane || parityPane || trailPane) {
      const progress=document.createElement('div');
      progress.className='ls-direction ls-group';
      progress.innerHTML='<strong>След единиц</strong><label class="ls-ones-control">Шаг <output></output><input type="range" min="0" step="1" aria-label="Шаг следа единиц"></label>';
      tools.prepend(progress);
      unitSlider=progress.querySelector('input');
      unitOutput=progress.querySelector('output');
      unitSlider.oninput=()=>setStage(unitSlider.valueAsNumber);
      if(unitPane) {
        progress.querySelector('strong').insertAdjacentHTML('afterend',
          '<button type="button" data-cycle title="Единица идёт от последней клетки к первой и возвращается к последней. За ней остаются нули">По кругу</button>'+
          '<div class="ls-pair"><button type="button" data-unit-prev aria-label="Предыдущий шаг">−</button><button type="button" data-unit-next aria-label="Следующий шаг">+</button></div>');
        cycleButton=get('[data-cycle]');
        unitPrev=get('[data-unit-prev]');
        unitNext=get('[data-unit-next]');
        cycleButton.onclick=()=>{
          if(drag) return;
          cycle=!cycle;
          resize(n,true);
          save();
        };
        unitPrev.onclick=()=>setStage(Math.max(0,unitTick()-1));
        unitNext.onclick=()=>setStage(unitTick()+1);
      }
      if(trailPane) {
        progress.querySelector('strong').remove();
        progress.insertAdjacentHTML('afterbegin','<button type="button" data-swing title="Ходы 1 → 01 → 10 → 001 → 1000. Строка останавливается на своём номере, № 1 неподвижен. Повторное нажатие возвращает обычный след">Маятник</button><div class="ls-pair"><button type="button" data-swing-back aria-label="Предыдущий ход">−</button><button type="button" data-swing-next aria-label="Следующий ход">+</button></div>');
        swingButton=get('[data-swing]');
        swingBack=get('[data-swing-back]');
        swingNext=get('[data-swing-next]');
        unitSlider.parentElement.firstChild.nodeValue='Ход ';
        unitSlider.setAttribute('aria-label','Ход маятника');
        swingButton.onclick=()=>{
          if(drag) return;
          swing=!swing;
          if(!swing) unitStep=0;
          resize(n,true);
          save();
        };
        const moveTo=move=>setStage(clamp(move,0,swingLimit(n)));
        swingBack.onclick=()=>moveTo(unitSlider.valueAsNumber-1);
        swingNext.onclick=()=>moveTo(unitSlider.valueAsNumber+1);
        unitSlider.oninput=()=>moveTo(unitSlider.valueAsNumber);
      }
      if(parityPane) {
        progress.querySelector('strong').remove();
        const modes=[
          ['bits','По битам числа','Количество единиц в двоичной записи самого числа'],
          ['trace','По следу единиц','Количество единиц на текущем шаге следа'],
          ['both','Сравнить','Оба расчёта рядом. Σ1 — количество единиц, Ч — чётность']
        ];
        for(const [mode,text,hint] of modes) {
          const button=document.createElement('button');
          button.type='button';
          button.dataset.parityMode=mode;
          button.textContent=text;
          button.dataset.hint=hint;
          button.onclick=()=>{
            if(drag) return;
            parityMode=mode;
            if(display!=='excel' && mode!=='bits') team.enableExcel();
            else { layout(); save(); }
          };
          progress.lastElementChild.before(button);
          parityButtons.push(button);
        }
      }
    }
    const paneTitle=document.createElement('strong');
    paneTitle.className='ls-pane-title';
    const caption=document.createElement('span');
    caption.className='ls-caption';
    paneTitle.append(caption);
    caption.textContent=main?name:bitPane?'Двоичная проекция':'Единицы · 1111';
    caption.title=caption.textContent;
    const requestedAlign=resume?.settings.align ?? query?.get(role+'_align') ??
      (!query?.has('display') && saved.alignments?.[role]);
    const alignModes=[['left','←','Строки влево'],['right','→','Строки вправо'],['up','↑','Столбцы вверх']];
    if(onePane) alignModes.push(
      ['center','Бит','По центру через клетку. Шаг края — один бит'],
      ['half','½','По центру вплотную. Шаг края — полбита']
    );
    let align=alignModes.some(([mode])=>mode===requestedAlign) ? requestedAlign : '';
    const centeredOnes=()=>align==='center' || align==='half';
    const cellPitch=()=>align==='center' ? 2 : 1;
    let priorScroll=null;
    const alignment=document.createElement('span');
    alignment.className='ls-align';
    alignment.setAttribute('role','group');
    alignment.setAttribute('aria-label','Выравнивание ячеек · '+name);
    for(const [mode,icon,label] of alignModes) {
      const button=document.createElement('button');
      button.type='button';
      button.dataset.align=mode;
      button.textContent=icon;
      button.title=label+'. Повторное нажатие вернёт исходное расположение';
      button.setAttribute('aria-label',name+' · '+label);
      button.onclick=()=>{
        if(drag || manual?.dragging()) return;
        if(manual?.editing()) manual.stopEditing();
        if(!align) priorScroll=vertical ? view.scrollLeft : view.scrollTop;
        align=align===mode?'':mode;
        layout();
        if(!align) {
          if(vertical) view.scrollLeft=priorScroll ?? (bitPane ? view.scrollLeft : 0);
          else view.scrollTop=priorScroll ?? (bitPane ? view.scrollTop : 0);
          priorScroll=null;
          paint();
        }
        save();
      };
      alignment.append(button);
    }
    paneTitle.append(alignment);
    tools.before(paneTitle);
    const count=get('[data-count]'), size=get('[data-height]'), go=get('[data-jump]');
    const countRange=get('[data-count-range]'), sizeRange=get('[data-height-range]'), goRange=get('[data-jump-range]');
    const view=get('.ls-view'), sheet=get('.ls-sheet'), plane=get('.ls-plane'), labels=get('.ls-rows');
    const zeroRow=get('.ls-zero-row');
    if(companion) view.setAttribute('aria-label',name);
    const zero=get('[data-zero] input');
    const peak=get('[data-peak]'), fit=get('[data-fit]'), tip=get('.ls-tip');
    fit.checked=query?.has('fit') ? query.get('fit')!=='0' : query?.has('h') ? false : saved.fit!==false;
    const levelBar=get('.ls-levels'), allButton=get('[data-all]');
    const hasSelection=()=>total>0 || (editor && zero.checked);
    const step=get('[data-step]'), stepRange=get('[data-step-range]');
    const rowLabels=get('.ls-row-labels'), stageRails=[];
    // The first number reaching row k is 2^k - 1.
    const maxStage=()=>31-Math.clz32(n+1);
    function setStage(value) {
      if(drag || display!=='excel') return;
      if(parityPane || swinging()) return team.moveUnit(value);
      const next=clamp(value,0,maxStage());
      const extra=unitPane && value>next ? Math.min(value,cycle ? Number.MAX_SAFE_INTEGER : n) : 0;
      if(stage===next && unitStep===extra) return;
      unitStep=extra;
      stage=next;
      resize(n,true);
      save();
    }
    function makeRail() {
      const rail=document.createElement('div');
      rail.className='ls-stage';
      rail.tabIndex=0;
      rail.setAttribute('role','slider');
      rail.setAttribute('aria-valuemin','0');
      // Keep the origin and pitch fixed throughout a drag, even during reflow.
      let origin,pitch,horizontal;
      function move(e) {
        if(!rail.hasPointerCapture(e.pointerId)) return;
        const distance=(horizontal?e.clientX:e.clientY)-origin;
        setStage(Math.round(Math.abs(distance)/pitch));
      }
      rail.onpointerdown=e=>{
        if(e.button!==0 || !e.isPrimary || drag) return;
        e.preventDefault();
        const box=rail.getBoundingClientRect();
        horizontal=vertical;
        pitch=side*axisPitch();
        origin=horizontal?box.left+box.width/2:box.top+box.height/2;
        const delta=(horizontal?e.clientX:e.clientY)-origin;
        const grab=delta-Math.sign(delta||1)*stage*pitch;
        if(Math.abs(grab)<=Math.min(3,pitch/2)) origin+=grab;
        rail.focus({preventScroll:true});
        rail.setPointerCapture(e.pointerId);
        move(e);
      };
      rail.onpointermove=move;
      rail.onpointerup=move;
      rail.onkeydown=e=>{
        const values={ArrowUp:stage+1,ArrowRight:stage+1,ArrowDown:stage-1,ArrowLeft:stage-1,
          Home:0,End:maxStage(),PageUp:stage+2,PageDown:stage-2};
        if(!Object.hasOwn(values,e.key)) return;
        e.preventDefault();
        setStage(values[e.key]);
      };
      labels.append(rail);
      return rail;
    }
    // Keep the controls mounted while rebuilding the rows during a drag.
    function syncRails() {
      let index=0;
      function place(axis,name) {
        const rail=stageRails[index] ??= makeRail();
        index++;
        rail.style.setProperty('--axis',axis);
        rail.setAttribute('aria-label',name);
        rail.setAttribute('aria-orientation',vertical ? 'horizontal' : 'vertical');
        const limit=maxStage();
        if(rail.childElementCount!==2*limit+1) {
          rail.style.setProperty('--tick-digits',String(limit).length);
          rail.replaceChildren();
          for(let k=-limit;k<=limit;k++) {
            const tick=document.createElement('span');
            tick.setAttribute('aria-hidden','true');
            tick.style.setProperty('--tick',k);
            tick.textContent=Math.abs(k);
            rail.append(tick);
          }
        }
        for(const tick of rail.children)
          tick.toggleAttribute('data-current',Number(tick.textContent)===stage);
        rail.setAttribute('aria-valuemax',limit);
        rail.setAttribute('aria-valuenow',stage);
        rail.setAttribute('aria-valuetext','Уровень '+stage+' из '+limit);
      }
      if(display==='excel') {
        labels.style.setProperty('--limit',maxStage());
        labels.style.setProperty('--stage',stage);
        for(const {offset,depth,order} of sections) {
          if(main) place(offset+depth,'Уровень чисел');
          if(projectBits()) place(offset+order.length+projectionOrigin(),'Уровень двоичной проекции');
        }
      }
      while(stageRails.length>index) stageRails.pop().remove();
    }
    const stair=get('[data-stair]');
    let showStair=main && (query?.has('stair') ? query.get('stair')==='1' : display==='excel' ? false : saved.stair ?? (display==='mirror'));
    stair.onclick=()=>{
      if(drag) return;
      showStair=!showStair;
      layout();
      save();
    };
    const binaryButton=get('[data-binary]');
    const flows=board.querySelectorAll('[data-flow]');
    const crossButton=get('[data-cross]'), packButton=get('[data-pack]');
    let packed=query?.has('pack') ? query.get('pack')==='1' : !query?.has('flow') && !!saved.packed;
    const liftButton=get('[data-lift]');
    let lift=bitPane && (query?.has('lift') ? query.get('lift')==='1' : !query?.has('display') && !!saved.lift);
    liftButton.onclick=()=>{
      if(drag) return;
      lift=!lift;
      layout();
      save();
    };
    const funnelButton=get('[data-funnel]');
    let funnel=!packed && (query?.has('funnel') ? query.get('funnel')==='1' : !query?.has('flow') && !!saved.funnel);
    const orders=board.querySelectorAll('[data-first]');
    // Older links used flow=cross for a downward pass from the low bit.
    const explicitFlow=query?.has('flow');
    const requestedFlow=query?.get('flow') ?? saved.flow;
    let flow=requestedFlow==='cross' ? 'down' :
      ['up','down','reverse'].includes(requestedFlow) ? requestedFlow : 'parity';
    let crossAxis=query?.has('cross') ? query.get('cross')==='1' :
      requestedFlow==='cross' || (!explicitFlow && !!saved.crossAxis);
    let msb=query?.has('first') ? query.get('first')==='msb' : !explicitFlow && !!saved.msb;
    for(const b of [...flows,...orders,funnelButton,packButton,crossButton]) b.onclick=()=>{
      if(drag) return;
      if(lift && !b.dataset.first) {
        lift=false;
        packed=funnel=crossAxis=false;
      }
      if(b===packButton) { packed=!packed; funnel=false; }
      else if(b===funnelButton) { funnel=!funnel; packed=false; }
      else if(b===crossButton) { packed=false; crossAxis=!crossAxis; }
      else if(b.dataset.flow) flow=b.dataset.flow;
      else msb=b.dataset.first==='msb';
      layout();
      save();
    };
    function syncBitControls() {
      const shown=projectBits();
      binaryButton.setAttribute('aria-pressed',String(shown));
      orders[0].parentElement.hidden=!shown && !showTrail();
      flows[0].parentElement.hidden=!shown;
      packButton.parentElement.hidden=!shown;
      if(orders[0].parentElement.hidden) return;
      liftButton.setAttribute('aria-pressed',String(lift));
      funnelButton.setAttribute('aria-pressed',String(!lift && funnel));
      packButton.setAttribute('aria-pressed',String(!lift && packed));
      crossButton.setAttribute('aria-pressed',String(!lift && !packed && crossAxis));
      for(const b of orders) b.setAttribute('aria-pressed',String(b.dataset.first===(msb?'msb':'lsb')));
      const names=vertical
        ? {parity:'Неч ← Чёт →',reverse:'Неч → Чёт ←',up:'Все ←',down:'Все →'}
        : {parity:'Неч ↑ Чёт ↓',reverse:'Неч ↓ Чёт ↑',up:'Все ↑',down:'Все ↓'};
      for(const b of flows) {
        const mode=b.dataset.flow;
        if(b.textContent!==names[mode]) b.textContent=names[mode];
        b.setAttribute('aria-pressed',String(!lift && flow===mode));
      }
    }
    let binary=bitPane && (query?.has('binary') ? query.get('binary')==='1' : !!saved.binary);
    const defaultSearch=bitPane && !editor && !resume && !query.has('search') && query.get('binary')!=='0';
    if(defaultSearch || (bitPane && query?.has('search') && query.get('scope')!=='scale')) binary=true;
    binaryButton.onclick=()=>{
      if(drag) return;
      if(!numeric()) {
        display='numbers';
        binary=true;
      } else binary=!binary;
      resize(n);
      save();
    };
    const serialButton=get('[data-serial]');
    let serial=query?.has('serial') ? query.get('serial')==='1' : !query?.has('display') && !!saved.serial;
    const topView=bitPane ? mountTopView(strip,
      integer(query?.get('topRow') ?? (query?.has('display') ? 1 : saved.topRow),1,256,1),team.jump,save,
      query?.get('topMode') ?? (query?.has('display') ? 'triangle' : saved.topMode),
      query?.get('topCamera') ?? (query?.has('display') ? '' : saved.topCamera)) : null;
    const checkerButton=get('[data-checker]');
    const diagonalButton=document.createElement('button');
    checkerButton.hidden=!bitPane;
    let padZeros=bitPane && (query?.has('padZeros') ? query.get('padZeros')==='1'
      : !query?.has('display') && !!saved.padZeros);
    if(bitPane) {
      diagonalButton.type='button';
      diagonalButton.className='ls-diagonal-search';
      diagonalButton.textContent='↘↙';
      diagonalButton.title='Поиск по диагоналям шахматки в четырёх направлениях';
      diagonalButton.setAttribute('aria-label',diagonalButton.title);
      bitControls.querySelector('strong').append(diagonalButton);
      const pair=document.createElement('div');
      pair.className='ls-pair ls-projection-fill';
      const zeros=document.createElement('button');
      zeros.type='button';
      zeros.textContent='Нули';
      zeros.title='Заполнить нулями всё поле между крайними битами. Повторное нажатие убирает добавленные нули.';
      zeros.setAttribute('aria-pressed',String(padZeros));
      zeros.onclick=()=>{
        if(drag || manual.dragging()) return;
        padZeros=!padZeros;
        zeros.setAttribute('aria-pressed',String(padZeros));
        layout();
        save();
      };
      checkerButton.before(pair);
      pair.append(checkerButton,zeros);
    }
    let checker=bitPane && (query?.has('checker') ? query.get('checker')==='1' : !query?.has('display') && !!saved.checker);
    checkerButton.onclick=()=>{
      if(drag) return;
      if(lift) { lift=false; checker=true; }
      else checker=!checker;
      layout();
      save();
    };
    let serials=null;
    serialButton.onclick=()=>{
      if(drag) return;
      serial=!projectBits() || !serial;
      if(!numeric()) display='numbers';
      binary=true;
      resize(n);
      save();
    };
    const oddRowsButton=get('[data-odd-rows]');
    const oddOption=query?.get('oddRows') ?? query?.get('powers');
    let oddRows=oddOption!=null ? oddOption==='1' : !query?.has('display') && !!(saved.oddRows ?? saved.powers);
    const onesButton=get('[data-ones]');
    const onesSlider=get('[data-ones-step]'), onesCount=get('[data-ones-count]');
    const onesControl=onesSlider.closest('.ls-ones-control');
    const byBitsButton=get('[data-by-bits]');
    let byBits=query?.has('byBits') ? query.get('byBits')==='1' : !query?.has('display') && !!saved.byBits;
    const bitCount=(value=n)=>32-Math.clz32(value);
    const onesLength=i=>byBits ? bitCount(i) : i;
    let ones=query?.has('ones') ? query.get('ones')==='1' : !query?.has('display') && !!saved.ones;
    if((oddOption==='1' || query?.get('byBits')==='1') && !query.has('ones')) ones=true;
    if(!onePane) ones=false;
    byBitsButton.onclick=()=>{
      if(drag) return;
      byBits=!ones || !byBits;
      if(byBits) oddRows=true;
      ones=true;
      onesStep=0;
      layout();
      save();
    };
    oddRowsButton.onclick=()=>{
      if(drag) return;
      oddRows=!ones || !oddRows;
      ones=true;
      layout();
      save();
    };
    // Zero means the complete table, including after N changes.
    let onesStep=integer(query?.get('onesStep') ?? (query?.has('ones')?0:saved.onesStep),0,maximum+1,0);
    function syncOnes() {
      onesButton.setAttribute('aria-pressed',String(ones));
      oddRowsButton.setAttribute('aria-pressed',String(ones && oddRows));
      byBitsButton.setAttribute('aria-pressed',String(ones && byBits));
      onesControl.hidden=!ones;
      if(!ones) return;
      const last=onesLength(n);
      if(onesStep>=last) onesStep=0;
      onesSlider.max=last;
      onesSlider.value=onesStep || last;
      onesSlider.disabled=last===1;
      onesCount.textContent=onesSlider.value+' / '+last;
      onesCount.toggleAttribute('data-long',last>999);
      sheet.style.setProperty('--ones-step',onesSlider.value);
      sheet.style.setProperty('--ones-digits',String(n).length);
    }
    onesButton.onclick=()=>{
      if(drag) return;
      ones=!ones;
      layout();
      save();
    };
    onesSlider.oninput=()=>{
      onesStep=onesSlider.valueAsNumber;
      if(align) { layout(); return; }
      syncOnes();
      paint();
    };
    onesSlider.onchange=save;
    const colors=get('[data-digit-colors]');
    function showColors(on) {
      board.toggleAttribute('data-colored',on);
      colors.setAttribute('aria-pressed',String(on));
    }
    showColors(query?.has('colors') ? query.get('colors')==='1' : !!saved.colors);
    colors.onclick=()=>{
      if(drag) return;
      showColors(!board.hasAttribute('data-colored'));
      save();
    };
    const added=get('[data-added]');
    added.checked=query?.has('added') ? query.get('added')==='1' : !!saved.added;
    added.onchange=()=>{
      if(drag) { added.checked=!added.checked; return; }
      if(added.checked) display='mirror';
      resize(n);
      save();
    };
    const parityButton=get('[data-bit-parity]'), accumulateButton=get('[data-accumulate]');
    for(const button of [parityButton,accumulateButton]) button.onclick=()=>{
      if(drag) return;
      if(button===parityButton) bitParity=!bitParity;
      else accumulationOpen=!accumulationOpen;
      layout();
      save();
    };
    const unitButton=get('[data-unit-trace]');
    unitButton.onclick=()=>{
      if(drag) return;
      unitTrace=!unitTrace;
      layout();
      save();
    };
    const trailButton=get('[data-trail]');
    trailButton.onclick=()=>{
      if(drag) return;
      trail=!trail;
      layout();
      save();
    };
    const displays=board.querySelectorAll('[data-display]');
    for(const button of displays) button.onclick=()=>{
      if(drag) return;
      display=display===button.dataset.display ? 'numbers' : button.dataset.display;
      if(display==='excel') {
        stage=0;
        showStair=false;
        if(!team.lockRows) vertical=upward=false;
        showDirection();
      }
      resize(n);
      if(display==='excel') reveal(go.valueAsNumber || 1);
      save();
    };
    const modes=board.querySelectorAll('[data-bands]');
    const requested=query?.get('bands') ?? saved.bands;
    let mode=['single','auto','step'].includes(requested) ? requested : fit.checked ? 'auto' : 'single';
    let stride=integer(query?.get('step') ?? saved.step,1,256,32);
    // Only a click starts a construction. An ordinary N=256 must still start at 1.
    let building=primary && (n & (n-1))===0 && (resume?.settings.building ??
      (query?.has('build') ? query.get('build')==='1' : !query?.has('n') && !query?.has('display') && !!saved.building));
    const build=primary ? document.createElement('button') : null;
    const showSteps=()=>primary && display==='excel' && vertical && !upward && mode==='single';
    const firstLevel=()=>showSteps() && stage===1;
    let currentStep=integer(resume?.settings.currentStep ?? query?.get('currentStep'),1,n,1);
    let stepPreview=null;
    // The assembly and the scale use the same local column coordinates.
    const stepGap=1, assemblyGap=12;
    const stepMargin=stepGap+2+stepGap;
    let movingSquare=0;
    // A left frame ends on the number's row. A scale frame starts there.
    // Check both possible neighbours, even outside the rendered viewport.
    function assemblyStart(p,section) {
      return clamp(p-Number(p>=section.depth),0,section.order.length-2);
    }
    function inAssemblySquare(slot,p,section) {
      for(let k=Math.max(0,slot);k<=slot+1 && k<n;k++) {
        let covered=false;
        function check(line,id,number) {
          if(!number) return;
          const start=assemblyStart(line,section);
          if(p===start || p===start+1) covered=true;
        }
        if(section.aligned) section.aligned.each(k,check);
        else check(contour(k+1,section).line,null,true);
        if(covered) return true;
      }
      return false;
    }
    function inScaleSquare(i,p,section) {
      if(unsplit()) return false;
      for(let k=slotOf(i) ? i-1 : i;k<=i;k++) {
        const {top,bottom}=contour(k,section);
        if(bottom-top===2 && p>=top && p<bottom) return true;
      }
      return false;
    }
    // The scale starts in row 0, the separate step square in row 1.
    function addScaleZeros() {
      if(n<2) return;
      const section=sections[bandOf(2)];
      const line=contour(2,section).line;
      const moved=section.aligned?.locate(scaleId(2,line));
      const at=moved?.p ?? line;
      placeZero(section.offset+at);
      if(stepPreview && !inAssemblySquare(-1,at,section))
        placeZero(stepMargin+at).classList.add('ls-step-zero');
    }
    function placeZero(at,parent=zeroRow) {
      const cell=document.createElement('span');
      cell.className='ls-step-cell';
      cell.setAttribute('data-even','');
      cell.style.setProperty('--x',vertical ? at : 0);
      cell.style.setProperty('--slot',vertical ? 0 : at);
      cell.title='№ 0';
      const digit=document.createElement('span');
      digit.textContent='0';
      cell.append(digit);
      colorLevel(cell,0);
      parent.append(cell);
      return cell;
    }
    function mountSteps() {
      const head=document.createElement('div');
      head.className='ls-steps-head';
      head.innerHTML='<b class="ls-path-title" title="Числа основной шкалы в квадратах 2×2">Сборка</b>'+
        '<div><output aria-live="polite"></output>'+
        '<button type="button" title="Предыдущий шаг" aria-label="Предыдущий шаг без следа">‹</button>'+
        '<button type="button" title="Следующий шаг" aria-label="Следующий шаг без следа">›</button></div>';
      rowLabels.append(head);
      const [back,forward]=head.querySelectorAll('button');
      const output=head.querySelector('output');
      const track=document.createElement('div');
      track.className='ls-steps';
      plane.append(track);
      function makeCell(parent) {
        const cell=document.createElement('span');
        cell.className='ls-step-cell';
        cell.append(document.createElement('span'));
        parent.append(cell);
        return cell;
      }
      function makeSquare(start,tag='div',parent=track) {
        const box=document.createElement(tag);
        box.className='ls-step-square';
        box.style.setProperty('--start',start);
        parent.append(box);
        return box;
      }
      function setCell(cell,i,x=Number(i%2===0),value=i) {
        cell.dataset.n=i;
        cell.toggleAttribute('data-even',i%2===0);
        cell.toggleAttribute('data-muted',!marked[i]);
        cell.firstElementChild.textContent=value;
        cell.style.setProperty('--x',x);
        colorLevel(cell,branch(i));
      }
      // The fixed zero shares the square's layer so the hover tint reaches it.
      placeZero(movingSquare-stepMargin+1,track).classList.add('ls-step-zero');
      const square=makeSquare(movingSquare-stepMargin,'button');
      const movingCell=makeCell(square);
      square.type='button';
      function update() {
        setCell(movingCell,currentStep);
        square.style.setProperty('--y',slotOf(currentStep));
        paintStep(movingCell,currentStep);
        output.textContent=currentStep;
        output.title='Шаг '+currentStep+' из '+n;
        output.style.setProperty('--digits',output.textContent.length);
        back.disabled=currentStep<=1;
        forward.disabled=square.disabled=currentStep>=n;
        square.title=output.title+(square.disabled ? '' : ' · Перейти на строку '+(currentStep+1));
        square.setAttribute('aria-label',square.title);
      }
      function move(delta) {
        if(team.busy() || !followStep(currentStep+delta)) return;
        revealStep();
        save();
      }
      back.onclick=()=>move(-1);
      square.onpointerdown=e=>e.stopPropagation();
      forward.onclick=square.onclick=()=>move(1);
      update();
      function addRow(i,line,section) {
        const row=document.createElement('div');
        const cells=[], slot=slotOf(i);
        function place(p,id,number) {
          const source=owner(id);
          let digit;
          if(number) {
            const start=assemblyStart(p,section);
            const box=makeSquare(start,'div',row);
            box.style.setProperty('--y',slot-1);
            digit=makeCell(box);
            setCell(digit,source,p-start);
            digit.title='№ '+source+' · столбец '+(p+1);
          } else {
            if(inAssemblySquare(slot,p,section)) return;
            digit=makeCell(row);
            setCell(digit,source,p,0);
            digit.style.setProperty('--slot',slot);
            digit.setAttribute('data-zero','');
            digit.title='№ '+source+' · пройденная клетка · 0';
          }
          cells.push(digit);
        }
        if(section.aligned) section.aligned.each(slot,place);
        else eachScaleCell(i,line,section,place);
        track.append(row);
        return {row,cells};
      }
      return {movingCell,update,addRow};
    }
    function revealStep() {
      goRange.value=currentStep;
      if(go.value) go.value=currentStep;
      reveal(currentStep,false,movingSquare-sections[0].offset,true,2,true);
      team.jump(board,currentStep);
    }
    function followStep(i) {
      if(!stepPreview || i<1 || i>n || i===currentStep) return false;
      currentStep=i;
      stepPreview.update();
      return true;
    }
    const nextSize=()=>building && n<maximum ? 2*n : 1;
    function showBuild() {
      if(!build) return;
      if(!firstLevel()) building=false;
      const next=nextSize();
      const text=building ? n+' → '+next : 'Построить';
      if(build.textContent===text) return;
      build.textContent=text;
      build.title=next===1 ? 'Построить столбец с 1. Каждое следующее нажатие удваивает число строк.'
        : 'Удвоить число строк до '+next+' и передвинуть квадрат на одну строку вниз.';
      build.setAttribute('aria-label',build.title);
    }
    if(build) {
      build.type='button';
      build.className='ls-build';
      build.dataset.build='';
      alignment.before(build);
      build.onclick=()=>{
        if(team.busy()) return;
        if(dimensionFrame) { cancelAnimationFrame(dimensionFrame); applyDimensions(); }
        const next=nextSize();
        if(next===1) {
          display='excel';
          stage=1;
          vertical=true;
          upward=showStair=false;
          mode='single';
          align='';
          priorScroll=null;
          showDirection();
          showColors(true);
          go.value='';
          focus=1;
        }
        resize(next,true,true);
        save();
        if(next===1) team.startColumn();
        revealStep();
      };
    }
    function arrange(modeName) {
      mode=modeName;
      layout();
      reveal(go.valueAsNumber || focus);
      save();
    }
    fit.onchange=()=>arrange(mode);
    for(const button of modes) button.onclick=()=>arrange(button.dataset.bands);
    stepRange.oninput=()=>{
      stride=stepRange.valueAsNumber;
      mode='step';
      layout();
      reveal(go.valueAsNumber || focus);
    };
    stepRange.onchange=save;
    step.oninput=()=>{
      if(!step.value || !step.validity.valid) return;
      stride=step.valueAsNumber;
      arrange('step');
    };
    step.onchange=()=>{ step.value=stride; };
    step.onkeydown=e=>{ if(e.key==='Enter') step.blur(); };
    const directions=board.querySelectorAll('[data-direction]');
    const up=get('[data-up]');
    up.onclick=()=>{
      if(drag) return;
      upward=!upward;
      vertical=true;
      showDirection();
      arrange(mode);
    };
    function showDirection() {
      up.setAttribute('aria-pressed',String(upward));
      board.toggleAttribute('data-up',upward);
      board.toggleAttribute('data-vertical',vertical);
      for(const button of directions)
        button.setAttribute('aria-pressed',String((button.dataset.direction==='vertical')===vertical));
    }
    for(const button of directions) button.onclick=()=>{
      if(drag || button.getAttribute('aria-pressed')==='true') return;
      vertical=button.dataset.direction==='vertical';
      upward=false;
      showDirection();
      arrange(mode);
    };
    showDirection();
    for (const attr of ['close','apply','zero','peak']) get('[data-'+attr+']').hidden=!editor;
    get('a').hidden=!!editor;
    if(!primary) {
      get('[data-zero]').hidden=true;
      get('[data-apply]').hidden=true;
    }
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
    function settings() {
      return {n,h:height,fit:fit.checked,vertical,upward,display,stage,trail,swing,unitTrace,unitStep,cycle,bitParity,parityMode,accumulate:accumulationOpen,topRow:topView?.selected(),topMode:topView?.mode(),topCamera:topView?.camera(),binary,serial,padZeros,checker,lift,ones,byBits,oddRows,onesStep,flow,crossAxis,
        msb,packed,funnel,added:added.checked,stair:showStair,colors:board.hasAttribute('data-colored'),
        bands:mode,step:stride,align,building,currentStep};
    }
    function save() { team.save(board); }
    const arrow=r=>r===0 ? '0' : (vertical ? (r>0?'←':'→') : (r>0?'↑':'↓'))+Math.abs(r);
    const isMask=()=>display==='mask' || display==='mirror';
    const countOnes=i=>i.toString(2).replaceAll('0','').length;
    function description(i) {
      if(swinging()) {
        const {move,left,right}=swingState(i);
        const count=left+right-1;
        const zeroes=count<=16 ? '0'.repeat(count) : '('+count+' нулей)';
        const word=move%2 ? zeroes+'1' : '1'+zeroes;
        return '№ '+i+' · ход '+move+' из '+swingLimit(i)+' · '+word;
      }
      if(unitPane) {
        return '№ '+i+' · '+traceWord(i)+' · единиц '+unitCount(i)+' из '+i+
          (rotating() ? ' · позиция '+(ringRow(i,unitTick()).head+1) : '');
      }
      if(accumulate) return '№ '+i+' · единиц '+i+' · чётность '+(i&1);
      if(showBitParity()) {
        const count=countOnes(i);
        const bits=i.toString(2)+'₂ · '+count+' → '+(count&1);
        const length=unitCount(i);
        const trace='след · '+length+' → '+(length&1);
        return '№ '+i+' · '+(comparing() ? bits+'  |  '+trace : activeParity()==='trace' ? trace : bits);
      }
      if(isMask()) return i+' · есть номер · 1';
      if(display==='parity') return i+(i%2?' · нечётное · 1':' · чётное · 0');
      return i+' = '+i.toString(2)+'₂';
    }
    let dirtySelection=false;
    function mark(i,value) {
      const delta=Number(value)-marked[i];
      if (!delta) return;
      dirtySelection=true;
      marked[i]=Number(value);
      total+=delta;
      rows.get(rowOf[i]).selected+=delta;
    }
    function fill(value) {
      edited=true;
      selectingLevels=false;
      zero.checked=value;
      for(let i=1;i<=n;i++) mark(i,value);
    }
    function buildLevels() {
      levels.clear();
      if(unitPane || swinging()) return; // No level buttons in this companion header.
      levelBar.replaceChildren(levelBar.firstElementChild);
      // Reserve the full set of controls from level zero so nothing wraps mid-drag.
      if(display==='excel') for(let k=0;k<=maxStage();k++) levels.set(k,{groups:[]});
      for(const [row,group] of rows) {
        const depth=Math.abs(row);
        if(!levels.has(depth)) levels.set(depth,{groups:[]});
        levels.get(depth).groups.push(group);
      }
      for(const [depth,level] of levels) {
        const button=level.button=document.createElement('button');
        button.type='button';
        button.textContent=depth;
        button.disabled=!level.groups.length;
        button.setAttribute('aria-label','Уровень дерева '+depth);
        colorLevel(button,depth);
        button.onclick=e=>selectGroups(level.groups,e.shiftKey,true);
        levelBar.append(button);
      }
    }
    function refresh() {
      stepPreview?.movingCell.toggleAttribute('data-muted',!marked[currentStep]);
      for(const [depth,{groups,button}] of levels) {
        if(!groups.length) {
          button.title='Уровень '+depth+' · нет чисел на этом шаге';
          continue;
        }
        const count=groups.reduce((sum,g)=>sum+g.items.length,0);
        const chosen=groups.reduce((sum,g)=>sum+g.selected,0);
        button.setAttribute('aria-pressed',!chosen?'false':chosen===count?'true':'mixed');
        button.title='Уровень '+depth+' · выбрано '+chosen+' из '+count;
      }
      for(const [i,cell] of columns) {
        cell.setAttribute('aria-pressed',String(!!marked[i]));
        if(cell.stepRow) for(const digit of cell.stepRow.cells)
          digit.toggleAttribute('data-muted',!marked[digit.dataset.n]);
        if(cell.parentElement.tinyStrip) cell.parentElement.tinyStrip.paint();
        else if(movedGrid() || align) for(const bit of cell.parentElement.querySelectorAll('[data-code],.ls-packed-cell'))
          bit.toggleAttribute('data-muted',!marked[bit.dataset.n]);
      }
      for(const group of rows.values()) {
        const {selected,items,buttons}=group;
        for (const button of buttons) {
          button.setAttribute('aria-pressed',!selected ? 'false' : selected===items.length ? 'true' : 'mixed');
          button.title='Во всех полосах выбрано '+selected+' из '+items.length+' чисел';
          button.setAttribute('aria-label','Ряд '+button.firstElementChild.textContent+'. '+button.title);
        }
      }
      allButton.setAttribute('aria-pressed',String(total===n && (!editor || zero.checked)));
      allButton.title=hasSelection()?'Снять выделение':'Выделить всё';
      allButton.setAttribute('aria-label','Выбрано '+total+' из '+n+'. '+allButton.title);
      if(dirtySelection) {
        dirtySelection=false;
        team.selection(board,marked,n);
      }
    }
    function selectGroups(groups,remove,wholeLevel=false) {
      if(drag) return;
      edited=true;
      // The first level isolates a branch pair. Selecting all levels one by
      // one must still let the next click remove just that level.
      if(total===n && !remove && !unsplit() && !(wholeLevel && selectingLevels)) fill(false);
      selectingLevels=wholeLevel;
      const add=!remove && groups.some(group=>group.selected!==group.items.length);
      for(const group of groups) for(const i of group.items) mark(i,add);
      refresh();
    }
    function resize(next,keepPosition=false,buildStep=false) {
      if(drag) return;
      if(primary && (next!==n || buildStep)) {
        // The scale doubles, but the square moves only one row per press.
        currentStep=buildStep ? (next===1 ? 1 : currentStep+1) : Math.min(currentStep,next);
        building=buildStep;
      }
      if(primary && !firstLevel()) building=false;
      const previous=rows ? n : 0, all=previous>0 && total===previous;
      n=next;
      stage=clamp(stage,0,maxStage());
      if(unitPane || parityPane || swinging()) {
        if(stage!==maxStage() || unitStep<=stage) unitStep=0;
        else if(!cycle) unitStep=Math.min(unitStep,n);
      }
      count.value=n;
      if(countRange.valueAsNumber!==Math.min(n,256)) countRange.value=n;
      go.max=n;
      goRange.max=Math.min(n,256);
      if (go.valueAsNumber>n) go.value='';
      focus=go.valueAsNumber || Math.min(focus,n);
      goRange.value=focus;
      rows=new Map();
      total=0;
      for(let i=1;i<=n;i++) {
        // Fold deeper branches into the current outer pair, never hide a number.
        const depth=branch(i);
        // At the first split +1 is left, −1 is right. Start with a single
        // seed, then mirror the previous cell about the same grid line.
        const r=rowOf[i]=building ? (i===1 ? 1 : -rowOf[i-1])
          : swinging() ? swingState(i).row : unitPane ? unitRow(i)
          : display==='excel' ? clamp(depth,-stage,stage) : depth;
        if (!rows.has(r)) rows.set(r,{items:[],selected:0,buttons:[]});
        const group=rows.get(r);
        group.items.push(i);
        if(i>initialized) marked[i]=Number(edited ? all : !editor || editor.visible(i));
        group.selected+=marked[i];
        total+=marked[i];
      }
      initialized=Math.max(initialized,n);
      buildLevels();
      previousLayout='';
      layout();
      if(upward && !compact && !keepPosition && sections.length) reveal(focus);
    }
    const bandOf=i=>Math.floor((i-1)/perBand);
    const slotOf=i=>(i-1)%perBand;
    const numeric=()=>display==='numbers' || display==='excel';
    const projectBits=()=>bitPane && binary;
    // Reserve the largest possible translation even at level zero. Moving
    // either slider must not move the axis, resize the grid or clip a digit.
    const axisPitch=()=>checker ? 2 : 1;
    // Reserve space for the staggered lift even when it is off. Only bit
    // positions depend on the shift mode, never the rail or the grid bounds.
    const projectionRadius=()=>Math.max(2*bitCount(),
      (bitCount()+(display==='excel' ? maxStage() : 0))*axisPitch());
    const projectionOrigin=()=>1+projectionRadius();
    const manual=bitPane ? mountBitEditor(board,plane,caption,tools,i=>{
      const cells=[];
      eachProjectedBit(i,(row,id,digit)=>cells.push({i,p:bitPosition(i,row),id,digit}));
      return cells;
    },()=>({n,perBand,sections,side,vertical,upward,width:2*projectionRadius()}),()=>{
      // Invalidate the virtual rows, their sums and every current search route together.
        const unalign=manual.editing() && align;
        if(unalign) align='';
      previousLayout='';
      layout();
        if(unalign) save();
    },resume?.manual,!align && query?.get('manual')==='1') : null;
    function eachPlacedBit(i,visit) {
      if(manual?.active()) {
        for(const {p,id,digit} of manual.row(i)) visit(p,id,digit);
      } else eachProjectedBit(i,(row,id,digit)=>visit(bitPosition(i,row),id,digit));
    }
    // Compute one pair of bounds from all N rows, not just the rendered
    // viewport. Padding never feeds back into the bounds or the editor.
    let padLeft=0,padRight=-1;
    function measurePadding() {
      padLeft=Infinity;
      padRight=-Infinity;
      const include=p=>{
        if(p<padLeft) padLeft=p;
        if(p>padRight) padRight=p;
      };
      for(let i=1;i<=n;i++) eachPlacedBit(i,include);
    }
    function eachRawBit(i,visit) {
      if(!padZeros) return eachPlacedBit(i,visit);
      // Each layout supplies its occupied cells in ascending physical order.
      let next=padLeft;
      const padUntil=end=>{
        for(;next<end;next++) visit(next,paddingBase+i*256+next,'0');
      };
      eachPlacedBit(i,(p,id,digit)=>{
        padUntil(p);
        visit(p,id,digit);
        next=p+1;
      });
      padUntil(padRight+1);
    }
    function eachGridBit(i,visit) {
      const grid=sections[bandOf(i)]?.aligned;
      if(!grid) return eachRawBit(i,visit);
      grid.each(slotOf(i),(p,id,value)=>visit(p,id,String(value)));
    }
    const physicalGrid=()=>padZeros || manual?.active() || (bitPane && !!align);
    const movedGrid=()=>funnel || lift || physicalGrid();
    function gridLanes(base) {
      const lanes=new Map();
      for(let i=base;i<=Math.min(n,base+perBand-1);i++) eachGridBit(i,(p,id,digit)=>{
        if(!lanes.has(p)) lanes.set(p,{ids:[],text:''});
        const lane=lanes.get(p);
        lane.ids.push(id);
        lane.text+=digit;
      });
      return [...lanes].sort(([a],[b])=>a-b);
    }
    // Only spread physical cells. Search, serials and sums keep logical bit addresses.
    const bitPitch=()=>checker || lift ? 2 : 1;
    function bitPosition(i,row) {
      const slot=slotOf(i);
      const visible=upward ? Math.min(perBand,n-bandOf(i)*perBand)-1-slot : slot;
      return projectionOrigin()+row*bitPitch()+(lift ? (i-1)%2 : checker ? visible%2 : 0);
    }
    function stackShift(i) {
      if(display!=='excel') return 0;
      const r=rowOf[i];
      // Row zero occupies the future +1 slot. Translate the complete word
      // by exactly the distance travelled by its corresponding number.
      return r>0 ? 1-r : -r;
    }
    // Work in the band's own coordinates. Slot runs along the sequence of
    // numbers, p across it. Arrows always refer to the screen, even with №1 below.
    const alongNumbers=()=>!centeredOnes() && (vertical ? align==='up' : align!=='up');
    const fromEnd=()=>align==='right' || (vertical && upward && align==='up');
    function eachScaleCell(i,line,section,visit) {
      const start=section.depth-1;
      for(let p=Math.min(start,line);p<=Math.max(start,line);p++)
        visit(p,scaleId(i,p),p===line);
    }
    function alignedBand(section,base) {
      const count=Math.min(perBand,n-base+1);
      const along=alongNumbers(), reverse=fromEnd();
      const tail=primary && isMask() && hasTail(base+count-1);
      const length=count+Number(tail);
      const left=bitPane ? 1 : onePane ? section.onesData : -section.wing+Number(readEdges());
      const right=bitPane ? 2*projectionRadius()+1 : onePane ? left+section.extent
        : section.order.length+section.wing-Number(readEdges());
      const width=right-left;
      if(!bitPane && !primary) return alignedRuns(section,base,count,left,right,along,reverse);

      // The scale and projection have a bounded width. Keep the original
      // address and two flags in each occupied square. Zero means empty only.
      const cells=new Uint32Array(length*width);
      const cursor=new Uint32Array(width);
      for(let k=0;k<length;k++) {
        const slot=along && reverse ? length-1-k : k;
        const i=base+Math.min(slot,count-1);
        let used=0;
        const add=(p,id,value,reflected=false)=>{
          const x=p-left;
          const dest=along ? (reverse ? length-1-cursor[x]++ : cursor[x]++) : slot;
          cells[dest*width+(along?x:used++)]=id*4+2*Number(reflected)+Number(value);
        };
        if(bitPane) eachRawBit(i,add);
        else {
          const line=contour(i,section).line;
          if(isMask()) {
            const extra=Number(slot===count);
            for(const [p,reflected] of [...maskRows(slot,bandOf(base))].sort(([a],[b])=>a-b))
              add(p,scaleId(i,p,extra),!extra && p===line,reflected);
          } else if(scaleTrail()) {
            eachScaleCell(i,line,section,add);
          } else add(line,scaleId(i,line),i&1);
        }
        if(!along && reverse && used<width) {
          const start=slot*width;
          cells.copyWithin(start+width-used,start,start+used);
          cells.fill(0,start,start+width-used);
        }
      }
      return {left,right,length,each(slot,visit){
        for(let x=0;x<width;x++) {
          const word=cells[slot*width+x];
          if(word) visit(left+x,word>>>2,word&1,!!(word&2));
        }
      },locate(id){
        for(let j=0;j<cells.length;j++) if((cells[j]>>>2)===id)
          return {i:base+Math.min(count-1,Math.floor(j/width)),p:left+j%width};
      }};
    }

    // The long traces and 1111 can contain billions of cells. Describe
    // each row by its occupied interval, without expanding the triangle.
    function alignedRuns(section,base,length,left,right,along,reverse) {
      const limit=onesSlider.valueAsNumber;
      const runs=Array.from({length},(_,k)=>{
        const i=base+k;
        if(onePane) {
          const len=Math.min(onesLength(i),limit);
          if(rotating()) {
            const {blank,head}=ringRow(i,traceTick);
            const lo=i===2 || !traceTick ? head : blank;
            const hi=Math.min(len,i===2 || !traceTick ? head+1 : Math.max(i-1,head+1));
            return {lo:left+lo,size:Math.max(0,hi-lo),head:left+head};
          }
          return {lo:left,size:len,vacant:originVacant(i),pairs:true};
        }
        const {top,bottom,line}=contour(i,section);
        if(unitPane && rotating()) {
          const {blank,head}=ringRow(i,unitTick());
          const lo=i===2 ? head : blank;
          return {lo:top+lo,size:i===2 ? 1 : Math.max(i-1,head+1)-lo,head:line};
        }
        if(accumulate) {
          const size=i===1 && display==='excel' ? 1 : i+1;
          return {lo:i&1 ? line+1-size : line,size,head:line};
        }
        if(swinging() || unitPane) return {lo:top,size:bottom-top,head:line};
        const origin=showTrail() ? section.depth-1 : line;
        return {lo:Math.min(line,origin),size:Math.abs(line-origin)+1,head:line};
      });
      // Row totals include off-screen digits. For vertical packing, count
      // complete runs by length, separately for the two blue-gap patterns.
      const totals=[];
      if(onePane) {
        for(const {lo,size,head,vacant} of runs) {
          const seen=head>=lo && head<lo+size;
          const count=rotating() ? Number(seen) : size-Number(vacant);
          const sum=rotating() ? count*(2*(head-left)+1) : size*size-Number(vacant);
          totals.push(along ? [0,0] : [count,sum]);
        }
        if(along && !rotating()) {
          const ranks=[0,0];
          for(let j=0;j<length;j++) if(!runs[j].vacant) totals[j]=[1,1];
          for(let j=length-1;j>=0;j--) {
            const {size,vacant}=runs[j];
            const rank=ranks[Number(vacant)]++;
            const pair=totals[reverse ? length-1-rank : rank];
            pair[0]+=size-1;
            pair[1]+=size*size-1;
          }
        } else if(along) {
          // The rank of each moving 1 is the number of earlier occupied
          // intervals covering it. A difference tree counts these in O(log N).
          const diff=new Int32Array(right-left+2);
          const add=(p,delta)=>{ for(let x=p-left+1;x<diff.length;x+=x&-x) diff[x]+=delta; };
          for(let j=0;j<length;j++) {
            const {lo,size,head}=runs[reverse?length-1-j:j];
            if(!size) continue;
            if(head>=lo && head<lo+size) {
              let rank=0;
              for(let x=head-left+1;x>0;x-=x&-x) rank+=diff[x];
              const pair=totals[reverse ? length-1-rank : rank];
              pair[0]++;
              pair[1]+=2*(head-left)+1;
            }
            add(lo,1);
            add(lo+size,-1);
          }
        }
      }
      // Cache only visible ranks in a tall band. Scanning in the packing
      // direction makes those ranks independent of the rest of the column.
      const lanes=new Map();
      function lane(p) {
        const lo=length<=1024 ? 0 : Math.max(0,first-base-2);
        const hi=length<=1024 ? length : Math.min(length,last-base+3);
        const cached=lanes.get(p);
        if(cached && cached.start<=lo && cached.end>=hi) return cached;
        const start=Math.max(0,lo-64), end=Math.min(length,hi+64);
        const slots=new Uint32Array(end-start);
        let j=reverse ? length-1 : 0;
        for(let s=0;s<length;s++) {
          const k=reverse ? length-1-s : s;
          const {lo,size:count,pairs,vacant}=runs[k];
          const delta=p-lo;
          if(delta<0) continue;
          const index=pairs && delta ? (delta+Number(vacant))/2 : delta;
          if(!Number.isInteger(index) || index>=count) continue;
          if(j>=start && j<end) slots[j-start]=k+1;
          j+=reverse?-1:1;
          if(reverse ? j<start : j>=end) break;
        }
        if(lanes.size>=Math.max(256,Math.ceil((vertical?view.clientWidth:view.clientHeight)/side)+16))
          lanes.delete(lanes.keys().next().value);
        const item={slots,start,end};
        lanes.set(p,item);
        return item;
      }
      function emit(k,p,src,visit) {
        const i=base+k, run=runs[k];
        let value;
        if(run.pairs) value=Number(!run.vacant || src!==left);
        else if(onePane || (unitPane && rotating())) value=Number(src===run.head);
        else if(unitPane) value=Number(!originVacant(i) || src!==section.depth-1);
        else if(showTrail()) value=src===run.head ? trailHead(i) : 0;
        else if(accumulate) value=src===run.head ? i&1 : 1;
        else value=(activeParity()==='trace' ? unitCount(i) : countOnes(i))&1;
        visit(p,i,value,false,src);
      }
      // Position by the distance between the first and last cell centres.
      // The half-bit mode retains exact half-integers, including for even N.
      const pitch=cellPitch();
      const origin=size=>centeredOnes() ? left+(right-left-1-(size-1)*pitch)/2
        : reverse ? right-size : left;
      return {left,right,length,totals,each(slot,visit,start=left,end=right){
        if(along) {
          for(let p=Math.max(start,left);p<Math.min(end,right);p++) {
            const lookup=lane(p);
            const index=lookup.slots[slot-lookup.start];
            if(index) emit(index-1,p,p,visit);
          }
        } else {
          const {lo,size,pairs,vacant}=runs[slot];
          const first=origin(size);
          // Only the source index is integral. Never round the displayed position.
          for(let j=Math.max(0,Math.ceil((start-first)/pitch));j<size && first+j*pitch<end;j++) {
            const src=lo+(pairs ? 2*j-Number(vacant && j>0) : j);
            emit(slot,first+j*pitch,src,visit);
          }
        }
      }};
    }
    const showIndex=()=>vertical && !team.rowSync && (primary || bitPane);
    const indexWidth=()=>Math.ceil((bitPane ? bitCount() : String(n).length)/2)+1;
    function arrangeRows(length,trim) {
      const ordered=[...rows.keys()].sort((a,b)=>b-a);
      const groups=[];
      let offset=0;
      for (let b=0;b*length<n;b++) {
        if(bitPane && showIndex()) offset+=indexWidth();
        // When height is scarce, omit only rows with no numbers in this band.
        // Keep the original row identifiers and totals for selection.
        const present=new Set();
        let order;
        if(display==='excel') {
          // Reserve the final rows now, keeping the scale, bands and columns fixed.
          // Every band needs room for the full shared slider on either side.
          const low=Math.max((unitPane || showSteps()) && n>=3 ? 3 : 2,maxStage());
          const high=Math.max(low,n>=3 ? 3 : 2);
          order=Array.from({length:high+low},(_,j)=>j<high ? high-j : high-j-1);
          // Keep the initial sequence in the slots that will hold odd numbers.
          if(unsplit()) order[high-1]=0;
        } else {
          if(trim) for(let i=b*length+1;i<=Math.min(n,(b+1)*length);i++) present.add(rowOf[i]);
          order=trim ? ordered.filter(r=>present.has(r)) : ordered;
        }
        if(display==='mirror') {
          // Pair levels around the axis, even in a short final band.
          order=[...new Set([...order,...order.map(r=>-r)])].sort((a,b)=>b-a);
        }
        if(!main) order=[];
        if(showSteps()) offset=stepMargin+order.length+assemblyGap;
        const bitEnd=order.length+(projectBits() ? 1+2*projectionRadius() : 0)
          +(primary && showIndex()?indexWidth():0);
        const onesStart=bitEnd+(projectBits() ? (serial?3:1) : 0);
        const units=ones ? onesLength(Math.min(n,(b+1)*length)) : 0;
        // Runs alternate digits and blue spaces. A moving 1 uses the next
        // existing slot (even a zero), with room for one extra at the end.
        const extent=ones ? (align && !alongNumbers() ? 1+(Math.min(units,onesSlider.valueAsNumber)-1)*cellPitch()
          : rotating() ? units+1 : units*2) : 0;
        // Row numbers already occupy the gap before the ones table.
        const onesData=onesStart+(team.rowSync ? 1 : 2);
        // Leave room on both sides for the full run at every Excel stage.
        const extra=swinging() ? Math.max(0,swingState(Math.min(n,(b+1)*length)).right-Math.floor(order.length/2))
          : unitPane ? Math.max(0,unitLength(Math.min(n,(b+1)*length))-Math.floor(order.length/2))
          : accumulate ? Math.min(n,(b+1)*length) : 0;
        const wing=comparing() ? Math.max(0,comparisonHalf-order.length/2) : extra+Number(readEdges());
        groups.push({offset:offset+wing,wing,order,depth:order.filter(r=>r>=0).length,bitEnd,onesStart,onesData,extent,units});
        // Reserve the full width even when the trace is only one cell long.
        // The parity column belongs to the far edge of each bit-trail band.
        offset+=2*wing+Number(showTrail())+(ones ? onesData+extent+(oddRows?2:0) : onesStart)+(showIndex()?0:1);
      }
      const lines=showIndex()?offset:offset-1;
      return {groups,lines:lines+(showSteps() ? stepMargin : 0)};
    }
    // Offsets are measured from the common edge between slots -1 and 0.
    const towardTop=odd=>!lift && (flow==='up' || flow===(odd?'parity':'reverse'));
    // k is the distance from the starting bit, regardless of its weight.
    function bitSlot(k,odd) {
      const distance=crossAxis ? k-1 : k;
      return towardTop(odd) ? -1-distance : distance;
    }
    function buildProjection(at) {
      const bits=bitCount();
      const caption=document.createElement('span');
      caption.className='ls-weight ls-weight-title';
      caption.style.setProperty('--at',at);
      caption.textContent=msb?'№':'Вес';
      caption.title=msb?'Позиция от старшего бита каждого числа':'Вес бита';
      rowLabels.append(caption);
      const grid=document.createElement('div');
      grid.className='ls-bit-grid';
      grid.style.setProperty('--at',at);
      grid.style.setProperty('--bits',projectionRadius());
      grid.setAttribute('aria-hidden','true');
      plane.append(grid);
      if(align && !alongNumbers()) {
        caption.textContent='№';
        caption.title='Место в выровненной строке';
        for(let j=0;j<2*projectionRadius();j++) {
          const label=document.createElement('span');
          label.className='ls-weight';
          label.style.setProperty('--at',at+1+j);
          label.textContent=j+1;
          rowLabels.append(label);
        }
        return;
      }
      if(display!=='excel' && (packed || lift)) {
        caption.textContent='№';
        caption.title='Позиция от начала записи';
        for(let k=1;k<=bits;k++) {
          const label=document.createElement('span');
          label.className='ls-weight';
          label.style.setProperty('--at',at+projectionOrigin()+(k-1)*bitPitch());
          label.textContent=k;
          rowLabels.append(label);
        }
        return;
      }
      if(display==='excel') {
        // Label both sides before the first split. Do not change scales at level 1.
        caption.textContent='Ряд';
        caption.title='Ряд исходного числа';
        const limit=maxStage();
        for(let r=limit;r>=-limit;r--) {
          if(!r) continue;
          const marker=document.createElement('span');
          marker.className='ls-weight';
          marker.style.setProperty('--at',at+projectionOrigin()+(r>0 ? -r : -r-1)*axisPitch());
          marker.textContent=arrow(r);
          marker.style.setProperty('--digits',String(Math.abs(r)).length);
          marker.toggleAttribute('data-inactive',!rows.has(r));
          marker.title='Ряд '+arrow(r);
          colorLevel(marker,r);
          rowLabels.append(marker);
        }
        return;
      }
      const split=flow==='parity' || flow==='reverse';
      const sides=split ? [true,false] : [false];
      for(let k=0;k<bits;k++) for(const odd of sides) {
        const up=towardTop(odd);
        const label=document.createElement('span');
        label.className='ls-weight';
        label.style.setProperty('--at',at+projectionOrigin()+bitSlot(k,odd)*bitPitch());
        // Unpadded numbers have different highest weights in the same row.
        const value=msb ? k+1 : 2**k;
        label.style.setProperty('--digits',String(value).length);
        if(split) label.dataset.parity=odd?'odd':'even';
        if(split && crossAxis && bits>1 && k<2) label.classList.add('ls-paired-weight');
        label.textContent=(vertical ? (up?'←':'→') : (up?'↑':'↓'))+value;
        label.title=(split ? (odd?'Нечётные':'Чётные') : 'Все числа')+
          (msb ? ' · позиция от старшего бита '+value : ' · бит '+k+' · вес '+value);
        rowLabels.append(label);
      }
    }
    // From destination row i and position k recover the original number i+k.
    // k starts at zero. No bit can move above row 1 since k < bitCount(i+k) <= i+k.
    function eachLiftedBit(i,visit) {
      for(let k=0;k<bitCount() && i+k<=n;k++) {
        const source=i+k, width=bitCount(source);
        if(k>=width) break;
        const digit=String((source >>> (msb ? width-1-k : k)) & 1);
        visit(k,source*32+k,digit);
      }
    }
    // Keep original bit IDs for selection and search after rearranging cells.
    function collectLanes(base,physical=false) {
      const lanes=new Map();
      for(let i=base;i<=Math.min(n,base+perBand-1);i++) {
        function add(row,id,digit) {
          const key=lift || physical ? bitPosition(i,row) : row;
          if(!lanes.has(key)) lanes.set(key,{first:i,ids:[],text:''});
          const lane=lanes.get(key);
          lane.ids.push(id);
          lane.text+=digit;
        }
        if(lift) eachLiftedBit(i,add);
        else if(physical && funnel) eachMovedBit(i,add);
        else {
          const {digits,start,reversed}=stackInfo(i);
          for(let j=0;j<digits.length;j++)
            add(start+j,i*32+j,digits[reversed?digits.length-1-j:j]);
        }
      }
      return [...lanes].sort(([a],[b])=>a-b);
    }
    function eachMovedBit(i,visit) {
      if(lift) return eachLiftedBit(i,visit);
      for(const [row,lane] of sections[bandOf(i)].lanes) {
        const pos=i-lane.first;
        if(pos>=0 && pos<lane.ids.length) visit(row,lane.ids[pos],lane.text[pos]);
      }
    }
    // Number the original bits before splitting into bands or closing gaps.
    // Each word's display position may run opposite to the reading direction.
    function numberBits() {
      if(!serial || !projectBits()) return null;
      const width=bitCount(), labels=new Uint32Array((n+1)*width);
      let odd=1,even=2;
      for(let i=1;i<=n;i++) {
        const digits=i.toString(2),up=towardTop(!!(i&1));
        for(let k=0;k<digits.length;k++) {
          const bit=digits[msb?k:digits.length-1-k];
          const pos=up?digits.length-1-k:k;
          labels[i*width+pos]=bit==='1'?odd:even;
          if(bit==='1') odd+=2;
          else even+=2;
        }
      }
      return labels;
    }
    function labelWithBit(cell,digit,label) {
      cell.classList.add('ls-numbered-bit');
      const bit=document.createElement('strong');
      bit.textContent=digit;
      const number=document.createElement('b');
      writeNumber(number,label);
      cell.append(bit,number);
    }
    function labelBit(square,i,pos,digit) {
      square.classList.toggle('ls-one',digit==='1');
      if(!serials) { square.textContent=digit; return; }
      const label=serials[i*bitCount()+pos];
      square.dataset.n=i;
      square.title=description(i)+' · бит '+digit+' · № '+label;
      labelWithBit(square,digit,label);
    }
    function drawMovedBits(col,i) {
      const stack=document.createElement('div');
      stack.className='ls-bit-stack ls-funnel';
      stack.setAttribute('aria-hidden','true');
      stack.style.setProperty('--start',0);
      eachGridBit(i,(p,id,digit)=>{
        const square=document.createElement('span');
        const source=owner(id);
        square.dataset.n=source;
        square.dataset.code=id;
        square.dataset.parity=source&1?'odd':'even';
        square.title=description(source);
        square.style.setProperty('--row',p);
        if(id>=paddingBase) {
          square.className='ls-padding-zero';
          square.title='Заполнение · 0';
          square.textContent='0';
        } else {
          square.toggleAttribute('data-picked',manual.picked(id));
          labelBit(square,source,id&31,digit);
        }
        stack.append(square);
      });
      col.append(stack);
    }
    function drawBits(col,i) {
      if(movedGrid()) return drawMovedBits(col,i);
      const odd=i%2===1;
      const stack=document.createElement('div');
      stack.className='ls-bit-stack';
      stack.dataset.parity=odd?'odd':'even';
      stack.dataset.n=i;
      stack.title=description(i);
      stack.setAttribute('aria-hidden','true');
      const {digits,start,reversed}=stackInfo(i);
      stack.style.setProperty('--start',bitPosition(i,start));
      const ordered=reversed ? [...digits].reverse() : digits;
      for(let j=0;j<ordered.length;j++) {
        const square=document.createElement('span');
        if(checker) square.dataset.n=i;
        labelBit(square,i,j,ordered[j]);
        stack.append(square);
      }
      col.append(stack);
    }
    // Both calculations keep the same column widths as the step changes.
    const comparisonFields=[
      ['row',2,'№','Номер строки'],
      ['word',5,'Число₂','Двоичная запись числа'],
      ['bitCount',1,'Σ1','Единиц в записи числа'],
      ['bitResult',1,'Ч','По битам числа. Нечётное количество единиц даёт 1, чётное даёт 0'],
      ['run',4,'След','След единиц на текущем шаге'],
      ['runCount',2,'Σ1','Единиц в следе'],
      ['runResult',1,'Ч','По следу. Нечётное количество единиц даёт 1, чётное даёт 0']
    ];
    const comparisonHalf=comparisonFields.reduce((size,field)=>size+field[1],0)/2;
    function totalsFor({bitEnd,onesData,extent,depth}) {
      if(comparing()) {
        let at=depth-comparisonHalf;
        return comparisonFields.map(([key,width,label,title])=>{
          const field={at,key,width,label,title};
          at+=width;
          return field;
        });
      }
      const fields=[];
      function add(at,source,numbered) {
        fields.push({at,key:source,label:'Σ1',title:'Количество единиц',width:1});
        if(numbered) fields.push({at:at+1,key:source+'Sum',label:'Σ',title:'Сумма подписей',width:2});
      }
      if(projectBits()) add(bitEnd,'bits',serial);
      if(ones) {
        fields.push({at:onesData-1,key:'ones',label:'Σ1',title:'Количество единиц',width:1});
        if(oddRows) fields.push({at:onesData+extent,key:'onesSum',label:'Σ',title:'Сумма подписей',width:2});
      }
      return fields;
    }
    function writeNumber(el,value) {
      const text=String(value);
      el.title=text;
      if(el.dataset.sum && el.parentElement) el.parentElement.title=text;
      el.textContent=text.length>8?text.slice(0,3)+'…'+text.slice(-2):text;
      el.style.setProperty('--chars',el.textContent.length);
    }
    function drawRingGap(col,index) {
      const slot=document.createElement('div');
      slot.className='ls-ring-gap';
      slot.setAttribute('aria-hidden','true');
      slot.style.setProperty('--anchor',index);
      col.append(slot);
    }
    function drawGap(col,anchor,occupied,initial=false) {
      const gap=document.createElement('div');
      gap.className=initial ? 'ls-initial-gap' : 'ls-first-gap';
      gap.setAttribute('aria-hidden','true');
      gap.style.setProperty('--anchor',anchor);
      if(occupied) {
        gap.toggleAttribute('data-before-full',occupied.has(anchor-1));
        gap.toggleAttribute('data-after-full',occupied.has(anchor+1));
      }
      col.append(gap);
    }
    function drawSums(col,i,section) {
      let comparison,caption;
      if(comparing()) {
        caption=description(i);
        const bitCount=countOnes(i), runCount=unitCount(i);
        comparison={row:i,word:i.toString(2),bitCount,bitResult:bitCount&1,
          run:traceWord(i),runCount,runResult:runCount&1};
      }
      let bits=0,bitsSum=0;
      if(projectBits()) {
        const countBit=(id,digit)=>{
          bits+=Number(digit);
          if(serials && id<paddingBase) bitsSum+=serials[(id>>5)*bitCount()+(id&31)];
        };
        if(movedGrid()) eachGridBit(i,(_,id,digit)=>countBit(id,digit));
        else {
          const digits=i.toString(2);
          for(let j=0;j<digits.length;j++) countBit(i*32+j,digits[j]);
        }
      }
      for(const {at,key,width} of totalsFor(section)) {
        const box=document.createElement('div');
        box.className='ls-row-sum';
        if(i===1 && key==='run') drawGap(col,at+(width-1)/2);
        box.dataset.n=i;
        box.style.setProperty('--at',at);
        box.style.setProperty('--cells',width);
        const value=document.createElement('span');
        value.dataset.sum=key;
        value.dataset.n=i;
        box.append(value);
        if(comparison) {
          const text=String(comparison[key]);
          box.dataset.parityField=key;
          box.title=caption;
          value.textContent=text;
          value.style.setProperty('--chars',text.length);
        }
        if(key==='bits') writeNumber(value,bits);
        if(key==='bitsSum') writeNumber(value,bitsSum);
        col.append(box);
      }
    }
    function drawBlueSpace(col,i,section,ring,length) {
      if(ring.head>=length) return;
      const next=ring.head+1;
      const zero=next<length && ring.at(next)===0;
      if(zero && oddRows) return; // tint the numbered cell itself
      const slot=document.createElement('div');
      slot.className='ls-blue-space';
      slot.style.setProperty('--at',section.onesData+next);
      slot.dataset.n=i;
      slot.title=zero ? 'Пустота на нуле' : 'Пустота после единицы';
      if(zero) {
        const digit=document.createElement('span');
        digit.textContent='0';
        slot.append(digit);
      }
      col.append(slot);
    }
    function paintOnes(col,i,section) {
      const length=Math.min(onesLength(i),onesSlider.valueAsNumber);
      const ring=rotating() ? ringRow(i,traceTick) : null;
      const vacant=originVacant(i);
      const key=length+'/'+(ring ? ring.head+'/'+ring.blank+'/'+ring.gap : Number(vacant));
      if(col.dataset.shown!==key) {
        col.dataset.shown=key;
        const run=col.querySelector('.ls-ones-run');
        run.toggleAttribute('data-vacant',vacant);
        col.querySelector('.ls-blue-space')?.remove();
        col.querySelector('.ls-ring-gap')?.remove();
        if(ring) {
          if(ring.gap>=0 && ring.gap<length && ring.gap!==ring.head+1)
            drawRingGap(col,section.onesData+ring.gap);
          drawBlueSpace(col,i,section,ring,length);
          run.style.setProperty('--ring-blank',ring.blank);
          run.style.setProperty('--ring-limit',i===2 ? 0 : i-1);
          run.style.setProperty('--ring-head',ring.head);
        }
        const count=ring ? Number(ring.head<length) : length-Number(vacant);
        run.title='№ '+i+' · единиц '+count+(ring ? ' · позиция '+(ring.head+1) : '');
        writeNumber(col.querySelector('[data-sum="ones"]'),count);
        if(oddRows) writeNumber(col.querySelector('[data-sum="onesSum"]'),
          ring ? count*(2*ring.head+1) : length*length-Number(vacant));
      }
      if(!oddRows) return;
      // Only materialise visible labels, even when the table contains 65536 rows.
      const run=col.querySelector('.ls-odd-rows');
      const scroll=vertical?view.scrollLeft:view.scrollTop;
      const room=vertical?view.clientWidth:view.clientHeight;
      const base=section.offset+section.onesData;
      const pitch=ring ? 1 : 2;
      const lo=Math.max(1,Math.floor((scroll/side-base)/pitch));
      const hi=side<5?0:Math.min(length,Math.ceil(((scroll+room)/side-base+1)/pitch)+1);
      const range=lo+'/'+hi+'/'+key;
      if(run.dataset.range===range) return;
      run.dataset.range=range;
      run.replaceChildren();
      for(let k=lo;k<=hi;k++) {
        const cell=document.createElement('span');
        cell.dataset.n=i;
        const slot=pitch*(k-1)-Number(vacant && k>1);
        cell.style.setProperty('--k',slot);
        const bit=ring ? ring.at(k-1) : vacant && k===1 ? 0 : 1;
        if(bit==='') continue;
        if(ring && slot===ring.head+1) cell.classList.add('ls-blue-zero');
        cell.title='Бит '+bit+' · № '+(2*k-1);
        labelWithBit(cell,bit,bit*(2*k-1));
        run.append(cell);
      }
    }
    function buildOnes({offset,onesStart,onesData,extent,units}) {
      const at=offset+onesStart;
      const grid=document.createElement('div');
      grid.className='ls-ones-grid';
      grid.style.setProperty('--at',at);
      grid.style.setProperty('--extent',extent+onesData-onesStart-1);
      plane.append(grid);
      // Keep the header bounded for the long, scrollable scale.
      if(align && !alongNumbers()) units=extent;
      const stride=Math.max(1,Math.ceil(units/256));
      for(let k=0;k<=units;k+=stride) {
        if(!k && team.rowSync) continue;
        const label=document.createElement('span');
        label.className='ls-weight ls-ones-label';
        label.style.setProperty('--at',k ? offset+onesData+(k-1)*(rotating() || (align && !alongNumbers())?1:2) : at);
        label.style.setProperty('--digits',String(k).length);
        label.textContent=k || '№';
        rowLabels.append(label);
      }
    }
    function drawOnes(col,i,section) {
      const length=onesLength(i);
      const parts=[];
      if(!team.rowSync) {
        const number=document.createElement('span');
        number.className='ls-ones-number';
        number.style.setProperty('--start',section.onesStart);
        number.textContent=i;
        parts.push(number);
      }
      if(align) { col.append(...parts); return; }
      const run=document.createElement('div');
      run.className='ls-ones-run';
      if(oddRows) run.classList.add('ls-odd-rows');
      run.style.setProperty('--start',section.onesData);
      run.style.setProperty('--count',length);
      run.dataset.parity=i%2?'odd':'even';
      // A repeating cell keeps even the largest table linear in the number of rows.
      for(const part of [...parts,run]) {
        part.dataset.n=i;
        part.title='№ '+i+' · единиц в полной строке '+length;
        col.append(part);
      }
    }
    // Stick to the visible edges of this band, even for a long run of ones.
    function buildEdgeStrips(section) {
      const {offset,wing,order}=section;
      const container=document.createElement('div');
      container.className='ls-edge-pair';
      const start=offset-wing, width=order.length+2*wing;
      container.style.setProperty('--at',start);
      container.style.setProperty('--span',width+Number(showTrail()));
      section.edges=[0,1].map(end=>{
        const caption=vertical ? (end?'Справа':'Слева') : (end?'Снизу':'Сверху');
        const head=document.createElement('span');
        head.className='ls-weight ls-weight-title ls-edge-title';
        head.style.setProperty('--at',end ? start+width-1 : start);
        head.textContent=vertical ? (end?'П':'Л') : (end?'Н':'В');
        head.title=caption+' · крайняя клетка строки, пустота остаётся пустой';
        rowLabels.append(head);
        const strip=document.createElement('div');
        strip.setAttribute('aria-label',caption);
        container.append(strip);
        return strip;
      });
      if(showTrail()) {
        const heading=document.createElement('span');
        heading.className='ls-weight ls-weight-title ls-edge-title ls-trail-parity';
        heading.style.setProperty('--at',start+width);
        heading.textContent='Ч';
        heading.title='Чётность единиц в текущем следе строки. 1 — нечётное количество, 0 — чётное. Пустые клетки не считаются.';
        rowLabels.append(heading);
        section.edges[1].classList.add('ls-with-parity');
      }
      plane.append(container);
    }
    const edgeCells=new Map();
    function drawEdges(section,i,line,top,bottom) {
      // After any crossing the moving bit is at the outer edge of its side.
      // Before the first move both views see the same single cell.
      const start=section.depth-1;
      const cells=section.edges.map((strip,end)=>{
        const bit=unitPane && rotating() ? ringRow(i,unitTick()).at(end ? i-1 : 0)
          : unitPane ? Number(end || !originVacant(i))
          : swinging() ? Number(line===(end ? bottom-1 : top))
          : (end ? line<start : line>start) ? 0 : trailHead(i);
        const digit=document.createElement('span');
        digit.style.setProperty('--index',slotOf(i));
        digit.dataset.bit=bit;
        if(i===1) digit.dataset.gapEdge=end ? 'after' : 'before';
        digit.textContent=bit;
        strip.append(digit);
        return digit;
      });
      if(showTrail()) {
        // drawTrail writes only zeros behind the head. The head is the only
        // possible 1, including at step zero when it can itself be 0.
        const ones=trailHead(i);
        const parity=document.createElement('span');
        parity.className='ls-trail-parity';
        parity.style.setProperty('--index',slotOf(i));
        parity.textContent=parity.dataset.bit=String(ones & 1);
        parity.title='№ '+i+' · единиц в следе '+ones+' · '+(ones & 1 ? 'нечётно' : 'чётно');
        section.edges[1].append(parity);
        cells.push(parity);
      }
      edgeCells.set(i,cells);
    }
    function buildBands() {
      if(team.range?.board===board) team.range.clear();
      rowLabels.replaceChildren();
      zeroRow.replaceChildren();
      syncRails();
      plane.replaceChildren();
      stepPreview=showSteps() ? mountSteps() : null;
      columns.clear();
      edgeCells.clear();
      for (const group of rows.values()) group.buttons=[];
      for(let b=0;b<bands;b++) {
        const {offset,depth,order}=sections[b];
        if(projectBits()) {
          buildProjection(offset+order.length);
          if(manual.editing()) {
            const mesh=document.createElement('div');
            mesh.className='ls-edit-mesh';
            mesh.setAttribute('aria-hidden','true');
            const length=Math.min(perBand,n-b*perBand);
            mesh.style.setProperty('--begin',upward ? perBand+1-length : 0);
            mesh.style.setProperty('--at',offset+1);
            mesh.style.setProperty('--along',length);
            mesh.style.setProperty('--across',2*projectionRadius());
            plane.append(mesh);
          }
          if(funnel && !lift) sections[b].lanes=collectLanes(1+b*perBand);
        }
        if(ones) buildOnes(sections[b]);
        for(const field of totalsFor(sections[b])) {
          const title=document.createElement('span');
          title.className='ls-weight ls-sum-heading';
          title.style.setProperty('--at',offset+field.at);
          title.style.setProperty('--cells',field.width);
          if(comparing()) title.dataset.parityField=field.key;
          title.textContent=field.label;
          title.title=field.title;
          rowLabels.append(title);
        }
        if(showIndex()) {
          const at=bitPane ? offset-indexWidth() : offset+order.length;
          const gutter=document.createElement('div');
          gutter.className='ls-split ls-index-strip';
          gutter.style.setProperty('--at',at);
          plane.append(gutter);
          const head=document.createElement('span');
          head.className='ls-index-title';
          head.style.setProperty('--at',at);
          head.textContent=bitPane?'№₂':'№';
          rowLabels.append(head);
          if(!b) {
            const label=document.createElement('span');
            label.className='ls-index-title';
            label.style.setProperty('--at',at);
            label.textContent='0';
            zeroRow.append(label);
          }
        } else if(b) {
          const rule=document.createElement('div');
          rule.className='ls-split';
          rule.style.setProperty('--at',offset-sections[b].wing-1);
          rule.textContent=(b*perBand+1)+'–'+Math.min(n,(b+1)*perBand);
          plane.append(rule);
        }
        if(!main || comparing()) continue;
        if(readEdges()) buildEdgeStrips(sections[b]);
        // Position the fine rules with the same coordinates as the outlines.
        // A repeating bitmap rounds each tile and can drift across a long band.
        for (let i=0;i<=order.length;i++) {
          const rule=document.createElement('div');
          rule.className=i===depth?'ls-axis':'ls-rule';
          if(i===depth && display==='mirror') rule.classList.add('ls-mirror-axis');
          rule.style.setProperty('--at',offset+i);
          plane.append(rule);
        }
        for(const [row,r] of order.entries()) {
          const group=rows.get(r);
          if(!group) continue;
          const button=document.createElement('button');
          group.buttons.push(button);
          button.type='button';
          button.style.setProperty('--at',offset+row);
          colorLevel(button,r);
          for(const text of [arrow(r),group.items.length]) {
            const part=document.createElement('span');
            part.textContent=text;
            button.append(part);
          }
          button.onclick=e=>selectGroups([group],e.shiftKey);
          rowLabels.append(button);
        }
      }
    }
    // Reserve the blank origin before 1 and the last outline after N.
    function planBands(along,across) {
      const auto=mode==='auto' && n<=1024;
      const length=mode==='step' && n<=1024 ? Math.min(stride,n) : n;
      let best;
      for(let k=length;;k=Math.ceil(k/2)) {
        const {groups,lines}=arrangeRows(k,k<n);
        const side=Math.min(along/(k+2),across/lines,256);
        if(!best || side>best.side) best={length:k,groups,lines,side};
        if(!auto || k<=4) break;
      }
      return best;
    }
    let centeredView='';
    function layout() {
      if(drag || manual?.dragging()) return;
      if(companion && board.hidden) { previousLayout=''; return; }
      if(!main && !(bitPane ? binary : ones)) {
        if(bitPane) {
          if(scope!=='scale') clearTimeout(searchTimer);
          topView.hide();
        }
        sections=[]; previousLayout='';
        if(bitPane) binaryButton.setAttribute('aria-pressed','false');
        else onesButton.setAttribute('aria-pressed','false');
        return;
      }
      const autoFit=fit.checked && n<=1024;
      const excel=display==='excel';
      showBuild();
      for(const button of alignment.children)
        button.setAttribute('aria-pressed',String(button.dataset.align===align));
      if(align) board.dataset.align=align;
      else delete board.dataset.align;
      syncBitControls();
      syncOnes();
      board.toggleAttribute('data-checkered',(!align || alongNumbers()) && (checker || (lift && !excel)));
      checkerButton.setAttribute('aria-pressed',String(checker && !lift));
      diagonalButton.hidden=!(checker || lift);
      serialButton.setAttribute('aria-pressed',String(serial && projectBits()));
      board.toggleAttribute('data-excel',excel);
      board.toggleAttribute('data-unsplit',unsplit());
      levelBar.firstElementChild.textContent=excel ? 'Выделить ряды' : 'Уровни дерева';
      parityButton.setAttribute('aria-pressed',String(bitParity));
      accumulateButton.setAttribute('aria-pressed',String(accumulationOpen));
      board.toggleAttribute('data-accumulating',accumulate);
      unitButton.hidden=!primary || !excel;
      unitButton.setAttribute('aria-pressed',String(excel && unitTrace));
      if(parityPane) {
        board.toggleAttribute('data-comparing',comparing());
        for(const b of parityButtons) {
          b.setAttribute('aria-pressed',String(b.dataset.parityMode===activeParity()));
          b.title=b.dataset.hint+(!excel && b.dataset.parityMode!=='bits'?' · включить Excel':'');
        }
        unitSlider.disabled=!excel;
      }
      if(trailPane) {
        const {move}=swingState(n);
        board.toggleAttribute('data-swinging',swinging());
        swingButton.setAttribute('aria-pressed',String(swinging()));
        unitSlider.max=swingLimit(n);
        unitSlider.value=move;
        unitSlider.disabled=!swinging() || n===1;
        swingBack.disabled=!swinging() || !move;
        swingNext.disabled=!swinging() || move>=swingLimit(n);
        unitOutput.textContent=swinging() ? move+' / '+unitSlider.max : '—';
        unitOutput.toggleAttribute('data-long',n>999);
        const direction=move%2 ? (vertical?'→':'↓') : (vertical?'←':'↑');
        caption.textContent=swinging() ? 'След битов · Маятник'+(move?' '+direction:'') : 'След битов';
      }
      if(unitPane) {
        board.toggleAttribute('data-ring',rotating());
        cycleButton.setAttribute('aria-pressed',String(cycle));
        unitPrev.disabled=unitTick()===0;
        unitNext.disabled=unitTick()>=(cycle ? Number.MAX_SAFE_INTEGER : n);
      }
      if(unitPane || parityPane) {
        unitSlider.max=n;
        unitSlider.value=unitStep || stage;
        unitOutput.textContent=unitTick()>n ? String(unitTick()) : unitSlider.value+' / '+unitSlider.max;
        unitOutput.toggleAttribute('data-long',n>999 || unitTick()>9999);
      }
      trailButton.hidden=!primary || !excel;
      if(main) bitControls.hidden=!showTrail() || swinging();
      trailButton.setAttribute('aria-pressed',String(excel && trail));
      stair.setAttribute('aria-pressed',String(showStair));
      board.toggleAttribute('data-highlight-added',display==='mirror' && added.checked);
      for(const button of displays) button.setAttribute('aria-pressed',String(display===button.dataset.display));
      get('.ls-layout').hidden=n>1024;
      for(const button of modes) button.setAttribute('aria-pressed',String(button.dataset.bands===mode));
      if(document.activeElement!==step) step.value=stride;
      stepRange.value=stride;
      const along=Math.max(1,(vertical ? view.clientHeight-labels.offsetHeight : view.clientWidth-labels.offsetWidth)-1);
      const across=Math.max(1,(vertical ? view.clientWidth : view.clientHeight)-1);
      const plan=planBands(along,across);
      perBand=plan.length;
      bands=plan.groups.length;
      // Never shrink a cell below one pixel. Keep overflow reachable at the minimum.
      compact=autoFit && plan.side>=1;
      board.toggleAttribute('data-fitting',compact);
      autoSide=autoFit ? (sizes.findLast(x=>x<=plan.side) ?? 1) : height;
      side=autoFit && team.commonSide ? Math.min(autoSide,team.commonSide) : autoSide;
      tip.hidden=true;
      board.toggleAttribute('data-small',side<8);
      board.toggleAttribute('data-tiny',side<5);
      const digits=numeric() && !unitPane && !showTrail() && !showBitParity()?String(n).length:1;
      const font=Math.max(1,Math.min(20,side,Math.ceil((side-1)/(.4*digits))));
      size.value=side;
      if(sizeRange.valueAsNumber!==sizes.indexOf(side)) sizeRange.value=sizes.indexOf(side);
      sizeRange.setAttribute('aria-valuetext',side+' × '+side+' пикс.');
      sheet.style.setProperty('--rows',plan.lines);
      sheet.style.setProperty('--side',side+'px');
      sheet.style.setProperty('--rail-step',side*axisPitch()+'px');
      sheet.style.setProperty('--index-width',indexWidth());
      if(showSteps()) {
        movingSquare=plan.lines-stepMargin+stepGap;
        sheet.style.setProperty('--path-start',stepMargin);
        sheet.style.setProperty('--path-width',plan.groups[0].order.length);
        sheet.style.setProperty('--step-at',movingSquare-stepMargin);
      }
      sheet.style.setProperty('--number-size',font+'px');
      sheet.style.setProperty('--number-scale',clamp((side-1)/(.56*digits*font),.1,1));
      sheet.style.setProperty('--length',((perBand+1)*side+1)+'px');
      const key=[showSteps(),align,onePane && align && onesStep,onePane && align && traceTick,vertical,upward,compact,perBand,bands,team.rowSync,onePane && rotating(),display,ones,byBits,oddRows,serial,padZeros,checker,lift,showTrail(),swinging(),showBitParity(),accumulate,unitStep,cycle,parityMode,projectBits()?flow:null,crossAxis,msb,packed,funnel,showStair,excel ? stage : 0].join('/');
      if(key!==previousLayout) {
        previousLayout=key;
        sections=plan.groups;
        serials=numberBits();
        if(bitPane) manual.sync([n,perBand,display,stage,msb,flow,crossAxis,packed,funnel,lift,checker,checker && upward].join('/'));
        buildBands();
        if(padZeros) measurePadding();
        if(align && !comparing()) sections.forEach((section,b)=>{
          section.aligned=alignedBand(section,1+b*perBand);
        });
        if(primary && numeric()) addScaleZeros();
        if(primary) team.refreshScaleSearch?.();
        if(bitPane) {
          if(checker || lift) topView.update(n,(i,put)=>{
            eachGridBit(i,(p,id,digit)=>put(p-projectionOrigin(),digit,id));
          },i=>!packed && !lift && towardTop(!!(i&1)));
          else topView.hide();
        }
        if(bitPane && team.sizing && !searchBox.hidden) {
          clearTimeout(searchTimer);
          searchTimer=setTimeout(()=>{ findAll(); paint(); },120);
        } else findAll();
      }
      // Start at the centre, but leave manual scrolling alone while the levels change.
      const origin=centeredOnes() ? sections[0].offset+sections[0].onesData+sections[0].extent/2
        : bitPane ? sections[0].offset+projectionOrigin() : (unitPane || swinging() || accumulate || comparing()) ? sections[0].offset+sections[0].depth : 0;
      const geometry=origin || align ? [vertical,side,across,origin,align,align==='right' && plan.lines].join('/') : '';
      if(geometry && geometry!==centeredView && !compact) {
        const start=align && !alongNumbers() && !centeredOnes() ? (align==='right' ? plan.lines*side : 0) : origin*side-across/2;
        if(vertical) view.scrollLeft=start;
        else view.scrollTop=start;
      }
      centeredView=geometry;
      paint();
      team.measure?.();
    }
    // At level zero keep the starting bit shared with the binary projection.
    // Once split, only the current position is occupied. Vacated slots stay zero.
    const trailHead=i=>!swinging() && unsplit() && !msb ? i&1 : 1;
    function renderNumber(cell,i,r) {
      const number=document.createElement('span');
      if(unitPane || isMask()) number.textContent=1;
      else if(accumulate) number.textContent=i&1;
      else if(parityPane) number.textContent=(activeParity()==='trace' ? unitCount(i) : countOnes(i))&1;
      else if(showTrail()) number.textContent=trailHead(i);
      else number.textContent=display==='parity' ? i%2 : i;
      cell.append(number);
      const name=showTrail() ? description(i)+(unsplit() ? ', начальный бит ' : ', текущая позиция ')+number.textContent
        : numeric() && !unitPane && !showBitParity() && !projectBits() ? i : description(i);
      cell.setAttribute('aria-label',comparing() ? description(i) : 'Число '+name+', ряд '+arrow(r));
      cell.title=description(i);
    }
    function drawAccumulation(col,i,line) {
      // In the trace, the outer digit is the button itself. The run fills back to the axis.
      const count=unitPane ? unitCount(i)-1 : i;
      if(!count) return;
      // Use the existing repeating square so a long run only needs one element.
      const run=document.createElement('div');
      run.className='ls-ones-run ls-accumulation';
      run.dataset.n=i;
      run.dataset.parity=i%2 ? 'odd' : 'even';
      const before=unitPane ? i%2===0 : i%2===1;
      run.style.setProperty('--start',before ? line-count : line+1);
      run.style.setProperty('--count',count);
      run.title=description(i);
      col.append(run);
    }
    function drawZeros(col,i,start,count) {
      if(count<=0) return;
      if(count===1 && !unitPane) return drawVacatedCell(col,i,start);
      const zeros=document.createElement('div');
      zeros.className='ls-ones-run ls-accumulation ls-swing-zeros';
      zeros.dataset.n=i;
      zeros.style.setProperty('--start',start);
      zeros.style.setProperty('--count',count);
      zeros.title=description(i);
      col.append(zeros);
    }
    function drawVacatedCell(col,i,row) {
      const square=document.createElement('div');
      square.className='ls-trail-bit';
      square.style.setProperty('--trail-row',row);
      square.dataset.n=i;
      square.title='№ '+i+' · пройденная клетка · 0';
      const digit=document.createElement('span');
      digit.textContent='0';
      square.append(digit);
      col.append(square);
    }
    function drawTrail(col,i,r,depth,top,bottom) {
      if(swinging()) {
        const length=bottom-top;
        if(length===1) return;
        const start=r<0 ? top : top+1;
        return drawZeros(col,i,start,length-1);
      }
      // All numbers start in the future +1 slot. Crossing to -1 is already a move.
      const moves=r>0 ? r-1 : -r;
      for(let k=0;k<moves;k++) drawVacatedCell(col,i,depth-1+(r>0 ? -k : k));
    }
    // Each contour covers two squares along the band, including the next slot.
    function contour(i,{depth,order}) {
      if(swinging()) {
        const {left,right,row}=swingState(i);
        const top=depth-left, bottom=depth+right;
        return {line:row<0 ? bottom-1 : top,top,bottom};
      }
      if(unitPane) {
        const row=unitRow(i);
        const line=depth+(row<0 ? -row-1 : -Math.max(1,row));
        const top=Math.min(line,depth-1),bottom=Math.max(line+1,depth);
        return {line:rotating() ? top+ringRow(i,unitTick()).head : line,top,bottom};
      }
      const line=order.indexOf(rowOf[i]);
      if(unsplit()) return {line,top:line,bottom:line+1};
      const base=depth+(display==='excel' && stage===1 ? -1 : [-2,-1,-3,0][(i-1)%4]);
      const top=Math.max(0,Math.min(line,base));
      const bottom=Math.min(order.length,Math.max(line+1,base+2));
      return {line,top,bottom};
    }
    // Union of the two overlapping contours at this slot. Outside the band
    // there are no neighbours. Reflection is across the edge between rows.
    function maskRows(slot,band) {
      const section=sections[band], start=band*perBand+1;
      // A real square in either overlapping contour wins over a reflection.
      const result=new Map();
      for(const j of unsplit() || swinging() ? [slot] : [slot-1,slot]) {
        if(j<0 || j>=perBand || start+j>n) continue;
        const {top,bottom}=contour(start+j,section);
        if(swinging()) {
          // The stair only needs the bounds of this interval.
          result.set(top,false);
          result.set(bottom-1,false);
          continue;
        }
        for(let row=top;row<bottom;row++) {
          result.set(row,false);
          if(display==='mirror') {
            const reflected=2*section.depth-1-row;
            if(!result.has(reflected)) result.set(reflected,true);
          }
        }
      }
      return result;
    }
    // Measure the outer edges of the original row. Reflected filler would
    // put every midpoint back on the fixed axis. Keep half-cell positions.
    function rowMiddle(mask) {
      let lo=Infinity,hi=-Infinity;
      for(const [row,reflected] of mask) {
        if(reflected) continue;
        lo=Math.min(lo,row);
        hi=Math.max(hi,row+1);
      }
      return lo<hi ? (lo+hi)/2 : null;
    }
    function drawStep(col,extra,before,here) {
      const middle=rowMiddle(here);
      if(middle===null) return;
      const previous=rowMiddle(before) ?? middle;
      const step=document.createElement('div');
      step.className='ls-stair';
      step.setAttribute('aria-hidden','true');
      step.style.setProperty('--extra',extra);
      step.style.setProperty('--middle',middle);
      if(middle!==previous) {
        step.classList.add('ls-bend');
        step.style.setProperty('--bend',Math.min(middle,previous));
        step.style.setProperty('--rise',Math.abs(middle-previous));
      }
      col.append(step);
    }
    const hasScaleBits=()=>primary && (isMask() || display==='parity');
    const hasTail=i=>!unsplit() && !swinging() && (i===n || slotOf(i)===perBand-1);

    // Read the same occupied cells as drawMask, including reflected zeros.
    // Coordinates are local to a band so separate bands never join.
    function* scaleSources(axis) {
      if(!hasScaleBits()) return;
      const axes=axis==='both'?['x','y']:axis==='diagonals'?['dr','dl']:[axis];
      const routes={x:'по горизонтали',y:'по вертикали',dr:'диагональ ↘',dl:'диагональ ↙'};
      for(let base=1;base<=n;base+=perBand) {
        const band=bandOf(base), end=Math.min(base+perBand-1,n);
        for(const dir of axes) {
          const lines=new Map();
          const within=dir===(vertical?'x':'y');
          const reverse=vertical ? upward : dir==='dl';
          for(let k=base;k<=end;k++) {
            const i=reverse ? end-(k-base) : k;
            const slot=slotOf(i), line=contour(i,sections[band]).line;
            const tail=isMask() && hasTail(i);
            for(let j=0;j<=(tail?1:0);j++) {
              const extra=tail && reverse ? 1-j : j;
              const along=slot+extra;
              const grid=sections[band].aligned;
              let populated=false;
              function add(row,id,value) {
                const x=vertical ? row : along, y=vertical ? (upward ? -along : along) : row;
                const key=dir==='x'?y:dir==='y'?x:dir==='dr'?y-x:y+x;
                if(!lines.has(key)) lines.set(key,{text:'',ids:[]});
                const lane=lines.get(key);
                lane.text+=value;
                lane.ids.push(id);
                populated=true;
              }
              if(grid) grid.each(along,add);
              else {
                const rows=isMask() ? [...maskRows(along,band).keys()].sort((a,b)=>a-b) : [line];
                for(const row of rows) add(row,scaleId(i,row,extra),isMask() ? Number(!extra && row===line) : i&1);
              }
              // A complete row can be searched immediately on large scales.
              if(within && populated) {
                const key=vertical && upward ? -along : along;
                const {text,ids}=lines.get(key);
                lines.delete(key);
                yield {text,code:j=>ids[j],both:true,route:routes[dir]};
              }
            }
          }
          for(const {text,ids} of lines.values())
            yield {text,code:j=>ids[j],both:true,route:routes[dir]};
        }
      }
    }
    function drawMask(col,i,line) {
      const slot=slotOf(i), band=bandOf(i);
      let before=maskRows(slot-1,band), here=maskRows(slot,band);
      // The final square of the last contour has no number of its own.
      const tail=hasTail(i);
      for(let extra=0;extra<=(tail?1:0);extra++) {
        const after=maskRows(slot+extra+1,band);
        if(isMask()) for(const [row,reflected] of here) {
          const square=document.createElement('div');
          square.className=reflected?'ls-bit ls-added':'ls-bit';
          square.setAttribute('aria-hidden','true');
          square.style.setProperty('--bit-row',row);
          square.style.setProperty('--extra',extra);
          if(!before.has(row)) square.style.borderInlineStartStyle='solid';
          if(!after.has(row)) square.style.borderInlineEndStyle='solid';
          if(!here.has(row-1)) square.style.borderBlockStartStyle='solid';
          if(!here.has(row+1)) square.style.borderBlockEndStyle='solid';
          if(extra || row!==line) {
            const zero=document.createElement('span');
            zero.textContent='0';
            square.dataset.scaleId=scaleId(i,row,extra);
            square.toggleAttribute('data-even',i%2===0);
            square.append(zero);
          }
          col.append(square);
        }
        if(showStair) drawStep(col,extra,before,here);
        before=here;
        here=after;
      }
    }
    // At 1 and 4 px there is no glyph. Use one raster strip per visible
    // row instead of creating up to half a million invisible text nodes.
    function tinyAlignedStrip(col,grid,slot,lo,hi) {
      const canvas=document.createElement('canvas');
      canvas.className='ls-packed-strip';
      canvas.style.setProperty('--p',lo);
      // Half-bit starts need two samples per cell for both paint and picking.
      const samples=align==='half' ? 2 : 1;
      const size=(hi-lo)*samples;
      canvas.width=vertical ? size : 1;
      canvas.height=vertical ? 1 : size;
      canvas.style.width=(vertical ? hi-lo : 1)*side+'px';
      canvas.style.height=(vertical ? 1 : hi-lo)*side+'px';
      const ctx=canvas.getContext('2d');
      const sources=new Uint32Array(size), values=new Uint8Array(size);
      grid.each(slot,(p,source,value)=>{
        const start=(p-lo)*samples;
        for(let j=0;j<samples;j++) {
          sources[start+j]=source;
          values[start+j]=value;
        }
      },lo,hi);
      col.append(canvas);
      col.tinyStrip={
        sourceAt(x,y){
          const rect=canvas.getBoundingClientRect();
          return sources[Math.floor((vertical?x-rect.left:y-rect.top)*samples/side)];
        },
        paint(){
          ctx.clearRect(0,0,canvas.width,canvas.height);
          const colored=!onePane && board.hasAttribute('data-colored');
          const searching=!onePane && strip.closest('.ls-workspace').hasAttribute('data-search-active');
          for(let k=0;k<size;k++) {
            const source=sources[k];
            if(!source) continue;
            const hit=externalHit?.numbers.has(source) ? externalHit : markedNumbers.get(source);
            const odd=source&1;
            ctx.globalAlpha=hit || (marked[source] && !searching) ? 1 : .42;
            ctx.fillStyle=hit?.color || (colored && values[k] ? levelColors[Math.abs(branch(source))-1]
              : values[k] ? (odd?'#8dd6ff':'#ffb979') : (odd?'#deeffb':'#ffefdf'));
            ctx.fillRect(vertical?k:0,vertical?0:k,1,1);
          }
        }
      };
    }
    function paintAligned(col,i,section) {
      const grid=section.aligned, slot=slotOf(i);
      const scroll=vertical ? view.scrollLeft : view.scrollTop;
      const room=vertical ? view.clientWidth : view.clientHeight;
      const lo=Math.max(grid.left,Math.floor(scroll/side)-section.offset-2);
      const hi=Math.min(grid.right,Math.ceil((scroll+room)/side)-section.offset+2);
      const range=lo+'/'+hi+'/'+side;
      if(col.dataset.painted===range) return;
      col.dataset.painted=range;
      col.tinyStrip=null;
      for(const el of col.querySelectorAll('.ls-packed-cell,.ls-packed-strip')) el.remove();
      if(onePane) {
        const [count,sum]=grid.totals[slot];
        writeNumber(col.querySelector('[data-sum="ones"]'),count);
        if(oddRows) writeNumber(col.querySelector('[data-sum="onesSum"]'),sum);
      }
      if(!primary && side<5 && hi>lo) return tinyAlignedStrip(col,grid,slot,lo,hi);
      if(!primary && hi<=lo) return;
      const fragment=document.createDocumentFragment();
      function draw(p,id,value,reflected,src) {
        const source=primary ? owner(id) : id;
        const square=document.createElement('div');
        square.className='ls-packed-cell';
        square.style.setProperty('--p',p);
        square.style.setProperty('--extra',extra);
        square.dataset.n=source;
        square.dataset.parity=source&1?'odd':'even';
        square.classList.toggle('ls-added',reflected);
        if(hasScaleBits()) square.dataset.scaleId=id;
        colorLevel(square,branch(source));
        if(unsplit()) square.style.setProperty('--level-color',`hsl(${(source-1)*hueStep%360} 78% 44%)`);
        const vacated=scaleTrail() && !value;
        if(primary && numeric() && !vacated) value=source;
        square.title=vacated ? '№ '+source+' · пройденная клетка · 0' : description(source);
        square.toggleAttribute('data-zero',value===0);
        const digit=document.createElement('span');
        if(onePane) {
          const k=rotating() ? src-grid.left : Math.ceil((src-grid.left)/2);
          if(oddRows) labelWithBit(digit,value,value*(2*k+1));
          else digit.textContent=value;
          square.title='№ '+source+' · бит '+value+' · позиция '+(k+1);
          if(traceTick!==null && !rotating() && k>=Math.max(1,traceTick) && !(originVacant(source) && k===1))
            square.setAttribute('data-future','');
        } else digit.textContent=value;
        square.append(digit);
        fragment.append(square);
      }
      let extra=0;
      grid.each(slot,draw,lo,hi);
      if(primary && isMask() && hasTail(i)) {
        extra=1;
        grid.each(slot+1,draw,lo,hi);
      }
      col.append(fragment);
    }
    // Only the visible columns need elements on long, unwrapped scales.
    function paint() {
      if(!sections.length || board.hidden) return;
      const extent=vertical?view.clientHeight-labels.offsetHeight:view.clientWidth-labels.offsetWidth;
      // Logical distance from the first number, measured from the lower edge when counting up.
      const scroll=upward ? Math.max(0,(perBand+1)*side+1-view.scrollTop-extent)
        : (vertical ? view.scrollTop : view.scrollLeft)-side;
      const start=1+Math.floor(scroll/side);
      const end=Math.ceil((scroll+extent)/side);
      const complete=compact || bands>1;
      first=complete ? 1 : clamp(start,1,n);
      last=complete ? n : clamp(end,first,n);
      const lo=Math.max(1,first-2), hi=Math.min(n,last+2);
      for(const [i,cell] of columns) if(i<lo || i>hi) {
        cell.stepRow?.row.remove();
        cell.parentElement.remove();
        columns.delete(i);
        if(edgeCells.has(i)) {
          for(const digit of edgeCells.get(i)) digit.remove();
          edgeCells.delete(i);
        }
      }
      const tab=focus>=first && focus<=last ? focus : first;
      for(let i=lo;i<=hi;i++) {
        let cell=columns.get(i);
        if(!cell) {
          const section=sections[bandOf(i)];
          const {offset,order}=section;
          const r=rowOf[i], {line,top,bottom}=main?contour(i,section):{line:0,top:0,bottom:0};
          const col=document.createElement('div');
          col.className='ls-column';
          if(primary && numeric() && !align && !unsplit() && bottom-top===2)
            col.setAttribute('data-square','');
          // Before the first split the number itself identifies the colour.
          // Spread adjacent slots apart and keep their colours stable as N changes.
          colorLevel(col,branch(i));
          if(unsplit()) col.style.setProperty('--level-color',`hsl(${(i-1)*hueStep%360} 78% 44%)`);
          col.style.setProperty('--index',slotOf(i));
          col.style.setProperty('--offset',offset);
          col.style.setProperty('--levels',order.length);
          col.style.setProperty('--top',top);
          col.style.setProperty('--lines',bottom-top);
          col.style.setProperty('--line',line);
          cell=document.createElement('button');
          cell.type='button';
          cell.dataset.n=i;
          if(stepPreview) cell.stepRow=stepPreview.addRow(i,line,section);
          if(hasScaleBits() && !align) cell.dataset.scaleId=scaleId(i,line);
          cell.toggleAttribute('data-even',i%2===0);
          renderNumber(cell,i,r);
          const fillArea=document.createElement('div');
          fillArea.className='ls-area';
          fillArea.setAttribute('aria-hidden','true');
          col.append(cell);
          if(main && !align && !comparing() && !(unitPane && rotating())) col.append(fillArea);
          else if(!main || comparing() || align) cell.classList.add('ls-key-target');
          if(!align && unitPane && rotating()) {
            const {blank,head,gap}=ringRow(i,unitTick());
            if(gap>=0) drawRingGap(col,top+gap);
            if(i>2) {
              drawZeros(col,i,top+blank,head-blank);
              drawZeros(col,i,line+1,i-head-2);
            }
          } else if(!align) {
            if((accumulate && (i!==1 || display!=='excel')) || unitPane) drawAccumulation(col,i,line);
            if(unitPane && originVacant(i)) drawVacatedCell(col,i,section.depth-1);
          }
          if(scaleTrail() && !align) eachScaleCell(i,line,section,(p,id,number)=>{
            if(!number && !inScaleSquare(i,p,section)) drawVacatedCell(col,i,p);
          });
          if(showTrail() && !align) drawTrail(col,i,r,section.depth,top,bottom);
          if(section.edges) drawEdges(section,i,line,top,bottom);
          if(showIndex()) {
            const index=document.createElement('span');
            index.className='ls-index';
            index.textContent=bitPane ? i.toString(2) : String(i);
            index.setAttribute('aria-hidden','true');
            col.append(index);
          }
          if(projectBits()) drawBits(col,i);
          if(ones) drawOnes(col,i,section);
          drawSums(col,i,section);
          if(!align && i===2 && primary) drawGap(col,line,null,true);
          if(!align && i===1 && !primary && !comparing()) {
            if(main) drawGap(col,line);
            else if(projectBits() && !padZeros) {
              // Packed projections can already contain a bit from another row.
              const occupied=new Set();
              let anchor;
              eachGridBit(i,(position,id)=>{
                occupied.add(position);
                if((id>>5)===1) anchor=position;
              });
              if(anchor!==undefined) drawGap(col,anchor,occupied);
            }
          }
          if(!align && main && !comparing() && (isMask() || showStair)) drawMask(col,i,line);
          plane.append(col);
          columns.set(i,cell);
        }
        cell.tabIndex=i===tab ? 0 : -1;
        cell.toggleAttribute('data-found',i===go.valueAsNumber);
        if(!bitPane && sections[bandOf(i)].aligned) paintAligned(cell.parentElement,i,sections[bandOf(i)]);
        else if(ones) paintOnes(cell.parentElement,i,sections[bandOf(i)]);
        paintSearch(cell,i);
      }
      refresh();
    }
    function reveal(i,keyboard=false,bitRow=null,physical=false,span=1,followSquare=false) {
      if(!sections.length || board.hidden) return;
      focus=i;
      const section=sections[bandOf(i)];
      const grid=section.aligned;
      if(grid && bitRow===null) {
        const position=centeredOnes() ? (grid.left+grid.right-1)/2 : align==='right'?grid.right-1:grid.left;
        if(primary || bitPane) {
          let nearest=Infinity;
          grid.each(slotOf(i),p=>{
            const distance=Math.abs(position-p);
            if(distance<nearest) { nearest=distance; bitRow=p; }
          });
        }
        if(bitRow===null) bitRow=position;
        physical=true;
      }
      const line=section.offset+(bitRow===null ? (comparing() ? section.depth : (unitPane || swinging()) ? contour(i,section).line : main ? section.order.indexOf(rowOf[i]) : bitPane ? projectionOrigin() : 0)
        : (physical?bitRow:section.order.length+bitPosition(i,bitRow)));
      if(!compact) {
        const x=(vertical?line:slotOf(i)+1)*side;
        const y=(upward?perBand-slotOf(i):vertical?slotOf(i)+1:line)*side;
        const w=view.clientWidth-(vertical?0:labels.offsetWidth);
        const h=view.clientHeight-(vertical?labels.offsetHeight:0);
        const width=w>=span*side ? span*side : side, height=h>=span*side ? span*side : side;
        // Advancing the step square follows its row without panning the scale.
        if(!followSquare && (x<view.scrollLeft || x+width>view.scrollLeft+w)) view.scrollLeft=x-(w-width)/2;
        if(y<view.scrollTop || y+height>view.scrollTop+h) view.scrollTop=y-(h-height)/2;
      }
      paint();
      if(keyboard) columns.get(i).focus({preventScroll:true});
    }
    function preview(i) {
      const low=Math.min(drag.start,i), high=Math.max(drag.start,i);
      for(let k=Math.min(low,drag.low);k<=Math.max(high,drag.high);k++)
        mark(k,k>=low && k<=high ? drag.add : !drag.fresh && !!drag.before[k]);
      drag.low=low;
      drag.high=high;
      focus=i;
      refresh();
    }
    function numberAt(x,y,hit) {
      if(hit?.classList.contains('ls-packed-strip')) {
        const source=hit.parentElement.tinyStrip.sourceAt(x,y);
        if(source) return source;
      }
      if(hit?.dataset.n && plane.contains(hit)) return Number(hit.dataset.n);
      const box=plane.getBoundingClientRect();
      const line=(vertical?x-box.left:y-box.top)/side;
      let b=0;
      const prefix=bitPane && showIndex() ? indexWidth() : 0;
      while(b+1<bands && line>=sections[b+1].offset-sections[b+1].wing-prefix) b++;
      const distance=upward ? box.height-1-(y-box.top) : vertical ? y-box.top : x-box.left;
      const slot=clamp(Math.floor(distance/side),0,perBand-1);
      return Math.min(n,b*perBand+slot+1);
    }
    // Cell selection is a visual rectangle on the sheet. Its coordinates
    // include gaps and row 0, independent of the virtualised number buttons.
    const rangeFrame=document.createElement('div');
    rangeFrame.className='ls-cell-range';
    rangeFrame.setAttribute('aria-hidden','true');
    function rangePoint(x,y) {
      const rect=plane.getBoundingClientRect();
      const lines=Number(sheet.style.getPropertyValue('--rows'));
      const col=Math.floor((x-rect.left)/side);
      const row=Math.floor((y-rect.top-(upward ? 1 : 0))/side);
      return {
        x:vertical ? clamp(col,0,lines-1) : clamp(col,-1,perBand),
        y:vertical ? clamp(row,upward ? 0 : -1,perBand+Number(upward)) : clamp(row,0,lines-1)
      };
    }
    function drawRange(point) {
      const start=drag.anchor;
      const left=Math.min(start.x,point.x), top=Math.min(start.y,point.y);
      const right=Math.max(start.x,point.x), bottom=Math.max(start.y,point.y);
      team.range.bounds={left,top,right,bottom};
      const style=rangeFrame.style;
      style.left='calc('+left+' * var(--side))';
      style.top='calc('+top+' * var(--side) + '+(upward?1:0)+'px)';
      style.width='calc('+(right-left+1)+' * var(--side))';
      style.height='calc('+(bottom-top+1)+' * var(--side))';
      if(!rangeFrame.parentNode) plane.append(rangeFrame);
    }
    function releaseDrag() {
      const {id,timer}=drag;
      drag=null;
      clearInterval(timer);
      if(plane.hasPointerCapture(id)) plane.releasePointerCapture(id);
    }
    function clearRange() {
      if(drag?.anchor) releaseDrag();
      rangeFrame.remove();
      if(team.range?.board===board) team.range=null;
    }
    function startRange(e) {
      if(e.ctrlKey || e.metaKey || e.shiftKey || manual?.editing() ||
          !e.isPrimary || e.button!==0 || drag || team.busy()) return false;
      e.preventDefault();
      const previous=team.range?.board===board ? team.range.bounds : null;
      team.range?.clear();
      team.range={board,clear:clearRange};
      const anchor=rangePoint(e.clientX,e.clientY);
      drag={id:e.pointerId,anchor,previous,number:Number(e.target.dataset.n)};
      tip.hidden=true;
      plane.focus({preventScroll:true});
      plane.setPointerCapture(e.pointerId);
      drawRange(anchor);
      return true;
    }
    function endRange(cancel) {
      const {previous,number}=drag;
      const {left,top,right,bottom}=team.range.bounds;
      const single=left===right && top===bottom;
      const repeat=previous && (single
        ? left>=previous.left && left<=previous.right && top>=previous.top && top<=previous.bottom
        : left===previous.left && top===previous.top && right===previous.right && bottom===previous.bottom);
      releaseDrag();
      if(cancel || repeat) clearRange();
      else if(single && number && followStep(number)) save();
    }
    function move(x,y) {
      if(drag?.anchor) return drawRange(rangePoint(x,y));
      preview(numberAt(x,y,document.elementFromPoint(x,y)));
    }
    function showTip(i,x,y) {
      colorLevel(tip,unitPane || swinging() ? branch(i) : rowOf[i]);
      tip.textContent=(projectBits() || unitPane || showBitParity()?description(i):i)+'  '+arrow(rowOf[i]);
      tip.hidden=false;
      tip.style.left=clamp(x+12,4,window.innerWidth-tip.offsetWidth-4)+'px';
      tip.style.top=Math.max(4,y-34)+'px';
    }
    function end(cancel) {
      if(!drag) return;
      if(drag.anchor) return endRange(cancel);
      if(cancel) {
        for(let k=1;k<=n;k++) mark(k,!!drag.before[k]);
        zero.checked=drag.zero;
        edited=drag.edited;
        selectingLevels=drag.selectingLevels;
        focus=drag.start;
      }
      const movedStep=!cancel && focus===drag.start && followStep(focus);
      releaseDrag();
      layout();
      if(movedStep) save();
    }
    plane.onpointerleave=()=>{ tip.hidden=true; };
    zeroRow.onpointerdown=startRange;
    plane.onpointerdown=e=>{
      if(startRange(e)) return;
      const i=side<8 ? numberAt(e.clientX,e.clientY,e.target) : Number(e.target.dataset.n);
      if(!i || !e.isPrimary || drag || e.button!==0) return;
      team.range?.clear();
      e.preventDefault();
      const fresh=total===n && !e.shiftKey;
      drag={id:e.pointerId,start:i,low:i,high:i,fresh,add:fresh || (!e.shiftKey && !marked[i]),before:marked.slice(),zero:zero.checked,edited,selectingLevels};
      selectingLevels=false;
      edited=true;
      if(fresh) fill(false);
      plane.setPointerCapture(e.pointerId);
      columns.get(i)?.focus({preventScroll:true});
      preview(i);
      if(side<8) showTip(i,e.clientX,e.clientY);
    };
    plane.onpointermove=e=>{
      if(!drag) {
        if(manual?.editing()) return;
        const i=side<8 ? numberAt(e.clientX,e.clientY,e.target) : Number(e.target.dataset.n);
        if(i && side<8) showTip(i,e.clientX,e.clientY);
        else tip.hidden=true;
        return;
      }
      if(e.pointerId!==drag.id) return;
      clearInterval(drag.timer);
      const x=e.clientX, y=e.clientY, box=view.getBoundingClientRect();
      const dx=x<box.left+(vertical?0:labels.offsetWidth)+4 ? -1 : x>=box.right-4 ? 1 : 0;
      const dy=y<box.top+(vertical?labels.offsetHeight:0)+3 ? -1 : y>=box.bottom-3 ? 1 : 0;
      if(!compact && (dx || dy)) drag.timer=setInterval(()=>{
        const left=view.scrollLeft, top=view.scrollTop;
        view.scrollBy(dx*side,dy*side);
        if(left===view.scrollLeft && top===view.scrollTop) clearInterval(drag.timer);
        else move(x,y);
      },60);
      move(x,y);
      if(!drag.anchor && side<8) showTip(focus,x,y);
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
      if(manual?.editing()) return;
      const i=Number(e.target.dataset.n);
      if(e.detail!==0 || !i || drag) return;
      selectingLevels=false;
      edited=true;
      if(total===n && !e.shiftKey) fill(false);
      mark(i,!e.shiftKey && !marked[i]);
      refresh();
    };
    plane.onkeydown=e=>{
      if (drag || manual?.editing()) return;
      const i=Number(e.target.dataset.n);
      const page=compact || bands>1 ? perBand : last-first+1;
      const to={ArrowLeft:i-(vertical?page:1),ArrowRight:i+(vertical?page:1),
        ArrowUp:i+(upward?1:vertical?-1:-page),ArrowDown:i+(upward?-1:vertical?1:page),
        Home:1,End:n,PageUp:i-page,PageDown:i+page}[e.key];
      if(!Number.isInteger(to)) return;
      e.preventDefault();
      reveal(clamp(to,1,n),true);
    };
    board.onkeydown=e=>{
      e.stopPropagation();
      if(e.key==='Escape' && drag) { e.preventDefault(); end(true); }
    };
    zero.onchange=refresh;
    allButton.onclick=()=>{
      if(drag) return;
      fill(!hasSelection());
      refresh();
    };
    function commit(input) {
      if(input===go && !input.value) { goRange.value=focus; paint(); return; }
      if(!input.value || !input.validity.valid) {
        input.reportValidity();
        return;
      }
      if(input===go) {
        goRange.value=input.value;
        if(followStep(input.valueAsNumber)) save();
        reveal(input.valueAsNumber);
        team.jump(board,input.valueAsNumber);
        return;
      }
      resize(input===count ? count.valueAsNumber : n);
      save();
    }
    // Coalesce native range events. Update the fields and the shared scroll
    // position together, without first scrolling to an unrelated focused row.
    let dimensionFrame=0, nextCount=null, nextHeight=null;
    function applyDimensions() {
      dimensionFrame=0;
      if(!board.isConnected) return;
      team.sizing=true;
      try {
        if(nextHeight!==null) { fit.checked=false; height=nextHeight; }
        if(nextCount!==null && nextCount!==n) resize(nextCount,true);
        else if(nextHeight!==null) layout();
        nextCount=nextHeight=null;
        team.shareView();
        team.syncOnesProgress();
        team.flushMeasure();
      } finally { team.sizing=false; }
    }
    countRange.oninput=sizeRange.oninput=size.oninput=e=>{
      if(e.target===countRange) nextCount=countRange.valueAsNumber;
      else nextHeight=e.target===size ? Number(size.value) : sizes[sizeRange.valueAsNumber];
      if(!dimensionFrame) dimensionFrame=requestAnimationFrame(applyDimensions);
    };
    countRange.onchange=sizeRange.onchange=size.onchange=()=>{
      if(dimensionFrame) {
        cancelAnimationFrame(dimensionFrame);
        applyDimensions();
      }
      save();
    };
    goRange.oninput=()=>{
      go.value=goRange.value;
      followStep(goRange.valueAsNumber);
      reveal(goRange.valueAsNumber);
      team.jump(board,goRange.valueAsNumber);
    };
    goRange.onchange=()=>{ if(stepPreview) save(); };
    for(const field of [count,go]) {
      field.onchange=()=>commit(field);
      field.onkeydown=e=>{
        if(e.key==='Enter') { e.preventDefault(); commit(field); }
      };
    }
    // Search the whole scale, including cells outside the virtual viewport.
    const searchBox=get('.ls-search'), searchToggle=get('[data-search-toggle]');
    const pattern=get('[data-pattern]'), result=get('[data-result]');
    const back=get('[data-back]'), nextHit=get('[data-next]');
    const scopes=searchBox.querySelectorAll('[data-scope]'), axes=searchBox.querySelectorAll('[data-axis]');
    const gapInput=get('[data-gap]'), lineResults=get('[data-lines]');
    const skipButton=get('[data-skip-first]');
    const colorButton=get('[data-color-hits]');
    let colorHits=resume?.search?.colorHits ?? query?.get('colorHits')!=='0';
    function setHitColors(on) {
      colorHits=on;
      colorButton.setAttribute('aria-pressed',String(on));
      strip.closest('.ls-workspace').toggleAttribute('data-colored-results',on);
    }
    if(bitPane) {
      setHitColors(colorHits);
      colorButton.onclick=()=>{
        setHitColors(!colorHits);
        if(query) {
          const url=new URL(location.href);
          url.searchParams.set('colorHits',Number(colorHits));
          try { history.replaceState(history.state,'',url); } catch {}
        }
      };
    }
    let skipFirst=resume?.search?.skipFirst ?? query?.get('skipFirst')==='1';
    skipButton.onclick=()=>{
      skipFirst=!skipFirst;
      if(query) {
        const url=new URL(location.href);
        url.searchParams.set('skipFirst',Number(skipFirst));
        try { history.replaceState(history.state,'',url); } catch {}
      }
      searchNow();
    };
    function printPattern(node,row) {
      if(skipFirst && !row.invalid) {
        const first=document.createElement('s');
        first.textContent=row.raw[0];
        node.append(first,row.q);
      } else node.textContent=row.raw;
      node.title=row.raw+' · '+(row.issue || 'Ищем '+row.q);
    }
    if(query?.has('gap')) gapInput.value=clamp(Math.trunc(Number(query.get('gap')))||1,1,65536);
    const sides=searchBox.querySelectorAll('[data-side]'), edgeButton=get('[data-edges]');
    const traces=searchBox.querySelectorAll('[data-trace]');
    const reverseButton=get('[data-reverse]'), overlapButton=get('[data-overlap]'), centerButton=get('[data-center]');
    let byColumn=query?.get('trace')==='columns';
    let fromRight=query?.get('side')!=='left', edges=query?.get('edges')==='1';
    const requestedScope=query?.get('scope');
    let scope=Array.from(scopes).some(b=>b.dataset.scope===requestedScope) ? requestedScope : 'all';
    let reverseY=query?.get('reverseY')==='1', overlap=query?.get('overlap')!=='0';
    let center=query?.has('center') ? query.get('center')==='1' : scope==='pair' && !edges;
    if(scope==='pair' && !query?.has('side')) fromRight=false;
    if((scope==='pair' || scope==='diagonals') && !query?.has('gap')) gapInput.value=1;
    if(center) edges=false;
    let axis=Array.from(axes).find(b=>b.dataset.axis===query?.get('axis'))?.dataset.axis || 'both',hits=[],hit=0;
    const needsGrid=()=>['grid','snake','pair','diagonals','all'].includes(scope);
    if(scope==='scale' && !resume && !query?.has('gap')) gapInput.value=1;
    const markedBits=new Map(), markedNumbers=new Map(), markedScale=new Map();
    const noMatches=new Map();
    let hoveredHit=null, currentButton=null;
    function registerHit(entry) {
      const index=hits.push(entry)-1;
      entry.button.dataset.hitIndex=index;
      entry.button.onclick=()=>{ hit=index; showHit(); };
      markMatch(entry);
    }
    // Preview one result without navigating or changing the committed hit.
    function previewHit(entry) {
      if(hoveredHit===entry) return;
      hoveredHit=entry;
      highlightCurrent(false);
      for(const [i,cell] of columns) paintSearch(cell,i);
    }
    lineResults.onpointerover=e=>{
      if(e.pointerType==='touch') return;
      const button=e.target.closest('button[data-hit-index]');
      previewHit(button ? hits[button.dataset.hitIndex] : null);
    };
    lineResults.onpointerleave=()=>previewHit(null);
    let externalScale=null;
    const scaleMode=['scale','Шк','Шкала','Все направления по клеткам шкалы, включая нули маски и симметрии.'];
    function markMatch(entry) {
      entry.numbers=new Set(entry.ids.map(owner));
      entry.bitSet=new Set(entry.ids);
      const target=entry.mode==='scale' ? markedScale : markedBits;
      for(const id of entry.bitSet) target.set(id,entry);
      for(const i of entry.numbers) markedNumbers.set(i,entry);
    }
    function stackInfo(i) {
      const odd=!!(i&1), digits=i.toString(2), up=towardTop(odd);
      return {digits,start:packed || lift ? 0 : bitSlot(up ? digits.length-1 : 0,odd)+stackShift(i),
        reversed:up===msb};
    }
    function eachProjectedBit(i,visit) {
      if(funnel || lift) return eachMovedBit(i,visit);
      const {start,digits,reversed}=stackInfo(i);
      for(let j=0;j<digits.length;j++)
        visit(start+j,i*32+j,digits[reversed?digits.length-1-j:j]);
    }
    function rowBits(i) {
      const ids=[];
      let text='';
      if(movedGrid()) eachGridBit(i,(_,id,digit)=>{text+=digit; ids.push(id);});
      else {
        const {digits,reversed}=stackInfo(i);
        text=reversed?[...digits].reverse().join(''):digits;
        for(let j=0;j<text.length;j++) ids.push(i*32+j);
      }
      return {text,ids};
    }
    // Lines are identified before reversing the traversal. Only occupied cells
    // enter a line, including zeros. The two paths retain the same centre IDs.
    function* snakeLines(columns,backwards) {
      const across=vertical===columns;
      const reverse=backwards!==(!across && upward);
      for(let band=0;band<bands;band++) {
        const b=reverse?bands-1-band:band;
        const base=b*perBand+1, end=Math.min(n,base+perBand-1);
        if(across) {
          const lanes=physicalGrid() ? gridLanes(base) : checker && !lift ? collectLanes(base,true) : sections[b].lanes || collectLanes(base);
          for(let j=0;j<lanes.length;j++) {
            const [row,lane]=lanes[reverse?lanes.length-1-j:j];
            const index=physicalGrid() || lift || checker ? row : bitPosition(base,row);
            yield {index,line:lane,inverted:vertical && upward};
          }
        } else {
          for(let j=base;j<=end;j++) {
            const index=reverse ? end-(j-base) : j;
            yield {index,line:rowBits(index),inverted:false};
          }
        }
      }
    }
    function snakePath(columns,right,up,style,group=0,shared=false) {
      const ids=[];
      let text='', flip=columns?up:right;
      for(const {index,line,inverted} of snakeLines(columns,columns?right:up)) {
        const foreign=group && (index%2 ? 1 : 2)!==group;
        if(!line.text.length || (foreign && !shared)) continue;
        const length=line.text.length;
        const midLeft=Math.floor((length-1)/2), midRight=Math.floor(length/2);
        let reverse=flip!==inverted;
        function append(k) {
          text+=line.text[k];
          ids.push(line.ids[k]);
        }
        if(style==='center') {
          let lo=midLeft,hi=midRight;
          if(lo===hi) { append(lo); lo--; hi++; }
          const bound=foreign ? midLeft : 0;
          while(lo>=bound) {
            append(reverse?hi:lo);
            append(reverse?lo:hi);
            lo--; hi++;
          }
        } else {
          let lo=foreign?midLeft:0, hi=foreign?midRight:length-1;
          while(lo<=hi) {
            append(reverse?hi--:lo++);
            if(style==='edges') reverse=!reverse;
          }
          if(style==='plain') flip=!flip;
        }
      }
      const route=(columns?'столбцы':'ряды')+' '+(right?'←':'→')+(up?'↑':'↓')+
        (style==='center'?' · из центра':style==='edges'?' · с краёв':'')+
        (group===1?' · нечётные':group===2?' · чётные':'')+(shared?' · нахлёст':'');
      return {text,code:j=>ids[j],route};
    }
    // Use the occupied squares on screen. The index along a diagonal skips holes,
    // while the bit ID still refers to its original number after any shifts.
    const diagonalModes=[
      ['dr','↘','Вниз вправо','От левого верхнего края к правому нижнему.'],
      ['dl','↙','Вниз влево','От правого верхнего края к левому нижнему.'],
      ['ur','↗','Вверх вправо','От левого нижнего края к правому верхнему.'],
      ['ul','↖','Вверх влево','От правого нижнего края к левому верхнему.']
    ];
    function* diagonals(direction,both=true) {
      const falling=direction==='dr' || direction==='ul';
      const route='диагональ '+diagonalModes.find(([key])=>key===direction)[1];
      // Visit cells in screen order, so a reverse hit starts at its own end.
      const reverse=(vertical ? upward : !falling)!==(direction==='ul' || direction==='ur');
      for(let base=1;base<=n;base+=perBand) {
        const lines=new Map();
        const end=Math.min(n,base+perBand-1);
        for(let k=base;k<=end;k++) {
          const i=reverse ? end-(k-base) : k;
          const along=slotOf(i);
          function add(cross,id,digit) {
            const x=vertical ? cross : along;
            const y=vertical ? (upward ? -along : along) : cross;
            const key=falling ? y-x : y+x;
            if(!lines.has(key)) lines.set(key,{text:'',ids:[]});
            const lane=lines.get(key);
            lane.text+=digit;
            lane.ids.push(id);
          }
          eachGridBit(i,add);
        }
        for(const {text,ids} of lines.values())
          yield {text,code:j=>ids[j],both,route};
      }
    }
    function* searchSources(mode,axis) {
      if(mode==='scale') { yield* team.scale.scaleSources(axis); return; }
      if(mode==='grid' && ['dr','dl','diagonals'].includes(axis)) {
        if(axis!=='dl') yield* diagonals('dr');
        if(axis!=='dr') yield* diagonals('dl');
        return;
      }
      if(mode==='snake') {
        yield snakePath(byColumn,fromRight,reverseY,center?'center':edges?'edges':'plain');
      } else if(mode==='parity') {
        // Parity corresponds to the low bit, even when the word is reversed.
        yield {text:'10'.repeat(Math.ceil(n/2)).slice(0,n),code:j=>{
          const i=j+1;
          return i*32+(stackInfo(i).reversed ? 0 : bitCount(i)-1);
        },route:'по порядку'};
      } else if(mode==='word') {
        for(let i=1;i<=n;i++) {
          const {digits,reversed}=stackInfo(i);
          yield {text:digits,code:j=>i*32+(reversed?digits.length-1-j:j),route:'со старшего'};
        }
      } else {
        const within=axis==='both'||axis===(vertical?'x':'y');
        const across=axis==='both'||!within;
        for(let base=1;base<=n;base+=perBand) {
          if(within) for(let i=base;i<=Math.min(n,base+perBand-1);i++) {
            const {text,ids}=rowBits(i);
            yield {text,code:j=>ids[j],both:true,route:vertical?'по горизонтали':'по вертикали'};
          }
          // Empty cells never enter a lane. Count the stride in actual bits.
          if(across) for(const [,lane] of physicalGrid() ? gridLanes(base) : sections[bandOf(base)].lanes || collectLanes(base))
            yield {text:lane.text,code:j=>lane.ids[j],both:true,route:vertical?'по вертикали':'по горизонтали'};
        }
      }
    }
    const modesToCheck=[
      ['x','↔','Горизонталь','По строке проекции слева направо и обратно. Пустые клетки пропускаются.'],
      ['y','↕','Вертикаль','По столбцу проекции сверху вниз и обратно. Пустые клетки пропускаются.'],
      ['dr','↘','Диагональ ↘','Слева сверху направо вниз и обратно. Учитывается расположение клеток на экране, пустоты пропускаются.'],
      ['dl','↙','Диагональ ↙','Справа сверху налево вниз и обратно. Учитывается расположение клеток на экране, пустоты пропускаются.'],
      ['plain','Зм','Змейка','Все линии подряд. В каждой следующей линии направление меняется.'],
      ['edges','Кр','С краёв','По очереди берём биты с двух краёв каждой линии к середине.'],
      ['center','Цн','Из центра','Читаем от середины каждой линии поочерёдно к обоим краям.'],
      ['oddPaths','Нз','Нечётная змейка','По нечётным рядам или столбцам. Проверяется также нахлёст с захватом середины чётных линий.'],
      ['evenPaths','Чз','Чётная змейка','По чётным рядам или столбцам. Проверяется также нахлёст с захватом середины нечётных линий.'],
      ['word','Чс','В числе','Внутри двоичной записи одного числа от старшего бита к младшему, без ведущих нулей.'],
      ['parity','Чт','Чётность','По порядку чисел. Нечётное даёт 1, чётное даёт 0.']
    ];
    let searchTimer=0, searchActive=false;
    const matchInfo=searchBox.querySelector('[data-match-info]');

    // Try just the strides that fit. In the parity stream every odd stride
    // gives the same alternating sequence, and every even stride repeats.
    function* firstMatch(source,row,maxGap,fixedStep=0) {
      const {text,code,both,route}=source;
      const {q,reverse}=row;
      if(text.length<q.length) return;
      // For long snakes, compare 32 possible starts at a time. A bit in
      // windows[p] represents a character at p + offset, in source order.
      if(!both && text.length>=64 && !source.windows) {
        const windows=source.windows=new Uint32Array(text.length);
        let word=0;
        for(let i=text.length-1;i>=0;i--) {
          word=(word<<1)|(text.charCodeAt(i)-48);
          windows[i]=word;
        }
      }
      const last=q.length===1 ? (fixedStep || 1) : Math.min(maxGap,Math.floor((text.length-1)/(q.length-1)));
      let work=0;
      for(let step=fixedStep || 1;step<=last;step++) {
        const end=text.length-(q.length-1)*step;
        if(source.windows && step>1) {
          for(let pos=0;pos<end;pos+=32) {
            let mask=-1 >>> (32-Math.min(32,end-pos));
            for(let j=0;j<q.length && mask;j++) {
              const word=source.windows[pos+j*step];
              mask&=q[j]==='1'?word:~word;
              if(++work>=32768) { work=0; yield; }
            }
            if(mask) {
              const first=pos+31-Math.clz32(mask & -mask);
              return {ids:Array.from(q,(_,j)=>code(first+j*step)),step,route};
            }
          }
          continue;
        }
        const left=step===1 ? text.indexOf(q) : -1;
        const right=step===1 && both && reverse!==q ? text.indexOf(reverse) : -1;
        if(step===1 && left<0 && right<0) continue;
        const start=step>1 ? 0 : left<0 ? right : right<0 ? left : Math.min(left,right);
        for(let pos=start;pos<end;pos++) {
          if(++work>=16384) { work=0; yield; }
          let direct=true,backward=both && q!==reverse;
          for(let j=0;j<q.length && (direct||backward);j++) {
            const digit=text[pos+j*step];
            direct=direct && digit===q[j];
            backward=backward && digit===reverse[j];
          }
          if(!direct && !backward) continue;
          const ids=Array.from(q,(_,j)=>code(pos+j*step));
          if(!direct) ids.reverse();
          return {ids,step,route:route+(!direct?' · обратно':'')};
        }
      }
    }
    const pairModes=[['odd','Неч','Нечётные','Первая змейка идёт по нечётным линиям. При нахлёсте читает и середины чётных.'],
      ['even','Чёт','Чётные','Вторая змейка идёт по чётным линиям. При нахлёсте читает и середины нечётных.']];
    function* sourcesFor(mode) {
      if(scope==='diagonals') {
        yield* diagonals(mode,false);
        return;
      }
      if(mode==='scale') {
        yield* team.scale.scaleSources('both');
        yield* team.scale.scaleSources('diagonals');
        return;
      }
      if(mode==='odd' || mode==='even') {
        yield snakePath(byColumn,fromRight,reverseY,center?'center':edges?'edges':'plain',mode==='odd'?1:2,overlap);
        return;
      }
      if(['x','y','dr','dl'].includes(mode)) {
        yield* searchSources('grid',mode);
        return;
      }
      if(mode==='word' || mode==='parity') {
        yield* searchSources(mode,'both');
        return;
      }
      // The five snake columns cover all 120 paths (3 × 8 and 2 × 48).
      const group=mode.startsWith('odd')?1:mode.startsWith('even')?2:0;
      const styles=group ? ['plain','edges','center'] : [mode];
      for(const shared of group ? [false,true] : [false])
        for(const up of [false,true]) for(const columns of [false,true])
          for(const right of [false,true]) for(const style of styles)
            yield snakePath(columns,right,up,style,group,shared);
    }
    function runMatrix(lines,fixedStep=0) {
      const modes=scope==='diagonals' ? diagonalModes : scope==='pair' ? pairModes
        : team.scale.hasScaleBits() ? [scaleMode,...modesToCheck] : modesToCheck;
      const head=document.createElement('div');
      head.className='ls-match-row ls-match-head';
      head.innerHTML='<span>Строка</span>';
      lineResults.style.setProperty('--search-cols',modes.length);
      for(const [,short,title,help] of modes) {
        const label=document.createElement('span');
        label.textContent=short;
        label.title=title+' — '+help;
        label.setAttribute('aria-label',label.title);
        head.append(label);
      }
      lineResults.append(head);
      const unique=new Map();
      for(const row of lines) {
        const box=document.createElement('div');
        box.className='ls-match-row';
        box.style.setProperty('--i',row.index);
        box.style.setProperty('--match',row.color);
        const word=document.createElement('span');
        printPattern(word,row);
        box.append(word);
        row.buttons={};
        const valid=!row.issue;
        for(const [mode,,title] of modes) {
          const btn=document.createElement('button');
          btn.type='button';
          btn.disabled=true;
          btn.title=valid?title+' · поиск':row.issue;
          row.buttons[mode]=btn;
          box.append(btn);
        }
        lineResults.append(box);
        if(!valid) continue;
        if(!unique.has(row.q)) unique.set(row.q,[]);
        unique.get(row.q).push(row);
      }
      function record(row,mode,name,match) {
        const button=row.buttons[mode];
        const info=(fixedStep?'':name+' · ')+match.route+' · шаг '+match.step+' · начало №'+owner(match.ids[0]);
        const entry={...match,mode,button,info,color:row.color};
        registerHit(entry);
        button.disabled=false;
        button.title=info+'\nНажмите, чтобы перейти к совпадению.';
        button.setAttribute('aria-label',row.q+' · '+info);
      }
      function* column(mode,short,name) {
        const pending=new Set(unique.values());
        if(!pending.size) return;
        const maxGap=fixedStep || (mode==='parity'?2:Number(gapInput.max));
        let batch=0;
        for(const source of sourcesFor(mode)) {
          for(const rows of pending) {
            const match=yield* firstMatch(source,rows[0],maxGap,fixedStep);
            if(match) {
              for(const row of rows) record(row,mode,name,match);
              pending.delete(rows);
              // Stop here, before asking for another lane or snake.
              if(!pending.size) return;
            }
            if(++batch===256) { batch=0; yield; }
          }
        }
        for(const rows of pending) for(const row of rows) {
          const btn=row.buttons[mode];
          btn.title=name+' · не найдено';
        }
      }
      const jobs=modes.map(args=>column(...args));
      let previous=-1;
      function advance() {
        searchTimer=0;
        if(!board.isConnected || searchBox.hidden) return;
        const until=performance.now()+9;
        do {
          const task=jobs.shift();
          if(!task.next().done) jobs.push(task);
        } while(jobs.length && performance.now()<until);
        result.textContent=hits.length+' / '+(lines.length*modes.length)+(jobs.length?' …':'');
        result.title='Совпадений в таблице'+(jobs.length?' · поиск продолжается':'');
        if(previous!==hits.length) {
          previous=hits.length;
          highlightCurrent();
          paint();
        }
        if(jobs.length) searchTimer=setTimeout(advance,0);
      }
      advance();
    }
    function highlightCurrent(scroll=true) {
      const current=hoveredHit || hits[hit];
      matchInfo.hidden=!searchBox.hasAttribute('data-matrix') || !hits.length;
      matchInfo.textContent=current?.info || '';
      if(bitPane) {
        const onScale=hoveredHit ? hoveredHit.mode==='scale' : scope==='scale' || scope==='all';
        team.search(hoveredHit ? noMatches : markedNumbers,current,searchActive,hoveredHit ? noMatches : markedScale,
          searchActive && team.scale.hasScaleBits() && onScale);
        topView.highlight(hoveredHit ? noMatches : markedBits,current);
      }
      back.disabled=nextHit.disabled=hits.length<2;
      const item=current?.button;
      if(currentButton!==item) {
        currentButton?.removeAttribute('aria-current');
        item?.setAttribute('aria-current','true');
        currentButton=item;
      }
      if(scroll && !hoveredHit && item && !searchBox.hasAttribute('data-aligned')) {
        const y=item.offsetTop;
        const sticky=lineResults.querySelector('.ls-match-head')?.offsetHeight || 0;
        if(y<lineResults.scrollTop+sticky) lineResults.scrollTop=y-sticky;
        else if(y+item.offsetHeight>lineResults.scrollTop+lineResults.clientHeight)
          lineResults.scrollTop=y+item.offsetHeight-lineResults.clientHeight;
      }
    }
    function findAll() {
      if(!bitPane) return;
      clearTimeout(searchTimer);
      searchTimer=0;
      hits=[]; hit=0; hoveredHit=null; markedBits.clear(); markedNumbers.clear(); markedScale.clear();
      const canSearchScale=team.scale.hasScaleBits();
      searchBox.querySelector('[data-scope="scale"]').disabled=!canSearchScale;
      if(scope==='scale' && !canSearchScale) scope='grid';
      skipButton.setAttribute('aria-pressed',String(skipFirst));
      const matrix=scope==='all' || scope==='pair' || scope==='diagonals';
      searchBox.toggleAttribute('data-matrix',matrix);
      searchBox.toggleAttribute('data-pair',scope==='pair');
      searchBox.toggleAttribute('data-diagonals',scope==='diagonals');
      diagonalButton.setAttribute('aria-pressed',String(!searchBox.hidden && scope==='diagonals'));
      team.measure?.();
      gapInput.parentElement.hidden=scope==='all';
      result.title='';
      lineResults.replaceChildren();
      if(searchBox.hidden) { searchActive=false; highlightCurrent(); return; }
      for(const b of scopes) b.setAttribute('aria-pressed',String(b.dataset.scope===scope));
      searchBox.querySelector('[data-axes]').hidden=scope!=='grid' && scope!=='scale';
      searchBox.querySelector('[data-snake-options]').hidden=scope!=='snake' && scope!=='pair';
      overlapButton.hidden=scope!=='pair';
      overlapButton.setAttribute('aria-pressed',String(overlap));
      reverseButton.setAttribute('aria-pressed',String(reverseY));
      reverseButton.textContent=reverseY?'Снизу ↑':'Сверху ↓';
      centerButton.setAttribute('aria-pressed',String(center));
      for(const b of traces) b.setAttribute('aria-pressed',String((b.dataset.trace==='columns')===byColumn));
      for(const b of sides) b.setAttribute('aria-pressed',String((b.dataset.side==='right')===fromRight));
      edgeButton.setAttribute('aria-pressed',String(edges));
      for(const b of axes) b.setAttribute('aria-pressed',String(b.dataset.axis===axis));
      const gap=clamp(Math.trunc(gapInput.valueAsNumber)||1,1,65536);
      const lines=pattern.value.split(/\r?\n/).map((text,index)=>{
        const raw=text.replace(/\s/g,'');
        const invalid=/[^01]/.test(raw);
        const q=skipFirst ? raw.slice(1) : raw;
        const issue=invalid?'Только 0 и 1':!q?'После пропуска первого бита строка пуста':'';
        return {q,raw,index,invalid,issue,reverse:[...q].reverse().join(''),color:'hsl('+index*137.508+'deg 88% 73%)'};
      }).filter(row=>row.raw);
      searchActive=lines.some(row=>!row.issue);
      highlightCurrent();
      if(!lines.length) { result.textContent='По одной в строке'; return; }
      if(needsGrid() && !projectBits()) { result.textContent='Включите «Биты»'; return; }

      if(matrix) { runMatrix(lines,scope==='all'?0:gap); return; }

      // Prefer the earliest number, even for grid lanes completed out of order.
      // Low five bits encode the displayed digit within its own stack.
      function scan(text,code,both=false) {
        for(const row of lines) {
          if(row.issue) continue;
          const {q,reverse}=row, limit=text.length-(q.length-1)*gap;
          if(limit<=0 || (row.ids && owner(row.ids[0])<=owner(code(0)))) continue;
          let best=limit;
          if(q.length===1) {
            const pos=text.indexOf(q);
            if(pos!==-1) best=pos;
          } else {
            // Test each phase and retain the earliest start, not the first phase.
            for(let phase=0;phase<Math.min(gap,best);phase++) {
              let lane=gap===1?text:'';
              if(gap>1) for(let j=phase;j<text.length;j+=gap) lane+=text[j];
              const pos=lane.indexOf(q);
              if(pos!==-1) best=Math.min(best,phase+pos*gap);
              if(both && reverse!==q) {
                const rev=lane.indexOf(reverse);
                if(rev!==-1) best=Math.min(best,phase+rev*gap);
              }
            }
          }
          if(best<limit && (!row.ids || owner(code(best))<owner(row.ids[0])))
            row.ids=Array.from(q,(_,j)=>code(best+j*gap));
        }
      }
      for(const source of searchSources(scope,axis))
        scan(source.text,source.code,source.both);
      for(const row of lines) {
        const btn=document.createElement('button');
        btn.type='button';
        printPattern(btn,row);
        btn.style.setProperty('--i',row.index);
        if(!row.issue) btn.title+=row.ids?' · Найдено':' · Не найдено';
        btn.setAttribute('aria-label',btn.title);
        btn.disabled=!row.ids;
        btn.style.setProperty('--match',row.color);
        lineResults.append(btn);
        if(!row.ids) continue;
        row.button=btn;
        row.mode=scope;
        registerHit(row);
      }
      result.textContent='Найдено '+hits.length+' / '+lines.length;
      highlightCurrent();
    }
    let externalHit=null;
    function paintStep(cell,i) {
      const match=externalHit?.numbers.has(i) ? externalHit : markedNumbers.get(i);
      lightMatch(cell,match,externalHit);
    }
    function paintSearch(cell,i) {
      if(onePane) return;
      if(cell.stepRow) for(const digit of cell.stepRow.cells) paintStep(digit,Number(digit.dataset.n));
      const current=bitPane ? hoveredHit || hits[hit] : externalHit;
      if(primary && (externalScale || cell.hasAttribute('data-scale-search'))) {
        cell.toggleAttribute('data-scale-search',!!externalScale);
        for(const node of cell.parentElement.querySelectorAll('[data-scale-id]')) {
          const id=Number(node.dataset.scaleId);
          lightMatch(node,externalScale && (current?.bitSet.has(id) ? current : externalScale.get(id)),current);
        }
        if(externalScale) return;
      }
      const match=current?.numbers.has(i) ? current : !hoveredHit && markedNumbers.get(i);
      if(align && !bitPane) for(const square of cell.parentElement.querySelectorAll('.ls-packed-cell')) {
        const source=Number(square.dataset.n);
        lightMatch(square,current?.numbers.has(source) ? current : markedNumbers.get(source),current);
      }
      if(!(bitPane && movedGrid()) && !match && !cell.hasAttribute('data-hit')) return;
      lightMatch(cell,match,current);
      if(accumulate || unitPane || swinging()) {
        for(const run of cell.parentElement.querySelectorAll('.ls-ones-run')) lightMatch(run,match,current);
      }
      if(!bitPane) return;
      const stack=cell.parentElement.querySelector('.ls-bit-stack');
      if(!stack) return;
      for(let j=0;j<stack.children.length;j++) {
        const id=movedGrid() ? Number(stack.children[j].dataset.code) : i*32+j;
        lightMatch(stack.children[j],current?.bitSet.has(id)?current:!hoveredHit && markedBits.get(id),current);
      }
    }
    function showHit(delta=0) {
      if(!hits.length) { paint(); return; }
      hit=(hit+delta+hits.length)%hits.length;
      highlightCurrent();
      const code=hits[hit].ids[0],i=owner(code);
      if(hits[hit].mode==='scale') {
        team.showScale?.();
        const target=team.scale.revealScale(i,code);
        team.jump(team.scale.board,target);
        return;
      }
      if(align && projectBits()) {
        const moved=manual.position(code);
        const source=moved?.i ?? (lift && code<paddingBase ? i-(code&31) : i);
        const target=sections[bandOf(source)]?.aligned?.locate(code);
        if(!target) return;
        reveal(target.i,false,target.p,true);
        team.jump(board,target.i);
        return;
      }
      if(code>=paddingBase) {
        reveal(i,false,code&255,true);
        team.jump(board,i);
        return;
      }
      const moved=manual.position(code);
      if(moved) {
        reveal(moved.i,false,moved.p,true);
        team.jump(board,moved.i);
        return;
      }
      const row=projectBits() ? stackInfo(i).start+(code&31) : null;
      let column=i;
      if(lift && row!==null) column=i-(code&31);
      else if(funnel && row!==null) {
        const lane=sections[bandOf(i)].lanes.find(([r])=>r===row)[1];
        column=lane.first+lane.ids.indexOf(code);
      }
      reveal(column,false,row);
      team.jump(board,lift ? column : i);
    }
    function searchNow() {
      findAll();
      if(searchBox.hasAttribute('data-matrix') || searchBox.hasAttribute('data-aligned')) paint();
      else showHit();
      if(query?.has('search')) {
        const url=new URL(location.href);
        if(searchBox.hidden) {
          for(const name of ['search','scope','axis','gap','side','edges','trace','overlap','center','reverseY']) url.searchParams.delete(name);
        } else {
          url.searchParams.set('search',pattern.value);
          url.searchParams.set('scope',scope);
          url.searchParams.set('axis',axis);
          url.searchParams.set('trace',byColumn?'columns':'rows');
          url.searchParams.set('side',fromRight?'right':'left');
          url.searchParams.set('edges',edges?'1':'0');
          url.searchParams.set('center',center?'1':'0');
          url.searchParams.set('overlap',overlap?'1':'0');
          url.searchParams.set('reverseY',reverseY?'1':'0');
          url.searchParams.set('gap',gapInput.value);
        }
        try { history.replaceState(history.state,'',url); } catch {}
      }
    }
    function toggleSearch(open) {
      if(!open && searchBox.parentElement.hasAttribute('data-full'))
        searchBox.querySelector('[data-search-expand]').click();
      searchBox.hidden=!open;
      searchToggle.setAttribute('aria-expanded',String(open));
      layout();
      searchNow();
      if(open) pattern.focus({preventScroll:true});
      else searchToggle.focus({preventScroll:true});
    }
    searchToggle.onclick=()=>toggleSearch(searchBox.hidden);
    const pickerState=bitPane ? mountSequencePicker(pattern,searchNow,resume?.search.picker) : null;
    if(bitPane && !resume && !query?.has('search')) {
      pattern.value=MayatnikSequences.sierpinski(defaultSearchRows).join('\n');
      if(defaultSearch) {
        searchBox.hidden=false;
        searchToggle.setAttribute('aria-expanded','true');
      }
    }
    pattern.oninput=gapInput.oninput=searchNow;
    gapInput.onchange=()=>{ gapInput.value=clamp(Math.trunc(gapInput.valueAsNumber)||1,1,65536); searchNow(); };
    back.onclick=()=>showHit(-1);
    nextHit.onclick=()=>showHit(1);
    get('[data-clear-search]').onclick=()=>{ pattern.value=''; searchNow(); pattern.focus(); };
    function selectScope(nextScope) {
      if(nextScope==='diagonals' && scope!=='diagonals') gapInput.value=1;
      if(nextScope==='pair' && scope!=='pair') {
        byColumn=fromRight=reverseY=edges=false;
        center=overlap=true;
        gapInput.value=1;
      }
      if(nextScope==='scale') {
        team.showScale?.();
        if(scope!=='scale') gapInput.value=1;
      }
      scope=nextScope;
      if(needsGrid() && !projectBits()) binaryButton.click();
      if(searchBox.hidden) toggleSearch(true);
      else searchNow();
    }
    for(const b of scopes) b.onclick=()=>selectScope(b.dataset.scope);
    diagonalButton.onclick=()=>{
      if(!searchBox.hidden && scope==='diagonals') toggleSearch(false);
      else selectScope('diagonals');
    };
    for(const b of axes) b.onclick=()=>{axis=b.dataset.axis;searchNow();};
    for(const b of traces) b.onclick=()=>{
      byColumn=b.dataset.trace==='columns';
      if(byColumn) fromRight=false;
      searchNow();
    };
    for(const b of sides) b.onclick=()=>{fromRight=b.dataset.side==='right';searchNow();};
    edgeButton.onclick=()=>{edges=!edges;center=false;searchNow();};
    centerButton.onclick=()=>{center=!center;edges=false;searchNow();};
    reverseButton.onclick=()=>{reverseY=!reverseY;searchNow();};
    overlapButton.onclick=()=>{overlap=!overlap;searchNow();};
    searchBox.onkeydown=e=>{
      if(e.key==='Escape') { e.preventDefault();e.stopPropagation();toggleSearch(false); }
    };
    let expectedScroll=0;
    function metrics() {
      const max=vertical ? view.scrollHeight-view.clientHeight : view.scrollWidth-view.clientWidth;
      const limit=compact || !side ? 0 : Math.max(0,max)/side;
      const raw=vertical ? view.scrollTop : view.scrollLeft;
      return {side,limit,slot:limit ? (upward?max-raw:raw)/side : 0};
    }
    function scrollToSlot(slot) {
      if(!side || !sections.length) return;
      const {limit}=metrics();
      const at=Math.min(limit,slot);
      const px=(upward?limit-at:at)*side;
      if(vertical) view.scrollTop=px;
      else view.scrollLeft=px;
      expectedScroll=vertical ? view.scrollTop : view.scrollLeft;
      if(team.sizing && !compact) paint();
    }
    view.onscroll=()=>{
      if(board.hidden || compact) return;
      const pos=vertical?view.scrollTop:view.scrollLeft;
      if(pos!==expectedScroll) {
        expectedScroll=pos;
        team.fromPane?.(metrics().slot);
      }
      if(!animation) animation=requestAnimationFrame(()=>{animation=0;paint();});
    };
    if(resume) {
      const s=resume.search;
      scope=s.scope; axis=s.axis; fromRight=s.fromRight; edges=s.edges; byColumn=s.byColumn;
      reverseY=!!s.reverseY; center=!!s.center; overlap=s.overlap!==false;
      gapInput.value=s.gap;
      pattern.value=s.pattern;
      searchBox.hidden=!s.open;
      searchToggle.setAttribute('aria-expanded',String(s.open));
      go.value=resume.go;
      focus=resume.focus;
      edited=resume.edited;
      selectingLevels=resume.selectingLevels;
      initialized=resume.selection.length;
      for(let i=1;i<=initialized;i++) marked[i]=Number(resume.selection[i-1]);
    }
    resize(n);
    if(resume && (sections.length || (bitPane && scope==='scale' && !searchBox.hidden))) {
      if(!sections.length) findAll();
      hit=clamp(resume.search.hit,0,Math.max(0,hits.length-1));
      highlightCurrent();
      view.scrollLeft=resume.x;
      view.scrollTop=resume.y;
      board.scrollTop=resume.boardY;
      lineResults.scrollTop=resume.listY;
      paint();
    } else if(bitPane && query?.has('search')) {
      pattern.value=query.get('search');
      toggleSearch(true);
    }
    if(!editor) {
      const rememberTab=()=>{
        try {
          sessionStorage.setItem(sessionKey,JSON.stringify({
            url:location.href,settings:settings(),manual:manual?.snapshot(),edited,selectingLevels,focus,go:go.value,
            selection:marked.subarray(1,initialized+1).join(''),
            x:view.scrollLeft,y:view.scrollTop,boardY:board.scrollTop,listY:lineResults.scrollTop,
            search:{open:!searchBox.hidden,skipFirst,colorHits,pattern:pattern.value,picker:pickerState?.(),gap:gapInput.value,scope,axis,
              fromRight,edges,byColumn,reverseY,center,overlap,hit}
          }));
        } catch {}
      };
      window.addEventListener('pagehide',rememberTab);
      document.addEventListener('visibilitychange',()=>{ if(document.hidden) rememberTab(); });
    }
    const observer=new ResizeObserver(layout);
    observer.observe(view);
    window.addEventListener('resize',layout);
    if(editor) host.addEventListener('close',()=>{
      window.removeEventListener('resize',layout);
      observer.disconnect();
      if(dimensionFrame) cancelAnimationFrame(dimensionFrame);
      clearTimeout(searchTimer);
      if(animation) cancelAnimationFrame(animation);
      if(drag) clearInterval(drag.timer);
      if(primary) host.remove();
    },{once:true});
    return {
      board,name,settings,layout,sizeBox,viewBox,jumpBox,searchBox,searchToggle,toggleSearch,setStage,topRestore:topView?.restore,
      maxStage,excelRow:i=>rowOf[i],setDepthCount:value=>resize(value),
      setTraceProgress(tick,traceCycle) {
        if(traceTick===tick && cycle===traceCycle) return;
        const previousRing=rotating();
        const redraw=previousRing || traceTick===1 || tick===1;
        traceTick=tick;
        cycle=traceCycle;
        board.toggleAttribute('data-ring',rotating());
        board.toggleAttribute('data-trace-progress',tick!==null);
        board.style.setProperty('--trace-cells',Math.max(1,tick || 0));
        if(ones && (align || previousRing!==rotating())) layout();
        else if(ones && (redraw || rotating())) {
          paint();
        }
      },
      enableExcel() {
        if(drag || display==='excel') return;
        display='excel';
        stage=0;
        showStair=false;
        resize(n,true);
        save();
      },
      lockView(enable,openAll) {
        for(const control of board.querySelectorAll('[data-bands]:not([data-bands="single"]),[data-step],[data-step-range]'))
          control.disabled=enable;
        for(const button of directions) if(button.dataset.direction==='horizontal') button.disabled=enable;
        if(!enable) return;
        if(openAll && bitPane) binary=true;
        if(openAll && onePane) ones=true;
        vertical=true;
        mode='single';
        showDirection();
        resize(n,true);
      },
      setView(state) {
        if(n===state.n && height===state.h && fit.checked===state.fit &&
            vertical===state.vertical && upward===state.upward) return;
        const sameRows=n===state.n && vertical===state.vertical && upward===state.upward;
        height=state.h;
        fit.checked=state.fit;
        if(sameRows) { layout(); return; }
        vertical=state.vertical;
        upward=state.upward;
        showDirection();
        resize(state.n,true);
      },
      metrics,scrollToSlot,field:get('.ls-field'),dragging:()=>!!drag || !!manual?.dragging(),
      overflowsWidth:()=>!compact && view.scrollWidth>view.clientWidth,
      singleBand:()=>bands===1,
      autoSide:()=>autoSide,
      rowGeometry() {
        const head=labels.offsetHeight;
        const edge=view.getBoundingClientRect().top+view.clientTop+head;
        const bounds=plane.getBoundingClientRect();
        return {side,top:head+view.clientTop,room:Math.max(0,view.clientHeight-head),
          origin:(upward?bounds.bottom:bounds.top)-edge};
      },
      toggle:bitPane?binaryButton:onesButton,
      updateHighlights:highlightCurrent,
      receiveSelection(values,limit) {
        for(let i=1;i<=Math.min(n,limit);i++) mark(i,!!values[i]);
        dirtySelection=false;
        edited=true;
        refresh();
      },
      go(i,fromTop=false) {
        if(i>n) return;
        go.value=goRange.value=i;
        let row=null;
        if(fromTop && bitPane && sections.length) {
          let lo=Infinity,hi=-Infinity;
          eachGridBit(i,k=>{ lo=Math.min(lo,k); hi=Math.max(hi,k); });
          if(lo<=hi) row=(lo+hi)/2;
        }
        reveal(i,false,row,true);
      },
      sync(mode,nextStage,firstBit,source,traceStep=0,traceCycle=false) {
        const next=mode==='excel'?Math.min(maxStage(),nextStage):0;
        if(source) showColors(source.colors);
        if(unitPane && stage!==next) unitStep=0;
        const stairOn=source && !unitPane && source.stair;
        const changedCycle=parityPane && cycle!==traceCycle;
        if(parityPane) cycle=traceCycle;
        if(!cycle) traceStep=Math.min(traceStep,n);
        const followTrace=parityPane || (trailPane && swing && mode==='excel');
        if(!changedCycle && display===mode && stage===next && msb===firstBit && (!source || showStair===stairOn) &&
           (!followTrace || unitStep===traceStep)) return;
        if(followTrace) unitStep=traceStep;
        else if(trailPane) unitStep=0;
        if(source) showStair=stairOn;
        display=mode;
        stage=next;
        msb=firstBit;
        resize(n,true);
      },
      hasScaleBits,scaleSources,
      useScale() {
        if(scope==='scale') return;
        scope='scale';
        gapInput.value=1;
        if(!searchBox.hidden) searchNow();
      },
      refreshScaleSearch() {
        searchBox.querySelector('[data-scope="scale"]').disabled=!team.scale.hasScaleBits();
        if(searchBox.hidden || (scope!=='all' && scope!=='scale')) return;
        clearTimeout(searchTimer);
        searchTimer=setTimeout(()=>{ findAll(); paint(); },team.sizing?120:0);
      },
      revealScale(i,code) {
        const moved=sections[bandOf(i)]?.aligned?.locate(code);
        if(moved) {
          reveal(moved.i,false,moved.p,true);
          return moved.i;
        }
        reveal(i);
        const target=columns.get(i)?.parentElement.querySelector('[data-scale-id="'+code+'"]');
        if(target) {
          const box=target.getBoundingClientRect(), bounds=view.getBoundingClientRect();
          if(vertical && (box.left<bounds.left || box.right>bounds.right))
            view.scrollLeft+=box.left-bounds.left-(bounds.width-box.width)/2;
          if(!vertical && (box.top<bounds.top || box.bottom>bounds.bottom))
            view.scrollTop+=box.top-bounds.top-(bounds.height-box.height)/2;
        }
        return i;
      },
      highlight(matches,current,scaleHits,scaleSearch) {
        externalScale=primary && scaleSearch ? scaleHits : null;
        externalHit=current;
        markedNumbers.clear();
        for(const [i,match] of matches) if(i<=n) markedNumbers.set(i,match);
        if(stepPreview) paintStep(stepPreview.movingCell,currentStep);
        for(const [i,cell] of columns) {
          if(cell.parentElement.tinyStrip) cell.parentElement.tinyStrip.paint();
          else paintSearch(cell,i);
        }
      }
    };
  }

  window.RhombLevelScale={
    spiralRing,spiralPoint,snakeAxis,moveCount,centerValue,snakeBend,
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
  const depthPage=document.getElementById('excel-3d-page');
  if(depthPage)mountDepthPage(depthPage);
  else if(page){
    const query=new URLSearchParams(location.search);
    if(query.get('excel3d')==='1'){
      const url=depthPageUrl('excel-3d.html');
      if(!query.has('excelMode'))url.searchParams.set('excelMode',query.has('excelTurn')?'chain':query.get('twist')==='1'?'twist':'xz');
      location.replace(url);
    }else mount(page);
  }
})();
