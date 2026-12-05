/*!
 * ============================================================
 *  GEO-БЛОКИРОВКА + ДОСТУП ПО ПАРОЛЮ  ·  универсальный виджет
 *  Версия 1.5 · работает на любом сайте (HTML, WordPress,
 *  Tilda, конструкторы) — подключается одной строкой.
 * ------------------------------------------------------------
 *  ПОДКЛЮЧЕНИЕ:   <script src="geo-block.js"></script>  перед </body>
 *
 *  НАСТРОЙКИ:     объект CONFIG ниже (пароль, регионы, тексты,
 *                 списки BLOCK_ON / BLOCK_URL).
 *
 *  С ВЕРСИИ 1.5: после верного пароля виджет молча сообщает его
 *  серверу (POST /geo-block.php?gblk_unlock=1) — сервер выдаёт
 *  cookie доступа на 30 дней, и из заблокированного региона
 *  работают api.php и админ-действия. Если серверного файла нет
 *  (чисто HTML-сайт), вызов просто игнорируется.
 *
 *  С ВЕРСИИ 1.4: пароль хранится в файле НЕ в открытом виде, а как
 *  SHA-256-хэш (соль + 1000 итераций) — в исходном коде страницы
 *  самого пароля нет, восстановить его из хэша нельзя. Смена пароля:
 *  require('geo-block.js').passwordHash('новый') и вписать результат
 *  в PASSWORD_HASH.
 *
 *  С ВЕРСИИ 1.3: ввод пароля на плашке восстанавливает доступ
 *  СРАЗУ на текущей странице: блокировка снимается, следующий
 *  клик по «Инструкция» проходит без плашки, а отложенный клик
 *  по кнопке выполняется сам. Пароль запоминается на 30 дней
 *  (как серверная кука в geo-block.php).
 *
 *  КАК ЭТО РАБОТАЕТ (с версии 1.2):
 *  · каталог, главная и все ссылки/тематики сайта работают
 *    как обычно — никакого автоматического показа плашки нет;
 *  · блокировка включается ВСЕГДА И СРАЗУ при нажатии на кнопку
 *    «Инструкция» / «Открыть инструкцию» под любой карточкой.
 *    Какие клики считать кнопкой инструкции — списки BLOCK_ON
 *    в CONFIG (селекторы классов + поиск по тексту кнопки);
 *  · на самих страницах инструкций (список BLOCK_URL) плашка
 *    показывается сразу после определения региона: прямой заход
 *    из закладки или поисковика тоже закрыт;
 *  · поля пароля в плашке НЕТ. Оно открывается скрыто: пять кликов
 *    подряд мышкой по слову «неудобства» в тексте плашки.
 *
 *  ПРОВЕРКА:      добавьте к адресу страницы:
 *                 ?gblk_test=block             — как вживую: каталог открыт,
 *                                                плашка по кнопке «Инструкция»
 *                 ?gblk_test=block&gblk_fast=1 — плашка сразу, для осмотра вида
 *                 ?gblk_test=reset             — сбросить запомненный пароль
 * ------------------------------------------------------------
 *  ВАЖНО: пароль хранится в этом файле, то есть виден в исходном
 *  коде страницы (Ctrl+U). Для скрытной защиты используйте
 *  серверный вариант geo-block.php — там пароль хранится на
 *  сервере и наружу не передаётся.
 * ============================================================ */
