// exactOptionalPropertyTypes のもとで concurrency: undefined を渡せるか(B-017, B-037)
import { createUploadQueue as createX } from '../X/dist/index.js';
import { createUploadQueue as createZ } from '../Z/dist/index.js';

const c: number | undefined = undefined;
createX({ endpoint: 'http://h/', concurrency: undefined });
createX({ endpoint: 'http://h/', concurrency: c });
createZ({ endpoint: 'http://h/', concurrency: undefined });
createZ({ endpoint: 'http://h/', retries: c });
