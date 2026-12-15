export const dynamic = 'force-dynamic'
export default async function L({ children }: { children: React.ReactNode }) { await new Promise((r) => setTimeout(r, 1000)); return <div>LAYOUT{children}</div> }
