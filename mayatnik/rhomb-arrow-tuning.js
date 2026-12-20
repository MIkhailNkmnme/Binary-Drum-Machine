// Optional live preview. Only the URL of this tab holds the chosen settings.
(() => {
  "use strict";
  function mount(board, defaults, apply) {
    const style = document.createElement("style");
    style.textContent = `
      #romb-tune {position:fixed;z-index:110;right:8px;top:50%;transform:translateY(-50%);
        width:min(254px,calc(100vw - 16px));box-sizing:border-box;max-height:calc(100dvh - 80px);
        overflow:auto;overscroll-behavior:contain;scrollbar-width:thin;pointer-events:auto;
        background:#0e151b;color:#dce9f2;border:1px solid #486270;font:12px/1.4 monospace;
        text-align:left;user-select:none;--edge:#85e4e7}
      .romb-zen:not(.romb-zen-controls) #romb-tune {display:none}
      #romb-tune:not([open]) {width:120px}
      #romb-tune summary {position:sticky;top:0;z-index:1;padding:6px 10px;cursor:pointer;
        color:var(--edge);background:#1b2430}
      #romb-tune fieldset {display:grid;gap:2px;border:0;border-top:1px solid #385667;
        min-width:0;margin:8px 6px;padding:3px 2px}
      #romb-tune legend {padding:0 5px;color:var(--edge);font:inherit}
      #romb-tune label {display:grid;grid-template-columns:9ch 1fr 4ch;align-items:center;gap:5px}
      #romb-tune output {text-align:right;color:#fff}
      #romb-tune input {box-sizing:border-box;width:100%;min-width:0;height:26px;margin:0;
        accent-color:var(--edge);cursor:pointer;touch-action:pan-y}
      #romb-tune footer {display:flex;justify-content:center;gap:6px;padding:0 3px 6px}
      #romb-tune button {width:120px;height:24px;box-sizing:border-box;position:relative;isolation:isolate;
        border:0;padding:0;background:#476271;color:inherit;font:inherit;cursor:pointer;
        clip-path:polygon(12px 0,calc(100% - 12px) 0,100% 50%,calc(100% - 12px) 100%,12px 100%,0 50%)}
      #romb-tune button::before {content:"";position:absolute;z-index:-1;inset:1px;clip-path:inherit;
        background:radial-gradient(ellipse,#10151e,#344351)}
      #romb-tune button:is(:hover,:focus-visible,:active) {background:var(--edge)}
      #romb-tune button:active::before {inset:3px}
      #romb-tune small {display:block;padding:0 8px 6px;color:#adbfca;font-size:11px}
      #romb-field-actions[data-preview="sides-hover"] [data-lower-zone="back"] {--romb-side-fill:var(--romb-tint-sides-hover)}
      #romb-field-actions[data-preview="sides-press"] [data-lower-zone="back"] {--romb-side-fill:var(--romb-tint-sides-press)}
      #romb-field-actions[data-preview="play-hover"] .romb-field-action-zone {--romb-zone-fill:var(--romb-tint-play-hover)}
      @media(pointer:coarse){#romb-tune button,#romb-tune input{height:34px}}
    `;
    document.head.append(style);
    const panel = document.createElement("details");
    panel.id = "romb-tune";
    panel.open = true;
    panel.innerHTML = '<summary>Стрелки</summary>';
    const controls = new Map();
    const params = new URLSearchParams(location.search);
    const prefix = "arrow-";
    function group(title, rows) {
      const section = document.createElement("fieldset");
      const name = document.createElement("legend");
      name.textContent = title;
      section.append(name);
      for (const [key, label, hint, min=0, max=100] of rows) {
        const row = document.createElement("label");
        row.title = hint;
        const slider = document.createElement("input");
        slider.type = "range";
        slider.name = key;
        slider.min = min;
        slider.max = max;
        slider.step = 1;
        slider.setAttribute("aria-label",title + " · " + label);
        const saved = params.get(prefix + key);
        slider.value = saved && /^\d+$/.test(saved) ? saved : defaults[key];
        const output = document.createElement("output");
        controls.set(key, {slider, output});
        row.append(label,slider,output);
        section.append(row);
      }
      panel.append(section);
    }
    group("Стрелки · 45°", [
      ["contrast","Контраст","0 % сливает стрелку с областью, 100 % полностью вырезает её"],
      ["thickness","Толщина","Ширина торца стрелки в процентах от высоты ромба",3,28],
      ["gap","Отступ","Расстояние от ромба в пределах свободного места"]
    ]);
    group("Боковые области", [
      ["sides","Фон","Плотность заливки в покое"],
      ["sides-hover","Наведение","Плотность заливки под курсором"],
      ["sides-press","Нажатие","Плотность заливки при нажатии"]
    ]);
    group("Ромбы плея", [
      ["play","Фон","Плотность заливки ромбов в покое"],
      ["play-hover","Наведение","Плотность заливки ромба под курсором"]
    ]);
    const footer = document.createElement("footer");
    const message = document.createElement("small");
    message.setAttribute("role","status");
    const reset = document.createElement("button"), copy = document.createElement("button");
    reset.type = copy.type = "button";
    reset.textContent = "Сброс";
    reset.title = "Вернуть исходный вид стрелок и областей";
    copy.textContent = "Ссылка";
    copy.title = "Скопировать ссылку с выбранными значениями";
    footer.append(reset,copy);
    panel.append(footer,message);
    board.append(panel);
    const actions = document.getElementById("romb-field-actions");
    let previewTimer;
    function preview(event) {
      const values = {};
      for (const [key,{slider,output}] of controls) {
        values[key] = slider.valueAsNumber;
        const text = slider.value + "%";
        if (output.value !== text) output.value = text;
      }
      apply(values);
      clearTimeout(previewTimer);
      delete actions.dataset.preview;
      const key = event?.target.name;
      if (["sides-hover","sides-press","play-hover"].includes(key)) {
        actions.dataset.preview = key;
        previewTimer = setTimeout(() => { delete actions.dataset.preview; }, 1200);
      }
      message.textContent = "«Ссылка» копирует адрес с настройками.";
    }
    function updateAddress() {
      const url = new URL(location.href);
      for (const [key,{slider}] of controls) {
        if (slider.valueAsNumber === defaults[key]) url.searchParams.delete(prefix + key);
        else url.searchParams.set(prefix + key, slider.value);
      }
      history.replaceState(history.state,"",url);
    }
    panel.addEventListener("input", preview);
    panel.addEventListener("change", updateAddress);
    reset.onclick = () => {
      for (const [key,{slider}] of controls) slider.value = defaults[key];
      preview();
      updateAddress();
    };
    copy.onclick = async () => {
      updateAddress();
      try {
        await navigator.clipboard.writeText(location.href);
        message.textContent = "Ссылка скопирована.";
      } catch {
        window.prompt("Скопируйте ссылку с настройками", location.href);
      }
    };
    preview();
  }
  window.RhombArrowTuning = {mount};
})();
