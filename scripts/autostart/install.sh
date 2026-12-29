#!/usr/bin/env bash
# Runs the new NMS web UI (port 3000) in the background and starts it when this server boots.
#   sudo ./install.sh            install and start
#   sudo ./install.sh remove     back to starting it by hand with npm run dev
set -euo pipefail
cd "$(dirname "$(readlink -f "$0")")"

if [ "${1:-}" != "remove" ] && ! systemctl is-active -q nms-web && [ -n "$(ss -ltnH 'sport = :3000')" ]; then
    echo "Port 3000 is in use. Stop npm run dev with Ctrl+C in its terminal. Nothing was changed."
    exit 1
fi
[ "$(id -u)" = 0 ] || { echo "Run it with sudo."; exit 1; }

if [ "${1:-}" = "remove" ]; then
    systemctl disable --now nms-web
    rm -f /etc/systemd/system/nms-web.service
    systemctl daemon-reload
    echo "Removed. Start the web UI by hand with npm run dev."
    exit 0
fi

install -m 644 nms-web.service /etc/systemd/system/
systemctl daemon-reload
systemctl enable nms-web
systemctl restart nms-web
echo "Waiting for the web UI..."
for _ in $(seq 60); do
    curl -s -o /dev/null --max-time 5 http://localhost:3000/ && { echo "nms-web: running on port 3000"; exit 0; }
    sleep 2
done
echo "The web UI does not answer. See: journalctl -u nms-web -n 50"
exit 1
