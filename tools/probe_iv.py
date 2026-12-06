import re
import ssl
import urllib.request

CTX = ssl.create_default_context()
U = 'https://xn--b1aec1b.xn--p1ai/js/instr-views.js'

req = urllib.request.Request(U, headers={'User-Agent': 'Mozilla/5.0', 'Cache-Control': 'no-cache'})
t = urllib.request.urlopen(req, timeout=25, context=CTX).read().decode('utf-8', 'replace')

print('размер:', len(t))
print('есть countClick :', 'countClick' in t)
print('есть compactText:', 'compactText' in t)

i = t.find('function mergeViews')
print('\n--- mergeViews на хостинге ---')
print(t[i:i + 700] if i >= 0 else 'не найдено')

j = t.find('function sync')
print('\n--- sync на хостинге ---')
print(t[j:j + 600] if j >= 0 else 'не найдено')
