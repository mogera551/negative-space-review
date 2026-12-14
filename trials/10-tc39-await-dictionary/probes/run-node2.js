const impl = process.argv[2]
const file = process.argv[3] || 'probe.js'
const I = '/tmp/tc39/impl/node_modules/'
if (impl === 'esshims') { require(I + 'promise.allkeyed/auto'); require(I + 'promise.allsettledkeyed/auto') }
if (impl === 'corejs') { require(I + 'core-js/actual/promise/all-keyed'); require(I + 'core-js/actual/promise/all-settled-keyed') }
process.on('unhandledRejection', () => {})
require('vm').runInThisContext(require('fs').readFileSync(require('path').join(__dirname, file), 'utf8'), { filename: file })
