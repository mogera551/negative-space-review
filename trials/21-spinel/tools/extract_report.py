#!/usr/bin/env python3
"""サブエージェントの記録(JSONL)から最後の報告の本文を取り出し、ファイルに書く。
使い方: python extract_report.py transcript.jsonl out.md
本文の中の ```tsv / ```md の塊は、out.md と同じフォルダに out.block-N.ext として書く。"""
import json, re, sys, pathlib
src, out = sys.argv[1], pathlib.Path(sys.argv[2])
last = None
for line in open(src, encoding='utf-8'):
    try:
        ev = json.loads(line)
    except Exception:
        continue
    msg = ev.get('message') or {}
    if ev.get('type') == 'assistant' or msg.get('role') == 'assistant':
        content = msg.get('content')
        texts = []
        if isinstance(content, str):
            texts = [content]
        elif isinstance(content, list):
            for c in content:
                if c.get('type') == 'text':
                    texts.append(c['text'])
                elif c.get('type') == 'tool_use' and c.get('name') == 'SubagentHandback':
                    inp = c.get('input') or {}
                    for v in inp.values():
                        if isinstance(v, str) and len(v) > 200:
                            texts.append(v)
        t = '\n'.join(texts).strip()
        if len(t) > 200:
            last = t
if last is None:
    sys.exit('no report found')
out.write_text(last + '\n', encoding='utf-8', newline='\n')
blocks = re.findall(r'```(tsv|md)\n(.*?)\n```', last, re.S)
for i, (kind, body) in enumerate(blocks, 1):
    p = out.with_name(f'{out.stem}.block-{i}.{kind}')
    p.write_text(body + '\n', encoding='utf-8', newline='\n')
    print(p.name, kind, len(body.splitlines()), 'lines')
print(out.name, len(last), 'chars')
