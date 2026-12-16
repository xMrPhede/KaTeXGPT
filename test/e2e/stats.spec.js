const {
  PROVIDERS,
  TEX,
  expect,
  extensionUrl,
  math,
  open,
  pageHtml,
  readStorage,
  seedStorage,
  test,
} = require("./fixtures");

const CHATGPT = PROVIDERS.find((p) => p.name === "ChatGPT 2026");
const CLAUDE = PROVIDERS.find((p) => p.name === "Claude");
const DAY_MS = 24 * 60 * 60 * 1000;
const daysAgo = (days) => new Date(Date.now() - days * DAY_MS).toISOString();

// Hand-counted from the rendered MathML, with the documented averages of
// 5s per equation, 1s per leaf token and 3s per structural element:
//   x^2-5x+6=0         9 leaves, msup               ->  5 +  9 + 3 = 17s
//   quadratic formula  13 leaves, mfrac msqrt msup  ->  5 + 13 + 9 = 27s
const INLINE = { items: 10, seconds: 17 };
const QUADRATIC = { items: 16, seconds: 27 };

const inlineEquation = (page) =>
  page.locator("p .copyable-equation").first();

const modal = (page) => page.locator("#kgpt-milestone-popup");

async function copyInline(page) {
  await inlineEquation(page).click();
  await expect(page.locator(".kgpt-tooltip")).toHaveText("Copied!");
}

async function copyReply(page) {
  await page.locator("[data-kgpt-message]").hover();
  await page.locator(".kgpt-copy-message").click();
  await expect(page.locator(".kgpt-copy-message")).toHaveText("Copied!");
}

async function expectStats(context, expected) {
  await expect
    .poll(() => readStorage(context))
    .toMatchObject(expected);
}

// Resolves once the content script finished its start-up stats work.
async function statsReady(context, origin) {
  await expect
    .poll(async () => (await readStorage(context)).migratedOrigins || [])
    .toContain(origin);
}

// --- Counting and time saved -------------------------------------------------

test("a single MathML copy records one equation and its time saved", async ({
  context,
}) => {
  const page = await context.newPage();
  await open(page, CHATGPT);
  await copyInline(page);

  await expectStats(context, {
    totalCopies: 1,
    totalMathmlItems: INLINE.items,
    totalTimeSavedSeconds: INLINE.seconds,
  });
});

test("a whole-reply copy counts every equation in the reply", async ({
  context,
}) => {
  const page = await context.newPage();
  await open(page, CHATGPT);
  await copyReply(page);

  await expectStats(context, {
    totalCopies: 2,
    totalMathmlItems: INLINE.items + QUADRATIC.items,
    totalTimeSavedSeconds: INLINE.seconds + QUADRATIC.seconds,
  });
});

test("LaTeX mode measures the same equation the same way", async ({
  context,
}) => {
  await seedStorage(context, { outputFormat: "latex" });
  const notebook = PROVIDERS.find((p) => p.name === "NotebookLM");

  // Claude exposes <math>; NotebookLM only has the TeX source to go on.
  const claude = await context.newPage();
  await open(claude, CLAUDE);
  await copyInline(claude);
  await expectStats(context, {
    totalCopies: 1,
    totalTimeSavedSeconds: INLINE.seconds,
  });
  await claude.close();

  const page = await context.newPage();
  await open(page, notebook);
  await page.locator(".to-user-container .copyable-equation").first().click();
  await expectStats(context, {
    totalCopies: 2,
    totalMathmlItems: INLINE.items * 2,
    totalTimeSavedSeconds: INLINE.seconds * 2,
  });
});

test("LaTeX mode still estimates time for TeX that KaTeX cannot parse", async ({
  context,
}) => {
  await seedStorage(context, { outputFormat: "latex" });
  const page = await context.newPage();
  await open(page, {
    url: "https://claude.ai/__kgpt_e2e_bad_tex__",
    container: () =>
      pageHtml(`<div class="font-claude-response"><p>
        <span data-math="\\unknownmacro{x}^2 + 1"><span class="katex">x2+1</span></span>
      </p></div>`),
  });
  await copyInline(page);

  // \unknownmacro, x, 2, +, 1 and one superscript: 5 + 5 + 3.
  await expectStats(context, {
    totalCopies: 1,
    totalMathmlItems: 6,
    totalTimeSavedSeconds: 13,
  });
});

