#!/usr/bin/env bash
# 使い方: probe.sh <A|B>   M1 の問いを書く担当。依頼文だけを渡す。道具は Read と Write。
set -u
W=$(cd "$(dirname "$0")/.." && pwd); b=$1; dir=/d/tmp/gx/probe-$b; mkdir -p "$dir"
t0=$(date +%s)
(cd "$dir" && timeout 3600 claude -p --model claude-opus-5-5 --effort high --tools "Read,Write" --permission-mode acceptEdits \
  --setting-sources "" --strict-mcp-config --disable-slash-commands --output-format stream-json --verbose \
  < "$W/runs/probe-$b.txt" > "$W/runs/probe-$b.jsonl" 2> "$W/runs/probe-$b.err")
rc=$?; t1=$(date +%s)
printf '%s\t%s\t%s\t%s\t%s\t%s\n' "probe-$b" 1 "$(date -d @$t0 '+%F %T')" "$(date -d @$t1 '+%F %T')" $((t1-t0)) "$rc" >> "$W/runs/times.tsv"
echo "probe-$b rc=$rc $((t1-t0))s"
