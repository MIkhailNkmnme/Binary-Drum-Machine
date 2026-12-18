// Reassemble the two parity squares using only integer coordinates.
function createTriangleFold(dialog,squares,n,put,save,readShot) {
  const m=n-1, side=2*m+1, total=n*n+m*m;
  const fields=dialog.querySelector('.two-fields');
  const nav=document.createElement('div');
  nav.className='choices fold-nav';
  nav.innerHTML=`
    <button id="foldPair">Два квадрата</button>
    <button id="foldDiamond">Общий ромб</button>
    <button id="foldSquare">Квадрат</button>
    <button id="foldSplit">Разборка ↔ Сборка</button>
    <button id="foldRepeat" title="Разделить весь квадрат вместе с поясами на боковые фазы">Фазы от фаз</button>`;
  const panel=document.createElement('div');
  panel.className='fold-panel';
  panel.hidden=true;
  panel.innerHTML=`
    <div class="fold-plane">
      <div class="fold-picture">
        <canvas id="foldMap" aria-label="Сборка треугольников"></canvas>
        <svg viewBox="0 0 2 2" aria-hidden="true">
          <path d="M1 0L2 1L1 2L0 1Z M0 1H2 M1 0V2"/>
          <path id="foldCross" d="M.5 .5L1.5 1.5 M1.5 .5L.5 1.5"/>
        </svg>
      </div>
    </div>
    <div class="fold-controls">
      <div class="fold-label">Разрез исходных квадратов</div>
      <div class="choices">
        <button id="foldFour" title="По два треугольника из каждого квадрата">2 + 2</button>
        <button id="foldEight" title="По четыре треугольника из каждого квадрата">4 + 4</button>
      </div>
      <div class="fold-sources">${squares.map(({side},i)=>`
        <button title="Повернуть квадрат на 90° до разреза" id="foldTurn${i}">
          <canvas></canvas><span>${side} × ${side} ↻</span>
        </button>`).join('')}
      </div>
      <div class="fold-label">Углы квадрата</div>
      <div class="choices">
        <button id="foldMirror" title="Отразить через сторону ромба">Зеркало</button>
        <button id="foldHalf" title="Повернуть вокруг середины стороны ромба">Поворот 180°</button>
      </div>
      <div class="fold-label">Отразить четверть ромба</div>
      <div class="choices fold-flips">${['↖','↗','↘','↙'].map((s,i)=>`<button id="foldFlip${i}" title="Отразить ${['верхнюю левую','верхнюю правую','нижнюю правую','нижнюю левую'][i]} четверть">${s}</button>`).join('')}</div>
      <div class="choices">
        <button id="foldFit" title="Перебрать 256 вариантов поворота и отражения на этом снимке">Подобрать</button>
        <span id="foldScore" title="Совпадения цвета соседних клеток вдоль двух внутренних осей ромба"></span>
      </div>
      <div class="fold-hint">Колесо — масштаб до цифр. Тяните рисунок мышью. Двойной щелчок — пуск или пауза. Отражение — кнопками со стрелками.</div>
      <div class="choices">
        <button id="foldReset">Сброс</button>
        <button id="foldPNG">PNG ↓</button>
      </div>
      <div id="foldCount"></div>
    </div>`;
  fields.before(nav,panel);
  const picture=$('foldMap'),wrap=picture.parentNode,plane=wrap.parentNode;
  const preview=squares.map((_,i)=>$('foldTurn'+i).querySelector('canvas'));
  const colors=new Uint32Array(total),output=new Uint32Array(side*side);
  const refs=new Int32Array(side*side);
  let mode='two',eight=false,half=false,swapped=false,flips=0,turns=[0,0],dirty=true;
  const active=(id,on)=>$(id).setAttribute('aria-pressed',String(on));

  // Directions are independent: left, top, right, bottom. Ordinary copies
  // exclude the centre line. Fractal bands use nearest source cells only.
  const directions=['Влево','Вверх','Вправо','Вниз'];
  const bar=document.createElement('div');
  bar.className='fold-extend choices';
  bar.innerHTML=`
    <div class="choices">${['←','↑','→','↓'].map((arrow,k)=>`<button id="extend${k}" title="${directions[k]}" aria-label="${directions[k]}">${arrow}</button>`).join('')}
      <button id="extendAll" title="Включить или убрать все четыре стороны">Все</button></div>
    <div class="choices">
      <button id="extendHalf" title="Приставить противоположные половины без средней оси">Половины</button>
      <button id="extendTree" title="Ряды уменьшенных копий исходного квадрата">Фрактал</button>
      <button id="extendPhases" title="Разложить клетки по остаткам координат без масштабирования">Фазы</button>
      <select id="extendLevel" aria-label="Уровни фрактала" title="Число рядов уменьшенных копий"></select>
    </div>
    <select id="ringSource" aria-label="Источник фаз">
      <option value="square">Из квадрата</option>
      <option value="raw">Из ромба</option>
      <option value="grid">Ромб в сетке</option>
    </select>
    <select id="gridAngle" aria-label="Поворот каждого ромба в сетке">
      <option value="0">Без поворота</option><option value="45">↻ 45° до углов</option>
      <option value="-45">↺ 45° до углов</option>
    </select>
    <span id="extendScore" title="Совпадение цвета на двух сторонах каждого стыка"></span>`;
  const info=document.createElement('div');
  info.id='ringInfo';
  info.innerHTML='<span id="ringSummary"></span><span id="ringDetail"></span>';
  const gridLines=document.createElementNS('http://www.w3.org/2000/svg','svg');
  gridLines.setAttribute('aria-hidden','true');
  gridLines.classList.add('ring-grid');
  const borders=document.createElementNS(gridLines.namespaceURI,'path');
  gridLines.append(borders);
  const outline=document.createElementNS(gridLines.namespaceURI,'path');
  const focus=gridLines.cloneNode(false);
  focus.classList.replace('ring-grid','phase-focus');
  focus.append(outline);
  wrap.append(gridLines,focus);
  const highlight=document.createElement('i');
  highlight.className='ring-highlight';highlight.hidden=true;
  wrap.append(highlight);
  const wings=document.createElement('div');
  wings.className='choices fold-wings';
  wings.innerHTML=`
    <button id="wing4" title="По две фазы слева и справа">4 фазы</button>
    <button id="wing16" title="По восемь фаз слева и справа">16 фаз</button>
    <button id="wingBoth" title="Рядом с центром по две фазы, снаружи ещё по восемь">4 + 16</button>
    <select id="wingPalette" aria-label="Палитра фаз">
      <option value="auto">Как в видео</option>
      <option value="original">Исходная</option>
      <option value="violet">Фиолетовая</option>
    </select>
    <button id="wingMono" aria-pressed="false" title="Обесцветить всю сборку. 0 — чёрный, 1 — белый">Ч/Б</button>
    <button id="wingSave">PNG ↓</button>`;
  nav.after(bar,wings,info);
  let wingStep='both',mono=false;
  const repeat=()=>mode==='fold-repeat';
  const violet=()=>$('wingPalette').value==='violet' || ($('wingPalette').value==='auto' && wingStep===4);
  $('wing4').onclick=()=>{wingStep=2;sync();};
  $('wing16').onclick=()=>{wingStep=4;sync();};
  $('wingBoth').onclick=()=>{wingStep='both';sync();};
  $('wingPalette').onchange=render;
  function setMono(value) {
    mono=value;
    active('wingMono',mono);
    $('wingPalette').disabled=mono;
    $('wingMono').title=mono?'Вернуть выбранную палитру':'Обесцветить всю сборку. 0 — чёрный, 1 — белый';
  }
  $('wingMono').onclick=()=>{setMono(!mono);render();};
  $('wingSave').onclick=()=>save(picture,'square-'+(wingStep==='both'?'4-16':wingStep**2)+(extension?.strip?.offset?'-x'+extension.strip.offset:'')+(mono?'-bw':violet()?'-violet':'-original'));
  $('foldRepeat').onclick=()=>show('fold-repeat');
  const levels=Math.log2(n);
  for(let i=1;i<=levels;i++) $('extendLevel').add(new Option('Ур. '+i,i));
  let sides=0,tree=false,level=3,extension=null,phased=false,rawSource=false,grid=false;
  const diagonal=['↙','↖','↗','↘'];
  const isDiamond=()=>mode==='fold-square' && phased && rawSource && !grid;
  const splitting=()=>mode==='split';
  const split=phaseSplitViewer({panel,wrap,picture,side,save,sync,render,show,digits:()=>camera.digits()});
  $('foldSplit').onclick=()=>{
    if(splitting())return;
    const belts=mode==='fold-square' && phased && sides;
    split.open(repeat()?'square-rings':mode==='fold'?'fold':isDiamond()?(sides?'diamond-rings':'raw'):
      belts?'square-rings':mode==='fold-square'?'square':'raw');
  };
  const camera=foldZoom(plane,wrap,picture,nav,()=>extension?.strip?.pixels??extension?.data??output,()=>extension?.background,()=>splitting()?split.guides:null,slide,positionStrip);
  const scroll=document.createElement('div');
  scroll.className='choices phase-scroll';
  scroll.hidden=true;
  scroll.innerHTML=`
    <button id="phaseLeft" title="К соседнему уровню слева" aria-label="Предыдущая полоса фаз">←</button>
    <input id="phaseScroll" type="range" aria-label="Прокрутка боковых фаз" value="0">
    <button id="phaseRight" title="К соседнему уровню справа" aria-label="Следующая полоса фаз">→</button>
    <button id="phaseCenter">Центр</button>`;
  panel.after(scroll);
  const range=$('phaseScroll'),farLines=borders.cloneNode(false);
  gridLines.append(farLines);
  let mapPixels=null;
  function positionStrip() {
    const e=extension,s=e?.strip;
    scroll.hidden=!s;
    plane.classList.toggle('with-strip',!!s);
    const shift=s?.offset||0;
    wrap.querySelector('svg').style.marginLeft=shift?(-100*shift/e.w)+'%':'';
    borders.setAttribute('transform','translate('+(-shift)+' 0)');
    farLines.setAttribute('transform',borders.getAttribute('transform'));
    farLines.setAttribute('d',s?s.lines(camera.scale):'');
    if(!s)return;
    range.min=s.min;range.max=s.max;range.value=shift;
    $('phaseLeft').disabled=shift===s.min;
    $('phaseRight').disabled=shift===s.max;
    $('phaseCenter').disabled=shift===0 && !plane.classList.contains('zoomed');
    const last=s.current();
    const size=last?Math.ceil(e.core.w/last.step):0;
    const detail=last?(shift<0?'Слева':'Справа')+' · Фаз '+fmt(Math.min(last.step,e.core.w)**2)+' · '+(size===1?'1 бит':
      Math.floor(e.core.w/last.step)+'–'+size+' клеток'):'Центр '+e.core.w+' × '+e.core.h+' · по 2 + 8 фаз с каждой стороны';
    range.setAttribute('aria-valuetext',detail);
    $('ringSummary').textContent=detail;
  }
  function scrollToOffset(value,dir=0) {
    const s=extension?.strip;
    if(!s)return;
    if(dir)s.advance(dir);else s.move(value);
    s.draw(picture,mapOn()?mapPixels:null);
    describeRing();positionStrip();camera.digits();
  }
  range.oninput=()=>scrollToOffset(+range.value);
  $('phaseLeft').onclick=()=>scrollToOffset(0,-1);
  $('phaseRight').onclick=()=>scrollToOffset(0,1);
  $('phaseCenter').onclick=()=>{camera.reset();scrollToOffset(0);};
  function slide(dx) {
    const s=extension?.strip;
    if(!s)return false;
    scrollToOffset(s.offset+dx/camera.scale);
    return true;
  }
  const mapButton=$('phaseMap');
  let mapRequested=false,mapped=null;
  const mapOn=()=>dialog.classList.contains('phase-map');
  const mapKey=document.createElement('div');
  mapKey.className='map-key';
  mapKey.innerHTML='<span>Основа</span><span>I</span><span>II</span><span>III</span><span>IV</span> <small>Оттенок показывает подфазу</small>';
  nav.after(mapKey);
  function updateMap(pair) {
    const allowed=pair || splitting() || !!extension?.tiles?.length;
    mapButton.hidden=!allowed;
    const enabled=allowed && mapRequested;
    dialog.classList.toggle('phase-map',enabled);
    active('phaseMap',enabled);
    $('twoLines').disabled=enabled;
    mapped=mapPixels=null;
  }
  mapButton.onclick=()=>{mapRequested=!mapRequested;sync();};
  const rawHint=document.createElement('div');
  rawHint.className='raw-hint';
  rawHint.textContent='В центре исходный снимок. Фазы примыкают к его наклонным сторонам. Колесо — масштаб, двойной щелчок — пуск или пауза.';
  panel.querySelector('.fold-controls').prepend(rawHint);
  function extensionControls() {
    const diamond=isDiamond();
    split.visible(splitting());
    dialog.classList.toggle('splitting',splitting());
    active('foldSplit',splitting());
    dialog.classList.toggle('raw-diamond',diamond);
    for(let i=0;i<4;i++) {
      const btn=$('extend'+i);
      btn.textContent=diamond?diagonal[i]:['←','↑','→','↓'][i];
      btn.title=diamond?['Слева снизу','Слева сверху','Справа сверху','Справа снизу'][i]:directions[i];
      btn.setAttribute('aria-label',btn.title);
    }
    dialog.classList.toggle('phase-square',repeat());
    wings.hidden=!repeat();
    active('foldRepeat',repeat());
    active('wing4',wingStep===2);active('wing16',wingStep===4);active('wingBoth',wingStep==='both');
    bar.hidden=mode!=='fold-square';
    for(let i=0;i<4;i++) active('extend'+i,!!(sides&(1<<i)));
    active('extendAll',sides===15);
    active('extendHalf',!tree&&!phased);
    active('extendPhases',phased);
    $('ringSource').hidden=bar.hidden || !phased;
    $('gridAngle').hidden=bar.hidden || !phased || !grid;
    $('ringSource').value=rawSource?(grid?'grid':'raw'):'square';
    outline.removeAttribute('d');
    info.hidden=!repeat() && (bar.hidden || !phased || !sides);
    highlight.hidden=true;
    const max=phased?4:levels;
    const menu=$('extendLevel');
    if(menu.options.length!==max) {
      menu.replaceChildren();
      for(let i=1;i<=max;i++) menu.add(new Option(phased?'До '+4**i:'Ур. '+i,i));
    }
    menu.setAttribute('aria-label',phased?'До какого числа фаз делить':'Уровни фрактала');
    menu.title=phased?'Каждый уровень делит каждую предыдущую фазу на четыре':'Число рядов уменьшенных копий';
    active('extendTree',tree);
    $('extendLevel').value=level;
    $('extendLevel').disabled=!tree&&!phased;
  }
  for(let i=0;i<4;i++) $('extend'+i).onclick=()=>{sides^=1<<i;sync();};
  $('extendAll').onclick=()=>{sides=sides===15?0:15;sync();};
  $('extendHalf').onclick=()=>{phased=tree=false;if(!sides)sides=4;sync();};
  $('extendTree').onclick=()=>{phased=false;tree=true;if(!sides)sides=15;sync();};
  $('extendPhases').onclick=()=>{tree=false;phased=true;if(!sides)sides=15;level=Math.min(4,level);sync();};
  $('gridAngle').onchange=sync;
  $('ringSource').onchange=e=>{grid=e.target.value==='grid';rawSource=grid || e.target.value==='raw';sync();};
  $('extendLevel').onchange=e=>{level=Number(e.target.value);sync();};

  function geometry() {
    if(splitting())return split.geometry();
    if(repeat()) {
      const key='repeat/'+wingStep;
      if(extension?.key===key) return extension;
      const e=phaseSquare(side,4,wingStep);
      if(wingStep==='both') e.strip=phaseStrip(e);
      return Object.assign(e,{key});
    }
    if(mode!=='fold-square') return null;
    if(isDiamond()) {
      const key='diamond/'+sides+'/'+level;
      if(extension?.key===key) return extension;
      return {...diamondRings(side,sides,sides?level:0),key};
    }
    if(!sides) return null;
    if(phased) {
      const angle=grid?Number($('gridAngle').value):0;
      const key='phases/'+sides+'/'+level+'/'+angle;
      if(extension?.key===key) return extension;
      const rings=phaseRings(side,sides,level);
      return {...(angle?turnPhaseGrid(rings,side,angle):rings),key};
    }
    const d=tree ? side+1-((side+1)>>level) : m;
    const l=sides&1?d:0,t=sides&2?d:0;
    const w=side+l+(sides&4?d:0), h=side+t+(sides&8?d:0);
    const key=[sides,tree,level].join('/');
    if(extension?.key===key) return extension;
    const index=new Uint32Array(w*h);
    // Reuse the coordinate map for playback. The axis of the central
    // square is never shifted, even when the number of bands changes.
    const tiles=[];
    if(tree) for(let i=1;i<=level;i++) {
      const len=(side+1)>>i;
      const coords=Uint16Array.from({length:len},(_,v)=>Math.round(v*(side-1)/(len-1)));
      tiles.push({len,coords,end:side+1-len});
    }
    for(let y=-t,p=0;y<h-t;y++) for(let x=-l;x<w-l;x++,p++) {
      const dist=Math.max(-x,-y,x-side+1,y-side+1);
      if(dist<=0) index[p]=y*side+x;
      else if(!tree) index[p]=((y+side)%side)*side+(x+side)%side;
      else {
        let a=0;
        while(dist>tiles[a].end) a++;
        const {len,coords}=tiles[a];
        const u=x>=side?x-side:x,v=y>=side?y-side:y;
        index[p]=coords[(v+side+1)%len]*side+coords[(u+side+1)%len];
      }
    }
    return {l,t,w,h,index,key,data:new Uint32Array(w*h)};
  }

  function describeRing() {
    outline.removeAttribute('d');
    highlight.hidden=true;
    $('ringDetail').textContent=extension?.strip?'Тяните вбок до одного бита · Shift + колесо для прокрутки':'Наведите на фрагмент или коснитесь его, чтобы узнать фазу.';
  }
  function inspectTile(x,y) {
    const e=extension;
    if(e.diamond) {
      const u=x-e.l-y+e.t+m,v=x-e.l+y-e.t-m;
      const tile=e.tiles.find(a=>u>=a.U && u<a.U+a.du && v>=a.V && v<a.V+a.dv);
      if(!tile) {describeRing();return false;}
      $('ringDetail').textContent=tile.step**2+(tile.step===2?' фазы · ':' фаз · ')+tile.path+' · шаг '+tile.step+
        ' · начало ('+tile.a+', '+tile.b+')'+(tile.trim?' · повтор без одной диагонали':'');
      outline.setAttribute('d',tile.pathD);
      return true;
    }
    const shift=e.strip?.offset||0;
    x+=shift;
    const tile=e.strip?.locate(x,y)??e.tiles.find(a=>x>=a.x && x<a.x+a.w && y>=a.y && y<a.y+a.h);
    if(!tile) {describeRing();return false;}
    $('ringDetail').textContent=(tile.wing?'Весь квадрат · ':e.core?'Пояс · ':'')+fmt(tile.wing?Math.min(tile.step,e.core.w)**2:tile.step**2)+(tile.step===2?' фазы · ':tile.wing && tile.step>e.core.w?' фаза · ':' фаз · ')+tile.path+' · '+tile.w+' × '+tile.h+
      ' · шаг '+tile.step+' · начало ('+tile.a+', '+tile.b+')';
    Object.assign(highlight.style,{left:100*(tile.x-shift)/e.w+'%',top:100*tile.y/e.h+'%',
      width:100*tile.w/e.w+'%',height:100*tile.h/e.h+'%'});
    highlight.hidden=false;
    return true;
  }
  picture.onpointermove=event=>{
    if(!extension?.tiles || event.pointerType==='touch') return;
    const box=picture.getBoundingClientRect();
    inspectTile(Math.floor((event.clientX-box.left)*extension.w/box.width),
      Math.floor((event.clientY-box.top)*extension.h/box.height));
  };
  picture.onpointerleave=event=>{
    if(extension?.tiles && event.pointerType!=='touch') describeRing();
  };
  // Measure exactly the same neighbours as the first band of «Фрактал».
  // Outside the source diamond there is no cell. Do not score it as zero.
  function compareEdges(e) {
    let count=0,copyBits=0,phaseBits=0,copyColors=0,phaseColors=0,empty=0;
    const bit=p=>!!(p&0x808080);
    function pair(i,j,k) {
      const center=output[i],copy=output[j],phase=e.data[k];
      count++;
      copyColors+=Number(center===copy);
      copyBits+=Number(bit(center)===bit(copy));
      if(!phase) {empty++;return;}
      phaseColors+=Number(center===phase);
      phaseBits+=Number(bit(center)===bit(phase));
    }
    for(let i=0;i<side;i++) {
      const j=Math.round(i%n*(side-1)/(n-1));
      const row=(e.t+i)*e.w+e.l,col=e.t*e.w+e.l+i;
      if(sides&1) pair(i*side,j*side+side-1,row-1);
      if(sides&2) pair(i,(side-1)*side+j,col-e.w);
      if(sides&4) pair(i*side+side-1,j*side,row+side);
      if(sides&8) pair((side-1)*side+i,j,col+side*e.w);
    }
    $('ringSummary').textContent='Из '+fmt(count)+' пар · цвет / бит · Фазы '+fmt(phaseColors)+' / '+fmt(phaseBits)+
      ' · Фрактал '+fmt(copyColors)+' / '+fmt(copyBits)+(empty?' · пусто '+fmt(empty):'');
  }

  function paintDiamond(e) {
    const pixels=readShot();
    if(!pixels) return;
    for(let i=0;i<e.index.length;i++) e.data[i]=e.index[i]<0?0:pixels[e.index[i]];
    put(picture,e.w,e.h,e.data);
    // Every non-corner cell on the outside touches two centre cells.
    let colors=0,bits=0,count=0;
    const scores=[];
    for(let k=0;k<4;k++) if(sides&(1<<k)) {
      const edge=k<2?0:side-1,outer=k<2?-1:side;
      const cell=(a,b)=>e.data[k%2?e.at(b,a):e.at(a,b)];
      let same=0;
      for(let j=1;j<side;j+=2) {
        const p=cell(outer,j);
        for(const offset of [-1,1]) {
          const q=cell(edge,j+offset);
          same+=Number(p===q);
          bits+=Number(!!(p&0x808080)===!!(q&0x808080));
          count++;
        }
      }
      scores.push(diagonal[k]+same);colors+=same;
    }
    $('extendScore').textContent=sides?'Стык '+scores.join(' · ')+' из '+(side-1):'Исходный ромб';
    $('ringSummary').textContent='Стык с центром · '+fmt(count)+' пар · цвет '+fmt(colors)+' · бит '+fmt(bits);
  }

  function paintExpansion() {
    const e=extension;
    if(e) {
      const pixels=phased && rawSource ? readShot()??output : output;
      for(let i=0;i<e.index.length;i++) e.data[i]=pixels[e.index[i]];
      if(pixels!==output) for(let y=0;y<side;y++)
        e.data.set(output.subarray(y*side,(y+1)*side),(y+e.t)*e.w+e.l);
      put(picture,e.w,e.h,e.data);
    } else put(picture,side,side,output);
    if(mode!=='fold-square') return;
    const scores=[];
    if(e && (tree||phased)) {
      const first=e.t*e.w+e.l,last=first+(side-1)*(e.w+1);
      const edges=[[first,e.w,-1],[first,1,-e.w],[last,-e.w,1],[last,-1,e.w]];
      for(let k=0;k<4;k++) if(sides&(1<<k)) {
        const [a,step,off]=edges[k];
        let same=0;
        for(let i=0,p=a;i<side;i++,p+=step) same+=Number(e.data[p]===e.data[p+off]);
        scores.push(['←','↑','→','↓'][k]+same);
      }
    } else {
      let h=0,v=0;
      for(let i=0;i<side;i++) {
        h+=Number(output[i*side]===output[i*side+side-1]);
        v+=Number(output[i]===output[(side-1)*side+i]);
      }
      scores.push('↔ '+h,'↕ '+v);
    }
    if(e && phased) compareEdges(e);
    $('extendScore').textContent=(e&&(tree||phased)?'Стык ':'Края ')+scores.join(' · ')+' из '+side;
  }

  // The centre row belongs to the top and the centre column to the left.
  // Thus the four triangle legs have lengths n, n-1, n-2 and n-1.
  // Local coordinates u,v measure distances from the right angle.
  function source(q,u,v) {
    if(flips & (1<<q)) [u,v]=[v,u];
    if(eight) {
      // Exchange equal half-triangles. The +/-1 assigns the diagonal once.
      if(q===0 && u<v) {q=3;v--;}
      else if(q===3 && u<=v) {q=0;v++;}
      else if(q===2 && u>=v) {q=1;u++;}
      else if(q===1 && u>v) {q=2;u--;}
    }
    const k=Number(q>=2),last=m-k;
    if(q===1 || q===2) {u=last-u;v=last-v;}
    return (k?n*n:0)+v*(last+1)+u;
  }
  function quarter(x,y) {return y<=m?(x<=m?0:1):(x<=m?3:2);}
  // The shared diagonals stay with the top and bottom sectors. This
  // half-turn is its own inverse, so a second swap restores every cell.
  function swappedSide(x,y) {
    return swapped && Math.abs(x-m)>Math.abs(y-m);
  }
  function sourceAt(x,y) {
    if(swappedSide(x,y)) {x=2*m-x;y=2*m-y;}
    const dx=x-m,dy=y-m;
    return source(quarter(x,y),dx>0?dx-1:-dx,dy>0?dy-1:-dy);
  }
  // Compare adjacent colours across the two internal axes of the diamond.
  // Only the edges inside the original diamond participate in the search.
  function axes(sample) {
    let count=0;
    for(let i=1;i<side-1;i++) {
      if(sample(i,m)===sample(i,m+1)) count++;
      if(sample(m,i)===sample(m+1,i)) count++;
    }
    return count;
  }
  function rotateIndex(s,x,y,angle) {
    const last=s-1;
    return angle===1?(last-x)*s+y:angle===2?(last-y)*s+last-x:angle===3?x*s+last-y:y*s+x;
  }
  function fit() {
    const sample=(x,y)=>{
      const index=sourceAt(x,y);
      const k=Number(index>=n*n),offset=k?index-n*n:index,s=n-k;
      return squares[k].data[rotateIndex(s,offset%s,Math.floor(offset/s),turns[k])];
    };
    let score=axes(sample),bestTurns=turns,bestFlips=flips;
    for(let a=0;a<4;a++) for(let b=0;b<4;b++) {
      turns=[a,b];
      for(flips=0;flips<16;flips++) {
        const next=axes(sample);
        if(next>score) {score=next;bestTurns=turns;bestFlips=flips;}
      }
    }
    turns=bestTurns;flips=bestFlips;
    sync();
  }
  $('foldFit').onclick=fit;
  function plan() {
    if(extension?.diamond) {
      const e=extension;
      $('foldCount').textContent=e.w+' × '+e.h+' · Исходный ромб'+(sides?'\nФазы '+e.rings.map(r=>r.step**2).join(' → ')+
        '\n'+fmt(e.tiles.length)+' фрагментов с повторами':'');
      describeRing();dirty=false;return;
    }
    refs.fill(-1);
    const used=new Uint8Array(total);
    let unique=0,copies=0;
    for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
      const dx=x-m,dy=y-m;
      if(Math.abs(dx)+Math.abs(dy)>m) continue;
      const index=sourceAt(x,y);
      if(index<0 || index>=total || used[index]) throw Error('Повтор клетки ромба');
      used[index]=1;unique++;
      refs[y*side+x]=index;
    }
    // Complete the outer triangles from the finished diamond. The shared
    // hypotenuses stay in place even when the corners turn through 180°.
    if(mode==='fold-square' || repeat() || (splitting() && split.isSquare())) {
      for(let y=0;y<side;y++) for(let x=0;x<side;x++) {
        if(refs[y*side+x]>=0) continue;
        const a=Math.abs(x-m),b=Math.abs(y-m);
        const sx=m+Math.sign(x-m)*(m-(half?a:b));
        const sy=m+Math.sign(y-m)*(m-(half?b:a));
        const ref=refs[sy*side+sx];
        if(ref<0) throw Error('Пустая клетка в углу');
        refs[y*side+x]=ref;
        copies++;
      }
    }
    if(extension?.core) {
      const e=extension;
      $('ringSummary').textContent='Центр '+e.core.w+' × '+e.core.h+' · по '+(wingStep==='both'?'2 + 8 фаз':wingStep===2?'2 фазы':'8 фаз')+' с каждой стороны';
      if(e.strip)positionStrip();
      describeRing();
      dirty=false;return;
    }
    if(extension?.tiles) {
      const path=extension.rings.map(r=>r.step**2).join(' → ');
      $('foldCount').textContent=extension.w+' × '+extension.h+' · '+(rawSource?'Ромб':'Квадрат')+'\nФазы '+path+'\n'+fmt(extension.tiles.length)+' фрагментов с повторами';
      if(extension.angle)$('foldCount').textContent+='\n'+extension.angle+'° · '+fmt(extension.copies)+' копий при повороте';
      describeRing();
      dirty=false;
      return;
    }
    $('foldCount').textContent=(extension?.w??side)+' × '+(extension?.h??side)+' · '+(eight?8:4)+(eight?' треугольников':' треугольника')+'\n'+
      fmt(unique)+' исходных клеток'+(copies?'\n+ '+fmt((extension?extension.w*extension.h:side*side)-unique)+' копий':' · без копий');
    dirty=false;
  }
  function resize() {
    if(!dialog.open || panel.hidden) return;
    const {w,h,l,t}=extension??{w:side,h:side,l:0,t:0};
    camera.resize(w,h);
    Object.assign(wrap.querySelector('svg').style,{left:100*l/w+'%',top:100*t/h+'%',width:100*side/w+'%',height:100*side/h+'%'});
  }
  function render() {
    if(panel.hidden) return;
    if(dirty) plan();
    if(mapOn() && extension?.tiles) {
      if(mapped!==extension) {
        mapPixels=phaseMapView.rings(picture,extension,side,grid && !repeat());
        if(extension.strip?.offset)extension.strip.draw(picture,mapPixels);
        mapped=extension;
      }
      return;
    }
    if(extension?.diamond) {paintDiamond(extension);camera.digits();return;}
    squares.forEach(({side:s,data},k)=>{
      const target=colors.subarray(k?n*n:0,k?total:n*n);
      if(!turns[k]) target.set(data);
      else for(let y=0;y<s;y++) for(let x=0;x<s;x++) {
        target[y*s+x]=data[rotateIndex(s,x,y,turns[k])];
      }
      put(preview[k],s,s,target);
    });
    for(let i=0;i<refs.length;i++) output[i]=refs[i]<0?0:colors[refs[i]];
    if(splitting()) split.paint(readShot(),output);
    else if(extension?.core) {
      const e=extension;
      paintPhaseSquare(e,output,violet(),mono);
      if(picture.width!==e.w || picture.height!==e.h) {picture.width=e.w;picture.height=e.h;}
      if(e.strip)e.strip.draw(picture,null);
      else picture.getContext('2d').putImageData(e.image,0,0);
    } else paintExpansion();
    if(!splitting())camera.digits();
    $('foldScore').textContent='Оси '+axes((x,y)=>output[y*side+x])+' / '+2*(side-2);
  }
  function sync() {
    dirty=true;
    const pair=mode==='two',square=mode==='fold-square';
    panel.hidden=pair;
    extensionControls();
    const previous=extension;
    extension=geometry();
    updateMap(pair);
    positionStrip();
    if(extension!==previous) {
      borders.removeAttribute('d');
      if(extension?.tiles) {
        gridLines.setAttribute('viewBox','0 0 '+extension.w+' '+extension.h);
        focus.setAttribute('viewBox',gridLines.getAttribute('viewBox'));
        borders.setAttribute('d',extension.tiles.map(a=>a.pathD||'M'+a.x+' '+a.y+'h'+a.w+'v'+a.h+'h-'+a.w+'Z').join(''));
      }
    }
    dialog.classList.toggle('folding',!pair);
    dialog.classList.toggle('fold-eight',eight);
    dialog.classList.toggle('fold-swapped',swapped);
    active('foldSwap',swapped);
    active('foldPair',pair);active('foldDiamond',mode==='fold');active('foldSquare',square);
    active('foldFour',!eight);active('foldEight',eight);
    active('foldMirror',square&&!half);active('foldHalf',square&&half);
    for(let q=0;q<4;q++) active('foldFlip'+q,!!(flips&(1<<q)));
    turns.forEach((angle,k)=>{
      const s=n-k;
      $('foldTurn'+k).querySelector('span').textContent=s+' × '+s+' ↻ '+angle*90+'°';
    });
    dialog.querySelector('.two-head strong').textContent=(pair?'Два квадрата':splitting()?'Разборка ↔ Сборка':repeat()?'Фазы от фаз':isDiamond()?'Фазы ромба':square?'Квадрат':'Общий ромб')+' · N='+2*n;
    resize();render();
    if(pair) squares.forEach(f=>{f.render();f.resize();});
  }
  function show(next) {
    mode=next;
    sync();
    dialog.scrollTop=0;
  }
  function configure(params) {
    mapRequested=params.get('map')==='1';
    const angles=params.get('turns'),mask=Number(params.get('flips'));
    if(/^[0-3]{2}$/.test(angles)) turns=angles.split('').map(Number);
    if(Number.isInteger(mask) && mask>=0 && mask<16) flips=mask;
    swapped=params.get('swap')==='1';
    const maskSides=Number(params.get('sides'));
    if(Number.isInteger(maskSides) && maskSides>=0 && maskSides<=15) sides=maskSides;
    $('gridAngle').value=['45','-45'].includes(params.get('angle'))?params.get('angle'):'0';
    grid=params.get('phases')==='grid';
    rawSource=grid || params.get('phases')==='raw';
    phased=rawSource || params.get('phases')==='1';
    if(phased && !params.has('sides')) sides=15;
    tree=!phased && params.get('tree')==='1';
    if(mode==='fold-square' && ['4','16','both'].includes(params.get('repeat'))) {
      wingStep=params.get('repeat')==='both'?'both':Math.sqrt(+params.get('repeat'));
      setMono(params.get('mono')==='1');
      mode='fold-repeat';
    }
    if(mode!=='two' && params.has('split')) {
      split.configure(params.get('split'),params.get('axis'),Number(params.get('step')),params.get('wave'));
      mode='split';
    }
    const rows=Number(params.get('levels'));
    if(Number.isInteger(rows) && rows>=1 && rows<=(phased?4:levels)) level=rows;
    sync();
  }
  $('foldSwap').onclick=()=>{swapped=!swapped;sync();};
  $('foldPair').onclick=()=>show('two');
  $('foldDiamond').onclick=()=>show('fold');
  $('foldSquare').onclick=()=>show('fold-square');
  $('foldFour').onclick=()=>{eight=false;sync();};
  $('foldEight').onclick=()=>{eight=true;sync();};
  $('foldMirror').onclick=()=>{half=false;syncSquare();};
  $('foldHalf').onclick=()=>{half=true;syncSquare();};
  function syncSquare() {mode='fold-square';sync();}
  function flip(q) {flips^=1<<q;sync();}
  for(let q=0;q<4;q++) $('foldFlip'+q).onclick=()=>flip(q);
  picture.onclick=e=>{
    const b=picture.getBoundingClientRect();
    const i=Math.min(picture.width-1,Math.floor((e.clientX-b.left)*picture.width/b.width));
    const j=Math.min(picture.height-1,Math.floor((e.clientY-b.top)*picture.height/b.height));
    if(splitting())split.inspect(i,j);
    else if(extension?.tiles) inspectTile(i,j);
  };
  preview.forEach((_,k)=>$('foldTurn'+k).onclick=()=>{turns[k]=(turns[k]+1)%4;sync();});
  $('foldReset').onclick=()=>{mapRequested=false;$('gridAngle').value='0';turns=[0,0];flips=sides=0;level=3;eight=half=swapped=tree=phased=rawSource=grid=false;sync();camera.reset();};
  $('foldPNG').onclick=()=>save(picture,extension?.diamond?'diamond-phases'+(sides?level:0)+'-s'+sides:mode+'-'+(eight?8:4)+(mode==='fold-square'?(half?'-180':'-mirror'):'')+'-r'+turns.join('')+'-f'+flips+(swapped?'-swap':'')+(extension?'-s'+sides+(tree?'-tree'+level:phased?(rawSource?'-grid':'-phases')+level+(extension.angle?'-turn'+extension.angle:''):''):''));
  new ResizeObserver(resize).observe(plane);
  return {show,render,resize,fit,configure,redrawGuides:camera.digits};
}
