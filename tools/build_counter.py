# -*- coding: utf-8 -*-
"""Генератор js/instr-map.js для онлайн-версии каталога WEDO.

Сканирует страницы рубрик teams/*.htm и строит карту соответствия
«страница.htm#mNNN» -> slug инструкции (из ссылки кнопки «Инструкция»).

Карта нужна главной странице (index.html), чтобы показать счётчик
открытий в результатах живого поиска.

Запуск из корня сайта:   python tools/build_counter.py
Запускать после tools/build_site.py, если добавлялись новые модели.
"""
import os
import re
import sys

try:
    sys.stdout.reconfigure(encoding="utf-8")
except Exception:
    pass

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TEAMS = os.path.join(ROOT, "teams")
OUT = os.path.join(ROOT, "js", "instr-map.js")

CARD_RE = re.compile(r'<article class="model-card"[^>]*\bid="([^"]+)"', re.I)
SLUG_RE = re.compile(r'open\.html\?slug=([^"&]+)')
# id вида m40w (число + суффикс): поисковая ссылка ведёт на #m40,
# поэтому для таких карточек добавляем числовой псевдоним
NUM_ALIAS_RE = re.compile(r'^m(\d+)[A-Za-z]')


def read(p):
    with open(p, encoding="utf-8") as f:
        return f.read()


def main():
    mapping = {}
    for fn in sorted(os.listdir(TEAMS)):
        if not fn.endswith(".htm"):
            continue
        doc = read(os.path.join(TEAMS, fn))
        # каждая карточка: от её <article id=...> до следующего <article
        cards = re.split(r'(?=<article class="model-card")', doc)
        for chunk in cards[1:]:
            cm = CARD_RE.match(chunk)
            if not cm:
                continue
            sm = SLUG_RE.search(chunk)
            if not sm:
                continue
            key = "%s#%s" % (fn, cm.group(1))
            mapping[key] = sm.group(1)
            am = NUM_ALIAS_RE.match(cm.group(1))
            if am:
                alias = "%s#m%s" % (fn, am.group(1))
                mapping.setdefault(alias, sm.group(1))

    lines = [
        "/* Карта соответствия якорей карточек и slug инструкций.",
        "   Нужна для показа счётчика открытий в результатах поиска (index.html).",
        "   Пересоздаётся скриптом tools/build_counter.py при добавлении моделей. */",
        "window.WEDO_SLUG_MAP = {",
    ]
    keys = sorted(mapping)
    for i, k in enumerate(keys):
        comma = "," if i < len(keys) - 1 else ""
        lines.append('  "%s":"%s"%s' % (k, mapping[k], comma))
    lines.append("};")
    with open(OUT, "w", encoding="utf-8", newline="\n") as f:
        f.write("\n".join(lines) + "\n")
    print("Готово: js/instr-map.js, записей:", len(mapping))


if __name__ == "__main__":
    main()
