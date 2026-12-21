# -*- coding: utf-8 -*-
"""Сборка онлайн-версии каталога WEDO из шаблонов офлайн-версии и data/catalog.json.

Что делает:
  1. Берёт «чистые» шаблоны страниц рубрик из tools/templates/teams/.
  2. Подставляет уровни сложности, комментарии к карточкам и ссылки на видео
     из data/catalog.json.
  3. Собирает главную (index.html), тесты и робомузыку.
  4. Пересобирает js/search-data.js.

Как добавить новый ролик / уровень сложности:
  - откройте data/catalog.json, найдите модель по "num" или "slug";
  - впишите "video": "https://..." (или "comment": "...");
  - при необходимости добавьте уровень в "levels" (цвета d1…d8 уже в style.css);
  - запустите:  python tools/build_site.py
"""
import html
import json
import os
import re
import sys
from collections import defaultdict

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEMPLATES = os.path.join(ROOT, "tools", "templates")
TEAMS_TPL = os.path.join(TEMPLATES, "teams")
DATA = os.path.join(ROOT, "data", "catalog.json")

METRIKA = """  <!-- Yandex.Metrika counter -->
  <script type="text/javascript">
    (function (m, e, t, r, i, k, a) {
      m[i] = m[i] || function () { (m[i].a = m[i].a || []).push(arguments) };
      m[i].l = 1 * new Date();
      for (var j = 0; j < document.scripts.length; j++) { if (document.scripts[j].src === r) { return; } }
      k = e.createElement(t), a = e.getElementsByTagName(t)[0], k.async = 1, k.src = r, a.parentNode.insertBefore(k, a)
    })(window, document, 'script', 'https://mc.yandex.ru/metrika/tag.js?id=108280737', 'ym');
    ym(108280737, 'init', { ssr: true, webvisor: true, clickmap: true, ecommerce: "dataLayer", referrer: document.referrer, url: location.href, accurateTrackBounce: true, trackLinks: true });
  </script>
  <noscript><div><img src="https://mc.yandex.ru/watch/108280737" style="position:absolute; left:-9999px;" alt="" /></div></noscript>
  <!-- /Yandex.Metrika counter -->
"""

ADS_HTML = """    <!-- ============ РЕКЛАМНЫЙ БЛОК ============ -->
    <section class="ads-section" id="adsSection" aria-label="Реклама">
      <div class="ads-head">
        <span class="ads-title">Реклама</span>
        <button class="ads-hide" id="hideAllAdsBtn" type="button" title="Скрыть рекламный блок">
          <span aria-hidden="true">✕</span> Скрыть
        </button>
      </div>
      <div class="floating-blocks" id="floatingBlocks">
        <div id="block1"></div>
        <div id="block2"></div>
        <div id="block3"></div>
        <div id="block4"></div>
      </div>
    </section>

"""

PLAY_SVG = ('<svg viewBox="0 0 24 24" fill="currentColor" xmlns="http://www.w3.org/2000/svg" '
            'aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>')

PDF_SVG = ('<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" '
           'stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">'
           '<path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>'
           '<path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg>')

CARD_RE = re.compile(r'<article class="model-card".*?</article>', re.S)
DIFF_RE = re.compile(r'<div class="diff"[^>]*>(?:\s*<div class="diff-seg[^>]*>[^<]*</div>)+\s*</div>')
DIFF_NONE_RE = re.compile(r'<div class="diff-none">[^<]*</div>')
BTN_PDF_RE = re.compile(r'<a\b[^>]*class="btn-pdf"[^>]*>.*?</a>', re.S)
ACTIONS_RE = re.compile(r'<div class="model-actions">.*?</div>', re.S)
FOOTER_MAIL_RE = re.compile(r'(<p class="contact-email">.*?</p>)', re.S)


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def inject_geoblock(p, s):
    """Скрипт гео-блокировки перед </body> сгенерированной страницы."""
    if "geo-block.js" in s:
        return s
    r = os.path.relpath(p, ROOT).replace(os.sep, "/")
    if r.startswith("tools/templates/teams/") or r.startswith("tools/templates/legal/"):
        depth = 1
    elif r.startswith("tools/templates/"):
        depth = 0
    else:
        depth = r.count("/")
    prefix = "/" if ('href="/css/' in s or 'src="/js/' in s) else "../" * depth
    tag = '  <script src="' + prefix + 'geo-block.js"></script>\n'
    return s.replace("</body>", tag + "</body>", 1) if "</body>" in s else s


def write(p, s):
    os.makedirs(os.path.dirname(p), exist_ok=True)
    s = inject_geoblock(p, s)
    with open(p, "w", encoding="utf-8", newline="\n") as f:
        f.write(s)


