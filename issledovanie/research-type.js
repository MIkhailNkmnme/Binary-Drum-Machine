// Один размер текста для Исследований и Атласа. Применяем до первой отрисовки.
(() => {
  const key = 'zerkalius.research.font';
  const root = document.documentElement;
  let scale = 100;
  try {
    const value = Number(localStorage.getItem(key));
    if (value >= 80 && value <= 180 && value % 10 === 0) scale = value;
  } catch {}
  root.style.fontSize = scale + '%';
  document.addEventListener('DOMContentLoaded', () => {
    const tools = document.querySelector('.reader-size');
    if (!tools) return;
    const [less, reset, more] = tools.querySelectorAll('button');
    function update() {
      less.disabled = scale <= 80;
      more.disabled = scale >= 180;
      reset.textContent = scale + '%';
    }
    function change(value) {
      if (value === scale) return;
      // Фиксируем видимую строку длинного абзаца или верх блока, если курсор в промежутке.
      const y = Math.min(120, innerHeight / 3);
      const x = Math.round(innerWidth * .32);
      const node = document.elementFromPoint(x,y);
      let mark = node?.closest('li,p,h1,h2,h3,h4,figure,tr,pre,article,section');
      if (mark && document.caretRangeFromPoint) {
        const range = document.caretRangeFromPoint(x,y);
        if (range && mark.contains(range.startContainer) && range.getBoundingClientRect().height) mark = range;
      }
      // На разделителе между абзацами берём ближайший видимый блок.
      if (!mark) {
        for (let dy=15; dy<innerHeight-y && !mark; dy+=24) {
          mark = document.elementFromPoint(x,y+dy)?.closest('li,p,h1,h2,h3,h4,figure,tr,pre,article,section');
        }
      }
      const at = mark?.getBoundingClientRect().top;
      root.style.overflowAnchor = 'none';
      const keep = window.scrollY > 100;
      scale = value;
      root.style.fontSize = scale + '%';
      update();
      if (mark && keep) {
        const restore = () => window.scrollBy(0, mark.getBoundingClientRect().top - at);
        restore();
        requestAnimationFrame(() => { restore(); root.style.overflowAnchor = ''; });
      } else root.style.overflowAnchor = '';
      try { localStorage.setItem(key, String(scale)); } catch {}
    }
    less.onclick = () => change(scale - 10);
    more.onclick = () => change(scale + 10);
    reset.onclick = () => change(100);
    update();
  });
})();
