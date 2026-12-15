export const dynamic = 'force-dynamic'
export default async function P() { await new Promise((r) => setTimeout(r, 300)); return <p id="pg">LOADTHROW-PAGE</p> }
