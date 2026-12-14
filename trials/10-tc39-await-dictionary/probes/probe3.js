// Supplement 3: rows that need a custom constructor (resolve returns the value as is) so callbacks reach the element functions directly.
var out = typeof print === 'function' ? print : console.log;
var R = {};
function d(v) {
  if (typeof v === 'symbol') return v.toString();
  if (typeof v === 'function') return 'fn';
  if (v === null || typeof v !== 'object') return typeof v === 'string' ? JSON.stringify(v) : String(v);
  if (v instanceof Error) return v.constructor.name + ':' + v.message.slice(0, 30);
  return '{' + Reflect.ownKeys(v).map(function (k) { var x = Object.getOwnPropertyDescriptor(v, k); return String(typeof k === 'symbol' ? k.toString() : k) + ':' + ('value' in x ? (x.value && typeof x.value === 'object' && !(x.value instanceof Error) ? 'obj' : d(x.value)) : 'acc'); }).join(',') + '}';
}
function mk() {
  var log = [];
  function C(ex) { ex(function (v) { log.push('resolve ' + d(v)); }, function (e) { log.push('reject ' + d(e)); }); }
  C.resolve = function (v) { return v; };
  return { C: C, log: log };
}
function T(f) { return { then: f }; }
function run(label, fn) { try { var r = fn(); R[label] = r; } catch (e) { R[label] = 'SYNC-THROW ' + d(e); } }
async function ticks(n) { for (var i = 0; i < (n || 30); i++) await null; }
function st(p) { var s = { s: 'pending' }; Promise.resolve(p).then(function (v) { s.s = 'F ' + d(v); }, function (e) { s.s = 'R ' + d(e); }); return s; }

