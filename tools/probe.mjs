#!/usr/bin/env node
/**
 * probe.mjs — 行为探针命令行（支持 --expect）
 *
 * 之前页面写 `node tools/probe.mjs --expect entities>0`，但仓库里没有这个文件；
 * 这里补上，并且**真的解析并判定 --expect**，不认识或不成立的表达式一律非 0 退出，
 * 不再静默忽略。
 *
 * 用法:
 *   node tools/probe.mjs --expect entities>0
 *   node tools/probe.mjs --expect entities>0 --expect kills>0 --steps 1800 --seed 1
 *   node tools/probe.mjs --game dist/game.html --expect entities>0 --json
 *   node tools/probe.mjs --game a.html --game b.html --out evidence/probe.json
 *   node tools/probe.mjs --expect entities>0 --strict   # 要求每个目标都至少命中一条
 *
 * 指标: 目标 state() 里的数值字段，另加派生指标
 *   entities = enemies + bullets + towers + drones（活着的可交互对象）
 *   某目标不暴露该指标时记 n/a，不伪造 0；默认整轮判定要求「至少一个目标命中且没有目标失败」，
 *   报告里逐目标打 PASS / FAIL / N/A，并给出命中目标数；--strict 时要求每个目标都命中。
 *
 * 退出码: 0 全部命中；1 有指标缺失了目标、表达式不成立或参数写错。
 * 纯 Node ≥18，零 npm 依赖。
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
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

const steps = Number(get("steps", "1800"));
const seed = Number(get("seed", "1"));
const expects = list("expect");
const games = list("game");
const asJson = has("json");
const outPath = get("out", "");

if (!expects.length) {
  console.error("[probe] 至少给一条 --expect，例如 --expect entities>0");
  process.exit(1);
}
for (const g of games) {
  try {
    readFileSync(resolve(g));
  } catch {
    console.error(`[probe] 找不到目标 ${g}`);
    process.exit(1);
  }
}

const targets = (games.length ? games : TEMPLATES).map((f) => (games.length ? resolve(f) : resolve(ROOT, f)));

const DERIVED = {
  entities: (s) => {
    const parts = ["enemies", "bullets", "towers", "drones"].filter((k) => typeof s[k] === "number");
    return parts.length ? parts.reduce((n, k) => n + s[k], 0) : undefined;
  },
};

function metricsOf(state) {
  const out = { ...state };
  for (const [k, fn] of Object.entries(DERIVED)) {
    if (typeof out[k] === "number") continue;
    const v = fn(state);
    if (v !== undefined) out[k] = v;
  }
  return out;
}

const EXPR = /^([A-Za-z_][\w.]*)\s*(>=|<=|==|!=|>|<)\s*(-?\d+(?:\.\d+)?)$/;
const parsed = expects.map((raw) => {
  const m = EXPR.exec(raw.trim());
  if (!m) {
    console.error(`[probe] 看不懂的表达式 "${raw}"，只支持 <指标><比较符><数字>，例如 entities>0`);
    process.exit(1);
  }
  return { raw, key: m[1], op: m[2], value: Number(m[3]) };
});

const cmp = {
  ">": (a, b) => a > b,
  ">=": (a, b) => a >= b,
  "<": (a, b) => a < b,
  "<=": (a, b) => a <= b,
  "==": (a, b) => a === b,
  "!=": (a, b) => a !== b,
};

const rows = [];
for (const file of targets) {
  let row = { file, ok: false };
  try {
    const game = loadGame(file);
    game.reset(seed);
    const state = game.step(steps);
    const metrics = metricsOf(state);
    row.state = state;
    row.metrics = metrics;
    row.checks = parsed.map((p) => {
      const v = metrics[p.key];
      if (typeof v !== "number" || !Number.isFinite(v)) {
        return { ...p, verdict: "n/a", actual: null };
      }
      const pass = cmp[p.op](v, p.value);
      return { ...p, verdict: pass ? "PASS" : "FAIL", actual: v };
    });
    row.hit = row.checks.some((c) => c.verdict === "PASS");
    row.ok = row.checks.length > 0 && row.checks.every((c) => c.verdict !== "FAIL") && row.hit;
  } catch (e) {
    row.error = e?.message ?? String(e);
  }
  rows.push(row);
}

const allChecks = rows.flatMap((r) => r.checks ?? []);
const anyPass = allChecks.some((c) => c.verdict === "PASS");
const anyFail = allChecks.some((c) => c.verdict === "FAIL");
const onlyNa = allChecks.length > 0 && allChecks.every((c) => c.verdict === "n/a");
const strict = has("strict");
const hitTargets = rows.filter((r) => r.ok).length;
const ok = !anyFail && anyPass && !onlyNa && rows.every((r) => !r.error) && (!strict || rows.every((r) => r.ok));

const report = {
  tool: "probe",
  version: "1.1.0",
  generatedAt: new Date().toISOString(),
  command: ["node tools/probe.mjs", ...args].join(" "),
  steps,
  seed,
  expect: expects,
  strict,
  ok,
  hitTargets,
  rows,
};

if (!asJson) {
  for (const r of rows) {
    if (r.error) {
      console.log(`ERROR ${r.file}  ${r.error}`);
      continue;
    }
    const head = (r.checks ?? []).map((c) => `${c.raw} → ${c.verdict}${c.actual === null ? "" : `（实测 ${c.actual}）`}`).join(" · ");
    const status = r.ok ? "PASS" : (r.checks ?? []).some((c) => c.verdict !== "n/a") ? "FAIL" : "N/A ";
    console.log(`${status} ${r.file}`);
    console.log(`      ${head}`);
  }
  const anyNa = allChecks.some((c) => c.verdict === "n/a");
  console.log(`[probe] ${ok ? "通过" : "未通过"} · ${hitTargets}/${rows.length} 个目标命中${anyNa ? "（其余目标该指标 n/a，不计命中）" : ""} · ${steps} 步 · seed=${seed}${strict ? " · strict" : ""}`);
}

if (outPath) {
  mkdirSync(dirname(resolve(outPath)), { recursive: true });
  writeFileSync(resolve(outPath), JSON.stringify(report, null, 2) + "\n", "utf8");
}
if (asJson) console.log(JSON.stringify(report, null, 2));

process.exit(ok ? 0 : 1);
