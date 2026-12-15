#!/bin/bash
# 確認用: 開発サーバー(または preview)に要求を送り、状態コード、主なヘッダー、本文の頭を出す
B=${B:-http://localhost:5199}
req() { # label method path [curl args...]
  local label=$1 m=$2 p=$3; shift 3
  local out; out=$(curl -s -m 5 -X "$m" -D /tmp/h.txt "$B$p" "$@" | head -c 300 | tr '\n' ' ')
  local st=$(head -1 /tmp/h.txt | tr -d '\r'); local ct=$(grep -i '^content-type' /tmp/h.txt | tr -d '\r')
  local extra=$(grep -i '^\(allow\|www-authenticate\|x-mw-\|location\)' /tmp/h.txt | tr -d '\r' | tr '\n' ' ')
  echo "[$label] $m $p => $st | $ct | $extra| $out"
}
req F-01 GET /api/ret/promise
req F-02a GET /api/ret/bigint
req F-02b GET /api/ret/circular
req F-03a GET /api/ret/date
req F-03b GET /api/ret/map
req F-04a GET /api/ret/zero
req F-04b GET /api/ret/false
req F-05 GET /api/ret/empty
req F-06a GET /api/ret/stream
req F-06b GET /api/ret/buffer
req F-06c GET /api/ret/blob
req F-ret-null GET /api/ret/null
req N-07 GET /api/ret/error
req C-01 GET /api/sync-throw
req C-02a GET /api/ret/string-throw
req C-02b GET /api/ret/null-throw
req F-07 HEAD /api/only-get
req F-07b GET /api/only-get
req F-09 PUT /api/only-get
req F-10 OPTIONS /api/only-get
req F-12 GET /api/lower
req F-15 POST /api/v/1 -H 'content-type: application/json' --data '{bad'
req F-16 POST /api/v/1 -F name=ada -F 'profile[name]=x'
req F-16b POST /api/v/1 --data 'name=ada&n=1'
req F-17 POST '/api/v/abc' -H 'content-type: application/json' --data '{"name":"a"}'
req F-18 POST '/api/v/abc?a=1' -H 'content-type: application/json' --data '{"name":""}'
req S-36 POST '/api/v/1?a=1&a=2' -H 'content-type: application/json' --data '{"name":"a"}'
req V-06 POST '/api/v/1' -H 'content-type: application/json' --data '{"name":"a"}'
req C-08 PUT /api/v/1 -H 'content-type: application/json' --data '{}'
req F-19 PATCH /api/v/1 -H 'content-type: application/json' --data '{}'
req F-20 GET /api/v/1
req S-22 POST /api/v/1 --data '__proto__[polluted]=1&name=a'
req S-24 POST /api/v/1 --data 'name=a&n[99999]=1'
req S-25 POST /api/v/1 --data "name=a&n$(printf '[a]%.0s' {1..40})=1"
req S-26a POST /api/v/1 --data 'name=a&profile=s&profile[name]=x'
req S-26b POST /api/v/1 --data 'name=a&profile[name]=x&profile=s'
req C-03 GET /api/mw
req C-03b GET /api/mw
req C-04 POST /api/mw
req C-05 PUT /api/mw
req S-37 PATCH /api/mw
req F-22 GET /api/basic -u ':pw'
req F-22b GET /api/basic
req C-06 PUT /api/basic -u 'u:p'
req F-26 GET /api/account/nothing-here
req N-17a GET /api/account
req N-17b POST /api/account
req N-17c GET /api/account/ -H 'x-auth: ok'
req S-14 GET /api/only-get/
req S-15 GET /API/only-get
