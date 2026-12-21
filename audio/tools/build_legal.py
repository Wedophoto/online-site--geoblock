# -*- coding: utf-8 -*-
"""Собирает страницы «Политика конфиденциальности» и «Отказ от ответственности»
в тёмной теме офлайн-версии, сохраняя исходный текст документов.

Шаблоны исходных страниц: tools/templates/legal/*.html
Результат: privacy/index.html и disclaimer/index.html
"""
import os
import re
from lxml import html as LH

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
TPL = os.path.join(ROOT, "tools", "templates", "legal")

TOP = """<!DOCTYPE html>
<html lang="ru">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1.0">
<title>{title} — Каталог WEDO</title>
<meta name="description" content="{title} сайта www.ведо.рф.">
<link rel="icon" type="image/svg+xml" href="../css/favicon.svg">
<link rel="shortcut icon" href="../css/favicon.ico">
<link rel="stylesheet" href="../css/fonts.css">
<link rel="stylesheet" href="../css/style.css">
<link rel="stylesheet" href="../css/legal.css">
</head>
<body>

  <header class="topbar">
    <div class="topbar-in">
      <a class="back-link" href="../index.html"><svg viewBox="0 0 24 24" width="15" height="15" fill="none" stroke="currentColor" stroke-width="2.2" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg"><path d="M19 12H5"/><path d="m11 18-6-6 6-6"/></svg> На главную</a>
      <a class="brand" href="../index.html" title="На главную страницу"><img class="brand-img" src="../images/logo-red.png" alt="Каталог WEDO"><span>Каталог&nbsp;WEDO</span></a>
      <span class="badge-off">онлайн-версия</span>
    </div>
  </header>

  <main class="wrap legal">
    <div class="page-head">
      <h1 class="page-title">{title}</h1>
      <p class="legal-sub">сайта www.ведо.рф</p>
    </div>

    <article class="legal-card">
{content}
    </article>
  </main>

  <footer class="footer">
    <div class="wrap">
      <div class="footer-brick"><img class="brand-img" src="../images/logo-red.png" alt="Каталог WEDO"></div>
      <p class="footer-text">Каталог WEDO — библиотека инструкций LEGO WeDo 2.0. Все материалы предназначены
        для ознакомительных целей.</p>
      <p class="contact-email">✉&nbsp; Контакт: <a href="mailto:admwedo@mail.ru">admwedo@mail.ru</a></p>
      <div class="footer-links">
        <a class="footer-link" href="../privacy/">Политика конфиденциальности</a>
        <a class="footer-link" href="../disclaimer/">Отказ от ответственности</a>
      </div>
      <p class="footer-heart">Собрано с ❤ для юных робототехников</p>
    </div>
  </footer>

</body>
</html>
"""

FILES = [
    ("privacy.html", "Политика конфиденциальности", os.path.join(ROOT, "privacy", "index.html")),
    ("disclaimer.html", "Отказ от ответственности", os.path.join(ROOT, "disclaimer", "index.html")),
]


def inner_html(el):
    parts = []
    if el.text:
        parts.append(el.text)
    for ch in el:
        parts.append(LH.tostring(ch, encoding="unicode"))
    return "".join(parts)


for tpl_name, title, out in FILES:
    src = os.path.join(TPL, tpl_name)
    doc = LH.fromstring(open(src, "rb").read().decode("utf-8"))
    content = doc.xpath('//div[contains(@class,"content")]')[0]

    # иконки Font Awesome не нужны — офлайн-тема их не подключает
    for i in content.xpath(".//i"):
        i.drop_tree()

    body = inner_html(content)
    body = body.replace('href="/"', 'href="../index.html"')
    body = body.replace('href="/disclaimer"', 'href="../disclaimer/"')
    body = body.replace('href="/privacy"', 'href="../privacy/"')

    # аккуратные отступы внутри карточки
    body = "\n".join(("      " + line.strip()) if line.strip() else "" for line in body.splitlines())
    body = re.sub(r"\n{3,}", "\n\n", body).strip("\n")

    page = TOP.format(title=title, content=body)
    os.makedirs(os.path.dirname(out), exist_ok=True)
    with open(out, "w", encoding="utf-8", newline="\n") as f:
        f.write(page)
    print("written", out)
