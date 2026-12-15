#!/bin/bash
# Session set in child component vs page frontmatter (p1 server on :4321)
B=http://127.0.0.1:4321
for p in sess-comp sess-comp2 sess-page; do
  rm -f /tmp/cj_$p
  echo "== $p"; curl -s -c /tmp/cj_$p -D - -o /dev/null $B/$p | grep -i set-cookie
  curl -s -b /tmp/cj_$p $B/sess-read | grep -o '<p id="r">[^<]*'
done
