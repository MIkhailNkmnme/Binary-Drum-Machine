/* Escape folds the page columns while leaving their headings accessible. */
(() => {
  'use strict';
  const drawers = [...document.querySelectorAll('.hubCompareDrawer')].filter(drawer => drawer.querySelector('.hubCompareDrawerBody'));
  let keyboard = false;

  function openDrawer(drawer, value) {
    drawer.toggleAttribute('data-open', value);
    drawer.querySelector('.hubCompareHandle').setAttribute('aria-expanded', String(value));
    drawer.querySelector('.hubCompareDrawerBody').inert = !value;
  }
  function closeDrawers() { drawers.forEach(drawer => openDrawer(drawer, false)); }

  drawers.forEach(drawer => {
    const handle = drawer.querySelector('.hubCompareHandle');
    drawer.addEventListener('pointerenter', event => { if (event.pointerType !== 'touch') openDrawer(drawer, true); });
    drawer.addEventListener('pointerleave', event => { if (event.pointerType !== 'touch' && !keyboard) openDrawer(drawer, false); });
    drawer.addEventListener('focusin', () => { if (keyboard) openDrawer(drawer, true); });
    drawer.addEventListener('focusout', event => { if (!drawer.contains(event.relatedTarget)) openDrawer(drawer, false); });
    handle.addEventListener('click', () => openDrawer(drawer, !drawer.hasAttribute('data-open')));
  });

  document.addEventListener('keydown', event => {
    keyboard = true;
    if (event.key !== 'Escape') return;
    for (const group of document.querySelectorAll('#hubSidebarMenu .hubRailScroll > details[open]')) {
      if (group.contains(document.activeElement)) group.querySelector('summary').focus();
      group.open=false;
    }
    const active = document.activeElement?.closest?.('.hubCompareDrawer');
    active?.querySelector('.hubCompareHandle').focus();
    closeDrawers();
  });
  document.addEventListener('pointerdown', event => {
    keyboard = false;
    if (!event.target.closest?.('.hubCompareDrawer')) closeDrawers();
  });
  document.addEventListener('hubSceneChange', closeDrawers);
  window.addEventListener('blur', closeDrawers);
})();
