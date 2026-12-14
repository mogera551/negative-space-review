// ecma262#4108 shape: return value of the final element handler when called after the combinator returned.
var out = typeof print === 'function' ? print : console.log;
function C(executor) { executor(function () { return 42; }, function () { return 43; }); }
var finish, rej;
C.resolve = function () { return { then: function (f, r) { finish = f; rej = r; } }; };
Promise.allKeyed.call(C, { a: 0 });
out('allKeyed final onFulfilled return => ' + String(finish(0)));
Promise.allSettledKeyed.call(C, { a: 0 });
out('allSettledKeyed final onFulfilled return => ' + String(finish(0)));
Promise.allSettledKeyed.call(C, { a: 0 });
out('allSettledKeyed final onRejected return => ' + String(rej(0)));
Promise.allKeyed.call(C, { a: 0 });
out('allKeyed onRejected (capability reject) return => ' + String(rej(0)));
Promise.all.call(C, [0]);
out('Promise.all (host) final onFulfilled return => ' + String(finish(0)));
