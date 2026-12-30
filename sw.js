const CACHE_NAME = 'ck-panel-shell-v501-chat-v487-crab-video';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v487-crab-video',
  './privacy-scene.css?v=chat-v487-crab-video',
  './assets/privacy-crab.css?v=chat-v487-crab-video',
  './assets/privacy-crab.js?v=chat-v487-crab-video',
  './assets/claude-crab.svg?v=chat-v487-crab-video',
  './sortable-1.15.6.min.js?v=chat-v487-crab-video',
  './token-usage.js?v=chat-v487-crab-video',
  './token-usage.css?v=chat-v487-crab-video',
  './reminders.js?v=chat-v487-crab-video',
  './reminders.css?v=chat-v487-crab-video',
  './codex-storage.js?v=chat-v487-crab-video',
  './codex-tasks.js?v=chat-v487-crab-video',
  './codex-tasks.css?v=chat-v487-crab-video',
  './codex-providers.css?v=chat-v487-crab-video',
  './codex-endpoint.js?v=chat-v487-crab-video',
  './codex-providers.js?v=chat-v487-crab-video',
  './records-settings.css?v=chat-v487-crab-video',
  './settings-tabs.js?v=chat-v487-crab-video',
  './daily-records.js?v=chat-v487-crab-video',
  './monthly.js?v=chat-v487-crab-video',
  './monthly.css?v=chat-v487-crab-video',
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
  './active-memory.js?v=chat-v487-crab-video',
  './subscription.js?v=chat-v487-crab-video',
  './subscription.css?v=chat-v487-crab-video',
  './server-status.js?v=chat-v487-crab-video',
  './server-status.css?v=chat-v487-crab-video',
  './backend-route.js?v=chat-v487-crab-video',
  './chat-recovery.js?v=chat-v487-crab-video',
  './chat-wake.js?v=chat-v487-crab-video',
  './chat-digest.js?v=chat-v487-crab-video',
  './chat-digest-activation.js?v=chat-v487-crab-video',
  './chat-window-cleanup.js?v=chat-v487-crab-video',
  './chat-digest-schedule.js?v=chat-v487-crab-video',
  './chat-digest-auto.js?v=chat-v487-crab-video',
  './chat-delete-digest.js?v=chat-v487-crab-video',
  './memory-workbench.js?v=chat-v487-crab-video',
  './memory-workbench.css?v=chat-v487-crab-video',
  './event-memory.css?v=chat-v487-crab-video',
  './organizing-switches.js?v=chat-v487-crab-video',
  './digest-progress.js?v=chat-v487-crab-video',
  './maintenance.js?v=chat-v487-crab-video',
  './maintenance.css?v=chat-v487-crab-video',
  './select-ui.js?v=chat-v487-crab-video',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v487-crab-video',
  './tokens.css?v=chat-v487-crab-video',
  './style.css?v=chat-v487-crab-video',
  './polish.css?v=chat-v487-crab-video',
  './chat.css?v=chat-v487-crab-video',
  './wechat.css?v=chat-v487-crab-video',
  './visual-overrides.css?v=chat-v487-crab-video',
  './shell.css?v=chat-v487-crab-video',
  './daily-status.css?v=chat-v487-crab-video',
  './settings.css?v=chat-v487-crab-video',
  './components.css?v=chat-v487-crab-video',
  './chat-ui.js?v=chat-v487-crab-video',
  './chat-ui.css?v=chat-v487-crab-video',
  './chat-page.css?v=chat-v487-crab-video',
  './chat-addons.css?v=chat-v487-crab-video',
  './icons/app-icon-v8.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v487-crab-video',
  './script.js?v=chat-v487-crab-video',
  './script-extra.js?v=chat-v487-crab-video',
  './pwa.js?v=chat-v487-crab-video',
  './manifest.webmanifest',
  './icons/app-icon-v8-192.png',
  './icons/app-icon-v8-maskable-192.png',
  './icons/app-icon-v8-512.png',
  './icons/app-icon-v8-maskable-512.png',
  './icons/apple-touch-icon-v8.png'
];
// Cache the video on first use; media failure must not block a shell update.
const MEDIA_ASSETS = ['./assets/claude-crab-40s.webm?v=chat-v487-crab-video'];
const mediaLoads = new Map();

// Limit maintenance and fallback to this app's shell.
self.addEventListener('install', function(event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function(cache) {
    return cache.addAll(SHELL_ASSETS);
  }).then(function() { return self.skipWaiting(); }));
});

function pruneShellCaches() {
  return caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(key) {
      return key.indexOf('ck-panel-shell-') === 0 && key !== CACHE_NAME;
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
    cache = await caches.open(CACHE_NAME);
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
  var media = MEDIA_ASSETS.find(function(asset) { return new URL(asset, base).pathname === url.pathname; });
  if (media) {
    event.respondWith(mediaFetch(request, new URL(media, base).href));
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
