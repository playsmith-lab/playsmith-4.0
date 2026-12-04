#!/usr/bin/env node
/**
 * report.mjs — 验收证据汇总成一份 Markdown 报告（只读现有产物，不重跑、不补数字）
 *
 * 汇总来源（相对技能根目录，缺哪个就在报告里明确标缺，不编造）：
 *   - verify.json        复现指纹：同参两轮一致 / 换 brief 指纹不同
 *   - trace.json         试玩局数、画像、种子、每局错误与软锁
 *   - verdict.md         arena 十条闸门逐条结论（gates.mjs 产物）
 *   - evidence/audit-baseline.json  审计层 A01–A04 结构判据
 *   - evidence/td-verdict.json      塔防四条专属闸门
 *   - evidence/mutation-report.json 变异测试捕获率
 *
 * 用法：
 *   node scripts/report.mjs                  # 打印到 stdout
 *   node scripts/report.mjs --out report.md  # 落盘
 *   node scripts/report.mjs --help
 *
 * 退出码：汇总成功 0；读取/解析致命错误 1。报告里的 FAIL 不改变本脚本退出码，
 * 交付判定以各闸门原始产物为准。依赖：Node ≥18，零 npm 依赖。
 */
import { readFileSync, writeFileSync, existsSync, mkdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, "..");

const args = process.argv.slice(2);
const has = (k) => args.includes(`--${k}`);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };

if (has("help")) {
  console.log([
    "report.mjs — 验收证据汇总 Markdown 报告",
    "",
    "用法：",
    "  node scripts/report.mjs [--out report.md] [--help]",
    "",
    "只读 verify.json / trace.json / verdict.md / evidence/ 下既有产物；缺文件如实标注。",
  ].join("\n"));
  process.exit(0);
}

function readJson(rel) {
  const abs = resolve(skillRoot, rel);
  if (!existsSync(abs)) return { missing: true, abs };
  try {
    return { missing: false, abs, data: JSON.parse(readFileSync(abs, "utf8")) };
  } catch (e) {
    return { missing: false, abs, parseError: e?.message ?? String(e) };
  }
}

function readText(rel) {
  const abs = resolve(skillRoot, rel);
  if (!existsSync(abs)) return { missing: true, abs };
  try {
    return { missing: false, abs, text: readFileSync(abs, "utf8") };
  } catch (e) {
    return { missing: false, abs, readError: e?.message ?? String(e) };
  }
}

/** 证据字段可能是字符串、数组或嵌套对象；拍平成可读字符串，不输出 [object Object]。 */
function fmtEvidence(v) {
  if (v == null) return "";
  if (typeof v === "string") return v;
  if (Array.isArray(v)) return v.map(fmtEvidence).join("；");
  if (typeof v === "object") {
    const perSeed = Array.isArray(v.perSeed) ? v.perSeed : [];
    const parts = [];
    if (v.rule) parts.push(`规则：${v.rule}`);
    if (perSeed.length) {
      parts.push(perSeed.map((s) => {
        const inner = Object.entries(s)
          .filter(([, val]) => typeof val !== "object")
          .map(([k, val]) => `${k}=${val}`)
          .join(", ");
        return `seed ${s.seed ?? "?"}: ${inner}`;
      }).join("；"));
    }
    const rest = Object.fromEntries(Object.entries(v).filter(([k]) => k !== "rule" && k !== "perSeed"));
    if (Object.keys(rest).length) parts.push(JSON.stringify(rest));
    return parts.join("；");
  }
  return String(v);
}

/** 解析 verdict.md 的闸门表行：| 01 | 名称 | 结论 | 证据 | */
function parseVerdictMd(text) {
  const rows = [];
  const re = /^\|\s*(\d+)\s*\|\s*(.*?)\s*\|\s*(PASS|FAIL|SKIP|PARTIAL)\s*\|\s*(.*?)\s*\|$/;
  for (const line of text.split(/\r?\n/)) {
    const m = re.exec(line.trim());
    if (m) rows.push({ n: m[1], name: m[2], verdict: m[3], evidence: m[4] });
  }
  return rows;
}

const missing = [];
const lines = [];
const push = (s = "") => lines.push(s);

// ---------- 载入证据 ----------
const verify = readJson("verify.json");
const trace = readJson("trace.json");
const verdict = readText("verdict.md");
const audit = readJson(join("evidence", "audit-baseline.json"));
const td = readJson(join("evidence", "td-verdict.json"));
const mutation = readJson(join("evidence", "mutation-report.json"));

