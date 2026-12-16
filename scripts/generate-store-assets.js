#!/usr/bin/env node
"use strict";

const { chromium } = require("@playwright/test");
const fs = require("fs");
const os = require("os");
const path = require("path");
const { pathToFileURL } = require("url");
const katex = require("../katex.min.js");

const ROOT = path.resolve(__dirname, "..");
const OUT = path.join(ROOT, "store-assets");
const EDGE_DIR = path.join(OUT, "edge");
const FIREFOX_DIR = path.join(OUT, "firefox");
const SHOTS_DIR = path.join(OUT, "screenshots");

const { version: VERSION } = require("../manifest.json");

const ICON_DATA_URI =
  "data:image/png;base64," +
  fs.readFileSync(path.join(ROOT, "icons/icon128.png")).toString("base64");

function findChrome() {
  const cacheDir = path.join(os.homedir(), "Library", "Caches", "ms-playwright");
  const candidates = [process.env.KGPT_CHROME, chromium.executablePath()];
  if (fs.existsSync(cacheDir)) {
    const dirs = fs
      .readdirSync(cacheDir)
      .filter((d) => /^chromium-\d+$/.test(d))
      .sort((a, b) => Number(b.split("-")[1]) - Number(a.split("-")[1]));
    for (const dir of dirs) {
      candidates.push(
        path.join(
          cacheDir,
          dir,
          "chrome-mac-arm64",
          "Google Chrome for Testing.app",
          "Contents",
          "MacOS",
          "Google Chrome for Testing"
        )
      );
    }
  }
  const found = candidates.find((p) => p && fs.existsSync(p));
  if (!found) throw new Error("No Chromium binary found.");
  return found;
}

function renderMath(tex, displayMode = false) {
  return katex.renderToString(tex, {
    displayMode,
    throwOnError: false,
    output: "mathml",
  });
}

const BASE_CSS = `
  * { box-sizing: border-box; margin: 0; padding: 0; }
  body {
    font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Helvetica, Arial, sans-serif;
    -webkit-font-smoothing: antialiased;
    overflow: hidden;
  }
  math {
    font-family: "STIX Two Math", "Cambria Math", "Times New Roman", serif;
    font-size: 1.15em;
  }
`;

function logo300Html() {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 300px; height: 300px;
      background: #000000;
      display: flex; align-items: center; justify-content: center;
    }
    img {
      width: 260px; height: 260px;
      image-rendering: -webkit-optimize-contrast;
      border-radius: 44px;
    }
  </style></head><body>
    <img src="${ICON_DATA_URI}" alt="KaTeXGPT">
  </body></html>`;
}

function promoSmallHtml() {
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 440px; height: 280px;
      background: linear-gradient(135deg, #0f172a 0%, #1e293b 55%, #1d4ed8 100%);
      color: #ffffff;
      padding: 26px 28px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 14px;
    }
    .logo {
      width: 54px; height: 54px;
      border-radius: 14px;
      box-shadow: 0 8px 20px rgba(0,0,0,0.35);
    }
    .brand {
      font-size: 24px;
      font-weight: 700;
      letter-spacing: -0.02em;
    }
    .tag {
      font-size: 12px;
      color: #93c5fd;
      font-weight: 600;
      margin-top: 2px;
    }
    .headline {
      font-size: 19px;
      font-weight: 600;
      line-height: 1.3;
      color: #f8fafc;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 6px;
    }
    .pill {
      font-size: 11px;
      font-weight: 600;
      padding: 4px 9px;
      border-radius: 999px;
      background: rgba(255,255,255,0.12);
      border: 1px solid rgba(255,255,255,0.18);
      color: #e2e8f0;
    }
  </style></head><body>
    <div class="top">
      <img class="logo" src="${ICON_DATA_URI}" alt="">
      <div>
        <div class="brand">KaTeXGPT</div>
        <div class="tag">MathML &amp; LaTeX Converter</div>
      </div>
    </div>
    <div class="headline">One-click AI equations into editable Microsoft Word math.</div>
    <div class="pills">
      <span class="pill">ChatGPT</span>
      <span class="pill">Gemini</span>
      <span class="pill">Claude</span>
      <span class="pill">Copilot</span>
      <span class="pill">NotebookLM</span>
      <span class="pill">DeepSeek</span>
      <span class="pill">Perplexity</span>
    </div>
  </body></html>`;
}

