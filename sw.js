const CACHE_NAME = 'ck-panel-shell-v502-chat-v488-media-cache';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v488-media-cache',
  './privacy-scene.css?v=chat-v488-media-cache',
  './assets/privacy-crab.css?v=chat-v488-media-cache',
  './assets/privacy-crab.js?v=chat-v488-media-cache',
  './assets/claude-crab.svg?v=chat-v488-media-cache',
  './assets/claude-crab.svg',
  './sortable-1.15.6.min.js?v=chat-v488-media-cache',
  './token-usage.js?v=chat-v488-media-cache',
  './token-usage.css?v=chat-v488-media-cache',
  './reminders.js?v=chat-v488-media-cache',
  './reminders.css?v=chat-v488-media-cache',
  './codex-storage.js?v=chat-v488-media-cache',
  './codex-tasks.js?v=chat-v488-media-cache',
  './codex-tasks.css?v=chat-v488-media-cache',
  './codex-providers.css?v=chat-v488-media-cache',
  './codex-endpoint.js?v=chat-v488-media-cache',
  './codex-providers.js?v=chat-v488-media-cache',
  './records-settings.css?v=chat-v488-media-cache',
  './settings-tabs.js?v=chat-v488-media-cache',
  './daily-records.js?v=chat-v488-media-cache',
  './monthly.js?v=chat-v488-media-cache',
  './monthly.css?v=chat-v488-media-cache',
  './monthly-art/10.webp',
  './monthly-art/11.webp',
  './monthly-art/12.webp',
  './monthly-art/3.webp',
  './monthly-art/4.webp',
  './monthly-art/5.webp',
  './monthly-art/6.webp',
  './monthly-art/7.webp',
  './monthly-art/8.webp',
  './monthly-art/9.webp',
  './monthly-art/autumn-narrow.webp',
  './monthly-art/autumn.webp',
  './monthly-art/spring-narrow.webp',
  './monthly-art/spring.webp',
  './monthly-art/summer-narrow.webp',
  './monthly-art/summer.webp',
  './monthly-art/winter-narrow.webp',
  './monthly-art/winter.webp',
  './active-memory.js?v=chat-v488-media-cache',
  './subscription.js?v=chat-v488-media-cache',
  './subscription.css?v=chat-v488-media-cache',
  './server-status.js?v=chat-v488-media-cache',
  './server-status.css?v=chat-v488-media-cache',
  './backend-route.js?v=chat-v488-media-cache',
  './chat-recovery.js?v=chat-v488-media-cache',
  './chat-wake.js?v=chat-v488-media-cache',
  './chat-digest.js?v=chat-v488-media-cache',
  './chat-digest-activation.js?v=chat-v488-media-cache',
  './chat-window-cleanup.js?v=chat-v488-media-cache',
  './chat-digest-schedule.js?v=chat-v488-media-cache',
  './chat-digest-auto.js?v=chat-v488-media-cache',
  './chat-delete-digest.js?v=chat-v488-media-cache',
  './memory-workbench.js?v=chat-v488-media-cache',
  './memory-workbench.css?v=chat-v488-media-cache',
  './event-memory.css?v=chat-v488-media-cache',
  './organizing-switches.js?v=chat-v488-media-cache',
  './digest-progress.js?v=chat-v488-media-cache',
  './maintenance.js?v=chat-v488-media-cache',
  './maintenance.css?v=chat-v488-media-cache',
  './select-ui.js?v=chat-v488-media-cache',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v488-media-cache',
  './tokens.css?v=chat-v488-media-cache',
  './style.css?v=chat-v488-media-cache',
  './polish.css?v=chat-v488-media-cache',
  './chat.css?v=chat-v488-media-cache',
  './wechat.css?v=chat-v488-media-cache',
  './visual-overrides.css?v=chat-v488-media-cache',
  './shell.css?v=chat-v488-media-cache',
  './daily-status.css?v=chat-v488-media-cache',
  './settings.css?v=chat-v488-media-cache',
  './components.css?v=chat-v488-media-cache',
  './chat-ui.js?v=chat-v488-media-cache',
  './chat-ui.css?v=chat-v488-media-cache',
  './chat-page.css?v=chat-v488-media-cache',
  './chat-addons.css?v=chat-v488-media-cache',
  './icons/app-icon-v8.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v488-media-cache',
  './script.js?v=chat-v488-media-cache',
  './script-extra.js?v=chat-v488-media-cache',
  './pwa.js?v=chat-v488-media-cache',
  './manifest.webmanifest',
  './icons/app-icon-v8-192.png',
  './icons/app-icon-v8-maskable-192.png',
  './icons/app-icon-v8-512.png',
  './icons/app-icon-v8-maskable-512.png',
  './icons/apple-touch-icon-v8.png'
];
// Cache the video on first use; media failure must not block a shell update.
const MEDIA_CACHE_NAME = 'ck-panel-media-v1';
const MEDIA_ASSETS = [{ path: './assets/claude-crab-40s.webm', sha256: 'fc508fce9d855fab94e3a0fd7122d0668a08afc650884d17af33d846e2015fb2' }];
const mediaLoads = new Map();

function mediaKey(asset) {
  return new URL(asset.path + '?sha256=' + asset.sha256, self.location.href).href;
}

