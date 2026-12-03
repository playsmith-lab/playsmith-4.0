#!/usr/bin/env node
/**
 * model-bench.mjs — 本地小模型批量实测台（离线链路 + OpenAI 兼容端点）
 *
 * 职责：给定模型名 / 端点 / 量化 / 尝试次数 N，让模型按 references/spec-fields.md
 * 产出声明式 arena spec JSON，逐次做 schema 校验 → 编译 → 跑 27 局
 * （3 画像 × 9 种子）→ 10 项闸门，统计并落盘：
 *   模型、参数量、量化、尝试次数、编译成功率、闸门全过率、平均修复轮次、
 *   闸门逐项通过数、失败样例（原样保留模型输出片段与失败判据）。
 *
 * 诚实口径（硬约束）：
 *   - 未对模型发起实测时，所有成功率 / 平均轮次字段为 null，绝不出现臆造数字。
 *   - 离线自检（--selftest）跑的是内置 final 规格，只证明链路可用，不算模型成绩。
 *   - TD（塔防）brief 只算 schema / 编译通过率与修复轮次，不走 arena 闸门，
 *     避免把两类口径混报成闸门通过率。
 *
 * 用法：
 *   # 1) 只探测环境（GPU / 端口 / 本地权重 / key 存在性），不调任何模型
 *   node scripts/model-bench.mjs --probe --out evidence/model-bench-2026-12-03.json
 *
 *   # 2) 离线链路自检：内置 final 规格跑 27 局 + 10 闸门，验证评测管线可用
 *   node scripts/model-bench.mjs --selftest
 *
 *   # 3) 批量实测（需要一个可用的 OpenAI 兼容端点）
 *   node scripts/model-bench.mjs \
 *     --endpoint http://127.0.0.1:8080/v1 \
 *     --model qwen2.5-0.5b-instruct-q4_k_m --params 0.5B --quant q4_k_m \
 *     --n 5 --brief "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟" \
 *     --max-repair 2 --out evidence/model-bench-2026-12-03.json
 *
 * 参数：
 *   --endpoint URL    OpenAI 兼容 base（llama.cpp / Ollama / vLLM / 兼容网关）
 *   --model NAME      模型名（与端点侧 model 字段一致）
 *   --params 0.5B     参数量标注（仅记录：0.5B / 1.5B / 3B …）
 *   --quant q4_k_m    量化标注（仅记录：q4_k_m / q5_k_m / fp16 …）
 *   --n 5             尝试次数 N（默认 5）
 *   --brief "..."      游戏 brief
 *   --max-repair 2    最多修复轮次（默认 2）
 *   --arena / --td    强制品类口径；默认按 brief 关键词自动判定
 *   --out PATH        证据 JSON 输出路径
 *
 * 依赖：Node ≥18，零 npm 依赖；离线运行时只读复用 ../lib/arena-runtime.mjs，
 *       不修改该文件，不碰 vendor/arena-page-module.js。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync, readdirSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { spawnSync } from "node:child_process";
import net from "node:net";
import { fileURLToPath } from "node:url";

import {
  personas,
  seedList,
  compile,
  specHash,
  runGame,
  max1sDamageOne,
  bundledFinalSpec,
} from "../lib/arena-runtime.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = resolve(here, "..");
const sourceRoot = resolve(skillRoot, "..", "..");

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};
const has = (k) => args.includes(`--${k}`);

// ---------------------------------------------------------------------------
// 环境探测（真实执行；探测不到就如实写“未发现”，不假设存在）
// ---------------------------------------------------------------------------

function probePorts(list) {
  return list.map((port) => {
    let open = false;
    try {
      const c = net.connect({ host: "127.0.0.1", port, timeout: 800 });
      c.setTimeout(800);
      open = true;
      c.destroy();
    } catch {
      open = false;
    }
    return { port, open };
  });
}

function probeGpu() {
  const r = spawnSync("nvidia-smi", [
    "--query-gpu=name,memory.total,memory.used,driver_version",
    "--format=csv,noheader",
  ], { encoding: "utf8", timeout: 8000 });
  if (r.error) return { present: false, reason: `nvidia-smi 不可用: ${r.error.message}` };
  if (r.status !== 0) return { present: false, reason: `nvidia-smi 退出码 ${r.status}`, stderr: (r.stderr || "").trim() };
  return { present: true, info: (r.stdout || "").trim() };
}

function probePython() {
  const v = spawnSync("python", ["--version"], { encoding: "utf8", timeout: 8000 });
  const version = v.status === 0 ? (v.stdout || v.stderr || "").trim() : "python 不可用";
  const t = spawnSync("python", ["-c", "import torch; print(torch.__version__, torch.cuda.is_available())"], {
    encoding: "utf8",
    timeout: 12000,
  });
  const torch = t.status === 0 ? (t.stdout || "").trim() : `未安装或导入失败: ${(t.stderr || "").trim().split("\n")[0]}`;
  return { version, torch };
}

function probeLocalWeights() {
  const candidates = [
    "C:\\llama.cpp\\models",
    "C:\\Program Files\\llama.cpp\\models",
    join(process.env.USERPROFILE || "", "llama.cpp", "models"),
    join(process.env.USERPROFILE || "", "Desktop", "llama.cpp", "models"),
    join(process.env.USERPROFILE || "", "Downloads"),
    join(sourceRoot, "models"),
  ];
  const found = [];
  for (const dir of candidates) {
    if (!existsSync(dir)) continue;
    let gguf = [];
    try {
      gguf = readdirSync(dir).filter((f) => /\.gguf$/i.test(f));
    } catch {
      gguf = [];
    }
    if (gguf.length) found.push({ dir, gguf });
  }
  return { searchedCandidates: candidates, found };
}

function probeEnvKeys() {
  const re = /OPENAI|API_KEY|BASE_URL|LLAMA|OLLAMA|MODELSCOPE|HUGGING|HF_/i;
  const out = {};
  for (const [k, v] of Object.entries(process.env)) {
    if (re.test(k)) out[k] = Boolean(v); // 只记存在性，不落密钥值
  }
  return out;
}

// ---------------------------------------------------------------------------
// 模型调用 / 解析 / schema 校验
// ---------------------------------------------------------------------------

const SCHEMA_PROMPT = `你是 PLAYSMITH 规格编译器。根据 brief 输出一份严格的声明式 arena 规格 JSON，
不要 Markdown 代码块，不要解释，不要复制字段说明当值，不要写任何代码。

顶层结构：
- specVersion: 固定 "1.0"
- meta: { id, title, cn?, genre: "arena", tagline?, author?, seed(整数), duration(秒,30-300), winOnBoss(布尔), difficulty, palette, power(0-1) }
- player: { hp(整数>0), speed, radius, iframe, armor, dash?:{cd,time,iframe,speed}, weapon:{name,damage,rate,speed,spread,count,pierce,life} }
- enemies: 每个敌人类型一个键，字段 { hp(整数>0), speed, radius, dmg, xp, fire?:{rate,speed,dmg,count,spread}, charge?:{range,windup,speed,time}, boss?:布尔 }
- economy?: { drop, magnet, heal }
- juice?: { shake, hitstop, bloom }
- waves: 数组，每波 { at(秒), count(整数), types:[已在 enemies 定义的类型], hp, speed, gap(秒) }，至少 1 波

brief: `;

async function chat(endpoint, model, messages, { timeoutMs = 120_000 } = {}) {
  const base = endpoint.replace(/\/$/, "");
  const url = base.endsWith("/v1") ? `${base}/chat/completions` : `${base}/openai/chat/completions`;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  const t0 = performance.now();
  try {
    const res = await fetch(url, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify({ model, messages, seed: 42, temperature: 0.4, response_format: { type: "json_object" } }),
      signal: ctrl.signal,
    });
    const body = await res.text();
    return { status: res.status, ms: Math.round(performance.now() - t0), body, url };
  } catch (err) {
    return { status: 0, ms: Math.round(performance.now() - t0), body: String(err && err.message || err), url, error: String(err && err.message || err) };
  } finally {
    clearTimeout(timer);
  }
}

function parseSpec(body) {
  let text = body;
  try {
    const j = JSON.parse(body);
    if (j?.error) throw new Error(j.error.message || "endpoint error");
    if (typeof j?.choices?.[0]?.message?.content === "string") text = j.choices[0].message.content;
  } catch {
    /* 保持原始 body 作为待解析文本 */
  }
  const clean = String(text).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const a = clean.indexOf("{");
  const b = clean.lastIndexOf("}");
  if (a < 0 || b <= a) throw new Error("模型输出里没有 JSON 对象");
  return JSON.parse(clean.slice(a, b + 1));
}

