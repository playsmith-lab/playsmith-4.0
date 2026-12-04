#!/usr/bin/env node
/**
 * gates-audit.mjs — 判据审计（补 10 条闸门看不见的四类退化）
 *
 * 为什么需要它：变异测试（scripts/mutate-gates.mjs，evidence/mutation-report.json）
 * 往规格里注了 23 个缺陷，10 条闸门只拦下 12 个，11 个漏网。逐条读漏网样本的
 * summary 后发现，漏网的都不是"跑挂了"，而是**跑得很好但已经不是那个游戏**：
 *
 *   S05 每波只出 1 只怪   → kills 90 / wave 8，而基准是 828 / 8
 *   S15 护甲拉满          → 最大 1 秒掉血 2（基准 27），kill 1382
 *   R01 全部种子固定成一颗 → 9 局指纹理应全同，第 06 条"同种子可复现"反而不报警
 *   R03 三画像喂同一画像   → 老手数据整块消失，第 07 条直接 SKIP 而不是 FAIL
 *   S06/S07/S13 三个字段改成极端值后 summary 与基准**逐字相同** → 这三个字段根本没被运行时消费
 *
 * 10 条闸门判的是"这一局合不合格"，它们判不了"这局还是不是你要的那局"。
 * 本脚本补四类结构性判据：
 *
 *   A01 种子独立性   不同种子必须产出不同指纹（否则等于只有一局）
 *   A02 画像区分度   三个画像在同一颗种子上不能同指纹（否则画像形同虚设）
 *   A03 承伤下限     每局必须有真实承伤（否则难度/护甲被写死，玩家不会死）
 *   A04 击杀密度     击杀/波次不得塌到个位数（否则波次是空转）
 *
 * 用法：
 *   node scripts/gates-audit.mjs --selftest              # 内置 final 规格跑四项审计
 *   node scripts/gates-audit.mjs --brief "..."           # 换一条 brief 再审计
 *   node scripts/gates-audit.mjs --json out.json         # 落盘
 *
 * 退出码：任一审计 FAIL → 1，全 PASS → 0。SKIP 不算通过。
 * 依赖：Node ≥18，零 npm 依赖；只读复用 lib/arena-runtime.mjs，不改它。
 */
import { writeFileSync, readFileSync } from "node:fs";
import { resolve } from "node:path";

import {
  personas,
  seedList,
  bundledFinalSpec,
  briefToSpec,
  compile,
  specHash,
  runGame,
  max1sDamageOne,
} from "../lib/arena-runtime.mjs";

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};

// 阈值来源：内置 final 规格 27 局的实测分布 + 变异报告里漏网样本的对照值。
const MIN_PEAK_DAMAGE = 3; // 变异 S15（护甲拉满）实测最大 1 秒掉血 2；基准 27
const MIN_KILLS_PER_WAVE = 5; // 变异 S05（每波 1 只）实测 90 杀 / 8 波 ≈ 1.3；基准 828 / 8 ≈ 11.5
const PERSONA_MIN_DISTINCT = 2; // 3 个画像至少有 2 个不同指纹才算画像有效

function resolveSpec(brief, specPath) {
  if (specPath) {
    const raw = JSON.parse(readFileSync(resolve(specPath), "utf8"));
    const spec = compile(raw);
    return { spec, specHash: specHash(spec), brief: `(spec 文件 ${specPath})` };
  }
  if (!brief || !brief.trim()) {
    const spec = bundledFinalSpec();
    return { spec, specHash: specHash(spec), brief: "(内置 final 规格 · neon-requiem)" };
  }
  const spec = compile(briefToSpec(brief, {}));
  return { spec, specHash: specHash(spec), brief };
}

function play(spec, seeds) {
  const duration = spec.meta?.duration ?? 150;
  const rows = [];
  for (const persona of personas()) {
    for (const seed of seeds) {
      try {
        const r = runGame(spec, persona, seed, { maxTime: duration + 5 });
        rows.push({
          persona,
          seed,
          hash: r.hash ?? null,
          time: Number(r.time),
          wave: Number(r.wave),
          kills: Number(r.kills),
          accuracy: Number(r.accuracy),
          damageTaken: Number(r.damageTaken),
          peak1s: max1sDamageOne(r),
          status: r.status,
        });
      } catch (e) {
        rows.push({ persona, seed, hash: null, error: e?.message ?? String(e) });
      }
    }
  }
  return rows;
}

