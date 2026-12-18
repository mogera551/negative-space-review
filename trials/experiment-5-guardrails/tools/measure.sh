#!/usr/bin/env bash
# 使い方: measure.sh <担当名> <道具> <持ち時間(分)> [モデル]
# 測る担当を d:\tmp\gm\<担当名> で動かす。依頼文はそのフォルダの prompt.md(prep で作る)。
# 持ち時間の 85% より前に終えたら、同じ session を --resume で続けさせる。起動は 3 回まで。
set -u
W=$(cd "$(dirname "$0")/.." && pwd); a=$1 tools=$2 budget=$3 model=${4:-claude-opus-5-5}
dir=/d/tmp/gm/$a; mkdir -p "$W/mruns"
start=$(date +%s); sid=""
for n in 1 2 3; do
  args=(-p --model "$model" --effort high --tools "$tools" --allowedTools "Bash(npm *)" "Bash(npx *)" "Bash(node *)"
    --permission-mode acceptEdits --setting-sources "" --strict-mcp-config --disable-slash-commands
    --output-format stream-json --verbose)
  if [ $n -eq 1 ]; then in="$dir/prompt.md"; else
    rem=$(( budget - ( $(date +%s) - start ) / 60 )); sed "s/__REM__/$rem/" "$W/prompts/measure/continue.md" > "$dir/.continue-$n.md"
    in="$dir/.continue-$n.md"; args+=(--resume "$sid"); fi
  t0=$(date +%s)
  (cd "$dir" && timeout $(( budget * 60 + 1800 )) claude "${args[@]}" < "$in" > "$W/mruns/$a-$n.jsonl" 2> "$W/mruns/$a-$n.err")
  rc=$?; t1=$(date +%s)
  printf '%s\t%s\t%s\t%s\t%s\t%s\n' "$a" "$n" "$(date -d @$t0 '+%F %T')" "$(date -d @$t1 '+%F %T')" $((t1-t0)) "$rc" >> "$W/mruns/times.tsv"
  sid=$(grep '"type":"result"' "$W/mruns/$a-$n.jsonl" | tail -1 | node -e 'let s="";process.stdin.on("data",d=>s+=d).on("end",()=>{try{console.log(JSON.parse(s).session_id)}catch{console.log("")}})')
  used=$(( t1 - start ))
  [ -z "$sid" ] && break
  [ $used -ge $(( budget * 60 * 85 / 100 )) ] && break
done
echo "$a done launches=$n used=$((used/60))m"
