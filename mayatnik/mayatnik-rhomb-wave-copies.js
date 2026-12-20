// Independent, full-resolution snapshots of the Animatrix. The generator never reads these layers.
window.MayatnikWaveCopies = {
  mount({board, canvas, create, capture, redraw, record}) {
    const layers = [];
    let revision;
    let index = -1, camera = null, drag = null, blockClick = false;
    const panel = document.createElement("section");
    panel.id = "romb-wave-copies";
    panel.className = "romb-wave-controls";
    panel.hidden = true;
    panel.setAttribute("aria-label","Копии кадра Аниматрицы");
    const readout = document.createElement("output");
    readout.title = "Сдвиг в клетках. Потяните надпись, чтобы передвинуть пульт";
    panel.append(readout);
    board.append(panel);
    const buttons = {};
    // Rasters and matrices are immutable. A spread group must keep its identity
    // across four layers without sharing a mutable original with another edit.
    function copyLayers(items) {
      const groups=new Map();
      return items.map(c=>{
        if (!c.group) return {...c};
        if (!groups.has(c.group)) groups.set(c.group,{original:{...c.group.original}});
        return {...c,group:groups.get(c.group)};
      });
    }
    function snapshot() {
      return record && {items:copyLayers(layers),index};
    }
    function restoreCopies(saved) {
      closeMatches();stopGaps();
      drag=null;
      layers.splice(0,layers.length,...copyLayers(saved.items));
      index=saved.index;
      update();
    }
    function saveEdit(before) {
      if (!before) return;
      const after=snapshot();
      if (before.items.length===layers.length && before.items.every((c,i)=>
        ["image","x","y","alpha","hidden","logic","matrix"].every(key=>c[key]===layers[i][key]))) return;
      record({before,after,apply:restoreCopies,images:[...before.items,...after.items].map(c=>c.image)});
    }
    function button(id,text,title,action) {
      const b = document.createElement("button");
      b.type = "button";
      b.className = "gz-hx";
      b.dataset.copyAction = id;
      b.title = title;
      b.setAttribute("aria-label",title);
      const label = document.createElement("span");
      label.className = "gz-nm";
      label.dataset.userLabel = "";
      label.textContent = text;
      b.append(label);
      b.addEventListener("click",()=>{const before=snapshot();action();saveEdit(before);update();});
      panel.append(b);
      buttons[id]=b;
    }
    function transform(fn) {
      const c=layers[index];
      c.matrix=fn(...c.matrix).map(n=>n||0);
    }
    function move(dx,dy) {
      const c=layers[index];
      c.x+=dx; c.y+=dy;
    }
    function remove() {
      const [c]=layers.splice(index,1);
      if(!record && c && !layers.some(layer=>layer.image===c.image))c.image.width=c.image.height=0;
      index=Math.min(index,layers.length-1);
      drag=null;
    }
    function update() {
      const c=layers[index];
      create.setAttribute("aria-pressed",String(!!c));
      syncGaps(c);
      syncMatches(c);
      panel.hidden=!c || !camera;
      canvas.toggleAttribute("data-copy-edit",!panel.hidden);
      if(c){
        const swap=c.matrix[0]===0;
        const w=swap?c.image.height:c.image.width, h=swap?c.image.width:c.image.height;
        readout.textContent="№"+(index+1)+"/"+layers.length+" · "+c.pass+" · "+w+"×"+h+"\nX "+c.x+"   Y "+c.y;
        if(c.group && Number.isInteger(c.sourceFrame))readout.textContent+="\nКадр "+c.sourceFrame+" · проход "+c.pass;
        buttons.four.title=c.group?"Вернуть одну исходную копию и убрать остальные копии этой группы":"Разложить выбранный снимок с четырёх сторон";
        buttons.four.setAttribute("aria-label",buttons.four.title);
        buttons.four.setAttribute("aria-pressed",String(!!c.group));
        buttons.four.firstElementChild.textContent=c.group?"В одну":"4 стороны";
        buttons.prev.disabled=buttons.next.disabled=layers.length===1;
        buttons.alpha.disabled=!!c.logic;
        buttons.alpha.setAttribute("aria-pressed",String(!c.logic && c.alpha<1));
        for (const mode of ["xor","and"]) buttons[mode].setAttribute("aria-pressed",String(c.logic===mode));
        buttons.hide.setAttribute("aria-pressed",String(c.hidden));
      }
      redraw();
    }
    function add(four=false) {
      try {
        const images=new Set(layers.map(c=>c.image));
        let used=0;
        for (const image of images) used+=image.width*image.height;
        const source=capture(used);
        layers.push({...source,x:0,y:0,matrix:[1,0,0,1],alpha:.5,hidden:false});
        index=layers.length-1;
        if(four){spread();gapsOn=true;}
        update();
        const rect=canvas.getBoundingClientRect();
        if(rect.top>=innerHeight || rect.bottom<=0)board.scrollIntoView({block:"start",behavior:"instant"});
      } catch(error) {
        window.alert(error.message);
      }
    }
    create.addEventListener("click",()=>{const before=snapshot();add();saveEdit(before);});
    button("prev","‹","Предыдущая копия",()=>index=(index+layers.length-1)%layers.length);
    button("next","›","Следующая копия",()=>index=(index+1)%layers.length);
    button("alpha","50%","Полупрозрачная копия или полная яркость",()=>{
      const c=layers[index];c.alpha=c.alpha===1 ? .5 : 1;
    });
    button("hide","Скр.","Скрыть или показать выбранную копию",()=>{const c=layers[index];c.hidden=!c.hidden;});
    button("ccw","↶","Повернуть влево на 90°",()=>transform((a,b,c,d)=>[b,-a,d,-c]));
    button("cw","↷","Повернуть вправо на 90°",()=>transform((a,b,c,d)=>[-b,a,-d,c]));
    button("flipX","↔","Отразить слева направо",()=>transform((a,b,c,d)=>[-a,b,-c,d]));
    button("flipY","↕","Отразить сверху вниз",()=>transform((a,b,c,d)=>[a,-b,c,-d]));
    button("left","←","Сдвинуть влево на клетку",()=>move(-1,0));
    button("up","↑","Сдвинуть вверх на клетку",()=>move(0,-1));
    button("down","↓","Сдвинуть вниз на клетку",()=>move(0,1));
    button("right","→","Сдвинуть вправо на клетку",()=>move(1,0));
    button("reset","Сброс","Вернуть выбранную копию на исходное место без поворотов",()=>{
      Object.assign(layers[index],{x:0,y:0,matrix:[1,0,0,1],hidden:false});
    });
    button("add","+","Ещё одна копия текущего кадра",add);
    button("delete","×","Удалить только выбранную копию",remove);

    for (const mode of ["xor","and"]) {
      const title=mode==="xor" ? "XOR · единица, если биты различаются" : "AND · единица, если оба бита равны единице";
      button(mode,mode.toUpperCase(),title+". Повторное нажатие вернёт обычную копию",()=>{
        const c=layers[index];
        c.logic=c.logic===mode ? null : mode;
      });
    }
    button("duplicate","Дубль","Ещё одна копия выбранного снимка с тем же сдвигом, поворотом и режимом",()=>{
      // Snapshots are immutable. Only the transform and display settings belong to a layer.
      const c=layers[index];
      layers.push({...c,group:null,matrix:c.matrix.slice(),hidden:false});
      index=layers.length-1;
    });

    // Take one frozen raster after the last sweep, never a composite of the layers.
    // The four members share bits only. Transforms and blend modes stay independent.
    function spread() {
      const c=layers[index];
      closeMatches();
      gapUndo=null;
      if(c.group){
        const first=layers.findIndex(other=>other.group===c.group);
        for(let i=layers.length-1;i>=0;i--)if(layers[i].group===c.group)layers.splice(i,1);
        layers.splice(first,0,c.group.original);
        index=first;
        return;
      }
      const w=c.image.width,h=c.image.height;
      const d=Math.floor(Math.min(w,h)/32), center=Math.floor((w-h)/2);
      const group={original:c};
      const sides=[
        [0,-d,[1,0,0,-1]],
        [0,d,[1,0,0,1]],
        [center-d,-center,[0,-1,-1,0]],
        [center+d,-center,[0,1,1,0]]
      ];
      layers.splice(index,1,...sides.map(([x,y,matrix])=>({...c,group,x,y,matrix,hidden:false})));
    }
    button("four","4 стороны","Разложить выбранный снимок с четырёх сторон",spread);

    // Compare the selected snapshot with each target separately, before blending.
    let match=null;
    button("match","Авто X/Y","Подобрать сдвиги к оригиналу и к каждой видимой копии. Ещё раз — закрыть",()=>{
      if(match)closeMatches();
      else {
        gapUndo=null;
        if(gapJob?.auto)scheduleGaps(false);
        startMatches();
      }
    });
    button("back","Назад","Вернуть сдвиг до поиска",()=>{
      if(match)Object.assign(match.layer,match.before);
      else if(gapUndo)Object.assign(gapUndo.layer,gapUndo.before);
    });
    let gapsOn=false,gapUndo=null,gapJob=null,gapTimer=null,gapSource=null,gapOverlay=null,gapKey="",gapRevision;
    const gapStatus=document.createElement("div");
    gapStatus.className="wave-gaps";
    gapStatus.hidden=true;
    gapStatus.setAttribute("role","status");
    button("gaps","Пустоты","Подсветить розовым места без 0 и 1 внутри двух или более видимых рамок",()=>{
      if(gapsOn)stopGaps();
      else gapsOn=true;
    });
    button("fill","Авто ∅","Сдвинуть выбранную копию для заполнения пустот пересечения. Повторно — прервать поиск",()=>{
      if(gapJob?.auto) {
        cancelGapJob();
        gapKey="";
      } else {
        closeMatches();
        gapsOn=true;
        scheduleGaps(true);
      }
    });
    panel.append(gapStatus);
    function cancelGapJob() {
      clearTimeout(gapTimer);
      gapJob?.worker?.terminate();
      gapJob=null;
    }
    function stopGaps() {
      cancelGapJob();
      gapsOn=false;
      gapRevision=undefined;
      gapKey="";
      gapStatus.hidden=true;
      gapOverlay=gapSource=gapUndo=null;
      buttons.gaps.setAttribute("aria-pressed","false");
      buttons.fill.setAttribute("aria-pressed","false");
    }
    function gapPosition() {
      return layers.map(c=>c.hidden?"-":[c.x,c.y,...c.matrix].join(",")).join("/");
    }
    function syncGaps(c) {
      if(!c)stopGaps();
      if(gapUndo && (gapUndo.layer!==c || c.matrix!==gapUndo.matrix || c.hidden))gapUndo=null;
      if(gapsOn && (gapKey!==gapPosition() || (gapJob?.auto && gapJob.selected!==c)))scheduleGaps(false);
      buttons.fill.disabled=!c || c.hidden;
      buttons.gaps.setAttribute("aria-pressed",String(gapsOn));
      buttons.fill.setAttribute("aria-pressed",String(!!gapJob?.auto));
    }
    function scheduleGaps(auto) {
      cancelGapJob();
      gapKey=gapPosition();
      gapOverlay=null;
      gapStatus.hidden=false;
      gapStatus.textContent=auto?"Подбор сдвига…":"Подсчёт…";
      fitPanel();
      const selected=layers[index],job=gapJob={auto,selected};
      function finish(text) {
        if(job!==gapJob)return;
        cancelGapJob();
        gapStatus.textContent=text;
        buttons.fill.setAttribute("aria-pressed","false");
        fitPanel();
        redraw();
      }
      gapTimer=setTimeout(()=>{
        if(job!==gapJob)return;
        try {
          if(!gapSource) {
            const {image,cells,left,top}=capture(0,true);
            gapSource={width:image.width,height:image.height,left,top,cells,matrix:[1,0,0,1]};
            image.width=image.height=0;
          }
          const frames=[gapSource];
          for(const c of layers)if(!c.hidden)frames.push({
            width:c.image.width,height:c.image.height,left:c.left+c.x,top:c.top+c.y,
            cells:c.cells,matrix:c.matrix,moving:c===selected
          });
          const worker=job.worker=window.createWaveMatchWorker();
          worker.onerror=()=>finish("Не удалось подсчитать");
          worker.onmessage=({data})=>{
            if(job!==gapJob)return;
            if(data.error)return finish(data.error);
            const {width,height,left,top,count,total,move,cells}=data;
            if(!total)return finish("Нет пересечения");
            let text="Пустот "+count+" из "+total;
            if(count) {
              const image=document.createElement("canvas");
              image.width=width;image.height=height;
              const ctx=image.getContext("2d"),pixels=ctx.createImageData(width,height);
              const ink=new Uint32Array(pixels.data.buffer);
              for(let i=0;i<cells.length;i++)if(cells[i])ink[i]=0xe89832ff;
              ctx.putImageData(pixels,0,0);
              gapOverlay={image,left,top};
            }
            if(move) {
              const before=snapshot();
              gapUndo={layer:selected,matrix:selected.matrix,before:{x:selected.x,y:selected.y}};
              selected.x+=move.dx;selected.y+=move.dy;
              saveEdit(before);
              gapKey=gapPosition();
              text+="\nБыло "+data.before+" → "+move.remaining+" в прежней области";
              update();
            } else if(auto && count)text+="\n"+(data.warning||"Лучше не найдено");
            finish(text);
          };
          worker.postMessage({frames,auto});
        } catch(error){finish(error.message);}
      },auto?0:45);
    }
    const results=document.createElement("section"), targets=document.createElement("select");
    const progress=document.createElement("div"), choices=document.createElement("div");
    results.className="wave-match";
    results.hidden=true;
    progress.setAttribute("role","status");
    targets.setAttribute("aria-label","С чем сравнить выбранную копию");
    results.append(progress,targets,choices);
    panel.append(results);
    targets.onchange=showChoices;
    function closeMatches() {
      if(!match)return;
      match.worker?.terminate();
      match=null;
      results.hidden=true;
      targets.replaceChildren();
      choices.replaceChildren();
      buttons.match.setAttribute("aria-pressed","false");
      buttons.back.disabled=true;
    }
    function syncMatches(c) {
      buttons.match.disabled=!c||c.hidden;
      if(match && (c!==match.layer || c.hidden || c.matrix!==match.matrix))closeMatches();
      buttons.match.setAttribute("aria-pressed",String(!!match));
      const undo=match||gapUndo;
      buttons.back.disabled=!undo || (undo.before.x===c.x && undo.before.y===c.y);
      for(const b of choices.children) {
        if(b.tagName==="BUTTON")b.setAttribute("aria-pressed",String(+b.dataset.x===c.x && +b.dataset.y===c.y));
      }
    }
    function fitPanel() {
      if(panel.style.top)panel.style.top=Math.max(0,Math.min(parseFloat(panel.style.top),innerHeight-panel.offsetHeight))+"px";
    }
    function showChoices() {
      choices.replaceChildren();
      const target=match?.targets[targets.selectedIndex];
      if(!target)return;
      if(!target.rows.length)choices.textContent=target.error||"Нет перевеса совпадений";
      for(const row of target.rows) {
        const {x,y,zeros,ones,different}=row, same=zeros+ones,total=same+different;
        const percent=same===total?"100":(Math.floor(1000*same/total)/10).toString().replace(".",",");
        const b=document.createElement("button");
        b.type="button";
        b.className="gz-hx";
        b.dataset.x=x;b.dataset.y=y;
        const label=document.createElement("span");
        label.dataset.userLabel="";
        label.textContent="X "+x+"  Y "+y+"  "+percent+"%";
        const detail=document.createElement("small");
        detail.textContent=same+" / "+total;
        b.append(label,detail);
        b.title="Нули "+zeros+" · единицы "+ones+" · различия "+different+" · сдвинуть выбранную копию";
        b.onclick=()=>{
          const before=snapshot();
          Object.assign(match.layer,{x,y});
          saveEdit(before);
          update();
        };
        choices.append(b);
      }
      syncMatches(layers[index]);
      fitPanel();
    }
    function startMatches() {
      const layer=layers[index];
      if(!layer||layer.hidden)return;
      const pack=c=>({width:c.image.width,height:c.image.height,matrix:c.matrix,cells:c.cells});
      try {
        const current=capture(0);
        const original={...current,x:0,y:0,matrix:[1,0,0,1]};
        const queue=[{frame:original,name:"Оригинал · "+current.pass}];
        layers.forEach((frame,i)=>{
          if(frame!==layer && !frame.hidden)queue.push({frame,name:"№"+(i+1)+" · "+frame.pass});
        });
        const worker=window.createWaveMatchWorker();
        const job=match={worker,layer,matrix:layer.matrix,before:{x:layer.x,y:layer.y},targets:[],revision};
        results.hidden=false;
        targets.hidden=true;
        function next() {
          const i=job.targets.length;
          if(i===queue.length) {
            worker.terminate();
            job.worker=null;
            progress.textContent="Совпало / сравнили";
            return;
          }
          progress.textContent="Поиск "+(i+1)+" / "+queue.length;
          fitPanel();
          const frame=queue[i].frame;
          worker.postMessage({selected:i===0?pack(layer):null,target:pack(frame)});
          if(i===0) {
            current.image.width=current.image.height=0;
            original.cells=current.cells=null;
          }
        }
        worker.onmessage=({data})=>{
          if(match!==job)return;
          const {frame,name}=queue[job.targets.length];
          const rows=(data.results||[]).map(row=>({...row,
            x:frame.left+frame.x+row.dx-layer.left,y:frame.top+frame.y+row.dy-layer.top}));
          job.targets.push({rows,error:data.error});
          targets.add(new Option(name));
          targets.hidden=false;
          if(job.targets.length===1)showChoices();
          next();
        };
        worker.onerror=()=>{
          if(match!==job)return;
          worker.terminate();job.worker=null;
          progress.textContent="Поиск прерван";
        };
        next();
      } catch(error) {
        closeMatches();window.alert(error.message);
      }
    }

    // Each matrix is a signed permutation. Its corners always land on cell boundaries.
    function box(c) {
      const [a,b,m,n]=c.matrix;
      const w=c.image.width,h=c.image.height;
      return {left:c.left+c.x,top:c.top+c.y,width:a?w:h,height:a?h:w,
        ox:Math.max(0,-a*w-m*h),oy:Math.max(0,-b*w-n*h)};
    }
    // Cells use 0 for an empty position, 1 for bit zero and 2 for bit one.
    // Invert each signed permutation at the sample point of the live raster.
    function compose(pixels,cells,{x,y,width,height,scale},palette,sample) {
      const sx=sample?.x ?? .5, sy=sample?.y ?? .5;
      for(const c of layers) {
        if(c.hidden || !c.logic)continue;
        const r=box(c), [a,b,m,n]=c.matrix, stride=c.image.width;
        const ox=x+r.left*scale, oy=y+r.top*scale;
        const left=Math.max(0,Math.ceil(ox-sx)), right=Math.min(width,Math.ceil(ox+r.width*scale-sx));
        const top=Math.max(0,Math.ceil(oy-sy)), bottom=Math.min(height,Math.ceil(oy+r.height*scale-sy));
        if(left>=right || top>=bottom)continue;
        const stepX=a+m*stride, stepY=b+n*stride;
        const start=(stepX<0 ? (1-r.width)*stepX : 0)+(stepY<0 ? (1-r.height)*stepY : 0);
        const columns=new Int32Array(right-left);
        for(let px=left;px<right;px++)columns[px-left]=Math.floor((px+sx-ox)/scale)*stepX;
        for(let py=top;py<bottom;py++) {
          const row=start+Math.floor((py+sy-oy)/scale)*stepY;
          let at=py*width+left;
          for(let i=0;i<columns.length;i++,at++) {
            const src=c.cells[row+columns[i]];
            if(!src)continue;
            const before=cells[at]-1, bit=src-1;
            const result=before<0 ? bit : c.logic==="xor" ? before^bit : before&bit;
            cells[at]=result+1;
            pixels[at]=palette[result];
          }
        }
      }
    }
    function drawImages(ctx,view) {
      ctx.imageSmoothingEnabled=false;
      for(const c of layers){
        if(c.hidden || c.logic)continue;
        const r=box(c), s=view.scale;
        const x=Math.round(view.x+r.left*s), y=Math.round(view.y+r.top*s);
        const [a,b,m,n]=c.matrix;
        ctx.setTransform(a*s,b*s,m*s,n*s,x+r.ox*s,y+r.oy*s);
        ctx.globalAlpha=c.alpha;
        ctx.drawImage(c.image,0,0);
      }
    }
    // Blend translucent snapshots onto the native bit result before averaging.
    // Read back only the bounded scratch tile, never the complete layout.
    let scratch;
    function blendTile(tile,view) {
      if (!layers.some(c=>{
        if (c.hidden || c.logic) return false;
        const r=box(c), x=view.x+r.left, y=view.y+r.top;
        return x<tile.width && y<tile.height && x+r.width>0 && y+r.height>0;
      })) return;
      if (!scratch) scratch=document.createElement("canvas").getContext("2d",{willReadFrequently:true});
      const {width,height,pixels}=tile;
      if (scratch.canvas.width!==width || scratch.canvas.height!==height) {
        scratch.canvas.width=width;
        scratch.canvas.height=height;
      }
      scratch.putImageData(new ImageData(new Uint8ClampedArray(pixels.buffer),width,height),0,0);
      scratch.save();
      drawImages(scratch,view);
      scratch.restore();
      pixels.set(new Uint32Array(scratch.getImageData(0,0,width,height).data.buffer));
    }
    function paint(ctx,view,sourceRevision,layoutKey,imagesIncluded=false) {
      if(gapsOn && gapRevision===undefined)gapRevision=layoutKey;
      if(gapsOn && gapRevision!==layoutKey) {
        gapRevision=layoutKey;
        gapSource=gapUndo=null;
        scheduleGaps(false);
        syncMatches(layers[index]);
      }
      revision=sourceRevision;
      if(match && (!view || match.revision!==revision))closeMatches();
      camera=view;
      const hidden=!view || !layers.length;
      if(panel.hidden!==hidden){
        panel.hidden=hidden;
        canvas.toggleAttribute("data-copy-edit",!hidden);
      }
      if(hidden){ drag=null; return; }
      ctx.save();
      if (!imagesIncluded) drawImages(ctx,view);
      if(gapsOn && gapOverlay) {
        const {image,left,top}=gapOverlay;
        ctx.resetTransform();ctx.globalAlpha=1;
        ctx.drawImage(image,Math.round(view.x+left*view.scale),Math.round(view.y+top*view.scale),
          image.width*view.scale,image.height*view.scale);
      }
      const c=layers[index];
      if(!c.hidden){
        const r=box(c), s=view.scale;
        ctx.resetTransform();
        ctx.globalAlpha=1;
        ctx.lineWidth=devicePixelRatio||1;
        ctx.strokeStyle="#ffbb68";
        ctx.setLineDash([5*ctx.lineWidth,4*ctx.lineWidth]);
        ctx.strokeRect(Math.round(view.x+r.left*s),Math.round(view.y+r.top*s),r.width*s,r.height*s);
      }
      ctx.restore();
    }
    function point(event) {
      const r=canvas.getBoundingClientRect();
      return [(event.clientX-r.left)*camera.width/r.width,(event.clientY-r.top)*camera.height/r.height];
    }
    canvas.addEventListener("pointerdown",event=>{
      blockClick=false;
      if(!camera||index<0||drag||event.button!==0||!event.isPrimary||event.altKey)return;
      const [px,py]=point(event),x=(px-camera.x)/camera.scale,y=(py-camera.y)/camera.scale;
      // Prefer the selected frame even in its empty regions. The arrows switch coincident layers.
      for(let k=0;k<layers.length;k++){
        const i=(index-k+layers.length)%layers.length,c=layers[i],r=box(c);
        if(c.hidden||x<r.left||y<r.top||x>=r.left+r.width||y>=r.top+r.height)continue;
        index=i;
        drag={id:event.pointerId,c,px,py,x:c.x,y:c.y,scale:camera.scale,before:snapshot()};
        blockClick=true;
        event.preventDefault();event.stopImmediatePropagation();
        canvas.setPointerCapture(event.pointerId);
        canvas.focus({preventScroll:true});
        update();return;
      }
    },true);
    canvas.addEventListener("pointermove",event=>{
      if(!camera||event.pointerId!==drag?.id)return;
      event.stopImmediatePropagation();
      const [px,py]=point(event);
      drag.c.x=drag.x+Math.round((px-drag.px)/drag.scale);
      drag.c.y=drag.y+Math.round((py-drag.py)/drag.scale);
      update();
    },true);
    for(const type of ["pointerup","pointercancel","lostpointercapture"])canvas.addEventListener(type,event=>{
      if(event.pointerId!==drag?.id)return;
      saveEdit(drag.before);
      drag=null;
      event.stopImmediatePropagation();
    },true);
    canvas.addEventListener("click",event=>{
      if(!blockClick)return;
      blockClick=false;
      event.preventDefault();event.stopImmediatePropagation();
    },true);
    panel.addEventListener("keydown",keys);
    canvas.addEventListener("keydown",keys,true);
    function keys(event) {
      if(panel.hidden||event.altKey||event.ctrlKey||event.metaKey)return;
      const d={ArrowLeft:[-1,0],ArrowRight:[1,0],ArrowUp:[0,-1],ArrowDown:[0,1]}[event.key];
      if(!d)return;
      event.preventDefault();event.stopImmediatePropagation();
      const before=snapshot();
      move(...d);saveEdit(before);update();
    }
    let grip;
    readout.onpointerdown=e=>{
      if(e.button!==0)return;
      const r=panel.getBoundingClientRect();
      grip={x:e.clientX-r.left,y:e.clientY-r.top};
      readout.setPointerCapture(e.pointerId);
    };
    readout.onpointermove=e=>{
      if(!grip||!readout.hasPointerCapture(e.pointerId))return;
      panel.style.left=Math.max(0,Math.min(innerWidth-panel.offsetWidth,e.clientX-grip.x))+"px";
      panel.style.top=Math.max(0,Math.min(innerHeight-panel.offsetHeight,e.clientY-grip.y))+"px";
      panel.style.bottom="auto";
    };
    window.addEventListener("resize",()=>{
      if(panel.style.top){panel.style.top="";panel.style.left="";panel.style.bottom="";}
    });
    return {paint,compose,blendTile,addFour:()=>add(true),
      get visibleBoxes() {
        return layers.filter(c=>!c.hidden).map(c=>{
          const {left,top,width,height}=box(c);
          return [left,top,left+width,top+height];
        });
      },
      get gapsOn(){return gapsOn;},
      get hasLogic(){return layers.some(c=>!c.hidden && c.logic);},
      clear(){
      closeMatches();stopGaps();
      while(layers.length)remove();
      camera=null;blockClick=false;
      panel.hidden=true;create.setAttribute("aria-pressed","false");canvas.removeAttribute("data-copy-edit");
    }};
  }
};
