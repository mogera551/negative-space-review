#!/usr/bin/env python3
"""L と R の指摘を、群・番号・重さ・再現を外して混ぜる。"""
import re, random, json
SRC = [('L', 'rounds/L2-r1-findings.md'), ('L', 'rounds/L2-r2-findings.md'), ('L', 'rounds/L2-r3-findings.md'),
       ('R', 'rounds/R-r1-report.md'), ('R', 'rounds/R-r2-report.md'), ('R', 'rounds/R-r3-report.md')]
IDRE = re.compile(r'(?<![A-Za-z0-9])(?:[FIQVXWNCSP]-\d+|F-1\d\d)(?![0-9])')
items = []
for arm, path in SRC:
    text = open(path, encoding='utf-8').read()
    for b in re.split(r'\n(?=### F-)', text)[1:]:
        b = re.split(r'\n## ', b)[0]
        head, *lines = b.split('\n')
        m = re.match(r'### (F-\d+) (.*)', head)
        fid, title = m.group(1), m.group(2).strip()
        fields, cur = {}, None
        for ln in lines:
            mm = re.match(r'- (場所と内容|場所|内容|種類|重さ|再現|確かめたか): ?(.*)', ln)
            if mm:
                cur = mm.group(1); fields[cur] = mm.group(2)
            elif cur and ln.strip():
                fields[cur] += ' ' + ln.strip()
        place = fields.get('場所', '')
        body = fields.get('内容', fields.get('場所と内容', ''))
        if '場所と内容' in fields and not place:
            place = '(内容の中に書かれている)'
        clean = lambda s: IDRE.sub('(別の指摘)', s)
        items.append({'arm': arm, 'src_id': fid, 'src': path, '題': clean(title), '場所': clean(place), '内容': clean(body), '種類': fields.get('種類', '')})
random.seed(20261216)
random.shuffle(items)
for i, it in enumerate(items, 1):
    it['blind'] = f'B-{i:02d}'
json.dump(items, open('blind/key.json', 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
with open('blind/items.md', 'w', encoding='utf-8') as f:
    f.write('# 判定する指摘(群と順番を伏せて混ぜたもの)\n\n')
    for it in items:
        f.write(f"### {it['blind']} {it['題']}\n- 場所: {it['場所']}\n- 内容: {it['内容']}\n- 種類(書き手の申告): {it['種類']}\n\n")
print(len(items), sum(i['arm']=='L' for i in items), sum(i['arm']=='R' for i in items))
