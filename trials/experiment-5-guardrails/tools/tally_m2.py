#!/usr/bin/env python3
"""M2(手法の台帳)の集計を群ごとに並べる。使い方: python -I tools/tally_m2.py"""
import csv, collections, os
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(W)
HIT = {'食い違い', '文書内の食い違い', '未決'}
ORDER = ['文書どおり', '実装だけ', '未決', '食い違い', '文書内の食い違い', 'ほかの文書だけ', '検査なし']
mm = {r['k']: r for r in csv.DictReader(open('measure-map.tsv', encoding='utf-8'), delimiter='\t')}
def rd(p): return list(csv.DictReader(open(p, encoding='utf-8'), delimiter='\t'))
print('題材\t群\tk\t固定した行\t初期:黙っている\t' + '\t'.join(ORDER) + '\t判定なし\t当たり\t足した行\t足した当たり\t足した行の出どころ\t出どころ別の当たり(固定した行)')
for k in sorted(mm, key=lambda k: (mm[k]['題材'], mm[k]['群'])):
    before = {r['id']: r for r in rd(f'ledgers/{k}-before-collation.tsv')}
    res = {r['id']: r for r in rd(f'ledgers/{k}-result.tsv')}
    add = rd(f'ledgers/{k}-added.tsv')
    ids = [i for i in before if not i.startswith('R-')]
    c = collections.Counter(res.get(i, {}).get('判定', '') for i in ids)
    silent = sum(1 for i in ids if before[i]['初期分類'] == '黙っている')
    hits = sum(c[v] for v in HIT)
    src = collections.defaultdict(lambda: [0, 0])
    for i in ids:
        s = src[before[i]['出どころ']]; s[0] += 1; s[1] += res.get(i, {}).get('判定') in HIT
    ah = sum(1 for r in add if r['判定'] in HIT)
    asrc = collections.Counter(r['出どころ'] for r in add)
    other = sum(v for x, v in c.items() if x not in ORDER)
    print('\t'.join(map(str, [mm[k]['題材'], mm[k]['群'], k, len(ids), f'{silent}({silent/len(ids):.0%})'] + [c[v] for v in ORDER] + [other, f'{hits}({hits/len(ids):.1%})', len(add), ah, dict(asrc), {s: f'{v[1]}/{v[0]}' for s, v in src.items()}])))
