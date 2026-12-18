// These squares are a reversible reindexing of the source diamond.
// No raster rotation, interpolation, duplicated cells or colour averaging.
(() => {
  'use strict';
  const n=(size+1)/2;
  const canvas=()=>document.createElement('canvas');
  const raw=canvas(),both=canvas();
  const src=raw.getContext('2d',{willReadFrequently:true});
  raw.width=raw.height=size;
  const dialog=document.createElement('dialog');
  dialog.id='twoViewer';
  dialog.setAttribute('aria-label','Два квадрата ромба');
  dialog.innerHTML=`
    <div class="two-head">
      <strong>Два квадрата · N=${size+1}</strong>
      <span id="twoShot"></span>
      <button id="twoClose" aria-label="Закрыть" title="Закрыть">×</button>
    </div>
    <div class="choices two-bar">
      <button id="twoPrev" title="Предыдущий снимок">◀</button>
      <button id="twoPlay">▶ Плей</button>
      <button id="twoNext" title="Следующий снимок">▶</button>
      <button id="twoRate" title="Скорость показа">5 снимков/с</button>
      <input id="twoRange" aria-label="Номер снимка" type="range" min="1" max="${shots}">
      <button id="twoReset">Сброс фаз</button>
      <button id="foldSwap" title="Поменять левый и правый секторы поворотом на 180°. Верх и низ остаются на месте">Лево ↔ Право</button>
      <button id="twoLines" aria-pressed="true">Границы</button>
      <button id="phaseMap" aria-pressed="false" title="Скрыть узор и показать границы и цвета фаз">Карта фаз</button>
    </div>
    <div class="two-fields"></div>
    <div class="two-foot">
      <button id="twoOriginal" title="Скачать восстановленный ромб"><canvas></canvas></button>
      <div><strong id="twoProof"></strong>
      <div>Выберите число фаз и нажмите на фрагмент. В целом квадрате нажатие открывает один бит. Координаты X и Y от нуля.</div></div>
      <div class="choices"><button id="twoPair">Пара PNG ↓</button><a href="two.gif" download>GIF ↓</a></div>
    </div>`;
  document.body.append(dialog);
  let playing=false,timer,rate=5,lines=true,frame=0,waiting=false;
  const squares=[];
  function save(c,tag) {
    const a=document.createElement('a');
    a.href=c.toDataURL();
    a.download='romb-'+frame+'-'+tag+(dialog.classList.contains('phase-map') && tag!=='restored'?'-map':'')+'.png';
    a.click();
  }
  function put(c,w,h,data) {
    if(c.width!==w || c.height!==h) {c.width=w;c.height=h;}
    const ctx=c.getContext('2d'),image=ctx.createImageData(w,h);
    new Uint32Array(image.data.buffer).set(data);
    ctx.putImageData(image,0,0);
  }
  // A phase address takes the lowest bit of each coordinate first.
  function pathName(x,y,depth) {
    const path=[];
    for(let i=0;i<depth;i++) path.push(keys[((x>>i)&1)+2*((y>>i)&1)]);
    return path.join('·');
  }
  function order(length,depth) {
    const stride=1<<depth;
    const indices=[],offsets=[],starts=[],groups=[];
    for(let i=0;i<stride;i++) {
      let offset=0;
      for(let bit=0;bit<depth;bit++) offset=2*offset+((i>>bit)&1);
      if(offset>=length) continue;
      starts.push(indices.length);
      for(let j=offset;j<length;j+=stride) {indices.push(j);offsets.push(offset);groups.push(starts.length-1);}
    }
    return {indices,offsets,starts,groups};
  }
  function field(k) {
    const side=n-k;
    const panel=document.createElement('div');
    panel.className='two-field';
    panel.innerHTML=`
      <div class="two-title"><b>${side} × ${side}</b><span>${fmt(side*side)} бит</span>
        <button class="two-png" title="Скачать текущий вид в натуральном размере">PNG ↓</button>
      </div>
      <div class="two-plane">
        <div class="two-raster"><canvas tabindex="0" aria-label="Квадрат ${side} на ${side}"></canvas><div class="two-guides"></div><i></i></div>
      </div>
      <div class="two-caption"></div>
      <div class="choices two-tools">
        <label>Фазы <select aria-label="Фазы квадрата ${side}"></select></label>
        <button class="two-up">↑ Выше</button>
        <button class="two-root">Целиком</button>
      </div>
      <div class="two-readout"></div>`;
    dialog.querySelector('.two-fields').append(panel);
    const find=s=>panel.querySelector(s);
    const img=find('canvas'),wrap=find('.two-raster'),plane=find('.two-plane');
    const select=find('select'),box=find('i'),guides=find('.two-guides');
    const up=find('.two-up'),root=find('.two-root'),png=find('.two-png');
    select.id='twoDepth'+k;img.id='twoMap'+k;
    const data=new Uint32Array(side*side);
    let x=0,y=0,depth=0,level=0,step=1,w,h,cols,rows,point;
    function dimensions() {
      step=1<<depth;
      w=Math.ceil((side-x)/step);
      h=Math.ceil((side-y)/step);
      return Math.ceil(Math.log2(Math.max(w,h)));
    }
    function layout() {
      const last=dimensions();
      level=Math.min(level,last);
      select.replaceChildren(new Option('Целиком',0));
      for(let i=1;i<=last;i++) {
        const count=Math.min(w,1<<i)*Math.min(h,1<<i);
        select.add(new Option(fmt(count)+(i===last?' · биты':''),i));
      }
      select.value=level;
      select.disabled=!last;
      up.disabled=depth===0;
      root.disabled=!depth&&!level;
      point=null;box.hidden=true;
      cols=order(w,level);rows=order(h,level);
      guides.replaceChildren();
      if(lines && level>0 && level<=4 && level<last) {
        for(const [group,len,key] of [[cols,w,'left'],[rows,h,'top']]) {
          for(const a of group.starts.slice(1)) {
            const line=document.createElement('span');
            line.style[key]=100*a/len+'%';
            line.className=key;
            guides.append(line);
          }
        }
      }
      const branch=depth?pathName(x,y,depth)+' · ':'';
      const count=cols.starts.length*rows.starts.length;
      find('.two-caption').textContent=branch+w+' × '+h+(level?' · '+'фаз '+fmt(count):'');
      resize();
    }
    function resize() {
      if(!dialog.open) return;
      const limit=Math.min(plane.clientWidth,plane.clientHeight);
      const span=1<<Math.ceil(Math.log2(Math.max(w,h)));
      const unit=span<=limit?Math.floor(limit/span):limit/span;
      wrap.style.width=w*unit+'px';
      wrap.style.height=h*unit+'px';
    }
    function readout() {
      const out=find('.two-readout');
      if(!point && (w>1 || h>1)) {
        out.textContent=level?'Шаг выборки '+(step<<level)+(cols.starts.length===w && rows.starts.length===h?' · выберите бит':' · выберите фазу'):'Шаг выборки '+step+' · выберите бит';
        return;
      }
      const [i,j]=point??[0,0],u=x+cols.indices[i]*step,v=y+rows.indices[j]*step;
      const word=data[v*side+u];
      const rgb=[0,8,16].map(b=>((word>>>b)&255).toString(16).padStart(2,'0')).join('');
      const a=x+cols.offsets[i]*step,b=y+rows.offsets[j]*step;
      const tag=level?pathName(a,b,depth+level)+' · ':'';
      out.textContent=tag+'X '+(u+v+k)+' · Y '+(n-1+v-u)+' · '+((word&0x808080)?1:0)+' · #'+rgb;
    }
    function render() {
      if(dialog.classList.contains('phase-map')){
        const stride=step<<level;
        phaseMapView.blocks(img,w,h,{order:cols.indices.map(i=>x+i*step),stride,count:cols.starts.length},
          {order:rows.indices.map(j=>y+j*step),stride,count:rows.starts.length});
      } else {
        const display=new Uint32Array(w*h);
        for(let j=0;j<h;j++) {
          const base=(y+step*rows.indices[j])*side+x;
          for(let i=0;i<w;i++) display[j*w+i]=data[base+step*cols.indices[i]];
        }
        put(img,w,h,display);
      }
      readout();
    }
    function update() {layout();render();}
    function reset() {x=y=depth=level=0;update();}
    function locate(e) {
      const r=img.getBoundingClientRect();
      const i=Math.min(w-1,Math.max(0,Math.floor((e.clientX-r.left)*w/r.width)));
      const j=Math.min(h-1,Math.max(0,Math.floor((e.clientY-r.top)*h/r.height)));
      return [i,j];
    }
    function highlight(next) {
      point=next;
      const [i,j]=point;
      const rect=(a,b,key,len,which)=>{
        const first=level?a.starts[b]:key;
        const next=level?(a.starts[b+1]??len):key+1;
        box.style[which]=100*first/len+'%';
        box.style[which==='left'?'width':'height']=100*(next-first)/len+'%';
      };
      rect(cols,cols.groups[i],i,w,'left');
      rect(rows,rows.groups[j],j,h,'top');
      box.hidden=false;readout();
    }
    img.onpointermove=e=>highlight(locate(e));
    img.onpointerleave=()=>{point=null;box.hidden=true;readout();};
    function enter([i,j]) {
      if(w===1 && h===1) return;
      if(level) {
        x+=step*cols.offsets[i];y+=step*rows.offsets[j];depth+=level;
      } else {
        x+=step*i;y+=step*j;depth+=Math.ceil(Math.log2(Math.max(w,h)));
      }
      level=0;update();
    }
    img.onclick=e=>enter(locate(e));
    img.onkeydown=e=>{
      if(e.key==='Enter') {e.preventDefault();enter(point??[0,0]);return;}
      const dir={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[e.key];
      if(!dir) return;
      e.preventDefault();
      const [i,j]=point??[0,0];
      highlight([(i+dir[0]+w)%w,(j+dir[1]+h)%h]);
    };
    up.onclick=()=>{if(depth) {depth--;x%=1<<depth;y%=1<<depth;level=0;update();}};
    root.onclick=reset;
    select.onchange=()=>{level=Number(select.value);update();};
    png.onclick=()=>save(img,'sq-'+side+'-x'+x+'-y'+y+'-d'+depth+'-l'+level);
    new ResizeObserver(resize).observe(plane);
    layout();
    return {data,side,render,reset,update,resize,img};
  }
  squares.push(field(0),field(1));
  let shotPixels;
  const fold=createTriangleFold(dialog,squares,n,put,save,()=>shotPixels);
  const proof=$('twoOriginal').querySelector('canvas');
  function unpack() {
    src.clearRect(0,0,size,size);
    src.drawImage(original,0,0);
    const input=new Uint32Array(src.getImageData(0,0,size,size).data.buffer);
    shotPixels=input;
    const rebuilt=new Uint32Array(input.length);
    for(const [k,{side,data}] of squares.entries()) {
      for(let v=0;v<side;v++) for(let u=0;u<side;u++) {
        const x=u+v+k,y=n-1+v-u;
        data[v*side+u]=input[y*size+x];
      }
    }
    // Invert using the two diagonal coordinates of each point of the diamond.
    for(let y=0;y<size;y++) {
      const extent=Math.min(y,size-1-y);
      for(let x=n-1-extent;x<=n-1+extent;x++) {
        const a=x-y+n-1,b=x+y-n+1;
        const grid=squares[a&1];
        rebuilt[y*size+x]=grid.data[(b>>1)*grid.side+(a>>1)];
      }
    }
    let errors=0;
    for(let i=0;i<input.length;i++) if(input[i]!==rebuilt[i]) errors++;
    put(proof,size,size,rebuilt);
    $('twoProof').textContent='Проверено '+fmt(n*n+(n-1)**2)+' клеток · отличий '+fmt(errors);
    $('twoProof').classList.toggle('mismatch',!!errors);
    frame=start+size*Number(slider.value);
    $('twoShot').textContent=$('where').textContent;
    $('twoRange').value=slider.value;
    if(!dialog.classList.contains('folding'))for(const f of squares) f.render();
    fold.render();
  }
  function sheet() {
    const [a,b]=squares.map(s=>s.img);
    both.width=a.width+b.width+5;
    both.height=Math.max(a.height,b.height);
    const ctx=both.getContext('2d');
    ctx.fillStyle='#1c3744';ctx.fillRect(0,0,both.width,both.height);
    ctx.drawImage(a,0,0);ctx.drawImage(b,a.width+5,0);
    return both;
  }
  function schedule() {
    clearTimeout(timer);
    if(dialog.open && playing && !waiting) timer=setTimeout(()=>move(1),1000/rate);
  }
  function play(on) {
    playing=on;
    $('twoPlay').textContent=on?'Ⅱ Пауза':'▶ Плей';
    $('twoPlay').setAttribute('aria-pressed',String(on));
    schedule();
  }
  function move(delta) {
    if(waiting || !dialog.open) return;
    const idx=(Number(slider.value)-1+delta+Number(shots))%Number(shots)+1;
    if(idx===Number(slider.value)) return;
    waiting=true;
    $('twoPrev').disabled=$('twoNext').disabled=true;
    choose(idx,true);
  }
  function open() {
    if(!original.complete || !original.naturalWidth) {pending=true;return;}
    pending=false;
    dialog.showModal();
    unpack();
    if(fitOnce) {fitOnce=false;fold.fit();}
    for(const f of squares) f.resize();
    fold.resize();
  }
  $('twoClose').onclick=()=>dialog.close();
  dialog.onclose=()=>play(false);
  $('twoOriginal').onclick=()=>save(proof,'restored');
  $('twoPair').onclick=()=>save(sheet(),'two');
  $('twoReset').onclick=()=>squares.forEach(f=>f.reset());
  function toggleLines(){
    lines=!lines;
    $('twoLines').setAttribute('aria-pressed',String(lines));
    squares.forEach(f=>f.update());
    fold.redrawGuides();
  }
  $('twoLines').onclick=toggleLines;
  $('twoRange').max=shots;
  $('twoRange').oninput=e=>{
    play(false);
    const target=Number(e.target.value);
    if(target===Number(slider.value)) return;
    waiting=true;
    choose(target,true);
  };
  $('twoPrev').onclick=()=>{play(false);move(-1);};
  $('twoNext').onclick=()=>{play(false);move(1);};
  $('twoPlay').onclick=()=>play(!playing);
  $('twoRate').onclick=()=>{
    const speeds=[1,2,5,10];
    rate=speeds[(speeds.indexOf(rate)+1)%speeds.length];
    $('twoRate').textContent=rate+' снимк'+(rate===1?'ок':rate===2?'а':'ов')+'/с';
    schedule();
  };
  dialog.onkeydown=e=>{
    if(e.defaultPrevented || ['SELECT','INPUT'].includes(e.target.tagName)) return;
    if(e.key==='ArrowLeft' || e.key==='ArrowRight') {
      e.preventDefault();play(false);move(e.key==='ArrowRight'?1:-1);
    }
  };
  const params=new URLSearchParams(location.search);
  const directMode=params.get('assembly');
  let pending=['two','fold','fold-square'].includes(directMode);
  fold.show(pending?directMode:'two');
  const assembled=directMode==='fold' || directMode==='fold-square';
  let fitOnce=assembled && params.get('fit')==='1';
  if(assembled && params.get('cut')==='8') $('foldEight').click();
  if(pending) fold.configure(params);
  if((directMode==='fold-square' && !params.has('split')) || (assembled && params.get('lines')==='0')) toggleLines();
  for(const [id,mode] of [['openTwo','two'],['openFold','fold'],['openFoldSquare','fold-square']]) {
    $(id).onclick=()=>{fold.show(mode);open();};
  }
  original.addEventListener('load',()=>{
    waiting=false;
    $('twoPrev').disabled=$('twoNext').disabled=false;
    if(dialog.open) {unpack();schedule();}
    else if(pending) open();
  });
  original.addEventListener('error',()=>{
    if(!dialog.open) return;
    play(false);waiting=false;
    $('twoShot').textContent='Не удалось загрузить снимок';
    $('twoPrev').disabled=$('twoNext').disabled=false;
  });
  if(pending && original.complete && original.naturalWidth && original.currentSrc===original.src) open();
})();
