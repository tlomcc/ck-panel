const CACHE_NAME = 'ck-panel-shell-v500-chat-v486-zipper-still';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v486-zipper-still',
  './privacy-scene.css?v=chat-v486-zipper-still',
  './assets/privacy-zip.css?v=chat-v486-zipper-still',
  './assets/privacy-zip.js?v=chat-v486-zipper-still',
  './assets/zip-night.webp?v=chat-v486-zipper-still',
  './sortable-1.15.6.min.js?v=chat-v486-zipper-still',
  './token-usage.js?v=chat-v486-zipper-still',
  './token-usage.css?v=chat-v486-zipper-still',
  './reminders.js?v=chat-v486-zipper-still',
  './reminders.css?v=chat-v486-zipper-still',
  './codex-storage.js?v=chat-v486-zipper-still',
  './codex-tasks.js?v=chat-v486-zipper-still',
  './codex-tasks.css?v=chat-v486-zipper-still',
  './codex-providers.css?v=chat-v486-zipper-still',
  './codex-endpoint.js?v=chat-v486-zipper-still',
  './codex-providers.js?v=chat-v486-zipper-still',
  './records-settings.css?v=chat-v486-zipper-still',
  './settings-tabs.js?v=chat-v486-zipper-still',
  './daily-records.js?v=chat-v486-zipper-still',
  './monthly.js?v=chat-v486-zipper-still',
  './monthly.css?v=chat-v486-zipper-still',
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
  './active-memory.js?v=chat-v486-zipper-still',
  './subscription.js?v=chat-v486-zipper-still',
  './subscription.css?v=chat-v486-zipper-still',
  './server-status.js?v=chat-v486-zipper-still',
  './server-status.css?v=chat-v486-zipper-still',
  './backend-route.js?v=chat-v486-zipper-still',
  './chat-recovery.js?v=chat-v486-zipper-still',
  './chat-wake.js?v=chat-v486-zipper-still',
  './chat-digest.js?v=chat-v486-zipper-still',
  './chat-digest-activation.js?v=chat-v486-zipper-still',
  './chat-window-cleanup.js?v=chat-v486-zipper-still',
  './chat-digest-schedule.js?v=chat-v486-zipper-still',
  './chat-digest-auto.js?v=chat-v486-zipper-still',
  './chat-delete-digest.js?v=chat-v486-zipper-still',
  './memory-workbench.js?v=chat-v486-zipper-still',
  './memory-workbench.css?v=chat-v486-zipper-still',
  './event-memory.css?v=chat-v486-zipper-still',
  './organizing-switches.js?v=chat-v486-zipper-still',
  './digest-progress.js?v=chat-v486-zipper-still',
  './maintenance.js?v=chat-v486-zipper-still',
  './maintenance.css?v=chat-v486-zipper-still',
  './select-ui.js?v=chat-v486-zipper-still',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v486-zipper-still',
  './tokens.css?v=chat-v486-zipper-still',
  './style.css?v=chat-v486-zipper-still',
  './polish.css?v=chat-v486-zipper-still',
  './chat.css?v=chat-v486-zipper-still',
  './wechat.css?v=chat-v486-zipper-still',
  './visual-overrides.css?v=chat-v486-zipper-still',
  './shell.css?v=chat-v486-zipper-still',
  './daily-status.css?v=chat-v486-zipper-still',
  './settings.css?v=chat-v486-zipper-still',
  './components.css?v=chat-v486-zipper-still',
  './chat-ui.js?v=chat-v486-zipper-still',
  './chat-ui.css?v=chat-v486-zipper-still',
  './chat-page.css?v=chat-v486-zipper-still',
  './chat-addons.css?v=chat-v486-zipper-still',
  './icons/app-icon-v8.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v486-zipper-still',
  './script.js?v=chat-v486-zipper-still',
  './script-extra.js?v=chat-v486-zipper-still',
  './pwa.js?v=chat-v486-zipper-still',
  './manifest.webmanifest',
  './icons/app-icon-v8-192.png',
  './icons/app-icon-v8-maskable-192.png',
  './icons/app-icon-v8-512.png',
  './icons/app-icon-v8-maskable-512.png',
  './icons/apple-touch-icon-v8.png'
];

// Limit maintenance and fallback to this app's shell.
self.addEventListener('install', function(event) {
  event.waitUntil(caches.open(CACHE_NAME).then(function(cache) {
    return cache.addAll(SHELL_ASSETS);
  }).then(function() { return self.skipWaiting(); }));
});

self.addEventListener('activate', function(event) {
  event.waitUntil(caches.keys().then(function(keys) {
    return Promise.all(keys.filter(function(key) {
      return key.indexOf('ck-panel-shell-') === 0 && key !== CACHE_NAME;
    }).map(function(key) { return caches.delete(key); }));
  }).then(function() { return self.clients.claim(); }));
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

self.addEventListener('fetch', function(event) {
  var request = event.request;
  var url = new URL(request.url);
  if (request.method !== 'GET' || url.origin !== self.location.origin) return;
  var base = new URL('./', self.location.href);
  var shellPath = SHELL_ASSETS.some(function(asset) { return new URL(asset, base).pathname === url.pathname; });
  if (!shellPath) return;
  var navigation = request.mode === 'navigate';
  if (navigation && url.pathname !== base.pathname && url.pathname !== new URL('index.html', base).pathname) return;
  var version = url.pathname === new URL('version.json', base).pathname;
  var reload = navigation || version || url.searchParams.has('__ck_version_check') ||
    url.searchParams.has('__ck_sw_version_check') || url.searchParams.has('ck_reload');
  var key = navigation ? './index.html' : version ? './version.json' : request;
  // respondWith owns the full cache-write lifetime; no detached put promises.
  event.respondWith(shellFetch(request, key, reload, navigation));
});
