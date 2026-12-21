/* Two complementary masks of the same source coordinates at each level bit. */
(() => {
  'use strict';
  function mount({board,settings,options,select,onOpenChange,colour,bitAt}) {
    const el=(tag,props={})=>Object.assign(document.createElement(tag),props);
    const root=el('section',{id:'romb-parity-strip'});
    root.setAttribute('aria-label','Чётные и нечётные уровни по разрядам');
    root.setAttribute('role','region');
    root.tabIndex=-1;
    root.innerHTML=`
      <header><output>Ожидание кадра</output>
        <span class="parity-filter"><output data-selected hidden></output>
          <button type="button" data-all title="Снять фильтр разряда на исходном поле">Все части</button></span>
        <button type="button" data-up title="Перейти в исходное окно, оставив ленту открытой">К полю</button>
        <button type="button" data-close title="Закрыть ленту, сохранив выбранную часть на поле">Закрыть</button></header>
      <div class="parity-rows"></div>`;
    const css=el('style',{textContent:`
      #romb-parity-strip{height:100%;margin:0;box-sizing:border-box;--row:15px;
        --thumb-height:clamp(72px,12dvh,152px);background:#0b1721;color:#d4e5ea;
        font:11px/15px "Zerk Teletype",monospace;display:flex;flex-direction:column;overflow:hidden;outline:none}
      #romb-parity-strip [hidden]{display:none!important}
      #romb-parity-strip header{flex:none;margin:0;background:#102431;display:flex;align-items:center;
        justify-content:center;gap:2px 5px;flex-wrap:wrap;padding:2px;border-bottom:1px solid #386374}
      #romb-parity-strip .parity-filter{display:flex;align-items:center;gap:4px}
      #romb-parity-strip header output{color:var(--edge,#a4d1df)}
      #romb-parity-strip .parity-rows{flex:1;min-height:0;display:grid;gap:3px;padding:2px;overflow-y:auto;overflow-anchor:none;
        font:11px/15px monospace;
        --label-pair:calc(2 * var(--count-width,7) * 1ch + 23px);
        --image-pair:calc(2 * var(--thumb-height) * var(--field-aspect,1) + 5px);
        --card-width:max(var(--label-pair),min(300px,var(--image-pair)));
        grid-template-columns:repeat(auto-fill,minmax(min(100%,var(--card-width)),1fr));align-content:start;
        scrollbar-width:thin;scrollbar-color:#54788c #0c1721;overscroll-behavior:contain}
      #romb-parity-strip article{container-type:inline-size;min-width:0;margin:0;padding:0 1px 1px;background:#112633}
      #romb-parity-strip h3{text-align:center;font:400 11px/15px "Zerk Teletype",monospace;margin:0;color:#edfaff}
      #romb-parity-strip .parity-pair{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:1px}
      #romb-parity-strip .parity-side{min-width:0;text-align:center}
      #romb-parity-strip [data-bit="0"],#romb-parity-strip .parity-zero{--edge:#76cfef}
      #romb-parity-strip [data-bit="1"]{--edge:#ffcf7d}
      #romb-parity-strip button,#romb-colour-presets button{cursor:pointer;position:relative;
        color:var(--edge,#9ce8ed);border:0;background:linear-gradient(#354c62,#121e2b 50%,#354c62);
        font:12px/1.25 "Zerk Teletype",monospace;min-height:28px;padding:4px 14px;
        clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,10px 100%,0 50%)}
      #romb-parity-strip button:is(:hover,:focus-visible),#romb-colour-presets button:is(:hover,:focus-visible){box-shadow:inset 0 0 0 1px currentColor}
      #romb-parity-strip button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}
      #romb-parity-strip button{min-height:var(--row);padding:0 7px;min-width:0;
        font:400 11px/15px "Zerk Teletype",monospace;background:#1d3646;
        clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 50%,calc(100% - 5px) 100%,5px 100%,0 50%)}
      #romb-parity-strip .parity-side button{display:block;width:100%;margin-bottom:1px;padding-inline:5px;font:inherit}
      @container (max-width:285px){#romb-parity-strip .parity-name{display:none}}
      @container (max-width:171px){#romb-parity-strip .parity-prefix{display:none}}
      #romb-parity-strip .parity-side:has(button[aria-pressed=true]){box-shadow:inset 0 0 0 1px var(--edge)}
      #romb-parity-strip .parity-side canvas{display:block;width:min(100%,calc(var(--thumb-height) * var(--ratio)));
        height:auto;margin:0 auto;image-rendering:pixelated;cursor:pointer;
        background:#344b59;outline:1px solid #213745;outline-offset:-1px}
      #romb-parity-strip .parity-side button[aria-pressed=true]+canvas{outline:2px solid var(--edge);outline-offset:-2px}
      #romb-parity-strip .parity-side canvas+canvas{margin-top:4px}
      #romb-colour-presets{box-sizing:border-box;width:min(408px,96vw);max-height:80dvh;overflow:auto;border:1px solid #548096;
        padding:12px;background:#0c1721;color:#d4e5ea;font:13px/1.5 "Zerk Teletype",monospace}
      #romb-colour-presets::backdrop{background:#07141ba8}
      #romb-colour-presets header,#romb-colour-presets .level-saved span{display:flex;gap:4px;align-items:center;margin-bottom:5px}
      #romb-colour-presets strong,#romb-colour-presets .level-saved button:first-child{flex:1;min-width:0;overflow-wrap:anywhere}
      #romb-colour-presets .level-saved button:last-child{color:#ffac92}
      #romb-colour-presets .level-saved:empty::before{content:'Сохраните первую палитру в этом браузере.'}
      @media (pointer:coarse){#romb-parity-strip{--row:27px}#romb-colour-presets button{min-height:34px}}
    `});
    document.head.append(css);
    const rows=root.querySelector('.parity-rows'), caption=root.querySelector('output');
    const selected=root.querySelector('[data-selected]');
    root.querySelector('header').append(settings.querySelector('.parity-zero'));
    rows.before(settings);
    const all=root.querySelector('[data-all]');
    let popup=null, observer=null;
    const isOpen=()=>!!popup && !popup.closed;
    function release(child){
      if (popup!==child) return;
      clear();
      observer=null;
      popup=null;
      document.adoptNode(root);
      onOpenChange(false);
    }
    function close(){
      if (!popup) return;
      const child=popup;
      release(child);
      if (!child.closed) child.close();
    }
    function open(){
      // Open synchronously from the button. Each field owns just one window.
      if (isOpen()) { popup.focus(); return; }
      if (popup) release(popup);
      const width=screen.availWidth>=1040 ? 740 : 390;
      const height=Math.min(820,Math.max(360,screen.availHeight-90));
      const left=(screen.availLeft || 0)+Math.max(0,screen.availWidth-width-16);
      const child=window.open('','_blank','popup,resizable=yes,width='+width+',height='+height+',left='+left);
      if (!child) {
        window.alert('Разрешите всплывающие окна для этого сайта и снова нажмите «Лента».');
        return;
      }
      popup=child;
      const doc=child.document;
      doc.documentElement.lang='ru';
      doc.title='Лента разрядов · Ромб-2';
      const style=doc.createElement('style');
      style.textContent=css.textContent+`
        @font-face{font-family:"Zerk Teletype";src:url("../_fonts/ZerkTeletype.ttf") format("truetype");font-display:swap}
        html,body{height:100%;margin:0;overflow:hidden;background:#0b1721;color-scheme:dark}
        .parity-settings{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:3px;
          flex:none;max-height:48dvh;overflow-y:auto;overscroll-behavior:contain;scrollbar-width:thin;
          padding:1px 2px 2px;border-bottom:1px solid #386374;text-align:center}
        .level-branch{display:grid;grid-template-columns:minmax(147px,1fr) minmax(0,1fr) minmax(114px,1fr);align-content:start;
          gap:1px;padding:1px;background:#102533;color:var(--edge);border-top:1px solid var(--edge)}
        .level-branch-title{align-self:center;font-weight:400}
        .level-branch section,.level-parity{display:contents}
        .level-parity output{grid-column:1;grid-row:3;align-self:center}
        .level-depth-list{grid-column:2/-1}
        #romb-parity-strip :is(.parity-settings,.parity-zero) button[aria-pressed=true]{background:var(--edge);color:#071620;box-shadow:none}
        #romb-parity-strip .parity-settings button:disabled{opacity:.4;cursor:default}
        .parity-settings select,.parity-settings input[type=number]{min-width:0;color:var(--edge);
          box-sizing:border-box;height:var(--row);padding:0;margin:0;
          background:#0b1721;border:1px solid #426478;text-align:center;font:inherit}
        .parity-settings select{cursor:pointer;width:100%}
        .level-steps,.level-follow,.level-depth-list{display:grid;align-items:center;gap:1px}
        .level-steps{grid-template-columns:21px minmax(0,1fr) 21px}
        .level-follow{grid-template-columns:minmax(0,1fr) auto}
        .level-follow label,.parity-zero,.parity-zero label{display:flex;align-items:center;gap:2px}
        .level-follow input{width:30px;appearance:textfield}
        .level-follow input::-webkit-inner-spin-button{appearance:none}
        .level-depth-list{grid-template-columns:repeat(auto-fit,minmax(24px,1fr))}
        #romb-parity-strip .level-depth-list button{padding:0 3px}
        .parity-zero{justify-content:center;flex-wrap:wrap;color:var(--edge);gap:3px}
        .level-zero-color{width:32px;height:var(--row);cursor:pointer;padding:0;border:0;background:transparent}
        .level-zero-color::-webkit-color-swatch-wrapper{padding:1px}
        .level-brightness input{width:72px;height:var(--row);accent-color:var(--edge);margin:0}
        .level-brightness span{min-width:4ch}
        @media(max-width:735px){
          .level-branch{grid-template-columns:minmax(147px,1fr) minmax(0,1fr)}
          .level-parity output{grid-row:1;grid-column:2}
          .level-depth-list{grid-column:1/-1}
        }
        @media(max-width:555px){
          .level-branch{grid-template-columns:minmax(0,1fr)}
          .level-parity output{grid-column:auto;grid-row:auto}
          .level-depth-list{grid-template-columns:repeat(auto-fit,minmax(26px,1fr))}
        }
        @media(pointer:coarse){
          .level-steps{grid-template-columns:27px minmax(0,1fr) 27px}
          .level-depth-list{grid-template-columns:repeat(auto-fit,minmax(29px,1fr))}
        }
      `;
      doc.head.append(style);
      doc.body.append(root);
      observer=new child.IntersectionObserver(visibleCards,{root:rows,rootMargin:'100px 0px'});
      doc.addEventListener('keydown',event=>{
        if (event.key==='Escape') {event.preventDefault();close();}
      });
      child.addEventListener('pagehide',()=>release(child),{once:true});
      root.focus({preventScroll:true});
      onOpenChange(true);
    }
    window.addEventListener('pagehide',close);
    function showField(){
      const box=board.getBoundingClientRect();
      if (document.fullscreenElement!==board && !board.closest('.romb-zen') &&
          (box.top>=innerHeight/2 || box.bottom<=innerHeight/2)) {
        board.scrollIntoView({block:'start',behavior:'instant'});
      }
    }
    function choose(part){
      select(part);
      showField();
    }
    all.onclick=()=>choose(null);
    root.querySelector('[data-up]').onclick=()=>{showField();window.focus();};
    root.querySelector('[data-close]').onclick=close;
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
    function visibleCards(entries){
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
    }
    function schedule(){
      if (raf || !nearby.size || !snapshot || !isOpen()) return;
      raf=popup.requestAnimationFrame(()=>{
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
      const node=el('article'), title=el('h3');
      const step=depth+' · Шаг '+2**depth;
      title.title='Разряд '+step;
      title.append(el('span',{className:'parity-prefix',textContent:'Разряд '}),step);
      const pair=el('div',{className:'parity-pair'});
      const sides=[0,1].map(side=>{
        const box=el('div',{className:'parity-side'});
        box.dataset.bit=side;
        const button=el('button',{type:'button'});
        const name=side?'Нечётные':'Чётные';
        const count=document.createTextNode('');
        button.append(el('span',{className:'parity-name',textContent:name+' · '}),count);
        button.title='Только '+name.toLowerCase()+' · разряд '+depth;
        button.onclick=()=>choose({depth,side});
        box.append(button);
        // Display 1 on the left like the controls. Keep array indices equal to the bit.
        pair.prepend(box);
        return {box,button,count,canvases:[]};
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
      observer?.disconnect();
      nearby.clear();
      if (raf && isOpen()) popup.cancelAnimationFrame(raf);
      raf=0;
      rows.replaceChildren();
      cards.length=0;
      snapshot=null;
      bounds=[];
      caption.textContent='Ожидание кадра';
    }
    const fmt=new Intl.NumberFormat('ru-RU');
    function sync(current,maxDepth){
      const o=options(), only=o.parityOnly;
      if (isOpen()) {
        selected.hidden=!only;
        if (only) {
          selected.dataset.bit=only.side;
          const label='Разряд '+only.depth+' · '+(only.side?'нечётные':'чётные');
          if (selected.textContent!==label) selected.textContent=label;
        }
        all.setAttribute('aria-pressed',String(!only));
      }
      if (o.mode!=='levels' || !isOpen() || !current?.sources.length) {
        if (snapshot) clear();
        return;
      }
      if (current!==snapshot) {
        bounds=current.sources.map(extent);
        // Fit two previews at their natural aspect, reserving room for full counts.
        let total=0;
        for (const pair of current.bins.values()) total+=pair[0]+pair[1];
        rows.style.setProperty('--count-width',Math.max(7,fmt.format(total).length));
        rows.style.setProperty('--field-aspect',Math.max(...bounds.map(b=>b.width/b.height)));
      }
      snapshot=current;
      generation++;
      caption.textContent=current.kind+' '+current.number+' · 1–'+maxDepth;
      while (cards.length>maxDepth) {
        const card=cards.pop();
        observer.unobserve(card.node);
        nearby.delete(card);
        card.node.remove();
      }
      while (cards.length<maxDepth) add(cards.length+1);
      for (const {depth,sides} of cards) {
        const counts=[0,0];
        for (const [n,pair] of current.bins) counts[bitAt(n,depth)]+=pair[0]+pair[1];
        sides.forEach(({box,button,count,canvases},side)=>{
          count.data=fmt.format(counts[side]);
          button.setAttribute('aria-label',button.title+' · '+count.data);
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
      schedule();
    }
    return {sync,clear,open,close,isOpen};
  }
  window.RhombParityStrip={mount};
})();