def diff_html(level, levels):
    if not level:
        return '<div class="diff-none">уровень не указан</div>'
    if level not in levels:
        levels.append(level)
        print("  ! новый уровень сложности добавлен автоматически:", level)
    idx = levels.index(level) + 1
    segs = []
    for i, name in enumerate(levels, 1):
        cls = "diff-seg on d%d" % i if i == idx else "diff-seg"
        segs.append('<div class="%s" data-level="%s">%s</div>' % (cls, html.escape(name, quote=True), html.escape(name)))
    return ('<div class="diff" role="img" aria-label="Сложность: %s">%s</div>'
            % (html.escape(level, quote=True), "".join(segs)))


def video_square(url):
    """Квадратный значок с зелёной play-иконкой в левом нижнем углу карточки."""
    if url and url != "#":
        return ('<a class="video-square" href="%s" target="_blank" rel="noopener" '
                'title="Смотреть видео" aria-label="Смотреть видео">%s</a>'
                % (html.escape(url, quote=True), PLAY_SVG))
    return ('<span class="video-square is-off" title="Видео пока нет" '
            'aria-label="Видео пока нет">%s</span>' % PLAY_SVG)


def comment_field(text):
    """Поле комментария справа от значка видео (только если комментарий есть)."""
    if not text:
        return ""
    return ('<span class="card-comment" title="%s">%s</span>'
            % (html.escape(text, quote=True), html.escape(text)))


def card_foot(url, comment):
    return ('<div class="card-foot">' + video_square(url) + comment_field(comment) + '</div>')


def new_card_html(e, g1, g2, levels):
    """Карточка для модели, добавленной в catalog.json после сборки шаблонов."""
    name = html.escape(e["name"] or "", quote=True)
    num = e.get("num")
    slug = e.get("slug") or ""
    card_id = ("m%d" % num) if num is not None else ("m-" + re.sub(r"[^0-9A-Za-z_-]+", "-", slug or name))
    img = e.get("img") or ("../instructions/images/%s.webp" % num if num is not None else "")
    letter = html.escape((e["name"] or "?").strip()[:1].upper())
    if num is not None and img.startswith("../instructions/images/") and img.endswith(".webp"):
        fb = img[:-5] + ".jpg"
        img_html = ('<img src="%s" alt="%s" loading="lazy" data-fb="%s" '
                    'onerror="if(this.dataset.f){this.remove()}else{this.dataset.f=1;this.src=this.dataset.fb}">'
                    % (html.escape(img, quote=True), name, html.escape(fb, quote=True)))
    elif img:
        img_html = ('<img src="%s" alt="%s" loading="lazy" onerror="this.remove()">'
                    % (html.escape(img, quote=True), name))
    else:
        img_html = ""

    parts = [
        '<article class="model-card" id="%s" style="--g1:%s;--g2:%s">' % (html.escape(card_id, quote=True), g1, g2),
        '        <div class="model-photo"><span class="ph-letter">%s</span>%s</div>' % (letter, img_html),
        '        <div class="model-body">',
        '          <h3 class="model-title" title="%s">%s</h3>' % (name, name),
        "          " + diff_html(e.get("difficulty") or "", levels),
    ]
    parts.append(
        '          <a href="../instructions/open.html?slug=%s" target="_blank" class="btn-pdf">'
        '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" '
        'stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M14 2H6a2 2 0 0 0-2 2v16a2 2 0 0 0 2 2h12a2 2 0 0 0 2-2V8z"/>'
        '<path d="M14 2v6h6"/><path d="M12 18v-6"/><path d="m9 15 3 3 3-3"/></svg> Инструкция</a>'
        % html.escape(slug, quote=True))
    parts.append("          " + card_foot(e.get("video"), e.get("comment")))
    parts += ["        </div>", "      </article>", ""]
    return "\n".join(parts)


def footer_links(prefix):
    return ('      <div class="footer-links">\n'
            '        <a class="footer-link" href="%sprivacy/">Политика конфиденциальности</a>\n'
            '        <a class="footer-link" href="%sdisclaimer/">Отказ от ответственности</a>\n'
            '      </div>\n' % (prefix, prefix))


def add_footer_links(doc, prefix):
    if FOOTER_MAIL_RE.search(doc):
        def repl(m):
            return m.group(1) + "\n" + footer_links(prefix)
        return FOOTER_MAIL_RE.sub(repl, doc, count=1)
    if re.search(r'<p class="footer-heart">', doc):
        return re.sub(r'(?m)^([ \t]*)<p class="footer-heart">',
                      lambda m: footer_links(prefix) + m.group(1) + '<p class="footer-heart">',
                      doc, count=1)
    return doc.replace("</footer>", footer_links(prefix) + "</footer>", 1)


# ---------- загрузка ----------
with open(DATA, encoding="utf-8") as f:
    catalog = json.load(f)
