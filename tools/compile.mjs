#!/usr/bin/env node
/**
 * compile.mjs — brief → spec.json → 单文件 HTML → 可选验收
 *
 * 三步都在这里，不再依赖「页面上有、仓库里没有」的想象：
 *   1) brief 走离线解析（briefToSpec）再 compile()，写出编译后规格 spec.json；
 *   2) 把同一份 vendor 运行时（页面 arena 的原始抽取件）内联进 HTML，
 *      配上极简渲染壳，产出可直接双击打开的单文件游戏 game.html；
 *   3) 加 --verify 时调 runner.mjs 跑 persona × seed 网格并过 10 项闸门，
 *      有 FAIL 或跑不起来就非 0 退出。
 *
 * 用法:
 *   node tools/compile.mjs --brief "..." --out spec.json --html game.html
 *   node tools/compile.mjs --brief "..." --out spec.json --html game.html --verify
 *   node tools/compile.mjs --brief "..." --verify --runs 27 --seed 42 --json
 *
 * 退出码: 0 成功；1 参数/编译/验收失败；2 brief 超出本包支持品类（仅 arena）。
 * 纯 Node ≥18，零 npm 依赖，不联网。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { dirname, resolve, join } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  briefToSpec,
  compile,
  specHash,
  rangeCheck,
  intentCheck,
  bundledFinalSpec,
  runGame,
} from "../skills/playsmith-3.0/lib/arena-runtime.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const ROOT = resolve(here, "..");
const VENDOR = resolve(ROOT, "skills/playsmith-3.0/vendor/arena-page-module.js");
const RUNNER = resolve(ROOT, "skills/playsmith-3.0/scripts/runner.mjs");
const BOOT_MARKER = "I9();__psBootGate();";

const args = process.argv.slice(2);
const get = (k, d) => {
  const i = args.indexOf(`--${k}`);
  return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d;
};
const has = (k) => args.includes(`--${k}`);

const BRIEF = get("brief", "");
const PRESET = get("preset", "");
const OUT = resolve(get("out", "spec.json"));
const HTML = resolve(get("html", "game.html"));
const SEED = Number(get("seed", "42"));
const RUNS = Number(get("runs", "27"));
const JSON_OUT = has("json");

function fail(msg, code = 1) {
  console.error(`[compile] ${msg}`);
  process.exit(code);
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** 老手画像平均存活，用于难度标定（只读跑，不改规格）。 */
function survivalAvg(spec, seeds) {
  let sum = 0;
  for (const seed of seeds) {
    try {
      sum += runGame(spec, "veteran", seed, { maxTime: 260 }).time;
    } catch {
      /* 跑崩按 0 计，宁可变简单也不装通过 */
    }
  }
  return sum / seeds.length;
}

/**
 * 难度标定：brief 直译出来的数值经常落在闸门 07 的带外（实测老手 30s，带 90–200s）。
 *
 * 做法是二分一个「放宽系数」ease ∈ [0, 2]，只动数值字段（玩家血量、敌人血/伤害、
 * 每波数量），结构不动；目标是老手平均存活落到 110–180s（闸门带内侧）。
 * 每个候选都真跑 5 个种子，不靠估算。`--no-tune` 可关掉这段。
 */
function applyEase(base, ease) {
  const s = JSON.parse(JSON.stringify(base));
  s.player.hp = clamp(Math.round(base.player.hp * (1 + 0.9 * ease)), 30, 400);
  for (const [k, e] of Object.entries(s.enemies || {})) {
    const b = base.enemies[k];
    if (typeof b.hp === "number") e.hp = clamp(Math.round(b.hp * (1 - 0.5 * ease)), 10, 120);
    if (typeof b.dmg === "number") e.dmg = clamp(Math.round(b.dmg * (1 - 0.6 * ease)), 2, 20);
  }
  (s.waves || []).forEach((w, i) => {
    const b = base.waves?.[i];
    if (b && typeof b.count === "number") w.count = clamp(Math.round(b.count * (1 - 0.4 * ease)), 2, 30);
  });
  return s;
}

