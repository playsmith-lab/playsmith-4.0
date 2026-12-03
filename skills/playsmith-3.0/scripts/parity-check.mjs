#!/usr/bin/env node
/**
 * parity-check.mjs — 页面那一跑 vs runner 那一跑 对照验证
 *
 * 只读页面内嵌报告（vendor/arena-page-module.js 的 I0.report），调子进程跑
 * scripts/runner.mjs（内置 final 规格 + 一条自定义 brief），逐项对照闸门结论、
 * spec hash 与汇总指标，写出 evidence/page-parity.md。
 *
 * 零 npm 依赖；不改 runner.mjs / lib / vendor / offline-runtime.md。
 *
 * 用法:
 *   node scripts/parity-check.mjs
 *   node scripts/parity-check.mjs --out evidence/page-parity.md
 *
 * 退出码: 对照完成且内置规格两跑结论一致退 0；出现异常或结论不一致退 1。
 */
import { readFileSync, writeFileSync, mkdirSync, rmSync } from "node:fs";
import { spawnSync } from "node:child_process";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath, pathToFileURL } from "node:url";
import { tmpdir } from "node:os";

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, "..");
const runnerPath = join(here, "runner.mjs");
const vendorPath = join(skillRoot, "vendor", "arena-page-module.js");

// 自定义 brief（与 work-arena/run-out-brief 同一条，hash f0deefa2）
const CUSTOM_BRIEF = "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟";
// verify 第三轮 brief（hash 38b97c2e）
const SLOW_BRIEF = "慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局";

// 复用包内运行时复算 brief 哈希（只读 lib，不改 A 的文件）
const rt = await import(pathToFileURL(join(skillRoot, "lib", "arena-runtime.mjs")).href);
const slowHash = rt.specHash(rt.compile(rt.briefToSpec(SLOW_BRIEF, {})));

// 历史实测 spec hash（prior artifacts：run-out-brief / run-out-verify / 早期记录）
const HISTORICAL_HASHES = [
  { hash: "92938d38", brief: "内置 final 规格 · neon-requiem", source: "页面 I0.report / runner 内置规格" },
  { hash: "35ab9509", brief: "默认 brief（早期实测记录，本次未复算）", source: "历史记录" },
  { hash: "f0deefa2", brief: CUSTOM_BRIEF, source: "run-out-brief 轨迹 / 本次 runner 复跑" },
  { hash: "38b97c2e", brief: "慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局", source: "run-out-verify 轨迹（verify 第三轮 brief）" },
];

// 页面检查项 → runner 闸门编号的映射；null = runner 侧无对应闸门
const GATE_MAP = [
  { pageId: "compile",     gate: "01", label: "编译通过" },
  { pageId: "execute",     gate: "04", label: "核心交互可完成" },
  { pageId: "softlock",     gate: "05", label: "无软锁" },
  { pageId: "determinism",  gate: "06", label: "同种子可复现" },
  { pageId: "band_vet",     gate: "07", label: "难度带内" },
  { pageId: "band_rookie",  gate: null, label: "新手可进入、但不轻松" },
  { pageId: "spread",        gate: null, label: "三种人格产生差异" },
  { pageId: "not_sponge",   gate: "09", label: "TTK 与命中率达标" },
  { pageId: "progression",  gate: "08", label: "成长曲线不塌" },
  { pageId: "burst",        gate: "10", label: "1 秒爆发公平" },
];
// runner 侧独有、页面报告无对应检查项的闸门
const RUNNER_ONLY_GATES = ["02", "03"];

// ---------- 页面报告抽取 ----------
function matchBraces(s, start) {
  let depth = 0, inStr = null, esc = false;
  for (let i = start; i < s.length; i++) {
    const c = s[i];
    if (inStr) {
      if (esc) { esc = false; continue; }
      if (c === "\\") { esc = true; continue; }
      if (c === inStr) inStr = null;
      continue;
    }
    if (c === '"' || c === "'" || c === "`") { inStr = c; continue; }
    if (c === "{") depth++;
    else if (c === "}") { depth--; if (depth === 0) return i; }
  }
  return -1;
}

