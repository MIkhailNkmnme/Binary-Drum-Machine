(() => {
  const motif = document.querySelector('.intro-motif-image');
  motif?.addEventListener('click', () => {
    motif.setAttribute('aria-pressed', String(motif.getAttribute('aria-pressed') !== 'true'));
  });

  const viewer = document.getElementById('image-viewer');
  if (typeof viewer.showModal !== 'function') return;

  const original = document.getElementById('viewer-original');
  const stage = document.getElementById('viewer-stage');
  const error = document.getElementById('viewer-error');
  const name = document.getElementById('viewer-name');
  const size = document.getElementById('viewer-size');
  const summary = document.getElementById('viewer-summary');
  const scene = document.getElementById('viewer-scene');
  const sceneStatus = document.getElementById('viewer-scene-status');
  const shell = viewer.querySelector('.viewer-shell');
  const expand = document.getElementById('viewer-expand');
  const mayatnik = '/mayatnik/Zerkalius-mayatnik.html';
  let selected = null;
  let cancelMedia = null;

  function clearStage() {
    cancelMedia?.();
    cancelMedia = null;
    const video = stage.querySelector('video');
    stage.replaceChildren();
    if (video) {
      video.pause();
      video.removeAttribute('src');
      video.load();
    }
  }

  function showScene(url, label) {
    scene.href = url;
    scene.textContent = label;
    scene.hidden = false;
  }

  function sceneTarget(code) {
    if (/^0\.[A-Za-z0-9_-]+$/.test(code)) {
      try {
        const payload = code.slice(2);
        const binary = atob(payload.replace(/-/g, '+').replace(/_/g, '/'));
        const value = JSON.parse(new TextDecoder().decode(Uint8Array.from(binary, c => c.charCodeAt(0))));
        if (value?.version === 2 && value.settings && typeof value.settings === 'object' &&
            !Array.isArray(value.settings) && Array.isArray(value.routes)) {
          return {url: '/mayatnik/romb-2.html#romb=' + payload, label: 'Открыть кадр в Ромбе 2'};
        }
      } catch { /* Older scene codes retain the standard Mayatnik route. */ }
    }
    return {url: mayatnik + '#s=' + code, label: 'Открыть кадр в Маятнике'};
  }

  async function describeScene(link, figure) {
    scene.hidden = true;
    scene.removeAttribute('href');
    sceneStatus.textContent = '';
    if (link.dataset.kind === 'video' || link.dataset.kind === 'gif') {
      const start = figure?.querySelector('a[data-recording-start]');
      if (start) showScene(start.href, start.textContent);
      return;
    }
    if (link.dataset.scene) {
      sceneStatus.textContent = 'Загрузка параметров кадра…';
      try {
        const code = await window.MayatnikJournal.scene(link.dataset.scene);
        if (!code) throw new Error();
        if (selected !== link || !viewer.open) return;
        sceneStatus.textContent = '';
        const target = sceneTarget(code);
        showScene(target.url, target.label);
      } catch {
        if (selected !== link || !viewer.open) return;
        sceneStatus.textContent = 'Параметры кадра не загрузились.';
        showScene(mayatnik, 'Открыть Маятник');
      }
      return;
    }
    const article = link.closest('article');
    const source = figure?.querySelector('figcaption a[href]:not([data-view-image])');
    const recipe = article?.querySelector('.recipe p > a[href*="Zerkalius-mayatnik.html#"], .recipe p > a[href*="Zerkalius-mayatnik.html?"], .recipe .entry-links a[href*="?scene="]');
    if (source) {
      showScene(source.href, source.href.includes('Zerkalius-mayatnik.html') ? 'Открыть кадр в Маятнике' : source.textContent.trim());
    } else if (recipe) {
      showScene(recipe.href, recipe.href.includes('Zerkalius-mayatnik.html') ? 'Исходное поле в Маятнике' : recipe.textContent.trim());
    } else if (article?.id === 'from-mayatnik' && link.dataset.kind !== 'video' && link.dataset.kind !== 'gif') {
      showScene(mayatnik, 'Открыть Маятник');
    }
  }

  function setExpanded(value) {
    viewer.classList.toggle('viewer-expanded', value);
    expand.setAttribute('aria-pressed', String(value));
    expand.textContent = value ? 'Свернуть' : 'Во весь экран';
  }
  expand.addEventListener('click', () => {
    const value = !viewer.classList.contains('viewer-expanded');
    setExpanded(value);
    if (value) shell.requestFullscreen?.().catch(() => {});
    else if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
  });
  shell.addEventListener('fullscreenchange', () => setExpanded(document.fullscreenElement === shell));

  document.getElementById('journal').addEventListener('click', event => {
    const link = event.target.closest('a[data-view-image]');
    if (!link || event.defaultPrevented || event.button !== 0 ||
        event.ctrlKey || event.metaKey || event.shiftKey || event.altKey) return;

    event.preventDefault();
    selected = link;
    const figure = link.closest('figure');
    const thumbnail = figure?.querySelector('img');
    const video = link.dataset.kind === 'video';
    const media = video ? document.createElement('video') : new Image();
    const title = figure?.querySelector('.figure-name')?.textContent.trim();
    const description = link.querySelector('img')?.alt || title || link.textContent.trim();
    name.textContent = title || description;
    if (video) {
      media.controls = true;
      media.playsInline = true;
      media.preload = 'metadata';
      media.setAttribute('aria-label', description);
    } else {
      media.alt = description;
      media.decoding = 'async';
    }
    const caption = figure?.querySelector('figcaption p')?.textContent.trim();
    summary.textContent = link.dataset.summary || caption || (thumbnail?.alt !== name.textContent ? thumbnail?.alt : '') || '';
    summary.hidden = !summary.textContent;
    size.textContent = '';
    media.addEventListener(video ? 'loadedmetadata' : 'load', () => {
      if (!stage.contains(media)) return;
      const width = video ? media.videoWidth : media.naturalWidth;
      const height = video ? media.videoHeight : media.naturalHeight;
      if (width && height) size.textContent = width + ' × ' + height + ' пикс.';
    }, { once: true });
    media.addEventListener('journal-media-error', () => {
      if (stage.contains(media)) {
        clearStage();
        error.textContent = video ? 'Не удалось воспроизвести видео.' : 'Картинка не загрузилась.';
        error.hidden = false;
      }
    }, { once: true });

    original.href = window.MayatnikJournal.mediaLink(link.href);
    error.hidden = true;
    clearStage();
    stage.append(media);
    viewer.toggleAttribute('data-view-natural-size', link.hasAttribute('data-view-natural-size'));
    viewer.showModal();
    viewer.dataset.key = link.closest('[data-journal-key]')?.dataset.journalKey || new URL(link.href).pathname.replace(/^\/+/, '');
    viewer.dataset.label = name.textContent;
    document.dispatchEvent(new Event('journal-image-open'));
    describeScene(link, figure);
    cancelMedia = window.MayatnikJournal.loadMedia(media, link.href);
  });

  const outsideImage = target => !target.closest('img, video, .viewer-info, .viewer-toolbar, [data-view-natural-size] .viewer-stage');
  let pressedOutside = false;
  viewer.addEventListener('pointerdown', event => {
    pressedOutside = event.button === 0 && outsideImage(event.target);
  });
  viewer.addEventListener('click', event => {
    const dismiss = pressedOutside && outsideImage(event.target);
    pressedOutside = false;
    if (dismiss) viewer.close();
  });
  viewer.addEventListener('close', () => {
    if (viewer.open) return;
    selected = null;
    if (document.fullscreenElement === shell) document.exitFullscreen().catch(() => {});
    setExpanded(false);
    viewer.removeAttribute('data-view-natural-size');
    clearStage();
  });
})();
