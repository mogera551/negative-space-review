const m = new Map();
export default function () {
  return {
    async getItem(k) { return m.get(k); },
    async removeItem(k) { m.delete(k); },
  };
}