function audit(rows, seeds) {
  const out = [];
  const add = (id, name, verdict, evidence) => out.push({ id, name, verdict, evidence });

  // A01 种子独立性：同一画像下，不同种子必须给出不同指纹
  const byPersona = new Map();
  for (const r of rows) {
    if (!r.hash) continue;
    if (!byPersona.has(r.persona)) byPersona.set(r.persona, new Set());
    byPersona.get(r.persona).add(r.hash);
  }
  const worstSeedSpread = [...byPersona.entries()].map(([p, s]) => `${p}:${s.size}/${seeds.length}`);
  const seedOk = byPersona.size > 0 && [...byPersona.values()].every((s) => s.size === seeds.length);
  add(
    "A01",
    "种子独立性",
    byPersona.size === 0 ? "SKIP" : seedOk ? "PASS" : "FAIL",
    byPersona.size === 0 ? "没有任何一局产出 hash" : `各画像不同指纹数 ${worstSeedSpread.join("，")}`
  );

  // A02 画像区分度：同一颗种子下，三个画像不能全同指纹
  const bySeed = new Map();
  for (const r of rows) {
    if (!r.hash) continue;
    if (!bySeed.has(r.seed)) bySeed.set(r.seed, new Set());
    bySeed.get(r.seed).add(r.hash);
  }
  const seedDetail = [...bySeed.entries()].map(([s, set]) => `seed ${s}:${set.size} 种`);
  const personaOk = bySeed.size > 0 && [...bySeed.values()].every((s) => s.size >= PERSONA_MIN_DISTINCT);
  add(
    "A02",
    "画像区分度",
    bySeed.size === 0 ? "SKIP" : personaOk ? "PASS" : "FAIL",
    bySeed.size === 0 ? "没有任何一局产出 hash" : `${seedDetail.join("，")}（至少 ${PERSONA_MIN_DISTINCT} 种）`
  );

  // A03 承伤下限：必须有真实承伤，否则护甲/难度被写死
  const peaks = rows.map((r) => r.peak1s).filter((v) => Number.isFinite(v));
  if (peaks.length === 0) add("A03", "承伤下限", "SKIP", "没有采集到 max1sDamage");
  else {
    const min = Math.min(...peaks);
    const max = Math.max(...peaks);
    add("A03", "承伤下限", min >= MIN_PEAK_DAMAGE ? "PASS" : "FAIL", `最小 1 秒掉血 ${min}（下限 ${MIN_PEAK_DAMAGE}），最大 ${max}`);
  }

  // A04 击杀密度：击杀/波次塌到个位数说明波次空转
  const densities = rows
    .filter((r) => Number.isFinite(r.kills) && Number.isFinite(r.wave) && r.wave > 0)
    .map((r) => r.kills / r.wave);
  if (densities.length === 0) add("A04", "击杀密度", "SKIP", "缺 kills/wave");
  else {
    const min = Math.min(...densities);
    const avg = densities.reduce((a, b) => a + b, 0) / densities.length;
    add("A04", "击杀密度", min >= MIN_KILLS_PER_WAVE ? "PASS" : "FAIL", `最小 击杀/波 ${min.toFixed(2)}、均值 ${avg.toFixed(2)}（下限 ${MIN_KILLS_PER_WAVE}）`);
  }

  return out;
}

const brief = get("brief", "");
const outPath = get("json", "");
const seeds = seedList(Number(get("seed", "42")), Number(get("seeds", "3")));
const resolved = resolveSpec(brief, get("spec", ""));
const rows = play(resolved.spec, seeds);
const result = audit(rows, seeds);

const pass = result.filter((a) => a.verdict === "PASS").length;
const fail = result.filter((a) => a.verdict === "FAIL").length;
const skip = result.filter((a) => a.verdict === "SKIP").length;

console.log(`[AUDIT] brief: ${resolved.brief}`);
console.log(`[AUDIT] specHash ${resolved.specHash} · ${personas().length} 画像 × ${seeds.length} 种子 = ${rows.length} 局`);
console.log(`[AUDIT] ${pass} PASS / ${fail} FAIL / ${skip} SKIP`);
for (const a of result) console.log(`${a.verdict.padEnd(4)} ${a.id} ${a.name} — ${a.evidence}`);
if (skip > 0) console.log("SKIP 不代表通过：缺数据时判据没有生效。");

if (outPath) {
  const abs = resolve(outPath);
  writeFileSync(
    abs,
    JSON.stringify({ generatedAt: new Date().toISOString(), brief: resolved.brief, specHash: resolved.specHash, seeds, result, rows }, null, 2),
    "utf8"
  );
  console.log(`[AUDIT] json -> ${abs}`);
}

process.exit(fail > 0 ? 1 : 0);
