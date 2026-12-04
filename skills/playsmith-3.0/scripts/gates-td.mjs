#!/usr/bin/env node
/**
 * gates-td.mjs — 塔防（tower-defense）专属硬闸门
 *
 * 与 references/gates.md 的 arena 十条判据平行：本文件只验塔防模板
 * （默认 examples/templates/towerline.html），不碰平台跳跃 / 弹幕。
 *
 * 零 npm 依赖、不开浏览器：node:vm 抽取模板内联脚本，canvas/DOM 用 stub，
 * 时间步进由本脚本手动固定步长驱动（探针 step(1) = 1 个 DT 帧），结果可复跑。
 *
 * 用法:
 *   node scripts/gates-td.mjs --template examples/templates/towerline.html --out evidence/td-verdict.md
 *   node scripts/gates-td.mjs --out evidence/td-verdict.md --steps 1800
 *
 * 退出码: 全部闸门 PASS 退 0；任一 FAIL / SKIP 退 1。
 */
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, join, resolve, basename, relative } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, "..");

// ---------- 口径常量（与 references/gates-td.md 一一对应，改这里先改文档） ----------
const CFG = {
  autoSteps: 1800,        // 防守局帧数（30s @60fps）
  leakSteps: 4200,        // 逼漏局帧数（70s，路径走完需要约 47s）
  autoSeeds: [1, 7, 24],
  leakSeeds: [1, 7],
  // TD-01 波次推进
  minFinalWave: 2,         // 1800 帧内波次至少推进到第 2 波
  wave2ByTick: 1200,       // 第 2 波必须在 1200 帧（20s）内开出
  maxStretchTicks: 1400,   // 同一 (wave,score,enemies) 格子最长连续停留帧数（卡波上限）
  // TD-02 漏怪扣命
  startLives: 10,
  minDrops: 1,             // 逼漏局里生命必须真的掉过
  // TD-03 经济/成长
  minKills: 5,             // 1800 帧至少击杀数（score/10）
  earnPerKill: 8,          // 模板击杀金币奖励（grep: gold += 8）
  gunCost: 50,             // 炮塔造价（造价下限，霜塔 70）
  ratioBand: [0.1, 5],     // 击杀产出 / 建塔消耗 比值带
  goldCeiling: 800,        // 金币上限（150 起步 + 全波 60 怪 × 8 ≈ 630，留余量）
  // TD-04 防御实体生效
  minTowers: 3,
  minEngaged: 3            // 场上同时出现过的敌人数下限
};

// ---------- vm 桩 ----------
function makeCtx2d() {
  const grad = { addColorStop() {} };
  return new Proxy({}, {
    get(_, k) {
      if (k === "createLinearGradient" || k === "createRadialGradient") return () => grad;
      if (k === "measureText") return () => ({ width: 10 });
      return () => {};
    },
    set() { return true; }
  });
}
function stubEl() {
  return {
    textContent: "", style: {}, onclick: null,
    classList: { add() {}, remove() {} },
    addEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 960, height: 540 }),
    getContext: () => makeCtx2d()
  };
}

function loadProbe(htmlPath) {
  const html = readFileSync(htmlPath, "utf8");
  const m = [...html.matchAll(/<script>([\s\S]*?)<\/script>/g)];
  if (!m.length) throw new Error(`${htmlPath}: 内联 <script> 未找到`);
  const code = m[m.length - 1][1];
  const sandbox = {
    console,
    performance: { now: () => 0 },
    requestAnimationFrame() {},
    addEventListener() {},
    document: { getElementById: () => stubEl() },
    Math, Date, JSON
  };
  sandbox.window = sandbox;
  runInContext(code, createContext(sandbox), { timeout: 8000 });
  if (!sandbox.__PS_PROBE__) throw new Error(`${htmlPath}: 未暴露 __PS_PROBE__`);
  return sandbox.__PS_PROBE__;
}

const finite = (s) => Object.values(s).every((v) => typeof v !== "number" || Number.isFinite(v));

