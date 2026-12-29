// The kodi server's shell, in every page's <head>: it sets the theme and the sidebar's
// width before the page paints, then runs the theme and collapse buttons. The theme
// follows the system until the viewer picks one; the pick and the sidebar's width are
// kept per browser. Clicks are caught on the document, so markup drawn later (the
// board's React pages) works the same.
(function () {
  var THEME = 'kodi-theme';
  var SIDEBAR = 'kodi-sidebar';
  var root = document.documentElement;
  var system = window.matchMedia ? window.matchMedia('(prefers-color-scheme: dark)') : null;

  function read(key) {
    try {
      return window.localStorage.getItem(key);
    } catch (e) {
      return null;
    }
  }
  function write(key, value) {
    try {
      window.localStorage.setItem(key, value);
    } catch (e) {
      /* a private window: the pick lasts for this page only */
    }
  }
  function picked() {
    var t = read(THEME);
    return t === 'light' || t === 'dark' ? t : null;
  }
  function apply() {
    root.setAttribute('data-theme', picked() || (system && system.matches ? 'dark' : 'light'));
  }

  apply();
  if (read(SIDEBAR) === 'collapsed') root.classList.add('kd-collapsed');
  if (system && system.addEventListener) {
    system.addEventListener('change', function () {
      if (!picked()) apply();
    });
  }

  document.addEventListener('click', function (e) {
    var target = e.target && e.target.closest ? e.target : null;
    if (!target) return;
    if (target.closest('[data-kd-theme]')) {
      var next = root.getAttribute('data-theme') === 'dark' ? 'light' : 'dark';
      write(THEME, next);
      apply();
      return;
    }
    if (target.closest('[data-kd-collapse]')) {
      var collapsed = root.classList.toggle('kd-collapsed');
      write(SIDEBAR, collapsed ? 'collapsed' : 'expanded');
      return;
    }
    // A click outside the project switcher closes it.
    var open = document.querySelector('.kd-switch[open]');
    if (open && !open.contains(target)) open.removeAttribute('open');
  });
  document.addEventListener('keydown', function (e) {
    if (e.key !== 'Escape') return;
    var open = document.querySelector('.kd-switch[open]');
    if (open) open.removeAttribute('open');
  });
})();
