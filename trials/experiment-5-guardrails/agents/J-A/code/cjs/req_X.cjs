try { const m = require('sse-event-stream'); console.log('X require ok', Object.keys(m).join(',')); } catch (e) { console.log('X require failed', e.code, e.message.split('\n')[0]); }
