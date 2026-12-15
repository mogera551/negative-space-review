export const dynamic = 'force-dynamic'
export default async function P() { await new Promise((r) => setTimeout(r, 200)); return <p id="pg">ASYNCLOAD-PAGE</p> }
