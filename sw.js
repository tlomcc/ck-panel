const CACHE_NAME = 'ck-panel-shell-v492-chat-v478-touch';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v478-touch',
  './privacy-scene.css?v=chat-v478-touch',
  './sortable-1.15.6.min.js?v=chat-v478-touch',
  './token-usage.js?v=chat-v478-touch',
  './token-usage.css?v=chat-v478-touch',
  './reminders.js?v=chat-v478-touch',
  './reminders.css?v=chat-v478-touch',
  './codex-storage.js?v=chat-v478-touch',
  './codex-tasks.js?v=chat-v478-touch',
  './codex-tasks.css?v=chat-v478-touch',
  './records-settings.css?v=chat-v478-touch',
  './settings-tabs.js?v=chat-v478-touch',
  './daily-records.js?v=chat-v478-touch',
  './active-memory.js?v=chat-v478-touch',
  './subscription.js?v=chat-v478-touch',
  './subscription.css?v=chat-v478-touch',
  './server-status.js?v=chat-v478-touch',
  './server-status.css?v=chat-v478-touch',
  './backend-route.js?v=chat-v478-touch',
  './chat-recovery.js?v=chat-v478-touch',
  './chat-wake.js?v=chat-v478-touch',
  './chat-digest.js?v=chat-v478-touch',
  './chat-digest-activation.js?v=chat-v478-touch',
  './chat-window-cleanup.js?v=chat-v478-touch',
  './chat-digest-schedule.js?v=chat-v478-touch',
  './chat-digest-auto.js?v=chat-v478-touch',
  './chat-delete-digest.js?v=chat-v478-touch',
  './memory-workbench.js?v=chat-v478-touch',
  './memory-workbench.css?v=chat-v478-touch',
  './event-memory.css?v=chat-v478-touch',
  './organizing-switches.js?v=chat-v478-touch',
  './digest-progress.js?v=chat-v478-touch',
  './maintenance.js?v=chat-v478-touch',
  './maintenance.css?v=chat-v478-touch',
  './select-ui.js?v=chat-v478-touch',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v478-touch',
  './tokens.css?v=chat-v478-touch',
  './style.css?v=chat-v478-touch',
  './polish.css?v=chat-v478-touch',
  './chat.css?v=chat-v478-touch',
  './wechat.css?v=chat-v478-touch',
  './visual-overrides.css?v=chat-v478-touch',
  './shell.css?v=chat-v478-touch',
  './daily-status.css?v=chat-v478-touch',
  './settings.css?v=chat-v478-touch',
  './components.css?v=chat-v478-touch',
  './chat-ui.js?v=chat-v478-touch',
  './chat-ui.css?v=chat-v478-touch',
  './chat-page.css?v=chat-v478-touch',
  './chat-addons.css?v=chat-v478-touch',
  './icons/app-icon-v6.svg',
  './icons/ck-crab-v6.svg',
  './icons/favicon-v6-16.png',
  './icons/favicon-v6-32.png',
  './chat-history.js?v=chat-v478-touch',
  './script.js?v=chat-v478-touch',
  './script-extra.js?v=chat-v478-touch',
  './pwa.js?v=chat-v478-touch',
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
