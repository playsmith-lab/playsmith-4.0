#!/usr/bin/env node
/**
 * perf.mjs — 仿真预算检查（headless）
 *
 * 页面里写的是 `npm run perf -- --budget 60fps --drawcalls 200`；这里补上真实实现：
 * 在 node:vm 里按 60Hz 步进，量每步仿真耗时，换算出能稳定跑到的帧率；
 * 绘制调用数按「每个活着的对象一次 draw」估算，超过预算就判 FAIL。
 *
 * 说清楚边界：这里量的不是 GPU 帧率，是**仿真预算**。浏览器里的真实
 * 渲染帧率需要 GPU/Canvas 实测，本工具不打这个数，统一记 not_run。
 *
 * 用法:
 *   node tools/perf.mjs --budget 60fps --drawcalls 200
 *   node tools/perf.mjs --budget 60 --steps 900 --repeat 5 --game dist/game.html
 *   node tools/perf.mjs --budget 60fps --json --out evidence/perf.json
 *
 * 退出码: 0 达标；1 超预算或目标加载失败。
 * 纯 Node ≥18，零 npm 依赖。
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGame } from "./game-loader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const TEMPLATES = [
  "skills/playsmith-3.0/examples/templates/towerline.html",
  "skills/playsmith-3.0/examples/templates/skyline-run.html",
  "skills/playsmith-3.0/examples/templates/orbit-bullet.html",
];

const args = process.argv.slice(2);
const list = (k) => args.reduce((acc, a, i) => (a === `--${k}` && args[i + 1] ? [...acc, args[i + 1]] : acc), []);
const get = (k, d) => {
  const v = list(k);
  return v.length ? v[v.length - 1] : d;
};
const has = (k) => args.includes(`--${k}`);

const budgetRaw = String(get("budget", "60fps"));
const fpsMatch = /(\d+(?:\.\d+)?)/.exec(budgetRaw);
if (!fpsMatch) {
  console.error(`[perf] 看不懂 --budget "${budgetRaw}"，写 60fps 或 60`);
  process.exit(1);
}
const targetFps = Number(fpsMatch[1]);
const drawBudget = Number(get("drawcalls", "200"));
const steps = Number(get("steps", "600"));
const repeat = Number(get("repeat", "3"));
const seed = Number(get("seed", "1"));
const games = list("game");
const asJson = has("json");
const outPath = get("out", "");

const targets = (games.length ? games : TEMPLATES).map((f) => (games.length ? resolve(f) : resolve(ROOT, f)));

const rows = [];
for (const file of targets) {
  const row = { file, ok: false };
  try {
    const game = loadGame(file);
    game.reset(seed);
    game.step(Math.min(180, steps)); // 预热，避免把首次分配算进去
    const samples = [];
    for (let r = 0; r < repeat; r++) {
      game.reset(seed);
      const t0 = process.hrtime.bigint();
      const state = game.step(steps);
      const t1 = process.hrtime.bigint();
      samples.push({ ms: Number(t1 - t0) / 1e6, state });
    }
    samples.sort((a, b) => a.ms - b.ms);
    const median = samples[Math.floor(samples.length / 2)].ms;
    const best = samples[0].ms;
    const state = samples[samples.length - 1].state;
    const msPerStep = median / steps;
    const drawcalls =
      ["enemies", "bullets", "towers", "drones"].reduce((n, k) => n + (typeof state?.[k] === "number" ? state[k] : 0), 0) + 4;
    row.metrics = {
      steps,
      medianMs: +median.toFixed(2),
      bestMs: +best.toFixed(2),
      msPerStep: +msPerStep.toFixed(5),
      simFps: Math.round(1000 / msPerStep),
      drawcalls,
      state,
    };
    row.ok = row.metrics.simFps >= targetFps && drawcalls <= drawBudget;
  } catch (e) {
    row.error = e?.message ?? String(e);
  }
  rows.push(row);
}

const ok = rows.every((r) => r.ok);
const worstFps = Math.min(...rows.filter((r) => r.metrics).map((r) => r.metrics.simFps), Infinity);
const peakDraw = Math.max(...rows.filter((r) => r.metrics).map((r) => r.metrics.drawcalls), 0);

const report = {
  tool: "perf",
  version: "1.0.0",
  generatedAt: new Date().toISOString(),
  command: ["node tools/perf.mjs", ...args].join(" "),
  budget: { fps: targetFps, drawcalls: drawBudget },
  scope: "headless 仿真预算；浏览器真实渲染帧率 not_run（需 GPU/Canvas 实测）",
  ok,
  summary: { targets: rows.length, worstSimFps: worstFps === Infinity ? null : worstFps, peakDrawcalls: peakDraw },
  rows,
};

if (!asJson) {
  for (const r of rows) {
    if (r.error) {
      console.log(`ERROR ${r.file}  ${r.error}`);
      continue;
    }
    const m = r.metrics;
    console.log(
      `${r.ok ? "PASS" : "FAIL"} ${r.file}\n` +
        `      sim ${m.simFps} fps（${m.msPerStep} ms/step，median ${m.medianMs} ms / ${m.steps} 步）· drawcalls ${m.drawcalls}/${drawBudget}`
    );
  }
  console.log(
    `[perf] ${ok ? "达标" : "超预算"} · 预算 ${targetFps}fps / ${drawBudget} drawcalls · 仿真最差 ${worstFps === Infinity ? "n/a" : worstFps} fps · 峰值 ${peakDraw} drawcalls`
  );
  console.log("[perf] 注：以上为 headless 仿真；浏览器真实帧率记 not_run，不用这个数冒充。");
}

if (outPath) {
  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(resolve(outPath), JSON.stringify(report, null, 2) + "\n", "utf8");
}
if (asJson) console.log(JSON.stringify(report, null, 2));

process.exit(ok ? 0 : 1);
