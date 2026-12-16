// 担当の記録の、最初のツール呼び出しより前に渡された文脈を調べる(本文は表示しない)
import {readFileSync} from 'node:fs';
const strs=v=>typeof v==='string'?[v]:v&&typeof v==='object'?Object.values(v).flatMap(strs):[];
const W=['Negative-space','否定側レビュー','台帳','出どころ','黙っている領域','同じ数ずつ','当たり、実装だけ、そのほか','Opus','判定の独立性','"判定":"未決"','"判定":"実装だけ"','元の判定','重みを付け','J-60','F-93','getParams で反復','CLAUDE.md'];
for(const a of process.argv.slice(2)){const [n,f]=a.split('=');const L=readFileSync(f,'utf8').split('\n').filter(Boolean).map(l=>{try{return JSON.parse(l)}catch{return{}}});
 let i=L.findIndex(o=>(o.message?.content||[]).some?.(c=>c.type==='tool_use'));const pre=L.slice(0,i<0?1:i+1);
 console.log(`\n## ${n}: 記録 ${L.length} 件、最初のツール呼び出しより前 ${pre.length} 件`);
 pre.forEach((o,k)=>{const s=strs(o.message?.content??o.attachment??o.content).join('\n');console.log(`  ${k} type=${o.type} role=${o.message?.role||''} sub=${o.subtype||o.attachment?.type||''} 長さ=${s.length} 語: ${W.filter(w=>s.includes(w)).join('、')||'なし'}`)});
 const all=L.map(o=>strs(o.message?.content??o.attachment??o.content).join('\n')).join('\n');console.log('  記録の全体に出る語:',W.filter(w=>all.includes(w)).join('、')||'なし')}
