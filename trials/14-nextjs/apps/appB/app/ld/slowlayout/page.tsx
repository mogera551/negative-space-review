export default async function P() { await new Promise((r) => setTimeout(r, 300)); return <p>slowlayout page</p> }
