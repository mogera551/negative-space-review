import * as ns from './a.mjs';
const out = typeof print === 'function' ? print : console.log;
Promise.allKeyed(ns).then(v => out('F-56 namespace in TDZ => F ' + Object.keys(v)), e => out('F-56 namespace in TDZ => R ' + e.constructor.name + ': ' + e.message.slice(0, 50)));
Promise.resolve().then(() => Promise.allKeyed(ns)).then(v => out('F-56 namespace after init => F ' + JSON.stringify(v)), e => out('F-56 after init => R ' + e));
