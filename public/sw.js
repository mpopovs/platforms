// Service Worker for offline-first caching on the Smart TV / kiosk viewer.
//
// Strategy summary (see README.md for the full explanation):
//   - Supabase storage (textures/models): cache-first, stale-while-revalidate.
//   - Same-origin navigation (the HTML page): network-first, falling back to
//     the saved copy when offline or the server is too slow. Serving the saved
//     copy first meant a TV kept booting the page from an older deploy, whose
//     scripts no longer exist on the server, so the show never started.
//   - Static build assets (JS/CSS/fonts): cache-first, stale-while-revalidate.
//     Their file names change with every build, so a cached copy is never stale.
//     Together these let the viewer boot with zero network connectivity.
//   - API routes (/api/*): never intercepted, always network — these carry
//     live data and are polled/gated separately by the app (see
//     lib/connectivity-monitor.ts and lib/viewer-runtime-config.ts).
//   - Everything else (cross-origin misc): network-first, cache fallback.
//
// NOTE ON TIZEN SUPPORT: Samsung Smart TVs from ~2018 onward (Tizen 4.0+)
// support Service Workers and the Cache API. Older Tizen builds (2.x/3.x,
// pre-2018 sets) may have partial or no Service Worker support. As a
// fallback for those devices — and as the primary cache for the actual 3D
// model/texture *blobs* on all devices — the app also stores models and
// textures directly in IndexedDB (see lib/texture-cache.ts), which does not
// depend on Service Worker/fetch interception at all. If `serviceWorker` is
// unsupported or registration fails, the app keeps working using that
// IndexedDB cache alone (see components/service-worker-registration.tsx and
// components/model-3d.tsx).
// v2: dropping v1 (on activate) clears saved pages that point at deleted build scripts.
const CACHE_NAME = 'viewer-cache-v2';
const TEXTURE_CACHE = 'texture-cache-v1';
const MODEL_CACHE = 'model-cache-v1';

// URLs to cache on install (only cache if they exist)
const STATIC_ASSETS = [
  // Don't pre-cache static assets to avoid errors
  // Assets will be cached on-demand during fetch
];

// Install event - skip pre-caching to avoid errors
self.addEventListener('install', (event) => {
  console.log('[SW] Installing service worker');
  event.waitUntil(
    Promise.resolve().then(() => {
      console.log('[SW] Service worker installed (caching on-demand only)');
      return self.skipWaiting();
    })
  );
});

// Activate event - clean up old caches
self.addEventListener('activate', (event) => {
  console.log('[SW] Activating service worker');
  event.waitUntil(
    caches.keys().then((cacheNames) => {
      return Promise.all(
        cacheNames.map((cacheName) => {
          if (cacheName !== CACHE_NAME && 
              cacheName !== TEXTURE_CACHE && 
              cacheName !== MODEL_CACHE) {
            console.log('[SW] Deleting old cache:', cacheName);
            return caches.delete(cacheName);
          }
        })
      );
    }).then(() => {
      return self.clients.claim();
    })
  );
});

// Pages that show live, editable data (admin/curation, login) must always
// come from the network — serving a cached copy first would show stale data
// after saving and refreshing. Only display pages are cached for offline boot.
function isLiveDataPage(url) {
  return url.pathname.startsWith('/admin') || url.pathname.startsWith('/login');
}

function isStaticBuildAsset(url) {
  return (
    url.pathname.startsWith('/_next/static/') ||
    url.pathname === '/sw.js' ||
    url.pathname === '/manifest.json' ||
    /\.(js|css|woff2?|ttf|ico|png|jpg|jpeg|svg|webp)$/i.test(url.pathname)
  );
}

// How long to wait for the server before booting a page from its saved copy.
const PAGE_NETWORK_TIMEOUT_MS = 8000;
// Never reload a stale page more often than this, so a broken deploy can't cause a reload loop.
const STALE_PAGE_RELOAD_MIN_INTERVAL_MS = 5 * 60 * 1000;
let lastStalePageReloadAt = 0;

// Next.js pages carry a long `Vary` header, so a plain put() can leave older
// copies of the same page next to the new one (and match() may return the
// old one). Pages are therefore always stored and looked up ignoring Vary.
function savePage(cache, request, response) {
  return cache
    .delete(request, { ignoreVary: true })
    .then(() => cache.put(request, response))
    .catch(() => {});
}

function networkFirstPage(request) {
  return caches.open(CACHE_NAME).then((cache) => {
    const fromNetwork = fetch(request).then((response) => {
      if (response && response.ok) savePage(cache, request, response.clone());
      return response;
    });
    const fromCacheAfterTimeout = new Promise((resolve) => setTimeout(resolve, PAGE_NETWORK_TIMEOUT_MS)).then(() =>
      cache.match(request, { ignoreVary: true })
    );
    // Whichever answers first with a page: the network, or (if the server is slow) the saved copy.
    return Promise.race([fromNetwork.catch(() => cache.match(request, { ignoreVary: true })), fromCacheAfterTimeout])
      .then((response) => response || fromNetwork)
      .catch(() => Response.error());
  });
}

