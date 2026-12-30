# One image for the app and for the nightly backup (see compose.yaml).
FROM node:24-bookworm-slim AS base
ENV NEXT_TELEMETRY_DISABLED=1 PUPPETEER_SKIP_DOWNLOAD=1
RUN corepack enable
WORKDIR /app
# The path of the web address the app runs under. Has to be known when building.
ARG BASE_PATH=/claypixels
ENV NEXT_PUBLIC_BASE_PATH=$BASE_PATH

FROM base AS build
COPY package.json pnpm-lock.yaml pnpm-workspace.yaml ./
RUN pnpm install --frozen-lockfile
COPY . .
RUN pnpm build && pnpm prune --prod

FROM base
# Chromium makes the worksheet PDFs. The fonts cover Latvian and Lithuanian letters and emoji.
RUN apt-get update \
  && apt-get install -y --no-install-recommends chromium fonts-liberation fonts-dejavu-core fonts-noto-color-emoji \
  && rm -rf /var/lib/apt/lists/* \
  && mkdir -p /data /backup && chown node:node /data /backup
ENV NODE_ENV=production PUPPETEER_EXECUTABLE_PATH=/usr/bin/chromium DATA_DIR=/data BACKUP_DIR=/backup COREPACK_ENABLE_DOWNLOAD_PROMPT=0
COPY --from=build --chown=node:node /app ./
USER node
# Keeps pnpm in the image, so starting needs no internet.
RUN corepack install
EXPOSE 3000
CMD ["node_modules/.bin/next", "start"]
