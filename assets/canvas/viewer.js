/*
 * kodi's canvas viewer: a Claude Design canvas (canvas.json + its *.dc.html artboards)
 * laid out as it was made — artboards at their place with their name strips, notes and
 * titles, pages — on a pannable, zoomable canvas. An artboard opens on its own, full
 * window, from its name strip, a double click, or #artboard-<name>.
 *
 *   drag the background, or hold Space and drag · scroll to pan · Ctrl/⌘ + scroll to zoom
 *   + / − zoom · 0 fit · 1 100% · Esc closes the open artboard · ← → the next one
 *
 * Reads its data from #kodi-canvas (written by the kodi server).
 */
(function () {
  'use strict';
  var data = JSON.parse(document.getElementById('kodi-canvas').textContent);
  var canvas = data.canvas || {};
  var boards = canvas.boards || {};
  var order = (canvas.order || []).filter(function (p) {
    return boards[p];
  });
  Object.keys(boards).forEach(function (p) {
    if (order.indexOf(p) < 0) order.push(p);
  });
  var notes = canvas.notes || {};
  var pages = canvas.pages || [];
  var embed = data.embed;

  var viewport = document.getElementById('viewport');
  var world = document.getElementById('world');
  var zoomLabel = document.getElementById('zoom');
  var view = { x: 0, y: 0, z: 1 };
  var page = pages.length ? (canvas.launch && canvas.launch.page) || pages[0].id : null;

  var STICKY = {
    gray: '#ececec', red: '#ffd9d6', orange: '#ffe3c2', green: '#d6f5d6', teal: '#c9f0ec',
    blue: '#d6e6ff', purple: '#e6dcff', pink: '#ffd9ec', yellow: '#fff3b8',
  };
  var SIZES = { xs: 11, s: 13, m: 16, l: 20, xl: 28, xxl: 40 };

  function onPage(item) {
    if (!pages.length) return true;
    return (item.page || pages[0].id) === page;
  }

  function nameOf(path) {
    return boards[path].title || path.replace(/\.dc\.html$/, '');
  }

  function anchorOf(path) {
    return path.replace(/\.dc\.html$/, '').replace(/[^A-Za-z0-9_-]/g, '-');
  }

  function src(path) {
    return data.base + path.split('/').map(encodeURIComponent).join('/');
  }

  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }

  // ── the canvas ──────────────────────────────────────────────────────────────

  function build() {
    world.replaceChildren();
    Object.keys(notes).forEach(function (id) {
      var n = notes[id];
      if (!onPage(n)) return;
      var e;
      if (n.kind === 'title1') {
        e = el('div', 'note-title', n.text);
        if (n.maxW) e.style.maxWidth = n.maxW + 'px';
      } else if (!n.kind) {
        e = el('div', 'note-sticky', n.text);
        e.style.width = (n.w || 240) + 'px';
        e.style.background = STICKY[n.fill] || STICKY.yellow;
      } else if (n.kind === 'rect' || n.kind === 'oval' || n.kind === 'section') {
        e = el('div', 'note-shape note-' + n.kind, n.text || '');
        e.style.width = (n.w || 200) + 'px';
        e.style.height = (n.h || 120) + 'px';
        if (n.color) e.style.borderColor = n.color;
      } else {
        return; // pen, line, arrow, image: drawn by hand on the canvas, not kept here
      }
      if (n.size) e.style.fontSize = (SIZES[n.size] || parseFloat(n.size) || 16) + 'px';
      if (n.bold) e.style.fontWeight = '700';
      if (n.italic) e.style.fontStyle = 'italic';
      if (n.css && typeof n.css === 'object') Object.assign(e.style, n.css);
      e.style.left = n.x + 'px';
      e.style.top = n.y + 'px';
      world.appendChild(e);
    });

    order.forEach(function (path) {
      var b = boards[path];
      if (!onPage(b)) return;
      var frame = el('div', 'board');
      frame.dataset.w = b.w;
      frame.style.left = b.x + 'px';
      frame.style.top = b.y + 'px';
      frame.style.width = b.w + 'px';
      frame.style.height = b.h + 'px';
      if (b.radius) frame.style.borderRadius = b.radius + 'px';

      var strip = el('div', 'strip');
      var label = el('span', 'strip-name', nameOf(path));
      strip.appendChild(label);
      if (b.is_interactive) strip.appendChild(el('span', 'strip-tag', 'Interactive'));
      if (!embed) {
        var open = el('button', 'strip-open', 'Open');
        open.type = 'button';
        open.addEventListener('click', function () {
          focus(path, 'push');
        });
        strip.appendChild(open);
      }
      frame.appendChild(strip);

      var iframe = document.createElement('iframe');
      iframe.src = src(path) + '?kodi=canvas';
      iframe.loading = 'lazy';
      iframe.title = nameOf(path);
      iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
      iframe.style.width = b.w + 'px';
      iframe.style.height = b.h + 'px';
      frame.appendChild(iframe);
      frame.addEventListener('dblclick', function () {
        if (!embed) focus(path, 'push');
      });
      world.appendChild(frame);
    });
    apply();
  }

  function bounds() {
    var x1 = Infinity, y1 = Infinity, x2 = -Infinity, y2 = -Infinity;
    Array.prototype.forEach.call(world.children, function (c) {
      var x = c.offsetLeft, y = c.offsetTop;
      x1 = Math.min(x1, x);
      y1 = Math.min(y1, y - (c.classList.contains('board') ? 28 : 0));
      x2 = Math.max(x2, x + c.offsetWidth);
      y2 = Math.max(y2, y + c.offsetHeight);
    });
    return isFinite(x1) ? { x: x1, y: y1, w: x2 - x1, h: y2 - y1 } : { x: 0, y: 0, w: 1, h: 1 };
  }

  function fit() {
    var b = bounds();
    var pad = embed ? 16 : 64;
    var vw = viewport.clientWidth, vh = viewport.clientHeight;
    var z = Math.min((vw - pad * 2) / b.w, (vh - pad * 2) / b.h, 1);
    view.z = Math.max(z, 0.02);
    view.x = (vw - b.w * view.z) / 2 - b.x * view.z;
    view.y = (vh - b.h * view.z) / 2 - b.y * view.z;
    apply();
  }

  /**
   * The dot grid's spacing on screen: 24 canvas px, doubled while zooming out squeezes
   * the dots closer than 18 px (a 3–4 px grid blurs into a woven pattern on a wide,
   * zoomed-out canvas) and halved past 72 px, then rounded to whole pixels so every
   * dot lands sharp.
   */
  function grid() {
    var g = 24 * view.z;
    while (g < 18) g *= 2;
    while (g > 72) g /= 2;
    return Math.round(g);
  }

  function apply() {
    world.style.transform = 'translate(' + view.x + 'px,' + view.y + 'px) scale(' + view.z + ')';
    world.style.setProperty('--inv', String(1 / view.z));
    viewport.style.backgroundSize = grid() + 'px ' + grid() + 'px';
    viewport.style.backgroundPosition = Math.round(view.x % grid()) + 'px ' + Math.round(view.y % grid()) + 'px';
    if (zoomLabel) zoomLabel.textContent = Math.round(view.z * 100) + '%';
    // A name strip stays screen size: on an artboard shrunk smaller than its strip, the
    // tag goes first, then the strip, as in Claude.
    Array.prototype.forEach.call(world.querySelectorAll('.board'), function (f) {
      var shown = Number(f.dataset.w) * view.z;
      f.classList.toggle('no-tag', shown < 160);
      f.classList.toggle('no-strip', shown < 60);
    });
  }

  function zoomAt(z, cx, cy) {
    z = Math.min(Math.max(z, 0.02), 8);
    view.x = cx - ((cx - view.x) * z) / view.z;
    view.y = cy - ((cy - view.y) * z) / view.z;
    view.z = z;
    apply();
  }

  function zoomBy(f) {
    zoomAt(view.z * f, viewport.clientWidth / 2, viewport.clientHeight / 2);
  }

  // ── panning and zooming ─────────────────────────────────────────────────────

  if (!embed) {
    var drag = null;
    var space = false;
    function panning(on) {
      document.body.classList.toggle('panning', on);
    }
    viewport.addEventListener('pointerdown', function (e) {
      var onBackground = e.target === viewport || e.target === world;
      // The wheel button grabs the canvas from anywhere, as in Claude.
      var middle = e.button === 1;
      if (!onBackground && !space && !middle) return;
      if (middle) e.preventDefault(); // no autoscroll, no paste
      drag = { x: e.clientX, y: e.clientY, vx: view.x, vy: view.y };
      viewport.setPointerCapture(e.pointerId);
      panning(true);
    });
    viewport.addEventListener('mousedown', function (e) {
      if (e.button === 1) e.preventDefault(); // the wheel button pans: no autoscroll
    });
    viewport.addEventListener('pointermove', function (e) {
      if (!drag) return;
      view.x = drag.vx + e.clientX - drag.x;
      view.y = drag.vy + e.clientY - drag.y;
      apply();
    });
    viewport.addEventListener('pointerup', function () {
      drag = null;
      if (!space) panning(false);
    });
    /** A wheel at (x, y) in the viewport: Ctrl/⌘ zooms around it, otherwise it pans. */
    function wheel(dx, dy, zoom, x, y) {
      // A mouse notch (~100) zooms about 1.2×; a trackpad pinch sends many small steps.
      if (zoom) zoomAt(view.z * Math.exp(-Math.max(-100, Math.min(100, dy)) * 0.002), x, y);
      else {
        view.x -= dx;
        view.y -= dy;
        apply();
      }
    }
    viewport.addEventListener(
      'wheel',
      function (e) {
        e.preventDefault();
        var r = viewport.getBoundingClientRect();
        var unit = e.deltaMode === 1 ? 16 : 1;
        wheel(e.deltaX * unit, e.deltaY * unit, e.ctrlKey || e.metaKey, e.clientX - r.left, e.clientY - r.top);
      },
      { passive: false },
    );
    // Over an artboard the wheel and the wheel button reach its frame, not the canvas:
    // the artboard's runtime sends them here, with the mouse's position inside it.
    var grabAt = null;
    window.addEventListener('message', function (e) {
      var m = e.data;
      if (!m || (m.kodi !== 'wheel' && m.kodi !== 'pan')) return;
      var frame = Array.prototype.find.call(world.querySelectorAll('iframe'), function (f) {
        return f.contentWindow === e.source;
      });
      if (!frame) return;
      // Where the mouse is in the viewport, from where the artboard is right now.
      var fr = frame.getBoundingClientRect();
      var r = viewport.getBoundingClientRect();
      var x = fr.left - r.left + (m.x || 0) * view.z;
      var y = fr.top - r.top + (m.y || 0) * view.z;
      if (m.kodi === 'pan') {
        // The artboards keep their pointer events: the drag is still theirs to deliver.
        document.body.classList.toggle('grabbing', m.phase !== 'end');
        if (m.phase === 'move' && grabAt) {
          view.x += x - grabAt.x;
          view.y += y - grabAt.y;
          apply();
        }
        grabAt = m.phase === 'end' ? null : { x: x, y: y };
        return;
      }
      var unit = m.deltaMode === 1 ? 16 : 1;
      wheel(m.deltaX * unit, m.deltaY * unit, m.zoom, x, y);
    });
    document.addEventListener('keydown', function (e) {
      if (e.target && /^(INPUT|TEXTAREA)$/.test(e.target.tagName)) return;
      if (focused) {
        if (e.key === 'Escape') unfocus();
        if (e.key === 'ArrowRight') step(1);
        if (e.key === 'ArrowLeft') step(-1);
        return;
      }
      if (e.code === 'Space' && !space) {
        space = true;
        panning(true);
        e.preventDefault();
      }
      if (e.key === '+' || e.key === '=') zoomBy(1.25);
      if (e.key === '-') zoomBy(0.8);
      if (e.key === '0') fit();
      if (e.key === '1') zoomAt(1, viewport.clientWidth / 2, viewport.clientHeight / 2);
    });
    document.addEventListener('keyup', function (e) {
      if (e.code === 'Space') {
        space = false;
        if (!drag) panning(false);
      }
    });
    window.addEventListener('blur', function () {
      space = false;
      panning(false);
    });

    document.getElementById('zoom-in').addEventListener('click', function () {
      zoomBy(1.25);
    });
    document.getElementById('zoom-out').addEventListener('click', function () {
      zoomBy(0.8);
    });
    document.getElementById('fit').addEventListener('click', fit);
    zoomLabel.addEventListener('click', function () {
      zoomAt(1, viewport.clientWidth / 2, viewport.clientHeight / 2);
    });
  }

  // ── pages ───────────────────────────────────────────────────────────────────

  var picker = document.getElementById('page-select');

  /** Show a page: its artboards and notes, fitted. */
  function showPage(id) {
    page = id;
    if (picker) picker.value = id;
    history.replaceState(history.state, '', location.pathname + location.search + '#page-' + encodeURIComponent(id));
    build();
    fit();
  }

  /** The page picker: shown when the canvas has more than one page. */
  function drawPicker() {
    if (!picker) return;
    var many = pages.length > 1;
    picker.parentNode.hidden = !many;
    if (!many) return;
    picker.replaceChildren();
    pages.forEach(function (p) {
      var o = el('option', null, p.name || p.id);
      o.value = p.id;
      picker.appendChild(o);
    });
    picker.value = page;
  }
  if (picker) {
    picker.addEventListener('change', function () {
      showPage(picker.value);
    });
  }

  // ── one artboard, full window ───────────────────────────────────────────────

  var overlay = document.getElementById('focus');
  var focused = null;

  function visible() {
    return order.filter(function (p) {
      return onPage(boards[p]);
    });
  }

  /**
   * Open one artboard full window. `how` says what it does to the history: 'push' when
   * the human opens it (Back returns to the canvas), 'replace' when stepping between
   * artboards, 'none' when the URL already names it.
   */
  function focus(path, how) {
    if (!overlay) return;
    focused = path;
    var b = boards[path];
    overlay.hidden = false;
    document.getElementById('focus-name').textContent = nameOf(path);
    var stage = document.getElementById('focus-stage');
    stage.replaceChildren();
    var iframe = document.createElement('iframe');
    iframe.src = src(path);
    iframe.title = nameOf(path);
    iframe.setAttribute('sandbox', 'allow-scripts allow-forms allow-popups');
    stage.appendChild(iframe);
    var fill = b.expand === 'fill';
    stage.classList.toggle('fill', fill);
    if (!fill) {
      iframe.style.width = b.w + 'px';
      iframe.style.height = b.h + 'px';
      var s = Math.min((stage.clientWidth - 48) / b.w, (stage.clientHeight - 48) / b.h, 1);
      iframe.style.transform = 'scale(' + s + ')';
      iframe.style.margin = ((b.h * (s - 1)) / 2) + 'px ' + ((b.w * (s - 1)) / 2) + 'px';
    }
    var url = location.pathname + location.search + '#artboard-' + anchorOf(path);
    if (how === 'push') history.pushState({ kodiFocus: true }, '', url);
    else if (how === 'replace') history.replaceState(history.state, '', url);
    var list = visible();
    document.getElementById('focus-count').textContent = list.indexOf(path) + 1 + ' / ' + list.length;
  }

  function closeView() {
    focused = null;
    if (overlay) overlay.hidden = true;
    document.getElementById('focus-stage').replaceChildren();
  }

  /** Back to the canvas: through the history when opening the artboard pushed a step. */
  function unfocus() {
    if (history.state && history.state.kodiFocus) {
      history.back();
      return;
    }
    closeView();
    history.replaceState(null, '', location.pathname + location.search);
  }

  /** Show what the URL names: an artboard, or the canvas. */
  function syncToUrl() {
    var m = /^artboard-(.+)$/.exec(decodeURIComponent(location.hash.slice(1)));
    var path = m && order.find(function (p) { return anchorOf(p) === m[1]; });
    if (path && !embed) {
      if (path !== focused) focus(path, 'none');
    } else if (focused) {
      closeView();
    }
  }

  function step(d) {
    var list = visible();
    var i = list.indexOf(focused);
    focus(list[(i + d + list.length) % list.length], 'replace');
  }

  if (overlay) {
    document.getElementById('focus-close').addEventListener('click', unfocus);
    document.getElementById('focus-prev').addEventListener('click', function () {
      step(-1);
    });
    document.getElementById('focus-next').addEventListener('click', function () {
      step(1);
    });
    window.addEventListener('resize', function () {
      if (focused) focus(focused, 'none');
    });
  }

  // ── start ───────────────────────────────────────────────────────────────────

  var hash = decodeURIComponent(location.hash.slice(1));
  var pageHash = /^page-(.+)$/.exec(hash);
  if (pageHash && pages.some(function (p) { return p.id === pageHash[1]; })) page = pageHash[1];
  var boardHash = /^artboard-(.+)$/.exec(hash);
  var target = boardHash && order.find(function (p) { return anchorOf(p) === boardHash[1]; });
  if (!target && canvas.launch && canvas.launch.view === 'focused' && boards[canvas.launch.file]) target = canvas.launch.file;
  if (target && pages.length) page = boards[target].page || pages[0].id;

  drawPicker();
  build();
  fit();
  window.addEventListener('resize', function () {
    if (!focused) apply();
  });
  if (target && !embed) focus(target, boardHash ? 'none' : 'replace');

  window.addEventListener('popstate', syncToUrl);
  window.addEventListener('hashchange', syncToUrl);
})();
