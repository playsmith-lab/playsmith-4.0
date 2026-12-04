#!/usr/bin/env node
/**
 * headless-check.mjs — 三个模板游戏的无浏览器冒烟检查
 *
 * 页面里写的是 `node examples/templates/headless-check.mjs` → 双种子 6 次运行。
 * 这里就是那条命令的真实实现：每个模板跑 seed 1 / 7，各 1800 步（30 秒），
 * 检查状态字段有限、哈希存在、对局没有崩在 error 上。
 *
 * 用法:
 *   node examples/templates/headless-check.mjs
 *   node examples/templates/headless-check.mjs --steps 3600 --json
 *
 * 退出码: 0 全过；1 有模板失败。
 * 纯 Node ≥18，零 npm 依赖，不开浏览器。
 */
import { resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { loadGame } from "../../tools/game-loader.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "../..");
const TEMPLATES = [
  ["towerline.html", "塔防"],
  ["skyline-run.html", "平台跳跃"],
  ["orbit-bullet.html", "弹幕"],
];
const SEEDS = [1, 7];

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};
const steps = Number(get("steps", "1800"));
const asJson = args.includes("--json");

const finite = (obj) => Object.values(obj).every((v) => typeof v !== "number" || Number.isFinite(v));

const rows = [];
for (const [file, label] of TEMPLATES) {
  for (const seed of SEEDS) {
    const row = { file, label, seed, steps, ok: false };
    try {
      const game = loadGame(resolve(ROOT, "skills/playsmith-3.0/examples/templates", file));
      game.reset(seed);
      const state = game.step(steps);
      row.state = state;
      row.ok = finite(state) && state.phase !== "error" && state.hash !== undefined;
      if (!row.ok) row.error = !finite(state) ? "状态含非有限值" : state.phase === "error" ? "运行时进入 error" : "缺 hash";
    } catch (e) {
      row.error = e?.message ?? String(e);
    }
    rows.push(row);
  }
}

const passed = rows.filter((r) => r.ok).length;
const ok = passed === rows.length;

if (asJson) {
  console.log(JSON.stringify({ tool: "headless-check", ok, passed, total: rows.length, steps, rows }, null, 2));
} else {
  for (const r of rows) {
    console.log(
      `${r.ok ? "PASS" : "FAIL"} ${r.label.padEnd(4, " ")} seed=${String(r.seed).padEnd(2)} ` +
        `${steps} 步 ${r.state ? `phase=${r.state.phase} hash=${r.state.hash}` : ""}${r.error ? `  ${r.error}` : ""}`
    );
  }
  console.log(`[headless-check] ${passed}/${rows.length} 通过（3 个模板 × 2 个种子，无浏览器）`);
}

process.exit(ok ? 0 : 1);
