/* У каждой новости есть миниатюра. В большом просмотре можно показать исходное видео или GIF. */
(() => {
  'use strict';
  const news = document.querySelector('.novoe');
  const preview = news?.querySelector('.nv-pic');
  const imageLink = preview?.querySelector('.nv-image-link');
  const image = preview?.querySelector('img');
  const video = preview?.querySelector('.nv-video');
  if (!preview || !imageLink || !image || !video) return;
  const rows = news.querySelectorAll('ol > li');
  const connector = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  const line = document.createElementNS(connector.namespaceURI, 'path');
  connector.classList.add('nv-connector');
  connector.setAttribute('aria-hidden', 'true'); connector.setAttribute('hidden', '');
  line.setAttribute('fill', 'none'); line.setAttribute('stroke', 'currentColor');
  line.setAttribute('stroke-width', '1'); line.setAttribute('vector-effect', 'non-scaling-stroke');
  connector.append(line); news.append(connector);
  let activeLink = null;
  function updateConnector() {
    if (!activeLink) { connector.setAttribute('hidden', ''); return; }
    const bounds = news.getBoundingClientRect(), target = preview.getBoundingClientRect();
    const date = (activeLink.closest('li').querySelector('time') || activeLink).getBoundingClientRect();
    if (target.left <= date.right || date.bottom < 0 || date.top > window.innerHeight) {
      connector.setAttribute('hidden', '');
      return;
    }
    const sx = date.right - bounds.left + 6, sy = (date.top + date.bottom) / 2 - bounds.top;
    const gap = 5;
    const left = target.left - bounds.left - gap, right = target.right - bounds.left + gap;
    const top = target.top - bounds.top - gap, bottom = target.bottom - bounds.top + gap;
    const join = Math.max(top, Math.min(bottom, sy));
    line.setAttribute('d', `M ${sx} ${sy} H ${left} V ${join} V ${top} H ${right} V ${bottom} H ${left} V ${join}`);
    connector.setAttribute('viewBox', `0 0 ${bounds.width} ${bounds.height}`);
    connector.removeAttribute('hidden');
  }
  let resizeFrame = 0;
  const scheduleConnector = () => { cancelAnimationFrame(resizeFrame); resizeFrame = requestAnimationFrame(updateConnector); };
  window.addEventListener('resize', scheduleConnector);
  const header = document.querySelector('.reader-head');
  let previousY = window.scrollY;
  let scrollFrame = 0;
  function previewLastVisible() {
    scrollFrame = 0;
    const bottom = window.innerHeight;
    const top = Math.max(0, header?.getBoundingClientRect().bottom || 0);
    const area = news.getBoundingClientRect();
    if (area.bottom <= top || area.top >= bottom || !preview.offsetWidth) return;
    // Проверяем текст названия. Видимой кромки миниатюры или отступа недостаточно.
    for (let i = rows.length - 1; i >= 0; i--) {
      const title = rows[i].querySelector('.nv-title');
      if (!title) continue;
      const rect = title.getBoundingClientRect();
      if (rect.bottom <= top) break;
      if (rect.top >= bottom) continue;
      const visible = Math.min(bottom,rect.bottom) - Math.max(top,rect.top);
      const lineHeight = parseFloat(getComputedStyle(title).lineHeight) || rect.height;
      if (visible >= Math.min(lineHeight,rect.height) * .75) {
        show(title.querySelector('a'));
        break;
      }
    }
  }
  window.addEventListener('scroll', () => {
    const y = window.scrollY;
    if (y < previousY && !scrollFrame) scrollFrame = requestAnimationFrame(previewLastVisible);
    if (y > previousY && scrollFrame) {
      cancelAnimationFrame(scrollFrame);
      scrollFrame = 0;
    }
    previousY = y;
    scheduleConnector();
  }, {passive:true});
  if (typeof ResizeObserver === 'function') new ResizeObserver(scheduleConnector).observe(news);
  document.fonts?.ready.then(scheduleConnector);
  function firstMedia(link) {
    if (!link.matches('a[href^="#"]')) return null;
    let id;
    try { id = decodeURIComponent(link.hash.slice(1)); } catch { return null; }
    const heading = document.getElementById(id);
    if (!heading) return null;
    for (let node = heading.nextElementSibling; node; node = node.nextElementSibling) {
      if (/^H[123]$/.test(node.tagName)) break;
      const found = node.matches('img[src],video') ? node : node.querySelector('img[src],video');
      if (found && (found.getAttribute('src') || found.querySelector('source[src]'))) return found;
    }
    return null;
  }
  function show(link) {
    if (!link || activeLink === link) return;
    activeLink?.closest('li')?.classList.remove('is-preview');
    activeLink = link;
    link.closest('li').classList.add('is-preview');
    const thumb = link.closest('li').querySelector('.nv-thumb');
    const source = firstMedia(link);
    const label = link.textContent.trim();
    const still = thumb?.src || link.dataset.preview || source?.poster || source?.src;
    if (!still) return;
    if (!video.hidden) {
      video.onerror = null;
      video.pause();
      video.hidden = true;
      video.removeAttribute('src');
      video.removeAttribute('poster');
      video.load();
    }
    imageLink.href = link.href;
    imageLink.title = label;
    image.alt = label;
    imageLink.hidden = false;
    image.onerror = null;
    image.src = still;
    if (source?.tagName === 'VIDEO') {
      video.muted = true;
      video.setAttribute('aria-label', source.getAttribute('aria-label') || label);
      video.poster = source.poster || still;
      video.onerror = () => {
        if (activeLink !== link) return;
        video.hidden = true;
        imageLink.hidden = false;
      };
      video.src = source.src || source.querySelector('source[src]').src;
      video.hidden = false;
      imageLink.hidden = true;
      video.play().catch(() => {}); // При запрете автозапуска доступны постер и кнопка пуска.
    } else if (source && still !== source.src && /\.gif(?:[?#]|$)/i.test(source.src)) {
      image.onerror = () => {
        image.onerror = null;
        if (activeLink === link) image.src = still;
      };
      image.src = source.src;
    }
    scheduleConnector();
  }
  for (const row of rows) {
    const first = row.querySelector('a');
    if (!first) continue;
    // Неподвижный указатель при прокрутке тоже вызывает pointerenter.
    row.addEventListener('pointermove', e => {
      if (e.pointerType !== 'touch') show(e.target.closest('a') || first);
    });
    for (const link of row.querySelectorAll('a')) {
      link.addEventListener('focus', () => show(link));
    }
  }
  if (rows.length) show(rows[0].querySelector('a'));
})();
