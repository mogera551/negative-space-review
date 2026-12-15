import csv, sys
sys.path.insert(0, '/home/user/arms16/L2/work')
from items import ITEMS
from verdicts import V, X
HITS = {'食い違い', '文書内の食い違い', '未決'}
ALLOWED_J = {'文書どおり','実装だけ','未決','食い違い','文書内の食い違い','ほかの文書だけ','検査なし','見ていない'}
ALLOWED_H = {'動かした','読んだだけ','見ていない'}
rows = [l.rstrip('\n').split('\t') for l in open('/home/user/arms16/L2/in/ledger-before-collation.tsv', encoding='utf-8')]
head, body = rows[0], rows[1:]
ids = [r[0] for r in body]
missing = [i for i in ids if i not in V]; extra = [k for k in V if k not in ids]
assert not missing and not extra, (missing, extra)
out = [head]
def fill(r, j, h, obs, item):
    assert j in ALLOWED_J and h in ALLOWED_H, (r[0], j, h)
    w = ITEMS[item][0] if item else ''
    miss = ITEMS[item][2] if (item and j in HITS) else ''
    if j in HITS: assert item, r[0]
    r = r + [''] * (15 - len(r))
    r[9], r[10], r[11], r[12], r[13], r[14] = j, h, obs, item, w, miss
    for c in r: assert '\t' not in c and '\n' not in c
    return r
for r in body:
    out.append(fill(r, *V[r[0]]))
for x in X:
    base = list(x[:9]); base[6:6] = ['']  # 根拠の場所 empty
    base = [x[0], x[1], x[2], x[3], x[4], x[5], '', x[6], x[7]]
    out.append(fill(base, x[8], x[9], x[10], x[11]))
with open('/home/user/arms16/L2/ledger-final.tsv', 'w', encoding='utf-8', newline='') as f:
    for r in out: f.write('\t'.join(r) + '\n')
print(len(out) - 1)
