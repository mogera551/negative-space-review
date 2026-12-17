#!/usr/bin/env python3
"""L2 の 3 回の報告と最終の台帳から items.md と questions.md を作る。"""
import re, collections
B = 'D:/git/negative-space-review/work/spinel/'
reps = [open(B + f'rounds/L2-r{n}-report.md', encoding='utf-8').read() for n in (1, 2, 3)]
titles = {}
for t in reps:
    for m in re.finditer(r'^### F-\d+ (.*)[(（](I-\d+)[)）]\s*$', t, re.M):
        titles[m.group(2)] = m.group(1).strip()
rows = [l.split('\t') for l in open(B + 'ledger-final.tsv', encoding='utf-8').read().splitlines()]
h = rows[0]; ix = {k: i for i, k in enumerate(h)}
per = collections.defaultdict(list); sev = collections.defaultdict(set)
for r in rows[1:]:
    for it in re.split(r'[、, ]+', r[ix['項目']].strip()):
        if it:
            per[it].append((r[0], r[ix['判定']])); sev[it].add(r[ix['重さ']])
order = sorted(titles, key=lambda s: int(s[2:]))
out = ['# 項目(L2 が付けた重さ)', '', '重さは L2 が criteria.md で付けたものです。J の重さは control/control-tally.txt にあります。', '',
       '| 項目 | 題 | 重さ | 行(判定) |', '|---|---|---|---|']
cnt = collections.Counter()
for it in order:
    s = '・'.join(sorted(x for x in sev[it] if x)) or '(行なし)'
    cnt[s] += 1
    rs = '、'.join(f'{i}({v})' for i, v in per[it])
    out.append(f'| {it} | {titles[it]} | {s} | {rs} |')
open(B + 'items.md', 'w', encoding='utf-8', newline='\n').write('\n'.join(out) + '\n')
print(len(order), dict(cnt), [it for it in per if it not in titles])
q = ['# 人間への質問(L2 が書いたもの)', '', '決定はまだありません。L2 の 3 回の報告から、そのまま写しました。', '']
for n, t in enumerate(reps, 1):
    m = re.search(r'^## 人間への質問.*?\n(.*?)(?=^## )', t, re.M | re.S)
    q += [f'## 第 {n} 回', '', m.group(1).strip(), '']
open(B + 'questions.md', 'w', encoding='utf-8', newline='\n').write('\n'.join(q))
print(sum(1 for l in q for _ in re.finditer(r'^- Q-\d+', l, re.M)))
