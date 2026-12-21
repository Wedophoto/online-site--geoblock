/* Читалка инструкции: одна страница на экране, листание вправо, масштаб. */
(function () {
  'use strict';

  var body = document.body;
  var total = parseInt(body.getAttribute('data-pages'), 10) || 1;
  var pad = parseInt(body.getAttribute('data-pad'), 10) || 3;
  var ext = body.getAttribute('data-ext') || 'webp';

  /* База сканов. Порядок:
     1) data-base у <body> — так пишет новый tools/reader_template.py;
     2) если атрибута нет (старые читалки, ещё не пересобранные) —
        берём базу GitHub raw из константы ниже;
     3) если задана пустая строка — картинки рядом с index.html.
     Любая ошибка загрузки с базы → автоматический откат на локальные
     картинки (и наоборот работает без пересборки 507 страниц). */
  var INSTR_BASE = 'https://raw.githubusercontent.com/Wedophoto/online-site--geoblock/refs/heads/main/instructions/';
  /* Версия сканов: меняется при обновлении любой инструкции, чтобы читатель
     сразу брал новый скан с raw, не дожидаясь CDN-кеша (max-age у raw/Pages). */
  var SCAN_VER = 'v20261207';
  var baseAttr = body.getAttribute('data-base');
  var useBase = (baseAttr === null) ? !!INSTR_BASE : (baseAttr !== '');
  var base = (baseAttr === null) ? INSTR_BASE : baseAttr;

  var folder = (function () {
    var parts = location.pathname.split('/').filter(function (x) { return x !== ''; });
    if (!parts.length) return '';
    var last = parts[parts.length - 1];
    if (last.indexOf('.') >= 0) { parts.pop(); last = parts[parts.length - 1] || ''; }
    return last;
  })();

  var img = document.getElementById('rdImg');
  var viewport = document.getElementById('rdViewport');
  var stage = document.getElementById('rdStage');
  var spin = document.getElementById('rdSpin');
  var prevBtn = document.getElementById('rdPrev');
  var nextBtn = document.getElementById('rdNext');
  var curEl = document.getElementById('rdCur');
  var totalEl = document.getElementById('rdTotal');
  var barEl = document.getElementById('rdBar');
  var pctEl = document.getElementById('rdPct');
  var outBtn = document.getElementById('rdOut');
  var inBtn = document.getElementById('rdIn');
  var fitBtn = document.getElementById('rdFit');
  if (!img || !viewport) return;

  var footEl = document.querySelector('footer.rd-foot');
  var jumpWrap = null, jumpInput = null;
  var doneEl = document.getElementById('rdDone');
  var donePctEl = document.getElementById('rdDonePct');
  if (footEl) {
    jumpWrap = document.createElement('span');
    jumpWrap.className = 'rd-jump';
    jumpWrap.style.cssText = 'display:inline-flex;align-items:center;gap:6px;margin-left:10px;flex-shrink:0';
    if (!document.getElementById('rdNoSpin')) {
      var noSpin = document.createElement('style');
      noSpin.id = 'rdNoSpin';
      noSpin.textContent = 'input[type=number]::-webkit-outer-spin-button,input[type=number]::-webkit-inner-spin-button{-webkit-appearance:none;margin:0;display:inline-block}input[type=number]{-moz-appearance:textfield}input[type=number]::-moz-number-spin-up,input[type=number]::-moz-number-spin-down{-moz-appearance:none}';
      document.head.appendChild(noSpin);
    }
    var inp = document.createElement('input');
    inp.type = 'number';
    inp.inputMode = 'numeric';
    inp.min = 1;
    inp.max = total;
    inp.value = 1;
    inp.style.cssText = 'width:64px;padding:3px 6px;border:1px solid rgba(255,255,255,.25);border-radius:8px;background:rgba(20,30,52,.55);color:#e9edf8;font-size:13px;text-align:center;-moz-appearance:textfield;-webkit-appearance:none';
    inp.setAttribute('aria-label', 'Перейти к слайду');
    var btn = document.createElement('button');
    btn.type = 'button';
    btn.textContent = 'Перейти';
    btn.style.cssText = 'cursor:pointer;border:1px solid rgba(255,255,255,.30);border-radius:8px;background:rgba(20,30,52,.55);color:#fff;padding:3px 10px;font-size:12px';
    btn.addEventListener('click', function () { doJump(); });
    inp.addEventListener('keydown', function (ev) { if (ev.key === 'Enter') { doJump(); } });
    jumpWrap.appendChild(inp);
    jumpWrap.appendChild(btn);
    footEl.appendChild(jumpWrap);
    jumpInput = inp;
  }
  /* Процент пройденной инструкции. Если в старой читалке ещё нет
     готовой разметки — добавляем её сами, чтобы показатель появился
     во всех инструкциях без пересборки страниц. */
  if (footEl && !doneEl) {
    doneEl = document.createElement('span');
    doneEl.className = 'rd-done';
    doneEl.id = 'rdDone';
    doneEl.title = 'Пройдено инструкции';
    var doneLabel = document.createElement('span');
    doneLabel.className = 'rd-done-label';
    doneLabel.textContent = 'Пройдено: ';
    donePctEl = document.createElement('b');
    donePctEl.id = 'rdDonePct';
    donePctEl.textContent = '0%';
    doneEl.appendChild(doneLabel);
    doneEl.appendChild(donePctEl);
    var numEl = footEl.querySelector('.rd-num');
    if (numEl) footEl.insertBefore(doneEl, numEl.nextSibling);
    else footEl.insertBefore(doneEl, footEl.firstChild);
  } else if (doneEl && !donePctEl) {
    donePctEl = doneEl.querySelector('b');
  }
  function doJump() {
    if (!jumpInput) return;
    var v = parseInt(jumpInput.value, 10);
    if (isNaN(v)) return;
    goTo(clamp(v - 1, 0, total - 1));
  }
  function syncJump() { if (jumpInput) { jumpInput.max = total; jumpInput.value = index + 1; } }

  var index = 0;
  var scale = 1;
  var tx = 0;
  var ty = 0;
  var MIN_SCALE = 1;
  var MAX_SCALE = 6;

  var pointers = {};
  var drag = null;
  var pinch = null;

  function pageName(i) {
    var s = String(i + 1);
    while (s.length < pad) s = '0' + s;
    var name = s + '.' + ext;
    if (!useBase) return name;
    var b = (base || '').replace(/\/+$/, '') + '/';
    return b + (folder ? folder + '/' : '') + name + '?v=' + SCAN_VER;
  }

  function clamp(v, a, b) { return v < a ? a : (v > b ? b : v); }

  function preload(i) {
    if (i < 0 || i >= total) return;
    var im = new Image();
    im.src = pageName(i);
  }

  function apply() {
    img.style.transform = 'translate3d(' + tx + 'px,' + ty + 'px,0) scale(' + scale + ')';
    img.classList.toggle('zoomed', scale > 1.001);
    pctEl.textContent = Math.round(scale * 100) + '%';
    outBtn.disabled = scale <= MIN_SCALE + 0.001;
    inBtn.disabled = scale >= MAX_SCALE - 0.001;
  }

  function clampPan() {
    if (scale <= 1.001) { tx = 0; ty = 0; return; }
    var vw = viewport.clientWidth;
    var vh = viewport.clientHeight;
    var iw = img.offsetWidth * scale;
    var ih = img.offsetHeight * scale;
    var mx = Math.max(0, (iw - vw) / 2);
    var my = Math.max(0, (ih - vh) / 2);
    tx = clamp(tx, -mx, mx);
    ty = clamp(ty, -my, my);
  }

  function setScale(next) {
    scale = clamp(next, MIN_SCALE, MAX_SCALE);
    if (scale <= 1.001) { tx = 0; ty = 0; }
    clampPan();
    apply();
  }

  function resetZoom() { scale = 1; tx = 0; ty = 0; apply(); }

  function updateChrome() {
    var percent = Math.round((index + 1) / total * 100);
    curEl.textContent = index + 1;
    syncJump();
    totalEl.textContent = total;
    barEl.style.width = ((index + 1) / total * 100).toFixed(2) + '%';
    if (donePctEl) donePctEl.textContent = percent + '%';
    if (doneEl) {
      doneEl.setAttribute('aria-label', 'Пройдено ' + percent + '%');
      doneEl.title = 'Пройдено инструкции: ' + percent + '%';
    }
    prevBtn.disabled = index <= 0;
    nextBtn.disabled = index >= total - 1;
    img.alt = 'Страница ' + (index + 1);
  }

  /* ---------- адрес страницы: #p7 (или ?p=7) в URL ---------- */
  function hashPage() {
    var m = /^#p(\d+)$/.exec(location.hash || '');
    if (!m) m = /[?&]p=(\d+)/.exec(location.search || '');
    return m ? clamp(parseInt(m[1], 10) - 1, 0, total - 1) : null;
  }

  function syncHash(n, replace) {
    var target = '#p' + (n + 1);
    if (location.hash === target) return;
    try {
      if (replace) history.replaceState(history.state, '', target);
      else history.pushState(history.state, '', target);
    } catch (e) {
      if (replace) location.replace(target); else location.hash = target;
    }
  }

  function goTo(n, pushHash) {
    n = clamp(n, 0, total - 1);
    if (n === index && img.getAttribute('src') === pageName(n)) { updateChrome(); return; }
    index = n;
    resetZoom();
    spin.hidden = false;
    img.classList.add('switching');
    img.setAttribute('src', pageName(index));
    updateChrome();
    preload(index - 1);
    preload(index + 1);
    if (pushHash !== false) syncHash(index, false);
    else syncHash(index, true);
  }

  /* назад/вперёд в браузере и ручная правка #pN в адресной строке */
  function onHashNav() {
    var n = hashPage();
    if (n !== null && n !== index) goTo(n, false);
  }
  window.addEventListener('hashchange', onHashNav);
  window.addEventListener('popstate', onHashNav);

  img.addEventListener('load', function () {
    spin.hidden = true;
    img.classList.remove('switching');
    clampPan();
    apply();
  });

  img.addEventListener('error', function () {
    spin.hidden = false;
    spin.textContent = 'Не удалось загрузить страницу с GitHub';
  });

  /* ---------- кнопки ---------- */
  outBtn.addEventListener('click', function () { setScale(scale / 1.25); });
  inBtn.addEventListener('click', function () { setScale(scale * 1.25); });
  pctEl.addEventListener('click', resetZoom);
  fitBtn.addEventListener('click', resetZoom);
  prevBtn.addEventListener('click', function () { goTo(index - 1); });
  nextBtn.addEventListener('click', function () { goTo(index + 1); });

  /* ---------- клавиатура ---------- */
  document.addEventListener('keydown', function (e) {
    if (/INPUT|TEXTAREA|SELECT/.test(document.activeElement.tagName)) return;
    var k = e.key;
    if ((e.ctrlKey || e.metaKey) && (k === 's' || k === 'S')) {
      e.preventDefault();
      if (window.WedoWM) window.WedoWM.download(img);
      return;
    }
    if (k === 'ArrowRight' || k === 'PageDown' || k === ' ') { e.preventDefault(); goTo(index + 1); }
    else if (k === 'ArrowLeft' || k === 'PageUp') { e.preventDefault(); goTo(index - 1); }
    else if (k === 'Home') { e.preventDefault(); goTo(0); }
    else if (k === 'End') { e.preventDefault(); goTo(total - 1); }
    else if (k === '+' || k === '=') { e.preventDefault(); setScale(scale * 1.25); }
    else if (k === '-' || k === '_') { e.preventDefault(); setScale(scale / 1.25); }
    else if (k === '0') { e.preventDefault(); resetZoom(); }
    else if (k === 'g' || k === 'G') { if (jumpInput) { jumpInput.focus(); jumpInput.select(); } }
  });

  /* ---------- колесо ---------- */
  var wheelAt = 0;
  viewport.addEventListener('wheel', function (e) {
    e.preventDefault();
    if (e.ctrlKey || e.metaKey) {
      setScale(e.deltaY < 0 ? scale * 1.12 : scale / 1.12);
      return;
    }
    var d = Math.abs(e.deltaX) > Math.abs(e.deltaY) ? e.deltaX : e.deltaY;
    var now = Date.now();
    if (Math.abs(d) < 12 || now - wheelAt < 380) return;
    wheelAt = now;
    goTo(index + (d > 0 ? 1 : -1));
  }, { passive: false });

  /* ---------- указатели: свайп, панорама, пинч ---------- */
  function dist(a, b) {
    var dx = a.x - b.x, dy = a.y - b.y;
    return Math.sqrt(dx * dx + dy * dy);
  }

  function pointerList() {
    return Object.keys(pointers).map(function (k) { return pointers[k]; });
  }

  viewport.addEventListener('pointerdown', function (e) {
    if (e.button !== undefined && e.button > 0) return;
    viewport.setPointerCapture(e.pointerId);
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var list = pointerList();
    if (list.length === 1) {
      drag = { x: e.clientX, y: e.clientY, tx: tx, ty: ty, moved: false };
      if (scale > 1.001) img.classList.add('dragging');
    } else if (list.length === 2) {
      pinch = { d: dist(list[0], list[1]), scale: scale, cx: (list[0].x + list[1].x) / 2, cy: (list[0].y + list[1].y) / 2 };
      drag = null;
    }
  });

  viewport.addEventListener('pointermove', function (e) {
    if (!pointers[e.pointerId]) return;
    pointers[e.pointerId] = { x: e.clientX, y: e.clientY };
    var list = pointerList();

    if (pinch && list.length >= 2) {
      var d = dist(list[0], list[1]);
      var ratio = d / (pinch.d || 1);
      var next = clamp(pinch.scale * ratio, MIN_SCALE, MAX_SCALE);
      /* сохраняем точку под пальцами примерно на месте */
      var k = next / pinch.scale;
      tx = (tx - (pinch.cx - viewport.clientWidth / 2)) * k + (pinch.cx - viewport.clientWidth / 2);
      ty = (ty - (pinch.cy - viewport.clientHeight / 2)) * k + (pinch.cy - viewport.clientHeight / 2);
      scale = next;
      if (scale <= 1.001) { tx = 0; ty = 0; }
      clampPan();
      apply();
      return;
    }

    if (drag && list.length === 1) {
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      if (Math.abs(dx) > 4 || Math.abs(dy) > 4) drag.moved = true;
      if (scale > 1.001) {
        tx = drag.tx + dx;
        ty = drag.ty + dy;
        clampPan();
        apply();
      }
    }
  });

  function endPointer(e) {
    if (!pointers[e.pointerId]) return;
    delete pointers[e.pointerId];
    var list = pointerList();

    if (pinch && list.length < 2) {
      pinch = null;
      if (scale <= 1.001) resetZoom();
    }

    if (drag && list.length === 0) {
      var dx = e.clientX - drag.x;
      var dy = e.clientY - drag.y;
      if (scale <= 1.001 && Math.abs(dx) > 55 && Math.abs(dx) > Math.abs(dy) * 1.2) {
        goTo(index + (dx < 0 ? 1 : -1));
      }
      img.classList.remove('dragging');
      drag = null;
    }
  }

  viewport.addEventListener('pointerup', endPointer);
  viewport.addEventListener('pointercancel', function (e) {
    delete pointers[e.pointerId];
    pinch = null; drag = null;
    img.classList.remove('dragging');
  });

  /* ---------- двойной клик — зум ---------- */
  viewport.addEventListener('dblclick', function (e) {
    e.preventDefault();
    if (scale > 1.001) { resetZoom(); return; }
    var rect = viewport.getBoundingClientRect();
    var cx = e.clientX - rect.left - rect.width / 2;
    var cy = e.clientY - rect.top - rect.height / 2;
    scale = 2.5;
    tx = -cx * (scale - 1);
    ty = -cy * (scale - 1);
    clampPan();
    apply();
  });

  viewport.addEventListener('contextmenu', function (e) {
    if (scale > 1.001) e.preventDefault();
  });

  window.addEventListener('resize', function () { clampPan(); apply(); });

  /* ---------- печать всех страниц ---------- */
  var printBox = document.getElementById('rdPrint');
  function fillPrint() {
    if (!printBox || printBox.childElementCount) return;
    var svg = "<svg xmlns='http://www.w3.org/2000/svg' width='460' height='230'>" +
      "<text x='12' y='120' font-family='Arial' font-size='24' font-weight='bold' " +
      "fill='rgba(0,0,0,0.55)' transform='rotate(-26 230 115)'>Скачано с www.ведо.рф</text></svg>";
    var bg = 'url("data:image/svg+xml;charset=utf-8,' + encodeURIComponent(svg) + '")';
    var frag = document.createDocumentFragment();
    for (var i = 0; i < total; i++) {
      var wrap = document.createElement('div');
      wrap.style.cssText = 'position:relative;page-break-after:always;break-after:page';
      var im = new Image();
      im.src = pageName(i);
      im.alt = 'Страница ' + (i + 1);
      im.style.cssText = 'display:block;width:100%;height:auto';
      wrap.appendChild(im);
      var ov = document.createElement('div');
      ov.style.cssText = 'position:absolute;left:0;top:0;right:0;bottom:0;pointer-events:none;' +
        'background-image:' + bg + ';background-size:460px 230px';
      wrap.appendChild(ov);
      frag.appendChild(wrap);
    }
    printBox.appendChild(frag);
  }
  window.addEventListener('beforeprint', fillPrint);

  /* ---------- старт ---------- */
  var start = 0;
  var hp = hashPage();
  if (hp !== null) start = hp;
  index = start;
  img.setAttribute('src', pageName(index));
  updateChrome();
  apply();
  syncHash(index, true);
  preload(index + 1);
  preload(index + 2);
  /* если картинка успела загрузиться раньше, чем повесили обработчик */
  if (img.complete && img.naturalWidth) {
    spin.hidden = true;
    img.classList.remove('switching');
  }

  /* ---------- счётчик реального открытия инструкции ----------
     Отправляет +1 в серверный накопитель data/views.json
     (api/api.php?action=view) двумя каналами: POST-beacon и GET.
     Работает на любых читалках instructions/<slug>/index.html
     независимо от их версии: slug берётся из ?slug= или из пути
     (папка инструкции). Один раз на сессию браузера и не чаще
     раза в 5 минут на устройство; серверный кулдаун (один IP +
     slug) дополнительно отсекает повторы и дубликаты каналов. */
  function viewSlug() {
    var m = /[?&]slug=([^&#]+)/.exec(location.search);
    if (m) { try { return decodeURIComponent(m[1]); } catch (e) { return m[1]; } }
    var parts = location.pathname.replace(/\/+$/, '').split('/').filter(Boolean);
    var n = parts.length;
    if (n >= 2 && parts[n - 2] === 'instructions') return parts[n - 1];                                  /* …/instructions/<slug>[/] */
    if (n >= 3 && parts[n - 3] === 'instructions' && parts[n - 1] === 'index.html') return parts[n - 2]; /* …/instructions/<slug>/index.html */
    return '';
  }

  function countView() {
    var slug = viewSlug();
    if (!slug || !/^[a-z0-9][a-z0-9-]{0,99}$/.test(slug)) return;
    /* один маячок на открытие страницы: guard в sessionStorage не даёт
       послать повтор при перерисовке/возврате на страницу. Строка
       wedoViewsDone: — диагностический маркер check_update.html.
       Дубль основного канала всё равно склеил бы сервер и его окно
       дедупликации 15 с (IP + slug). */
    try {
      var done = 'wedoViewsDone:' + slug;
      if (sessionStorage.getItem(done)) return;
      sessionStorage.setItem(done, '1');
    } catch (e) { /* нет доступа к sessionStorage — просто шлём */ }
    /* локальный кэш бейджей (wedoViews:<slug>) НЕ трогаем:
       сервер — источник правды, карточки подтянут его число сами */
    /* API всегда на PHP-хостинге: читалки живут на GitHub Pages,
       поэтому относительный путь ../api/api.php там не существует. */
    var api = 'https://xn--b1aec1b.xn--p1ai/api/api.php?action=view&slug=' + encodeURIComponent(slug);
    /* Два «простых» кросс-доменных канала (без preflight):
       GET-пиксель (работает всегда) + sendBeacon с text/plain.
       Серверный кулдаун 1 с отсекает дубль этих двух каналов. */
    try { (new Image()).src = api + '&t=' + Date.now(); } catch (e) { }
    try {
      var payload = JSON.stringify({ action: 'view', slug: slug });
      if (navigator.sendBeacon) {
        navigator.sendBeacon(api, new Blob([payload], { type: 'text/plain;charset=UTF-8' }));
      }
    } catch (e) { }
  }

  /* прибавление — только когда читалка открыта минимум 3 секунды:
     мгновенные открытия (случайный клик, закрытие через секунду) не плюсую;
     повторное открытие/перезагрузка/новая вкладка — каждый раз +1 по прошествии 3 с. */
  setTimeout(countView, 3000);
})();
