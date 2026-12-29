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
    ? "text/javascript; charset=utf-8"
    : file.endsWith(".css")
      ? "text/css; charset=utf-8"
      : file.endsWith(".json")
        ? "application/json; charset=utf-8"
        : "text/html; charset=utf-8";
  res.setHeader("Content-Type", type);
  res.end(fs.readFileSync(file));
});

function makeUsagePayload(region, mode, month, trackingSinceIso) {
  const isNov = month === "2026-11";
  const calls = region === "us" ? (isNov ? 42 : 364) : (isNov ? 5 : 0);
  const input = calls * 10000;
  const output = calls * 500;
  const cacheRead = Math.floor(input * 0.99);
  const totals = {
    calls,
    input_tokens: input,
    output_tokens: output,
    cache_read_tokens: cacheRead,
    input_known_calls: calls,
    output_known_calls: calls,
    cache_known_calls: calls,
    output_partial_calls: 0,
    cache_rate_input_tokens: input,
    cache_rate_read_tokens: cacheRead,
    cache_rate_calls: calls,
    pending_calls: 0,
    failed_calls: 0,
    incomplete_calls: 0,
  };
  const start = mode === "month" ? `${month}-01` : "2026-12-01";
  const end = mode === "month" ? (isNov ? "2026-11-30" : "2026-12-21") : "2026-12-21";
  return {
    ok: true,
    region,
    timezone: "Asia/Shanghai",
    tracking_since: Date.parse(trackingSinceIso) / 1000,
    period: mode === "month" ? { mode, month, start_date: start, end_date: end } : { mode, start_date: start, end_date: end },
    totals,
    daily: calls ? [{ date: end, ...totals }] : [],
    breakdown: [
      { kind: "chat", ...totals },
      { kind: "keepalive", ...totals, calls: Math.min(calls, 10) },
    ],
    pending_updates: 0,
  };
}

