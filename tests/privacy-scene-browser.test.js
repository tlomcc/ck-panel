const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const os = require('node:os');
const http = require('node:http');
const { chromium } = require('playwright');

const root = path.resolve(__dirname, '..');
const output = process.env.CK_TEST_ARTIFACT_DIR || fs.mkdtempSync(path.join(os.tmpdir(), 'ck-still-'));
fs.mkdirSync(output, { recursive: true });
const server = http.createServer((request, response) => {
  const name = decodeURIComponent(new URL(request.url, 'http://localhost').pathname).slice(1) || 'index.html';
  const file = path.resolve(root, name);
  if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    response.writeHead(404); response.end(); return;
  }
  const types = { '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json',
    '.webp': 'image/webp', '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  response.setHeader('Content-Type', types[path.extname(file)] || 'text/html');
  response.end(fs.readFileSync(file));
});

async function fixture(page, base, dark) {
  await page.goto(base, { waitUntil: 'load' });
  await page.evaluate(dark => {
    document.body.classList.toggle('dark', dark);
    // The isolated page has no login. Attach the same viewport handler as chatInit.
    window.addEventListener('resize', chatHandleViewportChange);
    window.visualViewport.addEventListener('resize', chatHandleViewportChange);
    document.body.classList.remove('panel-auth-locked', 'panel-update-blocked');
    // No account or API is used; keep authentication sheets out of the isolated gesture fixture.
    document.querySelectorAll('.modal-bg,.panel-update-modal,#loading-wrap').forEach(node => {
      node.style.setProperty('display', 'none', 'important');
    });
    document.getElementById('chat-messages').innerHTML =
      '<div class="chat-msg-row user"><div class="chat-bubble user">浏览器验证用消息</div>' +
      '<div class="chat-msg-time">12:00</div></div>';
    document.getElementById('chat-input').value = '未发送的草稿';
  }, dark);
}
async function blankPoint(page) {
  return page.evaluate(() => {
    const box = document.getElementById('chat-messages').getBoundingClientRect();
    for (const fraction of [.55, .7, .85, .35]) {
      const point = { x: box.x + box.width / 2, y: box.y + box.height * fraction };
      if (document.elementFromPoint(point.x, point.y)?.id === 'chat-messages') return point;
    }
    throw new Error('Fixture has no visible blank message space: ' + JSON.stringify({
      box: box.toJSON(), body: document.body.className,
      page: document.getElementById('page-memory').className,
      tab: document.getElementById('tab-chat').className,
      visibility: getComputedStyle(document.getElementById('chat-messages')).visibility,
      hit: document.elementFromPoint(box.x + box.width / 2, box.y + box.height / 2)?.outerHTML.slice(0, 280)
    }));
  });
}
async function isOpen(page) { return page.locator('#ck-still').isVisible(); }
async function unlock(page) { await page.locator('#ck-still-input').fill('k'); assert.equal(await isOpen(page), false); }

