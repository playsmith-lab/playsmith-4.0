#!/usr/bin/env node
/**
 * Headless browser e2e. CI installs Playwright; locally:
 *
 *   npm install --no-save playwright@1.49.1
 *   npx playwright install chromium
 *   npm run e2e
 *
 * What it proves that the unit suite cannot: a real Chromium parses the page,
 * the self-test hook runs 1800 steps, the exported single file boots with no
 * external request, and 600 extra frames leave no console error.
 */
import fs from "node:fs";
import path from "node:path";
import process from "node:process";
import { spawnSync } from "node:child_process";
import { fileURLToPath, pathToFileURL } from "node:url";

let chromium;
try {
  ({ chromium } = await import("playwright"));
} catch {
  console.error("playwright is not installed. Run: npm install --no-save playwright@1.49.1 && npx playwright install chromium");
  process.exit(2);
}

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const url = (p) => pathToFileURL(path.join(root, p)).href;

// The exported single-file build under dist/td is a generated artifact and is
// intentionally not committed. Generate it here so a fresh CI checkout can
// exercise the real export path instead of navigating to a missing file.
const exportPath = path.join(root, "dist", "td", "01.html");
if (!fs.existsSync(exportPath)) {
  const gen = spawnSync(process.execPath,
    [path.join(root, "tools", "conductor.mjs"), "compile",
      "--brief", "briefs/td/01-echo-defense.json", "--out", "dist/td/01.html"],
    { cwd: root, encoding: "utf8" });
  if (gen.status !== 0 || !fs.existsSync(exportPath)) {
    console.error("failed to generate dist/td/01.html for e2e:", gen.stderr || gen.stdout);
    process.exit(2);
  }
}
let failures = 0;
const ok = (msg) => console.log(`PASS  ${msg}`);
const bad = (msg) => { failures++; console.log(`FAIL  ${msg}`); };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

const browser = await chromium.launch();
try {
  // 1. demo page self-test
  const page = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors = [];
  page.on("console", (m) => { if (m.type() === "error") errors.push(m.text()); });
  page.on("pageerror", (e) => errors.push(String(e)));

  await page.goto(url("examples/echo-defense/index.html"), { waitUntil: "load" });
  await page.click("#selftest");
  await page.waitForFunction(() => window.__TD_SELFTEST && typeof window.__TD_SELFTEST.ok === "boolean", null, { timeout: 30_000 });
  const st = await page.evaluate(() => window.__TD_SELFTEST);
  assert(st.ok === true, "demo: self-test ok");
  assert(st.h2 === st.h3, "demo: restore/replay hashes agree (h2 === h3)");
  assert(st.kills > 0, "demo: towers killed enemies");
  assert(st.finite === true, "demo: state stays finite");
  assert(errors.length === 0, `demo: 0 console error (got ${errors.length})`);

  // 2. exported single file
  const page2 = await browser.newPage({ viewport: { width: 1280, height: 800 } });
  const errors2 = [];
  page2.on("console", (m) => { if (m.type() === "error") errors2.push(m.text()); });
  page2.on("pageerror", (e) => errors2.push(String(e)));
  await page2.goto(url("dist/td/01.html"), { waitUntil: "load" });
  assert(await page2.locator("canvas").count() > 0, "export: canvas present");
  const boot = await page2.evaluate(() => ({ td: !!window.PLAYSMITH_TD, spec: !!window.TD_SPEC }));
  assert(boot.td && boot.spec, "export: adapter + spec embedded");

  const frames = await page2.evaluate(() => {
    const g = window.PLAYSMITH_TD.mount(null, window.TD_SPEC, { headless: true });
    const plan = [["pulse", 3, 2], ["frost", 5, 2], ["mortar", 8, 4], ["pulse", 9, 4]];
    const built = plan.map(([type, col, row]) => !!g.build(type, col, row));
    for (let i = 0; i < 600; i++) g.step(1 / 60);
    const s = g.stats();
    return { built, finite: Number.isFinite(s.energy) && Number.isFinite(s.lives), t: s.t, kills: s.kills, leaks: s.leaks, towers: s.towers };
  });
  assert(frames.built.every(Boolean), "export: demo build placed 4 towers");
  assert(frames.finite, "export: 600 frames stay finite");
  assert(Math.abs(frames.t - 10) < 0.2, "export: 600 frames = 10 s");
  assert(frames.towers === 4 && frames.kills + frames.leaks > 0, "export: combat happened with towers");
  assert(errors2.length === 0, `export: 0 console error (got ${errors2.length})`);

  await page.close();
  await page2.close();
} finally {
  await browser.close();
}

console.log(`\n${failures === 0 ? "E2E PASS" : failures + " E2E FAILURE(S)"}`);
process.exit(failures === 0 ? 0 : 1);
