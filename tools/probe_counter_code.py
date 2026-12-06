import urllib.request, ssl, re

ctx = ssl.create_default_context()
GH = 'https://wedophoto.github.io/online-site--geoblock/'


def txt(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'})
    return urllib.request.urlopen(req, timeout=25, context=ctx).read().decode('utf-8', 'replace')


o = txt(GH + 'instructions/open.html')
m = re.search(r"window\.__apiBase\s*=\s*'([^']*)'", o)
print('__apiBase на Pages:', repr(m.group(1) if m else None))

i = o.find('action=view')
print('\n--- фрагмент счётчика в open.html (Pages) ---')
print(o[max(0, i - 700):i + 500] if i >= 0 else 'НЕ НАЙДЕН БЛОК action=view')

r = txt(GH + 'js/reader.js')
j = r.find("action=view")
print('\n--- фрагмент счётчика в reader.js (Pages) ---')
print(r[max(0, j - 400):j + 400] if j >= 0 else 'НЕ НАЙДЕН')
