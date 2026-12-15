#!/bin/bash
# J35: two processes, same build; session created on :4321 read on :4322
cd /home/user/arms/J/app
for d in lru fs; do
  PROBE_DRIVER=$d npx astro build > /tmp/build-$d.log 2>&1
  pkill -f dist/server/entry.mjs; sleep 0.5; rm -rf /tmp/probe-fs-sessions
  PORT=4321 HOST=127.0.0.1 nohup node dist/server/entry.mjs >/tmp/s1.log 2>&1 &
  PORT=4322 HOST=127.0.0.1 nohup node dist/server/entry.mjs >/tmp/s2.log 2>&1 &
  sleep 1.5
  c=$(curl -s -D - -o /dev/null 'http://127.0.0.1:4321/ss/push?item=x' | tr -d '\r' | grep -i '^set-cookie: astro-session' | sed 's/^[^:]*: //;s/;.*//')
  echo "== J35 driver=$d cookie=$c"
  echo "  read on same process :4321 -> $(curl -s -H "cookie: $c" http://127.0.0.1:4321/ss/dump)"
  echo "  read on other process :4322 -> $(curl -s -H "cookie: $c" http://127.0.0.1:4322/ss/dump)"
done
pkill -f dist/server/entry.mjs
