(function () {
  'use strict';
  var storageKey = 'ckStillSceneActive';
  var restore = false;
  try { restore = sessionStorage.getItem(storageKey) === '1'; } catch (e) {}
  if (restore) document.documentElement.classList.add('ck-still-restoring');

  function init() {
    var dialog = document.getElementById('ck-still');
    var scene = document.getElementById('ck-still-scene');
    var input = document.getElementById('ck-still-input');
    if (!dialog || !scene || !input) return;
    var locked = false, start = null, taps = [], inertNodes = [];

    function reset() { start = null; taps = []; }
    function remember(value) {
      try {
        if (value) sessionStorage.setItem(storageKey, '1');
        else sessionStorage.removeItem(storageKey);
      } catch (e) {}
    }
    function fitViewport() {
      if (!locked || !window.visualViewport) return;
      dialog.style.setProperty('--ck-still-height', window.visualViewport.height + 'px');
      dialog.style.setProperty('--ck-still-top', window.visualViewport.offsetTop + 'px');
    }
    function show() {
      fitViewport();
      if (typeof dialog.showModal === 'function') dialog.showModal();
      else dialog.setAttribute('open', '');
      scene.focus({ preventScroll: true });
    }
    function enter() {
      if (locked) return;
      reset();
      if (document.activeElement && document.activeElement.blur) document.activeElement.blur();
      input.value = '';
      locked = true;
      remember(true);
      document.body.classList.add('ck-still-active');
      // Preserve any inert state owned by another sheet; the modal also covers new overlays.
      inertNodes = Array.from(document.body.children).filter(function (node) {
        return node !== dialog && !/^(SCRIPT|STYLE|LINK)$/.test(node.tagName);
      }).map(function (node) {
        var previous = node.inert;
        node.inert = true;
        return { node: node, previous: previous };
      });
      show();
      document.documentElement.classList.remove('ck-still-restoring');
    }
    function unlock(event) {
      if (!locked || event.isComposing || input.value !== 'k') return;
      locked = false;
      remember(false);
      input.blur();
      input.value = '';
      if (typeof dialog.close === 'function') dialog.close();
      else dialog.removeAttribute('open');
      inertNodes.forEach(function (item) { item.node.inert = item.previous; });
      inertNodes = [];
      document.body.classList.remove('ck-still-active');
      reset();
    }
    input.addEventListener('input', unlock);
    input.addEventListener('compositionend', unlock);
    dialog.addEventListener('cancel', function (event) { event.preventDefault(); });
    dialog.addEventListener('close', function () { if (locked && !dialog.open) show(); });
    dialog.addEventListener('keydown', function (event) {
      if (event.key === 'Escape') event.preventDefault();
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
      var messages = document.getElementById('chat-messages');
      return { x: event.clientX, y: event.clientY, at: performance.now(),
        id: event.pointerId, type: event.pointerType, scroll: messages ? messages.scrollTop : 0 };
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
    window.addEventListener('resize', fitViewport);
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', fitViewport);
      window.visualViewport.addEventListener('scroll', fitViewport);
    }
    if (restore) enter();
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', init, { once: true });
  else init();
})();