// ---------- 场景 A：自动防守局 ----------
function runAuto(probe, seed, steps) {
  probe.reset(seed);
  const trace = [];
  let wave2Tick = null;
  let prevCell = null, stretch = 0, maxStretch = 0;
  let waveNonDecreasing = true, prevWave = 0;
  let maxEnemies = 0, minGold = Infinity, maxGold = 0;
  let scoreAtMid = null;

  for (let i = 1; i <= steps; i++) {
    const s = probe.step(1);
    if (!finite(s)) throw new Error(`seed ${seed}: 第 ${i} 帧出现非有限数值`);
    trace.push(s);
    if (s.wave >= 2 && wave2Tick === null) wave2Tick = i;
    if (s.wave < prevWave) waveNonDecreasing = false;
    prevWave = s.wave;
    maxEnemies = Math.max(maxEnemies, s.enemies);
    minGold = Math.min(minGold, s.gold);
    maxGold = Math.max(maxGold, s.gold);
    if (i === Math.floor(steps / 2)) scoreAtMid = s.score;
    const cell = `${s.wave}|${s.score}|${s.enemies}`;
    if (cell === prevCell) { stretch++; } else { stretch = 0; prevCell = cell; }
    maxStretch = Math.max(maxStretch, stretch);
  }
  const end = trace[trace.length - 1];
  const kills = Math.round(end.score / 10);
  const earn = kills * CFG.earnPerKill;
  const spend = end.towers * CFG.gunCost;
  const ratio = spend > 0 ? earn / spend : null;
  return {
    seed,
    steps,
    end,
    wave2Tick,
    maxStretch,
    waveNonDecreasing,
    maxEnemies,
    minGold, maxGold,
    kills, earn, spend, ratio,
    scoreAtMid,
    grew: end.score > scoreAtMid,
    livesTrace: trace.map((s) => s.lives),
    livesMin: Math.min(...trace.map((s) => s.lives)),
    livesMax: Math.max(...trace.map((s) => s.lives)),
    livesRestored: trace.some((s, i) => i > 0 && s.lives > trace[i - 1].lives)
  };
}

// ---------- 场景 B：不建塔，逼出漏怪 ----------
function runLeak(probe, seed, steps) {
  probe.reset(seed);
  probe.setInput({ auto: false }); // 关掉自动建塔，让敌人走到终点
  const lives = [];
  for (let i = 1; i <= steps; i++) {
    const s = probe.step(1);
    if (!finite(s)) throw new Error(`leak seed ${seed}: 第 ${i} 帧出现非有限数值`);
    lives.push(s.lives);
  }
  let drops = 0, restored = 0, badDelta = 0;
  const dropEvents = [];
  for (let i = 1; i < lives.length; i++) {
    const d = lives[i] - lives[i - 1];
    if (d < 0) { drops++; if (d !== -1) badDelta++; dropEvents.push({ tick: i, from: lives[i - 1], to: lives[i] }); }
    else if (d > 0) restored++;
  }
  return {
    seed,
    steps,
    end: probe.state(),
    drops, restored, badDelta,
    livesMin: Math.min(...lives),
    livesMax: Math.max(...lives),
    finalLives: lives[lives.length - 1],
    expectedLives: CFG.startLives - drops,
    dropEvents
  };
}

