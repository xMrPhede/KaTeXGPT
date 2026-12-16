# KaTeXGPT v1.5.1 - Firefox AMO & Microsoft Edge Add-ons Release Kit

Everything needed to publish **KaTeXGPT v1.5.1** on **Firefox Add-ons (AMO)** and **Microsoft Edge Add-ons (Partner Center)**.

## Files Ready to Upload

| Target | File | Purpose |
| :--- | :--- | :--- |
| **Firefox AMO** | `dist/katexgpt-1.5.1-firefox.zip` | Signed/reviewable MV3 package (`background.scripts`, `gecko.id`, `strict_min_version: 140.0`, `data_collection_permissions: ["none"]`) |
| **Firefox AMO** | `store-assets/firefox/icon-128x128.png` | Store icon (`128x128` PNG) |
| **Microsoft Edge** | `dist/katexgpt-1.5.1-edge.zip` | MV3 package (`background.service_worker`, 40-char compliant name) |
| **Microsoft Edge** | `store-assets/edge/logo-300x300.png` | Required Store Logo (`300x300` PNG) |
| **Microsoft Edge** | `store-assets/edge/promo-small-440x280.png` | Small Promotional Tile (`440x280` PNG) |
| **Microsoft Edge** | `store-assets/edge/promo-large-1400x560.png` | Large Promotional Tile (`1400x560` PNG) |
| **Both Stores** | `store-assets/screenshots/01-one-click-equation-copy.png` | Screenshot 1 (`1280x800` PNG) |
| **Both Stores** | `store-assets/screenshots/02-copy-whole-reply.png` | Screenshot 2 (`1280x800` PNG) |
| **Both Stores** | `store-assets/screenshots/03-popup-mathml-and-latex.png` | Screenshot 3 (`1280x800` PNG) |
| **Both Stores** | `store-assets/screenshots/04-five-ai-platforms.png` | Screenshot 4 (`1280x800` PNG) |

---

## 1. Firefox Add-ons (AMO) Submission

Portal: <https://addons.mozilla.org/developers/addon/submit/distribution>

### Step-by-Step Upload

1. Select **On this site** (listed on AMO).
2. Upload `dist/katexgpt-1.5.1-firefox.zip`.
3. Compatible platforms: **Firefox** (Desktop).
4. When asked **"Do You Need to Submit Source Code?"**, select **No** (all extension code is unminified plain JS, and `katex.min.js` is the unmodified official KaTeX v0.16.11 library; mention this in Notes to Reviewer below).
5. Fill in the listing details using the copy below.

### Listing Copy (AMO)

- **Name** *(40 / 45 chars max)*:
  `KaTeXGPT - AI to Word Equation Converter`

- **Add-on URL slug**:
  `katexgpt`

- **Summary** *(189 / 250 chars max)*:
  `Copy mathematical equations or entire replies from ChatGPT, Gemini, Claude, DeepSeek, and Perplexity directly into Microsoft Word, Google Docs (MathML), or LaTeX with a single click.`

- **Description**:
  ```text
  KaTeXGPT converts mathematical equations rendered on AI chat platforms into native, editable Microsoft Word equations (MathML) or clean LaTeX source with a single click.

  Supported AI Platforms:
  - ChatGPT (chatgpt.com, chat.openai.com)
  - Google Gemini (gemini.google.com)
  - Claude (claude.ai)
  - DeepSeek (chat.deepseek.com)
  - Perplexity (perplexity.ai)

  Key Features:
  - One-Click Equation Copy: Hover over any equation and click to copy it directly as Word-ready MathML.
  - Copy Whole Replies for Word: Copy an entire AI response (headings, prose, inline math, and display equations together) ready to paste cleanly into Microsoft Word.
  - MathML & LaTeX Modes: Switch anytime from the extension popup between MathML (for Microsoft Word and Google Docs) and raw LaTeX (for Overleaf, Notion, and Markdown) with configurable delimiters ($...$, $$...$$, or \[...\]).
  - 100% Local & Private: No tracking, no analytics, and no external servers. All conversions happen locally in your browser.
  - Free & Open Source: MIT licensed.
  ```

- **Categories**: `Other` (primary)
- **Tags**: `chatgpt`, `latex`, `mathml`, `word`, `katex`, `gemini`, `claude`, `deepseek`, `perplexity`, `equations`
- **License**: `MIT License`
- **Homepage**: `https://github.com/xMrPhede/KaTeXGPT`
- **Support Site**: `https://github.com/xMrPhede/KaTeXGPT/issues`
- **Support Email**: `info@federicogranata.it`

