"use strict";
// Use Romb-2's controls and branded scrubber. The simulation only provides
// a frame number, a draw callback and the number of subframes in a step.
window.mountSalutTransport = function ({ root, state, save, render, subframes }) {
  const ui = RhombTransport,
    $ = (id) => document.getElementById("romb-" + id);
  const byId = (id) => document.getElementById(id);
  let last = SalutField.lastFrame(state);
  root.insertAdjacentHTML("beforeend", SalutUI.transport);
  const play = $("play"),
    slider = $("frame-slider"),
    speed = $("speed"),
    rate = $("speed-value");
  const input = $("step-size"),
    minus = $("step-minus"),
    plus = $("step-plus");
  const back = $("step-back"),
    next = $("step"),
    reset = $("reset");
  let at = 0,
    sub = 0,
    playing = false,
    adjacent = null,
    manualPair = null,
    request = 0,
    deadline = 0;
  let invert = 0,
    auto = false,
    channels = { bits: false, paint: false };
  const num = $("strobe-numerator"),
    den = $("strobe-denominator");
  const press = (el, on) => el.setAttribute("aria-pressed", String(!!on));
  const clamp = (v, max) => Math.max(1, Math.min(max, Math.round(+v) || 1));
  function choose() {
    if (!channels.bits && !channels.paint) channels.bits = true;
  }
  const strobe = ui.mountStrobe({
    root: document,
    byId,
    draftTwo: true,
    manual() {
      choose();
      auto = false;
      invert = invert >= 1 ? 0 : 1;
      refresh();
    },
    auto() {
      choose();
      auto = !auto;
      invert = 0;
      refresh();
    },
  });
  for (const key of Object.keys(channels)) {
    strobe.controls.querySelector("#romb-strobe-" + key).onclick = () => {
      channels[key] = !channels[key];
      if (!channels.bits && !channels.paint) {
        auto = false;
        invert = 0;
      }
      refresh();
    };
  }
  for (const field of [num, den]) {
    field.oninput = () =>
      $("strobe-frequency").style.setProperty(
        "--romb-strobe-digits",
        Math.max(1, num.value.length, den.value.length),
      );
    field.onchange = () => {
      field.value = clamp(field.value, 9999);
      invert = 0;
      refresh();
    };
  }
  den.parentElement.title = "Число показанных кадров на заданное число смен";
  function pair(n) {
    if (SalutField.isStream(state)) return [at, at + n];
    return at === last ? [Math.max(0, at - n), at] : [at, Math.min(last, at + n)];
  }
  function stepAdjacent() {
    const frames = manualPair?.includes(at) ? manualPair : pair(state.step);
    seek(at === frames[0] ? frames[1] : frames[0]);
    manualPair = frames;
  }
  function toggleAdjacent() {
    if (adjacent) {
      pause();
      return;
    }
    sub = 0;
    adjacent = pair(1);
    manualPair = null;
    run();
  }
  ui.mountStepEditor(
    input,
    minus,
    plus,
    true,
    () => state.step,
    () => last,
  );
  input.oninput = () => input.style.setProperty("--romb-step-digits", input.value.length || 1);
  input.onchange = () => {
    state.step = clamp(input.value, last);
    input.value = state.step;
    manualPair = null;
    save();
    sync();
  };
  input.onkeydown = (e) => {
    if (e.key === "Enter") input.blur();
  };
  ui.bindSpeed(speed, rate, true);
  const controls = ui.mountControls({
    byId,
    draftTwo: true,
    modern: true,
    stepRow: (dir) => step(dir),
    toggleAdjacent,
    stepAdjacent,
  });
  slider.max = last;
  slider.value = 0;
  slider.setAttribute("aria-label", "Кадр Салюта");
  const present = ui.mountBrand({
    host: root,
    byId,
    draftTwo: true,
    branded: true,
    controls,
    mountStrobeShortcuts: () => strobe.controls,
    getFrames: () => ({ actual: at, target: at }),
    syncFrameSlider: sync,
  });
  $("frame").hidden = true;
  controls.playSteps.setAttribute("aria-label", "Шаг по кадрам");
  for (const [dir, button] of controls.playStepButtons) {
    button.title = dir < 0 ? "Шаг назад" : "Шаг вперёд";
    button.setAttribute("aria-label", button.title);
  }
  const loop = $("adjacent-loop"),
    count = rate.appendChild(document.createElement("span"));
  const zones = root.querySelectorAll(".romb-brand-label,.romb-frame-zone");
  const track = $("frame-control");
  $("brand-target-frame").title = "Потяните номер кадра для перемотки";
  function syncSpeed() {
    const n = +speed.value,
      ms = ui.delayAt(n),
      progress = n === 117 ? 100 : (92 * n) / 116;
    root.classList.toggle("romb-speed-unlimited", n === 117);
    count.textContent =
      n === 117
        ? "макс."
        : n === 116
          ? "экран"
          : (1000 / ms).toLocaleString("ru", { maximumFractionDigits: 1 });
    rate.title = speed.title =
      n === 117 ? "Максимальная скорость" : n === 116 ? "В темпе экрана" : count.textContent + " кадр/с";
    speed.setAttribute("aria-valuetext", speed.title);
    const w = speed.clientWidth;
    speed.style.setProperty(
      "--speed-thumb-shift",
      (progress / 100 - n / 117) * Math.max(0, w - ui.hubSliderThumbWidth) + "px",
    );
    rate.style.left = ui.syncSliderOutline(controls.speedDecoration, w, progress) + "px";
    controls.speedDecoration.track.style.setProperty("--speed-progress", progress + "%");
  }
  speed.oninput = () => {
    state.speed = +speed.value;
    deadline = 0;
    syncSpeed();
    save();
  };
  speed.value = state.speed;
  new ResizeObserver(syncSpeed).observe(speed);
  function sync() {
    // Keep the range stable while scrubbing backwards through a stream.
    const limit = SalutField.lastFrame(state, SalutField.isStream(state) && at ? Math.max(last, at) : at);
    if (last !== limit) {
      const expanding = SalutField.isStream(state) && at > last;
      last = limit;
      slider.max = last;
      at = SalutField.wrap(at, state);
      state.step = clamp(state.step, last);
      if (!expanding) adjacent = manualPair = null;
      save();
    }
    slider.value = at;
    slider.setAttribute("aria-valuetext", "Кадр " + at + (SalutField.isStream(state) ? "" : " из " + last));
    const x = track.offsetLeft + ui.sliderThumbX(slider.clientWidth, (100 * at) / last);
    present(x, x);
    if (document.activeElement !== input) input.value = state.step;
    input.oninput();
    input.setAttribute("aria-valuemax", last);
    input.setAttribute("aria-valuenow", state.step);
    minus.disabled = state.step <= 1;
    plus.disabled = state.step >= last;
    back.disabled = at === 0;
    for (const el of zones) el.disabled = el.dataset.direction === "back" && back.disabled;
    for (const [, button, source] of controls.playStepButtons) button.disabled = source.disabled;
    const fieldPlay = root.querySelector('[data-romb-field-action="play"]');
    press(fieldPlay, playing);
    fieldPlay.setAttribute("aria-label", playing ? "Пауза" : "Пуск");
    press(play, playing);
    play.title = playing ? "Пауза" : "Пуск";
    play.setAttribute("aria-label", play.title);
    press(loop, adjacent);
    loop.title = adjacent ? "Остановить чередование" : "Чередовать соседние кадры";
    loop.setAttribute("aria-label", loop.title);
    for (const key of Object.keys(channels)) press($("strobe-" + key), channels[key]);
    press(strobe.strobeManualButton, !auto && invert >= 1);
    press(strobe.strobeAutoButton, auto);
    root.toggleAttribute("data-romb-strobe-active", channels.bits || channels.paint);
    root.toggleAttribute("data-romb-strobe-inverted", invert >= 1);
  }
  function refresh(moved = false) {
    if (sub >= subframes()) sub = 0;
    if (moved && auto) invert = (invert + clamp(num.value, 9999) / clamp(den.value, 9999)) % 2;
    sync();
    render(at, sub, invert >= 1 ? channels : {}, moved);
  }
  function pause() {
    playing = false;
    adjacent = null;
    deadline = 0;
    cancelAnimationFrame(request);
    request = 0;
    sync();
  }
  function seek(n) {
    pause();
    manualPair = null;
    sub = 0;
    const before = at;
    at = Math.max(0, SalutField.isStream(state) ? n : Math.min(last, n));
    refresh(at !== before);
  }
  function step(dir) {
    const next = at + dir * state.step;
    seek(SalutField.wrap(next, state));
  }
  function tick(now) {
    if (!playing || document.hidden) return;
    if (now >= deadline) {
      if (adjacent) at = at === adjacent[0] ? adjacent[1] : adjacent[0];
      else if (++sub >= subframes()) {
        sub = 0;
        const passes = +speed.value === 117 ? 4 : 1;
        at = SalutField.wrap(at + state.step * passes, state);
      }
      refresh(true);
      deadline = now + ui.delayAt(+speed.value);
    }
    request = requestAnimationFrame(tick);
  }
  function run(wait = 0) {
    playing = true;
    deadline = performance.now() + wait;
    sync();
    cancelAnimationFrame(request);
    if (!document.hidden) request = requestAnimationFrame(tick);
  }
  function toggle() {
    if (playing) pause();
    else {
      manualPair = null;
      run();
    }
  }
  play.onclick = toggle;
  back.onclick = () => step(-1);
  next.onclick = () => step(1);
  reset.onclick = () => {
    auto = false;
    invert = 0;
    seek(0);
  };
  slider.oninput = () => seek(+slider.value);
  document.addEventListener("visibilitychange", () => {
    if (document.hidden) cancelAnimationFrame(request);
    else if (playing) run();
  });
  syncSpeed();
  sync();
  return {
    refresh,
    seek,
    step,
    toggle,
    run,
    pause,
    get playing() {
      return playing;
    },
    get frame() {
      return at;
    },
  };
};