levels = list(catalog.get("levels") or ["Начальный", "Средний", "Сложный"])
models = catalog["models"]

# заранее добавляем все встречающиеся уровни, чтобы у всех карточек было
# одинаковое число сегментов
for _m in models:
    _d = _m.get("difficulty") or ""
    if _d and _d not in levels:
        levels.append(_d)
        print("  ! уровень сложности из catalog.json добавлен в список:", _d)

by_cat = defaultdict(list)
for m in models:
    by_cat[m["cat"]].append(m)
for k in by_cat:
    by_cat[k].sort(key=lambda m: m["id"])

# ---------- рубрики ----------
cat_titles = {}
used = set()
report = []
for fn in sorted(os.listdir(TEAMS_TPL)):
    if not fn.endswith(".htm"):
        continue
    cat = fn[:-4]
    doc = read(os.path.join(TEAMS_TPL, fn))

    t = re.search(r'<h1 class="page-title">.*?</span>(.*?)</h1>', doc, re.S)
    title = html.unescape(re.sub(r"<[^>]+>", "", t.group(1)).strip()) if t else cat
    cat_titles[cat] = title

    entries = by_cat.get(cat, [])
    cursor_box = [0]

    def pick(card):
        cid = re.search(r'id="m(\d+)"', card)
        num = int(cid.group(1)) if cid else None
        if num is None:
            im = re.search(r'<img[^>]+src="[^"]*?/([^/"]+)\.(?:webp|jpe?g|png)"', card)
            if im and im.group(1).isdigit():
                num = int(im.group(1))
        sm = re.search(r'open\.html\?slug=([^"&]+)', card)
        slug = sm.group(1) if sm else ""
        nm = re.search(r'<h3 class="model-title"[^>]*>(.*?)</h3>', card, re.S)
        name = html.unescape(re.sub(r"<[^>]+>", "", nm.group(1))).strip() if nm else ""
        # точное совпадение сначала
        for cand in entries:
            if cand["id"] in used:
                continue
            if num is not None and cand["num"] == num and cand["name"] == name:
                used.add(cand["id"]); return cand
            if slug and cand["slug"] == slug:
                used.add(cand["id"]); return cand
            if cand["name"] == name and not cand["slug"] and not slug:
                used.add(cand["id"]); return cand
        # затем — по порядку
        while cursor_box[0] < len(entries) and entries[cursor_box[0]]["id"] in used:
            cursor_box[0] += 1
        if cursor_box[0] < len(entries):
            cand = entries[cursor_box[0]]
            used.add(cand["id"]); cursor_box[0] += 1
            return cand
        return None

    def process(m):
        card = m.group(0)
        e = pick(card)
        if e is None:
            print("  ! нет данных каталога для карточки в", cat)
            return card
        # в онлайн-версии инструкции только в webp, поэтому пару кнопок
        # «PDF/HTML» у отдельных карточек заменяем одной «Инструкция»
        am = ACTIONS_RE.search(card)
        if am:
            hm = re.search(r'href="([^"]+)"', am.group(0))
            if hm:
                one = ('<a href="%s" target="_blank" class="btn-pdf">%s Инструкция</a>'
                       % (html.escape(hm.group(1), quote=True), PDF_SVG))
                card = card[:am.start()] + one + card[am.end():]
        # уровень сложности
        new_diff = diff_html(e["difficulty"], levels)
        if DIFF_RE.search(card):
            card = DIFF_RE.sub(lambda _m: new_diff, card, count=1)
        elif DIFF_NONE_RE.search(card):
            card = DIFF_NONE_RE.sub(lambda _m: new_diff, card, count=1)
        # нижняя строка: квадрат «Видео» слева + поле комментария справа
        b = BTN_PDF_RE.search(card)
        if b:
            card = card[:b.end()] + "\n          " + card_foot(e.get("video"), e.get("comment")) + card[b.end():]
        report.append((cat, e["num"], e["name"], bool(e.get("video")), bool(e.get("comment")), e["difficulty"]))
        return card

    doc = CARD_RE.sub(process, doc)

    # модели, добавленные в catalog.json после сборки шаблонов
    extra = [m for m in entries if m["id"] not in used]
    if extra:
        colors = re.search(r'page-head"\s+style="--g1:(#[0-9a-fA-F]{3,8});--g2:(#[0-9a-fA-F]{3,8})"', doc)
        g1, g2 = (colors.group(1), colors.group(2)) if colors else ("#8b5cf6", "#22d3ee")
        cards = "\n".join(new_card_html(m, g1, g2, levels) for m in extra)
        doc = re.sub(r'(<section class="models-grid">.*?)(\s*</section>)',
                     lambda mm: mm.group(1) + "\n" + cards + mm.group(2),
                     doc, count=1, flags=re.S)
        for m in extra:
            used.add(m["id"])
            report.append((cat, m["num"], m["name"], bool(m.get("video")), bool(m.get("comment")), m["difficulty"]))
        print("  + добавлено карточек в", cat, ":", len(extra))

    doc = doc.replace('../WeDo.htm', '../index.html')
    doc = doc.replace('<span class="badge-off">офлайн</span>', '<span class="badge-off">онлайн</span>')
    doc = add_footer_links(doc, "../")
    if "Yandex.Metrika" not in doc:
        doc = doc.replace("</head>", METRIKA + "</head>")
    write(os.path.join(ROOT, "teams", fn), doc)

