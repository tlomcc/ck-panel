const CACHE_NAME = 'ck-panel-shell-v495-chat-v481-monthly';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v481-monthly',
  './privacy-scene.css?v=chat-v481-monthly',
  './sortable-1.15.6.min.js?v=chat-v481-monthly',
  './token-usage.js?v=chat-v481-monthly',
  './token-usage.css?v=chat-v481-monthly',
  './reminders.js?v=chat-v481-monthly',
  './reminders.css?v=chat-v481-monthly',
  './codex-storage.js?v=chat-v481-monthly',
  './codex-tasks.js?v=chat-v481-monthly',
  './codex-tasks.css?v=chat-v481-monthly',
  './records-settings.css?v=chat-v481-monthly',
  './settings-tabs.js?v=chat-v481-monthly',
  './daily-records.js?v=chat-v481-monthly',
  './monthly.js?v=chat-v481-monthly',
  './monthly.css?v=chat-v481-monthly',
  './active-memory.js?v=chat-v481-monthly',
  './subscription.js?v=chat-v481-monthly',
  './subscription.css?v=chat-v481-monthly',
  './server-status.js?v=chat-v481-monthly',
  './server-status.css?v=chat-v481-monthly',
  './backend-route.js?v=chat-v481-monthly',
  './chat-recovery.js?v=chat-v481-monthly',
  './chat-wake.js?v=chat-v481-monthly',
  './chat-digest.js?v=chat-v481-monthly',
  './chat-digest-activation.js?v=chat-v481-monthly',
  './chat-window-cleanup.js?v=chat-v481-monthly',
  './chat-digest-schedule.js?v=chat-v481-monthly',
  './chat-digest-auto.js?v=chat-v481-monthly',
  './chat-delete-digest.js?v=chat-v481-monthly',
  './memory-workbench.js?v=chat-v481-monthly',
  './memory-workbench.css?v=chat-v481-monthly',
  './event-memory.css?v=chat-v481-monthly',
  './organizing-switches.js?v=chat-v481-monthly',
  './digest-progress.js?v=chat-v481-monthly',
  './maintenance.js?v=chat-v481-monthly',
  './maintenance.css?v=chat-v481-monthly',
  './select-ui.js?v=chat-v481-monthly',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v481-monthly',
  './tokens.css?v=chat-v481-monthly',
  './style.css?v=chat-v481-monthly',
  './polish.css?v=chat-v481-monthly',
  './chat.css?v=chat-v481-monthly',
  './wechat.css?v=chat-v481-monthly',
  './visual-overrides.css?v=chat-v481-monthly',
  './shell.css?v=chat-v481-monthly',
  './daily-status.css?v=chat-v481-monthly',
  './settings.css?v=chat-v481-monthly',
  './components.css?v=chat-v481-monthly',
  './chat-ui.js?v=chat-v481-monthly',
  './chat-ui.css?v=chat-v481-monthly',
  './chat-page.css?v=chat-v481-monthly',
  './chat-addons.css?v=chat-v481-monthly',
  './icons/app-icon-v7.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v481-monthly',
  './script.js?v=chat-v481-monthly',
  './script-extra.js?v=chat-v481-monthly',
  './pwa.js?v=chat-v481-monthly',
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
