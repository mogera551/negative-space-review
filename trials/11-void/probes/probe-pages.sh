#!/bin/bash
B=${B:-http://localhost:5199}
O="Origin: $B"
req() { local label=$1 m=$2 p=$3; shift 3
  local out; out=$(curl -s -m 5 -X "$m" -D /tmp/h.txt "$B$p" "$@" | head -c 260 | tr '\n' ' ')
  local st=$(head -1 /tmp/h.txt | tr -d '\r'); local loc=$(grep -i '^location' /tmp/h.txt | tr -d '\r')
  echo "[$label] $m $p => $st | $loc | $out"; }
req F-35 POST /named -H "$O"
req F-36 POST '/named?foo' -H "$O"
req S-19 POST '/named?constructor' -H "$O"
req S-19b POST '/named?__proto__' -H "$O"
req S-18 POST '/named?update&delete' -H "$O"
req S-20 POST '/named?tab=x&update' -H "$O"
req S-21 POST '/named?update=1' -H "$O"
req F-38 PUT '/named?update' -H "$O"
req F-32 POST '/named?json' -H "$O"
req F-33 POST '/named?value' -H "$O"
req N-08 POST '/named?boom' -H "$O"
req V-08a POST '/named?http5' -H "$O"
req F-37 POST /noaction -H "$O"
req N-02a DELETE '/named?delete' -H 'Origin: http://evil.example'
req N-03 POST '/named?update' -H 'Origin: null'
req N-04 POST '/named?update' -H 'Sec-Fetch-Site: cross-site'
req N-05 POST '/named?update' -H 'Origin: http://localhost:5200'
req N-06 POST '/named?update' -H 'Origin: https://localhost:5199'
req N-noorigin POST '/named?update'
req V-01 POST '/named?update&tab=1' -H "$O" -H 'Accept: application/json'
req F-60 POST '/single?lfail=1' -H "$O"
req STATE GET /api/state
req ER-500 GET '/lerr'
req V-08b GET '/lerr?m=h500'
req F-51a GET '/lerr?m=h200'
req F-51b GET '/lerr?m=h302'
req F-52 GET '/lerr?m=res'
req F-53 GET '/lerr?m=404'
req F-58 HEAD '/lerr?m=h500'
req N-09 GET '/?mwthrow=1'
req F-31 GET '/api/only-get?mwnf=1'
req F-31b GET '/?mwnf=1'