test("rapid copies are all counted", async ({ context }) => {
  const page = await context.newPage();
  await open(page, CHATGPT);
  for (let i = 0; i < 5; i++) await inlineEquation(page).click();

  await expectStats(context, {
    totalCopies: 5,
    totalTimeSavedSeconds: INLINE.seconds * 5,
  });
});

// --- Migration ---------------------------------------------------------------

function legacyStats(values) {
  return Object.fromEntries(
    Object.entries(values).map(([k, v]) => [
      k,
      typeof v === "string" ? v : JSON.stringify(v),
    ])
  );
}

async function openWithLegacy(context, provider, values) {
  const page = await context.newPage();
  await page.addInitScript((entries) => {
    for (const [k, v] of Object.entries(entries)) localStorage.setItem(k, v);
  }, legacyStats(values));
  await open(page, provider);
  await statsReady(context, new URL(provider.url).origin);
  return page;
}

test("legacy localStorage stats migrate once and merge across sites", async ({
  context,
}) => {
  const older = daysAgo(400);
  const newer = daysAgo(100);
  const chatgpt = await openWithLegacy(context, CHATGPT, {
    installDate: newer,
    totalCopies: 40,
    reachedDayMilestones: ["day-7", "day-30", "day-90"],
    reachedCopyMilestones: ["copy-10"],
  });
  await openWithLegacy(context, CLAUDE, {
    installDate: older,
    totalCopies: 20,
    reachedDayMilestones: ["day-7", "day-180", "day-365"],
    reachedCopyMilestones: ["copy-10"],
  });

  // Time saved was not tracked before 1.6, so old copies get a flat 20s each.
  const merged = {
    installDate: older,
    totalCopies: 60,
    totalTimeSavedSeconds: 60 * 20,
    reviewPrompted: false,
  };
  await expectStats(context, merged);
  const stats = await readStorage(context);
  expect([...stats.reachedDayMilestones].sort()).toEqual([
    "day-180",
    "day-30",
    "day-365",
    "day-7",
    "day-90",
  ]);
  // Already past 50, so that milestone must not fire retroactively.
  expect([...stats.reachedCopyMilestones].sort()).toEqual([
    "copy-10",
    "copy-50",
  ]);

  // Reloading must not add the old counters a second time.
  await chatgpt.reload();
  await expect(chatgpt.locator(".kgpt-copy-message")).toHaveCount(1);
  await copyInline(chatgpt);
  await expectStats(context, { totalCopies: 61 });
});

test("corrupt legacy stats do not break copying", async ({ context }) => {
  const page = await openWithLegacy(context, CHATGPT, {
    installDate: "not a date",
    totalCopies: "NaN",
    reachedDayMilestones: "{oops",
    reachedCopyMilestones: "null",
  });
  await copyInline(page);

  await expectStats(context, { totalCopies: 1 });
  const { installDate } = await readStorage(context);
  expect(Date.now() - Date.parse(installDate)).toBeLessThan(DAY_MS);
});

// --- Milestones --------------------------------------------------------------

test("day milestones wait for a copy instead of firing on page load", async ({
  context,
}) => {
  await seedStorage(context, {
    installDate: daysAgo(31),
    totalCopies: 4,
    totalTimeSavedSeconds: 103,
  });
  const page = await context.newPage();
  await open(page, CHATGPT);
  await statsReady(context, "https://chatgpt.com");
  await expect(modal(page)).toHaveCount(0);

  await copyInline(page);

  await expect(modal(page)).toBeVisible();
  await expect(modal(page)).toContainText("30 days");
  await expect(modal(page)).toContainText(
    "You've converted 5 equations and saved ~2 minutes!"
  );
  const stats = await readStorage(context);
  expect(stats.reachedDayMilestones).toEqual(["day-7", "day-30"]);

  // One milestone, one popup: the next copy stays quiet.
  await page.keyboard.press("Escape");
  await copyInline(page);
  await expectStats(context, { totalCopies: 6 });
  await expect(modal(page)).toHaveCount(0);
});

