# Claypixels, museum version

Claypixels for one museum. Visitors colour a paper worksheet, photograph it with
their phone, and see their drawing on a 3D model on the museum's screen. School
classes can register for worksheets and a screen of their own.

Everything runs on one computer: a Next.js app, one SQLite database file and a
folder of uploaded files. No outside database or cloud service is needed.

This version left out features of claypixels.eu (public sign-up, scenes and
shop, website widget, custom domains, visitor survey). **Don't merge this branch
into `main`**, or the main site loses them.

## Install

You need a Linux server with [Docker](https://docs.docker.com/engine/install/)
and a web address that points to it.

```bash
cp .env.example .env     # fill in the web address, museum name and first staff login
docker compose up -d --build
```

The app now answers on `127.0.0.1:8082` (`APP_PORT` in `.env`), which only the
server itself can reach. A web server passes visitors on to it:

- **nginx or another web server already runs there:** add the lines below to its site.
- **Nothing uses ports 80 and 443:** set `COMPOSE_PROFILES=https` and `SITE_ADDRESS`
  in `.env` before starting. A web server that gets its own HTTPS certificate
  then starts too.

```nginx
# Inside the server { } of edu.rotkomuzejs.lv. The path is passed on unchanged.
location ~ ^/claypixels(/|$) {
    proxy_pass http://127.0.0.1:8082;
    proxy_set_header Host $http_host;
    proxy_set_header X-Forwarded-Proto $scheme;
    # Without this line, one visitor's wrong PINs lock out everybody.
    proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for;
    client_max_body_size 60m;                 # 3D models are up to 50 MB
    proxy_read_timeout 120s;                  # making a worksheet PDF takes a while
}
```

The app is built to run under `/claypixels`. For another path, or for an address
of its own, change `BASE_PATH` in `.env` and build again.

Sign in at `/claypixels/login` and change the password from the account menu.

### Build on your own computer, run on the server

Building needs much more memory than running, so a small server is better off
with an image built elsewhere. This works from a Mac with Docker Desktop,
Apple Silicon included. First ask the server which processor it has:

```bash
ssh you@server uname -m      # x86_64 → linux/amd64, aarch64 → linux/arm64
```

Then, in this folder on your computer:

```bash
docker build --platform linux/amd64 -t claypixels-museum .    # another path: add --build-arg BASE_PATH=/other
docker save claypixels-museum | gzip | ssh you@server 'gunzip | docker load'
ssh you@server mkdir -p claypixels
scp compose.yaml Caddyfile .env.example you@server:claypixels/
```

Building for the other processor type takes longer than usual. If your login on the server may not use Docker,
write `sudo docker load`. On the server:

```bash
cd claypixels
cp .env.example .env         # the first time only, then fill it in
docker compose up -d --no-build
```

Settings are read on the server when the app starts, so the image holds no
addresses or passwords. To update, repeat the build, the copy and the last command.

### More

More staff logins:

```bash
docker compose exec app pnpm create-staff name@museum.example
```

The same command gives someone who forgot their password a new one.

Good to know:

- Printed QR codes contain `PUBLIC_URL`. Decide the address before printing.
- The TV's offline mode works only at an `https://` address. Until the site has
  HTTPS, write `http://` in `PUBLIC_URL`, because staff can't sign in otherwise.
- Run only one copy of the app. The database is a file on this computer's disk,
  so don't put the data folder on a network drive.

**Update** when you build on the server: `git pull && docker compose up -d --build`.

## Backup and restore

The `backup` service saves the database and files to `BACKUP_FOLDER` every
night at 02:30. It keeps the last 14 database copies. Deleted drawings leave
the backup after 30 days.

A backup on the same computer doesn't help if that computer breaks, so also
copy `BACKUP_FOLDER` to another place regularly.

```bash
docker compose logs backup                 # did it work?
docker compose exec app pnpm backup        # make one now
docker compose exec app pnpm restore       # list the backups

docker compose stop app backup             # to restore one
docker compose run --rm app pnpm restore latest
docker compose up -d
```

Restoring keeps the replaced database beside the new one.

## Copy content from claypixels.eu

Put `SUPABASE_URL` and `SUPABASE_SERVICE_ROLE_KEY` in `.env`. The old site is
only read, never changed.

```bash
docker compose up -d
docker compose exec app pnpm import-supabase                  # list the viewers there
docker compose exec app pnpm import-supabase --viewer hHk3    # copy one, with its classes and drawings
```

For the Rothko Museum: only its own viewer, without classes, and the old
drawings put aside instead of shown on the display.

```bash
docker compose exec app pnpm import-supabase --viewer rothko --without-classes --archive-drawings
```

The drawings are then small pictures in `files/old-drawings` in the data folder,
sorted by model, with a list in `drawings.csv`. They are in the backup, and
no web address leads to them. The full-size drawings and photos stay on the old site, so
don't delete them there yet.

Add `--without-names` to leave out children's names and ages. Short codes, PINs
and drawing numbers stay the same, so copied viewers keep their 6-digit PIN
until you make a new one, which has 4 digits. Teachers' email addresses are
not copied. Printed worksheets keep working only if the
address printed on them points to this installation. Remove the two keys
from `.env` afterwards.

## Work on the code

```bash
pnpm install
STAFF_EMAIL=me@example.com STAFF_PASSWORD=choose-one pnpm dev    # http://localhost:3000, data in ./data
pnpm test
pnpm typecheck
```

- `lib/db-schema.ts`: the database tables. Add changes as a new step at the end.
- `lib/storage.ts`, `app/files`: uploaded files. Visitors' original photos are for staff only.
- `lib/auth.ts`: staff login. Every staff page, action and API route checks it by itself.
- `lib/viewers.ts`, `lib/classrooms.ts`: viewers, models, drawings, PINs and classes.
- `lib/aruco-markers.ts`: the corner markers. Each model has its own four, so a
  viewer can have at most 25 models. The phone finds and crops the drawing
  itself (`components/utils/imageProcessor.ts`).
- [EXHIBITION_GRID.md](EXHIBITION_GRID.md): the screen with many models at once.

## Viewer: offline-first mode & daytime refresh control (Smart TV / kiosk)

The `/viewer/[viewerId]` page runs continuously on Samsung Smart TVs (Tizen
browser / fullscreen web app) showing 3D models and textures. It's designed
to never visibly interrupt what's on screen and to keep working with no
network connection.

**Config:** all tunables live in [`lib/viewer-runtime-config.ts`](lib/viewer-runtime-config.ts).

- **Daytime no-reload window** (`DAYTIME_START_HOUR` / `DAYTIME_END_HOUR`,
  default `08:00–22:00` local device time): while inside this window the page
  will never perform a full reload. Data updates still happen, just silently
  (see below). Outside the window (night) a full reload is allowed, so the
  display starts each day fully up to date and with a clean memory/GPU state.
  The one exception is WebGL context-loss recovery
  ([viewer-display.tsx](<app/viewer/[viewerId]/viewer-display.tsx>)) — if the
  canvas already crashed there's nothing left to "not interrupt", so that
  recovery reload always runs regardless of time of day.
- **Background refresh, not visible reload**: model/texture data is polled
  every `MODEL_POLL_INTERVAL_MS` / `TEXTURE_POLL_INTERVAL_MS` (default 30s)
  via plain `fetch` calls that swap the new data into React state — no
  `location.reload()` involved, so the 3D canvas never flashes or unmounts.
  The Service Worker additionally keeps 3D models, textures and the page
  itself in its cache, so the *next* load (including a night-time full
  reload) works even if the network is flaky.
- **Offline caching strategy**: three layers, so it degrades gracefully
  even if one is unavailable:
  1. **IndexedDB** ([`lib/texture-cache.ts`](lib/texture-cache.ts)) stores the
     actual model (`.glb`/`.gltf`/`.obj`) and texture blobs. This is what
     [`components/model-3d.tsx`](components/model-3d.tsx) reads from first,
     completely independent of the Service Worker/fetch interception — this
     is the primary offline path and it also works on TVs/browsers with no
     (or partial) Service Worker support.
  2. **Service Worker** ([`public/sw.js`](public/sw.js)) cache-first with
     for uploaded files (`/files/*`, which never change), network-first with a
     saved copy for the page itself, and cache-first for `/_next/static/*`
     JS/CSS, so the page can boot with zero connectivity. API routes
     (`/api/*`) are always left to the network since they carry live data.
     Service Workers only run on `https://` addresses.
  3. **Saved lists** ([`lib/exhibition-offline-store.ts`](lib/exhibition-offline-store.ts)):
     which models and drawings to show, kept from the last time the server
     answered, so a display that restarts without internet shows them again.
- **Tizen compatibility note**: Samsung Smart TVs from ~2018 onward (Tizen
  4.0+) support Service Workers and the Cache API. Older Tizen builds may not.
  Because the IndexedDB cache in `lib/texture-cache.ts` doesn't depend on the
  Service Worker at all, models/textures still load offline even on TVs where
  `'serviceWorker' in navigator` is `false` — registration is wrapped in a
  feature check and a try/catch ([`components/service-worker-registration.tsx`](components/service-worker-registration.tsx))
  so a lack of SW support (or a failed registration) never breaks the viewer.
- **Offline detection**: `navigator.onLine` is unreliable on Tizen (it mostly
  reflects the network interface, not real reachability), so
  [`lib/connectivity-monitor.ts`](lib/connectivity-monitor.ts) backs it with a
  real same-origin probe (`CONNECTIVITY_PROBE_URL`, `CONNECTIVITY_PROBE_INTERVAL_MS`).
  While offline, all background polling (models, textures, prefetching) is
  fully paused — no failed-request spam, no retry loops — and resumes
  automatically the moment connectivity returns.
- **Graceful degradation**: every network/cache operation (SW registration,
  model/texture fetches, connectivity probing) is wrapped so a failure just
  falls back to showing whatever is already on screen/cached, instead of
  breaking the viewer.

