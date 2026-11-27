# syntax=docker/dockerfile:1

# The build only produces static files, which are identical on every CPU, so it runs
# natively on the build machine. Only the tiny runtime stage is per-platform, which
# keeps multi-arch CI builds from crawling through arm64 emulation.
FROM --platform=$BUILDPLATFORM node:24-alpine AS build
WORKDIR /app
ENV PLAYWRIGHT_SKIP_BROWSER_DOWNLOAD=1
COPY package.json package-lock.json ./
RUN npm ci
COPY . .
RUN npm run build

# The models and runtimes a few tools fetch on first use (shared/models.mjs): copied from
# node_modules or downloaded at pinned revisions and checked by hash, with one fixed time stamp, so
# the layer below stays the same image layer until a model changes and the NAS pulls it only then.
# The stage lays out the whole path, /layer/app/models, and stamps app/ too: a COPY --link into
# ./models would create /app in the layer itself, with the build's own time, and every build's layer
# would differ (2026-11-26: c6d6e93 and 3ded423, the same 99.5 MB under two digests).
FROM build AS models
RUN node scripts/models.mjs --out /layer/app/models && touch -d '2026-01-01 00:00:00' /layer/app

# The server has zero dependencies, so the runtime image is just Node + the built app.
# Fundus keeps no state on the server: every tool works on the device, and the server only
# hands out the page (and forwards Census's visit counts).
FROM node:24-alpine
WORKDIR /app
ENV NODE_ENV=production PORT=8080 TZ=Europe/Berlin
COPY --link --from=models /layer/ /
COPY --from=build /app/dist ./dist
COPY server ./server
COPY shared ./shared
# Folio's config helper (Dashboard's defaults), at the path server/server.mjs imports it from.
COPY vendor/ewo/elements/config-server.js vendor/ewo/elements/config-core.js ./vendor/ewo/elements/
COPY package.json ./
USER node
EXPOSE 8080
# Every ~14 minutes at Fundus's own slot, so no two containers line up (plans/nas-load.md).
# Shell form so $PORT expands: the NAS stack runs on a different port than the default.
HEALTHCHECK --interval=824s --timeout=10s --start-period=60s --retries=3 CMD wget -qO- "http://127.0.0.1:${PORT}/healthz" || exit 1
CMD ["node", "server/server.mjs"]