function promoLargeHtml() {
  const eq = renderMath(
    "\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}",
    true
  );
  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 1400px; height: 560px;
      background: radial-gradient(circle at 82% 24%, #2563eb 0%, #1e293b 48%, #090d16 100%);
      color: #ffffff;
      padding: 58px 72px;
      display: flex;
      align-items: center;
      justify-content: space-between;
      gap: 56px;
    }
    .left {
      flex: 1;
      max-width: 650px;
    }
    .brand-row {
      display: flex;
      align-items: center;
      gap: 16px;
      margin-bottom: 24px;
    }
    .logo {
      width: 64px; height: 64px;
      border-radius: 16px;
      box-shadow: 0 12px 30px rgba(0,0,0,0.4);
    }
    .brand-name {
      font-size: 28px;
      font-weight: 750;
      letter-spacing: -0.02em;
    }
    .badge {
      display: inline-block;
      margin-top: 4px;
      font-size: 13px;
      font-weight: 600;
      color: #93c5fd;
    }
    h1 {
      font-size: 46px;
      font-weight: 800;
      line-height: 1.12;
      letter-spacing: -0.03em;
      margin-bottom: 18px;
      text-wrap: balance;
    }
    p {
      font-size: 20px;
      line-height: 1.5;
      color: #cbd5e1;
      margin-bottom: 28px;
    }
    .pills {
      display: flex;
      flex-wrap: wrap;
      gap: 8px;
    }
    .pill {
      font-size: 13px;
      font-weight: 600;
      padding: 6px 11px;
      border-radius: 999px;
      background: rgba(255,255,255,0.1);
      border: 1px solid rgba(255,255,255,0.18);
      color: #f1f5f9;
    }
    .card {
      width: 540px;
      background: rgba(15, 23, 42, 0.88);
      border: 1px solid rgba(148, 163, 184, 0.28);
      border-radius: 22px;
      padding: 32px;
      box-shadow: 0 28px 60px rgba(0,0,0,0.45);
    }
    .card-header {
      display: flex;
      align-items: center;
      justify-content: space-between;
      margin-bottom: 22px;
      font-size: 13px;
      color: #94a3b8;
      font-weight: 600;
    }
    .dots {
      display: flex; gap: 7px;
    }
    .dot { width: 10px; height: 10px; border-radius: 50%; background: #475569; }
    .eq-box {
      position: relative;
      background: rgba(37, 99, 235, 0.16);
      border: 2px solid #60a5fa;
      border-radius: 14px;
      padding: 34px 24px;
      text-align: center;
      font-size: 28px;
      color: #ffffff;
      margin-bottom: 22px;
    }
    .tooltip {
      position: absolute;
      top: -16px;
      right: 18px;
      background: #2563eb;
      color: #fff;
      font-size: 13px;
      font-weight: 700;
      padding: 5px 12px;
      border-radius: 8px;
      box-shadow: 0 6px 16px rgba(37,99,235,0.45);
    }
    .word-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      background: rgba(34, 197, 94, 0.14);
      border: 1px solid rgba(74, 222, 128, 0.35);
      border-radius: 12px;
      padding: 14px 18px;
      color: #bbf7d0;
      font-size: 15px;
      font-weight: 600;
    }
  </style></head><body>
    <div class="left">
      <div class="brand-row">
        <img class="logo" src="${ICON_DATA_URI}" alt="">
        <div>
          <div class="brand-name">KaTeXGPT</div>
          <div class="badge">Free &bull; Open Source &bull; 100% Local</div>
        </div>
      </div>
      <h1>Copy AI Equations Straight into Word</h1>
      <p>Click any equation or copy an entire AI reply as editable Word MathML or clean LaTeX.</p>
      <div class="pills">
        <span class="pill">ChatGPT</span>
        <span class="pill">Gemini</span>
        <span class="pill">Claude</span>
        <span class="pill">Copilot</span>
        <span class="pill">NotebookLM</span>
        <span class="pill">DeepSeek</span>
        <span class="pill">Perplexity</span>
      </div>
    </div>
    <div class="card">
      <div class="card-header">
        <div class="dots"><span class="dot"></span><span class="dot"></span><span class="dot"></span></div>
        <span>AI Math Response</span>
      </div>
      <div class="eq-box">
        <div class="tooltip">Click to copy</div>
        ${eq}
      </div>
      <div class="word-bar">
        <span>Editable native equation in Microsoft Word</span>
        <span>&#10003; MathML</span>
      </div>
    </div>
  </body></html>`;
}

function screenshot1Html() {
  const eq1 = renderMath(
    "\\int_{-\\infty}^{\\infty} e^{-x^2}\\,dx = \\sqrt{\\pi}",
    true
  );
  const eq2 = renderMath(
    "\\nabla \\cdot \\mathbf{E} = \\frac{\\rho}{\\varepsilon_0}",
    true
  );
  const inlineEq = renderMath("f(x) = e^{-x^2}", false);

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 1280px; height: 800px;
      background: linear-gradient(145deg, #f8fafc 0%, #e2e8f0 100%);
      padding: 44px 56px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .title-group h1 {
      font-size: 34px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.025em;
    }
    .title-group p {
      font-size: 17px;
      color: #475569;
      margin-top: 6px;
    }
    .brand-chip {
      display: flex;
      align-items: center;
      gap: 10px;
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 999px;
      padding: 8px 16px 8px 10px;
      font-weight: 700;
      font-size: 15px;
      color: #0f172a;
      box-shadow: 0 4px 12px rgba(15,23,42,0.06);
    }
    .brand-chip img { width: 28px; height: 28px; border-radius: 7px; }
    .stage {
      display: grid;
      grid-template-columns: 1.2fr 0.8fr;
      gap: 28px;
      height: 590px;
    }
    .window {
      background: #ffffff;
      border: 1px solid #cbd5e1;
      border-radius: 18px;
      box-shadow: 0 20px 50px rgba(15,23,42,0.1);
      display: flex;
      flex-direction: column;
      overflow: hidden;
    }
    .win-bar {
      background: #f1f5f9;
      border-bottom: 1px solid #e2e8f0;
      padding: 13px 18px;
      display: flex;
      align-items: center;
      gap: 8px;
      font-size: 13px;
      font-weight: 600;
      color: #475569;
    }
    .dot { width: 11px; height: 11px; border-radius: 50%; }
    .d1 { background: #f87171; } .d2 { background: #fbbf24; } .d3 { background: #4ade80; }
    .url {
      margin-left: 10px;
      background: #ffffff;
      border: 1px solid #e2e8f0;
      border-radius: 6px;
      padding: 3px 12px;
      font-size: 12px;
      color: #64748b;
    }
    .chat-body {
      padding: 28px 34px;
      font-size: 16px;
      line-height: 1.65;
      color: #1e293b;
    }
    .chat-body p { margin-bottom: 18px; }
    .eq-hover {
      position: relative;
      background: rgba(37, 99, 235, 0.08);
      border: 2px solid #2563eb;
      border-radius: 12px;
      padding: 24px 20px;
      margin: 22px 0;
      text-align: center;
      font-size: 24px;
    }
    .tooltip {
      position: absolute;
      top: -36px;
      left: 50%;
      transform: translateX(-50%);
      background: #18181b;
      color: #ffffff;
      font-size: 13px;
      font-weight: 600;
      padding: 6px 12px;
      border-radius: 7px;
      box-shadow: 0 8px 18px rgba(0,0,0,0.22);
      white-space: nowrap;
    }
    .eq-plain {
      padding: 16px 20px;
      text-align: center;
      font-size: 22px;
      color: #334155;
    }
    .word-window .win-bar {
      background: #185abd;
      color: #ffffff;
      border-bottom: none;
    }
    .word-ribbon {
      background: #f3f6fb;
      border-bottom: 1px solid #dbe4f0;
      padding: 10px 18px;
      font-size: 12px;
      font-weight: 600;
      color: #185abd;
      display: flex;
      gap: 18px;
    }
    .word-page {
      flex: 1;
      background: #eef2f7;
      padding: 24px;
      display: flex;
      align-items: stretch;
    }
    .sheet {
      flex: 1;
      background: #ffffff;
      border: 1px solid #d5dce6;
      border-radius: 6px;
      padding: 28px;
      box-shadow: 0 4px 14px rgba(15,23,42,0.06);
      color: #1e293b;
      font-family: Georgia, "Times New Roman", serif;
    }
    .sheet h2 {
      font-family: -apple-system, sans-serif;
      font-size: 18px;
      color: #0f172a;
      margin-bottom: 14px;
    }
    .sheet p {
      font-size: 14.5px;
      line-height: 1.65;
      margin-bottom: 20px;
      color: #334155;
    }
    .word-eq {
      border: 1.5px dashed #185abd;
      background: #f0f6ff;
      border-radius: 8px;
      padding: 22px 14px;
      text-align: center;
      font-size: 24px;
      margin-bottom: 18px;
    }
    .word-pill {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      font-family: -apple-system, sans-serif;
      font-size: 12.5px;
      font-weight: 600;
      color: #15803d;
      background: #dcfce7;
      padding: 6px 12px;
      border-radius: 999px;
    }
  </style></head><body>
    <div class="header">
      <div class="title-group">
        <h1>Click Any Equation. Paste Directly into Word.</h1>
        <p>Hover to preview, click once to copy native Word MathML with zero formatting errors.</p>
      </div>
      <div class="brand-chip">
        <img src="${ICON_DATA_URI}" alt="">
        KaTeXGPT v${VERSION}
      </div>
    </div>
    <div class="stage">
      <div class="window">
        <div class="win-bar">
          <span class="dot d1"></span><span class="dot d2"></span><span class="dot d3"></span>
          <span class="url">chatgpt.com</span>
        </div>
        <div class="chat-body">
          <p>The Gaussian integral evaluates the area under the curve ${inlineEq} over the entire real line:</p>
          <div class="eq-hover">
            <div class="tooltip">Click to copy</div>
            ${eq1}
          </div>
          <p>Similarly, in electrostatics, Gauss's law in differential form relates the electric field to charge density:</p>
          <div class="eq-plain">${eq2}</div>
        </div>
      </div>
      <div class="window word-window">
        <div class="win-bar">Microsoft Word &bull; Thesis_Chapter2.docx</div>
        <div class="word-ribbon">
          <span>Home</span><span>Insert</span><span>Equation</span><span>Layout</span>
        </div>
        <div class="word-page">
          <div class="sheet">
            <h2>2.1 Gaussian Integral Result</h2>
            <p>Using standard polar coordinates substitution, we obtain the exact closed-form value:</p>
            <div class="word-eq">${eq1}</div>
            <span class="word-pill">&#10003; Fully editable Word equation</span>
          </div>
        </div>
      </div>
    </div>
  </body></html>`;
}

