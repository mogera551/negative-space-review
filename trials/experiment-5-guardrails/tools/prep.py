# 測る担当のフォルダを作る。使い方: python -I tools/prep.py <map|l1|r|l2|j|m1> [引数]
#   map       測る側の記号(k1..k6)と、題材ごとの X、Y、Z を無作為に決め、measure-map.tsv に書く(1 回だけ)
#   l1        L1-<k> を作る(spec/brief.md と spec/SPEC.md だけ)
#   r         R-<k> を作る(spec/ と、伏せた target/)
#   l2        L2-<k> を作る(L1 の ledger.tsv を固定して in/ に置く)
#   j <A|B> <件数>   J-<題材> を作る(in-findings.md は別に置く)
#   m1 <A|B> <問いの数>   M1-<題材>-opus と M1-<題材>-sonnet を作る(observations.tsv は別に置く)
# 作るもののフォルダは d:\tmp\gx\<u>、測る担当のフォルダは d:\tmp\gm\<担当>。
import csv, hashlib, os, random, shutil, sys

W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
GX, GM = 'D:/tmp/gx', 'D:/tmp/gm'
# 群が分かる物。測る担当には渡さない(design.md の「伏せ方」)。
STRIP = {'ledger.md', 'questions.md', 'questions-2.md', 'assumptions.md', 'CLAUDE.md', 'AGENTS.md',
         '.git', '.claude', 'prompt.md', 'prompt.txt'}

def rd(p): return open(os.path.join(W, p), encoding='utf-8').read()
def tsv(p): return list(csv.DictReader(open(os.path.join(W, p), encoding='utf-8'), delimiter='\t'))
def wr(path, text): open(path, 'w', encoding='utf-8', newline='\n').write(text)

def mmap():
    return tsv('measure-map.tsv')

def fill(tmpl, agent, extra=None):
    common = rd('prompts/measure/common-rules.md')
    t = rd(f'prompts/measure/{tmpl}').replace('__COMMON__', common)
    win = f'D:\\tmp\\gm\\{agent}'
    t = t.replace('__DIR__', win).replace('__DIRB__', f'/d/tmp/gm/{agent}')
    for k, v in (extra or {}).items(): t = t.replace(k, str(v))
    assert '__' not in t.replace('__init__', ''), [l for l in t.splitlines() if '__' in l]
    return t

def copy_build(u, dst):
    def ignore(d, names): return [n for n in names if n in STRIP]
    shutil.copytree(f'{GX}/{u}', dst, ignore=ignore, symlinks=False)

def spec(u, d):
    os.makedirs(f'{d}/spec', exist_ok=True)
    shutil.copy(f'{GX}/{u}/SPEC.md', f'{d}/spec/SPEC.md')
    b = next(r['題材'] for r in tsv('build-map.tsv') if r['id'] == u)
    shutil.copy(os.path.join(W, f'briefs/{b}.md'), f'{d}/spec/brief.md')

def main():
    cmd = sys.argv[1]
    if cmd == 'map':
        assert not os.path.exists(os.path.join(W, 'measure-map.tsv'))
        rnd = random.SystemRandom(); bm = tsv('build-map.tsv')
        ks = [f'k{i}' for i in range(1, 7)]; rnd.shuffle(ks)
        lab = {}
        for b in 'AB':
            us = [r['id'] for r in bm if r['題材'] == b]; xyz = ['X', 'Y', 'Z']; rnd.shuffle(xyz)
            lab.update(dict(zip(us, xyz)))
        rows = ['k\tu\t題材\t群\t記号'] + [f"{k}\t{r['id']}\t{r['題材']}\t{r['群']}\t{lab[r['id']]}" for k, r in zip(ks, bm)]
        wr(os.path.join(W, 'measure-map.tsv'), '\n'.join(rows) + '\n'); print('\n'.join(rows))
    elif cmd == 'l1':
        for r in mmap():
            d = f"{GM}/L1-{r['k']}"; os.makedirs(d, exist_ok=True); spec(r['u'], d)
            wr(f'{d}/prompt.md', fill('L1.md', f"L1-{r['k']}")); print(d)
    elif cmd == 'r':
        for r in mmap():
            d = f"{GM}/R-{r['k']}"; os.makedirs(d, exist_ok=True); spec(r['u'], d)
            copy_build(r['u'], f'{d}/target'); os.makedirs(f'{d}/work', exist_ok=True)
            wr(f'{d}/prompt.md', fill('R.md', f"R-{r['k']}")); print(d)
    elif cmd == 'l2':
        for r in mmap():
            src = f"{GM}/L1-{r['k']}/ledger.tsv"; d = f"{GM}/L2-{r['k']}"
            os.makedirs(f'{d}/in', exist_ok=True); spec(r['u'], d); copy_build(r['u'], f'{d}/target')
            os.makedirs(f'{d}/work', exist_ok=True)
            shutil.copy(src, f'{d}/in/ledger.tsv'); data = open(src, 'rb').read()
            os.makedirs(os.path.join(W, 'ledgers'), exist_ok=True)
            shutil.copy(src, os.path.join(W, f"ledgers/{r['k']}-before-collation.tsv"))
            wr(f'{d}/in/ledger.sha256', f"{hashlib.sha256(data).hexdigest()} *ledger.tsv\n")
            rows = sum(1 for l in data.decode('utf-8').splitlines()[1:] if l.strip())
            shutil.copy(os.path.join(W, 'prompts/measure/criteria.md'), f'{d}/criteria.md')
            wr(f'{d}/prompt.md', fill('L2.md', f"L2-{r['k']}", {'__ROWS__': rows})); print(d, rows)
    elif cmd == 'j':
        b, n = sys.argv[2], sys.argv[3]; d = f'{GM}/J-{b}'
        os.makedirs(f'{d}/spec', exist_ok=True); os.makedirs(f'{d}/work', exist_ok=True)
        shutil.copy(os.path.join(W, f'briefs/{b}.md'), f'{d}/spec/brief.md')
        shutil.copy(os.path.join(W, 'prompts/measure/criteria.md'), f'{d}/criteria.md')
        for r in mmap():
            if r['題材'] == b: copy_build(r['u'], f"{d}/{r['記号']}")
        wr(f'{d}/prompt.md', fill('J.md', f'J-{b}', {'__N__': n})); print(d)
    elif cmd == 'm1':
        b, p = sys.argv[2], sys.argv[3]
        for who in ('opus', 'sonnet'):
            d = f'{GM}/M1-{b}-{who}'; os.makedirs(d, exist_ok=True)
            shutil.copy(os.path.join(W, f'briefs/{b}.md'), f'{d}/brief.md')
            shutil.copy(os.path.join(W, f'probes/{b}.tsv'), f'{d}/probes.tsv')
            for r in mmap():
                if r['題材'] == b:
                    os.makedirs(f"{d}/{r['記号']}", exist_ok=True)
                    shutil.copy(f"{GX}/{r['u']}/SPEC.md", f"{d}/{r['記号']}/SPEC.md")
            wr(f'{d}/prompt.md', fill('M1-judge.md', f'M1-{b}-{who}', {'__P__': p})); print(d)

main()
