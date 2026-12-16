// Containers that wrap a single assistant reply, most specific first. The last
// two are generic markdown bodies used as a fallback when a provider changes
// its markup.
const MESSAGE_CONTAINERS = [
  '[data-message-author-role="assistant"]', // ChatGPT (classic)
  '[data-message-role="assistant"] [data-assistant-markdown-root]', // ChatGPT (lightweight)
  '[data-markdown-text-style="assistant-message"]', // ChatGPT (2026 UI)
  ".font-claude-response", // Claude
  "message-content", // Gemini
  ".ds-assistant-message-main-content", // DeepSeek
  '[data-testid="answer"]', // Perplexity
  '[data-testid="copilot-message-reply-div"]', // Microsoft Copilot and M365 Copilot
  '[data-testid="markdown-reply"]', // Microsoft Copilot, inner reply body
  '[data-content="ai-message"]', // Microsoft Copilot (older consumer UI)
  ".to-user-container .message-content", // NotebookLM
  ".to-user-container .message-text-content", // NotebookLM, inner reply body
  ".markdown",
  ".prose",
];

// --- Time saved -------------------------------------------------------------
//
// Estimates how long an equation takes to build by hand in Microsoft Word's
// Equation Editor, from the number of MathML items it is made of:
//
//   seconds = 5 per equation   (insert the equation, then leave it again)
//           + 1 per leaf       (type or pick one identifier, number, operator
//                               or text run)
//           + 3 per structure  (insert a fraction, root, script, matrix, matrix
//                               row or cell, and move the cursor through it)
//
// x^2-5x+6=0 is 9 leaves and 1 structure: 5 + 9 + 3 = 17 seconds.
const SECONDS_PER_EQUATION = 5;
const SECONDS_PER_LEAF = 1;
const SECONDS_PER_STRUCTURE = 3;
const LEAF_SELECTOR = "mi, mn, mo, mtext";
const STRUCTURE_SELECTOR =
  "mfrac, msqrt, mroot, msup, msub, msubsup, mmultiscripts, munder, mover, " +
  "munderover, mtable, mtr, mtd";

// Equations copied before 1.6 were counted but never measured. Returning users
// get this flat average for each one, close to a typical textbook equation.
const LEGACY_SECONDS_PER_EQUATION = 20;

// --- Milestones -------------------------------------------------------------

const REVIEW_MILESTONE = 10;
const COPY_MILESTONES = [50, 150, 350, 750, 1250, 2000, 3000, 5000];
const DAY_MILESTONES = [7, 30, 90, 180, 365, 500, 730, 1000, 1500];
const DAY_MS = 24 * 60 * 60 * 1000;
const COFFEE_URL = "https://www.buymeacoffee.com/xmrphede";
const BUG_REPORT_URL =
  "mailto:info@federicogranata.it?subject=Bug%20Report%20for%20KaTeXGPT";

const DEFAULT_STATS = {
  installDate: null,
  totalCopies: 0,
  totalMathmlItems: 0,
  totalTimeSavedSeconds: 0,
  reachedDayMilestones: [],
  reachedCopyMilestones: [],
  reviewPrompted: false,
  // Origins whose pre-1.6 localStorage counters are already merged in.
  migratedOrigins: [],
};

class KatexGPT {
  constructor() {
    console.log("🚀 KatexGPT Extension initialized");

    this.tooltip = null;
    this.feedbackTimer = null;
    // Stats updates run one at a time so quick successive copies all count.
    this.statsQueue = Promise.resolve();

    this.settings = {};
    this.watchSettings();
    this.initializeStats();
    this.createCopyTooltip();
    this.enableObserver();
  }

  // Kept in memory so copying still works in a tab that was open while the
  // store updated the extension, when chrome.* calls start to throw.
  watchSettings() {
    chrome.storage.local
      .get(["outputFormat", "latexDelimiter"])
      .then((saved) => (this.settings = { ...saved, ...this.settings }));
    chrome.storage.onChanged.addListener((changes, area) => {
      if (area !== "local") return;
      ["outputFormat", "latexDelimiter"].forEach((key) => {
        if (changes[key]) this.settings[key] = changes[key].newValue;
      });
    });
  }

  enableObserver() {
    const observer = new MutationObserver(() => {
      this.createCopyEquationButtons();
      this.addMessageCopyButtons();
    });

    observer.observe(document.body, {
      childList: true,
      subtree: true,
    });

    // Content restored from cache (or a fully server-rendered reply) can be in
    // the DOM before this script runs. Process it once instead of waiting for a
    // mutation that may never happen.
    this.createCopyEquationButtons();
    this.addMessageCopyButtons();
    console.log("Observer enabled");
  }

  // Helper: robust clipboard fallback
  copyToClipboard(textToCopy) {
    return navigator.clipboard
      .writeText(textToCopy)
      .catch(() => {
        try {
          const textarea = document.createElement("textarea");
          textarea.value = textToCopy;
          textarea.setAttribute("readonly", "");
          textarea.style.position = "fixed";
          textarea.style.top = "-1000px";
          document.body.appendChild(textarea);
          textarea.select();
          const ok = document.execCommand("copy");
          document.body.removeChild(textarea);
          if (!ok) {
            return Promise.reject(new Error("execCommand copy failed"));
          }
        } catch (e) {
          return Promise.reject(e);
        }
        return Promise.resolve();
      });
  }

  stripKatexSpan(htmlString) {
    if (!htmlString.includes("katex")) return htmlString;

    const parser = new DOMParser();
    const doc = parser.parseFromString(htmlString, "text/html");
    const math = doc.querySelector("math");

    if (math) {
      return new XMLSerializer().serializeToString(math);
    }
    return htmlString;
  }

