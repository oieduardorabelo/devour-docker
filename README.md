# Devour in Docker

[![image](https://github.com/oieduardorabelo/devour-docker/actions/workflows/image.yml/badge.svg)](https://github.com/oieduardorabelo/devour-docker/actions/workflows/image.yml)

Unofficial Docker image of [Devour](https://fahmiirsyadk.github.io/devour): logs, traces, metrics and uptime in one
small program. For `linux/amd64` and `linux/arm64`, made from the official release files (checksums are pinned).

One image, two modes, chosen with `DEVOUR_MODE`:

| | `dev` | `prod` (default) |
|---|---|---|
| Ingest, HTTP and gRPC (4318, 4317) | no key | key required |
| Read API (4319) | on, no key | off, or on with a key |
| [Web UI](#web-ui) (4320), a second image | on, no key | off, or on with the key of the read API |

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/trace-dark.png">
  <img alt="One trace in the web UI: overview, timeline of spans, and where the time went" src="docs/trace-light.png">
</picture>

## Image

```bash
docker pull ghcr.io/oieduardorabelo/devour-docker:latest
```

Tags: `latest`, and the Devour version, such as `0.1.2`. The compose files are in this repo:

```bash
git clone https://github.com/oieduardorabelo/devour-docker && cd devour-docker
```

## Dev

```bash
docker compose -f compose.dev.yaml up -d
docker compose -f compose.dev.yaml exec devour devour tui
```

Open the web UI at http://localhost:4320.

Send OpenTelemetry data to `http://localhost:4318` or `localhost:4317` (gRPC). Read it at
`http://localhost:4319/api/services`. Without compose:

```bash
docker run -d --name devour -e DEVOUR_MODE=dev -v devour-data:/devour-data \
  -p 127.0.0.1:4317:4317 -p 127.0.0.1:4318:4318 -p 127.0.0.1:4319:4319 ghcr.io/oieduardorabelo/devour-docker
```

Dev mode has no login. Keep `127.0.0.1:` in the ports.

## Prod

Make a key. Your applications get the key, the server gets only the hash:

```bash
docker run --rm ghcr.io/oieduardorabelo/devour-docker key
```

Put the hash in `.env`:

```bash
DEVOUR_INGEST_KEY_HASH=<hash>
# Optional, turns on the read API. Use another key.
DEVOUR_API_KEY_HASH=<hash>
```

```bash
docker compose -f compose.prod.yaml up -d
```

Senders use `OTEL_EXPORTER_OTLP_HEADERS="authorization=Bearer%20<key>"`.

- Devour has no TLS. The compose file opens ports only on `127.0.0.1`; put a TLS proxy (Caddy, nginx) in front.
- The read API answers only to the host name `localhost`. A proxy, or another container, must send `Host: localhost`.
- Compose keeps 30 days that have data (`DEVOUR_RETENTION_DAYS`). With plain `docker run`, nothing is deleted.

## Web UI

Devour itself has no web page. This repo adds one, in its own small image: `ghcr.io/oieduardorabelo/devour-docker-ui`.
It shows services, logs, traces, errors, and uptime, live. It only reads.

In a trace: drag over the overview to zoom, and click a span for its details. Keys, after a click on a span: up and
down choose, left folds, right unfolds, Esc closes. "Find same" on an attribute lists other traces that have it.

The list of traces:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/traces-dark.png">
  <img alt="List of traces, with a dot for each trace: when it began and how long it took" src="docs/traces-light.png">
</picture>

A chosen span, with its attributes and logs:

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/span-dark.png">
  <img alt="A chosen span of a trace, with its details in a side panel" src="docs/span-light.png">
</picture>

Dev compose starts it by itself. In prod, set `DEVOUR_API_KEY_HASH`, and:

```bash
docker compose -f compose.prod.yaml --profile ui up -d
```

It asks for the API key (the key, not the hash) and keeps it only in that browser tab.

| Setting | Means | Default |
|---|---|---|
| `DEVOUR_UI_HOSTS` | host names of the UI, with spaces between. Others are refused | `localhost 127.0.0.1` |
| `DEVOUR_API` | where the read API is | `devour:4319` |

Your TLS proxy only has to send your host name on to `127.0.0.1:4320`.

To work on the UI, with hot reload:

```bash
docker compose -f compose.dev.yaml up -d devour
cd ui && npm install && npm run dev
```

## Settings

| What | How |
|---|---|
| Data | volume `/devour-data`. A folder of the host must be writable for user `10001` |
| Checks, alerts, notices | mount a file at `/etc/devour/uptime.json`, see [examples/uptime.json](examples/uptime.json) |
| Other `devour serve` options | add them at the end: `docker run ... ghcr.io/oieduardorabelo/devour-docker --retention-days 30` |
| Other commands | `docker exec -it devour devour tui`, `devour logs`, `devour errors`, ... |
| AI agents (MCP) | `docker exec -i devour devour mcp` |

Devour needs up to 10 seconds to store everything when it stops. Use `docker stop -t 15`; the compose files do this.

## Build and test your own

```bash
docker build -t devour:local .
docker build -t devour-ui:local ui
tests/test.sh devour:local
tests/test-ui.sh devour:local devour-ui:local
DEVOUR_IMAGE=devour:local DEVOUR_UI_IMAGE=devour-ui:local docker compose -f compose.dev.yaml up -d
```

Every push to `main` runs [the workflow](.github/workflows/image.yml): it tests on amd64 and arm64, then publishes
both images. In a fork they are `ghcr.io/<owner>/<repo>` and `ghcr.io/<owner>/<repo>-ui`.

## New Devour version

In `Dockerfile`, change `DEVOUR_VERSION` and the three checksums: two from `SHA256SUMS` of the release, and
the `sha256sum` of its `LICENSES.txt`. The types in `ui/src/api.ts` are made for the read API of that version, so
look at the UI too.

## License

[MIT](LICENSE) for this repo. Devour is also MIT, by its own contributors; its licenses are in the image at
`/usr/share/licenses/devour/LICENSES.txt`.