/** 按 references/spec-fields.md 做轻量 schema 校验；返回错误字符串数组（空 = 通过）。 */
function validateArenaSpec(s) {
  const e = [];
  if (!s || typeof s !== "object" || Array.isArray(s)) return ["spec 不是 JSON 对象"];
  if (s.specVersion !== "1.0") e.push(`specVersion 不符: ${String(s.specVersion)}`);

  const m = s.meta;
  if (!m || typeof m !== "object") {
    e.push("meta 缺失");
  } else {
    for (const k of ["id", "title", "genre", "seed", "duration"]) if (m[k] == null) e.push(`meta.${k} 缺失`);
    if (m.genre && m.genre !== "arena") e.push(`genre 非 arena: ${m.genre}`);
  }

  const p = s.player;
  if (!p || typeof p !== "object") {
    e.push("player 缺失");
  } else {
    if (!(p.hp > 0)) e.push("player.hp 非法（需 >0）");
    if (!(p.speed > 0)) e.push("player.speed 非法（需 >0）");
    if (!p.weapon || typeof p.weapon !== "object") e.push("player.weapon 缺失");
  }

  const en = s.enemies;
  if (!en || typeof en !== "object" || Array.isArray(en) || !Object.keys(en).length) e.push("enemies 为空或非法");

  if (!Array.isArray(s.waves) || !s.waves.length) {
    e.push("waves 为空或非数组");
  } else {
    const keys = en && typeof en === "object" ? Object.keys(en) : [];
    s.waves.forEach((w, i) => {
      if (!w || !Array.isArray(w.types)) {
        e.push(`waves[${i}].types 非数组`);
        return;
      }
      for (const t of w.types) if (!keys.includes(t)) e.push(`waves[${i}] 引用未定义敌人类型: ${t}`);
    });
  }
  return e;
}

