const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
const http = require("http");
const assert = require("assert");

const root = path.resolve(__dirname, "..");
const server = http.createServer((req, res) => {
  const file = path.resolve(root, new URL(req.url, "http://local").pathname.slice(1) || "index.html");
  if (!file.startsWith(root + "/") || !fs.existsSync(file) || !fs.statSync(file).isFile()) {
    res.writeHead(404);
    return res.end();
  }
  const type = file.endsWith(".js")
    ? "text/javascript"
    : file.endsWith(".css")
      ? "text/css"
      : file.endsWith(".json")
        ? "application/json"
        : "text/html";
  res.setHeader("Content-Type", type);
  res.end(fs.readFileSync(file));
});

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.addInitScript(() => {
        localStorage.setItem("ck_codex_access", "fixture-access");
        localStorage.setItem("ck_codex_endpoint", "https://codex.test/codex");
        localStorage.setItem("ck_claude_endpoint", "https://claude.test/claude-tasks");
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));

      const mk = (prefix, count) => {
        const arr = [];
        for (let i = 1; i <= count; i++) {
          arr.push({ id: prefix + "u" + i, kind: "userMessage", text: "用户消息 " + i, created: i, data: {} });
          arr.push({ id: prefix + "a" + i, kind: "agentMessage", text: "回复 " + i + "\n" + "内容行\n".repeat(18), created: i, data: {} });
        }
        return arr;
      };

      let codexSeq = 20;
      const codexRecs = { w1: mk("c1", 2), w2: mk("c2", 12) };
      let codexExtraW2 = [];
      let schedulesW2 = [];

      let claudeSeq = 20;
      const claudeRecs = { cw1: mk("l1", 10) };
      let claudeExtra = [];
      let claudeStatus = "completed";

      await page.route("https://codex.test/codex/**", async (route) => {
        const url = new URL(route.request().url());
        let result = {};
        if (url.pathname.endsWith("/config")) {
          result = {
            profiles: [{ id: "p", name: "测试", model: "m", effort: "high", base_url: "https://x/v1", has_key: true }],
            default_profile: "p",
            workspace: "/w",
          };
        } else if (url.pathname.endsWith("/threads")) {
          result = {
            windows: [
              { id: "w1", title: "短任务", profile: "p", status: "running", thread_id: "w1", updated: 10, seq: codexSeq },
              { id: "w2", title: "长任务", profile: "p", status: "running", thread_id: "w2", updated: 11, seq: codexSeq },
            ],
          };
        } else if (url.pathname.includes("/threads/")) {
          const id = url.pathname.split("/")[3];
          const after = Number(url.searchParams.get("after") || 0);
          const base = codexRecs[id] || [];
          const extra = id === "w2" ? codexExtraW2 : [];
          const items = after === 0 ? base.concat(extra) : extra.filter((x) => x.seq > after);
          result = {
            window: { id, title: id === "w1" ? "短任务" : "长任务", profile: "p", status: "running", thread_id: id, updated: 10, seq: codexSeq },
            items,
            cursor: codexSeq,
            schedules: id === "w2" ? schedulesW2 : [],
          };
        }
        await route.fulfill({ json: result });
      });

      await page.route("https://claude.test/claude-tasks/**", async (route) => {
        const url = new URL(route.request().url());
        let result = {};
        if (url.pathname.endsWith("/config")) {
          result = {
            profiles: [{ id: "p", name: "测试", model: "m", effort: "high", base_url: "https://x/v1", has_key: true }],
            default_profile: "p",
            workspace: "/w",
          };
        } else if (url.pathname.endsWith("/threads")) {
          result = {
            windows: [{ id: "cw1", title: "CC任务1", profile: "p", status: claudeStatus, thread_id: "cw1", updated: 10, seq: claudeSeq }],
          };
        } else if (url.pathname.includes("/threads/cw1")) {
          const after = Number(url.searchParams.get("after") || 0);
          const items = after === 0 ? claudeRecs.cw1.concat(claudeExtra) : claudeExtra.filter((x) => x.seq > after);
          result = {
            window: { id: "cw1", title: "CC任务1", profile: "p", status: claudeStatus, thread_id: "cw1", updated: 10, seq: claudeSeq },
            items,
            cursor: claudeSeq,
            schedules: [],
          };
        }
        await route.fulfill({ json: result });
      });

      const metrics = () =>
        page.evaluate(() => {
          const f = document.getElementById("cx-feed");
          return {
            scrollTop: Math.round(f.scrollTop),
            scrollHeight: Math.round(f.scrollHeight),
            clientHeight: Math.round(f.clientHeight),
            distToBottom: Math.round(f.scrollHeight - f.scrollTop - f.clientHeight),
            hasUserHighlight: !!document.querySelector(".cx-user-highlight"),
            bottomDisabled: document.getElementById("cx-feed-bottom").disabled,
          };
        });

      const assertAtBottom = async (label) => {
        await page.waitForTimeout(180);
        const m = await metrics();
        assert(m.distToBottom <= 2, `${width}px ${label}: expected distToBottom<=2, got ${JSON.stringify(m)}`);
        assert(!m.hasUserHighlight, `${width}px ${label}: expected no user highlight, got ${JSON.stringify(m)}`);
        assert(m.bottomDisabled, `${width}px ${label}: expected bottom button disabled, got ${JSON.stringify(m)}`);
      };

      const openCodex = () => page.evaluate(() => { closeSidebar(); ckOpenCodex("tasks"); });
      const clickNotice = (text) => page.locator("#cx-notice-list .cx-task-notice", { hasText: text }).evaluate((b) => b.click());

      await page.goto("http://127.0.0.1:" + server.address().port + "/");
      await openCodex();
      await page.locator("[data-item-id=c1a2]").waitFor();
      await assertAtBottom("initial open w1");

      // 1. Switch to long w2 -> back to short w1 -> exit -> click task notice for cached long w2 (Chromium repro #1!)
      await clickNotice("长任务");
      await page.locator("[data-item-id=c2a12]").waitFor();
      await assertAtBottom("switch to long w2");

      await clickNotice("短任务");
      await page.locator("[data-item-id=c1a2]").waitFor();
      await assertAtBottom("back on short w1");

      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      await clickNotice("长任务");
      await page.locator("[data-item-id=c2a12]").waitFor();
      await assertAtBottom("exit short w1 -> click notice for cached long w2");

      // 2. Simulate WebKit/Safari/Firefox resetting scrollTop=0 on display:none + new messages arriving while closed
      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      codexSeq = 25;
      codexExtraW2.push({ id: "c2new1", seq: 25, kind: "agentMessage", text: "退出期间新回复\n" + "内容行\n".repeat(25), created: 25, data: {} });
      await page.evaluate(() => {
        const f = document.getElementById("cx-feed");
        const r = document.getElementById("cx-root");
        r.hidden = false;
        f.scrollTop = 0;
        r.hidden = true;
      });
      await openCodex();
      await page.locator("[data-item-id=c2new1]").waitFor();
      await assertAtBottom("WebKit display:none scrollTop=0 + new messages on reopen");

      // 3. Scrolled up + userJump anchor active before exit -> reopen must land at bottom
      await page.locator("#cx-user-prev").click();
      await page.waitForTimeout(60);
      const mid = await metrics();
      assert(mid.distToBottom > 100 && mid.hasUserHighlight, "precondition: userJump active");
      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      await openCodex();
      await assertAtBottom("reopen after userJump + scrolled up");

      // 4. Schedules bar newly appears on reopen (shrinks feed height during readWindow)
      schedulesW2 = [{ request_id: "req-s1", state: "scheduled", text: "定时检查任务", profile: "p", scheduled_for: Date.now() / 1000 + 3600 }];
      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      await openCodex();
      await page.locator("#cx-schedules").waitFor({ state: "visible" });
      await assertAtBottom("schedules bar appears on reopen");

      // 4b. Transient error/status banner appears on reopen (shrinks feed height via #cx-message)
      schedulesW2 = [{ bad: true }];
      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      await openCodex();
      await page.waitForFunction(() => document.getElementById("cx-message").getBoundingClientRect().height > 0);
      await assertAtBottom("status/error banner appears on reopen");
      schedulesW2 = [];

      // 5. Switch to API tab -> simulate WebKit scrollTop=0 -> return to tasks tab; then exit on API tab -> reopen
      await page.locator("#cx-window-toggle").click();
      await page.locator("#cx-tab-api").click();
      await page.waitForTimeout(60);
      await page.evaluate(() => {
        const t = document.getElementById("cx-tasks");
        const f = document.getElementById("cx-feed");
        t.hidden = false;
        f.scrollTop = 0;
        t.hidden = true;
      });
      await page.locator("#cx-tab-tasks").click();
      await assertAtBottom("tasks -> api -> tasks (with hidden scroll reset)");

      await page.locator("#cx-window-toggle").click();
      await page.locator("#cx-tab-api").click();
      await page.waitForTimeout(60);
      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      await openCodex();
      await assertAtBottom("exit from API tab -> reopen Codex");

      // 6. Switch to Claude Code -> exit -> status becomes running (live-progress appears) + new output -> reopen
      await page.locator("#cx-engine").click();
      await page.locator(".cx-picker-option", { hasText: "Claude Code" }).click();
      await page.locator("[data-item-id=l1a10]").waitFor();
      await assertAtBottom("Claude Code initial open");

      await page.evaluate(() => {
        const f = document.getElementById("cx-feed");
        f.scrollTop = 300;
      });
      await page.locator("#cx-exit").click();
      await page.waitForTimeout(80);
      claudeSeq = 30;
      claudeStatus = "running";
      claudeExtra.push({ id: "l1new", seq: 30, kind: "agentMessage", text: "CC退出期间新回复\n" + "内容行\n".repeat(25), created: 30, data: {} });
      await openCodex();
      await page.locator("[data-item-id=l1new]").waitFor();
      await assertAtBottom("Claude Code scrolled up -> exit -> running + new output -> reopen");

      // 7. Switch engine back to Codex while on tasks -> cached atBottom restores cleanly
      await page.locator("#cx-engine").click();
      await page.locator(".cx-picker-option", { hasText: "Codex" }).click();
      await page.locator("[data-item-id=c2new1]").waitFor();
      await assertAtBottom("switch engine back to Codex");

      assert.deepEqual(errors, [], `unexpected page errors: ${errors.join("; ")}`);
      console.log(`${width}px: all codex/cc reopen-bottom & tab/engine/schedules scenarios PASS`);
      await context.close();
    }
  } finally {
    await browser.close();
    server.close();
  }
})().catch((e) => {
  console.error(e);
  server.close();
  process.exitCode = 1;
});
