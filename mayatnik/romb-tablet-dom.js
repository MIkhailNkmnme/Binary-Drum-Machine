/* DOM support for the legacy Romb 2 bundle. The vendor bundle runs first. */
(function (win, doc) {
  'use strict';

  var element = win.Element.prototype;
  var array = Array.prototype;
  function method(proto, name, value) {
    if (proto && !(name in proto)) {
      Object.defineProperty(proto, name, {configurable: true, writable: true, value: value});
    }
  }

  function nodes(args, owner) {
    var result = owner.createDocumentFragment();
    array.forEach.call(args, function (item) {
      result.appendChild(item instanceof win.Node ? item : owner.createTextNode(String(item)));
    });
    return result;
  }
  [element, win.Document.prototype, win.DocumentFragment.prototype].forEach(function (proto) {
    method(proto, 'append', function () {
      this.appendChild(nodes(arguments, this.ownerDocument || this));
    });
    method(proto, 'prepend', function () {
      this.insertBefore(nodes(arguments, this.ownerDocument || this), this.firstChild);
    });
    method(proto, 'replaceChildren', function () {
      var contents = nodes(arguments, this.ownerDocument || this);
      while (this.firstChild) this.removeChild(this.firstChild);
      this.appendChild(contents);
    });
  });
  [element, win.CharacterData && win.CharacterData.prototype, win.DocumentType && win.DocumentType.prototype].forEach(function (proto) {
    method(proto, 'before', function () {
      if (this.parentNode) this.parentNode.insertBefore(nodes(arguments, this.ownerDocument), this);
    });
    method(proto, 'after', function () {
      if (this.parentNode) this.parentNode.insertBefore(nodes(arguments, this.ownerDocument), this.nextSibling);
    });
    method(proto, 'replaceWith', function () {
      if (this.parentNode) this.parentNode.replaceChild(nodes(arguments, this.ownerDocument), this);
    });
    method(proto, 'remove', function () {
      if (this.parentNode) this.parentNode.removeChild(this);
    });
  });
  method(element, 'toggleAttribute', function (name, force) {
    var value = arguments.length > 1 ? Boolean(force) : !this.hasAttribute(name);
    if (value && !this.hasAttribute(name)) this.setAttribute(name, '');
    if (!value) this.removeAttribute(name);
    return value;
  });
  if (!('isConnected' in win.Node.prototype)) {
    Object.defineProperty(win.Node.prototype, 'isConnected', {configurable: true, get: function () {
      return this.nodeType === 9 || Boolean(this.ownerDocument && this.ownerDocument.documentElement.contains(this));
    }});
  }
  method(win.NodeList && win.NodeList.prototype, 'forEach', array.forEach);
  method(win.Event.prototype, 'composedPath', function () {
    var result = [], node = this.target;
    while (node) { result.push(node); node = node.parentNode || node.host; }
    if (result[result.length - 1] === doc) result.push(win);
    return result;
  });

  method(doc, 'elementsFromPoint', function (x, y) {
    if (this.webkitElementsFromPoint) return array.slice.call(this.webkitElementsFromPoint(x, y));
    var result = [], previous = [];
    try {
      var item;
      while ((item = this.elementFromPoint(x, y)) && result.indexOf(item) < 0) {
        result.push(item);
        previous.push([item.style.getPropertyValue('pointer-events'), item.style.getPropertyPriority('pointer-events')]);
        item.style.setProperty('pointer-events', 'none', 'important');
      }
    } finally {
      result.forEach(function (entry, i) {
        if (previous[i][0]) entry.style.setProperty('pointer-events', previous[i][0], previous[i][1]);
        else entry.style.removeProperty('pointer-events');
      });
    }
    return result;
  });
  method(win.HTMLInputElement.prototype, 'reportValidity', function () {
    var valid = this.checkValidity();
    if (!valid) this.focus();
    return valid;
  });

  // Old WebKit exposes MediaQueryList.addListener only. Some versions do not
  // recognise the pointer media feature even on a touch-only iPad.
  var media = win.matchMedia.bind(win);
  var touchDevice = 'ontouchstart' in win && !media('(pointer: coarse)').matches && !media('(pointer: fine)').matches;
  win.matchMedia = function (query) {
    if (touchDevice) query = query.replace(/\((?:any-)?pointer:\s*(coarse|fine|none)\)/g, function (_, kind) {
      return kind === 'coarse' ? '(min-width: 0px)' : '(max-width: 0px)';
    });
    var list = media(query);
    if (!list.addEventListener) {
      list.addEventListener = function (type, listener) { if (type === 'change') list.addListener(listener); };
      list.removeEventListener = function (type, listener) { if (type === 'change') list.removeListener(listener); };
    }
    return list;
  };

  // Retain native matching for supported selectors, including the fast paths
  // that redraw the field. Sizzle handles compound negation and :has on iOS 10.
  var sizzle = win.Sizzle;
  var nativeMatches = element.matches || element.webkitMatchesSelector;
  var scope = null, keyboard = true;
  doc.addEventListener('keydown', function (event) {
    if (!event.ctrlKey && !event.metaKey && !event.altKey) keyboard = true;
  }, true);
  function point() { keyboard = false; }
  doc.addEventListener('touchstart', point, true);
  doc.addEventListener('mousedown', point, true);
  var pseudos = sizzle.selectors.pseudos;
  pseudos.scope = function (item) { return item === scope; };
  pseudos['focus-visible'] = function (item) { return keyboard && item === doc.activeElement; };
  pseudos.is = pseudos.where = sizzle.selectors.createPseudo(function (selector) {
    return function (item) { return sizzle.matches(selector, [item]).length > 0; };
  });
  var needsFallback = Object.create(null);
  function select(receiver, selector, nativeFn, args, single, self) {
    if (!needsFallback[selector]) {
      try { return nativeFn.apply(receiver, args); }
      catch (error) {
        // Re-throw unrelated errors and keep native selector exception behavior.
        if (!/:(is|where|has|scope|focus-visible|not)\b/.test(selector)) throw error;
        needsFallback[selector] = true;
      }
    }
    var previous = scope;
    scope = receiver.nodeType === 9 ? receiver.documentElement : receiver;
    try {
      var seed = self ? [receiver] : array.slice.call(receiver.querySelectorAll('*'));
      // Supplying a seed prevents Sizzle from re-entering querySelectorAll.
      var found = sizzle.matches(selector, seed);
      return self ? found.length > 0 : single ? (found[0] || null) : found;
    } finally { scope = previous; }
  }
  if (nativeMatches) {
    element.matches = function (selector) { return select(this, selector, nativeMatches, arguments, false, true); };
    // Native closest also parses the selector internally, bypassing matches.
    var oldClosest = element.closest;
    element.closest = function (selector) {
      if (oldClosest && !needsFallback[selector]) {
        try { return oldClosest.call(this, selector); }
        catch (error) { if (!/:(is|where|has|scope|focus-visible|not)\b/.test(selector)) throw error; }
      }
      for (var item = this; item; item = item.parentElement) if (item.matches(selector)) return item;
      return null;
    };
  }
  [element, win.Document.prototype, win.DocumentFragment.prototype].forEach(function (proto) {
    ['querySelector', 'querySelectorAll'].forEach(function (name) {
      var original = proto[name];
      proto[name] = function (selector) { return select(this, selector, original, arguments, name === 'querySelector', false); };
    });
  });

  // Preserve the numerical overload used throughout the camera code. iOS 10
  // treats a scroll options dictionary as numbers and jumps to the origin.
  if (!('scrollBehavior' in doc.documentElement.style)) {
    ['scrollTo', 'scrollBy'].forEach(function (name) {
      var original = win[name], relative = name === 'scrollBy';
      win[name] = function (x, y) {
        if (x && typeof x === 'object') {
          y = x.top == null ? (relative ? 0 : win.pageYOffset) : x.top;
          x = x.left == null ? (relative ? 0 : win.pageXOffset) : x.left;
        }
        return original.call(win, x, y);
      };
    });
  }
  method(element, 'scrollBy', function (x, y) {
    if (x && typeof x === 'object') { y = x.top; x = x.left; }
    this.scrollLeft += Number(x) || 0;
    this.scrollTop += Number(y) || 0;
  });
  method(element, 'scrollTo', function (x, y) {
    if (x && typeof x === 'object') { y = x.top; x = x.left; }
    if (x != null) this.scrollLeft = x;
    if (y != null) this.scrollTop = y;
  });

  // Safari 10 can draw these transforms, but cannot read them back for
  // vertex outlines. Track the six coefficients alongside the native stack.
  var context2D = win.CanvasRenderingContext2D.prototype;
  function supportCanvasTransform() {
    if (context2D.getTransform) return;
    var transforms = new WeakMap(), identity = [1, 0, 0, 1, 0, 0];
    function state(ctx) {
      var item = transforms.get(ctx.canvas);
      if (!item || item.width !== ctx.canvas.width || item.height !== ctx.canvas.height) {
        item = {matrix: identity, stack: [], width: ctx.canvas.width, height: ctx.canvas.height};
        transforms.set(ctx.canvas, item);
      }
      return item;
    }
    function multiply(m, a, b, c, d, e, f) {
      return [m[0]*a + m[2]*b, m[1]*a + m[3]*b, m[0]*c + m[2]*d, m[1]*c + m[3]*d,
        m[0]*e + m[2]*f + m[4], m[1]*e + m[3]*f + m[5]];
    }
    var changes = {
      save: function (s) { s.stack.push(s.matrix); },
      restore: function (s) { if (s.stack.length) s.matrix = s.stack.pop(); },
      setTransform: function (s, a) { s.matrix = array.slice.call(a); },
      transform: function (s, a) { s.matrix = multiply.apply(null, [s.matrix].concat(array.slice.call(a))); },
      translate: function (s, a) { s.matrix = multiply(s.matrix, 1, 0, 0, 1, a[0], a[1]); },
      scale: function (s, a) { s.matrix = multiply(s.matrix, a[0], 0, 0, a[1], 0, 0); },
      rotate: function (s, a) {
        var cos = Math.cos(a[0]), sin = Math.sin(a[0]);
        s.matrix = multiply(s.matrix, cos, sin, -sin, cos, 0, 0);
      }
    };
    Object.keys(changes).forEach(function (name) {
      var original = context2D[name];
      context2D[name] = function () {
        var result = original.apply(this, arguments);
        if (array.every.call(arguments, Number.isFinite)) changes[name](state(this), arguments);
        return result;
      };
    });
    ['width', 'height'].forEach(function (key) {
      var proto = win.HTMLCanvasElement.prototype, descriptor = Object.getOwnPropertyDescriptor(proto, key);
      if (!descriptor || !descriptor.configurable || !descriptor.set) return;
      var setter = descriptor.set;
      descriptor.set = function (value) {
        setter.call(this, value);
        transforms.delete(this);
      };
      Object.defineProperty(proto, key, descriptor);
    });
    context2D.getTransform = function () {
      var m = state(this).matrix;
      return {a:m[0], b:m[1], c:m[2], d:m[3], e:m[4], f:m[5]};
    };
  }

  supportCanvasTransform();

  function readBlob(blob, operation) {
    return new Promise(function (resolve, reject) {
      var reader = new FileReader();
      reader.onload = function () { resolve(reader.result); };
      reader.onerror = function () { reject(reader.error); };
      reader[operation](blob);
    });
  }
  method(win.Blob.prototype, 'arrayBuffer', function () { return readBlob(this, 'readAsArrayBuffer'); });
  method(win.Blob.prototype, 'text', function () { return readBlob(this, 'readAsText'); });
  method(win.HTMLCanvasElement.prototype, 'toBlob', function (done, type, quality) {
    var url = this.toDataURL(type, quality);
    win.setTimeout(function () {
      if (url === 'data:,') { done(null); return; }
      var comma = url.indexOf(','), binary = win.atob(url.slice(comma + 1)), bytes = new Uint8Array(binary.length);
      for (var i = 0; i < bytes.length; i++) bytes[i] = binary.charCodeAt(i);
      done(new Blob([bytes], {type:url.slice(5, url.indexOf(';'))}));
    }, 0);
  });

  // Register created dialogs synchronously. The phase viewer inserts a new
  // dialog and calls showModal in the same click, before a mutation callback.
  var nativeCreate = doc.createElement;
  var shimDialogs = !nativeCreate.call(doc, 'dialog').showModal;
  function register(dialog) {
    if (!shimDialogs || dialog.showModal) return;
    win.dialogPolyfill.registerDialog(dialog);
    var openModal = dialog.showModal, marker;
    function returnHome() {
      if (!marker) return;
      if (marker.parentNode) {
        marker.parentNode.insertBefore(dialog, marker);
        marker.parentNode.removeChild(marker);
      }
      marker = null;
    }
    dialog.showModal = function () {
      var host = doc.fullscreenElement || doc.webkitFullscreenElement || doc.body;
      if (dialog.isConnected && dialog.parentNode !== host && !dialog.open) {
        marker = doc.createComment('dialog');
        dialog.parentNode.insertBefore(marker, dialog);
        host.appendChild(dialog);
      }
      try { return openModal(); }
      catch (error) { if (!dialog.open) returnHome(); throw error; }
    };
    dialog.addEventListener('close', function () { if (!dialog.open) returnHome(); });
  }
  if (shimDialogs) {
    doc.createElement = function (name) {
      var created = nativeCreate.apply(this, arguments);
      if (String(name).toLowerCase() === 'dialog') register(created);
      return created;
    };
  }

  // Romb's pinned panels deliberately drop their shared name. Unpinned
  // panels use the native exclusive details group on newer browsers.
  var details = nativeCreate.call(doc, 'details');
  if (!('name' in details)) {
    doc.addEventListener('toggle', function (event) {
      var current = event.target;
      if (current.localName !== 'details' || !current.open) return;
      var group = current.getAttribute('name');
      if (!group) return;
      array.forEach.call(doc.querySelectorAll('details[name][open]'), function (other) {
        if (other !== current && other.getAttribute('name') === group) other.open = false;
      });
    }, true);
  }
  if (!('ontoggle' in details)) {
    new MutationObserver(function (changes) {
      var changed = new Set();
      changes.forEach(function (change) { if (change.target.localName === 'details') changed.add(change.target); });
      changed.forEach(function (item) { item.dispatchEvent(new Event('toggle')); });
    }).observe(doc.documentElement, {subtree:true, attributes:true, attributeFilter:['open']});
  }

  // PEP dispatches touches from elements with a touch-action *attribute*.
  // Ordinary controls use the browser's tap and scroll. Dedicated drag
  // surfaces opt out of panning so their pointermove/pointerup reach the app.
  var dragSelector = '.romb-free-phase-handle,.romb-free-phase-scroll,.phase-desk,.romb-phase-view-scroll,' +
    '.romb-zen-grab,.romb-side-groups .zgh-head,.rb-grip,.romb-color-plane,.romb-side-tile,.romb-corner-copy,' +
    '#romb-overview-grip,#romb-overview-window,#romb-overview-map,#romb-speed,#romb-speed-value,#romb-brand-target-frame';
  var canvases = '#romb-field,#romb-combined';
  var selector = dragSelector + ',' + canvases + ',dialog';
  function setup(item) {
    if (item.localName === 'dialog') { register(item); return; }
    if (item.matches(canvases)) {
      function refreshCanvas() {
        var drag = item.matches('.romb-zoomed,.romb-crop-mode') || Boolean(item.closest('.rb-editing'));
        var action = drag ? 'none' : 'auto';
        if (item.getAttribute('touch-action') !== action) item.setAttribute('touch-action', action);
      }
      refreshCanvas();
      new MutationObserver(refreshCanvas).observe(item, {attributes: true, attributeFilter: ['class']});
      var app = doc.getElementById('rhomb-pendulum');
      if (app) new MutationObserver(refreshCanvas).observe(app, {attributes: true, attributeFilter: ['class']});
    } else {
      item.setAttribute('touch-action', 'none');
    }
  }
  var prepared = new WeakSet();
  function prepare(item) {
    if (!prepared.has(item)) { prepared.add(item); setup(item); }
  }
  function scan(root) {
    if (root.nodeType !== 1) return;
    if (root.matches(selector)) prepare(root);
    if (root.firstElementChild) array.forEach.call(root.querySelectorAll(selector), prepare);
  }
  doc.documentElement.setAttribute('touch-action', 'auto');
  scan(doc.documentElement);
  new MutationObserver(function (changes) {
    changes.forEach(function (change) { array.forEach.call(change.addedNodes, scan); });
  }).observe(doc.documentElement, {childList: true, subtree: true});
}(window, document));
