// Supplement: element functions seen directly (custom constructor whose resolve returns the value as is).
var out = typeof print === 'function' ? print : console.log;
function isCtor(f) { try { Reflect.construct(String, [], f); return true; } catch (e) { return false; } }
function C(executor) { executor(function () {}, function () {}); }
C.resolve = function (v) { return v; };
var got = {};
function th(name) { return { then: function (f, r) { got[name] = { f: f, r: r }; } }; }
Promise.allKeyed.call(C, { a: th('a'), b: th('b') });
var fa = got.a.f, ra = got.a.r;
out('F-45 all onFulfilled => len=' + fa.length + ' name=' + JSON.stringify(fa.name) + ' ownPrototype=' + Object.prototype.hasOwnProperty.call(fa, 'prototype') + ' ctor=' + isCtor(fa));
out('F-46 all onRejected same across keys => ' + (got.a.r === got.b.r));
got = {};
Promise.allSettledKeyed.call(C, { a: th('a'), b: th('b') });
out('F-45 settled onFulfilled => len=' + got.a.f.length + ' ownPrototype=' + Object.prototype.hasOwnProperty.call(got.a.f, 'prototype') + ' ctor=' + isCtor(got.a.f));
out('F-46 settled onRejected distinct => ' + (got.a.r !== got.b.r) + ' len=' + got.a.r.length + ' ctor=' + isCtor(got.a.r));
out('S-18 allKeyed ctor => ' + isCtor(Promise.allKeyed) + ' allSettledKeyed ctor => ' + isCtor(Promise.allSettledKeyed));
