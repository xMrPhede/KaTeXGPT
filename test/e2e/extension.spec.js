const base = require("@playwright/test");
const { chromium } = base;
const fs = require("fs");
const os = require("os");
const path = require("path");
const katex = require("../../katex.min.js");

const ROOT = path.resolve(__dirname, "../..");
const CFT =
  "/Users/main/Library/Caches/ms-playwright/chromium-1248/chrome-mac-arm64/Google Chrome for Testing.app/Contents/MacOS/Google Chrome for Testing";

function findCachedChromium() {
  const cacheDir = path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  if (!fs.existsSync(cacheDir)) return [];
  return fs
    .readdirSync(cacheDir)
    .filter((name) => /^chromium-\d+$/.test(name))
    .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]))
    .flatMap((dir) => [
      path.join(
        cacheDir,
        dir,
        "chrome-mac-arm64",
        "Google Chrome for Testing.app",
        "Contents",
        "MacOS",
        "Google Chrome for Testing"
      ),
      path.join(
        cacheDir,
        dir,
        "chrome-mac-x64",
        "Google Chrome for Testing.app",
        "Contents",
        "MacOS",
        "Google Chrome for Testing"
      ),
    ]);
}

function chromePath() {
  const candidates = [
    process.env.KGPT_CHROME,
    chromium.executablePath(),
    CFT,
    ...findCachedChromium(),
  ].filter(Boolean);
  const found = candidates.find((candidate) => fs.existsSync(candidate));
  if (!found) {
    throw new Error(
      "No Chrome for Testing binary found. Set KGPT_CHROME to a Chrome for Testing executable."
    );
  }
  return found;
}

const test = base.test.extend({
  context: async ({}, use) => {
    const profile = fs.mkdtempSync(path.join(os.tmpdir(), "kgpt-e2e-"));
    const context = await chromium.launchPersistentContext(profile, {
      headless: true,
      executablePath: chromePath(),
      args: [
        `--disable-extensions-except=${ROOT}`,
        `--load-extension=${ROOT}`,
        "--no-first-run",
        "--no-default-browser-check",
      ],
    });

    let worker = context.serviceWorkers()[0];
    if (!worker) {
      worker = await context.waitForEvent("serviceworker", {
        timeout: 15_000,
      });
    }
    base.expect(worker.url()).toContain("chrome-extension://");

    await use(context);

    await context.close();
    fs.rmSync(profile, { recursive: true, force: true });
  },
});

const { expect } = base;

const TEX = {
  quadratic: "x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}",
  inline: "x^2-5x+6=0",
};

function math(tex, display = false) {
  return katex.renderToString(tex, {
    displayMode: display,
    output: "htmlAndMathml",
    throwOnError: false,
  });
}

function pageHtml(container) {
  return `<!doctype html><html><head><meta charset="utf-8"></head><body>${container}</body></html>`;
}

