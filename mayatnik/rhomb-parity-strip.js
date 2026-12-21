/* Two complementary masks of the same source coordinates at each level bit. */
(() => {
  'use strict';
  function mount({board,groups,options,select,setOpen,colour,bitAt}) {
    const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
    const root=el('section',{id:'romb-parity-strip',hidden:true});
    root.setAttribute('aria-label','Чётные и нечётные уровни по разрядам');
    root.setAttribute('role','region');
    root.tabIndex=-1;
    root.innerHTML=`
      <header><strong>Разряды</strong><output></output>
        <button type="button" data-all>Все части</button>
        <button type="button" data-up title="Вернуться к полю и запомнить место в ленте">↑ Поле</button>
        <button type="button" data-close title="Закрыть ленту. При следующем открытии начать с первого разряда">Свернуть</button></header>
      <div class="parity-rows"></div>`;
    const css=el('style',{textContent:`
      #romb-parity-strip[hidden],#romb-parity-return[hidden]{display:none!important}
      #romb-parity-strip{position:fixed;inset:34px 6px 48px;margin:0;z-index:150;box-sizing:border-box;
        --thumb-height:clamp(80px,20dvh,180px);background:#0b1721;color:#d4e5ea;border:1px solid #456276;
        font:13px/1.25 "Zerk Teletype",monospace;display:flex;flex-direction:column;overflow:hidden;
        pointer-events:auto;outline:none;box-shadow:0 5px 20px #0006}
      #romb-parity-strip header{flex:none;margin:0;background:#102431;display:flex;align-items:center;
        justify-content:center;gap:4px;flex-wrap:wrap;padding:4px;border-bottom:1px solid #386374}
      #romb-parity-strip header output{color:#a4d1df;margin-right:5px}
      #romb-parity-strip .parity-rows{display:grid;gap:5px;padding:5px;overflow-y:auto;overflow-anchor:none;
        grid-template-columns:repeat(auto-fit,minmax(min(100%,320px),1fr));align-content:start;
        scrollbar-width:thin;scrollbar-color:#54788c #0c1721;overscroll-behavior:contain}
      #romb-parity-strip article{min-width:0;margin:0;padding:0 3px 3px;background:#112633}
      #romb-parity-strip h3{text-align:center;font:inherit;margin:0;padding:3px;color:#edfaff}
      #romb-parity-strip .parity-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px}
      #romb-parity-strip .parity-side{min-width:0;text-align:center;--edge:#76cfef}
      #romb-parity-strip .parity-side:last-child{--edge:#ffcf7d}
      #romb-parity-strip button,#romb-parity-return,#romb-colour-presets button{cursor:pointer;position:relative;
        color:var(--edge,#9ce8ed);border:0;background:linear-gradient(#354c62,#121e2b 50%,#354c62);
        font:12px/1.25 "Zerk Teletype",monospace;min-height:28px;padding:4px 14px;
        clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,10px 100%,0 50%)}
      #romb-parity-strip button:is(:hover,:focus-visible),#romb-colour-presets button:is(:hover,:focus-visible),
      #romb-parity-return:is(:hover,:focus-visible){box-shadow:inset 0 0 0 1px currentColor}
      #romb-parity-strip button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}
      #romb-parity-strip button{min-height:21px;padding:2px 10px}
      #romb-parity-strip .parity-side button{width:100%;margin-bottom:2px;padding-inline:6px;white-space:nowrap}
      #romb-parity-strip .parity-side canvas{display:block;width:min(100%,calc(var(--thumb-height) * var(--ratio)));
        height:auto;margin:0 auto;image-rendering:pixelated;cursor:pointer;
        background:#344b59;outline:1px solid #213745;outline-offset:-1px}
      #romb-parity-strip .parity-side button[aria-pressed=true]+canvas{outline:2px solid var(--edge);outline-offset:-2px}
      #romb-parity-strip .parity-side canvas+canvas{margin-top:4px}
      #romb-parity-return{position:fixed;z-index:63;left:50%;transform:translateX(-50%);bottom:calc(50px + env(safe-area-inset-bottom,0px));max-width:95vw}
      .romb-zen #romb-parity-strip,.romb-zen #romb-parity-return{visibility:visible}
      @media(max-height:420px){#romb-parity-strip{top:3px;bottom:3px}}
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
    const launcher=()=>groups.querySelector('[aria-controls="romb-parity-strip"]');
    function position(){
      if (root.hidden) return;
      // Keep both palette columns reachable when there is room beside them.
      const box=groups.getBoundingClientRect(), width=document.documentElement.clientWidth;
      const left=box.left, right=width-box.right;
      const beside=box.width && Math.max(left,right)>=360;
      root.style.left=(beside && right>left ? box.right+5 : 6)+'px';
      root.style.right=(beside && right<=left ? width-box.left+5 : 6)+'px';
    }
    function place(){
      if (document.fullscreenElement===board) board.append(root,back);
      else board.after(root,back);
      position();
    }
    place();
    document.addEventListener('fullscreenchange',place);
    window.addEventListener('resize',position);
    new ResizeObserver(position).observe(groups);
    document.getElementById('romb-controls').addEventListener('romb-top-tabs-moved',position);
    let resumeAt=0;
    function reveal(){
      if (root.hidden) return;
      position();
      rows.scrollTop=resumeAt;
      root.focus({preventScroll:true});
    }
    function returnToField(){
      launcher()?.focus({preventScroll:true});
      const box=board.getBoundingClientRect();
      if (document.fullscreenElement!==board && !board.closest('.romb-zen') &&
          (box.top>=innerHeight/2 || box.bottom<=innerHeight/2)) {
        board.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    function close(remember=false){
      resumeAt=remember ? rows.scrollTop : 0;
      if (options().parityStrip) setOpen(false);
      if (remember) returnToField();
      else launcher()?.focus({preventScroll:true});
    }
    function choose(part){
      resumeAt=rows.scrollTop;
      select(part);
      returnToField();
    }
    back.onclick=()=>select(null);
    all.onclick=()=>choose(null);
    root.querySelector('[data-up]').onclick=()=>close(true);
    root.querySelector('[data-close]').onclick=()=>close();
    root.addEventListener('keydown',e=>{
      e.stopPropagation();
      if (e.key==='Escape') {e.preventDefault();close();}
    });
    // One shared rectangle for both sides and all depths. Only exterior
    // empty rows and columns are omitted from the preview, never zero bits.
    function extent({W,H,val}){
      let left=W,right=-1,top=H,bottom=-1;
      for (let y=0;y<H;y++) {
        const row=y*W;
        let x=0;
        while (x<W && val[row+x]<0) x++;
        if (x===W) continue;
        left=Math.min(left,x);
        top=Math.min(top,y);
        bottom=y;
        x=W-1;
        while (val[row+x]<0) x--;
        right=Math.max(right,x);
      }
      if (right<0) return {left:0,top:0,width:1,height:1};
      return {left,top,width:right-left+1,height:bottom-top+1};
    }
    let bounds=[];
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
    },{root:rows,rootMargin:'100px 0px'});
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
        button.onclick=()=>choose({depth,side});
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
      snapshot.sources.forEach(({W,val,ink},block)=>{
        const {left,top,width,height}=bounds[block];
        const scale=Math.max(1,Math.ceil(Math.max(width,height)/2048));
        const w=Math.ceil(width/scale), h=Math.ceil(height/scale);
        const images=sides.map(({canvases})=>{
          const canvas=canvases[block];
          if (canvas.width!==w) canvas.width=w;
          if (canvas.height!==h) canvas.height=h;
          const ctx=canvas.getContext('2d'), image=ctx.createImageData(w,h);
          return {ctx,image,words:new Uint32Array(image.data.buffer)};
        });
        const totals=[0,0];
        for (let y=0;y<height;y++) {
          const row=Math.floor(y/scale)*w;
          for (let x=0,k=(top+y)*W+left;x<width;x++,k++) {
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
      bounds=[];
      root.hidden=true;
      const o=options();
      back.hidden=o.mode!=='levels' || !o.parityOnly;
    }
    function sync(current,maxDepth){
      const o=options(), only=o.parityOnly;
      back.hidden=o.mode!=='levels' || !only || o.parityStrip;
      if (!back.hidden) back.textContent='Разряд '+only.depth+' · '+(only.side?'нечётные':'чётные')+'  ×  Все части';
      if (o.mode!=='levels' || !o.parityStrip || !current?.sources.length) {
        if (snapshot) clear();
        return;
      }
      const opening=root.hidden;
      if (current!==snapshot) bounds=current.sources.map(extent);
      snapshot=current;
      generation++;
      root.hidden=false;
      if (opening) position();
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
            const {width,height}=bounds[block];
            canvas.style.aspectRatio=width+' / '+height;
            canvas.style.setProperty('--ratio',String(width/height));
            canvas.title=button.title+' · '+W+' × '+H+(current.sources.length>1?' · блок '+(block+1):'');
            canvas.setAttribute('aria-label',canvas.title);
          });
        });
      }
      if (opening) rows.scrollTop=resumeAt;
      schedule();
    }
    return {sync,clear,reveal,close};
  }
  window.RhombParityStrip={mount};
})();
