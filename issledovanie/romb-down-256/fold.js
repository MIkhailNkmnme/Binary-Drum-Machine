// Reassemble the two parity squares using only integer coordinates.
function createTriangleFold(dialog,squares,n,put,save) {
  const m=n-1, side=2*m+1, total=n*n+m*m;
  const fields=dialog.querySelector('.two-fields');
  const nav=document.createElement('div');
  nav.className='choices fold-nav';
  nav.innerHTML=`
    <button id="foldPair">Два квадрата</button>
    <button id="foldDiamond">Общий ромб</button>
    <button id="foldSquare">Квадрат</button>`;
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
      <div class="fold-hint">Нажмите на четверть рисунка для отражения. Нажмите на исходный квадрат для поворота на 90°.</div>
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
      <select id="extendLevel" aria-label="Уровни фрактала" title="Число рядов уменьшенных копий"></select>
    </div>
    <span id="extendScore" title="Совпадение цвета на двух сторонах каждого стыка"></span>`;
  nav.after(bar);
  const levels=Math.log2(n);
  for(let i=1;i<=levels;i++) $('extendLevel').add(new Option('Ур. '+i,i));
  let sides=0,tree=false,level=3,extension=null;
  function extensionControls() {
    bar.hidden=mode!=='fold-square';
    for(let i=0;i<4;i++) active('extend'+i,!!(sides&(1<<i)));
    active('extendAll',sides===15);
    active('extendHalf',!tree);
    active('extendTree',tree);
    $('extendLevel').value=level;
    $('extendLevel').disabled=!tree;
  }
  for(let i=0;i<4;i++) $('extend'+i).onclick=()=>{sides^=1<<i;sync();};
  $('extendAll').onclick=()=>{sides=sides===15?0:15;sync();};
  $('extendHalf').onclick=()=>{tree=false;if(!sides)sides=4;sync();};
  $('extendTree').onclick=()=>{tree=true;if(!sides)sides=15;sync();};
  $('extendLevel').onchange=e=>{level=Number(e.target.value);sync();};

  function geometry() {
    if(mode!=='fold-square' || !sides) return null;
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

  function paintExpansion() {
    const e=extension;
    if(e) {
      for(let i=0;i<e.index.length;i++) e.data[i]=output[e.index[i]];
      put(picture,e.w,e.h,e.data);
    } else put(picture,side,side,output);
    if(mode!=='fold-square') return;
    const scores=[];
    if(e && tree) {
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
    $('extendScore').textContent=(e&&tree?'Стык ':'Края ')+scores.join(' · ')+' из '+side;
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
    if(mode==='fold-square') {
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
    $('foldCount').textContent=(extension?.w??side)+' × '+(extension?.h??side)+' · '+(eight?8:4)+(eight?' треугольников':' треугольника')+'\n'+
      fmt(unique)+' исходных клеток'+(copies?'\n+ '+fmt((extension?extension.w*extension.h:side*side)-unique)+' копий':' · без копий');
    dirty=false;
  }
  function resize() {
    if(!dialog.open || panel.hidden) return;
    const {w,h,l,t}=extension??{w:side,h:side,l:0,t:0};
    const scale=Math.min(plane.clientWidth/w,plane.clientHeight/h);
    const unit=scale<1?scale:Math.floor(scale);
    wrap.style.width=w*unit+'px';
    wrap.style.height=h*unit+'px';
    Object.assign(wrap.querySelector('svg').style,{left:l*unit+'px',top:t*unit+'px',width:side*unit+'px',height:side*unit+'px'});
  }
  function render() {
    if(panel.hidden) return;
    if(dirty) plan();
    squares.forEach(({side:s,data},k)=>{
      const target=colors.subarray(k?n*n:0,k?total:n*n);
      if(!turns[k]) target.set(data);
      else for(let y=0;y<s;y++) for(let x=0;x<s;x++) {
        target[y*s+x]=data[rotateIndex(s,x,y,turns[k])];
      }
      put(preview[k],s,s,target);
    });
    for(let i=0;i<refs.length;i++) output[i]=refs[i]<0?0:colors[refs[i]];
    paintExpansion();
    $('foldScore').textContent='Оси '+axes((x,y)=>output[y*side+x])+' / '+2*(side-2);
  }
  function sync() {
    dirty=true;
    const pair=mode==='two',square=mode==='fold-square';
    panel.hidden=pair;
    extensionControls();
    extension=geometry();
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
    dialog.querySelector('.two-head strong').textContent=(pair?'Два квадрата':square?'Квадрат':'Общий ромб')+' · N='+2*n;
    resize();render();
    if(pair) squares.forEach(f=>f.resize());
  }
  function show(next) {
    mode=next;
    sync();
    dialog.scrollTop=0;
  }
  function configure(params) {
    const angles=params.get('turns'),mask=Number(params.get('flips'));
    if(/^[0-3]{2}$/.test(angles)) turns=angles.split('').map(Number);
    if(Number.isInteger(mask) && mask>=0 && mask<16) flips=mask;
    swapped=params.get('swap')==='1';
    const maskSides=Number(params.get('sides'));
    if(Number.isInteger(maskSides) && maskSides>=0 && maskSides<=15) sides=maskSides;
    tree=params.get('tree')==='1';
    const rows=Number(params.get('levels'));
    if(Number.isInteger(rows) && rows>=1 && rows<=levels) level=rows;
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
    const p=extension?extension.index[j*extension.w+i]:j*side+i;
    const x=p%side,y=Math.floor(p/side);
    if(mode==='fold' && Math.abs(x-m)+Math.abs(y-m)>m) return;
    flip(swappedSide(x,y)?quarter(2*m-x,2*m-y):quarter(x,y));
  };
  preview.forEach((_,k)=>$('foldTurn'+k).onclick=()=>{turns[k]=(turns[k]+1)%4;sync();});
  $('foldReset').onclick=()=>{turns=[0,0];flips=sides=0;level=3;eight=half=swapped=tree=false;sync();};
  $('foldPNG').onclick=()=>save(picture,mode+'-'+(eight?8:4)+(mode==='fold-square'?(half?'-180':'-mirror'):'')+'-r'+turns.join('')+'-f'+flips+(swapped?'-swap':'')+(extension?'-s'+sides+(tree?'-tree'+level:''):''));
  new ResizeObserver(resize).observe(plane);
  return {show,render,resize,fit,configure};
}
