// Thumbnails belong to the current run only. The native frame engine owns
// all intermediate calculations, level counters and checkpoints.
window.RhombPassStrip = function mountPassStrip({group,stepSize,canvas,toggle,go}) {
  const button=document.createElement("button");
  button.id="romb-by-pass";
  button.type="button";
  button.className="gz-hx";
  button.innerHTML='<span class="gz-nm">По прогонам</span>';
  button.title="По прогонам. Один прогон равен ширине поля в ходах";
  button.setAttribute("aria-pressed","false");
  button.addEventListener("click",toggle);
  group.querySelector(".romb-group-title").after(button);
  // Keep the new diamond out of the selectors for the two triangular ± wings.
  const slot=document.createElement("span"), diamond=document.createElement("button");
  slot.className="romb-pass-slot";
  diamond.id="romb-pass-diamond";
  diamond.type="button";
  diamond.textContent="П";
  diamond.title=button.title;
  diamond.setAttribute("aria-label","По прогонам");
  diamond.setAttribute("aria-pressed","false");
  diamond.addEventListener("click",toggle);
  slot.append(diamond);
  stepSize.closest(".romb-step-count").append(slot);
  const bar=document.createElement("section");
  bar.id="romb-pass-strip";
  bar.setAttribute("aria-label","Концы полных прогонов");
  bar.hidden=true;
  const label=document.createElement("output"),list=document.createElement("div");
  const close=document.createElement("button");
  close.className="gz-hx";
  close.type="button";
  close.title="Вернуться к обычным шагам";
  close.setAttribute("aria-label",close.title);
  close.textContent="×";
  close.addEventListener("click",toggle);
  bar.append(label,list,close);
  document.body.append(bar);
  const shots=new Map();
  let unit=0, lastKey="", pressed=false;
  function clear() {
    shots.clear();
    list.replaceChildren();
    lastKey="";
  }
  function sync(enabled,width) {
    if (pressed===enabled && unit===width) return;
    pressed=enabled;
    button.setAttribute("aria-pressed",String(enabled));
    button.title="По прогонам. Один прогон равен ширине поля в ходах"+(width ? " · "+width : "");
    diamond.setAttribute("aria-pressed",String(enabled));
    diamond.title=enabled ? "Вернуться к обычным шагам" : button.title;
    bar.hidden=!width;
    if (width!==unit) {clear();unit=width;}
  }
  function show(frame,limit) {
    if (!unit || !frame || frame%unit) return;
    const index=frame/unit, count=Math.floor(limit/unit);
    const image=shots.get(index) || document.createElement("canvas");
    if (!shots.has(index)) {
      image.width=176; image.height=88;
      image.setAttribute("aria-hidden","true");
    }
    if (canvas.width && canvas.height) {
      const ctx=image.getContext("2d");
      const k=Math.min(image.width/canvas.width,image.height/canvas.height);
      const w=canvas.width*k,h=canvas.height*k;
      ctx.clearRect(0,0,image.width,image.height);
      ctx.drawImage(canvas,(image.width-w)/2,(image.height-h)/2,w,h);
    }
    shots.delete(index);
    shots.set(index,image);
    if (shots.size>24) shots.delete(shots.keys().next().value);
    const visible=Math.max(1,Math.min(count,11,Math.floor(list.clientWidth/88)));
    const start=Math.max(1,Math.min(count-visible+1,index-Math.floor(visible/2)));
    const key=[index,visible,start].join('/');
    if (key===lastKey) return;
    lastKey=key;
    label.textContent="Прогон "+index+"\n"+unit+" ход.";
    const items=[];
    for (let i=start;i<start+visible;i++) {
      const item=document.createElement("button");
      item.type="button";
      item.title="Прогон "+i+" · кадр "+i*unit;
      item.setAttribute("aria-label",item.title);
      item.setAttribute("aria-pressed",String(i===index));
      item.addEventListener("click",()=>go(i*unit));
      const number=document.createElement("span");
      number.className="gz-hx";
      number.textContent=String(i*unit);
      item.append(shots.get(i) || "№ "+i,number);
      items.push(item);
    }
    list.replaceChildren(...items);
  }
  return {sync,show,clear};
};
