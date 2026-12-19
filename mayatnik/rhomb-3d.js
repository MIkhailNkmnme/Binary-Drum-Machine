/* Текущее поле Ромба‑2. Обмен с окном рельефа только внутри страницы. */
(() => {
  "use strict";
  // Повторяем проходы Аниматрицы над частной копией выбранного источника.
  function waveSource({at, wave, inkLab, replay}) {
    const settings=wave.captureReadyState(), index=settings.controlSource ?? 0;
    const original=wave.displayBlocks[index].source, run=replay();
    const base=settings.sources[index].frame, byPass=settings.controlSource===null;
    let item,pass=-1,cursor=-1;
    function advance() {
      const rewind=pass<0, up=!rewind && settings.direction==="up", loop=settings.wrapRows && pass>0;
      const {W,val,relief}=item.source, prior=val.slice();
      const paint=inkLab?.active && !inkLab.levels &&
        inkLab.waveStep(item,item.source,rewind,pass+1,up,loop,index);
      for (let c=0;c<val.length;c++) {
        const i=up ? val.length-1-c : c;
        if (rewind) {
          if (settings.mode==="pure" && val[i]===0) val[i]=1;
          if (paint) paint(i,-1,-1,val[i]);
          continue;
        }
        const j=i+(up?W:-W);
        const input=j>=0 && j<val.length ? val[j] : loop ? prior[(j+val.length)%val.length] : -1;
        const bit=window.MayatnikRhombAnimatrix.nextValue(input,prior[i],settings.rule);
        val[i]=paint ? paint(i,input,prior[i],bit) : bit;
        if (input===1) relief[i]++;
      }
      pass++;
    }
    return {
      get frame(){return cursor},
      seek(target,budget) {
        const start=byPass?base:target, goal=byPass?target:settings.pass, end=performance.now()+budget;
        if (start!==run.frame || pass>goal) {item=null;pass=-1;cursor=-1}
        if (run.seek(start,budget)!==start) return -1;
        if (!item) {
          const seed=run.read(false);
          const {W,H,val,ink}=seed;
          item={seed:{...seed,ink:seed.paint},source:{W,H,val:val.slice(),relief:ink.slice()}};
        }
        while (pass<goal) {
          advance();
          if (performance.now()>=end && pass!==goal) return -1;
        }
        cursor=target;
        return cursor;
      },
      read(){
        const {W,H,val,relief}=item.source;
        if (cursor===at && W===original.W && H===original.H)
          return {W,H,val:original.val,ink:inkLab?.levels && original.ink || relief};
        return {W,H,val,ink:relief};
      }
    };
  }
  function open(button,config) {
    const {n,at,limit,fold,wave,inkLab,replay}=config;
    const source=wave?waveSource(config):replay();
    const dialog=document.createElement("dialog"), viewer=document.createElement("iframe");
    const close=document.createElement("button");
    dialog.id="romb-relief";
    dialog.setAttribute("aria-label","Объёмное построение Ромба‑2");
    viewer.title="Маятник 3D";
    close.className="gz-hx";close.type="button";
    close.innerHTML="<span>← Ромб‑2</span>";
    close.onclick=()=>dialog.close();
    viewer.rhombView={
      n,at,first:0,last:Math.max(1,limit,at),fold,
      name:wave?"Аниматрица · "+((wave.sourceControl??0)+1):"Исходное поле",
      colors:inkLab?.capture().colors ?? {},
      xorRun(){
        const copy=wave?waveSource(config):replay();
        return {seek:(target,budget)=>copy.seek(target,budget),read:()=>copy.read(false)};
      },
      get frame(){return source.frame},
      seek:(target,budget)=>source.seek(target,budget),
      read:mode=>source.read(mode==="fold"),
      ready(){close.remove();viewer.focus()},
      close(){dialog.close()}
    };
    viewer.src="../issledovanie/pendulum-812/3d.html?from=romb&v=746";
    dialog.addEventListener("close",()=>{
      dialog.remove();
      delete viewer.rhombView;
      button.setAttribute("aria-expanded","false");
      button.focus({preventScroll:true});
      config.close();
    },{once:true});
    dialog.append(viewer,close);
    document.body.append(dialog);
    button.setAttribute("aria-expanded","true");
    dialog.showModal();
  }
  window.RhombRelief={open};
})();
