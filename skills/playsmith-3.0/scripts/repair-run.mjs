#!/usr/bin/env node
/**
 * repair-run.mjs — 有界修复闭环 CLI（离线，零联网）
 *
 *   node scripts/repair-run.mjs [--brief "<一句话>"] [--spec <spec.json>]
 *                               [--runs 27] [--seed 42] [--max-rounds 4] [--out <dir>]
 *
 * 默认 brief（已知基线 9 PASS / 1 FAIL，闸门 07 老手存活不足）：
 *   做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟
 *
 * --spec <file>：吃一份起始规格 JSON（可来自 spec-scaffold.mjs 的输出），
 *   不传则由 brief 离线解析出初始规格。
 *
 * 接受信号（连续分数）：score = passCount*100 - bandDistance - 20*其它FAIL；
 *   bandDistance：老手平均存活 <60s 记 (60-avgVet)，>300s 记 (avgVet-300)，带内 0。
 *   score 上升才保留补丁，否则回滚。
 *
 * 落盘：
 *   repair-trace.json  逐轮 trace 摘要 + 最终规格（含每轮假设/改动/分数/接受回滚）
 *   repair-log.md      轮次表：R0 基线 / R1..Rn 的假设、改动、pass/avgVet/bandDistance/score、
 *                      ACCEPTED / ROLLED BACK / FINAL
 *
 * 退出码：
 *   0 — 最终 10/10 过闸；
 *   2 — 四轮修不动，拒绝交付（打印“4 轮未过，拒绝交付”）。
 *
 * 不改 gates.mjs、不删种子、不放宽阈值；修复只动规格参数。
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";
import { runRepairLoop } from "../lib/repair-loop.mjs";

const DEFAULT_BRIEF = "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟";

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};

const brief = get("brief", DEFAULT_BRIEF);
const specFile = get("spec", "");
const runsTarget = Number(get("runs", "27"));
const baseSeed = Number(get("seed", "42"));
const maxRounds = Number(get("max-rounds", "4"));
const outDir = resolve(get("out", process.cwd()));

let raw0 = null;
if (specFile) {
  raw0 = JSON.parse(readFileSync(resolve(specFile), "utf8"));
}

mkdirSync(outDir, { recursive: true });

const report = runRepairLoop({ brief, raw0, runs: runsTarget, maxRounds, baseSeed, outDir });

/* -------------------------------------------------------------------------- */
/* repair-trace.json                                                           */
/* -------------------------------------------------------------------------- */

const tracePath = resolve(outDir, "repair-trace.json");
writeFileSync(tracePath, JSON.stringify(report, null, 2) + "\n", "utf8");

/* -------------------------------------------------------------------------- */
/* repair-log.md                                                               */
/* -------------------------------------------------------------------------- */

function fmtChanges(changes) {
  if (!changes || changes.length === 0) return "—";
  return changes
    .map((c) => `${c.path}: ${c.before} → ${c.after}（${c.note}）`)
    .join("<br>");
}

function fmtNum(v) {
  return Number.isFinite(v) ? v.toFixed(1) : "—";
}

function metricCells(m) {
  return {
    pass: m.pass,
    avgVet: fmtNum(m.avgVet),
    band: fmtNum(m.bandDistance),
    score: fmtNum(m.score),
  };
}

const lines = [];
lines.push("# 有界修复闭环记录（离线复跑 · 连续分数信号）");
lines.push("");
lines.push(`- brief：${report.brief}`);
if (specFile) lines.push(`- 起始规格：${specFile}`);
lines.push(`- 每轮局数：${report.runsTarget} · 基准种子：${report.baseSeed} · 验收种子：[${report.seeds.join(", ")}]`);
lines.push(`- 最大轮次：${maxRounds}`);
lines.push(`- 分数口径：score = passCount×100 − bandDistance − 20×其它FAIL；bandDistance：avgVet<60 记 (60−avgVet)，>300 记 (avgVet−300)，带内 0`);
lines.push("");
lines.push(`- 基线规格哈希：${report.baseline.specHash} · 基线 ${report.baseline.pass} PASS / ${report.baseline.fail} FAIL / ${report.baseline.skip} SKIP · avgVet ${fmtNum(report.baseline.avgVet)}s · bandDistance ${fmtNum(report.baseline.bandDistance)} · score ${fmtNum(report.baseline.score)}`);
lines.push("");
lines.push("| 轮次 | 闸门 | 假设 | 改动（参数 前→后） | PASS | avgVet(s) | bandDistance | score 前→后 | 判定 | 备注 |");
lines.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");