  sanitizeMathMLForWord(mathMLString) {
    const parser = new DOMParser();
    const xmlDoc = parser.parseFromString(mathMLString, "application/xml");

    // Word doesn't support <semantics> or <annotation>, strip them
    const semanticsElements = xmlDoc.getElementsByTagName("semantics");
    for (let sem of Array.from(semanticsElements)) {
      // Move all children except <annotation> out of <semantics>
      const children = Array.from(sem.childNodes);
      children.forEach((child) => {
        if (
          child.nodeName !== "annotation" &&
          child.nodeName !== "annotation-xml"
        ) {
          sem.parentNode.insertBefore(child, sem);
        }
      });
      sem.parentNode.removeChild(sem);
    }

    // Remove any remaining standalone <annotation> elements
    const annotations = xmlDoc.querySelectorAll("annotation, annotation-xml");
    annotations.forEach((ann) => ann.parentNode?.removeChild(ann));

    // Attributes Word ignores. Verified against Word for Mac by pasting the
    // same equation with and without each one, so only attributes that change
    // nothing are listed here. Word DOES honour "accent"/"accentunder" (without
    // them \vec and \bar float off to one side instead of centering) and
    // "linethickness" (without it \binom gains a fraction bar), so those must
    // survive. Layout hints like "mathvariant", "columnalign" and "stretchy"
    // are kept for the same reason.
    const unsupportedAttrs = [
      "lspace", "rspace", "side", "minlabelspacing", "charalign", "charspacing",
      "longdivstyle", "actuarial", "linebreak", "lineleading",
      "linebreakstyle", "linebreakmultchar", "indentalign", "indentshift",
      "indenttarget", "indentalignfirst", "indentalignlast",
      "indentshiftfirst", "indentshiftlast",
    ];

    const allElements = xmlDoc.getElementsByTagName("*");
    for (let el of Array.from(allElements)) {
      unsupportedAttrs.forEach((attr) => el.removeAttribute(attr));
    }

    // Drop invisible control operators unless an invisible-times operator is
    // correctly placed in an <mrow>. KaTeX can emit controls inside fixed-arity
    // elements such as <msub>/<msup>, where they become an invalid extra child.
    const invisibleOps = ["\u2061", "\u2062", "\u2063", "\u2064"];

    // Replace prime entities (′, ″, ‴) with simple apostrophes
    const moElements = xmlDoc.getElementsByTagName("mo");
    for (let mo of Array.from(moElements)) {
      const content = mo.textContent.trim();
      if (
        invisibleOps.includes(content) &&
        !(content === "\u2062" && mo.parentNode?.nodeName === "mrow")
      ) {
        mo.parentNode?.removeChild(mo);
        continue;
      }
      if (
        content === "′" || content === "&#x2032;" || content === "&#8242;" ||
        content === "″" || content === "&#x2033;" || content === "&#8243;" ||
        content === "‴" || content === "&#x2034;" || content === "&#8244;" ||
        content === "'" || content === "&#x27;"
      ) {
        const primeCount =
          content === "″" || content === "&#x2033;" || content === "&#8243;"
            ? 2
            : content === "‴" || content === "&#x2034;" || content === "&#8244;"
              ? 3
              : 1;
        mo.textContent = "'".repeat(primeCount);
      }
    }

    // Non-breaking spaces are deliberately left alone. Word collapses ordinary
    // leading/trailing spaces inside <mtext>, so rewriting them turns
    // "\text{if } x \text{ then }" into "ifxthen".

    return new XMLSerializer().serializeToString(xmlDoc);
  }

  // A single viewport-level tooltip. It must not live inside the equation:
  // ChatGPT wraps display math in an overflow:auto container, so an absolutely
  // positioned pseudo-element adds a scrollbar and gets clipped at the edges.
  createCopyTooltip() {
    const tooltip = document.createElement("div");
    tooltip.className = "kgpt-tooltip";
    tooltip.setAttribute("role", "status");
    tooltip.setAttribute("aria-live", "polite");
    document.body.appendChild(tooltip);
    this.tooltip = tooltip;

    const findEquation = (target) =>
      target && target.closest ? target.closest(".copyable-equation") : null;

    document.addEventListener(
      "pointerover",
      (evt) => {
        const equation = findEquation(evt.target);
        if (equation) this.showCopyTooltip(equation);
      },
      true
    );

    document.addEventListener(
      "pointerout",
      (evt) => {
        const equation = findEquation(evt.target);
        if (!equation) return;
        if (evt.relatedTarget && equation.contains(evt.relatedTarget)) return;
        this.hideCopyTooltip();
      },
      true
    );

    window.addEventListener("scroll", () => this.hideCopyTooltip(), true);
    window.addEventListener("resize", () => this.hideCopyTooltip());
  }

  showCopyTooltip(equation, text = "Click to copy") {
    if (!this.tooltip) return;

    this.tooltip.textContent = text;
    this.tooltip.classList.add("kgpt-tooltip-visible");

    const rect = equation.getBoundingClientRect();
    const margin = 8;
    const gap = 6;
    const width = this.tooltip.offsetWidth;
    const height = this.tooltip.offsetHeight;

    let left = rect.right - width;
    left = Math.max(margin, Math.min(left, window.innerWidth - width - margin));

    let top = rect.top - height - gap;
    if (top < margin) top = rect.bottom + gap;
    top = Math.min(top, window.innerHeight - height - margin);

    this.tooltip.style.left = `${Math.round(left)}px`;
    this.tooltip.style.top = `${Math.round(top)}px`;
  }

  hideCopyTooltip() {
    if (!this.tooltip) return;
    this.tooltip.classList.remove("kgpt-tooltip-visible");
  }

  createCopyEquationButtons() {
    // Only select equations that haven't been processed yet
    const allCandidates = Array.from(
      document.querySelectorAll(
        ".katex:not(.kgpt-processed), .katex-display:not(.kgpt-processed), .katex-mathml:not(.kgpt-processed)"
      )
    );
    // Prefer binding to inner .katex if present; avoid double-binding .katex-display that contains a .katex child
    // Also ensure .katex-mathml is not already inside a .katex/.katex-display that we are handling
    const equations = allCandidates.filter((el) => {
      if (el.classList.contains("katex-display")) {
        return !el.querySelector(".katex");
      }
      if (el.classList.contains("katex-mathml")) {
        return !el.closest(".katex, .katex-display");
      }
      return true;
    });

    equations.forEach((equation) => {
      equation.style.cursor = "pointer";
      equation.classList.add("kgpt-processed");
      equation.classList.add("copyable-equation");

      // Capture-phase listener to bypass site-level stopPropagation
      equation.addEventListener(
        "click",
        (evt) => {
          // Do not interfere with text selection drags
          if (window.getSelection && String(window.getSelection())) return;

          if (this.settings.outputFormat === "latex") {
            this.handleLatexCopy(equation, this.settings.latexDelimiter);
          } else {
            this.handleMathmlCopy(equation);
          }
        },
        true
      );
    });
  }

