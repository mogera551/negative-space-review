export default function () { return { async getItem() { throw new Error('store down'); }, async setItem() { throw new Error('store down'); }, async removeItem() {} }; }
