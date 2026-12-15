// in-memory driver with delay to widen race windows; counts calls
const m = new Map();
globalThis.__drvCalls = globalThis.__drvCalls || { get: 0, set: 0 };
const d = (ms) => new Promise((r) => setTimeout(r, ms));
export default function () {
  return {
    async getItem(k) { globalThis.__drvCalls.get++; await d(50); return m.get(k); },
    async setItem(k, v) { globalThis.__drvCalls.set++; await d(50); m.set(k, v); },
    async removeItem(k) { m.delete(k); },
  };
}
