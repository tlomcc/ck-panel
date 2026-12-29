'use strict';
const assert = require('node:assert/strict');
const fs = require('node:fs');
const path = require('node:path');
const { chromium } = require('playwright');
const root = path.resolve(__dirname, '..');

async function openPanel(browser, dark) {
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 }, isMobile: true, hasTouch: true, serviceWorkers: 'block',
  });
  page.setDefaultTimeout(5000);
  await page.route('**/*', route => {
    const url = new URL(route.request().url());
    const file = path.resolve(root, url.pathname.slice(1) || 'index.html');
    if (url.origin !== 'https://panel.test' || !file.startsWith(root + path.sep) || !fs.existsSync(file))
      return route.abort();
    return route.fulfill({ path: file });
  });
  const fixture = fs.readFileSync(path.join(__dirname, 'fixtures/chat-recovery-boot.js'), 'utf8');
  await page.addInitScript({ content: fixture + "\nlocalStorage.setItem('theme','" + (dark ? 'dark' : 'light') + "');" });
  await page.goto('https://panel.test/');
  await page.waitForFunction(() => document.querySelector('#loading-wrap.done') && chatSessionsReady);
  assert.equal(await page.locator('body.dark').count(), Number(dark));
  return page;
}

async function appearance(button) {
  return button.evaluate(el => {
    const s = getComputedStyle(el);
    return [s.backgroundColor, s.color, s.borderColor, s.boxShadow, s.filter, s.outline,
      getComputedStyle(el.parentElement).boxShadow];
  });
}

async function checkTaps(page) {
  for (const [trigger, close] of [
    ['.chat-panel-nav', '.side-close'],
    ['#chat-session-nav', '.chat-drawer-close'],
    ['#chat-search-toggle', '.chat-search-close'],
    ['#chat-settings-open', '.chat-settings-head [title="收起"]'],
    ['#chat-plus-btn', '#chat-plus-btn'],
    ['#chat-quick-actions-toggle', '#chat-quick-actions-toggle'],
  ]) {
    const button = page.locator(trigger);
    const state = trigger === '#chat-quick-actions-toggle' ? 'aria-pressed' : 'aria-expanded';
    const before = await appearance(button);
    await button.tap();
    assert.equal(await button.getAttribute(state), 'true', trigger);
    await page.locator(close).tap();
    assert.equal(await button.getAttribute(state), 'false', trigger);
    // Allow the drawer exit transition to finish, without tapping elsewhere.
    await page.waitForTimeout(350);
    assert.deepEqual(await appearance(button), before, trigger);
  }
}

async function checkPanelNavigation(page) {
  await page.locator('.chat-panel-nav').tap();
  await page.locator('.side-nav-item[data-tab="facts"]').tap();
  const menu = page.locator('#hamburger-btn');
  const idle = await appearance(menu);
  await menu.tap();
  await page.locator('.side-close').tap();
  await page.waitForTimeout(350);
  assert.deepEqual(await appearance(menu), idle, 'non-chat header');
  await menu.tap();
  await page.locator('.side-nav-item[data-tab="chat"]').tap();
  await page.waitForTimeout(350);
}

async function checkInputSwitch(page) {
  const icon = page.locator('#chat-session-nav');
  const idle = await appearance(icon);
  await icon.hover();
  await page.waitForTimeout(300);
  assert.notDeepEqual(await appearance(icon), idle, 'mouse hover');
  await icon.tap();
  await page.evaluate(() => chatToggleSessions(false));
  await page.waitForTimeout(350);
  assert.deepEqual(await appearance(icon), idle, 'touch after mouse');
  await page.locator('.chat-panel-nav').focus();
  await page.keyboard.press('Tab');
  assert(await icon.evaluate(el => el.matches(':focus-visible') && getComputedStyle(el).outlineStyle !== 'none'));
  await page.locator('#chat-input').tap();
  assert(await page.locator('#chat-input').evaluate(el => el.matches(':focus-visible')));
}

(async () => {
  const browser = await chromium.launch();
  try {
    for (const dark of [false, true]) {
      const page = await openPanel(browser, dark);
      await checkTaps(page);
      await checkPanelNavigation(page);
      await checkInputSwitch(page);
      assert.deepEqual(await page.evaluate(() => window.__fixtureErrors), []);
      await page.close();
      console.log('PASS touch return, mouse, keyboard and input focus', dark ? 'dark' : 'light');
    }
  } finally {
    await browser.close();
  }
})();
