(function () {
  'use strict';
  var storageKey = 'ckStillSceneActive';
  var restore = false;
  try { restore = sessionStorage.getItem(storageKey) === '1'; } catch (e) {}
  // This script runs in <head>, before the first paint of a restored conversation.
  if (restore) document.documentElement.classList.add('ck-still-active');

  function init() {
    var messages = document.getElementById('chat-messages');
    var shell = document.querySelector('#tab-chat > .chat-shell');
    var cover = document.getElementById('ck-still');
    var scene = document.getElementById('ck-still-scene');
    var input = document.getElementById('ck-still-input');
    if (!messages || !shell || !cover || !scene || !input) return;
    var locked = false, start = null, taps = [], previousInert = false;

    var clock = document.getElementById('ck-still-time');
    var clockTimer;

    // Use the device clock. No polling or new requests when the scene is open.
    function updateClock() {
      clearTimeout(clockTimer);
      if (!locked || document.hidden) return;
      var now = new Date();
      clock.textContent = now.toTimeString().slice(0, 5);
      clockTimer = setTimeout(updateClock, 60000 - now.getTime() % 60000);
    }
    document.addEventListener('visibilitychange', updateClock);
    window.addEventListener('pageshow', updateClock);

    function reset() { start = null; taps = []; }
    function remember(value) {
      try {
        if (value) sessionStorage.setItem(storageKey, '1');
        else sessionStorage.removeItem(storageKey);
      } catch (e) {}
    }
    // The keyboard may leave less space than the chat layout's 320px minimum.
    function fitViewport() {
      var viewport = window.visualViewport;
      if (!locked || !viewport) return;
      cover.style.top = viewport.offsetTop + 'px';
      cover.style.height = viewport.height + 'px';
    }
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fitViewport);
      window.visualViewport.addEventListener('scroll', fitViewport);
    }
    window.addEventListener('pageshow', fitViewport);

    // Keep chat laid out for live replies. Leave login, updates and other tabs alone.
    function enter() {
      if (locked) return;
      reset();
      input.value = '';
      locked = true;
      previousInert = shell.inert;
      shell.inert = true;
      fitViewport();
      document.documentElement.classList.add('ck-still-active');
      remember(true);
      updateClock();
      // Restoring a tab must not take focus from login, a drawer or a different page.
      if (!restore) scene.focus({ preventScroll: true });
      restore = false;
    }
    function unlock(event) {
      if (!locked || event.isComposing || input.value !== 'k') return;
      locked = false;
      input.value = '';
      input.blur();
      shell.inert = previousInert;
      document.documentElement.classList.remove('ck-still-active');
      remember(false);
      clearTimeout(clockTimer);
      reset();
    }
    input.addEventListener('input', unlock);
    input.addEventListener('compositionend', unlock);
    input.addEventListener('keydown', function (event) {
      if (event.key === 'Enter' && !event.isComposing) event.preventDefault();
      event.stopPropagation();
    });

    function blank(target) {
      if (!target || !target.closest || !document.body.classList.contains('chat-active')) return false;
      var chat = target.closest('#tab-chat');
      return !!(chat && chat.classList.contains('active') &&
        target.matches('#chat-messages,.chat-msg-row,.chat-main,.chat-shell,#tab-chat'));
    }
    function distance(a, b) { return Math.hypot(a.x - b.x, a.y - b.y); }
    function point(event) {
      return { x: event.clientX, y: event.clientY, at: performance.now(),
        id: event.pointerId, type: event.pointerType, scroll: messages.scrollTop };
    }
    document.addEventListener('pointerdown', function (event) {
      if (locked) return;
      if (event.isPrimary === false || event.button !== 0 || !blank(event.target)) { reset(); return; }
      start = point(event);
    }, true);
    document.addEventListener('pointermove', function (event) {
      if (start && event.pointerId === start.id && distance(start, point(event)) > 14) reset();
    }, { capture: true, passive: true });
    document.addEventListener('pointerup', function (event) {
      if (locked || !start || event.pointerId !== start.id) return;
      var down = start, up = point(event), last = taps[taps.length - 1];
      start = null;
      if (!blank(event.target) || up.at - down.at > 420 || distance(down, up) > 14 ||
        Math.abs(up.scroll - down.scroll) > 2) { reset(); return; }
      if (last && (up.at - last.at > 450 || distance(last, up) > 48 || last.type !== up.type)) taps = [];
      taps.push(up);
      if (taps.length === 3) {
        event.preventDefault();
        event.stopPropagation();
        enter();
      }
    }, true);
    document.addEventListener('pointercancel', reset, { capture: true, passive: true });
    document.addEventListener('scroll', function (event) {
      if (!locked && event.target && event.target.id === 'chat-messages') reset();
    }, { capture: true, passive: true });
    window.addEventListener('blur', reset);
    if (restore) enter();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
