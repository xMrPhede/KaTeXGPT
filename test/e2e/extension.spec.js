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

    await expect(page.locator(".kgpt-message .kgpt-processed")).toHaveCount(2);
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

test("Copilot replies paste without the screen-reader heading or the question", async ({
  context,
}) => {
  const names = ["Microsoft Copilot", "Microsoft 365 Copilot"];
  for (const provider of PROVIDERS.filter((p) => names.includes(p.name))) {
    const page = await context.newPage();
    await open(page, provider);

    await page.locator(".kgpt-message").hover();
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

  await page.locator(".kgpt-message").hover();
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
