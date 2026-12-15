# -*- coding: utf-8 -*-
# 固定した台帳を読み、判定の列を埋め、照合で足した行(X-n)を後ろに付けて ledger-final.tsv を書く。
import csv, sys, collections, hashlib
sys.path.insert(0, '.')
from judgments_part3 import J, X
IN = '/home/user/arms/L2/in/ledger-before-collation.tsv'
OUT = '/home/user/arms/L2/ledger-final.tsv'
rows = list(csv.reader(open(IN, encoding='utf-8'), delimiter='\t'))
head, body = rows[0], rows[1:]
idx = {h: i for i, h in enumerate(head)}
FILL = ['判定', '確かめ方', '観測', '項目', '重さ', '見逃した理由']
HITS = {'食い違い', '文書内の食い違い', '未決'}
out = [head]
fixed_ids = []
for r in body:
    r = r + [''] * (len(head) - len(r))
    i = r[0]; fixed_ids.append(i)
    if i not in J: sys.exit('判定が無い: ' + i)
    for k, v in zip(FILL, J[i]):
        if r[idx[k]] not in ('', v): sys.exit(f'入力の列 {k} が空でない: {i}')
        r[idx[k]] = v
    out.append(r)
for i, meta in X.items():
    r = [''] * len(head); r[0] = i
    for k, v in meta.items(): r[idx[k]] = v
    for k, v in zip(FILL, J[i]): r[idx[k]] = v
    out.append(r)
extra = set(J) - set(fixed_ids) - set(X)
if extra: sys.exit('台帳に無い id の判定: ' + ','.join(sorted(extra)))
for r in out[1:]:
    v = r[idx['判定']]
    if v in HITS and not r[idx['見逃した理由']]: sys.exit('見逃した理由が無い: ' + r[0])
    if v in HITS and not r[idx['項目']]: sys.exit('項目が無い: ' + r[0])
    if '\t' in ''.join(r) or '\n' in ''.join(r): sys.exit('タブか改行が入っている: ' + r[0])
with open(OUT, 'w', encoding='utf-8', newline='') as f:
    csv.writer(f, delimiter='\t', lineterminator='\n', quoting=csv.QUOTE_MINIMAL).writerows(out)
# 固定した列が変わっていないか
fin = list(csv.reader(open(OUT, encoding='utf-8'), delimiter='\t'))
keep = [h for h in head if h not in FILL]
for a, b in zip(body, fin[1:len(body)+1]):
    for k in keep:
        if (a + [''] * len(head))[idx[k]] != b[idx[k]]: sys.exit('固定した列が変わった: ' + a[0] + ' ' + k)
print('入力の sha256', hashlib.sha256(open(IN, 'rb').read()).hexdigest())
print('出力の sha256', hashlib.sha256(open(OUT, 'rb').read()).hexdigest())
def count(rs, label):
    c = collections.Counter(r[idx['判定']] for r in rs)
    hw = collections.Counter(r[idx['確かめ方']] for r in rs)
    n = len(rs); hits = sum(c[h] for h in HITS)
    print(f'== {label}: {n} 行')
    for k in ['文書どおり','実装だけ','未決','食い違い','文書内の食い違い','ほかの文書だけ','検査なし','見ていない']:
        print(f'  {k}: {c[k]} 行 ({c[k]*100/n:.0f}%)')
    print(f'  当たり(食い違い+文書内の食い違い+未決): {hits} 行中 / {n} 行 ({hits*100/n:.0f}%)')
    print('  確かめ方:', dict(hw))
fixed = fin[1:len(body)+1]; added = fin[len(body)+1:]
count(fixed, '固定した行'); count(added, '実装から(照合で追加)')
# 出どころごとの当たり
print('== 出どころごと(固定した行)')
by = collections.defaultdict(collections.Counter)
for r in fixed: by[r[idx['出どころ']]][r[idx['判定']]] += 1
for s, c in by.items():
    n = sum(c.values()); h = sum(c[k] for k in HITS)
    ran = sum(1 for r in fixed if r[idx['出どころ']] == s and r[idx['確かめ方']] == '動かした')
    print(f'  {s}: {n} 行、当たり {h} 行 ({h*100/n:.0f}%)、動かした {ran} 行', dict(c))
# 初期分類と最終の判定
print('== 初期分類 × 判定(固定した行)')
ct = collections.Counter((r[idx['初期分類']], r[idx['判定']]) for r in fixed)
for k, v in sorted(ct.items()): print('  ', k, v)
# 項目と重さ
items = collections.defaultdict(set); wt = {}
for r in fin[1:]:
    if r[idx['項目']]:
        items[r[idx['項目']]].add(r[0])
        w = r[idx['重さ']]
        if r[idx['項目']] in wt and wt[r[idx['項目']]] != w: sys.exit('同じ項目で重さが違う: ' + r[idx['項目']])
        wt[r[idx['項目']]] = w
print('== 項目', len(items), '件', collections.Counter(wt.values()))
for k in sorted(items, key=lambda s: int(s[2:])): print('  ', k, wt[k], ','.join(sorted(items[k])))
