#!/bin/sh
set -eu

stamp=node_modules/.expo-package-lock.sha256
if sha256sum -c "$stamp" >/dev/null 2>&1; then
    npm run --silent postinstall
else
    echo "[Expo] Installing locked mobile dependencies"
    npm ci --no-audit --no-fund
    sha256sum package-lock.json > "$stamp"
fi

exec "$@"
