// One in-page editor per document, including detached tool windows.
// Keep the original swatches as value stores so existing input/change handlers still work.
(() => {
  'use strict';
  if (window.ZerkColor) return;
  const editors = new WeakMap();
  const clamp = n => Math.min(1, Math.max(0, n));
  const hex = rgb => '#' + rgb.map(n => Math.round(n).toString(16).padStart(2, '0')).join('');

  function hsv(rgb) {
    const [r,g,b] = rgb.map(n => n / 255);
    const v = Math.max(r,g,b), d = v - Math.min(r,g,b);
    const sector = !d ? 0 : v === r ? (g-b)/d : v === g ? 2+(b-r)/d : 4+(r-g)/d;
    return {h: (sector+6)%6*60, s: v ? d/v : 0, v};
  }
  function rgb({h,s,v}) {
    return [5,3,1].map(i => {
      const k = (i+h/60)%6;
      return 255*v*(1-s*clamp(Math.min(k,4-k)));
    });
  }

  function create(doc) {
    const win = doc.defaultView;
    const host = doc.createElement('div');
    host.dataset.zerkColor = '';
    host.setAttribute('role','dialog');
    host.setAttribute('aria-label','Выбор цвета');
    if (host.showPopover) host.setAttribute('popover','manual');
    const ui = host.attachShadow({mode:'open'});
    ui.innerHTML = `
      <style>
        :host {
          all:initial!important; position:fixed!important; inset:var(--zc-y,0) auto auto var(--zc-x,0)!important; margin:0!important;
          z-index:2147483647!important; pointer-events:auto!important; color-scheme:dark!important;
          width:min(236px,calc(100vw - 8px))!important; max-height:calc(100dvh - 8px)!important;
          overflow:auto!important; overscroll-behavior:contain!important;
          font:13px/1.2 "Zerk Teletype",monospace!important; color:#e1f2ec!important;
        }
        *{box-sizing:border-box}
        section{display:grid;gap:7px;padding:8px;background:#0b1822;border:1px solid #577887}
        header,label{display:flex;align-items:center;gap:5px;min-width:0}
        strong{white-space:nowrap;text-overflow:ellipsis;overflow:hidden;flex:1;font-weight:400;color:#8ce5f5}
        button,input{color:inherit;font:inherit;min-width:0;margin:0;border-radius:0}
        button{width:34px;height:24px;cursor:pointer;border:0;clip-path:polygon(0 50%,8px 0,calc(100% - 8px) 0,100% 50%,calc(100% - 8px) 100%,8px 100%);background:#25465b}
        button:is(:hover,:focus-visible){background:#8ce5f5;color:#091722}
        input{width:100%;border:1px solid #466373;padding:3px 2px;background:#122531;text-align:center}
        input[type=number]{appearance:textfield}
        input::-webkit-inner-spin-button{appearance:none}
        input:invalid{border-color:#ff9789}
        :focus-visible{outline:1px solid #8ce5f5}
        .sv{position:relative;height:clamp(72px,22vh,145px);touch-action:none;cursor:crosshair;
          background:linear-gradient(transparent,#000),linear-gradient(90deg,white,hsl(var(--h),100%,50%))}
        i{position:absolute;width:9px;height:9px;transform:translate(-50%,-50%);border:2px solid #fff;border-radius:50%;box-shadow:0 0 0 1px black;pointer-events:none}
        input[type=range]{appearance:none;background:linear-gradient(90deg,red,#ff0,#0f0,cyan,blue,#f0f,red);border:0;height:15px;padding:0;cursor:pointer}
        input[type=range]::-webkit-slider-thumb{appearance:none;width:7px;height:19px;border:2px solid white;box-shadow:0 0 0 1px black}
        .row{display:flex;gap:7px;align-items:center}
        .row label{flex:1}
        .sample{width:36px;height:23px;border:1px solid #59717c}
        @media(pointer:coarse){input,button{min-height:34px}.sv{height:140px}}
      </style>
      <section>
        <header><strong></strong><button type="button" aria-label="Закрыть">×</button></header>
        <div class="sv" tabindex="0" role="slider" aria-label="Насыщенность и яркость" aria-valuemin="0" aria-valuemax="100"><i></i></div>
        <input type="range" aria-label="Цветовой тон" min="0" max="360" step="1">
        <div class="row"><span class="sample"></span><label>HEX<input type="text" maxlength="7" required pattern="#?[a-fA-F0-9]{6}" spellcheck="false"></label></div>
        <div class="row">${['R','G','B'].map(c => '<label>'+c+'<input type="number" min="0" max="255" required></label>').join('')}</div>
      </section>`;
    const find = s => ui.querySelector(s);
    const plane = find('.sv'), marker = find('i'), hue = find('[type=range]');
    const code = find('[type=text]'), channels = Array.from(ui.querySelectorAll('[type=number]'));
    const sample = find('.sample'), title = find('strong');
    let active, tone, draft, pointer;

    function draw(editing) {
      plane.style.setProperty('--h',tone.h);
      marker.style.left = 100*tone.s+'%';
      marker.style.top = 100*(1-tone.v)+'%';
      plane.setAttribute('aria-valuenow',Math.round(tone.s*100));
      plane.setAttribute('aria-valuetext','Насыщенность '+Math.round(tone.s*100)+'%, яркость '+Math.round(tone.v*100)+'%');
      if (editing !== hue) hue.value = Math.round(tone.h);
      sample.style.background = draft;
      if (editing !== code) code.value = draft;
      channels.forEach((channel,i) => {
        if (channel !== editing) channel.value = parseInt(draft.slice(1+2*i,3+2*i),16);
      });
    }
    function read(value, editing) {
      draft = '#' + value.replace(/^#/,'').toLowerCase();
      tone = hsv(draft.slice(1).match(/../g).map(s => parseInt(s,16)));
      draw(editing);
    }
    function commit() {
      if (!active) return;
      const {input} = active;
      if (input.disabled || !input.isConnected || input.ownerDocument !== doc) return close();
      if (input.value === draft) return;
      input.value = draft;
      for (const type of ['input','change']) input.dispatchEvent(new win.Event(type,{bubbles:true}));
      if (!input.isConnected) close();
    }
    function position() {
      if (!active) return;
      const {anchor,rect} = active;
      const box = anchor.isConnected && anchor.getClientRects().length ? anchor.getBoundingClientRect() : rect;
      const width = host.offsetWidth, height = host.offsetHeight;
      const left = Math.max(4,Math.min(win.innerWidth-width-4,box.left+(box.width-width)/2));
      const y = box.bottom+4+height>win.innerHeight && box.top>win.innerHeight-box.bottom
        ? box.top-height-4 : box.bottom+4;
      host.style.setProperty('--zc-x',left+'px');
      host.style.setProperty('--zc-y',Math.max(4,Math.min(win.innerHeight-height-4,y))+'px');
    }
    function close(focus = false) {
      if (!active) return;
      const {anchor,cleanup} = active;
      active = null;
      pointer = null;
      if (host.hidePopover && host.matches(':popover-open')) host.hidePopover();
      host.remove();
      if (cleanup) cleanup();
      if (focus && anchor.isConnected) anchor.focus({preventScroll:true});
    }
    function open(input,anchor,cleanup) {
      if (input.disabled) return;
      if (active && active.input === input) return close();
      close();
      if (!anchor || !anchor.getClientRects().length) anchor = doc.activeElement || input;
      const rect = anchor.getBoundingClientRect();
      active = {input,anchor,rect,cleanup};
      title.textContent = input.getAttribute('aria-label') || input.title || anchor.title || 'Цвет';
      title.title = title.textContent;
      read(input.value);
      const parent = input.closest('dialog[open]') || doc.fullscreenElement || doc.body;
      parent.append(host);
      if (host.showPopover) host.showPopover();
      position();
      plane.focus({preventScroll:true});
    }
    function point(e) {
      const r = plane.getBoundingClientRect();
      tone.s = clamp((e.clientX-r.left)/r.width);
      tone.v = 1-clamp((e.clientY-r.top)/r.height);
      draft = hex(rgb(tone));
      draw();
    }
    plane.onpointerdown = e => {
      if (pointer != null || e.button !== 0) return;
      e.preventDefault();
      plane.focus({preventScroll:true});
      pointer = e.pointerId;
      plane.setPointerCapture(pointer);
      point(e);
    };
    plane.onpointermove = e => { if (pointer === e.pointerId) point(e); };
    plane.onpointerup = e => {
      if (pointer !== e.pointerId) return;
      pointer = null;
      point(e);
      commit();
    };
    plane.onlostpointercapture = e => {
      if (pointer !== e.pointerId || !active) return;
      pointer = null;
      read(active.input.value);
    };
    plane.onkeydown = e => {
      const step = e.shiftKey ? .1 : .01;
      if (e.key === 'ArrowLeft') tone.s = clamp(tone.s-step);
      else if (e.key === 'ArrowRight') tone.s = clamp(tone.s+step);
      else if (e.key === 'ArrowUp') tone.v = clamp(tone.v+step);
      else if (e.key === 'ArrowDown') tone.v = clamp(tone.v-step);
      else return;
      e.preventDefault();
      draft = hex(rgb(tone));
      draw();
    };
    plane.onkeyup = e => { if (e.key.startsWith('Arrow')) commit(); };
    hue.oninput = () => { tone.h = hue.valueAsNumber; draft = hex(rgb(tone)); draw(hue); };
    hue.onchange = commit;
    code.oninput = () => { if (code.validity.valid) read(code.value,code); };
    for (const channel of channels) channel.oninput = () => {
      if (channels.every(c => c.validity.valid)) read(hex(channels.map(c => c.valueAsNumber)),channel);
    };
    for (const control of [code,...channels]) {
      control.onchange = () => { if (control.validity.valid) commit(); };
      control.onblur = () => { if (active) draw(); };
      control.onkeydown = e => { if (e.key === 'Enter' && control.validity.valid) { commit(); control.select(); } };
    }
    find('button').onclick = () => close(true);
    for (const type of ['click','pointerdown','pointerup','mousedown','touchstart','keydown','keyup','wheel','input','change']) {
      ui.addEventListener(type,e => e.stopPropagation());
    }
    win.addEventListener('pointerdown',e => {
      if (!active || e.target === host || e.target === active.input || (active.anchor !== doc.body && active.anchor.contains(e.target))) return;
      if (ui.activeElement) ui.activeElement.blur();
      close();
    },true);
    win.addEventListener('keydown',e => {
      if (active && e.key === 'Escape') {
        e.preventDefault();
        e.stopImmediatePropagation();
        close(true);
      }
    },true);
    win.addEventListener('resize',position);
    win.addEventListener('scroll',position,true);
    win.addEventListener('pagehide',() => close());
    doc.addEventListener('close',e => { if (active && e.target.contains(host)) close(); },true);
    return {open};
  }

  function install(doc) {
    if (editors.has(doc)) return;
    const win = doc.defaultView;
    editors.set(doc,null);
    function activate(event) {
      const input = event.target;
      if (!input || input.localName !== 'input' || input.type !== 'color') return;
      if (event.type === 'keydown' && event.key !== 'Enter' && event.key !== ' ') return;
      // Page-specific editors keep their opacity controls and field bindings.
      if (event.defaultPrevented) return;
      if (input.hasAttribute('data-local-palette') || (localEditors.has(doc) && localEditors.get(doc)(input))) {
        if (event.type === 'click') event.preventDefault();
        return;
      }
      event.preventDefault();
      if (event.repeat || input.disabled) return;
      event.stopPropagation();
      open(input,input);
    }
    win.addEventListener('click',activate,true);
    win.addEventListener('keydown',activate,true);
  }
  function open(input,anchor,cleanup) {
    const doc = input.ownerDocument;
    install(doc);
    if (!editors.get(doc)) editors.set(doc,create(doc));
    editors.get(doc).open(input,anchor,cleanup);
  }
  const localEditors = new WeakMap();
  window.ZerkColor = {install,open,reserve:match => localEditors.set(document,match)};
  install(document);
})();
