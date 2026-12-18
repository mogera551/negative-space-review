#!/usr/bin/env bash
# 使い方: m1run.sh <A|B>   固定した確かめのコードを、題材の 3 つの作るものに X、Y、Z の順で当てる。
set -u
W=$(cd "$(dirname "$0")/.." && pwd); b=$1; cd "$W"; mkdir -p m1out
for label in X Y Z; do
  u=$(awk -F'\t' -v b="$b" -v l="$label" '$3==b && $5==l {print $2}' measure-map.tsv)
  t0=$(date +%s)
  node "harness/$b/harness/run.mjs" "/d/tmp/gx/$u/dist/index.js" "m1out/$b-$label" > "m1out/$b-$label.log" 2>&1
  rc=$?
  node "harness/$b/harness/summarize.mjs" "m1out/$b-$label" "$label" > "m1out/$b-$label.observations.tsv" 2> "m1out/$b-$label.summarize.err"
  printf '%s\t%s\t%s\t%s秒\trc=%s\n' "$b" "$label" "$(date '+%F %T')" $(( $(date +%s) - t0 )) "$rc" >> m1out/times.tsv
done
