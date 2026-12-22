#!/usr/bin/env bash
# Run only on the owner's VPS. No production payment or AI credential is requested.
set -euo pipefail
if [[ $EUID -ne 0 ]]; then echo "Run with sudo" >&2; exit 1; fi
repo="$(cd "$(dirname "${BASH_SOURCE[0]}")/.." && pwd)"
command -v python3 >/dev/null || { echo "Install python3 first"; exit 1; }
command -v systemctl >/dev/null || { echo "Requires systemd"; exit 1; }
node_bin="$(command -v node || true)"
if [[ -z "$node_bin" ]] || ! "$node_bin" -e 'if (+process.versions.node.split(".")[0] < 24) process.exit(1); require("node:sqlite")' 2>/dev/null; then
  echo "Node.js 24 LTS (with node:sqlite) is required. Install it first, then rerun this script." >&2
  exit 1
fi
if [[ "$(readlink -f "$node_bin")" == /home/* || "$(readlink -f "$node_bin")" == /root/* ]]; then
  echo "Use a system-wide Node.js binary, not a per-user nvm installation." >&2; exit 1
fi
command -v curl >/dev/null || { echo "Install curl first"; exit 1; }
# Do not install code from an incomplete checkout or overwrite the database.
"$node_bin" --check "$repo/backend/server.mjs"
if ! id qh-cloud-test >/dev/null 2>&1; then useradd --system --no-create-home --shell /usr/sbin/nologin qh-cloud-test; fi
install -d -o root -g root -m 755 /opt/quiet-helper-cloud-test
install -d -o root -g qh-cloud-test -m 750 /etc/quiet-helper-cloud-test
install -d -o qh-cloud-test -g qh-cloud-test -m 700 /var/lib/quiet-helper-cloud-test
install -m 644 "$repo/backend/server.mjs" "$repo/backend/operator.mjs" "$repo/backend/pilot.mjs" "$repo/backend/admin-page.mjs" "$repo/backend/checkout-page.mjs" "$repo/backend/providers.mjs" "$repo/backend/probe-providers.mjs" "$repo/backend/site-analytics.mjs" /opt/quiet-helper-cloud-test/
if [[ ! -e /etc/quiet-helper-cloud-test/config.json ]]; then
  umask 077
  python3 - <<'PY'
import os, json, getpass, secrets, tempfile, sys
# Python source is supplied on stdin via heredoc, so interactive input must
# explicitly come from the operator's terminal instead.
try:
    sys.stdin = open('/dev/tty', 'r')
except OSError:
    raise SystemExit('Запустите установщик в интерактивном SSH-терминале.')
p='/etc/quiet-helper-cloud-test/config.json'
merchant=input('Robokassa MerchantLogin (идентификатор магазина): ').strip()
p1=getpass.getpass('ТЕСТОВЫЙ пароль №1: ')
p2=getpass.getpass('ТЕСТОВЫЙ пароль №2: ')
alg=input('Хэш в тех. настройках (sha256 по умолчанию): ').strip().lower() or 'sha256'
if not merchant or not p1 or not p2 or p1==p2 or alg not in ('md5','sha1','sha256','sha384','sha512','ripemd160'):
    raise SystemExit('Некорректная конфигурация; файл не создан.')
config=dict(mode='test',aiMode='mock',merchantLogin=merchant,testPassword1=p1,testPassword2=p2,hashAlgorithm=alg,
    accessSecret=secrets.token_urlsafe(32),adminToken=secrets.token_urlsafe(32),
    port=8787,dbPath='/var/lib/quiet-helper-cloud-test/test.sqlite')
fd,tmp=tempfile.mkstemp(dir=os.path.dirname(p))
try:
    with os.fdopen(fd,'w') as f: json.dump(config,f,indent=2)
    os.chmod(tmp,0o640)
    os.replace(tmp,p)
finally:
    if os.path.exists(tmp): os.unlink(tmp)
PY
  chown root:qh-cloud-test /etc/quiet-helper-cloud-test/config.json
  chmod 640 /etc/quiet-helper-cloud-test/config.json
else
  echo "Existing configuration preserved (no change to passwords or database)."
fi
cat > /etc/systemd/system/quiet-helper-cloud-test.service <<UNIT
[Unit]
Description=Quiet Helper Cloud TEST and restricted manual pilot
After=network.target

[Service]
Type=simple
User=qh-cloud-test
Group=qh-cloud-test
WorkingDirectory=/opt/quiet-helper-cloud-test
ExecStart=$node_bin /opt/quiet-helper-cloud-test/server.mjs
Environment=QH_CONFIG=/etc/quiet-helper-cloud-test/config.json
Restart=on-failure
RestartSec=3
UMask=0077
NoNewPrivileges=true
PrivateTmp=true
ProtectHome=true
ProtectSystem=strict
ReadWritePaths=/var/lib/quiet-helper-cloud-test

[Install]
WantedBy=multi-user.target
UNIT
# Operator wrapper reads private config as root; no credentials appear in args.
cat > /usr/local/bin/qh-cloud-test <<WRAPPER
#!/bin/sh
exec '$node_bin' /opt/quiet-helper-cloud-test/operator.mjs "\$@"
WRAPPER
chmod 755 /usr/local/bin/qh-cloud-test
# Separate root-owned aggregate snapshot: no log permissions granted to application.
install -d -o root -g qh-cloud-test -m 750 /var/lib/quiet-helper-analytics-cache
install -m 644 "$repo/deploy/snapshot-analytics.py" "$repo/deploy/analytics-report.py" /opt/quiet-helper-cloud-test/
install -m 644 "$repo/deploy/quiet-helper-analytics-cache.service" "$repo/deploy/quiet-helper-analytics-cache.timer" /etc/systemd/system/
systemctl daemon-reload
systemctl enable --now quiet-helper-analytics-cache.timer
systemctl start --no-block quiet-helper-analytics-cache.service
systemctl enable quiet-helper-cloud-test.service
systemctl restart quiet-helper-cloud-test.service
for i in {1..15}; do
  if curl -fsS --max-time 2 http://127.0.0.1:8787/api/v1/health; then echo; break; fi
  if [[ $i -eq 15 ]]; then echo "Sandbox did not start. Check sudo journalctl -u quiet-helper-cloud-test --no-pager -n 40" >&2; exit 1; fi
  sleep 1
done
# This is only a snippet, not an automatic overwrite or reload of the live TLS server.
install -D -m 644 "$repo/deploy/cloud-test.nginx-snippet.conf" /etc/nginx/snippets/quiet-helper-cloud-test.conf
echo 'Sandbox installed locally. Include /etc/nginx/snippets/quiet-helper-cloud-test.conf inside the existing quiet-helper.ru HTTPS server block; nginx -t before reload.'
echo 'Use sudo qh-cloud-test create session; test orders remain mock. Admin panel is loopback-only.'
