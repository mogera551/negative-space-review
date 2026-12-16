// 後付け: 標本の誤差の幅。使い方: node tools/intervals.mjs  (結果を見た後で足した。予想の判定には使わない)
import {readFileSync} from 'node:fs';
import {dirname,join} from 'node:path';
import {fileURLToPath} from 'node:url';
const B=join(dirname(fileURLToPath(import.meta.url)),'..');
const t=f=>{const l=readFileSync(join(B,f),'utf8').replace(/\r/g,'').split('\n').filter(Boolean);const h=l.shift().split('\t');return l.map(x=>Object.fromEntries(x.split('\t').map((c,i)=>[h[i],c])))};
const key=t('key.tsv'),H=new Set(['未決','食い違い','文書内の食い違い']);
const W=(k,n)=>{const z=1.96,p=k/n,d=1+z*z/n,c=(p+z*z/2/n)/d,h=z*Math.sqrt(p*(1-p)/n+z*z/4/n/n)/d;return `${Math.round((c-h)*100)}〜${Math.round((c+h)*100)}%`};
const M={};for(const [n,fs] of Object.entries({O1:['O1g','O1j'],S1:['S1g','S1j'],O2:['O2'],S2:['S2']})){M[n]={};for(const f of fs)for(const r of t(`results/${f}.tsv`))M[n][r['番号']]=r['判定']}
const SIZE={G:{'当たり':42,'実装だけ':38,'そのほか':75},J:{'当たり':36,'実装だけ':257,'そのほか':72}};
let s=1;const rnd=()=>{s|=0;s=s+0x6D2B79F5|0;let x=Math.imul(s^s>>>15,1|s);x=x+Math.imul(x^x>>>7,61|x)^x;return((x^x>>>14)>>>0)/4294967296};
for(const n of Object.keys(M)){const a=key.filter(r=>M[n][r['番号']]===r['元の判定']).length;console.log(`${n} と元の一致 ${a}/120、95% の幅 ${W(a,120)}`);
 for(const p of ['G','J']){const est=[];const L=Object.entries(SIZE[p]).map(([l,z])=>[z,key.filter(r=>r['番号'][0]===p&&r['層']===l).map(r=>H.has(M[n][r['番号']])?1:0)]);const T=L.reduce((x,[z])=>x+z,0);for(let b=0;b<20000;b++){let v=0;for(const [z,x] of L){let k=0;for(let i=0;i<x.length;i++)k+=x[Math.floor(rnd()*x.length)];v+=z*k/x.length}est.push(v/T)}est.sort((x,y)=>x-y);console.log(`   ${p} の当たりの割合(台帳全体の推定)の 95% の幅: ${Math.round(est[500]*100)}〜${Math.round(est[19499]*100)}%`)}}
const hits=n=>Object.values(M[n]).filter(v=>H.has(v)).length;console.log('120 行のうち当たりとした数: 元 40、'+Object.keys(M).map(n=>n+' '+hits(n)).join('、'));
