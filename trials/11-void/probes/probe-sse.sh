#!/bin/bash
B=${B:-http://localhost:5199}
for mode in signal none nokeep; do
  curl -s -N -m 1 "$B/sse/basic?mode=$mode&tag=$mode" > /tmp/sse-$mode.txt
done
sleep 3; echo "after 3s: $(curl -s $B/sse/state)"
sleep 3; echo "after 6s: $(curl -s $B/sse/state)"
echo "first frames (signal): $(head -c 120 /tmp/sse-signal.txt | tr '\n' '|')"
for m in interval zero event-nl data-nl undef retry bytes status noreturn; do
  out=$(curl -s -N -m 2 -D /tmp/h.txt "$B/sse/fail?m=$m" | head -c 200 | tr '\n' '|')
  echo "[$m] $(head -1 /tmp/h.txt | tr -d '\r') | $(grep -i '^content-type\|^x-extra' /tmp/h.txt | tr -d '\r' | tr '\n' ' ') | $out"
done
curl -s -m 2 "$B/sse/fail?m=after" >/dev/null; sleep 0.5; echo "[after] $(curl -s $B/sse/after)"
