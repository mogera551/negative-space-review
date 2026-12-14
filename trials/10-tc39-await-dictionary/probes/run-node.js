const impl = process.argv[2]
const I = '/tmp/tc39/impl/node_modules/'
if (impl === 'esshims') { require(I + 'promise.allkeyed/auto'); require(I + 'promise.allsettledkeyed/auto') }
if (impl === 'corejs') { require(I + 'core-js/actual/promise/all-keyed'); require(I + 'core-js/actual/promise/all-settled-keyed') }
process.on('unhandledRejection', () => {})
require('vm').runInThisContext(require('fs').readFileSync(__dirname + '/probe.js', 'utf8'), { filename: 'probe.js' })
