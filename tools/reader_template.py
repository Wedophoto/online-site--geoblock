"""HTML страницы-читалки инструкции (без внешних зависимостей)."""


def build_html(title, pages, category=""):
    """pages — список (имя, ширина, высота) или число страниц."""
    if isinstance(pages, int):
        count = pages
    else:
        count = len(pages)
    safe = (title or "").replace("&", "&amp;").replace("<", "&lt;").replace(">", "&gt;")
    sub = "%d %s" % (count, "страница" if count == 1 else
                     ("страницы" if count in (2, 3, 4) else "страниц"))
    if category:
        sub += " · " + str(category)
    pct = 100 if count <= 1 else max(1, int(100.0 / count + 0.5))
    return """<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0, maximum-scale=1.0, user-scalable=no">
<title>{title} — инструкция · Каталог WEDO</title>
<meta name="description" content="Пошаговая инструкция LEGO WeDo 2.0: {title}. {count} страниц. Работает онлайн.">
<link rel="icon" type="image/svg+xml" href="../../css/favicon.svg">
<link rel="stylesheet" href="../../css/fonts.css">
<link rel="stylesheet" href="../../css/reader.css">
</head>
<body class="reader" data-pages="{count}" data-pad="3" data-ext="webp" data-base="https://raw.githubusercontent.com/Wedophoto/online-site--geoblock/refs/heads/main/instructions/">
<header class="rd-bar">
  <a class="rd-back" href="../../index.html" title="На главную страницу">&#8592;<span class="rd-back-txt"> Назад</span></a>
  <div class="rd-meta">
    <span class="rd-title">{title}</span>
    <span class="rd-sub">{sub}</span>
  </div>
  <div class="rd-tools">
    <button class="rd-btn" id="rdOut" type="button" aria-label="Уменьшить масштаб" title="Уменьшить">&#8722;</button>
    <button class="rd-pct" id="rdPct" type="button" title="Сбросить масштаб">100%</button>
    <button class="rd-btn" id="rdIn" type="button" aria-label="Увеличить масштаб" title="Увеличить">+</button>
    <button class="rd-btn rd-fit" id="rdFit" type="button" aria-label="По размеру экрана" title="По размеру экрана">&#9974;</button>
  </div>
</header>
<main class="rd-stage" id="rdStage">
  <button class="rd-arrow prev" id="rdPrev" type="button" aria-label="Предыдущая страница">&#8249;</button>
  <div class="rd-viewport" id="rdViewport">
    <img class="rd-img" id="rdImg" alt="Страница 1" draggable="false">
    <div class="rd-spin" id="rdSpin" hidden>Загрузка…</div>
  </div>
  <button class="rd-arrow next" id="rdNext" type="button" aria-label="Следующая страница">&#8250;</button>
</main>
<footer class="rd-foot">
  <span class="rd-num"><b id="rdCur">1</b> / <span id="rdTotal">{count}</span></span>
  <span class="rd-done" id="rdDone" title="Пройдено инструкции" aria-label="Пройдено {pct}%"><span class="rd-done-label">Пройдено: </span><b id="rdDonePct">{pct}%</b></span>
  <div class="rd-progress"><i id="rdBar"></i></div>
  <span class="rd-hint">&#8592; &#8594; страницы &nbsp;·&nbsp; + / &#8722; масштаб &nbsp;·&nbsp; 0 сброс</span>
</footer>
<div class="rd-print" id="rdPrint" aria-hidden="true"></div>
<script src="../../js/watermark.js"></script>
<script src="../../js/reader.js"></script>
<script>
/* Счётчик реального открытия: +1 за каждое открытие, без кулдаунов
     в браузере (одни и те же браузер/компьютер/телефон тоже считаются).
     API — на PHP-хостинге, читалки — на GitHub Pages, поэтому путь
     абсолютный; каналы «простые» (GET-пиксель + beacon text/plain),
     без preflight. Отправка ТОЛЬКО после 3 секунд присутствия. */
  (function () {{
    'use strict';
    var m = /[?&]slug=([^&#]+)/.exec(location.search);
    var slug = m ? decodeURIComponent(m[1]) : '';
    if (!slug) return;
    var a = 'https://xn--b1aec1b.xn--p1ai/api/api.php?action=view&slug=' + encodeURIComponent(slug.toLowerCase());
    function fire() {{
      try {{ (new Image()).src = a + '&t=' + Date.now(); }} catch (e) {{}}
      try {{
        var b = new Blob([JSON.stringify({{ action: 'view', slug: slug }})], {{ type: 'text/plain;charset=UTF-8' }});
        if (navigator.sendBeacon) {{ navigator.sendBeacon(a, b); }}
      }} catch (e) {{}}
    }}
    setTimeout(fire, 3000);
  }})();
</script>
</body>
</html>
""".format(title=safe, count=count, sub=sub, pct=pct)
