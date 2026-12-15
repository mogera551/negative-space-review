#!/bin/bash
# malformed POST bodies to the server island endpoint (p1 :4321)
for body in 'null' '{}' '"x"' '{"encryptedComponentExport":1}'; do
  printf '%-40s -> ' "$body"; curl -s -o /dev/null -w '%{http_code}\n' -X POST -H 'content-type: application/json' --data "$body" http://127.0.0.1:4321/_server-islands/Isl
done
