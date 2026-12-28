(() => {
  "use strict";
  const $=id=>document.getElementById(id);
  const colors=["#000","#fff"], tones=["чёрный","белый"];
  // Row masks of the Hub phase grid (digitLayout and drawPhaseDigits).
  const small=[null,null,[[3,3],[1,1]],[[2,5,2],[2,2,2]],[[2,5,5,2],[2,6,2,2]]];
  const normal=[[7,5,5,5,7],[2,6,2,2,7]];
  function mask(n,bit) {
    const pixels=new Uint8Array(n*n);
    if (n===1) return pixels;
    const rows=(small[n] || normal)[bit], unit=Math.max(1,Math.floor(n/7));
    const left=Math.floor((n-3*unit)/2), top=Math.floor((n-rows.length*unit)/2);
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      const col=Math.floor((x-left)/unit), row=Math.floor((y-top)/unit);
      if (col>=0 && col<3 && row>=0 && row<rows.length)
        pixels[y*n+x]=Number(!!(rows[row] & (4>>col)));
    }
    return pixels;
  }
  function tally(a,b) {
    const counts=[0,0,0,0];
    for (let i=0;i<a.length;i++) counts[2*a[i]+b[i]]++;
    return counts;
  }
  function row(head,values) {
    const tr=document.createElement("tr");
    const th=document.createElement("th");
    th.scope="row";
    th.append(head);
    tr.append(th);
    for (const v of values) {
      const td=document.createElement("td");
      td.textContent=v;
      tr.append(td);
    }
    return tr;
  }
  function table(id,labels,values) {
    $(id).replaceChildren(row(labels[0],values.slice(0,2)),row(labels[1],values.slice(2)));
  }
  function choice(text,active,onClick) {
    const button=document.createElement("button");
    button.textContent=text;
    button.setAttribute("aria-pressed",String(active));
    button.onclick=onClick;
    return button;
  }
  // Opposite cells on a shared edge have n face pairs and 2(n−1)
  // diagonal pairs. Diagonally adjacent cells only share a single corner.
  function contact(a,b,n,dx,dy,invert) {
    let side=0,corner=0,same=0;
    if (dx && dy) {
      const i=(dx>0 ? n-1 : 0)+(dy>0 ? n*(n-1) : 0);
      corner=a[i]*b[n*n-1-i];
    } else {
      const sign=dx || dy, step=dx ? n : 1;
      const edge=(n-1)*(dx ? 1 : n);
      for (let j=0;j<n;j++) {
        const i=j*step+(sign>0 ? edge : 0), k=j*step+(sign<0 ? edge : 0);
        side+=a[i]*b[k];
        same+=Number((a[i]^b[k])===invert);
        if (j) corner+=a[i]*b[k-step];
        if (j<n-1) corner+=a[i]*b[k+step];
      }
    }
    return [side,corner,dx && dy ? "—" : same+" / "+n];
  }
  function paint(ctx,ox,oy,pixels,n,u,grid) {
    for (let y=0;y<n;y++) for (let x=0;x<n;x++) {
      ctx.fillStyle=colors[pixels[y*n+x]];
      ctx.fillRect(ox+x*u,oy+y*u,u,u);
    }
    if (!grid) return;
    ctx.save();
    ctx.translate(ox,oy);
    ctx.globalCompositeOperation="difference";
    ctx.strokeStyle="white";
    ctx.lineWidth=Math.max(1,Math.floor(n*u/380));
    ctx.setLineDash([ctx.lineWidth,ctx.lineWidth*3]);
    ctx.beginPath();
    for (let i=1;i<n;i++) {
      const p=i*u+ctx.lineWidth%2/2;
      ctx.moveTo(0,p);ctx.lineTo(n*u,p);
      ctx.moveTo(p,0);ctx.lineTo(p,n*u);
    }
    ctx.stroke();
    ctx.restore();
  }
  let sample;
  function inspect() {
    const {n,a,b,before,after}=sample;
    const x=$("x").valueAsNumber,y=$("y").valueAsNumber;
    if (![x,y].every(v=>Number.isInteger(v) && v>=0 && v<n)) {
      $("pixelInfo").textContent="Допустимые координаты от 0 до "+(n-1);
      return;
    }
    const i=y*n+x;
    const describe=(mask,ink)=>(mask[i] ? "цифра" : "фон")+" / "+tones[ink[i]];
    $("pixelInfo").textContent=describe(a,before)+" → "+describe(b,after);
  }
  function draw() {
    const n=Number($("scale").value), pair=$("pair").value;
    const [dx,dy]=$("direction").value.split(",").map(Number);
    const bg0=Number($("first").value), bg1=Number($("second").value);
    const masks=[mask(n,0),mask(n,1)], a=masks[pair[0]], b=masks[pair[1]];
    const before=a.map(v=>v^bg0), after=b.map(v=>v^bg1);
    const delta=before.map((v,i)=>v^after[i]);
    const roles=tally(a,b), changes=tally(before,after);
    const grid=$("grid").checked;
    sample={n,a,b,before,after};
    for (const key of ["x","y"]) {
      $(key).max=String(n-1);
      $(key).value=Math.min(n-1,Math.max(0,Math.trunc(Number($(key).value))));
    }
    inspect();
    const u=2*Math.floor(192/n), length=u*n, pad=length/2;
    const left=$("neighbors"), right=$("change");
    left.width=left.height=length*2;
    right.width=right.height=length;
    const ctx=left.getContext("2d");
    ctx.fillStyle="black";
    ctx.fillRect(0,0,left.width,left.height);
    ctx.strokeStyle="white";
    ctx.lineWidth=2;
    if (dx && dy) {
      for (const sign of [-1,1]) {
        const x=(1+sign*dx)*pad,y=(1-sign*dy)*pad;
        ctx.beginPath();
        ctx.moveTo(x,y);ctx.lineTo(x+length,y+length);
        ctx.moveTo(x,y+length);ctx.lineTo(x+length,y);
        ctx.stroke();
      }
    }
    for (const [sign,data] of [[-1,before],[1,after]]) {
      const x=(1+sign*dx)*pad,y=(1+sign*dy)*pad;
      paint(ctx,x,y,data,n,u,grid);
      if (grid) {
        ctx.save();
        ctx.globalCompositeOperation="difference";
        ctx.strokeRect(x+1,y+1,length-2,length-2);
        ctx.restore();
      }
    }
    paint(right.getContext("2d"),0,0,delta,n,u,grid);
    $("pairLabel").textContent=pair[0]+" "+$("direction").selectedOptions[0].text[0]+" "+pair[1]+" · соседи";
    $("flipLabel").textContent=pair[0]+" → "+pair[1]+" · смена цвета";
    $("count").textContent="Изменилось "+(changes[1]+changes[2])+" из "+n*n;
    $("pairs").replaceChildren();
    for (const code of ["00","01","10","11"]) {
      const result=contact(masks[code[0]],masks[code[1]],n,dx,dy,bg0^bg1);
      const btn=choice(code,pair===code,()=>{$("pair").value=code;draw();});
      $("pairs").append(row(btn,result));
      if (pair===code) $("contacts").textContent="Касаний стороной · "+result[0]+" / углом · "+result[1];
    }
    table("parts",["Фон","Цифра"],roles);
    table("colors",["Чёрный","Белый"],changes);
    const u0=Math.max(1,Math.floor(n/7)),w=Math.min(n,3*u0),h=Math.min(n,5*u0);
    const mx=Math.floor((n-w)/2),my=Math.floor((n-h)/2);
    $("geometry").textContent=n===1 ? "При стороне 1 виден только фон." :
      "Ячейка "+n+" × "+n+". Область маски "+w+" × "+h+". Квадрат штриха "+u0+" × "+u0+
      ". Отступы слева, сверху, справа и снизу — "+[mx,my,n-w-mx,n-h-my].join(", ")+".";
    $("sizes").replaceChildren();
    for (const size of [...new Set([1,2,3,4,5,6,7,8,9,10,14,16,21,28,32,n])].sort((x,y)=>x-y)) {
      const [,one,zero,both]=tally(mask(size,0),mask(size,1));
      $("sizes").append(row(choice(String(size),n===size,()=>setSize(size)),[zero+both,one+both,both,one+zero]));
    }
  }
  function setSize(n) {
    $("scale").value=$("size").value=n;
    draw();
  }
  $("size").oninput=()=>{if ($("size").value && $("size").validity.valid) setSize($("size").valueAsNumber);};
  $("size").onchange=()=>setSize(Number($("scale").value));
  $("scale").oninput=()=>setSize(Number($("scale").value));
  for (const key of ["pair","direction","first","second","grid"]) $(key).onchange=draw;
  $("reset").onclick=()=>{
    for (const key of ["pair","direction","first","second"]) $(key).selectedIndex=key==="pair" ? 1 : 0;
    $("grid").checked=true;
    $("x").value=$("y").value=2;
    setSize(5);
  };
  $("change").onclick=e=>{
    const box=$("change").getBoundingClientRect();
    $("x").value=Math.floor((e.clientX-box.left)*sample.n/box.width);
    $("y").value=Math.floor((e.clientY-box.top)*sample.n/box.height);
    inspect();
  };
  $("x").oninput=$("y").oninput=inspect;
  // Complete 5×5 cells measured from (4,2). 0/1 light digits, a/b dark.
  const rows=[
    "0a0a0a0a0a0a","............","0a0a0a0a0a0a","0a0a0a0a0a0a",
    "a0a0a0a0a0a.","a0a0a0a0a0.0","a0a0a0a0aba1","a0a0a0a0.0.0",
    "0a0a0a0.0b0.","a0a0a0.0.0.0","a0a0aba.a.00","a0a0.0.0.b.b",
    "0a0.0.0..b0.","a0.0.0......","0b0.0..0a..1",".0.0.0.b....",
    "0.0.........","a...a....b..","a10ba...b..."
  ];
  const bit={0:0,1:1,a:0,b:1};
  const background=ch=>Number(ch==="a" || ch==="b");
  function selectCell() {
    const x=$("col").valueAsNumber,y=$("line").valueAsNumber,ch=rows[y]?.[x];
    const choices=$("chooseNeighbor");
    choices.replaceChildren();
    if (ch===undefined) {
      $("cellInfo").textContent="Столбцы 0–11, ряды 0–18";
      return;
    }
    const origin="X = "+(4+5*x)+"…"+(8+5*x)+", Y = "+(2+5*y)+"…"+(6+5*y);
    if (ch===".") {
      $("cellInfo").textContent=origin+" · пусто";
      return;
    }
    const bg=background(ch);
    $("cellInfo").textContent=origin+" · "+bit[ch]+" · цвет цифры "+tones[1-bg]+", фон "+tones[bg];
    for (const option of $("direction").options) {
      const [dx,dy]=option.value.split(",").map(Number);
      const next=rows[y+dy]?.[x+dx];
      if (bit[next]===undefined) continue;
      const button=document.createElement("button");
      button.textContent=option.text[0]+" "+bit[ch]+bit[next];
      button.title="Сосед "+option.text.slice(2);
      button.onclick=()=>{
        $("direction").value=option.value;
        $("first").value=String(bg);
        $("second").value=String(background(next));
        $("pair").value=String(bit[ch])+bit[next];
        setSize(5);
        $("size").focus({preventScroll:true});
        $("size").closest("section").scrollIntoView();
      };
      choices.append(button);
    }
    if (!choices.childElementCount) choices.textContent="Все видимые соседи пусты";
  }
  $("fragment").onclick=e=>{
    const box=$("fragment").getBoundingClientRect();
    $("col").value=Math.floor((e.clientX-box.left)*12/box.width);
    $("line").value=Math.floor((e.clientY-box.top)*19/box.height);
    selectCell();
  };
  $("col").oninput=$("line").oninput=selectCell;
  selectCell();
  const fragment=$("fragment").getContext("2d");
  fragment.fillStyle="black";
  fragment.fillRect(0,0,60,95);
  for (const [dy,dx,label] of [[0,1,"→"],[1,0,"↓"],[1,1,"↘"],[1,-1,"↙"]]) {
    const totals=[0,0,0,0];
    rows.forEach((line,y)=>[...line].forEach((ch,x)=>{
      if (ch===".") return;
      if (!dy) paint(fragment,5*x,5*y,mask(5,bit[ch]).map(v=>v^background(ch)),5,1,false);
      const next=bit[rows[y+dy]?.[x+dx]];
      if (next!==undefined) totals[2*bit[ch]+next]++;
    }));
    $("observed").append(row(label,totals));
  }
  draw();
  mountDigitAtlas(mask);
})();
