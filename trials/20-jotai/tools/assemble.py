#!/usr/bin/env python3
"""固定した台帳に L2 の 3 回分の結果を当てはめ、ledger-final.tsv を作る。"""
import csv, sys
R = 'rounds/'
def rows(p, header=True, cols=None):
    with open(p, encoding='utf-8') as f:
        rd = list(csv.reader(f, delimiter='\t', quoting=csv.QUOTE_NONE))
    if header:
        h, body = rd[0], rd[1:]
    else:
        h, body = cols, rd
    return h, [dict(zip(h, r)) for r in body if r and r[0]]
H, fixed = rows('ledger-before-collation.tsv')
res = {r['id']: r for r in rows(R + 'L2-r1-results.tsv')[1]}
for p in ['L2-r2-changes.tsv', 'L2-r3-changes.tsv']:
    for r in rows(R + p)[1]:
        assert r['id'] in res, r['id']
        res[r['id']] = {k: r[k] for k in ['id', '判定', '確かめ方', '観測', '項目', '重さ', '見逃した理由']}
assert set(res) == {r['id'] for r in fixed}, 'id mismatch'
out = []
for r in fixed:
    m = res[r['id']]
    for k in ['判定', '確かめ方', '観測', '項目', '重さ', '見逃した理由']:
        r[k] = m.get(k, '')
    out.append(r)
for p, hdr in [('L2-r1-added.tsv', True), ('L2-r2-added.tsv', False), ('L2-r3-added.tsv', False)]:
    out += rows(R + p, hdr, H)[1]
with open('ledger-final.tsv', 'w', encoding='utf-8', newline='') as f:
    w = csv.writer(f, delimiter='\t', quoting=csv.QUOTE_NONE, escapechar='\\', lineterminator='\n')
    w.writerow(H)
    for r in out:
        w.writerow([r.get(k, '') for k in H])
print(len(out), 'rows')