  getTexSource(equation) {
    // 1) Standard KaTeX semantics annotation location
    const katexMathml =
      equation.querySelector(".katex-mathml") ||
      equation.closest(".katex, .katex-display")?.querySelector(".katex-mathml");

    if (katexMathml) {
      const annotation = katexMathml.querySelector(
        'annotation[encoding="application/x-tex"]'
      );
      // Claude ends inline TeX with a newline, which would split "$...$" in two.
      const tex = annotation?.textContent.trim();
      if (tex) return tex;
    }

    // 2) Common fallbacks used by hosts
    const ariaTex =
      equation.getAttribute("aria-label") ||
      (equation.closest(".katex-display, .katex") &&
        equation
          .closest(".katex-display, .katex")
          .getAttribute("aria-label"));

    // ChatGPT renders KaTeX with output:"html" (no <math>, no <annotation>) and
    // keeps the original TeX in data-math-source on the wrapper.
    const dataTexEl =
      equation.closest(
        '*[data-math-source], *[data-tex], *[data-latex], *[data-math], *[data-equation], *[data-original], *[data-original-tex], *[data-source]'
      ) || equation;

    const dataTex =
      dataTexEl?.getAttribute("data-math-source") ||
      dataTexEl?.getAttribute("data-tex") ||
      dataTexEl?.getAttribute("data-latex") ||
      dataTexEl?.getAttribute("data-math") ||
      dataTexEl?.getAttribute("data-equation") ||
      dataTexEl?.getAttribute("data-original-tex") ||
      dataTexEl?.getAttribute("data-original") ||
      dataTexEl?.getAttribute("data-source") ||
      equation.dataset?.tex;

    const scriptTex =
      (equation.closest(".katex-display, .katex") &&
        equation
          .closest(".katex-display, .katex")
          .querySelector('script[type="math/tex"], script[type="math/latex"]')
          ?.textContent) ||
      null;

    // Explicit source attributes beat aria-label: some hosts put spoken text
    // ("T sub O S") in aria-label rather than TeX.
    return (dataTex || ariaTex || scriptTex || "").trim() || null;
  }

  handleLatexCopy(equation, delimiter) {
    const latex = this.getTexSource(equation);

    if (latex) {
      const formattedLatex = this.formatLatexForCopy(latex, delimiter);

      console.log("📋 Copying LaTeX to clipboard:", formattedLatex);
      this.copyToClipboard(formattedLatex)
        .then(() => {
          console.log("✅ LaTeX copied to clipboard");
          this.recordCopy([this.measureEquation(equation, latex)]);
          this.showCopyFeedback(equation);
        })
        .catch((err) => {
          console.error("❌ Failed to copy LaTeX:", err);
        });
    } else {
      // Try to recover via heuristic if direct source failed
      const recoveredTex = this.extractTexFromKatexHtml(equation);
      if (recoveredTex) {
        const formattedLatex = this.formatLatexForCopy(recoveredTex, delimiter);
        console.log("📋 Copying recovered LaTeX to clipboard:", formattedLatex);
        this.copyToClipboard(formattedLatex)
          .then(() => {
            console.log("✅ Recovered LaTeX copied");
            this.recordCopy([this.measureEquation(equation, recoveredTex)]);
            this.showCopyFeedback(equation);
          })
          .catch((err) => {
            console.error("❌ Failed to copy LaTeX:", err);
          });
      } else {
        console.warn("LaTeX source not found, falling back to MathML");
        // Fallback to MathML if explicit LaTeX request fails completely
        this.handleMathmlCopy(equation);
      }
    }
  }

  formatLatexForCopy(latex, delimiter) {
    const source = latex
      .trim()
      .replace(/^\$\$([\s\S]*)\$\$$/, "$1")
      .replace(/^\\\[([\s\S]*)\\\]$/, "$1")
      .replace(/^\$([\s\S]*)\$$/, "$1")
      .trim()
      .replace(/\s*\n\s*/g, " ")
      .replace(/\\frac\s*(\d)\s*(\d)/g, "\\frac{$1}{$2}");

    if (delimiter === "brackets") return `\\[${source}\\]`;
    if (delimiter === "doubledollar") return `$$${source}$$`;
    return `$${source}$`;
  }

  extractTexFromKatexHtml(root) {
    const container =
      root.querySelector(".katex-html") ||
      (root.closest(".katex-display, .katex") &&
        root
          .closest(".katex-display, .katex")
          .querySelector(".katex-html"));
    if (!container) return null;
    const structuralPattern =
      /(katex-html|base|strut|pstrut|vlist|vlist-t|vlist-r|sizing)/;
    const tokenPattern =
      /(mord|mop|mbin|mrel|mpunct|mopen|mclose|text|mspace)/;
    const harvest = (node) => {
      if (node.nodeType === Node.TEXT_NODE) {
        return node.nodeValue || "";
      }
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const el = node;
      // KaTeX draws radicals and stretchy delimiters with SVG, where className
      // is an SVGAnimatedString rather than a string.
      const cls = el.getAttribute("class") || "";
      if (structuralPattern.test(cls)) {
        return Array.from(el.childNodes).map(harvest).join("");
      }
      if (cls.includes("msupsub")) {
        // KaTeX stacks scripts in a vlist. `top` is negative and more negative
        // means higher on the page, so the topmost row is the superscript and
        // the bottom row is the subscript. With a single row, KaTeX only emits
        // the extra `vlist-t2` baseline row when the script hangs below the
        // baseline, i.e. when it is a subscript.
        const rows = Array.from(el.querySelectorAll(".vlist > span"))
          .filter((s) => s.style.top)
          .map((s) => ({ top: parseFloat(s.style.top), text: harvest(s).trim() }))
          .filter((r) => r.text && !Number.isNaN(r.top))
          .sort((a, b) => a.top - b.top);

        if (!rows.length) return "";
        if (rows.length === 1) {
          const isSub = !!el.querySelector(".vlist-t2");
          return `${isSub ? "_" : "^"}{${rows[0].text}}`;
        }
        return `_{${rows[rows.length - 1].text}}^{${rows[0].text}}`;
      }
      if (tokenPattern.test(cls)) {
        // Keep spacing around relation/binary operators
        let content = Array.from(el.childNodes).map(harvest).join("");
        if (cls.includes("mrel") || cls.includes("mbin")) {
          content = ` ${content.trim()} `;
        }
        return content;
      }
      return Array.from(el.childNodes).map(harvest).join("");
    };
    let tex = harvest(container);
    tex = tex.replace(/\s+/g, " ").replace(/−/g, "-").trim();
    return tex || null;
  }

