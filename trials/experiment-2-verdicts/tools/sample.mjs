// 行を選び、番号を付け替え、担当に渡す表を作る。使い方(リポジトリの根から): node <この場所>/sample.mjs <担当のフォルダの親>
import {readFileSync,writeFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const OUT=join(dirname(fileURLToPath(import.meta.url)),'..'), ARMS=process.argv[2];
const parse=t=>{const rows=[];let row=[],c='',q=false;for(let i=0;i<t.length;i++){const ch=t[i];if(q){if(ch==='"'){if(t[i+1]==='"'){c+='"';i++}else q=false}else c+=ch}else if(ch==='"'&&c==='')q=true;else if(ch==='\t'){row.push(c);c=''}else if(ch==='\n'){row.push(c.replace(/\r$/,''));rows.push(row);row=[];c=''}else c+=ch}if(c||row.length){row.push(c);rows.push(row)}const h=rows.shift();return rows.filter(r=>r.length>1).map(r=>Object.fromEntries(h.map((k,i)=>[k.trim(),(r[i]??'').trim()])))};
const rng=a=>()=>{a|=0;a=a+0x6D2B79F5|0;let t=Math.imul(a^a>>>15,1|a);t=t+Math.imul(t^t>>>7,61|t)^t;return((t^t>>>14)>>>0)/4294967296};
const shuffle=(a,r)=>{a=[...a];for(let i=a.length-1;i>0;i--){const j=Math.floor(r()*(i+1));[a[i],a[j]]=[a[j],a[i]]}return a};
const HIT=['未決','食い違い','文書内の食い違い'];
const stratum=v=>HIT.includes(v)?'当たり':v==='実装だけ'?'実装だけ':'そのほか';
const cl=s=>s.replace(/[\t\r\n]+/g,' ');
const key=[['番号','試行','元の id','層','元の判定','元の確かめ方','出どころ','場所','条項','否定側の問い','元の観測']];
for(const [p,dir,seed,arms] of [['G','16-graphql',20261601,['O1g','S1g']],['J','20-jotai',20261602,['O1j','S1j']]]){
  const R=parse(readFileSync(`trials/${dir}/ledger-final.tsv`,'utf8')).filter(r=>!r['追加の段階']&&r['出どころ']!=='実装から'&&r['判定']!=='見ていない'&&!r['観測'].includes('伏せた'));
  const r=rng(seed);let pick=[];
  for(const s of ['当たり','実装だけ','そのほか']){const pool=R.filter(x=>stratum(x['判定'])===s);console.log(dir,s,'層',pool.length);pick.push(...shuffle(pool,r).slice(0,20))}
  pick=shuffle(pick,r);
  const rows=pick.map((x,i)=>({n:`${p}-${String(i+1).padStart(2,'0')}`,x}));
  for(const {n,x} of rows)key.push([n,dir,x.id,stratum(x['判定']),x['判定'],x['確かめ方'],x['出どころ'],x['場所'],x['条項'],x['否定側の問い'],x['観測']].map(cl));
  const s1=[['番号','場所','条項','問い'],...rows.map(({n,x})=>[n,x['場所'],x['条項'],x['否定側の問い']].map(cl))].map(a=>a.join('\t')).join('\n')+'\n';
  for(const a of arms)writeFileSync(`${ARMS}/${a}/rows.tsv`,s1);
  writeFileSync(join(OUT,`rows-stage1-${p}.tsv`),s1);
  const s2=[['番号','場所','条項','問い','観測'],...rows.map(({n,x})=>[n,x['場所'],x['条項'],x['否定側の問い'],x['観測']].map(cl))].map(a=>a.join('\t')).join('\n')+'\n';
  for(const a of ['O2','S2'])writeFileSync(`${ARMS}/${a}/rows-${p}.tsv`,s2);
  writeFileSync(join(OUT,`rows-stage2-${p}.tsv`),s2);
}
writeFileSync(join(OUT,'key.tsv'),key.map(a=>a.join('\t')).join('\n')+'\n');
