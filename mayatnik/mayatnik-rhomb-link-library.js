/* Local collection of share URLs. Opener, TXT import and paste use the same scene reader. */
(() => {
  "use strict";
  const dbName = "zerkalius-rhomb-links";
  let connection;

  function database() {
    if (!connection) {
      connection = new Promise((resolve,reject) => {
        const request = indexedDB.open(dbName,1);
        request.onupgradeneeded = () => request.result.createObjectStore("links",{keyPath:"url"});
        request.onsuccess = () => {
          const db = request.result;
          db.onversionchange = () => { db.close(); connection = null; };
          resolve(db);
        };
        request.onerror = () => reject(request.error);
        request.onblocked = () => reject(new Error("Библиотека занята в другой вкладке."));
      }).catch(error => { connection = null; throw error; });
    }
    return connection;
  }

  async function transact(mode, run) {
    const db = await database();
    return new Promise((resolve,reject) => {
      const tx = db.transaction("links",mode);
      let result;
      tx.oncomplete = () => resolve(result);
      tx.onabort = () => reject(tx.error || new Error("Запись прервана."));
      run(tx.objectStore("links"), value => { result = value; });
    });
  }

  function mount({trigger,readScene,copy,limit}) {
    const dialog = document.createElement("dialog");
    dialog.id = "romb-links-dialog";
    dialog.className = "rhomb-library romb-links";
    dialog.setAttribute("aria-labelledby","romb-links-title");
    dialog.innerHTML = `
      <div class="rhomb-library__head"><h2 class="rhomb-library__title" id="romb-links-title">Библиотека · Ссылки</h2></div>
      <p class="romb-links__note">Кнопка «Ссылка» сохраняет построения в этом браузере. Открытие записи создаёт новую вкладку.</p>
      <form class="romb-links__form">
        <label for="romb-links-input">Добавить ссылку Маятника</label>
        <input type="text" id="romb-links-input" placeholder="Вставьте ссылку с #romb=…" autocomplete="off" spellcheck="false" required>
        <div class="rhomb-library__actions"></div>
        <input type="file" accept=".txt,text/plain" multiple hidden>
      </form>
      <div role="status" class="rhomb-library__status"></div>
      <div class="romb-links__head"><strong></strong><input type="search" placeholder="Название или кадр" aria-label="Поиск по названию или номеру кадра"></div>
      <div class="rhomb-library__list" aria-label="Сохранённые ссылки"></div>`;
    const form = dialog.querySelector("form"), input = form.querySelector("input[type=text]");
    const file = form.querySelector("input[type=file]"), search = dialog.querySelector("input[type=search]");
    const list = dialog.querySelector(".rhomb-library__list"), status = dialog.querySelector("[role=status]");
    const counter = dialog.querySelector("strong"), badge = trigger.querySelector("[data-link-count]");
    let records = [], revision = 0, busy = false, channel;
    try { channel = new BroadcastChannel(dbName); } catch { /* Also refresh on open. */ }

    function button(text, title, action) {
      const el = document.createElement("button"), caption = document.createElement("span");
      el.type = "button";
      el.className = "gz-hx";
      el.title = title;
      el.setAttribute("aria-label",title);
      caption.className = "gz-nm";
      caption.textContent = text;
      el.append(caption);
      if (action) el.addEventListener("click",action);
      return el;
    }

    function report(message,error = false) {
      status.textContent = message;
      status.toggleAttribute("data-error",error);
    }

    function address(value) {
      const raw = value.trim();
      if (!raw || raw.length > limit + 2048) throw Error("Проверьте длину ссылки.");
      const url = new URL(raw,location.href);
      const code = new URLSearchParams(url.hash.slice(1)).get("romb");
      const allowed = url.origin === location.origin || url.origin === "https://1001100.online";
      if (!allowed || !["https:","http:"].includes(url.protocol) || url.username || url.password ||
          !/^\/mayatnik\/romb(?:-2)?\.html$/.test(url.pathname) || !code || !/^[\w-]+$/.test(code)) {
        throw Error("Нужна ссылка Ромбового Маятника с #romb=.");
      }
      // Only the scene travels with a saved link, never unrelated query or hash commands.
      return url.origin + url.pathname + "#romb=" + code;
    }

    function parse(value) {
      const url = address(value);
      const scene = readScene(url.slice(url.indexOf("#")));
      const {frame,lap,settings,animatrix} = scene;
      const kind = animatrix ? "Аниматрица" : settings.rhombBuilder ? "Конструктор" : "Маятник";
      const name = kind + " · кадр " + frame + (animatrix ? " · проход " + animatrix.pass : "");
      const info = [url.includes("/romb-2.html#") ? "Ромб 2" : "Ромб",
        Number.isSafeInteger(settings.rows) ? "N " + settings.rows : "",
        lap ? "круг " + lap : ""].filter(Boolean).join(" · ");
      return {url,name,original:name,info,at:Date.now()};
    }

    function showCount(n) {
      badge.textContent = n ? String(n) : "";
      trigger.setAttribute("aria-label","Библиотека ссылок на построения. Сохранено " + n);
    }

    async function refresh() {
      const request = ++revision;
      const visible = dialog.open;
      try {
        const result = await transact("readonly",(store,done) => {
          const read = visible ? store.getAll() : store.count();
          read.onsuccess = () => done(read.result);
        });
        if (request !== revision) return;
        if (!visible) { showCount(result); return; }
        records = result.sort((a,b) => b.at-a.at);
        showCount(records.length);
        render();
      } catch {
        if (dialog.open) report("Библиотека недоступна. Разрешите браузеру хранить данные этого сайта.",true);
      }
    }

    function changed() {
      try { channel?.postMessage("changed"); } catch { /* Other tabs can refresh on open. */ }
      return refresh();
    }

    function put(record) {
      // Keep a custom title when the same link is shared in two tabs.
      return transact("readwrite",(store,done) => {
        const read = store.get(record.url);
        read.onsuccess = () => {
          const existing = read.result;
          store.put(existing ? {...existing,at:record.at} : record);
          done(!existing);
        };
      });
    }

    async function remember(url) {
      const added = await put(parse(url));
      changed();
      return added;
    }

    async function rename(record) {
      const value = window.prompt("Название ссылки",record.name)?.trim();
      if (!value || value === record.name) return;
      if (value.length > 120) { report("Сократите название до 120 символов.",true); return; }
      try {
        const found = await transact("readwrite",(store,done) => {
          const read = store.get(record.url);
          read.onsuccess = () => {
            if (read.result) store.put({...read.result,name:value});
            done(!!read.result);
          };
        });
        report(found ? "Название сохранено." : "Запись уже удалена.");
        search.value = "";
        await changed();
      } catch { report("Не удалось изменить название.",true); }
    }

    async function remove(record) {
      if (!window.confirm("Удалить из библиотеки «" + record.name + "»?")) return;
      try {
        await transact("readwrite",store => store.delete(record.url));
        report("Ссылка удалена из библиотеки.");
        await changed();
      } catch { report("Не удалось удалить запись.",true); }
    }

    const dates = new Intl.DateTimeFormat("ru-RU",{dateStyle:"short",timeStyle:"short"});
    function render() {
      const query = search.value.trim().toLocaleLowerCase("ru");
      list.replaceChildren();
      let shown = 0;
      for (const record of records) {
        if (query && ![record.name,record.original,record.info].join(" ").toLocaleLowerCase("ru").includes(query)) continue;
        let url;
        try { url = address(record.url); } catch { continue; }
        const row = document.createElement("div"), main = document.createElement("div");
        row.className = "romb-links__row";
        main.className = "romb-links__main";
        const open = document.createElement("a"), info = document.createElement("small");
        open.href = url;
        open.target = "_blank";
        open.rel = "noopener";
        open.title = "Открыть в новой вкладке";
        open.dataset.userLabel = "";
        open.textContent = record.name + " ↗";
        info.textContent = [record.name!==record.original && record.original,record.info,dates.format(record.at)]
          .filter(Boolean).join(" · ");
        main.append(open,info);
        const duplicate = button("⧉","Скопировать ссылку",async () => {
          if (await copy(url)) report("Ссылка скопирована.");
          else {
            input.value = url;
            input.focus();
            input.select();
            report("Адрес выделен в поле. Скопируйте его вручную.");
          }
        });
        const edit = button("✎","Переименовать ссылку",()=>rename(record));
        const erase = button("×","Удалить ссылку из библиотеки",()=>remove(record));
        erase.classList.add("romb-links__remove");
        for (const control of [duplicate,edit,erase]) control.classList.add("romb-links__icon");
        row.append(main,duplicate,edit,erase);
        list.append(row);
        shown++;
      }
      counter.textContent = query ? shown+" из "+records.length : "Ссылки · "+shown;
      if (!shown) list.textContent = query ? "Совпадений нет." : "Пока нет сохранённых ссылок.";
    }

    async function add(sources) {
      if (busy) return;
      busy = true;
      const controls = form.querySelectorAll("button");
      for (const control of controls) control.disabled = true;
      let added = 0, duplicates = 0, invalid = 0, failed = 0;
      try {
        for (const source of sources) {
          let record;
          try {
            if (typeof source !== "string" && source.size > limit + 2048) throw Error();
            const value = typeof source === "string" ? source : await source.text();
            record = parse(value);
          } catch { invalid++; continue; }
          try {
            if (await put(record)) added++;
            else duplicates++;
          } catch { failed++; }
        }
        const result = [];
        if (added) result.push("Добавлено " + added);
        if (duplicates) result.push("Уже в библиотеке " + duplicates);
        if (invalid) result.push("Некорректных ссылок " + invalid + ". Нужен адрес Маятника с #romb=");
        if (failed) result.push("Не сохранено " + failed + ". Проверьте место и доступ к данным сайта");
        report(result.join(". ") + ".",!!(invalid || failed));
        if (added || duplicates) {
          if (sources[0] === input.value) input.value = "";
          search.value = "";
          await changed();
          list.scrollTop = 0;
        }
      } finally {
        busy = false;
        for (const control of controls) control.disabled = false;
        file.value = "";
      }
    }

    const submit = button("Добавить","Добавить ссылку из поля");
    submit.type = "submit";
    const upload = button("↑ TXT","Загрузить одну или несколько ссылок из файлов TXT",()=>file.click());
    const page = button("Из адреса","Сохранить исходную ссылку из адресной строки",()=>add([location.href]));
    dialog.querySelector(".rhomb-library__head").append(button("× Закрыть","Закрыть библиотеку ссылок",()=>dialog.close()));
    form.querySelector(".rhomb-library__actions").append(submit,upload,page);
    form.addEventListener("submit",event=>{
      event.preventDefault();
      add([input.value]);
    });
    file.addEventListener("change",()=>{ if (file.files.length) add(Array.from(file.files)); });
    search.addEventListener("input",render);
    dialog.addEventListener("keydown",event=>event.stopPropagation());
    dialog.addEventListener("close",()=>{ trigger.focus({preventScroll:true}); });
    trigger.addEventListener("click",()=>{
      if (dialog.open) return;
      (document.fullscreenElement || document.body).append(dialog);
      search.value = "";
      report("");
      page.hidden = !new URLSearchParams(location.hash.slice(1)).has("romb");
      dialog.showModal();
      refresh();
    });
    trigger.hidden = false;
    if (channel) channel.onmessage = refresh;
    refresh();
    return {remember};
  }

  window.MayatnikRhombLinkLibrary = Object.freeze({mount});
})();
