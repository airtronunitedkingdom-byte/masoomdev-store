/* MasoomDev Store service worker — installable PWA, offline app shell.
   Bump VERSION whenever the precached shell (HTML/CSS/JS) changes,
   so old caches are cleaned on activate.
   Rules:
   - tools.json / site.json / articles.json: NETWORK-FIRST (Admin-published
     changes, incl. per-tool prices, appear fresh; cache is offline fallback).
   - admin.html + admin assets: NETWORK-ONLY, never cached or served stale.
   - Cross-origin requests (api.masoomdev.store, GitHub API, Paddle, …)
     are never intercepted or cached.
   - Static assets: cache-first. Page navigations: network-first with
     cached-page / app-shell offline fallback. */
"use strict";

var VERSION = "v3";
var CACHE = "masoomdev-store-" + VERSION;

var PRECACHE = [
  "/",
  "/index.html",
  "/tools.html",
  "/pricing.html",
  "/blog.html",
  "/support.html",
  "/terms.html",
  "/privacy.html",
  "/404.html",
  "/manifest.webmanifest",
  "/favicon.svg",
  "/assets/style.css",
  "/assets/rebuild.css",
  "/assets/app.js",
  "/assets/hydrate.js",
  "/assets/rebuild.js",
  "/assets/logo.svg",
  "/assets/icons/icon-192.png",
  "/assets/icons/icon-512.png",
  "/assets/icons/icon-maskable-512.png",
  "/assets/icons/apple-touch-icon.png"
];

var JSON_FILES = ["/tools.json", "/site.json", "/articles.json"];

function isAdmin(url) {
  return url.pathname === "/admin.html" ||
         url.pathname === "/assets/admin.js" ||
         url.pathname === "/assets/admin.css";
}

self.addEventListener("install", function (event) {
  event.waitUntil(
    caches.open(CACHE).then(function (cache) {
      return Promise.all(PRECACHE.map(function (u) {
        return cache.add(u).catch(function () { /* one miss must not fail install */ });
      }));
    }).then(function () { return self.skipWaiting(); })
  );
});

self.addEventListener("activate", function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(keys.map(function (k) {
        return k === CACHE ? null : caches.delete(k);
      }));
    }).then(function () { return self.clients.claim(); })
  );
});

self.addEventListener("fetch", function (event) {
  var req = event.request;
  if (req.method !== "GET") return;

  var url;
  try { url = new URL(req.url); } catch (e) { return; }

  /* Never intercept cross-origin (licensing API, GitHub API, …). */
  if (url.origin !== self.location.origin) return;

  /* Admin is network-only: never cached, never served stale. */
  if (isAdmin(url)) return;

  /* Catalogue/settings JSON: network-first so published changes
     (including per-tool prices) are fresh; cache only as fallback. */
  if (JSON_FILES.indexOf(url.pathname) !== -1) {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req).then(function (hit) {
          return hit || new Response("null", { headers: { "Content-Type": "application/json" } });
        });
      })
    );
    return;
  }

  /* Page navigations: network-first, cached page / app shell offline. */
  if (req.mode === "navigate") {
    event.respondWith(
      fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      }).catch(function () {
        return caches.match(req, { ignoreSearch: true }).then(function (hit) {
          return hit || caches.match("/index.html");
        });
      })
    );
    return;
  }

  /* Static assets (CSS/JS/images/icons): cache-first. */
  event.respondWith(
    caches.match(req).then(function (hit) {
      if (hit) return hit;
      return fetch(req).then(function (res) {
        if (res && res.ok) {
          var copy = res.clone();
          caches.open(CACHE).then(function (c) { c.put(req, copy); });
        }
        return res;
      });
    })
  );
});
