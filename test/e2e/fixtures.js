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

// Copilot renders KaTeX with MathML. Consumer and Microsoft 365 Copilot share
// this markup: the reply div opens with a heading only screen readers see.
function copilotTurn() {
  return `
    <div data-testid="m365-chat-llm-web-ui-chat-message">
      <div data-testid="chatQuestion"><div data-testid="chatOutput">Solve ${math(TEX.inline)}</div></div>
      <div data-testid="copilot-message-div">
        <div data-testid="copilot-message-reply-div">
          <h5 class="fai-CopilotMessage__accessibleHeading">Copilot said:</h5>
          <div class="fai-CopilotMessage__content">
            <div data-testid="markdown-reply">
              <p>Given ${math(TEX.inline)}</p>
              <div>${math(TEX.quadratic, true)}</div>
            </div>
          </div>
        </div>
      </div>
    </div>`;
}

// NotebookLM renders KaTeX without MathML, keeps the TeX in data-math and
// leaves Angular's empty comment nodes between every element.
function notebookMath(tex, display = false) {
  const html = katex.renderToString(tex, {
    displayMode: display,
    output: "html",
    throwOnError: false,
  });
  return `<!----><bdi dir="ltr" class="math-element"><span data-math="${tex}">${html}</span></bdi><!---->`;
}

function notebookTurn() {
  return `
    <div class="chat-message-pair">
      <chat-message><div class="from-user-container"><mat-card-content class="message-content">
        <div class="message-text-content">Solve ${notebookMath(TEX.inline)}</div>
      </mat-card-content></div></chat-message>
      <chat-message><div class="to-user-container"><mat-card-content class="message-content">
        <thinking-chain-view>Reading your sources</thinking-chain-view>
        <div class="message-text-content" aria-live="polite"><element-list-renderer>
          <div class="paragraph heading1" role="heading" aria-level="1"><!----><span>Roots</span></div><!---->
          <div class="paragraph normal"><!----><span>Given </span>${notebookMath(TEX.inline)}<span> </span><b>holds</b><button class="citation-marker"><span>4</span></button></div><!---->
          <div class="paragraph normal"><!---->${notebookMath(TEX.quadratic, true)}</div><!---->
        </element-list-renderer></div>
      </mat-card-content></div></chat-message>
    </div>`;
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
            <p>Given ${math(`${TEX.inline}\n`)}</p>
            <div>${math(TEX.quadratic, true)}</div>
          </div>
        </div>`),
  },
  {
    // The reply spans the whole pane, the text sits in a centred column.
    name: "Gemini",
    url: "https://gemini.google.com/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <style>.markdown > * { max-width: 500px; margin-inline: auto }</style>
        <message-content>
          <div class="markdown">
            <p>Given ${math(TEX.inline)}</p>
            <div class="math-block">${math(TEX.quadratic, true)}</div>
          </div>
        </message-content>`),
  },
  {
    // Perplexity lays the reply container out inline around block children.
    name: "Perplexity",
    url: "https://www.perplexity.ai/session/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <style>.inline{display:inline}</style>
        <div class="prose dark:prose-invert inline" data-renderer="lm">
          <p>Given <span>${math(TEX.inline)}</span></p>
          <div>${math(TEX.quadratic, true)}</div>
        </div>`),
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
  {
    name: "Microsoft Copilot",
    url: "https://copilot.com/__kgpt_e2e__",
    container: () => pageHtml(copilotTurn()),
  },
  {
    name: "Microsoft Copilot (copilot.microsoft.com)",
    url: "https://copilot.microsoft.com/__kgpt_e2e__",
    container: () =>
      pageHtml(`
        <div data-content="user-message">Solve ${math(TEX.inline)}</div>
        <div data-content="ai-message">
          <p>Given ${math(TEX.inline)}</p>
          <div>${math(TEX.quadratic, true)}</div>
        </div>`),
  },
  {
    name: "Microsoft 365 Copilot",
    url: "https://m365.cloud.microsoft/chat/__kgpt_e2e__",
    container: () => pageHtml(copilotTurn()),
  },
  {
    name: "NotebookLM",
    url: "https://notebooklm.google.com/notebook/__kgpt_e2e__",
    container: () => pageHtml(notebookTurn()),
  },
  {
    name: "Gemini Notebook (notebook.google.com)",
    url: "https://notebook.google.com/notebook/__kgpt_e2e__",
    container: () => pageHtml(notebookTurn()),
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

// --- Extension state helpers ------------------------------------------------

async function extensionWorker(context) {
  return (
    context.serviceWorkers()[0] ||
    context.waitForEvent("serviceworker", { timeout: 15_000 })
  );
}

async function extensionUrl(context, file) {
  const worker = await extensionWorker(context);
  return new URL(file, worker.url()).href;
}

async function readStorage(context) {
  const worker = await extensionWorker(context);
  return worker.evaluate(() => chrome.storage.local.get(null));
}

async function seedStorage(context, values) {
  const worker = await extensionWorker(context);
  await worker.evaluate((v) => chrome.storage.local.set(v), values);
}

module.exports = {
  ROOT,
  PROVIDERS,
  TEX,
  expect,
  extensionUrl,
  math,
  open,
  pageHtml,
  readClipboard,
  readStorage,
  seedStorage,
  test,
};
