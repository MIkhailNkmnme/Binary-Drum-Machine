'use strict';
const XorTree=(()=>{
  const dialog=$('xorTree'), graph=$('tGraph'), grid=$('tGrid');
  const leaves=[], levels=Array.from({length:9},()=>new Map());
  const gold='#ffc269', mint='#77e1d6', pink='#f493c1';
  let id,depth,cell,apply;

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
  $('tUse').onclick=()=>{dialog.close();apply(leaves[id].axis);};
  return {open(axis,callback) {
    if (!leaves.length) build();
    apply=callback;
    select(parseInt(axis,2),4);
    dialog.showModal();
    dialog.scrollTop=0;
  }};
})();
