import sys, collections, re
rows=[]
for line in open(sys.argv[1], encoding='utf-8'):
    if not line.startswith('| ') or line.startswith('| ID') or line.startswith('| ---'): continue
    c=[x.strip() for x in line.strip().strip('|').split(' | ')]
    if len(c)!=9: print('BAD',len(c),line[:80]); continue
    rows.append(dict(zip(['id','src','loc','q','fix','j','sev','how','act'],c)))
print(len(rows))
C=collections.Counter
hit={'未決','食い違い','文書内の食い違い'}
print('judg',C(r['j'] for r in rows))
print('src',C(r['src'] for r in rows))
print('how',C(r['how'] for r in rows))
print('sev',C(r['sev'] for r in rows))
print('act',C(r['act'] for r in rows))
fx=lambda r:'黙' if r['fix'].startswith('黙') else ('根拠' if r['fix'].startswith('根拠') else 'other:'+r['fix'][:10])
print('fixed',C(fx(r) for r in rows))
for s in C(r['src'] for r in rows):
    rs=[r for r in rows if r['src']==s]
    h=[r for r in rs if r['j'] in hit]
    m=[r for r in rs if r['sev'] in ('中','高')]
    print(s,len(rs),len(h),round(100*len(h)/len(rs)),len(m), 'high',sum(r['sev']=='高' for r in rs), 'silent', sum(fx(r)=='黙' for r in rs))
sil=[r for r in rows if fx(r)=='黙']
print('silent',len(sil),C(r['j'] for r in sil))
gr=[r for r in rows if fx(r)!='黙']
print('ground',len(gr),C(r['j'] for r in gr))
print('hits',sum(r['j'] in hit for r in rows))
print('how x hit', C((r['how'], r['j'] in hit) for r in rows))
print('how x sev', C((r['how'], r['sev']) for r in rows))
print('mid+ rows', [ (r['id'],r['sev']) for r in rows if r['sev'] in ('中','高')])
print('notseen judg vs how', [(r['id'],r['j'],r['how']) for r in rows if (r['j']=='見ていない')!=(r['how']=='見ていない')])
print('hit but sev -', [r['id'] for r in rows if r['j'] in hit and r['sev']=='-'])
print('nonhit with sev', [(r['id'],r['j'],r['sev']) for r in rows if r['j'] not in hit and r['sev']!='-'])
print('left', [r['id'] for r in rows if r['act']=='残した'])
print('act x j', C((r['j'],r['act']) for r in rows if r['act']!='-'))
