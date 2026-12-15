#!/bin/bash
# session.load() with non-UUID id, and destroy()+set() in one request (p1 :4321)
B=http://127.0.0.1:4321; rm -f /tmp/cjl /tmp/cjd
echo "== load(custom id)"
curl -s -c /tmp/cjl -b /tmp/cjl "$B/api/sess-load?id=user-42-session"; echo
curl -s -c /tmp/cjl -b /tmp/cjl "$B/api/sess-load"; echo
echo "== load(uuid)"
rm -f /tmp/cjl; U=$(cat /proc/sys/kernel/random/uuid)
curl -s -c /tmp/cjl -b /tmp/cjl "$B/api/sess-load?id=$U"; echo
curl -s -c /tmp/cjl -b /tmp/cjl "$B/api/sess-load"; echo
echo "== destroy then set"
curl -s -c /tmp/cjd -b /tmp/cjd "$B/api/sess-destroy?step=init"; echo
curl -s -c /tmp/cjd -b /tmp/cjd -D - "$B/api/sess-destroy?step=logout" | grep -i set-cookie
curl -s -c /tmp/cjd -b /tmp/cjd "$B/api/sess-destroy"; echo