(async () => {
  await new Promise((r) => server.listen(0, "127.0.0.1", r));
  const port = server.address().port;
  const browser = await chromium.launch({ args: ["--no-sandbox", "--disable-dev-shm-usage"] });
  try {
    for (const width of [390, 1280]) {
      const context = await browser.newContext({ viewport: { width, height: 844 }, serviceWorkers: "block" });
      await context.addInitScript(() => {
        localStorage.setItem("ck_api_key", "test-panel-key");
        // Fix clock to 2026-12-21T18:27:00+08:00 so tests are deterministic across dates.
        const fixedNow = Date.parse("2026-12-21T18:27:00+08:00");
        const RealDate = Date;
        class FakeDate extends RealDate {
          constructor(...args) {
            super(...(args.length ? args : [fixedNow]));
          }
          static now() {
            return fixedNow;
          }
        }
        window.Date = FakeDate;
      });
      const page = await context.newPage();
      const errors = [];
      page.on("pageerror", (e) => errors.push(e.message));

      const requested = [];
      let trackingSinceIso = "2026-11-04T09:00:00+08:00";

      await page.route("**/*", async (route) => {
        const url = route.request().url();
        if (url.startsWith(`http://127.0.0.1:${port}/`)) return route.continue();
        if (url.includes("/gateway/ck/token-usage")) return route.fallback();
        await route.fulfill({ status: 200, contentType: "application/json", body: JSON.stringify({ ok: true }) });
      });

      await page.route("**/gateway/ck/token-usage**", async (route) => {
        const u = new URL(route.request().url());
        const region = u.hostname === "123.57.175.84" ? "cn" : "us";
        const mode = u.searchParams.get("mode") || "month";
        const month = u.searchParams.get("month") || "2026-12";
        requested.push({ region, mode, month });
        await route.fulfill({
          status: 200,
          contentType: "application/json",
          body: JSON.stringify(makeUsagePayload(region, mode, month, trackingSinceIso)),
        });
      });

      await page.goto(`http://127.0.0.1:${port}/index.html?key=test-panel-key#token-usage`, { waitUntil: "domcontentloaded" });
      await page.locator("#tab-token-usage.active").waitFor({ state: "visible" });
      await page.waitForFunction(() => {
        const btn = document.querySelector("#tab-token-usage .usage-month-control .ck-select-button");
        const prev = document.getElementById("usage-month-prev");
        return btn && btn.textContent.includes("2026年12月") && prev && !prev.disabled;
      });

      // Must not render broken native input[type=month]
      assert.strictEqual(await page.locator('#tab-token-usage input[type="month"]').count(), 0);

      const selectBtn = page.locator("#tab-token-usage .usage-month-control .ck-select-button");
      const prevBtn = page.locator("#usage-month-prev");
      const nextBtn = page.locator("#usage-month-next");

      assert.strictEqual(await prevBtn.isDisabled(), false, `width=${width}: prev should be enabled on 2026-12`);
      assert.strictEqual(await nextBtn.isDisabled(), true, `width=${width}: next should be disabled on 2026-12`);

      // Verify bounding boxes stay inside viewport with >= 40px touch target (44px on mobile)
      const box = await selectBtn.boundingBox();
      const prevBox = await prevBtn.boundingBox();
      const nextBox = await nextBtn.boundingBox();
      assert(box && prevBox && nextBox, "month control buttons must be visible");
      assert(nextBox.x + nextBox.width <= width, `width=${width}: month control overflows viewport`);
      if (width <= 600) {
        assert(box.height >= 44 && prevBox.height >= 44 && nextBox.height >= 44, "mobile controls need 44px touch height");
      }

      // 1) Step back via prev button -> 2026年11月
      await prevBtn.click();
      await page.waitForFunction(() => document.querySelector("#tab-token-usage .usage-month-control .ck-select-button").textContent.includes("2026年11月"));
      await page.waitForFunction(() => document.getElementById("usage-period").textContent.includes("2026-11-01"));
      assert.strictEqual(await prevBtn.isDisabled(), true, `width=${width}: prev disabled at min month 2026-11`);
      assert.strictEqual(await nextBtn.isDisabled(), false, `width=${width}: next enabled at 2026-11`);
      assert.strictEqual(await page.locator("#usage-month option").count(), 2, "options preserved after switching month");

      // 2) Step forward via next button -> 2026年12月
      await nextBtn.click();
      await page.waitForFunction(() => document.querySelector("#tab-token-usage .usage-month-control .ck-select-button").textContent.includes("2026年12月"));
      await page.waitForFunction(() => document.getElementById("usage-period").textContent.includes("2026-12-01"));

      // 3) Open custom CK choose dialog via button -> pick 2026年11月
      await selectBtn.click();
      const dialog = page.locator("#ckActionModal.show");
      await dialog.waitFor({ state: "visible" });
      assert((await dialog.innerText()).includes("统计月份"));
      assert(await dialog.getByRole("button", { name: "2026年12月" }).isVisible());
      assert(await dialog.getByRole("button", { name: "2026年11月" }).isVisible());

      // Background refresh while dialog is open must NOT close or break it
      await page.evaluate(() => window.ckTokenUsageRefresh());
      await page.waitForTimeout(150);
      assert(await dialog.isVisible(), "background refresh must keep month dialog open");

      await dialog.getByRole("button", { name: "2026年11月" }).click();
      await dialog.waitFor({ state: "hidden" });
      await page.waitForFunction(() => document.querySelector("#tab-token-usage .usage-month-control .ck-select-button").textContent.includes("2026年11月"));
      await page.waitForFunction(() => document.getElementById("usage-calls").textContent.includes("47"));

      // 4) Switch to 30d hides month control; switch back restores it with 2026年11月 intact
      await page.locator('[data-usage-mode="30d"]').click();
      await page.locator("#usage-month-control").waitFor({ state: "hidden" });
      await page.locator('[data-usage-mode="month"]').click();
      await page.locator("#usage-month-control").waitFor({ state: "visible" });
      assert((await selectBtn.innerText()).includes("2026年11月"));

      // 5) Route and daily numbers must fit on a phone without horizontal scrolling.
      await page.waitForFunction(() => document.getElementById("usage-calls").textContent === "47");
      await page.locator(".usage-details summary").click();
      const fits = await page.evaluate(() => {
        const tables = [...document.querySelectorAll("#tab-token-usage .usage-table-wrap")];
        return tables.length === 2 && tables.every((wrap) =>
          wrap.clientWidth > 0 && wrap.scrollWidth === wrap.clientWidth &&
          [...wrap.querySelectorAll("tbody td")].every((cell) => cell.offsetWidth > 0 && cell.scrollWidth <= cell.clientWidth)
        );
      });
      assert(fits, "both tables must show all numbers at width " + width);
      assert.strictEqual(await page.locator("#usage-source-rows tr").count(), 2);
      await page.locator(".usage-details summary").click();
      const beforeSeries = requested.length;
      const readout = page.locator("#usage-readout");
      assert((await readout.innerText()).includes("47 次"));
      for (const [key, value] of [["input_tokens", "470,000"], ["output_tokens", "23,500"],
          ["cache_read_tokens", "465,300"], ["cache_rate", "99.00%"], ["calls", "47 次"]]) {
        const button = page.locator('[data-usage-series="' + key + '"]');
        await button.click();
        assert.strictEqual(await button.getAttribute("aria-pressed"), "true");
        assert((await readout.innerText()).includes(value), key);
      }
      assert.strictEqual(beforeSeries, requested.length, "changing chart series must not refetch");

      // 6) Multi-year range (> 8 months) enables search in ckChooseDialog
      trackingSinceIso = "2025-10-01T00:00:00+08:00";
      await page.evaluate(() => window.ckTokenUsageRefresh());
      await page.waitForFunction(() => document.querySelectorAll("#usage-month option").length === 15);
      await selectBtn.click();
      await dialog.waitFor({ state: "visible" });
      assert(await dialog.locator("#ck-choice-search").isVisible(), "multi-year month list (>8) should offer search");
      await page.keyboard.press("Escape");
      await dialog.waitFor({ state: "hidden" });

      // 7) Dark mode renders without error
      await page.evaluate(() => { if (!document.body.classList.contains("dark")) window.toggleTheme(); });
      await selectBtn.click();
      await dialog.waitFor({ state: "visible" });
      await page.keyboard.press("Escape");

      assert.strictEqual(errors.length, 0, `width=${width} pageerrors: ${errors.join("; ")}`);
      await context.close();
    }
    console.log("token-usage month picker browser tests (390px + 1280px): OK");
  } finally {
    await browser.close();
    server.close();
  }
})();
