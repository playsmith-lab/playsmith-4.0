#!/usr/bin/env node
/**
 * runner.mjs — 离线完整验收运行器（不开浏览器、不联网）
 *
 * 三画像 × 多种种子跑满，把每局结果写成 trace.json，字段能被
 * scripts/gates.mjs 直接判分；随后调子进程 gates.mjs 生成 verdict.md。
 *
 * 用法:
 *   node scripts/runner.mjs                          # 内置 final 规格 27 局
 *   node scripts/runner.mjs --brief "..." --runs 27 --seed 42 [--out <dir>]
 *   node scripts/runner.mjs --verify                # 同参复跑指纹一致 / 换 brief 指纹不同
 *
 * 退出码: 闸门有 FAIL 或 verify 不通过 → 1，否则 0。
 * 依赖: Node ≥18，零 npm 依赖。
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  personas,
  seedList,
  bundledFinalSpec,
  briefToSpec,
  compile,
  specHash,
  runGame,
  rangeCheck,
  intentCheck,
  max1sDamageOne,
  defaultReport,
} from "../lib/arena-runtime.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GATES = join(here, "gates.mjs");

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};
const has = (k) => args.includes(`--${k}`);

const BASE_ALTERNATE_BRIEF = "慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局";

/** 解析规格：--spec 直接读文件（用于标定后的规格复核），否则按 brief 现编译。 */
function resolveSpec(brief, specPath = "") {
  if (specPath) {
    const spec = JSON.parse(readFileSync(resolve(specPath), "utf8"));
    return {
      brief: `(spec 文件 · ${specPath})`,
      spec,
      specHash: specHash(spec),
      range: null,
      intent: null,
      source: "spec-file",
    };
  }
  if (!brief || !brief.trim()) {
    const spec = bundledFinalSpec();
    return {
      brief: "(内置 final 规格 · neon-requiem)",
      spec,
      specHash: specHash(spec),
      range: null,
      intent: null,
      source: "bundled-final",
    };
  }
  const range = rangeCheck(brief);
  const raw = briefToSpec(brief, {});
  const spec = compile(raw);
  const intent = intentCheck(spec, brief);
  return { brief, spec, specHash: specHash(spec), range, intent, source: "offline-parse" };
}

function classifySoftlock(run, duration) {
  if (!run || (run.steps ?? 0) === 0) return true;
  if (run.status === "running" && run.time >= duration + 4) return true;
  return run.time > duration + 4;
}

/** 跑一轮网格：personas × seeds，返回 gates.mjs 可直接消费的 run 记录数组。 */
function playGrid(spec, seeds, maxRuns) {
  const duration = spec.meta?.duration ?? 150;
  const rows = [];
  for (const persona of personas()) {
    for (const seed of seeds) {
      if (rows.length >= maxRuns) break;
      const rec = { persona, seed, errors: [], softlock: false, max1sDamage: 0 };
      try {
        const r = runGame(spec, persona, seed, { maxTime: duration + 5 });
        rec.time = r.time;
        rec.wave = r.wave;
        rec.kills = r.kills;
        rec.accuracy = r.accuracy;
        rec.hash = r.hash;
        rec.status = r.status;
        rec.damageTaken = r.damageTaken;
        rec.levels = r.levels;
        rec.shots = r.shots;
        rec.hits = r.hits;
        rec.steps = r.steps;
        rec.score = r.score;
        rec.max1sDamage = max1sDamageOne(r);
        rec.softlock = classifySoftlock(r, duration);
        if (!Number.isFinite(r.time) || !r.hash) rec.errors.push("run result 含非有限值或缺 hash");
      } catch (e) {
        rec.errors.push(e?.message ?? String(e));
        rec.softlock = true;
        rec.time = 0; rec.wave = 0; rec.kills = 0; rec.accuracy = 0; rec.hash = null;
        rec.status = "error"; rec.damageTaken = 0; rec.levels = 0; rec.steps = 0;
      }
      rows.push(rec);
    }
  }
  return rows;
}

function buildTrace(resolved, seeds, runs, meta) {
  // gates.mjs 闸门 01 读顶层 spec.genre；运行时规格把 genre 放在 meta.genre，
  // 这里在 trace 层补一个镜像字段，不回写运行时规格本身。
  const traceSpec = { ...resolved.spec, genre: resolved.spec.meta?.genre };
  return {
    tool: "PLAYSMITH offline runner",
    version: "3.0.0",
    createdAt: new Date().toISOString(),
    brief: resolved.brief,
    specHash: resolved.specHash,
    spec: traceSpec,
    source: resolved.source,
    range: resolved.range,
    intent: resolved.intent,
    personas: personas(),
    seeds,
    pageReport: {
      score: defaultReport().final.score,
      specHash: defaultReport().final.specHash,
    },
    runs,
    ...meta,
  };
}