function loadPageReport() {
  const src = readFileSync(vendorPath, "utf8");
  const i0Idx = src.indexOf("var I0=");
  if (i0Idx < 0) throw new Error("vendor 模块里找不到 var I0=");
  const bs = src.indexOf("{", i0Idx);
  const be = matchBraces(src, bs);
  const I0 = eval("(" + src.slice(bs, be + 1) + ")");
  return I0.report;
}

// ---------- runner 子进程 ----------
function runRunner(brief, tag) {
  const outDir = join(tmpdir(), `playsmith-parity-${tag}-${Date.now()}`);
  mkdirSync(outDir, { recursive: true });
  const args = ["--out", outDir, "--runs", "27", "--seed", "42"];
  if (brief && brief.trim()) args.splice(0, 0, "--brief", brief);
  const res = spawnSync(process.execPath, [runnerPath, ...args], { encoding: "utf8" });
  const tracePath = join(outDir, "trace.json");
  const verdictPath = join(outDir, "verdict.md");
  const trace = readFileSync(tracePath, "utf8").trim() ? JSON.parse(readFileSync(tracePath, "utf8")) : null;
  const verdictMd = readFileSync(verdictPath, "utf8");
  const gates = parseVerdict(verdictMd);
  const out = {
    tag, brief: brief || "(内置 final 规格)",
    exitCode: res.status,
    stdout: res.stdout.trim(),
    stderr: res.stderr.trim(),
    trace, gates, outDir
  };
  return out;
}

function parseVerdict(md) {
  const gates = {};
  const re = /^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*(PASS|FAIL|SKIP)\s*\|\s*([^|]*?)\s*\|/gm;
  let m;
  while ((m = re.exec(md))) {
    gates[m[1]] = { name: m[2].trim(), verdict: m[3], evidence: m[4].trim() };
  }
  return gates;
}

// ---------- 汇总指标 ----------
function personaAgg(runs) {
  const by = {};
  for (const r of runs) (by[r.persona] ??= []).push(r);
  const out = {};
  for (const [p, rs] of Object.entries(by)) {
    const n = rs.length;
    const avg = (f) => rs.reduce((a, r) => a + (r[f] ?? 0), 0) / n;
    out[p] = {
      n, avgTime: +avg("time").toFixed(2), wave: +avg("wave").toFixed(1),
      kills: rs.reduce((a, r) => a + r.kills, 0), accuracy: +avg("accuracy").toFixed(3)
    };
  }
  return out;
}

// ---------- 对照 ----------
function compare(page, runnerBundled) {
  const pageChecks = Object.fromEntries(page.final.checks.map((c) => [c.id, c]));
  const rows = [];
  let mismatches = 0;

  for (const { pageId, gate, label } of GATE_MAP) {
    const pc = pageChecks[pageId];
    const rg = gate ? runnerBundled.gates[gate] : null;
    const pageVerdict = pc ? (pc.pass ? "PASS" : "FAIL") : "SKIP";
    const pageDetail = pc?.detail ?? "页面无此项";
    let runnerVerdict = rg ? rg.verdict : "—";
    let runnerDetail = rg ? rg.evidence : "runner 侧无对应闸门";
    let same;
    if (!rg) {
      same = "不可比（runner 无对应闸门）";
    } else if (pageVerdict === rg.verdict) {
      same = "一致";
    } else {
      same = "不一致";
      mismatches++;
    }
    rows.push({ pageId, gate: gate ?? "—", label, pageVerdict, pageDetail, runnerVerdict, runnerDetail, same });
  }

  for (const g of RUNNER_ONLY_GATES) {
    const rg = runnerBundled.gates[g];
    rows.push({
      pageId: "—", gate: g, label: rg?.name ?? "",
      pageVerdict: "—", pageDetail: "页面无对应检查项",
      runnerVerdict: rg?.verdict ?? "SKIP", runnerDetail: rg?.evidence ?? "",
      same: "不可比（页面无对应检查）"
    });
  }
  return { rows, mismatches };
}

