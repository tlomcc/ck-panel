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
  const mInit = core.recomputeMenstrual({
    phase: 'waiting_start',
    last_period_start: '2026-11-21',
    cycle_length: 28,
    period_length: 5,
    advance_days: 2,
    track_end: true,
    end_confirm_phrase: '已结束',
    records: [{ start_date: '2026-11-21', end_date: '2026-11-25', duration_days: 5, cycle_days: 0 }],
  }, '2026-12-19', false);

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
    {
      id: 'rem_menstrual_1',
      title: '月经周期强提醒',
      note: '提前备好卫生巾与暖宝宝。',
      schedule_type: 'menstrual',
      day_of_month: 17,
      month_of_year: 12,
      interval_days: 28,
      remind_time: '08:00',
      next_due_date: mInit.next_due_date,
      snooze_until_date: '',
      confirm_phrase: '已来',
      enabled: true,
      completed: false,
      created_at: 1797000000,
      updated_at: 1797000000,
      last_confirmed_at: 0,
      last_response_at: 0,
      last_response_text: '',
      last_response_matched: false,
      history: [],
      menstrual: mInit.menstrual,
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

  // Simulate opening CK at 2026-12-19 10:15 CST
  const simNowMs = bjMs(2026, 12, 19, 10, 15);
  const simTodayStr = '2026-12-19';

  try {
    for (const vp of viewports) {
      let revision = 1;
      let items = makeInitialItems();
      const pageErrors = [];

      const context = await browser.newContext({ viewport: { width: vp.width, height: vp.height }, serviceWorkers: 'block' });
      await context.addInitScript(({ nowMs }) => {
        localStorage.setItem('ckMemoryApiKey', 'test-panel-key');
        localStorage.setItem('ckChatConfig', JSON.stringify({
          gatewayBase: 'https://123.57.175.84:18443/gateway',
          panelKey: 'test-panel-key',
          model: 'test-model',
        }));
        window.__CK_REMINDERS_NOW_FN = () => nowMs;
        window.confirm = () => true;
      }, { nowMs: simNowMs });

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
            const applied = core.applyResponseLocal(items[idx], body.text, simNowMs, body.event_date);
            items[idx] = applied.item;
            outcome = applied.outcome;
            revision += 1;
          } else if (body.action === 'log_menstrual') {
            const idx = items.findIndex((it) => it.id === body.id);
            const applied = core.applyMenstrualLogLocal(items[idx], body, simNowMs);
            items[idx] = applied.item;
            outcome = applied.outcome;
            revision += 1;
          } else if (body.action === 'upsert') {
            const raw = body.item;
            const id = raw.id || ('rem_new_' + (revision + 1));
            let next = Object.assign({
              id, snooze_until_date: '', enabled: true, completed: false,
              created_at: Math.floor(simNowMs / 1000), updated_at: Math.floor(simNowMs / 1000),
              last_confirmed_at: 0, last_response_at: 0, last_response_text: '',
              last_response_matched: false, history: [],
            }, raw);
            if (next.schedule_type === 'menstrual') {
              const calc = core.recomputeMenstrual(next.menstrual || {}, simTodayStr, false);
              next.menstrual = calc.menstrual;
              next.next_due_date = calc.next_due_date;
              next.interval_days = calc.menstrual.predicted_cycle_length;
            }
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
      if (vp.dark) await page.evaluate(() => { if (!document.body.classList.contains('dark')) window.toggleTheme() });
      assert.equal(await page.evaluate(() => document.body.classList.contains('dark')), vp.dark);
      // 1. Force reminder modal opens automatically for earliest due item: rem_menstrual_1 (due Dec 17)
      await page.waitForSelector('#ck-reminder-force-modal.open', { timeout: 10000 });
      assert.equal(await page.textContent('#ck-rem-force-title'), '月经周期强提醒', `${vp.name}: menstrual item should be first due`);
      assert.equal(await page.textContent('#ck-rem-force-counter'), '待处理 1 / 3 条', `${vp.name}: expected 1 / 3 counter`);
      assert.equal(await page.locator('#ck-rem-force-date-wrap').isVisible(), true, `${vp.name}: event_date picker must be visible for menstrual`);

      // Escape & backdrop click & empty submit MUST NOT close the modal
      await page.keyboard.press('Escape');
      assert.equal(await page.locator('#ck-reminder-force-modal.open').count(), 1, `${vp.name}: Escape must not close`);
      await page.click('#ck-reminder-force-modal', { position: { x: 4, y: 4 } });
      assert.equal(await page.locator('#ck-reminder-force-modal.open').count(), 1, `${vp.name}: backdrop click must not close`);
      await page.click('#ck-rem-force-submit');
      assert.equal(await page.locator('#ck-reminder-force-modal.open').count(), 1, `${vp.name}: empty submit must not close`);

      // 2. Confirm menstrual started with calibrated date 2026-12-18 ("已来") -> enters on_period, advances queue to Claude
      await page.fill('#ck-rem-force-event-date', '2026-12-18');
      await page.fill('#ck-rem-force-input', '已来');
      await page.click('#ck-rem-force-submit');
      await page.waitForFunction(() => {
        const el = document.getElementById('ck-rem-force-title');
        return el && el.textContent === 'Claude 订阅礼品卡充值';
      }, { timeout: 5000 });
      assert.equal(items[2].menstrual.phase, 'on_period', `${vp.name}: menstrual should transition to on_period`);
      assert.equal(items[2].menstrual.current_period_start, '2026-12-18', `${vp.name}: calibrated start date saved`);
      assert.equal(await page.locator('#ck-rem-force-date-wrap').isVisible(), false, `${vp.name}: event_date picker hidden for renewal item`);

      // 3. Non-matching reply on Claude -> snoozes to tomorrow, advances to US VPS
      await page.fill('#ck-rem-force-input', '还没买卡');
      assert.match(await page.textContent('#ck-rem-force-submit'), /明天 08:00 再提醒/);
      await page.click('#ck-rem-force-submit');
      await page.waitForFunction(() => {
        const el = document.getElementById('ck-rem-force-title');
        return el && el.textContent === '美国 VPS 提前续费';
      }, { timeout: 5000 });
      assert.equal(items[0].snooze_until_date, '2026-12-20');

      // 4. Exact "已续费" on US VPS -> advances to Jan 19, modal closes
      await page.fill('#ck-rem-force-input', '已续费');
      assert.equal(await page.textContent('#ck-rem-force-submit'), '确认完成');
      await page.click('#ck-rem-force-submit');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-force-modal').classList.contains('open'), { timeout: 5000 });
      assert.equal(items[1].next_due_date, '2027-01-19');

      // 5. Open sidebar and navigate to "强制提醒" tab
      await page.locator('button[onclick*="openSidebar()"]:visible').first().click();
      await page.waitForSelector('#side-drawer.open', { timeout: 5000 });
      await page.click('#side-drawer [data-tab="reminders"]');
      await page.waitForSelector('#tab-reminders.active', { timeout: 5000 });
      await page.waitForSelector('.rem-menstrual-panel', { timeout: 5000 });

      const pageText = await page.textContent('#tab-reminders');
      assert(pageText.includes('未续费 · 明天继续提醒'), `${vp.name}: renewal snoozed status`);
      assert(pageText.includes('经期第 2 天'), `${vp.name}: menstrual on_period day 2`);
      assert(pageText.includes('智能周期'), `${vp.name}: menstrual panel rendered`);

      // 6. Test backfill modal & quick "记录已结束" button on menstrual card
      const mCard = page.locator('.rem-card.is-menstrual-card').first();
      await mCard.getByRole('button', { name: '补录往期' }).click();
      await page.waitForSelector('#ck-rem-mlog-modal.open', { timeout: 5000 });
      await page.fill('#ck-rem-mlog-date', '2026-10-24');
      await page.fill('#ck-rem-mlog-end', '2026-10-28');
      await page.click('#ck-rem-mlog-save');
      await page.waitForFunction(() => !document.getElementById('ck-rem-mlog-modal').classList.contains('open'));
      assert.equal(items[2].menstrual.records.length, 3, `${vp.name}: should have 3 menstrual records after backfill`);

      await mCard.getByRole('button', { name: '记录已结束' }).click();
      await page.waitForSelector('#ck-rem-mlog-modal.open', { timeout: 5000 });
      await page.fill('#ck-rem-mlog-date', '2026-12-19');
      await page.click('#ck-rem-mlog-save');
      await page.waitForFunction(() => !document.getElementById('ck-rem-mlog-modal').classList.contains('open'));
      assert.equal(items[2].menstrual.phase, 'waiting_start', `${vp.name}: period ended cleanly`);

      // 7. Verify "快速添加" only displays unadded presets (cn_vps & domain_yearly), hides already-added ones, and hides the whole bar once all are added
      assert.equal(await page.locator('#rem-page-presets').isVisible(), true, `${vp.name}: #rem-page-presets should be visible when unadded presets exist`);
      const initialPresetKeys = await page.locator('#rem-page-presets .rem-preset-chip').evaluateAll((els) => els.map((e) => e.dataset.presetKey));
      assert.deepEqual(initialPresetKeys, ['cn_vps', 'domain_yearly'], `${vp.name}: only unadded presets should show`);

      // Add cn_vps via quick-add -> cn_vps disappears, only domain_yearly remains
      await page.locator('#rem-page-presets .rem-preset-chip[data-preset-key="cn_vps"]').click();
      await page.waitForSelector('#ck-reminder-editor-modal.open', { timeout: 5000 });
      await page.fill('#ck-rem-f-date', '2026-12-28');
      await page.click('#ck-rem-editor-save');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-editor-modal').classList.contains('open'));
      assert.equal(items.length, 4, `${vp.name}: should have 4 items after adding cn_vps`);
      const afterCnKeys = await page.locator('#rem-page-presets .rem-preset-chip').evaluateAll((els) => els.map((e) => e.dataset.presetKey));
      assert.deepEqual(afterCnKeys, ['domain_yearly'], `${vp.name}: cn_vps should be hidden after adding`);

      // Add domain_yearly via quick-add -> all presets added -> entire #rem-page-presets bar hides
      await page.locator('#rem-page-presets .rem-preset-chip[data-preset-key="domain_yearly"]').click();
      await page.waitForSelector('#ck-reminder-editor-modal.open', { timeout: 5000 });
      await page.fill('#ck-rem-f-date', '2027-06-01');
      await page.click('#ck-rem-editor-save');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-editor-modal').classList.contains('open'));
      assert.equal(items.length, 5, `${vp.name}: should have 5 items after adding domain_yearly`);
      assert.equal(await page.locator('#rem-page-presets').isVisible(), false, `${vp.name}: #rem-page-presets should auto-hide once all presets are added`);

      // 7.5 Redesigned "+ 新建提醒" modal checks (with menstrual already existing):
      // - Defaults to "once" (单次), default phrase "已完成" collapsed in advanced section
      // - Zero menstrual text/controls/fields visible when menstrual reminder already exists
      // - Zero unrelated schedule fields (monthly day, interval, menstrual params) visible in once mode
      await page.click('#rem-add-btn');
      await page.waitForSelector('#ck-reminder-editor-modal.open', { timeout: 5000 });
      assert.equal(await page.inputValue('#ck-rem-f-schedule'), 'once', `${vp.name}: new reminder should default to once`);
      assert.equal(await page.locator('#ck-rem-editor-presets').isVisible(), false, `${vp.name}: editor presets hidden when all presets already exist`);
      assert.equal(await page.locator('#ck-rem-schedule-seg').isVisible(), true, `${vp.name}: regular schedule segmented control visible`);
      assert.equal(await page.locator('#ck-rem-menstrual-auto-banner').isVisible(), false, `${vp.name}: menstrual banner must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-day-wrap').isVisible(), false, `${vp.name}: monthly day field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-interval-wrap').isVisible(), false, `${vp.name}: interval field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-m-last-wrap').isVisible(), false, `${vp.name}: menstrual last_period field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-m-cycle-wrap').isVisible(), false, `${vp.name}: menstrual cycle field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-m-period-wrap').isVisible(), false, `${vp.name}: menstrual period field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-m-advance-wrap').isVisible(), false, `${vp.name}: menstrual advance field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-m-track-wrap').isVisible(), false, `${vp.name}: menstrual track_end field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-m-end-phrase-wrap').isVisible(), false, `${vp.name}: menstrual end phrase field must be hidden in once mode`);
      assert.equal(await page.locator('#ck-rem-f-phrase').isVisible(), false, `${vp.name}: confirm phrase should be collapsed by default`);
      assert.equal(await page.inputValue('#ck-rem-f-phrase'), '已完成', `${vp.name}: default phrase for once should be 已完成`);
      const visibleOnceText = await page.locator('#ck-rem-editor-card').innerText();
      assert(!visibleOnceText.includes('月经'), `${vp.name}: once editor must not display any menstrual text when menstrual reminder exists`);

      // Switch to monthly -> only day field appears; interval & menstrual stay hidden
      await page.click('#ck-rem-schedule-seg .rem-seg-btn[data-schedule="monthly"]');
      assert.equal(await page.inputValue('#ck-rem-f-schedule'), 'monthly');
      assert.equal(await page.locator('#ck-rem-f-day-wrap').isVisible(), true, `${vp.name}: day field visible in monthly`);
      assert.equal(await page.locator('#ck-rem-f-interval-wrap').isVisible(), false, `${vp.name}: interval hidden in monthly`);
      assert.equal(await page.locator('#ck-rem-f-m-last-wrap').isVisible(), false, `${vp.name}: menstrual hidden in monthly`);

      // Switch to interval_days -> only interval field appears; day & menstrual stay hidden
      await page.click('#ck-rem-schedule-seg .rem-seg-btn[data-schedule="interval_days"]');
      assert.equal(await page.inputValue('#ck-rem-f-schedule'), 'interval_days');
      assert.equal(await page.locator('#ck-rem-f-interval-wrap').isVisible(), true, `${vp.name}: interval visible in interval_days`);
      assert.equal(await page.locator('#ck-rem-f-day-wrap').isVisible(), false, `${vp.name}: day hidden in interval_days`);
      assert.equal(await page.locator('#ck-rem-f-m-last-wrap').isVisible(), false, `${vp.name}: menstrual hidden in interval_days`);

      // Switch to yearly -> clean date+time only (no redundant month/day number inputs)
      await page.click('#ck-rem-schedule-seg .rem-seg-btn[data-schedule="yearly"]');
      assert.equal(await page.inputValue('#ck-rem-f-schedule'), 'yearly');
      assert.equal(await page.locator('#ck-rem-f-day-wrap').isVisible(), false, `${vp.name}: day hidden in yearly`);
      assert.equal(await page.locator('#ck-rem-f-interval-wrap').isVisible(), false, `${vp.name}: interval hidden in yearly`);
      assert.equal(await page.locator('#ck-rem-f-m-last-wrap').isVisible(), false, `${vp.name}: menstrual hidden in yearly`);

      // Switch back to once and create a clean one-shot reminder without touching advanced settings
      await page.click('#ck-rem-schedule-seg .rem-seg-btn[data-schedule="once"]');
      await page.fill('#ck-rem-f-title', '周三下午取体检报告');
      await page.fill('#ck-rem-f-date', '2026-12-23');
      await page.fill('#ck-rem-f-time', '14:30');
      await page.click('#ck-rem-editor-save');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-editor-modal').classList.contains('open'));
      assert.equal(items.length, 6, `${vp.name}: should have 6 items after creating once reminder`);
      const createdOnce = items.find((it) => it.title === '周三下午取体检报告');
      assert(createdOnce, `${vp.name}: created once reminder should exist`);
      assert.equal(createdOnce.schedule_type, 'once');
      assert.equal(createdOnce.confirm_phrase, '已完成');

      // 7.6 Edit existing menstrual reminder -> dedicated streamlined menstrual view, auto params collapsed by default
      await mCard.getByRole('button', { name: '编辑' }).click();
      await page.waitForSelector('#ck-reminder-editor-modal.open', { timeout: 5000 });
      assert.equal(await page.textContent('#ck-rem-editor-title'), '编辑月经周期提醒');
      assert.equal(await page.locator('#ck-rem-schedule-seg-wrap').isVisible(), false, `${vp.name}: regular schedule tabs hidden when editing menstrual`);
      assert.equal(await page.locator('#ck-rem-menstrual-auto-banner').isVisible(), true, `${vp.name}: menstrual auto banner visible`);
      assert.equal(await page.locator('#ck-rem-f-m-last-wrap').isVisible(), true, `${vp.name}: menstrual last_period visible`);
      assert.equal(await page.locator('#ck-rem-f-date-wrap').isVisible(), false, `${vp.name}: regular date hidden in menstrual mode`);
      assert.equal(await page.locator('#ck-rem-f-m-cycle-wrap').isVisible(), false, `${vp.name}: menstrual cycle param collapsed by default`);
      assert.equal(await page.locator('#ck-rem-f-m-period-wrap').isVisible(), false, `${vp.name}: menstrual period param collapsed by default`);
      assert.equal(await page.locator('#ck-rem-f-m-advance-wrap').isVisible(), false, `${vp.name}: menstrual advance param collapsed by default`);
      // Expand advanced settings -> menstrual params become visible
      await page.click('#ck-rem-f-advanced-summary');
      assert.equal(await page.locator('#ck-rem-f-m-cycle-wrap').isVisible(), true, `${vp.name}: menstrual cycle visible after expanding advanced`);
      assert.equal(await page.locator('#ck-rem-f-m-period-wrap').isVisible(), true, `${vp.name}: menstrual period visible after expanding advanced`);
      await page.click('#ck-rem-editor-close');
      await page.waitForSelector('#ck-reminder-editor-modal.open', { state: 'hidden' });

      // 7.7 Delete existing menstrual reminder -> quick-add menstrual chip reappears & creates cleanly with zero advanced edits
      await mCard.locator('.rem-detail > summary').click();
      await mCard.getByRole('button', { name: '删除', exact: true }).click();
      await page.click('#ck-action-cancel');
      assert.equal(items.length, 6);
      await mCard.getByRole('button', { name: '删除', exact: true }).click();
      await page.click('#ck-action-confirm');
      await page.waitForSelector('#rem-page-presets .rem-preset-chip.is-menstrual', { state: 'visible', timeout: 5000 });
      await page.click('#rem-page-presets .rem-preset-chip.is-menstrual');
      await page.waitForSelector('#ck-reminder-editor-modal.open', { timeout: 5000 });
      assert.equal(await page.textContent('#ck-rem-editor-title'), '开启月经周期智能提醒');
      assert.equal(await page.locator('#ck-rem-editor-mode-back').isVisible(), true, `${vp.name}: back-to-regular button visible in new menstrual mode`);
      assert.equal(await page.locator('#ck-rem-f-m-cycle-wrap').isVisible(), false, `${vp.name}: advanced menstrual params stay collapsed on create`);
      await page.fill('#ck-rem-f-m-last', '2026-12-01');
      await page.click('#ck-rem-editor-save');
      await page.waitForFunction(() => !document.getElementById('ck-reminder-editor-modal').classList.contains('open'));
      assert.equal(items.length, 6, `${vp.name}: should have 6 items after re-adding menstrual reminder`);

      // Verify the agenda and preview with real state transitions in the test store.
      const once = page.locator('.rem-card').filter({hasText:'周三下午取体检报告'});
      await once.locator('.rem-detail > summary').click();
      await once.getByRole('button', {name:'暂停'}).click();
      await page.click('#rem-filters [data-filter="paused"]');
      await page.waitForSelector('.rem-card.is-paused');
      assert.equal(await page.locator('.rem-card').count(), 1);
      await once.getByRole('button', {name:'恢复启用'}).click();
      await page.waitForSelector('#rem-list .rem-empty');
      await page.click('#rem-filters [data-filter="active"]');
      const rev = revision;
      await once.getByRole('button', {name:'演练弹窗'}).click();
      await page.fill('#ck-rem-force-input', '已完成');
      await page.click('#ck-rem-force-submit');
      assert.match(await page.textContent('#ck-rem-force-feedback'),/已完成/);
      assert.equal(revision, rev);
      await page.keyboard.press('Escape');
      await page.waitForSelector('#ck-reminder-force-modal.open', { state: 'hidden' });
      await once.getByRole('button', {name:'编辑'}).click();
      await page.fill('#ck-rem-f-time','16:45');
      assert.equal(await page.getAttribute('#ck-rem-editor-card .rem-hour','transform'), 'rotate(142.5)');
      assert.equal(await page.getAttribute('#ck-rem-editor-card .rem-minute','transform'), 'rotate(270)');
      await page.focus('#ck-rem-schedule-seg [data-schedule="once"]');
      await page.keyboard.press('ArrowRight');
      assert.equal(await page.inputValue('#ck-rem-f-schedule'), 'monthly');
      await page.keyboard.press('Escape');
      await page.waitForSelector('#ck-reminder-editor-modal.open', { state:'hidden' });

      // Long, unbroken names and cross-year dates must not cause horizontal scrolling.
      const longTitle = '远期续费'.repeat(20);
      items = [
        {...createdOnce, id:'long', title:longTitle, note:'x'.repeat(500), next_due_date:'2027-01-02'},
        {...createdOnce, id:'snooze', title:'顺延事项', next_due_date:'2026-12-18', snooze_until_date:'2027-01-03'},
        {...createdOnce, id:'done', title:'已完成事项', completed:true}
      ];
      revision++;
      await page.evaluate(() => window.ckRemindersRefresh());
      assert.equal(await page.textContent('#rem-next-name'),longTitle);
      assert.equal(await page.textContent('.rem-card:first-child .rem-card-title'),longTitle);
      assert.match(await page.textContent('#rem-next-day'),/2027/);
      await page.locator('.rem-card').first().getByRole('button', {name:'演练弹窗'}).click();
      await page.setViewportSize({width:vp.width,height:340});
      await page.waitForTimeout(300);
      const frame=await page.locator('.rem-force-card').evaluate(el=>[el.clientHeight,el.scrollWidth-el.clientWidth]);
      assert(frame[0]<=340 && frame[1]<=1, 'short viewport must fit the preview');
      await page.click('#ck-rem-force-preview-close');
      await page.setViewportSize({width:vp.width,height:vp.height});
      await page.click('#rem-filters [data-filter="completed"]');
      assert.equal(await page.locator('.rem-card.is-completed').count(),1);
      items = [];
      revision++;
      await page.evaluate(() => window.ckRemindersRefresh());
      assert.equal(await page.locator('#rem-filters').isVisible(),false);
      assert.equal(await page.locator('#rem-page-presets .rem-preset-chip').count(),5);


      // 8. Verify zero horizontal overflow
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
