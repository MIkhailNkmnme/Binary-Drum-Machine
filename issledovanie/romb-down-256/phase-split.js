// Each interval holds a residue class in original coordinate order.
// Splitting the interval puts even local positions before odd ones.
// The inverse interleaves siblings, including the final unpaired element.
function splitAxis(size) {
  let order=Uint16Array.from({length:size},(_,i)=>i),depth=0;
  const levels=[[0,size]];
  function move(target) {
    while(depth!==target) {
      const forward=depth<target;
      const cuts=levels[forward?depth:depth-1],next=new Uint16Array(size),children=[0];
      for(let k=1;k<cuts.length;k++) {
        const a=cuts[k-1],b=cuts[k],mid=a+Math.ceil((b-a)/2);
        if(mid<b) children.push(mid);
        children.push(b);
        for(let i=a;i<b;i++) {
          const j=((i-a)&1?mid:a)+((i-a)>>1);
          if(forward) next[j]=order[i];
          else next[i]=order[j];
        }
      }
      order=next;
      depth+=forward?1:-1;
      if(forward) levels[depth]=children;
    }
    const cuts=levels[depth],group=new Uint16Array(size);
    for(let k=1;k<cuts.length;k++) group.fill(k-1,cuts[k-1],cuts[k]);
    return {order,cuts,group,stride:2**depth};
  }
  return move;
}

function splitLayout(side,kind) {
  let size=side,index=null,offset=0;
  if(kind==='small') {
    // Residue (7,7) has an empty border. Keep the tight bounding box.
    size=(side+1)/16-2;offset=7+16;
    index=Int32Array.from({length:size*size},(_,i)=>
      (offset+16*Math.floor(i/size))*side+offset+16*(i%size));
  } else if(kind==='square-rings' || kind==='diamond-rings') {
    const rings=kind==='square-rings'?phaseRings(side,15,4):diamondRings(side,15,4);
    size=rings.w;index=rings.index;
  }
  const max=Math.ceil(Math.log2(size)),axisX=splitAxis(size),axisY=splitAxis(size);
  const data=new Uint32Array(size*size);
  const model={size,max,kind,data};
  function position(tick) {
    if(tick===model.tick)return;
    const x=axisX(Math.ceil(tick/2)),y=axisY(Math.floor(tick/2));
    Object.assign(model,{tick,x,y,stats:null});
  }
  function paint(pixels) {
    const {x,y}=model;
    for(let j=0,p=0;j<size;j++) {
      const row=y.order[j]*size;
      for(let i=0;i<size;i++,p++) {
        const source=row+x.order[i];
        data[p]=pixels[index?index[source]:source] || 0;
      }
    }
    if(model.stats)return;
    // Only geometry determines occupancy. A black zero has nonzero alpha.
    const nx=x.cuts.length-1,counts=new Uint32Array(nx*(y.cuts.length-1));
    let bits=0,low=Infinity,high=0,filled=0;
    for(let j=0,p=0;j<size;j++) {
      const base=y.group[j]*nx;
      for(let i=0;i<size;i++,p++) if(data[p]) {counts[base+x.group[i]]++;bits++;}
    }
    for(const n of counts) if(n) {filled++;low=Math.min(low,n);high=Math.max(high,n);}
    model.stats={bits,filled,low,high,counts,total:x.stride*y.stride};
  }
  return Object.assign(model,{position,paint});
}

