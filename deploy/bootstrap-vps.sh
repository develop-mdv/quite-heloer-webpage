#!/usr/bin/env bash
# First-time provisioning on Ubuntu. Run interactively after reviewing the files.
set -euo pipefail
[[ $EUID = 0 && $# = 1 ]] || { echo "Usage: sudo bash deploy/bootstrap-vps.sh PATH_TO_DEPLOY_PUBLIC_KEY"; exit 2; }
src=$(cd -- "$(dirname -- "$0")" && pwd)
key=$(awk 'NR == 1 {print $1 " " $2}' "$1")
[[ $key =~ ^ssh-ed25519\ [A-Za-z0-9+/=]+$ ]] || { echo 'An Ed25519 public key is required'; exit 2; }
ssh-keygen -lf "$1" >/dev/null
root=/var/www/quiet-helper
home=/var/lib/qh-deploy
if id qh-deploy >/dev/null 2>&1 || [[ -e "$home" || -e "$root" || -L "$root" ||
    -e /etc/nginx/sites-available/quiet-helper || -L /etc/nginx/sites-enabled/quiet-helper ]]; then
    echo 'Quiet Helper appears to have been configured. Follow the existing-install notes in the README.'
    exit 2
fi
apt-get update
apt-get install -y nginx certbot python3-certbot-nginx curl
nginx_config=$(nginx -T 2>&1)
if grep -Eq '^[[:space:]]*server_name[[:space:]].*quiet-helper\.ru([[:space:];]|$)' <<< "$nginx_config"; then
    echo 'The domain is already configured in another Nginx file; will not overwrite it.'
    exit 2
fi
useradd --system --user-group --home-dir "$home" --shell /bin/bash qh-deploy
install -d -o root -g root -m 755 "$home" "$home/.ssh" /usr/local/lib/quiet-helper
install -m 755 "$src/receive-release.py" /usr/local/lib/quiet-helper/receive-release.py
printf 'restrict,command="/usr/local/lib/quiet-helper/receive-release.py" %s\n' "$key" > "$home/.ssh/authorized_keys"
chmod 644 "$home/.ssh/authorized_keys"
install -d -o qh-deploy -g qh-deploy -m 755 "$root" "$root/releases"
install -m 644 "$src/quiet-helper.nginx.conf" /etc/nginx/sites-available/quiet-helper
ln -s /etc/nginx/sites-available/quiet-helper /etc/nginx/sites-enabled/quiet-helper
nginx -t
systemctl enable --now nginx
systemctl reload nginx
echo 'Copy the following public line to GitHub secret QH_DEPLOY_KNOWN_HOSTS:'
awk '{print "195.209.220.109 " $1 " " $2}' /etc/ssh/ssh_host_ed25519_key.pub
echo 'Once DNS points here and ports 80/443 are open, run:'
echo 'sudo certbot --nginx --redirect -d quiet-helper.ru'
