#!/usr/bin/env node
/**
 * ECHO DEFENSE · zero-dependency core test.
 *
 * It proves the second-genre experiment is a real simulation, not a mock:
 * build validation, wave spawning, tower damage, snapshot/restore determinism.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import vm from "node:vm";

const here = path.dirname(fileURLToPath(import.meta.url));
const spec = JSON.parse(fs.readFileSync(path.join(here, "spec.json"), "utf8"));
const code = fs.readFileSync(path.join(here, "adapter.js"), "utf8");
const page = fs.readFileSync(path.join(here, "index.html"), "utf8");
const specJs = fs.readFileSync(path.join(here, "spec.js"), "utf8");

let failures = 0;
const ok = (msg) => console.log(`PASS  ${msg}`);
const bad = (msg) => { failures++; console.log(`FAIL  ${msg}`); };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

function boot() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(code, sandbox);
  return sandbox.PLAYSMITH_TD;
}

const TD = boot();
assert(TD && typeof TD.mount === "function", "adapter: exports mount");
const g = TD.mount(null, spec, { headless: true, width: 960, height: 540 });
assert(g && typeof g.step === "function" && typeof g.render === "function", "adapter: five-function surface");
assert(spec.meta.genre === "tower-defense", "spec: genre=tower-defense");
assert(spec.meta.path.length >= 2, "spec: path has waypoints");
assert(Object.keys(spec.towers).length >= 3, "spec: at least three tower types");
assert(spec.waves.length >= 6, "spec: at least six waves");

assert(!!g.build("pulse", 3, 2), "build: valid empty cell accepted");
assert(g.stats().energy === spec.economy.start - spec.towers.pulse.cost, "build: energy deducted");
assert(g.build("pulse", 3, 2) === null, "build: occupied cell rejected");
assert(g.build("pulse", 2, 3) === null, "build: path cell rejected");
assert(g.build("pulse", -1, 0) === null, "build: out-of-bounds rejected");
const broke = TD.mount(null, { ...spec, economy: { ...spec.economy, start: 0 } }, { headless: true });
assert(broke.build("pulse", 3, 2) === null, "build: insufficient energy rejected");

g.reset();
const plan = [["pulse", 3, 2], ["frost", 5, 2], ["mortar", 8, 4], ["pulse", 9, 4]];
for (const [type, col, row] of plan) assert(!!g.build(type, col, row), `build: ${type}@${col},${row}`);
assert(g.stats().towers === 4, "build: four towers placed");
assert(g.stats().energy === spec.economy.start - 35 - 50 - 65 - 35, "build: total cost exact");

for (let i = 0; i < 1800; i++) g.step(1 / 60);
assert(Math.abs(g.stats().t - 30) < 0.01, "sim: 30 seconds advanced");
assert(g.stats().kills > 0, "sim: towers actually killed enemies");
assert(g.stats().leaks === 0, "sim: no leaks in first 30s");
assert(Number.isFinite(g.state.energy) && Number.isFinite(g.state.damage), "sim: finite economy");
assert(g.state.enemies.every((e) => Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp)), "sim: finite enemy coordinates");

const h0 = g.hash();
const saved = g.snapshot();
for (let i = 0; i < 600; i++) g.step(1 / 60);
const h1 = g.hash();
g.restore(saved);
assert(g.hash() === h0, "restore: hash equals snapshot hash");
for (let i = 0; i < 600; i++) g.step(1 / 60);
const h2 = g.hash();
assert(h2 === h1, "restore: replay is deterministic");

const a = TD.mount(null, spec, { headless: true });
const b = TD.mount(null, spec, { headless: true });
for (const [type, col, row] of plan) { a.build(type, col, row); b.build(type, col, row); }
for (let i = 0; i < 900; i++) { a.step(1 / 60); b.step(1 / 60); }
assert(a.hash() === b.hash(), "independent runs: same hash");
assert(Number.isFinite(a.stats().lives) && a.stats().lives > 0, "independent runs: lives positive");

assert(specJs.includes('"genre": "tower-defense"'), "page: spec.js embeds tower-defense");
assert(page.includes("PLAYSMITH_TD.mount"), "page: mounts five-function adapter");
assert(page.includes("运行自检"), "page: self-test button");
assert(page.includes("自动布防"), "page: demo build button");
assert(page.includes("window.__TD_SELFTEST"), "page: exposes self-test result");

console.log(`\n${failures === 0 ? "ALL PASS" : failures + " FAILURE(S)"}`);
process.exit(failures === 0 ? 0 : 1);