function calibrate(input) {
  const seeds = [11, 42, 77, 104, 135];
  const base = JSON.parse(JSON.stringify(input));
  // 闸门 07 的存活带是 90–200s；单局时长比 210s 还短时，再怎么调数值也活不到带内。
  // 这里把时长抬到 210s 并如实记录（原始 brief 的时长要求随之让位，属于显式取舍）。
  let durationNote = null;
  const dur = base.meta?.duration ?? 150;
  if (dur < 210) {
    base.meta = { ...(base.meta || {}), duration: 210 };
    durationNote = { from: dur, to: 210 };
  }
  const before = survivalAvg(base, seeds);
  let lo = -1;
  let hi = 2;
  let best = { spec: JSON.parse(JSON.stringify(base)), avg: before, ease: 0 };
  let rounds = 0;
  while (rounds < 8) {
    rounds += 1;
    const mid = (lo + hi) / 2;
    const candidate = applyEase(base, mid);
    const avg = survivalAvg(candidate, seeds);
    if (Math.abs(avg - 140) < Math.abs(best.avg - 140)) best = { spec: candidate, avg, ease: mid };
    if (avg >= 110 && avg <= 180) break;
    if (avg < 110) lo = mid;
    else hi = mid;
  }
  return {
    spec: best.spec,
    info: {
      before: +before.toFixed(1),
      after: +best.avg.toFixed(1),
      rounds,
      ease: +best.ease.toFixed(2),
      seeds,
      band: [90, 200],
      duration: durationNote || "kept",
    },
  };
}

if (!BRIEF.trim() && !PRESET) {
  fail('缺 --brief "一句话需求"；或者用 --preset neon-requiem 复现包内 10/10 的成品规格');
}

/* ---------- 1. brief（或 preset）→ 编译后规格 ---------- */

let range = null;
let spec = null;
let intent = null;
let calibration = null;
let source = "";
if (PRESET) {
  if (PRESET !== "neon-requiem") fail(`未知 preset "${PRESET}"；目前只有 neon-requiem（包内 100/100 那一跑）`);
  spec = bundledFinalSpec();
  source = `preset:${PRESET}`;
} else {
  range = rangeCheck(BRIEF);
  if (range && range.ok === false) {
    console.error(`[compile] brief 超出本包支持品类（当前只有 arena）：${JSON.stringify(range).slice(0, 300)}`);
    process.exit(2);
  }
  spec = compile(briefToSpec(BRIEF, {}));
  intent = intentCheck(spec, BRIEF);
  source = "brief";
}
if (source === "brief" && !has("no-tune")) {
  const tuned = calibrate(spec);
  spec = tuned.spec;
  calibration = tuned.info;
}
const hash = specHash(spec);

mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(spec, null, 2) + "\n", "utf8");

/* ---------- 2. spec → 单文件 HTML ---------- */

if (!existsSync(VENDOR)) fail(`缺运行时 ${VENDOR}，无法生成 HTML`);
const vendorSrc = readFileSync(VENDOR, "utf8");
const cut = vendorSrc.lastIndexOf(BOOT_MARKER);
if (cut < 0) fail("vendor 里找不到启动标记，运行时可能已换版；拒绝生成半成品 HTML");
// 只砍掉页面自举调用，函数体与状态定义原样保留，保证 HTML 里跑的是同一份仿真。
const runtime = vendorSrc.slice(0, cut);

const js = (v) => JSON.stringify(v).replace(/</g, "\\u003c").replace(/\u2028/g, "\\u2028").replace(/\u2029/g, "\\u2029");
const title = spec?.meta?.title || spec?.meta?.id || "PLAYSMITH GAME";

