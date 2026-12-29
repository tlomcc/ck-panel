const CACHE_NAME = 'ck-panel-shell-v491-chat-v477-ribbon';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v477-ribbon',
  './privacy-scene.css?v=chat-v477-ribbon',
  './sortable-1.15.6.min.js?v=chat-v477-ribbon',
  './token-usage.js?v=chat-v477-ribbon',
  './token-usage.css?v=chat-v477-ribbon',
  './reminders.js?v=chat-v477-ribbon',
  './reminders.css?v=chat-v477-ribbon',
  './codex-storage.js?v=chat-v477-ribbon',
  './codex-tasks.js?v=chat-v477-ribbon',
  './codex-tasks.css?v=chat-v477-ribbon',
  './records-settings.css?v=chat-v477-ribbon',
  './settings-tabs.js?v=chat-v477-ribbon',
  './daily-records.js?v=chat-v477-ribbon',
  './active-memory.js?v=chat-v477-ribbon',
  './subscription.js?v=chat-v477-ribbon',
  './subscription.css?v=chat-v477-ribbon',
  './server-status.js?v=chat-v477-ribbon',
  './server-status.css?v=chat-v477-ribbon',
  './backend-route.js?v=chat-v477-ribbon',
  './chat-recovery.js?v=chat-v477-ribbon',
  './chat-wake.js?v=chat-v477-ribbon',
  './chat-digest.js?v=chat-v477-ribbon',
  './chat-digest-activation.js?v=chat-v477-ribbon',
  './chat-window-cleanup.js?v=chat-v477-ribbon',
  './chat-digest-schedule.js?v=chat-v477-ribbon',
  './chat-digest-auto.js?v=chat-v477-ribbon',
  './chat-delete-digest.js?v=chat-v477-ribbon',
  './memory-workbench.js?v=chat-v477-ribbon',
  './memory-workbench.css?v=chat-v477-ribbon',
  './event-memory.css?v=chat-v477-ribbon',
  './organizing-switches.js?v=chat-v477-ribbon',
  './digest-progress.js?v=chat-v477-ribbon',
  './maintenance.js?v=chat-v477-ribbon',
  './maintenance.css?v=chat-v477-ribbon',
  './select-ui.js?v=chat-v477-ribbon',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v477-ribbon',
  './tokens.css?v=chat-v477-ribbon',
  './style.css?v=chat-v477-ribbon',
  './polish.css?v=chat-v477-ribbon',
  './chat.css?v=chat-v477-ribbon',
  './wechat.css?v=chat-v477-ribbon',
  './visual-overrides.css?v=chat-v477-ribbon',
  './shell.css?v=chat-v477-ribbon',
  './daily-status.css?v=chat-v477-ribbon',
  './settings.css?v=chat-v477-ribbon',
  './components.css?v=chat-v477-ribbon',
  './chat-ui.js?v=chat-v477-ribbon',
  './chat-ui.css?v=chat-v477-ribbon',
  './chat-page.css?v=chat-v477-ribbon',
  './chat-addons.css?v=chat-v477-ribbon',
  './icons/app-icon-v6.svg',
  './icons/ck-crab-v6.svg',
  './icons/favicon-v6-16.png',
  './icons/favicon-v6-32.png',
  './chat-history.js?v=chat-v477-ribbon',
  './script.js?v=chat-v477-ribbon',
  './script-extra.js?v=chat-v477-ribbon',
  './pwa.js?v=chat-v477-ribbon',
  './manifest.webmanifest',
  './icons/app-icon-v6-192.png',
  './icons/app-icon-v6-maskable-192.png',
  './icons/app-icon-v6-512.png',
  './icons/app-icon-v6-maskable-512.png',
  './icons/apple-touch-icon-v6.png'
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