async function migrateMediaCache() {
  var media = await caches.open(MEDIA_CACHE_NAME);
  var names = (await caches.keys()).filter(function(name) { return name.indexOf('ck-panel-shell-') === 0 && name !== CACHE_NAME; });
  for (var asset of MEDIA_ASSETS) {
    var key = mediaKey(asset);
    if (await media.match(key)) continue;
    for (var name of names) {
      var old = await caches.open(name);
      var path = new URL(asset.path, self.location.href).pathname;
      var request = (await old.keys()).find(function(request) { return new URL(request.url).pathname === path; });
      var response = request && await old.match(request);
      if (!response || response.status !== 200) continue;
      var digest = await crypto.subtle.digest('SHA-256', await response.clone().arrayBuffer());
      var hash = Array.from(new Uint8Array(digest), function(byte) { return byte.toString(16).padStart(2, '0'); }).join('');
      if (hash !== asset.sha256) continue;
      await media.put(key, response);
      break;
    }
  }
}

// Limit maintenance and fallback to this app's shell.
self.addEventListener('install', function(event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function(cache) {
    return cache.addAll(SHELL_ASSETS);
  }).then(async function() {
    try { await migrateMediaCache(); } catch (error) { /* Preserve a working shell if storage is unavailable. */ }
  }).then(function() { return self.skipWaiting(); }));
});

function pruneShellCaches() {
  return caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(key) {
      var generation = /^ck-panel-shell-v(\d+)/.exec(key);
      return generation && Number(generation[1]) < Number(/^ck-panel-shell-v(\d+)/.exec(CACHE_NAME)[1]);
    }).map(function(key) { return caches.delete(key); }));
  });
}

self.addEventListener('activate', function(event) {
  event.waitUntil(pruneShellCaches().then(function() { return self.clients.claim(); }));
});

async function shellFallback(key) {
  try {
    var cache = await caches.open(CACHE_NAME);
    return await cache.match(key) || Response.error();
  } catch (error) { return Response.error(); }
}

async function shellFetch(request, key, reload, navigation) {
  var response;
  try { response = await fetch(request, reload ? { cache: 'reload' } : undefined); }
  catch (error) { return shellFallback(key); }
  if (response.status >= 500) {
    var fallback = await shellFallback(key);
    if (fallback.type !== 'error') return fallback;
  }
  if (response.ok && (!navigation || /text\/html/i.test(response.headers.get('Content-Type') || ''))) {
    try {
      var cache = await caches.open(CACHE_NAME);
      await cache.put(key, response.clone());
    } catch (error) { /* Storage failure must not discard a usable network response. */ }
  }
  return response;
}

async function mediaFetch(request, key) {
  var response, cache;
  try {
    cache = await caches.open(MEDIA_CACHE_NAME);
    response = await cache.match(key);
  } catch (error) { /* Playback can continue when persistent storage is unavailable. */ }
  if (!response) {
    var loading = mediaLoads.get(key);
    if (!loading) {
      loading = fetch(key).then(async function(full) {
        if (full.status !== 200) return full;
        try { if (cache) await cache.put(key, full.clone()); } catch (error) {}
        return full;
      }).finally(function() { mediaLoads.delete(key); });
      mediaLoads.set(key, loading);
    }
    try { response = (await loading).clone(); }
    catch (error) { return new Response('', { status: 503 }); }
  }
  var range = request.headers.get('Range');
  if (!range || response.status !== 200) return response;
  var body = await response.blob();
  var match = /^bytes=(\d*)-(\d*)$/.exec(range);
  var start = match && match[1] ? Number(match[1]) : match && match[2] ? Math.max(0, body.size - Number(match[2])) : NaN;
  var end = match && match[1] && match[2] ? Math.min(Number(match[2]), body.size - 1) : body.size - 1;
  if (!Number.isSafeInteger(start) || !Number.isSafeInteger(end) || start > end || start >= body.size) {
    return new Response('', { status: 416, headers: { 'Content-Range': 'bytes */' + body.size } });
  }
  var headers = new Headers(response.headers);
  headers.set('Content-Type', 'video/webm');
  headers.set('Accept-Ranges', 'bytes');
  headers.set('Content-Range', 'bytes ' + start + '-' + end + '/' + body.size);
  headers.set('Content-Length', String(end - start + 1));
  return new Response(body.slice(start, end + 1), { status: 206, statusText: 'Partial Content', headers: headers });
}

self.addEventListener('fetch', function(event) {
  var request = event.request;
  var url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  var base = new URL('./', self.location.href);
  var media = MEDIA_ASSETS.find(function(asset) { return new URL(asset.path, base).pathname === url.pathname; });
  if (media) {
    event.respondWith(mediaFetch(request, mediaKey(media)));
    return;
  }
  var shellPath = SHELL_ASSETS.some(function(asset) { return new URL(asset, base).pathname === url.pathname; });
  if (!shellPath) return;
  var navigation = request.mode === 'navigate';
  if (navigation && url.pathname !== base.pathname && url.pathname !== new URL('index.html', base).pathname) return;
  var version = url.pathname === new URL('version.json', base).pathname;
  var reload = navigation || version || url.searchParams.has('__ck_version_check') ||
    url.searchParams.has('__ck_sw_version_check') || url.searchParams.has('ck_reload');
  var key = navigation ? './index.html' : version ? './version.json' : request;
  // respondWith owns the full cache-write lifetime; no detached put promises.
  var response = shellFetch(request, key, reload, navigation);
  // An old worker may finish a cache write after activation; prune again at readback.
  if (navigation || version) response = response.then(async function(result) {
    try { await pruneShellCaches(); } catch (error) {}
    return result;
  });
  event.respondWith(response);
});