  // Locates the <math> element for a rendered equation. Providers nest it
  // differently, so check the node itself, its KaTeX container, then siblings.
  findMathElement(equation) {
    if (equation.tagName && equation.tagName.toLowerCase() === "math") {
      return equation;
    }
    const container = equation.closest(".katex, .katex-display");
    const inside =
      equation.querySelector("math") ||
      container?.querySelector("math") ||
      equation.querySelector(".katex-mathml")?.querySelector("math") ||
      container?.querySelector(".katex-mathml")?.querySelector("math");
    if (inside) return inside;

    // Last resort: a sibling <math>. Only trust it when the parent holds
    // exactly one, otherwise a neighbouring equation would be copied instead.
    const siblings = equation.parentElement?.querySelectorAll("math");
    return siblings && siblings.length === 1 ? siblings[0] : null;
  }

  optimizeFencedMrows(xmlDoc) {
    const mathNS = "http://www.w3.org/1998/Math/MathML";
    const mrowElements = Array.from(xmlDoc.getElementsByTagName("mrow"));

    mrowElements.forEach((mrow) => {
      const elementChildren = Array.from(mrow.childNodes).filter(
        (node) => node.nodeType === Node.ELEMENT_NODE
      );

      if (
        elementChildren.length > 0 &&
        elementChildren[0].nodeName === "mo" &&
        elementChildren[0].getAttribute("fence") === "true"
      ) {
        // This is a fenced mrow.
        // 1. Replace comma operators <mo>,</mo> with <mtext>, </mtext> so
        //    Word puts a space after the separator.
        // 2. Remove empty <mtext>
        //
        // Identifiers are deliberately left as <mi>: rewriting them to
        // <mtext> makes Word render variables upright, so "f(x, y)" comes
        // out in body text style instead of math italic.
        const newChildren = [];

        elementChildren.forEach((child) => {
          if (child.nodeName === "mo" && child.textContent.trim() === ",") {
            const mtext = xmlDoc.createElementNS(mathNS, "mtext");
            // NBSP, not a plain space: Word collapses a trailing ordinary
            // space in <mtext> and the separator loses its gap.
            mtext.textContent = ",\u00a0";
            newChildren.push(mtext);
          } else if (child.nodeName === "mtext") {
            if (child.textContent.trim().length > 0) {
              newChildren.push(child);
            }
          } else {
            newChildren.push(child);
          }
        });

        while (mrow.firstChild) {
          mrow.removeChild(mrow.firstChild);
        }
        newChildren.forEach((child) => mrow.appendChild(child));
      }
    });
  }

  addInvisibleTimes(xmlDoc) {
    const mathNS = "http://www.w3.org/1998/Math/MathML";
    const scripted = new Set([
      "msub", "msup", "msubsup", "mover", "munder", "munderover",
    ]);
    const fixedArity = new Set([
      ...scripted, "mfrac", "mroot",
    ]);
    const isFactor = (node) => {
      if (node.nodeName === "mi" || node.nodeName === "mn") return true;
      if (["mfrac", "msqrt", "mroot", "mtable"].includes(node.nodeName)) return true;
      if (
        node.nodeName === "mrow" &&
        Array.from(node.children).some((child) => child.nodeName === "mtable")
      ) return true;
      if (!scripted.has(node.nodeName)) return false;
      const base = Array.from(node.childNodes).find(
        (child) => child.nodeType === Node.ELEMENT_NODE
      );
      return base ? isFactor(base) : false;
    };

    Array.from(xmlDoc.getElementsByTagName("mrow")).forEach((mrow) => {
      if (fixedArity.has(mrow.parentNode?.nodeName)) return;
      const children = Array.from(mrow.childNodes).filter(
        (node) => node.nodeType === Node.ELEMENT_NODE
      );

      for (let i = 1; i < children.length; i++) {
        const left = children[i - 1];
        const right = children[i];
        if (!isFactor(left) || !isFactor(right)) continue;
        if (
          left.nodeName === "mi" && right.nodeName === "mi" &&
          left.getAttribute("mathvariant") === "normal" &&
          right.getAttribute("mathvariant") === "normal"
        ) continue;
        const times = xmlDoc.createElementNS(mathNS, "mo");
        times.textContent = "\u2062";
        mrow.insertBefore(times, right);
      }
    });
  }

  groupDelimitedComponents(xmlDoc) {
    const mathNS = "http://www.w3.org/1998/Math/MathML";
    const opening = "([{";
    const closing = ")]}";
    const rows = Array.from(xmlDoc.getElementsByTagName("mrow"));

    for (let rowIndex = 0; rowIndex < rows.length; rowIndex++) {
      const mrow = rows[rowIndex];
      const children = Array.from(mrow.childNodes).filter(
        (node) => node.nodeType === Node.ELEMENT_NODE
      );
      let depth = 0;
      let start = 0;
      let sawComma = false;
      const groupUntil = (end) => {
        const component = children.slice(start, end);
        if (component.length > 1) {
          const group = xmlDoc.createElementNS(mathNS, "mrow");
          mrow.insertBefore(group, component[0]);
          component.forEach((child) => group.appendChild(child));
          rows.push(group);
        }
        start = end + 1;
      };

      children.forEach((child, index) => {
        const value = child.textContent.trim();
        if (child.nodeName === "mo" && opening.includes(value)) {
          if (depth++ === 0) {
            start = index + 1;
            sawComma = false;
          }
        } else if (child.nodeName === "mo" && closing.includes(value)) {
          if (depth === 1 && sawComma) groupUntil(index);
          if (depth > 0) depth--;
        } else if (
          depth === 1 &&
          ((child.nodeName === "mo" && value === ",") ||
            (child.nodeName === "mtext" && value.startsWith(",")))
        ) {
          sawComma = true;
          groupUntil(index);
        }
      });
    }
  }

  flattenTaggedEquationTables(xmlDoc) {
    const mathNS = "http://www.w3.org/1998/Math/MathML";

    Array.from(xmlDoc.getElementsByTagName("mtable")).forEach((table) => {
      if (table.getAttribute("width") !== "100%") return;
      const rows = Array.from(table.children).filter((child) => child.nodeName === "mtr");
      const cells = rows.length === 1
        ? Array.from(rows[0].children).filter((child) => child.nodeName === "mtd")
        : [];
      if (
        cells.length !== 4 ||
        cells[0].textContent.trim() ||
        cells[2].textContent.trim()
      ) return;

      const equation = cells[1].firstElementChild;
      const tag = cells[3].firstElementChild;
      if (!equation || tag?.nodeName !== "mtext" || !tag.textContent.trim()) return;

      const flat = xmlDoc.createElementNS(mathNS, "mrow");
      flat.appendChild(equation);
      tag.textContent = "#" + tag.textContent.trim();
      flat.appendChild(tag);
      table.parentNode?.replaceChild(flat, table);
    });
  }

