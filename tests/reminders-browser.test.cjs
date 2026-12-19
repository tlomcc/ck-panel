'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');
const core = require('../reminders.js');

const root = path.resolve(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.ico': 'image/x-icon',
  '.webmanifest': 'application/manifest+json',
};

function bjMs(y, m, d, hh, mm) {
  return Date.UTC(y, m - 1, d, (hh || 0) - 8, mm || 0, 0, 0);
}

function makeInitialItems() {
  return [
    {
      id: 'rem_claude_gift',
      title: 'Claude 订阅礼品卡充值',
      note: '检查美区 Apple ID 余额，充 $20 礼品卡。',
      schedule_type: 'monthly',
      day_of_month: 19,
      month_of_year: 12,
      interval_days: 30,
      remind_time: '08:00',
      next_due_date: '2026-12-19',
      snooze_until_date: '',
      confirm_phrase: '已续费',
      enabled: true,
      completed: false,
      created_at: 1797000000,
      updated_at: 1797000000,
      last_confirmed_at: 0,
      last_response_at: 0,
      last_response_text: '',
      last_response_matched: false,
      history: [],
    },
    {
      id: 'rem_vps_us',
      title: '美国 VPS 提前续费',
      note: '固定 IP VPS 提前 5 天续费。',
      schedule_type: 'monthly',
      day_of_month: 19,
      month_of_year: 12,
      interval_days: 30,
      remind_time: '08:00',
      next_due_date: '2026-12-19',
      snooze_until_date: '',
      confirm_phrase: '已续费',
      enabled: true,
      completed: false,
      created_at: 1797000000,
      updated_at: 1797000000,
      last_confirmed_at: 0,
      last_response_at: 0,
      last_response_text: '',
      last_response_matched: false,
      history: [],
    },
  ];
}

