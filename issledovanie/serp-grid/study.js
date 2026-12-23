(() => {
  "use strict";
  const {serpXY,serpStep,screenSampler}=window.RhombFourTriangles;
  const id=name=>document.getElementById(name);
  const slider=id("shift"), auto=id("auto");
  const limit=Number(slider.max), side=2*limit+1;
  const {bit}=screenSampler({width:side,height:side,tip:4,turns:0,extend:true});
  const inks=[[6,12,18],[66,83,94],[96,244,212]];
  const name=value=>value ? (value<0 ? "К " : "От ")+Math.abs(value) : "Центр";
  let offset=Number(slider.value), stepping=false;
  const shift=new URLSearchParams(location.search).get("shift");
  if(shift && Number.isInteger(+shift) && Math.abs(+shift)<=limit) offset=+shift;
  function draw(key,s) {
    const ctx=id(key).getContext("2d");
    const frame=ctx.createImageData(side,side);
    const crop=new Int8Array(59*78), axis=[];
    for (let y=-limit,i=0,j=0;y<=limit;y++) {
      for (let x=-limit;x<=limit;x++) {
        const value=serpXY(bit,limit,limit,x,y,s);
        const ink=inks[value+1];
        frame.data[i++]=ink[0];
        frame.data[i++]=ink[1];
        frame.data[i++]=ink[2];
        frame.data[i++]=255;
        if (x>=101 && x<=159 && y>=-36 && y<=41) {
          crop[j++]=value;
          if (!y && value===1) axis.push(x);
        }
      }
    }
    ctx.putImageData(frame,0,0);
    id(key+"Detail").getContext("2d").putImageData(frame,-limit-101,36-limit);
    id(key+"Axis").textContent=axis.length ? "X = "+axis.join(", ") : "На этом отрезке оси нет единиц";
    const first=2*(s & -s);
    id(key+"Info").textContent=s<0 ? "Следующая вершина при X = "+first+
      (first<-s ? " · внутри треугольника" : " · за пределами треугольника") :
      s>0 ? "Ширина достроенной полосы · "+(2*s-1) : "Исходная сетка";
    return crop;
  }
  function render() {
    const level=serpStep(offset,0,limit);
    const end=stepping ? 32-Math.clz32(limit) : limit;
    slider.min=String(-end);
    slider.max=String(end);
    slider.value=String(stepping ? Math.sign(offset)*(32-Math.clz32(Math.abs(offset))) : offset);
    slider.setAttribute("aria-valuetext",name(offset));
    id("value").textContent=name(offset);
    id("manual").textContent=name(offset);
    id("level").textContent=name(level);
    id("inward").disabled=offset===-limit;
    id("outward").disabled=offset===limit;
    auto.setAttribute("aria-pressed",String(stepping));
    id("hint").textContent=stepping ?
      "Кнопки и ползунок проходят только уровни 0, ±1, ±2, ±4, ±8, …" :
      "Шаг в одну клетку. Справа показан наибольший уровень, который не превышает величину сдвига.";
    const a=draw("raw",offset), b=draw("aligned",level);
    let diff=0;
    for (let i=0;i<a.length;i++) if (a[i]!==b[i]) diff++;
    id("difference").textContent="Различий во фрагменте · "+diff+" из 4 602";
  }
  function move(count) {
    offset=stepping ? serpStep(offset,count,limit) : offset+count;
    render();
  }
  id("inward").onclick=()=>move(-1);
  id("outward").onclick=()=>move(1);
  id("zero").onclick=()=>{offset=0;render();};
  id("example").onclick=()=>{stepping=false;offset=-70;render();};
  auto.onclick=()=>{
    stepping=!stepping;
    if (stepping) offset=serpStep(offset,0,limit);
    render();
  };
  slider.oninput=()=>{
    const next=Number(slider.value);
    offset=stepping ? serpStep(0,next,limit) : next;
    render();
  };
  render();
})();
