export const dynamic = 'force-dynamic'
export async function generateMetadata() { await new Promise((r) => setTimeout(r, 300)); return { title: 'META-TITLE' } }
export default async function P() { await new Promise((r) => setTimeout(r, 300)); return <p>meta page</p> }
