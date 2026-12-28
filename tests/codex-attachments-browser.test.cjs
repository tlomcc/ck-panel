'use strict';

const fs = require('fs');
const path = require('path');
const http = require('http');
const assert = require('assert');

let chromium;
try {
  ({ chromium } = require('playwright'));
} catch (_) {
  ({ chromium } = require('/home/ckcodex/workspace/work/browser-check/node_modules/playwright'));
}

const ROOT = path.resolve(__dirname, '..');

// Minimal valid 1x1 red PNG for backend download/preview mock responses.
const TINY_PNG_BUF = Buffer.from(
  'iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg==',
  'base64'
);

function mimeType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  return {
    '.html': 'text/html; charset=utf-8',
    '.js': 'application/javascript; charset=utf-8',
    '.css': 'text/css; charset=utf-8',
    '.json': 'application/json; charset=utf-8',
    '.svg': 'image/svg+xml',
    '.png': 'image/png',
    '.ico': 'image/x-icon',
    '.webmanifest': 'application/manifest+json',
  }[ext] || 'application/octet-stream';
}

function startStaticServer() {
  return new Promise((resolve) => {
    const server = http.createServer((req, res) => {
      const urlPath = decodeURIComponent((req.url || '/').split('?')[0]);
      const rel = urlPath === '/' ? 'index.html' : urlPath.replace(/^\/+/, '');
      const full = path.resolve(ROOT, rel);
      if (!full.startsWith(ROOT + path.sep) || !fs.existsSync(full) || !fs.statSync(full).isFile()) {
        res.writeHead(404);
        res.end('Not Found');
        return;
      }
      res.writeHead(200, { 'Content-Type': mimeType(full) });
      fs.createReadStream(full).pipe(res);
    });
    server.listen(0, '127.0.0.1', () => {
      resolve({ server, baseUrl: `http://127.0.0.1:${server.address().port}` });
    });
  });
}

function parseMultipartSingleFile(bodyBuf, contentType) {
  const m = /boundary=([^\s;]+)/i.exec(contentType || '');
  assert(m, `Missing multipart boundary in content-type: ${contentType}`);
  const boundary = '--' + m[1].replace(/^"|"$/g, '');
  const latin = bodyBuf.toString('latin1');
  const start = latin.indexOf(boundary);
  assert(start >= 0, 'Boundary not found in multipart payload');
  const headerStart = start + boundary.length + 2;
  const headerEnd = latin.indexOf('\r\n\r\n', headerStart);
  assert(headerEnd > headerStart, 'Part headers not found');
  const headersRaw = latin.slice(headerStart, headerEnd);
  const nextBoundary = latin.indexOf('\r\n' + boundary, headerEnd + 4);
  assert(nextBoundary > headerEnd, 'Closing boundary not found');
  const fileBuf = bodyBuf.subarray(headerEnd + 4, nextBoundary);
  const nameMatch = /name="([^"]+)"/i.exec(headersRaw);
  const fileMatch = /filename="([^"]*)"/i.exec(headersRaw);
  const ctMatch = /content-type:\s*([^\r\n]+)/i.exec(headersRaw);
  return {
    fieldName: nameMatch ? nameMatch[1] : '',
    fileName: fileMatch ? fileMatch[1] : '',
    contentType: ctMatch ? ctMatch[1].trim() : 'application/octet-stream',
    buffer: fileBuf,
  };
}

