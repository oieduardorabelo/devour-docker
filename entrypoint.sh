#!/bin/bash
# bash, because `wait -n` of busybox does not see processes that end with an error.
# entrypoint.sh [serve] [serve options]  runs the server in DEVOUR_MODE
# entrypoint.sh <other command> ...      runs that devour command
set -eu

CONFIG=/etc/devour/uptime.json

stop() { echo "devour image: $*" >&2; exit 2; }

case "${1:-}" in
    '' | -*) ;;
    serve) shift ;;
    *) exec devour "$@" ;;
esac

ingest_hash=${DEVOUR_INGEST_KEY_HASH:-}
api_hash=${DEVOUR_API_KEY_HASH:-}

# The only place that knows what a mode means.
#   listen   where `devour serve` listens
#   forward  <public port>:<port on 127.0.0.1>, for what cannot listen publicly itself
#   web      whether the read API runs
mode=${DEVOUR_MODE:-prod}
case "$mode" in
    dev)
        [ -z "$ingest_hash$api_hash" ] || stop "dev mode has no keys; unset DEVOUR_INGEST_KEY_HASH and DEVOUR_API_KEY_HASH, or use DEVOUR_MODE=prod"
        listen="127.0.0.1:14318"
        forward="4318:14318 4317:14318 4319:14319"
        web=yes
        ;;
    prod)
        [ -n "$ingest_hash" ] || stop "prod mode needs DEVOUR_INGEST_KEY_HASH. Make a key and its hash with: docker run --rm <image> key
To try Devour without keys: DEVOUR_MODE=dev"
        listen="0.0.0.0:4318 0.0.0.0:4317"
        if [ -n "$api_hash" ]; then web=yes forward="4319:14319"; else web=no forward=""; fi
        ;;
    *) stop "DEVOUR_MODE=$mode: use dev or prod" ;;
esac

# These are fixed by the image.
for arg in "$@"; do
    case "$arg" in
        --help) exec devour serve --help ;;
        --listen) stop "--listen is set by the mode; choose ports with docker run -p" ;;
        --data-dir) stop "--data-dir is always /devour-data; mount your folder there" ;;
        --uptime) stop "--uptime is always $CONFIG; mount your file there" ;;
        --ingest-key-hash) stop "use DEVOUR_INGEST_KEY_HASH" ;;
    esac
done

for address in $listen; do set -- --listen "$address" "$@"; done
[ -z "$ingest_hash" ] || set -- --ingest-key-hash "$ingest_hash" "$@"
[ ! -e "$CONFIG" ] || set -- --uptime "$CONFIG" "$@"
echo "devour image: $mode mode"

# Alone, Devour gets the signals itself.
[ "$web" = yes ] || exec devour serve "$@"

stopping=no
serve=
trap 'stopping=yes; [ -z "$serve" ] || kill -TERM "$serve" 2>/dev/null || :' TERM INT

devour serve "$@" &
serve=$!
# Its message names the inner port, which nobody can open.
if [ -n "$api_hash" ]; then devour web --port 14319 --api-key-hash "$api_hash" >/dev/null &
else devour web --port 14319 >/dev/null & fi
others=$!
for pair in $forward; do
    # -t: an answer may still come after the sender has closed its side.
    socat -t 30 "TCP-LISTEN:${pair%:*},fork,reuseaddr,max-children=64" "TCP:127.0.0.1:${pair#*:}" &
    others="$others $!"
done
[ "$stopping" = no ] || kill -TERM "$serve" 2>/dev/null || :

# Any process that ends, ends the container, so that a restart policy can act.
code=0 ended=
wait -n -p ended || code=$?
if [ "$stopping" = no ]; then
    echo "devour image: a process ended (exit code $code); stopping" >&2
    [ "$code" != 0 ] || code=1
    kill -TERM "$serve" 2>/dev/null || :
    wait "$serve" || :
elif [ "${ended:-}" != "$serve" ]; then
    # Devour stores what it accepted. A second signal must not cut this short.
    while :; do
        code=0
        wait "$serve" || code=$?
        kill -0 "$serve" 2>/dev/null || break
    done
fi
# shellcheck disable=SC2086
kill -TERM $others 2>/dev/null || :
exit "$code"
