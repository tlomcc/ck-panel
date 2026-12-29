const CACHE_NAME = 'ck-panel-shell-v496-chat-v482-monthly-landscape';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v482-monthly-landscape',
  './privacy-scene.css?v=chat-v482-monthly-landscape',
  './sortable-1.15.6.min.js?v=chat-v482-monthly-landscape',
  './token-usage.js?v=chat-v482-monthly-landscape',
  './token-usage.css?v=chat-v482-monthly-landscape',
  './reminders.js?v=chat-v482-monthly-landscape',
  './reminders.css?v=chat-v482-monthly-landscape',
  './codex-storage.js?v=chat-v482-monthly-landscape',
  './codex-tasks.js?v=chat-v482-monthly-landscape',
  './codex-tasks.css?v=chat-v482-monthly-landscape',
  './records-settings.css?v=chat-v482-monthly-landscape',
  './settings-tabs.js?v=chat-v482-monthly-landscape',
  './daily-records.js?v=chat-v482-monthly-landscape',
  './monthly.js?v=chat-v482-monthly-landscape',
  './monthly.css?v=chat-v482-monthly-landscape',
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
  './active-memory.js?v=chat-v482-monthly-landscape',
  './subscription.js?v=chat-v482-monthly-landscape',
  './subscription.css?v=chat-v482-monthly-landscape',
  './server-status.js?v=chat-v482-monthly-landscape',
  './server-status.css?v=chat-v482-monthly-landscape',
  './backend-route.js?v=chat-v482-monthly-landscape',
  './chat-recovery.js?v=chat-v482-monthly-landscape',
  './chat-wake.js?v=chat-v482-monthly-landscape',
  './chat-digest.js?v=chat-v482-monthly-landscape',
  './chat-digest-activation.js?v=chat-v482-monthly-landscape',
  './chat-window-cleanup.js?v=chat-v482-monthly-landscape',
  './chat-digest-schedule.js?v=chat-v482-monthly-landscape',
  './chat-digest-auto.js?v=chat-v482-monthly-landscape',
  './chat-delete-digest.js?v=chat-v482-monthly-landscape',
  './memory-workbench.js?v=chat-v482-monthly-landscape',
  './memory-workbench.css?v=chat-v482-monthly-landscape',
  './event-memory.css?v=chat-v482-monthly-landscape',
  './organizing-switches.js?v=chat-v482-monthly-landscape',
  './digest-progress.js?v=chat-v482-monthly-landscape',
  './maintenance.js?v=chat-v482-monthly-landscape',
  './maintenance.css?v=chat-v482-monthly-landscape',
  './select-ui.js?v=chat-v482-monthly-landscape',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v482-monthly-landscape',
  './tokens.css?v=chat-v482-monthly-landscape',
  './style.css?v=chat-v482-monthly-landscape',
  './polish.css?v=chat-v482-monthly-landscape',
  './chat.css?v=chat-v482-monthly-landscape',
  './wechat.css?v=chat-v482-monthly-landscape',
  './visual-overrides.css?v=chat-v482-monthly-landscape',
  './shell.css?v=chat-v482-monthly-landscape',
  './daily-status.css?v=chat-v482-monthly-landscape',
  './settings.css?v=chat-v482-monthly-landscape',
  './components.css?v=chat-v482-monthly-landscape',
  './chat-ui.js?v=chat-v482-monthly-landscape',
  './chat-ui.css?v=chat-v482-monthly-landscape',
  './chat-page.css?v=chat-v482-monthly-landscape',
  './chat-addons.css?v=chat-v482-monthly-landscape',
  './icons/app-icon-v7.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v482-monthly-landscape',
  './script.js?v=chat-v482-monthly-landscape',
  './script-extra.js?v=chat-v482-monthly-landscape',
  './pwa.js?v=chat-v482-monthly-landscape',
  './manifest.webmanifest',
  './icons/app-icon-v7-192.png',
  './icons/app-icon-v7-maskable-192.png',
  './icons/app-icon-v7-512.png',
  './icons/app-icon-v7-maskable-512.png',
  './icons/apple-touch-icon-v7.png'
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