function fingerprint(resolved, runs) {
  return {
    specHash: resolved.specHash,
    runs: runs.map((r) => `${r.persona}|${r.seed}|${r.hash}`).sort(),
  };
}

function runGridOnce(brief, baseSeed, runsTarget, specPath = "") {
  const resolved = resolveSpec(brief, specPath);
  const seeds = seedList(baseSeed, Math.ceil(runsTarget / personas().length));
  const runs = playGrid(resolved.spec, seeds, runsTarget);
  return { resolved, seeds, runs };
}

function writeTrace(trace, outDir, name) {
  mkdirSync(outDir, { recursive: true });
  const tracePath = resolve(outDir, name);
  writeFileSync(tracePath, JSON.stringify(trace, null, 2) + "\n", "utf8");
  return tracePath;
}

function invokeGates(tracePath, outDir) {
  const verdictPath = resolve(outDir, "verdict.md");
  const res = spawnSync(process.execPath, [GATES, "--trace", tracePath, "--out", verdictPath], {
    stdio: "inherit",
  });
  return { verdictPath, exitCode: res.status ?? 1 };
}

function main() {
  const outDir = resolve(get("out", process.cwd()));
  const baseSeed = Number(get("seed", "42"));
  const runsTarget = Number(get("runs", "27"));
  const brief = get("brief", "");
  const specPath = get("spec", "");

  if (has("verify")) return verifyMode({ outDir, baseSeed, runsTarget, brief, specPath });

  const { resolved, seeds, runs } = runGridOnce(brief, baseSeed, runsTarget, specPath);
  const trace = buildTrace(resolved, seeds, runs, { seed: baseSeed, runsTarget });
  const tracePath = writeTrace(trace, outDir, "trace.json");

  console.log(`[RUNNER] brief: ${resolved.brief}`);
  console.log(`[RUNNER] specHash ${resolved.specHash} · ${runs.length} 局 · 种子 [${seeds.join(", ")}]`);

  const { verdictPath, exitCode } = invokeGates(tracePath, outDir);
  console.log(`[RUNNER] trace -> ${tracePath}`);
  console.log(`[RUNNER] verdict -> ${verdictPath}`);
  process.exit(exitCode);
}

function verifyMode({ outDir, baseSeed, runsTarget, brief, specPath }) {
  console.log("[VERIFY] 第一轮：同 brief 同种子");
  const a = runGridOnce(brief, baseSeed, runsTarget, specPath);
  const fpA = fingerprint(a.resolved, a.runs);

  console.log("[VERIFY] 第二轮：同 brief 同种子复跑");
  const b = runGridOnce(brief, baseSeed, runsTarget, specPath);
  const fpB = fingerprint(b.resolved, b.runs);

  const sameParamsMatch = JSON.stringify(fpA) === JSON.stringify(fpB);

  console.log("[VERIFY] 第三轮：换一条 brief");
  const alternate = brief && brief.trim() ? BASE_ALTERNATE_BRIEF : BASE_ALTERNATE_BRIEF;
  const c = runGridOnce(alternate, baseSeed, runsTarget);
  const fpC = fingerprint(c.resolved, c.runs);
  const differentBriefDiffers = fpA.specHash !== fpC.specHash;

  const report = {
    checkedAt: new Date().toISOString(),
    baseSeed,
    runsTarget,
    briefA: a.resolved.brief,
    specHashA: fpA.specHash,
    specHashC: fpC.specHash,
    sameParamsMatch,
    differentBriefDiffers,
    sampleA: fpA.runs.slice(0, 3),
    sampleB: fpB.runs.slice(0, 3),
  };
  mkdirSync(outDir, { recursive: true });
  const verifyPath = resolve(outDir, "verify.json");
  writeFileSync(verifyPath, JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log(`[VERIFY] 同参数两轮指纹一致: ${sameParamsMatch ? "PASS" : "FAIL"}`);
  console.log(`[VERIFY] 换 brief 指纹不同: ${differentBriefDiffers ? "PASS" : "FAIL"}（${fpA.specHash} vs ${fpC.specHash}）`);
  console.log(`[VERIFY] 证据 -> ${verifyPath}`);

  const ok = sameParamsMatch && differentBriefDiffers;
  process.exit(ok ? 0 : 1);
}

if (process.argv[1] && import.meta.url === new URL(`file://${process.argv[1].replace(/\\/g, "/")}`).href) {
  main();
}
