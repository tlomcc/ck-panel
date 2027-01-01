const CACHE_NAME = 'ck-panel-shell-v508-chat-v494-codex-bulk-unnamed';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v494-codex-bulk-unnamed',
  './privacy-scene.css?v=chat-v494-codex-bulk-unnamed',
  './assets/privacy-crab.css?v=chat-v494-codex-bulk-unnamed',
  './assets/privacy-crab.js?v=chat-v494-codex-bulk-unnamed',
  './assets/privacy-crab-film.css?v=chat-v494-codex-bulk-unnamed',
  './assets/privacy-crab-film.js?v=chat-v494-codex-bulk-unnamed',
  './sortable-1.15.6.min.js?v=chat-v494-codex-bulk-unnamed',
  './token-usage.js?v=chat-v494-codex-bulk-unnamed',
  './token-usage.css?v=chat-v494-codex-bulk-unnamed',
  './reminders.js?v=chat-v494-codex-bulk-unnamed',
  './reminders.css?v=chat-v494-codex-bulk-unnamed',
  './codex-storage.js?v=chat-v494-codex-bulk-unnamed',
  './codex-tasks.js?v=chat-v494-codex-bulk-unnamed',
  './codex-tasks.css?v=chat-v494-codex-bulk-unnamed',
  './codex-providers.css?v=chat-v494-codex-bulk-unnamed',
  './codex-endpoint.js?v=chat-v494-codex-bulk-unnamed',
  './codex-providers.js?v=chat-v494-codex-bulk-unnamed',
  './records-settings.css?v=chat-v494-codex-bulk-unnamed',
  './settings-tabs.js?v=chat-v494-codex-bulk-unnamed',
  './daily-records.js?v=chat-v494-codex-bulk-unnamed',
  './monthly.js?v=chat-v494-codex-bulk-unnamed',
  './monthly.css?v=chat-v494-codex-bulk-unnamed',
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
  './assets/ck-memory-reader.css?v=chat-v494-codex-bulk-unnamed',
  './assets/ck-memory-reader.js?v=chat-v494-codex-bulk-unnamed',
  './assets/ck-memory-lake.webp',
  './active-memory.js?v=chat-v494-codex-bulk-unnamed',
  './subscription.js?v=chat-v494-codex-bulk-unnamed',
  './subscription.css?v=chat-v494-codex-bulk-unnamed',
  './server-status.js?v=chat-v494-codex-bulk-unnamed',
  './server-status.css?v=chat-v494-codex-bulk-unnamed',
  './backend-route.js?v=chat-v494-codex-bulk-unnamed',
  './chat-recovery.js?v=chat-v494-codex-bulk-unnamed',
  './chat-wake.js?v=chat-v494-codex-bulk-unnamed',
  './chat-digest.js?v=chat-v494-codex-bulk-unnamed',
  './chat-digest-activation.js?v=chat-v494-codex-bulk-unnamed',
  './chat-window-cleanup.js?v=chat-v494-codex-bulk-unnamed',
  './chat-digest-schedule.js?v=chat-v494-codex-bulk-unnamed',
  './chat-digest-auto.js?v=chat-v494-codex-bulk-unnamed',
  './chat-delete-digest.js?v=chat-v494-codex-bulk-unnamed',
  './memory-workbench.js?v=chat-v494-codex-bulk-unnamed',
  './memory-workbench.css?v=chat-v494-codex-bulk-unnamed',
  './event-memory.css?v=chat-v494-codex-bulk-unnamed',
  './organizing-switches.js?v=chat-v494-codex-bulk-unnamed',
  './digest-progress.js?v=chat-v494-codex-bulk-unnamed',
  './maintenance.js?v=chat-v494-codex-bulk-unnamed',
  './maintenance.css?v=chat-v494-codex-bulk-unnamed',
  './select-ui.js?v=chat-v494-codex-bulk-unnamed',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v494-codex-bulk-unnamed',
  './tokens.css?v=chat-v494-codex-bulk-unnamed',
  './style.css?v=chat-v494-codex-bulk-unnamed',
  './polish.css?v=chat-v494-codex-bulk-unnamed',
  './chat.css?v=chat-v494-codex-bulk-unnamed',
  './wechat.css?v=chat-v494-codex-bulk-unnamed',
  './visual-overrides.css?v=chat-v494-codex-bulk-unnamed',
  './shell.css?v=chat-v494-codex-bulk-unnamed',
  './daily-status.css?v=chat-v494-codex-bulk-unnamed',
  './settings.css?v=chat-v494-codex-bulk-unnamed',
  './components.css?v=chat-v494-codex-bulk-unnamed',
  './chat-ui.js?v=chat-v494-codex-bulk-unnamed',
  './chat-ui.css?v=chat-v494-codex-bulk-unnamed',
  './chat-page.css?v=chat-v494-codex-bulk-unnamed',
  './chat-addons.css?v=chat-v494-codex-bulk-unnamed',
  './icons/app-icon-v8.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v494-codex-bulk-unnamed',
  './script.js?v=chat-v494-codex-bulk-unnamed',
  './script-extra.js?v=chat-v494-codex-bulk-unnamed',
  './pwa.js?v=chat-v494-codex-bulk-unnamed',
  './manifest.webmanifest',
  // Android WebAPK can render transparent splash pixels black. Match the manifest background.
  './icons/app-icon-v10-192.png',
  './icons/app-icon-v10-maskable-192.png',
  './icons/app-icon-v10-512.png',
  './icons/app-icon-v10-maskable-512.png',
  './icons/apple-touch-icon-v10.png'
];
// Cache the video on first use; media failure must not block a shell update.
const MEDIA_CACHE_NAME = 'ck-panel-media-v1';
const MEDIA_ASSETS = [
  { path: './assets/crab-film-portrait.webm', type: 'video/webm', sha256: 'd118805261154fcc5bf1e9a25a3a4475edc2028c77dc05041265881685a230ad' },
  { path: './assets/crab-film-poster.webp', type: 'image/webp', sha256: 'f2f6fcd0f01c810c202b7e4fc74adc272c75d5398c7c3ba8416a83a9ba69c8ce' },
  { path: './assets/reef-wings.webp', type: 'image/webp', sha256: 'cf0d45ba034c3aa1069f9f1247972ca96d3af592a268139362275eae7ed920fe' }
];
const mediaLoads = new Map();