function screenshot2Html() {
  const inline1 = renderMath("A \\in \\mathbb{R}^{n \\times n}", false);
  const inline2 = renderMath("\\lambda_i", false);
  const block1 = renderMath(
    "A \\mathbf{v} = \\lambda \\mathbf{v}, \\quad \\det(A - \\lambda I) = 0",
    true
  );
  const block2 = renderMath(
    "\\sum_{i=1}^{n} \\lambda_i = \\operatorname{tr}(A), \\qquad \\prod_{i=1}^{n} \\lambda_i = \\det(A)",
    true
  );

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 1280px; height: 800px;
      background: linear-gradient(145deg, #0f172a 0%, #1e293b 100%);
      color: #f8fafc;
      padding: 44px 56px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .header {
      display: flex;
      align-items: center;
      justify-content: space-between;
    }
    .header h1 {
      font-size: 34px;
      font-weight: 800;
      letter-spacing: -0.025em;
    }
    .header p {
      font-size: 17px;
      color: #94a3b8;
      margin-top: 6px;
    }
    .card {
      background: #111827;
      border: 1px solid #334155;
      border-radius: 20px;
      padding: 36px 44px;
      box-shadow: 0 24px 60px rgba(0,0,0,0.4);
      height: 590px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .reply {
      font-size: 17px;
      line-height: 1.75;
      color: #e2e8f0;
    }
    .reply p { margin-bottom: 18px; }
    .math-block {
      background: rgba(255,255,255,0.04);
      border: 1px solid rgba(148,163,184,0.2);
      border-radius: 12px;
      padding: 20px;
      margin: 18px 0;
      text-align: center;
      font-size: 22px;
      color: #ffffff;
    }
    .action-bar {
      display: flex;
      align-items: center;
      justify-content: space-between;
      padding-top: 20px;
      border-top: 1px solid #1f2937;
    }
    .copy-word-btn {
      display: inline-flex;
      align-items: center;
      gap: 10px;
      background: #2563eb;
      color: #ffffff;
      font-size: 15px;
      font-weight: 700;
      padding: 12px 22px;
      border-radius: 10px;
      box-shadow: 0 10px 24px rgba(37, 99, 235, 0.4);
    }
    .hint {
      font-size: 14px;
      color: #94a3b8;
    }
  </style></head><body>
    <div class="header">
      <div>
        <h1>Copy Entire AI Replies with All Equations Intact</h1>
        <p>Preserve headings, paragraphs, inline math, and display equations in one click.</p>
      </div>
    </div>
    <div class="card">
      <div class="reply">
        <p>For any square matrix ${inline1}, an eigenvalue ${inline2} and its corresponding eigenvector satisfy the characteristic equation:</p>
        <div class="math-block">${block1}</div>
        <p>Two key invariants connect the eigenvalues directly to the trace and determinant of the matrix:</p>
        <div class="math-block">${block2}</div>
      </div>
      <div class="action-bar">
        <div class="copy-word-btn">Copy for Word</div>
        <div class="hint">Copies formatted text + native MathML equations together</div>
      </div>
    </div>
  </body></html>`;
}

// Screenshots the real popup.html, so the store listing always matches what
// ships. Only the extension APIs the popup reads are stubbed.
async function capturePopup(browser, { colorScheme, storage }) {
  const page = await browser.newPage({
    viewport: { width: 288, height: 600 },
    deviceScaleFactor: 2,
    colorScheme,
  });
  await page.addInitScript(
    ({ storage, version }) => {
      window.chrome = {
        runtime: { getManifest: () => ({ version }) },
        storage: {
          local: {
            get: (keys, done) =>
              done(Array.isArray(keys) ? storage : { ...keys, ...storage }),
          },
          onChanged: { addListener() {} },
        },
      };
    },
    { storage, version: VERSION }
  );
  await page.goto(pathToFileURL(path.join(ROOT, "popup.html")).href);
  const png = await page.locator("body").screenshot({ animations: "disabled" });
  await page.close();
  return `data:image/png;base64,${png.toString("base64")}`;
}

async function screenshot3Html(browser) {
  const stats = { totalCopies: 186, totalTimeSavedSeconds: 5040 };
  const lightPopup = await capturePopup(browser, {
    colorScheme: "light",
    storage: { ...stats, outputFormat: "mathml" },
  });
  const darkPopup = await capturePopup(browser, {
    colorScheme: "dark",
    storage: { ...stats, outputFormat: "latex", latexDelimiter: "dollar" },
  });

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 1280px; height: 800px;
      background: linear-gradient(135deg, #eff6ff 0%, #e0e7ff 50%, #f1f5f9 100%);
      padding: 40px 64px 36px;
      display: flex;
      flex-direction: column;
    }
    .top-title { text-align: center; }
    .top-title h1 {
      font-size: 36px;
      font-weight: 800;
      color: #0f172a;
      letter-spacing: -0.025em;
    }
    .top-title p {
      font-size: 18px;
      color: #475569;
      margin-top: 8px;
    }
    .showcase {
      display: flex;
      align-items: flex-start;
      justify-content: center;
      gap: 96px;
      margin-top: 26px;
    }
    .col {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 14px;
    }
    .col-label {
      font-size: 15px;
      font-weight: 650;
      color: #475569;
    }
    .col img {
      display: block;
      width: 300px;
      border-radius: 14px;
      box-shadow: 0 0 0 1px rgba(15,23,42,0.1), 0 24px 55px rgba(15,23,42,0.18);
    }
  </style></head><body>
    <div class="top-title">
      <h1>Switch Formats and See the Time You Save</h1>
      <p>Choose MathML or LaTeX, and watch the hours of retyping add up.</p>
    </div>
    <div class="showcase">
      <div class="col">
        <div class="col-label">MathML for Word &amp; Google Docs</div>
        <img src="${lightPopup}" alt="">
      </div>
      <div class="col">
        <div class="col-label">LaTeX for Overleaf, Notion &amp; Markdown</div>
        <img src="${darkPopup}" alt="">
      </div>
    </div>
  </body></html>`;
}

function screenshot4Html() {
  const platforms = [
    { name: "ChatGPT", host: "chatgpt.com", color: "#10a37f" },
    { name: "Google Gemini", host: "gemini.google.com", color: "#4285f4" },
    { name: "Claude", host: "claude.ai", color: "#d97757" },
    { name: "DeepSeek", host: "chat.deepseek.com", color: "#4d6bfe" },
    { name: "Perplexity", host: "perplexity.ai", color: "#20b8cd" },
    { name: "Microsoft Copilot", host: "copilot.com", color: "#0f6cbd" },
    { name: "Microsoft 365 Copilot", host: "m365.cloud.microsoft", color: "#8661c5" },
    { name: "NotebookLM", host: "notebook.google.com", color: "#fbbc04" },
  ];

  const cards = platforms
    .map(
      (p) => `
      <div class="p-card">
        <div class="p-dot" style="background:${p.color}"></div>
        <div class="p-name">${p.name}</div>
        <div class="p-host">${p.host}</div>
      </div>`
    )
    .join("");

  return `<!DOCTYPE html><html><head><meta charset="UTF-8"><style>
    ${BASE_CSS}
    body {
      width: 1280px; height: 800px;
      background: linear-gradient(135deg, #0b1120 0%, #172554 100%);
      color: #ffffff;
      padding: 56px 72px;
      display: flex;
      flex-direction: column;
      justify-content: space-between;
    }
    .top {
      display: flex;
      align-items: center;
      gap: 18px;
    }
    .top img { width: 58px; height: 58px; border-radius: 14px; }
    .top h1 {
      font-size: 40px;
      font-weight: 800;
      letter-spacing: -0.025em;
    }
    .subtitle {
      font-size: 20px;
      color: #cbd5e1;
      margin-top: 12px;
      max-width: 780px;
      text-wrap: balance;
    }
    .grid {
      display: grid;
      grid-template-columns: repeat(4, 1fr);
      gap: 18px;
    }
    .p-card {
      background: rgba(255,255,255,0.07);
      border: 1px solid rgba(255,255,255,0.14);
      border-radius: 16px;
      padding: 26px 20px;
      display: flex;
      flex-direction: column;
      gap: 10px;
    }
    .p-dot { width: 14px; height: 14px; border-radius: 50%; }
    .p-name { font-size: 19px; font-weight: 700; }
    .p-host { font-size: 13px; color: #94a3b8; font-family: ui-monospace, monospace; }
    .trust-row {
      display: grid;
      grid-template-columns: repeat(3, 1fr);
      gap: 20px;
    }
    .trust-card {
      background: rgba(15, 23, 42, 0.72);
      border: 1px solid rgba(148, 163, 184, 0.24);
      border-radius: 16px;
      padding: 24px 26px;
    }
    .trust-card h3 {
      font-size: 18px;
      font-weight: 700;
      margin-bottom: 8px;
      color: #93c5fd;
    }
    .trust-card p {
      font-size: 15px;
      line-height: 1.5;
      color: #cbd5e1;
    }
  </style></head><body>
    <div>
      <div class="top">
        <img src="${ICON_DATA_URI}" alt="">
        <h1>Works Across All Major AI Platforms</h1>
      </div>
      <div class="subtitle">Zero setup required. Install once and copy clean equations everywhere you study or write papers.</div>
    </div>
    <div class="grid">${cards}</div>
    <div class="trust-row">
      <div class="trust-card">
        <h3>100% Private &amp; Local</h3>
        <p>No tracking, no analytics, and no external servers. All conversions happen locally inside your browser.</p>
      </div>
      <div class="trust-card">
        <h3>Word, Docs &amp; Overleaf Ready</h3>
        <p>Outputs clean MathML for Microsoft Word and Google Docs, or raw LaTeX with custom delimiters.</p>
      </div>
      <div class="trust-card">
        <h3>Free &amp; Open Source</h3>
        <p>MIT-licensed and actively maintained for students, researchers, teachers, and engineers.</p>
      </div>
    </div>
  </body></html>`;
}

async function renderToPng(browser, html, width, height, outPath) {
  const page = await browser.newPage({
    viewport: { width, height },
    deviceScaleFactor: 1,
  });
  await page.setContent(html, { waitUntil: "load" });
  await page.screenshot({ path: outPath, type: "png" });
  await page.close();
  console.log(`Generated ${path.relative(ROOT, outPath)} (${width}x${height})`);
}

async function main() {
  fs.mkdirSync(EDGE_DIR, { recursive: true });
  fs.mkdirSync(FIREFOX_DIR, { recursive: true });
  fs.mkdirSync(SHOTS_DIR, { recursive: true });

  fs.copyFileSync(
    path.join(ROOT, "icons/icon128.png"),
    path.join(FIREFOX_DIR, "icon-128x128.png")
  );
  console.log("Copied store-assets/firefox/icon-128x128.png (128x128)");

  const browser = await chromium.launch({
    headless: true,
    executablePath: findChrome(),
  });

  try {
    await renderToPng(
      browser,
      logo300Html(),
      300,
      300,
      path.join(EDGE_DIR, "logo-300x300.png")
    );
    await renderToPng(
      browser,
      promoSmallHtml(),
      440,
      280,
      path.join(EDGE_DIR, "promo-small-440x280.png")
    );
    await renderToPng(
      browser,
      promoLargeHtml(),
      1400,
      560,
      path.join(EDGE_DIR, "promo-large-1400x560.png")
    );
    await renderToPng(
      browser,
      screenshot1Html(),
      1280,
      800,
      path.join(SHOTS_DIR, "01-one-click-equation-copy.png")
    );
    await renderToPng(
      browser,
      screenshot2Html(),
      1280,
      800,
      path.join(SHOTS_DIR, "02-copy-whole-reply.png")
    );
    await renderToPng(
      browser,
      await screenshot3Html(browser),
      1280,
      800,
      path.join(SHOTS_DIR, "03-popup-formats-and-time-saved.png")
    );
    await renderToPng(
      browser,
      screenshot4Html(),
      1280,
      800,
      path.join(SHOTS_DIR, "04-supported-ai-platforms.png")
    );
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
