"""PDF-инструкция → папка со WebP-страницами + страница-читалка.

    python tools/pdf_to_webp.py                        # все instructions/*.pdf
    python tools/pdf_to_webp.py foo.pdf                # один файл
    python tools/pdf_to_webp.py --force foo.pdf        # перезаписать
    python tools/pdf_to_webp.py --title "Название" foo.pdf

Результат: instructions/<slug>/001.webp … и instructions/<slug>/index.html
Требуется PyMuPDF (`pip install pymupdf`) и Pillow с поддержкой WebP.
"""
import io
import os
import sys

import pymupdf
from PIL import Image

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
from reader_template import build_html

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
INS = os.path.join(ROOT, "instructions")

QUALITY = 86      # качество WebP
METHOD = 4        # скорость/качество кодировщика libwebp (0–6)
MAX_DPI = 160     # не рендерить плотнее исходных картинок
MIN_DPI = 96
VECTOR_DPI = 144  # страницы без растровых картинок


def page_dpi(page):
    pw = page.rect.width or 1
    maxw = max((i[2] for i in page.get_images(full=True)), default=0)
    if not maxw:
        return VECTOR_DPI
    return int(round(max(MIN_DPI, min(MAX_DPI, 72.0 * maxw / pw))))


def convert(pdf_path, force=False, title=None):
    slug = os.path.splitext(os.path.basename(pdf_path))[0]
    dst = os.path.join(INS, slug)
    if os.path.isdir(dst) and any(f.endswith(".webp") for f in os.listdir(dst)) and not force:
        print("пропуск (уже сконвертировано):", slug)
        return

    if not title:
        title = slug.replace("-", " ").replace("_", " ")
        title = title[0].upper() + title[1:]
    os.makedirs(dst, exist_ok=True)

    doc = pymupdf.open(pdf_path)
    pages = []
    for pno in range(doc.page_count):
        name = "%03d.webp" % (pno + 1)
        pix = doc[pno].get_pixmap(dpi=page_dpi(doc[pno]))
        img = Image.frombytes("RGB", (pix.width, pix.height), pix.samples)
        buf = io.BytesIO()
        img.save(buf, format="WEBP", quality=QUALITY, method=METHOD)
        with open(os.path.join(dst, name), "wb") as fh:
            fh.write(buf.getvalue())
        pages.append((name, pix.width, pix.height))
    doc.close()

    with open(os.path.join(dst, "index.html"), "w", encoding="utf-8", newline="\n") as fh:
        fh.write(build_html(title, pages))
    print("%-40s %3d стр. -> %s" % (slug, len(pages), title))


def main(argv):
    force = "--force" in argv
    title = None
    rest = []
    i = 0
    while i < len(argv):
        a = argv[i]
        if a == "--title" and i + 1 < len(argv):
            title = argv[i + 1]
            i += 2
            continue
        if not a.startswith("--"):
            rest.append(a)
        i += 1

    if rest:
        targets = [n if os.path.isabs(n) else os.path.join(INS, n) for n in rest]
    else:
        targets = sorted(os.path.join(INS, f) for f in os.listdir(INS) if f.lower().endswith(".pdf"))
    for t in targets:
        convert(t, force=force, title=title)
    print("готово:", len(targets))


if __name__ == "__main__":
    main(sys.argv[1:])
