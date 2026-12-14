const impl = process.argv[2]
const file = process.argv[3]
const I = '/tmp/tc39/impl/node_modules/'
if (impl === 'esshims') { require(I + 'promise.allkeyed/auto'); require(I + 'promise.allsettledkeyed/auto') }
if (impl === 'corejs') { require(I + 'core-js/actual/promise/all-keyed'); require(I + 'core-js/actual/promise/all-settled-keyed') }
const vm = require('vm')
globalThis.__otherRealm = () => vm.runInNewContext('this')
let unhandled = 0
process.on('unhandledRejection', () => { unhandled++ })
process.on('exit', () => console.log('host unhandledRejection events => ' + unhandled))
vm.runInThisContext(require('fs').readFileSync(require('path').join(__dirname, file), 'utf8'), { filename: file })
