/* Хаб и Ромб · сброс настроек v0.002 */
(() => {
  'use strict';
  const pendingKey = 'zerk_settings_reset_request';
  const backupKey = 'zerk_settings_before_reset';
  const owns = key => key !== 'zerk_hub_pered_sbrosom' && (
    key.startsWith('zerk_hub_') || key.startsWith('zerk_mayatnik_rhomb') ||
    key.startsWith('romb-draft-two-') || /^romb-(presets|phase|search|share)-tab-position$/.test(key) ||
    ['romb-overview-position','romb-side-minimap-position','romb-wave-sources-v1','romb-presets-gallery-tab'].includes(key) ||
    key.startsWith('romb-groups-') || key === 'romb-zen-button-positions' || key === 'romb-sections-open' ||
    key.startsWith('grozd:hub') || key.startsWith('grozd-pan:hub'));
  function keys(storage) {
    const found = [];
    for (let i = 0; i < storage.length; i++) {
      const key = storage.key(i);
      if (key && owns(key)) found.push(key);
    }
    return found;
  }
  // Run before any settings reader, after the old page's unload handlers.
  try {
    const request = JSON.parse(sessionStorage.getItem(pendingKey));
    if (window.parent === window && request?.url === location.href) {
      for (const key of keys(localStorage)) localStorage.removeItem(key);
      for (const key of keys(sessionStorage)) sessionStorage.removeItem(key);
      sessionStorage.removeItem(pendingKey);
    }
  } catch (error) {
    window.addEventListener('DOMContentLoaded', () => alert('Не удалось завершить сброс настроек: ' + error.message), {once:true});
  }
  function resetAll() {
    if (window.parent !== window) {
      window.parent.postMessage({type:'zerk-hub-reset-settings'}, location.origin === 'null' ? '*' : location.origin);
      return;
    }
    try {
      const saved = {};
      for (const key of keys(localStorage)) saved[key] = localStorage.getItem(key);
      localStorage.setItem(backupKey, JSON.stringify({at:new Date().toISOString(),settings:saved}));
      const url = new URL(location.href), version = url.searchParams.get('v');
      url.search = ''; url.hash = '';
      if (version) url.searchParams.set('v', version);
      sessionStorage.setItem(pendingKey, JSON.stringify({url:url.href}));
      // Dropping just #romb= is a same-document navigation. The reset must
      // run on a new document, before any preferences or reload scene are read.
      if (url.search === location.search) {
        history.replaceState(null, '', url.href);
        location.reload();
      } else location.replace(url.href);
    } catch (error) {
      alert('Не удалось сбросить настройки: ' + error.message);
    }
  }
  document.addEventListener('click', event => {
    if (!event.target.closest('[data-reset-all-settings]')) return;
    event.preventDefault(); resetAll();
  });
  window.ZerkHubRhombSettings = {resetAll};
})();