function createMockBackend(opts) {
  const state = {
    uploads: [],
    deletes: [],
    sends: [],
    schedulesSent: [],
    downloads: [],
    nextAttSeq: 1,
    nextMsgSeq: 10,
    failNextUpload: false,
    delayNextUploadMs: 0,
    stored: new Map(), // `${wid}|${attId}` -> { meta, buffer }
    windows: [
      { id: 'win-1', title: '附件验证窗口', profile: 'p1', thread_id: 'th-1', status: 'completed', seq: 2, updated: Math.floor(Date.now() / 1000) },
      { id: 'win-2', title: '切换目标窗口', profile: 'p1', thread_id: 'th-2', status: 'completed', seq: 1, updated: Math.floor(Date.now() / 1000) - 60 },
    ],
    itemsByWindow: {
      'win-1': [
        {
          id: 'm-init-img',
          kind: 'userMessage',
          text: '',
          created: Math.floor(Date.now() / 1000) - 300,
          data: {
            attachments: [
              { id: 'att-seed-img', name: 'seed-photo.png', kind: 'image', mime: 'image/png', size: TINY_PNG_BUF.length, width: 640, height: 480, sha256: 'abc', created: 1 },
              { id: 'att-seed-pdf', name: 'report-2026.pdf', kind: 'file', mime: 'application/pdf', size: 18432, width: 0, height: 0, sha256: 'def', created: 1 },
            ],
          },
        },
        { id: 'm-init-reply', kind: 'agentMessage', text: '已收到图片与 PDF 附件。', created: Math.floor(Date.now() / 1000) - 290, data: {} },
      ],
      'win-2': [],
    },
    schedulesByWindow: {
      'win-1': [],
      'win-2': [],
    },
  };

  state.stored.set('win-1|att-seed-img', {
    meta: { id: 'att-seed-img', name: 'seed-photo.png', kind: 'image', mime: 'image/png', size: TINY_PNG_BUF.length, width: 640, height: 480, sha256: 'abc', created: 1 },
    buffer: TINY_PNG_BUF,
  });
  state.stored.set('win-1|att-seed-pdf', {
    meta: { id: 'att-seed-pdf', name: 'report-2026.pdf', kind: 'file', mime: 'application/pdf', size: 18432, width: 0, height: 0, sha256: 'def', created: 1 },
    buffer: Buffer.from('%PDF-1.4\n% mock pdf\n'),
  });

  async function handleRoute(route) {
    const req = route.request();
    const url = new URL(req.url());
    const auth = req.headers()['authorization'] || '';

    // Never allow secret/token in URL query string.
    assert.equal(url.searchParams.has('token'), false, 'Token must never appear in URL');
    assert.equal(url.searchParams.has('access'), false, 'Access key must never appear in URL');
    assert.equal(url.searchParams.has('key'), false, 'Key must never appear in URL');
    assert.equal(auth, `Bearer ${opts.expectedToken}`, `Missing or wrong Authorization header on ${url.pathname}`);

    const prefix = opts.prefix;
    const subPath = url.pathname.startsWith(prefix) ? url.pathname.slice(prefix.length) : url.pathname;

    if (subPath === '/config') {
      const cfg = {
        profiles: [{ id: 'p1', name: opts.engine === 'claude' ? 'ClaudeAPI' : 'CodexAPI', model: opts.engine === 'claude' ? 'claude-opus-4' : 'gpt-5-codex', effort: 'high', base_url: 'https://api.test/v1', has_key: true, revision: 'r1' }],
        default_profile: 'p1',
        efforts: ['low', 'medium', 'high'],
        scheduling: true,
        key_storage: 'encrypted',
        workspace: '/workspace',
      };
      if (opts.attachmentsConfig !== undefined) {
        cfg.attachments = opts.attachmentsConfig;
      }
      await route.fulfill({ status: 200, json: cfg });
      return;
    }

    if (subPath === '/threads') {
      await route.fulfill({ status: 200, json: { windows: state.windows } });
      return;
    }

    // POST /threads/<wid>/attachments
    const upMatch = /^\/threads\/([^/]+)\/attachments$/.exec(subPath);
    if (upMatch && req.method() === 'POST') {
      const wid = decodeURIComponent(upMatch[1]);
      if (state.delayNextUploadMs > 0) {
        const ms = state.delayNextUploadMs;
        state.delayNextUploadMs = 0;
        await new Promise((r) => setTimeout(r, ms));
      }
      if (state.failNextUpload) {
        state.failNextUpload = false;
        await route.fulfill({ status: 500, json: { error: '模拟上传失败' } });
        return;
      }
      const rawBuf = req.postDataBuffer() || Buffer.alloc(0);
      const parsed = parseMultipartSingleFile(rawBuf, req.headers()['content-type'] || '');
      assert.equal(parsed.fieldName, 'file', 'FormData field name must be "file"');

      const attId = `att-${opts.engine}-${state.nextAttSeq++}`;
      const isImg = /^image\//.test(parsed.contentType) || /\.(png|jpe?g|gif|webp|hei[cf])$/i.test(parsed.fileName);
      const meta = {
        id: attId,
        name: parsed.fileName || 'unnamed',
        kind: isImg ? 'image' : 'file',
        mime: parsed.contentType,
        size: parsed.buffer.length,
        width: isImg ? 800 : 0,
        height: isImg ? 400 : 0,
        sha256: 'mocksha',
        created: Math.floor(Date.now() / 1000),
      };
      state.uploads.push({ wid, ...parsed, meta });
      state.stored.set(`${wid}|${attId}`, { meta, buffer: parsed.buffer });
      await route.fulfill({ status: 200, json: { attachment: meta } });
      return;
    }

    // POST /threads/<wid>/attachments/<att_id>/delete
    const delMatch = /^\/threads\/([^/]+)\/attachments\/([^/]+)\/delete$/.exec(subPath);
    if (delMatch && req.method() === 'POST') {
      const wid = decodeURIComponent(delMatch[1]);
      const attId = decodeURIComponent(delMatch[2]);
      state.deletes.push({ wid, attId });
      state.stored.delete(`${wid}|${attId}`);
      await route.fulfill({ status: 200, json: { ok: true } });
      return;
    }

    // GET /threads/<wid>/attachments/<att_id>
    const getAttMatch = /^\/threads\/([^/]+)\/attachments\/([^/]+)$/.exec(subPath);
    if (getAttMatch && req.method() === 'GET') {
      const wid = decodeURIComponent(getAttMatch[1]);
      const attId = decodeURIComponent(getAttMatch[2]);
      state.downloads.push({ wid, attId, auth });
      const rec = state.stored.get(`${wid}|${attId}`);
      if (!rec) {
        await route.fulfill({ status: 404, json: { error: 'not found' } });
        return;
      }
      await route.fulfill({
        status: 200,
        headers: { 'Content-Type': rec.meta.mime || 'application/octet-stream' },
        body: rec.buffer,
      });
      return;
    }

    // POST /threads/<wid>/send or /steer
    const sendMatch = /^\/threads\/([^/]+)\/(send|steer)$/.exec(subPath);
    if (sendMatch && req.method() === 'POST') {
      const wid = decodeURIComponent(sendMatch[1]);
      const body = req.postDataJSON();
      state.sends.push({ wid, mode: sendMatch[2], body });
      const atts = (body.attachment_ids || [])
        .map((id) => state.stored.get(`${wid}|${id}`))
        .filter(Boolean)
        .map((r) => r.meta);
      const list = state.itemsByWindow[wid] || (state.itemsByWindow[wid] = []);
      const win = state.windows.find((w) => w.id === wid);
      if (win) win.seq += 1;
      list.push({
        id: `m-user-${state.nextMsgSeq++}`,
        seq: win ? win.seq : list.length + 1,
        kind: 'userMessage',
        text: body.text || '',
        created: Math.floor(Date.now() / 1000),
        data: { attachments: atts, image_mode: body.image_mode || 'auto' },
      });
      await route.fulfill({ status: 200, json: { ok: true } });
      return;
    }

    // POST /threads/<wid>/schedule
    const schedMatch = /^\/threads\/([^/]+)\/schedule$/.exec(subPath);
    if (schedMatch && req.method() === 'POST') {
      const wid = decodeURIComponent(schedMatch[1]);
      const body = req.postDataJSON();
      state.schedulesSent.push({ wid, body });
      const atts = (body.attachment_ids || [])
        .map((id) => state.stored.get(`${wid}|${id}`))
        .filter(Boolean)
        .map((r) => r.meta);
      const list = state.schedulesByWindow[wid] || (state.schedulesByWindow[wid] = []);
      list.push({
        request_id: body.request_id,
        text: body.text || '',
        scheduled_for: body.scheduled_for,
        state: 'scheduled',
        profile: 'p1',
        attachments: atts,
      });
      const win = state.windows.find((w) => w.id === wid);
      if (win) { win.seq += 1; win.scheduled_count = list.length; }
      await route.fulfill({ status: 200, json: { ok: true } });
      return;
    }

    // POST /threads/<wid>/cancel-schedule
    const cancelMatch = /^\/threads\/([^/]+)\/cancel-schedule$/.exec(subPath);
    if (cancelMatch && req.method() === 'POST') {
      const wid = decodeURIComponent(cancelMatch[1]);
      const body = req.postDataJSON();
      state.schedulesByWindow[wid] = (state.schedulesByWindow[wid] || []).filter((s) => s.request_id !== body.request_id);
      const win = state.windows.find((w) => w.id === wid);
      if (win) { win.seq += 1; win.scheduled_count = state.schedulesByWindow[wid].length; }
      await route.fulfill({ status: 200, json: { ok: true } });
      return;
    }

    // GET /threads/<wid>
    const readMatch = /^\/threads\/([^/]+)$/.exec(subPath);
    if (readMatch && req.method() === 'GET') {
      const wid = decodeURIComponent(readMatch[1]);
      const win = state.windows.find((w) => w.id === wid) || state.windows[0];
      const after = Number(url.searchParams.get('after') || 0);
      const allItems = state.itemsByWindow[wid] || [];
      const items = after >= win.seq ? [] : allItems;
      await route.fulfill({
        status: 200,
        json: {
          window: win,
          items,
          schedules: state.schedulesByWindow[wid] || [],
          cursor: win.seq,
        },
      });
      return;
    }

    await route.fulfill({ status: 200, json: {} });
  }

  return { state, handleRoute };
}

