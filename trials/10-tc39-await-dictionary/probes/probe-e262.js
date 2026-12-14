var SKIP_F63 = true;
// Probes for the ledger rows. Runs in Node (after a polyfill) and in engine262. Records what happens; no expectations.
var out = typeof print === 'function' ? print : console.log;
var R = {};
function d(v, depth) {
  depth = depth || 0;
  if (typeof v === 'symbol') return v.toString();
  if (typeof v === 'function') return 'fn:' + (v.name || 'anon');
  if (typeof v === 'bigint') return v + 'n';
  if (v === null || typeof v !== 'object') return typeof v === 'string' ? JSON.stringify(v) : String(v);
  if (v instanceof Error) return v.constructor.name + ':' + v.message.slice(0, 40);
  if (depth > 2) return '{…}';
  var proto = Object.getPrototypeOf(v);
  var tag = proto === null ? 'null-proto' : Array.isArray(v) ? 'array' : proto === Object.prototype ? 'obj' : 'other';
  return tag + '{' + Reflect.ownKeys(v).map(function (k) { var desc = Object.getOwnPropertyDescriptor(v, k); return (typeof k === 'symbol' ? k.toString() : k) + ':' + ('value' in desc ? d(desc.value, depth + 1) : 'accessor'); }).join(',') + '}';
}
async function settle(p, n) {
  var st = { state: 'pending' };
  Promise.resolve(p).then(function (v) { st = { state: 'fulfilled', v: d(v) }; }, function (e) { st = { state: 'rejected', e: d(e) }; });
  for (var i = 0; i < (n || 40); i++) await null;
  return st.state === 'pending' ? 'pending' : st.state === 'fulfilled' ? 'F ' + st.v : 'R ' + st.e;
}
function sync(fn) { try { var p = fn(); return { p: p }; } catch (e) { return { thrown: d(e) }; } }
async function call(fn, n) { var r = sync(fn); return r.thrown ? 'SYNC-THROW ' + r.thrown : await settle(r.p, n); }
var AK = function (x) { return Promise.allKeyed(x); };
var ASK = function (x) { return Promise.allSettledKeyed(x); };
function thenable(f) { return { then: f }; }