  normalizeVerticalBars(xmlDoc) {
    const mathNS = "http://www.w3.org/1998/Math/MathML";

    Array.from(xmlDoc.getElementsByTagName("mi")).forEach((identifier) => {
      if (
        identifier.getAttribute("mathvariant") !== "normal" ||
        !["|", "∣"].includes(identifier.textContent.trim())
      ) return;
      const operator = xmlDoc.createElementNS(mathNS, "mo");
      operator.setAttribute("stretchy", "false");
      operator.textContent = identifier.textContent;
      identifier.parentNode?.replaceChild(operator, identifier);
    });
  }

  // Turns one rendered equation into Word-ready MathML, or null if the source
  // cannot be resolved. Every copy path goes through here.
  buildMathMLFor(equation) {
    const mathElement = this.findMathElement(equation);
    let mathMLString;

    if (mathElement) {
      mathMLString = new XMLSerializer()
        .serializeToString(mathElement)
        .replaceAll("&nbsp;", " ");
    } else {
      let tex = this.getTexSource(equation);
      if (!tex) {
        try {
          tex = this.extractTexFromKatexHtml(equation);
        } catch (e) {
          console.error("katex-html TeX heuristic failed:", e);
        }
      }
      if (!tex || typeof katex === "undefined" || !katex.renderToString) {
        console.warn("No MathML or TeX could be resolved for KaTeX node.");
        return null;
      }
      try {
        mathMLString = this.stripKatexSpan(
          katex
            .renderToString(tex, {
              output: "mathml",
              displayMode: !!equation.closest(".katex-display"),
            })
            .replaceAll("&nbsp;", " ")
        );
      } catch (e) {
        console.error("KaTeX renderToString failed:", e);
        return null;
      }
    }

    const xmlDoc = new DOMParser().parseFromString(
      mathMLString,
      "application/xml"
    );
    if (xmlDoc.getElementsByTagName("parsererror").length) {
      console.error("MathML did not parse as XML");
      return null;
    }
    this.flattenTaggedEquationTables(xmlDoc);
    this.normalizeVerticalBars(xmlDoc);
    this.optimizeFencedMrows(xmlDoc);
    this.addInvisibleTimes(xmlDoc);
    this.groupDelimitedComponents(xmlDoc);
    return this.sanitizeMathMLForWord(
      new XMLSerializer().serializeToString(xmlDoc)
    );
  }

  handleMathmlCopy(equation) {
    const mathMLString = this.buildMathMLFor(equation);
    if (!mathMLString) return;

    this.copyToClipboard(mathMLString)
      .then(() => {
        this.recordCopy(this.measureMarkup(mathMLString));
        this.showCopyFeedback(equation);
      })
      .catch((err) => console.error("Failed to copy equation:", err));
  }

  // --- Whole-message copy ---------------------------------------------------

  // Adds one "Copy for Word" button per assistant reply that contains math.
  addMessageCopyButtons() {
    const matches = [];
    MESSAGE_CONTAINERS.forEach((sel) => {
      document.querySelectorAll(sel).forEach((el) => {
        if (!matches.includes(el)) matches.push(el);
      });
    });

    // Several selectors can match the same reply at different depths. Keep the
    // outermost so the button appears once and the copy covers the full text.
    const roots = matches.filter(
      (el) => !matches.some((other) => other !== el && other.contains(el))
    );

    roots.forEach((root) => {
      if ("kgptMessage" in root.dataset) return;
      if (!root.querySelector(".katex")) return;

      // Styled through this attribute and not a class: React hosts rewrite the
      // whole class attribute when a reply finishes streaming. An inline root
      // (Gemini, Perplexity) is no usable box to position the button in, so
      // those are laid out as blocks, which their block children imply anyway.
      root.dataset.kgptMessage =
        getComputedStyle(root).display === "inline" ? "block" : "";

      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "kgpt-copy-message";
      btn.textContent = "Copy for Word";
      btn.addEventListener(
        "click",
        (evt) => {
          evt.preventDefault();
          evt.stopPropagation();
          this.handleMessageCopy(root, btn);
        },
        true
      );
      root.appendChild(btn);
      root.addEventListener("mouseenter", () =>
        this.alignMessageButton(root, btn)
      );
    });
  }

  // Gemini's reply element spans the whole pane around a centred text column,
  // so the button lines up with the text and not with the element.
  alignMessageButton(root, btn) {
    const text = root.querySelector(
      ":is(p, h1, h2, h3, h4, h5, h6):not(table *)"
    );
    const gap = text
      ? root.getBoundingClientRect().right - text.getBoundingClientRect().right
      : 0;
    btn.style.right = `${Math.max(0, Math.round(gap))}px`;
  }

  handleMessageCopy(root, btn) {
    const html = this.buildMessageHtml(root);
    const text = this.buildMessagePlainText(root);

    this.copyRich(html, text)
      .then(() => {
        this.recordCopy(this.measureMarkup(html));
        if (btn) {
          btn.textContent = "Copied!";
          setTimeout(() => (btn.textContent = "Copy for Word"), 1500);
        }
      })
      .catch((err) => console.error("Failed to copy message:", err));
  }

  // Strips interface chrome that would otherwise paste as stray text.
  cleanMessageClone(clone) {
    clone
      .querySelectorAll(
        "button, svg, .sr-only, .kgpt-copy-message, .kgpt-feedback, " +
          // Copilot's "Copilot said:" heading and NotebookLM's reasoning steps
          ".fai-CopilotMessage__accessibleHeading, thinking-chain-view"
      )
      .forEach((el) => el.remove());
  }

  // NotebookLM builds headings from divs with role="heading". Word only knows
  // real heading elements.
  promoteAriaHeadings(clone) {
    clone.querySelectorAll('div[role="heading"]').forEach((el) => {
      const level = Number(el.getAttribute("aria-level")) || 2;
      const heading = document.createElement(
        `h${Math.min(Math.max(Math.trunc(level), 1), 6)}`
      );
      heading.append(...el.childNodes);
      el.replaceWith(heading);
    });
  }