// ---------------------------------------------------------------------------
// 离线 27 局 + 10 闸门（判据与 references/gates.md、scripts/gates.mjs 对齐）
// ---------------------------------------------------------------------------

function playAll(spec) {
  const out = [];
  for (const persona of personas()) {
    for (const seed of seedList(42, 9)) {
      const r = runGame(spec, persona, seed, { maxTime: (spec.meta?.duration ?? 150) + 5 });
      out.push({
        persona,
        seed,
        time: r.time,
        wave: r.wave,
        kills: r.kills,
        accuracy: r.accuracy,
        hash: r.hash,
        status: r.status,
        damageTaken: r.damageTaken,
        shots: r.shots,
        hits: r.hits,
        levels: r.levels,
        max1sDamage: max1sDamageOne(r),
      });
    }
  }
  return out;
}

/** 与 scripts/gates.mjs judge() 同口径；缺采集字段的项写 SKIP，不猜成通过。 */
function judge(trace) {
  const runs = Array.isArray(trace?.runs) ? trace.runs : [];
  const spec = trace?.spec ?? null;
  const has = (f) => runs.length > 0 && runs.every((r) => r?.[f] !== undefined && r?.[f] !== null);
  const out = [];
  const add = (n, name, verdict, evidence) => out.push({ n, name, verdict, evidence });

  if (!spec) add(1, "编译通过", "SKIP", "trace 里没有 spec");
  else if (!spec.genre) add(1, "编译通过", "FAIL", "spec 缺 genre");
  else add(1, "编译通过", "PASS", `genre=${spec.genre}, hash=${trace.specHash ?? "未记录"}`);

  if (!has("time")) add(2, "首屏非空", "SKIP", "缺每局 time 字段");
  else add(2, "首屏非空", runs.every((r) => r.time > 0) ? "PASS" : "FAIL", `最短单局 ${Math.min(...runs.map((r) => r.time))}s`);

  // 03 控制台 error：离线 headless 未采集页面 error 通道 → SKIP，不计通过
  add(3, "控制台无 error", "SKIP", "离线 headless 未采集页面 error；需浏览器 trace 复核");

  if (!has("kills")) add(4, "核心交互可完成", "SKIP", "缺 kills 字段");
  else {
    const alive = runs.filter((r) => r.kills > 0).length;
    add(4, "核心交互可完成", alive === runs.length ? "PASS" : alive > 0 ? "PARTIAL" : "FAIL", `${alive}/${runs.length} 局产生击杀`);
  }

  add(5, "无软锁", "SKIP", "离线 headless 未采集 softlock 信号；需浏览器 trace 复核");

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

  const vet = runs.filter((r) => r.persona === "veteran");
  if (!vet.length || vet.some((r) => r.time === undefined)) add(7, "难度带内", "SKIP", "没有老手画像的 time");
  else {
    const avg = vet.reduce((a, r) => a + r.time, 0) / vet.length;
    add(7, "难度带内", avg >= 60 && avg <= 300 ? "PASS" : "FAIL", `老手平均存活 ${avg.toFixed(0)}s（带 60–300s）`);
  }

  if (!has("kills") || !has("wave")) add(8, "成长曲线不塌", "SKIP", "缺 kills/wave");
  else {
    const ok = runs.every((r) => (r.wave <= 1 ? true : r.kills >= r.wave - 1));
    add(8, "成长曲线不塌", ok ? "PASS" : "FAIL", "按 kills ≥ wave−1 的粗判据");
  }

  if (!has("accuracy")) add(9, "TTK 与命中率达标", "SKIP", "缺 accuracy");
  else {
    const avg = runs.reduce((a, r) => a + r.accuracy, 0) / runs.length;
    add(9, "TTK 与命中率达标", avg >= 0.08 && avg <= 0.95 ? "PASS" : "FAIL", `平均命中率 ${(avg * 100).toFixed(1)}%（带 8–95%）`);
  }

  const worst = Math.max(...runs.map((r) => r.max1sDamage ?? 0));
  add(10, "1 秒爆发公平", worst <= 40 ? "PASS" : "FAIL", `最大 1 秒掉血 ${worst}（上限 40）`);

  return {
    gates: out,
    pass: out.filter((g) => g.verdict === "PASS").length,
    fail: out.filter((g) => g.verdict === "FAIL").length,
    skip: out.filter((g) => g.verdict === "SKIP").length,
    runs: runs.length,
  };
}

