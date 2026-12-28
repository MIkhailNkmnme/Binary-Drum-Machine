/* Sequence search for the Rhomb Pendulum and Animatrix blocks, v0.034. */
(() => {
  "use strict";

  const matchScripts = ["mayatnik-variants.js?v=902", "mayatnik-large-search.js?v=1003"];
  function originalRowParity(values, width, height) {
    const parity = new Int8Array(height).fill(-1);
    let checkerboard = -1;
    for (let row = 0; row < height; row++) {
      for (let column = 0, offset = row * width; column < width; column++) {
        if (values[offset + column] < 0) continue;
        parity[row] = column & 1;
        if (checkerboard < 0) checkerboard = (row + column) & 1;
        break;
      }
    }
    if (checkerboard >= 0) {
      for (let row = 0; row < height; row++) {
        if (parity[row] < 0) parity[row] = checkerboard ^ (row & 1);
      }
    }
    return parity;
  }

  function search({width, height, values, settings, skip, includeUnmasked, onlyRow, phaseOrigin,
                   visibleRows, seedParity, originalForParity}, progress) {
    const byBlock = Boolean(visibleRows) && settings.emptyMode === "block" && !values.includes(0);
    const byRow = Boolean(visibleRows) && settings.emptyMode === "row" && settings.mode === "row";
    const computedParity = originalForParity && originalRowParity(originalForParity, width, height);
    const parity = computedParity || seedParity;
    const emptyAsZero = Boolean(byBlock || byRow || parity);
    const [firstRow, endRow] = emptyAsZero ? visibleRows : [0, height];
    const alreadyFound = new Set(skip);
    const vsets = (settings.rows || ZZ_INITIAL_ROWS).map((word, i) => {
      if ((onlyRow !== undefined && i !== onlyRow) || alreadyFound.has(i)) return [];
      // The eraser visits every row, including a one-bit row with no suffix.
      const query = settings.skipFirstBit && (onlyRow === undefined || word.length > 1) ? word.slice(1) : word;
      if (!query) return [];
      return MayatnikVariants.generate(query, settings).map(variant => [variant.word, variant.vn, variant]);
    });
    const options = {
      mode: settings.mode, latticeStride: 1, parity: -1, compact: true,
      skipSpaces: true, vsets, includeUnmasked,
      positionMasks: [settings.mask01 ? "01" : null, settings.mask10 ? "10" : null].filter(Boolean)
    };

    function scan({width: columns, height: rows, step = 1, left = 0, top = 0, flip = 0}, skip, onProgress) {
      const transpose=!!(flip&4), inverted=!!(flip&8);
      const phaseBit=value=>inverted && value>=0 ? value^1 : value;
      if (transpose) [columns,rows]=[rows,columns];
      const stride = Math.ceil(columns / 32);
      const bits = new Uint32Array(stride * rows), present = new Uint32Array(bits.length);
      for (let r = 0; r < rows; r++) {
        const v=((flip & 2) ? rows-1-r : r)*step;
        const offset=(top+v)*width;
        const allEmptyReadAsZero = byBlock || (byRow && !values.subarray(offset, offset + width).includes(0));
        for (let c = 0; c < columns; c++) {
          const u=((flip & 1) ? columns-1-c : c)*step;
          const column=left+(transpose ? v : u), row=top+(transpose ? u : v);
          const zeroParity=parity?.[row] ?? -1;
          const bit = phaseBit(values[row*width + column]);
          if (bit < 0 && !allEmptyReadAsZero && (column & 1) !== zeroParity) continue;
          const at = r * stride + (c >>> 5), mask = 1 << (c & 31);
          present[at] |= mask;
          if (bit > 0) bits[at] |= mask;
        }
      }
      const result = MayatnikLargeSearch.search({width: columns, height: rows, stride, bits, present}, {...options, skip}, onProgress);
      for (const hit of result.found) {
        const cells = cellsOf(hit);
        if (step !== 1 || top || left || flip) {
          hit.cells = cells.map(cell => {
            const r = Math.floor(cell / columns), c = cell % columns;
            const v=((flip&2) ? rows-1-r : r)*step, u=((flip&1) ? columns-1-c : c)*step;
            const x=left+(transpose ? v : u), y=top+(transpose ? u : v);
            return y * width + x;
          });
        }
        if (emptyAsZero) {
          hit.r = top + ((flip & 2) ? rows - 1 - hit.r : hit.r) * step;
          hit.c = left + ((flip & 1) ? columns - 1 - hit.c : hit.c) * step;
          hit.emptyAsZero = (hit.cells || cells).some(cell => values[cell] < 0);
        }
        // Every absent cell present in a hit was explicitly packed as zero.
        if (inverted) hit.inverted=true;
        hit.text = (hit.cells || cells).map(cell => Math.max(0, phaseBit(values[cell]))).join("");
      }
      return result;
    }

    if (!phaseOrigin) {
      const result = scan({width, height:endRow - firstRow, top:firstRow}, skip, progress);
      if (computedParity) result.computedParity = computedParity;
      return result;
    }
    const found = [];
    const scopes=phaseOrigin.levels ?? [phaseOrigin];
    const total=scopes.reduce((n,s)=>n+(s.ids?.length ?? (s.factor ?? 2)**2),0);
    // One pending list for the entire traversal, including the original at level 1.
    let remaining = vsets.filter(variants => variants.length).length;
    let index=-1;
    for (const scope of scopes) {
      const {factor=2,origin=scope,ids,flips}=scope;
      const mod=value=>((value%factor)+factor)%factor;
      for (let slot=0;slot<(ids?.length ?? factor*factor);slot++) {
        if (!remaining) break;
        index++;
        const id=ids ? ids[slot] : slot;
        const dx = id % factor, dy = Math.floor(id / factor);
        const left = mod(dx + origin[0]), top = firstRow + mod(dy + origin[1] - firstRow);
        const columns = Math.ceil((width - left) / factor), rows = Math.ceil((endRow - top) / factor);
        if (columns <= 0 || rows <= 0) continue;
        const result = scan({width:columns, height:rows, step:factor, left, top, flip:flips?.[id] ?? 0}, alreadyFound, progress && (event => {
          if (event.phase === "search") progress({...event, done:index + event.done / Math.max(1, event.total), total});
        }));
        for (const hit of result.found) {
          if (alreadyFound.has(hit.i)) continue;
          alreadyFound.add(hit.i);
          remaining--;
          hit.phase = [dx, dy];
          hit.phaseFactor = factor;
          if (phaseOrigin.levels) hit.tree=true;
          found.push(hit);
        }
      }
    }
    return {found: found.sort((a, b) => a.i - b.i), computedParity};
  }

  function cellsOf(hit) {
    return hit.cells || Array.from({length: hit.n}, (_, i) => hit.start + i * hit.step);
  }

  if (typeof document === "undefined") {
    importScripts("../_js/initial-rows.js", ...matchScripts);
    onmessage = ({data}) => {
      try { postMessage({result: search(data, progress => postMessage({progress}))}); }
      catch (error) { postMessage({error: error.message || String(error)}); }
    };
    return;
  }

  const workerUrl = new URL(document.currentScript.src);
  let localScripts;
  function loadLocalScripts() {
    if (!localScripts) {
      localScripts = Promise.all(matchScripts.map((path, i) => {
        if (i === 0 ? window.MayatnikVariants : window.MayatnikLargeSearch) return;
        return new Promise((resolve, reject) => {
          const script = document.createElement("script");
          script.src = new URL(path, workerUrl).href;
          script.onload = resolve;
          script.onerror = () => { script.remove(); reject(Error("Не удалось загрузить модуль поиска.")); };
          document.head.append(script);
        });
      })).catch(error => { localScripts = null; throw error; });
    }
    return localScripts;
  }

  const defaults = {enabled: false, mode: "all", inverse: false, reverse: false,
    half: false, rowReverseMask: false, unmasked: true, mask01: false, mask10: false,
    skipFirstBit: true, skipSpaces: true, dense: true, everyFrame: false, emptyMode: "block", rows: null};
  const emptyModes = {
    block: "Без записанных нулей в блоке пустоты читаются как 0",
    row: "Без записанных нулей в ряду пустоты этого ряда читаются как 0",
    parity: "Пустоты читаются как 0 через клетку по чётности исходного ряда"
  };
  const readingModes = ["unmasked", "mask01", "mask10"];
  const directions = {row: "По рядам", col: "По столбцам", diag: "Диагональ", antidiag: "Противодиагональ", all: "Все направления"};
  const arrows = {0: "→", 2: "↓", 1: "↘", "-1": "↙"};
  function parseRows(text) {
    const rows = text.trim().split(/\r?\n/).map(line => line.replace(/\s/g, "")).filter(Boolean);
    if (!rows.length || rows.length > 4096 || rows.some(row => !/^[01]{1,4096}$/.test(row)) || rows.reduce((n, row) => n + row.length, 0) > 1000000)
      throw Error("Нужны строки из 0 и 1: до 4096 строк, до 4096 битов в строке и до 1 000 000 битов всего.");
    return rows;
  }

  function validateWaveErasures(saved, state) {
    if(saved===undefined)return;
    let cells=0;
    if(!saved || saved.version!==1 || typeof saved.active!=='boolean' || !Array.isArray(saved.events) || saved.events.length>131072 ||
      !Array.isArray(saved.next) || saved.next.length>(state.sources?.length||1) ||
      saved.next.some(value=>!Number.isSafeInteger(value)||value<0||value>4096) ||
      saved.events.some(event=>!event || !Number.isSafeInteger(event.pass)||event.pass<0||event.pass>state.pass ||
        !Number.isSafeInteger(event.block)||event.block<0||event.block>=(state.sources?.length||1) ||
        !Number.isSafeInteger(event.width)||event.width<1||!Number.isSafeInteger(event.height)||event.height<1||
        !Number.isSafeInteger(event.width*event.height)||event.width*event.height>1073676289 ||
        !Number.isSafeInteger(event.i)||event.i<0||event.i>=4096 || !Array.isArray(event.cells)||
        (cells+=event.cells.length)>1000000 || event.cells.some(cell=>!Number.isSafeInteger(cell)||cell<0||cell>=event.width*event.height)))
      throw Error('Повреждён или слишком велик журнал очистки Аниматрицы.');
    if(saved.source!==undefined) {
      if(!Array.isArray(saved.source))throw Error('Повреждён журнал исходников Аниматрицы.');
      validateWaveErasures({version:1,active:false,next:[],events:saved.source},
        {pass:Math.max(state.sourceFrame,...(state.sources||[]).map(source=>source.frame)),sources:[{}]});
    }
  }

  function mount(root, host) {
    const byId = id => root.querySelector("#romb-sequence-" + id);
    const group = byId("controls"), toggle = byId("toggle"), mode = byId("mode");
    const emptyMode = byId("empty-mode"), emptyControl = byId("empty-control");
    const seedParities = new WeakMap();
    const again = byId("again"), sourceButton = byId("source");
    const againTitle = again.title;
    const statusFrame = byId("status-frame"), statusState = byId("status-state");
    const statusPercent = byId("status-percent"), statusCount = byId("status-count"), statusError = byId("status-error");
    const statusCountLabel = byId("status-count-label"), scopeLabel = byId("scope");
    const findings = byId("findings"), list = byId("list"), summary = byId("summary"), dialog = byId("dialog");
    const journal = host.showJournal ? byId("journal") : null;
    const journalList = journal && byId("journal-list");
    const journalRows = journalList && byId("journal-rows");
    const eraseButton = host.showJournal ? byId("erase") : null;
    if (eraseButton) eraseButton.hidden = false;
    const journalSummary = journal && byId("journal-summary"), journalStatus = journal && byId("journal-status");
    const journalError = journal && byId("journal-error");
    const editor = byId("editor"), text = byId("text"), highlight = byId("highlight"), error = byId("error");
    if (journal) {
      group.querySelector('[data-sequence-option="everyFrame"]').remove();
      for (const button of [again, findings, sourceButton]) button.remove();
    }
    const switches = [...group.querySelectorAll("[data-sequence-option]")];
    const draftTwo = document.documentElement.classList.contains("romb-draft-two");
    if (draftTwo) {
      list.tabIndex = 0;
      list.setAttribute("role", "region");
      list.setAttribute("aria-labelledby", "romb-sequence-title");
      group.querySelector('[data-sequence-option="unmasked"]').hidden = false;
    }
    // Keep modal widths independent of the collapsed 120px group.
    root.append(dialog, editor);
    let settings = {...defaults, everyFrame: Boolean(journal)}, owner = null, frame = -1, lap = 0, moving = false, phaseSearch = false, phaseKey = "null";
    let zeroGrid=null;
    let worker = null, timer = 0, revision = 0, active = false, attempted = "", failure = "";
    let found = new Map(), hitsByFrame = new Map(), checked = new Set();
    let erasures = new Map();
    let eraseRun = null;
    const matched = new Set(), selected = new Set();
    const matchedLevels=new Map(), selectedLevels=new Map();
    const matchedMany = new Map(), selectedMany = new Map(), emptyMany = new Map();
    let manyValues = new WeakMap();
    let chosen = null, focusPending = false, searchableCount = 0, awaitingPaint = false;
    let journalSource;
    let many = null, singleProfile = null, manyProfile = null;
    let pendingWaveHit = null;
    const datasetIds = new Map();
    let nextDatasetId = 1;
    const frameKey = (at, round) => many ? "wave/" + many.generation + "/" + at : round + "/" + at;
    const rows = () => settings.rows || ZZ_INITIAL_ROWS;
    const searching = () => settings.enabled || eraseRun !== null;
    const foundCount = () => many ? [...found.values()].filter(hit => hit.dataset === many.dataset).length : found.size;
    const progressText = () => (eraseRun ? "Очищено " : "Найдено ") + foundCount() + " из " + searchableCount + " за заход";
    const searchState = () => eraseRun ? "Строка " + (eraseRun.next + 1) : "Поиск";
    const pauseHost = () => many ? host.pauseWave?.() : host.pause();
    const rowCount = () => rows().filter(word => word.length - (settings.skipFirstBit ? 1 : 0) >= 1).length;
    const hitKey = (index, block = 0) => many ? many.dataset + "/" + block + "/" + index : index;
    const eraseKey = (at, block = 0, dataset = many?.dataset) => dataset === undefined ? at : dataset + "/" + at + "/" + block;

    function phaseCount(scope) {
      if (scope?.levels) return scope.levels.reduce((n,level)=>n+phaseCount(level),0);
      return scope ? scope.ids?.length ?? (scope.factor ?? 2) ** 2 : 1;
    }
    function searchCapacity() {
      const scopes = many ? many.phaseOrigins ?? many.blocks.map(() => null) : [host.phaseOrigin?.()];
      if (eraseRun) return rows().length * scopes.length;
      if (phaseSearch) return scopes.some(scope => phaseCount(scope) > 0) ? rowCount() : 0;
      return rowCount() * scopes.length;
    }

    function profile() {
      return {settings,owner,frame,lap,moving,phaseSearch,phaseKey,found,hitsByFrame,checked,erasures,eraseRun,chosen,searchableCount};
    }

    function copyProfile(saved) {
      if(!saved)return null;
      return {...saved,owner:null,settings:{...saved.settings,rows:saved.settings.rows?.slice()||null},
        found:new Map(saved.found),hitsByFrame:new Map(saved.hitsByFrame),checked:new Set(saved.checked),
        erasures:new Map([...saved.erasures].map(([key,value])=>[key,Array.isArray(value)?value.slice():value])),
        eraseRun:saved.eraseRun?{...saved.eraseRun,nextByBlock:saved.eraseRun.nextByBlock?.slice()}:null};
    }

    function useProfile(saved) {
      ({settings,owner,frame,lap,moving,phaseSearch,phaseKey,found,hitsByFrame,checked,erasures,eraseRun,chosen,searchableCount} = saved);
      matched.clear(); selected.clear(); focusPending = false;
      journalSource = null;
      resetJournal(rows()); list.replaceChildren();
      for (const hit of found.values()) appendHit(hit);
      refreshMarks(); setSummary(progressText()); sync();
    }

    function emptyProfile() {
      return {settings:{...settings,rows:settings.rows?.slice() || null},owner:null,frame:-1,lap:0,moving:false,
        phaseSearch:false,phaseKey:"null",found:new Map(),hitsByFrame:new Map(),checked:new Set(),erasures:new Map(),eraseRun:null,
        chosen:null,searchableCount:rowCount()};
    }

    function datasetOf(context) {
      const scene = context.scene || {};
      const state = scene.animatrix || scene;
      const physical = ['rows','factor','heightFactor','widthFraction','heightFraction','widthSubtractOne',
        'horizontalMotion','verticalMotion','halves','jointRoute','buildMode','wrap','wrapY','joinLeft','joinRight',
        'reverseAtContact','bounceAtContact','bounceInsideAtContact','counterStep','triangleOnly','triangleSide',
        'singleMiddleRow','lowerPairXor','reflectedLowerInverse','middleRowMode','zeroBottomTip','alternateXor',
        'vertexRoute','vertexAntistep','vertexBothSides','fractalUpper','fractalLower','fractalRhombs','fractalLevel',
        'fractalDownMode','fractalLowerRate','fractalMirrorMode','fractalMirrorRule'];
      const sources=(state.sources || context.blocks?.map(block=>({frame:block.run?.frame,lap:0})) || [])
        .map(({frame,lap})=>({frame,lap}));
      const signature = JSON.stringify({version:scene.version,assembly:['square','four'].includes(scene.settings?.selectedAssembly)?scene.settings.selectedAssembly:null,
        settings:Object.fromEntries(physical.map(key=>[key,scene.settings?.[key]])),
        routes:scene.routes?.map(route=>route instanceof Map?[...route]:route),mode:state.mode,
        direction:state.direction ?? 'down',wrapRows:state.wrapRows ?? false,sources});
      if (!datasetIds.has(signature)) datasetIds.set(signature,nextDatasetId++);
      return datasetIds.get(signature);
    }

    function blockDatasetOf(context, index) {
      const scene=context.scene||{},state=scene.animatrix||scene;
      const source=state.sources?.[index]||{frame:context.blocks?.[index]?.run?.frame??state.sourceFrame,lap:state.sourceLap??0};
      const routes=scene.routes?.map(route=>[...(route instanceof Map?route:route)].filter(([at])=>at<=source.frame));
      const settings={...scene.settings};
      ['wrap','wrapY','reverseAtContact','bounceAtContact','bounceInsideAtContact'].forEach((key,i)=>{
        if(routes?.[i]?.length)settings[key]=routes[i].reduce((last,entry)=>entry[0]>=last[0]?entry:last)[1];
      });
      return datasetOf({...context,scene:{...scene,settings,routes,animatrix:{...state,sources:[source]}}});
    }

    function useMany(context, isMoving = false) {
      if (!context?.blocks?.length || context.ready === false) return false;
      const dataset=datasetOf(context);
      if (!many) {
        invalidate(); singleProfile = profile();
        many = {dataset,generation:context.generation,phaseOrigins:context.phaseOrigins,blocks:[]};
        useProfile(manyProfile || emptyProfile());
      }
      const changedPhases=JSON.stringify(many.phaseOrigins)!==JSON.stringify(context.phaseOrigins);
      const changedDataset=many.dataset!==dataset;
      const rebuilt = journal && many.scene && (changedDataset ||
        many.scene.animatrix?.rule !== context.scene?.animatrix?.rule ||
        many.scene.animatrix?.apexSeed !== context.scene?.animatrix?.apexSeed);
      const same = !changedPhases && !changedDataset && many.generation === context.generation && frame === context.pass &&
        many.blocks.length === context.blocks.length && many.blocks.every((block,index) =>
          block.source === context.blocks[index].source && many.valueRefs[index] === context.blocks[index].source.val);
      if (!same) {
        invalidate();
        const blockDatasets=context.blocks.map((_,index)=>blockDatasetOf(context,index));
        if(changedDataset && eraseRun) {
          eraseRun.nextByBlock=blockDatasets.map((identity,index)=>identity===many.blockDatasets?.[index] ? eraseRun.nextByBlock?.[index]||0 : 0);
          eraseRun.next=Math.min(...eraseRun.nextByBlock);eraseRun.through=context.pass-1;
        }
        many = {...context,dataset,blockDatasets,scene:JSON.parse(JSON.stringify(context.scene || {})),
          blocks:context.blocks.slice(),valueRefs:context.blocks.map(block=>block.source.val)};
        manyValues=new WeakMap(many.blocks.map((block,index)=>[block.source,many.valueRefs[index]]));
        owner = many.blocks[0].source; frame = context.pass; lap = 0; phaseSearch = Boolean(context.phaseOrigins?.some(Boolean));
        searchableCount = searchCapacity();
        if (changedPhases || rebuilt) restart(frame);
        refreshMarks();
      }
      moving = isMoving;
      return true;
    }

    function leaveMany() {
      if (!many) return;
      invalidate(); manyProfile = profile(); many = null;
      useProfile(singleProfile); singleProfile = null;
    }

    function setText(node, value) {
      if (node.textContent !== value) node.textContent = value;
    }

    function setSummary(value) {
      setText(summary, value);
      if (journalSummary) {
        journalSummary.title = value;
        setText(journalSummary, foundCount() + "/" + searchableCount);
      }
    }

    function resetJournal(sourceRows) {
      if (!journalRows) return;
      if (journalSource === sourceRows) {
        for (const hit of found.values()) {
          const index = hit.i;
          const entry = journalRows.rows[index];
          const [,, frameCell, method, mask] = entry.cells;
          entry.removeAttribute("data-multiple");
          frameCell.textContent = method.textContent = mask.textContent = "";
          entry.removeAttribute("data-found");
        }
      } else {
        const entries = document.createDocumentFragment();
        sourceRows.forEach((word, index) => {
          const entry = document.createElement("tr");
          const expand = document.createElement("button");
          expand.type = "button";
          expand.title = "Раскрыть или свернуть строку";
          expand.textContent = word.length;
          expand.setAttribute("aria-expanded", "false");
          expand.addEventListener("click", () => {
            expand.setAttribute("aria-expanded", String(entry.toggleAttribute("data-expanded")));
          });
          entry.insertCell().append(expand);
          const edit = document.createElement("button");
          edit.type = "button";
          edit.textContent = word;
          edit.title = "Изменить строку " + (index + 1);
          edit.addEventListener("click", () => editJournal(index));
          entry.insertCell().append(edit);
          for (let k = 0; k < 3; k++) entry.insertCell();
          entries.append(entry);
        });
        journalRows.replaceChildren(entries);
        journalSource = sourceRows;
      }
      journalList.scrollTop = 0;
    }

    function showJournalProgress() {
      if (!journalStatus) return;
      const at = statusFrame.textContent, progress = statusPercent.textContent;
      const parts = [statusState.textContent];
      if (at !== "—") parts.push((many ? "Проход " : "Кадр ") + at);
      if (progress !== "—") parts.push(progress);
      setText(journalStatus, parts.join(" · "));
      setText(journalError, statusError.textContent);
      journalError.hidden = statusError.hidden;
    }

    function showStatus(state, atFrame = -1, percent = null, message = "") {
      if(scopeLabel) {
        scopeLabel.hidden=false;
        const phase = many ? many.phaseOrigins?.[0] : host.phaseOrigin?.();
        const factor = phase?.factor ?? 2;
        const count = phase?.ids?.length ?? factor * factor;
        const scope = phase?.levels ? "Поиск · "+phase.levels.map(s=>s.factor===1 ? "оригинал" : s.factor**2).join(" + ")+" · всего "+phaseCount(phase)+". " : (many ? "Блоков: " + many.blocks.length + ". " : "") + (phase ?
          `Поиск 1/${factor} · фаз: ${count}. ` : many ? "Поиск по всему полю. " : "");
        const useEmptyMode = many && !eraseRun && (settings.emptyMode !== "row" || settings.mode === "row");
        setText(scopeLabel, owner?.gridFactor&&!many ? "Кватроскоп · центры цифр всех включённых уровней" : scope + (useEmptyMode ? emptyModes[settings.emptyMode] : "0 и 1 подряд; пустоты пропускаются"));
      }
      setText(statusFrame, atFrame < 0 ? "—" : String(atFrame));
      setText(statusState, state);
      setText(statusPercent, percent === null ? "—" : percent + "%");
      setText(statusCountLabel, eraseRun ? "Очищено" : "Найдено");
      setText(statusCount, searching() ? foundCount() + "/" + searchableCount : "—");
      setText(statusError, message);
      statusError.hidden = !message;
      showJournalProgress();
    }

    function showComplete(atFrame) {
      showStatus(foundCount() === searchableCount ? "Готово" : searchState(), atFrame, 100);
    }

    function isLastReadingMode(key) {
      return readingModes.includes(key) && settings[key] && !readingModes.some(mode => mode !== key && settings[mode]);
    }

    let tabCount;
    function syncTabCount() {
      if (!tabCount) return;
      const enabled=settings.enabled && !eraseRun;
      // Keep the last completed result while the next search is pending.
      if (enabled && (tabCount.hidden || checked.size || found.size || !searchableCount))
        setText(tabCount,String(foundCount()));
      tabCount.hidden=!enabled;
    }
    function sync() {
      syncTabCount();
      toggle.setAttribute("aria-pressed", String(settings.enabled && !eraseRun));
      eraseButton?.setAttribute("aria-pressed", String(eraseRun !== null));
      again.title = eraseRun || erasures.size ? "Отменить все очистки и восстановить поле на текущем кадре" : againTitle;
      mode.value = settings.mode;
      if (emptyMode) {
        emptyControl.hidden = !many;
        emptyMode.disabled = Boolean(eraseRun);
        emptyMode.value = settings.emptyMode;
      }
      for (const button of switches) {
        const key = button.dataset.sequenceOption;
        const required = key === "everyFrame" && eraseRun !== null;
        button.setAttribute("aria-pressed", String(required || settings[key]));
        if (key === "everyFrame") button.setAttribute("aria-disabled", String(required));
        if (draftTwo && readingModes.includes(key)) button.setAttribute("aria-disabled", String(isLastReadingMode(key)));
      }
      sourceButton.title = settings.rows ? "Свой список: " + settings.rows.length + " строк. Открыть редактор" : "Начальная последовательность обычного Маятника. Открыть редактор";
      findings.disabled = !checked.size;
      findings.setAttribute("aria-controls", dialog.id);
    }

    // Move the live controls, dialogs and table together. The opener owns the
    // worker and the run, so closing or reopening the window never restarts it.
    function mountWindow(menu, counter, bindWindowTab) {
      tabCount=counter;
      syncTabCount();
      const trigger = menu.querySelector("summary");
      const fallback = document.createElement("dialog");
      fallback.id = "romb-search-fallback";
      fallback.setAttribute("aria-label", "Поиск последовательностей");
      const panel = document.createElement("div");
      panel.id = "romb-search-window";
      const close = document.createElement("button");
      close.type = "button";
      close.className = "gz-hx";
      close.title = close.ariaLabel = "Закрыть окно поиска";
      close.innerHTML = '<span class="gz-nm">Закрыть</span>';
      group.append(close);
      panel.append(group, journal, dialog);
      journal.insertBefore(editor, journalList);
      journal.querySelector("#romb-sequence-journal-edit").addEventListener("click", () => editor.open ? editor.close() : editJournal());
      function pasteRows(event) {
        if (event.defaultPrevented || editor.open || !event.clipboardData || event.target.closest?.("input,textarea")) return;
        event.preventDefault();
        editJournal(null, event.clipboardData.getData("text/plain"));
      }
      panel.addEventListener("paste", pasteRows);
      editor.addEventListener("close", () => {
        if (editor.open) return;
        journalList.hidden = false;
        journalList.focus({preventScroll:true});
      });
      editor.addEventListener("keydown", event => {
        event.stopPropagation();
        if (event.key === "Escape") { event.preventDefault(); editor.close(); }
        if (event.key === "Enter" && (event.ctrlKey || event.metaKey)) {
          event.preventDefault();
          editor.querySelector("#romb-sequence-apply").click();
        }
      });
      journal.hidden = false;
      fallback.append(panel);
      root.append(fallback);
      menu.removeAttribute("name");
      menu.querySelector(".romb-side-panel").hidden = true;
      trigger.removeAttribute("aria-controls");
      trigger.title = "Открыть журнал и кнопки поиска в отдельном окне";
      trigger.setAttribute("aria-label", trigger.title);
      let popup = null;
      const fold = event => {
        for (const picker of group.querySelectorAll("details[open]")) {
          if (!picker.contains(event?.target ?? null)) picker.open = false;
        }
      };
      function park() {
        fold();
        if (editor.open) editor.close();
        if (dialog.open) dialog.close();
        fallback.append(panel);
        menu.open = false;
        popup = null;
      }
      close.onclick = () => popup ? popup.close() : fallback.close();
      fallback.addEventListener("close", () => { if (editor.open) editor.close(); menu.open = false; });
      trigger.setAttribute("aria-description","Двойной щелчок открывает или закрывает окно поиска.");
      function openSearch() {
        if (fallback.open) { fallback.close(); return; }
        menu.open = true;
        // Opening a new browser window can force the board out of fullscreen.
        if (root.classList.contains("romb-zen")) { fallback.show(); return; }
        const child = window.open("", "_blank", "popup,resizable=yes,scrollbars=yes,width=960,height=720");
        if (!child) { fallback.show(); return; }
        popup = child;
        const doc = child.document;
        doc.open();
        doc.write('<!doctype html><html lang="ru" class="romb-draft-two romb-search-popup"><head>' +
          '<meta name="viewport" content="width=device-width,initial-scale=1">' +
          '<title>Поиск последовательностей · РомбоМаятник</title></head><body></body></html>');
        doc.close();
        // Reuse the already loaded button skin without waiting for a second
        // network load in about:blank. Local files may forbid reading cssRules.
        for (const style of document.head.querySelectorAll('link[rel="stylesheet"],style')) {
          if (style.href && !/\/(grozd|hub-rhomb-ui|wolfram\/style)\.css(\?|$)/.test(style.href)) continue;
          try {
            const copy = doc.createElement("style");
            copy.textContent = style.href ? Array.from(style.sheet.cssRules, rule => rule.cssText).join("\n") : style.textContent;
            doc.head.append(copy);
          } catch {
            const link = doc.createElement("link");
            link.rel = "stylesheet";
            link.href = style.href;
            doc.head.append(link);
          }
        }
        const main = doc.createElement("main");
        main.id = root.id;
        doc.body.append(main);
        main.append(panel);
        doc.addEventListener("pointerdown", fold);
        doc.addEventListener("paste", pasteRows);
        child.addEventListener("resize", () => fold());
        child.addEventListener("pagehide", park, {once:true});
      }
      // Open synchronously on the first click for popup permissions. Only
      // postpone focusing an existing window so the second click reaches us.
      const hasPopup=()=>popup && !popup.closed;
      bindWindowTab(trigger,{
        defer:hasPopup,
        single:()=>hasPopup() ? popup.focus() : openSearch(),
        double:handled=>{ if (!handled && hasPopup()) popup.close(); }
      });
      window.addEventListener("pagehide", () => popup?.close());
    }

    function invalidate() {
      clearTimeout(timer); timer = 0;
      worker?.terminate(); worker = null;
      active = false; attempted = ""; failure = ""; awaitingPaint = false;
      revision++;
    }

    function restart(from = host.currentFrame()) {
      invalidate();
      const sourceRows = rows();
      if (eraseRun) eraseRun = {through: from - 1, next: 0};
      searchableCount = searchCapacity();
      resetJournal(sourceRows);
      found.clear(); hitsByFrame.clear(); checked.clear();
      matchedLevels.clear(); selectedLevels.clear();
      matched.clear(); selected.clear(); chosen = null; focusPending = false;
      matchedMany.clear(); selectedMany.clear(); emptyMany.clear();
      list.replaceChildren();
      setSummary("Находок нет");
      sync();
    }

    function change(newRun = true) {
      if (newRun) restart();
      else invalidate();
      sync(); host.change();
    }

    function changeSearchSetting(newRun = true) {
      if (!journal) { change(newRun); return; }
      if (!eraseRun) {
        settings.enabled = true;
        if (!settings.everyFrame) pauseHost();
      }
      change();
    }

    function cellsInField(hit, source) {
      // A growing field inserts the same number of rows/columns on both sides.
      const x = (source.W - hit.width) / 2, y = (source.H - hit.height) / 2;
      return cellsOf(hit).map(cell => (Math.floor(cell / hit.width) + y) * source.W + cell % hit.width + x);
    }

    function currentCells(hit) {
      return cellsInField(hit, many ? many.blocks[hit.block]?.source || owner : owner);
    }

    function replayErasure(source, atFrame) {
      // Native Pendulum replay is independent of the active Animatrix journal.
      const hit = (many ? singleProfile.erasures : erasures).get(atFrame);
      if (!hit) return;
      for (const cell of cellsInField(hit, source)) source.val[cell] = -1;
    }

    function discardErasuresAfter(atFrame) {
      const history = many ? singleProfile.erasures : erasures;
      if (!history.size) return;
      for (const at of history.keys()) if (at > atFrame) history.delete(at);
      if (!history.size) host.clearErasureOrigin();
    }

    function needsErasure(atFrame) {
      return eraseRun && atFrame > eraseRun.through && eraseRun.next < searchableCount && !erasures.has(atFrame);
    }

    function markWaveCells(source, cells, hit, isSelected) {
      if (!matchedMany.has(source)) matchedMany.set(source, new Set());
      for (const cell of cells) matchedMany.get(source).add(cell);
      if (isSelected) selectedMany.set(source, new Set(cells));
      if (hit.emptyAsZero) {
        if (!emptyMany.has(source)) emptyMany.set(source, new Set());
        for (const cell of cells) if (source.val[cell] < 0) emptyMany.get(source).add(cell);
      }
    }

    function refreshMarks() {
      matchedLevels.clear(); selectedLevels.clear();
      matched.clear();
      selected.clear();
      matchedMany.clear(); selectedMany.clear(); emptyMany.clear();
      const hits = hitsByFrame.get(frameKey(frame, lap)) || [];
      for (const hit of hits) {
        if (many) {
          const source = many.blocks[hit.block]?.source;
          if (!source) continue;
          markWaveCells(source, currentCells(hit), hit, hit === chosen);
        } else {
          // A source cell belongs to exactly one tile per level. Never leak
          // highlights across levels which happen to share that source cell.
          const factor=hit.phaseFactor;
          if (hit.tree && !matchedLevels.has(factor)) matchedLevels.set(factor,new Set());
          const marks=hit.tree ? matchedLevels.get(factor) : matched;
          const cells=currentCells(hit);
          for (const cell of cells) marks.add(cell);
          if (hit === chosen) {
            if (hit.tree) selectedLevels.set(factor,new Set(cells));
            else for (const cell of cells) selected.add(cell);
          }
        }
      }
    }

    function editJournal(index = null, value = rows().join("\n")) {
      pauseHost();
      host.change(false);
      error.textContent = "";
      text.value = value;
      journalList.hidden = true;
      editor.show();
      highlightSource();
      text.focus();
      if (index === null) text.select();
      else {
        const start = rows().slice(0, index).reduce((n, word) => n + word.length + 1, 0);
        text.setSelectionRange(start, start + rows()[index].length);
        text.scrollTop = index * parseFloat(text.ownerDocument.defaultView.getComputedStyle(text).lineHeight) - text.clientHeight / 2;
      }
      syncHighlightScroll();
    }

    function syncHighlightScroll() {
      highlight.scrollTop = text.scrollTop;
      highlight.scrollLeft = text.scrollLeft;
    }

    function highlightSource() {
      highlight.replaceChildren();
      const foundRows = new Set([...found.values()].filter(hit => !many || hit.dataset === many.dataset).map(hit => hit.i));
      let index = 0;
      for (const line of text.value.split("\n")) {
        const word = line.replace(/\s/g, "");
        const span = document.createElement("span");
        if (word) {
          if (foundRows.has(index) && word === rows()[index]) span.className = "romb-sequence-found-source";
          index++;
        }
        span.textContent = line + "\n";
        highlight.append(span);
      }
      syncHighlightScroll();
    }

    function appendHit(hit) {
      const row = document.createElement("div"), button = document.createElement("button"), description = document.createElement("code");
      row.className = "romb-sequence-hit";
      button.type = "button"; button.className = "gz-hx";
      button.setAttribute("aria-pressed", "false");
      const path=[];
      if (hit.tree) for (let f=1;f<hit.phaseFactor;f*=2)
        path.push(1+Number(!!(hit.phase[0]&f))+2*Number(!!(hit.phase[1]&f)));
      const phase = hit.tree ? (path.join("·") || "Оригинал") : hit.phase ? "#" + (hit.phase[1] * (hit.phaseFactor ?? 2) + hit.phase[0] + 1) + " (" + hit.phase.join(",") + "), 1/" + (hit.phaseFactor ?? 2) : "";
      const at = (hit.wave ? "Блок " + (hit.block + 1) + " · исходник " + hit.sourceFrame + " · проход " + hit.frame :
        "Кадр " + hit.frame + (hit.lap ? ", круг " + (hit.lap + 1) : "")) + (phase ? (hit.phaseFactor===1 ? " · " : " · Фаза ") + phase : "");
      const flags = hit.variantFlags ?? {};
      const mask = hit.positionMask ?? flags.positionMask;
      const methods = [flags.inverse && "Инверс", flags.reverse && "Реверс", flags.half && "Полуинверсия"].filter(Boolean);
      button.title = at + ". Строка списка " + (hit.i + 1) + ", " + hit.n + " битов. Ряд " +
        (hit.r + 1) + ", столбец " + (hit.c + 1) + ". " + (hit.variantLabel || "Исходная") +
        (hit.erased ? ". Клетки очищены. Перейти к месту очистки" : ". Показать на поле");
      if(hit.gridFactor){
        const factor=hit.gridFactor;
        button.title=at+". Кватроскоп · "+hit.n+" битов. Центр первой цифры от верхнего левого угла сетки ("+
          hit.c/factor+", "+hit.r/factor+"). Уровни "+hit.levels.join(" → ")+". Показать на сетке";
      }
      description.textContent = hit.text;
      const label = document.createElement("span");
      label.textContent = (hit.gridFactor?"Сетка · ":"")+(draftTwo && arrows[hit.dir] ? at + " " + arrows[hit.dir] : at);
      function goToHit() {
        if (button.ownerDocument !== document) window.focus();
        chosen = hit;
        focusPending = true;
        for (const other of list.querySelectorAll("button")) other.setAttribute("aria-pressed", String(other === button));
        if (dialog.open) dialog.close();
        if (hit.wave) {pendingWaveHit=hit;host.goWave?.(hit);}
        else host.go(hit.frame, hit.lap);
      }
      button.addEventListener("click", goToHit);
      if (draftTwo) {
        const count = document.createElement("span");
        count.className = "gz-nm";
        count.textContent = hit.n;
        button.append(count);
        button.setAttribute("aria-label", "Показать совпадение длиной " + hit.n + " бит. " + at);
        const variants = [mask && "Маска " + mask, flags.rowReverseMask && "Маска реверса", ...methods].filter(Boolean);
        const pattern = document.createElement("span");
        pattern.className = "romb-sequence-hit-pattern";
        pattern.append(description);
        if (variants.length) {
          const variant = document.createElement("span");
          variant.className = "romb-sequence-hit-variant";
          variant.textContent = variants.join(" · ");
          pattern.append(variant);
        }
        row.append(button, label, pattern);
      } else {
        button.textContent = "№" + (hit.i + 1) + " · " + hit.n + " · " + arrows[hit.dir];
        description.title = button.title;
        row.append(button, description, label);
      }
      list.append(row);
      const entry = journalRows?.rows[hit.i];
      if (entry) {
        const [,, frameCell, method, maskCell] = entry.cells;
        const link = document.createElement("a");
        link.href = "#romb-field";
        link.title = button.title;
        const positionLabel = (hit.gridFactor ? "С·" : hit.wave ? "Б" + (hit.block + 1) + "·" : "") + hit.frame +
          (phase ? "·" + phase : "") + (arrows[hit.dir] || "");
        link.textContent = positionLabel;
        link.addEventListener("click", event => {
          event.preventDefault();
          goToHit();
        });
        const methodText = [flags.inverse && "И", flags.reverse && "Р", flags.half && "½"].filter(Boolean).join("") || "Пр";
        const maskText = [mask, flags.rowReverseMask && "Р"].filter(Boolean).join("+") || "—";
        if (frameCell.childElementCount) entry.setAttribute("data-multiple", "");
        for (const [cell, value, hint] of [[frameCell, link, button.title], [method, methodText, methods.join(" · ") || "Прямой"],
          [maskCell, maskText, [mask, flags.rowReverseMask && "Реверса"].filter(Boolean).join(" · ") || "Без маски"]]) {
          const line = document.createElement("div");
          line.title = hint;
          line.append(value);
          cell.append(line);
        }
        entry.setAttribute("data-found", "");
      }
    }

    function showResult(value, atFrame, atLap, width, height, run) {
      const key = frameKey(atFrame, atLap);
      checked.add(key);
      const hits = [];
      if (run) run.through = atFrame;
      for (const item of value.found) {
        const key = hitKey(item.i);
        if (found.has(key)) continue;
        const hit = {...item, frame: atFrame, lap: atLap, width, height, erased: Boolean(run)};
        if(owner.gridFactor){
          hit.gridFactor=owner.gridFactor;
          hit.levels=cellsOf(hit).map(cell=>owner.sizes[cell]);
        }
        hits.push(hit);
        found.set(key, hit);
        appendHit(hit);
        if (run) {
          discardErasuresAfter(atFrame);
          host.erasureChanged(atFrame, erasures.size === 0);
          erasures.set(atFrame, hit);
          replayErasure(owner, atFrame);
          run.next++;
          break;
        }
      }
      hitsByFrame.set(key, hits);
      awaitingPaint = true;
      refreshMarks();
      if (editor.open) highlightSource();
      setSummary(progressText());
      showComplete(atFrame);
      sync(); host.change(false);
    }

    function syncTarget(atFrame = host.currentFrame()) {
      if(many) {
        const context=host.waveContext?.();
        if(context)useMany(context,moving);
        return;
      }
      const phases = host.phaseOrigin?.() ?? null;
      const key = JSON.stringify(phases);
      if (key !== phaseKey) {
        phaseKey = key;
        phaseSearch = !!phases;
        restart(atFrame);
      }
    }

    function useFrame(source, atFrame, atLap) {
      syncTarget(atFrame);
      if(atFrame===0){
        const grid=source.gridFactor?source:null;
        if(zeroGrid!==grid){
          // Смена уровня или шахматки меняет набор цифр даже на том же кадре.
          zeroGrid=grid;
          restart(atFrame);
        }
      }
      if (source === owner && atFrame === frame && atLap === lap) return;
      if (waitsForFrames() && (active || timer || attempted)) invalidate();
      owner = source;
      frame = atFrame;
      lap = atLap;
      refreshMarks();
    }

    function waitsForFrames() {
      return eraseRun !== null || (settings.enabled && settings.everyFrame);
    }

    function startMany() {
      const context = many, token = revision, run = eraseRun;
      if (!context || !searching() || active || host.waveContext?.()?.computing || (moving && !waitsForFrames())) return;
      const key = frameKey(frame,0), at = frame;
      attempted = key; active = true;
      const results = [], additions = new Map(), pendingErasures = [];
      const resultScene={...context.scene,animatrix:{...context.scene.animatrix},settings:{...context.scene.settings,
        sequenceSearch:{...settings,rows:settings.rows?.slice() || null}}};
      // Phase searches share first hits across blocks, even before complete() commits them.
      const sharedRows = !run && phaseSearch ? [...found.values()]
        .filter(hit => hit.dataset === context.dataset).map(hit => hit.i) : null;
      const targetCount = rowCount();
      let blockIndex = 0;
      const nextByBlock = run ? (run.nextByBlock || []).slice() : null;
      const valid = () => {
        const live=host.waveContext?.();
        return token === revision && context === many && context.pass === at &&
          context.blocks.every((block,index) => block.source.val === context.valueRefs[index]) &&
          (!live || (live.generation===context.generation && live.pass===at &&
            live.blocks.every((block,index)=>block.source===context.blocks[index]?.source && block.source.val===context.valueRefs[index])));
      };
      showStatus(searchState(),at,0);
      function complete() {
        if (!valid()) return;
        worker?.terminate(); worker = null; active = false;
        for (const [itemKey,hit] of additions) {found.set(itemKey,hit);appendHit(hit);}
        for (const {index,hit,cells} of pendingErasures) {
          const source=context.blocks[index].source;
          for(const cell of cells)source.val[cell]=-1;
          const where=eraseKey(at,index,context.blockDatasets[index]),history=erasures.get(where)||[];
          history.push(hit);erasures.set(where,history);
          host.erasureWaveChanged?.(context,index,cells);
        }
        checked.add(key); hitsByFrame.set(key,results);
        if (run) { run.nextByBlock=nextByBlock;run.through=at;run.next=Math.min(...context.blocks.map((_,index)=>nextByBlock[index]||0)); }
        const journal=api.captureManyErasures(resultScene,false);
        if(journal)resultScene.animatrix.erasures=journal;
        refreshMarks();
        if (editor.open) highlightSource();
        setSummary(progressText()); showComplete(at); sync();
        host.change(false);
      }
      function fail(message) {
        if (!valid()) return;
        worker?.terminate(); worker=null; active=false;
        failure="Поиск не завершён: " + message;
        showStatus("Ошибка",at,null,failure);
        if (waitsForFrames()) pauseHost();
      }
      function next() {
        if (!valid()) return;
        if (blockIndex === context.blocks.length) { complete(); return; }
        const index=blockIndex++, block=context.blocks[index], source=block.source;
        let onlyRow=run ? nextByBlock[index] || 0 : undefined;
        if(run) {
          while(found.has(hitKey(onlyRow,index)))onlyRow++;
          nextByBlock[index]=onlyRow;
        }
        if (run && onlyRow>=rows().length) { next(); return; }
        if (run && erasures.has(eraseKey(at,index,context.blockDatasets[index]))) { next(); return; }
        const phaseScope = context.phaseOrigins?.[index];
        const skip = sharedRows ?? (run ? [] : [...found.values()]
          .filter(hit => hit.dataset === context.dataset && hit.block === index).map(hit => hit.i));
        if (!run && (skip.length >= targetCount || !phaseCount(phaseScope))) { next(); return; }
        let payload;
        try {
          const firstRow = Math.min(source.H - 1, block.firstRow);
          const visibleRows = run ? undefined : [firstRow, Math.max(firstRow + 1, block.endRow)];
          const seed = visibleRows && settings.emptyMode === "parity" ? block.seed : null;
          const seedParity = seed && seedParities.get(seed);
          const originalForParity = seed && !seedParity ? seed.val.slice() : undefined;
          payload={width:source.W,height:source.H,values:source.val.slice(),settings:{...settings},skip,
            includeUnmasked:draftTwo && settings.unmasked,onlyRow,phaseOrigin:phaseScope,
            visibleRows,seedParity,originalForParity};
        } catch(error) { fail(error.message || String(error)); return; }
        const receive=data=>{
          if (!valid() || source!==context.blocks[index].source || source.val!==context.valueRefs[index]) return;
          if (data.progress) {
            if(data.progress.phase==='search') {
              const fraction=data.progress.done/Math.max(1,data.progress.total);
              setText(statusPercent,Math.min(99,Math.floor(100*(index+fraction)/context.blocks.length))+'%');
              showJournalProgress();
            }
            return;
          }
          worker?.terminate(); worker=null;
          if(data.error) { fail(data.error); return; }
          if (data.result.computedParity) seedParities.set(block.seed, data.result.computedParity);
          for(const item of data.result.found) {
            const itemKey = hitKey(item.i, sharedRows ? "phases" : index);
            if (additions.has(itemKey) || found.has(itemKey)) continue;
            sharedRows?.push(item.i);
            const hit={...item,wave:true,block:index,dataset:context.dataset,blockDataset:context.blockDatasets[index],generation:context.generation,
              sourceFrame:block.run?.frame ?? context.scene.animatrix?.sources?.[index]?.frame ?? 0,
              frame:at,lap:0,width:source.W,height:source.H,scene:resultScene,erased:Boolean(run)};
            results.push(hit);
            additions.set(itemKey,hit);
            if(run) {
              const cells=cellsInField(hit,source);
              pendingErasures.push({index,hit,cells});
              nextByBlock[index]=onlyRow+1;
              break;
            }
          }
          next();
        };
        try {
          if(workerUrl.protocol==='file:') {
            loadLocalScripts().then(()=>{if(valid())receive({result:search(payload)});}).catch(error=>fail(error.message || String(error)));
          } else {
            worker=new Worker(workerUrl);
            worker.onmessage=({data})=>receive(data);
            worker.onerror=event=>fail(event.message || 'не удалось запустить фоновый поиск');
            const transfer = [payload.values.buffer];
            if (payload.originalForParity) transfer.push(payload.originalForParity.buffer);
            worker.postMessage(payload, transfer);
          }
        } catch(error) { fail(error.message || String(error)); }
      }
      next();
    }

    function start() {
      timer = 0;
      if (many) { startMany(); return; }
      if (!searching() || !owner || active || (moving && !waitsForFrames()) || (eraseRun && !needsErasure(frame))) return;
      const run = eraseRun;
      const atFrame = frame, atLap = lap, token = revision;
      attempted = frameKey(atFrame, atLap);
      const {W: width, H: height, val} = owner;
      active = true;
      let percent = 0;
      showStatus(searchState(), atFrame, percent);
      function receive(data) {
        if (token !== revision) return;
        if (data.progress) {
          const {phase, done, total} = data.progress;
          // Preparation has its own counters. Show progress of the scan itself.
          if (phase === "search") {
            const next = Math.min(99, Math.floor(100 * done / Math.max(1, total)));
            if (next > percent) {
              percent = next;
              setText(statusPercent, percent + "%");
              showJournalProgress();
            }
          }
          return;
        }
        worker?.terminate(); worker = null; active = false;
        if (data.error) {
          failure = "Поиск не завершён: " + data.error;
          showStatus("Ошибка", atFrame, null, failure);
          if (waitsForFrames()) host.pause();
        } else showResult(data.result, atFrame, atLap, width, height, run);
      }

      try {
        const phaseOrigin = owner.gridFactor ? null : host.phaseOrigin?.();
        const payload = {width, height, values: val.slice(), settings, skip: run ? [] : [...found.keys()],
          includeUnmasked:draftTwo && settings.unmasked,
          onlyRow:run?.next, phaseOrigin};
        if (workerUrl.protocol === "file:") {
          // Chromium blocks workers from file URLs. Classic scripts can still load beside the HTML.
          loadLocalScripts().then(() => {
            if (token === revision) receive({result: search(payload)});
          }).catch(error => receive({error: error.message || String(error)}));
          return;
        }
        worker = new Worker(workerUrl);
        worker.onmessage = ({data}) => receive(data);
        worker.onerror = event => receive({error: event.message || "не удалось запустить фоновый поиск"});
        worker.postMessage(payload, [payload.values.buffer]);
      } catch (error) { receive({error: error.message || String(error)}); }
    }

    function queue() {
      if (!searching() || !owner) { showStatus("Выключен"); return; }
      if (active || timer) return;
      if (!searchableCount) { showStatus(phaseSearch && rowCount() ? "Выберите фазы" : "Нет строк", frame); return; }
      if (foundCount() === searchableCount) return;
      if (moving && !waitsForFrames()) { showStatus("На паузе", frame); return; }
      const key = frameKey(frame, lap);
      if (checked.has(key)) { showComplete(frame); return; }
      if (!many && eraseRun && !needsErasure(frame)) { showStatus(searchState(), frame); return; }
      if (attempted === key) {
        if (failure) showStatus("Ошибка", frame, null, failure);
        return;
      }
      failure = "";
      timer = setTimeout(start, waitsForFrames() ? 0 : 60);
    }

    function blocksEraseStep(source, atFrame, atLap) {
      if (!needsErasure(atFrame)) return false;
      useFrame(source, atFrame, atLap);
      if (failure) invalidate();
      queue();
      return true;
    }

    toggle.addEventListener("click", () => {
      const wasErasing = eraseRun !== null;
      eraseRun = null;
      if (wasErasing && !many) host.erasureModeChanged();
      settings.enabled = wasErasing || !settings.enabled;
      if (settings.enabled) pauseHost();
      change();
    });
    eraseButton?.addEventListener("click", () => {
      if(many)pauseHost();
      eraseRun = eraseRun ? null : {through: -1, next: 0};
      if (!many) host.erasureModeChanged();
      restart();
      host.change(false);
    });
    mode.addEventListener("change", () => { settings.mode = mode.value; changeSearchSetting(); });
    emptyMode?.addEventListener("change", () => {
      settings.emptyMode = emptyMode.value;
      if (settings.emptyMode === "row") settings.mode = "row";
      changeSearchSetting();
    });
    for (const button of switches) button.addEventListener("click", () => {
      const key = button.dataset.sequenceOption;
      if ((key === "everyFrame" && eraseRun) || (draftTwo && isLastReadingMode(key))) return;
      settings[key] = !settings[key];
      changeSearchSetting(key !== "everyFrame");
    });
    again.addEventListener("click", () => {
      pauseHost();
      if (eraseRun || erasures.size) {
        const erased = erasures.size > 0;
        eraseRun = null;
        erasures.clear();
        restart();
        if (erased) {
          if (many) host.undoWaveErasures?.(many);
          else host.undoErasures();
        }
        if (!many) host.erasureModeChanged();
        host.change(false);
        return;
      }
      settings.enabled = true;
      change();
    });
    findings.addEventListener("click", () => {
      pauseHost();
      host.change(false);
      dialog.showModal();
    });
    byId("close").addEventListener("click", () => dialog.close());
    sourceButton.addEventListener("click", () => {
      pauseHost(); host.change(false); error.textContent = "";
      text.value = rows().join("\n");
      editor.showModal();
      highlightSource();
    });
    text.addEventListener("input", highlightSource);
    text.addEventListener("scroll", syncHighlightScroll);
    byId("apply").addEventListener("click", () => {
      try {
        const edited = parseRows(text.value);
        if (journal && edited.length === rows().length && edited.every((word, i) => word === rows()[i])) {
          editor.close();
          return;
        }
        settings.rows = edited;
        editor.close();
        changeSearchSetting();
      }
      catch (failure) { error.textContent = failure.message; }
    });
    byId("initial").addEventListener("click", () => { settings.rows = null; editor.close(); changeSearchSetting(); });
    byId("cancel").addEventListener("click", () => editor.close());
    window.addEventListener("pagehide", invalidate);
    restart();
    const api = {
      mountWindow, statusError,
      capture: () => ({...settings, rows: settings.rows?.slice() || null}),
      captureSession() {
        return {native:copyProfile(many?singleProfile:profile()),wave:copyProfile(many?profile():manyProfile),
          activeMany:!!many,waveKey:many?frameKey(frame,lap):null,pendingWaveHit,focusPending};
      },
      restoreSession(saved, source, context) {
        if(!saved?.native)return;
        invalidate();many=null;singleProfile=null;
        manyProfile=copyProfile(saved.wave);
        useProfile({...copyProfile(saved.native),owner:source});
        if(saved.activeMany && useMany(context,false)) {
          const key=frameKey(frame,lap);
          if(saved.wave?.hitsByFrame.has(saved.waveKey))hitsByFrame.set(key,saved.wave.hitsByFrame.get(saved.waveKey));
          if(saved.wave?.checked.has(saved.waveKey))checked.add(key);
          refreshMarks();
        }
        pendingWaveHit=saved.pendingWaveHit;focusPending=saved.focusPending;
        showStatus(searching()?searchState():"Выключен",frame,checked.has(frameKey(frame,lap))?100:null);
      },
      preserveManyFindings(saved) {
        if(!saved?.wave)return;
        const target=many?profile():manyProfile||emptyProfile();
        target.found=new Map(saved.wave.found);target.chosen=saved.wave.chosen;
        if(many)useProfile(target);else manyProfile=target;
        pendingWaveHit=saved.pendingWaveHit;
      },
      cancelPendingWaveHit() {
        if(pendingWaveHit || chosen?.wave)focusPending=false;
        pendingWaveHit=null;
      },
      restore(saved) {
        // Full scene restoration precedes the engine reset/close. Bind its
        // search settings to the native profile so close cannot restore stale ones.
        leaveMany();
        eraseRun = null;
        erasures.clear();
        if (!many) host.clearErasureOrigin();
        const phases = host.phaseOrigin?.() ?? null;
        phaseKey = JSON.stringify(phases);
        phaseSearch = !!phases;
        settings = {...defaults};
        if (saved && typeof saved === "object") {
          for (const key of Object.keys(defaults)) {
            if (typeof defaults[key] === "boolean" && typeof saved[key] === "boolean") settings[key] = saved[key];
          }
          if (Object.hasOwn(directions, saved.mode)) settings.mode = saved.mode;
          if (Object.hasOwn(emptyModes, saved.emptyMode)) settings.emptyMode = saved.emptyMode;
          if (Array.isArray(saved.rows)) try { settings.rows = parseRows(saved.rows.join("\n")); } catch { /* Use the initial sequence for invalid old settings. */ }
        }
        settings.skipSpaces=settings.dense=true;
        if (journal) settings.everyFrame = true;
        if (draftTwo && !readingModes.some(key => settings[key])) settings.unmasked = true;
        restart();
      },
      waitsForFrames,
      altersField: () => many ? singleProfile.eraseRun !== null || singleProfile.erasures.size > 0 : eraseRun !== null || erasures.size > 0,
      resetErasures(from = 1) {
        leaveMany();
        if (journal) manyProfile = null;
        erasures.clear(); host.clearErasureOrigin(); restart(from);
      },
      discardErasuresAfter, replayErasure, blocksEraseStep,
      updateMany(context, isMoving = false) {
        if (!useMany(context,isMoving)) return;
        const pendingState=pendingWaveHit?.scene?.animatrix, currentState=many.scene.animatrix;
        if(pendingWaveHit && pendingWaveHit.frame===frame && pendingState?.mode===currentState?.mode &&
          (pendingState?.direction ?? 'down')===(currentState?.direction ?? 'down') &&
          (pendingState?.wrapRows ?? false)===(currentState?.wrapRows ?? false) &&
          JSON.stringify(pendingState?.sources)===JSON.stringify(currentState?.sources)) {
          chosen={...pendingWaveHit,dataset:many.dataset};focusPending=true;pendingWaveHit=null;
        }
        if (focusPending && !moving && chosen?.wave && chosen.dataset === many.dataset && chosen.frame === frame) {
          const source=many.blocks[chosen.block]?.source;
          if (source) {
            const cells=currentCells(chosen);
            const text = cells.map(cell => {
              const bit=source.val[cell];
              return bit<0 ? (chosen.emptyAsZero ? 0 : bit) : bit^Number(!!chosen.inverted);
            }).join("");
            if (chosen.erased || text === chosen.text) {
              markWaveCells(source,cells,chosen,true);
              focusPending=false;
              host.focusWave?.(chosen.block,cells,chosen.phase,chosen.phaseFactor);
            }
          }
        }
        queue();
      },
      blocksManyStep(context) {
        if (!useMany(context,false) || !waitsForFrames()) return false;
        if (foundCount()===searchableCount || checked.has(frameKey(frame,0))) return false;
        if (failure) return true;
        queue();return true;
      },
      replayManyErasure(context, blockIndex) {
        const history=many?erasures:manyProfile?.erasures;
        if(!history?.size || !context?.blocks?.[blockIndex])return false;
        const identity=blockDatasetOf(context,blockIndex), hits=history.get(eraseKey(context.pass,blockIndex,identity));
        if(!hits?.length)return false;
        const source=context.blocks[blockIndex].source,cells=[];
        for(const hit of hits) for(const cell of cellsInField(hit,source)) {source.val[cell]=-1;cells.push(cell);}
        host.erasureWaveChanged?.(context,blockIndex,cells);
        return true;
      },
      captureManyErasures(scene, validate = true) {
        const saved=many?profile():manyProfile;
        if(!scene.animatrix)return;
        const identities=(scene.animatrix.sources||[{frame:scene.animatrix.sourceFrame,lap:scene.animatrix.sourceLap}])
          .map((_,index)=>blockDatasetOf({scene},index)),events=[];
        for(const entries of saved?.erasures.values()||[])for(const hit of entries) {
          if(hit.blockDataset!==identities[hit.block] || hit.frame>scene.animatrix.pass)continue;
          events.push({pass:hit.frame,block:hit.block,width:hit.width,height:hit.height,i:hit.i,cells:cellsOf(hit)});
        }
        const source=[],native=many?singleProfile.erasures:erasures;
        const lastSource=Math.max(scene.animatrix.sourceFrame,...(scene.animatrix.sources||[]).map(item=>item.frame));
        for(const [pass,hit] of native)if(pass<=lastSource)
          source.push({pass,block:0,width:hit.width,height:hit.height,i:hit.i,cells:cellsOf(hit)});
        if(!events.length && !source.length && !saved?.eraseRun)return;
        const result={version:1,active:!!saved?.eraseRun,next:(saved?.eraseRun?.nextByBlock||[]).slice(),events,source};
        if(validate)validateWaveErasures(result,scene.animatrix);
        return result;
      },
      restoreManyErasures(scene) {
        const state=scene.animatrix,saved=state?.erasures;
        validateWaveErasures(saved,state);
        leaveMany();
        manyProfile=emptyProfile();
        manyProfile.settings={...settings,rows:settings.rows?.slice()||null};
        if(!saved)return;
        for(const event of saved.source||[])erasures.set(event.pass,
          {frame:event.pass,width:event.width,height:event.height,i:event.i,cells:event.cells.slice()});
        const dataset=datasetOf({scene});
        for(const event of saved.events) {
          const blockDataset=blockDatasetOf({scene},event.block);
          const hit={wave:true,erased:true,dataset,blockDataset,block:event.block,frame:event.pass,width:event.width,height:event.height,
            i:event.i,cells:event.cells.slice()};
          const key=eraseKey(event.pass,event.block,blockDataset),entries=manyProfile.erasures.get(key)||[];
          entries.push(hit);manyProfile.erasures.set(key,entries);
        }
        if(saved.active)manyProfile.eraseRun={through:state.pass,next:saved.next.length?Math.min(...saved.next):0,nextByBlock:saved.next.slice()};
      },
      leaveMany,
      blocksStep(source, atFrame, atLap) {
        if (!waitsForFrames()) return false;
        useFrame(source, atFrame, atLap);
        if (awaitingPaint) return true;
        if (eraseRun) return blocksEraseStep(source, atFrame, atLap);
        if (found.size === searchableCount || checked.has(frameKey(frame, lap))) return false;
        if (failure) invalidate();
        queue();
        return true;
      },
      update(source, atFrame, isMoving, atLap) {
        leaveMany();
        useFrame(source, atFrame, atLap);
        awaitingPaint = false;
        moving = isMoving;
        if (focusPending && !moving && chosen.frame === frame && chosen.lap === lap) {
          focusPending = false;
          refreshMarks();
          host.focus(currentCells(chosen), chosen.phase, chosen.phaseFactor,owner);
        }
        queue();
      },
      readsGrid:()=>settings.enabled&&!eraseRun,
      gridMarks(source){
        return owner===source&&frame===0&&!many&&settings.enabled&&!eraseRun ? {matched,selected} : null;
      },
      has(source, atFrame, cell, inPhase = false, factor) {
        if (many) return phaseSearch===inPhase && searching() && frame===atFrame &&
          manyValues.get(source)===source.val && matchedMany.get(source)?.has(cell) === true;
        return phaseSearch === inPhase && searching() && owner === source && frame === atFrame && (matchedLevels.size ? !!matchedLevels.get(factor)?.has(cell) : matched.has(cell));
      },
      emptyMarks(source, atFrame, inPhase = false) {
        if (many && phaseSearch === inPhase && searching() && frame === atFrame && manyValues.get(source) === source.val) {
          return emptyMany.get(source);
        }
      },
      selected: (cell,source,factor) => many ? selectedMany.get(source)?.has(cell) === true : selectedLevels.size ? !!selectedLevels.get(factor)?.has(cell) : selected.has(cell),
      invalidate, restart, syncTarget
    };
    return api;
  }
  window.MayatnikRhombSequenceSearch = {mount,validateWaveErasures};
})();
