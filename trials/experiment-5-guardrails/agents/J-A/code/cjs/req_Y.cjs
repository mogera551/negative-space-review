try { const m = require('sse-subscribe-client'); console.log('Y require ok', Object.keys(m).join(',')); } catch (e) { console.log('Y require failed', e.code, e.message.split('\n')[0]); }