async function run() {
  const notFound = [];
  const server = http.createServer((req, res) => {
    const clean = decodeURIComponent((req.url || '/').split('?')[0]);
    const rel = clean === '/' ? 'index.html' : clean.replace(/^\/+/, '');
    const file = path.resolve(root, rel);
    if (!file.startsWith(root + path.sep) || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
      notFound.push(clean);
      res.writeHead(404);
      res.end('Not found');
      return;
    }
    res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream' });
    fs.createReadStream(file).pipe(res);
  });

  await new Promise((r) => server.listen(0, '127.0.0.1', r));
  const baseUrl = `http://127.0.0.1:${server.address().port}`;
  const browser = await chromium.launch({ headless: true, args: ['--no-sandbox', '--disable-dev-shm-usage'] });

  const viewports = [
    { name: 'mobile-320-light', width: 320, height: 568, dark: false },
    { name: 'mobile-390-light', width: 390, height: 844, dark: false },
    { name: 'mobile-390-dark', width: 390, height: 844, dark: true },
    { name: 'desktop-1280-light', width: 1280, height: 900, dark: false },
  ];

  // Simulate opening CK at 2026-12-19 10:15 CST (after 08:00 scheduled time)
  const simNowMs = bjMs(2026, 12, 19, 10, 15);

  try {
    for (const vp of viewports) {
      let revision = 1;
      let items = makeInitialItems();
      const pageErrors = [];

      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, serviceWorkers: 'block' });
      await context.addInitScript(({ dark, nowMs }) => {
        localStorage.setItem('ckMemoryApiKey', 'test-panel-key');
        localStorage.setItem('ckChatConfig', JSON.stringify({
          gatewayBase: 'https://123.57.175.84:18443/gateway',
          panelKey: 'test-panel-key',
          model: 'test-model',
        }));
        if (dark) localStorage.setItem('ckTheme', 'dark');
        else localStorage.removeItem('ckTheme');
        window.__CK_REMINDERS_NOW_FN = () => nowMs;
        window.confirm = () => true;
      }, { dark: vp.dark, nowMs: simNowMs });

      const page = await context.newPage();
      page.on('pageerror', (err) => pageErrors.push(err.message));

      await page.route('**/*', async (route) => {
        const url = route.request().url();
        if (url.startsWith(baseUrl)) return route.continue();
        if (url.includes('/ck/reminders')) {
          if (route.request().method() === 'GET') {
            return route.fulfill({
              status: 200,
              contentType: 'application/json',
              body: JSON.stringify({
                ok: true, version: 1, revision, updated_at: Math.floor(simNowMs / 1000),
                server_time: Math.floor(simNowMs / 1000), timezone: 'Asia/Shanghai',
                writable: true, stale: false, items,
              }),
            });
          }
          const body = JSON.parse(route.request().postData() || '{}');
          let outcome = {};
          if (body.action === 'respond') {
            const idx = items.findIndex((it) => it.id === body.id);
            const applied = core.applyResponseLocal(items[idx], body.text, simNowMs);
            items[idx] = applied.item;
            outcome = applied.outcome;
            revision += 1;
          } else if (body.action === 'upsert') {
            const raw = body.item;
            const id = raw.id || ('rem_new_' + (revision + 1));
            const next = Object.assign({
              id, snooze_until_date: '', enabled: true, completed: false,
              created_at: Math.floor(simNowMs / 1000), updated_at: Math.floor(simNowMs / 1000),
              last_confirmed_at: 0, last_response_at: 0, last_response_text: '',
              last_response_matched: false, history: [],
            }, raw);
            const idx = items.findIndex((it) => it.id === id);
            if (idx >= 0) items[idx] = next; else items.push(next);
            revision += 1;
            outcome = { id, saved: true };
          } else if (body.action === 'toggle') {
            const idx = items.findIndex((it) => it.id === body.id);
            items[idx].enabled = body.enabled;
            revision += 1;
            outcome = { id: body.id, enabled: body.enabled };
          } else if (body.action === 'delete') {
            items = items.filter((it) => it.id !== body.id);
            revision += 1;
            outcome = { id: body.id, deleted: true };
          }
          return route.fulfill({
            status: 200,
            contentType: 'application/json',
            body: JSON.stringify({
              ok: true, version: 1, revision, updated_at: Math.floor(simNowMs / 1000),
              server_time: Math.floor(simNowMs / 1000), timezone: 'Asia/Shanghai',
              writable: true, stale: false, items, outcome,
            }),
          });
        }
        if (url.includes('/config')) {
          return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true, providers: [] }) });
        }
        return route.fulfill({ status: 200, contentType: 'application/json', body: JSON.stringify({ ok: true }) });
      });

      await page.goto(baseUrl + '/', { waitUntil: 'domcontentloaded' });
      // 1. Force reminder modal opens automatically on startup for item #1
      await page.waitForSelector('#ck-reminder-force-modal.open', { timeout: 10000 });
      const title1 = await page.textContent('#ck-rem-force-title');
      assert.equal(title1, 'Claude 订阅礼品卡充值', `${vp.name}: expected first due item`);
      const counter1 = await page.textContent('#ck-rem-force-counter');
      assert.equal(counter1, '待处理 1 / 2 条', `${vp.name}: expected 1 / 2 counter`);

      // 2. Escape key & clicking backdrop & empty submit MUST NOT close the modal
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#ck-reminder-force-modal.open').count(), 1, `${vp.name}: Escape must not close`);
      await page.click('#ck-reminder-force-modal', { position: { x: 4, y: 4 } });
      assert.equal(await page.locator('#ck-reminder-force-modal.open').count(), 1, `${vp.name}: backdrop click must not close`);
      await page.click('#ck-rem-force-submit');
      assert.equal(await page.locator('#ck-reminder-force-modal.open').count(), 1, `${vp.name}: empty submit must not close`);

      // 3. Submit non-matching text ("还没买卡") -> snoozes item #1 to tomorrow 08:00, immediately advances to item #2
      await page.fill('#ck-rem-force-input', '还没买卡');
      await page.click('#ck-rem-force-submit');
      await page.waitForFunction(() => {
        const el = document.getElementById('ck-rem-force-title');
        return el && el.textContent === '美国 VPS 提前续费';
      }, { timeout: 5000 });
      assert.equal(items[0].snooze_until_date, '2026-12-20', `${vp.name}: non-matching must snooze to tomorrow`);
      assert.equal(items[0].next_due_date, '2026-12-19', `${vp.name}: non-matching keeps original cycle date`);

      // 4. Submit exact "已续费" for item #2 -> completes current cycle, advances to 2027-01-19, modal closes
      await page.fill('#ck-rem-force-input', '已续费');
      await page.click('#ck-rem-force-submit');
      await page.waitForFunction(() => {
        const m = document.getElementById('ck-reminder-force-modal');
        return m && !m.classList.contains('open');
      }, { timeout: 5000 });
      assert.equal(items[1].next_due_date, '2027-01-19', `${vp.name}: matching must advance to next month`);
      assert.equal(items[1].snooze_until_date, '', `${vp.name}: matching must clear snooze`);

      // 5. Open sidebar and navigate to "强制提醒" tab
      await page.locator('button[onclick*="openSidebar()"]:visible').first().click();
      await page.waitForSelector('#side-drawer.open', { timeout: 5000 });
      await page.click('#side-drawer [data-tab="reminders"]');
      await page.waitForSelector('#tab-reminders.active', { timeout: 5000 });
      await page.waitForSelector('.rem-card', { timeout: 5000 });

      const pageText = await page.textContent('#tab-reminders');
      assert(pageText.includes('未续费 · 明天继续提醒'), `${vp.name}: should show snoozed status`);
      assert(pageText.includes('还没买卡'), `${vp.name}: should show last non-matching reply`);
      assert(pageText.includes('2027-01-19 08:00'), `${vp.name}: should show next month schedule`);

      // 6. Test preview modal ("演练弹窗") does not mutate state and can exit
      await page.locator('.rem-card').first().getByRole('button', { name: '演练弹窗' }).click();
      await page.waitForSelector('#ck-reminder-force-modal.open', { timeout: 5000 });
      await page.fill('#ck-rem-force-input', '已续费');
      await page.click('#ck-rem-force-submit');
      const fbText = await page.textContent('#ck-rem-force-feedback');
      assert(fbText.includes('【演练结果】'), `${vp.name}: preview submit should show simulated outcome`);
      assert.equal(items[0].snooze_until_date, '2026-12-20', `${vp.name}: preview must not alter real item`);
      await page.click('#ck-rem-force-preview-close');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-force-modal').classList.contains('open'));

      // 7. Create a new reminder via modal form
      await page.click('#rem-add-btn');
      await page.waitForSelector('#ck-reminder-editor-modal.open', { timeout: 5000 });
      await page.fill('#ck-rem-f-title', '国内 VPS 提前续费');
      await page.fill('#ck-rem-f-date', '2026-12-25');
      await page.fill('#ck-rem-f-time', '09:00');
      await page.click('#ck-rem-editor-save');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-editor-modal').classList.contains('open'));
      assert.equal(items.length, 3, `${vp.name}: should have 3 items after creation`);

      // 8. Check no horizontal overflow on reminders page
      const overflow = await page.evaluate(() => document.documentElement.scrollWidth - window.innerWidth);
      assert(overflow <= 2, `${vp.name}: horizontal overflow ${overflow}px`);

      assert.equal(pageErrors.length, 0, `${vp.name}: page errors: ${pageErrors.join('; ')}`);
      await context.close();
      console.log(`PASS browser: ${vp.name}`);
    }
    assert.equal(notFound.length, 0, `404 static requests: ${notFound.join(', ')}`);
  } finally {
    await browser.close();
    server.close();
  }
}

run().catch((err) => {
  console.error(err);
  process.exit(1);
});
