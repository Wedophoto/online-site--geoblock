import json
import subprocess
import time
import urllib.request
import ssl

CTX = ssl.create_default_context()
API = 'https://xn--b1aec1b.xn--p1ai/api/api.php'
PAGE = 'https://wedophoto.github.io/online-site--geoblock/instructions/open.html?slug=zauropod-60'

BROWSERS = [
    r'C:\Program Files\Google\Chrome\Application\chrome.exe',
    r'C:\Program Files (x86)\Microsoft\Edge\Application\msedge.exe',
]


def views(slug):
    req = urllib.request.Request(API + '?action=getViews&slugs=' + slug,
                                 headers={'User-Agent': 'x', 'Cache-Control': 'no-cache'})
    return json.loads(urllib.request.urlopen(req, timeout=25, context=CTX).read())['views'][slug]


for exe in BROWSERS:
    before = views('zauropod-60')
    profile = r'C:\Users\SUN\AppData\Local\Temp\ctest-' + exe.split('\\')[-1].split('.')[0]
    cmd = [exe, '--headless=new', '--no-sandbox', '--disable-gpu', '--disable-dev-shm-usage',
           '--no-first-run', '--no-default-browser-check', '--user-data-dir=' + profile,
           '--virtual-time-budget=9000', '--dump-dom', PAGE]
    print('\n===', exe.split('\\')[-1], '| до:', before)
    try:
        out = subprocess.run(cmd, capture_output=True, timeout=120)
        err = out.stderr.decode('utf-8', 'replace')[-400:]
        print('   exit:', out.returncode, '| dom:', len(out.stdout), '| stderr tail:', err.replace('\n', ' ')[:220])
    except Exception as e:
        print('   ERR', e)
    time.sleep(2)
    after = views('zauropod-60')
    print('   после:', after, '| прирост:', after - before)
