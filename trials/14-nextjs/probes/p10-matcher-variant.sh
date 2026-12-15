#!/bin/bash
# F-120 と F-121 の対照: matcher を 1 つの文字列だけにした小さなアプリ(cacheComponents なし)で、
# /about、/about/team、/public、/public/x のどれで Proxy が走るかを見る
set -u
ROOT=/home/user/negative-space-review/work/nextjs
OUT=$ROOT/probes/results/variants
source <(sed -n '/^base()/,/^}/p;/^run()/,/^}/p' $ROOT/probes/p6-build-variants.sh)
V=$ROOT/variants
for M in about public; do
  id=F-120-$M; d=$V/$id
  base $d false
  mkdir -p $d/app/about/team $d/app/public/x
  for pth in about about/team public public/x; do echo "export default function P() { return <p>$pth</p> }" > $d/app/$pth/page.tsx; done
  if [ $M = about ]; then MATCH="'/about'"; else MATCH="'/public/:path'"; fi
  cat > $d/proxy.ts <<X
import { NextResponse } from 'next/server'
export function proxy() { const r = NextResponse.next(); r.headers.set('x-px-ran', '1'); return r }
export const config = { matcher: $MATCH }
X
  run $id
  (cd $d && NEXT_TELEMETRY_DISABLED=1 npx next start -p 3401 > $OUT/$id-start.log 2>&1 &) ; sleep 5
  for pth in /about /about/ /about/team /public /public/ /public/x; do echo "$id $pth status=$(curl -s -o /dev/null -w '%{http_code}' http://127.0.0.1:3401$pth) ran=$(curl -s -D - -o /dev/null http://127.0.0.1:3401$pth | grep -i x-px-ran | tr -d '\r')"; done | tee -a $OUT/$id.log
  pkill -f "next start -p 3401"; for p in $(pgrep -f next-server); do [ "$(readlink /proc/$p/cwd)" = "$d" ] && kill $p; done; sleep 1
done
