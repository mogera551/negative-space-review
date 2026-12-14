// My own checks of the rune claims R03, R04, R05, R08, R09, R10. Compiled with svelte/compiler (compileModule).
const out = {};
{
  const plain = []; plain['01'] = 'x';
  const st = $state([]); st['01'] = 'x';
  out.R03 = { plainLength: plain.length, stateLength: st.length, keys: Object.keys(st), snapshot: JSON.stringify($state.snapshot(st)), snapLen: $state.snapshot(st).length };
  const st2 = $state([]); st2['1.5'] = 'x';
  const st3 = $state([]); st3['1e1'] = 'x';      // Number('1e1') === 10
  const st4 = $state([]); st4[' 3 '] = 'x';      // Number(' 3 ') === 3
  const st5 = $state([]); st5['0x10'] = 'x';     // Number('0x10') === 16
  const p3 = []; p3['1e1'] = 'x'; const p4 = []; p4[' 3 '] = 'x'; const p5 = []; p5['0x10'] = 'x';
  out.R03_more = { '1.5': st2.length, '1e1': [p3.length, st3.length], ' 3 ': [p4.length, st4.length], '0x10': [p5.length, st5.length] };
}
{
  const plainObj = $state({ x: 1, toJSON() { return { y: 2 }; } });
  const snapPlain = $state.snapshot(plainObj);
  class K { x = 1; toJSON() { return { y: 2 }; } }
  const inst = $state.raw(new K());
  const snapInst = $state.snapshot(inst);
  const nested = $state({ inner: new K() });
  const snapNested = $state.snapshot(nested);
  let cloneErr = null; try { structuredClone(snapPlain); } catch (e) { cloneErr = e.name; }
  out.R08 = { plainKeys: Object.keys(snapPlain), typeofToJSON: typeof snapPlain.toJSON, classKeys: Object.keys(snapInst), nestedInner: Object.keys(snapNested.inner), structuredCloneOfPlainSnapshot: cloneErr };
}
{
  const a = $state([1, , 3]);
  const s = $state.snapshot(a);
  out.R10 = { len: s.length, has1: 1 in s };
  const b = $state([1, 2, 3]); b.length = 1; b.length = 3;
  out.R05 = { len: b.length, has2: 2 in b, v2: b[2] };
}
console.log(JSON.stringify(out, null, 1));
