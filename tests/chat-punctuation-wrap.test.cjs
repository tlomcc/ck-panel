const assert = require("assert");
const fs = require("fs");
const http = require("http");
const path = require("path");
const { chromium } = require("playwright");

const root = path.resolve(__dirname, "..");

const MIME = {
  ".html": "text/html; charset=utf-8",
  ".css": "text/css; charset=utf-8",
  ".js": "text/javascript; charset=utf-8",
  ".json": "application/json; charset=utf-8",
  ".svg": "image/svg+xml",
  ".png": "image/png",
  ".webmanifest": "application/manifest+json; charset=utf-8",
};

const server = http.createServer((req, res) => {
  const clean = new URL(req.url, "http://127.0.0.1").pathname.slice(1) || "index.html";
  const file = path.resolve(root, clean);
  if (file.startsWith(root + "/") && fs.existsSync(file) && fs.statSync(file).isFile()) {
    res.writeHead(200, { "Content-Type": MIME[path.extname(file)] || "application/octet-stream" });
    return res.end(fs.readFileSync(file));
  }
  res.writeHead(200, { "Content-Type": "application/json; charset=utf-8" });
  res.end("{}");
});

(async () => {
  await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
  const port = server.address().port;
  const browser = await chromium.launch({ headless: true });

  try {
    const page = await browser.newPage({ viewport: { width: 360, height: 800 } });
    const errors = [];
    page.on("pageerror", (err) => errors.push("pageerror: " + err.message));
    page.on("console", (msg) => {
      if (msg.type() === "error") errors.push("console.error: " + msg.text());
    });

    await page.goto(`http://127.0.0.1:${port}/index.html`, { waitUntil: "domcontentloaded" });
    await page.waitForFunction(() => typeof window.chatRenderUserMessageContent === "function" && typeof window.chatRenderMarkdown === "function");

    // 1. Unit checks inside real page context
    const unitResult = await page.evaluate(() => {
      const f = window.chatInsertPunctuationWbrHtml;
      const md = window.chatRenderMarkdown;
      const userHtml = window.chatRenderUserMessageContent;
      return {
        orig: f("还有就是！！为什么不进化了！！！！！！！"),
        single: f("不过他们不是野人。跟你基因一模一样，只是没被现代文明碰过。"),
        singleEx: f("为什么不进化了！"),
        ellipsis2: f("我也不知道……"),
        ellipsis4: f("我也不知道…………"),
        dash2: f("其实——就这样"),
        dash4: f("其实————就这样"),
        tagUntouched: f('<a href="https://example.com/a...b?x=1!!2">点这里！！！！</a>'),
        entityUntouched: f("a&amp;; &lt;！ &quot;！"),
        mdCode: md("代码 `a!!!!b` 还有！！！！"),
        mdStrike: md("~~删除线~~ 和 **重点！！！！**"),
        mdLink: md("[看看！！！！](https://example.com/foo..bar)"),
        userBubble: userHtml({ role: "pending_user", text: "还有就是！！为什么不进化了！！！！！！！" }, 0),
      };
    });

    assert.strictEqual(
      unitResult.orig,
      "还有就是！<wbr>！为什么不进化了！<wbr>！<wbr>！<wbr>！<wbr>！<wbr>！<wbr>！",
      "Should insert <wbr> between repeated exclamation marks while keeping first attached to preceding char"
    );
    assert.strictEqual(
      unitResult.single,
      "不过他们不是野人。跟你基因一模一样，只是没被现代文明碰过。",
      "Single punctuation prose must remain untouched"
    );
    assert.strictEqual(unitResult.singleEx, "为什么不进化了！", "Single trailing exclamation mark must stay attached");
    assert.strictEqual(unitResult.ellipsis2, "我也不知道……", "Standard double ellipsis must stay intact");
    assert.strictEqual(unitResult.ellipsis4, "我也不知道……<wbr>……", "4+ ellipsis should break between pairs");
    assert.strictEqual(unitResult.dash2, "其实——就这样", "Standard double em-dash must stay intact");
    assert.strictEqual(unitResult.dash4, "其实——<wbr>——就这样", "4+ em-dash should break between pairs");
    assert.strictEqual(
      unitResult.tagUntouched,
      '<a href="https://example.com/a...b?x=1!!2">点这里！<wbr>！<wbr>！<wbr>！</a>',
      "HTML tags and href attributes must not receive <wbr>"
    );
    assert.strictEqual(
      unitResult.entityUntouched,
      "a&amp;; &lt;！ &quot;！",
      "HTML entities must not be split or trigger false semicolon breaks"
    );
    assert(unitResult.mdCode.includes("<code>a!!!!b</code>"), "Inline code must not contain <wbr>");
    assert(unitResult.mdCode.includes("还有！<wbr>！<wbr>！<wbr>！"), "Non-code text in markdown should get <wbr>");
    assert(unitResult.mdStrike.includes("<del>删除线</del>"), "Markdown strikethrough must still render");
    assert(unitResult.mdStrike.includes("<strong>重点！<wbr>！<wbr>！<wbr>！</strong>"), "Bold repeated punctuation should get <wbr>");
    assert(
      unitResult.mdLink.includes('href="https://example.com/foo..bar"') && unitResult.mdLink.includes("看看！<wbr>！<wbr>！<wbr>！</a>"),
      "Markdown link href must stay intact while link text wraps cleanly"
    );
    assert(
      unitResult.userBubble.includes("为什么不进化了！<wbr>！<wbr>！<wbr>！<wbr>！<wbr>！<wbr>！"),
      "chatRenderUserMessageContent must apply punctuation <wbr>"
    );

    // 2. Real browser layout verification across phone (360px, 390px) and desktop (1280px), light & dark
    async function measureAt(width, height, dark) {
      await page.setViewportSize({ width, height });
      return page.evaluate(({ isDark }) => {
        document.body.classList.add("chat-active");
        document.body.classList.toggle("dark", isDark);
        const app = document.getElementById("app");
        if (app) {
          app.style.display = "block";
          app.style.visibility = "visible";
        }
        const tab = document.getElementById("tab-chat");
        if (tab) {
          tab.style.display = "flex";
          tab.style.visibility = "visible";
          tab.classList.add("active");
        }
        const box = document.getElementById("chat-messages");
        box.innerHTML = "";

        const userCases = [
          { id: "orig_pending", pending: true, text: "还有就是！！为什么不进化了！！！！！！！" },
          { id: "orig_sent", pending: false, text: "还有就是！！为什么不进化了！！！！！！！" },
          { id: "q_run", pending: true, text: "不是吧？？你真的确定要这样吗？？？？？？？" },
          { id: "dot_run", pending: true, text: "我觉得这个事情可能有点离谱了。。。。。。。" },
          { id: "mix_run", pending: true, text: "我觉得这个事情也太离谱了吧！？！？！？！？" },
          { id: "ellipsis_run", pending: true, text: "我真的完全不知道该说啥好了………………" },
          { id: "dash_run", pending: true, text: "我真的完全不知道该说啥好了——————" },
          { id: "single_kinsoku", pending: false, text: "一二三四五六七八九十一二三四五六七八！" },
        ];

        function lineTexts(el) {
          const walker = document.createTreeWalker(el, NodeFilter.SHOW_TEXT);
          const chars = [];
          let node;
          while ((node = walker.nextNode())) {
            for (let i = 0; i < node.nodeValue.length; i++) {
              const r = document.createRange();
              r.setStart(node, i);
              r.setEnd(node, i + 1);
              const rect = r.getBoundingClientRect();
              chars.push({ ch: node.nodeValue[i], top: Math.round(rect.top), left: rect.left, right: rect.right });
            }
          }
          const lines = [];
          for (const c of chars) {
            const last = lines[lines.length - 1];
            if (last && Math.abs(last.top - c.top) < 4) {
              last.text += c.ch;
              last.right = Math.max(last.right, c.right);
            } else {
              lines.push({ top: c.top, text: c.ch, left: c.left, right: c.right });
            }
          }
          return lines.map((l) => ({ text: l.text, w: Math.round((l.right - l.left) * 10) / 10 }));
        }

        const results = {};
        for (const c of userCases) {
          const row = document.createElement("div");
          row.className = "chat-msg-row user" + (c.pending ? " pending" : "");
          row.innerHTML =
            `<div class="chat-bubble user${c.pending ? " pending" : ""}">` +
            window.chatRenderUserMessageContent({ role: c.pending ? "pending_user" : "user", text: c.text }, 0) +
            `</div>`;
          box.appendChild(row);
          const bubble = row.querySelector(".chat-bubble");
          const span = row.querySelector(".chat-user-text");
          const cs = getComputedStyle(bubble);
          const contentW = Math.round((bubble.getBoundingClientRect().width - parseFloat(cs.paddingLeft) - parseFloat(cs.paddingRight)) * 10) / 10;
          const lines = lineTexts(span);
          const maxLineW = lines.reduce((m, l) => Math.max(m, l.w), 0);

          let selectionExact = true;
          if (!c.pending) {
            const sel = window.getSelection();
            sel.removeAllRanges();
            const range = document.createRange();
            range.selectNodeContents(span);
            sel.addRange(range);
            selectionExact = sel.toString() === c.text;
            sel.removeAllRanges();
          }

          results[c.id] = {
            contentW,
            maxLineW,
            gap: Math.round((contentW - maxLineW) * 10) / 10,
            lines: lines.map((l) => l.text),
            textExact: span.textContent === c.text,
            selectionExact,
          };
        }

        // Also test assistant markdown bubble
        const aRow = document.createElement("div");
        aRow.className = "chat-msg-row assistant";
        const aText = "我觉得这个事情真的太离谱了吧！！！！！！！";
        aRow.innerHTML = `<div class="chat-bubble assistant"><div class="chat-md">${window.chatRenderMarkdown(aText)}</div></div>`;
        box.appendChild(aRow);
        const aBubble = aRow.querySelector(".chat-bubble");
        const aMd = aRow.querySelector(".chat-md");
        const aCs = getComputedStyle(aBubble);
        const aContentW = Math.round((aBubble.getBoundingClientRect().width - parseFloat(aCs.paddingLeft) - parseFloat(aCs.paddingRight)) * 10) / 10;
        const aLines = lineTexts(aMd);
        const aMaxW = aLines.reduce((m, l) => Math.max(m, l.w), 0);
        results.assistant_punct = {
          contentW: aContentW,
          maxLineW: aMaxW,
          gap: Math.round((aContentW - aMaxW) * 10) / 10,
          lines: aLines.map((l) => l.text),
          textExact: aMd.textContent.trim() === aText,
        };

        return results;
      }, { isDark: dark });
    }

    const phone360 = await measureAt(360, 800, false);
    for (const key of ["orig_pending", "orig_sent", "q_run", "dot_run", "mix_run", "ellipsis_run", "dash_run", "assistant_punct"]) {
      const r = phone360[key];
      assert(r.textExact, `${key} textContent must match original`);
      if (r.selectionExact !== undefined) assert(r.selectionExact, `${key} selection copy must match original`);
      assert(r.gap <= 24, `${key} right gap at 360px should be <= 24px, got ${r.gap}px (lines=${JSON.stringify(r.lines)})`);
    }
    assert(
      phone360.orig_pending.lines[0].includes("进化了！"),
      `orig_pending line 1 should keep "进化了！" together, got ${JSON.stringify(phone360.orig_pending.lines)}`
    );
    assert(
      phone360.single_kinsoku.lines.length === 2 && phone360.single_kinsoku.lines[1] === "八！",
      `single_kinsoku must keep single "！" attached to "八", got ${JSON.stringify(phone360.single_kinsoku.lines)}`
    );

    const phone390Dark = await measureAt(390, 844, true);
    for (const key of ["orig_pending", "q_run", "dot_run", "mix_run", "ellipsis_run", "dash_run"]) {
      assert(phone390Dark[key].gap <= 24, `${key} right gap at 390px dark should be <= 24px, got ${phone390Dark[key].gap}px`);
    }

    const desktop = await measureAt(1280, 800, false);
    assert.strictEqual(desktop.orig_sent.lines.length, 1, "Desktop should keep short message on 1 line");
    assert(desktop.orig_sent.selectionExact, "Desktop selection copy must match original");

    assert.strictEqual(errors.length, 0, "Expected zero browser errors, got: " + errors.join("; "));
    console.log("PASS chat-punctuation-wrap.test.cjs", JSON.stringify({
      orig360: phone360.orig_pending,
      dot360: phone360.dot_run,
      kinsoku360: phone360.single_kinsoku,
      q390Dark: phone390Dark.q_run,
    }));
  } finally {
    await browser.close();
    server.close();
  }
})().catch((err) => {
  console.error(err);
  process.exit(1);
});
