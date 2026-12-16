#!/usr/bin/env bash
# 使い方: round.sh <担当の親フォルダ> <回> <担当...>  前の回の続きとして、同じ読み直しの文を渡す
W=$1 n=$2; shift 2; D=$(pwd); p=$((n-1))
for a in "$@"; do mkdir -p "$W/snap/$a-$p"; cp "$W/$a/findings.tsv" "$W/$a/top20.txt" "$W/snap/$a-$p/"; [ -f "$W/$a/ledger.tsv" ] && cp "$W/$a/ledger.tsv" "$W/snap/$a-$p/"; done
one() { a=$1; sid=$(node -e 'const j=JSON.parse(require("fs").readFileSync(process.argv[1],"utf8"));const r=Array.isArray(j)?j.find(x=>x.type==="result"):j;console.log(r.session_id)' "$(cygpath -m "$W/$a-$p.json")"); "$D/tools/run.sh" "$W/$a" opus "Read,Write,Edit" "$D/prompts/round2.txt" "$a-$n" "$sid"; }
export -f one; export W D n p; printf '%s\n' "$@" | xargs -P 6 -I{} bash -c 'one {}'
for a in "$@"; do echo "$a $(($(grep -c . "$W/$a/findings.tsv") - 1))"; done