for (const [label, r] of [
  ["verify.json", verify],
  ["trace.json", trace],
  ["verdict.md", verdict],
  ["evidence/audit-baseline.json", audit],
  ["evidence/td-verdict.json", td],
  ["evidence/mutation-report.json", mutation],
]) {
  if (r.missing) missing.push(`${label}（缺文件，未采集，不编数字）`);
  else if (r.parseError) missing.push(`${label}（解析失败: ${r.parseError}）`);
  else if (r.readError) missing.push(`${label}（读取失败: ${r.readError}）`);
}

// ---------- 概览 ----------
const traceData = trace.data ?? null;
const verifyData = verify.data ?? null;
const verdictRows = verdict.text ? parseVerdictMd(verdict.text) : [];
const failRows = [...verdictRows.filter((r) => r.verdict === "FAIL" || r.verdict === "PARTIAL")];

push("# PLAYSMITH 验收汇总报告");
push("");
push(`- 生成时间：${new Date().toISOString()}`);
push(`- 技能根目录：${skillRoot}`);
push("");

if (traceData) {
  const runs = Array.isArray(traceData.runs) ? traceData.runs : [];
  const errRuns = runs.filter((r) => (r.errors ?? []).length > 0).length;
  const softRuns = runs.filter((r) => r.softlock).length;
  push("## 概览");
  push("");
  push(`- brief：${traceData.brief ?? "（未记录）"}`);
  push(`- 规格指纹：${traceData.specHash ?? "（未记录）"}`);
  push(`- 试玩局数：${runs.length}`);
  push(`- 画像：${Array.isArray(traceData.personas) ? traceData.personas.join(" / ") : "（未记录）"}`);
  push(`- 种子：${Array.isArray(traceData.seeds) ? traceData.seeds.join(", ") : "（未记录）"}`);
  push(`- 有 error 的局：${errRuns}；软锁局：${softRuns}`);
  push("");
} else {
  push("## 概览");
  push("");
  push(`- trace.json ${verify.missing ? "缺文件" : "不可用"}，局数 / 指纹 / 错误局数无法汇总。`);
  push("");
}

// ---------- 复现指纹 ----------
push("## 复现指纹（verify.json）");
push("");
if (verifyData) {
  push(`- 校验时间：${verifyData.checkedAt ?? "（未记录）"}`);
  push(`- 基准种子：${verifyData.baseSeed ?? "（未记录）"}；目标局数：${verifyData.runsTarget ?? "（未记录）"}`);
  push(`- 指纹 A（首轮 brief）：${verifyData.specHashA ?? "（未记录）"}`);
  push(`- 指纹 C（换 brief）：${verifyData.specHashC ?? "（未记录）"}`);
  push(`- 同参数两轮指纹一致：${verifyData.sameParamsMatch === true ? "PASS" : verifyData.sameParamsMatch === false ? "FAIL" : "（未记录）"}`);
  push(`- 换 brief 指纹不同：${verifyData.differentBriefDiffers === true ? "PASS" : verifyData.differentBriefDiffers === false ? "FAIL" : "（未记录）"}`);
  if (Array.isArray(verifyData.sampleA) && verifyData.sampleA.length) {
    push(`- 首轮样本：${verifyData.sampleA.join(" · ")}`);
  }
} else {
  push("- verify.json 缺文件或不可用，复现性结论无法汇总。");
}
push("");

// ---------- arena 十条闸门 ----------
push("## arena 十条闸门（verdict.md）");
push("");
if (verdictRows.length) {
  const pass = verdictRows.filter((r) => r.verdict === "PASS").length;
  const fail = verdictRows.filter((r) => r.verdict === "FAIL").length;
  const skip = verdictRows.filter((r) => r.verdict === "SKIP").length;
  const partial = verdictRows.filter((r) => r.verdict === "PARTIAL").length;
  push(`- 汇总：${pass} PASS / ${fail} FAIL / ${partial} PARTIAL / ${skip} SKIP`);
  push("");
  push("| # | 闸门 | 结论 | 证据 |");
  push("| --- | --- | --- | --- |");
  for (const r of verdictRows) push(`| ${r.n} | ${r.name} | ${r.verdict} | ${r.evidence} |`);
} else {
  push("- verdict.md 缺文件或未解析到闸门表，十条结论无法汇总。");
}
push("");

