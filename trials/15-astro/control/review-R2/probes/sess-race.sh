#!/bin/bash
# two concurrent cart updates on the same session (p1 :4321)
B=http://127.0.0.1:4321; rm -f /tmp/cjc
curl -s -c /tmp/cjc "$B/api/cart?item=first"; echo
curl -s -b /tmp/cjc "$B/api/cart?item=A" & curl -s -b /tmp/cjc "$B/api/cart?item=B" & wait; echo
curl -s -b /tmp/cjc "$B/api/cart"; echo
