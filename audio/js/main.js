/* Живой поиск по каталогу WeDo 2.0 (работает офлайн) */
(function () {
  'use strict';

  var input = document.getElementById('searchInput');
  var clearBtn = document.getElementById('searchClear');
  var results = document.getElementById('searchResults');
  var catsZone = document.getElementById('catsZone');
  var statsZone = document.getElementById('statsZone');
  if (!input || !results) return;

  var INDEX = (window.WEDO_INDEX || []);
  var norm = function (s) {
    return (s || '').toLowerCase().replace(/ё/g, 'е').replace(/[«»"']/g, '');
  };

  function escHtml(s) {
    return s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
  }

  function highlight(name, q) {
    var nName = norm(name);
    var nQ = norm(q);
    var pos = nName.indexOf(nQ);
    if (pos < 0) return escHtml(name);
    // маппинг позиции из нормализованной строки в исходную (посимвольно, длина совпадает)
    var raw = escHtml(name);
    // подсветка по исходной строке — ищем вхождение без учёта регистра/ё
    var re = new RegExp(q.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    var m = name.match(re);
    if (!m) return escHtml(name);
    var a = escHtml(name.slice(0, m.index));
    var b = escHtml(m[0]);
    var c = escHtml(name.slice(m.index + m[0].length));
    return a + '<mark>' + b + '</mark>' + c;
  }

  function firstLetter(name) {
    var ch = (name || '?').trim().charAt(0).toUpperCase();
    return ch;
  }

  function thumb(item) {
    var letter = '<span class="ph-letter">' + escHtml(firstLetter(item.n)) + '</span>';
    var img = '';
    if (item.i) {
      var src = String(item.i), fb = '';
      /* webp в приоритете: если путь заканчивается jpg/jpeg/png/gif — первичный src
         тот же путь с .webp, а оригинал идёт в data-fb (работает и для абсолютных
         raw-URL, и для относительных путей; webp реально лежит в репозитории, jpg — нет) */
      if (/\.(jpe?g|png|gif)$/i.test(src)) {
        fb = src;
        src = src.replace(/\.(jpe?g|png|gif)$/i, '') + '.webp';
      }
      if (window.instrAsset && !/^https?:/i.test(src)) {
        src = window.instrAsset(src);                       // база картинок только для относительных путей
        if (fb && !/^https?:/i.test(fb)) fb = window.instrAsset(fb);
      }
      var aSrc = escHtml(src).replace(/"/g, '&quot;');
      var aFb  = escHtml(fb).replace(/"/g, '&quot;');
      img = '<img src="' + aSrc + '" alt="" loading="lazy"' +
            (fb ? ' data-fb="' + aFb + '"'
                + ' onerror="if(this.dataset.f){this.remove()}'  /* webp и jpg оба не загрузились */
                + 'else{this.dataset.f=1;this.src=this.dataset.fb}"'
                : ' onerror="this.remove()"') + '>';
    }
    return '<span class="result-thumb">' + letter + img + '</span>';
  }

  function render(q) {
    var nq = norm(q);
    if (!nq) {
      results.hidden = true;
      results.innerHTML = '';
      if (catsZone) catsZone.hidden = false;
      if (statsZone) statsZone.hidden = false;
      return;
    }
    var found = [];
    for (var k = 0; k < INDEX.length; k++) {
      var it = INDEX[k];
      if (norm(it.n).indexOf(nq) !== -1 || norm(it.c).indexOf(nq) !== -1 ||
          (it.k && norm(it.k).indexOf(nq) !== -1)) {
        found.push(it);
        if (found.length >= 60) break;
      }
    }
    var html = '';
    if (found.length) {
      html += '<p class="results-head">Найдено: <b>' + found.length + '</b>' +
              (found.length >= 60 ? ' (показаны первые 60)' : '') + '</p>';
      html += '<div class="results-grid">';
      found.forEach(function (it) {
        var diff = it.d ? '<span class="chip diff-' + escHtml(it.d) + '">' + escHtml(it.d) + '</span>' : '';
        var views = '';
        if (window.InstrViews && window.WEDO_SLUG_MAP) {
          var key = String(it.u || '').replace(/^teams\//, '');
          var slug = window.WEDO_SLUG_MAP[key];
          if (!slug) { try { slug = window.WEDO_SLUG_MAP[decodeURIComponent(key)]; } catch (e) { slug = null; } }
          if (slug) views = window.InstrViews.html(slug);
        }
        html += '<a class="result" href="' + escHtml(it.u) + '">' +
                thumb(it) +
                '<span class="result-info">' +
                '<span class="result-titlerow">' +
                '<span class="result-name">' + highlight(it.n, q) + '</span>' + views +
                '</span>' +
                '<span class="result-meta">' +
                '<span class="chip">' + escHtml(it.c) + '</span>' + diff +
                '</span></span></a>';
      });
      html += '</div>';
    } else {
      html += '<div class="results-empty"><span class="big">🧐</span>' +
              'По запросу «<b>' + escHtml(q) + '</b>» ничего не найдено.<br>' +
              'Попробуйте другое слово — например, «робот», «лифт» или «заяц».</div>';
    }
    results.innerHTML = html;
    results.hidden = false;
    if (window.instrRewrite) window.instrRewrite();
    if (catsZone) catsZone.hidden = true;
    if (statsZone) statsZone.hidden = true;
  }

  var timer = null;
  input.addEventListener('input', function () {
    clearBtn.classList.toggle('show', !!input.value);
    clearTimeout(timer);
    timer = setTimeout(function () { render(input.value.trim()); }, 90);
  });
  input.addEventListener('keydown', function (e) {
    if (e.key === 'Escape') {
      input.value = '';
      clearBtn.classList.remove('show');
      render('');
      input.blur();
    }
  });
  clearBtn.addEventListener('click', function () {
    input.value = '';
    clearBtn.classList.remove('show');
    render('');
    input.focus();
  });
  document.addEventListener('keydown', function (e) {
    if (e.key === '/' && document.activeElement !== input &&
        !/INPUT|TEXTAREA/.test(document.activeElement.tagName)) {
      e.preventDefault();
      input.focus();
    }
  });
})();
