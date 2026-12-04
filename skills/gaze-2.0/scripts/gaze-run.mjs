#!/usr/bin/env node
/**
 * gaze-run.mjs — 金标集跑分（零 npm 依赖，Node ESM；通过子进程调 python gaze.py）
 *
 * 读 assets/goldenset.json：[{ "query", "expect": ["card-id", ...], "group",
 *   "log"?: 日志文本, "probe"?: 探针读数对象, "shot"?: 截图路径 }]
 *
 * 每条用例把证据落到 gaze.py 的真实 CLI 参数上跑一遍。
 * 注意：先跑过 `python gaze.py --help` 核对，gaze.py 的真实参数是
 *   --shot / --log / --probe / --out / --selftest —— 没有 --query。
 * 所以金标条目里的 query 只是人读描述，可路由证据放在 log / probe / shot 字段，
 * 本脚本把它们映射到真实参数，不猜参数名。
 *
 * 候选名单：triage.json 的 matches（按置信度排序）在前，manual_cards（人工核对表）在后。
 *   Top1 命中：期望第一张 == 候选第 1 位；
 *   Top3 命中：任一期望 id 落在候选前 3 位。
 *
 * 用法：
 *   node scripts/gaze-run.mjs                       # 跑默认金标集
 *   node scripts/gaze-run.mjs --goldenset path.json
 *   node scripts/gaze-run.mjs --json
 *   node scripts/gaze-run.mjs --min 0.6             # Top1 低于此线退 1
 *   node scripts/gaze-run.mjs --help
 *
 * 退出码：0 达标；1 Top1 准确率低于 --min，或金标数据 / 运行出错。
 */

import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(SCRIPT_DIR, "..");
const GAZE_PY = path.join(SKILL_DIR, "gaze.py");
const INDEX_FILE = path.join(SKILL_DIR, "cards", "index.json");
const DEFAULT_GOLDENSET = path.join(SKILL_DIR, "assets", "goldenset.json");
const TMP_ROOT = path.join(SKILL_DIR, "out", "gaze-run");
const MIN_CASES_WARN = 40;

const HELP = [
  "gaze-run.mjs — 金标集跑分",
  "",
  "用法：",
  "  node scripts/gaze-run.mjs [--goldenset FILE] [--json] [--min 0.6] [--help]",
  "",
  "金标条目：{ query, expect: [card-id...], group?, log?, probe?, shot? }",
  "退出码：0 达标；1 Top1 低于 --min 或数据 / 运行出错。",
].join("\n");

function parseArgs(argv) {
  const opts = { json: false, help: false, min: 0.6, goldenset: null, python: null };
  for (let i = 2; i < argv.length; i++) {
    const a = argv[i];
    if (a === "--json") opts.json = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else if (a === "--min") opts.min = Number(argv[++i]);
    else if (a === "--goldenset") opts.goldenset = argv[++i];
    else if (a === "--python") opts.python = argv[++i];
    else throw new Error(`未知参数：${a}`);
  }
  return opts;
}

function loadPool() {
  if (!existsSync(INDEX_FILE)) return new Set();
  const idx = JSON.parse(readFileSync(INDEX_FILE, "utf-8"));
  return new Set(idx.map((c) => c.id));
}

function resolvePython(opts) {
  if (opts.python) return opts.python;
  if (process.env.GAZE_PYTHON) return process.env.GAZE_PYTHON;
  return process.platform === "win32" ? "python" : "python3";
}

