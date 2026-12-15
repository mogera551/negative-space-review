# 伏せた項目を外して trials/17-remix を組み立てる。元は /home/user/arms17。
import csv, json, os, re, shutil, sys
A = '/home/user/arms17'; T = sys.argv[1]
NOTE = '(伏せた項目のため外しました。扱いが決まるまで中身を書きません)'
W_L = {'F-1', 'F-2', 'F-27', 'F-29'}
W_R = {'F-01', 'F-02', 'F-03', 'F-04', 'F-08', 'F-11'}
W_ROWS = {'X-01', 'S-08', 'S-10', 'X-05', 'P-05', 'W-29', 'C-06'}
W_G = {'G-11', 'G-21', 'G-32', 'G-33', 'G-34', 'G-37', 'G-39'}
key = json.load(open(f'{A}/blind/key.json'))
W_J = {k['jid'] for k in key if (k['arm'] == 'L' and k['id'] in W_L) or (k['arm'] == 'R' and k['id'] in W_R)}
def blocks(txt):  # '### ' で分ける
    parts = re.split(r'(?m)^(?=#{2,3} )', txt); return parts
def redact_findings(src, dst, ids, vuln_head):
    out = []
    for b in blocks(open(src, encoding='utf-8').read()):
        m = re.match(r'### (\S+) ', b)
        if m and m.group(1) in ids:
            out.append(f'### {m.group(1)} {NOTE}\n\n')
        elif b.startswith('## ') and vuln_head in b.split('\n')[0]:
            out.append(b.split('\n')[0] + '\n\n' + NOTE + ' 伏せていない項目は下の一覧にあります。\n\n---\n\n')
        else:
            out.append(b)
    open(dst, 'w', encoding='utf-8').write(''.join(out))
def copy_probes(src, dst, withheld):
    os.makedirs(dst, exist_ok=True); stems = {re.match(r'(p\d+[a-z]?)', os.path.basename(f)).group(1) for f in withheld}
    n = 0
    for f in sorted(os.listdir(src)):
        p = os.path.join(src, f)
        if os.path.islink(p) or os.path.isdir(p) or f.endswith('.bin'): continue
        m = re.match(r'(p\d+[a-z]?)', f)
        if m and m.group(1) in stems: n += 1; continue
        shutil.copy(p, dst)
    return n
wl = [l.split()[1] for l in open('/tmp/withheld-probes.txt') if l.startswith('W ')]
os.makedirs(T, exist_ok=True)
# 手法の群
redact_findings(f'{A}/L2/findings.md', f'{T}/items.md', W_L, '脆弱性')
q = open(f'{A}/L2/questions.md', encoding='utf-8').read()
q = re.sub(r'(?ms)^### Q-[123] .*?(?=^### Q-4 )', '### Q-1〜Q-3 ' + NOTE + '\n\n', q)
q = re.sub(r'(?m)^- Q-29\(.*$', '- Q-29 ' + NOTE, q)
open(f'{T}/questions.md', 'w', encoding='utf-8').write(q)
rows = list(csv.reader(open(f'{A}/L2/ledger-final.tsv', encoding='utf-8'), delimiter='\t'))
h = rows[0]; oi = h.index('観測'); ri = h.index('見逃した理由')
for r in rows[1:]:
    if r[0] in W_ROWS: r[oi] = NOTE; r[ri] = NOTE if r[ri] else r[ri]
with open(f'{T}/ledger-final.tsv', 'w', encoding='utf-8', newline='') as f: csv.writer(f, delimiter='\t', lineterminator='\n').writerows(rows)
nL = copy_probes(f'{A}/L2/probes', f'{T}/probes', [w for w in wl if w.startswith('L2/')])
# ふつうのレビュー
os.makedirs(f'{T}/control/review-R', exist_ok=True)
redact_findings(f'{A}/R/findings.md', f'{T}/control/review-R/findings.md', W_R, '脆弱性')
nR = copy_probes(f'{A}/R/probes', f'{T}/control/review-R/probes', [w for w in wl if w.startswith('R/')])
# 判定
J = f'{T}/control/judge-J'; os.makedirs(J, exist_ok=True)
fi = open(f'{A}/J/in-findings.md', encoding='utf-8').read()
out = []
for b in blocks(fi):
    m = re.match(r'### (J-\d+) ', b)
    out.append(f'### {m.group(1)} {NOTE}\n\n' if m and m.group(1) in W_J else b)
open(f'{J}/in-findings.md', 'w', encoding='utf-8').write(''.join(out))
jr = list(csv.reader(open(f'{A}/J/judgments.tsv', encoding='utf-8'), delimiter='\t'))
for r in jr[1:]:
    if r[0] in W_J: r[7] = NOTE
with open(f'{J}/judgments.tsv', 'w', encoding='utf-8', newline='') as f: csv.writer(f, delimiter='\t', lineterminator='\n').writerows(jr)
g = open(f'{A}/J/groups.md', encoding='utf-8').read(); out = []
for b in blocks(g):
    m = re.match(r'### (G-\d+) ', b)
    if m and m.group(1) in W_G: out.append(f'### {m.group(1)} {NOTE}\n\n')
    elif b.startswith('## 脆弱性'): out.append('## 脆弱性らしきもの\n\n' + NOTE + ' 6 グループと、境界の 1 グループです。\n\n')
    else: out.append(b)
open(f'{J}/groups.md', 'w', encoding='utf-8').write(''.join(out))
shutil.copy(f'{A}/J/criteria.md', J)
nJ = copy_probes(f'{A}/J/probes', f'{J}/probes', [w for w in wl if w.startswith('J/')])
print('withheld probe files', nL, nR, nJ, 'J ids', sorted(W_J))
