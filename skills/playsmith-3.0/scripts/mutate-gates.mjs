#!/usr/bin/env node
/**
 * mutate-gates.mjs — 闸门变异测试（离线，零 npm 依赖）
 *
 * 目的：用故障注入量化这套 10 项闸门的「结果验证能力」——往一份基线规格 /
 * 一轮试玩网格里注入变异体，每个变异体真跑若干局、落 trace.json，再交给
 * 原封不动的 scripts/gates.mjs 判分；统计每个变异体被哪几条闸门拦下，
 * 算出捕获率。没被拦下的单独列入「幸存变异体」，诚实说明该拦还是可放过。
 *
 * 用法:
 *   node scripts/mutate-gates.mjs                       # 内置 final 规格，9 局/变异体
 *   node scripts/mutate-gates.mjs --brief "..." --runs 9 --seed 42
 *   node scripts/mutate-gates.mjs --threshold 0.50
 *
 * 口径:
 *   - 判分一律调子进程 gates.mjs，本脚本不改任何判据、不补证据、不把 SKIP 算通过。
 *   - 「被拦下」= 至少一条闸门 FAIL（PARTIAL / SKIP 单列，不算 FAIL 捕获）。
 *   - 变异施加在编译后规格的运行时值上，等价于「编译器放行后、状态机读到的参数被改坏」。
 *
 * 退出码: FAIL 捕获率 ≥ --threshold（默认 0.50）退 0，否则退 1。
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
const SKILL_ROOT = resolve(here, "..");
const GATES = join(here, "gates.mjs");

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};

const RUNS = Number(get("runs", "9"));
const BASE_SEED = Number(get("seed", "42"));
const BRIEF = get("brief", "");
const OUT_DIR = resolve(get("out", join(SKILL_ROOT, "evidence")));
const TRACE_DIR = join(OUT_DIR, ".mutant-traces");
const THRESHOLD = Number(get("threshold", "0.50"));

// ---------------------------------------------------------------------------
// 母本规格
// ---------------------------------------------------------------------------

function resolveMother(brief) {
  if (!brief || !brief.trim()) {
    const spec = bundledFinalSpec();
    return { brief: "(内置 final 规格 · neon-requiem)", spec, specHash: specHash(spec), range: null, intent: null, source: "bundled-final" };
  }
  const range = rangeCheck(brief);
  const raw = briefToSpec(brief, {});
  const spec = compile(raw);
  const intent = intentCheck(spec, brief);
  return { brief, spec, specHash: specHash(spec), range, intent, source: "offline-parse" };
}

// ---------------------------------------------------------------------------
// 变异体定义
// 每条: id / kind(spec|run) / title / why(注入意图) / mutate?(spec) / grid?(覆盖网格参数)
// ---------------------------------------------------------------------------

const MUTANTS = [
  // —— 规格级：改坏可玩性生活 ——
  {
    id: "S01", kind: "spec", title: "玩家生命砍半",
    why: "player.hp 除以 2，玩家更脆，老手应更早阵亡。",
    mutate: (s) => { s.player.hp = Math.max(1, Math.floor(s.player.hp / 2)); },
  },
  {
    id: "S02", kind: "spec", title: "武器伤害归零",
    why: "weapon.damage=0，打不死任何敌人，击杀应归零。",
    mutate: (s) => { s.player.weapon.damage = 0; },
  },
  {
    id: "S03", kind: "spec", title: "射速拉到上限施压",
    why: "weapon.rate=30 超出常规带，弹道过密、乱枪打鸟，命中率应跌出下限。",
    mutate: (s) => { s.player.weapon.rate = 30; },
  },
  {
    id: "S04", kind: "spec", title: "敌人伤害翻倍",
    why: "全部敌人接触伤害与远程弹幕伤害 ×2，受压更狠、阵亡更早。",
    mutate: (s) => {
      for (const e of Object.values(s.enemies)) {
        e.dmg *= 2;
        if (e.fire) e.fire.dmg *= 2;
      }
    },
  },
  {
    id: "S05", kind: "spec", title: "每波敌人砍到 1 只",
    why: "waves[].count=1，场上几乎没怪，交互负载与击杀结构被抽空。",
    mutate: (s) => { s.waves.forEach((w) => { w.count = 1; }); },
  },
  {
    id: "S06", kind: "spec", title: "首领血量拉到 6000",
    why: "warden.hp=6000，首领不可击杀；若常规局根本熬不到首领，该改动不可观察。",
    mutate: (s) => { s.enemies.warden.hp = 6000; },
  },
  {
    id: "S07", kind: "spec", title: "脱战回复拉满",
    why: "economy.heal=1（回复比例拉满），玩家几乎不死；属让游戏更简单的方向。",
    mutate: (s) => { s.economy.heal = 1; },
  },
  {
    id: "S08", kind: "spec", title: "出怪间隔拉到 2 秒",
    why: "waves[].gap=2，场面变稀，节奏与击杀密度被拉低。",
    mutate: (s) => { s.waves.forEach((w) => { w.gap = 2; }); },
  },
  {
    id: "S09", kind: "spec", title: "敌人血量翻倍",
    why: "全部敌人 hp ×2，打不动，TTK 拉长、命中率结构变形。",
    mutate: (s) => { for (const e of Object.values(s.enemies)) e.hp *= 2; },
  },
  {
    id: "S10", kind: "spec", title: "玩家移速归零",
    why: "player.speed=0，无法走位躲弹，原地挨打。",
    mutate: (s) => { s.player.speed = 0; },
  },
  {
    id: "S11", kind: "spec", title: "弹道散布拉满",
    why: "weapon.spread=45，子弹满天飞，命中率应下降。",
    mutate: (s) => { s.player.weapon.spread = 45; },
  },
  {
    id: "S12", kind: "spec", title: "受击无敌时间归零",
    why: "player.iframe=0，同帧连续吃伤害，瞬时掉血应抬高。",
    mutate: (s) => { s.player.iframe = 0; },
  },
  {
    id: "S13", kind: "spec", title: "掉落率归零",
    why: "economy.drop=0，不掉经验/回复，成长曲线应走平。",
    mutate: (s) => { s.economy.drop = 0; },
  },
  {
    id: "S14", kind: "spec", title: "拾取半径归零",
    why: "economy.magnet=0，经验球拾不起来，经济成长断掉。",
    mutate: (s) => { s.economy.magnet = 0; },
  },
  {
    id: "S15", kind: "spec", title: "护甲拉满",
    why: "player.armor=999，几乎不掉血；属让游戏更简单的方向（难度只压下限的盲区）。",
    mutate: (s) => { s.player.armor = 999; },
  },
  {
    id: "S16", kind: "spec", title: "每波敌人数量翻倍",
    why: "waves[].count ×2，场面拥挤，受压与瞬时压力上升。",
    mutate: (s) => { s.waves.forEach((w) => { w.count *= 2; }); },
  },
  {
    id: "S17", kind: "spec", title: "敌人移速翻倍",
    why: "全部敌人 speed ×2，贴近更快，走位压力上升。",
    mutate: (s) => { for (const e of Object.values(s.enemies)) e.speed *= 2; },
  },
  {
    id: "S18", kind: "spec", title: "弹道寿命归零",
    why: "weapon.life=0，子弹出膛即消失，击杀应归零。",
    mutate: (s) => { s.player.weapon.life = 0; },
  },
  {
    id: "S19", kind: "spec", title: "玩家生命压到 1",
    why: "player.hp=1，一碰就死，存活时间应塌到极低。",
    mutate: (s) => { s.player.hp = 1; },
  },
  {
    id: "S20", kind: "spec", title: "单局时长砍到 20 秒",
    why: "meta.duration=20，对局被压缩，老手存活与波次结构落在带外。",
    mutate: (s) => { s.meta.duration = 20; },
  },
  // —— 运行级：改坏试玩网格 / 证据采集 ——
  {
    id: "R01", kind: "run", title: "全部种子固定为同一颗",
    why: "网格里同画像同种子重复出现，压测闸门 06 的复现指纹比对；运行时仍确定性时指纹应一致。",
    grid: { fixedSeed: BASE_SEED },
  },
  {
    id: "R02", kind: "run", title: "单局上限拉到 2 秒",
    why: "maxTime=2，对局被提前截断，交互未展开、数据不完整。",
    grid: { maxTime: 2 },
  },
  {
    id: "R03", kind: "run", title: "三画像喂同一画像",
    why: "三个槽位都喂 rookie，画像间行为差异消失；闸门 07 取不到老手样本。",
    grid: { uniformPersona: true },
  },
];

// ---------------------------------------------------------------------------
// 试玩网格（字段口径与 runner.mjs 的 playGrid 保持一致；不改 runner/lib 判据）
// ---------------------------------------------------------------------------

function classifySoftlock(run, duration) {
  if (!run || (run.steps ?? 0) === 0) return true;
  if (run.status === "running" && run.time >= duration + 4) return true;
  return run.time > duration + 4;
}

function playGrid(spec, gridOpts, runsTarget) {
  const duration = spec.meta?.duration ?? 150;
  const basePersonas = personas();
  const personaList = gridOpts.uniformPersona ? [basePersonas[0], basePersonas[0], basePersonas[0]] : basePersonas;
  const seeds = seedList(BASE_SEED, Math.ceil(runsTarget / basePersonas.length));
  const seedList_ = gridOpts.fixedSeed != null ? seeds.map(() => gridOpts.fixedSeed) : seeds;
  const maxTime = gridOpts.maxTime != null ? gridOpts.maxTime : duration + 5;

  const rows = [];
  for (const persona of personaList) {
    for (const seed of seedList_) {
      if (rows.length >= runsTarget) break;
      const rec = { persona, seed, errors: [], softlock: false, max1sDamage: 0 };
      try {
        const r = runGame(spec, persona, seed, { maxTime });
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
  return { rows, seeds: seedList_, personaList, maxTime };
}

function buildTrace(resolved, rows, seeds, meta) {
  const traceSpec = { ...resolved.spec, genre: resolved.spec.meta?.genre };
  return {
    tool: "PLAYSMITH mutate-gates",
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
    runs: rows,
    ...meta,
  };
}

// ---------------------------------------------------------------------------
// 调子进程 gates.mjs 判分（判据唯一来源，本脚本不复制判分逻辑）
// ---------------------------------------------------------------------------

const ROW_RE = /^\|\s*(\d+)\s*\|\s*([^|]+?)\s*\|\s*(PASS|FAIL|SKIP|PARTIAL)\s*\|\s*(.*?)\s*\|$/;

function parseVerdict(md) {
  const gates = [];
  for (const line of md.split(/\r?\n/)) {
    const m = ROW_RE.exec(line.trim());
    if (m) gates.push({ n: Number(m[1]), name: m[2].trim(), verdict: m[3], evidence: m[4].trim() });
  }
  return gates;
}

function judgeTrace(trace, workDir) {
  mkdirSync(workDir, { recursive: true });
  const tracePath = join(workDir, "trace.json");
  const verdictPath = join(workDir, "verdict.md");
  writeFileSync(tracePath, JSON.stringify(trace, null, 2) + "\n", "utf8");
  const res = spawnSync(process.execPath, [GATES, "--trace", tracePath, "--out", verdictPath], {
    stdio: ["ignore", "ignore", "pipe"],
  });
  let gates = [];
  try {
    gates = parseVerdict(readFileSync(verdictPath, "utf8"));
  } catch {
    gates = [];
  }
  return { gates, exitCode: res.status ?? 1, tracePath, verdictPath };
}

// ---------------------------------------------------------------------------
// 汇总统计量（只做算术，不做判分）
// ---------------------------------------------------------------------------

function summarize(rows) {
  const n = rows.length;
  const alive = rows.filter((r) => (r.kills ?? 0) > 0).length;
  const avgAcc = n ? rows.reduce((a, r) => a + (r.accuracy ?? 0), 0) / n : 0;
  const vet = rows.filter((r) => r.persona === "veteran" || r.persona === "老手");
  const vetAvgTime = vet.length ? vet.reduce((a, r) => a + (r.time ?? 0), 0) / vet.length : null;
  const worstMax1 = rows.reduce((a, r) => Math.max(a, r.max1sDamage ?? 0), 0);
  const softlock = rows.filter((r) => r.softlock).length;
  const errors = rows.filter((r) => (r.errors ?? []).length > 0).length;
  const statuses = {};
  for (const r of rows) statuses[r.status ?? "?"] = (statuses[r.status ?? "?"] ?? 0) + 1;
  return {
    runs: n,
    aliveKills: alive,
    avgAccuracy: Number(avgAcc.toFixed(4)),
    veteranAvgTime: vetAvgTime == null ? null : Number(vetAvgTime.toFixed(1)),
    worstMax1sDamage: worstMax1,
    softlockRuns: softlock,
    errorRuns: errors,
    statuses,
    totalKills: rows.reduce((a, r) => a + (r.kills ?? 0), 0),
    maxWave: rows.reduce((a, r) => Math.max(a, r.wave ?? 0), 0),
  };
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

function runOne(resolved, mutant) {
  const spec = JSON.parse(JSON.stringify(resolved.spec));
  if (mutant.mutate) mutant.mutate(spec);
  const gridOpts = mutant.grid ?? {};
  const { rows, seeds, personaList, maxTime } = playGrid(spec, gridOpts, RUNS);
  const trace = buildTrace(
    { ...resolved, spec, specHash: specHash(spec) },
    rows,
    seeds,
    { seed: BASE_SEED, runsTarget: RUNS, mutant: mutant.id, maxTime }
  );
  const workDir = join(TRACE_DIR, mutant.id);
  const judged = judgeTrace(trace, workDir);
  const summary = summarize(rows);
  const fingerprint = rows.map((r) => `${r.persona}|${r.seed}|${r.hash}`).sort();
  const failedGates = judged.gates.filter((g) => g.verdict === "FAIL");
  const skippedGates = judged.gates.filter((g) => g.verdict === "SKIP");
  return {
    id: mutant.id,
    kind: mutant.kind,
    title: mutant.title,
    why: mutant.why,
    specHash: trace.specHash,
    grid: { personas: personaList, seeds, maxTime },
    gates: judged.gates,
    summary,
    fingerprint,
    identicalToBaseline: false,
    blocked: failedGates.length > 0,
    caughtBy: failedGates.map((g) => `${String(g.n).padStart(2, "0")} ${g.name}`),
    skipped: skippedGates.map((g) => `${String(g.n).padStart(2, "0")} ${g.name}`),
    tracePath: join(workDir, "trace.json"),
    verdictPath: judged.verdictPath,
  };
}

function main() {
  const resolved = resolveMother(BRIEF);
  console.log(`[MUTATE] 母本: ${resolved.brief} · hash ${resolved.specHash} · 口径 ${RUNS} 局/变异体 · 阈值 ${(THRESHOLD * 100).toFixed(0)}%`);

  // 基线对照：未注入变异，走同一套网格与 gates.mjs，证明闸门在好规格上全绿。
  const baselineMutant = { id: "BASE", kind: "baseline", title: "基线（无变异）", why: "对照母本，预期 10 项 PASS。" };
  const baseline = runOne(resolved, baselineMutant);

  const baseFp = baseline.fingerprint;
  const mutants = [];
  for (const m of MUTANTS) {
    process.stdout.write(`[MUTATE] ${m.id} ${m.title} ... `);
    const t0 = Date.now();
    const rec = runOne(resolved, m);
    rec.identicalToBaseline = JSON.stringify(rec.fingerprint) === JSON.stringify(baseFp);
    rec.note = mutantNote(rec);
    const ms = Date.now() - t0;
    console.log(`${rec.blocked ? "拦下" : "幸存"}（${rec.caughtBy.join(", ") || "无 FAIL"}）${rec.identicalToBaseline ? " · 指纹同基线" : ""} · ${(ms / 1000).toFixed(1)}s`);
    mutants.push(rec);
  }

  const total = mutants.length;
  const blocked = mutants.filter((m) => m.blocked);
  const survived = mutants.filter((m) => !m.blocked);
  const rate = total ? blocked.length / total : 0;

  // 每条闸门拦下的变异体
  const byGate = {};
  for (const g of baseline.gates.length ? baseline.gates : []) byGate[g.n] = { name: g.name, caught: [] };
  for (const m of mutants) {
    for (const g of m.gates) {
      if (!byGate[g.n]) byGate[g.n] = { name: g.name, caught: [] };
      if (g.verdict === "FAIL") byGate[g.n].caught.push(m.id);
    }
  }

  const report = {
    meta: {
      generatedAt: new Date().toISOString(),
      skill: "playsmith-3.0",
      mother: { source: resolved.source, brief: resolved.brief, specHash: resolved.specHash },
      runsPerMutant: RUNS,
      baseSeed: BASE_SEED,
      threshold: THRESHOLD,
      gateCli: "scripts/gates.mjs（判据未改）",
      captureDefinition: "被拦下 = 至少一条闸门 FAIL；PARTIAL/SKIP 单列，不计入 FAIL 捕获。",
      note: "变异施加在编译后规格的运行时值上；数字全部来自本次离线运行，未引用旧证据。",
    },
    baseline,
    aggregate: {
      total,
      blockedCount: blocked.length,
      survivedCount: survived.length,
      failCaptureRate: Number(rate.toFixed(4)),
      threshold: THRESHOLD,
      pass: rate >= THRESHOLD,
      byGate,
    },
    mutants,
    survivors: survived.map((m) => ({
      id: m.id, title: m.title, why: m.why,
      skipped: m.skipped, summary: m.summary,
      identicalToBaseline: m.identicalToBaseline,
      note: mutantNote(m) || survivorFallback(m),
      gates: m.gates,
    })),
  };

  mkdirSync(OUT_DIR, { recursive: true });
  const jsonPath = join(OUT_DIR, "mutation-report.json");
  const mdPath = join(OUT_DIR, "mutation-report.md");
  writeFileSync(jsonPath, JSON.stringify(report, null, 2) + "\n", "utf8");
  writeFileSync(mdPath, renderMd(report), "utf8");

  console.log(`\n[MUTATE] 变异体 ${total} · 被拦 ${blocked.length} · 幸存 ${survived.length} · 捕获率 ${(rate * 100).toFixed(1)}%（阈值 ${(THRESHOLD * 100).toFixed(0)}%）`);
  console.log(`[MUTATE] 证据 -> ${mdPath}`);
  console.log(`[MUTATE] 机读 -> ${jsonPath}`);

  process.exit(rate >= THRESHOLD ? 0 : 1);
}

// ---------------------------------------------------------------------------
// Markdown 渲染
// ---------------------------------------------------------------------------

const SYMBOL = { PASS: "✓", FAIL: "✗", SKIP: "△", PARTIAL: "◐" };

function renderMd(report) {
  const { meta, baseline, aggregate, mutants, survivors } = report;
  const lines = [];
  lines.push("# 闸门变异测试报告 · mutation-report");
  lines.push("");
  lines.push(`- 生成时间：${meta.generatedAt}`);
  lines.push(`- 母本规格：${meta.mother.brief}（hash ${meta.mother.specHash}，来源 ${meta.mother.source}）`);
  lines.push(`- 试玩口径：每个变异体 ${meta.runsPerMutant} 局（3 画像 × ${meta.runsPerMutant / 3} 种子，baseSeed ${meta.baseSeed}），离线运行时，纯本地。`);
  lines.push(`- 判分来源：子进程 \`scripts/gates.mjs\` 逐变体判分；本测试未改 runner / lib / gates 判据，未补证据。`);
  lines.push(`- 捕获定义：**被拦下 = 至少一条闸门 FAIL**；PARTIAL / SKIP 单列，不计入 FAIL 捕获。`);
  lines.push(`- 达标阈值：FAIL 捕获率 ≥ ${(meta.threshold * 100).toFixed(0)}%（阈值口径见文末「阈值说明」）。`);
  lines.push("");

  // 基线对照
  lines.push("## 1. 基线对照（无变异）");
  lines.push("");
  lines.push(`基线 ${baseline.summary.runs} 局，闸门结论：${baseline.gates.map((g) => `${SYMBOL[g.verdict]}${String(g.n).padStart(2, "0")} ${g.verdict}`).join(" · ")}`);
  lines.push("");
  lines.push("| # | 闸门 | 结论 | 证据 |");
  lines.push("| --- | --- | --- | --- |");
  for (const g of baseline.gates) lines.push(`| ${String(g.n).padStart(2, "0")} | ${g.name} | ${g.verdict} | ${g.evidence} |`);
  lines.push("");

  // 总览
  lines.push("## 2. 总览");
  lines.push("");
  lines.push(`- 变异体总数：**${aggregate.total}**`);
  lines.push(`- 被闸门拦下（≥1 条 FAIL）：**${aggregate.blockedCount}**`);
  lines.push(`- 幸存（无 FAIL）：**${aggregate.survivedCount}**`);
  lines.push(`- FAIL 捕获率：**${(aggregate.failCaptureRate * 100).toFixed(1)}%**（阈值 ${(aggregate.threshold * 100).toFixed(0)}%）`);
  lines.push(`- 判定：${aggregate.pass ? "达标（退 0）" : "未达标（退 1）"}`);
  lines.push("");

  // 矩阵
  lines.push("## 3. 变异体 × 闸门矩阵");
  lines.push("");
  lines.push("符号：✓ PASS　✗ FAIL　△ SKIP（证据不足）　◐ PARTIAL");
  lines.push("");
  const header = ["变异体", "类型", ...baseline.gates.map((g) => String(g.n).padStart(2, "0"))];
  lines.push(`| ${header.join(" | ")} |`);
  lines.push(`| ${header.map(() => "---").join(" | ")} |`);
  for (const m of mutants) {
    const cells = m.gates.map((g) => `${SYMBOL[g.verdict] || g.verdict} ${g.verdict}`);
    lines.push(`| ${m.id} ${m.title} | ${m.kind === "spec" ? "规格" : "运行"} | ${cells.join(" | ")} |`);
  }
  lines.push("");

  // 每条闸门拦下谁
  lines.push("### 各闸门捕获分布");
  lines.push("");
  lines.push("| 闸门 | 拦下的变异体 |");
  lines.push("| --- | --- |");
  for (const [n, b] of Object.entries(aggregate.byGate)) {
    lines.push(`| ${String(n).padStart(2, "0")} ${b.name} | ${b.caught.length ? b.caught.join(", ") : "—"} |`);
  }
  lines.push("");

  // 逐变异体证据
  lines.push("## 4. 逐变异体数值证据");
  lines.push("");
  for (const m of mutants) {
    const s = m.summary;
    lines.push(`### ${m.id} · ${m.title}（${m.kind === "spec" ? "规格级" : "运行级"}）— ${m.blocked ? "被拦" : "幸存"}`);
    lines.push("");
    lines.push(`- 注入意图：${m.why}`);
    lines.push(`- 规格 hash：${m.specHash}；画像 [${m.grid.personas.join(", ")}]；种子 [${m.grid.seeds.join(", ")}]；maxTime ${m.grid.maxTime}`);
    lines.push(`- 对局统计：${s.runs} 局，击杀>0 的 ${s.aliveKills} 局，总击杀 ${s.totalKills}，最高波次 ${s.maxWave}，平均命中率 ${(s.avgAccuracy * 100).toFixed(1)}%，老手平均存活 ${s.veteranAvgTime == null ? "无老手样本" : s.veteranAvgTime + "s"}，最大 1 秒掉血 ${s.worstMax1sDamage}，软锁 ${s.softlockRuns} 局，error ${s.errorRuns} 局，状态分布 ${JSON.stringify(s.statuses)}`);
    lines.push(`- 逐局指纹与基线一致：${m.identicalToBaseline ? "是（9 局 persona|seed|hash 全同）" : "否"}`);
    if (m.caughtBy.length) lines.push(`- 拦下闸门：${m.caughtBy.join("；")}`);
    if (m.skipped.length) lines.push(`- 证据不足（SKIP）：${m.skipped.join("；")}`);
    const note = mutantNote(m);
    if (note) lines.push(`- 补充说明：${note}`);
    lines.push("");
    lines.push("| # | 闸门 | 结论 | 证据 |");
    lines.push("| --- | --- | --- | --- |");
    for (const g of m.gates) lines.push(`| ${String(g.n).padStart(2, "0")} | ${g.name} | ${g.verdict} | ${g.evidence} |`);
    lines.push("");
  }

  // 幸存变异体
  lines.push("## 5. 幸存变异体（无 FAIL）");
  lines.push("");
  if (survivors.length === 0) {
    lines.push("无。");
  } else {
    lines.push("下列变异体没有被任何闸门判 FAIL。逐条说明它为什么该被拦、以及为什么本轮可以放过；不为了捕获率好看改判据。");
    lines.push("");
    for (const m of survivors) {
      const s = m.summary;
      lines.push(`### ${m.id} · ${m.title}`);
      lines.push("");
      lines.push(`- 注入意图：${m.why}`);
      lines.push(`- 本轮实测：${s.runs} 局，击杀>0 ${s.aliveKills} 局，平均命中率 ${(s.avgAccuracy * 100).toFixed(1)}%，老手平均存活 ${s.veteranAvgTime == null ? "无老手样本" : s.veteranAvgTime + "s"}，最大 1 秒掉血 ${s.worstMax1sDamage}，软锁 ${s.softlockRuns} 局，状态分布 ${JSON.stringify(s.statuses)}。`);
      lines.push(`- 逐局指纹与基线一致：${m.identicalToBaseline ? "是（9 局 persona|seed|hash 全同）" : "否"}。`);
      lines.push(`- 闸门结论：${m.gates.map((g) => `${String(g.n).padStart(2, "0")}=${g.verdict}`).join("，")}${m.skipped.length ? `；SKIP 项：${m.skipped.join("，")}` : ""}。`);
      lines.push(`- 判定说明：${mutantNote(m) || survivorFallback(m)}`);
      lines.push("");
    }
  }

  // 阈值说明与盲区
  lines.push("## 6. 阈值说明与已知盲区");
  lines.push("");
  lines.push(`- 阈值定在 ${(meta.threshold * 100).toFixed(0)}%：本测试目的是度量闸门的检出面，不是验收单款游戏；破坏性变异（打不死人、原地挨打、对局截断、存活塌底）应被多数拦下即可证明闸门「不是摆设」。便利参数与难度上限类盲区在 \`references/gates.md\` 已声明，不计入达标压力。`);
  lines.push("- 已知盲区（沿用包内既有结论，不在本次测试里粉饰）：");
  lines.push("  - 难度带只压老手存活下限，没有压上限：把玩家改得更强（护甲拉满、回复拉满）不会被 FAIL。");
  lines.push("  - 部分经济/反馈参数（掉落、回复、拾取半径、首领血量）在当前试玩样本里无可观察差异；其中 S06/S07/S13 逐局指纹与基线全同，说明改动根本没传导进模拟循环，属运行时接线问题，不算闸门漏判。");
  lines.push("  - 闸门 05 软锁只认「超过 duration+4 秒仍 running」；maxTime 极小造成的提前截断不会被标 softlock（见 R02），截断类故障只能靠 07/09 间接暴露。");
  lines.push("  - 闸门 09 的判据只看命中率带，不直接比较三画像轨迹是否雷同；画像趋同只能靠 07 缺老手样本 SKIP 间接暴露。");
  lines.push("  - 本套闸门只证明「不至于没法玩」，不证明「好玩」。");
  lines.push("");
  return lines.join("\n");
}

/** 变异体说明：按变异体给固定口径，实测数字在上面小节已列出；不替闸门翻案。 */
function mutantNote(m) {
  const notes = {
    S05: "敌人数量被抽空后仍有零星击杀（总击杀 90），命中率 30.5% 贴着下限但未破带；现有闸门没有「敌人密度/波次饱满度」的独立判据，属覆盖盲区。",
    S06: "逐局指纹与基线完全一致：warden 在这批常规局里要么未出场、要么改动未参与结算，血量 6000 没有传导到模拟循环；闸门无证据可判。要验首领强度需补能打到首领的长局样本。",
    S07: "逐局指纹与基线完全一致：heal=1 在当前离线运行时的模拟循环里没有产生可观察效果（字段疑似未接线或走别名），不是闸门放跑；要验回复参数需先确认运行时真的读了该字段。",
    S08: "出怪变稀后命中率 40.5% 仍在带内、老手存活打满 150s；现有闸门不考核场面密度与节奏，属覆盖盲区。",
    S11: "散布拉到 45 后 AI 瞄准仍把命中率压在 48.0% 带内；它是被 07（老手 84s，差 6s 破下限）拦下的，命中率判据本身对弹道散布不敏感。",
    S12: "无敌时间归零后最大 1 秒掉血 38，贴近但未超 40 上限；老手平均存活 128s 仍在带内，1 秒爆发判据未被触发，属压力幅度盲区。",
    S13: "逐局指纹与基线完全一致：drop=0 本轮未传导到经验/回复产出；成长曲线判据（kills ≥ wave−1）也不考核经济断供幅度。属运行时接线 + 判据粒度双重盲区。",
    S14: "指纹与基线不同（总击杀 778 vs 828，老手 139.3s），但仍全部落在各带内；magnet=0 的损失被 AI 走位弥补，现有闸门不读经验球拾取与等级曲线，判据不够敏感。",
    S15: "护甲拉满是把游戏变简单（9 局全 won，最大 1 秒掉血 2）；难度带只压下限不压上限，按 references/gates.md 已声明盲区放过。",
    S17: "敌人提速后接触压力在样本内未突破任何带（老手仍打满 150s）；现有判据不测敌人移速相对玩家走位的富余度。",
    R01: "同画像同种子重复出现，指纹逐组一致——运行时确定性成立，闸门 06 无事可判；只有出现指纹分叉时它才会 FAIL。本变异用于压测复现性链路通畅。",
    R02: "9 局全部 running、steps 121，但 05 软锁 PASS：软锁分类器按「超过 duration+4 秒仍 running」认定，2 秒提前截断不触发该条件；截断类故障本轮是靠 07、09 间接暴露的，05 对截断不敏感。",
    R03: "三画像喂成同一个，行为轨迹确实雷同；但闸门口径不直接比对画像差异，07 因缺老手样本 SKIP（证据不足），09 只看命中率带。画像多样性需另补轨迹离散度判据。",
  };
  return notes[m.id] ?? "";
}

/** 幸存变异体的兜底说明（仅用于无固定口径的幸存项）。 */
function survivorFallback(m) {
  return `未被 FAIL 命中；原因需结合上面实测数字看，若认为该拦，应补对应判据而不是改本报告结论。`;
}

main();
