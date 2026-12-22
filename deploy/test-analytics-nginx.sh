#!/usr/bin/env bash
set -euo pipefail
tmp=$(mktemp -d)
trap 'nginx -p "$tmp/" -c "$tmp/nginx.conf" -s quit >/dev/null 2>&1 || true; rm -rf "$tmp"' EXIT
mkdir "$tmp/site"
sed "s|/var/log/quiet-helper-counts/events.log|$tmp/events.log|g" deploy/analytics.server.conf > "$tmp/analytics.conf"
cp deploy/analytics.http.conf "$tmp/http.conf"
cat > "$tmp/nginx.conf" <<EOF
pid $tmp/nginx.pid;
error_log $tmp/error.log;
events {}
http {
    access_log off;
    client_body_temp_path $tmp/client;
    proxy_temp_path $tmp/proxy;
    fastcgi_temp_path $tmp/fastcgi;
    uwsgi_temp_path $tmp/uwsgi;
    scgi_temp_path $tmp/scgi;
    include $tmp/http.conf;
    server {
        listen 127.0.0.1:18765;
        root $tmp/site;
        include $tmp/analytics.conf;
    }
}
EOF
nginx -p "$tmp/" -c "$tmp/nginx.conf" -t
nginx -p "$tmp/" -c "$tmp/nginx.conf"
base=http://127.0.0.1:18765/__qh_metrics
status() { curl --max-time 5 -s -o /dev/null -w '%{http_code}' "$@"; }
test "$(status "$base/page")" = 405
test "$(status -X POST "$base/page")" = 204
test "$(status -X POST -H 'Cookie: test=PRIVATE' -H 'Referer: https://example.com/PRIVATE' "$base/stable?PRIVATE=1")" = 204
test "$(status -X POST "$base/beta")" = 204
test "$(status -X POST "$base/unknown")" = 404
test "$(wc -l < "$tmp/events.log")" -eq 3
grep -Eq '^[0-9-]+ /__qh_metrics/stable$' "$tmp/events.log"
! grep -Eq 'PRIVATE|127\.0\.0\.1|unknown' "$tmp/events.log"
for i in $(seq 1 50); do status -X POST "$base/page"; echo; done > "$tmp/statuses"
grep -q '^429$' "$tmp/statuses"
accepted=$(grep -c '^204$' "$tmp/statuses")
test "$(wc -l < "$tmp/events.log")" -eq "$((3+accepted))"
echo "Anonymous metrics endpoint verified; rate-limited events not counted."
