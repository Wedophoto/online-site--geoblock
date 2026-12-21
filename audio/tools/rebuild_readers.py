"""Перегенерировать страницы-читалки instructions/<slug>/index.html.

    python tools/rebuild_readers.py

Картинки не трогает — только HTML (по шаблону tools/reader_template.py).
Название берётся из прежнего <title> страницы.
"""
import os
import re
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))

from reader_template import build_html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INS = os.path.join(ROOT, "instructions")


def title_from(path, slug):
    if os.path.exists(path):
        t = open(path, encoding="utf-8").read()
        m = re.search(r"<title>(.*?)</title>", t, re.S)
        if m:
            name = re.split(r"\s+—\s+", m.group(1))[0].strip()
            if name:
                return name
    return slug.replace("-", " ").replace("_", " ")


def main():
    changed = 0
    for slug in sorted(os.listdir(INS)):
        folder = os.path.join(INS, slug)
        if not os.path.isdir(folder) or slug == "images":
            continue
        pages = sorted(f for f in os.listdir(folder) if f.endswith(".webp"))
        if not pages:
            print("skip (нет страниц):", slug)
            continue
        index_path = os.path.join(folder, "index.html")
        title = title_from(index_path, slug)
        html = build_html(title, len(pages))
        open(index_path, "w", encoding="utf-8", newline="\n").write(html)
        changed += 1
    print("обновлено страниц-читалок:", changed)


if __name__ == "__main__":
    main()
