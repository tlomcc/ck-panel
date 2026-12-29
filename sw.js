const CACHE_NAME = 'ck-panel-shell-v490-chat-v476-duet';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v476-duet',
  './privacy-scene.css?v=chat-v476-duet',
  './sortable-1.15.6.min.js?v=chat-v476-duet',
  './token-usage.js?v=chat-v476-duet',
  './token-usage.css?v=chat-v476-duet',
  './reminders.js?v=chat-v476-duet',
  './reminders.css?v=chat-v476-duet',
  './codex-storage.js?v=chat-v476-duet',
  './codex-tasks.js?v=chat-v476-duet',
  './codex-tasks.css?v=chat-v476-duet',
  './records-settings.css?v=chat-v476-duet',
  './settings-tabs.js?v=chat-v476-duet',
  './daily-records.js?v=chat-v476-duet',
  './active-memory.js?v=chat-v476-duet',
  './subscription.js?v=chat-v476-duet',
  './subscription.css?v=chat-v476-duet',
  './server-status.js?v=chat-v476-duet',
  './server-status.css?v=chat-v476-duet',
  './backend-route.js?v=chat-v476-duet',
  './chat-recovery.js?v=chat-v476-duet',
  './chat-wake.js?v=chat-v476-duet',
  './chat-digest.js?v=chat-v476-duet',
  './chat-digest-activation.js?v=chat-v476-duet',
  './chat-window-cleanup.js?v=chat-v476-duet',
  './chat-digest-schedule.js?v=chat-v476-duet',
  './chat-digest-auto.js?v=chat-v476-duet',
  './chat-delete-digest.js?v=chat-v476-duet',
  './memory-workbench.js?v=chat-v476-duet',
  './memory-workbench.css?v=chat-v476-duet',
  './event-memory.css?v=chat-v476-duet',
  './organizing-switches.js?v=chat-v476-duet',
  './digest-progress.js?v=chat-v476-duet',
  './maintenance.js?v=chat-v476-duet',
  './maintenance.css?v=chat-v476-duet',
  './select-ui.js?v=chat-v476-duet',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v476-duet',
  './tokens.css?v=chat-v476-duet',
  './style.css?v=chat-v476-duet',
  './polish.css?v=chat-v476-duet',
  './chat.css?v=chat-v476-duet',
  './wechat.css?v=chat-v476-duet',
  './visual-overrides.css?v=chat-v476-duet',
  './shell.css?v=chat-v476-duet',
  './daily-status.css?v=chat-v476-duet',
  './settings.css?v=chat-v476-duet',
  './components.css?v=chat-v476-duet',
  './chat-ui.js?v=chat-v476-duet',
  './chat-ui.css?v=chat-v476-duet',
  './chat-page.css?v=chat-v476-duet',
  './chat-addons.css?v=chat-v476-duet',
  './icons/app-icon-v5.svg',
  './chat-history.js?v=chat-v476-duet',
  './script.js?v=chat-v476-duet',
  './script-extra.js?v=chat-v476-duet',
  './pwa.js?v=chat-v476-duet',
  './manifest.webmanifest',
  './icons/app-icon-v5-192.png',
  './icons/app-icon-v5-maskable-192.png',
  './icons/app-icon-v5-512.png',
  './icons/app-icon-v5-maskable-512.png',
  './icons/apple-touch-icon-v5.png'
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
