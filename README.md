# Devour in Docker

[![image](https://github.com/oieduardorabelo/devour-docker/actions/workflows/image.yml/badge.svg)](https://github.com/oieduardorabelo/devour-docker/actions/workflows/image.yml)

Unofficial Docker image of [Devour](https://fahmiirsyadk.github.io/devour): logs, traces, metrics and uptime in one
small program. For `linux/amd64` and `linux/arm64`, made from the official release files (checksums are pinned).

One image, two modes, chosen with `DEVOUR_MODE`:

| | `dev` | `prod` (default) |
|---|---|---|
| Ingest, HTTP and gRPC (4318, 4317) | no key | key required |
| Read API (4319) | on, no key | off, or on with a key |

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
tests/test.sh devour:local
DEVOUR_IMAGE=devour:local docker compose -f compose.dev.yaml up -d
```

Every push to `main` runs [the workflow](.github/workflows/image.yml): it tests on amd64 and arm64, then publishes
the image. In a fork it publishes `ghcr.io/<owner>/<repo>`; set that package to public once in its GitHub settings.

## New Devour version

In `Dockerfile`, change `DEVOUR_VERSION` and the three checksums: two from `SHA256SUMS` of the release, and
the `sha256sum` of its `LICENSES.txt`.

## License

[MIT](LICENSE) for this repo. Devour is also MIT, by its own contributors; its licenses are in the image at
`/usr/share/licenses/devour/LICENSES.txt`.
