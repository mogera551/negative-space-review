import re, random, json, sys
def parse(path, arm):
    txt=open(path,encoding='utf-8').read()
    parts=re.split(r'^### ', txt, flags=re.M)[1:]
    out=[]
    for p in parts:
        lines=p.strip('\n').split('\n')
        m=re.match(r'(F-\d+)\s+(.*)', lines[0]); fid, title=m.group(1), m.group(2)
        fields={}
        cur=None
        for l in lines[1:]:
            mm=re.match(r'- (場所|内容|種類|重さ|再現|確かめたか): ?(.*)', l)
            if mm: cur=mm.group(1); fields[cur]=mm.group(2)
            elif cur and l.strip() and not l.startswith('---') and not l.startswith('#'): fields[cur]+=' '+l.strip()
        out.append(dict(arm=arm,id=fid,title=title,**fields))
    return out
items=parse('/home/user/arms/R/findings.md','R')+parse('/home/user/arms/L2/findings.md','L')
def clean(s):
    s=re.sub(r'[(（]行 [^)）]*[)）]','',s or '')
    s=re.sub(r'行 [A-Z]-\d+(, ?[A-Z]-\d+)*','',s)
    s=re.sub(r'台帳の?','',s)
    return s.strip()
random.seed(20261215); random.shuffle(items)
key=[]; md=['# 確かめてほしい指摘の一覧','','2 つの出どころの指摘を混ぜ、順番を無作為にしました。番号 J-nn だけを使ってください。','']
for i,it in enumerate(items,1):
    jid=f'J-{i:02d}'; key.append(dict(jid=jid,arm=it['arm'],id=it['id'],severity=it.get('重さ',''),checked=it.get('確かめたか','')))
    md+= [f'### {jid} {clean(it["title"])}', f'- 場所: {clean(it.get("場所",""))}', f'- 内容: {clean(it.get("内容",""))}', f'- 種類(指摘した側の見立て): {it.get("種類","")}','']
open('/home/user/arms/J/in-findings.md','w',encoding='utf-8').write('\n'.join(md))
json.dump(key,open('/home/user/arms/blind/key.json','w'),ensure_ascii=False,indent=1)
print(len(items))
