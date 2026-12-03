#!/usr/bin/env node
/**
 * verify-all.mjs — 一条命令串跑全部离线验收，汇总成表。
 *
 * 零 npm 依赖、不开浏览器、不联网。所有产物写到系统临时目录，跑完即清，
 * 不在仓库里留 trace.json / verdict.md / verify.json 等临时文件。
 *
 * 退出码：
 *   0  全部 PASS（SKIP 不计失败）
 *   1  任一 FAIL
 *
 * 用法：
 *   node scripts/verify-all.mjs
 *   npm run verify
 */
import { mkdtempSync, rmSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join, resolve, dirname } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";

const here = dirname(fileURLToPath(import.meta.url));
const root = resolve(here, "..");

const SKILL = join(root, "skills", "playsmith-3.0", "scripts");
const TPL = join(root, "skills", "playsmith-3.0", "examples", "templates", "towerline.html");
const GAZE = join(root, "skills", "gaze-2.0", "gaze.py");

const tmp = mkdtempSync(join(tmpdir(), "playsmith-verify-"));
mkdirSync(join(tmp, "run"), { recursive: true });
mkdirSync(join(tmp, "verify"), { recursive: true });

/** 探测可用的 Python 解释器；找不到返回 null。 */
function detectPython() {
  for (const exe of ["python", "py"]) {
    const r = spawnSync(exe, ["--version"], { encoding: "utf8", timeout: 8000 });
    if (r.status === 0) return exe;
  }
  return null;
}

/** 取输出最后一条非空行作为摘要。 */
function summarize(stdout, stderr) {
  const text = `${stdout ?? ""}\n${stderr ?? ""}`.trim();
  if (!text) return "(无输出)";
  const lines = text.split(/\r?\n/).filter((l) => l.trim());
  return lines[lines.length - 1].trim();
}

function runStep(step) {
  const started = Date.now();
  const res = spawnSync(step.cmd, step.args, {
    cwd: root,
    encoding: "utf8",
    timeout: step.timeout ?? 120_000,
    stdio: ["ignore", "pipe", "pipe"],
  });
  const ms = Date.now() - started;
  const exit = res.status == null ? 1 : res.status;
  return {
    ...step,
    exit,
    ms,
    summary: summarize(res.stdout, res.stderr),
    pass: exit === 0,
  };
}

const steps = [
  {
    id: "playtest",
    name: "竞技场 27 局 + 10 项闸门",
    cmd: process.execPath,
    args: [join(SKILL, "runner.mjs"), "--runs", "27", "--seed", "42", "--out", join(tmp, "run")],
  },
  {
    id: "repro",
    name: "可复现性（同参数指纹一致 / 换 brief 指纹不同）",
    cmd: process.execPath,
    args: [join(SKILL, "runner.mjs"), "--verify", "--out", join(tmp, "verify")],
  },
  {
    id: "td",
    name: "塔防 4 项闸门",
    cmd: process.execPath,
    args: [join(SKILL, "gates-td.mjs"), "--template", TPL, "--out", join(tmp, "td.md")],
  },
  {
    id: "probe",
    name: "行为探针（塔防 / 平台 / 弹幕）",
    cmd: process.execPath,
    args: [join(SKILL, "behavior-probe.mjs")],
  },
  {
    id: "coverage",
    name: "状态覆盖探针",
    cmd: process.execPath,
    args: [join(SKILL, "behavior-coverage.mjs")],
  },
  {
    id: "bench",
    name: "模型实测台离线自检（不算模型成绩）",
    cmd: process.execPath,
    args: [join(SKILL, "model-bench.mjs"), "--selftest", "--out", join(tmp, "bench.json")],
  },
];

const results = [];

// 1) Node 侧步骤
for (const step of steps) results.push(runStep(step));

// 2) gaze.py 自检：Python 不可用记 SKIP，不算失败
const python = detectPython();
if (python) {
  results.push(runStep({
    id: "gaze",
    name: "GAZE 症状卡路由自检",
    cmd: python,
    args: [GAZE, "--selftest"],
  }));
} else {
  results.push({
    id: "gaze",
    name: "GAZE 症状卡路由自检",
    cmd: "python",
    args: [GAZE, "--selftest"],
    exit: null,
    ms: 0,
    summary: "SKIP：未找到 python / py 解释器，gaze 自检跳过（不计失败）",
    pass: true,
    skipped: true,
  });
}

// ---------- 汇总表 ----------
const PASS = "PASS";
const FAIL = "FAIL";
const SKIP = "SKIP";

console.log("");
console.log("PLAYSMITH 离线验收汇总");
console.log(`临时目录：${tmp}（跑完自动清理）`);
console.log("");

const header = ["#", "验收项", "结果", "退出码", "耗时", "摘要"];
const rows = results.map((r, i) => {
  const verdict = r.skipped ? SKIP : r.pass ? PASS : FAIL;
  return [String(i + 1), r.name, verdict, r.exit == null ? "—" : String(r.exit), `${r.ms}ms`, r.summary];
});

const widths = header.map((h, i) => Math.max(h.length, ...rows.map((r) => String(r[i]).length)));
const line = (cells) => cells.map((c, i) => String(c).padEnd(widths[i])).join("  ");
console.log(line(header));
console.log(line(widths.map((w) => "-".repeat(w))));
for (const r of rows) console.log(line(r));

const fails = results.filter((r) => !r.skipped && !r.pass);
const skips = results.filter((r) => r.skipped);

console.log("");
console.log(`合计：${results.length - fails.length - skips.length} PASS / ${fails.length} FAIL / ${skips.length} SKIP`);

// 清理临时目录
rmSync(tmp, { recursive: true, force: true });

process.exit(fails.length > 0 ? 1 : 0);
