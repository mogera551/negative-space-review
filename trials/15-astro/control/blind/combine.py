import csv, json, collections
order={'高':3,'中':2,'低':1}
def rd(p):
    r=list(csv.reader(open(p,encoding='utf-8'),delimiter='\t')); return r[0],r[1:]
h1,r1=rd('/home/user/arms/J/judgments.tsv'); h2,r2=rd('/home/user/arms/J2/judgments.tsv')
key1={k['jid']:k for k in json.load(open('/home/user/arms/blind/key.json'))}
key2={k['kid']:k for k in json.load(open('/home/user/arms/blind/key2.json'))}
recs=[]
for r in r1:
    d=dict(zip(h1,r)); k=key1[d['J番号']]
    recs.append(dict(arm=k['arm'],orig=k['id'],jid=d['J番号'],val=d['妥当性'],sev=d['重さ'],grp=d['グループ'],wait='はい' in d['待ち・応答なし・重なり'],typ=d['種類'],judge='J'))
for r in r2:
    d=dict(zip(h2,r)); k=key2[d['K番号']]
    w=any(d.get(c,'')=='はい' for c in h2 if c in('待ちが終わらない','応答なし','重なり'))
    recs.append(dict(arm='R2',orig=k['id'],jid=d['K番号'],val=d['妥当性'],sev=d['重さ'],grp=d['グループ'],wait=w,typ=d['種類'],judge='J2'))
G=collections.defaultdict(list)
for x in recs: G[x['grp']].append(x)
groups={}
for g,xs in G.items():
    ok=[x for x in xs if x['val'] in('妥当','一部妥当')]
    if not ok: continue
    # severity: J's judgment for G groups if available, else J2
    pri=[x for x in ok if x['judge']=='J'] or ok
    s=max(order.get(x['sev'],0) for x in pri)
    groups[g]=dict(arms=sorted(set(x['arm'] for x in ok)),sev=s,wait=any(x['wait'] for x in pri),typ=collections.Counter(x['typ'] for x in pri).most_common(1)[0][0])
print('h2',h2)
print('valid groups',len(groups))
for arm in ['L','R','R2']:
    n=[g for g,v in groups.items() if arm in v['arms']]
    print(arm,'covered',len(n),'mid+',sum(groups[g]['sev']>=2 for g in n),'wait',sum(groups[g]['wait'] for g in n),
      'only',sum(1 for g in n if groups[g]['arms']==[arm]),'only-mid+',sum(1 for g in n if groups[g]['arms']==[arm] and groups[g]['sev']>=2))
    xs=[x for x in recs if x['arm']==arm]; print('  findings',len(xs),collections.Counter(x['val'] for x in xs))
tot=len(groups); mid=sum(v['sev']>=2 for v in groups.values()); w=sum(v['wait'] for v in groups.values())
print('total',tot,'mid+',mid,'wait',w)
pat=collections.Counter(''.join(a[0] if a!='R2' else '2' for a in v['arms']) for v in groups.values()); print(pat)
patm=collections.Counter(''.join(a[0] if a!='R2' else '2' for a in v['arms']) for v in groups.values() if v['sev']>=2); print('mid+',patm)
# R ∪ R2
rr=[g for g,v in groups.items() if set(v['arms'])&{'R','R2'}]; print('R∪R2',len(rr),'mid+',sum(groups[g]['sev']>=2 for g in rr),'wait',sum(groups[g]['wait'] for g in rr))
lonly=[g for g,v in groups.items() if v['arms']==['L']]; print('L only (vs R,R2)',len(lonly),'mid+',[g for g in lonly if groups[g]['sev']>=2])
r2only=[g for g,v in groups.items() if 'L' not in v['arms']]; print('not L',len(r2only),'mid+',[g for g in r2only if groups[g]['sev']>=2])
json.dump(dict(recs=recs,groups=groups),open('/home/user/arms/blind/combined.json','w'),ensure_ascii=False,indent=1)
