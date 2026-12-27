#!/bin/bash
# tests/test-ui.sh <image> <ui image>   Checks the UI image with a real Devour behind it, as compose.prod.yaml runs it.
set -euo pipefail
cd "$(dirname "$0")/.."
export DEVOUR_IMAGE=$1 DEVOUR_UI_IMAGE=$2 DEVOUR_UI_HOSTS="localhost 127.0.0.1 logs.example"
keys=$(docker run --rm "$DEVOUR_IMAGE" key)
key=$(awk '$1 == "key" { print $3 }' <<<"$keys")
DEVOUR_INGEST_KEY_HASH=$(awk '$1 == "hash" { print $3 }' <<<"$keys")
export DEVOUR_INGEST_KEY_HASH DEVOUR_API_KEY_HASH=$DEVOUR_INGEST_KEY_HASH
override=$(mktemp)
# Free ports, so that it can run beside a Devour of the user.
cat >"$override" <<'Y'
services:
  devour: { ports: !override ["127.0.0.1::4318"] }
  ui: { ports: !override ["127.0.0.1::8080"] }
Y
compose() { docker compose -p "devour-ui-test-$$" -f compose.prod.yaml -f "$override" --profile ui "$@"; }
trap 'compose down -v >/dev/null 2>&1; rm -f "$override"' EXIT
fail() { echo "FAIL: $*"; exit 1; }
same() { [ "$2" = "$3" ] || fail "$1: expected '$2', got '$3'"; echo "ok: $1"; }
has() { case "$3" in *"$2"*) echo "ok: $1" ;; *) fail "$1: no '$2' in: $3" ;; esac; }
status() { curl -s -m 10 -o /dev/null -w '%{http_code}' "$@" || true; }

compose up -d --no-build --wait >/dev/null 2>&1 || { compose logs; fail "does not start"; }
ui=http://$(compose port ui 8080)
page=$(curl -s "$ui/")
has "the page is there" '<div id="root">' "$page"
script=$(grep -oE '/assets/[^"]+\.js' <<<"$page")
same "its script is there" 200 "$(status "$ui$script")"
has "the page has a content security policy" "default-src 'self'" "$(curl -sI "$ui/")"
same "the API needs the key" 401 "$(status "$ui/api/state")"
has "the API works with the key" '"newest"' "$(curl -s -H "authorization: Bearer $key" "$ui/api/state")"
same "a host name from the settings works" 200 "$(status -H 'Host: logs.example' "$ui/")"
same "another host name is refused" 403 "$(status -H 'Host: evil.example' "$ui/api/state")"
same "other websites are refused" 403 "$(status -H 'Sec-Fetch-Site: cross-site' -H "authorization: Bearer $key" "$ui/api/state")"
same "it does not run as root" 10001 "$(compose exec -T ui id -u)"
echo "all passed"
