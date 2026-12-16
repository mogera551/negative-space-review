// 担当の記録(JSONL)から、最後の報告の本文と TSV を取り出す。使い方: node tools/extract.mjs <記録> <担当の名前> <行の数>
import {readFileSync,writeFileSync,mkdirSync} from 'node:fs';
const [,,file,name,want]=process.argv;
const strs=v=>typeof v==="string"?[v]:v&&typeof v==="object"?Object.values(v).flatMap(strs):[];
// 担当の発言か、報告用のツール呼び出しの引数のうち、TSV を含む最後のもの
let last="";for(const l of readFileSync(file,"utf8").split("\n")){if(!l.trim())continue;let o;try{o=JSON.parse(l)}catch{continue}const m=o.message||o;if(!(o.type==="assistant"||m.role==="assistant")||!Array.isArray(m.content))continue;for(const c of m.content){const ts=c.type==="text"?[c.text]:c.type==="tool_use"?strs(c.input):[];for(const s of ts)if(s.includes("```tsv"))last=s}}
if(!last){console.log('TSV のある報告が見つからない');process.exit(1)}
mkdirSync('reports',{recursive:true});writeFileSync(`reports/${name}.md`,last+'\n');
const body=last.split('```tsv')[1].split('```')[0].replace(/^\r?\n/,'').replace(/\r/g,'');
const lines=body.split('\n').filter(x=>x.trim());const n=lines[0].split('\t').length;
const bad=lines.filter(l=>l.split('\t').length!==n).map(l=>l.slice(0,20)+'('+l.split('\t').length+'列)');
writeFileSync(`results/${name}.tsv`,lines.join('\n')+'\n');
console.log(name,'見出し',lines[0].replace(/\t/g,' / '),'| 行',lines.length-1,'/',want,'| 列数が違う行',bad.join('、')||'なし');
