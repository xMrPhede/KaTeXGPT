# KaTeXGPT v1.6.0 - Chrome, Edge & Firefox Release Kit

Everything needed to publish **KaTeXGPT v1.6.0** on the **Chrome Web Store**, **Microsoft Edge Add-ons (Partner Center)** and **Firefox Add-ons (AMO)**. Target: mid-January, before the late-January to February peak.

## Files Ready to Upload

| Target | File | Purpose |
| :--- | :--- | :--- |
| **Chrome Web Store** | `dist/katexgpt-1.6.0-chrome.zip` | MV3 package (`background.service_worker`, 74-char name) |
| **Firefox AMO** | `dist/katexgpt-1.6.0-firefox.zip` | Signed/reviewable MV3 package (`background.scripts`, `gecko.id`, `strict_min_version: 140.0`, `data_collection_permissions: ["none"]`) |
| **Firefox AMO** | `store-assets/firefox/icon-128x128.png` | Store icon (`128x128` PNG) |
| **Microsoft Edge** | `dist/katexgpt-1.6.0-edge.zip` | MV3 package (`background.service_worker`, 40-char compliant name) |
| **Microsoft Edge** | `store-assets/edge/logo-300x300.png` | Required Store Logo (`300x300` PNG) |
| **Microsoft Edge** | `store-assets/edge/promo-small-440x280.png` | Small Promotional Tile (`440x280` PNG) |
| **Microsoft Edge** | `store-assets/edge/promo-large-1400x560.png` | Large Promotional Tile (`1400x560` PNG) |
| **All Stores** | `store-assets/screenshots/01-one-click-equation-copy.png` | Screenshot 1 (`1280x800` PNG) |
| **All Stores** | `store-assets/screenshots/02-copy-whole-reply.png` | Screenshot 2 (`1280x800` PNG) |
| **All Stores** | `store-assets/screenshots/03-popup-formats-and-time-saved.png` | Screenshot 3 (`1280x800` PNG) |
| **All Stores** | `store-assets/screenshots/04-supported-ai-platforms.png` | Screenshot 4 (`1280x800` PNG) |

---

## Before You Submit

### 1. New sites mean existing users must re-approve the extension

v1.6.0 adds five site matches (`copilot.com`, `copilot.microsoft.com`, `m365.cloud.microsoft`, `notebook.google.com`, `notebooklm.google.com`).

