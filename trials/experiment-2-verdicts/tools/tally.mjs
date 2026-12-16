// 判定の一致を数える。使い方: node tools/tally.mjs [結果のフォルダ]
import {readFileSync,existsSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const B=join(dirname(fileURLToPath(import.meta.url)),'..'),RES=process.argv[2]||join(B,'results');
const tsv=f=>{const l=readFileSync(f,'utf8').replace(/\r/g,'').split('\n').filter(x=>x.trim());const h=l.shift().split('\t');return l.map(x=>Object.fromEntries(x.split('\t').map((c,i)=>[h[i],c.trim()])))};
const V=['文書どおり','実装だけ','未決','食い違い','文書内の食い違い','ほかの文書だけ','検査なし','見ていない'];
const HIT=new Set(['未決','食い違い','文書内の食い違い']);
const SIZE={G:{'当たり':42,'実装だけ':38,'そのほか':75},J:{'当たり':36,'実装だけ':257,'そのほか':72}};
const pct=(a,b)=>b?`${a}/${b}(${Math.round(a/b*100)}%)`:`${a}/0`;
const key=tsv(join(B,'key.tsv'));const M={元:Object.fromEntries(key.map(r=>[r['番号'],r['元の判定']]))},layer=Object.fromEntries(key.map(r=>[r['番号'],r['層']])),IDS=key.map(r=>r['番号']);
const src=Object.fromEntries(key.map(r=>[r['番号'],r['出どころ']]));
const second={};
for(const [n,fs] of Object.entries({'O1':['O1g','O1j'],'S1':['S1g','S1j'],'O2':['O2'],'S2':['S2']})){M[n]={};second[n]={};for(const f of fs){const p=join(RES,f+'.tsv');if(!existsSync(p)){console.log('まだない:',f);continue}for(const r of tsv(p)){if(!V.includes(r['判定']))console.log('判定の名前が違う:',f,r['番号'],r['判定']);if(M[n][r['番号']])console.log('番号の重複:',f,r['番号']);M[n][r['番号']]=r['判定'];second[n][r['番号']]=r['2番目の候補']||''}}const miss=IDS.filter(i=>!M[n][i]);if(miss.length)console.log(n,'にない行:',miss.join(' '))}
const pair=(a,b,ids)=>ids.filter(i=>M[a][i]&&M[b][i]&&M[a][i]!=='見ていない'&&M[b][i]!=='見ていない');
const kappa=(xs,cats)=>{const n=xs.length;if(!n)return NaN;const po=xs.filter(([x,y])=>x===y).length/n;let pe=0;for(const c of cats)pe+=xs.filter(x=>x[0]===c).length/n*xs.filter(x=>x[1]===c).length/n;return(po-pe)/(1-pe)};
const hit=v=>HIT.has(v)?'当':'外';const G=IDS.filter(i=>i[0]==='G'),J=IDS.filter(i=>i[0]==='J');
const weighted=(a,b,p,f)=>{const ids=p==='G'?G:J;let s=0,w=0;for(const [l,z] of Object.entries(SIZE[p])){const k=pair(a,b,ids.filter(i=>layer[i]===l));if(!k.length)return NaN;s+=z*k.filter(f).length/k.length;w+=z}return s/w};
console.log('## 一致(判定の名前が同じ行)\n\n| 組 | 120 行 | GraphQL | Jotai | κ(判定) | 当たりか否かの一致 | κ(当たりか否か) | 重みを付け直した一致 G / J |\n|---|---|---|---|---|---|---|---|');
for(const [a,b] of [['元','O1'],['元','S1'],['O1','S1'],['元','O2'],['元','S2'],['O2','S2'],['O1','O2'],['S1','S2']]){const f=ids=>{const k=pair(a,b,ids);return pct(k.filter(i=>M[a][i]===M[b][i]).length,k.length)};const k=pair(a,b,IDS);const w=p=>a==='元'?Math.round(weighted(a,b,p,i=>M[a][i]===M[b][i])*100)+'%':'—';
console.log(`| ${a} と ${b} | ${f(IDS)} | ${f(G)} | ${f(J)} | ${kappa(k.map(i=>[M[a][i],M[b][i]]),V).toFixed(2)} | ${pct(k.filter(i=>hit(M[a][i])===hit(M[b][i])).length,k.length)} | ${kappa(k.map(i=>[hit(M[a][i]),hit(M[b][i])]),['当','外']).toFixed(2)} | ${a==='元'?w('G')+' / '+w('J'):'—'} |`)}
console.log('\n## 「見ていない」とした行');for(const n of ['O1','S1','O2','S2'])console.log(n,IDS.filter(i=>M[n][i]==='見ていない').join(' ')||'なし');
console.log('\n## 元の判定ごとに、付け直した判定(行)');
for(const n of ['O1','S1','O2','S2']){console.log(`\n### ${n}\n\n| 元 \\ ${n} | ${V.join(' | ')} | 同じ |\n|---${'|---'.repeat(V.length+1)}|`);for(const v of V.slice(0,7)){const ids=IDS.filter(i=>M['元'][i]===v);if(ids.length)console.log(`| ${v}(${ids.length}) | ${V.map(u=>ids.filter(i=>M[n][i]===u).length||'').join(' | ')} | ${pct(ids.filter(i=>M[n][i]===v).length,ids.length)} |`)}}
console.log('\n## 食い違いの組(向きを問わない、多い順)');
for(const [a,b] of [['元','O1'],['元','S1'],['O1','S1'],['元','O2'],['元','S2'],['O2','S2']]){const c={};const k=pair(a,b,IDS).filter(i=>M[a][i]!==M[b][i]);for(const i of k){const t=[M[a][i],M[b][i]].sort((x,y)=>V.indexOf(x)-V.indexOf(y)).join('↔');c[t]=(c[t]||0)+1}console.log(`${a} と ${b}(${k.length} 行): `+Object.entries(c).sort((x,y)=>y[1]-x[1]).map(([t,n])=>`${t} ${n}`).join('、'))}
console.log('\n## 当たりの行き来');
for(const n of ['O1','S1','O2','S2'])for(const l of ['当たり','実装だけ','そのほか']){const k=pair('元',n,IDS.filter(i=>layer[i]===l));const kg=k.filter(i=>i[0]==='G'),kj=k.filter(i=>i[0]==='J');const h=x=>x.filter(i=>HIT.has(M[n][i])).length;console.log(`元が${l}の行を ${n} が当たりとした: ${pct(h(k),k.length)}(G ${h(kg)}/${kg.length}、J ${h(kj)}/${kj.length})`)}
console.log('\n## 重みを付け直した当たりの割合(台帳全体の推定)');
for(const p of ['G','J']){const z=SIZE[p],t=z['当たり']+z['実装だけ']+z['そのほか'];console.log(`${p==='G'?'GraphQL':'Jotai'}: 元 ${Math.round(z['当たり']/t*100)}%(${z['当たり']}/${t})、`+['O1','S1','O2','S2'].map(n=>`${n} ${Math.round(weighted('元',n,p,i=>HIT.has(M[n][i]))*100)}%`).join('、'))}
console.log('\n## 全員がそろった行と、割れた行');
const four=IDS.filter(i=>['O1','S1','O2','S2'].every(n=>M[n][i]&&M[n][i]!=='見ていない'));
console.log('5 つの判定がすべて同じ:',pct(four.filter(i=>new Set(['元','O1','S1','O2','S2'].map(n=>M[n][i])).size===1).length,four.length));
console.log('元だけが違い、ほかの 4 つが同じ:',four.filter(i=>{const s=new Set(['O1','S1','O2','S2'].map(n=>M[n][i]));return s.size===1&&!s.has(M['元'][i])}).map(i=>`${i}(${M['元'][i]}→${M.O1[i]})`).join(' ')||'なし');
console.log('2 番目の候補が元の判定と同じだった食い違い:',['O1','S1','O2','S2'].map(n=>{const k=pair('元',n,IDS).filter(i=>M[n][i]!==M['元'][i]);return `${n} ${k.filter(i=>second[n][i]===M['元'][i]).length}/${k.length}`}).join('、'));
console.log('\n## 当たりか否かが元と変わった行(1 段目と 2 段目)');
for(const i of IDS){const c=['O1','S1','O2','S2'].filter(n=>M[n][i]&&M[n][i]!=='見ていない'&&hit(M[n][i])!==hit(M['元'][i]));if(c.length)console.log(i,src[i],'元',M['元'][i],'|',['O1','S1','O2','S2'].map(n=>n+' '+M[n][i]).join('、'))}