async function assertZeroOverflow(page, label) {
  const metrics = await page.evaluate(() => {
    const doc = document.documentElement;
    const compose = document.getElementById('cx-compose');
    const feed = document.getElementById('cx-feed');
    return {
      docOverflow: doc.scrollWidth - doc.clientWidth,
      composeOverflow: compose ? compose.scrollWidth - compose.clientWidth : 0,
      feedOverflow: feed ? feed.scrollWidth - feed.clientWidth : 0,
    };
  });
  assert(metrics.docOverflow <= 0, `[${label}] document horizontal overflow: ${metrics.docOverflow}px`);
  assert(metrics.composeOverflow <= 0, `[${label}] compose horizontal overflow: ${metrics.composeOverflow}px`);
  assert(metrics.feedOverflow <= 0, `[${label}] feed horizontal overflow: ${metrics.feedOverflow}px`);
}

async function makeCanvasPngBuffer(page, width, height) {
  const b64 = await page.evaluate(({ w, h }) => {
    const c = document.createElement('canvas');
    c.width = w;
    c.height = h;
    const ctx = c.getContext('2d');
    const grad = ctx.createLinearGradient(0, 0, w, h);
    grad.addColorStop(0, '#2b6cb0');
    grad.addColorStop(0.5, '#d53f8c');
    grad.addColorStop(1, '#38a169');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);
    ctx.fillStyle = '#ffffff';
    ctx.fillRect(40, 40, Math.min(300, w - 80), Math.min(200, h - 80));
    return c.toDataURL('image/png').split(',')[1];
  }, { w: width, h: height });
  return Buffer.from(b64, 'base64');
}

