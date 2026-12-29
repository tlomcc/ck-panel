const CACHE_NAME = 'ck-panel-shell-v494-chat-v480-chat-tones';
const SHELL_ASSETS = [
  './still-summit.webp',
  './privacy-scene.js?v=chat-v480-chat-tones',
  './privacy-scene.css?v=chat-v480-chat-tones',
  './sortable-1.15.6.min.js?v=chat-v480-chat-tones',
  './token-usage.js?v=chat-v480-chat-tones',
  './token-usage.css?v=chat-v480-chat-tones',
  './reminders.js?v=chat-v480-chat-tones',
  './reminders.css?v=chat-v480-chat-tones',
  './codex-storage.js?v=chat-v480-chat-tones',
  './codex-tasks.js?v=chat-v480-chat-tones',
  './codex-tasks.css?v=chat-v480-chat-tones',
  './records-settings.css?v=chat-v480-chat-tones',
  './settings-tabs.js?v=chat-v480-chat-tones',
  './daily-records.js?v=chat-v480-chat-tones',
  './active-memory.js?v=chat-v480-chat-tones',
  './subscription.js?v=chat-v480-chat-tones',
  './subscription.css?v=chat-v480-chat-tones',
  './server-status.js?v=chat-v480-chat-tones',
  './server-status.css?v=chat-v480-chat-tones',
  './backend-route.js?v=chat-v480-chat-tones',
  './chat-recovery.js?v=chat-v480-chat-tones',
  './chat-wake.js?v=chat-v480-chat-tones',
  './chat-digest.js?v=chat-v480-chat-tones',
  './chat-digest-activation.js?v=chat-v480-chat-tones',
  './chat-window-cleanup.js?v=chat-v480-chat-tones',
  './chat-digest-schedule.js?v=chat-v480-chat-tones',
  './chat-digest-auto.js?v=chat-v480-chat-tones',
  './chat-delete-digest.js?v=chat-v480-chat-tones',
  './memory-workbench.js?v=chat-v480-chat-tones',
  './memory-workbench.css?v=chat-v480-chat-tones',
  './event-memory.css?v=chat-v480-chat-tones',
  './organizing-switches.js?v=chat-v480-chat-tones',
  './digest-progress.js?v=chat-v480-chat-tones',
  './maintenance.js?v=chat-v480-chat-tones',
  './maintenance.css?v=chat-v480-chat-tones',
  './select-ui.js?v=chat-v480-chat-tones',
  './',
  './index.html',
  './version.json',
  './notebook.css?v=chat-v480-chat-tones',
  './tokens.css?v=chat-v480-chat-tones',
  './style.css?v=chat-v480-chat-tones',
  './polish.css?v=chat-v480-chat-tones',
  './chat.css?v=chat-v480-chat-tones',
  './wechat.css?v=chat-v480-chat-tones',
  './visual-overrides.css?v=chat-v480-chat-tones',
  './shell.css?v=chat-v480-chat-tones',
  './daily-status.css?v=chat-v480-chat-tones',
  './settings.css?v=chat-v480-chat-tones',
  './components.css?v=chat-v480-chat-tones',
  './chat-ui.js?v=chat-v480-chat-tones',
  './chat-ui.css?v=chat-v480-chat-tones',
  './chat-page.css?v=chat-v480-chat-tones',
  './chat-addons.css?v=chat-v480-chat-tones',
  './icons/app-icon-v7.svg',
  './icons/ck-crab-v7.svg',
  './icons/favicon-v7-16.png',
  './icons/favicon-v7-32.png',
  './chat-history.js?v=chat-v480-chat-tones',
  './script.js?v=chat-v480-chat-tones',
  './script-extra.js?v=chat-v480-chat-tones',
  './pwa.js?v=chat-v480-chat-tones',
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
