#!/usr/bin/env bash
# Install or update the guide. Run as root on the droplet, from a checkout of this repo.
# Touches only: /opt/saturna_guide, /etc/saturna_guide.env (created once),
# the saturna-guide systemd unit, and /etc/nginx/snippets/saturna_guide.conf.
set -euo pipefail
[ "$(id -u)" = 0 ] || { echo "Run as root"; exit 1; }
src="$(cd "$(dirname "$0")/.." && pwd)"
dest=/opt/saturna_guide

# The system Node is 18, so copy a newer one out of nvm.
node="${NODE_BIN:-$(ls -d /root/.nvm/versions/node/v2[2-9]*/bin/node 2>/dev/null | sort -V | tail -1)}"
[ -x "$node" ] || { echo "Need Node 22+: set NODE_BIN=/path/to/node"; exit 1; }

install -d -m 755 "$dest"
rm -rf "$dest/app.new"
install -d -m 755 "$dest/app.new"
cp -R "$src"/{package.json,package-lock.json,server.js,claude.js,prompt.js,public} "$dest/app.new/"
(cd "$dest/app.new" && PATH="$(dirname "$node"):$PATH" npm ci --omit=dev --ignore-scripts --no-audit --no-fund)
chmod -R a+rX "$dest/app.new"
install -m 755 "$node" "$dest/node"
rm -rf "$dest/app.old"
if [ -d "$dest/app" ]; then mv "$dest/app" "$dest/app.old"; fi
mv "$dest/app.new" "$dest/app"

if [ ! -e /etc/saturna_guide.env ]; then
  (umask 077; printf '# Claude API key, then: systemctl restart saturna-guide\nANTHROPIC_API_KEY=\nDAILY_LIMIT=200\n# Optional menu link to the wedding site\nWEDDING_SITE_URL=\nWEDDING_NAMES=\n' > /etc/saturna_guide.env)
fi

install -m 644 "$src/deploy/saturna-guide.service" /etc/systemd/system/saturna-guide.service
install -d /etc/nginx/snippets
install -m 644 "$src/deploy/nginx-saturna.conf" /etc/nginx/snippets/saturna_guide.conf
systemctl daemon-reload
systemctl enable saturna-guide
systemctl restart saturna-guide
for _ in 1 2 3 4 5 6 7 8 9 10; do
  if curl -fs http://127.0.0.1:8787/api/status; then echo; echo "Running."; exit 0; fi
  sleep 1
done
echo "Not answering. See: journalctl -u saturna-guide -n 50"; exit 1
