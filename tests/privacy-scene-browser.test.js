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
    '.svg': 'image/svg+xml', '.png': 'image/png', '.webmanifest': 'application/manifest+json' };
  response.setHeader('Content-Type', types[path.extname(file)] || 'text/html');
  response.end(fs.readFileSync(file));
});

async function fixture(page, base, dark) {
  await page.goto(base, { waitUntil: 'load' });
  await page.evaluate(dark => {
    document.body.classList.toggle('dark', dark);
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
async function isOpen(page) { return page.locator('#ck-still').evaluate(node => node.open); }
async function unlock(page) { await page.locator('#ck-still-input').fill('k'); assert.equal(await isOpen(page), false); }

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
      assert.equal(await page.locator('#page-memory').evaluate(node => node.inert), true);
      assert.equal(await page.locator('#page-memory').evaluate(node => getComputedStyle(node).visibility), 'hidden');
      assert.equal(await page.locator('#ck-still').evaluate(node => node.matches(':modal')), true);
      assert.equal(await page.locator('#ck-still-input').getAttribute('autocapitalize'), 'none');
      assert.equal(await page.locator('#ck-still-input').evaluate(node => node.tagName), 'TEXTAREA', 'ordinary text is not a credential field');
      assert.equal(await page.locator('#ck-still-input').getAttribute('autocomplete'), 'off');
      assert.equal(await page.locator('#ck-still input[type="password"]').count(), 0, 'no password-manager trigger in scene');
      const text = await page.locator('#ck-still').innerText();
      assert(!/防窥|防护|解锁|密码|输入.*k/i.test(text), 'scene does not announce its purpose or code');
      await page.keyboard.type('k'); assert.equal(await isOpen(page), true, 'typing on the scene does not unlock');
      await page.keyboard.press('Escape'); assert.equal(await isOpen(page), true, 'Escape cannot dismiss');
      await page.mouse.click(4, 4); assert.equal(await isOpen(page), true, 'background cannot dismiss');
      await page.screenshot({ path: path.join(output, `still-${width}-${height}-${dark ? 'dark' : 'light'}.png`) });
      await page.setViewportSize({ width, height: Math.min(height, 480) });
      await page.waitForFunction(() => {
        const input = document.getElementById('ck-still-input').getBoundingClientRect();
        const viewport = window.visualViewport;
        return input.bottom <= viewport.height + viewport.offsetTop && input.top >= viewport.offsetTop;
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
      await unlock(page);
      assert.equal(await page.locator('#chat-input').inputValue(), '未发送的草稿', 'draft survives');
      assert.equal(await page.locator('#page-memory').evaluate(node => node.inert), false);
      assert.equal(await page.locator('#page-memory').evaluate(node => getComputedStyle(node).visibility), 'visible');
      assert((await page.locator('#chat-messages').innerText()).includes('遮屏期间到达的验证消息'));
      await triple(); assert.equal(await isOpen(page), true, 'can enter again');
      await page.reload({ waitUntil: 'load' });
      assert.equal(await isOpen(page), true, 'reload preserves scene');
      assert.equal(await page.evaluate(() => document.activeElement.id), 'ck-still-scene', 'reload does not autofocus input');
      await unlock(page);
      await fixture(page, base, dark);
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
        assert.equal(await page.locator('.ck-still-fog').evaluate(node => getComputedStyle(node).animationName), 'none');
        await unlock(page);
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