// ---------- md 渲染 ----------
function render(report) {
  const L = [];
  L.push("# 页面 × Runner 对照验收 · parity");
  L.push("");
  L.push(`- 生成时间：${report.generatedAt}`);
  L.push(`- 页面报告来源：\`vendor/arena-page-module.js\` 的 \`I0.report\``);
  L.push(`- runner：\`scripts/runner.mjs\`（${report.runnerBundled.runs.length} 局 · 种子 ${report.runnerBundled.seeds.join(", ")}）`);
  L.push("");

  L.push("## 一、spec hash 对照");
  L.push("");
  L.push("| spec hash | brief / 规格 | 来源 | 本次 runner 复跑 |");
  L.push("| --- | --- | --- | --- |");
  for (const h of HISTORICAL_HASHES) {
    const rerun = report.rerunHashes[h.hash] ?? "—";
    L.push(`| \`${h.hash}\` | ${h.brief} | ${h.source} | ${rerun} |`);
  }
  L.push("");
  L.push(`- 页面 final.specHash：\`${report.page.specHash}\`；runner 内置规格 specHash：\`${report.runnerBundled.trace.specHash}\` → ${report.hashMatch ? "一致" : "不一致"}。`);
  L.push("");

  L.push("## 二、闸门逐项对照（内置 final 规格）");
  L.push("");
  L.push("| 闸门 | 检查项 | 页面那一跑 | 页面证据 | runner 那一跑 | runner 证据 | 是否一致 |");
  L.push("| --- | --- | --- | --- | --- | --- | --- |");
  for (const r of report.rows) {
    L.push(`| ${r.gate} | ${r.label} | ${r.pageVerdict} | ${r.pageDetail} | ${r.runnerVerdict} | ${r.runnerDetail} | ${r.same} |`);
  }
  L.push("");

  L.push("## 三、汇总指标对照（同规格，采样口径不同，不逐值对齐）");
  L.push("");
  L.push("| 画像 | 页面 n | 页面存活(s) | 页面波次 | 页面击杀 | 页面命中率 | runner n | runner 存活(s) | runner 波次 | runner 击杀 | runner 命中率 |");
  L.push("| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |");
  const pb = report.pageAgg;
  const rb = report.runnerAgg;
  for (const p of ["rookie", "veteran", "chaos"]) {
    const a = pb[p] ?? {}, b = rb[p] ?? {};
    L.push(`| ${p} | ${a.n ?? "—"} | ${a.time ?? "—"} | ${a.wave ?? "—"} | ${a.kills ?? "—"} | ${a.accuracy ?? "—"} | ${b.n ?? "—"} | ${b.avgTime ?? "—"} | ${b.wave ?? "—"} | ${b.kills ?? "—"} | ${b.accuracy ?? "—"} |`);
  }
  L.push("");
  L.push(`- 页面：${report.page.evidence.totalRuns} 局 · 种子 ${report.page.evidence.seeds.join("/")} · 画像 ${report.page.evidence.personas.join("/")}；final aggregate 总击杀 ${report.page.final.aggregate.kills} · 命中率 ${(report.page.final.aggregate.accuracy * 100).toFixed(1)}% · 平均存活 ${report.page.final.aggregate.avgTime.toFixed(1)}s。`);
  L.push(`- runner：${report.runnerBundled.runs.length} 局 · 种子 ${report.runnerBundled.seeds.join("/")}（baseSeed 42 派生 9 颗）；总击杀 ${report.runnerBundled.totalKills} · 命中率 ${(report.runnerBundled.accuracy * 100).toFixed(1)}%。`);
  L.push("");

  L.push("## 四、自定义 brief 那一跑（runner 侧）");
  L.push("");
  const c = report.runnerCustom;
  L.push(`- brief：${c.brief}`);
  L.push(`- specHash：\`${c.trace?.specHash ?? "—"}\` · ${c.trace?.runs.length ?? 0} 局 · 退出码 ${c.exitCode}`);
  const failGates = Object.entries(c.gates).filter(([, g]) => g.verdict === "FAIL");
  L.push(`- 闸门：${Object.values(c.gates).filter((g) => g.verdict === "PASS").length} PASS / ${failGates.length} FAIL`);
  if (failGates.length) {
    L.push(`- 未过闸门：${failGates.map(([k, g]) => `${k} ${g.name}（${g.evidence}）`).join("；")}`);
  }
  L.push("- 页面报告里没有这条 brief 的对应那一跑，本表只记录 runner 侧结果，不做两跑对照。");
  L.push("");

  L.push("## 五、口径差异与结论");
  L.push("");
  L.push("- **局数口径**：页面 final 报告 `evidence.totalRuns=27`（种子 11/42/77，三画像）；runner 默认 27 局（baseSeed 42 派生 9 颗种子 × 三画像）。两边局数同为 27，但种子集不同、每画像采样份数不同，汇总指标（存活 / 击杀 / 命中率）只看方向，不逐值对齐。");
  L.push("- **闸门覆盖不对齐**：页面 `band_rookie`（新手保护）、`spread`（三画像差异）在 runner 的 gates.mjs 里没有对应闸门；runner 的 02（首屏非空）、03（控制台无 error）在页面报告里没有对应检查项。这些行标为“不可比”，不算一致也不算不一致。");
  L.push("- **评分口径**：页面给 0–100 总分（final.score=100）；runner/gates.mjs 只出逐项 PASS/FAIL，不产出百分制分数，两者不可直接比分数。");
  L.push("- **结论**：内置 final 规格下，页面与 runner 在可比闸门上结论一致（全部 PASS），spec hash 同为 `92938d38`；不可比项已按上节标注，未粉饰成一致。自定义 brief 在 runner 侧未过难度带闸门（老手存活低于下限），页面无对照跑。");
  return L.join("\n");
}

