const assert = require('assert');
const fs = require('fs');
const http = require('http');
const path = require('path');
const { chromium } = require('playwright');
const remindersCore = require('../reminders.js');

const ROOT = path.resolve(__dirname, '..');

function createStaticServer() {
  return http.createServer((req, res) => {
    const pathname = new URL(req.url, 'http://127.0.0.1').pathname.slice(1) || 'index.html';
    const filePath = path.resolve(ROOT, pathname);
    if (!filePath.startsWith(ROOT + path.sep) || !fs.existsSync(filePath) || !fs.statSync(filePath).isFile()) {
      res.writeHead(404);
      res.end();
      return;
    }
    const ext = path.extname(filePath);
    const contentType = ext === '.js' ? 'text/javascript; charset=utf-8'
      : ext === '.css' ? 'text/css; charset=utf-8'
      : ext === '.json' ? 'application/json; charset=utf-8'
      : 'text/html; charset=utf-8';
    res.writeHead(200, { 'Content-Type': contentType });
    res.end(fs.readFileSync(filePath));
  });
}

async function runViewportSuite(browser, baseUrl, viewport, dark) {
  const context = await browser.newContext({ viewport });
  const page = await context.newPage();

  const mInit = remindersCore.recomputeMenstrual({
    phase: 'waiting_start',
    last_period_start: '2026-11-26',
    cycle_length: 28,
    period_length: 5,
    advance_days: 2,
    track_end: true,
    end_confirm_phrase: '已结束',
    records: [{ start_date: '2026-11-26', end_date: '2026-11-30', duration_days: 5, cycle_days: 0 }]
  }, '2026-12-22', false);

  const remItems = [
    {
      id: 'rem_monthly',
      title: 'Claude 订阅礼品卡充值',
      note: '每月充值美区 Apple ID',
      schedule_type: 'monthly',
      day_of_month: 25,
      month_of_year: 12,
      interval_days: 30,
      remind_time: '08:00',
      next_due_date: '2026-12-25',
      snooze_until_date: '',
      confirm_phrase: '已续费',
      enabled: true,
      completed: false,
      history: []
    },
    {
      id: 'rem_menstrual',
      title: '月经周期强提醒',
      note: '提前备好暖宝宝',
      schedule_type: 'menstrual',
      remind_time: '08:30',
      next_due_date: '2026-12-24',
      snooze_until_date: '',
      confirm_phrase: '已来',
      enabled: true,
      completed: false,
      menstrual: mInit,
      history: []
    }
  ];

  await page.route('**/*', async (route) => {
    const url = route.request().url();
    if (url.startsWith(baseUrl)) return route.continue();
    if (url.includes('/reminders')) {
      return route.fulfill({
        status: 200,
        contentType: 'application/json',
        body: JSON.stringify({
          ok: true,
          revision: 1,
          server_today: '2026-12-22',
          server_time: '2026-12-22T11:30:00+08:00',
          items: remItems
        })
      });
    }
    return route.fulfill({
      status: 200,
      contentType: 'application/json',
      body: JSON.stringify({ ok: true, items: [], sessions: [], providers: [], facts: [], data: {}, records: [] })
    });
  });

  await page.addInitScript((useDark) => {
    localStorage.setItem('ckMemoryApiKey', 'test-panel-key');
    localStorage.setItem('ckPanelUnlocked', '1');
    window.__CK_REMINDERS_NOW_FN = () => Date.parse('2026-12-22T11:30:00+08:00');
    if (useDark) localStorage.setItem('ckTheme', 'dark');
    else localStorage.setItem('ckTheme', 'light');
  }, dark);

  await page.goto(baseUrl, { waitUntil: 'domcontentloaded' });
  await page.waitForTimeout(600);
  if (dark) {
    await page.evaluate(() => document.body.classList.add('dark'));
  }

  // 1. 强制提醒新建弹窗：验证四段胶囊频率切换、无关字段严格隐藏、以及弹窗内弹出 #ckActionModal 不被覆盖
  await page.evaluate(() => window.navTo('reminders'));
  await page.waitForSelector('#rem-add-btn', { state: 'visible' });
  await page.click('#rem-add-btn');
  await page.waitForSelector('#ck-reminder-editor-modal.open', { state: 'visible' });

  const regularChoices = [
    { value: 'once', label: '单次', expectDay: false, expectInterval: false },
    { value: 'monthly', label: '每月', expectDay: true, expectInterval: false },
    { value: 'interval_days', label: '每隔几天', expectDay: false, expectInterval: true },
    { value: 'yearly', label: '每年', expectDay: false, expectInterval: false }
  ];

  for (const item of regularChoices) {
    await page.click(`#ck-rem-schedule-seg .rem-seg-btn[data-schedule="${item.value}"]`);
    const afterVal = await page.evaluate(() => {
      const sel = document.getElementById('ck-rem-f-schedule');
      const card = document.querySelector('#ck-reminder-editor-modal .rem-dialog-card');
      const vis = (id) => {
        const el = document.getElementById(id);
        return !!(el && getComputedStyle(el).display !== 'none' && el.getBoundingClientRect().height > 0);
      };
      return {
        value: sel.value,
        overflow: card.scrollWidth > card.clientWidth + 2,
        dayVis: vis('ck-rem-f-day-wrap'),
        intervalVis: vis('ck-rem-f-interval-wrap'),
        mLastVis: vis('ck-rem-f-m-last-wrap'),
        mCycleVis: vis('ck-rem-f-m-cycle-wrap')
      };
    });
    assert.strictEqual(afterVal.value, item.value, `点击 ${item.label} 后应切换为 ${item.value}`);
    assert.strictEqual(afterVal.overflow, false, `周期 ${item.value} 下弹窗不得横向溢出`);
    assert.strictEqual(afterVal.dayVis, item.expectDay, `周期 ${item.value} 下每月几号显隐不符`);
    assert.strictEqual(afterVal.intervalVis, item.expectInterval, `周期 ${item.value} 下间隔天数显隐不符`);
    assert.strictEqual(afterVal.mLastVis, false, `普通周期 ${item.value} 下不得出现月经日期字段`);
    assert.strictEqual(afterVal.mCycleVis, false, `普通周期 ${item.value} 下不得出现月经周期参数`);
  }

  // 验证编辑弹窗打开状态下，全局 #ckActionModal 仍高于 #ck-reminder-editor-modal 且可真实命中点击
  const editorModalHit = await page.evaluate(async () => {
    const p = window.ckChooseDialog('编辑弹窗顶层选择测试', [{ value: 'ok', label: '确认选项' }]);
    await new Promise((r) => setTimeout(r, 80));
    const modal = document.getElementById('ckActionModal');
    const editor = document.getElementById('ck-reminder-editor-modal');
    const choice = modal.querySelector('.ck-action-choice');
    const rect = choice.getBoundingClientRect();
    const hit = document.elementFromPoint(rect.left + rect.width / 2, rect.top + rect.height / 2);
    const out = {
      modalZ: parseInt(getComputedStyle(modal).zIndex, 10),
      editorZ: parseInt(getComputedStyle(editor).zIndex, 10),
      hitInsideModal: !!(hit && modal.contains(hit))
    };
    window.ckDialogCancel();
    await p;
    return out;
  });
  assert(editorModalHit.modalZ > editorModalHit.editorZ, `ckActionModal(${editorModalHit.modalZ}) 必须高于 rem-dialog-backdrop(${editorModalHit.editorZ})`);
  assert.strictEqual(editorModalHit.hitInsideModal, true, '编辑弹窗内弹出的通用选择弹窗必须可点击且不被遮挡');

  await page.click('#ck-rem-editor-close');
  await page.waitForSelector('#ck-reminder-editor-modal.open', { state: 'hidden' });

  // 2. 经期补录弹窗 (#ck-rem-mlog-modal) & 强制提醒全屏遮罩 (#ck-reminder-force-modal) 下验证 toast 与 actionModal 不被覆盖
  const remOverlays = await page.evaluate(async () => {
    const out = {};

    const mlogBtn = Array.from(document.querySelectorAll('#tab-reminders button')).find((b) => (b.textContent || '').includes('补录往期'));
    mlogBtn.click();
    await new Promise((r) => setTimeout(r, 120));
    window.toast('补录提示可见测试');
    await new Promise((r) => setTimeout(r, 80));
    const t = document.getElementById('toast');
    const tr = t.getBoundingClientRect();
    const thit = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2);
    out.mlogToastVisible = !!(thit && (thit === t || t.contains(thit)));
    window.closeToast();
    document.getElementById('ck-rem-mlog-modal')?.classList.remove('open');

    const drillBtn = Array.from(document.querySelectorAll('#tab-reminders button')).find((b) => (b.textContent || '').includes('演练弹窗'));
    drillBtn.click();
    await new Promise((r) => setTimeout(r, 120));
    window.toast('全屏强提醒提示可见测试');
    await new Promise((r) => setTimeout(r, 80));
    const tr2 = t.getBoundingClientRect();
    const thit2 = document.elementFromPoint(tr2.left + tr2.width / 2, tr2.top + tr2.height / 2);
    out.forceToastVisible = !!(thit2 && (thit2 === t || t.contains(thit2)));
    window.closeToast();
    document.getElementById('ck-reminder-force-modal')?.classList.remove('open');

    return out;
  });
  assert.strictEqual(remOverlays.mlogToastVisible, true, '经期补录弹窗下 toast 必须可见');
  assert.strictEqual(remOverlays.forceToastVisible, true, '全屏强制提醒遮罩下 toast 必须可见');

  // 3. 全站高层业务弹层（Fact 详情弹层、服务器状态、订阅管理、大图查看器、版本说明）下验证 ckActionModal & toast 均不被遮挡
  const globalMatrix = await page.evaluate(async () => {
    async function checkTop(label, openFn, closeFn) {
      openFn();
      await new Promise((r) => setTimeout(r, 100));

      const p = window.ckChooseDialog(label + ' 选择测试', [{ value: 'a', label: '选项 A' }]);
      await new Promise((r) => setTimeout(r, 80));
      const am = document.getElementById('ckActionModal');
      const cr = am.querySelector('.ck-action-choice').getBoundingClientRect();
      const ahit = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2);
      const modalOk = !!(ahit && am.contains(ahit));
      window.ckDialogCancel();
      await p;

      window.toast(label + ' 提示测试');
      await new Promise((r) => setTimeout(r, 80));
      const t = document.getElementById('toast');
      const tr = t.getBoundingClientRect();
      const thit = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2);
      const toastOk = !!(thit && (thit === t || t.contains(thit)));
      window.closeToast();

      closeFn();
      return { label, modalOk, toastOk };
    }

    const res = [];
    res.push(await checkTop(
      'eg-detail-sheet',
      () => document.getElementById('eg-detail-sheet').classList.add('show'),
      () => document.getElementById('eg-detail-sheet').classList.remove('show')
    ));
    res.push(await checkTop(
      'ck-server-dialog',
      () => window.ckOpenServerStatus(),
      () => document.getElementById('ck-server-close')?.click()
    ));
    res.push(await checkTop(
      'ck-sub-dialog',
      () => window.ckOpenSubscription(),
      () => document.getElementById('ck-sub-close')?.click()
    ));
    res.push(await checkTop(
      'panel-version-notes',
      () => { const el = document.getElementById('panel-version-notes'); el.innerHTML = '<b>v460</b>'; el.hidden = false; },
      () => { document.getElementById('panel-version-notes').hidden = true; }
    ));
    res.push(await checkTop(
      'chat-image-viewer',
      () => {
        let v = document.getElementById('chat-image-viewer');
        if (!v) {
          v = document.createElement('div');
          v.id = 'chat-image-viewer';
          v.className = 'chat-image-viewer';
          document.body.appendChild(v);
        }
        v.classList.add('show');
      },
      () => document.getElementById('chat-image-viewer')?.classList.remove('show')
    ));
    return res;
  });

  for (const row of globalMatrix) {
    assert.strictEqual(row.modalOk, true, `${row.label} 打开时 ckActionModal 不得被覆盖`);
    assert.strictEqual(row.toastOk, true, `${row.label} 打开时 toast 不得被覆盖`);
  }

  // 4. 聊天页：左侧抽屉、右侧聊天设置抽屉打开时，验证 select -> ckActionModal、普通 toast 和错误 toast (.toast-error) 均不被遮挡
  const chatChecks = await page.evaluate(async () => {
    window.navTo('chat');
    await new Promise((r) => setTimeout(r, 200));
    const out = {};

    // 打开聊天左侧抽屉并弹错误 toast
    const shell = document.querySelector('.chat-shell');
    shell?.classList.add('chat-drawer-open');
    await new Promise((r) => setTimeout(r, 100));
    window.toast('聊天抽屉打开时的错误提示', 5000, { type: 'error', closable: true });
    await new Promise((r) => setTimeout(r, 80));
    const t = document.getElementById('toast');
    const tr = t.getBoundingClientRect();
    const hitDrawer = document.elementFromPoint(tr.left + tr.width / 2, tr.top + tr.height / 2);
    out.drawerErrToastOk = !!(hitDrawer && (hitDrawer === t || t.contains(hitDrawer)));
    window.closeToast();
    shell?.classList.remove('chat-drawer-open');

    // 打开聊天设置抽屉并弹错误 toast + 点击 select 弹 ckActionModal
    window.chatToggleSettings(true);
    await new Promise((r) => setTimeout(r, 150));
    window.toast('聊天设置打开时的错误提示', 5000, { type: 'error', closable: true });
    await new Promise((r) => setTimeout(r, 80));
    const tr2 = t.getBoundingClientRect();
    const hitSettings = document.elementFromPoint(tr2.left + tr2.width / 2, tr2.top + tr2.height / 2);
    out.settingsErrToastOk = !!(hitSettings && (hitSettings === t || t.contains(hitSettings)));
    window.closeToast();

    window.chatOpenSettingTab('thinking');
    await new Promise((r) => setTimeout(r, 80));
    const thinkBtn = document.querySelector('#chat-thinking-mode + button.ck-select-button');
    thinkBtn.click();
    await new Promise((r) => setTimeout(r, 100));
    const am = document.getElementById('ckActionModal');
    const cr = am.querySelector('.ck-action-choice').getBoundingClientRect();
    const hitChoice = document.elementFromPoint(cr.left + cr.width / 2, cr.top + cr.height / 2);
    out.settingsSelectOk = !!(hitChoice && am.contains(hitChoice));
    window.ckDialogCancel();
    window.chatToggleSettings(false);

    // 验证最高层门禁守恒：force(180000) < toast(190000) < authGate(200000) < backendDialog(200010)
    const amEl = document.getElementById('ckActionModal');
    amEl.classList.add('panel-auth-gate');
    const zAuth = parseInt(getComputedStyle(amEl).zIndex, 10);
    amEl.classList.remove('panel-auth-gate');
    const zModal = parseInt(getComputedStyle(amEl).zIndex, 10);
    const zToast = parseInt(getComputedStyle(t).zIndex, 10);
    const zBackend = parseInt(getComputedStyle(document.getElementById('ck-backend-dialog')).zIndex, 10);
    out.hierarchy = { zModal, zToast, zAuth, zBackend };

    return out;
  });

  assert.strictEqual(chatChecks.drawerErrToastOk, true, '聊天侧栏抽屉不得覆盖错误 toast');
  assert.strictEqual(chatChecks.settingsErrToastOk, true, '聊天设置抽屉不得覆盖错误 toast');
  assert.strictEqual(chatChecks.settingsSelectOk, true, '聊天设置抽屉中下拉选择框不得被覆盖');
  assert(chatChecks.hierarchy.zModal === 25000, `普通 modal-bg 应为 25000，实际 ${chatChecks.hierarchy.zModal}`);
  assert(chatChecks.hierarchy.zToast === 190000, `toast 应为 190000，实际 ${chatChecks.hierarchy.zToast}`);
  assert(chatChecks.hierarchy.zAuth === 200000, `认证门应保持 200000，实际 ${chatChecks.hierarchy.zAuth}`);
  assert(chatChecks.hierarchy.zBackend === 200010, `网关弹窗应保持 200010，实际 ${chatChecks.hierarchy.zBackend}`);

  await context.close();
}

(async () => {
  // 静态守则校验：components.css 保持 0 live !important
  const compLive = fs.readFileSync(path.join(ROOT, 'components.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');
  assert(!compLive.includes('!important'), 'components.css 必须保持 0 个 !important');

  const server = createStaticServer();
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const baseUrl = `http://127.0.0.1:${server.address().port}/`;
  const browser = await chromium.launch({ headless: true });

  try {
    await runViewportSuite(browser, baseUrl, { width: 360, height: 800 }, false);
    await runViewportSuite(browser, baseUrl, { width: 390, height: 844 }, false);
    await runViewportSuite(browser, baseUrl, { width: 390, height: 844 }, true);
    await runViewportSuite(browser, baseUrl, { width: 1280, height: 800 }, false);
    console.log('overlay-layering tests: OK (360/390/390-dark/1280)');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
