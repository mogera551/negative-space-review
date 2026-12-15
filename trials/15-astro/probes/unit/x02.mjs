// X-02: slide({duration}) の duration が戻る向きにも入るか(対照: fade)
import { slide, fade } from '../../app/node_modules/@astrojs/runtime/dist/internal/transitions/index.js';
console.log('slide forwards', JSON.stringify(slide({ duration: 500 }).forwards));
console.log('slide backwards', JSON.stringify(slide({ duration: 500 }).backwards));
console.log('fade backwards(対照)', JSON.stringify(fade({ duration: 500 }).backwards));
