/* ============================================================
   Счётчики открытий инструкций.
   ------------------------------------------------------------
   - На карточке модели, на одной линии с её названием (справа),
     показывается бейдж «глаз + число» — сколько раз открывали
     эту инструкцию.
   - Открытие засчитывается НА САМОЙ СТРАНИЦЕ ИНСТРУКЦИИ
     (instructions/open.html и читалки instructions/<slug>/index.html):
     это реальное открытие, а не эвристика с попапом на карточке.
     Учёт уходит в серверный накопитель data/views.json через
     /api/api.php?action=view (+ локальный фолбэк для file:// и офлайна).
   - Каталог при загрузке синхронизирует бейджи с сервером
     (/api/api.php?action=getViews&slugs=...): сервер — источник
     правды, число на карточке всегда серверное и одинаковое на
     всех устройствах. localStorage остаётся только офлайн-фолбэком
     (на время, пока API недоступен); старые локальные «хвосты»
     счётчика при первой же синхронизации затираются серверным числом.
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'wedoViews:';   // ключ localStorage: wedoViews:<slug>

  /* ---------- хранилище (кэш / офлайн-фолбэк) ---------- */

  var memory = {};
  var storeOK = (function () {
    try {
      localStorage.setItem('__iv_test__', '1');
      localStorage.removeItem('__iv_test__');
      return true;
    } catch (e) { return false; }
  })();

  function get(slug) {
    var k = String(slug == null ? '' : slug).trim().toLowerCase();
    if (!k) return 0;
    if (storeOK) {
      try {
        var v = parseInt(localStorage.getItem(PREFIX + k), 10);
        return isNaN(v) ? 0 : v;
      } catch (e) { /* упадём в memory */ }
    }
    return memory[k] || 0;
  }

  function set(slug, n) {
    var k = String(slug == null ? '' : slug).trim().toLowerCase();
    if (!k) return;
    if (storeOK) {
      try { localStorage.setItem(PREFIX + k, String(n)); return; } catch (e) { /* нет доступа */ }
    }
    memory[k] = n;
  }

  /* ---------- оформление ---------- */

  var EYE = '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" ' +
    'stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">' +
    '<path d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7-10-7-10-7z"/><circle cx="12" cy="12" r="3"/></svg>';

  function plural(n) {
    var a = n % 10, b = n % 100;
    if (a === 1 && b !== 11) return 'раз';
    if (a >= 2 && a <= 4 && (b < 12 || b > 14)) return 'раза';
    return 'раз';
  }

  /* короткий вид для экрана < 640px: 4492 → 4.4К, 5856 → 5.8К, 13771 → 13.7К */
  function compactText(n) {
    var v = Math.round(Number(n) || 0);
    if (v < 1000) return String(v);
    var t = Math.floor(v / 100) / 10;           // один знак после запятой, с отбрасыванием
    if (t === Math.floor(t)) return String(Math.floor(t)) + 'К';
    return t.toFixed(1) + 'К';
  }
  function isCompact() {
    return window.innerWidth < 640;
  }

  function tooltip(n) {
    if (!n) return 'Эту инструкцию ещё не открывали. Открытие засчитывается при открытии самой инструкции.';
    return 'Эту инструкцию открывали ' + n + ' ' + plural(n) + '.';
  }

  function buildBadge(slug) {
    var badge = document.createElement('span');
    badge.className = 'instr-views';
    badge.setAttribute('data-slug', slug);
    badge.innerHTML = EYE + '<b></b>';
    return badge;
  }

  function setBadge(badge, n, animate) {
    var num = badge.querySelector('b');
    if (num) num.textContent = isCompact() ? compactText(n) : String(n);
    badge.setAttribute('title', tooltip(n));
    if (animate) {
      badge.classList.remove('iv-bump');
      void badge.offsetWidth; /* перезапуск анимации */
      badge.classList.add('iv-bump');
    }
  }

  function updateBadges(slug, n, animate) {
    var list = document.querySelectorAll('.instr-views[data-slug]');
    for (var i = 0; i < list.length; i++) {
      if (list[i].getAttribute('data-slug') === slug) setBadge(list[i], n, animate);
    }
  }

  function getSlug(href) {
    var m = /[?&]slug=([^&#]+)/.exec(href || '');
    if (!m) return null;
    try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; }
  }

  /* ---------- расстановка бейджей на карточках ---------- */

  function decorate(card) {
    var body = card.querySelector('.model-body');
    var title = body && body.querySelector('.model-title');
    var btn = card.querySelector('a.btn-pdf');
    var slug = btn ? getSlug(btn.getAttribute('href')) : null;
    if (!body || !title || !slug) return;

    var row = title.parentNode;
    if (!row.classList || !row.classList.contains('iv-row')) {
      row = document.createElement('div');
      row.className = 'iv-row';
      title.parentNode.insertBefore(row, title);
      row.appendChild(title);
    }
    var badge = row.querySelector('.instr-views');
    if (!badge) {
      badge = buildBadge(slug);
      row.appendChild(badge);
    }
    setBadge(badge, get(slug), false);
  }

  function refreshAll() {
    var cards = document.querySelectorAll('.model-card');
    for (var i = 0; i < cards.length; i++) decorate(cards[i]);
  }

  /* ---------- синхронизация бейджей с серверным накопителем ---------- */

  function apiUrl() {
    var base = '';
    try {
      var cs = document.currentScript;
      if (cs && cs.src) base = cs.src.substring(0, cs.src.lastIndexOf('/') + 1);
    } catch (e) { base = ''; }
    if (base) {
      try { return new URL('../api/api.php', base).href; } catch (e) { /* ниже фолбэк */ }
    }
    var depth = location.pathname.replace(/[^/]*$/, '').split('/').filter(Boolean).length;
    return '../'.repeat(depth) + 'api/api.php';
  }

  function collectSlugs() {
    var out = [];
    var seen = {};
    var links = document.querySelectorAll('a.btn-pdf');
    for (var i = 0; i < links.length; i++) {
      var slug = getSlug(links[i].getAttribute('href'));
      if (slug && !seen[slug]) { seen[slug] = true; out.push(slug); }
    }
    return out;
  }

  function mergeViews(map) {
    /* Сервер — источник правды: бейдж всегда показывает серверное
       число. Раньше здесь было «if (srv > loc)» — из-за этого
       устройства со старым локальным счётом никогда не видели
       общий серверный счёт, и он выглядел «локальным». */
    var changed = false;
    for (var slug in map) {
      if (!Object.prototype.hasOwnProperty.call(map, slug)) continue;
      var srv = parseInt(map[slug], 10) || 0;
      if (get(slug) !== srv) { set(slug, srv); changed = true; }
    }
    if (changed) refreshAll();
  }

  var lastSync = 0;
  function sync(force) {
    var slugs = collectSlugs();
    if (!slugs.length) return;
    var now = Date.now();
    if (!force && now - lastSync < 15000) return;
    if (force && now - lastSync < 2000) return;   /* не спамим сервер */
    lastSync = now;
    try {
      var url = apiUrl() + '?action=getViews&slugs=' + encodeURIComponent(slugs.join(',')) + '&t=' + now;
      fetch(url, { credentials: 'same-origin', cache: 'no-store' })
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j && j.success && j.views) mergeViews(j.views); })
        .catch(function () { /* офлайн — бейджи остаются из localStorage */ });
    } catch (e) { /* fetch недоступен — молчим */ }
  }

  /* ---------- УЧЁТ КЛИКА ПО КАРТОЧКЕ (на самом сайте) ----------
     Страховка на случай, если страницы инструкций лежат на GitHub Pages
     со старой версией open.html (там счётчика может не быть вовсе).
     Клик по кнопке «Инструкция» сразу увеличивает серверный счётчик
     по тому же адресу API (same-origin). Дубль со счётчиком внутри
     open.html/читалки отсекает серверный кулдаун IP+slug (5 минут),
     а локальный ключ wedoViewsDone:<slug> не даёт считать перезагрузки. */
  function countClick(slug) {
    if (!slug) return;
    var k = String(slug).trim().toLowerCase();
    if (!/^[a-z0-9][a-z0-9-]{0,99}$/.test(k)) return;
    var now = Date.now();
    try {
      var t = parseInt(localStorage.getItem('wedoViewsDone:' + k), 10);
      if (!isNaN(t) && now - t < 300000) return;
      localStorage.setItem('wedoViewsDone:' + k, String(now));
    } catch (e) { /* нет доступа — останется серверный кулдаун */ }

    /* мгновенный отклик: сразу +1 в бейдже, сервер подтвердит при синхронизации */
    var next = get(k) + 1;
    set(k, next);
    updateBadges(k, next, true);

    var url = apiUrl() + '?action=view&slug=' + encodeURIComponent(k) + '&t=' + now;
    try { (new Image()).src = url; } catch (e) { }
    try {
      if (navigator.sendBeacon) {
        navigator.sendBeacon(url, new Blob([JSON.stringify({ action: 'view', slug: k })],
          { type: 'text/plain;charset=UTF-8' }));
      }
    } catch (e) { }
  }

  function onCardClick(e) {
    var a = e.target && e.target.closest ? e.target.closest('a.btn-pdf') : null;
    if (!a) return;
    countClick(getSlug(a.getAttribute('href')));
  }
  document.addEventListener('click', onCardClick, true);
  document.addEventListener('auxclick', function (e) {
    if (e.button === 1) onCardClick(e);   /* средняя кнопка: открыть в новой вкладке */
  }, true);

  /* пересчитать формат (полный/короткий) при повороте/ресайзе */
  var lastResize = 0;
  function onResize() {
    var now = Date.now();
    if (now - lastResize < 250) return;
    lastResize = now;
    refreshAll();
  }
  window.addEventListener('resize', onResize, { passive: true });

  /* ---------- публичный мини-API (для результатов поиска) ---------- */

  window.InstrViews = {
    get: get,
    html: function (slug) {
      var b = buildBadge(slug);
      setBadge(b, get(slug), false);
      return b.outerHTML;
    },
    updateBadges: updateBadges,
    sync: sync,
    merge: mergeViews,
    refreshAll: refreshAll
  };

  /* ---------- запуск ---------- */

  refreshAll();
  sync();
  window.addEventListener('pageshow', function () {
    sync();
    refreshAll();
  });
  document.addEventListener('visibilitychange', function () {
    if (!document.hidden) { sync(true); refreshAll(); }
  });
})();