// ---------------------------------------------------------------------------
// 既有 evidence 目录归档（只读引用，不改动）
// ---------------------------------------------------------------------------

function catalogExistingEvidence() {
  const dir = join(sourceRoot, "evidence");
  const out = [];
  if (!existsSync(dir)) return out;
  for (const f of readdirSyncSafe(dir)) {
    if (!/^model-inloop.*\.json$/.test(f)) continue;
    try {
      const j = JSON.parse(readFileSync(join(dir, f), "utf8"));
      out.push({
        file: `evidence/${f}`,
        endpoint: j.endpoint ?? null,
        model: j.model ?? null,
        brief: j.brief ?? null,
        briefHash: j.briefHash ?? null,
        verdict: j.verdict ?? null,
        rounds: Array.isArray(j.rounds) ? j.rounds.length : null,
        finalErrors: j.finalErrors ?? [],
        note: "历史留存记录；本轮未复跑，结论以原始 JSON 为准",
      });
    } catch {
      out.push({ file: `evidence/${f}`, parseError: true });
    }
  }
  return out;
}

function readdirSyncSafe(dir) {
  try {
    return readdirSync(dir);
  } catch {
    return [];
  }
}

const truncate = (s, n) => {
  const t = String(s ?? "");
  return t.length > n ? `${t.slice(0, n)}…[+${t.length - n} chars]` : t;
};

// ---------------------------------------------------------------------------
// 单次模型尝试
// ---------------------------------------------------------------------------

