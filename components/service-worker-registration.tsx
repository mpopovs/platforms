'use client';

import { BASE_PATH } from '@/lib/base-path';
import { useEffect } from 'react';

/**
 * Service Worker Registration Component
 * Registers the service worker for offline caching.
 *
 * NOTE: Auto-reload on SW update is intentionally disabled for TV/kiosk displays.
 * Samsung Frame TV cannot programmatically re-enter fullscreen after a reload
 * (requires a user gesture), so SW updates must never force a page refresh.
 * Updates will take effect naturally on the next manual reload.
 */
export function ServiceWorkerRegistration({ precacheCurrentPage = false }: { precacheCurrentPage?: boolean } = {}) {
  useEffect(() => {
    if ('serviceWorker' in navigator) {
      if (precacheCurrentPage) {
        // Cache this page and the same-origin scripts/styles/fonts it has loaded
        // as soon as a SW is active, so it can reload offline after one visit.
        navigator.serviceWorker.ready.then((registration) => {
          const assets = performance
            .getEntriesByType('resource')
            .map((entry) => entry.name)
            .filter((url) => url.startsWith(`${location.origin}${BASE_PATH}/_next/static/`));
          registration.active?.postMessage({ type: 'CACHE_URLS', urls: [location.href, ...new Set(assets)] });
        });
      }

      // Register service worker
      navigator.serviceWorker
        .register(`${BASE_PATH}/sw.js`, { scope: `${BASE_PATH}/` })
        .then((registration) => {
          console.log('[SW] Registration successful:', registration.scope);

          // Check for updates infrequently — every 6 hours is sufficient for a TV display.
          // Frequent update checks (e.g. every minute) caused the SW to install new versions
          // regularly, which triggered controllerchange → page reload → fullscreen lost.
          setInterval(() => {
            registration.update();
          }, 6 * 60 * 60 * 1000); // 6 hours

          // Log when a new SW is found but do NOT force a reload or show a dialog.
          // The new SW will take over on the next natural page load.
          registration.addEventListener('updatefound', () => {
            const newWorker = registration.installing;
            if (newWorker) {
              newWorker.addEventListener('statechange', () => {
                if (newWorker.state === 'installed' && navigator.serviceWorker.controller) {
                  console.log('[SW] New version available — will activate on next page load.');
                  // Do NOT call SKIP_WAITING or reload here: that would immediately
                  // trigger controllerchange and reload the page, exiting fullscreen.
                }
              });
            }
          });
        })
        .catch((error) => {
          console.error('[SW] Registration failed:', error);
        });

      // Do NOT reload on controllerchange. On Samsung Frame TV a reload causes
      // the browser to exit fullscreen, and the TV cannot re-enter fullscreen
      // programmatically (requires a user gesture).
      // Previously this handler called window.location.reload() unconditionally,
      // which refreshed the page every time a new SW activated.
    }
  }, [precacheCurrentPage]);

  return null;
}
