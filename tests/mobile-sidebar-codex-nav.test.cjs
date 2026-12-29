'use strict';

const http = require('http');
const fs = require('fs');
const path = require('path');
const assert = require('node:assert/strict');
const { chromium } = require('playwright');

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

function verifyIndexHtmlStructure() {
  const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
  for (const tag of ['section', 'div', 'aside', 'nav', 'header']) {
    const openCount = (html.match(new RegExp(`<${tag}\\b`, 'g')) || []).length;
    const closeCount = (html.match(new RegExp(`</${tag}>`, 'g')) || []).length;
    assert.equal(openCount, closeCount, `index.html <${tag}> tag mismatch: open=${openCount} close=${closeCount}`);
  }
  for (const forbidden of ['id="tab-overview"', 'id="tab-recall-lab"', 'data-tab="overview"', 'data-tab="recall-lab"', 'archive-overview-', 'id="day-num"']) {
    assert(!html.includes(forbidden), `index.html still contains removed markup: ${forbidden}`);
  }
  assert(html.includes('id="side-drawer"'), 'index.html missing #side-drawer');
  assert(html.includes("ckOpenCodex('tasks')"), 'index.html missing Codex sidebar trigger');
  console.log('PASS static: index.html tag balance & sidebar structure');
}

async function runBrowserChecks() {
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
    { name: 'landscape-touch', width: 812, height: 375, dark: false },
    { name: 'mobile-320-light', width: 320, height: 568, dark: false },
    { name: 'mobile-390-light', width: 390, height: 844, dark: false },
    { name: 'mobile-390-dark', width: 390, height: 844, dark: true },
    { name: 'desktop-1280-light', width: 1280, height: 900, dark: false },
  ];

  try {
    for (const vp of viewports) {
      const ctx = await browser.newContext({
        viewport: { width: vp.width, height: vp.height },
        serviceWorkers: 'block',
        hasTouch: vp.width < 1000, isMobile: vp.width < 1000,
        reducedMotion: vp.dark ? 'reduce' : 'no-preference',
      });
      await ctx.addInitScript((dark) => {
        localStorage.setItem('ckMemoryApiKey', 'synthetic-sidebar-test-key');
        if (dark) localStorage.setItem('theme', 'dark');
        else localStorage.removeItem('theme');
      }, vp.dark);

      const page = await ctx.newPage();
      const errors = [];
      page.on('pageerror', (e) => errors.push(`pageerror: ${e.message || e}`));
      page.on('console', (m) => {
        if (m.type() === 'error') errors.push(`console.error: ${m.text()}`);
      });

      await page.route('**/*', (route) => {
        const url = route.request().url();
        if (url.startsWith(baseUrl)) return route.continue();
        return route.fulfill({
          status: 200,
          contentType: 'application/json',
          body: JSON.stringify({
            ok: true,
            tasks: [],
            windows: [],
            items: [],
            events: [],
            sessions: [],
            counts: { active: 0, total: 0, vector_ok: 0 },
            facets: { categories: [] },
            provider_library: { providers: [] },
            git: { status: 'synced' },
            status: {},
          }),
        });
      });

      await page.goto(baseUrl + '/index.html', { waitUntil: 'domcontentloaded' });
      await page.waitForFunction(() => document.getElementById('loading-wrap')?.classList.contains('done'), null, { timeout: 10000 });
      if (vp.dark) {
        await page.evaluate(() => document.body.classList.add('dark'));
      }

      // 1. Verify #side-drawer is a sibling inside #page-memory, never swallowed by #tab-chat or another tab
      const hierarchy = await page.evaluate(() => {
        const drawer = document.getElementById('side-drawer');
        const tabChat = document.getElementById('tab-chat');
        return {
          drawerParent: drawer && drawer.parentElement ? drawer.parentElement.id : null,
          tabChatParent: tabChat && tabChat.parentElement ? tabChat.parentElement.id : null,
          drawerInsideTabChat: Boolean(drawer && tabChat && tabChat.contains(drawer)),
        };
      });
      assert.equal(hierarchy.drawerInsideTabChat, false, `${vp.name}: #side-drawer must not be inside #tab-chat`);
      assert.equal(hierarchy.drawerParent, hierarchy.tabChatParent, `${vp.name}: #side-drawer parent (${hierarchy.drawerParent}) != #tab-chat parent (${hierarchy.tabChatParent})`);

      // 2. Real click on visible hamburger menu button
      const menuBtn = page.locator('button[onclick*="openSidebar()"]:visible').first();
      await menuBtn.waitFor({ state: 'visible', timeout: 5000 });
      await menuBtn.click();

      await page.waitForSelector('#side-drawer.open', { timeout: 5000 });
      await page.waitForTimeout(300);

      const drawer = page.locator('#side-drawer');
      const items = drawer.locator('.side-nav-item');
      assert.equal(await items.count(), 13);
      assert.equal(await menuBtn.getAttribute('aria-expanded'), 'true');
      assert.equal(await page.evaluate(() => document.activeElement.dataset.tab), 'chat');
      assert.equal(await drawer.locator('[aria-current="page"]').count(), 1);
      await page.evaluate(() => {
        const reminder = document.getElementById('ck-reminders-nav-badge');
        reminder.className = 'is-due';
        reminder.textContent = '128 待办';
        document.getElementById('ck-sub-nav-state').textContent = '留意额度';
      });
      const layout = await drawer.evaluate(d => {
        const nav = d.querySelector('.side-nav');
        const problems = [];
        for (const el of nav.querySelectorAll('button')) {
          const rect = el.getBoundingClientRect();
          const hit = document.elementFromPoint(rect.x + rect.width / 2, rect.y + rect.height / 2);
          if (rect.height < 44 || rect.bottom > innerHeight || !el.contains(hit)
              || el.scrollWidth > el.clientWidth || el.querySelector('span').getClientRects().length !== 1
              || el.querySelector('span').clientHeight > 26) problems.push(el.innerText);
        }
        return { problems, overflow: nav.scrollHeight - nav.clientHeight };
      });
      if (vp.height >= 568) assert.deepEqual(layout, { problems: [], overflow: 0 }, vp.name);
      const scene = drawer.locator('.side-scenery');
      await scene.click();
      assert.equal(await page.locator('body.dark').count(), vp.dark ? 0 : 1);
      assert.equal(await drawer.locator('.side-mode .side-night svg').isVisible(), !vp.dark);
      await scene.click();
      assert.equal(await page.locator('body.dark').count(), vp.dark ? 1 : 0);
      await page.keyboard.press('Shift+Tab');
      assert(await items.last().evaluate(el => el === document.activeElement));
      await page.keyboard.press('Tab');
      assert(await scene.evaluate(el => el === document.activeElement));
      await page.keyboard.press('Escape');
      assert(await menuBtn.evaluate(el => el === document.activeElement));
      assert(await drawer.evaluate(d => d.inert && d.getAttribute('aria-hidden') === 'true'));
      assert.equal(await menuBtn.getAttribute('aria-expanded'), 'false');

      const openDrawer = async () => {
        await page.locator('button[aria-controls="side-drawer"]:visible').first().click();
        await page.waitForSelector('#side-drawer.open');
        await page.waitForTimeout(280);
      };
      // Verify the active entry on return from a different page.
      await openDrawer();
      await drawer.locator('[data-tab="monthly"]').click();
      await page.waitForSelector('#tab-monthly.active');
      await openDrawer();
      assert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-tab'), 'monthly');
      assert(await drawer.locator('[data-tab="monthly"] .side-current').isVisible());
      await drawer.locator('[data-tab="records"]').click();
      await page.waitForSelector('#tab-records.active');
      await openDrawer();
      assert.equal(await drawer.locator('[aria-current="page"]').getAttribute('data-tab'), 'records');
      assert(await drawer.locator('[data-tab="records"] .side-current').isVisible());
      await drawer.locator('[data-tab="chat"]').click();
      await openDrawer();
      await page.mouse.click(vp.width - 10, 100);
      assert(await drawer.evaluate(d => d.inert));
      await openDrawer();

      // 3. Verify Codex sidebar button is visible, inside viewport, and unoccluded at its center point
      const codexBtn = page.locator('#side-drawer button:has-text("Codex")');
      await codexBtn.waitFor({ state: 'visible', timeout: 5000 });
      // The whole row must already be reachable. Locator.click auto-scrolls.
      const rect = await codexBtn.boundingBox();
      assert(rect.y >= 0 && rect.y + rect.height <= vp.height && rect.height >= 44);
      assert(await codexBtn.evaluate(el => {
        const r = el.getBoundingClientRect();
        return [.07, .3, .55, .94].every(x =>
          el.contains(document.elementFromPoint(r.left + r.width*x, r.top + r.height/2)));
      }));
      const hit = await codexBtn.evaluate((el) => {
        const r = el.getBoundingClientRect();
        const cx = r.left + r.width / 2;
        const cy = r.top + r.height / 2;
        const topEl = document.elementFromPoint(cx, cy);
        return {
          width: r.width,
          height: r.height,
          inViewport: r.width > 20 && r.height > 20 && cx >= 0 && cx <= window.innerWidth && cy >= 0 && cy <= window.innerHeight,
          clickable: Boolean(topEl && (topEl === el || el.contains(topEl))),
          topDesc: topEl ? `${topEl.tagName}#${topEl.id}.${String(topEl.className || '')}` : 'none',
        };
      });
      assert(hit.inViewport, `${vp.name}: Codex button outside viewport (${JSON.stringify(hit)})`);
      assert(hit.clickable, `${vp.name}: Codex button occluded by ${hit.topDesc}`);

      // 4. Real click on Codex button and verify Codex workspace opens
      if (vp.width >= 1000) {
        await codexBtn.click();
      } else {
        const cdp = await ctx.newCDPSession(page);
        const x = Math.round(rect.x + rect.width * (vp.dark ? .94 : .31));
        const y = Math.round(rect.y + rect.height/2);
        const move = (type, dx) => cdp.send('Input.dispatchTouchEvent', {
          type, touchPoints: dx == null ? [] : [{x:x+dx, y}]
        });
        if (vp.dark) {
          // A partial swipe must not open the workspace or swallow the next tap.
          await move('touchStart', 0);
          await move('touchMove', -21);
          await move('touchEnd');
          assert(await drawer.evaluate(el => el.classList.contains('open')));
        }
        await move('touchStart', 0);
        await move('touchMove', vp.width === 320 ? -16 : -10);
        await move('touchEnd');
      }
      await page.waitForFunction(() => document.body.classList.contains('cx-open'), null, { timeout: 5000 });
      const codexVisible = await page.evaluate(() => {
        const exitBtn = document.querySelector('#cx-exit, [id$="exit"]');
        const r = exitBtn ? exitBtn.getBoundingClientRect() : null;
        return Boolean(r && r.width > 0 && r.height > 0);
      });
      assert(codexVisible, `${vp.name}: Codex UI did not become visible after clicking Codex button`);

      assert.deepEqual(errors, [], `${vp.name} runtime errors: ${errors.join('; ')}`);
      console.log(`PASS ${vp.name}: real menu click -> unoccluded sidebar -> real Codex click -> cx-open visible`);
      await ctx.close();
    }
    assert.deepEqual(notFound, [], `Unexpected 404 static requests: ${notFound.join(', ')}`);
  } finally {
    await browser.close();
    server.close();
  }
}

verifyIndexHtmlStructure();
runBrowserChecks().catch((err) => {
  console.error(err);
  process.exit(1);
});
