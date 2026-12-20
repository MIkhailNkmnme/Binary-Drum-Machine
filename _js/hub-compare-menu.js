/* Меню страниц открыто при входе. Кнопка и Escape одинаковы для телефона и компьютера. */
(() => {
  'use strict';
  const drawers = [...document.querySelectorAll('.hubCompareDrawer')].filter(drawer => drawer.querySelector('.hubCompareDrawerBody'));
  const menuHandle = document.getElementById('hubMenuHandle');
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

  function menuOpen() { return document.body.classList.contains('hubMenuOpen'); }
  function setMenu(open) {
    document.body.classList.toggle('hubMenuOpen',open);
    menuHandle.setAttribute('aria-expanded',String(open));
    menuHandle.title = open ? 'Свернуть меню страниц' : 'Развернуть меню страниц';
  }
  menuHandle.addEventListener('click', () => setMenu(!menuOpen()));

  document.addEventListener('keydown', event => {
    keyboard = true;
    if (event.key !== 'Escape') return;
    if (menuOpen()) { setMenu(false); menuHandle.focus(); }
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
