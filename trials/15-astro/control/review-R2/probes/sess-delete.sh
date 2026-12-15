#!/bin/bash
# session.delete() on a request without a session cookie (p1 :4321). Counts files in the fs driver dir.
S=/home/user/arms/R2/app/node_modules/.astro/sessions
before=$(ls $S | wc -l)
for i in 1 2 3; do curl -s -D - -o /dev/null http://127.0.0.1:4321/api/del | grep -ci set-cookie | sed 's/^/set-cookie headers: /'; done
after=$(ls $S | wc -l)
echo "session files before=$before after=$after"; ls -t $S | head -1 | xargs -I{} cat $S/{}; echo
