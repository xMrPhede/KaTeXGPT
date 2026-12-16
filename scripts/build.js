#!/usr/bin/env node
"use strict";

const { execFileSync } = require("child_process");
const fs = require("fs");
const os = require("os");
const path = require("path");

const ROOT = path.resolve(__dirname, "..");
const DIST = path.join(ROOT, "dist");

const EXTENSION_FILES = [
  "background.js",
  "confetti.js",
  "content.js",
  "katex.min.js",
  "settings.js",
  "popup.html",
  "popup.css",
  "styles.css",
  "icons/icon16.png",
  "icons/icon48.png",
  "icons/icon128.png",
  "LICENSE",
];

const OWN_JS_FILES = [
  "background.js",
  "confetti.js",
  "content.js",
  "settings.js",
];

const SHORT_STORE_NAME = "KaTeXGPT - AI to Word Equation Converter";
const HOMEPAGE_URL = "https://github.com/xMrPhede/KaTeXGPT";

const TARGETS = {
  chrome(base) {
    return {
      ...base,
      short_name: "KaTeXGPT",
      homepage_url: HOMEPAGE_URL,
      background: {
        service_worker: "background.js",
      },
    };
  },

  edge(base) {
    return {
      ...base,
      name: SHORT_STORE_NAME,
      short_name: "KaTeXGPT",
      homepage_url: HOMEPAGE_URL,
      background: {
        service_worker: "background.js",
      },
    };
  },

  firefox(base) {
    const manifest = {
      ...base,
      name: SHORT_STORE_NAME,
      short_name: "KaTeXGPT",
      homepage_url: HOMEPAGE_URL,
      background: {
        scripts: ["background.js"],
      },
      browser_specific_settings: {
        gecko: {
          id: "katexgpt@federicogranata.it",
          strict_min_version: "140.0",
          data_collection_permissions: {
            required: ["none"],
          },
        },
      },
    };
    return manifest;
  },
};

function validateOwnJs() {
  const forbidden = [
    { name: "innerHTML assignment", re: /\.innerHTML\s*=/ },
    { name: "outerHTML assignment", re: /\.outerHTML\s*=/ },
    { name: "insertAdjacentHTML", re: /\binsertAdjacentHTML\s*\(/ },
    { name: "eval()", re: /\beval\s*\(/ },
    { name: "new Function()", re: /\bnew\s+Function\s*\(/ },
    { name: "document.write()", re: /\bdocument\.write\s*\(/ },
  ];

  const issues = [];
  for (const relPath of OWN_JS_FILES) {
    const src = fs.readFileSync(path.join(ROOT, relPath), "utf8");
    for (const rule of forbidden) {
      if (rule.re.test(src)) {
        issues.push(`${relPath}: matched forbidden pattern (${rule.name})`);
      }
    }
  }
  if (issues.length > 0) {
    throw new Error(`AMO/Store JS static check failed:\n  - ${issues.join("\n  - ")}`);
  }
}

function validateManifest(target, manifest, stageDir) {
  const errors = [];

  if (manifest.manifest_version !== 3) {
    errors.push(`manifest_version must be 3 (got ${manifest.manifest_version})`);
  }

  const maxNameLen = target === "chrome" ? 75 : 45;
  if (!manifest.name || manifest.name.length > maxNameLen) {
    errors.push(
      `name "${manifest.name}" exceeds ${maxNameLen} chars (${manifest.name?.length})`
    );
  }

  if (manifest.short_name && manifest.short_name.length > 12) {
    errors.push(`short_name exceeds 12 chars (${manifest.short_name.length})`);
  }

  if (!manifest.description || manifest.description.length > 132) {
    errors.push(
      `description exceeds 132 chars (${manifest.description?.length})`
    );
  }

  if (target === "firefox") {
    const gecko = manifest.browser_specific_settings?.gecko;
    if (!gecko?.id) errors.push("firefox requires browser_specific_settings.gecko.id");
    if (!gecko?.strict_min_version) {
      errors.push("firefox requires browser_specific_settings.gecko.strict_min_version");
    }
    if (!Array.isArray(gecko?.data_collection_permissions?.required)) {
      errors.push(
        "firefox requires browser_specific_settings.gecko.data_collection_permissions.required"
      );
    }
    if (!Array.isArray(manifest.background?.scripts)) {
      errors.push("firefox MV3 requires background.scripts array");
    }
    if (manifest.background?.service_worker) {
      errors.push("firefox manifest should not include background.service_worker");
    }
  } else {
    if (!manifest.background?.service_worker) {
      errors.push(`${target} MV3 requires background.service_worker`);
    }
    if (manifest.background?.scripts) {
      errors.push(`${target} manifest should not include background.scripts`);
    }
  }

  const referenced = [
    ...Object.values(manifest.icons || {}),
    ...Object.values(manifest.action?.default_icon || {}),
    manifest.action?.default_popup,
    ...(manifest.background?.scripts || []),
    manifest.background?.service_worker,
    ...(manifest.content_scripts || []).flatMap((cs) => [
      ...(cs.js || []),
      ...(cs.css || []),
    ]),
    ...(manifest.web_accessible_resources || []).flatMap((w) => w.resources || []),
  ].filter(Boolean);

  for (const rel of referenced) {
    if (!fs.existsSync(path.join(stageDir, rel))) {
      errors.push(`referenced file missing from package: ${rel}`);
    }
  }

  if (errors.length > 0) {
    throw new Error(
      `Manifest validation failed for ${target}:\n  - ${errors.join("\n  - ")}`
    );
  }
}

function buildTarget(target, baseManifest) {
  const version = baseManifest.version;
  const stageDir = fs.mkdtempSync(path.join(os.tmpdir(), `katexgpt-${target}-`));

  try {
    for (const rel of EXTENSION_FILES) {
      const src = path.join(ROOT, rel);
      const dst = path.join(stageDir, rel);
      fs.mkdirSync(path.dirname(dst), { recursive: true });
      fs.copyFileSync(src, dst);
    }

    const manifest = TARGETS[target](baseManifest);
    fs.writeFileSync(
      path.join(stageDir, "manifest.json"),
      JSON.stringify(manifest, null, 2) + "\n",
      "utf8"
    );

    validateManifest(target, manifest, stageDir);

    fs.mkdirSync(DIST, { recursive: true });
    const zipName = `katexgpt-${version}-${target}.zip`;
    const zipPath = path.join(DIST, zipName);
    if (fs.existsSync(zipPath)) fs.unlinkSync(zipPath);

    execFileSync("zip", ["-r", "-q", "-X", zipPath, "."], { cwd: stageDir });
    const sizeKb = (fs.statSync(zipPath).size / 1024).toFixed(1);
    console.log(`Built ${path.relative(ROOT, zipPath)} (${sizeKb} KB) [name="${manifest.name}" (${manifest.name.length} chars)]`);
  } finally {
    fs.rmSync(stageDir, { recursive: true, force: true });
  }
}

function main() {
  const requested = process.argv.slice(2);
  const targets = requested.length > 0 ? requested : Object.keys(TARGETS);

  for (const t of targets) {
    if (!TARGETS[t]) {
      console.error(`Unknown target "${t}". Valid targets: ${Object.keys(TARGETS).join(", ")}`);
      process.exit(1);
    }
  }

  validateOwnJs();
  const baseManifest = JSON.parse(
    fs.readFileSync(path.join(ROOT, "manifest.json"), "utf8")
  );

  for (const target of targets) {
    buildTarget(target, baseManifest);
  }
}

main();
