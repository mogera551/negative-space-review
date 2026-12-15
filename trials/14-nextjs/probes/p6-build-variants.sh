#!/bin/bash
# ビルドの時に決まる行を、1 つずつ小さなアプリを作って next build で確かめる
# 使い方: bash p6-build-variants.sh <出力のフォルダ>
set -u
ROOT=/home/user/negative-space-review/work/nextjs
OUT=${1:-$ROOT/probes/results/variants}
mkdir -p "$OUT"
base() { # $1=dir $2=cacheComponents(true/false)
  rm -rf "$1"; mkdir -p "$1/app"; cp -al $ROOT/appA/node_modules "$1/node_modules"
  echo '{"name":"v","private":true}' > "$1/package.json"
  cp $ROOT/appA/tsconfig.json "$1/"
  echo "export default { cacheComponents: $2 }" > "$1/next.config.mjs"
  echo 'export default function L({ children }) { return <html><body>{children}</body></html> }' > "$1/app/layout.tsx"
  echo 'export default function P() { return <p>home</p> }' > "$1/app/page.tsx"
}
run() { # $1=id
  local d=$ROOT/variants/$1
  (cd "$d" && NEXT_TELEMETRY_DISABLED=1 timeout 300 npx next build > "$OUT/$1.log" 2>&1; echo "exit=$?" >> "$OUT/$1.log")
  echo "$1 $(tail -1 $OUT/$1.log)"
}
V=$ROOT/variants
# F-01 async でない関数に use cache
base $V/F-01 true; cat > $V/F-01/app/page.tsx <<'X'
function sync() { 'use cache'; return 1 }
export default function P() { return <p>{sync()}</p> }
X
run F-01
# F-02 ファイルの先頭の use cache と async でない export
base $V/F-02 true; cat > $V/F-02/app/lib.ts <<'X'
'use cache'
export function notAsync() { return 1 }
export async function ok() { return 2 }
X
echo "import { ok } from './lib'; export default async function P() { return <p>{await ok()}</p> }" > $V/F-02/app/page.tsx
run F-02
# F-03 cacheComponents なしで use cache
base $V/F-03 false; cat > $V/F-03/app/page.tsx <<'X'
async function f() { 'use cache'; return Date.now() }
export default async function P() { return <p>{await f()}</p> }
X
run F-03
# F-36 関数でない export を Client Component が読む
base $V/F-36 true; printf "'use cache'\nexport const K = 1\nexport async function f() { return 1 }\n" > $V/F-36/app/lib.ts
printf "'use client'\nimport { K } from './lib'\nexport default function C() { return <p>{K}</p> }\n" > $V/F-36/app/c.tsx
echo "import C from './c'; export default function P() { return <C /> }" > $V/F-36/app/page.tsx
run F-36
# F-28 cacheLife のない外の中に seconds の内
base $V/F-28 true; cat > $V/F-28/app/page.tsx <<'X'
import { cacheLife } from 'next/cache'
async function inner() { 'use cache'; cacheLife('seconds'); return Date.now() }
async function outer() { 'use cache'; return inner() }
export default async function P() { return <p>{await outer()}</p> }
X
run F-28
# F-21 ファイルの先頭に use cache の page が searchParams を待つ
base $V/F-21 true; cat > $V/F-21/app/page.tsx <<'X'
'use cache'
export default async function P({ searchParams }: { searchParams: Promise<any> }) { const s = await searchParams; return <p>{JSON.stringify(s)}</p> }
X
run F-21
# W-02/W-03/N-14 ビルドの時に終わらない promise を待つ
base $V/W-02 true; cat > $V/W-02/app/page.tsx <<'X'
import { Suspense } from 'react'
import { cookies } from 'next/headers'
async function Cached({ promise }: { promise: Promise<unknown> }) { 'use cache'; await promise; return <p>c</p> }
async function Dyn() { const c = cookies(); return <Cached promise={c} /> }
export default function P() { return <Suspense fallback={<p>l</p>}><Dyn /></Suspense> }
X
run W-02
base $V/N-14 true; cat > $V/N-14/app/page.tsx <<'X'
import { cookies } from 'next/headers'
async function Cached() { 'use cache'; const c = await cookies(); return <p>{String(c.get('x'))}</p> }
export default function P() { return <Cached /> }
X
run N-14
# F-91 use server のファイルから定数
base $V/F-91 true; printf "'use server'\nexport const K = 1\nexport async function a() { return 1 }\n" > $V/F-91/app/actions.ts
printf "'use client'\nimport { a } from './actions'\nexport default function C() { return <button onClick={() => a()}>x</button> }\n" > $V/F-91/app/c.tsx
echo "import C from './c'; export default function P() { return <C /> }" > $V/F-91/app/page.tsx
run F-91
# F-92 export type だけ
base $V/F-92 true; printf "'use server'\nexport type R = { a: number }\nexport async function a(): Promise<R> { return { a: 1 } }\n" > $V/F-92/app/actions.ts
cp $V/F-91/app/c.tsx $V/F-92/app/c.tsx; echo "import C from './c'; export default function P() { return <C /> }" > $V/F-92/app/page.tsx
run F-92
# F-94 Client Component の中の inline use server
base $V/F-94 true; cat > $V/F-94/app/c.tsx <<'X'
'use client'
export default function C() { async function act() { 'use server'; return 1 } return <button onClick={() => act()}>x</button> }
X
echo "import C from './c'; export default function P() { return <C /> }" > $V/F-94/app/page.tsx
run F-94
# S-35 知らない種類
base $V/S-35 true; cat > $V/S-35/app/page.tsx <<'X'
async function f() { 'use cache: foo'; return Date.now() }
export default async function P() { return <p>{await f()}</p> }
X
run S-35
# S-36 書き間違い
base $V/S-36 true; cat > $V/S-36/app/page.tsx <<'X'
import { Suspense } from 'react'
import { connection } from 'next/server'
async function f() { 'use  cache'; return Date.now() }
async function g() { 'use-cache'; return Date.now() }
async function B() { await connection(); return <p id="v">{await f()} {await g()}</p> }
export default function P() { return <Suspense fallback={null}><B /></Suspense> }
X
run S-36
# S-37 use server の書き間違い
base $V/S-37 true; cat > $V/S-37/app/page.tsx <<'X'
import C from './c'
export default function P() { async function act() { 'use  server'; return 1 } return <C act={act} /> }
X
printf "'use client'\nexport default function C({ act }: any) { return <button onClick={() => act()}>x</button> }\n" > $V/S-37/app/c.tsx
run S-37
# S-38 use cache が 2 文目
base $V/S-38 true; cat > $V/S-38/app/page.tsx <<'X'
import { Suspense } from 'react'
import { connection } from 'next/server'
async function f() { const x = 1; 'use cache'; return Date.now() + x }
async function B() { await connection(); return <p id="v">{await f()}</p> }
export default function P() { return <Suspense fallback={null}><B /></Suspense> }
X
run S-38
# proxy の書き方
pxbase() { base $V/$1 true; }
pxbase F-113; printf "import { NextResponse } from 'next/server'\nexport default function a() { return NextResponse.next() }\nexport function proxy() { return NextResponse.next() }\n" > $V/F-113/proxy.ts; run F-113
pxbase F-114; printf "export const config = { matcher: '/x' }\n" > $V/F-114/proxy.ts; run F-114
pxbase F-115; printf "import { NextResponse } from 'next/server'\nexport function proxy() { return NextResponse.next() }\n" > $V/F-115/proxy.ts; printf "import { NextResponse } from 'next/server'\nexport function middleware() { return NextResponse.next() }\n" > $V/F-115/middleware.ts; run F-115
pxbase F-116; printf "import { NextResponse } from 'next/server'\nexport function middleware() { const r = NextResponse.next(); r.headers.set('x-mw', '1'); return r }\n" > $V/F-116/middleware.ts; run F-116
pxbase F-117; printf "import { NextResponse } from 'next/server'\nconst P = '/only'\nexport function proxy() { const r = NextResponse.next(); r.headers.set('x-px', '1'); return r }\nexport const config = { matcher: [P] }\n" > $V/F-117/proxy.ts; run F-117
pxbase F-124; printf "import { NextResponse } from 'next/server'\nexport function proxy() { return NextResponse.next() }\nexport const runtime = 'edge'\n" > $V/F-124/proxy.ts; run F-124
pxbase S-19; printf "import { NextResponse } from 'next/server'\nexport function proxy() { return NextResponse.next() }\nexport const config = { matcher: ['/(abc'] }\n" > $V/S-19/proxy.ts; run S-19
pxbase S-21; printf "import { NextResponse } from 'next/server'\nexport function proxy() { const r = NextResponse.next(); r.headers.set('x-px', '1'); return r }\nexport const config = { matcher: [] }\n" > $V/S-21/proxy.ts; run S-21
pxbase S-22; printf "import { NextResponse } from 'next/server'\nexport function proxy() { return NextResponse.next() }\nexport const config = { matcher: ['about'] }\n" > $V/S-22/proxy.ts; run S-22
pxbase S-39; mkdir -p $V/S-39/app; printf "import { NextResponse } from 'next/server'\nexport function proxy() { const r = NextResponse.next(); r.headers.set('x-px', '1'); return r }\n" > $V/S-39/app/proxy.ts; run S-39
pxbase F-134; printf "import { NextResponse } from 'next/server'\nexport function proxy() { return new Response('no', { status: 401 }) }\n" > $V/F-134/proxy.ts; run F-134
# ブログ(日本語の経路)と対照
base $V/JA-cache true; mkdir -p "$V/JA-cache/app/ブログ"; printf "'use cache'\nexport default async function P() { return <p>ja</p> }\n" > "$V/JA-cache/app/ブログ/page.tsx"; run JA-cache
base $V/JA-plain true; mkdir -p "$V/JA-plain/app/ブログ"; printf "export default async function P() { return <p>ja</p> }\n" > "$V/JA-plain/app/ブログ/page.tsx"; run JA-plain
base $V/JA-nocc false; mkdir -p "$V/JA-nocc/app/ブログ"; printf "export default async function P() { return <p>ja</p> }\n" > "$V/JA-nocc/app/ブログ/page.tsx"; run JA-nocc
base $V/JA-cache-ascii true; mkdir -p "$V/JA-cache-ascii/app/blog"; printf "'use cache'\nexport default async function P() { return <p>ja</p> }\n" > "$V/JA-cache-ascii/app/blog/page.tsx"; run JA-cache-ascii
