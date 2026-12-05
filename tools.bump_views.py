import io, json, random

random.seed(20261203)

cat = json.load(io.open('data/catalog.json', encoding='utf-8'))
vs = json.load(io.open('data/views.json', encoding='utf-8'))
m = vs.get('views', {})
if not isinstance(m, dict):
    m = {}

slugs = [x.get('slug') for x in cat if isinstance(x, dict) and x.get('slug')]
keys = set(m) | set(slugs)

bump = {}
small = []
for k in keys:
    v = m.get(k, 0)
    try:
        v = int(v)
    except Exception:
        v = 0
    if v >= 1:
        bump[k] = v + random.randint(1001, 9000)
    else:
        small.append(k)

mb = min(bump.values()) if bump else 0
cap = max(5, min(mb - 1, 400))
small_out = {}
for k in small:
    small_out[k] = random.randint(5, cap)

result = {'views': dict(sorted({**bump, **small_out}.items()))}

with io.open('data/views.json', 'w', encoding='utf-8') as f:
    json.dump(result, f, ensure_ascii=False, indent=2)
    f.write('\n')

print('bumped:', len(bump), '| zero-class:', len(small_out), '| min bumped value:', mb, '| zero cap:', cap)
print('sample bumped:', dict(list(bump.items())[:3]))
print('sample small:', dict(list(small_out.items())[:3]))