#!/usr/bin/env bash
# 使い方: run.sh <作業フォルダ> <モデル> <道具> <依頼文> <出力の名前> [続きの session id]
# 独立した CLI を 1 本動かす。会話の写し、CLAUDE.md、スキル、設定は渡さない。
set -u; dir=$1 model=$2 tools=$3 prompt=$4 name=$5 resume=${6:-}
cd "$dir" || exit 1
args=(-p --model "$model" --effort high --tools "$tools" --permission-mode acceptEdits --setting-sources "" --strict-mcp-config --disable-slash-commands --output-format json)
[ -n "$resume" ] && args+=(--resume "$resume")
claude "${args[@]}" < "$prompt" > "../$name.json" 2> "../$name.err"
echo "$name exit $?"
