const CACHE_NAME = 'ck-panel-shell-v498-chat-v484-recall-bookmark';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v484-recall-bookmark',
  './privacy-scene.css?v=chat-v484-recall-bookmark',
  './sortable-1.15.6.min.js?v=chat-v484-recall-bookmark',
  './token-usage.js?v=chat-v484-recall-bookmark',
  './token-usage.css?v=chat-v484-recall-bookmark',
  './reminders.js?v=chat-v484-recall-bookmark',
  './reminders.css?v=chat-v484-recall-bookmark',
  './codex-storage.js?v=chat-v484-recall-bookmark',
  './codex-tasks.js?v=chat-v484-recall-bookmark',
  './codex-tasks.css?v=chat-v484-recall-bookmark',
  './records-settings.css?v=chat-v484-recall-bookmark',
  './settings-tabs.js?v=chat-v484-recall-bookmark',
  './daily-records.js?v=chat-v484-recall-bookmark',
  './monthly.js?v=chat-v484-recall-bookmark',
  './monthly.css?v=chat-v484-recall-bookmark',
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
  './active-memory.js?v=chat-v484-recall-bookmark',
  './subscription.js?v=chat-v484-recall-bookmark',
  './subscription.css?v=chat-v484-recall-bookmark',
  './server-status.js?v=chat-v484-recall-bookmark',
  './server-status.css?v=chat-v484-recall-bookmark',
  './backend-route.js?v=chat-v484-recall-bookmark',
  './chat-recovery.js?v=chat-v484-recall-bookmark',
  './chat-wake.js?v=chat-v484-recall-bookmark',
  './chat-digest.js?v=chat-v484-recall-bookmark',
  './chat-digest-activation.js?v=chat-v484-recall-bookmark',
  './chat-window-cleanup.js?v=chat-v484-recall-bookmark',
  './chat-digest-schedule.js?v=chat-v484-recall-bookmark',
  './chat-digest-auto.js?v=chat-v484-recall-bookmark',
  './chat-delete-digest.js?v=chat-v484-recall-bookmark',
  './memory-workbench.js?v=chat-v484-recall-bookmark',
  './memory-workbench.css?v=chat-v484-recall-bookmark',
  './event-memory.css?v=chat-v484-recall-bookmark',
  './organizing-switches.js?v=chat-v484-recall-bookmark',
  './digest-progress.js?v=chat-v484-recall-bookmark',
  './maintenance.js?v=chat-v484-recall-bookmark',
  './maintenance.css?v=chat-v484-recall-bookmark',
  './select-ui.js?v=chat-v484-recall-bookmark',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v484-recall-bookmark',
  './tokens.css?v=chat-v484-recall-bookmark',
  './style.css?v=chat-v484-recall-bookmark',
  './polish.css?v=chat-v484-recall-bookmark',
  './chat.css?v=chat-v484-recall-bookmark',
  './wechat.css?v=chat-v484-recall-bookmark',
  './visual-overrides.css?v=chat-v484-recall-bookmark',
  './shell.css?v=chat-v484-recall-bookmark',
  './daily-status.css?v=chat-v484-recall-bookmark',
  './settings.css?v=chat-v484-recall-bookmark',
  './components.css?v=chat-v484-recall-bookmark',
  './chat-ui.js?v=chat-v484-recall-bookmark',
  './chat-ui.css?v=chat-v484-recall-bookmark',
  './chat-page.css?v=chat-v484-recall-bookmark',
  './chat-addons.css?v=chat-v484-recall-bookmark',
  './icons/app-icon-v7.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v484-recall-bookmark',
  './script.js?v=chat-v484-recall-bookmark',
  './script-extra.js?v=chat-v484-recall-bookmark',
  './pwa.js?v=chat-v484-recall-bookmark',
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
