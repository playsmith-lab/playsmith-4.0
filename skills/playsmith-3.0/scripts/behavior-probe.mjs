#!/usr/bin/env node
/**
 * behavior-probe.mjs — 行为测试台
 * 不只验证“两次跑一样”（确定性），还验证 NPC 真的在工作：
 * 塔防要开火、平台要通关、弹幕要击杀。
 *
 * 用法:
 *   node tools/behavior-probe.mjs
 *   node tools/behavior-probe.mjs --out evidence/behavior-matrix.json
 *
 * 退出码: 全部通过 0，否则 1。
 */
import { readFileSync, writeFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const tplDir = join(here, "..", "examples", "templates");
const STEPS = 1800;
const SEEDS = [1, 7];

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

const finite = (s) => Object.values(s).every((v) => typeof v !== "number" || Number.isFinite(v));

const specs = {
  "towerline.html": {
    label: "塔防",
    asserts: [
      ["score>0", (s) => s.score > 0, "开火并命中，分数必须动"],
      ["wave>=2", (s) => s.wave >= 2, "30 秒内至少推进到第 2 波"],
      ["towers>=3", (s) => s.towers >= 3, "自动建造至少 3 座塔"],
      ["lives>=1", (s) => s.lives >= 1, "30 秒内不被漏怪打穿"],
      ["no-NaN", finite, "所有数值有限"],
      ["deterministic", null, "同种子两次运行哈希一致"]
    ]
  },
  "skyline-run.html": {
    label: "平台跳跃",
    asserts: [
      ["x>=3400", (s) => s.x >= 3400, "抵达终点 x=3400"],
      ["phase=win", (s) => s.phase === "win", "进入胜利态"],
      ["score>=100", (s) => s.score >= 100, "金币与距离分生效"],
      ["coins>=1", (s) => s.coins >= 1, "至少吃到 1 枚金币"],
      ["no-NaN", finite, "所有数值有限"],
      ["deterministic", null, "同种子两次运行哈希一致"]
    ]
  },
  "orbit-bullet.html": {
    label: "弹幕",
    asserts: [
      ["kills>=20", (s) => s.kills >= 20, "自动索敌至少击杀 20"],
      ["score>=300", (s) => s.score >= 300, "击杀计分生效"],
      ["hp>=1", (s) => s.hp >= 1, "30 秒内不被击毁"],
      ["enemies<=12", (s) => s.enemies <= 12, "敌人数量受控，不泄漏"],
      ["no-NaN", finite, "所有数值有限"],
      ["deterministic", null, "同种子两次运行哈希一致"]
    ]
  }
};

function loadProbe(file) {
  const html = readFileSync(join(tplDir, file), "utf8");
  const m = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!m.length) throw new Error(file + ": no inline script");
  const code = m[m.length - 1][1];
  const sandbox = {
    console, performance: { now: () => 0 }, requestAnimationFrame() {}, addEventListener() {},
    document: { getElementById: () => el() }, Math, Date, JSON
  };
  sandbox.window = sandbox;
  runInContext(code, createContext(sandbox), { timeout: 8000 });
  if (!sandbox.__PS_PROBE__) throw new Error(file + ": no __PS_PROBE__");
  return sandbox.__PS_PROBE__;
}

const rows = [];
for (const [file, spec] of Object.entries(specs)) {
  const probe = loadProbe(file);
  const runs = {};
  for (const seed of SEEDS) {
    const t0 = Date.now();
    probe.reset(seed);
    const a = probe.step(STEPS);
    const ms = Date.now() - t0;
    probe.reset(seed);
    const b = probe.step(STEPS);
    runs[seed] = { state: a, ms, same: JSON.stringify(a) === JSON.stringify(b) };
  }
  const base = runs[SEEDS[0]].state;
  const same = SEEDS.every((s) => runs[s].same);
  const checks = spec.asserts.map(([name, fn, why]) => {
    let pass;
    try { pass = name === "deterministic" ? same : !!fn(base); }
    catch { pass = false; }
    return { name, pass, why };
  });
  rows.push({
    file, label: spec.label, steps: STEPS, seeds: SEEDS,
    metrics: base,
    ms: { seed1: runs[SEEDS[0]].ms, seed7: runs[SEEDS[1]].ms },
    checks,
    pass: checks.every((c) => c.pass),
    passed: checks.filter((c) => c.pass).length,
    total: checks.length
  });
}

const passed = rows.reduce((n, r) => n + r.passed, 0);
const total = rows.reduce((n, r) => n + r.total, 0);
const matrix = {
  tool: "behavior-probe",
  version: "1.0.0",
  generatedAt: new Date().toISOString(),
  command: "node tools/behavior-probe.mjs",
  summary: { templates: rows.length, passed, total, allPass: passed === total },
  rows
};

const outIdx = process.argv.indexOf("--out");
if (outIdx > -1 && process.argv[outIdx + 1]) {
  writeFileSync(resolve(process.argv[outIdx + 1]), JSON.stringify(matrix, null, 2) + "\n");
}
console.log(JSON.stringify(matrix.summary));
for (const r of rows) console.log(`${r.pass ? "PASS" : "FAIL"} ${r.label} ${r.passed}/${r.total} (${r.ms.seed1}ms)`);
process.exit(matrix.summary.allPass ? 0 : 1);

