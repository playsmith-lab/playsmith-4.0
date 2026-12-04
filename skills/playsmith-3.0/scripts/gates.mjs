#!/usr/bin/env node
/**
 * PLAYSMITH 闸门判分器（离线版）
 *
 * 读页面导出的 trace.json，按 references/gates.md 的 10 条判据逐项出结论。
 * 缺字段就写"证据不足"，不猜、不补、不把没跑的算成通过。
 *
 *   node scripts/gates.mjs --trace trace.json --out verdict.md
 *   node scripts/gates.mjs --selftest
 */
import { readFileSync, writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { rangeCheck } from "../lib/arena-runtime.mjs";

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

function judge(trace) {
  const runs = Array.isArray(trace?.runs) ? trace.runs : [];
  const spec = trace?.spec ?? null;
  const has = (f) => runs.length > 0 && runs.every((r) => r?.[f] !== undefined && r?.[f] !== null);
  const out = [];
  const add = (n, name, verdict, evidence) => out.push({ n, name, verdict, evidence });

  // 01 编译通过
  if (!spec) add(1, "编译通过", "SKIP", "trace 里没有 spec，无法判断");
  else if (!spec.genre) add(1, "编译通过", "FAIL", "spec 缺 genre");
  else add(1, "编译通过", "PASS", `genre=${spec.genre}, hash=${trace.specHash ?? "未记录"}`);

  // 02 首屏非空
  if (!has("time")) add(2, "首屏非空", "SKIP", "缺每局 time 字段");
  else add(2, "首屏非空", runs.every((r) => r.time > 0) ? "PASS" : "FAIL", `最短单局 ${Math.min(...runs.map((r) => r.time))}s`);

  // 03 控制台无 error
  if (!runs.some((r) => r.errors !== undefined)) add(3, "控制台无 error", "SKIP", "trace 未采集 errors");
  else {
    const bad = runs.filter((r) => (r.errors ?? []).length > 0).length;
    add(3, "控制台无 error", bad === 0 ? "PASS" : "FAIL", `${bad}/${runs.length} 局有 error`);
  }

  // 04 核心交互可完成
  if (!has("kills")) add(4, "核心交互可完成", "SKIP", "缺 kills 字段");
  else {
    const alive = runs.filter((r) => r.kills > 0).length;
    add(4, "核心交互可完成", alive === runs.length ? "PASS" : alive > 0 ? "PARTIAL" : "FAIL", `${alive}/${runs.length} 局产生击杀`);
  }

  // 05 无软锁
  if (!runs.some((r) => r.softlock !== undefined)) add(5, "无软锁", "SKIP", "trace 未采集 softlock");
  else {
    const stuck = runs.filter((r) => r.softlock).length;
    add(5, "无软锁", stuck === 0 ? "PASS" : "FAIL", `${stuck} 局软锁`);
  }

  // 06 同种子可复现
  const seeded = runs.filter((r) => r.seed !== undefined && r.hash);
  if (seeded.length < 2) add(6, "同种子可复现", "SKIP", "缺 seed/hash 对");
  else {
    const map = new Map();
    let bad = 0;
    for (const r of seeded) {
      const key = `${r.seed}|${r.persona ?? ""}`;
      if (map.has(key) && map.get(key) !== r.hash) bad++;
      map.set(key, r.hash);
    }
    add(6, "同种子可复现", bad === 0 ? "PASS" : "FAIL", `${bad} 组同种子指纹分叉`);
  }

  // 07 难度带内
  const vet = runs.filter((r) => (r.persona ?? "") === "veteran" || r.persona === "老手");
  if (vet.length === 0 || vet.some((r) => r.time === undefined)) add(7, "难度带内", "SKIP", "没有老手画像的 time");
  else {
    const avg = vet.reduce((a, r) => a + r.time, 0) / vet.length;
    add(7, "难度带内", avg >= 90 && avg <= 200 ? "PASS" : "FAIL", `老手平均存活 ${avg.toFixed(0)}s（带 90–200s）`);
  }

  // 08 成长曲线不塌
  if (!has("kills") || !has("wave")) add(8, "成长曲线不塌", "SKIP", "缺 kills/wave");
  else {
    const ok = runs.every((r) => (r.wave <= 1 ? true : r.kills >= r.wave - 1));
    add(8, "成长曲线不塌", ok ? "PASS" : "FAIL", "按 kills ≥ wave−1 的粗判据");
  }

  // 09 TTK 与命中率
  if (!has("accuracy")) add(9, "TTK 与命中率达标", "SKIP", "缺 accuracy");
  else {
    const avg = runs.reduce((a, r) => a + r.accuracy, 0) / runs.length;
    add(9, "TTK 与命中率达标", avg >= 0.30 && avg <= 0.75 ? "PASS" : "FAIL", `平均命中率 ${(avg * 100).toFixed(1)}%（带 30–75%）`);
  }

  // 10 1 秒爆发公平
  if (!runs.some((r) => r.max1sDamage !== undefined)) add(10, "1 秒爆发公平", "SKIP", "trace 未采集 max1sDamage");
  else {
    const worst = Math.max(...runs.map((r) => r.max1sDamage ?? 0));
    add(10, "1 秒爆发公平", worst <= 40 ? "PASS" : "FAIL", `最大 1 秒掉血 ${worst}（上限 40）`);
  }

  const pass = out.filter((g) => g.verdict === "PASS").length;
  const fail = out.filter((g) => g.verdict === "FAIL").length;
  const skip = out.filter((g) => g.verdict === "SKIP").length;
  return { gates: out, pass, fail, skip, runs: runs.length, specHash: trace?.specHash ?? null };
}

function render(r) {
  const lines = [];
  lines.push(`# 验收报告${r.specHash ? ` · ${r.specHash}` : ""}`);
  lines.push("");
  lines.push(`- 试玩局数：${r.runs}`);
  lines.push(`- 结果：${r.pass} PASS / ${r.fail} FAIL / ${r.skip} 证据不足`);
  lines.push(`- 判定：${r.fail === 0 && r.skip === 0 ? "交付" : r.fail > 0 ? "拒绝交付" : "证据不全，不能交付"}`);
  lines.push("");
  lines.push("| # | 闸门 | 结论 | 证据 |");
  lines.push("| --- | --- | --- | --- |");
  for (const g of r.gates) lines.push(`| ${String(g.n).padStart(2, "0")} | ${g.name} | ${g.verdict} | ${g.evidence} |`);
  lines.push("");
  lines.push("缺字段的项写 SKIP，不代表通过。补齐 trace 后重跑。");
  return lines.join("\n");
}

// --brief 单独使用时只做品类错配守卫：brief 不在能力内就 exit 2，绝不出具 PASS。
// （VERIFY.md V6 用的就是这条入口；以前文档写了、代码没实现。）
if (args.includes("--brief") && !args.includes("--trace")) {
  const brief = get("brief", "");
  const range = rangeCheck(brief);
  if (!range.ok) {
    const md = [
      "# 验收报告 · 品类错配",
      "",
      `- brief：${brief}`,
      `- 判定：REJECT（exit 2）`,
      `- 原因：${range.reason || "不在当前能力内"}`,
      `- 映射：${range.requested} → ${range.mappedCn}（${range.mapped}）`,
      "",
      "arena 十条闸门不覆盖该品类，不能拿 arena 全绿冒充这一类验收。",
      "",
    ].join("\n");
    const out = get("out", ".verify/brief-gate.md");
    if (out) {
      mkdirSync(dirname(resolve(out)), { recursive: true });
      writeFileSync(resolve(out), md, "utf8");
      console.error(`[GATES] REJECT 报告 -> ${out}`);
    }
    console.error(`[GATES] REJECT 品类错配：${range.requested} → ${range.mappedCn}（${range.reason}）`);
    process.exit(2);
  }
  console.log(`[GATES] brief 落在支持品类内：${range.mappedCn}（genre=${range.mapped}）`);
  process.exit(0);
}

const selftest = args.includes("--selftest");
let trace;
if (selftest) {
  trace = {
    specHash: "selftest-0001",
    spec: { genre: "arena" },
    runs: [
      { time: 128, kills: 34, wave: 6, accuracy: 0.42, seed: 42, persona: "novice", hash: "a1", errors: [], softlock: false, max1sDamage: 12 },
      { time: 96, kills: 21, wave: 4, accuracy: 0.31, seed: 42, persona: "novice", hash: "a1", errors: [], softlock: false, max1sDamage: 15 },
      { time: 180, kills: 58, wave: 9, accuracy: 0.55, seed: 42, persona: "veteran", hash: "b2", errors: [], softlock: false, max1sDamage: 22 },
    ],
  };
} else {
  const p = get("trace", "trace.json");
  trace = JSON.parse(readFileSync(resolve(p), "utf8"));
}
const TD_ROUTE = /塔防|守塔|防御塔|tower\s*defense|tower-defense/i;
if (trace?.brief && TD_ROUTE.test(trace.brief) && trace?.spec?.genre !== "tower-defense") {
  console.error(
    `[GATES] 品类路由拦截：brief 是塔防，但编译成 genre=${trace?.spec?.genre}。` +
      `塔防请用 scripts/gates-td.mjs 判分，arena 十条闸门不覆盖塔防，不能拿 arena 全绿冒充塔防验收。`
  );
  process.exit(2);
}

const result = judge(trace);

// 反向用例：证明判据真的能判死，而不只是对良性样本点头
if (selftest) {
  const base = trace.runs[0];
  const cases = [
    { label: "老手存活 400s（出 90–200s 带）", gate: 7, runs: [{ ...base, persona: "veteran", time: 400 }] },
    { label: "平均命中率 5%（低于 30%）", gate: 9, runs: [{ ...base, accuracy: 0.05 }] },
    { label: "1 秒掉血 100（超上限 40）", gate: 10, runs: [{ ...base, max1sDamage: 100 }] },
    { label: "控制台有 error", gate: 3, runs: [{ ...base, errors: ["TypeError: x is undefined"] }] },
    { label: "同种子指纹分叉", gate: 6, runs: [{ ...base, seed: 7, persona: "novice", hash: "h1" }, { ...base, seed: 7, persona: "novice", hash: "h2" }] },
  ];
  let caught = 0;
  for (const c of cases) {
    const r = judge({ ...trace, runs: c.runs });
    const g = r.gates.find((x) => x.n === c.gate);
    const ok = Boolean(g) && g.verdict === "FAIL";
    if (ok) caught += 1;
    console.log(`[GATES][selftest] ${ok ? "拦住" : "漏网"} · ${c.label} -> 闸门 ${String(c.gate).padStart(2, "0")} ${g ? g.verdict : "缺失"}`);
  }
  console.log(`[GATES][selftest] 反向用例 ${caught}/${cases.length} 拦住`);
  if (caught !== cases.length) {
    console.error("[GATES][selftest] 有判据判不死，自检不通过");
    process.exit(1);
  }
}

const md = render(result);
const out = get("out", selftest ? "" : "verdict.md");
if (out) {
  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), md, "utf8");
  console.log(`[GATES] ${result.pass} PASS / ${result.fail} FAIL / ${result.skip} SKIP -> ${out}`);
} else {
  console.log(md);
}
process.exit(result.fail > 0 ? 1 : 0);
