#!/bin/bash
# 確認用: ルートのファイル構成を 1 つずつ変えて Node 向けにビルドし、起動して URL ごとにどのファイルが答えるかを見る
APP=/home/user/negative-space-review/work/void/src/playground/nsr-struct
export PATH=/opt/node24/bin:/home/user/negative-space-review/work/void/src/node_modules/.bin:$PATH
h() { printf "import { defineHandler } from 'void';\nexport const GET = defineHandler((c) => ({ file: '%s', params: c.req.param(), order: c.get('order' as never) ?? null }));\n" "$1"; }
mw() { printf "import { defineMiddleware } from 'void';\nexport default defineMiddleware(async (c, next) => { c.set('order' as never, ((c.get('order' as never) ?? '') + '>%s') as never); await next(); });\n" "$1"; }
run() { local label=$1 urls=$2; shift 2
  rm -rf $APP/pages $APP/routes $APP/middleware $APP/dist $APP/.cloudflare; mkdir -p $APP/routes
  for f in "$@"; do mkdir -p "$(dirname "$APP/$f")"; if [[ $f == middleware/* || $f == */_middleware* ]]; then mw "$(basename "$f")" > "$APP/$f"; else h "$f" > "$APP/$f"; fi; done
  (cd $APP && timeout 120 vp build > /tmp/struct.log 2>&1); local code=$?
  local err=$(grep -m1 -E "Error: |warn|Warning" /tmp/struct.log | grep -v "Build failed with" | cut -c1-200)
  echo "[$label] build=$code $err"
  [ $code -ne 0 ] && return
  fuser -k 5499/tcp >/dev/null 2>&1; (cd $APP && PORT=5499 node dist/ssr/index.js > /tmp/struct-run.log 2>&1 &); sleep 1.5
  for u in $urls; do echo "   $u => $(curl -s --path-as-is -m 3 "localhost:5499$u" -w ' [%{http_code}]' | head -c 160)"; done
  fuser -k 5499/tcp >/dev/null 2>&1; sleep 0.5
}
run S-01 "/ada" 'routes/[id].ts' 'routes/[slug].ts'
run S-02 "/x" 'routes/(a)/x.ts' 'routes/(b)/x.ts'
run S-03 "/users /users/" 'routes/users.ts' 'routes/users/index.ts'
run S-06 "/ /x" 'routes/[].ts'
run S-07 "/x" 'routes/x.dev.prod.ts'
run S-08 "/.well-known/_x /.well-known/ok" 'routes/.well-known/_x.ts' 'routes/.well-known/ok.ts'
run S-09 "/.hidden/y /ok" 'routes/.hidden/y.ts' 'routes/ok.ts'
run S-10 "/~ /~ada" 'routes/~[username].ts'
run S-11 "/~a%2Fb /x/a%2Fb" 'routes/~[username].ts' 'routes/x/[id].ts'
run S-12 "/docs /docs/ /docs/a/b" 'routes/docs/[...slug].ts'
run S-13 "/backup.tar.gz /b.gz" 'routes/[id].tar.gz.ts' 'routes/[id].gz.ts'
run S-16 "/x" 'middleware/2.b.ts' 'middleware/10.a.ts' 'middleware/c.ts' 'routes/x.ts'
run F-27 "/a/b" 'routes/_middleware.ts' 'routes/a/_middleware.ts' 'routes/a/b.ts'
