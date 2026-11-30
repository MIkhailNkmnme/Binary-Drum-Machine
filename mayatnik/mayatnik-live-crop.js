/* Живые рамки обычного Маятника v0.002 */
(() => {
  'use strict';
  const source = window.MayatnikLiveSource;
  const button = document.getElementById('bLiveRec');
  if (!source || !button || !window.MayatnikLiveRecorder) return;
  const full = document.getElementById('bLiveFull');
  const insetButton = document.getElementById('bLiveInset');
  const hideButton = document.getElementById('bLiveHide');
  let shown = false, main = null, inset = null, insetOn = false, selected = 1, drag = null, recorder;
  let snapshot;
  const capture = document.createElement('canvas');
  const overlay = document.createElement('div');
  overlay.setAttribute('aria-label', 'Рамки записи видео');
  overlay.style.cssText = 'position:fixed;z-index:40;pointer-events:none;overflow:hidden;display:none';
  document.body.append(overlay);
  const frames = [1, 2].map(number => {
    const node = document.createElement('div');
    node.tabIndex = 0;
    node.setAttribute('role', 'group');
    node.setAttribute('aria-label', 'Рамка записи ' + number + ': перетаскивайте мышью или двигайте стрелками');
    node.style.cssText = 'position:absolute;box-sizing:border-box;pointer-events:auto;touch-action:none;cursor:move;border:2px solid ' +
      (number === 1 ? '#fff' : '#ffdc55') + ';box-shadow:0 0 0 1px #000,inset 0 0 0 1px #000';
    const label = document.createElement('span');
    label.textContent = String(number);
    label.style.cssText = 'position:absolute;left:2px;top:2px;padding:1px 4px;background:#000;color:#fff;font:12px sans-serif;pointer-events:none';
    node.append(label);
    overlay.append(node);
    return node;
  });
  const handle = document.createElement('span');
  handle.title = 'Изменить размер рамки до начала записи';
  handle.style.cssText = 'position:absolute;right:0;bottom:0;width:16px;height:16px;background:#fff;border:1px solid #000;cursor:nwse-resize';
  frames[0].append(handle);

  function limits() {
    return {left:0, top:0, right:Math.max(2, source.element.clientWidth), bottom:Math.max(2, source.element.clientHeight)};
  }
  function confine(box) {
    const bounds = limits();
    const width = Math.max(1, Math.min(bounds.right, Math.round(box.right - box.left)));
    const height = Math.max(1, Math.min(bounds.bottom, Math.round(box.bottom - box.top)));
    const left = Math.max(0, Math.min(bounds.right - width, Math.round(box.left)));
    const top = Math.max(0, Math.min(bounds.bottom - height, Math.round(box.top)));
    return {left, top, right:left + width, bottom:top + height};
  }
  function initial(fraction = .5) {
    const rect = source.element.getBoundingClientRect(), bounds = limits();
    const x = rect.left + source.element.clientLeft, y = rect.top + source.element.clientTop;
    const left = Math.max(0, -x), top = Math.max(0, -y);
    const right = Math.min(bounds.right, innerWidth - x), bottom = Math.min(bounds.bottom, innerHeight - y);
    if (right <= left || bottom <= top) return bounds;
    const width = Math.max(2, Math.floor((right - left) * fraction));
    const height = Math.max(2, Math.floor((bottom - top) * fraction));
    return confine({left:(left + right - width)/2, top:(top + bottom - height)/2,
      right:(left + right + width)/2, bottom:(top + bottom + height)/2});
  }
  function area() {
    return main = confine(main || initial());
  }
  function insetArea() {
    if (!insetOn) return null;
    const box = area(), width = Math.max(1, Math.round((box.right - box.left)/4));
    const height = box.bottom - box.top;
    const left = inset?.left ?? box.right - width, top = inset?.top ?? box.top;
    return inset = confine({left, top, right:left + width, bottom:top + height});
  }
  function layout() {
    hideButton.disabled = full.disabled = !!recorder?.active;
    overlay.style.display = shown ? 'block' : 'none';
    if (!shown) return;
    const rect = source.element.getBoundingClientRect(), bounds = limits();
    Object.assign(overlay.style, {left:rect.left + source.element.clientLeft + 'px', top:rect.top + source.element.clientTop + 'px',
      width:bounds.right + 'px', height:bounds.bottom + 'px'});
    [area(), insetArea()].forEach((box, index) => {
      const node = frames[index];
      node.style.display = box ? 'block' : 'none';
      if (box) Object.assign(node.style, {left:box.left + 'px', top:box.top + 'px',
        width:box.right - box.left + 'px', height:box.bottom - box.top + 'px'});
    });
    handle.hidden = !!recorder?.active;
    full.disabled = !!recorder?.active;
  }
  frames.forEach((node, index) => {
    node.addEventListener('pointerdown', event => {
      if (event.button !== 0) return;
      event.preventDefault(); event.stopPropagation();
      selected = index + 1;
      node.focus({preventScroll:true});
      drag = {id:event.pointerId, x:event.clientX, y:event.clientY, index,
        box:{...(index ? insetArea() : area())}, resize:event.target === handle && !recorder?.active};
      node.setPointerCapture(event.pointerId);
    });
    node.addEventListener('pointermove', event => {
      if (!drag || drag.id !== event.pointerId || drag.index !== index) return;
      const dx = Math.round(event.clientX - drag.x), dy = Math.round(event.clientY - drag.y), box = drag.box;
      const next = drag.resize && !recorder?.active
        ? {left:box.left, top:box.top, right:Math.max(box.left + 2, box.right + dx), bottom:Math.max(box.top + 2, box.bottom + dy)}
        : {left:box.left + dx, top:box.top + dy, right:box.right + dx, bottom:box.bottom + dy};
      if (index) inset = confine(next); else main = confine(next);
      layout();
    });
    node.addEventListener('lostpointercapture', () => { drag = null; });
    node.addEventListener('pointerup', event => {
      if (node.hasPointerCapture(event.pointerId)) node.releasePointerCapture(event.pointerId);
      drag = null;
    });
  });
  full.addEventListener('click', () => {
    if (recorder.active) return;
    main = initial(1); shown = true; selected = 1; layout();
  });
  insetButton.addEventListener('click', () => {
    insetOn = !insetOn; shown = true;
    if (!insetOn) selected = 1;
    insetButton.setAttribute('aria-pressed', String(insetOn)); layout();
  });
  function hideFrames() {
    if (recorder.active || !shown) return false;
    shown = insetOn = false; selected = 1; drag = null;
    insetButton.setAttribute('aria-pressed', 'false');
    recorder.dismiss(); layout();
    return true;
  }
  hideButton.addEventListener('click', hideFrames);
  window.addEventListener('keydown', event => {
    if (event.key === 'Escape' && hideFrames()) { event.preventDefault(); event.stopImmediatePropagation(); return; }
    if (!shown || event.ctrlKey || event.metaKey || event.altKey ||
      event.target instanceof Element && event.target.closest('input,textarea,select,[contenteditable=true]')) return;
    const dx = Number(event.key === 'ArrowRight') - Number(event.key === 'ArrowLeft');
    const dy = Number(event.key === 'ArrowDown') - Number(event.key === 'ArrowUp');
    if (!dx && !dy) return;
    event.preventDefault(); event.stopImmediatePropagation();
    const second = !recorder.active && selected === 2 && insetOn;
    const box = second ? insetArea() : area();
    const next = confine({left:box.left + dx, top:box.top + dy, right:box.right + dx, bottom:box.bottom + dy});
    if (second) inset = next; else main = next;
    layout();
  }, true);
  recorder = window.MayatnikLiveRecorder.create({
    button, status:document.getElementById('liveRecordStatus'),
    prepare() { shown = true; area(); layout(); },
    area, insetArea,
    render(job) {
      if (!job.isInset) snapshot = source.capture(capture);
      if (!job.cropCanvas) {
        job.cropCanvas = document.createElement('canvas');
        job.cropCanvas.width = job.width; job.cropCanvas.height = job.height;
        job.cropContext = job.cropCanvas.getContext('2d');
      }
      const context = job.cropContext;
      context.setTransform(1,0,0,1,0,0);
      context.fillStyle = '#000'; context.fillRect(0,0,job.width,job.height);
      context.imageSmoothingEnabled = false;
      context.setTransform(job.scale,0,0,job.scale,job.x,job.y);
      context.drawImage(snapshot,0,0);
      context.setTransform(1,0,0,1,0,0);
      return context.getImageData(0,0,job.width,job.height).data;
    },
    decorate() {}, changed:layout, watermark:false
  });
  new ResizeObserver(layout).observe(source.element);
  window.addEventListener('resize', layout);
  window.addEventListener('scroll', layout, true);
})();
