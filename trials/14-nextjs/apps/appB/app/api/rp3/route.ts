import { revalidatePath } from 'next/cache'
export async function GET(req: Request) { revalidatePath(new URL(req.url).searchParams.get('path')!); return Response.json({ ok: true }) }
