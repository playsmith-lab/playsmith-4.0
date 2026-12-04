#!/usr/bin/env node
/**
 * selftest.mjs — 串联验收：卡片结构校验 + 金标集跑分
 *
 * 跑两步：
 *   1. scripts/validate-cards.mjs --json   卡片结构校验
 *   2. scripts/gaze-run.mjs --json         金标集 Top1 / Top3 跑分
 *
 * 口径：
 *   - 卡片校验有错误 → FAIL
 *   - 金标集规模不足 40 条 → 只给 WARN，不判 FAIL
 *   - 其余（数据集错误、运行失败、Top1 低于 0.6）→ FAIL
 *
 * 用法：
 *   node scripts/selftest.mjs
 *   node scripts/selftest.mjs --help
 *
 * 退出码：0 全过；1 任一步 FAIL。
 */

import { spawnSync } from "node:child_process";
import { readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(SCRIPT_DIR, "..");
const GOLDENSET = path.join(SKILL_DIR, "assets", "goldenset.json");
const MIN_CASES = 40;

const HELP = [
  "selftest.mjs — 串联验收（validate-cards + gaze-run）",
  "",
  "用法：",
  "  node scripts/selftest.mjs [--help]",
  "",
  "退出码：0 全过；1 任一步 FAIL。",
].join("\n");

function runNode(script, args) {
  const scriptPath = path.join(SCRIPT_DIR, script);
  const run = spawnSync(process.execPath, [scriptPath, ...args], {
    cwd: SKILL_DIR,
    encoding: "utf-8",
    timeout: 120000,
    windowsHide: true,
  });
  let json = null;
  try {
    json = JSON.parse(run.stdout || "null");
  } catch {
    json = null;
  }
  return { exit: run.status, stdout: run.stdout, stderr: run.stderr, json };
}

function main() {
  if (process.argv.includes("--help") || process.argv.includes("-h")) {
    console.log(HELP);
    return 0;
  }

  const notes = [];
  let overallPass = true;

  // 1. 卡片结构校验
  console.log("== 1/2 卡片结构校验 validate-cards ==");
  const v = runNode("validate-cards.mjs", ["--json"]);
  if (v.json) {
    console.log(`  卡片 ${v.json.passed}/${v.json.total} 通过，错误 ${v.json.errorCount} 条`);
    if (v.json.errorCount > 0) {
      for (const e of v.json.errors.slice(0, 10)) {
        console.log(`  [FAIL] ${e.card} · ${e.category} — ${e.detail}`);
      }
    }
  } else {
    console.log(`  校验脚本输出无法解析：${(v.stderr || v.stdout || "").slice(0, 200)}`);
  }
  const validatePass = v.exit === 0;
  console.log(`  结论：${validatePass ? "PASS" : "FAIL"}\n`);
  overallPass &&= validatePass;

  // 金标集规模：不足给 WARN，不给 FAIL
  let caseCount = 0;
  if (existsSync(GOLDENSET)) {
    try {
      caseCount = JSON.parse(readFileSync(GOLDENSET, "utf-8")).length;
    } catch {
      caseCount = 0;
    }
  }
  if (caseCount < MIN_CASES) {
    notes.push(`WARN：金标集 ${caseCount} 条，不足 ${MIN_CASES} 条（仅告警）`);
  }

  // 2. 金标集跑分
  console.log("== 2/2 金标集跑分 gaze-run ==");
  const g = runNode("gaze-run.mjs", ["--json"]);
  if (g.json) {
    console.log(`  用例 ${g.json.total}；Top1 ${g.json.top1}/${g.json.total} = ${(g.json.top1Rate * 100).toFixed(1)}%`);
    console.log(`  Top3 ${g.json.top3}/${g.json.total} = ${(g.json.top3Rate * 100).toFixed(1)}%`);
    console.log(`  自动路由 ${g.json.routed}/${g.json.total} = ${(g.json.routedRate * 100).toFixed(1)}%`);
    if (g.json.datasetErrors?.length) {
      for (const d of g.json.datasetErrors) console.log(`  [DATA] #${d.index + 1} ${d.detail}`);
    }
    if (g.json.runnerErrorCount > 0) {
      console.log(`  运行出错 ${g.json.runnerErrorCount} 条`);
    }
  } else {
    console.log(`  跑分脚本输出无法解析：${(g.stderr || g.stdout || "").slice(0, 200)}`);
  }
  const gazePass = g.exit === 0;
  console.log(`  结论：${gazePass ? "PASS" : "FAIL"}\n`);
  overallPass &&= gazePass;

  for (const n of notes) console.log(n);
  console.log("");
  console.log(overallPass ? "SELFTEST 结论：ALL PASS" : "SELFTEST 结论：FAIL");
  process.exit(overallPass ? 0 : 1);
}

main();