test("the 10th equation asks for a store review", async ({ context }) => {
  await seedStorage(context, { totalCopies: 9, totalTimeSavedSeconds: 163 });
  const page = await context.newPage();
  await open(page, CHATGPT);
  await copyInline(page);

  const popup = modal(page);
  await expect(popup).toContainText(
    "You've converted 10 equations and saved ~3 minutes!"
  );
  await expect(
    popup.getByRole("link", { name: "Leave a 5-star review" })
  ).toHaveAttribute(
    "href",
    "https://chromewebstore.google.com/detail/maojnknofbadmhfkbllhpddhophjhblo/reviews"
  );
  await expect(
    popup.getByRole("link", { name: "buy me a coffee" })
  ).toHaveAttribute("href", "https://www.buymeacoffee.com/xmrphede");
  await expectStats(context, { reviewPrompted: true });
});

test("later milestones show time saved and ask for a coffee", async ({
  context,
}) => {
  await seedStorage(context, {
    totalCopies: 49,
    totalTimeSavedSeconds: 1063,
    reviewPrompted: true,
    reachedCopyMilestones: ["copy-10"],
  });
  const page = await context.newPage();
  await open(page, CHATGPT);
  await copyInline(page);

  const popup = modal(page);
  await expect(popup).toContainText(
    "You've converted 50 equations and saved ~18 minutes!"
  );
  await expect(
    popup.getByRole("link", { name: "Buy me a coffee" })
  ).toHaveAttribute("href", "https://www.buymeacoffee.com/xmrphede");
  await expect(popup.getByRole("link", { name: /review/ })).toHaveCount(0);
  await expectStats(context, { reachedCopyMilestones: ["copy-10", "copy-50"] });
});

test("a reply that jumps past a milestone still triggers it", async ({
  context,
}) => {
  await seedStorage(context, {
    totalCopies: 149,
    totalTimeSavedSeconds: 5000,
    reviewPrompted: true,
    reachedCopyMilestones: ["copy-10", "copy-50"],
  });
  const page = await context.newPage();
  await open(page, CHATGPT);
  await copyReply(page);

  await expect(modal(page)).toContainText(
    "You've converted 151 equations and saved ~1 hour 24 minutes!"
  );
});

test("returning users past 10 equations get one review ask, not a backlog", async ({
  context,
}) => {
  const page = await openWithLegacy(context, CHATGPT, {
    installDate: daysAgo(400),
    totalCopies: 312,
    reachedDayMilestones: ["day-7"],
    reachedCopyMilestones: ["copy-10", "copy-50", "copy-100", "copy-300"],
  });
  await expect(modal(page)).toHaveCount(0);

  await copyInline(page);
  await expect(
    modal(page).getByRole("link", { name: "Leave a 5-star review" })
  ).toBeVisible();

  await page.keyboard.press("Escape");
  await copyInline(page);
  await expectStats(context, { totalCopies: 314 });
  await expect(modal(page)).toHaveCount(0);
});

test("the milestone popup closes on Escape, outside click and the button", async ({
  context,
}) => {
  const page = await context.newPage();
  const reopen = async () => {
    await seedStorage(context, { totalCopies: 9, reviewPrompted: false });
    await copyInline(page);
    await expect(modal(page)).toBeVisible();
  };
  await open(page, CHATGPT);
  // Chat sites bind Escape themselves and may swallow it.
  await page.evaluate(() =>
    document.addEventListener("keydown", (e) => e.preventDefault(), true)
  );

  await reopen();
  await page.keyboard.press("Escape");
  await expect(modal(page)).toHaveCount(0);

  await reopen();
  await modal(page).getByRole("heading").click();
  await expect(modal(page)).toBeVisible();
  await page.mouse.click(5, 5);
  await expect(modal(page)).toHaveCount(0);

  await reopen();
  await modal(page).getByRole("button", { name: "Maybe later" }).click();
  await expect(modal(page)).toHaveCount(0);
});

