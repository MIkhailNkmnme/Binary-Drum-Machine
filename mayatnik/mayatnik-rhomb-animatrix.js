(() => {
  "use strict";

  if (document.documentElement.classList.contains("romb-draft-two")) {
    window.MayatnikRhombAnimatrix = {mount: mountFieldWave};
    return;
  }

  const core = window.MayatnikAnimatrixCore;
  const source = window.MayatnikAnimatrixSource;
  const get = name => document.getElementById(`romb-animatrix-${name}`);
  const dialog = get("dialog");
  const canvas = get("canvas");
  const context = canvas.getContext("2d");
  const pass = get("pass");
  const row = get("row");
  const readout = get("readout");
  const period = get("period");
  const play = get("play");
  const playLabel = play.querySelector(".gz-nm");
  const back = get("back");
  const cycle = get("cycle");
  const height = canvas.height;
  const width = canvas.width;
  const cycleLength = 128;
  const image = context.createImageData(width, height);
  const colours = [[11, 22, 32, 255], [233, 189, 116, 255], [115, 222, 236, 255]];

  let field;
  let cycleStart = 65;
  let timer = null;

  function render() {
    const selectedRow = Math.min(height, Math.max(1, Math.trunc(row.valueAsNumber) || 1));
    let zeroes = 0;
    for (let i = 0; i < field.bits.length; i++) {
      const symbol = field.present[i] ? 1 + field.bits[i] : 0;
      if (symbol === 1) zeroes++;
      image.data.set(colours[symbol], 4 * i);
    }
    context.putImageData(image, 0, 0);
    context.fillStyle = "rgba(255, 255, 255, .2)";
    context.fillRect(0, selectedRow - 1, width, 1);

    const frame = field.stepCount;
    const end = cycleStart + cycleLength;
    const phase = frame < cycleStart ? "разгон" : frame === end ? `повтор прохода ${cycleStart}` : "цикл 128";
    pass.value = frame;
    readout.textContent = `${frame} / ${end} · нулей ${zeroes} · ${phase}`;
    period.textContent = `Период в цикле — ${2 ** Math.ceil(Math.log2(selectedRow))}`;
    back.disabled = frame === 0;
  }

  function go(frame) {
    if (frame < field.stepCount) core.seek(field, frame);
    else if (frame > field.stepCount) core.advance(field, frame - field.stepCount);
    render();
  }

  function step() {
    const frame = field.stepCount;
    // The final frame already displays the first phase of the clean cycle.
    go(frame === cycleStart + cycleLength ? cycleStart + 1 : frame + 1);
  }

  function syncPlayback() {
    const playing = timer !== null;
    play.setAttribute("aria-pressed", String(playing));
    playLabel.textContent = playing ? "Пауза" : "Пуск";
  }

  function stop() {
    if (timer === null) return;
    clearInterval(timer);
    timer = null;
    syncPlayback();
  }

  for (const button of document.querySelectorAll("[data-romb-animatrix]")) {
    button.addEventListener("click", () => {
      const pure = button.dataset.rombAnimatrix === "pure";
      const seed = source.decode(source.demo(height, "clean", "codeWave"));
      if (pure) seed.bits.set(seed.present);
      stop();
      field = core.create(seed, {algorithm: "codeWave"});
      cycleStart = pure ? 0 : 65;
      cycle.hidden = pure;
      pass.max = cycleStart + cycleLength;
      render();
      dialog.showModal();
    });
  }

  play.addEventListener("click", () => {
    if (timer !== null) {
      stop();
      return;
    }
    timer = setInterval(step, 350);
    syncPlayback();
  });
  get("next").addEventListener("click", () => { stop(); step(); });
  back.addEventListener("click", () => { stop(); go(field.stepCount - 1); });
  cycle.addEventListener("click", () => { stop(); go(cycleStart); });
  get("reset").addEventListener("click", () => { stop(); go(0); });
  pass.addEventListener("input", () => { stop(); go(pass.valueAsNumber); });
  row.addEventListener("input", render);
  row.addEventListener("change", () => {
    row.value = Math.min(height, Math.max(1, Math.trunc(row.valueAsNumber) || 1));
    render();
  });
  canvas.addEventListener("click", event => {
    const rect = canvas.getBoundingClientRect();
    row.value = Math.min(height, Math.max(1, Math.floor((event.clientY - rect.top) * height / rect.height) + 1));
    render();
  });
  dialog.addEventListener("keydown", event => event.stopPropagation());
  dialog.addEventListener("close", stop);
  window.addEventListener("pagehide", stop);

  function mountFieldWave(root, host) {
    const get = name => root.querySelector(`#romb-wave-${name}`);
    const starts = [...root.querySelectorAll("[data-romb-wave-start]")];
    const transport = get("transport");
    const status = get("status");
    const play = get("play");
    const label = play.querySelector(".gz-nm");
    let field, values, mode, firstRow, pass, timer = null;

    function render(zeroes) {
      const period = 2 ** Math.ceil(Math.log2(Math.max(1, field.H - firstRow)));
      const suffix = zeroes ? `нулей ${zeroes}` : `период ${period}`;
      status.textContent = `Проход ${pass} · ${suffix}`;
      host.redraw();
    }

    function rewind() {
      values.set(field.val);
      let first = values.length, zeroes = 0;
      for (let i = 0; i < values.length; i++) {
        if (values[i] < 0) continue;
        if (first === values.length) first = i;
        if (values[i] !== 0) continue;
        if (mode === "pure") values[i] = 1;
        else zeroes++;
      }
      firstRow = Math.floor(first / field.W);
      pass = 0;
      render(zeroes);
    }

    function step() {
      const {W} = field;
      // Use the same downward, in-place Code wave on the Pendulum's packed
      // symbols. Negative is a blank; an explicit zero participates in XOR.
      const first = firstRow * W;
      const nextRow = first + W;
      const firstEnd = Math.min(nextRow, values.length);
      let zeroes = 0;
      for (let i = first; i < firstEnd; i++) {
        if (values[i] === 0) zeroes++;
      }
      for (let i = nextRow; i < values.length; i++) {
        const above = values[i - W];
        if (above >= 0) values[i] = above === values[i] ? -1 : above;
        if (values[i] === 0) zeroes++;
      }
      pass++;
      render(zeroes);
    }

    function syncPlay() {
      play.setAttribute("aria-pressed", String(timer !== null));
      label.textContent = timer === null ? "Пуск" : "Пауза";
    }

    function stopPlayback() {
      if (timer === null) return;
      clearInterval(timer);
      timer = null;
      syncPlay();
    }

    function close(restoreFocus = false) {
      if (!values) return;
      stopPlayback();
      const previous = starts.find(button => button.dataset.rombWaveStart === mode);
      values = field = mode = null;
      transport.hidden = status.hidden = true;
      for (const button of starts) button.setAttribute("aria-pressed", "false");
      host.setActive(false);
      host.redraw();
      if (restoreFocus) previous?.focus({preventScroll: true});
    }

    for (const button of starts) button.addEventListener("click", () => {
      const captured = host.capture();
      if (typeof captured === "string") {
        status.hidden = false;
        status.textContent = captured;
        return;
      }
      stopPlayback();
      field = captured;
      if (values?.length !== field.val.length) values = new Int8Array(field.val.length);
      mode = button.dataset.rombWaveStart;
      for (const item of starts) item.setAttribute("aria-pressed", String(item === button));
      transport.hidden = status.hidden = false;
      host.setActive(true);
      rewind();
    });
    play.addEventListener("click", () => {
      if (timer !== null) stopPlayback();
      else {
        timer = setInterval(step, 350);
        syncPlay();
      }
    });
    get("step").addEventListener("click", () => { stopPlayback(); step(); });
    get("reset").addEventListener("click", () => { stopPlayback(); rewind(); });
    get("close").addEventListener("click", () => close(true));
    window.addEventListener("pagehide", stopPlayback);
    return {get values() { return values; }, close};
  }
})();
