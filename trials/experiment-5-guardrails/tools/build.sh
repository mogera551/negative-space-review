#!/usr/bin/env bash
# 使い方: build.sh <id>   (build-map.tsv の id。G0 は 1 回、G1 と G2 は 2 回目を --resume で続ける)
# 独立した CLI の Opus を、d:\tmp\gx\<id> で動かす。設定、CLAUDE.md、MCP、スキルは渡さない。
# 道具の呼び出しは stream-json で runs/<id>-<回>.jsonl に残す。1 回の上限は 100 分。
set -u
W=$(cd "$(dirname "$0")/.." && pwd); id=$1
grp=$(awk -F'\t' -v i="$id" '$1==i{print $3}' "$W/build-map.tsv")
dir=/d/tmp/gx/$id; mkdir -p "$dir"
run() { # $1 回 $2 続きの session id
  local n=$1 resume=${2:-} args=(-p --model claude-opus-5-5 --effort high --tools "Read,Write,Edit,Bash"
    --allowedTools "Bash(npm *)" "Bash(npx *)" "Bash(node *)"
    --permission-mode acceptEdits --setting-sources "" --strict-mcp-config --disable-slash-commands
    --output-format stream-json --verbose)
  [ -n "$resume" ] && args+=(--resume "$resume")
  local t0=$(date +%s)
  (cd "$dir" && timeout 6000 claude "${args[@]}" < "$W/runs/$id-$n.txt" > "$W/runs/$id-$n.jsonl" 2> "$W/runs/$id-$n.err")
  local rc=$? t1=$(date +%s)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$id" "$n" "$(date -d @$t0 '+%F %T')" "$(date -d @$t1 '+%F %T')" $((t1-t0)) "$rc" >> "$W/runs/times.tsv"
  echo "$id-$n rc=$rc $((t1-t0))s"
}
run 1
if [ "$grp" != "G0" ]; then
  sid=$(grep '"type":"result"' "$W/runs/$id-1.jsonl" | tail -1 | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).session_id)}catch{console.log("")}})')
  [ -z "$sid" ] && sid=$(head -1 "$W/runs/$id-1.jsonl" | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).session_id)}catch{console.log("")}})')
  echo "$id session $sid"
  run 2 "$sid"
fi
