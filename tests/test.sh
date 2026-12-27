#!/bin/bash
# tests/test.sh <image>   Checks the image from outside. The groups run at the same time.
set -euo pipefail
cd "$(dirname "$0")/.."
image=$1
run=devour-test-$$
SENDER=ghcr.io/open-telemetry/opentelemetry-collector-contrib/telemetrygen:latest
work=$(mktemp -d)
cleanup() {
    docker ps -aq --filter "label=$run" | xargs docker rm -fv >/dev/null 2>&1 || true
    docker volume rm "$run" >/dev/null 2>&1 || true
    rm -rf "$work"
}
trap cleanup EXIT

fail() { echo "FAIL: $*"; exit 1; }
ok() { echo "ok: $*"; }
same() { [ "$2" = "$3" ] || fail "$1: expected '$2', got '$3'"; ok "$1"; }
start() { local name=$1; shift; docker run -d --label "$run" --name "$run-$name" -p 127.0.0.1::4317 -p 127.0.0.1::4318 -p 127.0.0.1::4319 "$@" >/dev/null; }
healthy() {
    for _ in $(seq 60); do
        case "$(docker inspect -f '{{.State.Status}} {{.State.Health.Status}}' "$run-$1")" in
            "running healthy") ok "$1 is healthy"; return ;;
            exited*) break ;;
        esac
        sleep 0.5
    done
    docker logs "$run-$1"; fail "$1 is not healthy"
}
url() { echo "http://$(docker port "$run-$1" "$2/tcp" | head -1)"; }
status() { curl -s -m 10 -o /dev/null -w '%{http_code}' "$@" || true; }
send() { # <url> <text> [curl options]
    local to=$1 text=$2; shift 2
    status "$@" -H 'content-type: application/json' "$to/v1/logs" -d '{"resourceLogs":[{"resource":{"attributes":[{"key":"service.name","value":{"stringValue":"shop"}}]},"scopeLogs":[{"logRecords":[{"timeUnixNano":"'"$(date +%s)"'000000000","severityNumber":17,"severityText":"ERROR","body":{"stringValue":"'"$text"'"}}]}]}]}'
}
shows() { # <what> <text> <command...>
    local what=$1 text=$2; shift 2
    for _ in $(seq 20); do case "$("$@" 2>&1)" in *"$text"*) ok "$what"; return ;; esac; sleep 0.5; done
    "$@" || true; fail "$what: no '$text'"
}
grpc() { local name=$1; shift; docker run --rm --label "$run" --network "container:$run-$name" "$SENDER" traces --otlp-insecure --otlp-endpoint 127.0.0.1:4317 --traces 1 --service grpc-sender "$@" >/dev/null 2>&1; }