// R0 基线行
const b0 = metricCells(report.baseline);
lines.push(
  `| R0 基线 | 07 难度带内 | 未修复的初始规格，先跑一轮取基线分数。 | — | ${b0.pass} | ${b0.avgVet} | ${b0.band} | ${b0.score} → ${b0.score} | BASELINE | 基线证据：${report.baseline.verdictPath} |`,
);

for (const r of report.rounds) {
  const before = metricCells(r.before);
  const after = metricCells(r.after);
  lines.push(
    `| R${r.round} | ${String(r.gate ?? "—").padStart(2, "0")} ${r.gateName ?? ""} | ${r.assumption} | ${fmtChanges(r.changes)} | ${after.pass} | ${after.avgVet} | ${after.band} | ${before.score} → ${after.score} | ${r.status} | ${r.note} |`,
  );
}

lines.push("");
lines.push("## FINAL");
lines.push("");
lines.push(`- 最终规格哈希：${report.final.specHash}`);
lines.push(`- 最终结果：${report.final.pass} PASS / ${report.final.fail} FAIL / ${report.final.skip} SKIP（共 10 条闸门）`);
lines.push(`- 最终 avgVet：${fmtNum(report.final.avgVet)}s · bandDistance：${fmtNum(report.final.bandDistance)} · score：${fmtNum(report.final.score)}`);
lines.push(`- 判定：${report.accepted ? "10/10 过闸，可交付" : "未过闸，拒绝交付"}`);
lines.push(`- 最终证据：${report.final.verdictPath}`);
lines.push("");
lines.push("判分信号全部来自 scripts/gates.mjs；本记录不改评分函数、不删失败种子、不放宽阈值。");

const logPath = resolve(outDir, "repair-log.md");
writeFileSync(logPath, lines.join("\n") + "\n", "utf8");

/* -------------------------------------------------------------------------- */
/* 控制台输出 + 退出码                                                          */
/* -------------------------------------------------------------------------- */

console.log(`[REPAIR] brief: ${report.brief}`);
console.log(
  `[REPAIR] 基线 ${report.baseline.pass} PASS / ${report.baseline.fail} FAIL · avgVet ${fmtNum(report.baseline.avgVet)}s · band ${fmtNum(report.baseline.bandDistance)} · score ${fmtNum(report.baseline.score)} · 哈希 ${report.baseline.specHash}`,
);
for (const r of report.rounds) {
  const b = r.before;
  const a = r.after;
  console.log(
    `[REPAIR] R${r.round} 闸门 ${r.gate} ${r.gateName} · pass ${b.pass}→${a.pass} · avgVet ${fmtNum(b.avgVet)}→${fmtNum(a.avgVet)} · band ${fmtNum(b.bandDistance)}→${fmtNum(a.bandDistance)} · score ${fmtNum(b.score)}→${fmtNum(a.score)} · ${r.status}`,
  );
}
console.log(
  `[REPAIR] FINAL ${report.final.pass} PASS / ${report.final.fail} FAIL / ${report.final.skip} SKIP · avgVet ${fmtNum(report.final.avgVet)}s · score ${fmtNum(report.final.score)} · 哈希 ${report.final.specHash}`,
);
console.log(`[REPAIR] trace -> ${tracePath}`);
console.log(`[REPAIR] log    -> ${logPath}`);

if (report.accepted) {
  console.log("[REPAIR] 10/10 过闸，可交付。");
  process.exit(0);
} else {
  console.error("4 轮未过，拒绝交付。");
  process.exit(2);
}
