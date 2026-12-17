(() => {
  "use strict";
  const $ = id => document.getElementById(id);
  const stage = $("universalStage"), picker = $("picker"), source = $("source");
  const message = $("error"), status = $("status"), file = $("file");
  let player, loading = false, loaded = false, noticeTimer;
  const ready = new Promise(resolve => {
    stage.addEventListener("load", () => {
      player = stage.contentWindow.RhombScenePlayer;
      if (player) bindDrop(stage.contentDocument);
      resolve(player);
    }, {once:true});
    stage.src = "mayatnik/romb-2.html?player=universal&v=581";
  });
  function notice(text) {
    clearTimeout(noticeTimer);
    status.textContent = text;
    if (text) noticeTimer = setTimeout(() => { status.textContent = ""; }, 5500);
  }
  function showPicker(error = "") {
    message.textContent = error;
    message.hidden = !error;
    $("close").hidden = !loaded;
    if (!picker.open) picker.showModal();
    source.focus();
    source.select();
  }
  function refresh() {
    if (!loaded || !player || loading || document.hidden) return;
    const {rows, frame, target, busy, error} = player.state;
    const label = "N " + rows + " · " + (busy ? "Расчёт " : "Кадр ") + frame +
      (target != null && target !== frame ? " / " + target : "");
    if ($("position").textContent !== label) $("position").textContent = label;
    if (error) status.textContent = error;
    $("edit").disabled = busy;
  }
  async function open(input, address = "") {
    if (loading) return;
    loading = true;
    message.hidden = true;
    $("open").disabled = true;
    for (const button of picker.querySelectorAll("button")) button.disabled = true;
    try {
      if (input instanceof File && !/\.zerkframe$/i.test(input.name)) input = await input.text();
      if (typeof input === "string") {
        input = input.trim();
        if (!input) throw Error("Вставьте ссылку или выберите файл.");
      }
      if (!await ready) throw Error("Не удалось загрузить движок. Обновите страницу.");
      await player.open(input);
      loaded = true;
      document.body.classList.add("loaded");
      // Only the scene fragment belongs in the URL. Never navigate to pasted text.
      const hash = address || (typeof input === "string" && !input.startsWith("{")
        ? input.slice(input.indexOf("#romb=")).trim().split(/[&\s]/)[0] : "");
      try { history.replaceState(null,"",location.pathname + location.search + hash); } catch {}
      source.value = "";
      picker.close();
      notice("");
      player.focus();
    } catch (error) {
      showPicker(error.name === "SyntaxError" ? "Не удалось прочитать данные построения." : error.message);
    } finally {
      loading = false;
      $("open").disabled = false;
      for (const button of picker.querySelectorAll("button")) button.disabled = false;
      refresh();
    }
  }
  function bindDrop(doc) {
    doc.addEventListener("dragover", event => {
      event.preventDefault();
      document.body.classList.add("dragging");
    });
    doc.addEventListener("dragleave", event => {
      if (!event.relatedTarget) document.body.classList.remove("dragging");
    });
    doc.addEventListener("drop", event => {
      event.preventDefault();
      document.body.classList.remove("dragging");
      const data = event.dataTransfer;
      open(data.files[0] || data.getData("text/uri-list") || data.getData("text/plain"));
    });
  }
  bindDrop(document);
  $("open").onclick = () => showPicker();
  $("close").onclick = () => picker.close();
  picker.oncancel = event => { if (!loaded || loading) event.preventDefault(); };
  $("import").onsubmit = event => { event.preventDefault(); open(source.value.trim()); };
  source.onkeydown = event => {
    if (event.key === "Enter" && !event.shiftKey) {
      event.preventDefault();
      open(source.value.trim());
    }
  };
  $("choose").onclick = () => file.click();
  file.onchange = () => {
    const selected = file.files[0];
    file.value = "";
    if (selected) open(selected);
  };
  async function showSample() {
    if (!await ready) return showPicker("Не удалось загрузить движок. Обновите страницу.");
    const sample = stage.contentWindow.MayatnikRhombVideoPresets?.find(p => p.id === "recenter-256-17653");
    if (sample) open(JSON.stringify(sample.scene), "#example");
    else showPicker("Пример временно недоступен.");
  }
  $("sample").onclick = showSample;
  for (const [id, factor] of [["minus",.5],["fit",0],["plus",2]]) {
    $(id).onclick = () => { player?.zoom(factor); player?.focus(); };
  }
  $("edit").onclick = () => {
    if (!player || !loaded) return;
    try { window.open(player.link(), "_blank", "noopener"); }
    catch (error) { notice(error.message); }
  };
  const full = $("full");
  full.hidden = !document.fullscreenEnabled;
  full.onclick = async () => {
    try {
      if (document.fullscreenElement) await document.exitFullscreen();
      else await document.documentElement.requestFullscreen();
    } catch { notice("Полноэкранный режим недоступен."); }
  };
  document.onfullscreenchange = () => {
    full.title = document.fullscreenElement ? "Выйти из полноэкранного режима" : "Во весь экран";
    full.setAttribute("aria-label", full.title);
  };
  document.addEventListener("keydown", event => {
    if (picker.open || !loaded || event.target.closest("button,a,input,textarea")) return;
    if (event.code === "Space" && !event.repeat) { event.preventDefault(); player.play(); }
  });
  function readAddress() {
    if (location.hash === "#example") showSample();
    else if (location.hash.startsWith("#romb=")) open(location.hash);
    else showPicker();
  }
  window.addEventListener("hashchange", readAddress);
  setInterval(refresh, 200);
  readAddress();
})();
