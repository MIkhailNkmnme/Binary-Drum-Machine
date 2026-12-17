// Phase canvases and the current shot come from study.js.
(() => {
  'use strict';
  const canvas = side => Object.assign(document.createElement('canvas'), {width:side, height:side});
  const pixels = c => new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
  const bit = word => (word & 0x808080) !== 0;

  // A 45° turn maps the diamond to alternate sites of a square lattice.
  // Keep every source cell. Extend the nearest boundary sample across missing sites.
  function unfold(c, side) {
    const src = pixels(c), w = c.width;
    let u0=w, u1=-w, v0=2*w, v1=0;
    for(let i=0; i<src.length; i++) if(src[i]) {
      const x=i%w, y=Math.floor(i/w), u=x-y, v=x+y;
      u0=Math.min(u0,u); u1=Math.max(u1,u);
      v0=Math.min(v0,v); v1=Math.max(v1,v);
    }
    const result=canvas(side), ctx=result.getContext('2d'), img=ctx.createImageData(side,side);
    const out=new Uint32Array(img.data.buffer);
    for(let y=0; y<side; y++) for(let x=0; x<side; x++) {
      let u=Math.min(u0+x,u1), v=Math.min(v0+y,v1);
      if((u+v)%2) {
        if((u===u0 || u===u1) && v!==v0 && v!==v1) v+=y%2?-1:1;
        else u+=u===u1 || x%2 ? -1 : 1;
      }
      out[y*side+x]=src[(v-u)/2*w+(u+v)/2];
    }
    ctx.putImageData(img,0,0);
    return result;
  }

  // pose = tile index × 8 + horizontal mirror × 4 + clockwise quarter turns.
  function stamp(ctx, c, pose, x, y) {
    ctx.save();
    ctx.translate(x,y);
    ctx.rotate((pose&3)*Math.PI/2);
    if(pose&4) ctx.scale(-1,1);
    ctx.drawImage(c,-c.width/2,-c.height/2);
    ctx.restore();
  }
  function borders(c, pose) {
    const s=c.width, tmp=canvas(s);
    stamp(tmp.getContext('2d'),c,pose,s/2,s/2);
    const data=pixels(tmp);
    const col=x=>Uint32Array.from({length:s},(_,i)=>data[i*s+x]);
    return {top:data.slice(0,s), bottom:data.slice(-s), left:col(0), right:col(s-1)};
  }
  function seams(k) {
    const pairs=[];
    for(let i=0; i<k*k; i++) {
      if(i%k) pairs.push([i-1,i,'right','left']);
      if(i>=k) pairs.push([i-k,i,'bottom','top']);
    }
    return pairs;
  }

  // Compare all facing edges in screen order. One bit error outweighs all RGB ties.
  function arrange(edges, pairs, initial) {
    const n=edges.length, m=initial.length, s=edges[0].left.length;
    const weight=s*pairs.length+1;
    function matrix(a,b) {
      const cost=new Int32Array(n*n);
      for(let i=0;i<n;i++) for(let j=0;j<n;j++) {
        const x=edges[i][a], y=edges[j][b];
        let d=0;
        for(let t=0;t<s;t++) if(x[t]!==y[t]) d+=bit(x[t])===bit(y[t]) ? 1 : weight+1;
        cost[i*n+j]=d;
      }
      return cost;
    }
    const h=matrix('right','left'), v=matrix('bottom','top'), k=Math.sqrt(m);
    function score(a) {
      let total=0;
      for(let i=0;i<m;i++) {
        if(i%k) total+=h[a[i-1]*n+a[i]];
        if(i>=k) total+=v[a[i-k]*n+a[i]];
      }
      return total;
    }
    let best=initial.slice(), low=score(best);
    const a=initial.map((_,i)=>i*8);
    function keep(value) {
      if(value<low) {low=value; best=a.slice();}
    }
    keep(score(a));
    if(k===2) {
      function visit(i,used) {
        if(i===m) return keep(score(a));
        for(let p=0;p<n;p++) if(!(used & (1<<(p>>3)))) {
          a[i]=p;
          visit(i+1,used | (1<<(p>>3)));
        }
      }
      visit(0,0);
      return best;
    }
    // Deterministic simulated annealing for 16 distinct pieces, followed by local refinement.
    let seed=73;
    const random=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0) / 4294967296);
    for(let pass=0;pass<12 && low;pass++) {
      if(pass===0) { for(let i=0;i<m;i++) a[i]=i*8; }
      else if(pass%2===0) a.splice(0,m,...best);
      let current=score(a), temp=weight*s*0.28;
      for(let t=0;t<16000;t++) {
        const i=Math.floor(random()*m), j=random()<0.46?i:Math.floor(random()*m);
        const x=a[i], y=a[j];
        a[j]=x; a[i]=y;
        if(i===j || random()<0.65) a[i]^=1+Math.floor(random()*7);
        const value=score(a);
        if(value<=current || random()<Math.exp((current-value)/temp)) {
          current=value; keep(value);
        } else {a[i]=x; a[j]=y;}
        temp*=0.99948;
      }
    }
    let prev;
    do {
      prev=low;
      a.splice(0,m,...best);
      for(let i=0;i<m;i++) for(let j=i;j<m;j++) {
        const x=a[i], y=a[j];
        for(let r=0;r<8;r++) for(let f=0;f<8;f++) {
          a[i]=y^r; a[j]=x^f;
          keep(score(a));
        }
        a[i]=x; a[j]=y;
      }
    } while(low<prev);
    return best;
  }
  const dialog=document.createElement('dialog');
  dialog.id='workbench';
  dialog.setAttribute('aria-label','Сборка фаз');
  dialog.innerHTML=`
    <div class="bench-art"><canvas id="board" tabindex="0" aria-label="Сборка фаз. Выберите деталь и перетащите или двигайте стрелками"></canvas></div>
    <div class="bench-panel">
      <div class="bench-heading"><strong id="benchTitle"></strong><button id="finish" title="Вернуться к снимкам" aria-label="Закрыть">×</button></div>
      <div id="benchShot"></div>
      <div class="choices">
        <button id="prevShot">← Снимок</button><button id="nextShot">Снимок →</button>
        <button id="playShots">▶ Плей</button>
        <button id="shotRate" title="Сменить скорость показа">5 снимков/с</button>
        <button id="freeMode">Ромбы</button><button id="squareMode">Квадрат</button>
        <div class="triangle-sizes" role="group" aria-label="Число треугольников">
          <button id="triangleMode" title="16 фаз второго уровня">32 △</button>
          <button id="triangle128" title="64 фазы третьего уровня">128 △</button>
          <button id="triangle168" title="4, 16 и 64 фазы вместе">168 △</button>
        </div>
        <button id="solve">Подобрать</button><button id="marks">Стыки</button>
        <button id="benchFour" hidden title="Показать четыре квадрата из текущей сборки">4 квадрата</button>
        <button id="axisTest" hidden title="Сравнить девять сочетаний средних столбцов в текущей раскладке">Сравнить оси</button>
      </div>
      <label id="galleryMode" hidden><input id="galleryShots" type="checkbox"> Сборки из галереи</label>
      <p id="scaleNote" role="status"></p>
      <div id="axisControls" hidden>
        <label>Диагонали
          <select id="cuts"><option value="1">Чередовать</option><option value="2">Наоборот</option><option value="0">Параллельно</option><option value="3" disabled>Вручную</option></select>
        </label>
        <label title="Куда отдать средний столбец фазы нечётной ширины">Столбец 0
          <select id="singleAxis"><option value="left">Слева</option><option value="right">Справа</option><option value="omit">Убрать</option></select>
        </label>
        <label title="Как использовать два одинаковых столбца по сторонам от оси">Два равных
          <select id="doubleAxis"><option value="both">Оставить оба</option><option value="left">Только левый</option><option value="right">Только правый</option></select>
        </label>
      </div>
      <div id="axisTable" hidden></div>
      <output id="score"></output>
      <div class="bench-heading"><label for="partList">Деталь</label><select id="partList"></select></div>
      <div class="choices">
        <button id="turnLeft">↶ 90°</button><button id="turnRight">↷ 90°</button>
        <button id="mirrorX">↔ Зеркало</button><button id="mirrorY">↕ Зеркало</button>
        <button id="undoPart">Отменить</button><button id="resetParts">Сброс</button>
        <button id="outline">Контур</button><button id="saveParts">PNG ↓</button>
      </div>
      <p id="how"></p>
      <p id="storageNote"></p>
    </div>`;
  document.body.append(dialog);
  const board=$('board'), ctx=board.getContext('2d'), list=$('partList');
  const titles={
    prevShot:'Предыдущий снимок с той же расстановкой',nextShot:'Следующий снимок с той же расстановкой',
    freeMode:'Свободно перемещать все ромбы',squareMode:'Собрать малые фазы в квадрат',
    solve:'Подобрать соседей, повороты и отражения по стыкам квадрата',
    marks:'Подсветить расхождения на стыках',turnLeft:'Повернуть против часовой стрелки',
    turnRight:'Повернуть по часовой стрелке',mirrorX:'Поменять левую и правую стороны',
    mirrorY:'Поменять верх и низ',undoPart:'Отменить изменение сборки',
    resetParts:'Вернуть начальное расположение в этом режиме',outline:'Показать границы деталей',
    saveParts:'Скачать сборку без разметки'
  };
  for(const [id,title] of Object.entries(titles)) {
    $(id).title=title;
    $(id).setAttribute('aria-label',title);
  }

  let square, layout, sources, offset, side, length, pairs, edges, state, selected, drag;
  let history=[], marks=false, outline=false, showSelection=false;
  const defaultAxis=()=>({single:'left',double:'both'});
  let triangles=false, pieceCount=32, puzzle, axis=defaultAxis(), restored=false;
  const storageKey=()=>['romb-assembly',size,grid,triangles?'triangles'+(pieceCount===32?'':pieceCount):square?'square':'free'].join('-');
  function slope(slot,pattern) {
    return pattern===0?0:((layout.tiles[slot>>1].parity+pattern-1)&1);
  }
  const initial=()=>triangles?Array.from({length:pieceCount},(_,i)=>({pose:i*2,rot:slope(i,1)})):sources.map((c,i)=>{
    const t=layout.tiles[i+offset];
    return {pose:i*8,x:t.left+t.w/2,y:t.top+t.h/2};
  });
  const sourceOf=item=>sources[item.pose>>3];
  function label(item) {
    const path=layout.tiles[(item.pose>>(triangles?2:3))+offset].path;
    if(triangles) return path.map(n=>keys[n-1]).join('·')+(item.pose&2?' · П':' · Л')+(item.pose&1?' ↔':'');
    return path.length?'Фаза '+path.map(n=>keys[n-1]).join('·'):'Оригинал';
  }
  function remember() {
    try {
      localStorage.setItem(storageKey(),JSON.stringify({state,selected,axis:triangles?axis:undefined}));
      $('storageNote').textContent='Расстановка сохраняется в этом браузере.';
    } catch { $('storageNote').textContent='Хранилище недоступно. Скачайте PNG.'; }
  }
  function restore() {
    restored=false;
    try {
      const data=JSON.parse(localStorage.getItem(storageKey()));
      const saved=data?.state;
      const count=triangles?pieceCount:sources.length, shift=triangles?1:3;
      if(saved?.length===count && saved.every((p,i)=>Number.isInteger(p.pose) &&
        p.pose>=0 && p.pose<(count<<shift) && (triangles?[0,1,2,3].includes(p.rot) && layout.tiles[p.pose>>2].d===layout.tiles[i>>1].d:Number.isFinite(p.x) && Number.isFinite(p.y))) &&
        new Set(saved.map(p=>p.pose>>shift)).size===count) {
        if(triangles && ['left','right','omit'].includes(data.axis?.single) &&
            ['both','left','right'].includes(data.axis?.double)) axis=data.axis;
        restored=true;
        if(Number.isInteger(data.selected) && saved[data.selected]) selected=data.selected;
        return saved;
      }
    } catch {}
    return initial();
  }
  let playing=false, timer, rate=5, manual=null;
  const gallery=$('galleryShots');
  function useGallery() {
    const sample=document.querySelector('[data-square="'+slider.value+'"]');
    const poses=sample.dataset.poses.split(',').map(Number);
    state=state.map((item,i)=>({...item,pose:poses[i]}));
  }
  gallery.onchange=()=>{
    pause();
    if(gallery.checked) {
      manual=state;
      useGallery();
      showSelection=false;
    } else {
      state=manual;
      manual=null;
    }
    refresh();
  };
  function snapshot() {
    pause();
    if(gallery.checked) {
      gallery.checked=false;
      history.push({state:manual,selected});
      manual=null;
    }
    history.push({state:state.map(item=>({...item})),selected,axis});
    if(history.length>100) history.shift();
  }
  function prepare() {
    const all=Array.from(phases.children,b=>b.firstChild);
    if(triangles) {
      if(!puzzle) {
        layout=TriangleAssembly.scene(size,pieceCount,window.diamondLayouts[4].tiles);
        puzzle=TriangleAssembly.create(layout,pixels);
      }
      offset=0;
      side=layout.tiles[0].d;
      length=layout.side;
      sources=TriangleAssembly.split(all,pieceCount,pixels);
      puzzle.load(sources,axis);
    } else {
      layout=window.diamondLayouts[grid];
      offset=square?layout.tiles.length-grid*grid:0;
      side=Math.ceil(size/grid);
      length=square?side*grid:layout.side;
      sources=all.slice(offset);
    }
    if(square && !triangles) {
      sources=sources.map(c=>unfold(c,side));
      edges=Array.from({length:sources.length*8},(_,i)=>borders(sources[i>>3],i));
      pairs=seams(grid);
    }
    $('benchTitle').textContent=triangles?pieceCount+(pieceCount===32?' треугольника':' треугольников'):'Сборка · '+grid*grid+(grid===4?' фаз':' фазы');
    $('benchShot').textContent=$('where').textContent;
    $('prevShot').disabled=Number(slider.value)===1;
    $('nextShot').disabled=Number(slider.value)===Number(shots);
    $('how').textContent=triangles?
      (pieceCount===168?'В центре 4, на сторонах 16, в углах 64 фазы. Размеры сторон 8, 4 и 1. Меняйте местами детали одного размера. ':pieceCount===128?'У каждой из 16 фаз ещё четыре дочерние. ':'')+
      'Л и П — исходные половины. Перетащите одну на другую для обмена. Зеркало разворачивает одну деталь, поворот — пару. «Столбец 0» задаёт сторону оси у фаз нечётной ширины. «Два равных» управляет одинаковыми столбцами по сторонам оси. После изменения нажмите «Подобрать». Красные стыки отмечают разные биты, жёлтые — только цвет.':
      square?
      'Перетащите фазу на соседнюю для обмена. Ромбы развёрнуты на 45°. Промежутки сетки заполнены ближайшей клеткой. «Стыки» покажут разные биты красным и разный цвет при равных битах жёлтым.':
      'Перетащите любой ромб. Стрелки сдвигают его на клетку, с Shift — на десять. В списке можно выбрать и перекрытую деталь.';
  }
  function position(i) {
    if(triangles) {
      const {ox,oy,d}=layout.tiles[i>>1];
      return {x:ox+d/2,y:oy+d/2};
    }
    if(square) return {x:(i%grid+0.5)*side,y:(Math.floor(i/grid)+0.5)*side};
    return state[i];
  }
  function drawPieces(target) {
    target.imageSmoothingEnabled=false;
    if(triangles) return puzzle.draw(target,state);
    state.forEach((item,i)=>{
      const {x,y}=position(i);
      stamp(target,sourceOf(item),item.pose,x,y);
    });
  }
  function inspect() {
    if(triangles) {
      const {bits,colors,diag,total}=puzzle.inspect(state,marks?ctx:null);
      $('score').textContent='Различия · '+fmt(colors)+' из '+fmt(total)+
        '\nДиагонали '+diag+' · края '+(colors-diag)+
        (document.body.classList.contains('color')?'\nБиты '+bits+' · только цвет '+(colors-bits):'');
      return;
    }
    let bits=0, colors=0;
    for(const [a,b,from,to] of pairs) {
      const x=edges[state[a].pose][from],y=edges[state[b].pose][to];
      const left=b%grid*side, top=Math.floor(b/grid)*side;
      for(let t=0;t<side;t++) if(x[t]!==y[t]) {
        const differs=bit(x[t])!==bit(y[t]);
        if(differs) bits++;
        colors++;
        if(marks) {
          ctx.fillStyle=differs?'#ff345d':'#ffcd37';
          if(from==='right') ctx.fillRect(left-1.5,top+t,3,1);
          else ctx.fillRect(left+t,top-1.5,1,3);
        }
      }
    }
    const total=side*pairs.length;
    $('score').textContent='Проверено пар · '+fmt(total)+'\nРазные биты · '+bits+
      (document.body.classList.contains('color')?'\nТолько цвет · '+(colors-bits)+'\nВсего различий · '+colors:'');
  }
  function paint() {
    ctx.clearRect(0,0,length,length);
    drawPieces(ctx);
    if(square) inspect();
    else $('score').textContent=label(state[selected])+' · X '+Math.floor(state[selected].x)+' · Y '+Math.floor(state[selected].y);
    state.forEach((item,i)=>{
      if(!outline && !(showSelection && i===selected)) return;
      const {x,y}=position(i);
      ctx.lineWidth=(showSelection && i===selected?2:1)*length/board.clientWidth;
      ctx.strokeStyle=showSelection && i===selected?'#ffc87a':'#7cd6dc99';
      if(triangles) puzzle.trace(ctx,state,i);
      else if(square) ctx.strokeRect(x-side/2,y-side/2,side,side);
      else {
        const r=Math.max(sourceOf(item).width,sourceOf(item).height)/2;
        ctx.beginPath();ctx.moveTo(x-r,y);ctx.lineTo(x,y-r);ctx.lineTo(x+r,y);
        ctx.lineTo(x,y+r);ctx.closePath();ctx.stroke();
      }
    });
    if(square && drag && drag.to>=0 && drag.to!==selected) {
      const {x,y}=position(drag.to);
      ctx.strokeStyle=triangles && layout.tiles[selected>>1].d!==layout.tiles[drag.to>>1].d?'#ff345d':'#83e3d9';ctx.lineWidth=2;
      if(triangles) return puzzle.trace(ctx,state,drag.to);
      ctx.strokeRect(x-side/2,y-side/2,side,side);
    }
  }
  function refresh() {
    $('axisTable').hidden=true;
    list.replaceChildren(...state.map((item,i)=>new Option(label(item),i)));
    list.value=selected;
    if(triangles) {
      const pattern=[0,1,2].find(p=>state.every((item,i)=>i%2 || (item.rot&1)===slope(i,p)));
      $('cuts').value=pattern??3;
      $('singleAxis').value=axis.single;
      $('doubleAxis').value=axis.double;
    }
    $('undoPart').disabled=!history.length || gallery.checked;
    $('marks').disabled=!square;
    for(const [id,on] of Object.entries({freeMode:!square,squareMode:square&&!triangles,triangleMode:triangles&&pieceCount===32,triangle128:triangles&&pieceCount===128,triangle168:triangles&&pieceCount===168,marks:marks&&square,outline})) {
      $(id).setAttribute('aria-pressed',String(on));
    }
    paint();
    if(gallery.checked) $('storageNote').textContent='Снимите галочку, чтобы вернуть свою расстановку.';
    else remember();
  }
  function resize() {
    if(!dialog.open) return;
    const wrap=board.parentElement, px=Math.min(wrap.clientWidth,wrap.clientHeight);
    board.style.width=px+'px';
    board.width=board.height=Math.round(px*devicePixelRatio);
    ctx.setTransform(board.width/length,0,0,board.height/length,0,0);
    paint();
  }
  new ResizeObserver(resize).observe(board.parentElement);
  function mode(isSquare,auto=false,halves=0) {
    pause();
    gallery.checked=false;
    manual=null;
    triangles=!!halves;
    pieceCount=halves||32;
    puzzle=null;
    $('scaleNote').textContent='';
    if(triangles && grid!==4) document.querySelector('[data-grid="4"]').click();
    $('benchFour').hidden=!(triangles && pieceCount===168);
    $('axisControls').hidden=$('axisTest').hidden=!triangles;
    $('galleryMode').hidden=!(isSquare && !triangles && grid===4 && $('allSquares'));
    for(const [id,text,title] of [
      ['turnLeft','↶ Пара','Повернуть пару на 90° против часовой стрелки'],
      ['turnRight','↷ Пара','Повернуть пару на 90° по часовой стрелке'],
      ['mirrorX','↔ Зеркало','Отразить выбранный треугольник'],
      ['mirrorY','⇄ Обмен','Поменять половины пары местами']
    ]) {
      $(id).textContent=triangles?text:({turnLeft:'↶ 90°',turnRight:'↷ 90°',mirrorX:'↔ Зеркало',mirrorY:'↕ Зеркало'})[id];
      $(id).title=triangles?title:titles[id];
      $(id).setAttribute('aria-label',$(id).title);
    }
    square=isSquare;
    showSelection=!square;
    if(triangles) axis=defaultAxis();
    prepare();
    selected=triangles?0:Math.max(0,chosen-offset);
    state=restore();
    if(triangles && restored) puzzle.load(sources,axis);
    history=[];
    if(!dialog.open) dialog.showModal();
    resize();
    // Open the exact saved example, independent of the last manual layout.
    const sample=auto && direct==='square' && grid===4 &&
      (params.get('fixed')==='1' ? $('fixedExample') : document.querySelector('[data-square="'+shot+'"]'));
    if(sample) {
      const poses=sample.dataset.poses.split(',').map(Number);
      snapshot();
      state.forEach((item,i)=>item.pose=poses[i]);
      selected=0;
      refresh();
    } else if(auto || (triangles && (!restored || params.get('solve')==='1' && direct))) solve();
    else refresh();
  }
  function solve() {
    if(!square) return mode(true,true);
    showSelection=false;
    pause();
    const poses=triangles?puzzle.solve(state):arrange(edges,pairs,state.map(item=>item.pose));
    snapshot();
    state.forEach((item,i)=>item.pose=poses[i]);
    refresh();
  }
  function focusPart(i) {
    $('scaleNote').textContent='';
    showSelection=true;
    if(!square && i!==state.length-1) {
      snapshot();
      state.push(state.splice(i,1)[0]);
      i=state.length-1;
    }
    selected=i;
    refresh();
  }
  function point(event) {
    const r=board.getBoundingClientRect();
    return {x:(event.clientX-r.left)*length/r.width,y:(event.clientY-r.top)*length/r.height};
  }
  function hit({x,y}) {
    if(triangles) return x<0 || y<0 || x>=length || y>=length?-1:puzzle.at(x,y,state);
    if(square) return Math.floor(y/side)*grid+Math.floor(x/side);
    return state.findLastIndex(item=>{
      const c=sourceOf(item);
      return Math.abs(item.x-x)+Math.abs(item.y-y)<=Math.max(c.width,c.height)/2;
    });
  }
  function move(x,y) {
    const p=state[selected], c=sourceOf(p);
    const w=(p.pose&1?c.height:c.width)/2, h=(p.pose&1?c.width:c.height)/2;
    p.x=Math.max(w,Math.min(length-w,Math.round(x-w)+w));
    p.y=Math.max(h,Math.min(length-h,Math.round(y-h)+h));
  }
  function swap(i) {
    if(i===selected || i<0 || i>=state.length) return;
    if(triangles && layout.tiles[selected>>1].d!==layout.tiles[i>>1].d) {
      $('scaleNote').textContent='Для обмена выберите деталь того же размера.';
      return;
    }
    snapshot();
    if(triangles) [state[selected].pose,state[i].pose]=[state[i].pose,state[selected].pose];
    else [state[selected],state[i]]=[state[i],state[selected]];
    selected=i;
  }
  board.onpointerdown=e=>{
    if(drag || e.button!==0) return;
    pause();
    const p=point(e), i=hit(p);
    if(i<0 || i>=state.length) return;
    const prev=history.at(-1);
    focusPart(i);
    board.setPointerCapture(e.pointerId);
    drag={id:e.pointerId,dx:state[selected].x-p.x,dy:state[selected].y-p.y,stored:prev!==history.at(-1),to:i};
  };
  board.onpointermove=e=>{
    if(!drag || drag.id!==e.pointerId) return;
    const p=point(e);
    if(square) drag.to=p.x<0 || p.y<0 || p.x>=length || p.y>=length?-1:hit(p);
    else {
      if(!drag.stored) snapshot();
      drag.stored=true;
      move(p.x+drag.dx,p.y+drag.dy);
    }
    paint();
  };
  board.onpointerup=board.onpointercancel=e=>{
    if(!drag || drag.id!==e.pointerId) return;
    if(square && e.type==='pointerup') swap(drag.to);
    drag=null;
    refresh();
  };
  dialog.onkeydown=e=>{
    if(e.target.tagName==='SELECT' || drag) return;
    const delta={ArrowLeft:[-1,0],ArrowUp:[0,-1],ArrowRight:[1,0],ArrowDown:[0,1]}[e.key];
    if(!delta) return;
    e.preventDefault();
    pause();
    showSelection=true;
    const [dx,dy]=delta, n=e.shiftKey?10:1;
    if(square) {
      if(triangles) {
        const from=layout.tiles[selected>>1];
        let next=-1,nearest=Infinity;
        layout.tiles.forEach(({ox,oy,d},i)=>{
          if(d!==from.d) return;
          const x=ox-from.ox, y=oy-from.oy;
          if(x*dx+y*dy<=0 || x*dy!==y*dx) return;
          const dist=Math.abs(x)+Math.abs(y);
          if(dist<nearest) {nearest=dist;next=i*2+(selected&1);}
        });
        swap(next);
        refresh();
        return;
      }
      const col=selected%grid;
      if(col+dx<0 || col+dx>=grid) return;
      swap(selected+dx+dy*grid);
    } else {
      snapshot();
      move(state[selected].x+dx*n,state[selected].y+dy*n);
    }
    refresh();
  };
  function orient(turn,mirror) {
    if(triangles) {
      showSelection=true;
      if(mirror && turn===2) swap(selected^1);
      else {
        snapshot();
        if(mirror) state[selected].pose^=1;
        else {
          const cell=state[selected&~1];
          cell.rot=(cell.rot+turn)&3;
        }
      }
      refresh();
      return;
    }
    snapshot();
    showSelection=true;
    const item=state[selected], r=item.pose&3;
    item.pose=((item.pose&~3)^(mirror?4:0)) | ((turn+(mirror?-r:r))&3);
    if(!square) move(item.x,item.y);
    refresh();
  }
  list.onchange=()=>{focusPart(Number(list.value));board.focus()};
  $('turnLeft').onclick=()=>orient(-1,false);
  $('turnRight').onclick=()=>orient(1,false);
  $('mirrorX').onclick=()=>orient(0,true);
  $('mirrorY').onclick=()=>orient(2,true);
  $('outline').onclick=()=>{outline=!outline;showSelection=outline;refresh()};
  $('marks').onclick=()=>{marks=!marks;showSelection=false;refresh()};
  $('cuts').onchange=()=>{
    snapshot();
    state.forEach((t,i)=>t.rot=slope(i,Number($('cuts').value)));
    refresh();
  };
  $('axisTest').onclick=()=>{
    pause();
    const panel=$('axisTable');
    if(!panel.hidden) {panel.hidden=true;return;}
    const single=['left','right','omit'],double=['both','left','right'];
    const rows=['Слева','Справа','Убрать'],cols=['Оба','Левый','Правый'];
    panel.innerHTML='<table><caption>Различия на стыках. Нажмите число для выбора.</caption>'+
      '<thead><tr><th>0 ↓ / 2 →</th>'+cols.map(c=>'<th>'+c+'</th>').join('')+'</tr></thead><tbody></tbody></table>';
    const body=panel.querySelector('tbody');
    const entries=[];
    for(const [i,s] of single.entries()) {
      const tr=body.insertRow();
      tr.innerHTML='<th>'+rows[i]+'</th>';
      for(const [j,t] of double.entries()) {
        puzzle.load(sources,{single:s,double:t});
        const {colors,bits}=puzzle.inspect(state);
        const button=document.createElement('button');
        button.textContent=colors;
        button.title='Столбец 0 — '+rows[i]+', два равных — '+cols[j]+'. Биты '+bits+', только цвет '+(colors-bits);
        button.setAttribute('aria-pressed',String(axis.single===s && axis.double===t));
        button.onclick=()=>{
          $('singleAxis').value=s;
          $('doubleAxis').value=t;
          $('singleAxis').onchange();
        };
        tr.insertCell().append(button);
        entries.push({button,colors});
      }
    }
    const best=Math.min(...entries.map(item=>item.colors));
    for(const item of entries) if(item.colors===best) item.button.classList.add('lowest');
    puzzle.load(sources,axis);
    panel.hidden=false;
  };
  $('singleAxis').onchange=$('doubleAxis').onchange=()=>{
    snapshot();
    axis={single:$('singleAxis').value,double:$('doubleAxis').value};
    puzzle.load(sources,axis);
    refresh();
  };
  $('resetParts').onclick=()=>{
    snapshot();
    if(triangles) {axis=defaultAxis();puzzle.load(sources,axis);}
    state=initial();selected=0;refresh();
  };
  $('undoPart').onclick=()=>{
    pause();
    if(history.length) {
      const prior=history.pop();
      ({state,selected}=prior);
      if(triangles) {axis=prior.axis;puzzle.load(sources,axis);}
      refresh();
    }
  };
  $('saveParts').onclick=()=>{
    const png=canvas(length), a=document.createElement('a');
    drawPieces(png.getContext('2d'));
    a.download='romb-'+(start+size*Number(slider.value))+'-'+(triangles?pieceCount+'-triangles':grid*grid+(square?'-square':'-free'))+'.png';
    a.href=png.toDataURL();
    a.click();
  };
  $('solve').onclick=solve;
  $('triangleMode').onclick=()=>mode(true,false,32);
  $('openTriangles').onclick=()=>mode(true,false,32);
  for(const count of [128,168]) {
    $('open'+count).onclick=$('triangle'+count).onclick=()=>mode(true,false,count);
  }
  $('benchFour').onclick=()=>{
    pause();
    FourSquares.open(state,axis);
  };
  $('squareMode').onclick=()=>mode(true);
  $('freeMode').onclick=()=>mode(false);
  $('finish').onclick=()=>dialog.close();
  function updatePlay() {
    $('playShots').textContent=playing?'Ⅱ Пауза':'▶ Плей';
    $('playShots').title=playing?'Остановить показ':'Показывать снимки по кругу';
    $('playShots').setAttribute('aria-pressed',String(playing));
  }
  function pause() {
    clearTimeout(timer);
    playing=false;
    updatePlay();
  }
  function changeShot(delta) {
    $('benchFour').disabled=$('prevShot').disabled=$('nextShot').disabled=$('saveParts').disabled=true;
    const n=Number(slider.value)+delta;
    choose(n>Number(shots)?1:n,true);
  }
  // Start the next interval only after the requested image has finished loading.
  function schedule() {
    clearTimeout(timer);
    if(!playing || !dialog.open || !original.complete) return;
    $('axisTable').hidden=true;
    timer=setTimeout(()=>{
      if(playing && dialog.open) changeShot(1);
    },1000/rate);
  }
  $('playShots').onclick=()=>{
    playing=!playing;
    updatePlay();
    schedule();
  };
  $('shotRate').onclick=()=>{
    const rates=[1,2,5,10];
    rate=rates[(rates.indexOf(rate)+1)%rates.length];
    $('shotRate').textContent=rate+' снимк'+(rate===1?'ок':rate===2?'а':'ов')+'/с';
    schedule();
  };
  dialog.onclose=()=>{drag=null;pause()};
  $('prevShot').onclick=()=>{pause();changeShot(-1)};
  $('nextShot').onclick=()=>{pause();changeShot(1)};
  function launch(auto) {
    if(!original.complete || !original.naturalWidth) {
      direct=auto?'square':'free';
      return;
    }
    if(grid===1) document.querySelector('[data-grid="4"]').click();
    mode(auto,auto);
  }
  $('openFree').onclick=()=>launch(false);
  $('openSquare').onclick=()=>launch(true);
  const params=new URLSearchParams(location.search);
  let direct=params.get('assembly');
  const shot=Number(params.get('shot'));
  function loaded() {
    $('openFour').disabled=$('benchFour').disabled=$('open128').disabled=$('open168').disabled=$('openTriangles').disabled=$('openSquare').disabled=$('openFree').disabled=$('saveParts').disabled=false;
    if(dialog.open) {
      $('axisTable').hidden=true;
      prepare();
      if(gallery.checked) {useGallery();refresh();}
      else paint();
      schedule();
    }
    else if(direct==='four') {direct=null;FourSquares.open();}
    else if(['triangles','128','168'].includes(direct)) {
      mode(true,false,direct==='triangles'?32:Number(direct));
      direct=null;
    }
    else if(direct==='square' || direct==='free') {launch(direct==='square');direct=null;}
  }
  original.addEventListener('load',loaded);
  original.addEventListener('error',()=>{
    if(dialog.open) {
      pause();
      $('benchShot').textContent='Снимок не загрузился';
      $('prevShot').disabled=Number(slider.value)===1;
      $('nextShot').disabled=Number(slider.value)===Number(shots);
    }
  });
  // For a cached shot complete may already be true before study.js has
  // rebuilt the phase canvases. Its load listener must finish first.
  if(Number.isInteger(shot) && shot>1 && shot<=Number(shots)) choose(shot,true);
  else if(original.complete && original.naturalWidth) loaded();
})();
