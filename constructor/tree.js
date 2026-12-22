'use strict';
const XorTree=(()=>{
  const dialog=$('xorTree'), graph=$('tGraph'), grid=$('tGrid');
  const leaves=[], levels=Array.from({length:9},()=>new Map());
  const gold='#ffc269', mint='#77e1d6', pink='#f493c1';
  let id,depth,cell,apply;

  // Две независимые четырёхбитные координаты в циклическом коде Грея.
  // Сначала перемещаем I, затем II. Обратный шаг II на шве даёт
  // сдвиг на 14 за 16 пар шагов и восемь разных обходов по I.
  const ring=[], positions=new Map();
  const gray=n=>n^(n>>1);
  function interleave(x,y) {
    let result=0;
    for (let k=3;k>=0;k--) result=(result<<2)|(((gray(x)>>k)&1)<<1)|((gray(y)>>k)&1);
    return result;
  }
  function split(s) {
    return [0,1].map(k=>s[k]+s[k+2]+s[k+4]+s[k+6]);
  }
  function link(a,b) {
    const changed=[];
    for (let k=0;k<8;k++) if (a.axis[k]!==b.axis[k]) changed.push(k);
    const shared=a.phases.findIndex((v,k)=>v===b.phases[k]);
    return {shared,changed};
  }
  let ticker;
  const phaseNames=['I','II'], tones=[mint,pink];
  // От оси на расстояние d вклад идёт по диагоналям, меняя чётность строки.
  const phaseAt=(r,d)=>(r+Math.abs(d))%2;
  function sharedCells(a,b,k) {
    for (let r=0;r<8;r++) {
      for (let d=-r;d<=r;d++) {
        if (phaseAt(r,d)===k && a.path[r+1].row[r+d]!==b.path[r+1].row[r+d]) return false;
      }
    }
    return true;
  }
  function initRing() {
    let x=0,y=0;
    for (let k=0;k<128;k++) {
      ring.push(interleave(x,y));
      x=(x+1)%16;
      ring.push(interleave(x,y));
      y=(y+(x===0?15:1))%16;
    }
    for (const leaf of leaves) leaf.phases=split(leaf.axis);
    ring.forEach((n,k)=>positions.set(n,k));
    const edges=ring.map((n,k)=>link(leaves[n],leaves[ring[(k+1)%256]]));
    const valid=edges.filter((e,k)=>e.changed.length===1 && e.shared>=0 &&
      e.shared!==edges[(k+255)%256].shared).length;
    const matched=edges.filter((e,k)=>e.shared>=0 &&
      sharedCells(leaves[ring[k]],leaves[ring[(k+1)%256]],e.shared)).length;
    const seam=edges[255];
    $('rStats').textContent='Уникальных осей '+positions.size+'/256 · переходов с одним изменением и чередованием фаз '+valid+'/256 · одинаковых шахматок '+matched+'/256 · замыкание № '+ring[255]+' → № '+ring[0]+' · общая '+phaseNames[seam.shared];
  }
  const disk=$('rDisk'), ctx=disk.getContext('2d'), arc=Math.PI*2/256;
  const base=document.createElement('canvas');
  base.width=base.height=1200;
  function prepareDisk() {
    const c=base.getContext('2d');
    c.translate(600,600);
    for (const n of ring) {
      const {axis}=leaves[n];
      for (let k=0;k<8;k++) {
        c.beginPath();
        c.arc(0,0,245+k*44,-Math.PI/2-arc*.46,-Math.PI/2+arc*.46);
        c.lineWidth=41;
        c.strokeStyle=+axis[k]?tones[k%2]:['#1d474c','#54304c'][k%2];
        c.stroke();
      }
      c.rotate(arc);
    }
  }
  function drawDisk(pos) {
    ctx.clearRect(0,0,1200,1200);
    ctx.drawImage(base,0,0);
    ctx.save();
    ctx.translate(600,600);
    ctx.textAlign='center';
    ctx.fillStyle=gold; ctx.font='bold 90px monospace'; ctx.fillText('№ '+id,0,-32);
    ctx.fillStyle='#edfafd'; ctx.font='56px monospace'; ctx.fillText(leaves[id].axis,0,48);
    ctx.font='38px monospace'; ctx.fillText((pos+1)+' / 256',0,118);
    ctx.rotate(arc*pos);
    ctx.strokeStyle=gold;ctx.lineWidth=4;
    ctx.beginPath();
    ctx.moveTo(0,-181);ctx.lineTo(0,-218);
    ctx.moveTo(-2.7,-222);ctx.lineTo(-7.3,-580);ctx.lineTo(7.3,-580);ctx.lineTo(2.7,-222);ctx.closePath();
    ctx.stroke();
    ctx.restore();
  }
  function drawLeaf(canvas,leaf,shared,changed) {
    canvas.width=450;canvas.height=240;
    const c=canvas.getContext('2d');
    c.font='bold 20px monospace';c.textAlign='center';c.textBaseline='middle';
    for (let r=0;r<8;r++) {
      const row=leaf.path[r+1].row;
      for (let j=0;j<row.length;j++) {
        const x=j-r, px=(7+x)*30, py=r*30;
        const phase=phaseAt(r,x);
        const lit=shared===null || shared===phase;
        c.fillStyle=lit?(+row[j]?tones[phase]:['#174b50','#572e47'][phase]):'#192733';
        c.fillRect(px,py,29,29);
        if (!x) {
          c.fillStyle=lit && +row[j]?'#071015':'white';
          c.fillText(row[j],px+15,py+15);
          c.lineWidth=changed===r?4:1;
          c.strokeStyle=changed===r?gold:'white';
          c.strokeRect(px+1,py+1,27,27);
        }
      }
    }
  }
  function showRing() {
    const pos=positions.get(id), here=leaves[id];
    $('rId').value=id;
    $('rPos').textContent='Позиция '+(pos+1)+' / 256';
    $('rSeek').value=pos+1;
    drawDisk(pos);
    const cards=$('rCards'), links=$('rLinks');
    cards.replaceChildren(); links.replaceChildren();
    for (const delta of [-1,0,1]) {
      const n=ring[(pos+delta+256)%256], leaf=leaves[n];
      const {shared,changed}=delta?link(here,leaf):{shared:null,changed:[]};
      const b=document.createElement(delta?'button':'div');
      b.innerHTML='<b></b><canvas></canvas><code></code>';
      b.firstChild.textContent=(delta<0?'← ': '')+'№ '+n+(delta>0?' →':'');
      b.lastChild.textContent=leaf.axis;
      drawLeaf(b.children[1],leaf,shared,changed[0]);
      leaf.phases.forEach((s,k)=>{
        const line=document.createElement('span');
        line.textContent=phaseNames[k]+' · '+s;
        if (!delta || shared===k) line.style.color=tones[k];
        b.append(line);
      });
      if (delta) {
        b.onclick=()=>go(n);
        const label=document.createElement('div');
        label.style.color=tones[shared];
        label.textContent=(delta<0?'Слева':'Справа')+' совпадает '+phaseNames[shared]+' · меняется бит '+(changed[0]+1);
        links.append(label);
      }
      cards.append(b);
    }
  }
  function pauseRing() {
    clearInterval(ticker);
    ticker=null;
    $('rPlay').firstChild.textContent='▶ Пуск';
    selected($('rPlay'),false);
  }
  function go(n) { pauseRing(); id=n; showRing(); }
  function neighbor(d) {return ring[(positions.get(id)+d+256)%256];}
  function playRing() {
    pauseRing();
    ticker=setInterval(()=>{id=neighbor(1); showRing();},1000/+$('rSpeed').value);
    $('rPlay').firstChild.textContent='Ⅱ Пауза';
    selected($('rPlay'),true);
  }
  function mode(isRing,top=false) {
    pauseRing();
    $('tTop').hidden=!top;
    $('tRing').hidden=!isRing || top;
    $('tUse').title=top?'Передать выбранную ось из кольца в генератор':'Передать восьмибитную ось в генератор';
    $('tUse').setAttribute('aria-label',$('tUse').title);
    selected($('tTopMode'),top);
    $('tBranch').hidden=$('tAll').hidden=isRing || top;
    selected($('tTreeMode'),!isRing && !top);
    selected($('tRingMode'),isRing);
    if (top) PyramidRings.open(id,depth);
    else if (isRing) showRing();
    else select(id,depth);
  }
  $('tTopMode').onclick=()=>mode(false,true);
  $('tTreeMode').onclick=()=>mode(false);
  $('tRingMode').onclick=()=>mode(true);
  $('rPlay').onclick=()=>ticker?pauseRing():playRing();
  $('rSpeed').onchange=()=>{if (ticker) playRing();};
  $('rPrev').onclick=()=>go(neighbor(-1));
  $('rNext').onclick=()=>go(neighbor(1));
  $('rSeek').oninput=e=>go(ring[+e.target.value-1]);
  $('rId').onfocus=pauseRing;
  $('rId').onkeydown=e=>{if (e.key==='Enter') e.target.blur();};
  $('rSeek').onpointerdown=pauseRing;
  $('rId').onchange=e=>{
    const n=e.target.valueAsNumber;
    if (positions.has(n)) go(n);
    else e.target.value=id;
  };
  disk.onclick=e=>{
    const box=disk.getBoundingClientRect();
    const x=(e.clientX-box.left)/box.width-.5, y=(e.clientY-box.top)/box.height-.5;
    if (Math.hypot(x,y)<.18) return;
    go(ring[(Math.round(Math.atan2(x,-y)/arc)+256)%256]);
  };
  dialog.onclose=pauseRing;

  function build() {
    for (let i=0;i<256;i++) {
      const axis=i.toString(2).padStart(8,'0'), p=Phases.pyramid(axis);
      const path=[];
      for (let r=0;r<=8;r++) {
        const start=(r-1)*15+8-r;
        const row=r?p.bits.slice(start,start+2*r-1).join(''):'';
        const level=levels[r];
        if (!level.has(row)) level.set(row,{row,ids:[],children:[]});
        const node=level.get(row);
        node.ids.push(i);
        if (r) path[r-1].children[+axis[r-1]]=node;
        path.push(node);
      }
      const b=document.createElement('button'), c=document.createElement('canvas');
      b.title='№ '+i+' · '+axis;
      b.setAttribute('aria-label',b.title);
      b.onclick=()=>select(i,depth || 1);
      c.width=15; c.height=8;
      b.append(c);
      grid.append(b);
      leaves.push({axis,path,b,ctx:c.getContext('2d')});
    }
  }
  function tree(path) {
    const w=graph.width,h=graph.height,ctx=graph.getContext('2d');
    const x=node=>(node.ids[0]+node.ids.length/2)*w/256;
    const y=r=>12+(h-24)*r/8;
    ctx.clearRect(0,0,w,h);
    function edge(a,b,r,color,size) {
      const mid=(y(r-1)+y(r))/2;
      ctx.beginPath();
      ctx.moveTo(x(a),y(r-1));
      ctx.lineTo(x(a),mid);
      ctx.lineTo(x(b),mid);
      ctx.lineTo(x(b),y(r));
      ctx.strokeStyle=color;
      ctx.lineWidth=size;
      ctx.stroke();
    }
    for (let r=1;r<=8;r++) {
      for (const node of levels[r-1].values()) {
        const member=node.ids.some(i=>leaves[i].path[depth]===path[depth]);
        node.children.forEach((child,bit)=>{
          const inGroup=member && r>depth;
          edge(node,child,r,inGroup?(bit?pink:mint):'#354c5a',inGroup?3:2);
        });
      }
    }
    for (let r=1;r<=8;r++) edge(path[r-1],path[r],r,r<=depth?gold:'#f3fbff',4);
    ctx.fillStyle=gold;
    ctx.beginPath();
    ctx.arc(x(path[depth]),y(depth),8,0,Math.PI*2);
    ctx.fill();
  }
  function paintTiles(group) {
    leaves.forEach(({path,b,ctx},i)=>{
      const match=path[depth]===group;
      b.classList.toggle('tMatch',match);
      b.setAttribute('aria-pressed',String(i===id));
      for (let r=1;r<=8;r++) {
        const row=path[r].row, highlight=match && r===depth;
        for (let j=0;j<row.length;j++) {
          ctx.fillStyle=highlight?(+row[j]?gold:'#a36227'):(+row[j]?mint:'#284956');
          ctx.fillRect(8-r+j,r-1,1,1);
        }
      }
    });
  }
  function detail() {
    const {axis,path}=leaves[id], group=path[depth];
    $('tId').value=id;
    $('tAxis').textContent=axis;
    $('tInfo').textContent=depth?'Строка '+depth+' · '+group.ids.length+' из 256 · ось '+axis.slice(0,depth):'Корень · все 256 пирамид';
    $('tParent').disabled=!depth;
    $('tZero').disabled=$('tOne').disabled=depth===8;
    const rows=$('tRows');
    rows.replaceChildren();
    for (let r=1;r<=8;r++) {
      const node=path[r], line=document.createElement('div');
      line.className=r===depth?'tSelected':r<depth?'tShared':'';
      const label=document.createElement('button');
      label.textContent=r;
      label.title='Выбрать строку '+r;
      label.onclick=()=>select(id,r);
      line.append(label);
      for (let j=0;j<node.row.length;j++) {
        const bit=document.createElement('button'), x=j+8-r;
        bit.style.gridColumn=x+2;
        bit.textContent=node.row[j];
        bit.title='Строка '+r+' · бит '+(j+1);
        bit.className=x===7?'tMiddle':+node.row[j]?'tLit':'';
        if (r===depth && x===cell) bit.classList.add('tPicked');
        if (r===depth-1 && cell!==7 && Math.abs(x-cell)===1) bit.classList.add('tSource');
        bit.onclick=()=>select(id,r,x);
        line.append(bit);
      }
      const num=document.createElement('span');
      num.textContent='×'+node.ids.length;
      line.append(num);
      rows.append(line);
    }
    let rule='Выберите первую клетку оси — 0 или 1.';
    if (depth && cell===7) rule='Бит оси '+depth+' → '+axis[depth-1]+'. Остальные клетки этой строки даёт XOR.';
    if (depth && cell!==7) {
      const prev=path[depth-1].row;
      const a=prev[cell-1-(8-depth+1)], b=prev[cell+1-(8-depth+1)];
      const value=group.row[cell-(8-depth)];
      rule=a===undefined || b===undefined?'На краю переносим единственного соседа → '+value:a+' XOR '+b+' → '+value;
    }
    $('tRule').textContent=rule;
    const children=$('tChildren');
    children.replaceChildren();
    group.children.forEach((child,bit)=>{
      const b=document.createElement('button'), center=document.createElement('b');
      center.textContent=bit;
      b.append('+'+bit+' → ',child.row.slice(0,depth),center,child.row.slice(depth+1),' ×'+child.ids.length);
      b.title='Перейти к строке '+(depth+1)+' с битом '+bit+' в центре';
      b.onclick=()=>branch(bit);
      children.append(b);
    });
    if (depth===8) children.textContent='Лист № '+id+' · уникальная нижняя строка';
  }
  function select(i,r,x=7) {
    id=i; depth=r; cell=x;
    const path=leaves[id].path;
    tree(path);
    paintTiles(path[depth]);
    detail();
  }
  function branch(bit) {
    const child=leaves[id].path[depth].children[bit];
    select(child.ids.includes(id)?id:child.ids[0],depth+1);
  }
  graph.width=2048; graph.height=456;
  graph.onclick=e=>{
    const rect=graph.getBoundingClientRect();
    const r=Math.max(0,Math.min(8,Math.round(((e.clientY-rect.top)*456/rect.height-12)*8/432)));
    const i=Math.max(0,Math.min(255,Math.floor((e.clientX-rect.left)*256/rect.width)));
    const node=leaves[i].path[r];
    select(node.ids.includes(id)?id:node.ids[0],r);
  };
  $('tAll').onclick=()=>select(id,0);
  $('tParent').onclick=()=>select(id,depth-1);
  $('tZero').onclick=()=>branch(0);
  $('tOne').onclick=()=>branch(1);
  $('tId').onchange=e=>{
    const i=e.target.valueAsNumber;
    if (Number.isInteger(i) && i>=0 && i<256) select(i,depth);
    else e.target.value=id;
  };
  $('tPrev').onclick=()=>select((id+255)%256,depth);
  $('tNext').onclick=()=>select((id+1)%256,depth);
  $('tClose').onclick=()=>dialog.close();
  $('tUse').onclick=()=>{dialog.close();apply($('tTop').hidden?leaves[id].axis:PyramidRings.axis());};
  return {open(axis,callback,sequence) {
    if (!leaves.length) {build(); initRing(); prepareDisk();}
    apply=callback;
    id=parseInt(axis,2); depth=4;
    mode(params.get('ring')==='1',!!sequence || params.get('rings')==='1');
    if (sequence) PyramidRings.sequence(sequence);
    dialog.showModal();
    dialog.scrollTop=0;
  }};
})();
