// S-06 / S-05: duration の数値の扱い(stringifyAnimation と fade/slide)
import { stringifyAnimation, toTimeValue } from '../../app/node_modules/@astrojs/runtime/dist/internal/server/transition.js';
import { fade, slide } from '../../app/node_modules/@astrojs/runtime/dist/internal/transitions/index.js';
const show = (label, v) => console.log(label.padEnd(28), JSON.stringify(v));
for (const d of [300, 0, -100, 2 ** 31 + 5, '0.5s', undefined]) {
  const f = fade({ duration: d });
  show(`fade duration=${String(d)}`, stringifyAnimation(f.forwards.new));
}
show('slide duration=0 back.old', stringifyAnimation(slide({ duration: 0 }).backwards.old));
show('toTimeValue(0)', toTimeValue(0));