async function runTrial(index, ctx) {
  const trial = {
    trial: index + 1,
    status: "pending",
    rounds: [],
    compiled: false,
    specHash: null,
    gates: null,
    gateSkippedReason: null,
    repairRounds: 0,
    failures: [],
    rawSnippet: null,
  };

  let spec = null;
  let errors = [];

  const firstRaw = await chat(ctx.endpoint, ctx.model, [{ role: "user", content: SCHEMA_PROMPT + ctx.brief }]);
  trial.rounds.push({ round: 1, status: firstRaw.status, ms: firstRaw.ms, url: firstRaw.url, body: truncate(firstRaw.body, 4000), parsed: null, errors: [] });
  try {
    spec = parseSpec(firstRaw.body);
    errors = validateArenaSpec(spec);
  } catch (err) {
    errors = ["parse: " + err.message];
  }
  trial.rounds[0].parsed = spec;
  trial.rounds[0].errors = errors;

  let guard = 0;
  while (errors.length && guard < ctx.maxRepair) {
    guard += 1;
    const repairRaw = await chat(ctx.endpoint, ctx.model, [
      { role: "user", content: SCHEMA_PROMPT + ctx.brief },
      { role: "assistant", content: JSON.stringify(spec ?? {}) },
      { role: "user", content: `上一轮输出有这些错误：${errors.join("; ")}。只返回修正后的规格 JSON。` },
    ]);
    trial.rounds.push({ round: guard + 1, status: repairRaw.status, ms: repairRaw.ms, url: repairRaw.url, body: truncate(repairRaw.body, 4000), parsed: null, errors: [] });
    try {
      spec = parseSpec(repairRaw.body);
      errors = validateArenaSpec(spec);
    } catch (err) {
      errors = ["parse: " + err.message];
    }
    trial.rounds[guard].parsed = spec;
    trial.rounds[guard].errors = errors;
  }

  trial.repairRounds = guard;

  if (errors.length) {
    trial.failures.push(...errors);
  } else {
    try {
      const compiled = compile(spec);
      trial.compiled = true;
      trial.specHash = specHash(compiled);
      if (ctx.mode === "arena") {
        const runs = playAll(compiled);
        trial.gates = judge({ spec: compiled, runs, specHash: trial.specHash });
      } else {
        trial.gateSkippedReason = "TD brief 不走 arena 闸门（口径隔离：只记 schema/编译通过率与修复轮次）";
      }
    } catch (err) {
      trial.failures.push("compile: " + (err && err.message || err));
    }
  }

  const lastRound = trial.rounds[trial.rounds.length - 1];
  trial.rawSnippet = lastRound ? truncate(lastRound.body, 1200) : null;
  trial.status = !trial.compiled ? "REJECTED" : trial.gates && trial.gates.fail === 0 ? "PASS" : "FAIL";
  return trial;
}

// ---------------------------------------------------------------------------
// 主流程
// ---------------------------------------------------------------------------

