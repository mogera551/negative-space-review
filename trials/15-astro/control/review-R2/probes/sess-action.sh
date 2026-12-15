#!/bin/bash
# the sessions.mdx action example (addToCart) called over HTTP, then read back (p1 :4321)
B=http://127.0.0.1:4321; rm -f /tmp/cja
curl -s -c /tmp/cja -b /tmp/cja -X POST -H 'content-type: application/json' -H "origin: $B" -d '{"productId":"p1"}' "$B/_actions/addToCart"; echo
curl -s -c /tmp/cja -b /tmp/cja -X POST -H 'content-type: application/json' -H "origin: $B" -d '{"productId":"p2"}' "$B/_actions/addToCart"; echo
curl -s -c /tmp/cja -b /tmp/cja "$B/api/cart"; echo
