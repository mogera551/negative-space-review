// mutation の直列実行と、途中の非 null エラーのあとに残りの mutation が走るか
import { graphql, buildSchema } from 'graphql';
const schema = buildSchema(`type Query { q: String } type Mutation { m1: String! m2: String m3: String }`);
const log = [];
const delay = (ms) => new Promise(r => setTimeout(r, ms));
const rootValue = {
  m1: async () => { log.push('m1 start'); await delay(10); log.push('m1 end'); return null; },
  m2: async () => { log.push('m2 run'); return 'two'; },
  m3: () => { log.push('m3 run'); return 'three'; },
};
const r = await graphql({ schema, source: 'mutation { m2 m1 m3 }', rootValue });
console.log(JSON.stringify(r), log);
log.length = 0;
const r2 = await graphql({ schema, source: 'mutation { m1 m2 m3 }', rootValue });
console.log(JSON.stringify(r2), log);