const renderer = `
(function () {
  var SPEC = window.__PS_SPEC__;
  var SEED = window.__PS_SEED__ || 42;
  var W = 1280, H = 720;
  var canvas = document.getElementById("stage");
  var ctx = canvas.getContext("2d");
  var hud = {
    hp: document.getElementById("hud-hp"),
    wave: document.getElementById("hud-wave"),
    score: document.getElementById("hud-score"),
    time: document.getElementById("hud-time"),
    kills: document.getElementById("hud-kills")
  };
  var ending = document.getElementById("ending");
  var endingText = document.getElementById("ending-text");
  var ST = null;

  /* ---- 输入：WASD 移动、鼠标瞄准、左键开火、空格闪避；3 秒无操作自动接管 ---- */
  var keys = Object.create(null);
  var mouse = { x: W / 2, y: H / 2, down: false };
  var lastHuman = -1e9;
  function markHuman() { lastHuman = performance.now(); }
  window.addEventListener("keydown", function (ev) {
    keys[String(ev.key).toLowerCase()] = true;
    if (ev.key === " ") ev.preventDefault();
    markHuman();
  });
  window.addEventListener("keyup", function (ev) { keys[String(ev.key).toLowerCase()] = false; markHuman(); });
  function toWorld(ev) {
    var r = canvas.getBoundingClientRect ? canvas.getBoundingClientRect() : { left: 0, top: 0, width: W, height: H };
    var w = r.width || W, h = r.height || H;
    return { x: ((ev.clientX || 0) - r.left) / w * W, y: ((ev.clientY || 0) - r.top) / h * H };
  }
  canvas.addEventListener("mousemove", function (ev) { var q = toWorld(ev); mouse.x = q.x; mouse.y = q.y; markHuman(); });
  canvas.addEventListener("mousedown", function (ev) { mouse.down = true; markHuman(); if (ev.preventDefault) ev.preventDefault(); });
  window.addEventListener("mouseup", function () { mouse.down = false; });

  function humanInput() {
    var mx = 0, my = 0;
    if (keys["a"] || keys["arrowleft"]) mx -= 1;
    if (keys["d"] || keys["arrowright"]) mx += 1;
    if (keys["w"] || keys["arrowup"]) my -= 1;
    if (keys["s"] || keys["arrowdown"]) my += 1;
    var len = Math.hypot(mx, my) || 1;
    return { move: { x: mx / len, y: my / len }, aim: { x: mouse.x, y: mouse.y }, shoot: !!mouse.down, dash: !!keys[" "] };
  }
  function controller(st) {
    return performance.now() - lastHuman < 2500 ? humanInput() : botInput(st);
  }

  function nearest(st) {
    var best = null, bd = Infinity;
    for (var i = 0; i < st.enemies.length; i++) {
      var e = st.enemies[i];
      if (e.dead) continue;
      var d = (e.x - st.player.x) * (e.x - st.player.x) + (e.y - st.player.y) * (e.y - st.player.y);
      if (d < bd) { bd = d; best = e; }
    }
    return { enemy: best, dist: Math.sqrt(bd) };
  }

  // 自动演示优先用运行时自带的 rookie 画像（与离线 verify 同一个 AI）；
  // 取不到时退回这份简易走位逻辑，保证页面不会因为缺依赖变成静止画面。
  function simpleBot(st) {
    var p = st.player, n = nearest(st), e = n.enemy;
    var ax = p.x + Math.cos(p.aim) * 100, ay = p.y + Math.sin(p.aim) * 100;
    if (e) {
      var spd = (SPEC.player.weapon.speed || 900);
      var lead = n.dist / spd;
      ax = e.x + (e.vx || 0) * lead * 0.5;
      ay = e.y + (e.vy || 0) * lead * 0.5;
    }
    // 远离所有近处敌人：权重 1/d²，避免被围住时只躲最近那只
    var mx = 0, my = 0, near = 0, crowd = 0;
    for (var k = 0; k < st.enemies.length; k++) {
      var en = st.enemies[k];
      if (en.dead) continue;
      var dx = p.x - en.x, dy = p.y - en.y;
      var d = Math.hypot(dx, dy) || 1;
      if (d < 460) {
        var wgt = 1 / (d * d / 10000);
        mx += (dx / d) * wgt; my += (dy / d) * wgt;
      }
      if (d < 260) near++;
      if (d < 160) crowd++;
    }
    // 侧移绕圈，方向固定（顺时针），避免站桩吃弹
    if (e) {
      var ex = p.x - e.x, ey = p.y - e.y, ed = Math.hypot(ex, ey) || 1;
      mx += (-ey / ed) * 1.15;
      my += (ex / ed) * 1.15;
    }
    if (p.x < 130) mx = Math.max(mx, 1);
    if (p.x > W - 130) mx = Math.min(mx, -1);
    if (p.y < 130) my = Math.max(my, 1);
    if (p.y > H - 130) my = Math.min(my, -1);
    var len = Math.hypot(mx, my) || 1;
    var lowHp = p.hp < (SPEC.player.hp || 100) * 0.45;
    return {
      move: { x: mx / len, y: my / len },
      aim: { x: ax, y: ay },
      shoot: true,
      dash: !!((crowd > 0 || (lowHp && near > 0)) && p.dashCd <= 0)
    };
  }

  var BOT = null;
  function botInput(st) {
    if (BOT) {
      try { return BOT.step(st); } catch (e) { BOT = null; }
    }
    return simpleBot(st);
  }

  function reset(seed) {
    ST = B0(SPEC, seed == null ? SEED : seed, { headless: false });
    BOT = typeof Z0 === "function" ? Z0("rookie", SPEC, seed == null ? SEED : seed) : null;
    // 升级必须有人选，否则 D0 会停在 pendingUpgrade 上（时间不再前进）。
    // 选择交给画像的 pickUpgrade；apply 路径与 runGame 的 upgradePolicy 完全一致
    // （策略内先 apply，D0 回来再 apply 一次），这样同种子哈希才能和离线对上。
    ST.upgradePolicy = function (choices) {
      var pick = null;
      if (BOT && typeof BOT.pickUpgrade === "function") {
        try { pick = BOT.pickUpgrade(choices); } catch (e) { pick = null; }
      }
      if (!pick && choices && choices[0]) pick = choices[0];
      if (pick && typeof C0 === "function") {
        try { C0(ST, pick.id); } catch (e) { /* 已 apply 过就跳过 */ }
      }
      return pick;
    };
    lastHuman = -1e9;
    if (ending) ending.hidden = true;
  }

  function step(n, forceBot) {
    for (var i = 0; i < n && ST.status === "running"; i++) D0(ST, 1 / 60, forceBot ? botInput(ST) : controller(ST));
    return probeState();
  }

  function probeState() {
    return {
      t: +ST.time.toFixed(3),
      phase: ST.status,
      hp: Math.round(ST.player.hp),
      enemies: ST.enemies.length,
      bullets: ST.bullets.length,
      score: Math.round(ST.score),
      wave: ST.waveLabel,
      kills: ST.metrics.kills,
      hash: typeof w1 === "function" ? w1(ST).hash : null
    };
  }

  window.__PS_PROBE__ = { reset: reset, step: function (n) { return step(n, true); }, state: probeState };

  function draw() {
    ctx.setTransform(1, 0, 0, 1, 0, 0);
    ctx.clearRect(0, 0, W, H);
    var g = ctx.createLinearGradient(0, 0, 0, H);
    g.addColorStop(0, "#0b0f1c"); g.addColorStop(1, "#05070d");
    ctx.fillStyle = g; ctx.fillRect(0, 0, W, H);
    ctx.strokeStyle = "rgba(90,160,255,0.08)"; ctx.lineWidth = 1;
    for (var x = 0; x < W; x += 80) { ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke(); }
    for (var y = 0; y < H; y += 80) { ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke(); }

    for (var i = 0; i < ST.bullets.length; i++) {
      var b = ST.bullets[i];
      ctx.beginPath();
      ctx.fillStyle = b.hostile ? "#ff5470" : "#8ef2ff";
      ctx.arc(b.x, b.y, b.r || 3, 0, Math.PI * 2);
      ctx.fill();
    }
    for (var j = 0; j < ST.enemies.length; j++) {
      var e = ST.enemies[j];
      if (e.dead) continue;
      ctx.beginPath();
      ctx.fillStyle = e.boss ? "#ffd166" : "#ff6b9d";
      ctx.arc(e.x, e.y, e.radius || 13, 0, Math.PI * 2);
      ctx.fill();
      if (e.hp < e.maxHp) {
        ctx.fillStyle = "rgba(0,0,0,0.55)"; ctx.fillRect(e.x - 18, e.y - (e.radius || 13) - 10, 36, 4);
        ctx.fillStyle = "#7cf29b"; ctx.fillRect(e.x - 18, e.y - (e.radius || 13) - 10, 36 * Math.max(0, e.hp / e.maxHp), 4);
      }
    }
    var p = ST.player;
    ctx.beginPath(); ctx.fillStyle = "#4cc9ff"; ctx.arc(p.x, p.y, p.radius || 13, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = "rgba(180,240,255,0.85)"; ctx.lineWidth = 2;
    ctx.beginPath(); ctx.moveTo(p.x, p.y); ctx.lineTo(p.x + Math.cos(p.aim) * 26, p.y + Math.sin(p.aim) * 26); ctx.stroke();

    if (hud.hp) hud.hp.style.width = Math.max(0, Math.min(100, (p.hp / (SPEC.player.hp || 100)) * 100)) + "%";
    if (hud.wave) hud.wave.textContent = "WAVE " + (ST.waveLabel + 1);
    if (hud.score) hud.score.textContent = String(Math.round(ST.score));
    if (hud.time) hud.time.textContent = Math.max(0, ST.duration - ST.time).toFixed(1) + "s";
    if (hud.kills) hud.kills.textContent = "KILLS " + ST.metrics.kills;
  }

  var acc = 0, last = 0;
  function frame(now) {
    if (!last) last = now;
    acc += Math.min(0.1, (now - last) / 1000);
    last = now;
    var guard = 0;
    while (acc >= 1 / 60 && guard < 6) { step(1); acc -= 1 / 60; guard++; }
    draw();
    if (ST.status !== "running" && ending && ending.hidden) {
      ending.hidden = false;
      if (endingText) endingText.textContent = (ST.status === "won" ? "活下来了 · " : "阵亡 · ") +
        "存活 " + ST.time.toFixed(1) + "s · 击杀 " + ST.metrics.kills + " · 得分 " + Math.round(ST.score);
    }
    requestAnimationFrame(frame);
  }

  var retry = document.getElementById("retry");
  if (retry) retry.addEventListener("click", function () { reset(SEED); last = 0; acc = 0; });
  reset(SEED);
  requestAnimationFrame(frame);
})();
`;

