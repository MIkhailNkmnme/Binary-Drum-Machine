(() => {
  'use strict';
  /* Сцены Хаба v0.040 */
  const scenes = [...document.querySelectorAll('#hubSceneButtons [data-hub-scene]')];
  const rhomb = document.getElementById('hubRhombSceneFrame');
  const sceneLink = document.getElementById('hubRhombSceneLink');
  const mode = document.getElementById('hubFourTriangles');
  const colours = document.getElementById('hubFourAxisColour');
  const direction = document.getElementById('hubFourVertical');
  const frame = document.getElementById('hubFourFrame');
  const original = document.getElementById('hubXorBackground');
  const pause = document.getElementById('hubComparePause');
  const compareZen = document.getElementById('hubCompareZen');
  const toolsHandle = document.querySelector('#hubCompareViewDrawer > .hubCompareHandle');
  const compareToolsTitle = toolsHandle?.title;
  const compareToolsLabel = toolsHandle?.getAttribute('aria-label');
  const fourToolsLabel = 'Четыре треугольника: цвет осей и движение';
  const fourKey = 'zerk_hub_four_triangles';
  const sceneKey = 'zerk_hub_active_scene';
  const query = new URLSearchParams(location.search);
  let scene = 'rhomb', axes = false, vertical = false, pausedOriginal = false;

  try {
    const saved = JSON.parse(localStorage.getItem(fourKey));
    axes = saved?.axes === true;
    vertical = saved?.vertical === true;
    const chosen = localStorage.getItem(sceneKey);
    if (scenes.some(button => button.dataset.hubScene === chosen)) scene = chosen;
  } catch { /* Keep the default scene. */ }

  if (query.has('scene')) scene = 'compare';
  if (query.get('four') === 'axes' || query.get('four') === 'vertical') {
    scene = 'four';
    axes = true;
    if (query.get('four') === 'vertical') vertical = true;
  }

  function send(view, message) {
    if (view.hasAttribute('src')) view.contentWindow?.postMessage(message, location.origin === 'null' ? '*' : location.origin);
  }

  function sync() {
    const fourOpen = scene === 'four';
    const rhombOpen = scene === 'rhomb';
    const embedded = fourOpen || rhombOpen;
    rhomb.hidden = !rhombOpen;
    frame.hidden = !fourOpen;
    document.body.classList.toggle('hub-four-active', fourOpen);
    document.body.classList.toggle('hub-rhomb-active', rhombOpen);
    window.ZerkaliusWatermark.mount(document.getElementById('hubWatermark'), rhombOpen ? 'РОМБ-МАЯТНКЪ' : '');
    for (const button of scenes) {
      const active = button.dataset.hubScene === scene;
      button.setAttribute('aria-pressed', String(active));
    }
    if (toolsHandle) {
      toolsHandle.title = fourOpen ? fourToolsLabel : compareToolsTitle;
      toolsHandle.setAttribute('aria-label', fourOpen ? fourToolsLabel : compareToolsLabel);
    }
    mode.setAttribute('aria-pressed', String(fourOpen));
    mode.classList.toggle('gz-on', fourOpen);
    colours.setAttribute('aria-pressed', String(fourOpen && axes));
    direction.setAttribute('aria-pressed', String(fourOpen && vertical));
    if (fourOpen && !frame.hasAttribute('src')) frame.src = 'mayatnik/romb.html?hub=four&v=137';
    if (rhombOpen && !rhomb.hasAttribute('src')) {
      const url = new URL(sceneLink.href);
      url.searchParams.set('hub', 'scene');
      url.searchParams.set('startFrame', '500');
      url.searchParams.set('v', '137');
      rhomb.src = url.href;
    }
    if (embedded && !pausedOriginal && !pause.disabled && original.dataset.paused === 'false') {
      pause.click();
      pausedOriginal = true;
    }
    if (!embedded && pausedOriginal) {
      if (original.dataset.paused === 'true') pause.click();
      pausedOriginal = false;
    }
    send(frame, {type: 'zerk-hub-four', active: fourOpen, axes, vertical});
    send(rhomb, {type: 'zerk-hub-rhomb-scene', active: rhombOpen});
  }

  function choose(value) {
    if (scene !== value) document.dispatchEvent(new Event('hubSceneChange'));
    scene = value;
    sync();
    try {
      localStorage.setItem(sceneKey, scene);
      localStorage.setItem(fourKey, JSON.stringify({open: scene === 'four', axes, vertical}));
    } catch { /* Optional preferences. */ }
  }

  for (const button of scenes) button.addEventListener('click', () => {
    const next = button.dataset.hubScene;
    if (next === 'compare' && document.body.classList.contains('hubCompareZen')) compareZen?.click();
    choose(next);
  });
  mode.addEventListener('click', () => choose(scene === 'four' ? 'compare' : 'four'));
  colours.addEventListener('click', () => {
    axes = scene !== 'four' || !axes;
    choose('four');
  });
  direction.addEventListener('click', () => {
    vertical = scene !== 'four' || !vertical;
    choose('four');
  });
  frame.addEventListener('load', sync);
  rhomb.addEventListener('load', sync);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && !event.defaultPrevented && scene !== 'compare') choose('compare');
  });
  window.addEventListener('message', event => {
    if (event.origin !== location.origin) return;
    if (scene === 'four' && event.source === frame.contentWindow && event.data?.type === 'zerk-hub-four-close') choose('compare');
    if (scene === 'rhomb' && event.source === rhomb.contentWindow && event.data?.type === 'zerk-hub-rhomb-scene-close') choose('compare');
  });
  sync();
})();