/**
 * A page asked for a build script the server no longer has, so it is a saved
 * copy from an older deploy and can't start. Drop the saved copy and reload
 * that page (it is broken anyway, so losing fullscreen costs nothing).
 */
function recoverStalePage(clientId) {
  if (!clientId || Date.now() - lastStalePageReloadAt < STALE_PAGE_RELOAD_MIN_INTERVAL_MS) return;
  lastStalePageReloadAt = Date.now();
  self.clients.get(clientId).then((client) => {
    if (!client || client.type !== 'window') return;
    caches
      .open(CACHE_NAME)
      .then((cache) => cache.delete(client.url, { ignoreVary: true }))
      .then(() => client.navigate(client.url))
      .catch(() => {});
  });
}

// Fetch event - cache-first strategy for textures, models, and the app shell
self.addEventListener('fetch', (event) => {
  const url = new URL(event.request.url);
  
  // Only handle GET requests
  if (event.request.method !== 'GET') {
    return;
  }

  // Don't intercept API routes - let them go directly to the network
  if (url.pathname.startsWith('/api/')) {
    return;
  }

  // Cache strategy for Supabase Storage URLs (textures and models)
  if (url.hostname.includes('supabase') && 
      (url.pathname.includes('/storage/v1/object/') || url.pathname.includes('/object/public/'))) {
    
    // Determine cache based on path
    let cacheName = TEXTURE_CACHE;
    if (url.pathname.includes('/3d-models/') || url.pathname.includes('.glb') || url.pathname.includes('.gltf')) {
      cacheName = MODEL_CACHE;
    }

    event.respondWith(
      caches.open(cacheName).then((cache) => {
        return cache.match(event.request).then((cachedResponse) => {
          if (cachedResponse) {
            console.log('[SW] Serving from cache:', url.pathname);
            
            // Return cached response immediately, but also fetch in background to update cache
            event.waitUntil(
              fetch(event.request).then((freshResponse) => {
                if (freshResponse.ok) {
                  cache.put(event.request, freshResponse.clone());
                }
              }).catch(() => {
                // Ignore fetch errors in background update
              })
            );
            
            return cachedResponse;
          }

          // Not in cache, fetch from network
          console.log('[SW] Fetching from network:', url.pathname);
          return fetch(event.request).then((response) => {
            // Cache successful responses
            if (response.ok) {
              cache.put(event.request, response.clone());
            }
            return response;
          }).catch((error) => {
            console.error('[SW] Fetch failed:', error);
            throw error;
          });
        });
      })
    );
    return;
  }

  // Same-origin navigation (the HTML page itself): network-first, saved copy when offline.
  if (url.origin === self.location.origin && event.request.mode === 'navigate' && !isLiveDataPage(url)) {
    event.respondWith(networkFirstPage(event.request));
    return;
  }

  // Static build assets (JS/CSS/fonts/icons): cache-first with background revalidation.
  if (url.origin === self.location.origin && isStaticBuildAsset(url)) {
    event.respondWith(
      caches.open(CACHE_NAME).then((cache) =>
        cache.match(event.request).then((cachedResponse) => {
          const networkFetch = fetch(event.request)
            .then((freshResponse) => {
              if (freshResponse && freshResponse.ok) {
                cache.put(event.request, freshResponse.clone());
              } else if (freshResponse && freshResponse.status === 404 && !cachedResponse && url.pathname.startsWith('/_next/static/')) {
                // The page asking for this was built by an older deploy: reload it once from the network.
                recoverStalePage(event.clientId);
              }
              return freshResponse;
            })
            .catch(() => null); // Offline — ignore, we already have (or lack) a cached copy

          if (cachedResponse) {
            event.waitUntil(networkFetch);
            return cachedResponse;
          }

          return networkFetch.then((response) => response || cachedResponse || Response.error());
        })
      )
    );
    return;
  }

  // Network-first for everything else (cross-origin misc requests)
  event.respondWith(
    fetch(event.request).catch(() => {
      return caches.match(event.request);
    })
  );
});


// Message handler for cache management
self.addEventListener('message', (event) => {
  if (event.data.type === 'CLEAR_CACHE') {
    event.waitUntil(
      caches.keys().then((cacheNames) => {
        return Promise.all(
          cacheNames.map((cacheName) => {
            console.log('[SW] Clearing cache:', cacheName);
            return caches.delete(cacheName);
          })
        );
      }).then(() => {
        event.ports[0].postMessage({ success: true });
      })
    );
  }
  
  // A display page asks for itself and the scripts/styles it loaded to be
  // cached right away, so it can boot offline even if it has only been opened
  // once (normally the page is only cached on the visit after the SW installs).
  if (event.data.type === 'CACHE_URLS' && Array.isArray(event.data.urls)) {
    event.waitUntil(
      caches.open(CACHE_NAME).then((cache) =>
        Promise.all(
          event.data.urls.map((url) =>
            fetch(url)
              .then((response) => (response.ok ? savePage(cache, url, response) : undefined))
              .catch(() => {})
          )
        )
      )
    );
  }

  if (event.data.type === 'SKIP_WAITING') {
    self.skipWaiting();
  }
});
