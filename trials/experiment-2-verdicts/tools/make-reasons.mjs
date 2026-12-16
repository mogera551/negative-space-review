// 当たりか否かが元と変わった行(1 段目)の理由。Claude(統括)が両方の観測を読んで付けた。
import {readFileSync,writeFileSync} from 'node:fs';
const A='見た事実が違う',B='線引きが違う',C='文書の読みが違う';
const O={'G-02':B,'G-03':B,'G-05':A,'G-10':C,'G-15':C,'G-18':C,'G-25':C,'G-31':B,'G-47':B,'G-48':C,'G-54':B,'J-23':B,'J-28':A,'J-31':B,'J-38':B,'J-44':C,'J-47':C,'J-51':C,'J-54':C,'J-55':C};
const S={'G-01':C,'G-02':B,'G-03':B,'G-05':A,'G-06':B,'G-09':B,'G-10':C,'G-18':C,'G-24':B,'G-28':C,'G-29':B,'G-34':B,'G-35':C,'G-37':B,'G-46':A,'G-47':B,'G-54':B,'G-57':C,'J-11':C,'J-17':B,'J-23':B,'J-31':B,'J-38':B,'J-40':B,'J-47':C,'J-51':C,'J-54':C,'J-55':C};
const memo={'G-05':'元は副作用のある兄弟で結果が変わる所を見た。付け直した側は誤りが捨てられる所を見た','G-10':'直列の手順が「前の項目が終わってから」と書いていることを根拠に取るか','G-18':'S5 がこの置き方を禁じることを根拠に取るか、S6 の字面と比べるか','G-25':'S5 の Type System Evolution を見つけたか','G-46':'元はイベントを受け取る前の return() を見て、例外は無視されるとした。1 件受け取った後の return() では reject する(統括が確かめた。条件の違い)','J-28':'元は値しだいで変わる所を見た。Opus はコメントとテストがあることを見た','J-47':'JSON で保存するという文を根拠に取るか','J-51':'問いの受け取り方。文書の効力を問うか、書かれた動作が成り立つかを問うか','J-54':'J-51 と同じ','J-55':'J-51 と同じ','G-47':'既定の期限はないが、利用者が渡せば出口がある形','G-54':'G-47 と同じ','G-37':'G-47 と同じ','G-24':'実装の選択と見るか、言語の性質による成り行きと見るか','G-29':'G-24 と同じ','G-34':'G-24 と同じ'};
const t=f=>{const l=readFileSync(f,'utf8').replace(/\r/g,'').split('\n').filter(Boolean);const h=l.shift().split('\t');return l.map(x=>Object.fromEntries(x.split('\t').map((c,i)=>[h[i],c])))};
const H=new Set(['未決','食い違い','文書内の食い違い']),m=f=>Object.fromEntries(t('results/'+f+'.tsv').map(r=>[r['番号'],r['判定']]));const o={...m('O1g'),...m('O1j')},s={...m('S1g'),...m('S1j')};
const key=t('key.tsv'),out=['番号\t元の判定\tOpus(1 段目)\tSonnet(1 段目)\tOpus の理由\tSonnet の理由\tメモ'];let err=0;const c={O:{},S:{}};
for(const k of key){const i=k['番号'],a=H.has(k['元の判定']),fo=H.has(o[i])!==a,fs=H.has(s[i])!==a;if(fo!==(i in O)||fs!==(i in S)){err++;console.log('表と合わない',i,fo,fs)}if(fo)c.O[O[i]]=(c.O[O[i]]||0)+1;if(fs)c.S[S[i]]=(c.S[S[i]]||0)+1;if(fo||fs)out.push([i,k['元の判定'],o[i],s[i],fo?O[i]:'',fs?S[i]:'',memo[i]||''].join('\t'))}
if(err)process.exit(1);writeFileSync('reasons.tsv',out.join('\n')+'\n');console.log('Opus',JSON.stringify(c.O),'\nSonnet',JSON.stringify(c.S));
const hk=key.filter(k=>H.has(k['元の判定'])).map(k=>k['番号']);const n=f=>hk.filter(f).length;
console.log('元が当たりの 40 行: 2 人とも当たり',n(i=>H.has(o[i])&&H.has(s[i])),' 片方だけ',n(i=>H.has(o[i])!==H.has(s[i])),' 2 人とも外れ',n(i=>!H.has(o[i])&&!H.has(s[i])),hk.filter(i=>!H.has(o[i])&&!H.has(s[i])).join(' '));
const ik=key.filter(k=>k['元の判定']==='実装だけ').map(k=>k['番号']);console.log('元が実装だけの 40 行: 2 人とも当たり',ik.filter(i=>H.has(o[i])&&H.has(s[i])).join(' ')||'なし',' 片方だけ',ik.filter(i=>H.has(o[i])!==H.has(s[i])).join(' '));
const ran=(f)=>t('results/'+f+'.tsv').filter(r=>r['確かめ方']==='動かした').length;console.log('動かした: O1',ran('O1g')+ran('O1j'),'/120 S1',ran('S1g')+ran('S1j'),'/120');
const rd=key.filter(k=>k['元の確かめ方']==='読んだだけ').map(k=>k['番号']);const same=(x,ids)=>ids.filter(i=>x[i]===key.find(k=>k['番号']===i)['元の判定']).length;const rn=key.filter(k=>k['元の確かめ方']==='動かした').map(k=>k['番号']);console.log('元が読んだだけの行',rd.length,'Opus の一致',same(o,rd),'Sonnet',same(s,rd),'| 元が動かした行',rn.length,'Opus',same(o,rn),'Sonnet',same(s,rn));