group_dev() {
    docker volume create "$run" >/dev/null
    start dev -e DEVOUR_MODE=dev -v "$run:/devour-data" "$image"; healthy dev
    same "dev takes logs without a key" 200 "$(send "$(url dev 4318)" hello-dev)"
    shows "dev read API shows the log" hello-dev curl -s "$(url dev 4319)/api/logs"
    grpc dev || fail "dev takes gRPC"
    shows "dev shows the gRPC trace" grpc-sender docker exec "$run-dev" devour spans
    same "last log before stop is accepted" 200 "$(send "$(url dev 4318)" last-words)"
    docker stop -t 15 "$run-dev" >/dev/null
    same "dev stops cleanly" 0 "$(docker inspect -f '{{.State.ExitCode}}' "$run-dev")"
    docker start "$run-dev" >/dev/null; healthy dev
    shows "data is kept after a restart" last-words docker exec "$run-dev" devour logs
}
group_prod() {
    local keys key hash
    keys=$(docker run --rm "$image" key)
    key=$(awk '$1 == "key" { print $3 }' <<<"$keys"); hash=$(awk '$1 == "hash" { print $3 }' <<<"$keys")
    start prod --read-only --cap-drop ALL --security-opt no-new-privileges -e DEVOUR_INGEST_KEY_HASH="$hash" -e DEVOUR_API_KEY_HASH="$hash" "$image" --retention-days 30; healthy prod
    same "prod refuses logs without a key" 401 "$(send "$(url prod 4318)" no)"
    same "prod takes logs with the key" 200 "$(send "$(url prod 4318)" hello-prod -H "authorization: Bearer $key")"
    same "prod read API refuses without a key" 401 "$(status "$(url prod 4319)/api/logs")"
    shows "prod read API works with the key" hello-prod curl -s -H "authorization: Bearer $key" "$(url prod 4319)/api/logs"
    grpc prod --otlp-header "authorization=\"Bearer $key\"" || fail "prod takes gRPC with the key"
    shows "prod shows the gRPC trace" grpc-sender docker exec "$run-prod" devour spans
    same "prod does not run as root" 10001 "$(docker exec "$run-prod" id -u)"
    docker stop -t 15 "$run-prod" >/dev/null
    same "prod stops cleanly" 0 "$(docker inspect -f '{{.State.ExitCode}}' "$run-prod")"
}
group_prod_minimal() {
    local hash; hash=$(docker run --rm "$image" key | awk '$1 == "hash" { print $3 }')
    start min -e DEVOUR_INGEST_KEY_HASH="$hash" -v "$PWD/examples/uptime.json:/etc/devour/uptime.json:ro" "$image"; healthy min
    same "prod without an API key has no read API" 000 "$(status "$(url min 4319)/api/logs")"
    shows "the settings file is used" "website" docker exec "$run-min" devour uptime
    shows "HTTPS checks work" " up " docker exec "$run-min" devour uptime
    docker stop -t 15 "$run-min" >/dev/null
    same "prod without read API stops cleanly" 0 "$(docker inspect -f '{{.State.ExitCode}}' "$run-min")"
}
refused() { # <what> <text> <docker run options...>
    local what=$1 text=$2 out code=0; shift 2
    out=$(docker run --rm --label "$run" "$@" 2>&1) || code=$?
    [ "$code" = 2 ] || fail "$what: exit code $code: $out"
    case "$out" in *"$text"*) ok "$what" ;; *) fail "$what: $out" ;; esac
}
crash() { # <process>
    local name=crash-$1 state
    start "$name" -e DEVOUR_MODE=dev "$image"; healthy "$name"
    docker exec "$run-$name" pkill -KILL -of "$1" || fail "cannot kill $1"
    for _ in $(seq 40); do
        state=$(docker inspect -f '{{.State.Status}} {{.State.ExitCode}}' "$run-$name")
        case "$state" in
            "exited 0") fail "exit code 0 after $1 was killed" ;;
            exited*) ok "container ends ($state) when $1 is killed"; return ;;
        esac
        sleep 0.5
    done
    fail "container lives on without $1"
}
group_crash_serve() { crash serve; }
group_crash_web() { crash web; }
group_crash_socat() { crash socat; }
group_other() {
    refused "prod is the default and needs a key" DEVOUR_INGEST_KEY_HASH "$image"
    refused "an unknown mode is refused" "use dev or prod" -e DEVOUR_MODE=x "$image"
    refused "dev refuses keys" "has no keys" -e DEVOUR_MODE=dev -e DEVOUR_API_KEY_HASH=x "$image"
    refused "fixed options are refused" "set by the mode" -e DEVOUR_MODE=dev "$image" --listen 0.0.0.0:1
    DEVOUR_IMAGE=$image docker compose -f compose.dev.yaml config -q
    DEVOUR_IMAGE=$image DEVOUR_INGEST_KEY_HASH=x docker compose -f compose.prod.yaml config -q
    ok "compose files are valid"
}

docker pull -q "$SENDER" >/dev/null
groups="dev prod prod_minimal crash_serve crash_web crash_socat other"
for g in $groups; do ( "group_$g" ) >"$work/$g" 2>&1 & echo $! >"$work/$g.pid"; done
bad=0
for g in $groups; do wait "$(cat "$work/$g.pid")" || bad=1; echo "== $g"; cat "$work/$g"; done
if [ "$bad" != 0 ]; then echo "some failed"; exit 1; fi
echo "all passed"
