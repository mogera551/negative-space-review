import json, itertools, math, collections, sys
S=["A1","A2","A3","B1","B2","B3"]
Q={s:[json.loads(l) for l in open(f"/tmp/exp-pc/out-{s}/questions.jsonl")] for s in S}
def norm(c): return str(c).replace("§","").strip()
tup={s:set(tuple(sorted(set(norm(c) for c in q["clauses"]))) for q in Q[s]) for s in S}
cl={s:collections.Counter(norm(c) for q in Q[s] for c in set(q["clauses"])) for s in S}
allc=sorted(set(c for s in S for c in cl[s]), key=lambda x:[int(p) if p.isdigit() else 0 for p in x.split(".")])
def jac(a,b): return len(a&b)/len(a|b)
def cos(a,b):
    keys=set(a)|set(b); num=sum(a[k]*b[k] for k in keys)
    return num/math.sqrt(sum(v*v for v in a.values())*sum(v*v for v in b.values()))
print("clauses cited per session:",{s:len(cl[s]) for s in S}, "all:",len(allc))
print("distinct clause-tuples:",{s:len(tup[s]) for s in S})
print("pair  jaccard(tuples)  jaccard(clause set)  cosine(clause counts)")
groups={"AA":[],"BB":[],"AB":[]}
for a,b in itertools.combinations(S,2):
    j=jac(tup[a],tup[b]); jc=jac(set(cl[a]),set(cl[b])); c=cos(cl[a],cl[b])
    g="AA" if a[0]==b[0]=="A" else "BB" if a[0]==b[0]=="B" else "AB"
    groups[g].append((j,jc,c))
    print(a,b,f"{j:.2f} {jc:.2f} {c:.3f}")
for g,v in groups.items():
    print(g, "mean jaccard tuples %.2f, clause-set %.2f, cosine %.3f"%tuple(sum(x[i] for x in v)/len(v) for i in range(3)))
print("\nquestions per top-level section")
for s in S:
    sec=collections.Counter()
    for q in Q[s]:
        for t in set(norm(c).split(".")[0] for c in q["clauses"]): sec[t]+=1
    print(s, dict(sorted(sec.items())))
print("\nper-clause counts (clause: A1 A2 A3 | B1 B2 B3)")
for c in allc:
    print(f"{c:5s}", " ".join(f"{cl[s][c]:3d}" for s in S[:3]), "|", " ".join(f"{cl[s][c]:3d}" for s in S[3:]))
