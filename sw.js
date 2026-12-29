const CACHE_NAME = 'ck-panel-shell-v497-chat-v483-recall-dual';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v483-recall-dual',
  './privacy-scene.css?v=chat-v483-recall-dual',
  './sortable-1.15.6.min.js?v=chat-v483-recall-dual',
  './token-usage.js?v=chat-v483-recall-dual',
  './token-usage.css?v=chat-v483-recall-dual',
  './reminders.js?v=chat-v483-recall-dual',
  './reminders.css?v=chat-v483-recall-dual',
  './codex-storage.js?v=chat-v483-recall-dual',
  './codex-tasks.js?v=chat-v483-recall-dual',
  './codex-tasks.css?v=chat-v483-recall-dual',
  './records-settings.css?v=chat-v483-recall-dual',
  './settings-tabs.js?v=chat-v483-recall-dual',
  './daily-records.js?v=chat-v483-recall-dual',
  './monthly.js?v=chat-v483-recall-dual',
  './monthly.css?v=chat-v483-recall-dual',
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
  './active-memory.js?v=chat-v483-recall-dual',
  './subscription.js?v=chat-v483-recall-dual',
  './subscription.css?v=chat-v483-recall-dual',
  './server-status.js?v=chat-v483-recall-dual',
  './server-status.css?v=chat-v483-recall-dual',
  './backend-route.js?v=chat-v483-recall-dual',
  './chat-recovery.js?v=chat-v483-recall-dual',
  './chat-wake.js?v=chat-v483-recall-dual',
  './chat-digest.js?v=chat-v483-recall-dual',
  './chat-digest-activation.js?v=chat-v483-recall-dual',
  './chat-window-cleanup.js?v=chat-v483-recall-dual',
  './chat-digest-schedule.js?v=chat-v483-recall-dual',
  './chat-digest-auto.js?v=chat-v483-recall-dual',
  './chat-delete-digest.js?v=chat-v483-recall-dual',
  './memory-workbench.js?v=chat-v483-recall-dual',
  './memory-workbench.css?v=chat-v483-recall-dual',
  './event-memory.css?v=chat-v483-recall-dual',
  './organizing-switches.js?v=chat-v483-recall-dual',
  './digest-progress.js?v=chat-v483-recall-dual',
  './maintenance.js?v=chat-v483-recall-dual',
  './maintenance.css?v=chat-v483-recall-dual',
  './select-ui.js?v=chat-v483-recall-dual',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v483-recall-dual',
  './tokens.css?v=chat-v483-recall-dual',
  './style.css?v=chat-v483-recall-dual',
  './polish.css?v=chat-v483-recall-dual',
  './chat.css?v=chat-v483-recall-dual',
  './wechat.css?v=chat-v483-recall-dual',
  './visual-overrides.css?v=chat-v483-recall-dual',
  './shell.css?v=chat-v483-recall-dual',
  './daily-status.css?v=chat-v483-recall-dual',
  './settings.css?v=chat-v483-recall-dual',
  './components.css?v=chat-v483-recall-dual',
  './chat-ui.js?v=chat-v483-recall-dual',
  './chat-ui.css?v=chat-v483-recall-dual',
  './chat-page.css?v=chat-v483-recall-dual',
  './chat-addons.css?v=chat-v483-recall-dual',
  './icons/app-icon-v7.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v483-recall-dual',
  './script.js?v=chat-v483-recall-dual',
  './script-extra.js?v=chat-v483-recall-dual',
  './pwa.js?v=chat-v483-recall-dual',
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