// ---------- 判据 ----------
function judge(autoRuns, leakRuns) {
  const gates = [];

  // TD-01 波次推进
  const t1 = autoRuns.map((r) => ({
    seed: r.seed,
    finalWave: r.end.wave,
    wave2Tick: r.wave2Tick,
    maxStretch: r.maxStretch,
    waveNonDecreasing: r.waveNonDecreasing
  }));
  const t1Pass = autoRuns.every((r) =>
    r.end.wave >= CFG.minFinalWave &&
    r.wave2Tick !== null && r.wave2Tick <= CFG.wave2ByTick &&
    r.maxStretch <= CFG.maxStretchTicks &&
    r.waveNonDecreasing
  );
  gates.push({
    id: "TD-01",
    name: "波次推进（无卡波）",
    verdict: t1Pass ? "PASS" : "FAIL",
    evidence: {
      rule: `最终波次 ≥ ${CFG.minFinalWave}；第 2 波 ≤ ${CFG.wave2ByTick} 帧开出；同格停留 ≤ ${CFG.maxStretchTicks} 帧；波次不倒退`,
      perSeed: t1
    }
  });

  // TD-02 漏怪扣命
  const t2 = leakRuns.map((r) => ({
    seed: r.seed,
    drops: r.drops, restored: r.restored, badDelta: r.badDelta,
    livesMin: r.livesMin, finalLives: r.finalLives, expectedLives: r.expectedLives,
    dropEvents: r.dropEvents.slice(0, 12)
  }));
  const autoLivesOk = autoRuns.every((r) =>
    r.livesMin >= 0 && r.livesMax <= CFG.startLives && !r.livesRestored
  );
  const t2Pass = autoLivesOk && leakRuns.every((r) =>
    r.drops >= CFG.minDrops && r.badDelta === 0 &&
    r.livesMin >= 0 && r.restored === 0 &&
    r.finalLives === r.expectedLives
  );
  gates.push({
    id: "TD-02",
    name: "漏怪扣命（扣得动、有下限、不回血）",
    verdict: t2Pass ? "PASS" : "FAIL",
    evidence: {
      rule: `逼漏局生命至少掉 ${CFG.minDrops} 次；每次只 −1；全程生命 ≥ 0；不回补；终局生命 = ${CFG.startLives} − 漏怪数；防守局生命不超出 [0, ${CFG.startLives}]`,
      autoLives: autoRuns.map((r) => ({ seed: r.seed, min: r.livesMin, max: r.livesMax, restored: r.livesRestored })),
      perSeed: t2
    }
  });

  // TD-03 经济 / 成长曲线
  const t3 = autoRuns.map((r) => ({
    seed: r.seed,
    kills: r.kills, earn: r.earn, spend: r.spend,
    ratio: r.ratio === null ? null : +r.ratio.toFixed(2),
    gold: [r.minGold, r.maxGold],
    scoreAtMid: r.scoreAtMid, scoreAtEnd: r.end.score, grew: r.grew
  }));
  const [lo, hi] = CFG.ratioBand;
  const t3Pass = autoRuns.every((r) =>
    r.kills >= CFG.minKills &&
    r.ratio !== null && r.ratio >= lo && r.ratio <= hi &&
    r.minGold >= 0 && r.maxGold <= CFG.goldCeiling &&
    r.grew
  );
  gates.push({
    id: "TD-03",
    name: "经济 / 成长曲线（不塌、不爆）",
    verdict: t3Pass ? "PASS" : "FAIL",
    evidence: {
      rule: `击杀 ≥ ${CFG.minKills}；产出/造塔消耗 ∈ [${lo}, ${hi}]；金币 ∈ [0, ${CFG.goldCeiling}]；后半程分数高于前半程`,
      perSeed: t3
    }
  });

  // TD-04 防御实体生效
  const t4 = autoRuns.map((r) => ({
    seed: r.seed, towers: r.end.towers, kills: r.kills, maxEnemies: r.maxEnemies
  }));
  const t4Pass = autoRuns.every((r) =>
    r.end.towers >= CFG.minTowers && r.kills >= 1 && r.maxEnemies >= CFG.minEngaged
  );
  gates.push({
    id: "TD-04",
    name: "防御开火生效（塔建得起来、打得中）",
    verdict: t4Pass ? "PASS" : "FAIL",
    evidence: {
      rule: `塔 ≥ ${CFG.minTowers}；击杀 ≥ 1；场上同时敌人 ≥ ${CFG.minEngaged}`,
      perSeed: t4
    }
  });

  return gates;
}

