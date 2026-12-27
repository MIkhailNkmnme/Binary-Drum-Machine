// Кватроскоп I · заготовка обычного Маятника. Кадр 0 у Маятника пуст.
// Размеры и биты берутся из общего расчёта рамок. Первая шахматка,
// шаг в половину стороны: на каждом уровне её рамки не перекрываются.
window.MayatnikKvatroskop = (() => {
  'use strict';
  const query = new URLSearchParams(location.search);
  if (query.get('preset') !== 'kv256' || !query.has('chisto') || location.hash) return null;
  const n = 256;
  const levels = [1,2,4,8,16,32,64,128,256];
  const grid = RhombKvadroskop.makeGrid(n, levels, levels.map(() => 1));
  const hues = [0,26,50,91,146,178,201,229,273];
  const corners = [[0,1],[1,0],[1,1],[0,0]];
  const canvas = document.getElementById('mayKvField');
  const ctx = canvas.getContext('2d');
  const button = document.getElementById('mayKvView');
  const names = ['Маятник и сетка','Только сетка','Только Маятник'];
  const captions = ['◇ + ▦','▦','◇'];
  let mode = 0, refresh;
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
    for (let i=grid.layers.length-1;i>=0;i--) {
      const {rows,size,pitch}=grid.layers[i];
      const t=size*unit, half=t/2, font=Math.min(120,.46*half);
      const color='hsl('+hues[i]+' 84% 73%)';
      ctx.strokeStyle=color; ctx.fillStyle=color;
      ctx.font='650 '+Math.max(7,font)+'px monospace';
      ctx.lineWidth=Math.min(2,t*.07);
      const stamp=(x,y,q,bit)=>{
        const cx=x+(corners[q][0]+.5)*half, cy=y+(corners[q][1]+.5)*half;
        if (font>=7) ctx.fillText(bit,cx,cy);
        else {
          const dot=Math.max(1,Math.floor(font*.7));
          ctx.fillRect(Math.floor(cx-dot/2),Math.floor(cy-dot/2),dot,dot);
        }
      };
      for (const row of rows) {
        const y=row.top*unit;
        if (top+y+t<0 || top+y>h) continue;
        for (let j=0;j<row.bits.length;j++) {
          const x=(row.start+j*pitch)*unit;
          if (left+x+t<0 || left+x>w) continue;
          if (t>=4) {
            ctx.globalAlpha=size===n ? .92 : .38;
            ctx.strokeRect(x,y,t,t);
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
  }
  return {draw};
})();
