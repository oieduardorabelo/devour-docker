# syntax=docker/dockerfile:1
# Runs Devour (https://github.com/fahmiirsyadk/devour) from its official release files.
ARG DEVOUR_VERSION=0.1.2

# One stage per processor. Only the one that is needed gets downloaded.
FROM scratch AS release-amd64
ARG DEVOUR_VERSION
ADD --chmod=755 --checksum=sha256:89b158f8e2d16fc7bb6144c30ab63c02c9eb1a6601d7397d56404c4ef506e952 \
    https://github.com/fahmiirsyadk/devour/releases/download/v${DEVOUR_VERSION}/devour-linux-x86_64 /devour

FROM scratch AS release-arm64
ARG DEVOUR_VERSION
ADD --chmod=755 --checksum=sha256:d54c2aead787bee2297249c7d767f191b16c242550db9b320ba9518e67becf3e \
    https://github.com/fahmiirsyadk/devour/releases/download/v${DEVOUR_VERSION}/devour-linux-arm64 /devour

ARG TARGETARCH
FROM release-${TARGETARCH} AS release

FROM alpine:3.22@sha256:49340b346798875b5592e5d420241f2f9cfba5f47e62ebb1446a1b34734e898f
ARG DEVOUR_VERSION
# socat: `devour web` (and keyless `devour serve`) listen only on 127.0.0.1 inside the container.
# ca-certificates-bundle: HTTPS checks and notices. bash: see entrypoint.sh.
RUN apk add --no-cache bash ca-certificates-bundle socat \
    && adduser -D -H -u 10001 devour \
    && install -d -o devour -g devour /devour-data
COPY --from=release /devour /usr/local/bin/devour
ADD --chmod=644 --checksum=sha256:f10544d24815b86415d042600824028ce8cb59333329c35ae900146978e44859 \
    https://github.com/fahmiirsyadk/devour/releases/download/v${DEVOUR_VERSION}/LICENSES.txt /usr/share/licenses/devour/LICENSES.txt
COPY --chmod=755 entrypoint.sh /usr/local/bin/entrypoint.sh

LABEL org.opencontainers.image.title="devour" \
      org.opencontainers.image.description="Unofficial image of Devour: logs, traces, metrics and uptime" \
      org.opencontainers.image.version="${DEVOUR_VERSION}" \
      org.opencontainers.image.licenses="MIT"

ENV DEVOUR_MODE=prod
# Devour's own default folder is ./devour-data, so `docker exec <name> devour tui` finds the data.
WORKDIR /
VOLUME /devour-data
USER devour
EXPOSE 4317 4318 4319
STOPSIGNAL SIGTERM
# There is no health path. Any HTTP answer means that the server works.
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s \
    CMD wget -S -T 3 -O /dev/null http://127.0.0.1:4318/ 2>&1 | grep -q 'HTTP/1.1 '
ENTRYPOINT ["entrypoint.sh"]
