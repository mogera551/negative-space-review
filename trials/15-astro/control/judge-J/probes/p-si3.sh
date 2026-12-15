B=http://127.0.0.1:4321
for u in alice bob; do
  url=$(curl -s -H "cookie: user=$u" $B/si/personal | grep -o '<link rel="preload" as="fetch" href="[^"]*"' | sed 's/.*href="//;s/"$//;s/&amp;/\&/g')
  echo "page for $u -> island url: $url"
done
echo "--- island response headers (alice):"
curl -s -D - -o /tmp/isl.html -H "cookie: user=alice" "$B$url" | tr -d '\r' | grep -i -E "^HTTP|cache-control|vary|content-type"
cat /tmp/isl.html; echo
echo "--- J33 replay the same encrypted URL with another user's cookie:"
curl -s -o - -w " status=%{http_code}\n" -H "cookie: user=mallory" "$B$url"
echo "--- J33 tampered p param:"
curl -s -o /dev/null -w "status=%{http_code}\n" "$B${url/e=/e=AA}"
