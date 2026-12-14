import json, sys
def load(p):
    r={}
    for l in open(p, encoding='utf-8'):
        d=json.loads(l); r[(d['row'],d['name'],d['mode'])]=d
    return r
def short(d):
    st=[(s.split(':')[0].replace('A2ui','').replace('A2UI','')) if s!='ok' else 'ok' for s in d.get('steps',[])]
    return ' ; '.join(st), d.get('errorCodes',''), json.dumps(d.get('read',''),ensure_ascii=False)
a=load(sys.argv[1]); b=load(sys.argv[2]); n=0
only = sys.argv[3] if len(sys.argv)>3 else None
for k in a:
    if only and k[2]!=only: continue
    x=short(a[k]); y=short(b[k]); same = x==y
    if not same:
        n+=1
        print('DIFF',k[0],k[2],'|',k[1]); print('   A:',a[k].get('steps'),a[k].get('errorCodes',''),a[k].get('read','')); print('   B:',b[k].get('steps'),b[k].get('errorCodes',''),b[k].get('read',''))
print('compared',len(a),'diffs',n)
