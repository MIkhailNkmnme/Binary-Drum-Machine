/* Водяной знак АзъБукъ v0.001 · общие полигоны для экрана и видео. */
(() => {
  'use strict';
  const brand = 'Zerkalius · 1001100.online';
  const pitch = 36, lineHeight = 58;
  const glyphs = () => window.AzbukKraftwerkSegment.polygons;
  const glyph = ch => ch === '·' ? [[[13,22],[18,22],[18,27],[13,27]]] : glyphs()[ch] || glyphs()['?'];
  function layout(scene) {
    const lines = scene ? [scene, brand] : [brand];
    return {lines, width:Math.max(...lines.map(line => [...line].length * pitch)), height:(lines.length - 1) * lineHeight + 48};
  }
  function polygons(scene, visit) {
    const box = layout(scene);
    box.lines.forEach((line, row) => {
      const left = (box.width - [...line].length * pitch) / 2;
      [...line].forEach((ch, col) => {
        for (const points of glyph(ch)) visit(points.map(([x,y]) => [x + left + col * pitch, y + row * lineHeight]));
      });
    });
    return box;
  }
  function mount(element, scene = '') {
    if (!element || element.dataset.watermarkScene === scene) return;
    const box = layout(scene), ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', '0 0 ' + box.width + ' ' + box.height);
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = 'display:block;width:' + box.width / 48 + 'em;max-width:100%;height:auto;fill:currentColor';
    polygons(scene, points => {
      const polygon = document.createElementNS(ns, 'polygon');
      polygon.setAttribute('points', points.map(point => point.join(',')).join(' '));
      svg.append(polygon);
    });
    element.replaceChildren(svg);
    element.setAttribute('aria-label', box.lines.join(' · '));
    element.dataset.watermarkScene = scene;
  }
  function paint(context, width, height, scene = '') {
    const box = layout(scene);
    const fontHeight = Math.max(10, Math.round(Math.min(width / 30, height / 36)));
    const padding = Math.max(3, Math.round(fontHeight / 3)), margin = Math.max(4, Math.round(fontHeight / 2));
    const scale = Math.min(fontHeight / 48, Math.max(1, width - 2 * (padding + margin)) / box.width);
    const textWidth = box.width * scale, textHeight = box.height * scale;
    const left = (width - textWidth) / 2, top = height - margin - padding - textHeight;
    context.save();
    context.fillStyle = 'rgba(0,0,0,.82)';
    context.fillRect(left - padding, top - padding, textWidth + padding * 2, textHeight + padding * 2);
    context.strokeStyle = 'rgba(255,255,255,.5)'; context.lineWidth = 1;
    context.strokeRect(left - padding, top - padding, textWidth + padding * 2, textHeight + padding * 2);
    context.translate(left, top); context.scale(scale, scale); context.fillStyle = '#fff';
    context.beginPath();
    polygons(scene, points => {
      points.forEach(([x,y], index) => index ? context.lineTo(x,y) : context.moveTo(x,y));
      context.closePath();
    });
    context.fill(); context.restore();
  }
  window.ZerkaliusWatermark = {mount, paint};
})();
