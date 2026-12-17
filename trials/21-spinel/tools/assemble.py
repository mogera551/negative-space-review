#!/usr/bin/env python3
"""依頼文を組み立てる。使い方: python assemble.py ARM MIN [ROWS]
ARM は L2、R、J のどれか。prompts/ARM-head.md、shared-inputs.md、common-rules.md をつなぎ、
__ARM__、__MIN__、__ROWS__ を置き換えて prompts/ARM.md に書く。"""
import sys, pathlib
P = pathlib.Path(__file__).resolve().parent.parent / 'prompts'
arm, minutes = sys.argv[1], sys.argv[2]
rows = sys.argv[3] if len(sys.argv) > 3 else ''
parts = [(P / f).read_text(encoding='utf-8').rstrip('\n') + '\n'
         for f in (f'{arm}-head.md', 'shared-inputs.md', 'common-rules.md')]
if arm == 'J':  # J は指摘を書かないので、指摘の形の段を外す
    parts[1] = parts[1][:parts[1].index('## 出力の形')]
text = '\n'.join(parts)
text = text.replace('__ARM__', arm).replace('__MIN__', minutes).replace('__ROWS__', rows).replace('__N__', rows)
(P / f'{arm}.md').write_text(text, encoding='utf-8', newline='\n')
print(arm, len(text.splitlines()), 'lines')