(async function main() {
  // F-01 non-constructor this
  R['F-01 this=undefined'] = await call(function () { return Promise.allKeyed.call(undefined, {}); });
  R['F-01 this=arrow'] = await call(function () { return Promise.allKeyed.call(function () {}.bind ? (() => {}) : null, {}); });
  // F-02 ctor never calls executor
  R['F-02 executor not called'] = await call(function () { return Promise.allKeyed.call(function C() {}, {}); });
  // F-04/F-06 resolve getter throws, and order vs type check
  var getterRan = 0;
  function C1(ex) { return new Promise(ex); }
  Object.defineProperty(C1, 'resolve', { get: function () { getterRan++; throw new Error('resolve-getter'); } });
  R['F-04 resolve getter throws'] = await call(function () { return Promise.allKeyed.call(C1, {}); });
  R['F-06 resolve getter runs for non-object arg'] = (await call(function () { return Promise.allKeyed.call(C1, 5); })) + ' getterRuns=' + getterRan;
  // F-07 / S-01..S-04 non-objects
  var prims = { undef: undefined, nul: null, num: 1, str: 'ab', sym: Symbol('s'), big: 1n, bool: true };
  for (var k in prims) R['S-0x non-object ' + k] = await call((function (v) { return function () { return AK(v); }; })(prims[k]));
  // F-08 subclass reject throws for non-object
  function C2(ex) { return new Promise(function (res, rej) { ex(res, function () { throw new Error('reject-throws'); }); }); }
  C2.resolve = Promise.resolve.bind(Promise);
  R['F-08 reject throws on non-object'] = await call(function () { return Promise.allKeyed.call(C2, 5); });
  // F-11 ctor returns non-promise object
  var weird = { then: function () {} };
  function C3(ex) { ex(function () {}, function () {}); return weird; }
  C3.resolve = function (v) { return Promise.resolve(v); };
  R['F-11 ctor returns plain object'] = (function () { try { return Promise.allKeyed.call(C3, {}) === weird ? 'returns-ctor-object' : 'other'; } catch (e) { return 'SYNC-THROW ' + d(e); } })();
  // F-12/F-13 proxy ownKeys
  R['F-12 ownKeys throws'] = await call(function () { return AK(new Proxy({}, { ownKeys: function () { throw new Error('ownKeys'); } })); });
  R['F-13 ownKeys duplicates'] = await call(function () { return AK(new Proxy({}, { ownKeys: function () { return ['a', 'a']; } })); });
  // F-14 symbols
  var s1 = Symbol('e'), s2 = Symbol('ne'); var o14 = { a: 1 }; o14[s1] = 2; Object.defineProperty(o14, s2, { value: 3, enumerable: false });
  R['F-14 symbol keys'] = await call(function () { return AK(o14); });
  // F-17/18/19 mutation by getter
  var o17 = { get a() { delete o17.b; Object.defineProperty(o17, 'c', { enumerable: false }); o17.d = 4; return 1; }, b: 2, c: 3 };
  R['F-17-19 getter mutates later keys'] = await call(function () { return AK(o17); });
  // F-20 descriptor vs get
  var p20 = new Proxy({ a: 1 }, { getOwnPropertyDescriptor: function (t, k) { return { value: 'desc', enumerable: true, configurable: true, writable: true }; }, get: function () { return 'get'; } });
  R['F-20 descriptor vs get'] = await call(function () { return AK(p20); });
  // F-21 getter this
  var o21 = { get a() { return this === o21; } };
  R['F-21 getter this is input'] = await call(function () { return AK(o21); });
  // F-22 getter throws mid-loop; later thenable never subscribed?
  var laterThenCalled = false;
  var o22 = { a: Promise.resolve(1), get b() { throw new Error('getter-b'); }, c: thenable(function () { laterThenCalled = true; }) };
  R['F-22 getter throws mid-loop'] = (await call(function () { return AK(o22); })) + ' laterThenCalled=' + laterThenCalled;
  // F-24 resolve returns primitive
  function C4(ex) { return new Promise(ex); } C4.resolve = function () { return 5; };
  R['F-24 resolve returns primitive'] = await call(function () { return Promise.allKeyed.call(C4, { a: 1 }); });
  // F-26 sync thenables
  R['F-26 all thens call back synchronously'] = await call(function () { return AK({ a: thenable(function (f) { f(1); }), b: thenable(function (f) { f(2); }) }); });
  // F-27 onFulfilled twice
  R['F-27 onFulfilled twice'] = await call(function () { return AK({ a: thenable(function (f) { f(1); f(2); }) }); });
  // F-28 fulfil then reject while another key pending (all)
  var later28; var p28 = new Promise(function (r) { later28 = r; });
  var r28 = call(function () { return AK({ a: thenable(function (f, r) { f(1); r('late-reject'); }), b: p28 }); });
  later28(2); R['F-28 fulfil then reject (all)'] = await r28;
  // F-29/F-30 settled variants
  R['F-29 settled fulfil then reject'] = await call(function () { return ASK({ a: thenable(function (f, r) { f(1); r('x'); }) }); });
  R['F-30 settled reject then fulfil'] = await call(function () { return ASK({ a: thenable(function (f, r) { r('x'); f(1); }) }); });
  // F-34 empty; resolution timing relative to a plain resolved promise
  var order34 = [];
  var pe = AK({}); pe.then(function () { order34.push('allKeyed({})'); });
  Promise.resolve().then(function () { order34.push('Promise.resolve()'); });
  await settle(pe); R['F-34 empty object'] = (await settle(pe)) + ' order=' + order34.join('>');
  // F-36 proxy order
  var p36 = new Proxy({ a: 1, b: 2, 1: 3 }, { ownKeys: function () { return ['b', 'a', '1']; } });
  R['F-36 proxy key order b,a,1'] = await call(function () { return AK(p36); });
  // F-37 descriptors
  var r37 = await AK({ a: 1 }); var d37 = Object.getOwnPropertyDescriptor(r37, 'a');
  R['F-37 result descriptor'] = [d37.writable, d37.enumerable, d37.configurable].join(',');
  // F-41 / W-08 key "then"
  R['F-41 key then = resolver fn'] = await call(function () { return AK({ then: function (res) { res('hijacked'); } }); });
  R['F-41 key then = noop fn (W-08)'] = await call(function () { return AK({ then: function () {} }); }, 80);
  R['F-41 key then = throwing fn'] = await call(function () { return AK({ then: function () { throw new Error('then-key'); } }); });
  R['F-41 settled key then = fn'] = await call(function () { return ASK({ then: function () {} }); });
  R['F-41 key then via promise of fn'] = await call(function () { return AK({ data: 1, then: Promise.resolve(function (res) { res('hijacked-2'); }) }); });
  // F-42 __proto__
  var o42 = JSON.parse('{"__proto__": 1, "x": 2}');
  R['F-42 __proto__ key'] = await call(function () { return AK(o42); });
  // F-43/44 settled entry shape
  R['F-43/44 settled entry'] = await call(function () { return ASK({ a: 1, b: Promise.reject('no') }); });
  // F-45/F-46 element functions
  var cb = {};
  await call(function () { return AK({ a: thenable(function (f, r) { cb.fa = f; cb.ra = r; f(1); }), b: thenable(function (f, r) { cb.fb = f; cb.rb = r; f(2); }) }); });
  R['F-45 onFulfilled length/name/prototype'] = [cb.fa.length, JSON.stringify(cb.fa.name), 'prototype' in cb.fa].join(',');
  R['F-46 onRejected shared across keys (all)'] = String(cb.ra === cb.rb);
  var cbs = {};
  await call(function () { return ASK({ a: thenable(function (f, r) { cbs.fa = f; cbs.ra = r; f(1); }), b: thenable(function (f, r) { cbs.rb = r; f(2); }) }); });
  R['F-46 onRejected shared (settled)'] = String(cbs.ra === cbs.rb) + ' len=' + cbs.ra.length;
  // F-47 final resolve throws (custom ctor), empty input -> resolve at end of loop
  var log47 = [];
  function C5(ex) { return new Promise(function (res, rej) { ex(function (v) { log47.push('resolve'); throw new Error('resolve-throws'); }, function (e) { log47.push('reject:' + d(e)); rej(e); }); }); }
  C5.resolve = function (v) { return Promise.resolve(v); };
  var r47 = sync(function () { return Promise.allKeyed.call(C5, {}); });
  R['F-47 resolve throws at end'] = (r47.thrown ? 'SYNC-THROW ' + r47.thrown : 'returned') + ' log=' + log47.join(',');
  // F-48 resolve throws inside callback
  var log48 = [];
  function C6(ex) { return new Promise(function (res, rej) { ex(function (v) { log48.push('resolve'); throw new Error('resolve-throws'); }, function (e) { log48.push('reject'); rej(e); }); }); }
  C6.resolve = function (v) { return Promise.resolve(v); };
  var p48 = Promise.allKeyed.call(C6, { a: Promise.resolve(1) });
  R['F-48 resolve throws in callback'] = (await settle(p48)) + ' log=' + log48.join(',');
  // F-50/51 arrays
  R['F-50 array'] = await call(function () { return AK([Promise.resolve('x'), 'y']); });
  R['F-51 sparse array'] = await call(function () { return AK([1, , 3]); });
  R['F-52 typed array'] = await call(function () { return AK(new Uint8Array([7, 8])); });
  R['F-53 promise as input'] = await call(function () { return AK(Promise.resolve({ a: 1 })); });
  R['F-54 Map as input'] = await call(function () { return AK(new Map([['a', 1]])); });
  R['F-55 entries array'] = await call(function () { return AK([['a', 1]]); });
  // F-58 trap order
  var log58 = [];
  var p58 = new Proxy({ a: 1, b: 2 }, {
    ownKeys: function (t) { log58.push('ownKeys'); return Reflect.ownKeys(t); },
    getOwnPropertyDescriptor: function (t, k) { log58.push('gOPD:' + String(k)); return Reflect.getOwnPropertyDescriptor(t, k); },
    get: function (t, k, r) { log58.push('get:' + String(k)); return Reflect.get(t, k, r); },
  });
  await call(function () { return AK(p58); });
  R['F-58 trap order'] = log58.join(' ');
  // F-60 same promise twice
  var same = Promise.resolve('s');
  R['F-60 same promise for 2 keys'] = await call(function () { return AK({ a: same, b: same }); });
  // F-64 rejection inside loop, later getters still run
  var ran64 = false;
  R['F-64 sync reject then later getter'] = (await call(function () { return AK({ a: thenable(function (f, r) { r('early'); }), get b() { ran64 = true; return 1; } }); })) + ' laterGetterRan=' + ran64;
  // F-65 then call order
  var log65 = [];
  var o65 = {}; var sym65 = Symbol('z');
  o65.b = thenable(function (f) { log65.push('b'); f(); }); o65.a = thenable(function (f) { log65.push('a'); f(); });
  o65[2] = thenable(function (f) { log65.push('2'); f(); }); o65[1] = thenable(function (f) { log65.push('1'); f(); });
  o65[sym65] = thenable(function (f) { log65.push('sym'); f(); });
  await call(function () { return AK(o65); });
  R['F-65 then call order'] = log65.join(',');
  // F-66 settlement order vs result order
  var rs = {}; var pa = new Promise(function (r) { rs.a = r; }); var pb = new Promise(function (r) { rs.b = r; });
  var r66 = call(function () { return AK({ a: pa, b: pb }); }); rs.b('B'); rs.a('A');
  R['F-66 result order independent of settlement'] = await r66;
  // F-67 two rejections
  var rj = {}; var qa = new Promise(function (_, r) { rj.a = r; }); var qb = new Promise(function (_, r) { rj.b = r; });
  var r67 = call(function () { return AK({ a: qa, b: qb }); }); rj.b('second-key-first'); rj.a('first-key-later');
  R['F-67 first rejection wins by time'] = await r67;
  // F-68 ticks until resolution for 3 resolved promises
  var t = 0, done = false; var p68 = AK({ a: Promise.resolve(1), b: Promise.resolve(2), c: Promise.resolve(3) }); p68.then(function () { done = true; });
  while (!done && t < 50) { await null; t++; }
  R['F-68 ticks to observe resolution (3 keys)'] = String(t);
  var t2 = 0, done2 = false; var p68b = Promise.all([Promise.resolve(1), Promise.resolve(2), Promise.resolve(3)]); p68b.then(function () { done2 = true; });
  while (!done2 && t2 < 50) { await null; t2++; }
  R['F-68 same for Promise.all (reference)'] = String(t2);
  // F-69 detach typed array buffer mid-loop
  if (ArrayBuffer.prototype.transfer) {
    var ta = new Uint8Array([1, 2, 3]);
    function C7(ex) { return new Promise(ex); }
    var first = true; C7.resolve = function (v) { if (first) { first = false; ta.buffer.transfer(); } return Promise.resolve(v); };
    R['F-69 typed array detached mid-loop'] = await call(function () { return Promise.allKeyed.call(C7, ta); });
  } else R['F-69 typed array detached mid-loop'] = 'no transfer()';
  // W-04 pending forever
  R['W-04 one input never settles'] = await call(function () { return AK({ a: 1, b: new Promise(function () {}) }); }, 60);
  // W-09 onFulfilled without args
  R['W-09 onFulfilled()'] = await call(function () { return AK({ a: thenable(function (f) { f(); }) }); });
  // V-01 mutate input after call
  var o71 = { a: Promise.resolve(1) }; var p71 = AK(o71); o71.b = 2; delete o71.a;
  R['V-01 mutate after call'] = await settle(p71);
  // S-05..S-13
  R['S-05 String object'] = await call(function () { return AK(new String('ab')); });
  R['S-06 function'] = await call(function () { var f = function () {}; f.x = 1; return AK(f); });
  R['S-07 arguments'] = await call(function () { return (function () { return AK(arguments); })(1, 2); });
  R['S-09 numeric-like keys'] = await call(function () { return AK({ b: 0, '01': 1, '-0': 2, '4294967295': 3, '4294967294': 4, '1': 5 }); });
  R['S-10 empty key'] = await call(function () { var o = {}; o[''] = 1; return AK(o); });
  R['S-11 Symbol.iterator key'] = await call(function () { var o = {}; o[Symbol.iterator] = 1; return AK(o); });
  R['S-13 undefined and null values'] = await call(function () { return AK({ u: undefined, n: null }); });
  R['S-16 bound Promise as this'] = await call(function () { return Promise.allKeyed.call(Promise.bind(null), {}); });
  // S-18 function shape
  var dK = Object.getOwnPropertyDescriptor(Promise, 'allKeyed');
  R['S-18 length/name/desc'] = [Promise.allKeyed.length, JSON.stringify(Promise.allKeyed.name), dK.writable, dK.enumerable, dK.configurable, 'prototype' in Promise.allKeyed].join(',');
  R['S-18 new Promise.allKeyed'] = (function () { try { new Promise.allKeyed({}); return 'constructed'; } catch (e) { return d(e); } })();
  // F-63 recursion through getter
  if (typeof SKIP_F63 === 'undefined') {
  var o63 = {}; Object.defineProperty(o63, 'a', { enumerable: true, get: function () { Promise.allKeyed(o63); return 1; } });
  R['F-63 recursive getter'] = await call(function () { return AK(o63); }, 10);
  } else { R['F-63 recursive getter'] = 'skipped (host stack)'; }
  // subclass sanity
  class Sub extends Promise {}
  var ps = Sub.allKeyed({ a: 1 });
  R['S-15 subclass result instance'] = String(ps instanceof Sub) + ' ' + (await settle(ps));
  Object.keys(R).forEach(function (k) { out(k + ' => ' + R[k]); });
})().catch(function (e) { out('PROBE CRASH ' + d(e) + ' ' + (e && e.stack)); });
