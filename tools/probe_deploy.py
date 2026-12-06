import urllib.request, ssl

ctx = ssl.create_default_context()
SITE = 'https://xn--b1aec1b.xn--p1ai/'
GH = 'https://wedophoto.github.io/online-site--geoblock/'


def txt(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'})
    r = urllib.request.urlopen(req, timeout=25, context=ctx)
    return r.read().decode('utf-8', 'replace')


checks = [
    ('ХОСТИНГ js/instr-views.js', SITE + 'js/instr-views.js', ['countClick', 'compactText', 'getViews']),
    ('ХОСТИНГ js/instr-base.js', SITE + 'js/instr-base.js', ['INSTR_PAGES_BASE', 'probePages']),
    ('ХОСТИНГ teams/kosmos-4.htm', SITE + 'teams/kosmos-4.htm', ['github.io', 'raw.githubusercontent']),
    ('PAGES instructions/open.html', GH + 'instructions/open.html', ['xn--b1aec1b', 'new Image()']),
    ('PAGES js/reader.js', GH + 'js/reader.js', ['xn--b1aec1b', 'text/plain;charset=UTF-8']),
]

for label, url, marks in checks:
    try:
        t = txt(url)
        res = ', '.join('%s=%s' % (m, (m in t)) for m in marks)
        print('%-30s %s' % (label, res))
    except Exception as e:
        print('%-30s ERR %s' % (label, getattr(e, 'code', type(e).__name__)))
