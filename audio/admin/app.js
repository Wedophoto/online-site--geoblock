(function () {
  'use strict';

  var RUBS = [
    ['avtomobili-mototsikly-2', 'Автомобили, мотоциклы'],
    ['voennaya-tehnika-20', 'Военная техника'],
    ['dinozavry-15', 'Динозавры'],
    ['zhivotnye-6', 'Животные'],
    ['zvezdnye-voiny-18', 'Звёздные войны'],
    ['korabli-19', 'Корабли'],
    ['kosmos-4', 'Космос'],
    ['ludi-8', 'Люди'],
    ['mehanizmy-9', 'Механизмы'],
    ['mini-modeli-25', 'Мини-модели'],
    ['modeli-bez-smarthaba-1', 'Модели без смартхаба'],
    ['modeli-dlya-sorevnovaniy-17', 'Модели для соревнований'],
    ['nasekomye-22', 'Насекомые'],
    ['novogodnie-16', 'Новогодние'],
    ['ofitsialnye-instruktsii-lego-24', 'Официальные инструкции LEGO'],
    ['ptitsy-21', 'Птицы'],
    ['rasteniya-23', 'Растения'],
    ['roboty-3', 'Роботы'],
    ['samolety-vertolety-11', 'Самолёты, вертолёты'],
    ['spetstehnika-10', 'Спецтехника'],
    ['sport-14', 'Спорт'],
    ['transport-12', 'Транспорт'],
    ['shagauschie-7', 'Шагающие']
  ];

  var DIFFS = ['', 'Начальный', 'Средний', 'Сложный'];

  var $ = function (id) { return document.getElementById(id); };

  var apiBase = '../api/api.php';
  var catalog = [];
  var snapshots = {};
  var busy = false;

  function esc(s) {
    return String(s == null ? '' : s)
      .replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;').replace(/'/g, '&#39;');
  }

  function apiJson(action, data) {
    var url = apiBase + '?action=' + encodeURIComponent(action);
    var opts = { method: 'POST', credentials: 'same-origin' };
    if (data instanceof FormData) {
      opts.body = data;
    } else {
      opts.headers = { 'Content-Type': 'application/json' };
      opts.body = JSON.stringify(data || {});
    }
    return fetch(url, opts).then(function (r) {
      if (r.status === 401) { showLogin(true, 'Сессия истекла — войдите снова'); throw new Error('401'); }
      if (!r.ok) throw new Error('http ' + r.status);
      return r.json();
    });
  }

  /* ---------- вход ---------- */

  function showLogin(show, msg) {
    $('login').classList.toggle('hidden', !show);
    $('app').style.display = show ? 'none' : 'flex';
    $('loginErr').textContent = msg || '';
    if (show) { $('loginName').focus(); }
  }

  function doLogin() {
    var login = $('loginName').value.trim();
    var pass = $('loginPass').value;
    if (!login || !pass) { $('loginErr').textContent = 'Введите логин и пароль'; return; }
    $('loginBtn').disabled = true;
    $('loginErr').textContent = 'Проверка…';
    fetch(apiBase + '?action=login', {
      method: 'POST', credentials: 'same-origin',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: 'login=' + encodeURIComponent(login) + '&pass=' + encodeURIComponent(pass)
    }).then(function (r) {
      return r.json().then(function (j) { return { ok: r.ok && !!j.success, j: j }; });
    }).then(function (res) {
      if (res.ok) { showLogin(false); loadCatalog(); }
      else { $('loginErr').textContent = (res.j && res.j.message) || 'Неверный логин или пароль'; }
      $('loginBtn').disabled = false;
    }).catch(function () {
      $('loginErr').textContent = 'Сервер недоступен (api/api.php)';
      $('loginBtn').disabled = false;
    });
  }

  function doLogout() {
    fetch(apiBase + '?action=logout', { method: 'POST', credentials: 'same-origin' })
      .catch(function () {}).then(function () { showLogin(true); });
  }

  /* ---------- каталог ---------- */

  function loadCatalog() {
    apiJson('getCatalog', {}).then(function (j) {
      if (!j || !j.success) throw new Error('bad');
      catalog = Array.isArray(j.cards) ? j.cards : [];
      catalog.forEach(function (c) {
        snapshots[c.slug] = {
          title: c.name || '', difficulty: c.difficulty || '',
          comment: c.comment || '', video: (c.video === '#' || !c.video) ? '' : c.video,
          img: c.img || ''
        };
      });
      buildSide();
      renderRub(RUBS[0][0]);
    }).catch(function () {
      $('main').innerHTML = '<p class="empty">Не удалось загрузить каталог (авторизация или api).</p>';
    });
  }

  function buildSide() {
    var nav = $('side');
    nav.innerHTML = '';
    var counts = {};
    catalog.forEach(function (c) { var k = c.cat || ''; counts[k] = (counts[k] || 0) + 1; });
    RUBS.forEach(function (r) {
      var b = document.createElement('button');
      b.className = 'rub';
      b.dataset.cat = r[0];
      b.innerHTML = esc(r[1]) + '<span class="cnt">' + (counts[r[0]] || 0) + '</span>';
      b.addEventListener('click', function () { renderRub(r[0]); });
      nav.appendChild(b);
    });
  }

  function activeRub(cat) {
    var btns = document.querySelectorAll('#side .rub');
    for (var i = 0; i < btns.length; i++) btns[i].classList.toggle('active', btns[i].dataset.cat === cat);
  }

  function previewSrc(img) {
    if (!img) return '';
    if (img.indexOf('http') === 0 || img.indexOf('/') === 0) return img + (img.indexOf('?') < 0 ? '?v=' + Date.now() : '');
    return img + (img.indexOf('?') < 0 ? '?v=' + Date.now() : '');
  }

  function renderRub(cat) {
    activeRub(cat);
    var name = cat;
    for (var i = 0; i < RUBS.length; i++) if (RUBS[i][0] === cat) name = RUBS[i][1];
    $('rub-title').textContent = name;
    $('rub-sub').textContent = 'Рубрика: teams/' + cat + '.htm';

    var cards = catalog.filter(function (c) { return c.cat === cat; });
    cards.sort(function (a, b) { return (a.num || 0) - (b.num || 0); });

    var q = ($('cardFilter').value || '').toLowerCase().replace(/ё/g, 'е');
    if (q) cards = cards.filter(function (c) {
      var t = (c.name || '').toLowerCase().replace(/ё/g, 'е');
      return t.indexOf(q) !== -1 || (c.slug || '').indexOf(q) !== -1;
    });

    var main = $('main');
    main.innerHTML = '';
    if (!cards.length) {
      main.innerHTML = '<p class="empty">В этой рубрике нет карточек (или фильтр ничего не нашёл).</p>';
      return;
    }

    cards.forEach(function (card) {
      var mod = snapshots[card.slug] || { title: card.name || '', difficulty: card.difficulty || '', comment: card.comment || '', video: card.video === '#' ? '' : (card.video || ''), img: card.img || '' };
      var diffOpts = DIFFS.map(function (d) {
        return '<option' + (d === mod.difficulty ? ' selected' : '') + '>' + (d === '' ? '— не указан —' : esc(d)) + '</option>';
      }).join('');

      var wrap = document.createElement('div');
      wrap.className = 'card';
      wrap.innerHTML =
        '<div class="card-head"><span class="num">#' + esc(card.num || card.slug.split('-').pop()) + '</span><h3>' + esc(mod.title || card.name || '') + '</h3></div>' +
        '<img class="card-preview" src="' + esc(previewSrc(mod.img)) + '" alt="preview">' +
        '<div class="field"><label>Название</label><input type="text" data-f="title" value="' + esc(mod.title) + '"></div>' +
        '<div class="field"><label>Сложность</label><select data-f="diff">' + diffOpts + '</select></div>' +
        '<div class="field"><label>Комментарий (значок «i» на карточке)</label><textarea data-f="comment" rows="2">' + esc(mod.comment) + '</textarea></div>' +
        '<div class="field"><label>Ссылка на видео (пусто = без чипа). Rutube Shorts и т.п.</label><textarea data-f="video" rows="1">' + esc(mod.video) + '</textarea></div>' +
        '<div class="field"><label>Изображение</label><div class="file-wrap"><input type="file" accept="image/webp,image/jpeg,image/png,image/gif" data-f="file">' +
        '<button class="btn btn-file" data-a="upload">Заменить изображение</button></div></div>' +
        '<div class="card-actions"><button class="btn btn-save" data-a="save">Сохранить</button>' +
        '<button class="btn btn-cancel" data-a="cancel">Отмена</button><span class="st-ok" data-a="status"></span></div>';
      main.appendChild(wrap);

      var statusEl = wrap.querySelector('[data-a="status"]');
      var fileInput = wrap.querySelector('[data-f="file"]');
      var previewEl = wrap.querySelector('.card-preview');

      function setStatus(ok, text) {
        statusEl.className = ok ? 'st-ok' : 'st-err';
        statusEl.textContent = text || '';
      }
      function setPreview(src) { previewEl.src = previewSrc(src); }
      function collect() {
        return {
          slug: card.slug, num: card.num || '',
          title: (wrap.querySelector('[data-f="title"]').value || '').trim(),
          difficulty: wrap.querySelector('[data-f="diff"]').value,
          comment: (wrap.querySelector('[data-f="comment"]').value || '').trim(),
          video: (wrap.querySelector('[data-f="video"]').value || '').trim()
        };
      }
      function resetTo(m) {
        if (!m) m = snapshots[card.slug] || { title: card.name || '', difficulty: card.difficulty || '', comment: '', video: '', img: card.img || '' };
        wrap.querySelector('[data-f="title"]').value = m.title || '';
        wrap.querySelector('[data-f="diff"]').value = m.difficulty || '';
        wrap.querySelector('[data-f="comment"]').value = m.comment || '';
        wrap.querySelector('[data-f="video"]').value = m.video || '';
        fileInput.value = '';
        setPreview(m.img || '');
        setStatus(false, '');
      }

      wrap.querySelector('[data-a="save"]').addEventListener('click', function () {
        if (busy) return;
        var v = collect();
        if (!v.title) { setStatus(false, 'Название не может быть пустым'); return; }
        busy = true; setStatus(false, 'Сохраняю…');
        apiJson('saveCard', v).then(function (j) {
          if (!j || !j.success) throw new Error((j && j.message) || 'Ошибка сохранения');
          snapshots[v.slug] = { title: v.title, difficulty: v.difficulty, comment: v.comment, video: v.video, img: (snapshots[v.slug] || {}).img || '' };
          wrap.querySelector('.card-head h3').textContent = v.title;
          setStatus(true, 'Сохранено: рубрика, catalog.json, поиск');
        }).catch(function (e) { setStatus(false, e.message || 'Ошибка соединения'); })
          .then(function () { busy = false; });
      });

      wrap.querySelector('[data-a="cancel"]').addEventListener('click', function () { resetTo(null); });

      wrap.querySelector('[data-a="upload"]').addEventListener('click', function () {
        var file = fileInput.files[0];
        if (!file) { setStatus(false, 'Выберите файл изображения'); return; }
        if (busy) return;
        busy = true; setStatus(false, 'Загружаю…');
        var fd = new FormData();
        fd.append('image_file', file);
        fetch(apiBase + '?action=uploadCardImage&slug=' + encodeURIComponent(card.slug) + '&num=' + encodeURIComponent(card.num || ''), {
          method: 'POST', credentials: 'same-origin', body: fd
        }).then(function (r) { return r.json().then(function (j) { return { ok: r.ok && !!j.success, j: j }; }); })
          .then(function (res) {
            if (!res.ok) throw new Error((res.j && res.j.message) || 'Ошибка загрузки');
            var src = (res.j && res.j.src) || '';
            if (!src) throw new Error('Сервер не вернул путь к файлу');
            snapshots[card.slug].img = src;
            catalog.forEach(function (c) { if (c.slug === card.slug) c.img = src; });
            setPreview(src);
            setStatus(true, 'Изображение заменено (файл + карточка)');
          })
          .catch(function (e) { setStatus(false, e.message || 'Ошибка соединения'); })
          .then(function () { busy = false; });
      });
    });
  }

  /* ---------- события ---------- */

  $('loginBtn').addEventListener('click', doLogin);
  $('loginPass').addEventListener('keydown', function (e) { if (e.key === 'Enter') doLogin(); });
  $('logoutBtn').addEventListener('click', doLogout);
  $('cardFilter').addEventListener('input', function () {
    var cat = null;
    var activeBtn = document.querySelector('#side .rub.active');
    if (activeBtn) cat = activeBtn.dataset.cat;
    if (cat) renderRub(cat);
  });

  document.addEventListener('DOMContentLoaded', function () {
    $('loginName').focus();
    apiJson('getCatalog', {}).then(function (j) {
      if (j && j.success) { showLogin(false); loadCatalog(); }
      else showLogin(true);
    }).catch(function () { showLogin(true); });
  });
})();