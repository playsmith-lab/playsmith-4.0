#!/usr/bin/env node
/**
 * skill-selftest.mjs — 本技能离线自检串跑器（零 npm 依赖，不开浏览器、不联网）
 *
 * 串跑：
 *   1. scripts/gates.mjs --selftest              arena 十条闸门内置样例
 *   2. scripts/gates-audit.mjs --selftest       审计层 A01–A04 内置 final 规格
 *   3. scripts/gates-td.mjs --template ...       塔防四条（产物写到系统临时目录，
 *                                                不回写 evidence/）
 *   4. scripts/gates-plat.mjs --selftest        平台跳跃闸门，若存在才跑；
 *                                                不存在记 SKIP，不算 FAIL
 *   5. scripts/spec-lint.mjs                     对 examples/specs/ 全量规格静态校验
 *
 * 用法：
 *   node scripts/skill-selftest.mjs [--json] [--help]
 *
 * 退出码：全部任务 PASS 退 0；任一任务 FAIL 退 1。SKIP（组件不存在）不计入 FAIL。
 * 依赖：Node ≥18。
 */
import { spawnSync } from "node:child_process";
import { existsSync, mkdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, "..");
const scriptsDir = here;

const args = process.argv.slice(2);
const has = (k) => args.includes(`--${k}`);

if (has("help")) {
  console.log([
    "skill-selftest.mjs — 技能离线自检串跑",
    "",
    "用法：",
    "  node scripts/skill-selftest.mjs [--json]",
    "",
    "串跑 gates / audit / td / 平台闸门（若有）/ spec-lint 全量示例。",
    "退出码：全 PASS 为 0，任一 FAIL 为 1；组件不存在记 SKIP。",
  ].join("\n"));
  process.exit(0);
}

const tmpOut = join(tmpdir(), "playsmith-selftest");
mkdirSync(tmpOut, { recursive: true });

function runTask(name, cmd, argsList, { optional = false } = {}) {
  const entry = { name, cmd: [cmd, ...argsList].join(" "), exitCode: null, status: "FAIL", tail: "" };
  if (optional && !existsSync(cmd)) {
    entry.status = "SKIP";
    entry.tail = "组件不存在，跳过（不计入 FAIL）";
    return entry;
  }
  const res = spawnSync(process.execPath, [cmd, ...argsList], { encoding: "utf8", cwd: skillRoot });
  entry.exitCode = res.status ?? 1;
  const out = `${res.stdout ?? ""}\n${res.stderr ?? ""}`.trim();
  entry.tail = out.split(/\r?\n/).slice(-4).join(" | ");
  entry.status = entry.exitCode === 0 ? "PASS" : "FAIL";
  return entry;
}

const gateScript = (f) => join(scriptsDir, f);

const tasks = [
  runTask("arena 十条闸门自检", gateScript("gates.mjs"), ["--selftest"]),
  runTask("审计层 A01–A04 自检", gateScript("gates-audit.mjs"), ["--selftest"]),
  runTask(
    "塔防四条闸门",
    gateScript("gates-td.mjs"),
    ["--template", join(skillRoot, "examples", "templates", "towerline.html"), "--out", join(tmpOut, "td-verdict.md")],
  ),
  runTask("平台跳跃闸门（若存在）", gateScript("gates-plat.mjs"), ["--selftest"], { optional: true }),
  runTask("规格静态校验（examples/specs 全量）", gateScript("spec-lint.mjs"), []),
];

const pass = tasks.filter((t) => t.status === "PASS").length;
const fail = tasks.filter((t) => t.status === "FAIL").length;
const skip = tasks.filter((t) => t.status === "SKIP").length;
const summary = { pass, fail, skip, total: tasks.length };

if (has("json")) {
  console.log(JSON.stringify({ summary, tasks }, null, 2));
} else {
  for (const t of tasks) {
    console.log(`${t.status.padEnd(4)} ${t.name}（exit ${t.exitCode ?? "—"}）`);
    if (t.tail) console.log(`      ${t.tail}`);
  }
  console.log("");
  console.log(`自检汇总：${pass} PASS / ${fail} FAIL / ${skip} SKIP（共 ${tasks.length} 项）`);
}

process.exit(fail > 0 ? 1 : 0);
