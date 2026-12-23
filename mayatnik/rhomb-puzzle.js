// Replay the research geometry, never the source pictures. Addresses in the
// 1023 x 1023 field are zero-based, with (511,511) at the centre.
(() => {
  "use strict";
  const W=1023,C=511,plans=window.RhombPuzzlePlans;
  const top=[1,4,16,64,256,1024,4096,16384,65536];
  const row=(n,make)=>Array.from({length:n},(_,i)=>make(i));
  const phase=(k,f)=>k%W%f+f*(Math.floor(k/W)%f);
  const perms=[];
  function permute(p){
    if(p.length===4)perms.push(p);
    else for(let i=0;i<4;i++)if(!p.includes(i))permute([...p,i]);
  }
  permute([]);
  function valid(state){
    const {kind,n}=state;
    if(!Number.isInteger(n))return null;
    if(kind==="division"?n>=0&&n<=16:
        kind==="lower"?top.includes(n)&&n>=64:
        kind==="triangle"?top.includes(n):
        kind==="axes"?n===15||n===85:
        kind==="halves"?n>=0&&n<=3:
        (kind==="join"||kind==="original")&&n===0)
      return {view:"puzzle",kind,n};
    return null;
  }
  function scene(params){
    const kind=params.get("kind"),n=Number(params.get("n")||0);
    const tips=valid({kind,n});
    if(!tips)throw Error("Неизвестная сборка пазла.");
    const axis=["halves","join","original"].includes(kind);
    const at=Number(params.get("at")||(axis?1024:4112));
    if(!Number.isSafeInteger(at)||at<0||at>47984)throw Error("Кадр вне диапазона фильма.");
    const result=window.RhombBlueScene();
    result.frame=at;
    result.settings.phaseTips=tips;
    if(axis){result.settings.step=1;result.settings.speed=36;}
    return result;
  }
  function children({raw,rows},f,table,order){
    const groups=new Map();
    for(const s of raw){
      const id=1+phase(s,f);
      if(!groups.has(id))groups.set(id,[]);
      groups.get(id).push(s);
    }
    let inputs;
    if(order)inputs=order.map(id=>groups.get(id));
    else{
      const list=[...groups.values()];
      const code=table[f].charCodeAt(phase(raw[0],f/2))-65;
      inputs=perms[code].map(i=>list[i]||[]);
    }
    const h=256/f,parts=[rows.slice(0,h),[],[],[]];
    const size=i=>inputs[i].length/h-h;
    for(let v=0;v<h;v++){
      const r=rows[h+v],l=2*v+1+size(1),m=r.length-2*v-1-size(3);
      parts[1].push(r.slice(0,l));
      parts[2].unshift(r.slice(l,m).reverse());
      parts[3].push(r.slice(m));
    }
    return inputs.flatMap((a,i)=>a.length?[{raw:a,rows:parts[i]}]:[]);
  }
  function write(tiles,source){
    for(const {raw,rows} of tiles){
      let n=0;
      for(const line of rows)for(const dest of line)source[dest]=raw[n++];
    }
  }
  function make(state,source,place){
    const {kind,n}=state;
    if(kind==="division"||kind==="lower"){
      // The caller has already mapped the original 85 pieces and central square.
      const choices=plans.orders[kind==="division"?n:n===64?0:16];
      for(const [key,order] of Object.entries(choices)){
        const i=20+Number(key),[x,y,degrees]=place[i];
        const [,,,w,h]=window.RhombTipLayout.pieces[i];
        const dx=[1,W,-1,-W][degrees/90],dy=[W,-1,-W,1][degrees/90];
        const rows=row(32,()=>[]);
        for(let v=0;v<h;v++){
          const pad=h-1-v;
          rows[v+32-h]=row(w-2*pad,u=>y*W+x+dy*v+(pad+u)*dx);
        }
        const raw=rows.flat().map(k=>source[k]);
        let tiles=children({raw,rows},16,null,order);
        if(kind==="lower"&&plans.bottom.includes(+key)){
          for(let f=32;f*f<=n;f*=2)tiles=tiles.flatMap(t=>children(t,f,plans.lower));
        }
        write(tiles,source);
      }
      return [0,0,W,W];
    }
    if(kind==="triangle"){
      const rows=row(256,y=>row(2*y+1,x=>y*W+C-y+x));
      let tiles=[{rows,raw:rows.flat()}];
      for(let f=2;f*f<=n;f*=2)tiles=tiles.flatMap(t=>children(t,f,plans.triangle));
      write(tiles,source);
      return [256,0,767,256];
    }
    if(kind==="axes"){
      // lines-19780/join.cjs, join.json. The 15 pieces with white marks
      // are a separate view. Unselected addresses remain empty (-1).
      const marked=new Set([0,2,4,8,12,16,20,28,36,44,52,60,68,76,84]);
      for(let y=256;y<=766;y++)for(let x=256;x<=766;x++)source[y*W+x]=y*W+x;
      for(const [id,[f,sx,sy,w,h]] of window.RhombTipLayout.pieces.entries()){
        if(n===15&&!marked.has(id))continue;
        for(let r=0;r<h;r++){
          const y=sy+r*f,pad=h-1-r;
          for(let col=pad;col<w-pad;col++){
            const x=sx+col*f,u=x-C;
            const dest=f===1?y*W+x:f===2?(C+u)*W+2*C-y:
              f===4?(2*C-y)*W+C-u:(C-u)*W+y;
            source[dest]=y*W+x;
          }
        }
      }
      return [0,0,W,W];
    }
    if(kind==="original"){
      for(let k=0;k<source.length;k++)source[k]=k;
      return [0,0,W,W];
    }
    // Remove only the selected axial column of the cap. Each displayed
    // row begins at radius 1. The central square never participates.
    const pair=kind==="halves",factor=pair?2:1,radius=256/factor-1;
    const left=pair?n>>1:0,right=pair?n&1:0;
    for(let r=1;r<=radius;r++)for(let d=1;d<=r;d++){
      const dest=(r-1)*W+C;
      source[dest-d]=(factor*r+left)*W+C-factor*d;
      source[dest+d-1]=(factor*r+right)*W+C+factor*d;
    }
    return [C-radius,0,C+radius,radius];
  }
  window.RhombPuzzle={scene,make,valid};
})();