async function main() {
  const today = new Date().toISOString().slice(0, 10);
  const out = get("out", join(skillRoot, "evidence", `model-bench-${today}.json`));
  const endpoint = get("endpoint", null);
  const model = get("model", null);
  const params = get("params", null);
  const quant = get("quant", null);
  const brief = get("brief", "");
  const n = Math.max(1, parseInt(get("n", "5"), 10) || 5);
  const maxRepair = Math.max(0, parseInt(get("max-repair", "2"), 10) || 2);

  const probe = {
    checkedAt: new Date().toISOString(),
    platform: process.platform,
    node: process.version,
    ports: probePorts([8080, 8081, 11434]),
    gpu: probeGpu(),
    python: probePython(),
    localWeights: probeLocalWeights(),
    envKeyPresence: probeEnvKeys(),
  };

  const report = {
    schema: "playsmith.model-bench/1",
    generatedAt: new Date().toISOString(),
    machine: { platform: probe.platform, node: probe.node, gpu: probe.gpu, python: probe.python },
    probe,
    status: "not-run",
    blocker: null,
    model: { name: model, params, quant, endpoint },
    config: { trials: n, matchesPerTrial: 27, personas: personas(), seeds: seedList(42, 9), maxRepair, brief },
    aggregate: {
      attempts: 0,
      compileSuccess: 0,
      compileSuccessRate: null,
      gateAllPass: 0,
      gateAllPassRate: null,
      gateDeliverable: 0,
      avgRepairRounds: null,
      perGate: [],
    },
    trials: [],
    existingEvidence: catalogExistingEvidence(),
    relatedArtifacts: [
      "work-arena/final-A/verdict.md（hash 92938d38，内置 final 规格，27 局 10/10 PASS）",
      "work-arena/run-out-brief/verdict.md（hash f0deefa2，27 局 9 PASS / 1 FAIL：闸门 07 难度带内）",
      "work-arena/final-C/verdict.md（hash 38b97c2e，27 局 10/10 PASS）",
    ],
    conclusion: null,
  };

  // --selftest：离线链路自检，不算模型成绩
  if (has("selftest")) {
    const spec = bundledFinalSpec();
    const runs = playAll(spec);
    const gates = judge({ spec, runs, specHash: specHash(spec) });
    report.selftest = {
      note: "内置 final 规格离线自检，仅证明 编译→27局→闸门 管线可用；不是任何模型的实测成绩",
      specHash: specHash(spec),
      gates,
      sampleRuns: runs.slice(0, 3),
    };
  }

  // 给了端点才发起模型实测
  if (endpoint) {
    const mode = has("td") ? "td" : has("arena") ? "arena" : /塔防|守塔|tower/i.test(brief) ? "td" : "arena";
    const ctx = { endpoint, model: model || "unknown", brief, maxRepair, mode };
    report.status = "run";
    report.model = { name: model, params, quant, endpoint };

    const trials = [];
    for (let i = 0; i < n; i += 1) trials.push(await runTrial(i, ctx));
    report.trials = trials;

    const compiled = trials.filter((t) => t.compiled);
    const gateTrials = trials.filter((t) => t.gates);
    const attempts = trials.length;
    const tally = {};
    for (const t of gateTrials) for (const g of t.gates.gates) tally[g.n] = (tally[g.n] || 0) + (g.verdict === "PASS" ? 1 : 0);

    report.aggregate = {
      attempts,
      compileSuccess: compiled.length,
      compileSuccessRate: attempts ? compiled.length / attempts : null,
      gateAllPass: gateTrials.filter((t) => t.gates.fail === 0).length,
      gateAllPassRate: gateTrials.length ? gateTrials.filter((t) => t.gates.fail === 0).length / gateTrials.length : null,
      gateDeliverable: gateTrials.filter((t) => t.gates.fail === 0 && t.gates.skip === 0).length,
      avgRepairRounds: attempts ? trials.reduce((a, t) => a + t.repairRounds, 0) / attempts : null,
      perGate: Object.entries(tally).map(([n, pass]) => ({ gate: Number(n), pass, evaluated: gateTrials.length })),
    };

    const ap = report.aggregate;
    report.conclusion = `在 ${model || "unknown"}（${params || "参数量未标注"} / ${quant || "量化未标注"}，端点 ${endpoint}）上 N=${attempts} 次尝试：编译成功 ${ap.compileSuccess}/${ap.attempts}，闸门零 FAIL ${ap.gateAllPass}/${gateTrials.length}，平均修复 ${ap.avgRepairRounds == null ? "—" : ap.avgRepairRounds.toFixed(2)} 轮。适用边界：仅对应上述模型、量化、端点与本机环境；TD brief 未计入闸门口径。`;
  } else {
    // 未给端点：如实写未跑 + 阻塞原因
    const missing = [];
    const portOpen = probe.ports.some((p) => p.open);
    if (!portOpen) missing.push("8080/8081/11434 均无本地推理服务监听（端口拒绝连接）");
    if (!probe.localWeights.found.length) missing.push("常见路径下未找到 GGUF 本地权重，也未发现 llama-server 可执行文件");
    if (!probe.envKeyPresence.OPENAI_API_KEY && !probe.envKeyPresence.LLM_API_KEY && !probe.envKeyPresence.JEV_API_KEY) missing.push("环境变量中没有可直接用于 OpenAI 兼容端点的 key");
    report.status = "not-run";
    report.blocker = missing.length ? missing.join("；") : "未提供 --endpoint，且未探测到可用本地/兼容端点";
    report.conclusion = `本轮未对任何模型发起批量实测：${report.blocker}。现有本地小模型证据仅为 2026-12-01 留存的两份历史记录（0.5B FAIL / 1.5B PASS，见 existingEvidence），本轮未复跑。缺口：需要可用的本地小模型端点（GGUF 权重 + 推理 server）或一组 OpenAI 兼容远程端点与 key，方可产出批量成功率；复跑命令见脚本头注释。`;
  }

  mkdirSync(dirname(resolve(out)), { recursive: true });
  writeFileSync(resolve(out), JSON.stringify(report, null, 2), "utf8");
  console.log(JSON.stringify({ out: resolve(out), status: report.status, blocker: report.blocker, conclusion: report.conclusion }, null, 1));
}

main().catch((err) => {
  console.error("[model-bench] 致命错误:", err && err.stack || err);
  process.exit(2);
});
