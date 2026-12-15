#!/bin/bash
# Session probes: delete-then-set, destroy-then-set, lost update under concurrent requests
B=${BASE:-http://127.0.0.1:4321}
J=$(mktemp)
g(){ curl -s -b $J -c $J "$B/ss/delset?mode=$1" | grep -o '<pre id="out">.*</pre>'; }
echo "--- delete then set (same request)"; rm -f $J
g init; g read; g delset; g read
echo "--- control: set only"; rm -f $J
g init; g read
echo "--- destroy then set"; rm -f $J
g init; g read; g destroyset; g read
echo "--- delete, destroy, set"; rm -f $J
g init; g read; g delsetdestroy; g read
echo "--- concurrent: slow request A sets a, fast B sets b"; rm -f $J
curl -s -b $J -c $J "$B/ss/delset?mode=init" >/dev/null
curl -s -b $J "$B/ss/race?k=a&d=800" | grep -o '<pre id="out">.*</pre>' &
sleep 0.2
curl -s -b $J "$B/ss/race?k=b&d=0" | grep -o '<pre id="out">.*</pre>'
wait
curl -s -b $J "$B/ss/race?k=c&d=0" | grep -o '<pre id="out">.*</pre>'
