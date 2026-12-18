"use strict";
window.SalutSound = (() => {
  const tracks = [
    ["waves", "Волны"],
    ["meetings", "Столкновения"],
    ["bounces", "Отскоки"],
  ];
  const defaults = {
    wavesOn: true, wavesLevel: 100,
    meetingsOn: false, meetingsLevel: 80,
    bouncesOn: false, bouncesLevel: 70,
  };

  // Both live and auditioned sounds use the actual uncoloured frame.
  function synthesize(audio, out, track, f, centered, delay) {
    if (!f.at) return;
    const now = audio.currentTime;
    function tone(hz, volume, decay, endHz = hz, pan = 0) {
      if (!volume || hz >= audio.sampleRate / 2) return;
      const osc = audio.createOscillator(), gain = audio.createGain();
      osc.frequency.setValueAtTime(hz, now);
      if (endHz !== hz) osc.frequency.exponentialRampToValueAtTime(endHz, now + decay * 0.7);
      gain.gain.setValueAtTime(0, now);
      gain.gain.linearRampToValueAtTime(volume, now + (track === "waves" ? 0.006 : 0.002));
      gain.gain.exponentialRampToValueAtTime(0.00001, now + decay);
      osc.connect(gain);
      const stereo = pan && audio.createStereoPanner ? audio.createStereoPanner() : null;
      if (stereo) {
        stereo.pan.value = pan;
        gain.connect(stereo).connect(out);
      } else gain.connect(out);
      osc.onended = () => {
        osc.disconnect();
        gain.disconnect();
        stereo?.disconnect();
      };
      osc.start(now);
      osc.stop(now + decay);
    }
    if (track === "waves") {
      // Preserve the three original partials and their envelope.
      const decay = Math.max(0.04, Math.min(0.36, delay * 0.0016));
      // Cancelled rows have no voice. In a continuous launch they would
      // otherwise divide one surviving tone by the entire wave count.
      const voices = f.everyStep ? f.hits.filter(Boolean).length : f.rows.length;
      f.rows.forEach((row, k) => {
        if (f.stream && !f.hits[k]) return;
        const pitch = 110 * 2 ** (2 * (f.H - 1 - row) / (f.H - 1));
        const density = f.hits[k] / (centered || f.stream ? f.W : Math.ceil(f.W / f.rows.length));
        tone(pitch, 0.035 / voices, decay);
        tone(2 * pitch, 0.018 * density / voices, decay);
        tone(3 * pitch, 0.008 / voices, decay);
      });
      return;
    }

    // Cluster simultaneous impacts by side to bound the number of voices.
    const events = f[track];
    if (!events?.length) return;
    const sides = [{ n: 0, x: 0, y: 0 }, { n: 0, x: 0, y: 0 }];
    for (const i of events) {
      const x = i % f.W;
      const side = sides[Number(x >= f.W / 2)];
      side.n++;
      side.x += x;
      side.y += Math.floor(i / f.W);
    }
    for (const { n, x, y } of sides) {
      if (!n) continue;
      const altitude = 1 - y / n / (f.H - 1);
      const pan = 0.8 * (2 * x / n / (f.W - 1) - 1);
      const strength = Math.min(1.6, Math.sqrt(n)) * n / events.length;
      if (track === "meetings") {
        const pitch = 196 * 2 ** altitude;
        tone(pitch, 0.095 * strength, 0.125, pitch / 3, pan);
        tone(pitch * 2, 0.025 * strength, 0.04, pitch, pan);
      } else {
        const pitch = 880 * 2 ** altitude;
        tone(pitch, 0.045 * strength, 0.16, pitch, pan);
        tone(pitch * 2.5, 0.013 * strength, 0.06, pitch * 2.5, pan);
      }
    }
  }

  function mount({ state, save, press, player }) {
    const $ = (id) => document.getElementById(id);
    const panel = $("mixer"), note = $("mix-note");
    let audio, enabled = false, solo = "", examples;
    const channels = new Map();
    const audible = id => solo ? solo === id : state[id + "On"];
    const level = id => state[id + "Level"] / 100;
    function sync() {
      press($("sound"), enabled);
      press($("mix-power"), enabled);
      $("mix-power").firstElementChild.textContent = enabled ? "♫ Звук вкл." : "♫ Звук выкл.";
      $("mix-play").firstElementChild.textContent = player().playing ? "Ⅱ Пауза" : "▶ Пуск";
      for (const [id, c] of channels) {
        press(c.toggle, state[id + "On"]);
        press(c.only, solo === id);
        c.row.classList.toggle("muted", !audible(id));
        c.slider.value = state[id + "Level"];
        c.value.textContent = c.slider.value + "%";
        c.slider.style.setProperty("--level", c.value.textContent);
        if (c.out) {
          const gain = enabled && audible(id) ? level(id) : 0;
          c.out.gain.setTargetAtTime(gain, audio.currentTime, 0.004);
        }
      }
      note.textContent = state.collision === "split" && state.lattice
        ? state.everyStep
          ? "Новая волна на каждом шаге. Первые столкновения на шаге 2."
          : "Столкновения и отскоки слышны после первого подъёма."
        : "Для столкновений включите «1 + 1 → 0» или «Диагонали». Для отскоков нужны «Диагонали» и «Пустоты».";
    }
    async function start() {
      try {
        if (!audio) {
          audio = new AudioContext();
          for (const c of channels.values()) {
            c.out = audio.createGain();
            c.out.gain.value = 0;
            c.out.connect(audio.destination);
          }
        }
        await audio.resume();
        return true;
      } catch {
        note.textContent = $("sound").title = "Звук недоступен в этом браузере";
        return false;
      }
    }
    function activity(f) {
      $("mix-frame").textContent = "Шаг " + f.at;
      for (const [id, c] of channels) {
        const n = id === "waves" ? f.rows.length : (f[id]?.length ?? 0);
        c.count.textContent = n;
        c.count.classList.toggle("active", n > 0);
      }
    }
    function step(f) {
      if (panel.open) activity(f);
      if (!enabled || !f.at || document.hidden) return;
      for (const [id, c] of channels) {
        if (audible(id) && level(id))
          synthesize(audio, c.out, id, f, state.centered, RhombTransport.delayAt(state.speed));
      }
    }
    async function power() {
      if (!enabled && !(await start())) return;
      enabled = !enabled;
      sync();
      if (enabled) step(SalutField.frame(player().frame, state));
    }
    $("sound").onclick = $("mix-power").onclick = power;
    $("open-mixer").onclick = () => {
      sync();
      activity(SalutField.frame(player().frame, state));
      panel.showModal();
    };
    $("mix-play").onclick = async () => {
      if (!player().playing && !enabled && !(await start())) return;
      if (!player().playing) enabled = true;
      player().toggle();
      sync();
    };
    $("mix-all").onclick = async () => {
      if (!(await start())) return;
      enabled = true;
      solo = "";
      for (const [id] of tracks) state[id + "On"] = true;
      sync();
      save();
    };
    $("mix-reset").onclick = () => {
      Object.assign(state, defaults);
      solo = "";
      sync();
      save();
    };
    for (const [id, name] of tracks) {
      const row = document.createElement("div");
      row.className = "mix-track";
      row.id = "mix-" + id;
      row.innerHTML = `
        <button class="gz-hx mix-toggle" title="Включить или выключить дорожку"><span>${name}</span></button>
        <span class="mix-count" title="Количество на этом шаге"></span>
        <label><input type="range" min="0" max="100" aria-label="Громкость · ${name}"><output></output></label>
        <div class="mix-pair">
          <button class="gz-hx mix-solo" aria-label="Соло · ${name}" title="Слушать только эту дорожку. Повторное нажатие вернёт остальные"><span>Соло</span></button>
          <button class="gz-hx mix-test" aria-label="Проба · ${name}" title="Послушать пример без перемотки поля"><span>Проба</span></button>
        </div>`;
      $("mix-tracks").append(row);
      const [toggle, only, test] = row.querySelectorAll("button");
      const slider = row.querySelector("input"), value = row.querySelector("output");
      channels.set(id, { row, toggle, only, slider, value, count: row.querySelector(".mix-count") });
      slider.value = state[id + "Level"];
      state[id + "Level"] = +slider.value;
      slider.oninput = () => {
        state[id + "Level"] = +slider.value;
        sync();
        save();
      };
      toggle.onclick = async () => {
        const on = !state[id + "On"];
        if (on && !(await start())) return;
        if (on) enabled = true;
        solo = "";
        state[id + "On"] = on;
        sync();
        save();
      };
      only.onclick = async () => {
        if (!(await start())) return;
        enabled = true;
        solo = solo === id ? "" : id;
        sync();
      };
      test.onclick = async () => {
        if (!(await start())) return;
        if (!level(id)) {
          note.textContent = name + " · громкость 0%. Поднимите ползунок для пробы.";
          return;
        }
        if (examples?.waves.H !== SalutField.N) {
          const field = { lattice: true, duet: false };
          const frames = Array.from({ length: SalutField.period + 1 }, (_, i) => SalutField.frame(i, field));
          examples = SalutWaves.examples(frames);
        }
        const preview = audio.createGain();
        preview.gain.value = level(id);
        preview.connect(audio.destination);
        synthesize(audio, preview, id, examples[id], false, 180);
        setTimeout(() => preview.disconnect(), 400);
        note.textContent = name + " · проба из «Диагоналей», шаг " + examples[id].at + ".";
      };
    }
    press($("sound"), false);
    return { step };
  }
  return { defaults, mount, synthesize };
})();