const PROVIDERS = [
  {
    name: "ChatGPT 2026",
    url: "https://chatgpt.com/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <div data-markdown-text-style="assistant-message">
          <p>Given ${math(TEX.inline)}</p>
          <div class="Math-C48SKy" style="overflow:auto">${math(TEX.quadratic, true)}</div>
          <p>Done.</p>
        </div>`),
  },
  {
    name: "ChatGPT lightweight",
    url: "https://chatgpt.com/__kgpt_e2e_light__",
    container: () =>
      pageHtml(`
        <div data-message-role="assistant">
          <div data-assistant-markdown-root>
            <p>Given ${math(TEX.inline)}</p>
            <div>${math(TEX.quadratic, true)}</div>
          </div>
        </div>`),
  },
  {
    name: "ChatGPT classic",
    url: "https://chat.openai.com/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <div data-message-author-role="assistant">
          <div class="markdown">
            <p>Given ${math(TEX.inline)}</p>
            <div>${math(TEX.quadratic, true)}</div>
          </div>
        </div>`),
  },
  {
    name: "Claude",
    url: "https://claude.ai/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <div class="font-claude-response">
          <div class="prose">
            <p>Given ${math(TEX.inline)}</p>
            <div>${math(TEX.quadratic, true)}</div>
          </div>
        </div>`),
  },
  {
    name: "Gemini",
    url: "https://gemini.google.com/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <message-content>
          <div class="markdown">
            <p>Given ${math(TEX.inline)}</p>
            <div class="math-block">${math(TEX.quadratic, true)}</div>
          </div>
        </message-content>`),
  },
  {
    name: "DeepSeek",
    url: "https://chat.deepseek.com/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <div class="ds-message">
          <div class="ds-markdown ds-assistant-message-main-content">
            <p>Given ${math(TEX.inline)}</p>
            <div class="ds-markdown-math">${math(TEX.quadratic, true)}</div>
          </div>
        </div>`),
  },
];

async function open(page, provider) {
  const origin = new URL(provider.url).origin;
  await page.context().grantPermissions(
    ["clipboard-read", "clipboard-write"],
    { origin }
  );
  await page.route(provider.url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: provider.container(),
    })
  );
  await page.goto(provider.url);
  await expect(page.locator(".katex").first()).toBeVisible();
  await expect(page.locator(".kgpt-copy-message")).toHaveCount(1);
}

async function readClipboard(page) {
  return page.evaluate(async () => {
    const items = await navigator.clipboard.read();
    const result = {};
    for (const item of items) {
      for (const type of item.types) {
        result[type] = await (await item.getType(type)).text();
      }
    }
    return result;
  });
}

test("processes equations already present in every provider's DOM", async ({
  context,
}) => {
  for (const provider of PROVIDERS) {
    const page = await context.newPage();
    await open(page, provider);

    await expect(page.locator(".kgpt-processed")).toHaveCount(2);
    await expect(page.locator(".kgpt-copy-message")).toHaveText(
      "Copy for Word"
    );

    await page.close();
  }
});

test("copies a whole reply as Word-ready MathML HTML", async ({ context }) => {
  for (const provider of PROVIDERS) {
    const page = await context.newPage();
    await open(page, provider);

    await page.locator(".kgpt-message").hover();
    const button = page.locator(".kgpt-copy-message");
    await button.click();
    await expect(button).toHaveText("Copied!");

    const clipboard = await readClipboard(page);
    const html = clipboard["text/html"] || "";
    const text = clipboard["text/plain"] || "";

    expect((html.match(/<math/g) || []).length).toBe(2);
    expect(html).toContain('display="block"');
    expect(html).toContain("<mfrac>");
    expect(html).not.toContain("katex");
    expect(html).not.toContain("Copy for Word");
    expect(text).toContain("$$x=\\frac{-b\\pm\\sqrt{b^2-4ac}}{2a}$$");

    await page.close();
  }
});

test("copies a single equation as block MathML", async ({ context }) => {
  const page = await context.newPage();
  await open(page, PROVIDERS[0]);

  await page.locator(".katex-display .copyable-equation").first().click();

  await page.waitForFunction(async () => {
    try {
      const text = await navigator.clipboard.readText();
      return text.includes('<math') && text.includes("<mfrac>");
    } catch {
      return false;
    }
  });
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain(
    '<math xmlns="http://www.w3.org/1998/Math/MathML" display="block">'
  );
  expect(text).toContain("<mfrac>");

  await page.close();
});

test("the hover tooltip does not add horizontal overflow", async ({
  context,
}) => {
  const page = await context.newPage();
  await open(page, PROVIDERS[0]);

  const scroller = page.locator(".Math-C48SKy");
  const before = await scroller.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));

  await page.locator(".katex-display .copyable-equation").first().hover();

  const tooltip = page.locator(".kgpt-tooltip");
  await expect(tooltip).toHaveClass(/kgpt-tooltip-visible/);
  await expect(tooltip).toHaveText("Click to copy");

  const after = await scroller.evaluate((el) => ({
    scrollWidth: el.scrollWidth,
    clientWidth: el.clientWidth,
  }));
  // The fixture does not load the host site's KaTeX stylesheet, so the
  // baseline can already be wider than the scroller. What matters is that
  // showing the tooltip does not widen it further, which is what produced the
  // scrollbar in the reported ChatGPT layout.
  expect(after.scrollWidth).toBe(before.scrollWidth);

  const box = await tooltip.boundingBox();
  const viewport = await page.evaluate(() => ({
    width: innerWidth,
    height: innerHeight,
  }));
  expect(box.x).toBeGreaterThanOrEqual(0);
  expect(box.y).toBeGreaterThanOrEqual(0);
  expect(box.x + box.width).toBeLessThanOrEqual(viewport.width);
  expect(box.y + box.height).toBeLessThanOrEqual(viewport.height);

  await page.close();
});

test("DeepSeek only gets a message button on assistant markdown", async ({
  context,
}) => {
  const page = await context.newPage();
  await page.context().grantPermissions(
    ["clipboard-read", "clipboard-write"],
    { origin: "https://chat.deepseek.com" }
  );
  const url = "https://chat.deepseek.com/__kgpt_e2e_user__";
  await page.route(url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: pageHtml(`
        <div class="ds-message">
          <div class="ds-markdown">User asks ${math(TEX.inline)}</div>
        </div>
        <div class="ds-message">
          <div class="ds-markdown ds-assistant-message-main-content">
            Answer ${math(TEX.inline)}
          </div>
        </div>`),
    })
  );
  await page.goto(url);

  await expect(page.locator(".kgpt-copy-message")).toHaveCount(1);
  expect(
    await page.locator(".kgpt-copy-message").evaluate((el) =>
      el.parentElement.classList.contains("ds-assistant-message-main-content")
    )
  ).toBe(true);

  await page.close();
});

test("the ChatGPT lightweight selector only matches assistant replies", async ({
  context,
}) => {
  const page = await context.newPage();
  await page.context().grantPermissions(
    ["clipboard-read", "clipboard-write"],
    { origin: "https://chatgpt.com" }
  );
  const url = "https://chatgpt.com/__kgpt_e2e_light_user__";
  await page.route(url, (route) =>
    route.fulfill({
      status: 200,
      contentType: "text/html",
      body: pageHtml(`
        <div data-message-role="user">
          <div>User asks ${math(TEX.inline)}</div>
        </div>
        <div data-message-role="assistant">
          <div data-assistant-markdown-root>
            Answer ${math(TEX.inline)}
          </div>
        </div>`),
    })
  );
  await page.goto(url);

  await expect(page.locator(".kgpt-copy-message")).toHaveCount(1);

  await page.close();
});
