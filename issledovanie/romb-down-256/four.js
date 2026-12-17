// Four views of one fixed 168-piece assembly. The two side sheets contain
// 16 independent triangular slots each. Neither solver sees the centre or corners.
const FourSquares=(()=>{
  'use strict';
  // Poses from the published 168 examples (shots 34 and 66), held throughout playback.
  const examples={"255":[3,11,7,14,9,0,12,5,72,54,57,75,40,62,33,35,19,58,45,76,48,17,42,24,21,28,71,65,26,60,79,30,66,47,68,37,51,53,38,23,305,112,286,185,256,149,290,99,102,271,151,248,259,138,154,328,124,129,306,119,235,314,161,252,104,178,322,95,267,246,85,213,251,90,101,236,140,134,198,295,211,88,301,325,200,298,206,167,145,142,193,131,96,317,330,187,263,278,327,174,284,137,106,264,218,108,196,205,302,335,190,122,223,225,86,255,156,162,83,115,296,189,214,92,171,181,242,208,220,226,277,168,308,233,281,319,176,110,158,311,320,274,126,147,244,282,182,152,261,217,164,293,116,202,121,268,240,238,132,272,194,288,333,173,231,228,81,312],"511":[1,10,15,12,8,2,5,7,28,59,78,39,47,70,31,32,67,57,40,63,73,55,35,22,75,17,20,27,69,49,24,65,19,61,76,45,51,52,37,43,257,168,192,329,113,208,248,81,201,264,220,226,89,99,303,326,97,87,147,92,314,149,196,275,214,128,125,308,316,245,282,212,251,242,91,211,218,236,247,321,323,289,114,269,206,335,204,110,296,137,174,163,140,83,239,217,224,233,298,127,119,254,278,144,261,108,84,173,161,223,270,267,133,122,324,139,107,234,130,181,191,185,117,332,252,307,156,154,312,150,101,229,258,300,179,285,94,171,189,187,276,143,103,262,290,203,195,105,230,159,135,241,330,295,304,165,310,272,120,177,198,167,292,281,182,152,287,318]};
  const names=['Центр','Углы 1–4','Верх и низ','Лево и право'];
  const labels=['8 треугольников','128 треугольников','16 треугольников','16 треугольников'];
  const make=d=>Object.assign(document.createElement('canvas'),{width:d,height:d});
  const read=c=>new Uint32Array(c.getContext('2d').getImageData(0,0,c.width,c.height).data.buffer);
  const bit=p=>(p&0x808080)!==0;

  // Turn four half-squares through 45 degrees into the four sectors of a square.
  // An odd row of length 2s+1 carries all s+1 samples from u+v=s.
  function sectorMap(d) {
    const width=4*d, area=d*d, map=new Int32Array(width*width).fill(-1);
    for(let cell=0;cell<4;cell++) {
      const x0=(cell%2)*2*d,y0=(cell>>1)*2*d;
      for(let y=0;y<d;y++) {
        const s=d-1-y;
        for(let k=0;k<=2*s;k++) {
          const u=k>>1,v=s-u;
          let a=y+k,b=y;
          for(let r=0;r<4;r++) {
            map[(y0+b)*width+x0+a]=(4*cell+r)*area+v*d+u;
            [a,b]=[2*d-1-b,a];
          }
        }
      }
    }
    if(map.includes(-1)) throw Error('Пустая клетка в сборке полос');
    const links=new Map();
    function edge(i,j) {
      const a=Math.floor(map[i]/area),b=Math.floor(map[j]/area);
      if(a===b) return;
      const key=a*16+b;
      if(!links.has(key)) links.set(key,{a,b,left:[],right:[]});
      const e=links.get(key);
      e.left.push(map[i]%area);
      e.right.push(map[j]%area);
    }
    for(let i=0;i<map.length;i++) {
      if(i%width) edge(i-1,i);
      if(i>=width) edge(i-width,i);
    }
    return {map,width,area,edges:[...links.values()]};
  }
  function optimize({edges,width},samples,prior) {
    const weight=1+edges.reduce((n,l)=>n+l.left.length,0);
    const costs=edges.map(({a,b,left,right})=>{
      const table=new Int32Array(1024);
      for(let p=0;p<32;p++) for(let q=0;q<32;q++) {
        const x=samples[p],y=samples[q];
        let score=0;
        for(let i=0;i<left.length;i++) {
          const l=x[left[i]],r=y[right[i]];
          if(l!==r) score+=bit(l)===bit(r)?1:weight+1;
        }
        table[p*32+q]=score;
      }
      return {a,b,table};
    });
    const work=prior.slice();
    function score() {
      let total=0;
      for(const e of costs) total+=e.table[work[e.a]*32+work[e.b]];
      return total;
    }
    let best=work.slice(),low=score(),seed=351;
    const rnd=()=>((seed=Math.imul(seed,1664525)+1013904223>>>0)/4294967296);
    for(let pass=0;pass<8;pass++) {
      work.splice(0,16,...best);
      let heat=weight*width*.12,now=low;
      for(let t=0;t<11000;t++) {
        const i=Math.floor(rnd()*16),j=rnd()<.25?i:Math.floor(rnd()*16);
        const x=work[i],y=work[j];
        work[i]=y^Number(rnd()<.5);
        work[j]=x^Number(i===j || rnd()<.5);
        const next=score();
        if(next<=now || rnd()<Math.exp((now-next)/heat)) {
          now=next;
          if(now<low) {best=work.slice();low=now;}
        } else {work[i]=x;work[j]=y;}
        heat*=.9992;
      }
    }
    return best;
  }
  function compose(scene,state,axis) {
    const puzzle=TriangleAssembly.create(scene,read);
    const d=scene.side/6;
    const sectors=sectorMap(d), {map,width,area}=sectors;
    const canvases=[make(width),make(2*d),make(width),make(width)];
    const contexts=canvases.map(c=>c.getContext('2d'));
    const output=contexts[2].createImageData(width,width);
    const pixels=new Uint32Array(output.data.buffer);
    // Slots 0..7 centre, 8..23 top/bottom, 24..39 left/right, 40..167 corners.
    const orders=[0,1].map(()=>Array.from({length:16},(_,i)=>2*i));
    function render(optimizeNow) {
      const inputs=Array.from(phases.children,e=>e.firstChild);
      puzzle.load(TriangleAssembly.split(inputs,168,read),axis);
      const src=puzzle.raster(state);
      contexts[0].drawImage(src,d,d,width,width,0,0,width,width);
      for(let i=0;i<4;i++) {
        const x=i%2*d,y=(i>>1)*d;
        contexts[1].drawImage(src,x*5,y*5,d,d,x,y,d,d);
      }
      for(let g=0;g<2;g++) {
        const pieces=Array.from({length:32},(_,i)=>puzzle.part(state[8+g*16+(i>>1)].pose^(i&1)));
        if(optimizeNow) orders[g]=optimize(sectors,pieces,orders[g]);
        const parts=orders[g].map(p=>pieces[p]);
        for(let j=0;j<map.length;j++) {
          const p=map[j];
          pixels[j]=parts[Math.floor(p/area)][p%area];
        }
        contexts[g+2].putImageData(output,0,0);
      }
    }
    return {canvases,render,orders};
  }
  const viewer=document.createElement('dialog');
  viewer.id='fourViewer';
  viewer.setAttribute('aria-label','Четыре квадрата из 168 деталей');
  viewer.innerHTML=`
    <div id="fourGrid"></div>
    <div id="fourPanel">
      <div class="bench-heading"><strong>Четыре квадрата</strong><button id="fourClose" title="Закрыть" aria-label="Закрыть">×</button></div>
      <div id="fourShot"></div>
      <div class="choices">
        <button id="fourPrev">← Снимок</button><button id="fourNext">Снимок →</button>
        <button id="fourPlay">▶ Плей</button><button id="fourRate">5 снимков/с</button>
        <button id="fourAll">Все четыре</button><button id="fourSave">Общий PNG ↓</button>
        <button id="fourFit" title="Заново подобрать соседей для двух квадратов из полос">Подобрать полосы</button>
      </div>
      <p>Центр сохранён целиком. Углы соединены в исходном порядке.</p>
      <div class="four-key" aria-label="Порядок углов"><b>1</b><b>2</b><b>3</b><b>4</b></div>
      <p>Верх и низ образуют третий квадрат, левая и правая стороны — четвёртый. Треугольники полос развёрнуты на 45°.</p>
      <p>Нажмите на квадрат, чтобы рассмотреть его. Плей сохраняет расстановку. «Подобрать полосы» меняет только два последних квадрата.</p>
    </div>`;
  document.body.append(viewer);
  const gridBox=$('fourGrid');
  const cards=names.map((name,i)=>{
    const el=document.createElement('figure');
    el.innerHTML='<button class="fourImage" aria-label="Увеличить · '+name+'"></button>'+
      '<figcaption><b>'+name+'</b><span>'+labels[i]+'</span><button class="fourPNG">PNG ↓</button></figcaption>';
    gridBox.append(el);
    el.firstChild.onclick=()=>focus(focused===i?-1:i);
    el.querySelector('.fourPNG').onclick=()=>save(group.canvases[i],['center','corners','top-bottom','left-right'][i]);
    return el;
  });
  let group=null,focused=-1,timer,playing=false,rate=5,frame,waiting=false;
  function focus(index) {
    focused=index;
    gridBox.classList.toggle('one',index!==-1);
    cards.forEach((card,i)=>{
      card.hidden=index!==-1 && i!==index;
      card.firstChild.setAttribute('aria-label',index===i?'Показать все квадраты':'Увеличить · '+names[i]);
    });
    $('fourAll').disabled=index===-1;
  }
  function save(c,tag) {
    const a=document.createElement('a');
    a.download='romb-'+frame+'-'+tag+'.png';
    a.href=c.toDataURL();
    a.click();
  }
  $('fourSave').onclick=()=>{
    const d=group.canvases[0].width,c=make(2*d),ctx=c.getContext('2d');
    ctx.imageSmoothingEnabled=false;
    group.canvases.forEach((pic,i)=>ctx.drawImage(pic,(i%2)*d,(i>>1)*d,d,d));
    save(c,'four');
  };
  function schedule() {
    clearTimeout(timer);
    if(playing && !waiting && viewer.open) timer=setTimeout(()=>go(1),1000/rate);
  }
  function play(on) {
    playing=on;
    $('fourPlay').textContent=on?'Ⅱ Пауза':'▶ Плей';
    $('fourPlay').setAttribute('aria-pressed',String(on));
    schedule();
  }
  function go(delta) {
    if(waiting || !viewer.open) return;
    waiting=true;
    $('fourPrev').disabled=$('fourNext').disabled=$('fourFit').disabled=true;
    choose((Number(slider.value)-1+delta+Number(shots))%Number(shots)+1,true);
  }
  function update(fit=false) {
    if(!viewer.open) return;
    group.render(fit);
    frame=start+size*Number(slider.value);
    $('fourShot').textContent=$('where').textContent;
    waiting=false;
    $('fourPrev').disabled=$('fourNext').disabled=$('fourFit').disabled=false;
    schedule();
  }
  function open(state,axis) {
    if(grid!==4) document.querySelector('[data-grid="4"]').click();
    const scene=TriangleAssembly.scene(size,168,window.diamondLayouts[4].tiles);
    const pieces=state??examples[size].map((pose,i)=>({pose,rot:scene.tiles[i>>1].parity}));
    group=compose(scene,pieces,axis??{single:'left',double:'both'});
    cards.forEach((el,i)=>el.firstChild.replaceChildren(group.canvases[i]));
    focus(-1);
    viewer.showModal();
    update(true);
  }
  $('fourPrev').onclick=()=>{play(false);go(-1);};
  $('fourNext').onclick=()=>{play(false);go(1);};
  $('fourPlay').onclick=()=>play(!playing);
  $('fourRate').onclick=()=>{
    const rates=[1,2,5,10];
    rate=rates[(rates.indexOf(rate)+1)%rates.length];
    $('fourRate').textContent=rate+' снимк'+(rate===1?'ок':rate===2?'а':'ов')+'/с';
    schedule();
  };
  $('fourFit').onclick=()=>{play(false);update(true);};
  $('fourAll').onclick=()=>focus(-1);
  $('fourClose').onclick=()=>viewer.close();
  viewer.onclose=()=>{
    play(false);waiting=false;group=null;
    cards.forEach(el=>el.firstChild.replaceChildren());
  };
  viewer.onkeydown=e=>{
    if(e.key==='ArrowRight' || e.key==='ArrowLeft') {
      e.preventDefault();
      play(false);go(e.key==='ArrowRight'?1:-1);
    }
  };
  original.addEventListener('load',()=>update());
  original.addEventListener('error',()=>{
    if(!viewer.open) return;
    play(false);waiting=false;
    $('fourShot').textContent='Снимок не загрузился';
    $('fourPrev').disabled=$('fourNext').disabled=false;
  });
  $('openFour').onclick=()=>open();
  return {open};
})();
