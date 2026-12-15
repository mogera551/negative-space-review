import sys
names={'F':'自由','W':'待ち','P':'相手側','V':'値','S':'入力の構造','N':'否定形の言い切り','C':'コールバック'}
order='FWPVSNC'
rows=[]
for fn in ['rows1.txt','rows2.txt','rows3.txt','rows4.txt','rows5.txt','rows6.txt','rows7.txt']:
    try: lines=open(fn,encoding='utf-8').read().splitlines()
    except FileNotFoundError: continue
    for l in lines:
        if not l.strip(): continue
        p=l.split('|'); assert len(p)==6,(fn,l)
        assert '\t' not in l
        rows.append(p)
rows.sort(key=lambda p: order.index(p[0]))  # stable
cnt={}
head=open('../ledger-template.tsv',encoding='utf-8').read().rstrip('\n')
out=[head]
ncol=len(head.split('\t'))
for p in rows:
    cnt[p[0]]=cnt.get(p[0],0)+1
    cells=[f"{p[0]}-{cnt[p[0]]:02d}",names[p[0]],p[1],p[2],p[3],p[4],p[5]]
    cells+=['']*(ncol-len(cells))
    out.append('\t'.join(cells))
open('../ledger-before-collation.tsv','w',encoding='utf-8').write('\n'.join(out)+'\n')
print(cnt, len(rows))
import collections
print(collections.Counter(p[4] for p in rows))
