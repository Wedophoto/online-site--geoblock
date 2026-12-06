import urllib.request, ssl, re, json

ctx = ssl.create_default_context()
BASE = 'https://wedophoto.github.io/online-site--geoblock/'


def fetch(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'})
    r = urllib.request.urlopen(req, timeout=25, context=ctx)
    return r, r.read().decode('utf-8', 'replace')


for path in ['instructions/open.html', 'js/reader.js', 'instructions/dzhip-2/index.html']:
    try:
        r, t = fetch(BASE + path)
        m = re.search(r"window\.__apiBase\s*=\s*'([^']*)'", t)
        print('%-38s status=%s len=%d' % (path, r.status, len(t)))
        print('   __apiBase:', m.group(1) if m else '—')
        print('   xn--b1aec1b:', ('xn--b1aec1b' in t), '| new Image():', ('new Image()' in t),
              '| text/plain:', ('text/plain;charset=UTF-8' in t), '| data-base:', ('data-base' in t))
        print('   cache-control:', r.headers.get('Cache-Control'), '| age:', r.headers.get('Age'))
    except Exception as e:
        print(path, 'ERR', getattr(e, 'code', type(e).__name__))
