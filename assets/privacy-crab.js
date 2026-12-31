// The CK scene owns entry, exit and the text field. Only display flags go to the film.
(() => {
  'use strict';
  const host = document.getElementById('ck-still');
  const scene = host?.querySelector('#ck-still-scene');
  const field = host?.querySelector('#ck-still-input');
  if (!scene || !field || scene.hasAttribute('data-crab-ready') || !window.mountCrabFilm) return;

  const asset = name => new URL(name, document.currentScript.src).href;
  const film = window.mountCrabFilm({
    scene,
    videoSrc: asset('crab-film-portrait.webm'),
    posterSrc: asset('crab-film-poster.webp'),
    wingsSrc: asset('reef-wings.webp')
  });
  scene.setAttribute('data-crab-ready', '');
  const motion = matchMedia('(prefers-reduced-motion: reduce)');
  const root = document.documentElement;
  const tab = document.getElementById('tab-chat');
  const active = () => root.classList.contains('ck-still-active') &&
    (!tab || tab.classList.contains('active')) &&
    !document.body.classList.contains('panel-auth-locked') &&
    !document.body.classList.contains('panel-update-blocked');
  const filled = () => host.hasAttribute('data-still-filled') ||
    (field.hasAttribute('placeholder') && !field.matches(':placeholder-shown'));
  const sync = () => {
    const shown = active();
    const editing = filled();
    scene.toggleAttribute('data-crab-editing', editing);
    // Deactivate first on exit so clearing the input cannot restart playback.
    if (!shown) film.setActive(false);
    film.setEditing(editing);
    film.setReducedMotion(motion.matches);
    if (shown) film.setActive(true);
  };
  field.addEventListener('input', sync);
  field.addEventListener('change', sync);
  field.addEventListener('compositionend', sync);
  const observer = new MutationObserver(sync);
  observer.observe(root, { attributes: true, attributeFilter: ['class'] });
  observer.observe(host, { attributes: true, attributeFilter: ['data-still-filled'] });
  observer.observe(document.body, { attributes: true, attributeFilter: ['class'] });
  if (tab) observer.observe(tab, { attributes: true, attributeFilter: ['class'] });
  if (motion.addEventListener) motion.addEventListener('change', sync);
  else motion.addListener(sync);
  sync();
})();

/* 借一盏潮光 · Artwork adapted from JohnHeibel/ClaudeAnimationBase
   https://github.com/JohnHeibel/ClaudeAnimationBase/tree/0ac8bf2b31942376cb6b8c4074715595d512acd2
MIT License

Copyright (c) 2026 John Heibel

Permission is hereby granted, free of charge, to any person obtaining a copy
of this software and associated documentation files (the "Software"), to deal
in the Software without restriction, including without limitation the rights
to use, copy, modify, merge, publish, distribute, sublicense, and/or sell
copies of the Software, and to permit persons to whom the Software is
furnished to do so, subject to the following conditions:

The above copyright notice and this permission notice shall be included in all
copies or substantial portions of the Software.

THE SOFTWARE IS PROVIDED "AS IS", WITHOUT WARRANTY OF ANY KIND, EXPRESS OR
IMPLIED, INCLUDING BUT NOT LIMITED TO THE WARRANTIES OF MERCHANTABILITY,
FITNESS FOR A PARTICULAR PURPOSE AND NONINFRINGEMENT. IN NO EVENT SHALL THE
AUTHORS OR COPYRIGHT HOLDERS BE LIABLE FOR ANY CLAIM, DAMAGES OR OTHER
LIABILITY, WHETHER IN AN ACTION OF CONTRACT, TORT OR OTHERWISE, ARISING FROM,
OUT OF OR IN CONNECTION WITH THE SOFTWARE OR THE USE OR OTHER DEALINGS IN THE
SOFTWARE.
*/