const html = `<!doctype html>
<html lang="zh-CN">
<head>
<meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1">
<title>${title} · PLAYSMITH</title>
<link rel="icon" href="data:image/svg+xml,%3Csvg xmlns='http://www.w3.org/2000/svg' viewBox='0 0 32 32'%3E%3Ccircle cx='16' cy='16' r='12' fill='%234cc9ff'/%3E%3C/svg%3E">
<style>
  html,body{margin:0;height:100%;background:#05070d;color:#e8f2ff;font:14px/1.5 "Segoe UI",system-ui,sans-serif;overflow:hidden}
  #wrap{position:fixed;inset:0;display:flex;align-items:center;justify-content:center}
  canvas{width:min(100vw,calc(100vh * 16 / 9));height:auto;aspect-ratio:16/9;background:#05070d;box-shadow:0 0 60px rgba(60,140,255,.25)}
  #hud{position:fixed;left:0;right:0;top:0;display:flex;gap:18px;align-items:center;padding:12px 18px;font-size:13px;letter-spacing:.08em;pointer-events:none}
  #hpbar{width:220px;height:8px;background:rgba(255,255,255,.12);border-radius:99px;overflow:hidden}
  #hud-hp{display:block;height:100%;width:100%;background:linear-gradient(90deg,#4cf2a0,#4cc9ff);transition:width .12s linear}
  #ending{position:fixed;inset:0;display:flex;flex-direction:column;gap:14px;align-items:center;justify-content:center;background:rgba(3,6,12,.78);backdrop-filter:blur(4px)}
  #ending[hidden]{display:none}
  #ending h1{margin:0;font-size:28px;font-weight:600}
  #retry{padding:10px 26px;border-radius:99px;border:1px solid rgba(120,200,255,.5);background:transparent;color:#cfeaff;cursor:pointer;font-size:14px}
  #retry:hover{background:rgba(80,170,255,.15)}
  #brand{position:fixed;right:18px;bottom:14px;opacity:.45;font-size:12px;letter-spacing:.14em}
  #hint{position:fixed;left:18px;bottom:14px;opacity:.55;font-size:12px;letter-spacing:.06em}
</style>
</head>
<body>
<div id="wrap"><canvas id="stage" width="1280" height="720"></canvas></div>
<div id="hud">
  <div id="hpbar"><span id="hud-hp"></span></div>
  <div id="hud-wave">WAVE 1</div>
  <div id="hud-score">0</div>
  <div id="hud-time">--</div>
  <div id="hud-kills">KILLS 0</div>
</div>
<div id="ending" hidden><h1>本局结束</h1><div id="ending-text"></div><button id="retry">再来一局</button></div>
<div id="brand">PLAYSMITH · ${spec.meta?.id || "arena"}</div>
<div id="hint">WASD / 方向键移动 · 鼠标瞄准 · 按住左键开火 · 空格闪避 · 3 秒无操作自动接管</div>
<div id="intentChip" hidden></div>
<script>
window.__PS_SPEC__ = ${js(spec)};
window.__PS_SEED__ = ${SEED};
/* --- vendor: 页面 arena 运行时（启动调用已剥离，函数与状态定义原样） --- */
${runtime}
/* --- 渲染壳 --- */
${renderer}
</script>
</body>
</html>
`;

