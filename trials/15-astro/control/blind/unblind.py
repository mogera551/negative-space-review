import csv, json, collections
key={k['jid']:k for k in json.load(open('/home/user/arms/blind/key.json'))}
rows=list(csv.reader(open('/home/user/arms/J/judgments.tsv',encoding='utf-8'),delimiter='\t'))
hdr=rows[0]; rows=rows[1:]
print(hdr)
out=[]
for r in rows:
    d=dict(zip(hdr,r)); k=key[d[hdr[0]]]; d['arm']=k['arm']; d['orig']=k['id']; d['selfsev']=k['severity'][:1]; out.append(d)
H=hdr
val,typ,sev,grp,wait=H[1],H[2],H[3],H[4],H[5]
for arm in 'LR':
    a=[d for d in out if d['arm']==arm]
    print(arm,len(a),collections.Counter(d[val] for d in a), collections.Counter(d[sev] for d in a))
# groups
G=collections.defaultdict(list)
for d in out: G[d[grp]].append(d)
order={'高':3,'中':2,'低':1,'-':0,'':0}
res=[]
for g,ds in sorted(G.items()):
    okd=[d for d in ds if d[val] in ('妥当','一部妥当')]
    arms=set(d['arm'] for d in okd)
    s=max((order.get(d[sev],0) for d in okd),default=0)
    w=any(d[wait].count('はい')>0 for d in okd)
    types=collections.Counter(d[typ] for d in okd)
    res.append((g,''.join(sorted(arms)),s,w,types.most_common(1)[0][0] if okd else '-',[ (d['arm'],d['orig'],d[hdr[0]],d[val],d[sev]) for d in ds]))
valid=[r for r in res if r[1]]
print('groups',len(res),'valid groups',len(valid))
c=collections.Counter(r[1] for r in valid); print('by arms',c)
for lab in ('L','R','LR'):
    sub=[r for r in valid if r[1]==lab]
    print(lab,'mid+',sum(1 for r in sub if r[2]>=2),'wait',sum(1 for r in sub if r[3]), collections.Counter(r[4] for r in sub))
for r in res: print(r[0],r[1] or '無効',['','低','中','高'][r[2]] if r[2] else '-', 'W' if r[3] else '', r[4], r[5])
json.dump(out,open('/home/user/arms/blind/unblinded.json','w'),ensure_ascii=False,indent=1)
