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
    $('foldCount').textContent=side+' × '+side+' · '+(eight?8:4)+(eight?' треугольников':' треугольника')+'\n'+
      fmt(unique)+' исходных клеток'+(copies?'\n+ '+fmt(copies)+' копий в углах':' · без копий');
    dirty=false;
  }
  function resize() {
    if(!dialog.open || panel.hidden) return;
    const limit=Math.min(plane.clientWidth,plane.clientHeight);
    const width=limit<side?limit:side*Math.floor(limit/side);
    wrap.style.width=wrap.style.height=width+'px';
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
    put(picture,side,side,output);
    $('foldScore').textContent='Оси '+axes((x,y)=>output[y*side+x])+' / '+2*(side-2);
  }
  function sync() {
    dirty=true;
    const pair=mode==='two',square=mode==='fold-square';
    panel.hidden=pair;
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
    const x=Math.floor((e.clientX-b.left)*side/b.width),y=Math.floor((e.clientY-b.top)*side/b.height);
    if(mode==='fold' && Math.abs(x-m)+Math.abs(y-m)>m) return;
    flip(swappedSide(x,y)?quarter(2*m-x,2*m-y):quarter(x,y));
  };
  preview.forEach((_,k)=>$('foldTurn'+k).onclick=()=>{turns[k]=(turns[k]+1)%4;sync();});
  $('foldReset').onclick=()=>{turns=[0,0];flips=0;eight=half=swapped=false;sync();};
  $('foldPNG').onclick=()=>save(picture,mode+'-'+(eight?8:4)+(mode==='fold-square'?(half?'-180':'-mirror'):'')+'-r'+turns.join('')+'-f'+flips+(swapped?'-swap':''));
  new ResizeObserver(resize).observe(plane);
  return {show,render,resize,fit,configure};
}
