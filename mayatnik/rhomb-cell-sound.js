// Ромб‑2. Single-cell and five-cell modes use physical bits. The line reads
// the composite bit plane through the same audio output and volume control.
window.RhombCellSound = (() => {
  "use strict";

  function mount(getField, demo=false, redraw) {
    const el = id => document.getElementById("romb-sound-" + id);
    const toggle = el("toggle"), panel = el("panel"), readout = el("note");
    const col = el("x"), row = el("y"), octave = el("octave"), volume = el("volume");
    const key = "romb-cell-sound-1";
    let suspendTimer;
    let context, master, enabled = demo, voices = [], lastFrame, lastTime;
    let width, height, five = true, shift = 7;
    let lineMode=false, stripButton, stripCenter, stripMeter, stripVolume;
    const lineButton=el("line"), centerButton=el("line-center");
    const line=window.RhombSoundLine.create({
      redraw, resume, audio:()=>({context,master,shift}),
      report(value){
        if (readout.textContent!==value) readout.textContent=value;
        if (stripMeter && stripMeter.textContent!==value) stripMeter.textContent=value;
      }
    });
    lineButton.hidden=false;
    let saved = {};
    try { saved = JSON.parse(localStorage.getItem(key)) || {}; } catch {}
    if (Number.isInteger(saved.shift)) shift = Math.max(0, Math.min(10, saved.shift));
    if (Number.isFinite(saved.volume)) volume.value = saved.volume;
    if (demo) {
      shift=7;
      five=false;
      saved={};
      toggle.title="Центральная клетка · нажмите Пуск для звучания";
    } else five = saved.five !== false;

    function save() {
      if (demo) return;
      try {
        localStorage.setItem(key, JSON.stringify({shift, five, volume:+volume.value,
          width, height, x:+col.value, y:+row.value}));
      } catch {}
    }

    // Release each oscillator once. Pause, scrub and a new scene discard all intervals.
    function release(v) {
      if (!v.osc) return;
      const {osc, gain, pan} = v, now = context.currentTime;
      gain.gain.cancelScheduledValues(now);
      gain.gain.setTargetAtTime(0, now, .002);
      osc.onended = () => { osc.disconnect(); gain.disconnect(); pan?.disconnect(); };
      osc.stop(now + .014);
      v.osc = null;
    }

    function clear(keepReading = false) {
      line.clear();
      for (const v of voices) release(v);
      voices = [];
      lastFrame = lastTime = undefined;
      if (keepReading) return;
      readout.textContent = "—";
      readout.title = "Частота выбранной клетки. Нужны два появления единицы в ходе воспроизведения.";
    }

    function setup(field) {
      clear();
      if (!field || lineMode) return;
      const {W,H} = field;
      if (W !== width || H !== height) {
        width = W; height = H;
        col.max = W-1; row.max = H-1;
        const restore = saved.width === W && saved.height === H;
        col.value = restore && Number.isInteger(saved.x) ? saved.x : Math.floor((W-1)/2);
        row.value = restore && Number.isInteger(saved.y) ? saved.y : Math.floor((H-1)/2);
        saved = {};
      }
      for (const input of [col,row]) {
        input.value = Math.min(+input.max, Math.max(0, Math.trunc(+input.value)));
      }
      const x = +col.value, y = +row.value;
      const dx = Math.max(1, Math.floor(W/8)), dy = Math.max(1, Math.floor(H/4));
      const points = [[x,y]];
      if (five) points.push([x-dx,y],[x+dx,y],[x,y-dy],[x,y+dy]);
      for (const [a,b] of points) {
        if (a < 0 || a >= W || b < 0 || b >= H) continue;
        const index = b*W+a;
        voices.push({index, x:a, y:b, bit:field.val[index]});
      }
      el("five").title = "Выбранная клетка и соседние точки по осям. Сейчас " +
        voices.map(v => "(" + v.x + ", " + v.y + ")").join(" ");
    }

    function tone(v, hz) {
      // Out-of-band frequencies stay silent, never quantize or substitute another note.
      if (hz < 20 || hz >= Math.min(20000,context.sampleRate/2)) return;
      const osc = v.osc = context.createOscillator(), gain = v.gain = context.createGain();
      osc.frequency.value = hz;
      gain.gain.setValueAtTime(0,context.currentTime);
      gain.gain.linearRampToValueAtTime(.45 / voices.length, context.currentTime + .004);
      osc.connect(gain);
      if (context.createStereoPanner) {
        const pan = v.pan = context.createStereoPanner();
        pan.pan.value = width === 1 ? 0 : 2*v.x/(width-1)-1;
        gain.connect(pan).connect(master);
      } else gain.connect(master);
      osc.start();
    }

    function sample(field, frame, now, frameMs=0) {
      if (lineMode || !enabled || !field || document.hidden || context?.state !== "running") return;
      if (!voices.length || width !== field.W || height !== field.H || frame < lastFrame) {
        setup(field);
        lastFrame = frame; lastTime = now;
        return;
      }
      if (lastFrame === frame || now <= lastTime) return;
      lastFrame = frame; lastTime = now;
      for (const v of voices) {
        const bit = field.val[v.index];
        if (bit === v.bit) continue;
        v.bit = bit;
        if (bit !== 1) {
          release(v);
          continue;
        }
        if (v.at !== undefined) {
          const ms = frameMs ? (frame-v.frame)*frameMs : now-v.at;
          const hz = 1000 * 2 ** shift / ms;
          tone(v,hz);
          if (v === voices[0]) {
            readout.textContent = (frame-v.frame) + " · " + Number(hz.toFixed(1)) + " Гц";
            readout.title = "Кадры " + v.frame + " → " + frame + ". Интервал " + ms +
              " мс. Частота " + 1000/ms + " Гц × " + 2**shift + " = " + hz + " Гц." +
              (v.osc ? "" : " За пределами диапазона звучания.");
          }
        }
        v.at = now; v.frame = frame;
      }
    }

    function sync() {
      toggle.setAttribute("aria-pressed", String(enabled));
      toggle.setAttribute("aria-expanded", String(enabled));
      panel.hidden = !enabled;
      octave.value = "+" + shift;
      const active=enabled && lineMode;
      line.set(active);
      lineButton.setAttribute("aria-pressed",String(active));
      centerButton.hidden=!active;
      panel.toggleAttribute("data-sound-line",active);
      if (active) readout.title="Единиц на линии / всего клеток · угол на экране";
      if (stripButton) {
        stripButton.setAttribute("aria-pressed",String(active));
        stripCenter.hidden=stripMeter.hidden=stripVolume.parentElement.hidden=!active;
        stripVolume.value=volume.value;
      }
      el("one").setAttribute("aria-pressed",String(!active && !five));
      el("five").setAttribute("aria-pressed",String(!active && five));
      el("less").disabled = !shift;
      el("more").disabled = shift === 10;
      if (master) master.gain.setTargetAtTime(+volume.value/100, context.currentTime, .008);
    }

    function change() {
      setup(getField());
      sync();
      save();
      if (lineMode) redraw();
    }

    function failure() {
      enabled = false;
      clear(); sync();
      toggle.title = "Браузер не открыл звук. Нажмите, чтобы повторить.";
    }
    function resume() {
      clearTimeout(suspendTimer);
      if (!enabled) return;
      if (!context) {
        context = new (window.AudioContext || window.webkitAudioContext)();
        master = context.createGain();
        master.connect(context.destination);
        context.addEventListener("statechange", () => { if (context.state !== "running") clear(); });
        sync();
      }
      if (context.state !== "running") context.resume().catch(failure);
    }
    function switchSound(on,asLine) {
      lineMode=on && asLine;
      if (on) {
        try {
          enabled = true;
          toggle.title = "Выключить звук";
          resume();
          setup(getField());
        } catch { failure(); return; }
      } else {
        enabled = false;
        toggle.title = "Звук из битов. Слушать появления единицы в одной или нескольких клетках.";
        clear();
        suspendTimer = setTimeout(() => { if (!enabled && context) context.suspend().catch(() => {}); }, 40);
      }
      sync();
    }
    toggle.addEventListener("click",()=>switchSound(!enabled,false));
    lineButton.addEventListener("click",()=>switchSound(!line.active,true));
    centerButton.addEventListener("click",line.center);
    function bindStrip(rail,button) {
      const commands=rail.querySelector(".rank-commands");
      stripButton=button("♫ Линия","Слушать биты вдоль линии",()=>lineButton.click());
      stripCenter=button("По центру","Вернуть линию в центр поля",line.center);
      stripMeter=document.createElement("output");
      stripMeter.className="rank-mix rank-sound-info";
      stripMeter.title="Единиц / клеток · угол линии";
      const label=document.createElement("label");
      label.className="rank-mix rank-sound-volume";
      stripVolume=volume.cloneNode();
      stripVolume.removeAttribute("id");
      stripVolume.oninput=()=>{volume.value=stripVolume.value;volume.oninput();};
      label.append("♪",stripVolume);
      commands.append(stripButton,stripCenter,stripMeter,label);
      sync();
    }
    for (const input of [col,row]) {
      input.addEventListener("change", change);
      input.addEventListener("keydown", e => { if (e.key === "Enter") input.blur(); });
    }
    el("one").onclick = () => { lineMode=false;five=false;change(); };
    el("five").onclick = () => { lineMode=false;five=true;change(); };
    el("less").onclick = () => { shift--; change(); };
    el("more").onclick = () => { shift++; change(); };
    volume.oninput = () => { sync(); save(); };
    document.addEventListener("visibilitychange", () => { if (enabled) clear(); });
    window.addEventListener("pagehide", () => clear());
    sync();
    function begin() {
      try { resume(); } catch { failure(); return; }
      setup(getField());
    }
    function pause() { clear(true); }
    return {sample,begin,clear,pause,line,bindStrip,prepare:()=>setup(getField()),get enabled(){return enabled;}};
  }
  return {mount};
})();
