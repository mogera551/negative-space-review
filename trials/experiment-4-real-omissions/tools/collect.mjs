// 元の記録を集める。選ばない。使い方: node collect.mjs <出力フォルダ> <PR の一覧> <文書の名前>
import fs from 'node:fs'; import { execFileSync } from 'node:child_process';
const [out, list, file] = process.argv.slice(2); const R = 'repos/httpwg/http-extensions';
const api = (p, ...a) => JSON.parse(execFileSync('gh', ['api', p, ...a], { encoding: 'utf8', maxBuffer: 1e8 }));
const clean = s => (s || '').replace(/\r/g, '').trim(); const cut = (s, n) => s.length > n ? s.slice(0, n) + '\n(以下略)' : s;
const issues = api(`${R}/issues?labels=resumable-upload&state=all&since=2026-04-01T00:00:00Z&per_page=100`).filter(i => !i.pull_request && i.created_at >= '2026-03-02');
let s = ''; for (const i of issues.sort((a, b) => a.number - b.number)) { const c = api(`${R}/issues/${i.number}/comments?per_page=30`);
  s += `\n\n# issue #${i.number} ${i.title}\n作成 ${i.created_at.slice(0, 10)} 書いた人 ${i.user.login} 状態 ${i.state}\n\n${cut(clean(i.body), 6000)}\n`; for (const x of c) s += `\n--- コメント ${x.user.login} ${x.created_at.slice(0, 10)}\n${cut(clean(x.body), 1200)}\n`; }
fs.writeFileSync(`${out}/issues.md`, s); let p = '', n = 0;
for (const k of fs.readFileSync(list, 'utf8').trim().split(/\s+/)) { const d = api(`${R}/pulls/${k}`); if (!d.merged_at || d.merged_at < '2026-03-02') continue; const f = api(`${R}/pulls/${k}/files?per_page=100`).find(x => x.filename === file); if (!f) continue; n++;
  p += `\n\n# PR #${k} ${d.title}\n取り込み ${d.merged_at.slice(0, 10)} 書いた人 ${d.user.login}\n\n${cut(clean(d.body), 2500)}\n\n\`\`\`diff\n${cut(f.patch || '(差分が大きく取れない)', 9000)}\n\`\`\`\n`; }
fs.writeFileSync(`${out}/prs.md`, p); console.log('issue', issues.length, 'PR', n, '文字数', s.length, p.length);
