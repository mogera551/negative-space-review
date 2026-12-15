import re, random, json
def parse(path, arm):
    txt=open(path,encoding='utf-8').read()
    parts=re.split(r'^### ', txt, flags=re.M)[1:]
    out=[]
    for p in parts:
        lines=p.strip('\n').split('\n')
        m=re.match(r'(F-\d+)\s+(.*)', lines[0])
        if not m: continue
        fid, title=m.group(1), m.group(2)
        fields={}; cur=None
        for l in lines[1:]:
            mm=re.match(r'- (場所|内容|種類|重さ|再現|確かめたか): ?(.*)', l)
            if mm: cur=mm.group(1); fields[cur]=mm.group(2)
            elif l.startswith('#'): break
            elif cur and l.strip() and not l.startswith('---'): fields[cur]+=' '+l.strip()
        if '内容' not in fields: continue
        out.append(dict(arm=arm,id=fid,title=title,**fields))
    return out
items=parse('/home/user/negative-space-review/work/three/R-findings.md','R')+parse('/home/user/negative-space-review/work/three/L2-findings.md','L')
def clean(s):
    s=s or ''
    s=re.sub(r'[(（]?(行|台帳の行) ?[A-Z]-\d+([、, ]+[A-Z]-\d+)*[)）]?','',s)
    s=re.sub(r'\b[A-Z]-\d{2}\b(?=[、,)）\s])','',s)
    s=re.sub(r'\bI-\d+\b','',s)
    s=re.sub(r'\bp\d+[a-z_]*\.mjs\b','',s)
    s=re.sub(r'probes/\S+','',s)
    s=re.sub(r'台帳の?','',s)
    s=re.sub(r'\bF-\d+\b','(別の指摘)',s)
    return s.strip()
random.seed(20261218); random.shuffle(items)
key=[]; md=['# 確かめてほしい指摘の一覧','','2 つの出どころの指摘を混ぜ、順番を無作為にしました。番号 J-nn だけを使ってください。','']
for i,it in enumerate(items,1):
    jid=f'J-{i:02d}'; key.append(dict(jid=jid,arm=it['arm'],id=it['id'],severity=it.get('重さ',''),checked=it.get('確かめたか','')))
    md+= [f'### {jid} {clean(it["title"])}', f'- 場所: {clean(it.get("場所",""))}', f'- 内容: {clean(it.get("内容",""))}', f'- 種類(指摘した側の見立て): {it.get("種類","")}','']
open('/home/user/arms18/J/in-findings.md','w',encoding='utf-8').write('\n'.join(md))
json.dump(key,open('/home/user/negative-space-review/work/three/control/blind/key.json','w'),ensure_ascii=False,indent=1)
import collections; print(len(items), collections.Counter(k['arm'] for k in key))
