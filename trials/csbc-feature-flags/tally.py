import sys, collections
C=collections.Counter
rows=[]
for line in open(sys.argv[1], encoding='utf-8'):
    if not line.startswith('| ') or line.startswith('| ID') or line.startswith('| ---'): continue
    c=[x.strip() for x in line.rstrip('\n').strip().strip('|').split('|')]
    c=[x.strip() for x in c]
    if len(c)!=9: print('BAD',len(c),line[:80]); continue
    rows.append(dict(zip(['id','src','line','clause','q','j','item','obs','how'],c)))
print('rows',len(rows))
hit={'未決','食い違い','文書内の食い違い'}
def grp(r):
    s=r['src']
    if s=='構造(数値)': return '構造(数値)'
    if s.startswith('構造'): return '構造(そのほか)'
    if s.startswith('コールバック'): return 'コールバック'
    return s
print('judg',C(r['j'] for r in rows))
print('src',C(r['src'] for r in rows))
print('how',C(r['how'] for r in rows))
sev=lambda r: r['item'][:1] if r['item'] else ''
for g in C(grp(r) for r in rows):
    rs=[r for r in rows if grp(r)==g]
    h=sum(r['j'] in hit for r in rs); m=sum(sev(r) in ('H','M') for r in rs)
    print(g,len(rs),h,round(100*h/len(rs)),m)
fixed=[r for r in rows if r['src']!='実装から']
print('fixed173',len(fixed),'hits',sum(r['j'] in hit for r in fixed))
gr=[r for r in fixed if r['j']=='文書どおり' or r['j'] in ('食い違い','文書内の食い違い')]
print('judg fixed',C(r['j'] for r in fixed))
print('how x hit',C((r['how'],r['j'] in hit) for r in rows))
items=C(r['item'] for r in rows if r['item'])
print('items',len(items),sorted(items))
print('items by sev',C(i[:1] for i in items))
# items whose rows only from 実装から
for it in sorted(items):
    srcs=sorted(set(grp(r) for r in rows if r['item']==it))
    print(it,srcs)