(async function () {
  var m;
  // F-03 executor gets non-callable resolve
  run('F-03 non-callable resolve', function () { Promise.allKeyed.call(function (ex) { ex(1, 2); }, {}); return 'returned'; });
  // F-05 ctor.resolve not callable
  m = mk(); m.C.resolve = 1; run('F-05 resolve not callable', function () { Promise.allKeyed.call(m.C, {}); return m.log.join(';'); });
  // F-09 perform throws and reject throws
  run('F-09 perform throws + reject throws', function () { var C = function (ex) { ex(function () {}, function () { throw new Error('reject-throws'); }); }; C.resolve = function (v) { return v; }; var px = new Proxy({}, { ownKeys: function () { throw new Error('ownKeys'); } }); Promise.allKeyed.call(C, px); return 'returned'; });
  // F-23 ctor.resolve throws for a value
  m = mk(); var later23 = false; m.C.resolve = function (v) { if (v === 2) throw new Error('resolve-2'); return v; };
  run('F-23 resolve throws for value', function () { Promise.allKeyed.call(m.C, { a: T(function () {}), b: 2, get c() { later23 = true; return 3; } }); return m.log.join(';') + ' laterGetter=' + later23; });
  // F-25 then getter throws / not callable
  m = mk(); run('F-25 then getter throws', function () { Promise.allKeyed.call(m.C, { a: { get then() { throw new Error('then-get'); } } }); return m.log.join(';'); });
  m = mk(); run('F-25 then not callable', function () { Promise.allKeyed.call(m.C, { a: { then: 1 } }); return m.log.join(';'); });
  // F-27 / W-06 onFulfilled twice
  m = mk(); Promise.allKeyed.call(m.C, { a: T(function (f) { f(1); f(2); }) }); R['F-27 onFulfilled twice (direct)'] = m.log.join(';');
  // F-28 / V-03 / V-04 fulfil then reject while another key pending (all)
  m = mk(); var fb28; Promise.allKeyed.call(m.C, { a: T(function (f, r) { f(1); r('late'); }), b: T(function (f) { fb28 = f; }) });
  var before28 = m.log.join(';'); fb28(2); R['F-28 fulfil then reject (all, direct)'] = before28 + ' | after b: ' + m.log.join(';');
  // F-29 / F-30 settled
  m = mk(); Promise.allSettledKeyed.call(m.C, { a: T(function (f, r) { f(1); r('x'); }) }); R['F-29 settled f then r (direct)'] = m.log.join(';');
  m = mk(); Promise.allSettledKeyed.call(m.C, { a: T(function (f, r) { r('x'); f(1); }) }); R['F-30 settled r then f (direct)'] = m.log.join(';');
  // F-31 / O-01 one rejects, others fulfil later
  m = mk(); var fb31; Promise.allKeyed.call(m.C, { a: T(function (f, r) { r('no'); }), b: T(function (f) { fb31 = f; }) }); fb31(2); R['F-31/O-01 reject then other fulfils'] = m.log.join(';');
  // F-32 then calls f synchronously then throws
  m = mk(); var later32 = false; run('F-32 then calls f then throws', function () { Promise.allKeyed.call(m.C, { a: T(function (f) { f(1); throw new Error('then-throws'); }), get b() { later32 = true; return 2; } }); return m.log.join(';') + ' laterGetter=' + later32; });
  // F-33 / V-06 / N-02 all sync callbacks: resolve exactly once, at end of loop
  m = mk(); var seen33 = [];
  Promise.allKeyed.call(m.C, { a: T(function (f) { f(1); seen33.push('a:' + m.log.length); }), b: T(function (f) { f(2); seen33.push('b:' + m.log.length); }) });
  R['F-33/V-06 sync callbacks'] = m.log.join(';') + ' logLenAfterEachThen=' + seen33.join(',');
  // F-39 accessor becomes data in result
  m = mk(); Promise.allKeyed.call(m.C, { get a() { return 1; } }); R['F-39 accessor to data'] = m.log.join(';');
  // F-40 non-promise values with native Promise
  var s40 = st(Promise.allKeyed({ n: 1, o: { x: 1 } })); await ticks(); R['F-40 non-promise values'] = s40.s;
  // F-57 revoked proxy
  var rv = Proxy.revocable({}, {}); rv.revoke(); var s57 = st(Promise.allKeyed(rv.proxy)); await ticks(); R['F-57 revoked proxy'] = s57.s;
  // F-61 subclass promise as value
  var log61 = []; class Sub61 extends Promise { then(a, b) { log61.push('Sub.then'); return super.then(a, b); } }
  var s61 = st(Promise.allKeyed({ a: Sub61.resolve(1) })); await ticks(); R['F-61 subclass promise value'] = s61.s + ' ' + log61.join(',');
  // F-62 own then on a native promise
  var log62 = []; var p62 = Promise.resolve(1); p62.then = function (a, b) { log62.push('own-then'); return Promise.prototype.then.call(this, a, b); };
  var s62 = st(Promise.allKeyed({ a: p62 })); await ticks(); R['F-62 own then on promise'] = s62.s + ' ' + log62.join(',');
  // W-05 then calls nothing
  m = mk(); Promise.allKeyed.call(m.C, { a: T(function () {}) }); await ticks(); R['W-05 then calls nothing'] = m.log.join(';') || '(no call)';
  // W-10 value is the result promise itself (native)
  var p10; var s10; p10 = Promise.allKeyed({ a: T(function (f) { f(p10); }) }); s10 = st(p10); await ticks(60); R['W-10 value is result promise (native)'] = s10.s;
  // V-02 late call after result created
  m = mk(); var fa02; Promise.allKeyed.call(m.C, { a: T(function (f) { fa02 = f; }) }); fa02(1); fa02(99); R['V-02 call after result'] = m.log.join(';');
  // V-05 input object as its own value
  var o05 = {}; o05.self = o05; var v05; Promise.allKeyed(o05).then(function (v) { v05 = v; }); await ticks(); R['V-05 value is input'] = String(v05 && v05.self === o05);
  // S-08 null-proto input, S-12 one key, S-19 extra args
  var s08 = st(Promise.allKeyed(Object.assign(Object.create(null), { a: 1 }))); var s12 = st(Promise.allKeyed({ a: 1 })); var s19 = st(Promise.allKeyed({ a: 1 }, { b: 2 }));
  await ticks(); R['S-08 null-proto input'] = s08.s; R['S-12 one key'] = s12.s; R['S-19 extra arg'] = s19.s;
  // S-14 then getter read count (native and direct)
  var n14 = 0; var s14 = st(Promise.allKeyed({ a: { get then() { n14++; return function (f) { f(1); }; } } })); await ticks(); R['S-14 then getter reads (native)'] = s14.s + ' reads=' + n14;
  n14 = 0; m = mk(); Promise.allKeyed.call(m.C, { a: { get then() { n14++; return function (f) { f(1); }; } } }); R['S-14 then getter reads (direct)'] = m.log.join(';') + ' reads=' + n14;
  // O-02 ctor.resolve returns the same object for every key
  m = mk(); var calls02 = []; var shared = { then: function (f) { calls02.push(f); } }; m.C.resolve = function () { return shared; };
  Promise.allKeyed.call(m.C, { a: 1, b: 2 }); calls02[1]('B'); calls02[0]('A'); R['O-02 same object for every key'] = 'thenCalls=' + calls02.length + ' ' + m.log.join(';');
  // O-03 callbacks called reentrantly inside another then
  m = mk(); var fa03; Promise.allKeyed.call(m.C, { a: T(function (f) { fa03 = f; }), b: T(function (f) { fa03('A'); f('B'); }) }); R['O-03 reentrant callbacks'] = m.log.join(';');
  // O-06 then throws after saving callback; callback called later
  m = mk(); var f06; Promise.allKeyed.call(m.C, { a: T(function (f) { f06 = f; throw new Error('then-throws'); }) }); f06(1); R['O-06 then throws then calls back'] = m.log.join(';');
  // F-10 / F-70 realm
  var other = typeof $262 !== 'undefined' && $262.createRealm ? $262.createRealm().global : (typeof __otherRealm === 'function' ? __otherRealm() : null);
  if (other) {
    var e10; try { await Promise.allKeyed.call(other.Promise, 5); } catch (e) { e10 = e; }
    R['F-10 TypeError realm'] = e10 ? (e10 instanceof TypeError ? 'current(allKeyed) realm' : e10 instanceof other.TypeError ? 'other(ctor) realm' : 'neither') : 'no error';
    var v70; await Promise.allSettledKeyed.call(other.Promise, { a: 1 }).then(function (v) { v70 = v; });
    var pr = Object.getPrototypeOf(v70.a); var pres = Object.getPrototypeOf(v70);
    R['F-70 entry and result proto realm'] = 'entry=' + (pr === Object.prototype ? 'current' : pr === other.Object.prototype ? 'other' : 'neither') + ' result=' + (pres === null ? 'null' : 'non-null');
  } else { R['F-10 TypeError realm'] = 'no realm helper'; }
  Object.keys(R).forEach(function (k) { out(k + ' => ' + R[k]); });
})().catch(function (e) { out('PROBE CRASH ' + d(e) + ' ' + e.stack); });
