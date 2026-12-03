#!/usr/bin/env node
/**
 * Real-model-in-the-loop check.
 *
 * Sends one brief to an OpenAI-compatible endpoint, asks for a game spec JSON,
 * validates it against the contract gates, and gives the model exactly one
 * repair round with the validation errors. Records raw output, latency and
 * verdict so the claim "a model can be checked and repaired" has evidence.
 *
 *   node tools/model-loop.mjs --out evidence/model-inloop.json
 *
 * Default endpoint is a hosted OpenAI-compatible text API; pass --endpoint and
 * --model to use a local server (llama.cpp / Ollama / vLLM).
 */
import { writeFileSync, mkdirSync } from "node:fs";
import { dirname, resolve } from "node:path";

const args = process.argv.slice(2);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
const out = get("out", "evidence/model-inloop.json");
const model = get("model", "openai");
const endpoint = get("endpoint", "https://text.pollinations.ai");
const brief = get("brief", "做一个三条路线的塔防：5 波，两种塔，漏怪扣命，单局 3 分钟");
const fault = args.includes("--fault");

const SCHEMA = `{
  "title": "string",
  "genre": "tower-defense | action-arena | shooter | platformer | survival",
  "loop": ["3-4 steps, each <= 30 chars"],
  "verbs": ["3-5 player verbs"],
  "metrics": [{"name":"string","target":"string with a number","why":"string"}],
  "nonGoals": ["2-4 things this game will not do"],
  "firstMinute": "what the player does in the first 60 seconds"
}`;

function prompt(extra = "") {
  return `你是游戏设计助手。根据 brief 输出一个严格 JSON，不要 Markdown，不要解释，不要复制字段说明当值。
brief: ${brief}
字段要求：
- title：4-12 个汉字的游戏名
- genre：只能是小写枚举 tower-defense / action-arena / shooter / platformer / survival 之一
- loop：3-4 条，每条不超过 30 字，写玩家重复做的动作
- verbs：3-5 个动词，每个 1-4 字，不要写整句
- metrics：2-4 条，每条含 name、target（必须带数字）、why
- nonGoals：2-4 条，写这个游戏不做什么
- firstMinute：30-80 字，写玩家第一分钟具体做什么
${extra}`;
}

async function call(text) {
  const base = endpoint.replace(/\/$/, "");
  const url = base.endsWith("/v1")
    ? `${base}/chat/completions`
    : base.endsWith("/openai")
      ? base
      : `${base}/openai`;
  const payload = {
    model,
    messages: [{ role: "user", content: text }],
    seed: 42,
    temperature: 0.4,
    response_format: { type: "json_object" },
  };
  let last = null;
  for (let attempt = 1; attempt <= 3; attempt++) {
    const t0 = performance.now();
    const res = await fetch(url, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify(payload) });
    const body = await res.text();
    const ms = Math.round(performance.now() - t0);
    last = { status: res.status, ms, body, url, attempt };
    const retryAfter = Number(res.headers.get("retry-after") || 0);
    const rateLimited = res.status === 402 || /FREE_LIMIT|free limit/i.test(body);
    if (!rateLimited && res.status !== 404) return last;
    const waitMs = retryAfter > 0 ? retryAfter * 1000 : 47000;
    console.error(`[model-loop] HTTP ${res.status}; retry ${attempt}/3 in ${Math.round(waitMs / 1000)}s`);
    await new Promise((r) => setTimeout(r, waitMs));
  }
  return last;
}

function contentOf(body) {
  try {
    const j = JSON.parse(body);
    if (j?.error) throw new Error(j.error.message || "endpoint error");
    const c = j?.choices?.[0]?.message?.content;
    if (typeof c === "string") return c;
  } catch (err) {
    if (String(err.message).includes("endpoint error")) throw err;
  }
  return body;
}

function parse(text) {
  const clean = contentOf(text).trim().replace(/^```(?:json)?/i, "").replace(/```$/, "").trim();
  const start = clean.indexOf("{");
  const end = clean.lastIndexOf("}");
  if (start < 0 || end <= start) throw new Error("no JSON object");
  return JSON.parse(clean.slice(start, end + 1));
}

