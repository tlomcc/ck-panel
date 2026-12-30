/* A single muted video loop for the CK still. It never reads or changes entry text. */
(() => {
  'use strict';
  const script = document.currentScript;
  const source = script?.dataset.video || new URL('claude-crab-40s.webm', script?.src || document.baseURI).href;
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const host = document.getElementById('ck-still');
  const scene = host?.querySelector('#ck-still-scene');
  const field = host?.querySelector('#ck-still-input');
  if (!host || !scene || !field || scene.hasAttribute('data-crab-ready')) return;

  scene.setAttribute('data-crab-ready', '');
  const video = document.createElement('video');
  video.className = 'ck-crab-video';
  video.setAttribute('aria-hidden', 'true');
  video.setAttribute('playsinline', '');
  video.muted = true;
  video.loop = true;
  video.preload = 'none';
  scene.prepend(video);

  const root = document.documentElement;
  const tab = document.getElementById('tab-chat');
  let pageHidden = false;
  let failed = false;
  let generation = 0;
  let pending = false;
  const active = () => root.classList.contains('ck-still-active') &&
    (!tab || tab.classList.contains('active')) &&
    !document.body.classList.contains('panel-auth-locked') &&
    !document.body.classList.contains('panel-update-blocked');
  const filled = () => host.hasAttribute('data-still-filled') ||
    (field.hasAttribute('placeholder') && !field.matches(':placeholder-shown'));
  const sync = () => {
    const isStatic = motion.matches || document.hidden || pageHidden || !active();
    const isFilled = filled();
    scene.toggleAttribute('data-crab-editing', isFilled);
    scene.toggleAttribute('data-crab-static', isStatic);
    if (isStatic || isFilled || failed) {
      generation++;
      pending = false;
      video.pause();
      return;
    }
    if (!video.hasAttribute('src')) video.src = source;
    if (pending || !video.paused) return;
    const attempt = ++generation;
    pending = true;
    video.play().then(() => {
      if (attempt === generation) pending = false;
    }).catch(error => {
      if (attempt !== generation || error.name === 'AbortError') return;
      pending = false;
      failed = true;
      scene.setAttribute('data-crab-failed', '');
    });
  };
  video.addEventListener('error', () => {
    failed = true;
    scene.setAttribute('data-crab-failed', '');
    video.pause();
  }, { once: true });
  field.addEventListener('input', sync);
  field.addEventListener('change', sync);
  document.addEventListener('visibilitychange', sync);
  window.addEventListener('pageshow', () => { pageHidden = false; sync(); });
  window.addEventListener('pagehide', () => { pageHidden = true; sync(); });
  const observer = new MutationObserver(sync);
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  observer.observe(host, { attributes: true, attributeFilter: ['data-still-filled'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (tab) observer.observe(tab, { attributes: true, attributeFilter: ['class'] });
  if (motion.addEventListener) motion.addEventListener('change', sync);
  else motion.addListener(sync);
  sync();
})();
