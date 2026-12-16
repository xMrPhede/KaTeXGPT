const { execFileSync } = require("child_process");
const fs = require("fs");
const path = require("path");
const { test, expect } = require("@playwright/test");

const ROOT = path.resolve(__dirname, "../..");
const { version } = require("../../manifest.json");

const unzip = (target, file) =>
  execFileSync(
    "unzip",
    ["-p", path.join(ROOT, "dist", `katexgpt-${version}-${target}.zip`), file],
    { encoding: "utf8" }
  );

const readConfig = (source) => {
  const match = source.match(/KGPT_STORE_CONFIG = (\{[\s\S]*?\});/);
  return JSON.parse(match[1]);
};

test("every store zip carries its own review link", () => {
  execFileSync("node", [path.join(ROOT, "scripts/build.js")]);

  const hosts = {
    chrome: "chromewebstore.google.com",
    edge: "microsoftedge.microsoft.com",
    firefox: "addons.mozilla.org",
  };
  for (const [store, host] of Object.entries(hosts)) {
    const config = readConfig(unzip(store, "store-config.js"));
    expect(config.store).toBe(store);
    expect(new URL(config.reviewUrl).host).toBe(host);
    expect(unzip(store, "welcome.html")).toContain("KaTeXGPT");
  }
});

test("the checked-in store config matches the Chrome build", () => {
  expect(fs.readFileSync(path.join(ROOT, "store-config.js"), "utf8")).toBe(
    unzip("chrome", "store-config.js")
  );
});

test("the package and manifest versions agree", () => {
  expect(require("../../package.json").version).toBe(version);
  expect(require("../../package-lock.json").version).toBe(version);
});