async function verifyNavigation(page) {
  // Only synthetic data in an isolated browser. Use CK's actual drawer, search and tab handlers.
  await page.evaluate(() => {
    window.isPanelAuthenticated = () => true;
    chatInitialized = true;
    chatSessions = ['甲', '乙'].map((title, i) => ({ title, id: 'fixture' + i,
      messages: [{ role: 'user', text: '仅限消息区' + title, ts: Date.now() }] }));
    chatActiveSessionId = chatSessions[0].id;
    chatMessages = chatSessions[0].messages;
    switchPanelTab('reminders');
  });
  await page.locator('#tab-reminders.active').waitFor();
  assert(!await isOpen(page), 'the cover belongs only to chat');
  await page.locator('#hamburger-btn').click();
  await page.locator('#side-drawer [data-tab="chat"]').click();
  assert(await isOpen(page));
  assert.equal(await page.locator('#chat-input').isVisible(), false);
  await unlock(page);
  await page.locator('#chat-session-nav').click();
  const row = page.locator('.chat-session-item').filter({ hasText: '乙' });
  await row.waitFor();
  assert.equal(await row.locator('.chat-session-preview').isVisible(), true);
  assert.equal(await row.locator('.chat-session-title').innerText(), '乙');
  await row.click();
  assert.equal(await page.evaluate(() => chatActiveSessionId), 'fixture1');
  assert(!await isOpen(page));
  await page.locator('#chat-search-toggle').click();
  await page.locator('#chat-search-input').fill('仅限');
  await page.locator('.chat-search-result-meta').waitFor();
  assert.equal(await page.locator('.chat-search-result-copy').isVisible(), true);
  await page.locator('.chat-search-close').click();
  await page.locator('#chat-settings-open').click();
  await page.locator('#chat-settings.open').waitFor();
  await page.locator('#chat-settings .chat-settings-head [title=收起]').click();
  await page.locator('.chat-panel-nav').click();
  await page.locator('#side-drawer [data-tab="reminders"]').click();
  await page.locator('#tab-reminders.active').waitFor();
  assert(!await isOpen(page));
  await page.locator('#hamburger-btn').click();
  await page.locator('#side-drawer [data-tab="chat"]').click();
  assert(!await isOpen(page));
  assert((await page.locator('#chat-messages').innerText()).includes('仅限消息区乙'));
}

