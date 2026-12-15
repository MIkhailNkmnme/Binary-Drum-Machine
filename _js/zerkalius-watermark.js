/* Водяной знак BitByte Operator v0.012 · экран, GIF и видео. */
(() => {
  'use strict';
  const brand = 'Zerkalius · 1001100.online';
  const family = '"BitByte Operator", monospace';
  const advance = () => 1;
  const lineWidth = line => [...line].reduce((width,ch) => width + advance(ch), 0);
  const linesFor = (scene, inline) => scene ? inline ? [scene + ' · ' + brand] : [scene, brand] : [brand];
  // Regular masks from azbuk/fonts/operator-masks.js (Grand Chaos Productions, OFL-1.1).
  const screenGlyphs = {
    '.':['1'],
    '0':['01110','10001','10001','10011','10101','11001','10001','10001','01110'],
    '1':['010','110','010','010','010','010','010','010','111'],
    Z:['11111','00001','00001','00010','00100','01000','10000','10000','11111'],
    a:['01110','10001','00001','01111','10001','10001','01111'],
    e:['01110','10001','10001','11111','10000','10001','01110'],
    i:['010','000','110','010','010','010','010','010','111'],
    k:['10000','10000','10001','10010','10100','11000','10100','10010','10001'],
    l:['110','010','010','010','010','010','010','010','111'],
    n:['11110','10001','10001','10001','10001','10001','10001'],
    o:['01110','10001','10001','10001','10001','10001','01110'],
    r:['11110','10001','10001','10000','10000','10000','10000'],
    s:['01110','10001','10000','01110','00001','10001','01110'],
    u:['10001','10001','10001','10001','10001','10001','01111'],
    '·':['1','0','0','0','0']
  };
  const glyphAdvance = 7;
  const emInBits = 11.52;
  const screenLineHeight = emInBits * 1.3;
  const screenStroke = .22;

  function outlinedLine(line) {
    const characters = [...line];
    if (characters.some(char => char !== ' ' && !Object.hasOwn(screenGlyphs, char))) return null;
    const ns = 'http://www.w3.org/2000/svg';
    const svg = document.createElementNS(ns, 'svg');
    const width = characters.length * glyphAdvance;
    svg.setAttribute('viewBox', `0 -11 ${width} ${screenLineHeight}`);
    svg.setAttribute('aria-hidden', 'true');
    svg.style.cssText = `display:block;width:${width / emInBits}em;max-width:100%;height:1.3em;margin:auto`;
    const bits = document.createElementNS(ns, 'path');
    const cells = [];
    characters.forEach((char, index) => {
      const rows = screenGlyphs[char];
      if (!rows) return;
      rows.forEach((row, y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] === '1') cells.push(`M${index * glyphAdvance + 1 + x} ${y - rows.length}h1v1h-1Z`);
        }
      });
    });
    bits.setAttribute('d', cells.join(''));
    bits.setAttribute('fill', 'currentColor');
    bits.setAttribute('stroke', '#000');
    bits.setAttribute('stroke-width', String(screenStroke));
    svg.append(bits);
    return svg;
  }

  function ready() { return document.fonts.load('16px "BitByte Operator"', brand + 'РОМБ-МАЯТНКЪ'); }
  function mount(element, scene = '', inline = false, label = null) {
    const key = scene + '/' + inline + '/' + label;
    if (!element || element.dataset.watermarkScene === key) return;
    const lines = label === null ? linesFor(scene, inline) : [label], rows = [];
    element.style.fontFamily = family;
    for (const line of lines) {
      const bitmap = outlinedLine(line);
      if (bitmap) {
        rows.push(bitmap);
        continue;
      }
      const row = document.createElement('div');
      row.style.cssText = 'display:flex;justify-content:center;white-space:nowrap;line-height:1.3';
      for (const ch of line) {
        const cell = document.createElement('span');
        cell.style.cssText = 'display:inline-block;flex:none;width:' + advance(ch) + 'ch;text-align:left';
        const ink = document.createElement('span'); ink.textContent = ch;
        cell.append(ink); row.append(cell);
      }
      rows.push(row);
    }
    element.replaceChildren(...rows);
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', lines.join(' · '));
    element.dataset.watermarkScene = key;
  }
  function paint(context, width, height, scene = '') {
    if (scene === 'РОМБ-МАЯТНКЪ') { paintCompactBrand(context,width,height); return; }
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
        context.fillText(ch,0,0); context.restore(); x += advance(ch) * unit;
      }
    });
    context.restore();
  }
  // Original lettering on a 2 CSS-pixel grid: a 7-row body and two descender rows.
  // Shared with the compact Rhomb video signature; separate from Operator masks.
  const brandGlyphs = {
    'З':['11110','00001','00001','01110','00001','00001','11110'],
    'Е':['11111','10000','10000','11110','10000','10000','11111'],
    'Р':['11110','10001','10001','11110','10000','10000','10000'],
    'К':['10001','10010','10100','11000','10100','10010','10001'],
    'А':['01110','10001','10001','11111','10001','10001','10001'],
    'Л':['00111','01001','01001','01001','01001','01001','11001'],
    'И':['10001','10001','10011','10101','11001','10001','10001'],
    'У':['10001','10001','01010','00100','00100','01000','10000'],
    'С':['01111','10000','10000','10000','10000','10000','01111'],
    'е':['00000','00000','01110','10001','11111','10000','01110'],
    'р':['00000','00000','11110','10001','10001','10001','11110','10000','10000'],
    'к':['00000','00000','10001','10110','11000','10110','10001'],
    'а':['00000','00000','01110','00001','01111','10001','01111'],
    'л':['00000','00000','00111','00101','01001','01001','10001'],
    'и':['00000','00000','10001','10011','10101','11001','10001'],
    'у':['00000','00000','10001','10001','10001','10001','01111','00001','01110'],
    'с':['00000','00000','01111','10000','10000','10000','01111'],
    '0':['01110','10001','10001','10101','10001','10001','01110'],
    '1':['010','110','010','010','010','010','111'],
    '.':['0','0','0','0','0','0','1'],
    o:['00000','00000','01110','10001','10001','10001','01110'],
    n:['00000','00000','11110','10001','10001','10001','10001'],
    l:['110','010','010','010','010','010','111'],
    i:['010','000','110','010','010','010','111'],
    e:['00000','00000','01110','10001','11111','10000','01110']
  };

  function mountPixelBrand(element, label) {
    if (!element) return;
    const letters = [...label];
    if (!letters.length || letters.some(char => !brandGlyphs[char])) {
      mount(element, '', false, label);
      return;
    }
    const ns = 'http://www.w3.org/2000/svg', cells = [];
    let cursor = 0;
    for (const letter of letters) {
      const rows = brandGlyphs[letter];
      rows.forEach((row,y) => {
        for (let x = 0; x < row.length; x++) {
          if (row[x] === '1') cells.push(`M${cursor+x} ${y}h1v1h-1Z`);
        }
      });
      cursor += rows[0].length + 1;
    }
    const width = cursor-1;
    const height = Math.max(7, ...letters.map(letter => brandGlyphs[letter].length));
    const svg = document.createElementNS(ns, 'svg');
    svg.setAttribute('viewBox', `0 0 ${width} ${height}`);
    svg.setAttribute('width', String(width*2));
    svg.setAttribute('height', String(height*2));
    svg.setAttribute('aria-hidden', 'true');
    svg.setAttribute('shape-rendering', 'crispEdges');
    // A centered taller SVG would lift its 7-row body; compensate without changing the pixel size.
    svg.style.cssText = `display:block;flex:none;width:${width*2}px;height:${height*2}px;max-width:none`;
    if (height > 7) svg.style.transform = `translateY(${height-7}px)`;
    const path = document.createElementNS(ns, 'path');
    path.setAttribute('d', cells.join(''));
    path.setAttribute('fill', '#fff');
    svg.append(path);
    element.replaceChildren(svg);
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', label);
    element.dataset.watermarkScene = 'pixel/' + label;
  }

  function paintCompactBrand(context,width,height) {
    const parts = ['ЗЕРКАЛИУС','1001100.online'];
    const span = text => [...text].reduce((sum,ch)=>sum+brandGlyphs[ch][0].length+1,0)-1;
    const widths = parts.map(span), gap = 7, padding = 9;
    const units = widths[0]+gap+widths[1]+padding*2;
    const pixel = Math.max(1,Math.min(Math.round(height/540),Math.floor(width/units)));
    const bandWidth = units*pixel, bandHeight = 13*pixel, tip = Math.floor(bandHeight/2);
    const left = Math.floor((width-bandWidth)/2), top = height-bandHeight-Math.max(1,pixel);
    context.save(); context.fillStyle = '#000';
    context.beginPath(); context.moveTo(left+tip,top); context.lineTo(left+bandWidth-tip,top);
    context.lineTo(left+bandWidth,top+bandHeight/2); context.lineTo(left+bandWidth-tip,top+bandHeight);
    context.lineTo(left+tip,top+bandHeight); context.lineTo(left,top+bandHeight/2); context.closePath(); context.fill();
    context.fillStyle = '#fff';
    let cursor = left+padding*pixel;
    for (let index=0;index<parts.length;index++) {
      for (const ch of parts[index]) {
        const rows = brandGlyphs[ch];
        rows.forEach((row,y)=>{for(let x=0;x<row.length;x++)if(row[x]==='1')context.fillRect(cursor+x*pixel,top+(3+y)*pixel,pixel,pixel);});
        cursor += (rows[0].length+1)*pixel;
      }
      cursor -= pixel;
      if (index===0) { context.fillRect(cursor+3*pixel,top+6*pixel,pixel,pixel); cursor += gap*pixel; }
    }
    context.restore();
  }

  const signatureParts = ['ЗЕРКАЛИУС', '1001100.online'];
  const wordWidth = text => [...text].reduce((sum, ch) => sum + 2 * (brandGlyphs[ch][0].length + 1), -2);
  const signatureCenter = wordWidth(signatureParts[0]) + 39;
  const signatureWidth = signatureCenter + wordWidth(signatureParts[1]) + 39;
  const signatureHeight = 36;

  function signaturePath(context, points, fill) {
    context.beginPath();
    context.moveTo(...points[0]);
    for (const point of points.slice(1)) context.lineTo(...point);
    context.closePath();
    context.fillStyle = fill;
    context.fill();
  }

  function paintSignature(context) {
    const center = signatureCenter, right = signatureWidth;
    signaturePath(context, [[0,18],[13,5],[center,5],[center,31],[13,31]], '#000');
    signaturePath(context, [[center,5],[right-13,5],[right,18],[right-13,31],[center,31]], '#000');
    signaturePath(context, [[center,1],[center+17,18],[center,35],[center-17,18]], '#101820');
    context.strokeStyle = '#000';
    context.lineWidth = 3;
    context.stroke();
    context.strokeStyle = '#78e9f5';
    context.lineWidth = 1;
    context.stroke();
    signaturePath(context, [[center,7],[center+11,18],[center,29]], '#fff');
    let cursor = 17;
    for (const text of signatureParts) {
      context.fillStyle = '#fff';
      for (const ch of text) {
        const rows = brandGlyphs[ch];
        rows.forEach((row, y) => {
          for (let x = 0; x < row.length; x++) {
            if (row[x] === '1') context.fillRect(cursor + x * 2, 11 + y * 2, 2, 2);
          }
        });
        cursor += 2 * (rows[0].length + 1);
      }
      cursor = center + 22;
    }
  }

  function signatureCanvas(width, height, scale) {
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const context = canvas.getContext('2d');
    context.scale(scale, scale);
    context.translate((width / scale - signatureWidth) / 2, (height / scale - signatureHeight) / 2);
    paintSignature(context);
    return canvas;
  }

  function mountSignature(element) {
    if (!element) return;
    const canvas = signatureCanvas(signatureWidth, signatureHeight, 1);
    canvas.setAttribute('aria-hidden', 'true');
    element.replaceChildren(canvas);
    element.setAttribute('role', 'img');
    element.setAttribute('aria-label', signatureParts.join(' · '));
  }

  function gifStamp(width, height) {
    const scale = Math.min(width / signatureWidth, height / signatureHeight,
      Math.max(.5, Math.round(height / 720) * .5));
    const stampWidth = Math.min(width, Math.ceil(signatureWidth * scale));
    const stampHeight = Math.min(height, Math.ceil(signatureHeight * scale));
    const left = Math.floor((width - stampWidth) / 2), top = Math.max(0, height - stampHeight - 1);
    const band = signatureCanvas(stampWidth, stampHeight, scale);
    const stamp = band.getContext('2d').getImageData(0, 0, stampWidth, stampHeight).data;
    return pixels => {
      for (let y = 0; y < stampHeight; y++) {
        let dest = ((top + y) * width + left) * 4;
        let source = y * stampWidth * 4;
        for (let x = 0; x < stampWidth; x++, dest += 4, source += 4) {
          if (stamp[source + 3] < 128) continue;
          pixels[dest] = stamp[source];
          pixels[dest + 1] = stamp[source + 1];
          pixels[dest + 2] = stamp[source + 2];
          pixels[dest + 3] = 255;
        }
      }
    };
  }

  function isCodeShortcut(event) {
    return event.code === 'KeyP' && !event.repeat && !event.isComposing && !event.defaultPrevented &&
      !event.altKey && !event.ctrlKey && !event.metaKey && !event.target.isContentEditable &&
      !event.target.closest?.('input:not([type="range"]), textarea, select');
  }

  function mountCodeDialog(host, isHidden, hide, onVerified) {
    const dialog = document.createElement('dialog');
    dialog.className = 'zerk-watermark-dialog';
    dialog.dataset.noRec = '';
    dialog.setAttribute('aria-labelledby', 'zerk-watermark-code-label');
    dialog.innerHTML = `<form>
      <label id="zerk-watermark-code-label" for="zerk-watermark-code">Код для скрытия знака</label>
      <input id="zerk-watermark-code" type="password" autocomplete="off" aria-describedby="zerk-watermark-code-error" required autofocus>
      <output id="zerk-watermark-code-error" role="alert"></output>
      <div>
        <button class="gz-hx" type="button" aria-label="Отмена"><span class="gz-nm">Отмн</span></button>
        <button class="gz-hx" type="submit" aria-label="Скрыть знак"><span class="gz-nm">Скрыть</span></button>
      </div>
    </form>`;
    host.append(dialog);
    const form = dialog.querySelector('form'), input = form.querySelector('input');
    const error = form.querySelector('output'), submit = form.querySelector('[type="submit"]');
    const salt = Uint8Array.from(atob('sco0JKIcdJbyYMWy5ZdWfA=='), char => char.charCodeAt(0));
    const expected = 'wD/edV2WOyA7x8MbEORG/pt/y6gZwpkCDdGsUvMvFVo=';
    let attempt = 0;

    dialog.addEventListener('keydown', event => event.stopPropagation());
    form.querySelector('[type="button"]').addEventListener('click', () => dialog.close());
    dialog.addEventListener('close', () => { if (!dialog.open) input.value = ''; });
    form.addEventListener('submit', async event => {
      event.preventDefault();
      if (submit.disabled) return;
      const version = attempt;
      const code = new TextEncoder().encode(input.value.trim());
      input.value = '';
      submit.disabled = true;
      let message = '';
      try {
        const key = await crypto.subtle.importKey('raw', code, 'PBKDF2', false, ['deriveBits']);
        const bits = await crypto.subtle.deriveBits({name:'PBKDF2', hash:'SHA-256', salt, iterations:600000}, key, 256);
        if (btoa(String.fromCharCode(...new Uint8Array(bits))) !== expected) message = 'Неверный код';
      } catch {
        message = 'Проверка кода недоступна';
      }
      if (!dialog.open || version !== attempt) return;
      submit.disabled = false;
      if (message) {
        error.textContent = message;
        input.setAttribute('aria-invalid', 'true');
        input.focus();
        return;
      }
      if (onVerified) {
        submit.disabled = true;
        try { await onVerified(new TextDecoder().decode(code)); } catch { /* The sign dialog still works if the library is offline. */ }
        finally { code.fill(0); submit.disabled = false; }
      }
      if (!dialog.open || version !== attempt) return;
      hide();
      dialog.close();
    });

    return () => {
      if (isHidden() || dialog.open) return;
      attempt += 1;
      input.value = '';
      error.textContent = '';
      input.removeAttribute('aria-invalid');
      submit.disabled = false;
      dialog.showModal();
    };
  }

  window.ZerkaliusWatermark = {mount,mountPixelBrand,paint,ready,mountSignature,gifStamp,isCodeShortcut,mountCodeDialog};
  mountSignature(document.getElementById('hubWatermark'));
})();
