/* Водяной знак 8-bit Operator v0.003 · экран и видео. */
(() => {
  'use strict';
  const brand = 'Zerkalius · 1001100.online';
  const family = '"BitByte Operator", monospace';
  const advance = ch => ch === '1' || ch === ' ' ? .5 : 1;
  const lineWidth = line => [...line].reduce((width,ch) => width + advance(ch), 0);
  const linesFor = (scene, inline) => scene ? inline ? [scene + ' · ' + brand] : [scene, brand] : [brand];
  function ready() { return document.fonts.load('16px "BitByte Operator"', brand + 'РОМБ-МАЯТНКЪ'); }
  function mount(element, scene = '', inline = false) {
    const key = scene + '/' + inline;
    if (!element || element.dataset.watermarkScene === key) return;
    const lines = linesFor(scene, inline), rows = [];
    element.style.fontFamily = family;
    for (const line of lines) {
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:center;white-space:nowrap;line-height:1.3';
      for (const ch of line) {
        const cell = document.createElement('span');
        cell.style.cssText = 'display:inline-block;flex:none;width:' + advance(ch) + 'ch;text-align:left';
        const ink = document.createElement('span'); ink.textContent = ch;
        if (ch === '1') ink.style.cssText = 'display:inline-block;transform:scaleX(.65);transform-origin:left center';
        cell.append(ink); row.append(cell);
      }
      rows.push(row);
    }
    element.replaceChildren(...rows);
    element.setAttribute('aria-label', lines.join(' · '));
    element.dataset.watermarkScene = key;
  }
  function paint(context, width, height, scene = '') {
    const lines = linesFor(scene, false), columns = Math.max(...lines.map(lineWidth));
    let font = Math.max(10, Math.round(Math.min(width / 30, height / 36)));
    const padding = Math.max(3, Math.round(font / 3)), margin = Math.max(4, Math.round(font / 2));
    context.save(); context.font = font + 'px ' + family;
    let unit = context.measureText('0').width;
    const available = Math.max(1, width - 2 * (padding + margin));
    if (unit * columns > available) { font *= available / (unit * columns); context.font = font + 'px ' + family; unit = context.measureText('0').width; }
    const textWidth = unit * columns, textHeight = font * (lines.length * 1.3);
    const left = (width - textWidth) / 2, top = height - margin - padding - textHeight;
    context.fillStyle = 'rgba(0,0,0,.85)';
    context.fillRect(left - padding, top - padding, textWidth + 2 * padding, textHeight + 2 * padding);
    context.strokeStyle = 'rgba(255,255,255,.5)'; context.lineWidth = 1;
    context.strokeRect(left - padding, top - padding, textWidth + 2 * padding, textHeight + 2 * padding);
    context.fillStyle = '#fff'; context.textAlign = 'left'; context.textBaseline = 'top';
    lines.forEach((line,row) => {
      let x = left + (textWidth - lineWidth(line) * unit) / 2;
      const y = top + row * font * 1.3;
      for (const ch of line) {
        context.save(); context.translate(x,y);
        if (ch === '1') context.scale(.65,1);
        context.fillText(ch,0,0); context.restore(); x += advance(ch) * unit;
      }
    });
    context.restore();
  }
  window.ZerkaliusWatermark = {mount,paint,ready};
})();
