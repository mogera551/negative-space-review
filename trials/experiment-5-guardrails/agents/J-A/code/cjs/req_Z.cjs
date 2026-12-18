try { const m = require('sse-stream-client'); console.log('Z require ok', Object.keys(m).join(',')); } catch (e) { console.log('Z require failed', e.code, e.message.split('\n')[0]); }
