#!/bin/bash
# session ttl (config ttl: 2 s, key b with ttl 60) (p6 on :47434)
B=http://127.0.0.1:47434; rm -f /tmp/cjx
curl -s -c /tmp/cjx -b /tmp/cjx "$B/t?s=set"; echo
curl -s -c /tmp/cjx -b /tmp/cjx "$B/t"; echo
sleep 3
curl -s -c /tmp/cjx -b /tmp/cjx "$B/t"; echo
