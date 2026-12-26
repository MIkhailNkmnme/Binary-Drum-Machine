// Сетка Кватроскопа в координатах клеток Ромба-2.
// Первая единица строки 1 совпадает с вершиной. Пустая строка 0
// участвует в подсчёте рамок 2×2, но не добавляет строку к полю.
window.RhombKvadroskop = (() => {
  "use strict";
  const sizes = [1,2,4,8,16,32,64,128,256];
  const colors = ["", "#acd1ff", "#a9ead5"];
  const modes = ["Сетка", "XOR", "AND", "XNOR"];

  function makeGrid(n, boards, levels) {
    const width = n*2, stride = width+1;
    const sums = new Uint32Array((n+2)*stride);
    for (let r=1; r<=n; r++) {
      let count=0;
      for (let x=0; x<width; x++) {
        if (x>=n-r && x<n+r && (x-n+r)%2===0) count++;
        sums[(r+1)*stride+x+1]=sums[r*stride+x+1]+count;
      }
    }
    function parity(x,y,size) {
      const a=y*stride+x, b=a+size*stride;
      return (sums[b+size]-sums[b]-sums[a+size]+sums[a])&1;
    }
    const mask=new Uint8Array(width*n), layers=[];
    function bins(length) {
      return {total:new Uint16Array(length),ones:new Uint16Array(length)};
    }
    function add(bin,start,span,bit) {
      for (let i=start;i<start+span;i++) {
        bin.total[i]++;
        bin.ones[i]+=bit;
      }
    }
    for (const size of sizes) {
      if (!levels.includes(size) || size>n) continue;
      const span=Math.max(1,size/2), rows=[], strips=[];
      // Полушаг по вертикали, полный шаг по горизонтали. Для 2×2
      // оставляем рамки с опорой на исходную единицу, как в squares().
      for (let block=1; ;block++) {
        const y=(size===2?0:1)+(block-1)*span;
        if (y+size>n+1) break;
        const board=block%2?1:2;
        if (!(boards&board)) continue;
        const start=n-block*span, count=size===1?2*block:block;
        const bits=new Uint8Array(count), low=y+size-span-1;
        const strip=strips[board]??={top:bins(width),right:bins(n)};
        for (let i=0;i<count;i++) {
          const x=start+i*size, bit=parity(x,y,size);
          bits[i]=bit;
          add(strip.top,x,span,bit);
          add(strip.right,low,span,bit);
          if (!bit) continue;
          // Единица занимает нижнюю левую четверть. 1×1 занимает клетку целиком.
          for (let j=low;j<low+span;j++) {
            const first=j*width+x;
            for (let k=first;k<first+span;k++) mask[k]^=1;
          }
        }
        rows.push({start,top:y-1,low,bits,board});
      }
      if (rows.length) layers.push({size,span,rows,strips});
    }
    return {width,n,layers,mask};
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
    for (const {size,rows} of layers) {
      const side=size*u;
      if (side<4) continue;
      c.lineWidth=Math.min(1.6*ratio,side*.08);
      c.globalAlpha=size===layers[layers.length-1].size ? .95 : .47;
      for (const b of [1,2]) {
        c.strokeStyle=colors[b];c.setLineDash(b===1?[]:[3*ratio,2*ratio]);
        c.beginPath();
        for (const {start,top,bits,board} of rows) {
          if (board!==b || top+size<clip.top || top>clip.bottom) continue;
          const first=Math.max(0,Math.floor((clip.left-start)/size)-1);
          for (let i=first;i<bits.length && start+i*size<=clip.right;i++) c.rect((start+i*size)*u,top*u,side,side);
        }
        c.stroke();
      }
    }
    c.setLineDash([]);
    for (let j=layers.length-1;j>=0;j--) {
      const {span,size,rows}=layers[j], t=span*u;
      const font=Math.min(120*ratio,t*(layers.length===1 ? .62 : .46));
      c.font='600 '+font+'px monospace';
      c.strokeStyle="#06111e";c.lineWidth=Math.max(ratio,font*.06);
      const dot=Math.max(1,Math.floor(font*.7));
      for (const {start,low,bits,board} of rows) {
        if (low+span<clip.top || low>clip.bottom) continue;
        c.fillStyle=colors[board];
        const y=low*u+t/2;
        const first=Math.max(0,Math.floor((clip.left-start)/size));
        for (let i=first;i<bits.length && start+i*size<=clip.right;i++) {
          const x=(start+i*size)*u+t/2;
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
    c.globalAlpha=1;
  }

  function overlay(c,grid,u,ratio,roomX,roomY) {
    // Позиция вершины меняется на каждом кадре, содержимое сетки — только
    // при смене масштаба, размера, уровней или шахматки.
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
    c.textAlign="center";c.textBaseline="middle";
    projections(c,grid,u,ratio,roomX,roomY);
  }

  function mount({group,storageKey,demo,popup,redraw}) {
    const key=storageKey+".kvadroskop";
    let saved;
    try {saved=JSON.parse(localStorage.getItem(key))} catch {}
    const initial=demo==="grid"?"Сетка":demo.toUpperCase();
    const resume=!demo || performance.getEntriesByType?.("navigation")[0]?.type==="reload";
    if (!resume) saved=null;
    let mode=(saved?.mode==="" || modes.includes(saved?.mode)) ? saved.mode : initial;
    let boards=[1,2,3].includes(saved?.boards)?saved.boards:1;
    let levels=Array.isArray(saved?.levels)?sizes.filter(n=>saved.levels.includes(n)):[];
    if (!levels.length) levels=sizes.slice();
    let grid,buffer;
    const picker=document.createElement("details");
    picker.id="romb-kvadroskop";picker.className="romb-route-picker";
    picker.innerHTML='<summary class="gz-hx" data-user-label aria-label="Сетка Кватроскопа и логические операции" title="Наложить Кватроскоп от верхней вершины ромба"><span class="gz-nm">Кватроскоп</span><span class="gz-ic" aria-hidden="true">⌄</span></summary>'+
      '<div class="romb-route-options" role="group" aria-label="Кватроскоп"></div>';
    const summary=picker.firstElementChild, list=picker.lastElementChild;
    const controls=[];
    function button(label,description,pressed,action) {
      const b=document.createElement("button");
      b.type="button";b.className="gz-hx";b.setAttribute("data-user-label","");
      b.title=description;b.setAttribute("aria-label",description);b.setAttribute("aria-controls","romb-field");
      const text=document.createElement("span");text.className="gz-nm";text.textContent=label;
      b.append(text);list.append(b);controls.push({b,pressed});
      b.onclick=()=>{
        action();sync();
        try {localStorage.setItem(key,JSON.stringify({mode,boards,levels}))} catch {}
        redraw();
      };
    }
    function sync() {
      summary.setAttribute("aria-pressed",String(!!mode));
      summary.firstElementChild.textContent=mode && mode!=="Сетка"?"Кватроскоп "+mode:"Кватроскоп";
      for (const {b,pressed} of controls) b.setAttribute("aria-pressed",String(pressed()));
    }
    button("Выкл","Убрать Кватроскоп и вернуть исходный кадр",()=>!mode,()=>{mode=""});
    for (const value of modes) button(value,value==="Сетка"?"Рамки, биты и обе проекции":value+" битов кадра и сетки без подписей",
      ()=>mode===value,()=>{mode=value});
    for (const b of [1,2,3]) button(b===3?"Обе":"Шахматка "+b,b===3?"Обе шахматки":"Только шахматка "+b,
      ()=>boards===b,()=>{boards=b;grid=null;mode||="Сетка"});
    button("Все уровни","Включить все уровни от 1 до 256",()=>levels.length===sizes.length,()=>{
      levels=sizes.slice();grid=null;mode||="Сетка";
    });
    for (const s of sizes) button(s+"×"+s,"Рамки "+s+"×"+s,()=>levels.includes(s),()=>{
      if (levels.length===1 && levels[0]===s && mode) {mode="";return}
      levels=!mode?[s]:levels.includes(s)?levels.filter(n=>n!==s):levels.concat(s);
      grid=null;mode||="Сетка";
    });
    group.append(picker);sync();popup(picker,summary,list,{pause:()=>{}});
    return {
      get active(){return !!mode},
      paint(c,{field,depth,point,raster,origin,scale,ratio,square,ink}) {
        const n=Math.min(512,depth);
        if (!grid || grid.n!==n) grid=makeGrid(n,boards,levels);
        const {width,mask}=grid;
        const left=point.center+1-n,top=point.top;
        c.save();
        if (mode!=="Сетка") c.clearRect(0,0,c.canvas.width,c.canvas.height);
        c.translate(raster.x,raster.y);
        if (square) c.rotate(-Math.PI/4);
        c.translate((left-origin)*scale,top*scale);
        if (mode==="Сетка") {
          const roomX=square?Infinity:c.canvas.width-raster.x-(left-origin)*scale;
          const roomY=square?Infinity:c.canvas.height-raster.y-top*scale;
          overlay(c,grid,scale,ratio,roomX,roomY);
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
      }
    };
  }
  return {mount};
})();
