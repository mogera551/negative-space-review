// 開発と本番の結果を比べる(数、時刻、pid、ポートを外して比べる)。probes/ で node compare-dev-prod.mjs
import fs from 'node:fs'
const norm = (v) => JSON.stringify(v).replace(/\d{12,}/g,'T').replace(/"ms":\d+/g,'"ms":_').replace(/"(bAge|age|ST|T|t|at|respDone)":\d+/g,'"$1":_').replace(/-?\d+\]\]?/g,'_]').replace(/production|development/g,'MODE').replace(/localhost:310\d|127\.0\.0\.1:310\d/g,'H').replace(/digest[^,}]*/g,'digest').slice(0,300)
for (const b of ['p1','p2','p2b','p2c','p3','p4','p4b']) {
  const P = JSON.parse(fs.readFileSync(`results/${b}-prod.json`)), D = JSON.parse(fs.readFileSync(`results/${b}-dev.json`))
  for (const k of new Set([...Object.keys(P), ...Object.keys(D)])) {
    const a = norm(P[k]), d = norm(D[k]); if (a !== d) console.log(`## ${b} ${k}\n P ${a}\n D ${d}`)
  }
}
