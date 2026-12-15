B=http://127.0.0.1:4321
echo "== J15 hang driver: request with session cookie (get), 8s timeout"
curl -s -m 8 -o /dev/null -w "code=%{http_code} time=%{time_total}\n" -H "cookie: astro-session=11111111-1111-4111-8111-111111111111" "$B/ss/push?item=x"; echo "curl exit=$?"
echo "== J15 hang driver: request without cookie that only sets (persist at end), 8s"
curl -s -m 8 -o /dev/null -w "code=%{http_code} time=%{time_total}\n" "$B/ss/setkey?k=a"; echo "curl exit=$?"
echo "== J15 other routes still respond while hung requests are pending:"
curl -s -m 3 -o /dev/null -w "code=%{http_code} time=%{time_total}\n" "$B/vt/a"