(function () {
  'use strict';

  /* ==================== НАСТРОЙКИ ==================== */

  // компактный SHA-256 (hex). Нужен, чтобы хранить пароль в виде хэша:
  // в исходном коде страницы сам пароль не хранится. Работает на http
  // и https (не требует crypto.subtle).
  function gblkSha256Hex(str) {
    function rr(n, s) { return (n >>> s) | (n << (32 - s)); }
    var K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    var H = [0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19];
    var bytes = unescape(encodeURIComponent(String(str))); // utf-8 → бинарная строка
    var bitLen = bytes.length * 8;
    bytes += String.fromCharCode(0x80);
    while (bytes.length % 64 !== 56) bytes += String.fromCharCode(0);
    var hi = Math.floor(bitLen / 4294967296);
    var lo = bitLen >>> 0;
    bytes += String.fromCharCode((hi >>> 24) & 255, (hi >>> 16) & 255, (hi >>> 8) & 255, hi & 255);
    bytes += String.fromCharCode((lo >>> 24) & 255, (lo >>> 16) & 255, (lo >>> 8) & 255, lo & 255);
    for (var off = 0; off < bytes.length; off += 64) {
      var w = new Array(64), t;
      for (t = 0; t < 16; t++) {
        w[t] = (bytes.charCodeAt(off + 4 * t) << 24) | (bytes.charCodeAt(off + 4 * t + 1) << 16) |
               (bytes.charCodeAt(off + 4 * t + 2) << 8) | bytes.charCodeAt(off + 4 * t + 3);
      }
      for (t = 16; t < 64; t++) {
        var s0 = rr(w[t - 15], 7) ^ rr(w[t - 15], 18) ^ (w[t - 15] >>> 3);
        var s1 = rr(w[t - 2], 17) ^ rr(w[t - 2], 19) ^ (w[t - 2] >>> 10);
        w[t] = (w[t - 16] + s0 + w[t - 7] + s1) | 0;
      }
      var a = H[0], b = H[1], c = H[2], d = H[3], e = H[4], f = H[5], g = H[6], h = H[7];
      for (t = 0; t < 64; t++) {
        var S1 = rr(e, 6) ^ rr(e, 11) ^ rr(e, 25);
        var ch = (e & f) ^ (~e & g);
        var t1 = (h + S1 + ch + K[t] + w[t]) | 0;
        var S0 = rr(a, 2) ^ rr(a, 13) ^ rr(a, 22);
        var maj = (a & b) ^ (a & c) ^ (b & c);
        var t2 = (S0 + maj) | 0;
        h = g; g = f; f = e; e = (d + t1) | 0; d = c; c = b; b = a; a = (t1 + t2) | 0;
      }
      H = [(H[0] + a) | 0, (H[1] + b) | 0, (H[2] + c) | 0, (H[3] + d) | 0,
           (H[4] + e) | 0, (H[5] + f) | 0, (H[6] + g) | 0, (H[7] + h) | 0];
    }
    var out = '';
    for (var i = 0; i < 8; i++) out += ('00000000' + ((H[i] >>> 0).toString(16))).slice(-8);
    return out;
  }

  // пароль → хэш для сравнения с CONFIG.PASSWORD_HASH
  function gblkPasswordHash(pw) {
    var h = gblkSha256Hex(CONFIG.PASSWORD_SALT + String(pw));
    for (var i = 0; i < CONFIG.PASSWORD_ROUNDS; i++) h = gblkSha256Hex(h + CONFIG.PASSWORD_SALT);
    return h;
  }

  var CONFIG = {

    // Пароль доступа хранится НЕ в открытом виде, а как SHA-256-хэш
    // (необратимая строка): восстановить пароль из этого значения
    // нельзя. Чтобы сменить пароль — пересчитайте хэш и впишите сюда
    // (в Node: require('geo-block.js').passwordHash('новыйПароль')).
    // '' — окно пароля скрыто (жёсткая блокировка без возможности обхода).
    PASSWORD_HASH: '4962f3fc6ac527861e6f2e628719df3e93b8a8bd57707e63f184b91531aec5f9',

    // Соль и число итераций хэширования: замедляют подбор пароля
    // перебором по хэшу из этого файла.
    PASSWORD_SALT: 'wedo-gblk-2026-4e8f2c',
    PASSWORD_ROUNDS: 1000,

    // Почта администратора — показывается в плашке блокировки,
    // чтобы посетитель мог запросить пароль доступа.
    CONTACT: 'admwedo@mail.ru',

    // На сколько дней запоминать введённый пароль (в этом браузере).
    // 30 — как у серверной куки доступа в geo-block.php
    REMEMBER_DAYS: 30,

    // КАКИЕ КЛИКИ ВКЛЮЧАЮТ БЛОКИРОВКУ (кнопка «Инструкция»).
    // Клик проверяется по двум признакам — достаточно любого:
    //  1) selectors — CSS-селекторы кнопок/ссылок открытия инструкции
    //     (основной способ: у кнопок карточек конкретные классы);
    //  2) words — запасной способ по тексту кнопки: блокировку включает
    //     кнопка, в тексте которой есть слово «инструкцию» или
    //     «инструкция» целиком. Слова вида «инструкции» (меню,
    //     тематика «Официальные инструкции LEGO») НЕ включают.
    BLOCK_ON: {
      selectors: ['.btn-pdf', '.instruction-btn', '.modal-btn-pdf', '[data-pdf-link]'],
      words: ['инструкцию', 'инструкция']
    },

    // Страницы, которые сами являются инструкцией: на них плашка
    // показывается сразу после определения региона (прямой заход
    // из закладки или поисковой выдачи). Проверяется по адресу
    // страницы (подстрока).
    BLOCK_URL: ['/instructions/'],

    // На сколько часов кэшировать результат «регион разрешён»,
    // чтобы не ходить в geo-сервис на каждой странице
    CACHE_HOURS: 1,

    // Пути, где проверка не выполняется (админка, логин и т.п.)
    SKIP_ON: ['/wp-admin/', '/wp-login.php', '/admin/'],

    // Заблокированные города и области. Правило срабатывает, если:
    //  1) город посетителя совпал с одним из cityNames, или
    //  2) область посетителя совпала с одним из regionNames, или
    //  3) он находится ближе radiusKm километров от точки lat/lon.
    // Названия пишите в разных вариантах (рус/англ) — разные
    // geo-сервисы возвращают их по-разному.
    BLOCKED: [
      {
        title: 'Нижнего Новгорода',   // подставится в текст плашки
        cityNames: ['нижний новгород', 'nizhny novgorod', 'nizhniy novgorod',
                    'nizhnij novgorod', 'gorky', 'gorkiy'],
        regionNames: [],
        lat: 56.3269, lon: 44.0059, radiusKm: 30
      },
      // Чтобы заблокировать ВСЮ Нижегородскую область — раскомментируйте.
      // Область реально ловится по названию (regionNames): его отдают
      // geo-сервисы почти всем посетителям области. Радиус 90 км — только
      // запасной вариант на случай, если сервис не вернул название.
      // Больше 90 км ставить НЕ стоит: на 110–150 км уже начинаются
      // соседние регионы (Йошкар-Ола, Иваново, Чебоксары). Ближний север
      // области (Семёнов, Шахунья и др.) при желании добавьте в cityNames.
      // {
      //   title: 'Нижегородской области',
      //   cityNames: ['семенов', 'shakhunya', 'шахунья', 'урен', 'uren'],
      //   regionNames: ['нижегородская', 'nizhny novgorod oblast',
      //                 'nizhniy novgorod oblast', 'nizhnij novgorod oblast'],
      //   lat: 56.3269, lon: 44.0059, radiusKm: 90
      // }
    ],

    // Запасной способ, если geo-сервисы недоступны: сравнение часового
    // пояса устройства. 'Europe/Nizhny_Novgorod' — вся Нижегородская
    // область. Поставьте tz: '', чтобы отключить запасную проверку.
    TIMEZONE_FALLBACK: { tz: 'Europe/Nizhny_Novgorod', title: 'Нижегородской области' },

    // Тексты плашки. Поле пароля скрыто: его открывают пять кликов
    // подряд по слову «неудобства» в тексте уведомления.
    TEXTS: {
      title: 'Инструкция недоступна',
      notice: 'К сожалению, в настоящее время открыть инструкцию на Вашем устройстве невозможно. Приносим извинения за доставленные неудобства.',
      contact: 'По вопросам доступа:',
      passLabel: 'Пароль доступа',
      passPlaceholder: 'Введите пароль',
      button: 'Открыть сайт',
      wrongPass: 'Неверный пароль. Попробуйте ещё раз.'
    }
  };

  /* ==================== ЯДРО (далее менять не нужно) ==================== */
  var core = {
    sha256: gblkSha256Hex,        // для тестов и пересчёта хэша пароля
    passwordHash: gblkPasswordHash,

    // нормализация строки: нижний регистр, ё→е, без дефисов и знаков
    norm: function (s) {
      return String(s || '')
        .toLowerCase()
        .replace(/ё/g, 'е')
        .replace(/[\s\-–—_.,()]+/g, ' ')
        .replace(/[^0-9a-zа-я ]/gi, '')
        .trim();
    },

    // расстояние между точками по координатам, км
    dist: function (lat1, lon1, lat2, lon2) {
      function rad(d) { return d * Math.PI / 180; }
      var R = 6371, dLat = rad(lat2 - lat1), dLon = rad(lon2 - lon1);
      var a = Math.sin(dLat / 2) * Math.sin(dLat / 2) +
              Math.cos(rad(lat1)) * Math.cos(rad(lat2)) * Math.sin(dLon / 2) * Math.sin(dLon / 2);
      return 2 * R * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    },

    // подходит ли город/область/координаты под правило блокировки
    match: function (entry, city, region, lat, lon) {
      var c = core.norm(city), r = core.norm(region), i, n;
      if (c) {
        var cn = entry.cityNames || [];
        for (i = 0; i < cn.length; i++) {
          n = core.norm(cn[i]);
          if (n && (c === n || c.indexOf(n) !== -1)) return true;
        }
      }
      if (r) {
        var rn = entry.regionNames || [];
        for (i = 0; i < rn.length; i++) {
          n = core.norm(rn[i]);
          if (n && (r === n || r.indexOf(n) !== -1)) return true;
        }
      }
      if (entry.lat != null && entry.lon != null && lat != null && lon != null && entry.radiusKm) {
        return core.dist(lat, lon, entry.lat, entry.lon) <= entry.radiusKm;
      }
      return false;
    }
  };

  function browserInit() {

    var LS_OK = 'gblk_ok_ts', LS_GEO = 'gblk_geo';

    function lsGet(k) { try { return window.localStorage.getItem(k); } catch (e) { return null; } }
    function lsSet(k, v) { try { window.localStorage.setItem(k, v); } catch (e) {} }
    function lsDel(k) { try { window.localStorage.removeItem(k); } catch (e) {} }

    function rememberedOk() {
      var t = Number(lsGet(LS_OK) || 0);
      return t > 0 && (Date.now() - t) < CONFIG.REMEMBER_DAYS * 864e5;
    }
    function cacheFresh() {
      var o = null;
      try { o = JSON.parse(lsGet(LS_GEO) || 'null'); } catch (e) {}
      return !!(o && o.t && (Date.now() - o.t) < CONFIG.CACHE_HOURS * 36e5);
    }
    function cacheAllow() { lsSet(LS_GEO, String(Date.now())); }

    function testParam(name) {
      try {
        var m = String(window.location.search).match(new RegExp('[?&]' + name + '=([a-z0-9]+)'));
        return m ? m[1] : '';
      } catch (e) { return ''; }
    }

    function skipPath() {
      var path = String(window.location.pathname || '').toLowerCase();
      for (var k = 0; k < CONFIG.SKIP_ON.length; k++) {
        var p = String(CONFIG.SKIP_ON[k] || '').toLowerCase();
        if (p && path.indexOf(p) !== -1) return true;
      }
      return false;
    }

    function hasServerCookie() {
      // cookie gblk_ok ставит серверный geo-block.php после ввода пароля;
      // если он есть — доступ уже подтверждён на сервере, плашка не нужна
      try { return String(document.cookie || '').indexOf('gblk_ok=') !== -1; }
      catch (e) { return false; }
    }

    /* ---------- получение географии по IP ---------- */

    function num(x) { var v = parseFloat(x); return isNaN(v) ? null : v; }

    function fetchJSON(url, cb) {
      var finished = false;
      var timer = setTimeout(function () { if (!finished) { finished = true; cb(null); } }, 4500);
      try {
        fetch(url, { cache: 'no-store' })
          .then(function (r) { return r.ok ? r.json() : null; })
          .then(function (j) { if (!finished) { finished = true; clearTimeout(timer); cb(j); } })
          .catch(function () { if (!finished) { finished = true; clearTimeout(timer); cb(null); } });
      } catch (e) { if (!finished) { finished = true; clearTimeout(timer); cb(null); } }
    }

    function pickIpwho(j) {
      if (!j || j.success === false) return null;
      return { city: j.city || '', region: j.region || '', lat: num(j.latitude), lon: num(j.longitude) };
    }
    function pickGeojs(j) {
      if (!j) return null;
      return { city: j.city || '', region: j.region || '', lat: num(j.latitude), lon: num(j.longitude) };
    }
    function pickIpapi(j) {
      if (!j || j.error) return null;
      return { city: j.city || '', region: j.region || '', lat: num(j.latitude), lon: num(j.longitude) };
    }

    var SOURCES = [
      { url: 'https://ipwho.is/', pick: pickIpwho },
      { url: 'https://get.geojs.io/v1/ip/geo.json', pick: pickGeojs },
      { url: 'https://ipapi.co/json/', pick: pickIpapi }
    ];

    function detect() {
      var i = 0;
      (function next() {
        if (i >= SOURCES.length) { tzFallback(); return; }
        var s = SOURCES[i++];
        fetchJSON(s.url, function (j) {
          var g = j ? s.pick(j) : null;
          if (g && (g.city || g.region)) evaluate(g.city, g.region, g.lat, g.lon, false);
          else next();
        });
      })();
    }

    function evaluate(city, region, lat, lon, viaTz) {
      for (var k = 0; k < CONFIG.BLOCKED.length; k++) {
        if (core.match(CONFIG.BLOCKED[k], city, region, lat, lon)) {
          decide(CONFIG.BLOCKED[k].title);
          return;
        }
      }
      allowNow(viaTz); // регион разрешён — кэшируем, чтобы не спрашивать сервисы заново
    }

    function tzFallback() {
      var f = CONFIG.TIMEZONE_FALLBACK;
      try {
        var tz = Intl.DateTimeFormat().resolvedOptions().timeZone;
        if (f && f.tz && tz === f.tz) { decide(f.title); return; }
      } catch (e) {}
      allowNow(true); // сервисы недоступны, пояс не совпал — не мешаем сайту
    }

    /* ---------- перехват кнопок «Инструкция» ---------- */

    // trig.decided — ответ geo-сервиса получен
    // trig.region  — заголовок региона, если регион заблокирован, иначе null
    // trig.pending — клик по кнопке инструкции, отложенный до ответа geo
    var trig = { decided: false, region: null, pending: null, docFn: null };

    // эта страница сама является инструкцией? (прямой заход из закладки/поиска)
    function isInstrPage() {
      var path = String(window.location.pathname || '').toLowerCase();
      for (var k = 0; k < CONFIG.BLOCK_URL.length; k++) {
        var p = String(CONFIG.BLOCK_URL[k] || '').toLowerCase();
        if (p && path.indexOf(p) !== -1) return true;
      }
      return false;
    }

    // запасной способ: в тексте кнопки есть слово «инструкцию» или
    // «инструкция» целиком (нормализованные); «инструкции» не считают
    function isInstrText(el) {
      var list = CONFIG.BLOCK_ON.words || [];
      if (!list.length) return false;
      var words = core.norm(el.textContent || '').split(' ');
      for (var i = 0; i < words.length; i++) {
        for (var k = 0; k < list.length; k++) {
          if (words[i] && words[i] === core.norm(list[k])) return true;
        }
      }
      return false;
    }

    // кнопка инструкции под кликом? сначала селекторы классов,
    // затем запасной поиск по тексту интерактивного элемента
    function instrTarget(t) {
      if (!t || !t.closest) return null;
      var sels = CONFIG.BLOCK_ON.selectors || [];
      for (var i = 0; i < sels.length; i++) {
        var el = null;
        try { el = t.closest(sels[i]); } catch (e) {}
        if (el) return el;
      }
      var act = t.closest('a, button, [role="button"]');
      return (act && isInstrText(act)) ? act : null;
    }

    // воспроизводим отложенный клик (регион разрешён — инструкции открыты)
    function resumePending() {
      var n = trig.pending;
      trig.pending = null;
      if (n && n.el && typeof n.el.click === 'function') {
        try { n.el.click(); } catch (e) {}
      }
    }

    // регион заблокирован: на страницах инструкций плашка сразу,
    // в каталоге — при клике по кнопке «Инструкция»
    function decide(regionTitle) {
      trig.decided = true;
      trig.region = regionTitle;
      if (trig.pending) { showNow(regionTitle); return; }
      if (isInstrPage()) showNow(regionTitle);
    }

    // регион разрешён: отдаём отложенный переход
    function allowNow(viaTz) {
      if (!viaTz) cacheAllow();
      trig.decided = true;
      trig.region = null;
      if (trig.pending) resumePending();
    }

    // плашка блокировки. Отложенный клик (trig.pending) СОХРАНЯЕТСЯ:
    // если посетитель введёт пароль — клик будет выполнен сам
    function showNow(regionTitle) {
      show(regionTitle);
    }

    // клик по кнопке «Инструкция»:
    //  · регион известен и заблокирован — блокировка мгновенно, перехода нет;
    //  · ответ geo ещё не пришёл — откладываем переход до ответа
    function armTriggers() {
      document.addEventListener('click', function (e) {
        var el = instrTarget(e.target);
        if (!el) return;
        if (!trig.decided) {
          e.preventDefault();
          e.stopPropagation();
          trig.pending = { el: el };
          return;
        }
        if (trig.region) {
          e.preventDefault();
          e.stopPropagation();
          trig.pending = { el: el }; // после ввода пароля клик выполнится сам
          showNow(trig.region);
        }
      }, true);
    }

    /* ---------- плашка ---------- */

    function show(regionTitle) {
      if (document.getElementById('gblk-ovl')) return;
      var T = CONFIG.TEXTS;
      var notice = String(T.notice || '').replace('{region}', regionTitle || 'вашего региона');

      var style = document.createElement('style');
      style.id = 'gblk-style';
      style.textContent =
        '#gblk-ovl{position:fixed;top:0;left:0;right:0;bottom:0;z-index:2147483647;display:flex;align-items:center;justify-content:center;padding:20px;box-sizing:border-box;background:rgba(15,23,42,.97);opacity:1;transition:opacity .35s ease;font-family:-apple-system,BlinkMacSystemFont,\'Segoe UI\',Roboto,\'Helvetica Neue\',Arial,sans-serif}' +
        '#gblk-ovl.gblk-out{opacity:0;pointer-events:none}' +
        '#gblk-ovl *{box-sizing:border-box}' +
        '.gblk-card{width:100%;max-width:460px;background:#fff;border-radius:16px;padding:clamp(24px,6vw,40px);text-align:center;box-shadow:0 24px 80px rgba(0,0,0,.45)}' +
        '.gblk-icon{margin:0 auto 14px;width:64px;height:64px;border-radius:50%;background:#eff6ff;display:flex;align-items:center;justify-content:center}' +
        '.gblk-title{margin:0 0 12px;font-size:clamp(19px,4.8vw,22px);font-weight:700;color:#0f172a;line-height:1.3}' +
        '.gblk-notice{margin:0 0 22px;font-size:15px;color:#475569;line-height:1.6}' +
        '.gblk-form{margin:0;text-align:left}' +
        '.gblk-label{display:block;font-size:12px;font-weight:600;color:#334155;margin-bottom:6px;text-transform:uppercase;letter-spacing:.05em}' +
        '.gblk-input{display:block;width:100%;padding:12px 14px;font-size:16px;color:#0f172a;background:#f8fafc;border:1.5px solid #cbd5e1;border-radius:10px;outline:none;transition:border-color .15s}' +
        '.gblk-input:focus{border-color:#2563eb;background:#fff}' +
        '.gblk-btn{display:block;width:100%;margin-top:12px;padding:12px 16px;font-size:16px;font-weight:600;color:#fff;background:#2563eb;border:none;border-radius:10px;cursor:pointer;transition:background .15s}' +
        '.gblk-btn:hover{background:#1d4ed8}' +
        '.gblk-error{margin-top:10px;font-size:14px;color:#dc2626;font-weight:500}' +
        '.gblk-hint{margin-top:12px;font-size:13px;color:#94a3b8;line-height:1.5}' +
        '.gblk-mail{color:#2563eb;font-weight:600;text-decoration:none;white-space:nowrap}' +
        '.gblk-mail:hover{text-decoration:underline}' +
        '.gblk-hitword{cursor:default;user-select:none;-webkit-user-select:none}' +
        '.gblk-shake{animation:gblk-shake .4s ease}' +
        '@keyframes gblk-shake{0%,100%{transform:translateX(0)}20%,60%{transform:translateX(-7px)}40%,80%{transform:translateX(7px)}}';
      (document.head || document.documentElement).appendChild(style);

      var ovl = document.createElement('div');
      ovl.id = 'gblk-ovl';
      ovl.setAttribute('role', 'dialog');
      ovl.setAttribute('aria-modal', 'true');
      ovl.setAttribute('aria-labelledby', 'gblk-title');
      ovl.innerHTML =
        '<div class="gblk-card">' +
          '<div class="gblk-icon" aria-hidden="true">' +
            '<svg width="34" height="34" viewBox="0 0 24 24"><path d="M12 2C8.1 2 5 5.1 5 9c0 5.2 7 13 7 13s7-7.8 7-13c0-3.9-3.1-7-7-7z" fill="#2563eb"/><circle cx="12" cy="9" r="2.6" fill="#fff"/></svg>' +
          '</div>' +
          '<h2 class="gblk-title" id="gblk-title"></h2>' +
          '<p class="gblk-notice"></p>' +
          (CONFIG.PASSWORD_HASH
            ? '<form class="gblk-form" novalidate hidden>' +
                '<label class="gblk-label" for="gblk-pass"></label>' +
                '<input class="gblk-input" id="gblk-pass" type="password" autocomplete="off" />' +
                '<button class="gblk-btn" type="submit"></button>' +
                '<div class="gblk-error" hidden></div>' +
              '</form>'
            : '') +
          '<div class="gblk-hint"></div>' +
        '</div>';

      // тексты подставляем через textContent — без риска сломать разметку
      ovl.querySelector('.gblk-title').textContent = T.title || '';

      var noticeEl = ovl.querySelector('.gblk-notice');
      var hitWord = null;
      if (CONFIG.PASSWORD_HASH) {
        // слово «неудобства» выделяется span#gblk-hitword — пять кликов
        // подряд по нему открывают поле пароля
        var m = notice.match(/неудобства/i);
        if (m) {
          if (m.index > 0) noticeEl.appendChild(document.createTextNode(notice.slice(0, m.index)));
          hitWord = document.createElement('span');
          hitWord.id = 'gblk-hitword';
          hitWord.textContent = notice.substr(m.index, m[0].length);
          noticeEl.appendChild(hitWord);
          noticeEl.appendChild(document.createTextNode(notice.slice(m.index + m[0].length)));
        } else {
          hitWord = noticeEl; // слова «неудобства» нет — скрытый вход по кликам по всему тексту
          hitWord.id = 'gblk-hitword';
        }
      } else {
        noticeEl.textContent = notice;
      }

      var hits = { n: 0, t: 0 };
      var inp = null;
      if (CONFIG.PASSWORD_HASH) {
        inp = ovl.querySelector('.gblk-input');
        ovl.querySelector('.gblk-label').textContent = T.passLabel || '';
        inp.placeholder = T.passPlaceholder || '';
        ovl.querySelector('.gblk-btn').textContent = T.button || '';

        var form = ovl.querySelector('.gblk-form');
        form.addEventListener('submit', function (ev) {
          ev.preventDefault();
          var val = String(inp.value);
          if (gblkPasswordHash(val) === String(CONFIG.PASSWORD_HASH).toLowerCase()) {
            lsSet(LS_OK, String(Date.now()));
            // доступ восстанавливается СРАЗУ на этой же странице:
            // блокировка снимается, следующий клик по «Инструкция»
            // проходит без плашки, а отложенный клик выполняется сам
            trig.decided = true;
            trig.region = null;
            close();
            if (trig.pending) resumePending();
            // молча сообщаем серверу пароль: geo-block.php проверит его
            // сам и выдаст cookie доступа на 30 дней — тогда из
            // заблокированного региона работают api.php и админ-действия
            try {
              fetch('/geo-block.php?gblk_unlock=1', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: 'gblk_pass=' + encodeURIComponent(val),
                keepalive: true
              }).catch(function () {});
            } catch (e) {}
          } else {
            var err = ovl.querySelector('.gblk-error');
            err.textContent = T.wrongPass || 'Неверный пароль.';
            err.hidden = false;
            var card = ovl.querySelector('.gblk-card');
            card.classList.remove('gblk-shake');
            void card.offsetWidth; // перезапуск анимации
            card.classList.add('gblk-shake');
            inp.focus(); inp.select();
          }
        });

        // скрытый вход: пять кликов подряд по слову «неудобства» открывают поле пароля
        hitWord.addEventListener('click', function () {
          var now = Date.now();
          hits.n = (now - hits.t <= 2500) ? hits.n + 1 : 1;
          hits.t = now;
          if (hits.n >= 5) {
            hits.n = 0;
            if (form.hidden) {
              form.hidden = false;
              setTimeout(function () { try { inp.focus(); } catch (e) {} }, 60);
            }
          }
        });
      }

      // контакт администратора в плашке (куда писать за доступом)
      if (CONFIG.CONTACT) {
        var mailLink = document.createElement('a');
        mailLink.className = 'gblk-mail';
        mailLink.href = 'mailto:' + CONFIG.CONTACT;
        mailLink.textContent = CONFIG.CONTACT;
        var hintEl = ovl.querySelector('.gblk-hint');
        hintEl.appendChild(document.createTextNode((T.contact || 'По вопросам доступа:') + ' '));
        hintEl.appendChild(mailLink);
      }

      (document.body || document.documentElement).appendChild(ovl);
      document.documentElement.style.overflow = 'hidden'; // не прокручивать сайт под плашкой

      // клик мимо слова «неудобства» сбрасывает счётчик скрытого входа
      if (CONFIG.PASSWORD_HASH) {
        trig.docFn = function (ev) {
          if (!ev.target || !ev.target.closest) return;
          if (!ev.target.closest('#gblk-hitword')) hits.n = 0;
        };
        document.addEventListener('click', trig.docFn, true);
      }
      setTimeout(function () { try { if (inp && inp.offsetParent) inp.focus(); } catch (e) {} }, 80);
    }

    function close() {
      if (trig.docFn) { document.removeEventListener('click', trig.docFn, true); trig.docFn = null; }
      var ovl = document.getElementById('gblk-ovl');
      if (!ovl) return;
      ovl.classList.add('gblk-out');
      setTimeout(function () {
        if (ovl.parentNode) ovl.parentNode.removeChild(ovl);
        var st = document.getElementById('gblk-style');
        if (st && st.parentNode) st.parentNode.removeChild(st);
        document.documentElement.style.overflow = '';
      }, 380);
    }

    /* ---------- запуск ---------- */

    function main() {
      var test = testParam('gblk_test');
      if (test === 'reset') { lsDel(LS_OK); lsDel(LS_GEO); }
      if (skipPath()) return;

      // ?gblk_test=block — имитация заблокированного региона:
      //   &gblk_fast=1 — плашку сразу (проверка вида),
      //   без него — как вживую: каталог открыт, плашка включается
      //   кликом по кнопке «Инструкция» (на страницах инструкций — сразу)
      if (test === 'block') {
        armTriggers();
        var rt = CONFIG.BLOCKED.length ? CONFIG.BLOCKED[0].title : 'вашего региона';
        if (testParam('gblk_fast')) { show(rt); return; }
        trig.decided = true;
        trig.region = rt;
        if (isInstrPage()) showNow(rt);
        return;
      }

      if (hasServerCookie()) return;
      if (CONFIG.PASSWORD_HASH && rememberedOk()) return;
      if (cacheFresh()) return;

      armTriggers();
      detect();
    }

    if (document.readyState === 'loading') {
      document.addEventListener('DOMContentLoaded', main);
    } else {
      main();
    }
  }

  // браузер — выполняем виджет; node/тесты — отдаём ядро для проверок
  if (typeof window !== 'undefined' && window.document && typeof window.document.createElement === 'function') {
    browserInit();
  } else if (typeof module !== 'undefined' && module.exports) {
    module.exports = core;
  }
})();
