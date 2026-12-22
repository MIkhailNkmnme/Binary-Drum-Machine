'use strict';
const PyramidRings=(()=>{
  const disk=$('topDisk'), ctx=disk.getContext('2d'), tau=2*Math.PI;
  const colors=['#72e6d8','#f493c1','#fa7765'], gold='#ffc269';
  const gray=i=>i^(i>>1);
  const binary=(n,h)=>n.toString(2).padStart(h,'0');
  const seq=n=>Array.from({length:n},(_,i)=>i);
  const levels=seq(9).slice(1);
  const cache=new Map(), undo=[];
  let rings,kind,h,pos,armed=false,drag;
  function node(k,n) {
    const key=binary(n,k);
    if (!cache.has(key)) {
      const phases=[0,1].map(p=>[...key].filter((_,j)=>j%2===p).join(''));
      cache.set(key,{key,phases,p:Phases.pyramid(key)});
    }
    return cache.get(key);
  }
  // На уровне 1 вторая фаза пуста и совпадением не считается.
  function common(k,a,b) {
    const u=node(k,a), v=node(k,b);
    for (let j=0;j<2;j++) if (u.phases[j] && u.phases[j]===v.phases[j]) return j;
    return 2;
  }
  function order(k,alternate) {
    if (!alternate || k===1) return seq(2**k).map(gray);
    const nx=2**Math.ceil(k/2), ny=2**Math.floor(k/2);
    let x=0,y=0;
    const result=[];
    for (let i=0;i<2**k;i++) {
      const a=binary(gray(x),Math.ceil(k/2)), b=binary(gray(y),Math.floor(k/2));
      let s='';
      for (let j=0;j<k;j++) s+=(j%2?b:a)[j>>1];
      result.push(parseInt(s,2));
      if (i%2===0) x=(x+1)%nx;
      else y=(y+(x===0?ny-1:1))%ny;
    }
    return result;
  }
  function save() {
    undo.push({rings:rings.map(r=>r.slice()),kind,h,pos});
    if (undo.length>100) undo.shift();
  }
  function preset(which) {
    const n=rings?.[h][pos];
    if (kind===which) return;
    if (rings) save();
    kind=which;
    rings=[[],...levels.map(k=>order(k,kind==='alternate'))];
    if (n!==undefined) pos=rings[h].indexOf(n);
    armed=false;
    render();
  }
  const wrap=(i,k=h)=>(i+2**k)%(2**k);
  const angle=(k,i)=>tau*(i+.5)/2**k;
  const radius=k=>k*84;
  const xy=(a,r)=>[Math.sin(a)*r,-Math.cos(a)*r];
  const point=(k,i)=>xy(angle(k,i),radius(k));
  let route=[], skipped=0, current=0;
  const standardRows=()=>ZZ_INITIAL_ROWS.slice(1,9);
  function sequence(rows) {
    const valid=rows.filter(s=>s.length<=8);
    if (!valid.length || rows.some(s=>!/^[01]+$/.test(s))) {
      $('seqStatus').textContent='Введите двоичные строки через запятую. Нужна хотя бы одна длиной от 1 до 8 бит.';
      return;
    }
    skipped=rows.length-valid.length;
    route=valid.map(s=>({s,k:s.length,v:parseInt(s,2)}));
    $('seqText').value=rows.join(', ');
    $('seqText').scrollLeft=0;
    visit(0);
  }
  function visit(i) {
    current=i;
    const {k,v}=route[i];
    navigate(k,v);
  }
  function isChild(a,b) {
    return b.k===a.k+1 && (b.v>>1)===a.v;
  }
  function showSequence() {
    const strip=$('seqSteps');
    strip.replaceChildren();
    $('seqHide').disabled=!route.length;
    if (!route.length) { $('seqStatus').textContent=''; return; }
    if (route[current].k!==h || route[current].v!==rings[h][pos]) {
      const found=route.findIndex(a=>a.k===h && a.v===rings[h][pos]);
      if (found>=0) current=found;
    }
    let matches=0;
    route.forEach((a,i)=>{
      if (i) {
        const ok=isChild(route[i-1],a);
        if (ok) matches++;
        const arrow=document.createElement('span');
        arrow.textContent=ok?'→':'↛';
        arrow.title=ok?'Прямой потомок':'Нет прямого родства';
        strip.append(arrow);
      }
      const b=document.createElement('button');
      b.textContent=a.s;
      b.title='Кольцо '+a.k+' · место '+(rings[a.k].indexOf(a.v)+1);
      b.setAttribute('aria-pressed',String(i===current && a.k===h && a.v===rings[h][pos]));
      b.onclick=()=>visit(i);
      strip.append(b);
    });
    $('seqStatus').textContent='Белые метки · '+route.length+' осей. Прямое родство → '+matches+' из '+(route.length-1)+
      (skipped?' · длиннее 8 бит пропущено '+skipped:'');
  }
  function markSequence() {
    ctx.save();
    ctx.strokeStyle='white';ctx.lineWidth=4;
    for (const {k,v} of route) {
      const [x,y]=point(k,rings[k].indexOf(v));
      if (k<=5) {
        const w=Math.min(53*1.35,k*14+14);
        ctx.strokeRect(x-w/2-5,y-21,w+10,42);
      } else {
        ctx.beginPath();ctx.arc(x,y,k===6?28:k===7?18:12,0,tau);ctx.stroke();
      }
    }
    ctx.restore();
  }
  $('seqDefault').onclick=()=>sequence(standardRows());
  $('seqShow').onclick=()=>sequence($('seqText').value.split(/[\s,;?]+/).filter(Boolean));
  $('seqText').onkeydown=e=>{if (e.key==='Enter') $('seqShow').click();};
  $('seqHide').onclick=()=>{route=[];render();};
  const volume=RingVolume.create(pick);
  const flatHelp=$('topHelp').textContent;
  let growing=false,spiraling=false;
  const growth=XorLevels.create(draw,()=>binary(rings[h][pos],h));
  const spiral=ColumnSpiral.create(draw);
  function view(active,build=false,coil=false) {
    spiraling=coil;
    spiral.pause();
    $('spiralPanel').hidden=!coil;
    selected($('spiralMode'),coil);
    growing=build;
    growth.pause();
    for (const key of ['seqBar','seqSteps','seqStatus','topPanel','volumeShape']) $(key).hidden=build||coil;
    document.querySelector('.topLegend').hidden=build||coil;
    $('growPanel').hidden=!build;
    $('tUse').title=coil?'Передать выбранный столбец в генератор':build?'Передать текущую строку в генератор':'Передать выбранную ось в генератор';
    $('tUse').setAttribute('aria-label',$('tUse').title);
    selected($('growMode'),build);
    if (build) growth.init();
    if (coil) spiral.init();
    disk.hidden=active;
    $('volumeDisk').hidden=$('volumeTools').hidden=!active;
    selected($('flatView'),!active);
    selected($('volumeView'),active && !build && !coil);
    $('topHelp').textContent=active?
      'Потяните для вращения. Масштаб — двумя пальцами или колесом. Нажмите узел для выбора. Для перестановки нажмите «Обменять» и укажите второе место.':flatHelp;
    draw();
  }
  $('spiralMode').onclick=()=>view(true,false,true);
  $('growMode').onclick=()=>view(true,true);
  $('volumeView').onclick=()=>view(true);
  $('flatView').onclick=()=>view(false);
  function draw(target) {
    const n=rings[h][pos];
    ctx.setTransform(1,0,0,1,720,720);
    ctx.clearRect(-720,-720,1440,1440);
    const edges=[];
    for (const k of levels.slice(1)) {
      const prev=rings[k-1];
      rings[k].forEach((child,i)=>{
        const parent=child>>1, j=prev.indexOf(parent);
        const active=(k===h && child===n)||(k===h+1 && parent===n);
        if (active || $('topLines').checked) edges.push({k,i,j,active});
      });
    }
    if (disk.hidden) {
      volume.update({rings,h,pos,edges,route,common,colors,gold,growth:growing?growth:null,spiral:spiraling?spiral:null});
      return;
    }
    // Оставляем линии в промежутке между двумя соседними кольцами.
    function connect({k,i,j,active}) {
      const from=angle(k-1,j);
      let delta=angle(k,i)-from;
      if (delta>Math.PI) delta-=tau;
      if (delta< -Math.PI) delta+=tau;
      const count=Math.max(2,Math.ceil(Math.abs(delta)*50));
      ctx.beginPath();
      for (let m=0;m<=count;m++) {
        const t=m/count;
        ctx.lineTo(...xy(from+delta*t,radius(k-1)+84*t));
      }
      ctx.strokeStyle=active?gold:'#49607388';
      ctx.lineWidth=active?5:1.5;
      ctx.stroke();
    }
    for (const edge of edges) if (!edge.active) connect(edge);
    for (const k of levels) {
      const r=radius(k), values=rings[k];
      values.forEach((v,i)=>{
        const phase=common(k,v,values[wrap(i+1,k)]);
        ctx.beginPath();
        ctx.arc(0,0,r,angle(k,i)-Math.PI/2,angle(k,i+1)-Math.PI/2);
        ctx.strokeStyle=k===1?'#415466':colors[phase];
        ctx.lineWidth=k===h?7:3;
        ctx.stroke();
      });
    }
    for (const edge of edges) if (edge.active) connect(edge);
    for (const k of levels) {
      const r=radius(k), size=Math.min(53,tau*r/(2**k)*.81);
      rings[k].forEach((v,i)=>{
        const [x,y]=point(k,i), chosen=k===h && i===pos;
        const family=(k===h-1 && v===(n>>1))||(k===h+1 && (v>>1)===n);
        const side=k===h && (i===wrap(pos-1)||i===wrap(pos+1));
        const shared=side?common(h,n,v):2;
        const fill=chosen||family?gold:side?colors[shared]:'#233848';
        ctx.fillStyle=fill;
        ctx.strokeStyle=i===target && k===h?'white':chosen?'white':family?gold:'#0a101a';
        ctx.lineWidth=chosen||i===target && k===h?4:1;
        if (k<=5) {
          const text=binary(v,k), w=Math.min(size*1.35,text.length*14+14);
          ctx.fillRect(x-w/2,y-16,w,32);
          ctx.strokeRect(x-w/2,y-16,w,32);
          ctx.textAlign='center';ctx.textBaseline='middle';ctx.font='bold 21px monospace';
          ctx.fillStyle=chosen||family||side?'#08141b':'#deecf5';
          ctx.fillText(text,x,y,w-4);
        } else {
          const {p}=node(k,v);
          const tile=size/p.w;
          for (let t=0;t<p.bits.length;t++) {
            if (p.bits[t]<0) continue;
            ctx.fillStyle=p.bits[t]?(chosen||family||side?'#07111b':'#88aaba'):fill;
            ctx.fillRect(x-size/2+(t%p.w)*tile,y-size*.16+Math.floor(t/p.w)*tile,tile,tile);
          }
          if (!chosen && !family && !side && !(target===i && h===k)) return;
          ctx.fillStyle=fill;
          ctx.beginPath();ctx.moveTo(x,y-size*.55);ctx.lineTo(x-size*.49,y+size*.39);
          ctx.lineTo(x+size*.49,y+size*.39);ctx.closePath();ctx.fill();ctx.stroke();
        }
      });
    }
    markSequence();
    ctx.fillStyle=gold;ctx.textAlign='center';ctx.textBaseline='middle';
    ctx.font='bold 32px monospace';ctx.fillText(h,0,0);
  }
  function card(k,n,caption,phase,click) {
    const {key,phases,p}=node(k,n);
    const el=document.createElement(click?'button':'div');
    const title=document.createElement('b'), c=document.createElement('canvas');
    title.textContent=caption;
    c.width=p.w*24;c.height=k*24;
    const g=c.getContext('2d');
    g.font='bold 17px monospace';g.textAlign='center';g.textBaseline='middle';
    p.bits.forEach((bit,t)=>{
      if (bit<0) return;
      const x=t%p.w,y=Math.floor(t/p.w),d=Math.abs(x-k+1), color=(y+d)%2;
      const lit=phase===null||phase===color;
      g.fillStyle=lit?(bit?colors[color]:['#185655','#672e52'][color]):'#223241';
      g.fillRect(x*24,y*24,23,23);
      g.fillStyle=lit && bit?'#08131c':lit?'white':'#778694';
      g.fillText(bit,x*24+12,y*24+12);
    });
    const code=document.createElement('code');
    code.textContent=key;
    el.append(title,c,code);
    if (k===h) {
      phases.forEach((bits,j)=>{
        const line=document.createElement('span');
        line.textContent=(j?'II ':'I ')+(bits||'—');
        if (phase===null||phase===j) line.style.color=colors[j];
        el.append(line);
      });
      if (phase!==null) {
        const label=document.createElement('span');
        label.style.color=colors[phase];
        label.textContent=['Общая I','Общая II','Нет общей'][phase];
        el.append(label);
      }
    }
    if (click) el.onclick=click;
    return el;
  }
  function render() {
    const values=rings[h], n=values[pos];
    draw();
    showSequence();
    selected($('topFamily'),kind==='family');
    selected($('topAlternate'),kind==='alternate');
    selected($('topSwap'),armed);
    $('topUndo').disabled=!undo.length;
    $('topPos').max=values.length;
    $('topPos').value=pos+1;
    Array.from($('topLevels').children).forEach((b,i)=>b.setAttribute('aria-pressed',i+1===h));
    $('topHint').textContent=armed?'Меняем '+binary(n,h)+' · выберите второе место на кольце '+h:
      'Кольцо '+h+' · '+values.length+' пирамид · ось '+binary(n,h)+' · № '+n;
    const neighbors=$('topThree');
    neighbors.replaceChildren();
    for (const d of [-1,0,1]) {
      const j=wrap(pos+d), v=values[j];
      neighbors.append(card(h,v,d<0?'← Слева':d?'Справа →':'Выбрана',d?common(h,n,v):null,d?()=>pick(h,j):null));
    }
    const parent=$('topParent'), children=$('topChildren');
    parent.replaceChildren();children.replaceChildren();
    if (h>1) parent.append(card(h-1,n>>1,'↑ Родитель',null,()=>navigate(h-1,n>>1)));
    else parent.textContent='Верхнее кольцо';
    if (h<8) for (const bit of [0,1]) {
      const child=n*2+bit;
      children.append(card(h+1,child,'↓ Добавить '+bit,null,()=>navigate(h+1,child)));
    } else children.textContent='Последнее кольцо';
    const links=values.map((v,i)=>common(h,v,values[wrap(i+1)]));
    const valid=links.filter((s,i)=>s<2 && links[wrap(i-1)]<2 && s!==links[wrap(i-1)]).length;
    $('topStats').textContent=h===1?'На первом кольце только две оси. Слева и справа один и тот же сосед.':
      'Разные общие фазы слева и справа · '+valid+' / '+values.length+'   ·   Рёбер без общей фазы · '+links.filter(s=>s===2).length;
  }
  function navigate(k,n) {
    h=k;pos=rings[k].indexOf(n);armed=false;render();
  }
  function pick(k,j) {
    if (armed && k!==h) {
      $('topHint').textContent='Выберите место на том же кольце или отмените обмен.';
      return;
    }
    if (armed && j!==pos) {
      save();
      const r=rings[h];
      [r[pos],r[j]]=[r[j],r[pos]];
      kind='manual';
    }
    armed=false;h=k;pos=j;render();
  }
  function hit(e,k) {
    const rect=disk.getBoundingClientRect();
    const x=(e.clientX-rect.left)*1440/rect.width-720;
    const y=(e.clientY-rect.top)*1440/rect.height-720;
    const level=k??Math.round(Math.hypot(x,y)/84);
    if (level<1||level>8) return null;
    const a=(Math.atan2(x,-y)+tau)%tau;
    return {level,index:Math.floor(a/tau*2**level)};
  }
  disk.onpointerdown=e=>{
    if (!e.isPrimary||e.button!==0) return;
    const point=hit(e);
    if (!point) return;
    drag={...point,id:e.pointerId,x:e.clientX,y:e.clientY,moved:false};
    disk.setPointerCapture(e.pointerId);
  };
  disk.onpointermove=e=>{
    if (!drag||drag.id!==e.pointerId||armed) return;
    if (!drag.moved && Math.hypot(e.clientX-drag.x,e.clientY-drag.y)<5) return;
    if (!drag.moved) {
      drag.moved=true;
      pick(drag.level,drag.index);
    }
    const j=hit(e,h).index;
    if (j===drag.target) return;
    drag.target=j;
    const row=rings[h];
    [row[pos],row[j]]=[row[j],row[pos]];
    const old=pos;
    pos=j;
    draw(j);
    pos=old;
    [row[pos],row[j]]=[row[j],row[pos]];
    $('topHint').textContent='Обмен · '+binary(rings[h][pos],h)+' ⇄ '+binary(rings[h][j],h)+' · место '+(j+1);
  };
  disk.onpointerup=e=>{
    if (!drag||e.pointerId!==drag.id) return;
    const prev=drag;
    drag=null;
    if (prev.moved) {
      armed=true;
      pick(prev.level,hit(e,prev.level).index);
    } else pick(prev.level,prev.index);
  };
  disk.onlostpointercapture=()=>{if (drag) {drag=null;render();}};
  for (const k of levels) {
    const b=document.createElement('button');
    b.textContent=k;
    b.title='Кольцо '+k+' · '+2**k+' пирамид';
    b.onclick=()=>navigate(k,rings[h][pos]<<(Math.max(0,k-h))>>Math.max(0,h-k));
    $('topLevels').append(b);
  }
  $('topPrev').onclick=()=>pick(h,wrap(pos-1));
  $('topNext').onclick=()=>pick(h,wrap(pos+1));
  $('topSwap').onclick=()=>{armed=!armed;render();};
  $('topPos').onchange=e=>{
    const v=e.target.valueAsNumber;
    if (Number.isInteger(v)&&v>=1&&v<=rings[h].length) pick(h,v-1);
    else e.target.value=pos+1;
  };
  $('topPos').onkeydown=e=>{if (e.key==='Enter') e.target.blur();};
  $('topLines').onchange=()=>draw();
  $('topFamily').onclick=()=>preset('family');
  $('topAlternate').onclick=()=>preset('alternate');
  $('topUndo').onclick=()=>{
    if (!undo.length) return;
    ({rings,kind,h,pos}=undo.pop());
    armed=false;render();
  };
  return {sequence,axis:()=>spiraling?spiral.current():growing?growth.current():binary(rings[h][pos],h),open(id,depth) {
    if (rings && (growing||spiraling)) view(true);
    if (!rings) {
      const level=Number(params.get('level'));
      h=levels.includes(level)?level:depth||3;
      pos=0;
      preset('family');
      navigate(h,id>>(8-h));
      $('seqText').value=standardRows().join(', ');
      if (params.get('seq')==='1') sequence(standardRows());
      const mode=params.get('view');
      view(['3d','xor','spiral'].includes(mode),mode==='xor',mode==='spiral');
    } else {armed=false;render();}
  }};
})();
