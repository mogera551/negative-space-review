#!/bin/bash
# session.set() before Astro.rewrite() and in the rewrite target (p1 :4321)
B=http://127.0.0.1:4321; rm -f /tmp/cjw
curl -s -c /tmp/cjw -b /tmp/cjw -D - "$B/rw" | grep -iE "set-cookie|<p"
curl -s -c /tmp/cjw -b /tmp/cjw "$B/api/readrw"; echo
