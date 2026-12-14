// Runs the test262 tests for Promise.allKeyed / allSettledKeyed against one implementation.
// usage: node run262.mjs <impl: esshims|corejs|engine262> <test262 root> <dir...>
import fs from 'node:fs'
import path from 'node:path'
import os from 'node:os'
import { spawnSync } from 'node:child_process'
const [impl, root, ...dirs] = process.argv.slice(2)
const IMPL = '/tmp/tc39/impl'
const preludes = {
  esshims: `require(${JSON.stringify(IMPL + '/node_modules/promise.allkeyed/auto')});require(${JSON.stringify(IMPL + '/node_modules/promise.allsettledkeyed/auto')});\n`,
  corejs: `require(${JSON.stringify(IMPL + '/node_modules/core-js/actual/promise/all-keyed')});require(${JSON.stringify(IMPL + '/node_modules/core-js/actual/promise/all-settled-keyed')});\n`,
  engine262: '',
}
const harness = (f) => fs.readFileSync(path.join(root, 'harness', f), 'utf8')
const tmp = fs.mkdtempSync(path.join(os.tmpdir(), 'r262-'))
const results = []
for (const dir of dirs) {
  for (const f of fs.readdirSync(path.join(root, dir)).filter((x) => x.endsWith('.js')).sort()) {
    const src = fs.readFileSync(path.join(root, dir, f), 'utf8')
    const fm = (src.match(/\/\*---([\s\S]*?)---\*\//) || [])[1] || ''
    const flags = ((fm.match(/flags:\s*\[([^\]]*)\]/) || [])[1] || '').split(',').map((s) => s.trim()).filter(Boolean)
    const includes = ((fm.match(/includes:\s*\[([^\]]*)\]/) || [])[1] || '').split(',').map((s) => s.trim()).filter(Boolean)
    const isAsync = flags.includes('async')
    let code = (flags.includes('onlyStrict') ? '"use strict";\n' : '') + preludes[impl]
    if (impl !== 'engine262') {
      code += 'globalThis.print = (...a) => console.log(...a);\n'
      code += 'globalThis.$262 = { createRealm() { throw new Error("no realm") } };\n'
    }
    for (const h of ['assert.js', 'sta.js', ...(isAsync ? ['doneprintHandle.js'] : []), ...includes]) code += harness(h) + '\n'
    code += src
    const file = path.join(tmp, `${dir.replace(/\W/g, '_')}__${f}`)
    if (impl === 'engine262') fs.writeFileSync(file, code)
    else {
      fs.writeFileSync(file + '.script', code.replace(preludes[impl], ''))
      fs.writeFileSync(file, preludes[impl] + `require('vm').runInThisContext(require('fs').readFileSync(${JSON.stringify(file + '.script')}, 'utf8'), { filename: ${JSON.stringify(f)} })\n`)
    }
    const cmd = impl === 'engine262'
      ? ['node', [IMPL + '/node_modules/@engine262/engine262/lib/node/bin.mjs', '--no-inspect', file]]
      : ['node', [file]]
    const r = spawnSync(cmd[0], cmd[1], { encoding: 'utf8', timeout: 60000 })
    const out = (r.stdout || '') + (r.stderr || '')
    let pass = r.status === 0 && !/Test262Error|Error:|Uncaught/.test(r.stderr || '')
    if (isAsync) pass = /Test262:AsyncTestComplete/.test(out) && !/Test262:AsyncTestFailure/.test(out)
    results.push({ dir, f, pass, out: pass ? '' : out.trim().split('\n').slice(0, 4).join(' | ').slice(0, 300) })
  }
}
const fails = results.filter((r) => !r.pass)
console.log(`${impl}: ${results.length - fails.length}/${results.length} passed`)
for (const r of fails) console.log(`FAIL ${r.dir}/${r.f}: ${r.out}`)