async function runViewportSuite(browser, baseUrl, profile) {
  const context = await browser.newContext({
    viewport: profile.viewport,
    serviceWorkers: 'block',
  });
  await context.addInitScript(({ dark }) => {
    localStorage.setItem('ck_codex_access', 'token-codex-secret');
    localStorage.setItem('ck_codex_endpoint', 'https://codex.test/codex');
    localStorage.setItem('ck_claude_access', 'token-claude-secret');
    localStorage.setItem('ck_claude_endpoint', 'https://claude.test/claude');
    localStorage.setItem('ck_codex_selected', 'win-1');
    localStorage.setItem('ck_claude_selected', 'win-1');
    localStorage.setItem('theme', dark ? 'dark' : 'light');
  }, { dark: profile.dark });

  const page = await context.newPage();
  const consoleErrors = [];
  const pageErrors = [];
  const badResponses = [];
  let expectMock500 = false;
  page.on('console', (msg) => {
    if (msg.type() === 'error') {
      const txt = msg.text();
      if (expectMock500 && txt.includes('500')) return;
      consoleErrors.push(txt);
    }
  });
  page.on('pageerror', (err) => pageErrors.push(err.message));
  page.on('response', (res) => {
    if (res.url().startsWith(baseUrl) && res.status() >= 400) {
      badResponses.push(`${res.status()} ${res.url()}`);
    }
  });

  const codexMock = createMockBackend({
    engine: 'codex',
    prefix: '/codex',
    expectedToken: 'token-codex-secret',
    attachmentsConfig: { enabled: true, max_file_bytes: 26214400, max_files_per_message: 10, supports_visual_mode: true },
  });
  const claudeMock = createMockBackend({
    engine: 'claude',
    prefix: '/claude',
    expectedToken: 'token-codex-secret',
    attachmentsConfig: { enabled: true, max_file_bytes: 26214400, max_files_per_message: 10, supports_visual_mode: false },
  });

  await page.route('https://codex.test/codex/**', codexMock.handleRoute);
  await page.route('https://claude.test/claude/**', claudeMock.handleRoute);

  const output = Buffer.from('mode: rule\n');
  const file = { id: 'att_output', kind: 'file', name: '手机配置-自动切换.yaml', mime: 'application/octet-stream', size: output.length };
  codexMock.state.stored.set('win-1|' + file.id, { meta: file, buffer: output });
  codexMock.state.itemsByWindow['win-1'].push({
    id: 'm-output', kind: 'agentMessage', text: '', created: Math.floor(Date.now() / 1000) - 250,
    data: { phase: 'commentary', attachments: [file] },
  });

  await page.goto(`${baseUrl}/#codex-tasks`, { waitUntil: 'domcontentloaded' });
  await page.locator('#cx-root').waitFor({ state: 'visible' });
  await page.locator('.cx-item-userMessage .cx-msg-attachments').first().waitFor({ state: 'visible' });
  if (profile.dark) {
    await page.evaluate(() => {
      document.documentElement.classList.add('dark');
      document.body.classList.add('dark');
    });
  }

  // 1. Seeded attachment-only userMessage: no "正在处理…", no copy button, auth blob thumbnail + file card
  const firstUserMsg = page.locator('.cx-item-userMessage').first();
  const firstText = await firstUserMsg.textContent();
  assert(!firstText.includes('正在处理…'), `[${profile.name}] Attachment-only message must not show 正在处理…`);
  assert.equal(await firstUserMsg.locator('.cx-copy').count(), 0, `[${profile.name}] Empty-text userMessage must not render copy button`);
  const seedImg = firstUserMsg.locator('.cx-msg-att-thumb img');
  await seedImg.waitFor({ state: 'visible' });
  const seedSrc = await seedImg.getAttribute('src');
  assert(seedSrc && seedSrc.startsWith('blob:'), `[${profile.name}] Expected blob: URL for authenticated image, got ${seedSrc}`);
  assert(codexMock.state.downloads.some((d) => d.attId === 'att-seed-img'), `[${profile.name}] Expected authenticated GET for seed image`);

  // File card badge & download button
  const fileCard = firstUserMsg.locator('.cx-msg-att-file-card');
  await fileCard.waitFor({ state: 'visible' });
  assert.equal(await fileCard.locator('.cx-att-badge').textContent(), 'PDF');
  await fileCard.locator('.cx-att-download').click();
  await page.waitForFunction(() => {
    const b = document.querySelector('.cx-msg-att-file-card .cx-att-download');
    return b && b.dataset.feedback === 'ok';
  });
  assert(codexMock.state.downloads.some((d) => d.attId === 'att-seed-pdf'), `[${profile.name}] Expected authenticated GET for seed PDF download`);

  const result = page.locator('.cx-item-agentMessage[data-item-id="m-output"]');
  assert(!(await result.innerText()).includes('正在处理…'));
  assert.equal(await result.locator('.cx-att-name').textContent(), file.name);
  assert(!codexMock.state.downloads.some((d) => d.attId === file.id));
  const save = result.locator('.cx-att-download');
  assert(await save.evaluate(el => el.getBoundingClientRect().right <= window.innerWidth));
  const [download] = await Promise.all([page.waitForEvent('download'), save.click()]);
  assert.equal(download.suggestedFilename(), file.name);
  assert(fs.readFileSync(await download.path()).equals(output));
  assert(codexMock.state.downloads.some((d) => d.wid === 'win-1' && d.attId === file.id));
  assert.equal(await page.locator('.cx-item-agentMessage .cx-att-download').count(), 1);

  // 2. Image lightbox open + Escape close
  await firstUserMsg.locator('.cx-msg-att-img-card').click();
  const lightbox = page.locator('dialog.cx-lightbox[open]');
  await lightbox.waitFor({ state: 'visible' });
  await lightbox.locator('.cx-lightbox-img').waitFor({ state: 'visible' });
  const lbSrc = await lightbox.locator('.cx-lightbox-img').getAttribute('src');
  assert(lbSrc && lbSrc.startsWith('blob:'), `[${profile.name}] Lightbox image must use blob: URL`);
  await assertZeroOverflow(page, `${profile.name}-lightbox`);
  await page.keyboard.press('Escape');
  await lightbox.waitFor({ state: 'detached' });

  // 3. Attach button touch size + menu items + outside click / Esc dismissal
  const attachBtn = page.locator('#cx-attach-btn');
  await attachBtn.waitFor({ state: 'visible' });
  assert.equal(await attachBtn.getAttribute('aria-label'), '添加图片或文件');
  const btnBox = await attachBtn.boundingBox();
  assert(btnBox && btnBox.width >= 40 && btnBox.height >= 40, `[${profile.name}] Attach button too small: ${JSON.stringify(btnBox)}`);

  // Verify hidden file inputs attributes
  assert.equal(await page.locator('#cx-file-image').getAttribute('accept'), 'image/*');
  assert.notEqual(await page.locator('#cx-file-image').getAttribute('multiple'), null);
  assert.equal(await page.locator('#cx-file-camera').getAttribute('accept'), 'image/*');
  assert.equal(await page.locator('#cx-file-camera').getAttribute('capture'), 'environment');
  assert.notEqual(await page.locator('#cx-file-any').getAttribute('multiple'), null);

  await attachBtn.click();
  const menu = page.locator('#cx-attach-menu');
  await menu.waitFor({ state: 'visible' });
  const menuItems = await menu.locator('.cx-attach-menu-item').allTextContents();
  assert.deepEqual(menuItems, ['相册选图', '拍照', '选择文件']);
  await assertZeroOverflow(page, `${profile.name}-menu-open`);
  await page.keyboard.press('Escape');
  await menu.waitFor({ state: 'hidden' });

  // 4. Default image compression (oversized 2600x1300 PNG -> compressed JPEG <= 2048) + upload lock
  const bigPng = await makeCanvasPngBuffer(page, 2600, 1300);
  codexMock.state.delayNextUploadMs = 300;
  await page.locator('#cx-file-image').setInputFiles({
    name: 'huge-photo.png',
    mimeType: 'image/png',
    buffer: bigPng,
  });
  await page.locator('#cx-attachments .cx-att-chip[data-status="uploading"]').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cx-send').isDisabled(), true, `[${profile.name}] Send must be disabled while uploading`);
  assert.equal(await page.locator('#cx-send').textContent(), '上传中…');

  await page.locator('#cx-attachments .cx-att-chip[data-status="ready"]').waitFor({ state: 'visible' });
  const compressedUpload = codexMock.state.uploads[codexMock.state.uploads.length - 1];
  assert.equal(compressedUpload.contentType, 'image/jpeg', `[${profile.name}] Oversized opaque PNG should compress to JPEG`);
  assert(compressedUpload.fileName.endsWith('.jpg'), `[${profile.name}] Compressed filename should end with .jpg, got ${compressedUpload.fileName}`);

  // Codex shows "仅传路径" toggle when an image is staged
  const pathOnlyWrap = page.locator('#cx-att-path-only-wrap');
  await pathOnlyWrap.waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cx-att-path-only').isChecked(), false);
  assert((await pathOnlyWrap.textContent()).includes('遇到纯文本中转模型报错时可开启'));
  await assertZeroOverflow(page, `${profile.name}-staged-image`);

  // 5. "原图" toggle bypasses compression
  await page.locator('#cx-att-original').check();
  await page.locator('#cx-file-image').setInputFiles({
    name: 'original-shot.png',
    mimeType: 'image/png',
    buffer: bigPng,
  });
  await page.waitForFunction(() => document.querySelectorAll('#cx-attachments .cx-att-chip[data-status="ready"]').length === 2);
  const origUpload = codexMock.state.uploads[codexMock.state.uploads.length - 1];
  assert.equal(origUpload.contentType, 'image/png', `[${profile.name}] Original mode must upload unmodified PNG`);
  assert.equal(origUpload.buffer.length, bigPng.length, `[${profile.name}] Original mode byte size must match`);
  await page.locator('#cx-att-original').uncheck();

  // 6. Upload failure + retry + delete staged attachment
  expectMock500 = true;
  codexMock.state.failNextUpload = true;
  await page.locator('#cx-file-any').setInputFiles({
    name: 'notes.txt',
    mimeType: 'text/plain',
    buffer: Buffer.from('hello attachment retry test'),
  });
  const errChip = page.locator('#cx-attachments .cx-att-chip[data-status="error"]');
  await errChip.waitFor({ state: 'visible' });
  expectMock500 = false;
  await errChip.locator('.cx-att-retry').click();
  await page.waitForFunction(() => document.querySelectorAll('#cx-attachments .cx-att-chip[data-status="ready"]').length === 3);

  // Remove the 2nd chip (original-shot.png) and verify /delete called
  const beforeDelCount = codexMock.state.deletes.length;
  await page.locator('#cx-attachments .cx-att-chip').nth(1).locator('.cx-att-remove').click();
  await page.waitForFunction(() => document.querySelectorAll('#cx-attachments .cx-att-chip[data-status="ready"]').length === 2);
  assert.equal(codexMock.state.deletes.length, beforeDelCount + 1, `[${profile.name}] Removing ready chip must call /delete`);

  // 7. Draft persistence across reload
  const draftRaw = await page.evaluate(() => localStorage.getItem('ck_codex_draft_win-1_atts'));
  assert(draftRaw && JSON.parse(draftRaw).length === 2, `[${profile.name}] Staged attachments must persist in localStorage`);
  await page.reload({ waitUntil: 'domcontentloaded' });
  await page.locator('#cx-attachments .cx-att-chip[data-status="ready"]').first().waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cx-attachments .cx-att-chip[data-status="ready"]').count(), 2);

  // 8. Attachment-only send with Codex "仅传路径" checked
  await page.locator('#cx-att-path-only').check();
  await page.locator('#cx-input').fill('');
  await page.locator('#cx-send').click();
  await page.locator('#cx-attachments').waitFor({ state: 'hidden' });
  const lastSend = codexMock.state.sends[codexMock.state.sends.length - 1];
  assert.equal(lastSend.body.text, '');
  assert.equal(lastSend.body.attachment_ids.length, 2);
  assert.equal(lastSend.body.image_mode, 'path_only');
  assert.equal(await page.evaluate(() => localStorage.getItem('ck_codex_draft_win-1_atts')), null);
  await assertZeroOverflow(page, `${profile.name}-after-send`);

  // 9. Extra desktop checks (paste + drag-drop + schedule cancel restore + Claude Code hiding path_only)
  if (profile.runExtras) {
    // 9a. Ctrl+V paste image onto #cx-input
    const beforePasteUploads = codexMock.state.uploads.length;
    await page.evaluate(() => {
      const input = document.getElementById('cx-input');
      const dt = new DataTransfer();
      const pngBytes = Uint8Array.from(atob('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mP8z8BQDwAEhQGAhKmMIQAAAABJRU5ErkJggg=='), (c) => c.charCodeAt(0));
      dt.items.add(new File([pngBytes], 'pasted.png', { type: 'image/png' }));
      const ev = new ClipboardEvent('paste', { clipboardData: dt, bubbles: true, cancelable: true });
      input.dispatchEvent(ev);
    });
    await page.waitForFunction((n) => document.querySelectorAll('#cx-attachments .cx-att-chip[data-status="ready"]').length === n, 1);
    assert.equal(codexMock.state.uploads.length, beforePasteUploads + 1, 'Paste event must trigger upload');

    // 9b. Drag-and-drop highlight and file upload on #cx-compose
    await page.evaluate(() => {
      const compose = document.getElementById('cx-compose');
      const dt = new DataTransfer();
      dt.items.add(new File(['dropped content'], 'dropped.log', { type: 'text/plain' }));
      compose.dispatchEvent(new DragEvent('dragenter', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    assert.equal(await page.locator('#cx-compose').evaluate((el) => el.classList.contains('cx-dragover')), true, 'dragenter must add cx-dragover');
    await page.evaluate(() => {
      const compose = document.getElementById('cx-compose');
      const dt = new DataTransfer();
      dt.items.add(new File(['dropped content'], 'dropped.log', { type: 'text/plain' }));
      compose.dispatchEvent(new DragEvent('drop', { dataTransfer: dt, bubbles: true, cancelable: true }));
    });
    assert.equal(await page.locator('#cx-compose').evaluate((el) => el.classList.contains('cx-dragover')), false, 'drop must remove cx-dragover');
    await page.waitForFunction(() => document.querySelectorAll('#cx-attachments .cx-att-chip[data-status="ready"]').length === 2);

    // 9c. Scheduled send with attachments & cancel schedule restores attachments
    await page.locator('#cx-schedule-summary').click();
    await page.locator('#cx-schedule-time').fill('2099-05-01T10:30');
    await page.locator('#cx-input').fill('定时携带附件');
    await page.locator('#cx-send').click();
    await page.locator('#cx-schedules').waitFor({ state: 'visible' });
    await page.locator('#cx-schedules .cx-schedules-summary').click();
    await page.locator('#cx-schedules .cx-scheduled summary').click();
    await page.locator('#cx-schedules .cx-scheduled-atts').waitFor({ state: 'visible' });
    assert((await page.locator('#cx-schedules .cx-scheduled-atts').textContent()).includes('含 2 个附件'));
    assert.equal(codexMock.state.schedulesSent.length, 1);
    assert.equal(codexMock.state.schedulesSent[0].body.attachment_ids.length, 2);
    await page.locator('#cx-schedules .cx-scheduled button', { hasText: '取消定时' }).click();
    await page.waitForFunction(() => document.querySelectorAll('#cx-attachments .cx-att-chip[data-status="ready"]').length === 2);
    assert.equal(await page.locator('#cx-input').inputValue(), '定时携带附件');

    // 9d. Switch to Claude Code: "仅传路径" must stay hidden even with an image staged
    await page.locator('#cx-engine').click();
    await page.locator('.cx-picker-option', { hasText: 'Claude Code' }).click();
    await page.waitForFunction(() => document.getElementById('cx-engine').textContent.includes('CC'));
    await page.locator('#cx-file-image').setInputFiles({
      name: 'claude-pic.png',
      mimeType: 'image/png',
      buffer: TINY_PNG_BUF,
    });
    await page.locator('#cx-attachments .cx-att-chip[data-status="ready"]').waitFor({ state: 'visible' });
    assert.equal(await page.locator('#cx-att-path-only-wrap').isHidden(), true, 'Claude Code must hide 仅传路径 toggle');
    await page.locator('#cx-send').click();
    await page.locator('#cx-attachments').waitFor({ state: 'hidden' });
    assert.equal(claudeMock.state.sends[claudeMock.state.sends.length - 1].body.image_mode, 'auto');
  }

  assert.deepEqual(consoleErrors, [], `[${profile.name}] Console errors: ${consoleErrors.join('; ')}`);
  assert.deepEqual(pageErrors, [], `[${profile.name}] Page errors: ${pageErrors.join('; ')}`);
  assert.deepEqual(badResponses, [], `[${profile.name}] Local 4xx/5xx responses: ${badResponses.join('; ')}`);
  await context.close();
  console.log(`PASS ${profile.name}`);
}

async function runLegacyHideCheck(browser, baseUrl) {
  const context = await browser.newContext({ viewport: { width: 390, height: 844 }, serviceWorkers: 'block' });
  await context.addInitScript(() => {
    localStorage.setItem('ck_codex_access', 'token-legacy');
    localStorage.setItem('ck_codex_endpoint', 'https://legacy.test/codex');
    localStorage.setItem('ck_codex_selected', 'win-1');
  });
  const page = await context.newPage();
  const mock = createMockBackend({
    engine: 'codex',
    prefix: '/codex',
    expectedToken: 'token-legacy',
    attachmentsConfig: undefined,
  });
  await page.route('https://legacy.test/codex/**', mock.handleRoute);
  await page.goto(`${baseUrl}/#codex-tasks`, { waitUntil: 'domcontentloaded' });
  await page.locator('#cx-root').waitFor({ state: 'visible' });
  await page.locator('.cx-item-agentMessage').waitFor({ state: 'visible' });
  assert.equal(await page.locator('#cx-attach-wrap').isHidden(), true, 'Attach button must stay hidden when backend omits config.attachments');
  await context.close();
  console.log('PASS legacy-backend-graceful-hide');
}

(async () => {
  const { server, baseUrl } = await startStaticServer();
  const browser = await chromium.launch({ args: ['--no-sandbox', '--disable-dev-shm-usage'] });
  try {
    await runLegacyHideCheck(browser, baseUrl);
    const profiles = [
      { name: 'mobile-320-light', viewport: { width: 320, height: 640 }, dark: false, runExtras: false },
      { name: 'mobile-390-light', viewport: { width: 390, height: 844 }, dark: false, runExtras: false },
      { name: 'mobile-390-dark', viewport: { width: 390, height: 844 }, dark: true, runExtras: false },
      { name: 'desktop-1280-light', viewport: { width: 1280, height: 800 }, dark: false, runExtras: true },
    ];
    for (const p of profiles) {
      await runViewportSuite(browser, baseUrl, p);
    }
    console.log('ALL codex-attachments-browser tests PASSED');
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err && err.stack ? err.stack : err);
  process.exit(1);
});
