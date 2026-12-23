/* One public source and five placements. Changes never modify the source. */
(() => {
  'use strict';
  const el=id=>document.getElementById(id), W=1023, fmt=n=>n.toLocaleString('ru-RU');
  const controls=el('seam-controls'), result=el('seam-result'), link=el('seam-open');
  const directions=['вниз','вправо','влево','вверх'];
  function sceneLink(scene,points,mask,original,mode,phaseSerp=0) {
    // Retain 85 fixed slots, with the two hidden generations arranged in separate grids.
    const slots=[[0,0],...points.map(([x,y],i)=>[x,y,(mask>>i&1)*8])];
    for (const f of [4,8]) for (let i=0;i<f*f;i++)
      slots.push([(i%f)*(1024/f+2),1026*(f===4?1:2)+Math.floor(i/f)*(1024/f+2)]);
    const settings={...scene.settings,freePhasePositions:slots,treeLevels:original?3:2,
      phaseSerp,phaseEditing:true,phaseDefault:false,phaseTree:true,phaseRecolor:false,freePhaseBlend:mode,
      allowReducedZoom:true,halfPhaseLayout:'free',seedAxis:false,passSource:'normal',step:16};
    const draft={...scene,settings,frame:2153,apexSide:-1,phase:{factor:2,page:1},ink:phaseSerp ? scene.ink : {...scene.ink,mode:'off'}};
    const bytes=new TextEncoder().encode(JSON.stringify(draft));
    const code=btoa(String.fromCharCode(...bytes)).replace(/\+/g,'-').replace(/\//g,'_').replace(/=+$/,'');
    return '../../mayatnik/romb-2.html?v=1010#romb='+code;
  }
  function mount([bytes,layouts]) {
    const source=new Uint8Array(W*W), packed=new Uint8Array(bytes);
    for(let i=0;i<source.length;i++) source[i]=(packed[i>>2]>>((i&3)*2))&3;
    let scene,previous,base,values;
    function render() {
      const layout=+el('seam-position').value, points=layouts[layout];
      const original=el('seam-original').checked,omit=+el('seam-omit').value;
      let mask=0;
      for(let i=0;i<4;i++) {
        const cb=el('inv'+i);
        cb.disabled=omit===i+1;
        if(cb.checked && !cb.disabled) mask|=1<<i;
      }
      if(previous!==layout) {
        previous=layout;
        base=new Uint8Array(source.length);
        values=new Uint8Array(source.length);
        for(let i=0;i<source.length;i++) {
          const cell=source[i];
          if(!cell) continue;
          const x=i%W,y=Math.floor(i/W),id=x%2+2*(y%2);
          const j=(points[id][1]+(y>>1))*W+points[id][0]+(x>>1);
          base[j]|=1<<id;
          values[j]|=(cell-1)<<id;
        }
        el('seam-shifts').textContent=points.map(([x,y],i)=>{
          const [a,b]=layouts[0][i];
          return (i+1)+' '+directions[i]+' ('+(x-a)+', '+(y-b)+')';
        }).join('　');
      }
      const use=omit ? 15^(1<<(omit-1)) : 15;
      const frames=['seam-region','seam-and','seam-xor'].map(id=>{
        const ctx=el(id).getContext('2d'), image=ctx.createImageData(W,W);
        return {ctx,image,rgba:new Uint32Array(image.data.buffer)};
      });
      let count=0,extra=0,and=0,xor=0;
      for(let i=0;i<source.length;i++) {
        const cover=base[i]&use;
        if(!cover && !(original && source[i]))continue;
        const bits=(values[i]^mask)&cover;
        const ref=original && source[i] ? source[i]-1 : -1;
        const a=Number(bits===cover && ref!==0);
        const x=((0x6996>>bits)&1)^Number(ref===1);
        if(base[i]===15) { count++; and+=a; xor+=x; }
        else if(cover===use) extra++;
        frames[0].rgba[i]=base[i]===15 ? 0xffdae89d : cover===use ? 0xff77c4ff : cover ? 0xff855734 : 0xff382718;
        frames[1].rgba[i]=a ? 0xfff7f7f7 : 0xff000000;
        frames[2].rgba[i]=x ? 0xfff7f7f7 : 0xff000000;
      }
      for(const {ctx,image} of frames) ctx.putImageData(image,0,0);
      result.textContent=fmt(count)+' общих клеток · добавилось '+fmt(extra);
      el('seam-a').textContent='И · '+fmt(and)+' единиц';
      el('seam-x').textContent='XOR · '+fmt(xor)+' единиц';
      link.hidden=!!omit || !scene;
      if(!link.hidden) {
        for (const a of link.querySelectorAll('a')) a.href=sceneLink(scene,points,mask,original,a.dataset.mode);
      }
    }
    controls.addEventListener('change',render);
    render();
    fetch('../../tools/mayatnik-journal/level-bit-6-512/scene.json').then(r=>r.json()).then(s=>{
      scene=s;
      for (const anchor of el('serp-links').querySelectorAll('a')) {
        anchor.href=sceneLink(scene,layouts[0],0,true,anchor.dataset.mode,+anchor.dataset.serp);
      }
      el('serp-links').hidden=false;
      render();
    })
      .catch(()=>{el('seam-shifts').textContent+=' · Исходная сцена для перехода недоступна';});
  }
  Promise.all([fetch('data/seams.bin').then(r=>r.arrayBuffer()),fetch('data/seams.json').then(r=>r.json())])
    .then(mount).catch(()=>{result.textContent='Не удалось загрузить данные шага −2153';});
})();
