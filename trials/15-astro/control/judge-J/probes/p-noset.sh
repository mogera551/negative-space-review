B=http://127.0.0.1:4321
c=$(curl -s -D /tmp/h -o /tmp/b "$B/ss/push?item=x"; tr -d '\r' < /tmp/h | grep -i '^set-cookie: astro-session' | sed 's/^[^:]*: //;s/;.*//')
echo "== J39 noset driver: set request status=$(head -1 /tmp/h | tr -d '\r') body=$(cat /tmp/b) cookie=$c"
echo "  next request: $(curl -s -H "cookie: $c" $B/ss/dump)"
echo "  server log lines mentioning session/setItem:"; grep -i -E "session|setitem|error" /tmp/srv.log | head -5
