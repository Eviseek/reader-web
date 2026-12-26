#!/bin/sh
# Makes the HTTPS certificate that `pnpm dev:https` serves, so a phone on the same Wi-Fi gets a
# secure context (crypto.subtle and crypto.randomUUID need one). macOS only. Needs mkcert
# (`brew install mkcert`, then `mkcert -install` once). Rerun when the Wi-Fi IP changes.
set -e
cd "$(dirname "$0")/.."

if ! command -v mkcert >/dev/null 2>&1; then
  echo "mkcert not found: brew install mkcert && mkcert -install" >&2
  exit 1
fi

HOST="$(scutil --get LocalHostName).local"
IP="$(ipconfig getifaddr en0 || true)"

mkdir -p certificates
# $IP unquoted on purpose: when it's empty (no Wi-Fi), it adds no argument.
mkcert -key-file certificates/dev-key.pem -cert-file certificates/dev-cert.pem \
  localhost 127.0.0.1 ::1 "$HOST" $IP

echo
echo "Now run: pnpm dev:https"
echo "On the phone open: https://$HOST:3000${IP:+  (or https://$IP:3000)}"
echo "The phone must trust mkcert's root CA once: $(mkcert -CAROOT)/rootCA.pem (see README)."
