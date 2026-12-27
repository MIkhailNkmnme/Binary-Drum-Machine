// Кватроскоп I · заготовка обычного Маятника. Кадр 0 у Маятника пуст.
// Размеры и биты берутся из общего расчёта рамок. Одна шахматка,
// шаг в половину стороны: на каждом уровне её рамки не перекрываются.
window.MayatnikKvatroskop = (() => {
  'use strict';
  const query = new URLSearchParams(location.search);
  const preset=query.get('preset');
  if (!['kv256','kv384'].includes(preset) || !query.has('chisto') || location.hash) return null;
  const solid=preset==='kv384', n=solid?384:256;
  const phase=solid&&query.get('board')==='2'?2:1;
  const rhomb=query.get('rhomb')!=='0';
  const levels = [1,2,4,8,16,32,64,128,256];
  const grid = RhombKvadroskop.makeGrid(n,levels,levels.map(()=>phase),null,{rule:solid?'any':'parity'});
  const hues = [0,26,50,91,146,178,201,229,273];
  const corners = [[0,1],[1,0],[1,1],[0,0]];
  const canvas = document.getElementById('mayKvField');
  canvas.setAttribute('aria-label','Кватроскоп I · '+(rhomb?'Ромб':'Пирамида')+' · '+n+' · Шахматка '+phase);
  const ctx = canvas.getContext('2d');
  const button = document.getElementById('mayKvView');
  const names = ['Маятник и сетка','Только сетка','Только Маятник'];
  const captions = ['◇ + ▦','▦','◇'];
  let mode = solid?1:0, refresh;
  function sync() {
    button.hidden = false;
    button.firstElementChild.textContent = captions[mode];
    button.title = names[mode] + ' · Показать ' + names[(mode+1)%3].toLowerCase();
    button.setAttribute('aria-label',button.title);
  }
  button.onclick = () => { mode = (mode+1)%3; sync(); refresh?.(); };
  sync();

  function draw(wrap,field,unit,anchor,frame,redraw) {
    refresh = redraw;
    canvas.hidden = mode===2 || !field;
    if (canvas.hidden) return;
    const host = wrap.getBoundingClientRect(), rect = field.getBoundingClientRect();
    const w = wrap.clientWidth, h = wrap.clientHeight, dpr = window.devicePixelRatio || 1;
    Object.assign(canvas.style,{left:host.left+'px',top:host.top+'px',width:w+'px',height:h+'px'});
    canvas.width = Math.round(w*dpr);
    canvas.height = Math.round(h*dpr);
    ctx.setTransform(dpr,0,0,dpr,0,0);
    ctx.fillStyle = mode===1 ? '#101820' : 'rgba(16,24,32,.68)';
    ctx.fillRect(0,0,w,h);
    if (frame<1) return;
    // Столбец n−1 первой строки — клетка исходной вершины Маятника.
    // У рамки 2×2 есть пустая строка над ней. Остальные начинаются с 1.
    const left = rect.left-host.left+(anchor-(n-1))*unit, top = rect.top-host.top;
    ctx.translate(left,top);
    ctx.textAlign='center'; ctx.textBaseline='middle';
    const step=frame-1, current=step%4;
    const height=(2*n-1)*unit;
    function paintHalf(lower){
      ctx.save();
      if(lower){
        ctx.beginPath();ctx.rect(-left,n*unit,w,n*unit);ctx.clip();
        ctx.translate(0,height);ctx.scale(1,-1);
      }
      for (let i=grid.layers.length-1;i>=0;i--) {
        const {rows,size,pitch}=grid.layers[i];
        const t=size*unit, half=t/2, font=Math.min(120,.46*half);
        const color='hsl('+hues[i]+' 84% '+(phase===1?73:54)+'%)';
        ctx.strokeStyle=color; ctx.fillStyle=color;
        ctx.font='650 '+Math.max(7,font)+'px monospace';
        ctx.lineWidth=Math.min(2,t*.07);
        const stamp=(x,y,q,bit)=>{
          const cx=x+(corners[q][0]+.5)*half, cy=y+(corners[q][1]+.5)*half;
          if(solid)ctx.fillRect(x+corners[q][0]*half,y+corners[q][1]*half,half,half);
          else if (font>=7) {
            if(lower){ctx.save();ctx.scale(1,-1);ctx.fillText(bit,cx,-cy);ctx.restore();}
            else ctx.fillText(bit,cx,cy);
          }
          else {
            const dot=Math.max(1,Math.floor(font*.7));
            ctx.fillRect(Math.floor(cx-dot/2),Math.floor(cy-dot/2),dot,dot);
          }
        };
        for (const row of rows) {
          const y=row.top*unit;
          const sy=top+(lower?height-y-t:y);
          if (sy+t<0 || sy>h || lower&&row.top>=n-1) continue;
          for (let j=0;j<row.bits.length;j++) {
            const x=(row.start+j*pitch)*unit;
            if (left+x+t<0 || left+x>w) continue;
            if (t>=(solid?10:4)) {
              ctx.globalAlpha=size===n ? .92 : .38;
              ctx.strokeRect(x,y,t,t);
            }
            if(solid){
              if(row.bits[j]){ctx.globalAlpha=1;stamp(x,y,current,1);}
              continue;
            }
            // Как в frameWriter: исходный ноль остаётся снизу слева,
            // на старших уровнях с первого хода виден и правый нижний ноль.
            ctx.globalAlpha=font<7 ? .28 : .76;
            if (!row.bits[j]) {
              if (step) stamp(x,y,0,0);
              continue;
            }
            if (step) for (let q=0;q<4;q++) {
              if (q!==current && (q<step || size>1 && q===2)) stamp(x,y,q,0);
            }
            ctx.globalAlpha=1;
            stamp(x,y,current,1);
          }
        }
      }
      ctx.restore();
    }
    paintHalf(false);
    if(rhomb)paintHalf(true);
  }
  return {draw,n,rhomb};
})();
