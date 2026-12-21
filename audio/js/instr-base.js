/* ============================================================
   БАЗА ИНСТРУКЦИЙ — GitHub.
   ------------------------------------------------------------
   Картинки/PDF — raw.githubusercontent.com (отдаёт image/webp и т.п.);
   страницы инструкций — GitHub Pages (raw отдаёт HTML как text/plain,
   браузер показал бы исходник).

   Пока Pages не включён, ссылки автоматически откатываются на локальную
   оболочку ../instructions/open.html, чтобы сайт работал. Как только
   Pages заработает — ссылки сами пойдут на github.io (проверка кешируется
   на сессию, один HEAD-запрос).
   ============================================================ */
(function () {
  'use strict';

  var INSTR_ASSETS_BASE = 'https://raw.githubusercontent.com/Wedophoto/online-site--geoblock/refs/heads/main/';
  var INSTR_PAGES_BASE  = 'https://wedophoto.github.io/online-site--geoblock/'; /* GitHub Pages включён — страницы инструкций оттуда */

  window.INSTR_ASSETS_BASE = INSTR_ASSETS_BASE;
  window.INSTR_PAGES_BASE = INSTR_PAGES_BASE;

  function join(base, path) {
    return String(base).replace(/\/+$/, '') + '/' + String(path).replace(/^\.\.\//, '').replace(/^\//, '');
  }

  function instrAsset(path) {
    if (!INSTR_ASSETS_BASE) return path;
    var p = String(path || '');
    if (/^https?:\/\//i.test(p) || /^data:/.test(p)) return p;   /* абсолютный URL / data уже готов */
    p = p.replace(/^\.\.\//, '').replace(/^\//, '');
    return join(INSTR_ASSETS_BASE, p);
  }
  function instrPage(slug) {
    if (!INSTR_PAGES_BASE) return '../instructions/open.html?slug=' + encodeURIComponent(slug);
    return join(INSTR_PAGES_BASE, 'instructions/open.html') + '?slug=' + encodeURIComponent(slug);
  }
  function localPage(slug) {
    return '../instructions/open.html?slug=' + encodeURIComponent(slug);
  }
  function instrAbs(path) { return instrAsset(path); }

  window.instrAsset = instrAsset;
  window.instrPage = instrPage;
  window.instrAbs = instrAbs;

  /* ---------- доступен ли GitHub Pages ---------- */
  var pagesOk = null;      /* null — ещё не проверяли, true/false — результат */
  var probing = null;

  function probePages() {
    if (pagesOk !== null) return Promise.resolve(pagesOk);
    if (probing) return probing;
    var cached = null;
    try { cached = sessionStorage.getItem('instrPagesOk'); } catch (e) { }
    if (cached === '1') { pagesOk = true; return Promise.resolve(true); }
    if (!INSTR_PAGES_BASE || !window.fetch) { pagesOk = false; return Promise.resolve(false); }

    probing = fetch(join(INSTR_PAGES_BASE, 'instructions/open.html'), { method: 'HEAD', cache: 'no-store' })
      .then(function (r) { return !!(r && r.ok); })
      .catch(function () { return false; })
      .then(function (ok) {
        pagesOk = ok;
        probing = null;
        try { if (ok) sessionStorage.setItem('instrPagesOk', '1'); } catch (e) { }
        return ok;
      });
    return probing;
  }

  /* ---------- переписывание ссылок и картинок ---------- */
  function rewriteImages() {
    if (!INSTR_ASSETS_BASE) return;
    var imgs = document.querySelectorAll('img[src*="instructions/images/"], [data-fb*="instructions/images/"]');
    for (var i = 0; i < imgs.length; i++) {
      var n = imgs[i];
      var src = n.getAttribute('src') || '';
      var fb = n.getAttribute('data-fb') || '';
      if (src && src.indexOf('instructions/images/') >= 0 && !/^https?:/i.test(src)) {
        n.setAttribute('src', instrAsset('instructions/images/' + src.split('instructions/images/')[1]));
      }
      if (fb && fb.indexOf('instructions/images/') >= 0 && !/^https?:/i.test(fb)) {
        n.setAttribute('data-fb', instrAsset('instructions/images/' + fb.split('instructions/images/')[1]));
      }
    }
  }

  function rewriteLinks(usePages) {
    var links = document.querySelectorAll('a.btn-pdf[href*="instructions/open.html?slug="]');
    for (var i = 0; i < links.length; i++) {
      var a = links[i];
      var href = a.getAttribute('href') || '';
      var m = /[?&]slug=([^&#]+)/.exec(href);
      if (!m) continue;
      var slug = decodeURIComponent(m[1]);
      a.setAttribute('href', usePages ? instrPage(slug) : localPage(slug));
    }
  }

  function rewrite() {
    rewriteImages();
    if (pagesOk === null) {
      probePages().then(function (ok) { rewriteLinks(ok); });
    } else {
      rewriteLinks(pagesOk);
    }
  }

  window.instrRewrite = rewrite;

  /* Скрипт подключён в конце <body> — карточки уже в DOM,
     поэтому правим сразу (иначе onerror успеет удалить картинки). */
  rewrite();
  document.addEventListener('DOMContentLoaded', rewrite);
  window.addEventListener('pageshow', rewrite);
})();