function mediaKey(asset) {
  return new URL(asset.path + '?sha256=' + asset.sha256, self.location.href).href;
}

// Limit maintenance and fallback to this app's shell.
self.addEventListener('install', function(event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function(cache) {
    return cache.addAll(SHELL_ASSETS);
  }).then(async function() {
    // Make the poster available even before the first visit to standby.
    const images = MEDIA_ASSETS.filter(asset => asset.type === 'image/webp');
    if (typeof AbortSignal !== 'undefined' && AbortSignal.timeout) {
      await Promise.allSettled(images.map(asset => loadMedia(asset, AbortSignal.timeout(5000))));
    }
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

async function loadMedia(asset, signal) {
  const key = mediaKey(asset);
  var response, cache;
  try {
    cache = await caches.open(MEDIA_CACHE_NAME);
    response = await cache.match(key);
  } catch (error) { /* Playback can continue when persistent storage is unavailable. */ }
  if (!response) {
    var loading = mediaLoads.get(key);
    if (!loading) {
      // Let Fetch verify the complete file before a range or cache entry can use it.
      const integrity = 'sha256-' + btoa(String.fromCharCode(...asset.sha256.match(/../g).map(hex => parseInt(hex, 16))));
      loading = fetch(key, { integrity, signal }).then(async function(full) {
        if (full.status !== 200 || full.headers.get('Content-Type')?.split(';')[0] !== asset.type) return Response.error();
        try {
          if (cache) {
            await cache.put(key, full.clone());
            if (asset.type === 'video/webm') {
              // Retire only the replaced film after its successor is safely cached.
              await cache.delete('./assets/claude-crab-40s.webm?sha256=fc508fce9d855fab94e3a0fd7122d0668a08afc650884d17af33d846e2015fb2');
            }
          }
        } catch (error) { /* A quota failure should not prevent playback. */ }
        return full;
      }).finally(function() { mediaLoads.delete(key); });
      mediaLoads.set(key, loading);
    }
    response = (await loading).clone();
  }
  return response;
}

async function mediaFetch(request, asset) {
  var response;
  try { response = await loadMedia(asset); }
  catch (error) { return new Response('', { status: 503 }); }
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
  headers.set('Content-Type', asset.type);
  headers.delete('Content-Encoding');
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
    event.respondWith(mediaFetch(request, media));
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
