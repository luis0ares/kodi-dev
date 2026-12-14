/*
 * kodi's runtime for Design Component artboards (`*.dc.html`), served as the
 * `./support.js` each artboard loads, so a canvas saved from Claude Design renders on
 * the kodi server. It covers the authoring format the artboards use:
 *
 *   <x-dc> template · <helmet> head content · {{dotted.path}} holes in text and attributes
 *   <sc-if value> · <sc-for list as> with $index · <dc-import name …props>
 *   onX="{{handler}}" events · class Component extends DCLogic { renderVals() } with
 *   props, state, setState, forceUpdate, componentDidMount / componentDidUpdate
 *
 * A design system's mounted components (<x-import>) are not available here: each shows
 * as a labelled outline holding its children.
 *
 * Imported artboards come inlined by the server (#kodi-dc-sources), so a sandboxed
 * artboard needs no fetch.
 */
(function () {
  'use strict';

  var style = document.createElement('style');
  style.textContent =
    'x-dc{display:none}x-dc[data-dc-ready]{display:contents}' +
    '.kodi-x-import{outline:1px dashed #a1a1aa;outline-offset:-1px;position:relative;min-height:16px}' +
    '.kodi-x-import::before{content:attr(data-component);position:absolute;top:0;left:0;font:10px ui-monospace,monospace;color:#71717a;background:rgba(255,255,255,.8);padding:0 3px}';
  document.head.appendChild(style);

  var SVG = 'http://www.w3.org/2000/svg';
  var WHOLE = /^\s*\{\{\s*([^{}]+?)\s*\}\}\s*$/;
  var HOLE = /\{\{\s*([^{}]+?)\s*\}\}/g;

  // ── holes ───────────────────────────────────────────────────────────────────

  function lookup(path, scope) {
    if (path === 'true') return true;
    if (path === 'false') return false;
    if (path === 'null') return null;
    if (path === 'undefined') return undefined;
    if (/^-?\d+(\.\d+)?$/.test(path)) return Number(path);
    var str = /^(['"])(.*)\1$/.exec(path);
    if (str) return str[2];
    var parts = path.split('.');
    var v = scope;
    for (var i = 0; i < parts.length; i++) {
      if (v == null) return undefined;
      v = v[parts[i]];
    }
    return v;
  }

  function text(v) {
    return v == null || v === false ? '' : String(v);
  }

  function interpolate(s, scope) {
    return s.replace(HOLE, function (_, path) {
      return text(lookup(path, scope));
    });
  }

  function camel(name) {
    return name.replace(/-([a-z])/g, function (_, c) {
      return c.toUpperCase();
    });
  }

  // ── sources ─────────────────────────────────────────────────────────────────

  /** One artboard's parts: its template, head content, logic and declared props. */
  function parseSource(root, script) {
    var tpl = document.createElement('template');
    tpl.innerHTML = root ? root.innerHTML : '';
    var helmet = [];
    Array.prototype.slice.call(tpl.content.querySelectorAll('helmet')).forEach(function (h) {
      helmet.push(h.innerHTML);
      h.remove();
    });
    var defaults = {};
    try {
      var declared = JSON.parse((script && script.getAttribute('data-props')) || '{}');
      Object.keys(declared).forEach(function (k) {
        if (k.charAt(0) !== '$' && declared[k] && 'default' in declared[k]) defaults[k] = declared[k].default;
      });
    } catch (e) {
      /* malformed data-props: no defaults */
    }
    var Component = DCLogic;
    if (script && script.textContent.trim()) {
      try {
        Component = new Function('DCLogic', script.textContent + '\n;return Component;')(DCLogic);
      } catch (e) {
        console.error('[kodi] artboard logic failed:', e);
      }
    }
    return { template: tpl, helmet: helmet, defaults: defaults, Component: Component };
  }

  var sources = {};
  var inlined = {};
  (function () {
    var tag = document.getElementById('kodi-dc-sources');
    if (!tag) return;
    try {
      inlined = JSON.parse(tag.textContent || '{}');
    } catch (e) {
      inlined = {};
    }
  })();

  function sourceFor(name) {
    if (sources[name] !== undefined) return sources[name];
    var html = inlined[name];
    if (typeof html !== 'string') return (sources[name] = null);
    var doc = new DOMParser().parseFromString(html, 'text/html');
    return (sources[name] = parseSource(doc.querySelector('x-dc'), doc.querySelector('script[data-dc-script]')));
  }

  var helmetsDone = {};
  function applyHelmet(key, parts) {
    if (helmetsDone[key]) return;
    helmetsDone[key] = true;
    parts.forEach(function (html) {
      var holder = document.createElement('template');
      holder.innerHTML = html;
      Array.prototype.slice.call(holder.content.childNodes).forEach(function (n) {
        if (n.nodeName === 'SCRIPT') return;
        document.head.appendChild(n);
      });
    });
  }

  // ── components ──────────────────────────────────────────────────────────────

  function DCLogic(props) {
    this.props = props || {};
    this.state = {};
  }
  DCLogic.prototype.setState = function (patch, done) {
    var next = typeof patch === 'function' ? patch(this.state, this.props) : patch;
    this.state = Object.assign({}, this.state, next);
    schedule(this, done);
  };
  DCLogic.prototype.forceUpdate = function (done) {
    schedule(this, done);
  };
  DCLogic.prototype.renderVals = function () {
    return {};
  };
  window.DCLogic = DCLogic;

  var pending = [];
  function schedule(instance, done) {
    if (pending.indexOf(instance) < 0) pending.push(instance);
    if (done) (instance.__after = instance.__after || []).push(done);
    if (pending.length === 1) {
      Promise.resolve().then(function () {
        var list = pending;
        pending = [];
        list.forEach(function (i) {
          if (i.__mount) i.__mount.update();
        });
      });
    }
  }

  /** A mounted component: its instance, rendered into `host` (display: contents). */
  function Mount(source, props, host, key) {
    this.source = source;
    this.host = host;
    this.children = {};
    applyHelmet(key, source.helmet);
    var C = source.Component;
    this.instance = new C(Object.assign({}, source.defaults, props));
    if (!this.instance.state) this.instance.state = {};
    this.instance.__mount = this;
    this.update(true);
  }

  Mount.prototype.setProps = function (props, host) {
    var prev = this.instance.props;
    this.instance.props = Object.assign({}, this.source.defaults, props);
    this.host = host;
    this.update(false, prev);
  };

  Mount.prototype.update = function (first, prevProps) {
    var vals;
    try {
      vals = this.instance.renderVals() || {};
    } catch (e) {
      console.error('[kodi] renderVals failed:', e);
      vals = {};
    }
    var focus = rememberFocus(this.host);
    var seen = {};
    var frag = document.createDocumentFragment();
    var ctx = { mount: this, seen: seen, svg: false };
    renderChildren(this.source.template.content, vals, frag, ctx);
    // Drop the imports this render no longer shows.
    Object.keys(this.children).forEach(function (k) {
      if (!seen[k]) delete this.children[k];
    }, this);
    this.host.replaceChildren(frag);
    restoreFocus(this.host, focus);
    var after = this.instance.__after || [];
    this.instance.__after = [];
    if (first && this.instance.componentDidMount) this.instance.componentDidMount();
    if (!first && this.instance.componentDidUpdate) this.instance.componentDidUpdate(prevProps || this.instance.props);
    after.forEach(function (f) {
      f();
    });
  };

  // ── rendering ───────────────────────────────────────────────────────────────

  function renderChildren(parent, scope, out, ctx) {
    for (var n = parent.firstChild; n; n = n.nextSibling) renderNode(n, scope, out, ctx);
  }

  function attrValue(value, scope) {
    var whole = WHOLE.exec(value);
    return whole ? lookup(whole[1], scope) : interpolate(value, scope);
  }

  function renderNode(node, scope, out, ctx) {
    if (node.nodeType === 3) {
      out.appendChild(document.createTextNode(interpolate(node.nodeValue, scope)));
      return;
    }
    if (node.nodeType !== 1) return;
    var tag = node.localName;

    if (tag === 'sc-if') {
      if (attrValue(node.getAttribute('value') || '', scope)) renderChildren(node, scope, out, ctx);
      return;
    }
    if (tag === 'sc-for') {
      var list = attrValue(node.getAttribute('list') || '', scope) || [];
      var as = node.getAttribute('as') || 'item';
      Array.prototype.forEach.call(list, function (item, i) {
        var inner = Object.create(scope);
        inner[as] = item;
        inner.$index = i;
        renderChildren(node, inner, out, ctx);
      });
      return;
    }
    if (tag === 'dc-import') {
      renderImport(node, scope, out, ctx);
      return;
    }
    if (tag === 'x-import') {
      var box = document.createElement('div');
      box.className = 'kodi-x-import';
      box.setAttribute('data-component', node.getAttribute('component-from-global-scope') || 'component');
      var st = node.getAttribute('style');
      if (st) box.setAttribute('style', interpolate(st, scope));
      renderChildren(node, scope, box, ctx);
      out.appendChild(box);
      return;
    }
    if (tag === 'helmet' || tag === 'script') return;

    var svg = ctx.svg || tag === 'svg';
    var el = svg ? document.createElementNS(SVG, tag) : document.createElement(tag);
    Array.prototype.forEach.call(node.attributes, function (a) {
      var name = a.name;
      if (name.indexOf('hint-') === 0) return;
      if (name.length > 2 && name.indexOf('on') === 0) {
        var handler = WHOLE.exec(a.value) && lookup(WHOLE.exec(a.value)[1], scope);
        if (typeof handler === 'function') el.addEventListener(eventName(name.slice(2), el), handler);
        return;
      }
      var v = attrValue(a.value, scope);
      if (name === 'value' || name === 'checked' || name === 'selected' || name === 'disabled') {
        if (name === 'value') el.value = text(v);
        else el[name] = !!v && v !== 'false';
        if (name !== 'value' && (!v || v === 'false')) return;
      }
      if (name === 'ref') {
        if (typeof v === 'function') v(el);
        else if (v && typeof v === 'object') v.current = el;
        return;
      }
      if (name === 'style' && v && typeof v === 'object') {
        Object.assign(el.style, v);
        return;
      }
      if (v === false || v == null) return;
      el.setAttribute(name === 'classname' ? 'class' : name === 'htmlfor' ? 'for' : name, v === true ? '' : String(v));
    });
    renderChildren(node.localName === 'template' ? node.content : node, scope, el, { mount: ctx.mount, seen: ctx.seen, svg: svg && tag !== 'foreignobject' });
    out.appendChild(el);
  }

  function eventName(raw, el) {
    var name = raw.toLowerCase();
    if (name === 'doubleclick') return 'dblclick';
    // React's onChange fires on every keystroke of a text field.
    if (name === 'change' && (el.localName === 'textarea' || (el.localName === 'input' && !/^(checkbox|radio|file)$/i.test(el.type || '')))) {
      return 'input';
    }
    return name;
  }

  function renderImport(node, scope, out, ctx) {
    var name = node.getAttribute('name') || '';
    var props = {};
    Array.prototype.forEach.call(node.attributes, function (a) {
      if (a.name === 'name' || a.name.indexOf('hint-') === 0) return;
      props[camel(a.name)] = attrValue(a.value, scope);
    });
    var host = document.createElement('div');
    host.style.display = 'contents';
    out.appendChild(host);
    var source = sourceFor(name);
    if (!source) {
      host.textContent = 'Missing artboard: ' + name + '.dc.html';
      return;
    }
    var key = name + '#' + Object.keys(ctx.seen).length;
    ctx.seen[key] = true;
    var existing = ctx.mount.children[key];
    if (existing) existing.setProps(props, host);
    else ctx.mount.children[key] = new Mount(source, props, host, name);
  }

  // ── focus across re-renders ─────────────────────────────────────────────────

  function pathTo(root, el) {
    var path = [];
    while (el && el !== root) {
      var p = el.parentNode;
      if (!p) return null;
      path.unshift(Array.prototype.indexOf.call(p.childNodes, el));
      el = p;
    }
    return el === root ? path : null;
  }

  function rememberFocus(root) {
    var el = document.activeElement;
    if (!el || el === document.body || !root.contains(el)) return null;
    var f = { path: pathTo(root, el) };
    try {
      f.start = el.selectionStart;
      f.end = el.selectionEnd;
    } catch (e) {
      /* not a text field */
    }
    return f;
  }

  function restoreFocus(root, f) {
    if (!f || !f.path) return;
    var el = root;
    for (var i = 0; i < f.path.length && el; i++) el = el.childNodes[f.path[i]];
    if (!el || !el.focus) return;
    el.focus();
    try {
      if (f.start != null) el.setSelectionRange(f.start, f.end);
    } catch (e) {
      /* not a text field */
    }
  }

  // ── on kodi's canvas ────────────────────────────────────────────────────────

  // On the canvas (?kodi=canvas) the wheel belongs to the canvas, as in Claude: it pans,
  // and Ctrl/⌘ + wheel zooms the canvas instead of the browser page. Opened on its own,
  // the artboard keeps the browser's wheel.
  if (window.parent !== window && /[?&]kodi=canvas\b/.test(location.search)) {
    window.addEventListener(
      'wheel',
      function (e) {
        e.preventDefault();
        window.parent.postMessage(
          {
            kodi: 'wheel',
            deltaX: e.deltaX,
            deltaY: e.deltaY,
            deltaMode: e.deltaMode,
            zoom: e.ctrlKey || e.metaKey,
            x: e.clientX,
            y: e.clientY,
          },
          '*',
        );
      },
      { passive: false },
    );

    // The wheel button grabs the canvas over an artboard too. The drag goes to the
    // canvas as positions in this artboard; the canvas, which knows where the artboard
    // is and how far it is zoomed, turns them into screen positions.
    var grab = false;
    var post = function (m) {
      m.kodi = 'pan';
      window.parent.postMessage(m, '*');
    };
    window.addEventListener(
      'mousedown',
      function (e) {
        if (e.button !== 1) return;
        e.preventDefault();
        grab = true;
        post({ phase: 'start', x: e.clientX, y: e.clientY });
      },
      true,
    );
    window.addEventListener(
      'mousemove',
      function (e) {
        if (!grab) return;
        if (!(e.buttons & 4)) {
          grab = false;
          post({ phase: 'end' });
          return;
        }
        post({ phase: 'move', x: e.clientX, y: e.clientY });
      },
      true,
    );
    window.addEventListener(
      'mouseup',
      function (e) {
        if (e.button !== 1 || !grab) return;
        grab = false;
        post({ phase: 'end' });
      },
      true,
    );
    // A middle click must not paste or follow a link while grabbing.
    window.addEventListener(
      'auxclick',
      function (e) {
        if (e.button === 1) e.preventDefault();
      },
      true,
    );
  }

  // ── boot ────────────────────────────────────────────────────────────────────

  function boot() {
    var root = document.querySelector('x-dc');
    if (!root) return;
    var source = parseSource(root, document.querySelector('script[data-dc-script]'));
    new Mount(source, {}, root, '$root');
    root.setAttribute('data-dc-ready', '');
  }

  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', boot);
  else boot();
})();