(async () => {
  await new Promise(resolve => server.listen(0, '127.0.0.1', resolve));
  const base = 'http://127.0.0.1:' + server.address().port + '/';
  let browser;
  const results = [];
  try {
    browser = await chromium.launch({ headless: true, executablePath: process.env.CK_BROWSER_BIN,
      args: ['--no-sandbox'] });
    for (const [width, height, dark] of [[320, 740, false], [390, 844, false], [390, 844, true],
      [768, 1024, false], [1280, 900, false], [812, 375, true]]) {
      const touch = width <= 812;
      const context = await browser.newContext({ viewport: { width, height }, hasTouch: touch,
        isMobile: touch, deviceScaleFactor: 1, serviceWorkers: 'block' });
      // All nonlocal requests are blocked, including the gateway and subscription routes.
      await context.route('**/*', route => route.request().url().startsWith(base)
        ? route.continue() : route.abort());
      const page = await context.newPage();
      page.setDefaultTimeout(4500);
      const errors = [];
      page.on('pageerror', error => errors.push(error.message));
      await fixture(page, base, dark);
      const point = await blankPoint(page);
      const tap = () => touch ? page.touchscreen.tap(point.x, point.y) : page.mouse.click(point.x, point.y);
      const triple = async () => { await tap(); await tap(); await tap(); };
      await tap(); assert.equal(await isOpen(page), false, 'one tap');
      await tap(); assert.equal(await isOpen(page), false, 'two taps');
      await tap(); assert.equal(await isOpen(page), true, 'three taps');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'ck-still-scene', 'no input autofocus');
      assert.equal(await page.locator('.chat-shell').evaluate(node => node.inert), true);
      assert.equal(await page.locator('#chat-messages').isVisible(), false);
      assert.equal(await page.locator('#ck-still').evaluate(node => node.matches(':modal')), false);
      assert.deepEqual(await page.locator('#ck-still-scene').boundingBox(), { x: 0, y: 0, width, height });
      const controls = ['.chat-head', '.chat-compose', '#chat-input', '#chat-plus-btn', '#chat-send-btn'];
      for (const selector of controls) {
        assert(!await page.locator(selector).isVisible(), selector + ' is covered');
        assert(await page.locator(selector).evaluate(node => !!node.closest('[inert]')), selector);
      }
      assert(await page.evaluate(() => [1, innerWidth - 2].every(x =>
        [1, innerHeight - 2].every(y => document.elementFromPoint(x, y)?.closest('#ck-still')))),
        'cover owns all four corners');
      await page.evaluate(() => toast('验证临时提示', 5000, {type: 'error'}));
      assert(!await page.locator('#toast').isVisible(), 'transient text stays behind the cover');
      await page.evaluate(() => closeToast());
      assert.match(await page.locator('#ck-still-time').innerText(), /^\d{2}:\d{2}$/);
      assert.match((await page.locator('#ck-still').innerText()).trim(), /^\d{2}:\d{2}$/);
      assert.equal(await page.locator('#ck-still-input').getAttribute('placeholder'), '留一字');
      assert.equal(await page.locator('#ck-still-input').getAttribute('autocapitalize'), 'none');
      assert.equal(await page.locator('#ck-still-input').evaluate(node => node.tagName), 'TEXTAREA', 'ordinary text is not a credential field');
      assert.equal(await page.locator('#ck-still-input').getAttribute('autocomplete'), 'off');
      assert.equal(await page.locator('#ck-still input[type="password"]').count(), 0, 'no password-manager trigger in scene');
      const text = await page.locator('#ck-still').innerText();
      assert(!/防窥|防护|解锁|密码|输入.*k/i.test(text), 'scene does not announce its purpose or code');
      await page.keyboard.type('k'); assert.equal(await isOpen(page), true, 'typing on the scene does not unlock');
      await page.keyboard.press('Escape'); assert.equal(await isOpen(page), true, 'Escape cannot dismiss');
      await page.mouse.click(point.x, point.y); assert.equal(await isOpen(page), true, 'background cannot dismiss');
      await page.evaluate(async () => {
        const background = getComputedStyle(document.querySelector('#ck-still-scene')).backgroundImage;
        if (!background.includes('still-summit.webp')) throw Error('Missing scene background');
        const photo = new Image();
        photo.src = 'still-summit.webp';
        await photo.decode();
      });
      const clock = await page.locator('.ck-still-clock').boundingBox();
      const field = await page.locator('#ck-still-input').boundingBox();
      assert(clock.y + clock.height < field.y && field.height >= 44, 'clock clears the entry');
      assert(!(await page.locator('body').innerText()).includes('浏览器验证用消息'));
      await page.screenshot({ path: path.join(output, `still-${width}-${height}-${dark ? 'dark' : 'light'}.png`) });
      await page.locator('#chat-input').evaluate(node => node.focus());
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'chat-input');
      await page.locator('#ck-still-input').click();
      await page.setViewportSize({ width, height: height <= 400 ? 145 : 400 });
      await page.waitForFunction(() => {
        const input = document.getElementById('ck-still-input').getBoundingClientRect();
        const viewport = window.visualViewport;
        const cover = document.getElementById('ck-still').getBoundingClientRect();
        return cover.height === viewport.height &&
          input.bottom <= viewport.height + viewport.offsetTop && input.top >= viewport.offsetTop;
      });
      await page.setViewportSize({ width, height });
      for (const value of ['K', 'x', 'kk', ' k', 'k ']) {
        await page.locator('#ck-still-input').fill(value);
        assert.equal(await isOpen(page), true, 'only exact lowercase k unlocks: ' + JSON.stringify(value));
      }
      await page.locator('#chat-messages').evaluate(node => {
        const incoming = document.createElement('div'); incoming.className = 'chat-msg-row assistant';
        incoming.textContent = '遮屏期间到达的验证消息'; node.append(incoming);
      });
      assert.equal(await page.locator('.chat-msg-row.assistant').isVisible(), false);
      await unlock(page);
      assert.equal(await page.locator('.chat-shell').evaluate(node => node.inert), false);
      for (const selector of controls) assert(await page.locator(selector).isVisible(), selector + ' returns');
      assert.equal(await page.locator('#chat-input').inputValue(), '未发送的草稿', 'draft survives');
      await page.locator('#chat-plus-btn').click();
      assert.equal(await page.locator('#chat-plus-btn').getAttribute('aria-expanded'), 'true');
      await page.locator('#chat-plus-btn').click();
      assert.equal(await page.locator('#page-memory').evaluate(node => node.inert), false);
      assert.equal(await page.locator('#page-memory').evaluate(node => getComputedStyle(node).visibility), 'visible');
      assert((await page.locator('#chat-messages').innerText()).includes('遮屏期间到达的验证消息'));
      const offset = await page.locator('#chat-messages').evaluate(node => {
        const space = document.createElement('div');
        space.className = 'chat-msg-row';
        space.style.minHeight = '3000px';
        node.prepend(space);
        node.scrollTop = 730;
        return node.scrollTop;
      });
      await page.evaluate(() => new Promise(resolve => requestAnimationFrame(() => requestAnimationFrame(resolve))));
      await triple(); assert.equal(await isOpen(page), true, 'can enter again');
      assert(offset > 0);
      assert.equal(await page.locator('#chat-messages').evaluate(node => node.scrollTop), offset);
      await unlock(page);
      assert.equal(await page.locator('#chat-messages').evaluate(node => node.scrollTop), offset);
      await triple();
      await fixture(page, base, dark);
      assert.equal(await isOpen(page), true, 'reload preserves scene');
      assert.equal(await page.locator('#chat-messages').isVisible(), false);
      assert.equal(await page.locator('#chat-send-btn').isVisible(), false);
      assert.deepEqual(await page.locator('#ck-still').boundingBox(), { x: 0, y: 0, width, height });
      assert.notEqual(await page.evaluate(() => document.activeElement.id), 'ck-still-input', 'no keyboard on restore');
      await unlock(page);
      await page.locator('.chat-bubble').click({ clickCount: 3 });
      assert.equal(await isOpen(page), false, 'message triple click is not a blank-space gesture');
      if (width === 390 && !dark) {
        await tap(); await page.locator('.chat-bubble').click(); await tap(); await tap();
        assert.equal(await isOpen(page), false, 'a message click resets blank taps');
        await page.waitForTimeout(480);
        await page.mouse.move(point.x, point.y); await page.mouse.down();
        await page.mouse.move(point.x, point.y + 40, { steps: 4 }); await page.mouse.up();
        await tap(); await tap(); assert.equal(await isOpen(page), false, 'drag is not a tap');
        await page.waitForTimeout(480);
        await page.mouse.move(point.x, point.y); await page.mouse.down();
        await page.waitForTimeout(500); await page.mouse.up();
        await tap(); await tap(); assert.equal(await isOpen(page), false, 'long press is not a tap');
        await page.waitForTimeout(480);
        await tap(); await page.waitForTimeout(480); await tap(); await page.waitForTimeout(480); await tap();
        assert.equal(await isOpen(page), false, 'slow separate taps do not enter');
        await page.waitForTimeout(480);
        await tap(); await page.locator('#chat-messages').dispatchEvent('scroll');
        await tap(); await tap(); assert.equal(await isOpen(page), false, 'scroll resets taps');
        await page.emulateMedia({ reducedMotion: 'reduce' });
        await page.waitForTimeout(480); await triple();
        assert.equal(await page.locator('#ck-still-scene').evaluate(node => getComputedStyle(node).animationName), 'none');
        await unlock(page);
      }
      if (width === 320 || width === 1280) {
        await triple();
        await verifyNavigation(page);
      }
      assert.deepEqual(errors, [], 'no browser JavaScript errors');
      results.push({ width, height, dark, touch, passed: true });
      await context.close();
    }
    fs.writeFileSync(path.join(output, 'browser-results.json'), JSON.stringify(results, null, 2) + '\n');
    console.log(JSON.stringify({ passed: results.length, scenarios: results, artifacts: output }));
  } finally {
    if (browser) await browser.close();
    await new Promise(resolve => server.close(resolve));
  }
})().catch(error => { console.error(error); process.exitCode = 1; server.close(); });