  // Angular (Gemini, NotebookLM) leaves empty comments between elements. They
  // would otherwise count as content around an equation and reach the clipboard.
  removeComments(clone) {
    const walker = document.createTreeWalker(clone, NodeFilter.SHOW_COMMENT);
    const comments = [];
    while (walker.nextNode()) comments.push(walker.currentNode);
    comments.forEach((comment) => comment.remove());
  }

  // Word eats an ordinary space that sits directly against an equation, so the
  // space touching inline math has to be a non-breaking one. Providers wrap
  // equations in spans of their own, so neighbours are found in document order
  // rather than as direct siblings.
  padInlineMathBoundaries(clone) {
    const walker = document.createTreeWalker(
      clone,
      NodeFilter.SHOW_TEXT | NodeFilter.SHOW_ELEMENT,
      {
        acceptNode: (node) => {
          // An equation's own tokens are not its neighbours.
          if (node.parentElement?.closest("math")) {
            return NodeFilter.FILTER_REJECT;
          }
          return node.nodeType === Node.TEXT_NODE ||
            node.nodeName.toLowerCase() === "math"
            ? NodeFilter.FILTER_ACCEPT
            : NodeFilter.FILTER_SKIP;
        },
      }
    );

    const flow = [];
    while (walker.nextNode()) flow.push(walker.currentNode);

    flow.forEach((node, i) => {
      if (node.nodeName.toLowerCase() !== "math") return;
      if (node.getAttribute("display") === "block") return;

      const prev = flow[i - 1];
      if (prev?.nodeType === Node.TEXT_NODE && /\s$/.test(prev.nodeValue)) {
        prev.nodeValue = prev.nodeValue.replace(/\s+$/, "\u00a0");
      }
      const next = flow[i + 1];
      if (next?.nodeType === Node.TEXT_NODE && /^\s/.test(next.nodeValue)) {
        next.nodeValue = next.nodeValue.replace(/^\s+/, "\u00a0");
      }
    });
  }

  // Builds the text/html flavour: the reply's markup with every rendered
  // equation swapped for the MathML that Word understands.
  buildMessageHtml(root) {
    const live = Array.from(root.querySelectorAll(".katex"));
    const clone = root.cloneNode(true);
    this.removeComments(clone);
    const cloned = Array.from(clone.querySelectorAll(".katex"));

    live.forEach((equation, i) => {
      const target = cloned[i];
      if (!target) return;

      const displayWrap = target.closest(".katex-display");
      let replaced = displayWrap || target;
      const mathML = this.buildMathMLFor(equation);

      // Providers wrap a display equation in inline spans of their own. A block
      // nested inside an inline element makes Word split the paragraph and emit
      // a stray blank line, so climb out of wrappers that hold nothing else.
      if (displayWrap) {
        const holdsOnly = (el) => {
          const parent = el.parentElement;
          if (!parent || parent === clone) return false;
          return Array.from(parent.childNodes).every(
            (n) =>
              n === el ||
              (n.nodeType === Node.TEXT_NODE && !n.nodeValue.trim())
          );
        };
        while (holdsOnly(replaced)) replaced = replaced.parentElement;
      }

      if (!mathML) {
        replaced.remove();
        return;
      }

      // A div, not a p: the equation often already sits inside a paragraph and
      // nesting p inside p makes Word drop the block.
      const holder = document.createElement(displayWrap ? "div" : "span");
      if (displayWrap) holder.setAttribute("style", "text-align:center");
      this.appendParsedHtml(holder, mathML);
      replaced.replaceWith(holder);

      // Whitespace left either side of a block equation becomes an empty
      // paragraph in Word, which shows up as a stray blank line.
      if (displayWrap) {
        [holder.previousSibling, holder.nextSibling].forEach((sib) => {
          if (sib?.nodeType === Node.TEXT_NODE && !sib.nodeValue.trim()) {
            sib.remove();
          }
        });
      }
    });

    this.padInlineMathBoundaries(clone);
    this.cleanMessageClone(clone);
    this.promoteAriaHeadings(clone);
    return clone.innerHTML;
  }

  // Plain-text flavour, for editors that ignore text/html. Equations fall back
  // to their LaTeX source.
  buildMessagePlainText(root) {
    const live = Array.from(root.querySelectorAll(".katex"));
    const clone = root.cloneNode(true);
    const cloned = Array.from(clone.querySelectorAll(".katex"));

    live.forEach((equation, i) => {
      const target = cloned[i];
      if (!target) return;
      const displayWrap = target.closest(".katex-display");
      const tex = this.getTexSource(equation);
      const rendered = tex
        ? displayWrap
          ? `\n$$${tex}$$\n`
          : `$${tex}$`
        : target.textContent;
      (displayWrap || target).replaceWith(document.createTextNode(rendered));
    });

    this.cleanMessageClone(clone);

    const BLOCK =
      /^(P|DIV|LI|UL|OL|H1|H2|H3|H4|H5|H6|PRE|TABLE|TR|BLOCKQUOTE|BR)$/;
    const walk = (node) => {
      if (node.nodeType === Node.TEXT_NODE) return node.nodeValue || "";
      if (node.nodeType !== Node.ELEMENT_NODE) return "";
      const inner = Array.from(node.childNodes).map(walk).join("");
      if (/^T[DH]$/.test(node.tagName) && node.nextElementSibling) {
        return `${inner.trim()}\t`;
      }
      return BLOCK.test(node.tagName) ? `${inner}\n` : inner;
    };

    return walk(clone).replace(/\n{3,}/g, "\n\n").trim();
  }

  // Writes both flavours so Word gets rich content and plain editors get text.
  copyRich(html, text) {
    if (typeof ClipboardItem !== "undefined" && navigator.clipboard?.write) {
      const item = new ClipboardItem({
        "text/html": new Blob([html], { type: "text/html" }),
        "text/plain": new Blob([text], { type: "text/plain" }),
      });
      return navigator.clipboard
        .write([item])
        .catch(() => this.copyRichFallback(html));
    }
    return this.copyRichFallback(html);
  }

  appendParsedHtml(target, html) {
    const parsed = new DOMParser().parseFromString(html, "text/html");
    Array.from(parsed.body.childNodes).forEach((node) => {
      target.appendChild(document.importNode(node, true));
    });
  }

