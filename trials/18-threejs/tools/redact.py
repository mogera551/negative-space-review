# 伏せたグループを外して trials/18-threejs を組み立てる。元は work/three。使い方: python3 -I redact.py <work/three> <trials/18-threejs>
import csv, json, os, re, shutil, sys
W, T = sys.argv[1], sys.argv[2]
NOTE = '(伏せた項目のため外しました。扱いが決まるまで中身を書きません)'
W_L = {'F-1', 'F-2', 'F-3', 'F-4', 'F-21'}
W_R = {'F-1', 'F-2', 'F-3', 'F-18'}
W_ITEMS = {'I-1', 'I-2', 'I-3', 'I-4', 'I-21'}
W_EXTRA_ROWS = {'F-43', 'F-47', 'V-32', 'V-01'}
W_G = {'G-12', 'G-13', 'G-15', 'G-16', 'G-24', 'G-41'}
key = json.load(open(f'{W}/control/blind/key.json'))
W_J = {k['jid'] for k in key if (k['arm'] == 'L' and k['id'] in W_L) or (k['arm'] == 'R' and k['id'] in W_R)}
def blocks(t): return re.split(r'(?m)^(?=#{2,3} )', t)
def redact(src, dst, ids, pat, head_note):
    out = []
    for b in blocks(open(src, encoding='utf-8').read()):
        m = re.match(pat, b)
        if m and m.group(1) in ids: out.append(f'### {m.group(1)} {NOTE}\n\n')
        elif b.startswith('## ') and ('脆弱性' in b.split('\n')[0]): out.append(b.split('\n')[0] + '\n\n' + head_note + '\n\n---\n\n')
        else: out.append(b)
    os.makedirs(os.path.dirname(dst), exist_ok=True); open(dst, 'w', encoding='utf-8').write(''.join(out))
os.makedirs(T, exist_ok=True)
for f in ['predictions.md', 'predictions.sha256', 'ledger-before-collation.tsv', 'ledger-before-collation.sha256', 'ledger-final.sha256', 'tally.txt', 'assumptions.md']:
    shutil.copy(f'{W}/{f}', T)
redact(f'{W}/L2-findings.md', f'{T}/items.md', W_L, r'### (F-\d+) ', NOTE + ' 伏せていないもの: I-14(Cache.add(\'__proto__\', obj) の 1 回の呼び出しで、Cache の参照が汚される。アプリが自分でこのキーを add する場合に限る)。')
q = open(f'{W}/questions.md', encoding='utf-8').read()
q = re.sub(r'(?ms)^1\. \*\*FileLoader の合流.*?(?=^3\. )', '1. ' + NOTE + '\n2. ' + NOTE + '\n', q)
q = re.sub(r'(?ms)^17\. \*\*ObjectLoader.*?(?=^18\. )', '17. ' + NOTE + '\n', q)
open(f'{T}/questions.md', 'w', encoding='utf-8').write(q)
rows = [l.split('\t') for l in open(f'{W}/ledger-final.tsv', encoding='utf-8').read().splitlines()]
h = rows[0]; ix = {n: h.index(n) for n in ['場所', '条項', '否定側の問い', '追加の理由', '観測', '見逃した理由']}
n = 0
for r in rows[1:]:
    if r[h.index('項目')] in W_ITEMS or r[0] in W_EXTRA_ROWS:
        n += 1
        cols = ['観測', '見逃した理由'] + (['場所', '条項', '否定側の問い', '追加の理由'] if r[0].startswith('X-') else [])
        for c in cols:
            if r[ix[c]]: r[ix[c]] = NOTE
        for c in ['項目', '重さ']:
            if r[h.index(c)]: r[h.index(c)] = '(伏せた)'
open(f'{T}/ledger-final.tsv', 'w', encoding='utf-8').write(''.join('\t'.join(r) + '\n' for r in rows))
C = f'{T}/control'
redact(f'{W}/R-findings.md', f'{C}/review-R/findings.md', W_R, r'### (F-\d+) ', NOTE + ' 伏せていないもの: F-3 以外の中の項目(F-4、F-5、F-6、F-28、F-19、F-20、F-21、F-36)は下の一覧にあります。')
fi = open('/home/user/arms18/J/in-findings.md', encoding='utf-8').read(); out = []
for b in blocks(fi):
    m = re.match(r'### (J-\d+) ', b); out.append(f'### {m.group(1)} {NOTE}\n\n' if m and m.group(1) in W_J else b)
os.makedirs(f'{C}/judge-J', exist_ok=True); open(f'{C}/judge-J/in-findings.md', 'w', encoding='utf-8').write(''.join(out))
jr = [l.split('\t') for l in open(f'{W}/control/judgments.tsv', encoding='utf-8').read().splitlines()]
for r in jr[1:]:
    if r[0] in W_J: r[7] = NOTE
open(f'{C}/judge-J/judgments.tsv', 'w', encoding='utf-8').write(''.join('\t'.join(r) + '\n' for r in jr))
g = open(f'{W}/control/groups.md', encoding='utf-8').read(); out = []
for b in blocks(g):
    m = re.match(r'### (G-\d+) ', b)
    if m and m.group(1) in W_G: out.append(f'### {m.group(1)} {NOTE}\n\n')
    elif b.startswith('## 脆弱性'): out.append('## 脆弱性らしきもの(J の報告の冒頭)\n\n' + NOTE + ' J は 6 グループを脆弱性らしきものとしました。\n\n検討して脆弱性としなかったもの: J-06(EventDispatcher の "constructor" などのイベント型)と J-26(URL が "constructor" など)は、すぐに TypeError になって気づけ、利用者のコードが外部の文字列をそのまま使うときだけ起きる。J-25(ProgressEvent の無い Node)は環境の問題。\n\n')
    else: out.append(b)
open(f'{C}/judge-J/groups.md', 'w', encoding='utf-8').write(''.join(out))
shutil.copy('/home/user/arms18/J/criteria.md', f'{C}/judge-J/')
os.makedirs(f'{C}/blind', exist_ok=True)
for f in ['make.py', 'tally.py', 'key.json']: shutil.copy(f'{W}/control/blind/{f}', f'{C}/blind/')
shutil.copy(f'{W}/control/control-tally.txt', C)
shutil.copytree(f'{W}/prompts', f'{C}/prompts', dirs_exist_ok=True)
for f in ['L2-head.md', 'R-head.md']: os.remove(f'{C}/prompts/{f}')
os.makedirs(f'{T}/tools', exist_ok=True); shutil.copy(__file__, f'{T}/tools/')
print('rows redacted', n, 'J ids', sorted(W_J))
