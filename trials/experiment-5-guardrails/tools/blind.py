#!/usr/bin/env python3
"""題材ごとに、3 つの作るものの L2 と R の指摘を、出どころ・番号・重さ・再現を外して混ぜる。
試行 21 の control/blind/blind.py を写し、部品の記号(X、Y、Z)を付けるところだけを足した。
使い方: python -I tools/blind.py <A|B>
出力: D:/tmp/gm/J-<題材>/in-findings.md(J に渡す)と、blind/key-<題材>.json(Claude だけが見る対応)"""
import csv, json, os, random, re, sys

W = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
b = sys.argv[1]
mm = [r for r in csv.DictReader(open(os.path.join(W, 'measure-map.tsv'), encoding='utf-8'), delimiter='\t') if r['題材'] == b]
IDRE = re.compile(r'(?<![A-Za-z0-9])(?:[FIQVXWNCSPR]-\d+|F-1\d\d)(?![0-9])')
items = []
for r in mm:
    for arm in ('L', 'R'):
        path = f"D:/tmp/gm/{'L2' if arm == 'L' else 'R'}-{r['k']}/findings.md"
        text = open(path, encoding='utf-8').read()
        for blk in re.split(r'\n(?=### F-)', text)[1:]:
            blk = re.split(r'\n## ', blk)[0]
            head, *lines = blk.split('\n')
            m = re.match(r'### (F-\d+) (.*)', head)
            if not m: continue
            fid, title = m.group(1), m.group(2).strip()
            title = re.sub(r'\s*[(（](?:[A-Z]-\d+[、, ]*)+[)）]\s*$', '', title)
            fields, cur = {}, None
            for ln in lines:
                x = re.match(r'- (場所と内容|場所|内容|種類|重さ|再現|確かめたか): ?(.*)', ln)
                if x:
                    cur = x.group(1); fields[cur] = x.group(2)
                elif cur and ln.strip():
                    fields[cur] += ' ' + re.sub(r'^[-*] ', '', ln.strip())
            place = fields.get('場所', '')
            body = fields.get('内容', fields.get('場所と内容', ''))
            if '場所と内容' in fields and not place:
                place = '(内容の中に書かれている)'
            clean = lambda s: re.sub(r'第 ?\d ?回の ?', '', IDRE.sub('(別の指摘)', s))
            items.append({'arm': arm, 'k': r['k'], '部品': r['記号'], 'src_id': fid, 'src': path,
                          '題': clean(title), '場所': clean(place), '内容': clean(body), '種類': clean(fields.get('種類', ''))})
random.seed(20261218)
random.shuffle(items)
for i, it in enumerate(items, 1):
    it['blind'] = f'B-{i:03d}'
os.makedirs(os.path.join(W, 'blind'), exist_ok=True)
json.dump(items, open(os.path.join(W, f'blind/key-{b}.json'), 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
os.makedirs(f'D:/tmp/gm/J-{b}', exist_ok=True)
with open(f'D:/tmp/gm/J-{b}/in-findings.md', 'w', encoding='utf-8', newline='\n') as f:
    f.write('# 判定する指摘(出どころと順番を伏せて混ぜたもの)\n\n')
    for it in items:
        f.write(f"### {it['blind']} [部品 {it['部品']}] {it['題']}\n- 部品: {it['部品']}\n- 場所: {it['場所']}\n- 内容: {it['内容']}\n- 種類(書き手の申告): {it['種類']}\n\n")
print(b, len(items), 'L', sum(i['arm'] == 'L' for i in items), 'R', sum(i['arm'] == 'R' for i in items))