function validate(s) {
  const e = [];
  const bad = /string|schema|3-4 steps|3-5 player|2-4 things|字段说明/i;
  if (!s.title || typeof s.title !== "string" || s.title.length < 2 || s.title.length > 20 || bad.test(s.title)) e.push("title invalid");
  if (!["tower-defense", "action-arena", "shooter", "platformer", "survival"].includes(s.genre)) e.push("genre unsupported: " + s.genre);
  if (/塔防|守塔|tower/i.test(brief) && s.genre !== "tower-defense") e.push("genre does not match brief: " + s.genre);
  if (!Array.isArray(s.loop) || s.loop.length < 3) e.push("loop needs >=3 steps");
  else for (const x of s.loop) if (typeof x !== "string" || !x.trim() || x.length > 40 || bad.test(x)) e.push("loop item invalid: " + x);
  if (!Array.isArray(s.verbs) || s.verbs.length < 3) e.push("verbs needs >=3");
  else for (const v of s.verbs) if (typeof v !== "string" || v.length > 8 || /^\d/.test(v) || bad.test(v) || (s.loop || []).includes(v)) e.push("verb invalid: " + v);
  if (!Array.isArray(s.metrics) || s.metrics.length < 2) e.push("metrics needs >=2");
  else for (const m of s.metrics) if (!m.name || bad.test(m.name) || !/\d/.test(String(m.target || "")) || bad.test(String(m.target)) || !m.why) e.push("metric invalid: " + JSON.stringify(m));
  if (!Array.isArray(s.nonGoals) || s.nonGoals.length < 2) e.push("nonGoals needs >=2");
  else for (const g of s.nonGoals) if (typeof g !== "string" || bad.test(g)) e.push("nonGoal invalid: " + g);
  if (!s.firstMinute || typeof s.firstMinute !== "string" || s.firstMinute.length < 20 || bad.test(s.firstMinute)) e.push("firstMinute too short");
  return e;
}

const run = { schema: "playsmith.model-loop/1", startedAt: new Date().toISOString(), endpoint, model, brief, briefHash: null, rounds: [], verdict: "FAIL" };
run.briefHash = [...brief].reduce((h, c) => (Math.imul(h ^ c.codePointAt(0), 16777619) >>> 0), 2166136261).toString(16);

let raw1 = await call(fault ? "请用一段 80 字中文散文描述一个塔防游戏，不要 JSON，不要代码。" : prompt());
run.rounds.push({ round: 1, ...raw1, parsed: null, errors: [] });
let spec = null, errors = [];
try { spec = parse(raw1.body); errors = validate(spec); } catch (err) { errors = ["parse: " + err.message]; }
run.rounds[0].parsed = spec; run.rounds[0].errors = errors;

if (errors.length) {
  const raw2 = await call(prompt(`上一轮输出有这些错误：${errors.join("; ")}。只返回修正后的 JSON。`));
  run.rounds.push({ round: 2, ...raw2, parsed: null, errors: [] });
  try { spec = parse(raw2.body); errors = validate(spec); } catch (err) { errors = ["parse: " + err.message]; }
  run.rounds[1].parsed = spec; run.rounds[1].errors = errors;
}

run.spec = spec;
run.finalErrors = errors;
run.verdict = errors.length === 0 ? "PASS" : "FAIL";
run.finishedAt = new Date().toISOString();
run.totalMs = run.rounds.reduce((n, r) => n + r.ms, 0);

mkdirSync(dirname(resolve(out)), { recursive: true });
writeFileSync(resolve(out), JSON.stringify(run, null, 2), "utf8");
console.log(JSON.stringify({ out: resolve(out), verdict: run.verdict, rounds: run.rounds.length, errors, totalMs: run.totalMs }, null, 1));
process.exit(run.verdict === "PASS" ? 0 : 1);