  // execCommand path for when the async clipboard is unavailable or rejects
  // because the document is not focused.
  copyRichFallback(html) {
    const holder = document.createElement("div");
    holder.setAttribute("contenteditable", "true");
    holder.style.cssText = "position:fixed;left:-9999px;top:0;";
    this.appendParsedHtml(holder, html);
    document.body.appendChild(holder);

    const range = document.createRange();
    range.selectNodeContents(holder);
    const selection = window.getSelection();
    selection.removeAllRanges();
    selection.addRange(range);

    let ok = false;
    try {
      ok = document.execCommand("copy");
    } catch (e) {
      ok = false;
    }
    selection.removeAllRanges();
    holder.remove();

    return ok
      ? Promise.resolve()
      : Promise.reject(new Error("rich copy failed"));
  }

  showCopyFeedback(equation) {
    this.showCopyTooltip(equation, "Copied!");
    clearTimeout(this.feedbackTimer);
    this.feedbackTimer = setTimeout(() => this.hideCopyTooltip(), 700);
  }

  // --- Stats ----------------------------------------------------------------

  // Counts what someone would have to enter by hand in one <math> element.
  measureMath(math) {
    // Blank tokens and invisible operators are layout, nobody types them.
    const isTyped = (el) => /[^\s​⁡-⁤]/.test(el.textContent);
    const count = (selector) =>
      Array.from(math.querySelectorAll(selector)).filter(isTyped).length;
    return this.toMeasurement(count(LEAF_SELECTOR), count(STRUCTURE_SELECTOR));
  }

  toMeasurement(leaves, structures) {
    return {
      items: leaves + structures,
      seconds:
        SECONDS_PER_EQUATION +
        leaves * SECONDS_PER_LEAF +
        structures * SECONDS_PER_STRUCTURE,
    };
  }

  // One measurement per equation in the copied markup, so the count always
  // matches what actually reached the clipboard.
  measureMarkup(markup) {
    const doc = new DOMParser().parseFromString(markup, "text/html");
    return Array.from(doc.querySelectorAll("math"), (math) =>
      this.measureMath(math)
    );
  }

  // LaTeX copies: use the page's own MathML, else render the TeX, else count
  // tokens in the TeX source.
  measureEquation(equation, tex) {
    const math = this.findMathElement(equation);
    if (math) return this.measureMath(math);
    try {
      const [measured] = this.measureMarkup(
        katex.renderToString(tex, { output: "mathml" })
      );
      if (measured) return measured;
    } catch (e) {
      console.warn("Estimating time saved from the TeX source:", e);
    }
    return this.measureTex(tex);
  }

