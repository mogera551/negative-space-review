#!/bin/bash
# session value types round trip across requests (p1 :4321)
B=http://127.0.0.1:4321; rm -f /tmp/cjt
curl -s -c /tmp/cjt -b /tmp/cjt "$B/api/types?step=set"; echo
curl -s -c /tmp/cjt -b /tmp/cjt "$B/api/types"; echo
