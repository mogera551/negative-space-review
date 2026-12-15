#!/bin/bash
# session.regenerate(): data kept, old id removed (p1 :4321)
B=http://127.0.0.1:4321; rm -f /tmp/cjr; S=/home/user/arms/R2/app/node_modules/.astro/sessions
O=$(curl -s -c /tmp/cjr -b /tmp/cjr "$B/api/regen?step=init"); echo "$O"; OLD=$(echo "$O" | sed 's/.*"id":"\([^"]*\)".*/\1/')
curl -s -c /tmp/cjr -b /tmp/cjr "$B/api/regen?step=regen"; echo
curl -s -c /tmp/cjr -b /tmp/cjr "$B/api/regen"; echo
ls $S | grep -c "$OLD" | sed 's/^/old id file count: /'
