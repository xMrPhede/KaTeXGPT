const {
  PROVIDERS,
  TEX,
  expect,
  math,
  open,
  pageHtml,
  readClipboard,
  test,
} = require("./fixtures");

test("processes equations already present in every provider's DOM", async ({
  context,
}) => {
  for (const provider of PROVIDERS) {
    const page = await context.newPage();
    await open(page, provider);

    await expect(page.locator("[data-kgpt-message] .kgpt-processed")).toHaveCount(2);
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

    await page.locator("[data-kgpt-message]").hover();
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
    expect(text, provider.name).toContain("Given $x^2-5x+6=0$");

    await page.close();
  }
});

test("the message button sits at the top right of the reply's text", async ({
  context,
}) => {
  for (const provider of PROVIDERS) {
    const page = await context.newPage();
    await open(page, provider);

    const reply = page.locator("[data-kgpt-message]");
    const button = page.locator(".kgpt-copy-message");
    await reply.hover();
    await expect(button, provider.name).toHaveCSS("opacity", "0.95");

    const outer = await reply.boundingBox();
    const inner = await button.boundingBox();
    expect(inner.height, provider.name).toBeLessThan(40);
    expect(inner.x, provider.name).toBeGreaterThan(outer.x);
    expect(inner.y, provider.name).toBeCloseTo(outer.y, 0);
    const column = (await reply.locator("p").count())
      ? await reply.locator("p").first().boundingBox()
      : outer;
    expect(inner.x + inner.width, provider.name).toBeCloseTo(
      column.x + column.width,
      0
    );

    await page.close();
  }
});

// ChatGPT is a React app: when a reply finishes streaming React writes its own
// class attribute again, which drops any class the extension added.
test("the message button survives the page rewriting the reply's class", async ({
  context,
}) => {
  const page = await context.newPage();
  await open(page, PROVIDERS[0]);

  const reply = page.locator("[data-kgpt-message]");
  await reply.evaluate((el) => el.setAttribute("class", "host-class"));
  await reply.hover();

  const button = page.locator(".kgpt-copy-message");
  await expect(button).toHaveCSS("opacity", "0.95");
  const outer = await reply.boundingBox();
  const inner = await button.boundingBox();
  expect(inner.y).toBeCloseTo(outer.y, 0);

  await page.close();
});

// Gemini and NotebookLM forbid blob workers, so one created on load shows up as
// an error against the extension on every visit.
test("opening a page starts no web worker", async ({ context }) => {
  const page = await context.newPage();
  const workers = [];
  page.on("worker", (worker) => workers.push(worker.url()));
  await open(page, PROVIDERS[0]);
  expect(workers).toEqual([]);

  await page.close();
});

test("table cells stay apart in the plain-text copy", async ({ context }) => {
  const page = await context.newPage();
  await open(page, {
    url: "https://gemini.google.com/__kgpt_e2e_table__",
    container: () =>
      pageHtml(`
        <message-content><table>
          <thead><tr><th>Condition</th><th>Result</th></tr></thead>
          <tbody><tr><td>${math(TEX.inline)}</td><td>Two roots</td></tr></tbody>
        </table></message-content>`),
  });

  await page.locator("[data-kgpt-message]").hover();
  await page.locator(".kgpt-copy-message").click();
  await expect(page.locator(".kgpt-copy-message")).toHaveText("Copied!");

  const text = (await readClipboard(page))["text/plain"];
  expect(text).toMatch(/^\s*Condition\tResult$/m);
  expect(text).toMatch(/^\s*\$x\^2-5x\+6=0\$\tTwo roots$/m);

  await page.close();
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

test("Copilot replies paste without the screen-reader heading or the question", async ({
  context,
}) => {
  const names = ["Microsoft Copilot", "Microsoft 365 Copilot"];
  for (const provider of PROVIDERS.filter((p) => names.includes(p.name))) {
    const page = await context.newPage();
    await open(page, provider);

    await page.locator("[data-kgpt-message]").hover();
    await page.locator(".kgpt-copy-message").click();
    await expect(page.locator(".kgpt-copy-message")).toHaveText("Copied!");

    const clipboard = await readClipboard(page);
    for (const flavour of ["text/html", "text/plain"]) {
      expect(clipboard[flavour]).toContain("Given");
      expect(clipboard[flavour]).not.toContain("Copilot said");
      expect(clipboard[flavour]).not.toContain("Solve");
    }

    await page.close();
  }
});

test("NotebookLM replies paste without thoughts, citations or Angular comments", async ({
  context,
}) => {
  const page = await context.newPage();
  await open(
    page,
    PROVIDERS.find((p) => p.name === "NotebookLM")
  );

  await page.locator("[data-kgpt-message]").hover();
  await page.locator(".kgpt-copy-message").click();
  await expect(page.locator(".kgpt-copy-message")).toHaveText("Copied!");

  const clipboard = await readClipboard(page);
  expect(clipboard["text/html"]).toContain("holds");
  expect(clipboard["text/html"]).not.toContain("<!--");
  expect(clipboard["text/html"]).not.toContain("citation-marker");
  // The space after inline math must survive Word, so it has to be an NBSP.
  expect(clipboard["text/html"]).toMatch(
    /<\/math>(<[^>]+>)*(\u00a0|&nbsp;)(<[^>]+>)*holds/
  );
  // NotebookLM marks headings with ARIA only, which Word does not read.
  expect(clipboard["text/html"]).toMatch(/<h1[^>]*><span[^>]*>Roots<\/span><\/h1>/);
  for (const flavour of ["text/html", "text/plain"]) {
    expect(clipboard[flavour]).not.toContain("Reading your sources");
    expect(clipboard[flavour]).not.toContain("Solve");
  }

  await page.close();
});

test("NotebookLM equations copy as MathML from the data-math source", async ({
  context,
}) => {
  const page = await context.newPage();
  await open(
    page,
    PROVIDERS.find((p) => p.name === "NotebookLM")
  );

  await page.locator(".to-user-container .copyable-equation").first().click();
  await expect(page.locator(".kgpt-tooltip")).toHaveText("Copied!");
  const text = await page.evaluate(() => navigator.clipboard.readText());
  expect(text).toContain("<msup><mi>x</mi><mn>2</mn></msup>");

  await page.close();
});

// Stores update extensions while chats are open. The old content script stays
// on the page but loses access to every chrome.* API.
test("a tab left open during an extension update keeps copying", async ({
  context,
}) => {
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  await open(page, PROVIDERS[0]);

  const worker = context.serviceWorkers()[0];
  const closed = worker.waitForEvent("close");
  await worker.evaluate(() => chrome.runtime.reload()).catch(() => {});
  await closed;

  await page.locator(".katex-display .copyable-equation").click();
  await expect
    .poll(() => page.evaluate(() => navigator.clipboard.readText()))
    .toContain("<mfrac>");
  expect(errors).toEqual([]);

  await page.close();
});