  measureTex(tex) {
    const structure =
      /\\(?:[cdt]?frac|[dt]?binom|sqrt|begin|hat|widehat|tilde|widetilde|bar|overline|underline|vec|dot|ddot)(?![a-zA-Z])|\\\\|[\^_&]/g;
    const leaf = /\\[a-zA-Z]+|\d+(?:\.\d+)?|[^\s{}\\]/g;
    const source = tex.replace(/\\end\{[^}]*\}|(\\begin)\{[^}]*\}/g, "$1 ");
    const structures = source.match(structure) || [];
    const leaves = source.replace(structure, " ").match(leaf) || [];
    return this.toMeasurement(leaves.length, structures.length);
  }

  // Runs a read-modify-write on the stored stats. A failure here (for example
  // an extension update while the tab stays open) must never affect copying.
  updateStats(change) {
    this.statsQueue = this.statsQueue
      .then(async () => {
        const stats = await chrome.storage.local.get(DEFAULT_STATS);
        const afterSave = change(stats);
        await chrome.storage.local.set(stats);
        if (afterSave) afterSave();
      })
      .catch((err) => console.warn("KaTeXGPT stats not updated:", err));
  }

  initializeStats() {
    this.updateStats((stats) => {
      if (!stats.migratedOrigins.includes(location.origin)) {
        this.mergeLegacyStats(stats, this.readLegacyStats());
        stats.migratedOrigins.push(location.origin);
      }
      stats.installDate ||= new Date().toISOString();
    });
  }

  // Before 1.6 the counters lived in each chat site's own localStorage.
  readLegacyStats() {
    const read = (key) => {
      try {
        return localStorage.getItem(key);
      } catch {
        return null;
      }
    };
    const readList = (key) => {
      try {
        const list = JSON.parse(read(key));
        return Array.isArray(list) ? list : [];
      } catch {
        return [];
      }
    };
    const installed = new Date(read("installDate") || NaN);
    return {
      installDate: Number.isNaN(installed.getTime())
        ? null
        : installed.toISOString(),
      totalCopies: Math.max(0, parseInt(read("totalCopies"), 10) || 0),
      reachedDayMilestones: readList("reachedDayMilestones"),
      reachedCopyMilestones: readList("reachedCopyMilestones"),
    };
  }

  mergeLegacyStats(stats, legacy) {
    const union = (a, b) => Array.from(new Set([...a, ...b]));

    // ISO dates sort chronologically, so the first one is the real install.
    stats.installDate =
      [stats.installDate, legacy.installDate].filter(Boolean).sort()[0] || null;
    stats.totalCopies += legacy.totalCopies;
    stats.totalTimeSavedSeconds +=
      legacy.totalCopies * LEGACY_SECONDS_PER_EQUATION;
    stats.reachedDayMilestones = union(
      stats.reachedDayMilestones,
      legacy.reachedDayMilestones
    );
    // Counts passed before the update are history, not news.
    const passed = legacy.totalCopies
      ? COPY_MILESTONES.filter((n) => stats.totalCopies >= n)
      : [];
    stats.reachedCopyMilestones = union(stats.reachedCopyMilestones, [
      ...legacy.reachedCopyMilestones,
      ...passed.map((n) => `copy-${n}`),
    ]);
  }

  // The only place milestones are checked, so a popup can only ever follow a
  // successful copy.
  recordCopy(measurements) {
    if (!measurements.length) return;
    this.updateStats((stats) => {
      measurements.forEach(({ items, seconds }) => {
        stats.totalCopies += 1;
        stats.totalMathmlItems += items;
        stats.totalTimeSavedSeconds += seconds;
      });
      const milestone = this.takeMilestone(stats);
      return milestone && (() => this.showMilestonePopup(milestone, stats));
    });
  }

  // Marks every milestone that is due as reached and returns the one to show,
  // so a single copy never queues up several popups.
  takeMilestone(stats) {
    const days = Math.floor(
      (Date.now() - new Date(stats.installDate || Date.now())) / DAY_MS
    );
    const dueCopies = COPY_MILESTONES.filter(
      (n) =>
        stats.totalCopies >= n &&
        !stats.reachedCopyMilestones.includes(`copy-${n}`)
    );
    const dueDays = DAY_MILESTONES.filter(
      (n) => days >= n && !stats.reachedDayMilestones.includes(`day-${n}`)
    );
    const reviewDue =
      stats.totalCopies >= REVIEW_MILESTONE && !stats.reviewPrompted;

    stats.reachedCopyMilestones.push(...dueCopies.map((n) => `copy-${n}`));
    stats.reachedDayMilestones.push(...dueDays.map((n) => `day-${n}`));

    if (reviewDue) {
      stats.reviewPrompted = true;
      const id = `copy-${REVIEW_MILESTONE}`;
      if (!stats.reachedCopyMilestones.includes(id)) {
        stats.reachedCopyMilestones.push(id);
      }
      return { type: "review" };
    }
    if (dueCopies.length) return { type: "copies" };
    if (dueDays.length) return { type: "days", days: dueDays.at(-1) };
    return null;
  }

  // --- Milestone popup ------------------------------------------------------

  // 45 -> "45 seconds", 1080 -> "18 minutes", 5040 -> "1 hour 24 minutes"
  formatDuration(seconds) {
    const unit = (n, name) => `${n} ${name}${n === 1 ? "" : "s"}`;
    if (seconds < 60) return unit(seconds, "second");
    const hours = Math.floor(seconds / 3600);
    const minutes = Math.floor((seconds % 3600) / 60);
    return [hours && unit(hours, "hour"), minutes && unit(minutes, "minute")]
      .filter(Boolean)
      .join(" ");
  }

  milestoneCopy(milestone) {
    if (milestone.type === "review") {
      return {
        title: "That's a lot of retyping skipped",
        body:
          "KaTeXGPT is free and made by one person. If it's helping with your " +
          "coursework or paper, a quick 5\u2011star review helps other students " +
          "find it.",
        cta: "Leave a 5-star review",
        url: KGPT_STORE_CONFIG.reviewUrl,
      };
    }
    return {
      title:
        milestone.type === "days"
          ? `${milestone.days} days of KaTeXGPT`
          : "Look how far you've come",
      body:
        "I know how long those problem sets and thesis chapters get, so I hope " +
        "this gave you some of your evening back. I build KaTeXGPT on my own " +
        "and keep it free. If it earned a coffee, it would make my day.",
      cta: "Buy me a coffee",
      url: COFFEE_URL,
    };
  }

  // A modal <dialog> sits in the browser's top layer, above anything the chat
  // site renders, and brings focus handling with it.
  showMilestonePopup(milestone, stats) {
    document.getElementById("kgpt-milestone-popup")?.remove();

    const create = (tag, props, ...children) => {
      const el = Object.assign(document.createElement(tag), props);
      el.append(...children);
      return el;
    };
    const link = (className, href, text) =>
      create(
        "a",
        { className, href, target: "_blank", rel: "noopener noreferrer" },
        text
      );

    const { title, body, cta, url } = this.milestoneCopy(milestone);
    const isReview = milestone.type === "review";
    const count = stats.totalCopies.toLocaleString("en-US");
    const equations = stats.totalCopies === 1 ? "equation" : "equations";

    const confettiCanvas = create("canvas", { className: "kgpt-confetti" });
    const action = link("kgpt-primary", url, cta);
    const later = create(
      "button",
      { type: "button", className: "kgpt-secondary" },
      "Maybe later"
    );
    const footer = create("p", { className: "kgpt-footer" });
    if (isReview) {
      footer.append("Or ", link("kgpt-link", COFFEE_URL, "buy me a coffee"), " · ");
    }
    footer.append(link("kgpt-link", BUG_REPORT_URL, "Report a bug"));

    const dialog = create(
      "dialog",
      { id: "kgpt-milestone-popup" },
      create(
        "div",
        // Takes the initial focus, so a stray Enter never follows a link.
        { className: "kgpt-card", tabIndex: -1, autofocus: true },
        create("h2", { id: "kgpt-milestone-title", className: "kgpt-title" }, title),
        create(
          "p",
          { className: "kgpt-stats" },
          "You've converted ",
          create("strong", { className: "kgpt-value" }, `${count} ${equations}`),
          " and saved ",
          create(
            "strong",
            { className: "kgpt-value" },
            `~${this.formatDuration(stats.totalTimeSavedSeconds)}`
          ),
          "!"
        ),
        create("p", { className: "kgpt-body" }, body),
        create("div", { className: "kgpt-actions" }, action, later),
        footer
      ),
      confettiCanvas
    );
    dialog.setAttribute("aria-labelledby", "kgpt-milestone-title");

    // Chat sites bind Escape too (to stop a reply, for instance) and can cancel
    // the dialog's own handling, so catch it before they do.
    const onKeydown = (evt) => {
      if (evt.key !== "Escape") return;
      evt.preventDefault();
      evt.stopImmediatePropagation();
      dialog.close();
    };
    window.addEventListener("keydown", onKeydown, true);

    const stopConfetti = this.startConfetti(confettiCanvas);
    dialog.addEventListener("close", () => {
      window.removeEventListener("keydown", onKeydown, true);
      stopConfetti();
      dialog.remove();
    });
    // The dialog fills the viewport, so a click on it is outside the card.
    dialog.addEventListener("click", (evt) => {
      if (evt.target === dialog) dialog.close();
    });
    later.addEventListener("click", () => dialog.close());
    action.addEventListener("click", () => dialog.close());

    document.body.appendChild(dialog);
    dialog.showModal();
  }

  // Draws on a canvas inside the dialog: the library's default canvas would
  // end up underneath the top layer. Returns a function that stops it.
  startConfetti(canvas) {
    const fire = confetti.create(canvas, {
      resize: true,
      disableForReducedMotion: true,
    });
    const duration = 3000;
    const animationEnd = Date.now() + duration;
    const randomInRange = (min, max) => Math.random() * (max - min) + min;

    const interval = setInterval(() => {
      const timeLeft = animationEnd - Date.now();
      if (timeLeft <= 0) return clearInterval(interval);

      [
        [0.1, 0.3],
        [0.7, 0.9],
      ].forEach(([from, to]) =>
        fire({
          particleCount: 50 * (timeLeft / duration),
          startVelocity: 30,
          spread: 360,
          ticks: 60,
          // Since particles fall down, start a bit higher than random
          origin: { x: randomInRange(from, to), y: Math.random() - 0.2 },
        })
      );
    }, 250);

    return () => {
      clearInterval(interval);
      fire.reset();
    };
  }
}

// Initialize the extension
console.log("Starting KatexGPT Extension...");
const katexGPT = new KatexGPT();