- **Privacy Policy** (paste into AMO Privacy Policy field):
  ```text
  KaTeXGPT does not collect, store on external servers, sell, or transmit any personal information, browsing history, or equation content.

  The extension stores only your local preferences (output format and LaTeX delimiter) and local usage counters (installation date, conversion count, milestones) strictly inside your browser's local storage. No data is ever sent to any external server or third party.

  Contact: info@federicogranata.it
  ```

- **Notes to Reviewer**:
  ```text
  1. Third-party library: katex.min.js is the unmodified official KaTeX v0.16.11 release (https://github.com/KaTeX/KaTeX/releases/tag/v0.16.11).
  2. First-party code: content.js, background.js, settings.js, and confetti.js are unminified plain JavaScript with no build step, bundler, or obfuscation.
  3. Privacy / Data Collection: data_collection_permissions is set to ["none"]. The extension performs zero network requests and stores only user preferences (MathML vs LaTeX, delimiter choice) and local counters in browser storage.
  4. How to test:
     - Open any supported AI chat (e.g., https://chatgpt.com, https://gemini.google.com, https://claude.ai, https://chat.deepseek.com, or https://perplexity.ai).
     - Ask the AI to render any mathematical formula (e.g., "Write the Gaussian integral").
     - Hover over the rendered KaTeX equation to see the "Click to copy" tooltip, then click to copy native MathML to the clipboard (or use the "Copy for Word" button on the message).
     - Open the extension popup to switch between MathML and LaTeX output formats.
  ```

---

## 2. Microsoft Edge Add-ons (Partner Center) Submission

Portal: <https://partner.microsoft.com/en-us/dashboard/microsoftedge/overview>

### Step-by-Step Upload

1. Click **Create new extension**.
2. In **Packages**, upload `dist/katexgpt-1.5.1-edge.zip`.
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

  KEY FEATURES
  - One-Click Equation Copy: Hover over any KaTeX equation and click once to copy clean, Word-compatible MathML.
  - Copy Whole Replies for Word: Copy formatted text, headings, inline math, and display equations together in a single click.
  - Flexible Output Formats: Open the popup anytime to switch between MathML (for Microsoft Word & Google Docs) and raw LaTeX (for Overleaf, Notion, and Markdown) with $...$, $$...$$, or \[...\] delimiters.
  - 100% Local & Private: No accounts, no tracking, and no external servers. Everything runs locally in your browser.
  - Free & Open Source: MIT licensed and actively maintained.
  ```

- **Category**: `Productivity`
- **Search Terms** *(7 max)*:
  `chatgpt equations`, `word mathml`, `latex converter`, `katex`, `gemini math`, `claude math`, `copy equations`
- **Website URL**: `https://github.com/xMrPhede/KaTeXGPT`
- **Privacy Policy URL**: `https://github.com/xMrPhede/KaTeXGPT/blob/main/privacy-policy.html`
  *(Tip: if you enable GitHub Pages on `main`, you can also use `https://xmrphede.github.io/KaTeXGPT/privacy-policy.html`.)*
- **Support Contact**: `info@federicogranata.it`

- **Notes for Certification**:
  ```text
  Permissions justification:
  - activeTab: Used to interact with math equations on the active supported AI chat tab.
  - clipboardWrite: Used to copy converted MathML or LaTeX equations to the user's clipboard on click.
  - storage: Used strictly to save the user's local output format preference (MathML or LaTeX) and LaTeX delimiter setting.

  No personal data, browsing activity, or equation content is collected or transmitted to any server.

  How to test:
  1. Open any supported AI chat site (chatgpt.com, gemini.google.com, claude.ai, chat.deepseek.com, or perplexity.ai).
  2. Prompt the AI to display a mathematical formula (for example, "Write the quadratic formula").
  3. Hover over the rendered equation and click to copy it as Word-compatible MathML, then paste into Microsoft Word.
  4. Click the extension toolbar icon to toggle between MathML and LaTeX output modes.
  ```

---

## 3. Rebuilding for Future Releases

Whenever you bump `version` in `manifest.json` and `package.json`:

```bash
npm run build   # Builds and validates Chrome, Edge, and Firefox zips in dist/
npm test        # Runs Playwright E2E test suite
npm run assets  # (Optional) Regenerates store logos, promo tiles, and screenshots
```
