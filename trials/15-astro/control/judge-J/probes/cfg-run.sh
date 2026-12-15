#!/bin/bash
# build with given env and start server; usage: env X=Y cfg-run.sh
cd /home/user/arms/J/app
npx astro build > /tmp/build-$PROBE_DRIVER$PROBE_TAG.log 2>&1 || { tail -20 /tmp/build-$PROBE_DRIVER$PROBE_TAG.log; exit 1; }
grep -i -E "warn|error" /tmp/build-$PROBE_DRIVER$PROBE_TAG.log | grep -v "Astro.request.headers" | head -5
/home/user/arms/J/probes/server.sh start