# ---------- главная ----------
home = read(os.path.join(TEMPLATES, "WeDo.htm"))
home = home.replace('href="WeDo.htm"', 'href="index.html"')
home = home.replace('офлайн-версия', 'онлайн-версия')
home = home.replace('618 моделей, 23 рубрики. Работает офлайн.',
                    '618 моделей, 23 рубрики. Все инструкции открываются прямо на сайте.')
home = home.replace('<link rel="stylesheet" href="css/style.css">',
                    '<link rel="stylesheet" href="css/style.css">\n  <link rel="stylesheet" href="css/ads.css">')
home = home.replace('    <section id="catsZone">', ADS_HTML + '    <section id="catsZone">')
home = add_footer_links(home, "")
home = home.replace('<script src="js/watermark.js"></script>',
                    '<script src="js/watermark.js"></script>\n  <script src="js/ads.js"></script>')
if "Yandex.Metrika" not in home:
    home = home.replace("</head>", METRIKA + "</head>")
write(os.path.join(ROOT, "index.html"), home)

# ---------- тесты ----------
tests = read(os.path.join(TEMPLATES, "tests.htm"))
tests = tests.replace('href="WeDo.htm"', 'href="index.html"')
tests = tests.replace('офлайн-версия', 'онлайн-версия')
tests = add_footer_links(tests, "")
write(os.path.join(ROOT, "tests.htm"), tests)

# ---------- робомузыка ----------
music = read(os.path.join(TEMPLATES, "music.htm"))
music = music.replace('href="WeDo.htm"', 'href="index.html"')
music = music.replace('офлайн-версия', 'онлайн-версия')
music = music.replace('Плеер работает офлайн — музыка лежит в папке music.',
                      'Плеер работает прямо на сайте — музыка лежит в папке music.')
music = music.replace('Играет прямо с этого сайта, интернет не нужен.',
                      'Играет прямо с этого сайта.')
music = add_footer_links(music, "")
write(os.path.join(ROOT, "music.htm"), music)

# ---------- поисковый индекс ----------
index = []
for m in sorted(models, key=lambda x: x["id"]):
    if not m["name"]:
        continue
    img = m["img"]
    if img.startswith("../"):
        img = img[3:]
    # в поиске отдаём исходное расширение: main.js сам попробует .webp,
    # а при ошибке вернётся к этому файлу (как в офлайн-версии)
    if img.lower().endswith(".webp"):
        img = img[:-5] + ".jpg"
    url = "teams/%s.htm" % m["cat"]
    if m.get("num") is not None:
        url += "#m%d" % m["num"]
    index.append({
        "n": m["name"],
        "c": cat_titles.get(m["cat"], m["cat"]),
        "u": url,
        "i": img,
        "d": m["difficulty"] or "",
    })
with open(os.path.join(ROOT, "js", "search-data.js"), "w", encoding="utf-8", newline="\n") as f:
    f.write("/* Поисковый индекс каталога. Пересобирается: python tools/build_site.py */\n")
    f.write("window.WEDO_INDEX = ")
    json.dump(index, f, ensure_ascii=False, separators=(",", ":"))
    f.write(";\n")

# ---------- отчёт ----------
coms = sum(1 for r in report if r[4])
print("Готово.")
print("  рубрик:            ", len(cat_titles))
active_v = sum(1 for m in models if m.get("video") and m["video"] != "#")
placeholder_v = sum(1 for m in models if m.get("video") == "#")
print("  карточек:          ", len(report))
print("  квадратов видео:   ", len(report))
print("  из них активных:   ", active_v)
print("  без видео:         ", len(report) - active_v - placeholder_v)
print("  с комментариями:   ", coms)
print("  уровней сложности: ", levels)
print("  поисковых записей: ", len(index))
missing = [m for m in models if m["id"] not in used]
if missing:
    print("  ! не использованы записи каталога:", len(missing), [(m["cat"], m["num"], m["name"]) for m in missing[:10]])

unknown_cats = sorted(set(by_cat) - set(cat_titles))
if unknown_cats:
    print("  ! в catalog.json есть рубрики без страницы в teams/:", unknown_cats)
    print("    создайте tools/templates/teams/<рубрика>.htm или исправьте поле cat")