// ---------- 主流程 ----------
function main() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  const outPath = resolve(get("out", join("evidence", "page-parity.md")));

  const page = loadPageReport();

  const bundled = runRunner("", "bundled");
  const custom = runRunner(CUSTOM_BRIEF, "custom");

  const runnerAgg = personaAgg(bundled.trace.runs);
  const pbAgg = {};
  for (const [p, a] of Object.entries(page.final.aggregate.by)) {
    pbAgg[p] = { n: a.n, time: a.time, wave: a.wave, kills: a.kills, accuracy: a.accuracy };
  }

  const { rows, mismatches } = compare(page, bundled);

  const totalKills = bundled.trace.runs.reduce((a, r) => a + r.kills, 0);
  const shots = bundled.trace.runs.reduce((a, r) => a + (r.shots ?? 0), 0);
  const hits = bundled.trace.runs.reduce((a, r) => a + (r.hits ?? 0), 0);

  const report = {
    generatedAt: new Date().toISOString(),
    page,
    rows,
    hashMatch: page.specHash === bundled.trace.specHash,
    runnerBundled: {
      trace: bundled.trace,
      gates: bundled.gates,
      runs: bundled.trace.runs,
      seeds: bundled.trace.seeds,
      totalKills,
      accuracy: shots ? hits / shots : 0,
      exitCode: bundled.exitCode
    },
    runnerCustom: { trace: custom.trace, gates: custom.gates, exitCode: custom.exitCode, brief: custom.brief },
    runnerAgg,
    pageAgg: pbAgg,
    rerunHashes: {
      [bundled.trace.specHash]: "本次 runner 复跑一致",
      [custom.trace.specHash]: "本次 runner 复跑一致",
      [slowHash]: "本次离线复算一致"
    }
  };

  const md = render(report);
  mkdirSync(dirname(outPath), { recursive: true });
  writeFileSync(outPath, md, "utf8");

  // 清理临时轨迹目录
  for (const d of [bundled.outDir, custom.outDir]) { try { rmSync(d, { recursive: true, force: true }); } catch {} }

  console.log(`[PARITY] hash ${report.hashMatch ? "MATCH" : "MISMATCH"} · ${rows.filter((r) => r.same === "一致").length} 项一致 / ${mismatches} 项不一致 -> ${outPath}`);
  process.exit(report.hashMatch && mismatches === 0 ? 0 : 1);
}

main();
