/* ============================================================
   Счётчики открытий инструкций.
   ------------------------------------------------------------
   - На карточке модели, на одной линии с её названием (справа),
     показывается бейдж «глаз + число» — сколько раз открывали
     эту инструкцию.
   - Открытие засчитывается, только если инструкцию не закрыли
     минимум COUNT_AFTER_MS миллисекунд (по умолчанию 20 секунд).
   - Хранение: localStorage браузера.
       * офлайн-версия (файл или localhost) — счётчики живут в
         браузере данного компьютера, поэтому при переносе сайта
         на другой компьютер они начинаются с нуля;
       * онлайн-версия — те же счётчики хранятся постоянно и ни
         когда не сбрасываются сами.
   ============================================================ */
(function () {
  'use strict';

  var PREFIX = 'wedoViews:';   // ключ localStorage: wedoViews:<slug>
  var PENDING_KEY = 'wedoViewsPending'; // отложенное открытие (переход в той же вкладке)
  var COUNT_AFTER_MS = 20000;  // инструкцию не закрыли 20 секунд — считаем открытие

  /* ---------- хранилище ---------- */

  var memory = {};
  var storeOK = (function () {
    try {
      localStorage.setItem('__iv_test__', '1');
      localStorage.removeItem('__iv_test__');
      return true;
    } catch (e) { return false; }
  })();

  function get(slug) {
    if (storeOK) {
      try {
        var v = parseInt(localStorage.getItem(PREFIX + slug), 10);
        return isNaN(v) ? 0 : v;
      } catch (e) { /* упадём в memory */ }
    }
    return memory[slug] || 0;
  }

  function set(slug, n) {
    if (storeOK) {
      try { localStorage.setItem(PREFIX + slug, String(n)); return; } catch (e) { /* нет доступа */ }
    }
    memory[slug] = n;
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

  function tooltip(n) {
    if (!n) return 'Эту инструкцию ещё не открывали.\nОткрытие засчитывается, если инструкцию не закрывать 20 секунд.';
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
    if (num) num.textContent = n;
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

  /* ---------- учёт открытий ---------- */

  var trackers = [];

  function finish(tr, doCount) {
    if (tr.done) return;
    tr.done = true;
    clearTimeout(tr.timer);
    clearInterval(tr.poll);
    if (tr.onVis) document.removeEventListener('visibilitychange', tr.onVis);
    if (doCount) bump(tr.slug);
  }

  function bump(slug) {
    var n = get(slug) + 1;
    set(slug, n);
    updateBadges(slug, n, true);
  }

  /* Инструкцию открыли в отдельной вкладке/окне: считаем, если к
     моменту порога она всё ещё открыта (win.closed === false). */
  function trackWindow(slug, win) {
    var tr = { slug: slug, done: false, win: win };
    tr.timer = setTimeout(function () { finish(tr, !win.closed); }, COUNT_AFTER_MS);
    tr.poll = setInterval(function () { if (win.closed) finish(tr, false); }, 400);
    trackers.push(tr);
  }

  /* Фоновая вкладка (ctrl/middle/shift-клик): вкладку каталога
     проверить нельзя, поэтому считаем консервативно — только если
     каталог к порогу так и не показывался снова. */
  function trackHidden(slug) {
    var tr = { slug: slug, done: false };
    tr.onVis = function () { if (!document.hidden) finish(tr, false); };
    document.addEventListener('visibilitychange', tr.onVis);
    tr.timer = setTimeout(function () { finish(tr, document.hidden); }, COUNT_AFTER_MS);
    trackers.push(tr);
  }

  /* Переход на инструкцию в той же вкладке (например, если всплывающее
     окно заблокировано): запоминаем момент, при возвращении считаем,
     если инструкцию держали открытыми не меньше порога. */
  function openSameTab(slug, href) {
    try { sessionStorage.setItem(PENDING_KEY, JSON.stringify({ s: slug, t: Date.now() })); } catch (e) { /* нет доступа */ }
    location.assign(href);
  }

  function consumePending() {
    var raw = null;
    try { raw = sessionStorage.getItem(PENDING_KEY); sessionStorage.removeItem(PENDING_KEY); } catch (e) { return; }
    if (!raw) return;
    try {
      var p = JSON.parse(raw);
      if (p && p.s && (Date.now() - p.t) >= COUNT_AFTER_MS) bump(p.s);
    } catch (e) { /* повреждённая запись — игнорируем */ }
  }

  /* ---------- клики по кнопке «Инструкция» ---------- */

  document.addEventListener('click', function (e) {
    var a = e.target && e.target.closest ? e.target.closest('a.btn-pdf') : null;
    if (!a) return;
    var card = a.closest('.model-card');
    if (!card) return;
    var slug = getSlug(a.getAttribute('href'));
    if (!slug) return; /* нестандартная кнопка — работаем как обычно */

    if (e.button !== 0 || e.ctrlKey || e.metaKey || e.shiftKey || e.altKey) {
      trackHidden(slug); /* откроют в фоновой вкладке — консервативный учёт */
      return;            /* стандартное поведение браузера не трогаем */
    }

    e.preventDefault();
    var win = null;
    try { win = window.open(a.href, '_blank'); } catch (err) { win = null; }
    if (win && !win.closed) trackWindow(slug, win);
    else openSameTab(slug, a.href); /* всплывающие окна заблокированы */
  });

  document.addEventListener('auxclick', function (e) {
    if (e.button !== 1) return; /* средняя кнопка */
    var a = e.target && e.target.closest ? e.target.closest('a.btn-pdf') : null;
    if (!a || !a.closest('.model-card')) return;
    var slug = getSlug(a.getAttribute('href'));
    if (slug) trackHidden(slug);
  });

  /* ---------- публичный мини-API (для результатов поиска) ---------- */

  window.InstrViews = {
    get: get,
    html: function (slug) {
      var b = buildBadge(slug);
      setBadge(b, get(slug), false);
      return b.outerHTML;
    }
  };

  /* ---------- запуск ---------- */

  refreshAll();
  consumePending();
  window.addEventListener('pageshow', function () {
    consumePending();
    refreshAll();
  });
})();
