# syntax=docker/dockerfile:1
# A web page for Devour: static files, and a proxy to its read API.
# The files are the same for every processor, so they are built only once.
FROM --platform=$BUILDPLATFORM node:26-alpine@sha256:5f34ae846dc28d3666d2929d94301a3cf79ca946c36f467525ee869dfb171e33 AS build
WORKDIR /ui
COPY package.json package-lock.json ./
RUN npm ci --no-fund --no-audit
COPY . .
RUN npm run typecheck && npm test && npm run build

FROM caddy:2-alpine@sha256:003a97808e781aa9f7e75cc2f43d34d461099031faf5e20faefb9f61126836f0
# Port 8080 needs no rights. With them, Caddy does not start under `cap_drop: ALL`.
RUN setcap -r /usr/bin/caddy && adduser -D -H -u 10001 ui
COPY Caddyfile /etc/caddy/Caddyfile
COPY --from=build /ui/dist /srv
LABEL org.opencontainers.image.title="devour-ui" \
      org.opencontainers.image.description="Unofficial web UI for Devour" \
      org.opencontainers.image.licenses="MIT"
ENV XDG_CONFIG_HOME=/tmp XDG_DATA_HOME=/tmp
USER ui
EXPOSE 8080
HEALTHCHECK --interval=30s --timeout=5s --start-period=10s --start-interval=1s \
    CMD wget -q -T 3 -O /dev/null http://127.0.0.1:8080/