test("the milestone popup follows the system theme", async ({ context }) => {
  const page = await context.newPage();
  await open(page, CHATGPT);
  const background = async (colorScheme) => {
    await page.emulateMedia({ colorScheme });
    await seedStorage(context, { totalCopies: 9, reviewPrompted: false });
    await copyInline(page);
    const color = await page
      .locator("#kgpt-milestone-popup .kgpt-card")
      .evaluate((el) => getComputedStyle(el).backgroundColor);
    await page.keyboard.press("Escape");
    return color;
  };
  expect(await background("light")).toBe("rgb(255, 255, 255)");
  expect(await background("dark")).toBe("rgb(28, 28, 31)");
});

test("popup styles never touch the host page", async ({ context }) => {
  const page = await context.newPage();
  await open(page, {
    url: "https://chatgpt.com/__kgpt_e2e_css__",
    container: () =>
      pageHtml(`<div data-markdown-text-style="assistant-message">
        ${math(TEX.inline)}
        <span class="highlight">a</span><button class="close-btn">b</button>
        <a class="coffee-btn">c</a><a class="social-link">d</a>
        <span id="plain-span">a</span><button id="plain-button">b</button>
        <a id="plain-link">c</a></div>`),
  });
  const style = (selector) =>
    page.locator(selector).evaluate((el) => {
      const s = getComputedStyle(el);
      return [s.color, s.backgroundColor, s.fontWeight, s.padding, s.display];
    });
  expect(await style(".highlight")).toEqual(await style("#plain-span"));
  expect(await style(".close-btn")).toEqual(await style("#plain-button"));
  expect(await style(".coffee-btn")).toEqual(await style("#plain-link"));
  expect(await style(".social-link")).toEqual(await style("#plain-link"));
});

// --- Toolbar popup -----------------------------------------------------------

async function openPopup(context, stats) {
  if (stats) await seedStorage(context, stats);
  const page = await context.newPage();
  await page.goto(await extensionUrl(context, "popup.html"));
  return page;
}

test("the toolbar popup shows equations copied and time saved", async ({
  context,
}) => {
  const page = await openPopup(context, {
    totalCopies: 1284,
    totalTimeSavedSeconds: 5040,
  });
  await expect(page.locator("#stat-equations")).toHaveText("1,284");
  await expect(page.locator("#stat-time")).toHaveText("1h 24m");

  // It stays live while a chat tab keeps copying.
  for (const [seconds, label] of [
    [45, "45s"],
    [12 * 60 + 30, "12m"],
    [2 * 3600, "2h"],
  ]) {
    await seedStorage(context, { totalTimeSavedSeconds: seconds });
    await expect(page.locator("#stat-time")).toHaveText(label);
  }
});

test("the toolbar popup starts at zero and links to the store", async ({
  context,
}) => {
  const page = await openPopup(context);
  await expect(page.locator("#stat-equations")).toHaveText("0");
  await expect(page.locator("#stat-time")).toHaveText("0s");
  await expect(
    page.getByRole("link", { name: "Rate KaTeXGPT" })
  ).toHaveAttribute(
    "href",
    "https://chromewebstore.google.com/detail/maojnknofbadmhfkbllhpddhophjhblo/reviews"
  );
  // Chrome sizes the popup to the 288px body; nothing may stick out of it.
  await page.setViewportSize({ width: 288, height: 600 });
  expect(
    await page.evaluate(() => document.documentElement.scrollWidth)
  ).toBe(288);
});

// --- Onboarding --------------------------------------------------------------

test("installing opens the welcome page with the three core actions", async ({
  context,
}) => {
  const url = await extensionUrl(context, "welcome.html");
  await expect
    .poll(() => context.pages().filter((p) => p.url() === url).length)
    .toBe(1);
  const page = context.pages().find((p) => p.url() === url);
  await expect(page.getByRole("heading", { level: 2 })).toHaveText([
    "Click any equation",
    "Copy a whole reply",
    "Pick your format",
  ]);
});
