import { REDIS_HOST, SECRET_HOST } from 'astro:env/server';
const m = new Map();
globalThis.__envSeen = { REDIS_HOST, SECRET_HOST };
export default function () {
  return {
    async getItem(k) { return m.get(k); },
    async setItem(k, v) { m.set(k, v); },
    async removeItem(k) { m.delete(k); },
  };
}