// ---------- 审计层 ----------
push("## 审计层结构判据（evidence/audit-baseline.json）");
push("");
if (audit.data && Array.isArray(audit.data.result)) {
  push(`- brief：${audit.data.brief ?? "（未记录）"}；指纹：${audit.data.specHash ?? "（未记录）"}`);
  push("");
  push("| ID | 判据 | 结论 | 证据 |");
  push("| --- | --- | --- | --- |");
  for (const a of audit.data.result) {
    push(`| ${a.id} | ${a.name} | ${a.verdict} | ${a.evidence ?? ""} |`);
    if (a.verdict === "FAIL" || a.verdict === "PARTIAL") failRows.push({ n: a.id, name: a.name, verdict: a.verdict, evidence: a.evidence ?? "" });
  }
} else {
  push("- audit-baseline.json 缺文件或不可用，A01–A04 结论无法汇总。");
}
push("");

// ---------- 塔防四条 ----------
push("## 塔防专属闸门（evidence/td-verdict.json）");
push("");
if (td.data) {
  const sum = td.data.summary ?? {};
  push(`- 模板：${td.data.templateName ?? "（未记录）"}；汇总：${sum.pass ?? "?"} PASS / ${sum.fail ?? "?"} FAIL / ${sum.skip ?? "?"} SKIP`);
  if (Array.isArray(td.data.gates)) {
    push("");
    push("| ID | 闸门 | 结论 | 证据 |");
    push("| --- | --- | --- | --- |");
    for (const g of td.data.gates) {
      const ev = fmtEvidence(g.evidence ?? g.detail ?? "");
      push(`| ${g.id ?? g.n ?? "?"} | ${g.name ?? g.gate ?? ""} | ${g.verdict ?? g.status ?? "?"} | ${ev} |`);
      if (g.verdict === "FAIL" || g.status === "FAIL") failRows.push({ n: g.id ?? "?", name: g.name ?? "", verdict: "FAIL", evidence: ev });
    }
  }
} else {
  push("- td-verdict.json 缺文件或不可用，塔防四条结论无法汇总。");
}
push("");

// ---------- 变异测试 ----------
push("## 变异测试（evidence/mutation-report.json）");
push("");
if (mutation.data?.aggregate) {
  const agg = mutation.data.aggregate;
  push(`- 变异体总数：${agg.total ?? "?"}；被闸门拦下：${agg.blockedCount ?? "?"}；漏网：${agg.survivedCount ?? "?"}`);
  push(`- FAIL 捕获率：${typeof agg.failCaptureRate === "number" ? (agg.failCaptureRate * 100).toFixed(1) + "%" : "?"}（阈值 ${typeof agg.threshold === "number" ? (agg.threshold * 100).toFixed(0) + "%" : "?"}）`);
  push(`- 达标：${agg.pass === true ? "PASS" : agg.pass === false ? "FAIL" : "（未记录）"}`);
} else {
  push("- mutation-report.json 缺文件或不可用，变异捕获率无法汇总。");
}
push("");

// ---------- 失败项 ----------
push("## 失败项清单");
push("");
if (failRows.length === 0) {
  push("- 已汇总到的证据里没有 FAIL / PARTIAL 项；SKIP 不计入通过。");
} else {
  push("| 编号 | 名称 | 结论 | 证据 |");
  push("| --- | --- | --- | --- |");
  for (const r of failRows) push(`| ${r.n} | ${r.name} | ${r.verdict} | ${r.evidence} |`);
}
push("");

// ---------- 缺文件 ----------
push("## 缺文件 / 不可用清单");
push("");
if (missing.length === 0) {
  push("- 汇总涉及的证据文件均已读取。");
} else {
  for (const m of missing) push(`- ${m}`);
}
push("");
push("口径：本报告只搬运既有产物里的数字；缺证据的项写缺文件，不补跑、不估算。SKIP 不代表通过。");

const md = lines.join("\n") + "\n";
const out = get("out", "");
if (out) {
  const abs = resolve(out);
  mkdirSync(dirname(abs), { recursive: true });
  writeFileSync(abs, md, "utf8");
  console.log(`[REPORT] 报告 -> ${abs}（${missing.length} 项缺文件/不可用）`);
} else {
  console.log(md);
}

process.exit(0);
