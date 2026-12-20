// Сравнение в прямоугольнике основы. Данные, положения и повороты не меняются.
window.RhombPhaseOverlay=function(anchor,redraw){
  const key="romb2.phase-overlay.v1";
  let saved={};
  try{saved=JSON.parse(localStorage.getItem(key))||{}}catch{}
  const valid=i=>Number.isInteger(i)&&i>=0&&i<85;
  let enabled=saved.enabled===true,base=valid(saved.base)?saved.base:null;
  const layers=new Set(Array.isArray(saved.layers)?saved.layers.filter(i=>valid(i)&&i!==base):[]);
  let mode=["xor","and","alpha"].includes(saved.mode)?saved.mode:"xor";
  const box=document.createElement("div");
  box.hidden=true;
  box.id="romb-phase-overlay";
  box.style.cssText="width:var(--gz-w,120px);display:grid;gap:2px";
  box.innerHTML=`
    <button type="button" class="gz-hx" data-toggle title="Выберите на поле основу, затем фазы для наложения. Повторный выбор фазы снимает её."><span class="gz-nm">Наложение</span></button>
    <div data-controls style="display:grid;gap:2px">
      <div class="gz-hx gz-pair gz-split romb-pattern-pair">
        <button type="button" class="gz-half gz-h0" data-op="xor" title="Исключающее ИЛИ для заполненных клеток"><span>XOR</span></button>
        <button type="button" class="gz-half gz-h1" data-op="and" title="Логическое И для заполненных клеток"><span>AND</span></button>
      </div>
      <button type="button" class="gz-hx" data-op="alpha" title="Наложить цвета фаз по порядку выбора"><span class="gz-nm">Прозрачно</span></button>
      <label style="display:flex;align-items:center;font:11px monospace" title="Непрозрачность каждой добавленной фазы">
        <input type="range" min="0" max="100" value="50" style="width:78px;min-width:0;accent-color:#65d8e1" aria-label="Непрозрачность каждой фазы"><output></output>
      </label>
      <button type="button" class="gz-hx" data-reset title="Убрать все слои и выбрать основу заново"><span class="gz-nm">Сброс</span></button>
      <div class="romb-fit-status" role="status"></div>
    </div>`;
  anchor.after(box);
  let view,visible=false;
  function visibility(){
    const hide=anchor.hidden||!visible;
    if(box.hidden!==hide){
      box.hidden=hide;
      if(!hide&&enabled)redraw();
    }
  }
  new MutationObserver(visibility).observe(anchor,{attributes:true,attributeFilter:["hidden"]});
  const find=q=>box.querySelector(q),toggle=find('[data-toggle]'),controls=find('[data-controls]');
  const slider=find('input'),note=find('[role=status]'),buttons=box.querySelectorAll('[data-op]');
  if(Number.isFinite(saved.alpha))slider.value=saved.alpha;
  for(const b of box.querySelectorAll('button'))b.setAttribute('aria-label',b.title);
  function press(b,on){
    b.classList.toggle('gz-on',on);
    b.setAttribute('aria-pressed',String(on));
  }
  function name(id){
    if(!id)return "Ориг.";
    const f=id<5?2:id<21?4:8,n=id-(f*f-1)/3;
    const path=[];
    for(let k=1;k<f;k*=2)path.push(1+Number(!!((n%f)&k))+2*Number(!!(Math.floor(n/f)&k)));
    return path.join("·");
  }
  function sync(){
    press(toggle,enabled);
    controls.hidden=!enabled;
    for(const b of buttons)press(b,b.dataset.op===mode);
    slider.parentNode.style.display=mode==="alpha"?"flex":"none";
    find('output').textContent=slider.value+"%";
    note.textContent=base===null?"Выберите основу":name(base)+(layers.size?" + "+Array.from(layers,name).join(", "):" · выберите слои");
  }
  function change(){
    sync();
    try{localStorage.setItem(key,JSON.stringify({enabled,base,layers:[...layers],mode,alpha:+slider.value}))}catch{}
    redraw();
  }
  function reset(){base=null;layers.clear();change()}
  toggle.onclick=()=>{enabled=!enabled;change()};
  find('[data-reset]').onclick=reset;
  for(const b of buttons)b.onclick=()=>{mode=b.dataset.op;change()};
  slider.oninput=change;
  sync();
  function available(s){
    return s?.treeMask && !s.waveTree && s.viewOnly && !s.windowed;
  }
  function update(s){
    visible=!!available(s);
    visibility();
    view=null;
    if(!visible)return;
    if(base!==null&&!s.indices.includes(base))reset();
    else {
      let removed=false;
      for(const id of layers)if(!s.indices.includes(id)){layers.delete(id);removed=true}
      if(removed)change();
    }
  }
  function pick(event){
    if(!view||!enabled||box.hidden)return;
    const {canvas,rects}=view,boxRect=canvas.getBoundingClientRect();
    const x=(event.clientX-boxRect.left)*canvas.width/boxRect.width;
    const y=(event.clientY-boxRect.top)*canvas.height/boxRect.height;
    for(let i=rects.length-1;i>=0;i--){
      const r=rects[i];
      if(x<r.x||y<r.y||x>=r.x+r.w||y>=r.y+r.h)continue;
      if(!(r.tile.freeCells[address(r,x-r.x,y-r.y,r.w,r.h)]&3))continue;
      if(base===null)base=r.id;
      else if(base===r.id){reset();return true}
      else if(!layers.delete(r.id))layers.add(r.id);
      change();return true;
    }
  }
  // Границы [0,W) и [0,H), центр (W/2,H/2) в координатах границ.
  // Для каждой сетки находим клетку под центром пикселя показа.
  // У 63 и 64 столбцов разные шаги. Промежуточную сетку не округляем.
  function address(r,x,y,w,h){
    const u=Math.floor(x*r.cols/w),v=Math.floor(y*r.rows/h);
    const a=r.flip&1?r.cols-1-u:u,b=r.flip&2?r.rows-1-v:v;
    return r.flip&4?a*r.tile.pitch+b:b*r.tile.pitch+a;
  }
  function mix(a,b,t){
    const below=(a>>>24)/255*(1-t),opacity=t+below;
    let c=Math.round(255*opacity)<<24;
    for(let n=0;n<=16;n+=8)c|=Math.round((((a>>>n)&255)*below+((b>>>n)&255)*t)/opacity)<<n;
    return c;
  }
  function paint(s,positions,orientation,size,scale,ox,oy,canvas,raster,block=false){
    if(box.hidden||!enabled||!available(s))return;
    const rects=s.indices.map(id=>{
      const [cols,rows]=size(id),[x,y]=positions[id];
      return {id,cols,rows,x:x*scale-ox,y:y*scale-oy,w:cols*scale,h:rows*scale,flip:orientation[id],tile:s.tiles[id]};
    });
    if(!block)view={canvas,rects};
    if(!raster||base===null||!layers.size)return;
    const byId=new Map(rects.map(r=>[r.id,r])),target=byId.get(base);
    const stack=[target,...Array.from(layers,id=>byId.get(id))];
    const {x,y,w,h}=target,{width,height}=block?raster:canvas,alpha=+slider.value/100;
    const right=Math.min(width,Math.ceil(x+w-.5)),bottom=Math.min(height,Math.ceil(y+h-.5));
    const left=Math.max(0,Math.ceil(x-.5)),top=Math.max(0,Math.ceil(y-.5));
    for(let py=top;py<bottom;py++)for(let px=left;px<right;px++){
      let value=-1,ink=0;
      for(const r of stack){
        const k=address(r,px+.5-x,py+.5-y,w,h);
        const bit=(r.tile.freeCells[k]&3)-1;
        if(bit<0)continue;
        if(mode==="alpha"){
          const color=r.tile.words[k]||s.palette[bit];
          if(r!==target&&!alpha)continue;
          ink=r===target?color:ink?mix(ink,color,alpha):(color&0xffffff)|(Math.round(255*alpha)<<24);
          value=bit;
        }else value=value<0?bit:mode==="and"?value&bit:value^bit;
      }
      if(value<0)continue;
      const at=py*width+px;
      raster.words[at]=mode==="alpha"?ink:s.palette[value];
    }
  }
  function outlines(ctx){
    if(!enabled||!view||box.hidden)return;
    ctx.save();
    for(const r of view.rects){
      if(r.id!==base&&!layers.has(r.id))continue;
      ctx.strokeStyle=r.id===base?"#ffd265":"#58e6f2";
      ctx.lineWidth=r.id===base?2:1;
      ctx.strokeRect(r.x,r.y,r.w,r.h);
    }
    ctx.restore();
  }
  return {update,pick,paint,outlines};
};
