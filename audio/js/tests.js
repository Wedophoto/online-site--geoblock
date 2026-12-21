/* ============================================================
   Тесты и экзамены WeDo 2.0 — страница tests.htm
   ТЕСТ: перетащи картинку к описанию → «Проверить» → счёт.
   ЭКЗАМЕН: по центру картинка робота с круглыми отметками,
   по бокам блоки-названия; блок перетаскивается кружком-ножкой
   к своей отметке. Редактор (3 клика по логотипу / Ctrl+Alt+E):
   учитель создаёт и тесты, и экзамены — свои картинки и подписи.
   Хранение: localStorage + встроенные данные из js/tests-data.js
   (window.WEDO_TESTS и window.WEDO_EXAMS).
   ============================================================ */
(function () {
  'use strict';

  var MAX_PAIRS = 15;    /* плиток в тесте */
  var EXAM_MAX = 15;     /* подписей в экзамене */
  var LS_KEY = 'wedoTestsV1';
  var TAB_KEY = 'wedoTab';
  var EXAM_STEM = 26;    /* длина выступающей ножки блока */
  var EXAM_SNAP = 40;    /* радиус прилипания к отметке */
  /* цветные рамки плиток и блоков — как в WordWall */
  var TILE_COLORS = ['#f59e0b', '#10b981', '#3b82f6', '#ef4444', '#8b5cf6',
                     '#ec4899', '#14b8a6', '#f97316', '#6366f1', '#84cc16'];

  /* ================= утилиты ================= */
  function byId(id) { return document.getElementById(id); }
  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }
  function pluralRu(n, forms) {
    var a = Math.abs(n) % 100, b = a % 10;
    if (a > 10 && a < 20) return forms[2];
    if (b > 1 && b < 5) return forms[1];
    if (b === 1) return forms[0];
    return forms[2];
  }
  function shuffle(arr) {
    var a = arr.slice();
    for (var i = a.length - 1; i > 0; i--) {
      var j = Math.floor(Math.random() * (a.length));
      var t = a[i]; a[i] = a[j]; a[j] = t;
    }
    return a;
  }
  function range(n) { var a = []; for (var i = 0; i < n; i++) a.push(i); return a; }
  function uid() { return 't' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 7); }
  function clamp(n, min, max) { n = Math.round(Number(n) || 0); return Math.min(max, Math.max(min, n)); }
  function el(tag, cls) { var e = document.createElement(tag); if (cls) e.className = cls; return e; }
  function isDataUrl(s) { return /^data:image\//i.test(s || ''); }
  function download(name, text, mime) {
    var blob = new Blob([text], { type: (mime || 'text/plain') + ';charset=utf-8' });
    var url = URL.createObjectURL(blob);
    var a = document.createElement('a');
    a.href = url; a.download = name;
    document.body.appendChild(a);
    a.click();
    setTimeout(function () { URL.revokeObjectURL(url); if (a.parentNode) a.parentNode.removeChild(a); }, 400);
  }
  /* ================= масштаб страницы/раздела (кнопка слева от часов) =================
     Карточка теста/экзамена обёрнута в .zoom-sizer, на котором делается
     transform: scale(). Высота обёртки пересчитывается, чтобы под карточкой
     не оставалось пустого места, а вся геометрия перетаскивания и ножек
     экзамена делит клиентские координаты на масштаб (см. zoomK / cbOf / stageK). */
  var Z_MIN = 50, Z_MAX = 150, Z_STEP = 10;
  var Z_KEY = 'wedoZoom';
  var zoomVal = (function () {
    try {
      var v = parseInt(localStorage.getItem(Z_KEY), 10);
      if (v >= Z_MIN && v <= Z_MAX) return v;
    } catch (e) { /* нет доступа — не страшно */ }
    return 100;
  })();
  function zoomK() { return zoomVal / 100; }
  function applyZoom() {
    var sizer = document.querySelector('.zoom-sizer');
    if (!sizer) return;
    var card = sizer.querySelector('.test-card');
    if (!card) return;
    var k = zoomK();
    var W = card.offsetWidth;
    /* при уменьшении сдвигаем карточку к центру, при увеличении — от левого края
       (иначе выступающая влево часть экрана не прокручивается) */
    var tx = (k < 1 && W) ? (W * (1 - k)) / (2 * k) : 0;
    card._zoom = k;
    sizer.style.transform = 'translateX(' + tx.toFixed(2) + 'px) scale(' + k + ')';
    sizer.style.height = Math.round(card.offsetHeight * k) + 'px';
  }
  function setZoom(v) {
    var nv = clamp(v, Z_MIN, Z_MAX);
    if (nv === zoomVal) return;
    zoomVal = nv;
    try { localStorage.setItem(Z_KEY, String(zoomVal)); } catch (e) { /* нет доступа */ }
    applyZoom();
    refreshZoomCtls();
    window.dispatchEvent(new Event('resize')); /* пересчитать ножки экзамена */
  }
  function refreshZoomCtls() {
    var ctls = document.querySelectorAll('.zoom-ctl');
    for (var i = 0; i < ctls.length; i++) {
      var bOut = ctls[i].querySelector('.zoom-out');
      var bIn = ctls[i].querySelector('.zoom-in');
      var val = ctls[i].querySelector('.zoom-val');
      if (val) val.textContent = zoomVal + '%';
      if (bOut) bOut.disabled = zoomVal <= Z_MIN;
      if (bIn) bIn.disabled = zoomVal >= Z_MAX;
    }
  }
  /* кнопка масштабирования — стоит слева от счётчика времени (часов) */
  function buildZoomCtl() {
    var ctl = el('span', 'zoom-ctl');
    var bOut = el('button', 'zoom-btn zoom-out');
    bOut.type = 'button'; bOut.textContent = '−';
    bOut.title = 'Уменьшить масштаб';
    bOut.setAttribute('aria-label', 'Уменьшить масштаб');
    var val = el('button', 'zoom-val');
    val.type = 'button'; val.title = 'Сбросить масштаб (100%)';
    val.setAttribute('aria-label', 'Сбросить масштаб');
    var bIn = el('button', 'zoom-btn zoom-in');
    bIn.type = 'button'; bIn.textContent = '＋';
    bIn.title = 'Увеличить масштаб';
    bIn.setAttribute('aria-label', 'Увеличить масштаб');
    bOut.addEventListener('click', function () { setZoom(zoomVal - Z_STEP); });
    bIn.addEventListener('click', function () { setZoom(zoomVal + Z_STEP); });
    val.addEventListener('click', function () { setZoom(100); });
    val.textContent = zoomVal + '%';
    bOut.disabled = zoomVal <= Z_MIN;
    bIn.disabled = zoomVal >= Z_MAX;
    ctl.appendChild(bOut); ctl.appendChild(val); ctl.appendChild(bIn);
    return ctl;
  }
  /* система координат position:fixed у перетаскиваемой плитки:
     ближайший трансформированный предок (.zoom-sizer с масштабом) или окно */
  function cbOf(elm) {
    var sizer = elm.closest('.zoom-sizer');
    if (sizer) {
      var r = sizer.getBoundingClientRect();
      return { left: r.left, top: r.top, k: zoomK() };
    }
    return { left: 0, top: 0, k: 1 };
  }
  /* ================= таймер, звук, оценки ================= */
  function fmtTime(sec) {
    sec = Math.max(0, sec | 0);
    var m = Math.floor(sec / 60), s = sec % 60;
    return (m < 10 ? '0' + m : '' + m) + ':' + (s < 10 ? '0' + s : '' + s);
  }
  /* короткий звук предупреждения — Web Audio, без файлов (сайт офлайн) */
  var warnCtx = null;
  function playWarnSound() {
    try {
      var AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      if (!warnCtx) warnCtx = new AC();
      if (warnCtx.state === 'suspended') warnCtx.resume();
      var t0 = warnCtx.currentTime;
      var osc = warnCtx.createOscillator();
      var gain = warnCtx.createGain();
      osc.type = 'triangle';
      osc.frequency.setValueAtTime(880, t0);
      osc.frequency.exponentialRampToValueAtTime(520, t0 + 0.18);
      gain.gain.setValueAtTime(0.0001, t0);
      gain.gain.exponentialRampToValueAtTime(0.4, t0 + 0.02);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + 0.24);
      osc.connect(gain); gain.connect(warnCtx.destination);
      osc.start(t0); osc.stop(t0 + 0.26);
    } catch (e) { /* звук недоступен — не страшно */ }
  }
  /* Шкала оценок: bad — число ошибок, n — число пар/деталей, exam — экзамен.
     10 пар: 1-2 → 4, 3 → 4-, 4 → 3, 5+ → НЕ СДАЛ
      8 пар:  1  → 4, 2 → 4-, 3 → 3, 4+ → НЕ СДАЛ
     13 пар: 1-2 → 4+, 3 → 4, 4 → 4-, 5 → 3, 6+ → НЕ СДАЛ
     экзамен: 1 → 4, 2 → 4-, 3 → 3, 4+ → НЕ СДАЛ */
  function gradeForErrors(bad, n, isExam) {
    if (bad <= 0) return '5';
    var tbl;
    if (isExam)        tbl = [[1, '4'], [2, '4-'], [3, '3']];
    else if (n === 13) tbl = [[2, '4+'], [3, '4'], [4, '4-'], [5, '3']];
    else if (n === 10) tbl = [[2, '4'], [3, '4-'], [4, '3']];
    else               tbl = [[1, '4'], [2, '4-'], [3, '3']];
    for (var i = 0; i < tbl.length; i++) if (bad <= tbl[i][0]) return tbl[i][1];
    return 'НЕ СДАЛ';
  }
  function gradeClassOf(g) {
    if (g === 'НЕ СДАЛ') return 'grade-fail';
    if (g === '3') return 'grade-3';
    return 'grade-good';
  }
  /* остановить счётчики времени в уничтожаемых карточках */
  function stopTimersIn(root) {
    if (!root || !root.querySelectorAll) return;
    var cards = root.querySelectorAll('.test-card');
    for (var i = 0; i < cards.length; i++) {
      if (typeof cards[i]._stopTimer === 'function') cards[i]._stopTimer();
    }
  }

  var IMG_PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="112" height="84">' +
    '<rect width="100%" height="100%" fill="#dde3ee" rx="10"/>' +
    '<text x="50%" y="50%" font-size="11" font-family="sans-serif" fill="#8a93a8" text-anchor="middle">нет картинки</text></svg>');
  var EXAM_PLACEHOLDER = 'data:image/svg+xml;charset=utf-8,' + encodeURIComponent(
    '<svg xmlns="http://www.w3.org/2000/svg" width="560" height="380">' +
    '<rect width="100%" height="100%" fill="#e8edf5"/>' +
    '<text x="50%" y="47%" font-size="20" font-family="sans-serif" fill="#8a93a8" text-anchor="middle">картинка не найдена</text></svg>');

  /* ================= хранилище ================= */
  var store = (function () {
    try {
      var raw = localStorage.getItem(LS_KEY);
      var d = raw ? JSON.parse(raw) : null;
      if (!d || typeof d !== 'object') d = {};
      if (!Array.isArray(d.tests)) d.tests = [];
      if (!Array.isArray(d.deleted)) d.deleted = [];
      if (!Array.isArray(d.exams)) d.exams = [];
      if (!Array.isArray(d.deletedExams)) d.deletedExams = [];
      return d;
    } catch (e) { return { tests: [], deleted: [], exams: [], deletedExams: [] }; }
  })();
  function saveStore() {
    try { localStorage.setItem(LS_KEY, JSON.stringify(store)); } catch (e) { /* переполнение — молча */ }
  }

  function sanitizePair(p) {
    if (!p || typeof p !== 'object') return null;
    var img = String(p.img || '').trim();
    var text = String(p.text || '').trim();
    if (!img || !text) return null;
    return { img: img, text: text };
  }
  function sanitizeTest(t) {
    if (!t || typeof t !== 'object') return null;
    var pairs = (Array.isArray(t.pairs) ? t.pairs : []).map(sanitizePair).filter(Boolean).slice(0, MAX_PAIRS);
    if (!pairs.length) return null;
    return { id: String(t.id || uid()), name: String(t.name || '').trim() || 'Без названия', pairs: pairs };
  }
  function builtinTests() {
    var src = window.WEDO_TESTS;
    if (!Array.isArray(src)) return [];
    return src.map(sanitizeTest).filter(Boolean).map(function (t) { t._buildin = true; return t; });
  }
  /* встроенные + пользовательские (пользовательские побеждают при совпадении id) */
  function allTests() {
    var map = {}, order = [];
    builtinTests().forEach(function (t) {
      if (!map[t.id]) { map[t.id] = t; order.push(t.id); }
    });
    store.tests.map(sanitizeTest).filter(Boolean).forEach(function (t) {
      if (map[t.id]) order = order.filter(function (x) { return x !== t.id; });
      order.push(t.id);
      map[t.id] = t;
    });
    return order.map(function (id) { return map[id]; }).filter(function (t) {
      /* встроенные тесты из js/tests-data.js показываем всегда:
         их нельзя потерять из-за старого localStorage/удаления */
      return t._buildin || store.deleted.indexOf(t.id) < 0;
    });
  }
  function upsertLocal(t) {
    var clean = { id: t.id, name: t.name, pairs: t.pairs.map(function (p) { return { img: p.img, text: p.text }; }) };
    var idx = -1;
    for (var i = 0; i < store.tests.length; i++) if (store.tests[i].id === t.id) { idx = i; break; }
    if (idx >= 0) store.tests[idx] = clean; else store.tests.push(clean);
    saveStore();
    return clean;
  }

  /* --- экзамены --- */
  function sanitizeExam(t) {
    if (!t || typeof t !== 'object') return null;
    var img = String(t.image || '').trim();
    var labels = (Array.isArray(t.labels) ? t.labels : []).map(function (l) {
      if (!l || typeof l !== 'object') return null;
      var text = String(l.text || '').trim();
      if (!text) return null;
      var x = Number(l.x), y = Number(l.y);
      if (!isFinite(x) || !isFinite(y) || x < 0 || x > 1 || y < 0 || y > 1) return null;
      return { text: text, x: x, y: y };
    }).filter(Boolean).slice(0, EXAM_MAX);
    if (!img || !labels.length) return null;
    return { id: String(t.id || uid()), name: String(t.name || '').trim() || 'Без названия', image: img, labels: labels };
  }
  function builtinExams() {
    var src = window.WEDO_EXAMS;
    if (!Array.isArray(src)) return [];
    return src.map(sanitizeExam).filter(Boolean).map(function (t) { t._buildin = true; return t; });
  }
  function allExams() {
    var map = {}, order = [];
    builtinExams().forEach(function (t) {
      if (!map[t.id]) { map[t.id] = t; order.push(t.id); }
    });
    store.exams.map(sanitizeExam).filter(Boolean).forEach(function (t) {
      if (map[t.id]) order = order.filter(function (x) { return x !== t.id; });
      order.push(t.id);
      map[t.id] = t;
    });
    return order.map(function (id) { return map[id]; }).filter(function (t) {
      return t._buildin || store.deletedExams.indexOf(t.id) < 0;
    });
  }
  function upsertExamLocal(t) {
    var clean = {
      id: t.id, name: t.name, image: t.image,
      labels: t.labels.map(function (l) { return { text: l.text, x: l.x, y: l.y }; })
    };
    var idx = -1;
    for (var i = 0; i < store.exams.length; i++) if (store.exams[i].id === t.id) { idx = i; break; }
    if (idx >= 0) store.exams[idx] = clean; else store.exams.push(clean);
    saveStore();
    return clean;
  }

  /* ================= выбранная вкладка и выбранный тест/экзамен ================= */
  function activeKey(mode) { return mode === 'exams' ? 'wedoExamActive' : 'wedoTestActive'; }
  var activeIds = {
    tests: (function () { try { return localStorage.getItem('wedoTestActive') || null; } catch (e) { return null; } })(),
    exams: (function () { try { return localStorage.getItem('wedoExamActive') || null; } catch (e) { return null; } })()
  };
  function setActive(mode, id) {
    activeIds[mode] = id;
    try {
      if (id) localStorage.setItem(activeKey(mode), id);
      else localStorage.removeItem(activeKey(mode));
    } catch (e) { /* нет доступа — не страшно */ }
  }

  var mode = (function () {
    try { return localStorage.getItem(TAB_KEY) === 'exams' ? 'exams' : 'tests'; }
    catch (e) { return 'tests'; }
  })();

  function setMode(m, keep) {
    mode = m;
    if (!keep) { try { localStorage.setItem(TAB_KEY, m); } catch (e) { /* нет доступа */ } }
    byId('tabTests').classList.toggle('on', m === 'tests');
    byId('tabExams').classList.toggle('on', m === 'exams');
    byId('heroMode').textContent = m === 'exams' ? 'Экзамены:' : 'Тесты:';
    byId('heroWord').textContent = m === 'exams' ? 'подпиши детали' : 'подбери описание';
    byId('heroSub').textContent = m === 'exams'
      ? 'Посмотри на робота: у некоторых деталей стоят круглые отметки. Найди подходящее название и потяни за кружок на его хвостике — блок останется на месте, а хвостик протянется к отметке. Когда соединишь всё — нажми «Проверить».'
      : 'Перетащи мышкой каждую картинку к подходящему ей описанию. Ошибиться не страшно — картинки можно перекладывать, пока не нажал «Проверить».';
    byId('emptyMain').textContent = m === 'exams'
      ? 'Пока тут нет ни одного экзамена — они появятся, когда учитель их создаст.'
      : 'Пока тут нет ни одного теста — они появятся, когда учитель их создаст.';
    clearSel();
    renderAll();
  }

  /* ================= игровая карточка ТЕСТА ================= */
  var press = null;  /* {tile, st, x0, y0, id, started} */
  var drag = null;   /* {tile, st, fromParent, fromSlot, ph, dx, dy, lastX, lastY} */
  var sel = null;    /* {tile, st} — выбранная тапом плитка */

  function setSel(tile, st) {
    clearSel();
    sel = { tile: tile, st: st };
    tile.classList.add('selected');
  }
  function clearSel() {
    if (sel && sel.tile.parentNode) sel.tile.classList.remove('selected');
    sel = null;
  }

  function buildCard(test) {
    var pairs = test.pairs;
    var card = el('article', 'test-card');
    var st = { test: test, card: card, rows: [], checked: false, started: false, elapsed: 0, timerInt: null };

    /* --- шапка --- */
    var head = el('div', 'test-head');
    var hName = el('h2', 'test-name'); hName.textContent = test.name;
    var hCount = el('span', 'test-count');
    hCount.textContent = pairs.length + ' ' + pluralRu(pairs.length, ['пара', 'пары', 'пар']);
    var hTimer = el('span', 'test-timer'); hTimer.textContent = '⏱ 00:00';
    /* масштаб (слева) и часы — единой группой у правого края шапки */
    var headRight = el('span', 'head-right');
    headRight.appendChild(buildZoomCtl()); headRight.appendChild(hTimer);
    head.appendChild(hName); head.appendChild(hCount); head.appendChild(headRight);

    /* --- счётчик времени: отсчёт начинается после нажатия СТАРТ --- */
    st.stopTimer = function () {
      if (st.timerInt) { clearInterval(st.timerInt); st.timerInt = null; }
    };
    st.startTimer = function () {
      if (st.timerInt) return;
      hTimer.classList.add('run');
      st.timerInt = setInterval(function () {
        st.elapsed++;
        hTimer.textContent = '⏱ ' + fmtTime(st.elapsed);
      }, 1000);
    };

    var zone = el('div', 'test-zone');
    var body = el('div', 'test-body');
    body.appendChild(zone);

    /* --- кнопка СТАРТ по середине теста: открывает тест --- */
    var startOv = el('div', 'start-overlay');
    var btnStart = el('button', 'btn-start');
    btnStart.type = 'button'; btnStart.textContent = 'СТАРТ';
    startOv.appendChild(btnStart);
    body.appendChild(startOv);

    /* --- оценка, выставляется по середине тестового поля после «Проверить» --- */
    var gradeOv = el('div', 'grade-overlay');
    var gradeBadge = el('div', 'grade-badge');
    var gradeCap = el('div', 'grade-cap'); gradeCap.textContent = 'Оценка';
    var gradeMark = el('div', 'grade-mark');
    gradeBadge.appendChild(gradeCap); gradeBadge.appendChild(gradeMark);
    gradeOv.appendChild(gradeBadge);
    body.appendChild(gradeOv);
    st.grade = { ov: gradeOv, badge: gradeBadge, cap: gradeCap, mark: gradeMark };

    /* --- пул плиток (перемешан) --- */
    var pool = el('div', 'tiles-pool');
    shuffle(range(pairs.length)).forEach(function (pi) { pool.appendChild(makeTile(pi)); });

    /* --- строки описаний (перемешаны отдельно) --- */
    var dlist = el('div', 'drop-list');
    shuffle(range(pairs.length)).forEach(function (pi, no) {
      var row = el('div', 'drop-row');
      row.dataset.row = String(pi);
      var num = el('span', 'drop-num'); num.textContent = String(no + 1);
      var slot = el('div', 'drop-slot');
      var q = el('span', 'slot-q'); q.textContent = '?';
      slot.appendChild(q);
      slot.appendChild(num); /* номер — метка в углу слота */
      var txt = el('div', 'drop-text'); txt.textContent = pairs[pi].text;
      row.appendChild(slot); row.appendChild(txt);
      dlist.appendChild(row);
      st.rows.push(row);
    });

    function makeTile(pi) {
      var t = el('div', 'tile');
      t.dataset.pair = String(pi);
      t.style.setProperty('--rot', (Math.random() * 6 - 3).toFixed(1) + 'deg');
      t.style.setProperty('--tc', TILE_COLORS[Math.floor(Math.random() * TILE_COLORS.length)]);
      var img = document.createElement('img');
      img.src = pairs[pi].img; img.alt = pairs[pi].text; img.draggable = false;
      img.onerror = function () { img.onerror = null; img.src = IMG_PLACEHOLDER; };
      var badge = el('span', 'tile-badge');
      t.appendChild(img); t.appendChild(badge);
      t.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      t.addEventListener('pointerdown', function (e) {
        if (st.checked) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        beginPress(e, t, st);
      });
      return t;
    }

    /* --- кнопки и итог --- */
    var actions = el('div', 'test-actions');
    var counter = el('span', 'placed-counter');
    var btnCheck = el('button', 'btn-check');
    btnCheck.type = 'button'; btnCheck.textContent = '✓ Проверить';
    actions.appendChild(counter); actions.appendChild(btnCheck);

    var result = el('div', 'test-result');
    result.hidden = true;
    var score = el('div', 'score-big');
    var cap = el('div', 'score-cap');
    var verdict = el('div', 'score-verdict');
    var btnRetry = el('button', 'btn-retry');
    btnRetry.type = 'button'; btnRetry.textContent = '↻ Ещё раз';
    result.appendChild(score); result.appendChild(cap); result.appendChild(verdict); result.appendChild(btnRetry);

    st.counterRefresh = function () {
      var n = 0;
      for (var i = 0; i < st.rows.length; i++) {
        var slot = st.rows[i].querySelector('.drop-slot');
        var has = !!slot.querySelector('.tile');
        slot.classList.toggle('filled', has); /* прячем «?» в занятом слоте */
        if (has) n++;
      }
      counter.textContent = 'Размещено: ' + n + ' из ' + pairs.length;
      counter.classList.toggle('done', n === pairs.length);
    };
    st.counterRefresh();

    btnCheck.addEventListener('click', function () { doCheck(st, actions, result); });
    btnRetry.addEventListener('click', function () {
      st.stopTimer();
      playWarnSound();
      st.card.replaceWith(buildCard(st.test)); /* пересобираем с новым перемешиванием */
      applyZoom();                             /* у новой карточки своя высота */
    });

    /* --- СТАРТ: открываем тест и запускаем счётчик времени --- */
    btnStart.addEventListener('click', function () {
      if (st.started) return;
      st.started = true;
      if (startOv.parentNode) startOv.parentNode.removeChild(startOv);
      zone.hidden = false;
      actions.hidden = false;
      st.startTimer();
    });

    /* до нажатия СТАРТ тест закрыт */
    zone.hidden = true;
    actions.hidden = true;

    card.appendChild(head);
    zone.appendChild(pool); zone.appendChild(dlist);
    card.appendChild(body); card.appendChild(actions); card.appendChild(result);
    card._stopTimer = st.stopTimer;
    return card;
  }

  /* --- проверка: считаем и подсвечиваем --- */
  function doCheck(st, actions, result) {
    clearSel();
    st.stopTimer();   /* фиксируем время выполнения */
    var pairs = st.test.pairs;
    var good = 0;

    st.rows.forEach(function (row) {
      var pi = parseInt(row.dataset.row, 10);
      var tile = row.querySelector('.drop-slot .tile');
      row.classList.remove('ok', 'bad');
      var oldHint = row.querySelector('.row-hint');
      if (oldHint && oldHint.parentNode) oldHint.parentNode.removeChild(oldHint);

      if (tile && parseInt(tile.dataset.pair, 10) === pi) {
        good++;
        row.classList.add('ok');
        tile.classList.add('slot-ok');
        tile.querySelector('.tile-badge').textContent = '✓';
      } else if (tile) {
        row.classList.add('bad');
        tile.classList.add('slot-bad');
        tile.querySelector('.tile-badge').textContent = '✗';
        var hint = el('div', 'row-hint');
        hint.innerHTML = '↳ эта картинка относится к описанию «<b>' +
          esc(pairs[parseInt(tile.dataset.pair, 10)].text) + '</b>»';
        row.appendChild(hint);
      }
      /* пустой слот остаётся нейтральным, но в счёт ошибок входит */
    });

    var bad = pairs.length - good;
    st.checked = true;
    var tiles = st.card.querySelectorAll('.tile');
    for (var i = 0; i < tiles.length; i++) {
      tiles[i].classList.add('locked');
      tiles[i].classList.remove('selected');
    }
    clearSel();
    actions.hidden = true;

    var score = result.querySelector('.score-big');
    var cap = result.querySelector('.score-cap');
    var verdict = result.querySelector('.score-verdict');
    score.innerHTML = '<span class="s-good">' + good + '</span><span class="s-sep">/</span><span class="s-bad">' + bad + '</span>';
    cap.innerHTML = 'верных ответов<br>из ' + pairs.length;
    verdict.textContent = verdictFor(good, pairs.length);
    /* оценка — автоматически, по середине тестового поля */
    var g = gradeForErrors(bad, pairs.length, false);
    st.grade.mark.textContent = g;
    st.grade.badge.className = 'grade-badge ' + gradeClassOf(g);
    st.grade.cap.style.display = (g === 'НЕ СДАЛ') ? 'none' : '';
    st.grade.ov.classList.add('show');
    if (good === pairs.length) result.classList.add('all-good');
    result.hidden = false;
  }
  function verdictFor(good, n) {
    if (good === n) return 'Отлично! Все картинки на своих местах! 🎉';
    if (good * 2 >= n) return 'Неплохо! Посмотрите подсказки у строк с ошибками — и попробуйте ещё раз.';
    return 'Есть ошибки. У каждой неверной строки есть подсказка, а «Ещё раз» перемешает картинки заново.';
  }

  /* ================= перетаскивание плиток (window-level) ================= */
  function beginPress(e, tile, st) {
    press = { tile: tile, st: st, x0: e.clientX, y0: e.clientY, id: e.pointerId, started: false };
    window.addEventListener('pointermove', onWinMove);
    window.addEventListener('pointerup', onWinUp);
    window.addEventListener('pointercancel', onWinCancel);
    window.addEventListener('scroll', onWinScroll, { passive: true });
  }
  function releaseWin() {
    window.removeEventListener('pointermove', onWinMove);
    window.removeEventListener('pointerup', onWinUp);
    window.removeEventListener('pointercancel', onWinCancel);
    window.removeEventListener('scroll', onWinScroll);
  }
  function onWinMove(e) {
    if (!press || e.pointerId !== press.id) return;
    if (!press.started) {
      var dx = e.clientX - press.x0, dy = e.clientY - press.y0;
      if (dx * dx + dy * dy < 36) return; /* до 6px считаем тапом */
      startDrag(e);
    }
    if (drag) moveDrag(e);
  }
  function onWinUp(e) {
    if (!press || e.pointerId !== press.id) return;
    var p = press; press = null;
    releaseWin();
    if (!p.started || !drag) {
      /* обычный тап — выбрать / снять выбор */
      if (!p.st.checked) {
        if (sel && sel.tile === p.tile) clearSel();
        else setSel(p.tile, p.st);
      }
      return;
    }
    finishDrag(e.clientX, e.clientY);
  }
  function onWinCancel(e) {
    if (!press || e.pointerId !== press.id) return;
    var p = press; press = null;
    releaseWin();
    if (p.started && drag) cancelDrag();
  }
  function onWinScroll() {
    if (!drag) return;
    positionTile(drag.lastX, drag.lastY);
    updateHover(drag.lastX, drag.lastY);
  }

  function startDrag(e) {
    var p = press; p.started = true;
    var tile = p.tile;
    var r = tile.getBoundingClientRect();
    var w = tile.offsetWidth, h = tile.offsetHeight;
    drag = {
      tile: tile, st: p.st,
      fromParent: tile.parentNode,
      fromSlot: tile.closest('.drop-slot'),
      ph: null,
      w: w, h: h,
      /* смещение курсора от центра плитки (в клиентских px) —
         при масштабе страницы центр визуально следует за курсором */
      gcx: e.clientX - (r.left + r.width / 2),
      gcy: e.clientY - (r.top + r.height / 2),
      lastX: e.clientX, lastY: e.clientY
    };
    clearSel();
    document.body.classList.add('noselect');
    if (!drag.fromSlot) {               /* из пула — ставим невидимую заглушку */
      var ph = el('div', 'tile-ph');
      drag.ph = ph;
      tile.parentNode.insertBefore(ph, tile);
    }
    tile.classList.add('dragging');
    tile.style.width = w + 'px';
    tile.style.height = h + 'px';
    positionTile(e.clientX, e.clientY);
    updateHover(e.clientX, e.clientY);
  }
  function positionTile(x, y) {
    /* left/top фиксированной плитки считаются в координатах её
       содержащего блока (масштабированного sizer) — делим на масштаб */
    var cb = cbOf(drag.tile);
    drag.tile.style.left = ((x - cb.left - drag.gcx) / cb.k - drag.w / 2) + 'px';
    drag.tile.style.top = ((y - cb.top - drag.gcy) / cb.k - drag.h / 2) + 'px';
  }
  function moveDrag(e) {
    drag.lastX = e.clientX; drag.lastY = e.clientY;
    var EDGE = 70;                      /* автопрокрутка у краёв экрана */
    if (e.clientY < EDGE) window.scrollBy(0, -14);
    else if (e.clientY > window.innerHeight - EDGE) window.scrollBy(0, 14);
    positionTile(e.clientX, e.clientY);
    updateHover(e.clientX, e.clientY);
  }

  function clearHover() {
    var olds = document.querySelectorAll('.slot-over, .drop-over, .pool-over');
    for (var i = 0; i < olds.length; i++) {
      olds[i].classList.remove('slot-over', 'drop-over', 'pool-over');
    }
  }
  /* цель под курсором — только внутри карточки этой же плитки */
  function dropTargetAt(x, y, tile) {
    if (x < 0 || y < 0 || x > window.innerWidth || y > window.innerHeight) return null;
    var under = document.elementFromPoint(x, y);
    if (!under) return null;
    var card = tile.closest('.test-card');
    var pool = under.closest('.tiles-pool');
    if (pool && pool.closest('.test-card') === card) return { kind: 'pool', el: pool };
    var row = under.closest('.drop-row');
    if (row && row.closest('.test-card') === card) {
      var slot = under.closest('.drop-slot');
      if (slot) return { kind: 'slot', el: slot, row: row };
      return { kind: 'row', el: row, row: row };
    }
    return null;
  }
  function updateHover(x, y) {
    clearHover();
    var t = dropTargetAt(x, y, drag.tile);
    if (!t) return;
    if (t.kind === 'slot') t.el.classList.add('slot-over');
    else if (t.kind === 'row') t.el.classList.add('drop-over');
    else t.el.classList.add('pool-over');
  }

  function finishDrag(x, y) {
    var d = drag; drag = null;
    /* цель считаем ДО возврата pointer-events плитке */
    var t = dropTargetAt(x, y, d.tile);
    clearHover();
    undress(d.tile);
    document.body.classList.remove('noselect');
    if (!t) returnHome(d);                             /* бросили мимо — вернуть откуда взяли */
    else if (t.kind === 'pool') returnToPool(d, t.el); /* в левое окно — вернуть картинку в пул */
    else placeInSlot(d, t.row.querySelector('.drop-slot'));
    landFx(d.tile);
    d.st.counterRefresh();
  }
  function cancelDrag() {
    var d = drag; drag = null;
    clearHover();
    undress(d.tile);
    document.body.classList.remove('noselect');
    returnHome(d);
    d.st.counterRefresh();
  }
  function undress(tile) {
    tile.classList.remove('dragging');
    tile.style.left = ''; tile.style.top = '';
    tile.style.width = ''; tile.style.height = '';
  }
  function returnHome(d) {
    if (d.ph && d.ph.parentNode) {
      d.ph.parentNode.insertBefore(d.tile, d.ph);
      d.ph.parentNode.removeChild(d.ph);
    } else if (d.fromSlot) {
      d.fromSlot.appendChild(d.tile);
    } else {
      d.fromParent.appendChild(d.tile);
    }
  }
  /* плитку бросили в левое окно (пул): из пула — на прежнее место,
     из окна описания — в конец пула, чтобы её можно было перетащить заново */
  function returnToPool(d, pool) {
    if (d.ph && d.ph.parentNode) {
      d.ph.parentNode.insertBefore(d.tile, d.ph);
      d.ph.parentNode.removeChild(d.ph);
    } else {
      pool.appendChild(d.tile);
    }
  }
  function placeInSlot(d, slot) {
    var occupant = slot.querySelector('.tile');
    if (occupant && occupant !== d.tile) {
      /* меняемся местами: прежняя плитка уходит на место перетащенной */
      if (d.ph && d.ph.parentNode) {
        d.ph.parentNode.insertBefore(occupant, d.ph);
        d.ph.parentNode.removeChild(d.ph);
      } else if (d.fromSlot) {
        d.fromSlot.appendChild(occupant);
      } else {
        d.fromParent.appendChild(occupant);
      }
    } else if (d.ph && d.ph.parentNode) {
      d.ph.parentNode.removeChild(d.ph);
    }
    slot.appendChild(d.tile);
  }
  function landFx(tile) {
    tile.classList.add('landed');
    setTimeout(function () { tile.classList.remove('landed'); }, 320);
  }

  /* тап-режим теста: выбранная плитка ставится кликом по строке/пулу своей карточки */
  function onListClick(e) {
    if (!sel) return;
    if (e.target.closest('.tile')) return; /* тапы по плиткам обрабатывает press-логика */
    var st = sel.st;
    var pool = e.target.closest('.tiles-pool');
    var row = e.target.closest('.drop-row');
    if (!pool && !row) return;
    var zone = pool || row;
    if (zone.closest('.test-card') !== st.card) return; /* чужая карточка — игнор */
    if (st.checked) { clearSel(); return; }
    var tile = sel.tile;
    if (row) {
      var slot = row.querySelector('.drop-slot');
      if (slot.querySelector('.tile')) return; /* слот занят — только перетаскиванием */
      slot.appendChild(tile);
    } else {
      pool.appendChild(tile);
    }
    clearSel();
    st.counterRefresh();
    landFx(tile);
  }

  /* ============================================================
     ЭКЗАМЕН: сцена «картинка + блоки-названия с ножками»
     ============================================================ */
  /* createStage(...) строит сцену и возвращает API.
     data: { image: url|null, labels: [{text, x, y}] }  (x,y = 0..1 или null)
     opts.edit — режим редактора: кружок блока ставит отметку на картинке.
     opts.onPlace(i,x,y) — отметка поставлена/снята (редактор).
     opts.onImageClick — клик по картинке в редакторе (заменить).
     opts.onChange — изменилось число соединений (экзамен). */
  function createStage(host, data, opts) {
    opts = opts || {};
    var edit = !!opts.edit;
    var labels = data.labels;
    var n = labels.length;
    var SVGNS = 'http://www.w3.org/2000/svg';
    var api = {};

    var S = el('div', 'exam-stage' + (edit ? ' is-edit' : ''));
    var svg = document.createElementNS(SVGNS, 'svg');
    svg.setAttribute('class', 'exam-leaders');
    var cols = el('div', 'exam-cols');
    var colL = el('div', 'exam-col is-left');
    var imgwrap = el('div', 'exam-imgwrap');
    var imgbox = el('div', 'exam-imgbox');   /* облегает саму картинку — в нём и отметки */
    var colR = el('div', 'exam-col is-right');
    cols.appendChild(colL); cols.appendChild(imgwrap); cols.appendChild(colR);
    imgwrap.appendChild(imgbox);
    S.appendChild(svg); S.appendChild(cols);
    host.appendChild(S);

    /* --- картинка --- */
    var img = null;
    if (data.image) {
      img = document.createElement('img');
      img.src = data.image; img.alt = ''; img.draggable = false;
      img.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      img.onerror = function () { img.onerror = null; img.src = EXAM_PLACEHOLDER; };
      if (edit) {
        imgwrap.classList.add('has-img');
        imgwrap.title = 'Нажмите, чтобы заменить картинку';
        imgwrap.addEventListener('click', function () { if (opts.onImageClick) opts.onImageClick(); });
      }
      imgbox.appendChild(img);
      img.addEventListener('load', function () { layout(); });
    } else {
      imgwrap.classList.add('is-empty');
      var ph = el('div', 'exam-img-ph');
      ph.innerHTML = 'Нажмите,<br>чтобы загрузить<br>картинку робота';
      imgbox.appendChild(ph);
      if (edit) imgwrap.addEventListener('click', function () { if (opts.onImageClick) opts.onImageClick(); });
    }

    /* --- отметки на картинке --- */
    var marks = [];
    function buildMarks() {
      marks.forEach(function (m) { if (m && m.parentNode) m.parentNode.removeChild(m); });
      if (ghost && ghost.parentNode) ghost.parentNode.removeChild(ghost);
      marks = [];
      if (edit) {
        ghost = el('div', 'exam-mark is-ghost');
        imgbox.appendChild(ghost);
      }
      for (var i = 0; i < n; i++) {
        var l = labels[i];
        if (l.x == null) { marks.push(null); continue; }
        var m = el('div', 'exam-mark' + (edit ? ' is-edit' : ''));
        placeMarkPx(m, l.x, l.y);
        m.dataset.label = String(i);
        if (edit) {
          var nn = el('span', 'mk-n'); nn.textContent = String(i + 1);
          m.appendChild(nn);
        } else {
          m.addEventListener('click', function (e) {
            var idx = parseInt(e.currentTarget.dataset.label, 10);
            markTap(idx);
          });
        }
        imgbox.appendChild(m);
        marks.push(m);
      }
      colorMarks();
    }
    var ghost = null;
    function colorMarks() {
      for (var i = 0; i < n; i++) {
        var m = marks[i];
        if (!m) continue;
        var occ = m.dataset.occ;
        if (occ != null && occ !== '') m.style.borderColor = TILE_COLORS[parseInt(occ, 10) % TILE_COLORS.length];
        else if (edit) m.style.borderColor = TILE_COLORS[i % TILE_COLORS.length];
        else m.style.borderColor = '';
      }
    }

    /* --- блоки-названия (хаотично по двум колонкам) --- */
    var blocks = [], colOf = [];
    var linkedBy = [];      /* i → индекс отметки, к которой протянут хвост (экзамен) */
    var locked = false;
    var selI = -1;
    shuffle(range(n)).forEach(function (i, k) {
      var side = (k % 2 === 0) ? 'L' : 'R';
      var b = el('div', 'exam-label');
      b.dataset.label = String(i);
      b.dataset.side = side;
      b.style.setProperty('--lc', TILE_COLORS[i % TILE_COLORS.length]);
      b.style.setProperty('--exrot', (Math.random() * 5 - 2.5).toFixed(1) + 'deg');
      var tx = el('span', 'ltext'); tx.textContent = labels[i].text || 'название…';
      var bd = el('span', 'lbadge');
      b.appendChild(tx); b.appendChild(bd);
      b.addEventListener('contextmenu', function (e) { e.preventDefault(); });
      (side === 'L' ? colL : colR).appendChild(b);
      blocks[i] = b; colOf[i] = side === 'L' ? colL : colR;
      linkedBy[i] = -1;
      b.addEventListener('pointerdown', function (e) {
        if (locked) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        exPress = { i: i, id: e.pointerId, x0: e.clientX, y0: e.clientY, started: false };
        window.addEventListener('pointermove', exOnMove);
        window.addEventListener('pointerup', exOnUp);
        window.addEventListener('pointercancel', exOnCancel);
        window.addEventListener('scroll', exOnScroll, { passive: true });
      });
    });

    /* --- SVG-ножки --- */
    var paths = [], dots = [];
    for (var pi = 0; pi < n; pi++) {
      var pth = document.createElementNS(SVGNS, 'path');
      var dt = document.createElementNS(SVGNS, 'circle');
      dt.setAttribute('r', '6.5');
      svg.appendChild(pth); svg.appendChild(dt);
      paths.push(pth); dots.push(dt);
    }
    /* кружок на конце хвоста — тоже «ручка» для перетаскивания (экзамен) */
    dots.forEach(function (dt, di) {
      dt.addEventListener('pointerdown', function (e) {
        if (edit || locked) return;
        if (e.pointerType === 'mouse' && e.button !== 0) return;
        e.preventDefault();
        exPress = { i: di, id: e.pointerId, x0: e.clientX, y0: e.clientY, started: false };
        window.addEventListener('pointermove', exOnMove);
        window.addEventListener('pointerup', exOnUp);
        window.addEventListener('pointercancel', exOnCancel);
        window.addEventListener('scroll', exOnScroll, { passive: true });
      });
    });

    /* --- геометрия --- */
    function stageRect() { return S.getBoundingClientRect(); }
    /* масштаб карточки страницы (sizer) — клиентские координаты делятся на него,
       чтобы ножки и отметки не разъезжались при изменении масштаба */
    function stageK() {
      var c = S.closest('.test-card');
      return (c && c._zoom) ? c._zoom : 1;
    }
    function anchorOf(i) {
      var r = blocks[i].getBoundingClientRect(), sr = stageRect(), k = stageK();
      var side = blocks[i].dataset.side;
      return {
        x: ((side === 'L' ? r.right : r.left) - sr.left) / k,
        y: (r.top + r.height / 2 - sr.top) / k,
        side: side
      };
    }
    function tipOf(a) {
      return { x: a.x + (a.side === 'L' ? EXAM_STEM : -EXAM_STEM), y: a.y };
    }
    function markCenter(i) {
      var m = marks[i];
      if (!m || !m.parentNode) return null;
      var r = m.getBoundingClientRect(), sr = stageRect(), k = stageK();
      return { x: (r.left + r.width / 2 - sr.left) / k, y: (r.top + r.height / 2 - sr.top) / k };
    }
    /* rect картинки в координатах сцены — как tip/anchorOf */
    function imgRect() {
      if (!img) return null;
      var k = stageK();
      var r = img.getBoundingClientRect(), sr = stageRect();
      return {
        left: (r.left - sr.left) / k, top: (r.top - sr.top) / k,
        right: (r.right - sr.left) / k, bottom: (r.bottom - sr.top) / k,
        width: r.width / k, height: r.height / k
      };
    }
    /* картинка внутри imgbox — отметки считаем в пикселях от неё,
       чтобы они не съезжали ни при каких пропорциях рамки */
    function imgInBox() {
      if (!img || !img.parentNode) return null;
      return { left: img.offsetLeft, top: img.offsetTop,
               width: img.offsetWidth, height: img.offsetHeight };
    }
    function placeMarkPx(m, fx, fy) {
      var b = imgInBox();
      if (!b) { m.style.left = '-100px'; m.style.top = '-100px'; return; }
      m.style.display = '';
      m.style.left = (b.left + fx * b.width) + 'px';
      m.style.top = (b.top + fy * b.height) + 'px';
    }
    function syncMarks() {
      for (var i = 0; i < n; i++) {
        if (marks[i] && labels[i].x != null) placeMarkPx(marks[i], labels[i].x, labels[i].y);
      }
    }
    /* рамка-подложка облегает картинку ровно — робот всегда по центру */
    function syncBox() {
      if (!img || !img.parentNode) return;
      var w = img.offsetWidth + 'px';
      if (imgbox.style.width !== w) imgbox.style.width = w;
    }
    function nearestMark(pt) {
      var best = -1, bd = EXAM_SNAP;
      for (var i = 0; i < n; i++) {
        var c = markCenter(i);
        if (!c) continue;
        var d = Math.sqrt((c.x - pt.x) * (c.x - pt.x) + (c.y - pt.y) * (c.y - pt.y));
        if (d < bd) { bd = d; best = i; }
      }
      return best;
    }

    /* --- отрисовка ножек --- */
    function leadColors(i, state) {
      var c = TILE_COLORS[i % TILE_COLORS.length];
      if (state === 'ok') c = '#22c55e';
      if (state === 'bad') c = '#ef4444';
      return c;
    }
    function layout() {
      if (!S.isConnected) return;
      var W = S.offsetWidth, H = S.offsetHeight;
      if (!W || !H) return;
      svg.setAttribute('width', W); svg.setAttribute('height', H);
      svg.setAttribute('viewBox', '0 0 ' + W + ' ' + H);
      syncBox();
      syncMarks();
      for (var i = 0; i < n; i++) {
        var b = blocks[i];
        var a = anchorOf(i);
        var end = tipOf(a);
        var state = 'idle';
        if (exDrag && exDrag.i === i && exDrag.started) {
          end = { x: exDrag.px, y: exDrag.py };   /* хвост тянется за курсором */
          state = 'active';
        }
        else if (linkedBy[i] >= 0) {
          var c = markCenter(linkedBy[i]);
          if (c) end = c;
          state = 'dock';
        } else if (edit && labels[i].x != null) { state = 'set'; }
        if (b.classList.contains('ok')) state = 'ok';
        if (b.classList.contains('bad')) state = 'bad';
        var col = (state === 'idle') ? null : leadColors(i, state);
        paths[i].setAttribute('d', 'M ' + a.x + ' ' + a.y + ' L ' + end.x + ' ' + end.y);
        paths[i].setAttribute('stroke', col || 'rgba(255,255,255,0.30)');
        dots[i].setAttribute('cx', end.x); dots[i].setAttribute('cy', end.y);
        dots[i].setAttribute('r', state === 'active' ? '9' : '6.5');
        dots[i].setAttribute('fill', col || 'rgba(255,255,255,0.45)');
        dots[i].setAttribute('stroke', col ? 'rgba(7,11,20,0.55)' : 'rgba(255,255,255,0.25)');
      }
    }

    /* --- перетаскивание блока (window-level) --- */
    var exPress = null, exDrag = null;
    function exReleaseWin() {
      window.removeEventListener('pointermove', exOnMove);
      window.removeEventListener('pointerup', exOnUp);
      window.removeEventListener('pointercancel', exOnCancel);
      window.removeEventListener('scroll', exOnScroll);
    }
    function exOnMove(e) {
      if (!exPress || e.pointerId !== exPress.id) return;
      if (!exPress.started) {
        var dx = e.clientX - exPress.x0, dy = e.clientY - exPress.y0;
        if (dx * dx + dy * dy < 36) return;
        exStartDrag(e);
      }
      if (exDrag) exMoveDrag(e);
    }
    function exOnUp(e) {
      if (!exPress || e.pointerId !== exPress.id) return;
      var p = exPress; exPress = null;
      exReleaseWin();
      if (!p.started || !exDrag) { exTap(p.i); return; }
      exFinishDrag(e.clientX, e.clientY);
    }
    function exOnCancel(e) {
      if (!exPress || e.pointerId !== exPress.id) return;
      var p = exPress; exPress = null;
      exReleaseWin();
      if (p.started && exDrag) {
        var i = exDrag.i;
        exDrag = null;
        if (edit) {
          exUndress(blocks[i]);
          returnToCol(i);
          hideGhost();
        } else {
          blocks[i].classList.remove('selected');
          clearNear();
        }
        document.body.classList.remove('noselect');
        layout();
        if (!edit && opts.onChange) opts.onChange();
      }
    }
    function exOnScroll() {
      if (!exDrag) return;
      if (edit) {
        var b = blocks[exDrag.i];
        b.style.left = (exDrag.lastX - exDrag.ox) + 'px';
        b.style.top = (exDrag.lastY - exDrag.oy) + 'px';
      }
      layout();
    }

    function exStartDrag(e) {
      var p = exPress; p.started = true;
      var i = p.i, b = blocks[i];
      clearExSel();
      document.body.classList.add('noselect');
      if (!edit) {
        /* блок остаётся в своей колонке — тянем только хвост с кружком */
        if (linkedBy[i] >= 0) unlink(i);      /* срываем хвост с отметки */
        exDrag = { i: i, started: true, px: 0, py: 0 };
        b.classList.add('selected');
        exMoveDrag(e);
        return;
      }
      var r = b.getBoundingClientRect();
      exDrag = { i: i, ox: e.clientX - r.left, oy: e.clientY - r.top, lastX: e.clientX, lastY: e.clientY, started: true };
      b.classList.add('dragging');
      b.style.width = b.offsetWidth + 'px';
      b.style.height = b.offsetHeight + 'px';
      exMoveDrag(e);
    }
    function exMoveDrag(e) {
      var i = exDrag.i, b = blocks[i];
      var EDGE = 70;
      if (e.clientY < EDGE) window.scrollBy(0, -14);
      else if (e.clientY > window.innerHeight - EDGE) window.scrollBy(0, 14);
      if (!edit) {
        var sr = stageRect();
        exDrag.px = (e.clientX - sr.left) / stageK();
        exDrag.py = (e.clientY - sr.top) / stageK();
        clearNear();
        var mi2 = nearestMark({ x: exDrag.px, y: exDrag.py });
        if (mi2 >= 0) marks[mi2].classList.add('is-near');
        layout();
        return;
      }
      exDrag.lastX = e.clientX; exDrag.lastY = e.clientY;
      b.style.left = (e.clientX - exDrag.ox) + 'px';
      b.style.top = (e.clientY - exDrag.oy) + 'px';
      var tip = tipOf(anchorOf(i));
      /* живая круглая отметка под кружком блока */
      var ir = imgRect();
      if (ir && tip.x >= ir.left - 4 && tip.x <= ir.right + 4 && tip.y >= ir.top - 4 && tip.y <= ir.bottom + 4) {
        var fx = clamp((tip.x - ir.left) / ir.width, 0, 1);
        var fy = clamp((tip.y - ir.top) / ir.height, 0, 1);
        var irb = imgInBox();
        if (irb) {
          ghost.style.left = (irb.left + fx * irb.width) + 'px';
          ghost.style.top = (irb.top + fy * irb.height) + 'px';
        }
        ghost.classList.add('show');
      } else {
        ghost.classList.remove('show');
      }
      layout();
    }
    function exFinishDrag(x, y) {
      var i = exDrag.i, b = blocks[i];
      var tip;
      if (edit) tip = tipOf(anchorOf(i));   /* точку считаем ДО возврата блока в поток */
      else tip = { x: exDrag.px, y: exDrag.py };
      exDrag = null;
      document.body.classList.remove('noselect');
      if (edit) {
        exUndress(b);
        var ir = imgRect();
        var placed = ir && tip.x >= ir.left - 4 && tip.x <= ir.right + 4 && tip.y >= ir.top - 4 && tip.y <= ir.bottom + 4;
        hideGhost();
        returnToCol(i);
        if (placed) {
          /* clamp здесь нельзя — он округляет до целого, доля 0.31 превратится в 0 */
          labels[i].x = Math.min(1, Math.max(0, (tip.x - ir.left) / ir.width));
          labels[i].y = Math.min(1, Math.max(0, (tip.y - ir.top) / ir.height));
        } else {
          labels[i].x = null; labels[i].y = null;
        }
        buildMarks();
        layout();
        if (opts.onPlace) opts.onPlace(i, labels[i].x, labels[i].y);
        return;
      }
      b.classList.remove('selected');
      clearNear();
      var mi = nearestMark(tip);
      if (mi >= 0) link(i, mi);
      layout();
      if (opts.onChange) opts.onChange();
    }
    function exUndress(b) {
      b.classList.remove('dragging');
      b.style.left = ''; b.style.top = '';
      b.style.width = ''; b.style.height = '';
    }
    function returnToCol(i) {
      var b = blocks[i];
      b.classList.remove('docked');
      b.style.left = ''; b.style.top = '';
      b.style.width = ''; b.style.height = '';
      colOf[i].appendChild(b);
      colorMarks();
    }
    function clearNear() {
      for (var i = 0; i < n; i++) if (marks[i]) marks[i].classList.remove('is-near');
    }
    function hideGhost() { if (ghost) ghost.classList.remove('show'); }

    /* --- соединение хвоста с отметкой --- */
    function link(i, mi) {
      var occ = marks[mi] ? marks[mi].dataset.occ : null;
      if (occ != null && occ !== '' && parseInt(occ, 10) !== i) {
        unlink(parseInt(occ, 10));       /* прежний хвост отвязываем от отметки */
      }
      linkedBy[i] = mi;
      marks[mi].dataset.occ = String(i);
      colorMarks();
      land(marks[mi]);                   /* пульс отметки при соединении */
    }
    function unlink(i) {
      var mi = linkedBy[i];
      if (mi < 0) return;
      if (marks[mi]) delete marks[mi].dataset.occ;
      linkedBy[i] = -1;
      colorMarks();
    }
    function land(elm) {
      elm.classList.add('landed');
      setTimeout(function () { elm.classList.remove('landed'); }, 320);
    }

    /* --- тап-режим (экзамен): блок → отметка --- */
    function markTap(mi) {
      if (locked || edit) return;
      if (selI >= 0) {
        link(selI, mi);
        blocks[selI].classList.remove('selected');
        selI = -1;
        layout();
        if (opts.onChange) opts.onChange();
      }
    }
    function exTap(i) {
      if (locked || edit) return;
      var b = blocks[i];
      if (linkedBy[i] >= 0) { unlink(i); layout(); if (opts.onChange) opts.onChange(); return; }
      if (selI === i) { b.classList.remove('selected'); selI = -1; return; }
      if (selI >= 0) blocks[selI].classList.remove('selected');
      selI = i;
      b.classList.add('selected');
    }
    function clearExSel() {
      if (selI >= 0 && blocks[selI]) blocks[selI].classList.remove('selected');
      selI = -1;
    }

    /* --- API --- */
    api.el = S;
    api.layout = layout;
    api.linkedCount = function () {
      var k = 0;
      for (var i = 0; i < n; i++) if (linkedBy[i] >= 0) k++;
      return k;
    };
    api.linkedTarget = function (i) { return linkedBy[i]; };
    api.lock = function () { locked = true; clearExSel(); };
    api.setLabelText = function (i, txt) {
      if (blocks[i]) blocks[i].querySelector('.ltext').textContent = txt || 'название…';
    };
    api.buildMarks = buildMarks;
    api.reDock = function () { layout(); };   /* после resize линии сами перерисуются */
    api.applyCheck = function () {
      locked = true;
      clearExSel();
      var good = 0;
      for (var i = 0; i < n; i++) {
        var b = blocks[i];
        b.classList.add('locked');
        var mi = linkedBy[i];
        if (mi === i) {
          good++;
          b.classList.add('ok');
          b.querySelector('.lbadge').textContent = '✓';
          if (marks[i]) marks[i].classList.add('is-ok');
        } else {
          b.classList.add('bad');
          b.querySelector('.lbadge').textContent = '✗';
          if (mi >= 0 && marks[mi]) marks[mi].classList.add('is-bad');
        }
      }
      layout();
      return good;
    };

    buildMarks();
    /* раскладываем ножки, когда картинка и шрифты точно на месте */
    requestAnimationFrame(function () { layout(); });
    setTimeout(function () { layout(); }, 350);
    window.addEventListener('resize', function () {
      if (!S.isConnected) return;
      api.reDock();
    });
    return api;
  }

  /* --- карточка экзамена на странице --- */
  function buildExamCard(exam) {
    var labels = exam.labels;
    var card = el('article', 'test-card exam-card');
    var st = { exam: exam, card: card, started: false, elapsed: 0, timerInt: null };

    var head = el('div', 'test-head');
    var hName = el('h2', 'test-name'); hName.textContent = exam.name;
    var hCount = el('span', 'test-count');
    hCount.textContent = labels.length + ' ' + pluralRu(labels.length, ['деталь', 'детали', 'деталей']);
    var hTimer = el('span', 'test-timer'); hTimer.textContent = '⏱ 00:00';
    /* масштаб (слева) и часы — единой группой у правого края шапки */
    var headRight = el('span', 'head-right');
    headRight.appendChild(buildZoomCtl()); headRight.appendChild(hTimer);
    head.appendChild(hName); head.appendChild(hCount); head.appendChild(headRight);

    /* --- счётчик времени: отсчёт начинается после нажатия СТАРТ --- */
    st.stopTimer = function () {
      if (st.timerInt) { clearInterval(st.timerInt); st.timerInt = null; }
    };
    st.startTimer = function () {
      if (st.timerInt) return;
      hTimer.classList.add('run');
      st.timerInt = setInterval(function () {
        st.elapsed++;
        hTimer.textContent = '⏱ ' + fmtTime(st.elapsed);
      }, 1000);
    };

    var body = el('div', 'test-body');
    var host = el('div', 'exam-host');
    body.appendChild(host);

    /* --- кнопка СТАРТ по середине экзамена: открывает экзамен --- */
    var startOv = el('div', 'start-overlay');
    var btnStart = el('button', 'btn-start');
    btnStart.type = 'button'; btnStart.textContent = 'СТАРТ';
    startOv.appendChild(btnStart);
    body.appendChild(startOv);

    /* --- оценка, выставляется по середине экзаменационного поля после «Проверить» --- */
    var gradeOv = el('div', 'grade-overlay');
    var gradeBadge = el('div', 'grade-badge');
    var gradeCap = el('div', 'grade-cap'); gradeCap.textContent = 'Оценка';
    var gradeMark = el('div', 'grade-mark');
    gradeBadge.appendChild(gradeCap); gradeBadge.appendChild(gradeMark);
    gradeOv.appendChild(gradeBadge);
    body.appendChild(gradeOv);
    st.grade = { ov: gradeOv, badge: gradeBadge, cap: gradeCap, mark: gradeMark };

    var api = null;
    var actions = el('div', 'test-actions');
    var counter = el('span', 'placed-counter');
    var btnCheck = el('button', 'btn-check');
    btnCheck.type = 'button'; btnCheck.textContent = '✓ Проверить';
    actions.appendChild(counter); actions.appendChild(btnCheck);

    var result = el('div', 'test-result');
    result.hidden = true;
    var score = el('div', 'score-big');
    var cap = el('div', 'score-cap');
    var verdict = el('div', 'score-verdict');
    var btnRetry = el('button', 'btn-retry');
    btnRetry.type = 'button'; btnRetry.textContent = '↻ Ещё раз';
    result.appendChild(score); result.appendChild(cap); result.appendChild(verdict); result.appendChild(btnRetry);

    api = createStage(host, exam, {
      edit: false,
      onChange: function () {
        var done = api.linkedCount();
        counter.textContent = 'Соединено: ' + done + ' из ' + labels.length;
        counter.classList.toggle('done', done === labels.length);
      }
    });

    btnCheck.addEventListener('click', function () {
      st.stopTimer();   /* фиксируем время выполнения */
      var good = api.applyCheck();
      var bad = labels.length - good;
      actions.hidden = true;
      score.innerHTML = '<span class="s-good">' + good + '</span><span class="s-sep">/</span><span class="s-bad">' + bad + '</span>';
      cap.innerHTML = 'верных соединений<br>из ' + labels.length;
      verdict.textContent = examVerdict(good, labels.length);
      /* оценка — автоматически, по середине экзаменационного поля */
      var g = gradeForErrors(bad, labels.length, true);
      st.grade.mark.textContent = g;
      st.grade.badge.className = 'grade-badge ' + gradeClassOf(g);
      st.grade.cap.style.display = (g === 'НЕ СДАЛ') ? 'none' : '';
      st.grade.ov.classList.add('show');
      if (good === labels.length) result.classList.add('all-good');
      result.hidden = false;
    });
    btnRetry.addEventListener('click', function () {
      st.stopTimer();
      playWarnSound();
      st.card.replaceWith(buildExamCard(st.exam));
      applyZoom();                             /* у новой карточки своя высота */
    });

    /* --- СТАРТ: открываем экзамен и запускаем счётчик времени --- */
    btnStart.addEventListener('click', function () {
      if (st.started) return;
      st.started = true;
      if (startOv.parentNode) startOv.parentNode.removeChild(startOv);
      host.hidden = false;
      actions.hidden = false;
      st.startTimer();
      requestAnimationFrame(function () { if (api) api.layout(); });
      setTimeout(function () { if (api) api.layout(); }, 350);
    });

    /* до нажатия СТАРТ экзамен закрыт */
    host.hidden = true;
    actions.hidden = true;

    counter.textContent = 'Соединено: 0 из ' + labels.length;
    card.appendChild(head);
    card.appendChild(body);
    card.appendChild(actions);
    card.appendChild(result);
    card._stopTimer = st.stopTimer;
    return card;
  }
  function examVerdict(good, n) {
    if (good === n) return 'Отлично! Все детали подписаны верно! 🎉';
    if (good * 2 >= n) return 'Неплохо! Красные названия соединены не с теми отметками — попробуйте ещё раз.';
    return 'Есть ошибки. Красные названия соединены не с теми отметками. «Ещё раз» перемешает блоки заново.';
  }

  /* ================= отрисовка страницы ================= */
  function renderAll() {
    var box = byId('testsList');
    var bar = byId('testSwitch');
    stopTimersIn(box);   /* карточки будут пересобраны — гасим их счётчики */
    box.innerHTML = '';
    bar.innerHTML = '';

    if (mode === 'exams') {
      var exams = allExams();
      byId('emptyState').hidden = exams.length > 0;
      if (!exams.length) { setActive('exams', null); return; }
      var ae = activeIds.exams;
      var okE = false;
      for (var j = 0; j < exams.length; j++) if (exams[j].id === ae) { okE = true; break; }
      if (!okE) ae = exams[0].id;
      if (exams.length > 1) {
        exams.forEach(function (t) {
          bar.appendChild(makeChip(t, t.id === ae, function () {
            setActive('exams', t.id);
            renderAll();
          }, function (t2) { return t2.labels.length + ' ' + pluralRu(t2.labels.length, ['деталь', 'детали', 'деталей']); }));
        });
        bar.hidden = false;
      } else bar.hidden = true;
      setActive('exams', ae);
      var curE = null;
      for (var k2 = 0; k2 < exams.length; k2++) if (exams[k2].id === ae) { curE = exams[k2]; break; }
      if (curE) appendZoomed(box, buildExamCard(curE));
      return;
    }

    var tests = allTests();
    byId('emptyState').hidden = tests.length > 0;
    if (!tests.length) { setActive('tests', null); return; }

    /* выбранный тест: сохранённый выбор, иначе первый */
    var act = activeIds.tests;
    var exists = false;
    for (var i = 0; i < tests.length; i++) if (tests[i].id === act) { exists = true; break; }
    if (!exists) act = tests[0].id;

    /* переключатель показываем, только когда тестов несколько */
    if (tests.length > 1) {
      tests.forEach(function (t) {
        bar.appendChild(makeChip(t, t.id === act, function () {
          setActive('tests', t.id);
          renderAll();
        }, function (t2) { return t2.pairs.length + ' ' + pluralRu(t2.pairs.length, ['пара', 'пары', 'пар']); }));
      });
      bar.hidden = false;
    } else {
      bar.hidden = true;
    }

    setActive('tests', act);
    var current = null;
    for (var k = 0; k < tests.length; k++) if (tests[k].id === act) { current = tests[k]; break; }
    if (current) appendZoomed(box, buildCard(current));
  }

  /* карточка теста/экзамена оборачивается в .zoom-sizer — на него
     применяется масштаб; высота подгоняется при любом изменении размера
     карточки (открытие по СТАРТ, подсказки, результат, догрузка картинок) */
  function appendZoomed(box, card) {
    var sizer = el('div', 'zoom-sizer');
    sizer.appendChild(card);
    box.appendChild(sizer);
    applyZoom();
    if (typeof ResizeObserver === 'function') {
      var ro = new ResizeObserver(applyZoom);
      ro.observe(card);
    }
    /* картинка или шрифт догрузились — пересчитываем высоту обёртки */
    requestAnimationFrame(applyZoom);
    setTimeout(applyZoom, 400);
    sizer.addEventListener('load', applyZoom, true);
    sizer.addEventListener('error', applyZoom, true);
  }

  function makeChip(t, on, onClick, countText) {
    var chip = el('button', 'test-chip' + (on ? ' on' : ''));
    chip.type = 'button'; chip.title = t.name;
    var label = el('span', 'chip-label'); label.textContent = t.name;
    var n = el('span', 'chip-n'); n.textContent = countText(t);
    chip.appendChild(label); chip.appendChild(n);
    chip.addEventListener('click', onClick);
    return chip;
  }

  /* ================= редактор ================= */
  var ed = { test: null, imgIdx: -1, exam: null, stageApi: null, examImgIdx: -1 };

  function showEdView(v) {
    byId('edListView').hidden = v !== 'list';
    byId('edEditView').hidden = v !== 'edit';
    byId('edExamView').hidden = v !== 'exam';
    byId('edMsg').textContent = '';
    byId('edExamMsg').textContent = '';
  }
  function openEditor() {
    byId('edOverlay').hidden = false;
    showEdView('list');
    renderEdList();
    document.body.style.overflow = 'hidden';
  }
  function closeEditor() {
    byId('edOverlay').hidden = true;
    document.body.style.overflow = '';
  }

  function edItemRow(t, meta, isBuildin, onEdit, onDel) {
    var item = el('div', 'ed-item');
    var nm = el('div', 'ed-item-name'); nm.textContent = t.name;
    item.appendChild(nm);
    if (isBuildin) {
      var tag = el('span', 'tag-buildin'); tag.textContent = 'встроенный';
      item.appendChild(tag);
    }
    var mt = el('div', 'ed-item-meta'); mt.textContent = meta;
    item.appendChild(mt);
    var bEdit = el('button', 'ed-btn mini');
    bEdit.type = 'button'; bEdit.textContent = '✏ Изменить';
    bEdit.addEventListener('click', onEdit);
    var bDel = el('button', 'ed-btn mini danger');
    bDel.type = 'button'; bDel.textContent = '🗑'; bDel.title = 'Удалить';
    bDel.addEventListener('click', onDel);
    item.appendChild(bEdit); item.appendChild(bDel);
    return item;
  }

  function renderEdList() {
    var box = byId('edList');
    box.innerHTML = '';
    var tests = allTests();
    if (!tests.length) {
      var p = el('p', 'ed-hint');
      p.textContent = 'Тестов пока нет — нажмите «Новый тест».';
      box.appendChild(p);
    } else {
      tests.forEach(function (t) {
        box.appendChild(edItemRow(t,
          t.pairs.length + ' ' + pluralRu(t.pairs.length, ['пара', 'пары', 'пар']),
          !!t._buildin,
          function () { openEdit(t); },
          function () { deleteTest(t); }));
      });
    }

    var box2 = byId('edExamList');
    box2.innerHTML = '';
    var exams = allExams();
    if (!exams.length) {
      var p2 = el('p', 'ed-hint');
      p2.textContent = 'Экзаменов пока нет — нажмите «Новый экзамен».';
      box2.appendChild(p2);
    } else {
      exams.forEach(function (t) {
        box2.appendChild(edItemRow(t,
          t.labels.length + ' ' + pluralRu(t.labels.length, ['деталь', 'детали', 'деталей']),
          !!t._buildin,
          function () { openExamEdit(t); },
          function () { deleteExam(t); }));
      });
    }
  }

  function deleteTest(t) {
    if (!window.confirm('Удалить тест «' + t.name + '»?')) return;
    var keep = [];
    for (var i = 0; i < store.tests.length; i++) if (store.tests[i].id !== t.id) keep.push(store.tests[i]);
    store.tests = keep;
    var isBuiltin = false;
    builtinTests().forEach(function (b) { if (b.id === t.id) isBuiltin = true; });
    if (isBuiltin && store.deleted.indexOf(t.id) < 0) store.deleted.push(t.id);
    saveStore();
    if (activeIds.tests === t.id) setActive('tests', null);
    renderAll(); renderEdList();
  }
  function deleteExam(t) {
    if (!window.confirm('Удалить экзамен «' + t.name + '»?')) return;
    var keep = [];
    for (var i = 0; i < store.exams.length; i++) if (store.exams[i].id !== t.id) keep.push(store.exams[i]);
    store.exams = keep;
    var isBuiltin = false;
    builtinExams().forEach(function (b) { if (b.id === t.id) isBuiltin = true; });
    if (isBuiltin && store.deletedExams.indexOf(t.id) < 0) store.deletedExams.push(t.id);
    saveStore();
    if (activeIds.exams === t.id) setActive('exams', null);
    renderAll(); renderEdList();
  }

  /* --- правка ТЕСТА --- */
  function openEdit(t) {
    ed.test = {
      id: t.id,
      name: String(t.name || ''),
      buildin: !!t._buildin,
      pairs: (t.pairs || []).map(function (p) { return { img: p.img, text: p.text }; })
    };
    if (!ed.test.pairs.length) {
      ed.test.pairs = [];
      for (var i = 0; i < 6; i++) ed.test.pairs.push({ img: '', text: '' });
    }
    byId('edEditTitle').textContent = ed.test.name || 'Новый тест';
    byId('edName').value = ed.test.name;
    byId('edCount').value = String(ed.test.pairs.length);
    renderEdPairs();
    showEdView('edit');
  }

  function renderEdPairs() {
    var box = byId('edPairs');
    box.innerHTML = '';
    ed.test.pairs.forEach(function (p, i) {
      box.appendChild(buildPairRow(p, i));
    });
  }
  function buildPairRow(p, i) {
    var wrap = el('div', 'ed-pair');
    wrap.dataset.i = String(i);

    var imgBox = el('div', 'ed-pair-img');
    imgBox.dataset.i = String(i);
    imgBox.title = 'Нажмите, чтобы выбрать картинку';
    fillImgBox(imgBox, p);

    var fields = el('div', 'ed-pair-fields');
    var num = el('div', 'ed-pair-num'); num.textContent = 'Плитка ' + (i + 1);
    var tIn = document.createElement('input');
    tIn.className = 'ed-input'; tIn.type = 'text'; tIn.maxLength = 200;
    tIn.placeholder = 'Описание: что на картинке?';
    tIn.value = p.text; tIn.dataset.f = 'text'; tIn.dataset.i = String(i);
    var pIn = document.createElement('input');
    pIn.className = 'ed-input ed-path'; pIn.type = 'text'; pIn.maxLength = 300;
    pIn.placeholder = (p.img && isDataUrl(p.img)) ? 'файл уже загружен' : 'или путь к файлу: images/kartinka.png';
    pIn.value = (p.img && !isDataUrl(p.img)) ? p.img : '';
    pIn.dataset.f = 'path'; pIn.dataset.i = String(i);
    fields.appendChild(num); fields.appendChild(tIn); fields.appendChild(pIn);

    var del = el('button', 'ed-pair-del');
    del.type = 'button'; del.textContent = '🗑'; del.title = 'Удалить пару';
    del.dataset.i = String(i);

    wrap.appendChild(imgBox); wrap.appendChild(fields); wrap.appendChild(del);
    return wrap;
  }
  function fillImgBox(imgBox, p) {
    imgBox.innerHTML = '';
    if (p.img) {
      var im = document.createElement('img'); im.src = p.img; im.alt = '';
      imgBox.appendChild(im);
      var x = el('button', 'ph-x');
      x.type = 'button'; x.textContent = '✕'; x.title = 'Убрать картинку';
      imgBox.appendChild(x);
    } else {
      var ph = el('div', 'ph');
      ph.innerHTML = 'Нажмите,<br>чтобы выбрать<br>картинку';
      imgBox.appendChild(ph);
    }
  }

  function setPairCount(n) {
    n = clamp(n, 1, MAX_PAIRS);
    var pairs = ed.test.pairs;
    while (pairs.length < n) pairs.push({ img: '', text: '' });
    if (pairs.length > n) pairs.length = n;
    byId('edCount').value = String(n);
    renderEdPairs();
  }

  function updatePreview(i) {
    var wrap = byId('edPairs').querySelector('.ed-pair[data-i="' + i + '"]');
    if (!wrap) return;
    fillImgBox(wrap.querySelector('.ed-pair-img'), ed.test.pairs[i]);
  }

  function saveEd() {
    var msg = byId('edMsg');
    msg.textContent = '';
    var name = byId('edName').value.trim();

    var rows = byId('edPairs').children;
    var err = '';
    for (var i = 0; i < ed.test.pairs.length; i++) {
      var p = ed.test.pairs[i];
      var bad = !p.img || !String(p.text).trim();
      if (rows[i]) rows[i].classList.toggle('err', bad);
      if (bad && !err) err = 'Плитка ' + (i + 1) + ': ' + (!p.img ? 'выберите картинку' : 'введите описание') + '.';
      if (!bad) p.text = String(p.text).trim();
    }
    if (!name) { msg.textContent = 'Введите название теста.'; return; }
    if (err) { msg.textContent = err; return; }

    ed.test.name = name;
    upsertLocal(ed.test);
    setActive('tests', ed.test.id); /* свежесохранённый тест сразу показываем на странице */
    if (mode !== 'tests') setMode('tests');
    else renderAll();
    renderEdList();
    msg.textContent = 'Сохранено ✓';
    var savedId = ed.test.id;
    setTimeout(function () {
      if (ed.test && ed.test.id === savedId) showEdView('list');
    }, 700);
  }

  /* --- правка ЭКЗАМЕНА --- */
  function openExamEdit(t) {
    ed.exam = {
      id: t.id,
      name: String(t.name || ''),
      buildin: !!t._buildin,
      image: String(t.image || ''),
      labels: (t.labels || []).map(function (l) { return { text: l.text, x: l.x, y: l.y }; })
    };
    if (!ed.exam.labels.length) {
      for (var i = 0; i < 3; i++) ed.exam.labels.push({ text: '', x: null, y: null });
    }
    byId('edExamTitle').textContent = ed.exam.name || 'Новый экзамен';
    byId('edExamName').value = ed.exam.name;
    renderExamRows();
    buildEditorStage();
    showEdView('exam');
  }

  function renderExamRows() {
    var box = byId('edExamLabels');
    box.innerHTML = '';
    ed.exam.labels.forEach(function (l, i) {
      var wrap = el('div', 'ed-xrow');
      wrap.dataset.i = String(i);
      var num = el('div', 'ed-pair-num'); num.textContent = 'Деталь ' + (i + 1);
      var tIn = document.createElement('input');
      tIn.className = 'ed-input'; tIn.type = 'text'; tIn.maxLength = 80;
      tIn.placeholder = 'Название детали: например, мотор';
      tIn.value = l.text; tIn.dataset.f = 'xtext'; tIn.dataset.i = String(i);
      var del = el('button', 'ed-pair-del');
      del.type = 'button'; del.textContent = '🗑'; del.title = 'Удалить деталь';
      del.dataset.i = String(i);
      wrap.appendChild(num); wrap.appendChild(tIn); wrap.appendChild(del);
      box.appendChild(wrap);
    });
  }

  function buildEditorStage() {
    var host = byId('edExamStage');
    host.innerHTML = '';
    ed.stageApi = createStage(host, { image: ed.exam.image, labels: ed.exam.labels }, {
      edit: true,
      onImageClick: function () { byId('edExamFile').click(); },
      onPlace: function (i, x, y) {
        /* позицию уже записал createStage в labels[i] — просто перерисуем список */
        renderExamRowState(i);
      }
    });
  }
  function renderExamRowState(i) {
    var row = byId('edExamLabels').children[i];
    if (row) row.classList.toggle('noplace', ed.exam.labels[i].x == null);
  }

  function saveExamEd() {
    var msg = byId('edExamMsg');
    msg.textContent = '';
    var name = byId('edExamName').value.trim();
    if (!name) { msg.textContent = 'Введите название экзамена.'; return; }
    if (!ed.exam.image) { msg.textContent = 'Загрузите картинку робота.'; return; }
    var err = '';
    for (var i = 0; i < ed.exam.labels.length; i++) {
      var l = ed.exam.labels[i];
      var bad = !String(l.text).trim() || l.x == null;
      renderExamRowState(i);
      if (bad && !err) {
        err = 'Деталь ' + (i + 1) + ': ' + (!String(l.text).trim() ? 'введите название' : 'перетащите кружок блока на картинку');
      }
      if (!bad) l.text = String(l.text).trim();
    }
    if (err) { msg.textContent = err; return; }

    ed.exam.name = name;
    upsertExamLocal(ed.exam);
    setActive('exams', ed.exam.id);
    if (mode !== 'exams') setMode('exams');
    else renderAll();
    renderEdList();
    msg.textContent = 'Сохранено ✓';
    var savedId = ed.exam.id;
    setTimeout(function () {
      if (ed.exam && ed.exam.id === savedId) showEdView('list');
    }, 700);
  }

  /* --- сжатие картинки в dataURL --- */
  function compressImage(file, cb, big) {
    var rd = new FileReader();
    rd.onerror = function () { cb(null); };
    rd.onload = function () {
      var im = new Image();
      im.onerror = function () { cb(null); };
      im.onload = function () {
        var MAXD = big ? 1100 : 640;
        var k = Math.min(1, MAXD / Math.max(im.naturalWidth, im.naturalHeight));
        var w = Math.max(1, Math.round(im.naturalWidth * k));
        var h = Math.max(1, Math.round(im.naturalHeight * k));
        var c = document.createElement('canvas');
        c.width = w; c.height = h;
        c.getContext('2d').drawImage(im, 0, 0, w, h);
        var out;
        if (file.type === 'image/png' || file.type === 'image/gif' ||
            file.type === 'image/webp' || file.type === 'image/svg+xml') {
          out = c.toDataURL('image/png');
          if (out.length > (big ? 700 : 400) * 1024) out = c.toDataURL('image/jpeg', 0.86);
        } else {
          out = c.toDataURL('image/jpeg', 0.86);
        }
        cb(out);
      };
      im.src = rd.result;
    };
    rd.readAsDataURL(file);
  }

  /* --- импорт / экспорт / встраивание --- */
  function exportJson() {
    if (!store.tests.length && !store.exams.length) {
      window.alert('В памяти браузера нет своих тестов и экзаменов — экспортировать нечего.');
      return;
    }
    var data = { app: 'wedo-tests', version: 2, tests: store.tests, exams: store.exams };
    download('wedo-tests.json', JSON.stringify(data, null, 2), 'application/json');
  }
  function importJson(file) {
    var rd = new FileReader();
    rd.onerror = function () { window.alert('Не удалось прочитать файл.'); };
    rd.onload = function () {
      var parsed;
      try { parsed = JSON.parse(rd.result); }
      catch (e) { window.alert('Это не файл JSON.'); return; }
      var arrT = Array.isArray(parsed) ? parsed : (parsed && Array.isArray(parsed.tests) ? parsed.tests : null);
      var arrE = (parsed && !Array.isArray(parsed) && Array.isArray(parsed.exams)) ? parsed.exams : null;
      if (!arrT && !arrE) { window.alert('В файле нет списка тестов.'); return; }
      var nT = 0, nE = 0;
      if (arrT) arrT.forEach(function (t) {
        var s = sanitizeTest(t);
        if (s) { upsertLocal(s); nT++; }
      });
      if (arrE) arrE.forEach(function (t) {
        var s = sanitizeExam(t);
        if (s) { upsertExamLocal(s); nE++; }
      });
      if (!nT && !nE) { window.alert('Не нашли ни одного целого теста или экзамена.'); return; }
      renderAll(); renderEdList();
      window.alert('Импортировано: тестов — ' + nT + ', экзаменов — ' + nE + '.');
    };
    rd.readAsText(file);
  }
  function embedJs() {
    var tests = allTests().map(function (t) {
      return {
        id: t.id, name: t.name,
        pairs: t.pairs.map(function (p) { return { img: p.img, text: p.text }; })
      };
    });
    var exams = allExams().map(function (t) {
      return {
        id: t.id, name: t.name, image: t.image,
        labels: t.labels.map(function (l) { return { text: l.text, x: l.x, y: l.y }; })
      };
    });
    if (!tests.length && !exams.length) {
      window.alert('Сначала создайте хотя бы один тест или экзамен.');
      return;
    }
    var src = '/* Тесты и экзамены для страницы tests.htm — файл сгенерирован редактором.\n' +
      '   Положите этот файл в папку js сайта с заменой старого tests-data.js,\n' +
      '   и они появятся у всех, кто открывает этот сайт. */\n' +
      'window.WEDO_TESTS = ' + JSON.stringify(tests, null, 2) + ';\n' +
      'window.WEDO_EXAMS = ' + JSON.stringify(exams, null, 2) + ';\n';
    download('tests-data.js', src, 'text/javascript');
  }

  /* ================= инициализация ================= */
  function init() {
    /* вкладки Тесты / Экзамены (применяем сохранённую вкладку) */
    byId('tabTests').addEventListener('click', function () { if (mode !== 'tests') setMode('tests'); });
    byId('tabExams').addEventListener('click', function () { if (mode !== 'exams') setMode('exams'); });

    setMode(mode, true);

    /* тап-режим теста: клик по строке/пулу ставит выбранную плитку */
    byId('testsList').addEventListener('click', onListClick);

    /* масштаб карточки подгоняется при изменении размеров окна */
    window.addEventListener('resize', applyZoom);

    /* --- редактор: открытие --- */
    var brand = byId('brandSecret');
    var brandClicks = 0, brandTimer = 0;
    brand.addEventListener('click', function (e) {
      e.preventDefault();
      brandClicks++;
      clearTimeout(brandTimer);
      if (brandClicks >= 3) { brandClicks = 0; openEditor(); return; }
      brandTimer = setTimeout(function () { brandClicks = 0; }, 900);
    });
    document.addEventListener('keydown', function (e) {
      if (e.ctrlKey && e.altKey && e.code === 'KeyE') {
        e.preventDefault();
        openEditor();
        return;
      }
      if (e.key === 'Escape') {
        if (!byId('edOverlay').hidden) closeEditor();
        else clearSel();
      }
    });

    /* --- редактор: список --- */
    byId('edClose').addEventListener('click', closeEditor);
    byId('edOverlay').addEventListener('click', function (e) {
      if (e.target === byId('edOverlay')) closeEditor();
    });
    byId('edNew').addEventListener('click', function () {
      openEdit({ id: uid(), name: '', pairs: [] });
    });
    byId('edNewExam').addEventListener('click', function () {
      openExamEdit({ id: uid(), name: '', labels: [] });
    });
    byId('edExport').addEventListener('click', exportJson);
    byId('edImport').addEventListener('click', function () { byId('edJson').click(); });
    byId('edEmbed').addEventListener('click', embedJs);

    /* --- редактор: правка теста --- */
    byId('edBack').addEventListener('click', function () { showEdView('list'); renderEdList(); });
    byId('edSave').addEventListener('click', saveEd);
    byId('edMinus').addEventListener('click', function () {
      if (ed.test) setPairCount(ed.test.pairs.length - 1);
    });
    byId('edPlus').addEventListener('click', function () {
      if (ed.test) setPairCount(ed.test.pairs.length + 1);
    });
    byId('edCount').addEventListener('change', function () {
      if (ed.test) setPairCount(this.value);
    });
    byId('edName').addEventListener('input', function () {
      if (ed.test) ed.test.name = this.value;
    });

    /* пары теста: делегированные события */
    byId('edPairs').addEventListener('click', function (e) {
      if (!ed.test) return;
      var x = e.target.closest('.ph-x');
      if (x) {
        var wx = x.closest('.ed-pair');
        ed.test.pairs[parseInt(wx.dataset.i, 10)].img = '';
        renderEdPairs();
        return;
      }
      var del = e.target.closest('.ed-pair-del');
      if (del) {
        var i = parseInt(del.dataset.i, 10);
        ed.test.pairs.splice(i, 1);
        byId('edCount').value = String(ed.test.pairs.length);
        renderEdPairs();
        return;
      }
      var imgBox = e.target.closest('.ed-pair-img');
      if (imgBox) {
        ed.imgIdx = parseInt(imgBox.dataset.i, 10);
        byId('edFile').click();
      }
    });
    byId('edPairs').addEventListener('input', function (e) {
      if (!ed.test) return;
      var f = e.target.dataset.f;
      var i = parseInt(e.target.dataset.i, 10);
      if (f === 'text') ed.test.pairs[i].text = e.target.value;
      else if (f === 'path') {
        ed.test.pairs[i].img = e.target.value.trim();
        updatePreview(i);
      }
    });
    byId('edAddPair').addEventListener('click', function () {
      if (!ed.test) return;
      if (ed.test.pairs.length >= MAX_PAIRS) return;
      ed.test.pairs.push({ img: '', text: '' });
      byId('edCount').value = String(ed.test.pairs.length);
      renderEdPairs();
      var rows = byId('edPairs').querySelectorAll('.ed-pair');
      if (rows.length) rows[rows.length - 1].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });

    /* --- редактор: правка экзамена --- */
    byId('edExamBack').addEventListener('click', function () { showEdView('list'); renderEdList(); });
    byId('edExamSave').addEventListener('click', saveExamEd);
    byId('edExamName').addEventListener('input', function () {
      if (ed.exam) ed.exam.name = this.value;
    });
    byId('edExamAdd').addEventListener('click', function () {
      if (!ed.exam) return;
      if (ed.exam.labels.length >= EXAM_MAX) return;
      ed.exam.labels.push({ text: '', x: null, y: null });
      renderExamRows();
      buildEditorStage();
      var rows = byId('edExamLabels').querySelectorAll('.ed-xrow');
      if (rows.length) rows[rows.length - 1].scrollIntoView({ block: 'nearest', behavior: 'smooth' });
    });
    byId('edExamLabels').addEventListener('input', function (e) {
      if (!ed.exam) return;
      var f = e.target.dataset.f;
      if (f !== 'xtext') return;
      var i = parseInt(e.target.dataset.i, 10);
      ed.exam.labels[i].text = e.target.value;
      if (ed.stageApi) ed.stageApi.setLabelText(i, e.target.value);
    });
    byId('edExamLabels').addEventListener('click', function (e) {
      if (!ed.exam) return;
      var del = e.target.closest('.ed-pair-del');
      if (!del) return;
      var i = parseInt(del.dataset.i, 10);
      ed.exam.labels.splice(i, 1);
      renderExamRows();
      buildEditorStage();
    });
    byId('edExamFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f || !ed.exam) return;
      compressImage(f, function (dataUrl) {
        if (!dataUrl || !ed.exam) return;
        ed.exam.image = dataUrl;
        buildEditorStage();
      }, true);
    });

    /* файлы теста */
    byId('edFile').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (!f || ed.imgIdx < 0 || !ed.test) return;
      if (ed.imgIdx >= ed.test.pairs.length) ed.imgIdx = ed.test.pairs.length - 1;
      var idx = ed.imgIdx;
      compressImage(f, function (dataUrl) {
        if (!dataUrl || !ed.test) return;
        if (idx < ed.test.pairs.length) ed.test.pairs[idx].img = dataUrl;
        ed.imgIdx = -1;
        renderEdPairs();
      });
    });
    byId('edJson').addEventListener('change', function () {
      var f = this.files && this.files[0];
      this.value = '';
      if (f) importJson(f);
    });
  }

  init();
})();