writeFileSync(HTML, html, "utf8");

/* ---------- 3. 可选验收 ---------- */

let verifyResult = null;
if (has("verify")) {
  const outDir = resolve(dirname(OUT), ".verify");
  mkdirSync(outDir, { recursive: true });
  const runnerArgs = [RUNNER, "--runs", String(RUNS), "--seed", String(SEED), "--out", outDir];
  if (PRESET) {
    // preset 就是包内 final 规格，runner 不传 brief 即用它
  } else {
    // 关键：验收标定后的这份规格本身，而不是再拿 brief 现编译一份新的
    runnerArgs.push("--spec", OUT);
  }
  const res = spawnSync(process.execPath, runnerArgs, { stdio: "inherit" });
  verifyResult = { exitCode: res.status ?? 1, outDir };
}

const summary = {
  tool: "compile",
  version: "1.0.0",
  brief: PRESET ? `(preset ${PRESET})` : BRIEF,
  source,
  specHash: hash,
  spec: OUT,
  html: HTML,
  htmlBytes: Buffer.byteLength(html, "utf8"),
  range,
  intent,
  calibration,
  verify: verifyResult ? { exitCode: verifyResult.exitCode, outDir: verifyResult.outDir } : "not_run",
};

if (JSON_OUT) console.log(JSON.stringify(summary, null, 2));
else {
  console.log(`[compile] spec  ${OUT}  hash=${hash}`);
  if (calibration) {
    const d = calibration.duration === "kept" ? "" : `，时长 ${calibration.duration.from}→${calibration.duration.to}s`;
    console.log(
      `[compile] 难度标定  老手 ${calibration.before}s → ${calibration.after}s（${calibration.rounds} 轮，ease=${calibration.ease}${d}，带 90–200s）`
    );
  }
  console.log(`[compile] html  ${HTML}  ${(summary.htmlBytes / 1024).toFixed(1)} KB（单文件，双击可玩）`);
  console.log(`[compile] verify ${verifyResult ? (verifyResult.exitCode === 0 ? "PASS" : "FAIL") : "not_run（加 --verify 才跑）"}`);
}

process.exit(verifyResult && verifyResult.exitCode !== 0 ? 1 : 0);
