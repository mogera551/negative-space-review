# 群を明かして、J の判定を群ごとに数える。使い方: python3 tally.py key.json judgments.tsv
import csv, json, sys, collections
key = {k['blind']: k for k in json.load(open(sys.argv[1], encoding='utf-8'))}
rows = list(csv.reader(open(sys.argv[2], encoding='utf-8'), delimiter='\t'))[1:]
rank = {'高': 3, '中': 2, '低': 1, '-': 0}
per = collections.Counter()
G = {}
for r in rows:
    jid, val, kind, sev, g, wait = r[:6]
    arm = key[jid]['arm']
    per[(arm, val)] += 1
    if val not in ('妥当', '一部妥当'):
        continue
    v = G.setdefault(g, dict(arms=set(), sev=0, wait=False, kinds=set()))
    v['arms'].add(arm); v['sev'] = max(v['sev'], rank.get(sev, 0)); v['kinds'].add(kind)
    v['wait'] |= ('はい' in wait)
print('## 指摘の妥当性(群ごと)')
for arm in ('L', 'R'):
    n = sum(c for (a, _), c in per.items() if a == arm)
    print(arm, n, '件:', '、'.join(f'{val} {c}' for (a, val), c in sorted(per.items()) if a == arm))
print()
print(f'## 妥当な問題(グループ) {len(G)} 件')
def line(name, f):
    sel = [v for v in G.values() if f(v)]
    L = sum('L' in v['arms'] for v in sel); R = sum('R' in v['arms'] for v in sel)
    both = sum(v['arms'] == {'L', 'R'} for v in sel)
    print(f'| {name} | {len(sel)} | {L} | {R} | {both} | {L-both} | {R-both} |')
print('| 区分 | 和 | L | R | 両方 | L だけ | R だけ |')
print('|---|---|---|---|---|---|---|')
line('すべて', lambda v: True)
line('中以上', lambda v: v['sev'] >= 2)
line('高', lambda v: v['sev'] >= 3)
line('待ち・応答なし・重なり', lambda v: v['wait'])
line('種類に「文書が決めていない」を含む', lambda v: '文書が決めていない' in v['kinds'])
line('種類に実装の誤りか文書と実装の違いを含む', lambda v: bool(v['kinds'] & {'実装の誤り', '文書と実装の違い'}))
line('種類に「文書どうしの矛盾」を含む', lambda v: '文書どうしの矛盾' in v['kinds'])
print()
print('## グループごと(群、重さ、待ち)')
for g in sorted(G):
    v = G[g]; print(g, '+'.join(sorted(v['arms'])), {3: '高', 2: '中', 1: '低'}[v['sev']], '待ち' if v['wait'] else '')
