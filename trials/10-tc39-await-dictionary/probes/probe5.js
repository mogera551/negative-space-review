// Host unhandled-rejection reports: O-04 (second rejection after the result is rejected), F-22 (getter throws mid-loop), O-05 (handler throws inside a reaction job).
var out = typeof print === 'function' ? print : console.log;
var which = typeof CASE !== 'undefined' ? CASE : 'O-04';
if (which === 'O-04') {
  Promise.allKeyed({ a: Promise.reject(new Error('first')), b: Promise.reject(new Error('second')) }).catch(function () {});
} else if (which === 'F-22') {
  var later = Promise.reject(new Error('later-unsubscribed'));
  var o = {}; Object.defineProperty(o, 'a', { enumerable: true, get: function () { throw new Error('getter'); } }); o.b = later;
  Promise.allKeyed(o).catch(function () {});
} else if (which === 'F-22-all') {
  var later2 = Promise.reject(new Error('later-unsubscribed'));
  var it = { [Symbol.iterator]: function () { var i = 0; return { next: function () { i++; if (i === 1) throw new Error('iter'); return { done: false, value: later2 }; } }; } };
  Promise.all([later2, 0].length ? it : it).catch(function () {});
} else if (which === 'O-05') {
  function C(ex) { ex(function () { throw new Error('resolve-throws'); }, function () {}); }
  C.resolve = function (v) { return Promise.resolve(v); };
  Promise.allKeyed.call(C, { a: Promise.resolve(1) });
}
out('case ' + which + ' ran');
