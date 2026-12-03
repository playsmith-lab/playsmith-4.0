#!/usr/bin/env node
/**
 * behavior-coverage.mjs — 状态覆盖探针
 *
 * Determinism says "the same run repeats". It does not say the NPC ever enters
 * different states. This tool resets each template, advances 1800 fixed ticks,
 * samples every 10 ticks, buckets the observable state and reports:
 *
 *   states       unique coarse state cells
 *   transitions  unique state-to-state edges
 *   repeatRate   1 - unique/samples (how much of the run is same-cell repetition)
 *
 * Usage:
 *   node tools/behavior-coverage.mjs
 *   node tools/behavior-coverage.mjs --json
 *   node tools/behavior-coverage.mjs --out evidence/behavior-coverage.json
 *
 * Exit code: 0 when all templates meet the minimum state/transition floors.
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, join } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tplDir = join(here, "..", "examples", "templates");
const STEPS = 1800;
const SAMPLE_EVERY = 10;

function makeCtx() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(_, k) {
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
      if (k === "measureText") return () => ({ width: 10 });
      return () => {};
    },
    set() { return true; }
  });
}
function el() {
  return {
    textContent: "", style: {}, onclick: null,
    classList: { add() {}, remove() {} },
    addEventListener() {}, getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
    getContext: () => makeCtx()
  };
}

function loadProbe(file) {
  const html = readFileSync(join(tplDir, file), "utf8");
  const m = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!m.length) throw new Error(file + ": no inline script");
  const sandbox = {
    console, performance: { now: () => 0 }, requestAnimationFrame() {}, addEventListener() {},
    document: { getElementById: () => el() }, Math, Date, JSON
  };
  sandbox.window = sandbox;
  runInContext(m[m.length - 1][1], createContext(sandbox), { timeout: 8000 });
  if (!sandbox.__PS_PROBE__) throw new Error(file + ": no __PS_PROBE__");
  return sandbox.__PS_PROBE__;
}

const specs = {
  "towerline.html": {
    label: "塔防",
    minStates: 18,
    minTransitions: 18,
    cell: (s) => `phase=${s.phase}|wave=${Math.min(9, s.wave)}|lives=${Math.min(5, s.lives)}|gold=${Math.floor(s.gold / 50)}|enemies=${Math.min(12, s.enemies)}|towers=${Math.min(8, s.towers)}`,
    finite: (s) => [s.t, s.tick, s.wave, s.lives, s.gold, s.score, s.enemies, s.towers].every(Number.isFinite)
  },
  "skyline-run.html": {
    label: "平台",
    minStates: 18,
    minTransitions: 18,
    cell: (s) => `phase=${s.phase}|x=${Math.round(s.x / 120)}|y=${Math.round(s.y / 80)}|ground=${s.onGround ? 1 : 0}|coins=${Math.min(9, s.coins)}|score=${Math.floor(s.score / 100)}`,
    finite: (s) => [s.t, s.tick, s.x, s.y, s.coins, s.score].every(Number.isFinite)
  },
  "orbit-bullet.html": {
    label: "弹幕",
    minStates: 18,
    minTransitions: 18,
    cell: (s) => `phase=${s.phase}|hp=${Math.min(5, Math.ceil(s.hp / 2))}|kills=${Math.floor(s.kills / 10)}|enemies=${Math.min(12, s.enemies)}|bullets=${Math.min(12, s.bullets)}`,
    finite: (s) => [s.t, s.tick, s.hp, s.timeLeft, s.kills, s.score, s.enemies, s.bullets].every(Number.isFinite)
  }
};

export function measure(file, seed = 3) {
  const spec = specs[file];
  if (!spec) throw new Error(`unknown template: ${file}`);
  const probe = loadProbe(file);
  probe.reset(seed);
  const states = new Set();
  const transitions = new Set();
  const samples = [];
  let last = null;
  for (let tick = 1; tick <= STEPS; tick += 1) {
    probe.step(1);
    if (tick % SAMPLE_EVERY !== 0) continue;
    const s = probe.state();
    if (!spec.finite(s)) throw new Error(`${file}: non-finite state at tick ${tick}`);
    const key = spec.cell(s);
    states.add(key);
    if (last !== null && last !== key) transitions.add(`${last}->${key}`);
    last = key;
    samples.push({ tick, key, hash: s.hash });
  }
  return {
    file,
    label: spec.label,
    seed,
    steps: STEPS,
    sampleEvery: SAMPLE_EVERY,
    samples: samples.length,
    states: states.size,
    transitions: transitions.size,
    repeatRate: +(1 - states.size / samples.length).toFixed(3),
    minStates: spec.minStates,
    minTransitions: spec.minTransitions,
    pass: states.size >= spec.minStates && transitions.size >= spec.minTransitions,
    first: samples.slice(0, 3),
    last: samples.slice(-3)
  };
}

export function runAll() {
  return Object.keys(specs).map((file) => measure(file));
}

function main() {
  const args = process.argv.slice(2);
  const json = args.includes("--json");
  const outIndex = args.indexOf("--out");
  const rows = runAll();
  const report = { generatedAt: new Date().toISOString(), steps: STEPS, sampleEvery: SAMPLE_EVERY, rows };
  if (outIndex >= 0 && args[outIndex + 1]) writeFileSync(args[outIndex + 1], `${JSON.stringify(report, null, 2)}\n`);
  if (json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log("");
    console.log("PLAYSMITH BEHAVIOR COVERAGE");
    console.log(`steps ${STEPS} / sample every ${SAMPLE_EVERY}`);
    console.log("");
    console.log("template             states  transitions  repeat  floor  result");
    console.log("-------------------  ------  -----------  ------  -----  ------");
    for (const r of rows) {
      console.log(`${r.label.padEnd(19)}  ${String(r.states).padStart(6)}  ${String(r.transitions).padStart(11)}  ${String(r.repeatRate).padStart(6)}  ${String(r.minStates).padStart(5)}  ${r.pass ? "PASS" : "FAIL"}`);
    }
    console.log("");
  }
  process.exit(rows.every((r) => r.pass) ? 0 : 1);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, "/")}`).href) {
  main();
}

