#!/usr/bin/env node
/**
 * spec-scaffold.mjs — 给 0.5B 级小模型的“槽位填空”协议
 *
 * 背景（本机实测）：让 0.5B 直接产完整规格 JSON，5 次尝试编译 0/5：
 * 输出 700 字符左右就停、键名写成 "dash?:、enemies/waves 整块缺失。
 * 这里换一条协议：**不让模型写结构，只让它填 10 个数字**，
 * 结构由编译器的基线规格提供，模型输出长度从 ~1500 token 压到 ~30 token。
 *
 * 用法：
 *   node scripts/spec-scaffold.mjs --endpoint http://127.0.0.1:8082/v1 \
 *     --model qwen2.5-0.5b-instruct-q4_k_m --n 5 \
 *     --brief "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟" \
 *     --out evidence/spec-scaffold-result.json
 *
 * 纯 Node ≥18，零 npm 依赖。不联网（只打 --endpoint 指定的本机端点）。
 */
import { mkdirSync, writeFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { spawnSync } from "node:child_process";
import { tmpdir } from "node:os";
import { fileURLToPath } from "node:url";
import {
  briefToSpec, compile, specHash, runGame, personas, seedList, defaultReport, max1sDamageOne,
} from "../lib/arena-runtime.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GATES = resolve(here, "gates.mjs");

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };

const ENDPOINT = get("endpoint", "http://127.0.0.1:8082/v1").replace(/\/$/, "");
const MODEL = get("model", "qwen2.5-0.5b-instruct-q4_k_m");
const N = Number(get("n", "5"));
const RUNS = Number(get("runs", "27"));
const SEED = Number(get("seed", "42"));
const BRIEF = get("brief", "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟");
const OUT = resolve(get("out", "evidence/spec-scaffold-result.json"));
const MAX_MS = Number(get("timeout", "180000"));
const TEMP = Number(get("temp", "0.8"));

/** 10 个槽位：名字、含义、带内范围（与 compile 的 clamp 一致） */
const SLOTS = [
  ["hp", "玩家生命", 30, 400],
  ["speed", "移速", 120, 620],
  ["damage", "武器伤害", 1, 40],
  ["rate", "射速/秒", 1, 24],
  ["enemyHp", "普通敌人血量", 10, 120],
  ["enemySpeed", "敌人移速", 60, 200],
  ["enemyDmg", "敌人接触伤害", 2, 20],
  ["waveCount", "波数", 4, 10],
  ["waveSize", "首波数量", 3, 24],
  ["duration", "单局时长秒", 30, 300],
];

const EXAMPLE = { hp: 120, speed: 300, damage: 9, rate: 8, enemyHp: 30, enemySpeed: 140, enemyDmg: 8, waveCount: 6, waveSize: 8, duration: 120 };

function prompt() {
  const spec = SLOTS.map(([k, cn, lo, hi]) => `${k}(${cn} ${lo}-${hi})`).join(", ");
  return [
    "你是数值策划。只输出一行 JSON，不要解释、不要代码块。",
    `字段与取值范围：${spec}`,
    "要求：新手能活过 60 秒，老手能活 90-180 秒；难度适中。",
    '示例：{"hp":120,"speed":300,"damage":9,"rate":8,"enemyHp":30,"enemySpeed":140,"enemyDmg":8,"waveCount":6,"waveSize":8,"duration":120}',
    "现在输出你的 JSON：",
  ].join("\n");
}

/** 宽松解析：抓第一个 {...}，容忍前后废字 */
function parseSlots(text) {
  if (!text) return { ok: false, why: "空输出" };
  const fence = text.replace(/```json|```/gi, " ");
  const m = /\{[\s\S]*\}/.exec(fence);
  if (!m) return { ok: false, why: "没有花括号对象" };
  let obj;
  try { obj = JSON.parse(m[0]); } catch (e) { return { ok: false, why: "JSON 解析失败: " + e.message }; }
  const out = {};
  const bad = [];
  for (const [k, , lo, hi] of SLOTS) {
    const v = Number(obj[k]);
    if (!Number.isFinite(v)) { bad.push(`${k} 缺失/非数字`); continue; }
    out[k] = Math.min(hi, Math.max(lo, v));
  }
  if (bad.length) return { ok: false, why: bad.join("; "), partial: out };
  return { ok: true, slots: out };
}

/** 把槽位写进基线规格（结构性字段一律由编译器给，模型碰不到） */
function applySlots(base, s) {
  const spec = JSON.parse(JSON.stringify(base));
  spec.player.hp = s.hp;
  spec.player.speed = s.speed;
  spec.player.weapon.damage = s.damage;
  spec.player.weapon.rate = s.rate;
  spec.meta.duration = s.duration;
  for (const k of Object.keys(spec.enemies)) {
    const e = spec.enemies[k];
    if (e.boss) continue;
    if (typeof e.hp === "number") e.hp = Math.round(e.hp * (s.enemyHp / 30));
    if (typeof e.speed === "number") e.speed = Math.round(e.speed * (s.enemySpeed / 140));
    if (typeof e.dmg === "number") e.dmg = Math.max(1, Math.round(e.dmg * (s.enemyDmg / 8)));
  }
  const waves = spec.waves.slice(0, Math.max(1, s.waveCount));
  waves[0].count = s.waveSize;
  spec.waves = waves;
  return spec;
}

