import io
import json
import re
import ssl
import urllib.parse
import urllib.request

CTX = ssl.create_default_context()
SITE = 'https://xn--b1aec1b.xn--p1ai/'
API = SITE + 'api/api.php'


def txt(u):
    req = urllib.request.Request(u, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'})
    return urllib.request.urlopen(req, timeout=30, context=CTX).read().decode('utf-8', 'replace')


for page in ['teams/zhivotnye-6.htm', 'teams/mehanizmy-9.htm', 'teams/avtomobili-mototsikly-2.htm', 'index.html']:
    try:
        html = txt(SITE + page)
        slugs = []
        seen = set()
        for m in re.finditer(r'[?&]slug=([^&#"\']+)', html):
            s = urllib.parse.unquote(m.group(1)).strip().lower()
            if s and s not in seen:
                seen.add(s)
                slugs.append(s)
        if not slugs:
            print('%-38s ссылок с slug нет' % page)
            continue
        url = API + '?action=getViews&slugs=' + urllib.parse.quote(','.join(slugs))
        print('%-38s карточек=%-4d длина URL=%d' % (page, len(slugs), len(url)))
        req = urllib.request.Request(url, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'})
        r = urllib.request.urlopen(req, timeout=30, context=CTX)
        data = json.loads(r.read().decode())
        got = data.get('views', {})
        print('    status=%s | вернулось значений: %d из %d' % (r.status, len(got), len(slugs)))
        miss = [s for s in slugs if s not in got]
        print('    пропущено ключей:', len(miss), miss[:3])
    except Exception as e:
        code = getattr(e, 'code', None)
        print('%-38s ERR %s %s' % (page, code or type(e).__name__, str(e)[:80]))
