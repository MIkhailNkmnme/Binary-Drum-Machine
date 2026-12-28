// Сетка Кватроскопа в координатах клеток Ромба-2.
// Первая единица строки 1 совпадает с вершиной. Пустая строка 0
// участвует в подсчёте рамок 2×2, но не добавляет строку к полю.
window.RhombKvadroskop = (() => {
  "use strict";
  const standard = [1,2,4,8,16,32,64,128,256];
  function readSelection(query) {
    const n=Number(query.get("kvrows")), bits=query.get("kvlevels");
    if (!Number.isInteger(n)||n<1||n>512||!/^[0-3]{9}$/.test(bits)) return null;
    const sizes=standard.slice(), atlas=Number(query.get("kvsize"));
    if (Number.isInteger(atlas)&&atlas>0&&atlas<=256) sizes[sizes.findIndex(s=>s>=atlas)]=atlas;
    const rows=new Set((query.get("kvselect")||"").split(".").map(Number).filter(r=>Number.isInteger(r)&&r>=1&&r<=n));
    const step=query.get("kvstep"), xy=(step||"").split(".").map(Number);
    const custom=xy.length===2&&xy.every(x=>Number.isInteger(x)&&x>=1&&x<=256);
    return {n,sizes,rows:rows.size?rows:null,masks:Array.from(bits,Number),
      dx:custom?xy[0]:0,dy:custom?xy[1]:0,full:step==="full"};
  }
  const colors = ["", "#acd1ff", "#a9ead5"];
  const modes = ["Сетка", "XOR", "AND", "XNOR"];

  // Номера четвертей и порядок обхода из Кватроскопа I.
  const corners=[[0,1],[1,0],[1,1],[0,0]];
  function boardStep(walk,board,step) {
    if(walk==="alternate")return Math.floor((step+2-board)/2);
    if(walk==="first"&&board===2||walk==="second"&&board===1)return 0;
    return walk==="opposite"&&board===2?-step:step;
  }
  const quarter=k=>(k%4+4)%4;
  const corner=(walk,b,k)=>quarter(boardStep(walk,b,k))^Number(walk==="anti"&&b===2);

  function moveRows(frames,size,pitch,width,n,{walk,step,solid}) {
    const span=size/2, lines=new Map();
    // Половины ячейки нужны уровню 1 и нечётным размерам.
    // Все столкновения разрешаются внутри уровня до вывода и поиска.
    function put(x,y,board,bit) {
      if(x<0||x+span>width||y<0||y+span>n)return;
      let line=lines.get(y);
      if(!line)lines.set(y,line=new Uint8Array(width*2));
      const i=x*2,prev=line[i];
      if(!prev||bit)line[i]=2*board+((prev&1)^bit);
    }
    for(const board of [1,2]){
      const k=boardStep(walk,board,step),pos=corner(walk,board,step);
      const zeros=!solid&&k!==0,trail=[];
      if(zeros)for(let i=0;i<4;i++){
        if(i===pos)continue;
        if(walk==="anti"){
          for(let j=0;j<step;j++)if(corner(walk,board,j)===i){trail.push(corners[i]);break}
        }else if(size>1&&i===2||quarter(k<0?-i:i)<Math.abs(k))trail.push(corners[i]);
      }
      const [dx,dy]=corners[pos];
      for(const row of frames){
        if(row.board!==board)continue;
        for(let i=0;i<row.bits.length;i++){
          const x=row.start+i*pitch,y=row.top;
          if(!row.bits[i]){if(zeros)put(x,y+span,board,0);continue}
          for(const [a,b] of trail)put(x+a*span,y+b*span,board,0);
          put(x+dx*span,y+dy*span,board,1);
        }
      }
    }
    const rows=[];
    for(const [low,line] of lines){
      for(let j=0;j<line.length;j++){
        if(!line[j])continue;
        const board=line[j]>>1,bits=[];
        for(let k=j;k<line.length&&line[k]>>1===board;k+=pitch*2){
          bits.push(line[k]&1);line[k]=0;
        }
        rows.push({low,start:j/2,board,bits});
      }
    }
    return rows;
  }

  function makeGrid(n, sizes, masks, selected, layout, play={}) {
    const firstCenter=x=>Math.ceil(x-.5);
    const visible=r=>!selected||selected.has(r);
    const width = n*2, stride = width+1;
    const sums = new Uint32Array((n+2)*stride);
    for (let r=1; r<=n; r++) {
      let count=0;
      for (let x=0; x<width; x++) {
        if (x>=n-r && x<n+r && (x-n+r)%2===0) count++;
        sums[(r+1)*stride+x+1]=sums[r*stride+x+1]+count;
      }
    }
    function frameBit(x,y,size) {
      const a=firstCenter(y)*stride+firstCenter(x), b=a+size*stride;
      const count=sums[b+size]-sums[b]-sums[a+size]+sums[a];
      return layout?.rule==='any' ? Number(count>0) : count&1;
    }
    const mask=new Uint8Array(width*n), layers=[];
    function bins(length) {
      return {total:new Uint16Array(length),ones:new Uint16Array(length)};
    }
    function add(bin,start,span,bit,side=false) {
      for (let i=firstCenter(start);i<firstCenter(start+span);i++) {
        if (side&&!visible(i+1)) continue;
        bin.total[i]++;
        bin.ones[i]+=bit;
      }
    }
    for (const [index,size] of sizes.entries()) {
      const boards=masks[index];
      if (!boards || (size>n&&size!==2)) continue;
      const span=play.moving?size/2:Math.max(1,size/2), frames=[], strips=[];
      const across=size===1?1:layout?.dx||span;
      const down=size===1?1:layout?.dy||(layout?.full?size:span);
      const pitch=size===1?1:2*across;
      // Те же границы ряда, что в squares(). Фильтр не меняет исходные суммы.
      for (let block=1;block<=n;block++) {
        const y=(size===2?0:1)+(block-1)*down, bottom=y+size-1;
        if (bottom>n) break;
        const board=block%2?1:2;
        if (!(boards&board)) continue;
        if (selected) {
          const from=block===1?1:firstCenter(bottom-down+1);
          const to=bottom+down>n?n:firstCenter(bottom);
          let r=from;
          while (r<=to&&!visible(r)) r++;
          if (r>to) continue;
        }
        const left=size===1?n-block:n-span-(block-1)*across;
        const start=left+Math.max(0,Math.ceil(-left/pitch))*pitch;
        const count=1+Math.floor((width-Math.max(0,left)-size-start)/pitch);
        if (count<1) continue;
        const bits=new Uint8Array(count), low=bottom-span;
        for(let i=0;i<count;i++)bits[i]=frameBit(start+i*pitch,y,size);
        frames.push({start,top:y-1,low,bits,board});
      }
      const rows=play.moving?moveRows(frames,size,pitch,width,n,play):frames;
      for(const {low,start,bits,board} of rows) {
        const strip=strips[board]??={top:bins(width),right:bins(n)};
        const band=Math.max(1,span), y=span<1?Math.floor(low):low;
        let show=false;
        for(let j=firstCenter(y);j<firstCenter(y+band);j++)if(visible(j+1))show=true;
        if(!show)continue;
        for(let i=0;i<bits.length;i++){
          const bit=bits[i];
          if(play.solid&&!bit) continue;
          const x=span<1?Math.floor(start+i*pitch):start+i*pitch;
          add(strip.top,x,band,bit);
          add(strip.right,y,band,bit,true);
          if(!bit)continue;
          for(let j=firstCenter(y);j<firstCenter(y+band);j++){
            if(!visible(j+1))continue;
            const first=j*width+firstCenter(x);
            for(let k=first;k<j*width+firstCenter(x+band);k++)mask[k]^=1;
          }
        }
      }
      if(frames.length)layers.push({size,span,rows,frames,strips,pitch});
    }
    return {width,n,layers,mask,selected,play};
  }

  function projections(c,grid,u,ratio,roomX,roomY) {
    const {layers,width,n}=grid, count=layers.length;
    if (!count) return;
    const gap=5*ratio;
    const pitch=Math.max(9*ratio,Math.min(17*ratio,Math.min(c.canvas.width,c.canvas.height)*.22/count));
    const band=pitch-ratio;
    const right=Math.min(width*u,roomX-gap-count*pitch);
    const bottom=Math.min(n*u,roomY-gap-count*pitch);
    if (right<=0 || bottom<=0) return;
    c.save();
    c.fillStyle="#07121e";
    c.globalAlpha=.83;
    c.fillRect(right+gap,0,count*pitch,bottom);
    c.fillRect(0,bottom+gap,right,count*pitch);
    c.globalAlpha=1;
    for (const side of [false,true]) {
      c.save(); c.beginPath();
      if (side) c.rect(right+gap,0,count*pitch,bottom);
      else c.rect(0,bottom+gap,right,count*pitch);
      c.clip();
      layers.forEach(({strips},index)=>{
        const breadth=strips[1]&&strips[2]?band/2:band;
        let k=(side?right:bottom)+gap+index*pitch;
        for (const b of (side?[2,1]:[1,2])) {
          if (!strips[b]) continue;
          const {total,ones}=side?strips[b].right:strips[b].top;
          c.fillStyle=colors[b];
          for (let i=0;i<total.length;i++) if (total[i]) {
            c.globalAlpha=.23+.77*ones[i]/total[i];
            if (side) c.fillRect(k,i*u,breadth,u);
            else c.fillRect(i*u,k,u,breadth);
          }
          k+=breadth;
        }
      });
      c.restore();
    }
    c.lineWidth=ratio;
    c.font='600 '+Math.min(11*ratio,pitch-ratio)+'px monospace';
    c.strokeStyle="#94b2ca";c.fillStyle="#dbeaff";
    layers.forEach(({size},i)=>{
      const offset=gap+i*pitch+band/2, x=right+offset, y=bottom+offset;
      c.globalAlpha=.55;c.beginPath();
      c.moveTo(right,y);c.lineTo(x-band/2,y);
      c.moveTo(x,bottom);c.lineTo(x,y-band/2);c.stroke();
      c.globalAlpha=1;
      c.fillStyle="#07121e";c.fillRect(x-band/2,y-band/2,band,band);
      c.fillStyle="#dbeaff";c.fillText(size,x,y,band);
    });
    c.restore();
  }

  function numbers(c,grid,u,ratio,clip={left:0,top:-1,right:grid.width,bottom:grid.n}) {
    const {layers}=grid;
    c.textAlign="center";c.textBaseline="middle";
    for (const {size,frames:rows,pitch} of layers) {
      if(grid.play.solid&&!grid.play.fixed)break;
      const side=size*u;
      if (side<4) continue;
      c.lineWidth=Math.min(1.6*ratio,side*.08);
      c.globalAlpha=size===layers[layers.length-1].size ? .95 : .47;
      for (const b of [1,2]) {
        c.strokeStyle=colors[b];c.setLineDash(b===1?[]:[3*ratio,2*ratio]);
        c.beginPath();
        for (const {start,top,bits,board} of rows) {
          if (board!==b || top+size<clip.top || top>clip.bottom) continue;
          const first=Math.max(0,Math.floor((clip.left-start-size)/pitch)-1);
          for (let i=first;i<bits.length && start+i*pitch<=clip.right;i++) c.rect((start+i*pitch)*u,top*u,side,side);
        }
        c.stroke();
      }
    }
    c.setLineDash([]);
    for (let j=layers.length-1;j>=0;j--) {
      const {span,size,rows,pitch}=layers[j], t=span*u;
      const font=Math.min(120*ratio,t*(layers.length===1 ? .62 : .46));
      c.font='600 '+font+'px monospace';
      c.strokeStyle="#06111e";c.lineWidth=Math.max(ratio,font*.06);
      const dot=Math.max(1,Math.floor(font*.7));
      for (const {start,low,bits,board} of rows) {
        if (low+span<clip.top || low>clip.bottom) continue;
        c.fillStyle=colors[board];
        const y=low*u+t/2;
        const first=Math.max(0,Math.floor((clip.left-start-size)/pitch));
        for (let i=first;i<bits.length && start+i*pitch<=clip.right;i++) {
          if(grid.play.solid&&!bits[i])continue;
          const x=(start+i*pitch)*u+t/2;
          if(grid.play.solid){
            c.globalAlpha=.82;
            c.fillRect(x-t/2,y-t/2,t,t);
            continue;
          }
          if (font<7) {
            c.globalAlpha=bits[i] ? .72 : .22;
            c.fillRect(Math.floor(x-dot/2),Math.floor(y-dot/2),dot,dot);
          } else {
            c.globalAlpha=.94;
            c.strokeText(bits[i],x,y);c.fillText(bits[i],x,y);
          }
        }
      }
    }
    if(grid.play.marks){
      c.fillStyle="#ffd57e";c.globalAlpha=.92;
      const d=Math.max(1,Math.min(9*ratio,u*.32));
      for(let r=1;r<=grid.n;r++){
        if(r<clip.top||r-1>clip.bottom)continue;
        for(let x=Math.max(grid.n-r,Math.floor(clip.left));x<Math.min(grid.n+r,clip.right);x++)
          c.fillRect((x+.5)*u-d/2,(r-.5)*u-d/2,d,d);
      }
    }
    c.globalAlpha=1;
  }

  // Начало — левый верхний угол сетки. Центр подписи совпадает
  // с numbers(): (start+i*pitch+span/2, low+span/2). Половины клетки
  // целые в удвоенных координатах, для нечётной рамки нужны четверти.
  function centers(grid) {
    if (grid.centers) return grid.centers;
    const {layers,selected}=grid;
    const factor=layers.some(layer=>!Number.isInteger(layer.span))?4:2;
    const W=grid.width*factor,H=grid.n*factor;
    const val=new Int8Array(W*H).fill(-1),sizes=new Uint16Array(W*H);
    // Тот же порядок, что при выводе. Если центры совпали, читаем
    // последнюю нарисованную цифру один раз. Соседние пустоты остаются -1.
    for(let j=layers.length-1;j>=0;j--){
      const {size,span,pitch,rows}=layers[j];
      for(const {start,low,bits} of rows){
        const y=low+span/2;
        if(selected&&!selected.has(Math.floor(y)+1))continue;
        const first=y*factor*W+(start+span/2)*factor;
        for(let i=0;i<bits.length;i++){
          if(grid.play.solid&&!bits[i])continue;
          const cell=first+i*pitch*factor;
          val[cell]=bits[i];sizes[cell]=size;
        }
      }
    }
    return grid.centers={W,H,val,sizes,gridFactor:factor,moving:grid.play.moving};
  }

  function drawMatches(c,source,marks,u,ratio){
    if(!marks?.matched.size)return;
    c.save();
    c.textAlign="center";c.textBaseline="middle";
    const {W,gridFactor,sizes,val}=source;
    for(const cell of marks.matched){
      const x=cell%W*u/gridFactor,y=Math.floor(cell/W)*u/gridFactor;
      const span=Math.max(source.moving ? .5 : 1,sizes[cell]/2)*u;
      const radius=Math.max(ratio,Math.min(span*.34,60*ratio));
      c.fillStyle=marks.selected.has(cell)?"#ff9944":val[cell]?"#ffda48":"#fff4ab";
      c.beginPath();c.arc(x,y,radius,0,2*Math.PI);c.fill();
      if(radius>=4*ratio){
        c.fillStyle="#08141d";c.font="bold "+radius*1.55+"px monospace";
        c.fillText(val[cell],x,y);
      }
    }
    c.restore();
  }

  function overlay(c,grid,u,ratio,roomX,roomY,marks) {
    // Позиция вершины меняется на каждом кадре, содержимое сетки — только
    // при смене масштаба, размера, уровней или шахматки.
    c.save();
    if (grid.selected) {
      c.beginPath();
      for (const r of grid.selected) c.rect(0,(r-1)*u,grid.width*u,u);
      c.clip();
    }
    const pad=Math.ceil(u+2*ratio);
    const w=Math.ceil(grid.width*u)+2*pad,h=Math.ceil(grid.n*u)+2*pad;
    if (w*h<=4194304 && w<=4096) {
      if (grid.cache?.scale!==u || grid.cache.ratio!==ratio) {
        const tile=document.createElement("canvas");
        tile.width=w;tile.height=h;
        const ink=tile.getContext("2d");
        ink.translate(pad,pad);
        numbers(ink,grid,u,ratio);
        grid.cache={tile,scale:u,ratio};
      }
      c.drawImage(grid.cache.tile,-pad,-pad);
    } else {
      const clip=Number.isFinite(roomX)?{left:(roomX-c.canvas.width)/u,top:(roomY-c.canvas.height)/u,
        right:roomX/u,bottom:roomY/u}:undefined;
      numbers(c,grid,u,ratio,clip);
    }
    if(marks)drawMatches(c,grid.centers,marks,u,ratio);
    c.restore();
    c.textAlign="center";c.textBaseline="middle";
    projections(c,grid,u,ratio,roomX,roomY);
  }

  function mount({anchor,storageKey,demo,redraw,selection,getDepth,getFrame}) {
    const sizes=selection?.sizes||standard;
    const key=storageKey+".kvadroskop";
    let saved;
    try {saved=JSON.parse(localStorage.getItem(key))} catch {}
    const initial=demo==="grid"?"Сетка":demo.toUpperCase();
    const resume=!demo || performance.getEntriesByType?.("navigation")[0]?.type==="reload";
    const source=selection?location.search:undefined;
    if (!resume || saved?.source!==source) saved=null;
    let mode=(saved?.mode==="" || modes.includes(saved?.mode)) ? saved.mode : initial;
    const imported=selection?.masks;
    let boards=[1,2,3].includes(saved?.boards)?saved.boards:1;
    let masks=Array.isArray(saved?.masks)&&saved.masks.length===sizes.length&&
      saved.masks.every(m=>Number.isInteger(m)&&m>=0&&m<=3)?saved.masks.slice():
      imported?imported.slice():sizes.map(s=>!saved?.levels?.length||saved.levels.includes(s)?boards:0);
    let selected=saved?.allRows?null:selection?.rows;
    if(Array.isArray(saved?.rows))selected=new Set(saved.rows);
    let limit=saved?.limit||selection?.n||512;
    const maxRows=()=>Math.min(512,getDepth()||limit);
    const countRows=()=>Math.min(limit,maxRows());
    const activeBoards=()=>masks.filter(Boolean);
    function commonBoard(){
      const set=new Set(activeBoards());
      return set.size===1?[...set][0]:set.size?0:boards;
    }
    if (imported&&!saved) boards=commonBoard()||3;
    let grid,buffer,panels;
    function store(){
      try {localStorage.setItem(key,JSON.stringify({mode,boards,masks,limit,rows:selected?[...selected]:null,
        allRows:!selected,source,panels:panels?.save()}))} catch {}
    }
    function changed(){
      grid=null;mode||="Сетка";sync();store();redraw();
    }
    function build(n,play){
      return makeGrid(n,sizes,play.muted?masks.map(()=>0):masks,selected,selection,play);
    }
    const group=document.createElement("div");
    group.id="romb-kvadroskop";
    group.className="romb-control-group romb-view-group";
    group.dataset.rombGroup="kvadroskop";
    group.setAttribute("role","group");
    group.setAttribute("aria-label","Кватроскоп · Сетка и логические операции");
    const heading=document.createElement("div");
    heading.className="romb-group-title";
    heading.dataset.icon="▦";
    heading.textContent="Кватроскоп";
    const list=document.createElement("div");
    list.className="romb-kv-buttons";
    list.toggleAttribute("data-transfer",!!selection);
    group.append(heading,list);
    const controls=[],levelButtons=[];
    function button(label,description,pressed,action) {
      const b=document.createElement("button");
      b.type="button";b.className="gz-hx";b.setAttribute("data-user-label","");
      b.title=description;b.setAttribute("aria-label",description);b.setAttribute("aria-controls","romb-field");
      const text=document.createElement("span");text.className="gz-nm";text.textContent=label;
      b.append(text);list.append(b);controls.push({b,pressed});
      b.onclick=()=>{
        action();sync();store();
        redraw();
      };
    }
    function sync() {
      panels?.sync(!!mode);
      for (const {b,pressed} of controls) b.setAttribute("aria-pressed",String(pressed()));
      levelButtons.forEach((b,i)=>{
        const label=sizes[i]+"×"+sizes[i];
        const suffix=[""," · 1"," · 2"," · 1+2"][masks[i]];
        b.firstElementChild.textContent=selection?label+suffix:String(sizes[i]);
        b.title="Рамки "+label+" · "+["выключены","шахматка 1","шахматка 2","обе шахматки"][masks[i]];
        b.setAttribute("aria-label",b.title);
      });
    }
    button("Выкл","Убрать Кватроскоп и вернуть исходный кадр",()=>!mode,()=>{mode="";panels?.close()});
    for (const value of modes) button(value,value==="Сетка"?"Рамки, биты и обе проекции":value+" битов кадра и сетки без подписей",
      ()=>mode===value,()=>{mode=value});
    for (const b of [1,2,3]) button(b===3?"Обе":"Ш"+b,b===3?"Обе шахматки":"Только шахматка "+b,
      ()=>!panels.play.muted&&commonBoard()===b,()=>{
        panels.play.muted=false;boards=b;masks=masks.map(m=>m?b:0);grid=null;mode||="Сетка";
      });
    button("Все уровни","Включить все уровни",()=>!panels.play.muted&&masks.every(Boolean),()=>{
      panels.play.muted=false;masks=masks.map(m=>m||boards);grid=null;mode||="Сетка";
    });
    for (const [i,s] of sizes.entries()) {
      button(String(s),"Рамки "+s+"×"+s,()=>!panels.play.muted&&!!masks[i],()=>{
        panels.play.muted=false;
        if (activeBoards().length===1&&masks[i]&&mode) {mode="";return}
        if (!mode) masks.fill(0);
        masks[i]=masks[i]?0:boards;
        grid=null;mode||="Сетка";
      });
      levelButtons.push(list.lastElementChild);
    }
    if (selection) {
      const count=selection.rows?.size||selection.n;
      button("Из Кватроскопа · "+count+"/"+selection.n,"Вернуть переданные ряды и шахматки каждого уровня",
        ()=>selected===selection.rows&&masks.every((m,i)=>m===imported[i]),()=>{
          panels.reset();panels.play.muted=false;limit=selection.n;selected=selection.rows;masks=imported.slice();boards=commonBoard()||3;grid=null;mode||="Сетка";
        });
      list.lastElementChild.style.gridColumn="1/-1";
      if (selection.rows) {
        button("Все ряды","Снять отбор рядов",()=>!selected,()=>{selected=null;grid=null;mode||="Сетка"});
        list.lastElementChild.style.gridColumn="1/-1";
      }
    }
    panels=window.RhombKvPanels({
      saved:saved?.panels,demo,selection,sizes,corner,build,changed,store,redraw,getFrame,maxRows,countRows,
      get rows(){return selected},
      set rows(rows){selected=rows},
      set limit(n){limit=n},
      get masks(){return masks},
      get mode(){return mode},
      invalidate(){grid=null}
    });
    for(const [id,label,help] of [["levels","Уровни","Ряды, центры и уровни Кватроскопа"],["player","Кадры","Проигрыватель шахматок Кватроскопа"]]){
      button(label,help,()=>panels.open(id),()=>{
        mode||="Сетка";panels.toggle(id);
      });
      const b=list.lastElementChild;
      b.dataset.kvPanel=id;
      b.setAttribute("aria-controls","romb-kv-panels");
      b.style.gridColumn="span 3";
      list.insertBefore(b,controls[8].b);
    }
    anchor.after(group);
    sync();
    return {
      get active(){return !!mode},
      get showsGrid(){return mode==="Сетка"},
      paint(c,{field,depth,point,raster,origin,scale,ratio,square,ink,search}) {
        const n=Math.min(limit,depth);
        if (!grid || grid.n!==n){
          if(panels.height!==n)panels.sync(true);
          grid=build(n,{...panels.play});
        }
        const {width,mask}=grid;
        const left=point.center+1-n,top=point.top;
        let source=null;
        c.save();
        if (mode!=="Сетка") c.clearRect(0,0,c.canvas.width,c.canvas.height);
        c.translate(raster.x,raster.y);
        if (square) c.rotate(-Math.PI/4);
        c.translate((left-origin)*scale,top*scale);
        if (mode==="Сетка") {
          const roomX=square?Infinity:c.canvas.width-raster.x-(left-origin)*scale;
          const roomY=square?Infinity:c.canvas.height-raster.y-top*scale;
          if(search){
            source=centers(grid);
            source.left=left;source.top=top;
          }
          overlay(c,grid,scale,ratio,roomX,roomY,source&&search.gridMarks(source));
        } else {
          if (buffer?.canvas.width!==width) {
            const canvas=document.createElement("canvas");
            canvas.width=width;canvas.height=n;
            const ctx=canvas.getContext("2d"),image=ctx.createImageData(width,n);
            buffer={canvas,ctx,image,words:new Uint32Array(image.data.buffer)};
          }
          const {words,ctx,image,canvas}=buffer;
          for (let y=0;y<n;y++) {
            const r=top+y;
            for (let x=n-y-1;x<n+y+1;x++) {
              const col=left+x, i=y*width+x;
              const a=Number(r>=0&&r<field.H&&col>=0&&col<field.W&&field.val[r*field.W+col]===1);
              const b=mask[i];
              const bit=mode==="AND" ? (a&b) : (a^b)^Number(mode==="XNOR");
              words[i]=ink[bit];
            }
          }
          ctx.putImageData(image,0,0);c.imageSmoothingEnabled=false;
          c.drawImage(canvas,0,0,width*scale,n*scale);
        }
        c.restore();
        return source;
      }
    };
  }
  return {mount,readSelection,makeGrid};
})();