function runOne(caseNo, entry, opts) {
  const dir = path.join(TMP_ROOT, `case-${String(caseNo).padStart(2, "0")}`);
  mkdirSync(dir, { recursive: true });

  const argv = [GAZE_PY];
  // 证据落盘：用户口语症状（query）作为症状行写进同一 console.txt，
  // 供 gaze.py 关键词层读取；判定 / 排名逻辑（matches、manual、top1/top3）不在此改动。
  const logParts = [];
  if (entry.query) logParts.push(`# 用户症状：${entry.query}`);
  if (entry.log != null) logParts.push(entry.log);
  if (logParts.length) {
    const logPath = path.join(dir, "console.txt");
    writeFileSync(logPath, logParts.join("\n"), "utf-8");
    argv.push("--log", logPath);
  }
  if (entry.probe != null) {
    const probePath = path.join(dir, "probe.json");
    writeFileSync(probePath, JSON.stringify(entry.probe, null, 2), "utf-8");
    argv.push("--probe", probePath);
  }
  if (entry.shot != null) {
    argv.push("--shot", entry.shot);
  }
  const outPath = path.join(dir, "triage.json");
  argv.push("--out", outPath);

  const py = resolvePython(opts);
  const run = spawnSync(py, argv, {
    cwd: SKILL_DIR,
    encoding: "utf-8",
    timeout: 30000,
    windowsHide: true,
  });

  const result = {
    no: caseNo,
    query: entry.query,
    group: entry.group ?? null,
    expect: entry.expect,
    candidates: [],
    top1: false,
    top3: false,
    routed: false,
    status: "ok",
    detail: "",
  };

  if (run.error) {
    result.status = "spawn-error";
    result.detail = String(run.error);
    return result;
  }
  if (run.status !== 0) {
    result.status = "gaze-exit-" + run.status;
    result.detail = (run.stderr || run.stdout || "").trim().slice(0, 300);
    return result;
  }
  if (!existsSync(outPath)) {
    result.status = "no-output";
    result.detail = "gaze.py 未写出排查单";
    return result;
  }

  let triage;
  try {
    triage = JSON.parse(readFileSync(outPath, "utf-8"));
  } catch (e) {
    result.status = "parse-error";
    result.detail = String(e);
    return result;
  }

  const matches = (triage.matches ?? []).map((m) => m.card);
  const manual = (triage.manual_cards ?? []).map((c) => c.id);
  result.candidates = [...matches, ...manual];
  result.routed = matches.some((id) => entry.expect.includes(id));
  result.top1 = entry.expect[0] === result.candidates[0];
  result.top3 = entry.expect.some((id) => result.candidates.slice(0, 3).includes(id));
  return result;
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (e) {
    console.error(e.message);
    console.error(HELP);
    process.exit(1);
  }
  if (opts.help) {
    console.log(HELP);
    return 0;
  }

  const goldenPath = opts.goldenset ?? DEFAULT_GOLDENSET;
  if (!existsSync(goldenPath)) {
    console.error(`找不到金标集：${goldenPath}`);
    process.exit(1);
  }

  let entries;
  try {
    entries = JSON.parse(readFileSync(goldenPath, "utf-8"));
  } catch (e) {
    console.error(`金标集 JSON 解析失败：${e.message}`);
    process.exit(1);
  }
  if (!Array.isArray(entries)) {
    console.error("金标集必须是数组");
    process.exit(1);
  }

  const pool = loadPool();
  const datasetErrors = [];
  entries.forEach((e, i) => {
    if (!e || typeof e.query !== "string" || !Array.isArray(e.expect) || e.expect.length === 0) {
      datasetErrors.push({ index: i, detail: "条目缺 query 或 expect" });
      return;
    }
    for (const id of e.expect) {
      if (pool.size > 0 && !pool.has(id)) {
        datasetErrors.push({ index: i, detail: `期望卡号 ${id} 不在 index.json 卡池` });
      }
    }
  });

  const results = entries.map((e, i) => runOne(i + 1, e, opts));
  const total = results.length;
  const top1 = results.filter((r) => r.top1).length;
  const top3 = results.filter((r) => r.top3).length;
  const routed = results.filter((r) => r.routed).length;
  const runnerErrors = results.filter((r) => r.status !== "ok");

  const rate = (n) => (total === 0 ? 0 : n / total);
  const report = {
    goldenset: goldenPath,
    total,
    top1,
    top3,
    routed,
    top1Rate: Number(rate(top1).toFixed(4)),
    top3Rate: Number(rate(top3).toFixed(4)),
    routedRate: Number(rate(routed).toFixed(4)),
    minAccuracy: opts.min,
    sizeWarn: total < MIN_CASES_WARN,
    datasetErrors,
    runnerErrorCount: runnerErrors.length,
    failures: results
      .filter((r) => !r.top3 || r.status !== "ok")
      .map((r) => ({
        no: r.no,
        query: r.query,
        expect: r.expect,
        actual: r.candidates.slice(0, 5),
        status: r.status,
        routed: r.routed,
      })),
    results,
  };

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    console.log(`金标集：${goldenPath}`);
    console.log(`用例数：${total}`);
    console.log(`Top1 命中率：${top1}/${total} = ${(rate(top1) * 100).toFixed(1)}%`);
    console.log(`Top3 命中率：${top3}/${total} = ${(rate(top3) * 100).toFixed(1)}%`);
    console.log(`自动路由命中：${routed}/${total} = ${(rate(routed) * 100).toFixed(1)}%`);
    if (report.sizeWarn) {
      console.log(`WARN：金标集不足 ${MIN_CASES_WARN} 条（当前 ${total}），仅告警不判失败`);
    }
    if (datasetErrors.length) {
      console.log(`\n数据集错误 ${datasetErrors.length} 条：`);
      for (const d of datasetErrors) console.log(`  #${d.index + 1} ${d.detail}`);
    }
    const fails = report.failures;
    if (fails.length) {
      console.log(`\n错例 ${fails.length} 条：`);
      for (const f of fails) {
        console.log(`  #${f.no} ${f.query}`);
        console.log(`      期望：[${f.expect.join(", ")}] 实际：[${f.actual.join(", ") || "无"}]`);
        if (f.status !== "ok") console.log(`      状态：${f.status}`);
      }
    } else {
      console.log("\n无错例。");
    }
  }

  const fail =
    datasetErrors.length > 0 ||
    runnerErrors.length > 0 ||
    report.top1Rate < opts.min;

  process.exit(fail ? 1 : 0);
}

main();