- **Chrome and Edge**: new site access [triggers a permission warning](https://developer.chrome.com/docs/extensions/develop/concepts/permission-warnings#update_permissions), and the browser disables the extension on update until the user accepts it. Expect a temporary dip in active users. Release by mid-January so it has settled before February, use a percentage rollout if the dashboard offers one, and say why in the release notes (copy below). Try the update first with Google's [Extension Update Testing Tool](https://github.com/GoogleChromeLabs/extension-update-testing-tool).
- **Firefox**: users who update are [not prompted for the new sites](https://extensionworkshop.com/documentation/develop/manifest-v3-migration-guide/#host-permissions), so Copilot and NotebookLM stay off until they allow them under `about:addons` > KaTeXGPT > Permissions. New installs get everything.

`copilot.com` and `notebook.google.com` are needed because Microsoft and Google now redirect the older addresses there (checked December 16, 2026).

### 2. Review links

`scripts/build.js` writes a `store-config.js` into each zip with that store's review link.

- **Chrome**: live.
- **Firefox**: uses the add-on ID (`katexgpt@federicogranata.it`), which AMO resolves to the listing once it is public. Nothing to paste.
- **Edge**: paste the product ID from the live listing URL into `EDGE_PRODUCT_ID`, then run `npm run build`. Until then the link opens an Edge Add-ons search for KaTeXGPT.

### 3. Check Copilot while signed in

A signed-in Copilot reply is the one thing not yet checked on the live site. On `copilot.com` (and `m365.cloud.microsoft` if you have a work account), ask for an equation, click it, use **Copy for Word** on the reply, and paste both into Word.

Checked on live pages in Microsoft Edge on December 16, 2026, each with a whole reply pasted into Word for Mac: ChatGPT, Claude, Gemini, DeepSeek, Perplexity and NotebookLM (now titled "Gemini Notebook").

**Edge blocks every extension on `copilot.microsoft.com`**, the address signed-out visitors get. KaTeXGPT cannot run there in Edge; it does run on `copilot.com` and `m365.cloud.microsoft`. Chrome has no such block. Expect support questions from Edge users about this.

### Release notes (all stores)

```text
New in 1.6.0
- Works on Microsoft Copilot, Microsoft 365 Copilot and NotebookLM. Your browser may ask you to approve these new sites.
- See how many equations you copied and how much time you saved in the toolbar popup.
- Fixed a missing space after inline equations when pasting a whole reply into Word.
- Fixed the "Copy for Word" button on ChatGPT, Gemini and Perplexity, where it was hidden or out of place.
- Copying keeps working in tabs that were open while the extension updated.
```

---

## 0. Chrome Web Store Submission

Portal: <https://chrome.google.com/webstore/devconsole>

### Step-by-Step Upload

1. Open the existing **KaTeXGPT** item (`maojnknofbadmhfkbllhpddhophjhblo`).
2. Under **Package**, click **Upload new package** and select `dist/katexgpt-1.6.0-chrome.zip`.
3. Under **Store listing**, update the description (same copy as Edge/AMO below) and upload the 4 refreshed `1280x800` screenshots from `store-assets/screenshots/`.
4. Under **Privacy practices**, confirm permissions justification (`activeTab`, `clipboardWrite`, `storage`, and site access limited to the 7 supported AI platforms) and verify the Privacy Policy URL (`https://github.com/xMrPhede/KaTeXGPT/blob/main/privacy-policy.html`).
5. Submit for review (optionally using a staged rollout percentage since v1.6.0 adds Copilot and NotebookLM host matches).

---

## 1. Firefox Add-ons (AMO) Submission

Portal: <https://addons.mozilla.org/developers/addon/submit/distribution>

### Step-by-Step Upload

1. Open the existing KaTeXGPT add-on and choose **Upload New Version** (for a first submission, select **On this site**).
2. Upload `dist/katexgpt-1.6.0-firefox.zip`.
3. Compatible platforms: **Firefox** (Desktop).
4. When asked **"Do You Need to Submit Source Code?"**, select **No** (all extension code is unminified plain JS, and `katex.min.js` is the unmodified official KaTeX v0.16.11 library; mention this in Notes to Reviewer below).
5. Fill in the listing details using the copy below.

### Listing Copy (AMO)

- **Name** *(40 / 45 chars max)*:
  `KaTeXGPT - AI to Word Equation Converter`

- **Add-on URL slug**:
  `katexgpt`

- **Summary** *(181 / 250 chars max)*:
  `Copy equations or entire replies from ChatGPT, Gemini, Claude, Copilot, NotebookLM, DeepSeek, and Perplexity into Microsoft Word, Google Docs (MathML), or LaTeX with a single click.`

- **Description**:
  ```text
  KaTeXGPT converts mathematical equations rendered on AI chat platforms into native, editable Microsoft Word equations (MathML) or clean LaTeX source with a single click.

  Supported AI Platforms:
  - ChatGPT (chatgpt.com, chat.openai.com)
  - Google Gemini (gemini.google.com)
  - Claude (claude.ai)
  - DeepSeek (chat.deepseek.com)
  - Perplexity (perplexity.ai)
  - Microsoft Copilot (copilot.com) and Microsoft 365 Copilot (m365.cloud.microsoft)
  - NotebookLM (notebook.google.com)

  Key Features:
  - One-Click Equation Copy: Hover over any equation and click to copy it directly as Word-ready MathML.
  - Copy Whole Replies for Word: Copy an entire AI response (headings, prose, inline math, and display equations together) ready to paste cleanly into Microsoft Word.
  - MathML & LaTeX Modes: Switch anytime from the extension popup between MathML (for Microsoft Word and Google Docs) and raw LaTeX (for Overleaf, Notion, and Markdown) with configurable delimiters ($...$, $$...$$, or \[...\]).
  - Time Saved: See how many equations you copied and roughly how long they would have taken to build by hand in Word.
  - 100% Local & Private: No tracking, no analytics, and no external servers. All conversions happen locally in your browser.
  - Free & Open Source: MIT licensed.
  ```

- **Categories**: `Other` (primary)
- **Tags**: `chatgpt`, `latex`, `mathml`, `word`, `katex`, `gemini`, `claude`, `copilot`, `notebooklm`, `equations`
- **License**: `MIT License`
- **Homepage**: `https://github.com/xMrPhede/KaTeXGPT`
- **Support Site**: `https://github.com/xMrPhede/KaTeXGPT/issues`
- **Support Email**: `info@federicogranata.it`

- **Privacy Policy** (paste into AMO Privacy Policy field):
  ```text
  KaTeXGPT does not collect, store on external servers, sell, or transmit any personal information, browsing history, or equation content.

  The extension stores only your local preferences (output format and LaTeX delimiter) and local usage counters (installation date, conversion count, math item count, estimated time saved, milestones) strictly inside the extension's local storage. No data is ever sent to any external server or third party.

  Contact: info@federicogranata.it
  ```

- **Notes to Reviewer**:
  ```text
  1. Third-party library: katex.min.js is the unmodified official KaTeX v0.16.11 release (https://github.com/KaTeX/KaTeX/releases/tag/v0.16.11).
  2. First-party code: content.js, background.js and settings.js are unminified plain JavaScript with no bundler or obfuscation. store-config.js is two values (store name and review link) written by scripts/build.js. confetti.js is the minified canvas-confetti library.
  3. Privacy / Data Collection: data_collection_permissions is set to ["none"]. The extension performs zero network requests and stores only user preferences (MathML vs LaTeX, delimiter choice) and local counters in browser storage. content.js reads four old counter keys from the page's localStorage once, to carry totals over from versions before 1.6.0.
  4. How to test:
     - Open any supported AI chat (e.g., https://chatgpt.com, https://gemini.google.com, https://claude.ai, https://chat.deepseek.com, https://perplexity.ai, https://copilot.com, or https://notebook.google.com).
     - Ask the AI to render any mathematical formula (e.g., "Write the Gaussian integral").
     - Hover over the rendered KaTeX equation to see the "Click to copy" tooltip, then click to copy native MathML to the clipboard (or use the "Copy for Word" button on the message).
     - Open the extension popup to switch between MathML and LaTeX output formats and see the local counters.
     - welcome.html opens once, on first install only. After 10 equations a dismissible message asks for a store review; later milestones link to Buy Me a Coffee.
  ```

---

## 2. Microsoft Edge Add-ons (Partner Center) Submission

Portal: <https://partner.microsoft.com/en-us/dashboard/microsoftedge/overview>

### Step-by-Step Upload

1. Open the existing KaTeXGPT listing and start an update (or click **Create new extension** if v1.5.1 never went live).
2. In **Packages**, upload `dist/katexgpt-1.6.0-edge.zip`.
   *(Note: Name and Short Description are pulled automatically from `manifest.json`.)*
3. In **Properties**, choose Category: **Productivity**, and enter the Website URL, Privacy Policy URL, and Support Contact below.
4. In **Store listings** (English), upload the Logo (`300x300`), Promo Tiles (`440x280`, `1400x560`), and all 4 Screenshots (`1280x800`), then paste the Detailed Description and Search Terms.
5. In **Availability**, select **Public** and **All markets**.
6. In **Notes for certification**, paste the certification notes below and click **Publish**.

### Listing Copy (Microsoft Edge Partner Center)

- **Extension Name** *(auto-read from manifest, 40 / 45 chars)*:
  `KaTeXGPT - AI to Word Equation Converter`

- **Short Description** *(auto-read from manifest, 105 / 132 chars)*:
  `Converts equations into Word-compatible format with a single click. Perfect for students and researchers!`

- **Detailed Description**:
  ```text
  KaTeXGPT makes copying mathematical equations from AI chats into Microsoft Word effortless.

  Stop dealing with broken formatting, raw LaTeX symbols, or screenshots. With KaTeXGPT, you can click any rendered math equation or copy an entire AI reply and paste it directly into Microsoft Word as fully editable native equations.

  SUPPORTED AI PLATFORMS
  - ChatGPT (chatgpt.com, chat.openai.com)
  - Google Gemini (gemini.google.com)
  - Claude (claude.ai)
  - DeepSeek (chat.deepseek.com)
  - Perplexity (perplexity.ai)
  - Microsoft Copilot (copilot.com) and Microsoft 365 Copilot (m365.cloud.microsoft)
  - NotebookLM (notebook.google.com)

  KEY FEATURES
  - One-Click Equation Copy: Hover over any KaTeX equation and click once to copy clean, Word-compatible MathML.
  - Copy Whole Replies for Word: Copy formatted text, headings, inline math, and display equations together in a single click.
  - Flexible Output Formats: Open the popup anytime to switch between MathML (for Microsoft Word & Google Docs) and raw LaTeX (for Overleaf, Notion, and Markdown) with $...$, $$...$$, or \[...\] delimiters.
  - Time Saved: See how many equations you copied and roughly how long they would have taken to build by hand in Word.
  - 100% Local & Private: No accounts, no tracking, and no external servers. Everything runs locally in your browser.
  - Free & Open Source: MIT licensed and actively maintained.
  ```

- **Category**: `Productivity`
- **Search Terms** *(7 max)*:
  `chatgpt equations`, `word mathml`, `latex converter`, `copilot math`, `notebooklm equations`, `gemini math`, `copy equations`
- **Website URL**: `https://github.com/xMrPhede/KaTeXGPT`
- **Privacy Policy URL**: `https://github.com/xMrPhede/KaTeXGPT/blob/main/privacy-policy.html`
  *(Tip: if you enable GitHub Pages on `main`, you can also use `https://xmrphede.github.io/KaTeXGPT/privacy-policy.html`.)*
- **Support Contact**: `info@federicogranata.it`

- **Notes for Certification**:
  ```text
  Permissions justification:
  - activeTab: Used to interact with math equations on the active supported AI chat tab.
  - clipboardWrite: Used to copy converted MathML or LaTeX equations to the user's clipboard on click.
  - storage: Used strictly to save the user's output format and LaTeX delimiter, plus local counters (equations copied, estimated time saved, milestones shown).
  - Site access: Limited to the supported AI chat sites listed above, where the equations are rendered.

  No personal data, browsing activity, or equation content is collected or transmitted to any server.

  How to test:
  1. Open any supported AI chat site (chatgpt.com, gemini.google.com, claude.ai, chat.deepseek.com, perplexity.ai, copilot.com, or notebook.google.com).
  2. Prompt the AI to display a mathematical formula (for example, "Write the quadratic formula").
  3. Hover over the rendered equation and click to copy it as Word-compatible MathML, then paste into Microsoft Word.
  4. Click the extension toolbar icon to toggle between MathML and LaTeX output modes.
  ```

---

## 3. Rebuilding for Future Releases

Whenever you bump `version` in `manifest.json`, `package.json` and `package-lock.json`:

```bash
npm run build   # Builds and validates Chrome, Edge, and Firefox zips in dist/
npm test        # Runs Playwright E2E test suite
npm run assets  # Regenerates store logos, promo tiles, and screenshots from the real popup
```