// ---------- 报告渲染 ----------
function renderMd(report) {
  const L = [];
  L.push("# 塔防闸门验收报告 · TD");
  L.push("");
  L.push(`- 模板：\`${report.templateName}\``);
  L.push(`- 防守局：${report.scenarios.auto.steps} 帧 × 种子 ${report.scenarios.auto.seeds.join(", ")}`);
  L.push(`- 逼漏局：${report.scenarios.leak.steps} 帧 × 种子 ${report.scenarios.leak.seeds.join(", ")}`);
  L.push(`- 结果：${report.summary.pass} PASS / ${report.summary.fail} FAIL / ${report.summary.skip} SKIP`);
  L.push(`- 判定：${report.summary.allPass ? "交付（塔防闸门全过）" : "拒绝交付（存在未过闸门）"}`);
  L.push("");
  L.push("| # | 闸门 | 结论 | 关键证据 |");
  L.push("| --- | --- | --- | --- |");
  for (const g of report.gates) {
    const bits = g.evidence.perSeed.map((p) => {
      if (p.finalWave !== undefined) return `seed ${p.seed}: 波 ${p.finalWave}（第2波@${p.wave2Tick}帧）卡波上限 ${p.maxStretch}`;
      if (p.drops !== undefined) return `seed ${p.seed}: 漏怪 ${p.drops} 次，生命 ${p.finalLives}/${p.expectedLives}，最低 ${p.livesMin}`;
      if (p.ratio !== undefined) return `seed ${p.seed}: 击杀 ${p.kills}，产出/消耗 ${p.ratio}，金币 [${p.gold[0]},${p.gold[1]}]，分数 ${p.scoreAtMid}→${p.scoreAtEnd}`;
      return `seed ${p.seed}: 塔 ${p.towers}，击杀 ${p.kills}，峰值敌人 ${p.maxEnemies}`;
    });
    L.push(`| ${g.id} | ${g.name} | ${g.verdict} | ${bits.join("；")} |`);
  }
  L.push("");
  L.push("## 覆盖边界");
  L.push("");
  L.push("- 本闸门覆盖：**arena（竞技场，见 references/gates.md）+ tower-defense（塔防，本文件）**。");
  L.push("- 平台跳跃（skyline-run.html）与弹幕（orbit-bullet.html）目前只有行为探针（behavior-probe / behavior-coverage），**没有专属闸门**；任何材料不得声称这两类已过闸门验收。");
  L.push("- 本闸门只证明“不至于没法玩”，不证明“好玩”。");
  L.push("");
  return L.join("\n");
}

// ---------- 主流程 ----------
function parseArgs() {
  const args = process.argv.slice(2);
  const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] ? args[i + 1] : d; };
  return {
    template: get("template", join("examples", "templates", "towerline.html")),
    out: get("out", join("evidence", "td-verdict.md")),
    steps: Number(get("steps", CFG.autoSteps)),
    leakSteps: Number(get("leak-steps", CFG.leakSteps))
  };
}

function resolveTemplate(p) {
  const abs = resolve(p);
  if (existsSync(abs)) return abs;
  const alt = resolve(skillRoot, p);
  if (existsSync(alt)) return alt;
  throw new Error(`模板未找到：${p}`);
}

function main() {
  const args = parseArgs();
  const tplPath = resolveTemplate(args.template);

  const autoRuns = [];
  for (const seed of CFG.autoSeeds) {
    const p1 = loadProbe(tplPath);
    autoRuns.push(runAuto(p1, seed, args.steps));
    // 同种子复现：再跑一次，比对终局指纹
    const p2 = loadProbe(tplPath);
    const once = runAuto(p2, seed, args.steps);
    autoRuns[autoRuns.length - 1].deterministic =
      once.end.hash === autoRuns[autoRuns.length - 1].end.hash;
  }
  const leakRuns = CFG.leakSeeds.map((seed) => runLeak(loadProbe(tplPath), seed, args.leakSteps));

  const gates = judge(autoRuns, leakRuns);
  const summary = {
    pass: gates.filter((g) => g.verdict === "PASS").length,
    fail: gates.filter((g) => g.verdict === "FAIL").length,
    skip: gates.filter((g) => g.verdict === "SKIP").length,
    allPass: gates.every((g) => g.verdict === "PASS")
  };

  const report = {
    tool: "gates-td",
    version: "1.0.0",
    generatedAt: new Date().toISOString(),
    command: `node scripts/gates-td.mjs --template ${args.template} --out ${args.out}`,
    template: relative(skillRoot, tplPath).split("\\").join("/"),
    templateName: basename(tplPath),
    scenarios: {
      auto: { steps: args.steps, seeds: CFG.autoSeeds },
      leak: { steps: args.leakSteps, seeds: CFG.leakSeeds }
    },
    deterministic: autoRuns.map((r) => ({ seed: r.seed, hash: r.end.hash, deterministic: r.deterministic })),
    gates,
    summary
  };

  const outMd = resolve(args.out);
  mkdirSync(dirname(outMd), { recursive: true });
  writeFileSync(outMd, renderMd(report), "utf8");
  const outJson = outMd.replace(/\.md$/, ".json");
  writeFileSync(outJson, JSON.stringify(report, null, 2) + "\n", "utf8");

  console.log(`[GATES-TD] ${summary.pass} PASS / ${summary.fail} FAIL / ${summary.skip} SKIP -> ${outMd}`);
  for (const g of gates) console.log(`${g.verdict} ${g.id} ${g.name}`);
  process.exit(summary.allPass ? 0 : 1);
}

main();
