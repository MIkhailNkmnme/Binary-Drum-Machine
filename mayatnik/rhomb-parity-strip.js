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
      <div class="parity-rows">
        <table aria-label="Разряды по уровням">
          <colgroup><col><col class="parity-depth"><col></colgroup>
          <thead><tr><th scope="col">Нечётные</th><th scope="col">Разряд и шаг</th><th scope="col">Чётные</th></tr></thead>
          <tbody></tbody>
        </table>
      </div>`;
    const css=el('style',{textContent:`
      #romb-parity-strip{height:100%;margin:0;box-sizing:border-box;--row:15px;
        background:#0b1721;color:#d4e5ea;
        font:11px/15px "Zerk Teletype",monospace;display:flex;flex-direction:column;overflow:hidden;outline:none}
      #romb-parity-strip [hidden]{display:none!important}
      #romb-parity-strip header{flex:none;margin:0;background:#102431;display:flex;align-items:center;
        justify-content:center;gap:2px 5px;flex-wrap:wrap;padding:2px;border-bottom:1px solid #386374}
      #romb-parity-strip .parity-filter{display:flex;align-items:center;gap:4px}
      #romb-parity-strip header output{color:var(--edge,#a4d1df)}
      #romb-parity-strip .parity-rows{flex:1;min-height:0;container-type:size;padding:2px;overflow:auto;overflow-anchor:none;
        font:11px/15px monospace;
        scrollbar-width:thin;scrollbar-color:#54788c #0c1721;overscroll-behavior:contain}
      #romb-parity-strip table{table-layout:fixed;width:100%;border-spacing:0;border-collapse:separate;
        font:inherit;text-align:center;color:inherit}
      #romb-parity-strip col.parity-depth{width:clamp(56px,10cqw,84px)}
      #romb-parity-strip thead{position:absolute;width:1px;height:1px;overflow:hidden;clip-path:inset(50%)}
      #romb-parity-strip tbody :is(td,th){padding:0;vertical-align:middle;border-bottom:3px solid #0b1721}
      #romb-parity-strip tbody th{background:#0d202c;font:400 11px/15px "Zerk Teletype",monospace;
        overflow-wrap:anywhere;color:#aac9d8}
      #romb-parity-strip tbody th strong{display:block;font:600 17px/24px monospace;color:#edfaff}
      #romb-parity-strip tbody th span{display:block;color:#e3f2f9;font:13px/18px monospace}
      #romb-parity-strip .parity-side{background:#112633;vertical-align:top}
      #romb-parity-strip [data-bit="0"],#romb-parity-strip .parity-zero{--edge:#76cfef}
      #romb-parity-strip [data-bit="1"]{--edge:#ffcf7d}
      #romb-parity-strip .parity-rows button,#romb-colour-presets button{cursor:pointer;position:relative;
        color:var(--edge,#9ce8ed);border:0;background:linear-gradient(#354c62,#121e2b 50%,#354c62);
        font:12px/1.25 "Zerk Teletype",monospace;min-height:28px;padding:4px 14px;
        clip-path:polygon(10px 0,calc(100% - 10px) 0,100% 50%,calc(100% - 10px) 100%,10px 100%,0 50%)}
      #romb-parity-strip .parity-rows button:is(:hover,:focus-visible),#romb-colour-presets button:is(:hover,:focus-visible){box-shadow:inset 0 0 0 1px currentColor}
      #romb-parity-strip .parity-rows button[aria-pressed=true]{box-shadow:inset 0 0 0 2px currentColor}
      #romb-parity-strip .parity-rows button{min-height:var(--row);padding:0 7px;min-width:0;
        font:400 11px/15px "Zerk Teletype",monospace;background:#1d3646;
        clip-path:polygon(5px 0,calc(100% - 5px) 0,100% 50%,calc(100% - 5px) 100%,5px 100%,0 50%)}
      #romb-parity-strip .parity-side button{display:block;width:100%;margin-bottom:1px;padding-inline:5px;font:inherit}
      @container (max-width:420px){#romb-parity-strip .parity-name{display:none}}
      #romb-parity-strip .parity-side:has(button[aria-pressed=true]){box-shadow:inset 0 0 0 1px var(--edge)}
      /* Each pair may occupy the entire scroll area below the live controls.
         The narrower of the available width and height limits both halves. */
      #romb-parity-strip .parity-side canvas{display:block;
        width:min(100%,calc(max(1px,100cqh - var(--row) - 4px) * var(--ratio)));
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
    const rows=root.querySelector('.parity-rows'), body=rows.querySelector('tbody'), caption=root.querySelector('output');
    const selected=root.querySelector('[data-selected]');
    const all=root.querySelector('[data-all]');
    const groups=Array.from(settings.querySelectorAll('.level-branch'));
    const odd=settings.querySelector('[data-bit="1"].level-branch');
    const even=settings.querySelector('[data-bit="0"].level-branch');
    odd.append(all,root.querySelector('[data-up]'),root.querySelector('[data-close]'));
    even.append(settings.querySelector('.parity-zero'));
    rows.before(settings);
    // Keep the live controls, including the field's handlers and selected values.
    const palettes=groups.map(group=>{
      const title=group.querySelector('.level-branch-title');
      title.classList.add('romb-group-title');
      group.classList.add('romb-control-group');
      group.dataset.rombGroup='bit-'+group.dataset.bit;
      group.setAttribute('role','group');
      group.setAttribute('aria-label',title.textContent);
      for (const button of group.querySelectorAll('button')) button.classList.add('gz-hx');
      const source=group.querySelector('select');
      const picker=el('details',{className:'level-picker romb-route-picker'});
      const summary=el('summary',{className:'gz-hx'});
      const list=el('div',{className:'level-choices'});
      const buttons=Array.from(source.options,option=>{
        const item=el('button',{type:'button',className:'gz-hx',textContent:option.text,title:option.text});
        item.onclick=()=>{
          picker.open=false;
          summary.focus({preventScroll:true});
          if (source.value===option.value) return;
          source.value=option.value;
          source.dispatchEvent(new Event('change',{bubbles:true}));
        };
        list.append(item);
        return item;
      });
      source.hidden=true;
      source.after(picker);
      picker.append(summary,list);
      picker.addEventListener('keydown',event=>{
        if (event.key!=='Escape' || !picker.open) return;
        event.preventDefault();
        event.stopPropagation();
        picker.open=false;
        summary.focus({preventScroll:true});
      });
      let last=-1;
      return ()=>{
        const index=source.selectedIndex;
        if (index<0 || last===index) return;
        last=index;
        summary.textContent=source.options[index].text;
        summary.title=source.getAttribute('aria-label')+' · '+summary.textContent;
        summary.setAttribute('aria-label',summary.title);
        buttons.forEach((item,i)=>item.setAttribute('aria-pressed',String(i===index)));
      };
    });
    window.MayatnikRhombGroups.mount(groups,'romb-parity-groups');
    let popup=null, observer=null;
    const isOpen=()=>!!popup && !popup.closed;
    function release(child){
      if (popup!==child) return;
      clear();
      for (const picker of settings.querySelectorAll('details[open]')) picker.open=false;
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
      doc.documentElement.className='romb-draft-two';
      doc.body.id='rhomb-pendulum';
      doc.documentElement.dataset.rombButtonHeight=document.documentElement.dataset.rombButtonHeight || '24';
      // Load the font descriptors before the formatter asks document.fonts for them.
      const sheets=['../_js/grozd.css','../_js/group-header.css?v=2','rhomb-serp-controls.css?v=912'];
      Promise.all(sheets.map(path=>new Promise(done=>{
        const link=doc.createElement('link');
        link.rel='stylesheet';
        link.href=new URL(path,document.baseURI).href;
        link.onload=link.onerror=done;
        doc.head.append(link);
      }))).then(()=>{
        if (popup!==child || child.closed) return;
        const lettering=doc.createElement('script');
        lettering.src=new URL('../_js/serp-button-text.js?v=912',document.baseURI).href;
        doc.head.append(lettering);
      });
      const style=doc.createElement('style');
      style.textContent=css.textContent+`
        @font-face{font-family:"Zerk Teletype";src:url("../_fonts/ZerkTeletype.ttf") format("truetype");font-display:swap}
        html,body{height:100%;margin:0;overflow:hidden;background:#0b1721;color-scheme:dark}
        .parity-settings{display:grid;grid-template-columns:repeat(2,minmax(var(--menu-width),1fr));
          justify-items:center;align-items:start;gap:1px;flex:none;max-height:52dvh;overflow:auto;
          overscroll-behavior:contain;scrollbar-width:thin;padding:2px;border-bottom:1px solid #386374}
        .level-branch section,.level-parity,.parity-zero{display:contents}
        .level-choices,.level-steps,.level-follow,.level-depth-list{display:grid;align-items:center;gap:1px}
        .level-choices{margin-top:1px}
        .level-steps{grid-template-columns:var(--serp-quarter) minmax(0,1fr) var(--serp-quarter)}
        .level-follow{grid-template-columns:minmax(0,1fr) 44px}
        .level-follow input{width:28px;appearance:textfield}
        .level-follow input::-webkit-inner-spin-button{appearance:none}
        .level-depth-list{grid-template-columns:repeat(4,minmax(0,1fr))}
        .level-zero-color{width:32px;height:calc(var(--menu-height) - 2px);cursor:pointer;padding:0;border:0;background:transparent}
        .level-zero-color::-webkit-color-swatch-wrapper{padding:1px}
        .level-brightness input{width:100%;height:var(--menu-height);accent-color:var(--edge);margin:0;grid-column:1/-1;grid-row:2}
      `;
      doc.head.append(style);
      doc.body.append(root);
      for (const refresh of palettes) refresh();
      observer=new child.IntersectionObserver(visibleCards,{root:rows,rootMargin:'100px 0px'});
      doc.addEventListener('keydown',event=>{
        if (!event.defaultPrevented && event.key==='Escape') {event.preventDefault();close();}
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
      const node=el('tr'), title=el('th',{scope:'row'});
      const step=2**depth;
      title.title='Разряд '+depth+' · Шаг '+step;
      title.append('Разряд',el('strong',{textContent:depth}),'Шаг',el('span',{textContent:step}));
      const sides=[0,1].map(side=>{
        const box=el('td',{className:'parity-side'});
        box.dataset.bit=side;
        const button=el('button',{type:'button'});
        const name=side?'Нечётные':'Чётные';
        const count=document.createTextNode('');
        button.append(el('span',{className:'parity-name',textContent:name+' · '}),count);
        button.title='Только '+name.toLowerCase()+' · разряд '+depth;
        button.onclick=()=>choose({depth,side});
        box.append(button);
        return {box,button,count,canvases:[]};
      });
      // Keep array indices equal to the bit while matching the controls above.
      node.append(sides[1].box,title,sides[0].box);
      const card=node.card={depth,node,sides,generation:-1};
      cards.push(card);
      body.append(node);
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
      body.replaceChildren();
      cards.length=0;
      snapshot=null;
      bounds=[];
      caption.textContent='Ожидание кадра';
    }
    const fmt=new Intl.NumberFormat('ru-RU');
    function sync(current,maxDepth){
      const o=options(), only=o.parityOnly;
      if (isOpen()) {
        for (const refresh of palettes) refresh();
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
      if (current!==snapshot) bounds=current.sources.map(extent);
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
