#!/usr/bin/env bash
# 使い方: review.sh <作業の親> <担当> <群>  最初の依頼と、同じ文の読み直しを続けて動かす
W=$1 a=$2 g=$3; D=$(cd "$(dirname "$0")/.." && pwd)
"$D/tools/run.sh" "$W/$a" opus "Read,Write,Edit" "$W/prompt-$g.txt" "$a-1" || exit 1
mkdir -p "$W/snap/$a-1"; cp "$W/$a"/*.tsv "$W/$a/top20.txt" "$W/snap/$a-1/"
sid=$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));console.log((Array.isArray(j)?j.find(x=>x.type==="result"):j).session_id)' "$(cygpath -m "$W/$a-1.json")")
"$D/tools/run.sh" "$W/$a" opus "Read,Write,Edit" "$D/prompts/round2.txt" "$a-2" "$sid"
echo "$a $(( $(grep -c . "$W/$a/findings.tsv") - 1 ))"
