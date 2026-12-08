(() => {
  "use strict";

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
})();
