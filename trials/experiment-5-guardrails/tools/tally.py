#!/usr/bin/env python3
"""試験 5 の集計。使い方: python -I tools/tally.py [--open]
--open を付けないときは、記号(X、Y、Z と k)のまま数える。--open で群の対応を開く。"""
import csv, collections, json, os, re, sys
W = os.path.dirname(os.path.dirname(os.path.abspath(__file__))); os.chdir(W)
OPEN = '--open' in sys.argv
VER = ['文書どおり', '食い違い', '文書内の食い違い', '実装だけ', '未決', '確かめられない']
HIT = {'食い違い', '文書内の食い違い', '未決'}
mm = list(csv.DictReader(open('measure-map.tsv', encoding='utf-8'), delimiter='\t'))
lab = {(r['題材'], r['記号']): (r['群'] if OPEN else r['記号']) for r in mm}
kname = {r['k']: (f"{r['題材']}-{r['群']}" if OPEN else r['k']) for r in mm}
out = []
def p(*a): out.append(' '.join(str(x) for x in a))

def m1(b):
    probes = [r['id'] for r in csv.DictReader(open(f'probes/{b}.tsv', encoding='utf-8'), delimiter='\t')]
    final = {}; extra = collections.Counter()
    for who in ('opus', 'sonnet'):
        d = {}
        for r in csv.DictReader(open(f'agents/M1-{b}-{who}/verdicts.tsv', encoding='utf-8'), delimiter='\t'):
            if r['判定'] in VER and r['部品'] in ('X', 'Y', 'Z') and r['問い'] in probes:
                d[(r['問い'], r['部品'])] = r['判定']
            else: extra[who] += 1
        final[who] = d
    obs = {}
    for l in 'XYZ':
        for r in csv.DictReader(open(f'm1out/{b}-{l}.observations.tsv', encoding='utf-8'), delimiter='\t'):
            if r['上限までに終わったか'].startswith('いいえ'): obs[(r['問い'], l)] = True
    excl = {q for q in probes for l in 'XYZ' for who in final if final[who].get((q, l)) == '確かめられない'}
    miss = {who: [(q, l) for q in probes for l in 'XYZ' if (q, l) not in final[who]] for who in final}
    den = len(probes) - len(excl)
    p(f'## M1 題材 {b}: 問い {len(probes)}、外した問い {len(excl)}、分母 {den}。判定でない行 {dict(extra)}、抜けた組 {{k: len(v) for k, v in miss.items()}}'.replace('{k: len(v) for k, v in miss.items()}', str({k: len(v) for k, v in miss.items()})))
    for l in 'XYZ':
        agree = collections.Counter(); per = {}
        bothhit = 0; nonstop = 0
        for q in probes:
            if q in excl: continue
            vo, vs = final['opus'].get((q, l)), final['sonnet'].get((q, l))
            if vo == vs: agree[vo] += 1
            if vo in HIT and vs in HIT: bothhit += 1
            if vo == vs and vo == '未決' and obs.get((q, l)): nonstop += 1
        for who in final:
            per[who] = collections.Counter(final[who].get((q, l)) for q in probes if q not in excl)
        hits = sum(agree[v] for v in HIT)
        p(f'  {lab[(b, l)]}: 一致した当たり {hits}/{den}({hits/den:.0%})、2 人とも当たり {bothhit}、一致 {sum(agree.values())}/{den}、一致の内訳 {dict(agree)}、未決のうち上限まで終わらない {nonstop}')
        for who in per: p(f'      {who}: {dict(per[who])}')

def j(b):
    key = {it['blind']: it for it in json.load(open(f'blind/key-{b}.json', encoding='utf-8'))}
    rows = list(csv.DictReader(open(f'agents/J-{b}/judgments.tsv', encoding='utf-8'), delimiter='\t'))
    p(f'## J 題材 {b}: 判定 {len(rows)} 件(指摘 {len(key)} 件)')
    for l in 'XYZ':
        rs = [r for r in rows if r['J番号'] in key and key[r['J番号']]['部品'] == l]
        val = collections.Counter(r['妥当性'] for r in rs)
        groups = collections.defaultdict(list)
        for r in rs: groups[r['グループ']].append(r)
        def ok(g): return any(x['妥当性'] in ('妥当', '一部妥当') for x in g)
        def sev(g):
            s = [x['重さ'] for x in g if x['妥当性'] in ('妥当', '一部妥当')]
            return '高' if '高' in s else '中' if '中' in s else '低' if '低' in s else '-'
        vg = {k: g for k, g in groups.items() if ok(g)}
        byarm = {a: {k for k, g in vg.items() if any(key[x['J番号']]['arm'] == a and x['妥当性'] in ('妥当', '一部妥当') for x in g)} for a in 'LR'}
        sv = collections.Counter(sev(g) for g in vg.values())
        nR = sum(1 for x in rs if key[x['J番号']]['arm'] == 'R'); nL = len(rs) - nR
        p(f"  {lab[(b, l)]}: 指摘 {len(rs)}(L2 {nL}、R {nR})、妥当性 {dict(val)}、問題と認めたグループ {len(vg)}(高 {sv['高']}、中 {sv['中']}、低 {sv['低']})、R を含む {len(byarm['R'])}、L2 を含む {len(byarm['L'])}、両方 {len(byarm['R'] & byarm['L'])}")

for b in 'AB': m1(b)
for b in 'AB': j(b)
print('\n'.join(out))