async function callModel(p) {
  const t = Date.now();
  const res = await fetch(`${ENDPOINT}/chat/completions`, {
    method: "POST",
    headers: { "content-type": "application/json" },
    body: JSON.stringify({
      model: MODEL,
      messages: [{ role: "user", content: p }],
      max_tokens: 120,
      temperature: TEMP,
      stop: ["\n\n"],
    }),
    signal: AbortSignal.timeout(MAX_MS),
  });
  if (!res.ok) throw new Error(`HTTP ${res.status}`);
  const j = await res.json();
  const text = j.choices?.[0]?.message?.content ?? "";
  return { text, ms: Date.now() - t, usage: j.usage ?? null };
}

function playGrid(spec) {
  const seeds = seedList(SEED, Math.ceil(RUNS / personas().length));
  const rows = [];
  for (const persona of personas()) {
    for (const seed of seeds) {
      if (rows.length >= RUNS) break;
      try {
        const r = runGame(spec, persona, seed);
        rows.push({
          persona, seed, time: r.time, wave: r.wave, kills: r.kills, accuracy: r.accuracy,
          hash: r.hash, status: r.status, errors: [], softlock: r.status === "running" ? true : false,
          max1sDamage: max1sDamageOne(r),
        });
      } catch (e) {
        rows.push({ persona, seed, time: 0, kills: 0, wave: 0, accuracy: 0, hash: null, status: "error", errors: [String(e.message)], softlock: true, max1sDamage: 0 });
      }
    }
  }
  return { seeds, rows };
}

function judge(spec, rows, tag) {
  const dir = resolve(tmpdir(), "playsmith-scaffold");
  mkdirSync(dir, { recursive: true });
  const tracePath = resolve(dir, `trace-${tag}.json`);
  writeFileSync(tracePath, JSON.stringify({
    tool: "PLAYSMITH spec-scaffold", brief: BRIEF, specHash: specHash(spec),
    spec: { ...spec, genre: spec.meta?.genre }, runs: rows,
  }, null, 2), "utf8");
  const verdictPath = resolve(dir, `verdict-${tag}.md`);
  const r = spawnSync(process.execPath, [GATES, "--trace", tracePath, "--out", verdictPath], { encoding: "utf8" });
  return { exitCode: r.status ?? 1, stdout: (r.stdout || "").trim(), tracePath, verdictPath };
}

const base = compile(briefToSpec(BRIEF));
const P = prompt();
const trials = [];

for (let i = 1; i <= N; i += 1) {
  let rec = { trial: i };
  try {
    const { text, ms, usage } = await callModel(P);
    const parsed = parseSlots(text);
    rec.ms = ms;
    rec.rawChars = text.length;
    rec.raw = text.slice(0, 600);
    rec.usage = usage;
    if (!parsed.ok) {
      rec.status = "PARSE_FAIL";
      rec.why = parsed.why;
    } else {
      const spec = compile(applySlots(base, parsed.slots));
      const { rows } = playGrid(spec);
      const v = judge(spec, rows, `t${i}`);
      const pass = (v.stdout.match(/(\d+) PASS/) || [])[1];
      rec.status = v.exitCode === 0 ? "PASS" : "GATE_FAIL";
      rec.slots = parsed.slots;
      rec.copiedExample = SLOTS.every(([k]) => parsed.slots[k] === EXAMPLE[k]);
      rec.specHash = specHash(spec);
      rec.gates = { pass: Number(pass ?? 0), fail: 10 - Number(pass ?? 0), exitCode: v.exitCode, verdictPath: v.verdictPath };
      rec.avgVeteranTime = rows.filter((r) => r.persona === "veteran").reduce((a, r) => a + r.time, 0) / Math.max(1, rows.filter((r) => r.persona === "veteran").length);
    }
  } catch (e) {
    rec.status = "ENDPOINT_ERROR";
    rec.why = String(e.message || e);
  }
  console.log(`[SCAFFOLD] trial ${i}: ${rec.status} ${rec.ms ? rec.ms + "ms" : ""} ${rec.why ?? ""} ${rec.gates ? rec.gates.pass + "/10 闸门" : ""}`);
  trials.push(rec);
}

const ok = trials.filter((t) => t.status === "PASS").length;
const compiled = trials.filter((t) => t.slots).length;
const out = {
  schema: "playsmith.spec-scaffold/1",
  generatedAt: new Date().toISOString(),
  protocol: "slot-filling：模型只填 10 个数字，结构由编译器基线规格提供",
  brief: BRIEF,
  model: { name: MODEL, endpoint: ENDPOINT, temperature: TEMP },
  n: N,
  runsPerTrial: RUNS,
  seed: SEED,
  aggregate: {
    attempts: N, parsed: compiled, parsedRate: compiled / N,
    gateAllPass: ok, gateAllPassRate: ok / N,
    copiedExampleCount: trials.filter((t) => t.copiedExample).length,
  },
  trials,
  compareWithDirectSchema: "同模型同 brief 直写完整规格 schema：编译 0/5（见 evidence/model-bench-result.json）",
  boundary: "仅对应本机 llama.cpp + 该量化 + 该 brief；不构成对其他模型/量化的结论",
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(out, null, 2) + "\n", "utf8");
console.log(`[SCAFFOLD] ${ok}/${N} 全过闸门 · 解析成功 ${compiled}/${N} -> ${OUT}`);
process.exit(ok > 0 ? 0 : 1);
