// Included on galleries and download pages by build.py. Local checkouts use their own files.
(() => {
  const files = /* IMAGE_URLS */ {};
  const byURL = new Map(Object.entries(files).map(([path, url]) => [url, path]));
  window.pagesImageURL = relative => files[new URL(relative, document.baseURI).pathname] || relative;

  // The media domain serves media inline. Use the same pinned Git bytes for
  // download links because cross-origin <a download> can open the file instead.
  document.addEventListener('click', async event => {
    if (event.defaultPrevented || event.button || event.ctrlKey || event.metaKey || event.altKey || event.shiftKey) return;
    const link = event.target.closest('a[download]');
    const path = link && byURL.get(link.href);
    if (!path) return;
    event.preventDefault();
    try {
      const response = await fetch('/* RAW_BASE */' + path);
      if (!response.ok) throw Error('HTTP ' + response.status);
      const a = document.createElement('a');
      a.href = URL.createObjectURL(await response.blob());
      a.download = link.download || path.split('/').pop();
      document.body.append(a);
      a.click();
      a.remove();
      setTimeout(() => URL.revokeObjectURL(a.href), 60000);
    } catch {
      location.assign(link.href);
    }
  });
})();
