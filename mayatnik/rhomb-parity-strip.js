/* Two complementary masks of the same source coordinates at each level bit. */
(() => {
  'use strict';
  function mount({board,options,select,setOpen,colour,bitAt}) {
    const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
    const root=el('section',{id:'romb-parity-strip',hidden:true});
    root.setAttribute('aria-label','Чётные и нечётные уровни по разрядам');
    root.innerHTML=`
      <header><strong>Разряды</strong><output></output>
        <button type="button" data-all>Все части</button>
        <button type="button" data-up>↑ Поле</button>
        <button type="button" data-close>Свернуть</button></header>
      <p>В каждом ряду те же клетки поля. Нажмите на часть, чтобы оставить её на поле. В ленте видны обе части до фильтров.</p>
      <div class="parity-rows"></div>`;
    const css=el('style',{textContent:`
      #romb-parity-strip[hidden],#romb-parity-return[hidden]{display:none!important}
      #romb-parity-strip{position:relative;z-index:2;box-sizing:border-box;background:#0c1721;color:#d4e5ea;
        font:13px/1.45 "Zerk Teletype",monospace;padding:0 clamp(6px,3vw,44px) 100px;scroll-margin-top:50px}
      #romb-parity-strip header{position:sticky;top:44px;z-index:2;background:#102431;display:flex;align-items:center;
        justify-content:center;gap:6px;flex-wrap:wrap;padding:6px;border-bottom:1px solid #386374}
      #romb-parity-strip header output{color:#a4d1df;margin-right:8px}
      #romb-parity-strip p{text-align:center;color:#a7bdc7;margin:10px auto;max-width:78ch}
      #romb-parity-strip article{max-width:1280px;margin:0 auto 18px}
      #romb-parity-strip h3{text-align:center;font:inherit;margin:0;padding:6px;color:#edfaff}
      #romb-parity-strip .parity-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px}
      #romb-parity-strip .parity-side{min-width:0;text-align:center;--edge:#76cfef}
      #romb-parity-strip .parity-side:last-child{--edge:#ffcf7d}
      #romb-parity-strip button,#romb-parity-return,#romb-colour-presets button{cursor:pointer;position:relative;
        color:var(--edge,#9ce8ed);border:0;background:linear-gradient(#354c62,#121e2b 50%,#354c62);
        font:12px/1.25 "Zerk Teletype",monospace;min-height:28px;padding:4px 14px;
        clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,10px 100%,0 50%)}
      #romb-parity-strip button:is(:hover,:focus-visible),#romb-colour-presets button:is(:hover,:focus-visible),
      #romb-parity-return:is(:hover,:focus-visible){box-shadow:inset 0 0 0 1px currentColor}
      #romb-parity-strip button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}
      #romb-parity-strip .parity-side button{width:min(100%,210px);margin-bottom:5px}
      #romb-parity-strip .parity-side canvas{display:block;width:100%;height:auto;image-rendering:pixelated;cursor:pointer;
        background:#465965;outline:1px solid #213745;outline-offset:-1px}
      #romb-parity-strip .parity-side button[aria-pressed=true]+canvas{outline:2px solid var(--edge);outline-offset:-2px}
      #romb-parity-strip .parity-side canvas+canvas{margin-top:4px}
      #romb-parity-return{position:fixed;z-index:63;left:50%;transform:translateX(-50%);bottom:calc(50px + env(safe-area-inset-bottom,0px));max-width:95vw}
      .romb-zen #romb-parity-strip,.romb-zen #romb-parity-return{visibility:visible}
      .romb-zen #romb-parity-strip,#romb-board:fullscreen #romb-parity-strip{position:fixed;inset:auto 0 48px;max-height:48dvh;
        overflow-y:auto;overscroll-behavior:contain;z-index:62;padding-bottom:20px}
      .romb-zen #romb-parity-strip header,#romb-board:fullscreen #romb-parity-strip header{top:0}
      .romb-zen #romb-parity-strip:not([data-expanded]),#romb-board:fullscreen #romb-parity-strip:not([data-expanded]){display:none}
      #romb-colour-presets{box-sizing:border-box;width:min(408px,96vw);max-height:80dvh;overflow:auto;border:1px solid #548096;
        padding:12px;background:#0c1721;color:#d4e5ea;font:13px/1.5 "Zerk Teletype",monospace}
      #romb-colour-presets::backdrop{background:#07141ba8}
      #romb-colour-presets header,#romb-colour-presets .level-saved span{display:flex;gap:4px;align-items:center;margin-bottom:5px}
      #romb-colour-presets strong,#romb-colour-presets .level-saved button:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
      #romb-colour-presets .level-saved button:last-child{color:#ffac92}
      #romb-colour-presets .level-saved:empty::before{content:'Сохраните первую палитру в этом браузере.'}
      @media (pointer:coarse){#romb-parity-strip button,#romb-colour-presets button{min-height:34px}}
    `});
    document.head.append(css);
    const back=el('button',{id:'romb-parity-return',type:'button',hidden:true});
    const rows=root.querySelector('.parity-rows'), caption=root.querySelector('output');
    const all=root.querySelector('[data-all]');
    function place(){
      if (document.fullscreenElement===board) board.append(root,back);
      else board.after(root,back);
    }
    place();
    document.addEventListener('fullscreenchange',place);
    const floating=()=>board.closest('.romb-zen') || document.fullscreenElement===board;
    let fieldScroll=null;
    function goField(){
      if (floating()) {root.removeAttribute('data-expanded');return;}
      const box=board.getBoundingClientRect();
      if (box.bottom<innerHeight/2 || box.top>=innerHeight)
        window.scrollTo({top:fieldScroll ?? scrollY+box.top,behavior:'instant'});
    }
    function reveal(){
      if (floating()) root.toggleAttribute('data-expanded',true);
      else {
        const box=board.getBoundingClientRect();
        if (box.bottom>innerHeight/2) fieldScroll=scrollY;
        root.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    back.onclick=all.onclick=()=>select(null);
    root.querySelector('[data-up]').onclick=goField;
    function close(){
      goField();
      if (options().parityStrip) setOpen(false);
    }
    root.querySelector('[data-close]').onclick=close;
    let snapshot=null, generation=0, raf=0;
    const cards=[], nearby=new Set();
    const observer=new IntersectionObserver(entries=>{
      for (const entry of entries) {
        const card=entry.target.card;
        if (!card || cards[card.depth-1]!==card) continue;
        if (entry.isIntersecting) nearby.add(card);
        else {
          nearby.delete(card);
          card.generation=-1;
          for (const canvas of card.node.querySelectorAll('canvas')) canvas.width=canvas.height=1;
        }
      }
      schedule();
    },{rootMargin:'140px 0px'});
    function schedule(){
      if (raf || !nearby.size || !snapshot) return;
      raf=requestAnimationFrame(()=>{
        raf=0;
        for (const card of nearby) if (card.generation!==generation) {
          draw(card);
          card.generation=generation;
          nearby.delete(card);
          nearby.add(card);
          schedule();
          break;
        }
      });
    }
    function add(depth) {
      const node=el('article'), title=el('h3',{textContent:'Разряд '+depth+' · Шаг '+2**depth});
      const pair=el('div',{className:'parity-pair'});
      const sides=[0,1].map(side=>{
        const box=el('div',{className:'parity-side'});
        const button=el('button',{type:'button'});
        button.onclick=()=>{select({depth,side});goField();};
        box.append(button);
        pair.append(box);
        return {box,button,canvases:[]};
      });
      node.append(title,pair);
      const card=node.card={depth,node,sides,generation:-1};
      cards.push(card);
      rows.append(node);
      observer.observe(node);
    }
    function draw({depth,sides}){
      // One pass per visible pair. The full-resolution mask on the field never
      // uses preview pixels. Large previews combine cells only for display.
      const colours=new Map();
      snapshot.sources.forEach(({W,H,val,ink},block)=>{
        const scale=Math.max(1,Math.ceil(Math.max(W,H)/2048));
        const w=Math.ceil(W/scale), h=Math.ceil(H/scale);
        const images=sides.map(({canvases})=>{
          const canvas=canvases[block];
          if (canvas.width!==w) canvas.width=w;
          if (canvas.height!==h) canvas.height=h;
          const ctx=canvas.getContext('2d'), image=ctx.createImageData(w,h);
          return {ctx,image,words:new Uint32Array(image.data.buffer)};
        });
        const totals=[0,0];
        for (let y=0,k=0;y<H;y++) {
          const row=Math.floor(y/scale)*w;
          for (let x=0;x<W;x++,k++) {
            const bit=val[k];
            if (bit<0) continue;
            const n=ink[k], key=n*2+bit;
            let word=colours.get(key);
            if (word===undefined) {word=colour(n,bit);colours.set(key,word);}
            const side=bitAt(n,depth);
            totals[side]++;
            images[side].words[row+Math.floor(x/scale)]=word;
          }
        }
        images.forEach(({ctx,image},side)=>{
          ctx.putImageData(image,0,0);
          ctx.canvas.dataset.cells=String(totals[side]);
        });
      });
    }
    function clear(){
      observer.disconnect();
      nearby.clear();
      cancelAnimationFrame(raf);
      raf=0;
      rows.replaceChildren();
      cards.length=0;
      snapshot=null;
      root.hidden=true;
      root.removeAttribute('data-expanded');
      const o=options();
      back.hidden=o.mode!=='levels' || !o.parityOnly;
    }
    function sync(current,maxDepth){
      const o=options(), only=o.parityOnly;
      back.hidden=o.mode!=='levels' || !only;
      if (!back.hidden) back.textContent='Разряд '+only.depth+' · '+(only.side?'нечётные':'чётные')+'  ×  Все части';
      if (o.mode!=='levels' || !o.parityStrip || !current?.sources.length) {
        if (snapshot) clear();
        return;
      }
      snapshot=current;
      generation++;
      root.hidden=false;
      all.setAttribute('aria-pressed',String(!only));
      caption.textContent=current.kind+' '+current.number+' · 1–'+maxDepth;
      while (cards.length>maxDepth) {
        const card=cards.pop();
        observer.unobserve(card.node);
        nearby.delete(card);
        card.node.remove();
      }
      while (cards.length<maxDepth) add(cards.length+1);
      const fmt=new Intl.NumberFormat('ru-RU');
      for (const {depth,sides} of cards) {
        const counts=[0,0];
        for (const [n,pair] of current.bins) counts[bitAt(n,depth)]+=pair[0]+pair[1];
        sides.forEach(({box,button,canvases},side)=>{
          const name=side?'Нечётные':'Чётные';
          button.textContent=name+' · '+fmt.format(counts[side]);
          button.title='Только '+name.toLowerCase()+' · разряд '+depth;
          button.setAttribute('aria-pressed',String(only?.depth===depth && only.side===side));
          while (canvases.length>current.sources.length) canvases.pop().remove();
          current.sources.forEach(({W,H},block)=>{
            if (!canvases[block]) {
              const canvas=el('canvas',{width:1,height:1});
              canvas.onclick=button.onclick;
              box.append(canvas);
              canvases.push(canvas);
            }
            const canvas=canvases[block];
            canvas.style.aspectRatio=W+' / '+H;
            canvas.title=button.title+' · '+W+' × '+H+(current.sources.length>1?' · блок '+(block+1):'');
            canvas.setAttribute('aria-label',canvas.title);
          });
        });
      }
      schedule();
    }
    return {sync,clear,reveal,close};
  }
  window.RhombParityStrip={mount};
})();