function phaseSplitViewer({panel,wrap,picture,side,save,sync,render,show,digits}) {
  const controls=document.createElement('div');
  controls.className='split-tools';
  controls.innerHTML=`
    <label for="splitKind">Что разбираем</label>
    <select id="splitKind">
      <option value="raw">Исходный ромб</option>
      <option value="fold">Общий ромб</option>
      <option value="square">Квадрат</option>
      <option value="diamond-rings">Ромб с 4 поясами</option>
      <option value="square-rings">Квадрат с 4 поясами</option>
      <option value="small">Фаза ${(side+1)/16-2} × ${(side+1)/16-2} · (7, 7)</option>
    </select>
    <div class="choices"><button id="splitBoth">По двум осям</button><button id="splitOne">По одной</button></div>
    <div class="split-track"><b id="splitStep"></b><span id="splitStride"></span></div>
    <input id="splitRange" type="range" min="0" value="0" aria-label="Шаг разборки">
    <div class="choices"><button id="splitPrev">← Сборка</button><button id="splitNext">Разборка →</button></div>
    <div class="choices"><button id="splitStart">Собрать</button><button id="splitEnd">До бита</button></div>
    <div id="splitStats" aria-live="polite"></div>
    <div id="splitPoint"></div>
    <div class="choices"><a href="${side===511?'../':''}phase-split/">Как устроено ↗</a><button id="splitSave">PNG ↓</button></div>`;
  panel.append(controls);
  const marker=document.createElement('i');
  marker.className='split-point';
  wrap.append(marker);
  const kind=$('splitKind'),range=$('splitRange');
  let model=null,single=false,tick=0,pin=null;
  let pendingWave=null;
  const wave=phaseWave(controls,draw);
  $('waveIn').onclick=()=>wave.begin(model,true);
  $('waveOut').onclick=()=>wave.begin(model,false);
  panel.closest('dialog').addEventListener('close',wave.stop);
  const isSquare=()=>['square','square-rings'].includes(kind.value);
  function configure(name,axis,step,colour) {
    pendingWave=colour;
    if(Array.from(kind.options).some(o=>o.value===name))kind.value=name;
    single=axis==='one';
    tick=Number.isInteger(step) && step>=0 ? step*(single?1:2) : 0;
    pin=null;
  }
  function visible(on) {
    controls.hidden=!on;marker.hidden=true;
    if(!on && model) {wave.stop();model=null;}
  }
  function position() {
    const count=single?1:2;
    tick=Math.min(model.max*2,Math.max(0,tick));
    model.position(tick);
    range.max=model.max*2/count;range.value=tick/count;
    $('splitStep').textContent='Шаг '+range.value+' / '+range.max;
    $('splitStride').textContent='Шаг выборки '+model.x.stride+' × '+model.y.stride;
    $('splitBoth').setAttribute('aria-pressed',String(!single));
    $('splitOne').setAttribute('aria-pressed',String(single));
    $('splitPrev').disabled=$('splitStart').disabled=tick===0;
    $('splitNext').disabled=$('splitEnd').disabled=tick===model.max*2;
  }
  function geometry() {
    if(model?.kind!==kind.value) {
      model=splitLayout(side,kind.value);
      model.image=new ImageData(new Uint8ClampedArray(model.data.buffer),model.size,model.size);
    }
    position();
    return {w:model.size,h:model.size,l:0,t:0,data:model.data};
  }
  function detail() {
    const out=$('splitPoint');
    marker.hidden=true;
    if(!pin) {
      out.textContent='Выберите клетку на рисунке и проследите её путь. Колесо увеличивает до цифр.';
      return;
    }
    const {x,y,size,stats,data}=model;
    const i=x.order.indexOf(pin.x),j=y.order.indexOf(pin.y);
    const word=data[j*size+i],count=stats.counts[y.group[j]*(x.cuts.length-1)+x.group[i]];
    const value=word?(word&0x808080?'1':'0'):'пусто';
    out.textContent='('+pin.x+', '+pin.y+') → ('+i+', '+j+') · '+value+'\nФаза ('+pin.x%x.stride+', '+pin.y%y.stride+') · битов '+fmt(count);
    marker.style.left=(i+.5)*100/size+'%';marker.style.top=(j+.5)*100/size+'%';
    marker.hidden=false;
  }
  function inspect(i,j) {
    const {x,y}=model;
    const a=x.order[i],b=y.order[j];
    pin=pin?.x===a && pin?.y===b?null:{x:a,y:b};detail();
  }
  function paint(raw,assembled) {
    if(!raw || !model)return;
    const {size}=model;
    model.paint(isSquare() || kind.value==='fold'?assembled:raw);
    if(pendingWave==='in' || pendingWave==='out') {
      wave.begin(model,pendingWave==='in');pendingWave=null;
    } else {wave.capture(model);draw();}
    const {bits,filled,total,low,high}=model.stats;
    $('splitStats').textContent=size+' × '+size+' · битов '+fmt(bits)+'\nФаз '+fmt(total)+' · пустых '+fmt(total-filled)+
      '\n'+(high===1?'В каждой непустой фазе 1 бит':'Битов в непустой фазе '+fmt(low)+(low===high?'':'–'+fmt(high)));
    detail();
  }
  let drawnAxis=null;
  function draw() {
    const {size,image}=model;
    if(picture.width!==size || picture.height!==size) picture.width=picture.height=size;
    if(panel.closest('dialog').classList.contains('phase-map')){
      if(drawnAxis!==model.x){
        phaseMapView.blocks(picture,size,size,model.x,model.y,model.data);
        drawnAxis=model.x;
      }
    } else {
      drawnAxis=null;
      picture.getContext('2d').putImageData(image,0,0);
    }
    digits();
  }
  function adjust(value) {tick=value;position();render();}
  kind.onchange=()=>{wave.stop();pin=null;tick=0;sync();};
  $('splitPrev').onclick=()=>adjust(tick-(single?1:2));
  $('splitNext').onclick=()=>adjust(tick+(single?1:2));
  $('splitStart').onclick=()=>adjust(0);
  $('splitEnd').onclick=()=>adjust(model.max*2);
  $('splitOne').onclick=()=>{single=true;adjust(tick);};
  $('splitBoth').onclick=()=>{single=false;adjust(tick+(tick%2));};
  range.oninput=()=>adjust(+range.value*(single?1:2));
  $('splitSave').onclick=()=>save(picture,'split-'+kind.value+'-'+model.x.stride+'x'+model.y.stride);
  function open(name) {
    configure(name,'both',0);show('split');
  }
  function guides(ctx,left,top,unit,W,H) {
    const map=!!panel.closest('.phase-map');
    if(!model || (!map && $('twoLines').getAttribute('aria-pressed')!=='true'))return;
    const {size,x,y}=model;
    ctx.beginPath();ctx.strokeStyle=map?'#081019':'rgba(255,208,121,.82)';ctx.lineWidth=1;
    for(const [axis,horiz] of [[x,true],[y,false]]) {
      if(Math.max(1,Math.floor(size/axis.stride))*unit<7)continue;
      for(const cut of axis.cuts) {
        const u=(horiz?left:top)+cut*unit;
        if(u<0 || u>(horiz?W:H))continue;
        if(horiz){ctx.moveTo(u,top);ctx.lineTo(u,top+size*unit);}
        else {ctx.moveTo(left,u);ctx.lineTo(left+size*unit,u);}
      }
    }
    ctx.stroke();
  }
  return {configure,visible,geometry,paint,inspect,open,isSquare,guides};
}
