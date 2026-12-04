/**
 * repair-loop.mjs — 有界修复核心（纯离线，零联网，零 npm 依赖）
 *
 * 把 references/loop.md 里“最多四轮、分数不升回滚”的叙述变成可复跑链路：
 *
 *   输入：初始规格 raw0（或由 brief 解析）、每轮局数 runs、最大轮次 maxRounds。
 *   每轮：
 *     1. 三画像 × 种子跑满 runs 局，写成临时 trace.json；
 *     2. 调子进程 scripts/gates.mjs，按 10 条 arena 判据取逐项结论；
 *     3. 取第一个 FAIL 闸门，从该闸门的参数补丁菜单里选一处有界补丁
 *        （一次只动一个参数族，幅度有上下限，记录假设与前后数值）；
 *     4. 重跑；按连续分数 score = passCount*100 - bandDistance - 20*其它FAIL
 *        判断：score 上升才保留，否则回滚到上一版。
 *
 * 纪律边界：
 *   - 不改 gates.mjs、不删种子、不放宽阈值；修复只动规格参数；
 *   - 补丁越界值由编译器 clamp，本文件只在有界区间内取步长；
 *   - 判分信号全部来自 gates.mjs 的逐项结论，不在本文件复制判据逻辑。
 *
 * Node ≥18。
 */
import { mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { spawnSync } from "node:child_process";
import {
  personas,
  seedList,
  briefToSpec,
  compile,
  specHash,
  runGame,
  rangeCheck,
  intentCheck,
  max1sDamageOne,
} from "./arena-runtime.mjs";

const here = dirname(fileURLToPath(import.meta.url));
const GATES = resolve(here, "..", "scripts", "gates.mjs");

/* -------------------------------------------------------------------------- */
/* 基础工具                                                                    */
/* -------------------------------------------------------------------------- */

function deepClone(v) {
  return JSON.parse(JSON.stringify(v));
}

const clamp = (v, lo, hi) => Math.min(hi, Math.max(lo, v));
const round1 = (v) => Math.round(v * 10) / 10;

/** 有界区间：键对应补丁菜单里可调的参数。 */
const BOUNDS = {
  hp: [30, 400],
  iframe: [0.1, 1.2],
  duration: [30, 300],
  weaponDamage: [2, 40],
  weaponRate: [2, 24],
  enemyDmg: [2, 20],
  waveCount: [2, 30],
  waveGap: [0.15, 2],
};

function setPath(obj, path, value) {
  const parts = path.split(".");
  let cur = obj;
  for (let i = 0; i < parts.length - 1; i += 1) cur = cur[parts[i]];
  cur[parts[parts.length - 1]] = value;
}

/* -------------------------------------------------------------------------- */
/* 试玩网格（与 scripts/runner.mjs 同一组字段口径，不回写运行时规格）            */
/* -------------------------------------------------------------------------- */

function classifySoftlock(run, duration) {
  if (!run || (run.steps ?? 0) === 0) return true;
  if (run.status === "running" && run.time >= duration + 4) return true;
  return run.time > duration + 4;
}

function playGrid(spec, seeds, maxRuns) {
  const duration = spec.meta?.duration ?? 150;
  const rows = [];
  for (const persona of personas()) {
    for (const seed of seeds) {
      if (rows.length >= maxRuns) break;
      const rec = { persona, seed, errors: [], softlock: false, max1sDamage: 0 };
      try {
        const r = runGame(spec, persona, seed, { maxTime: duration + 5 });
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
  return rows;
}

function buildTrace({ brief, spec, seeds, runs, baseSeed, runsTarget, range, intent }) {
  // gates.mjs 闸门 01 读顶层 spec.genre；运行时规格把 genre 放在 meta.genre，
  // 这里在 trace 层补一个镜像字段，不回写运行时规格本身。
  const traceSpec = { ...spec, genre: spec.meta?.genre };
  return {
    tool: "PLAYSMITH repair-loop",
    version: "3.0.0",
    createdAt: new Date().toISOString(),
    brief,
    specHash: specHash(spec),
    spec: traceSpec,
    range,
    intent,
    personas: personas(),
    seeds,
    seed: baseSeed,
    runsTarget,
    runs,
  };
}

/* -------------------------------------------------------------------------- */
/* gates.mjs 结论解析（只读 verdict.md，不复制判据）                            */
/* -------------------------------------------------------------------------- */

function parseVerdict(verdictPath) {
  const gates = [];
  let pass = 0, fail = 0, skip = 0;
  let md = "";
  try {
    md = readFileSync(verdictPath, "utf8");
  } catch {
    return { gates, pass, fail, skip, parseError: "verdict.md 未生成" };
  }
  for (const line of md.split(/\r?\n/)) {
    if (!line.startsWith("|")) continue;
    const cells = line.split("|").map((c) => c.trim());
    // 形如 ["", "07", "难度带内", "FAIL", "证据", ""]
    if (cells.length < 5 || !/^\d{1,2}$/.test(cells[1])) continue;
    const n = Number(cells[1]);
    const name = cells[2];
    const verdict = cells[3];
    const evidence = cells[4] ?? "";
    gates.push({ n, name, verdict, evidence });
    if (verdict === "PASS") pass += 1;
    else if (verdict === "FAIL") fail += 1;
    else if (verdict === "SKIP") skip += 1;
  }
  return { gates, pass, fail, skip };
}

/* -------------------------------------------------------------------------- */
/* 连续分数（接受信号）                                                         */
/* -------------------------------------------------------------------------- */

/**
 * 难度带距离带（连续信号口径，不是 gates.mjs 的 PASS/FAIL 判据）：
 * 老手平均存活低于 60s 记 (60 - avgVet)，高于 300s 记 (avgVet - 300)，带内为 0。
 * 距离越大越差；无老手样本时不记距离。
 */
const BAND_LO = 60;
const BAND_HI = 300;

function avgVeteran(runs) {
  const vet = runs.filter((r) => r.persona === "veteran" || r.persona === "老手");
  if (vet.length === 0) return null;
  return vet.reduce((a, r) => a + (r.time ?? 0), 0) / vet.length;
}

function bandDistance(avgVet) {
  if (!Number.isFinite(avgVet)) return 0;
  if (avgVet < BAND_LO) return BAND_LO - avgVet;
  if (avgVet > BAND_HI) return avgVet - BAND_HI;
  return 0;
}

/**
 * score = passCount*100 - bandDistance - 20*其它闸门FAIL。
 * 07 难度带的罚分走 bandDistance；其余 FAIL 闸门每个记 -20。
 */
function scoreOf(gates, avgVet) {
  const pass = gates.filter((g) => g.verdict === "PASS").length;
  const otherFails = gates.filter((g) => g.verdict === "FAIL" && g.n !== 7).length;
  const distance = bandDistance(avgVet);
  return { pass, otherFails, bandDistance: distance, score: pass * 100 - distance - 20 * otherFails };
}

/* -------------------------------------------------------------------------- */
/* 有界补丁菜单：键 = 闸门编号；条目 = 一处参数族 + 假设 + 改动记录              */
/* -------------------------------------------------------------------------- */

/**
 * 每个 apply(raw) 在候选规格副本上改值，返回改动记录：
 *   [{ path, before, after, note }]
 * 改动幅度与区间都在 BOUNDS 内；编译器负责最终 clamp。
 */
const MENU = {
  /* 07 难度带内：老手被过早压死 → 放宽生存压力（生存族，逐轮换一个杠杆） */
  7: [
    {
      id: "survival-hp",
      assumption: "老手血条偏薄，前期接触伤害就把血线压穿；抬高玩家血量上限，争取活到波次展开。",
      apply(raw) {
        const before = raw.player.hp;
        const after = Math.round(clamp(before * 1.3, ...BOUNDS.hp));
        setPath(raw, "player.hp", after);
        return [{ path: "player.hp", before, after, note: "血量 ×1.30" }];
      },
    },
    {
      id: "survival-enemy-dmg",
      assumption: "敌人接触/弹幕单发伤害过高，掉血速度超过回复与走位空间；统一下调敌人输出（×0.80）。",
      apply(raw) {
        const changes = [];
        for (const [type, e] of Object.entries(raw.enemies ?? {})) {
          if (typeof e.dmg === "number") {
            const before = e.dmg;
            const after = Math.round(clamp(before * 0.8, ...BOUNDS.enemyDmg));
            e.dmg = after;
            changes.push({ path: `enemies.${type}.dmg`, before, after, note: "接触伤害 ×0.80" });
          }
          if (e.fire && typeof e.fire.dmg === "number") {
            const before = e.fire.dmg;
            const after = Math.round(clamp(before * 0.8, ...BOUNDS.enemyDmg));
            e.fire.dmg = after;
            changes.push({ path: `enemies.${type}.fire.dmg`, before, after, note: "弹幕伤害 ×0.80" });
          }
        }
        return changes;
      },
    },
    {
      id: "survival-wave-pressure",
      assumption: "前期刷怪数量密、出场间隔短，老手被围殴；放缓波次密度（数量 ×0.75、间隔 ×1.30），给走位留空间。",
      apply(raw) {
        const changes = [];
        raw.waves.forEach((w, i) => {
          if (typeof w.count === "number") {
            const before = w.count;
            const after = Math.round(clamp(before * 0.75, ...BOUNDS.waveCount));
            w.count = after;
            changes.push({ path: `waves[${i}].count`, before, after, note: "数量 ×0.75" });
          }
          if (typeof w.gap === "number") {
            const before = w.gap;
            const after = round1(clamp(before * 1.3, ...BOUNDS.waveGap));
            w.gap = after;
            changes.push({ path: `waves[${i}].gap`, before, after, note: "间隔 ×1.30" });
          }
        });
        return changes;
      },
    },
    {
      id: "survival-duration-iframe",
      assumption: "单局时长上限压着老手存活时间，受击无敌窗口也偏短；放宽时长上限并拉长受击无敌。",
      apply(raw) {
        const changes = [];
        if (typeof raw.meta?.duration === "number" && raw.meta.duration < 100) {
          const before = raw.meta.duration;
          const after = Math.round(clamp(150, ...BOUNDS.duration));
          raw.meta.duration = after;
          changes.push({ path: "meta.duration", before, after, note: "时长上限 → 150s" });
        }
        if (typeof raw.player?.iframe === "number") {
          const before = raw.player.iframe;
          const after = round1(clamp(before * 1.25, ...BOUNDS.iframe));
          raw.player.iframe = after;
          changes.push({ path: "player.iframe", before, after, note: "无敌时间 ×1.25" });
        }
        return changes;
      },
    },
  ],

  /* 09 TTK 与命中率：命中率出带 → 按偏低/偏高分别调武器族 */
  9: [
    {
      id: "weapon-rate",
      assumption: "命中率偏低是火力空档太长、目标脱战；提高射速让弹道覆盖更密。",
      apply(raw) {
        const before = raw.player.weapon.rate;
        const after = round1(clamp(before * 1.15, ...BOUNDS.weaponRate));
        setPath(raw, "player.weapon.rate", after);
        return [{ path: "player.weapon.rate", before, after, note: "射速 ×1.15" }];
      },
    },
    {
      id: "weapon-damage",
      assumption: "击杀拖沓导致拉距掉命中；抬高单发伤害，缩短 TTK。",
      apply(raw) {
        const before = raw.player.weapon.damage;
        const after = Math.round(clamp(before * 1.2, ...BOUNDS.weaponDamage));
        setPath(raw, "player.weapon.damage", after);
        return [{ path: "player.weapon.damage", before, after, note: "伤害 ×1.20" }];
      },
    },
    {
      id: "weapon-rate-down",
      assumption: "命中率偏高过带，火力过密；降低射速把命中压回带内。",
      apply(raw) {
        const before = raw.player.weapon.rate;
        const after = round1(clamp(before * 0.9, ...BOUNDS.weaponRate));
        setPath(raw, "player.weapon.rate", after);
        return [{ path: "player.weapon.rate", before, after, note: "射速 ×0.90" }];
      },
    },
  ],

  /* 10 一秒爆发公平：瞬时掉血超上限 → 降敌人单发伤害 */
  10: [
    {
      id: "burst-enemy-dmg",
      assumption: "1 秒内集中吃到多段伤害，瞬时掉血超出可反应幅度；下调敌人单发伤害削峰（×0.80）。",
      apply(raw) {
        const changes = [];
        for (const [type, e] of Object.entries(raw.enemies ?? {})) {
          if (typeof e.dmg === "number") {
            const before = e.dmg;
            const after = Math.round(clamp(before * 0.8, ...BOUNDS.enemyDmg));
            e.dmg = after;
            changes.push({ path: `enemies.${type}.dmg`, before, after, note: "接触伤害 ×0.80" });
          }
          if (e.fire && typeof e.fire.dmg === "number") {
            const before = e.fire.dmg;
            const after = Math.round(clamp(before * 0.8, ...BOUNDS.enemyDmg));
            e.fire.dmg = after;
            changes.push({ path: `enemies.${type}.fire.dmg`, before, after, note: "弹幕伤害 ×0.80" });
          }
        }
        return changes;
      },
    },
  ],

  /* 04 核心交互可完成：无击杀 → 抬武器伤害 */
  4: [
    {
      id: "kill-weapon-damage",
      assumption: "打不动怪、零击杀；抬高武器单发伤害，保证主动作能产生击杀反馈。",
      apply(raw) {
        const before = raw.player.weapon.damage;
        const after = Math.round(clamp(before * 1.25, ...BOUNDS.weaponDamage));
        setPath(raw, "player.weapon.damage", after);
        return [{ path: "player.weapon.damage", before, after, note: "伤害 ×1.25" }];
      },
    },
  ],

  /* 08 成长曲线不塌：击杀跟不上波次 → 抬武器伤害 */
  8: [
    {
      id: "curve-weapon-damage",
      assumption: "击杀数落后波次推进；抬高单发伤害，让击杀随波次持续增长。",
      apply(raw) {
        const before = raw.player.weapon.damage;
        const after = Math.round(clamp(before * 1.25, ...BOUNDS.weaponDamage));
        setPath(raw, "player.weapon.damage", after);
        return [{ path: "player.weapon.damage", before, after, note: "伤害 ×1.25" }];
      },
    },
  ],
};

/** 09 菜单按命中率方向选条目：偏低走 0/1，偏高走 2。 */
function pickMenuEntry(gate, menu, cursor, runs) {
  if (gate !== 9) return menu[cursor % menu.length];
  const acc = runs.length ? runs.reduce((a, r) => a + (r.accuracy ?? 0), 0) / runs.length : 0.5;
  const idx = acc > 0.75 ? 2 : cursor % 2;
  return menu[idx];
}

/* -------------------------------------------------------------------------- */
/* 单轮评估                                                                    */
/* -------------------------------------------------------------------------- */

function evaluate({ raw, brief, seeds, runsTarget, workDir, tag, baseSeed, range, intent }) {
  const spec = compile(raw);
  const runs = playGrid(spec, seeds, runsTarget);
  const trace = buildTrace({ brief, spec, seeds, runs, baseSeed, runsTarget, range, intent });

  mkdirSync(workDir, { recursive: true });
  const tracePath = resolve(workDir, `repair-trace-${tag}.json`);
  const verdictPath = resolve(workDir, `repair-verdict-${tag}.md`);
  writeFileSync(tracePath, JSON.stringify(trace, null, 2) + "\n", "utf8");

  const res = spawnSync(
    process.execPath,
    [GATES, "--trace", tracePath, "--out", verdictPath],
    { stdio: ["ignore", "ignore", "inherit"] },
  );
  const verdict = parseVerdict(verdictPath);
  const avgVet = avgVeteran(runs);
  const sc = scoreOf(verdict.gates, avgVet);

  return {
    spec,
    specHash: specHash(spec),
    trace,
    runs,
    tracePath,
    verdictPath,
    gates: verdict.gates,
    pass: sc.pass,
    fail: verdict.fail,
    skip: verdict.skip,
    avgVet,
    bandDistance: sc.bandDistance,
    otherFails: sc.otherFails,
    score: sc.score,
    exitCode: res.status ?? 1,
  };
}

function summarize(ev) {
  return {
    specHash: ev.specHash,
    pass: ev.pass,
    fail: ev.fail,
    skip: ev.skip,
    avgVet: ev.avgVet,
    bandDistance: ev.bandDistance,
    score: ev.score,
    runs: ev.runs.length,
    gates: ev.gates.map((g) => ({ n: g.n, name: g.name, verdict: g.verdict, evidence: g.evidence })),
    tracePath: ev.tracePath,
    verdictPath: ev.verdictPath,
  };
}

/* -------------------------------------------------------------------------- */
/* 主链路                                                                      */
/* -------------------------------------------------------------------------- */

/**
 * 跑有界修复闭环。
 *
 * @param {object}   opts
 * @param {string}   [opts.brief]      一句话需求；与 raw0 二选一。
 * @param {object}   [opts.raw0]       初始原始规格（未编译）；不传则由 brief 解析。
 * @param {number}   [opts.runs=27]    每轮局数。
 * @param {number}   [opts.maxRounds=4] 最大修复轮次。
 * @param {number}   [opts.baseSeed=42] 验收种子基准。
 * @param {string}   [opts.outDir="."] 临时 trace / verdict 落盘目录。
 * @returns {object} 基线、逐轮记录、最终规格与是否过闸。
 */
export function runRepairLoop(opts = {}) {
  const {
    brief = "",
    raw0 = null,
    runs: runsTarget = 27,
    maxRounds = 4,
    baseSeed = 42,
    outDir = ".",
  } = opts;

  mkdirSync(outDir, { recursive: true });
  const seeds = seedList(baseSeed, Math.ceil(runsTarget / personas().length));

  let raw = raw0 ? deepClone(raw0) : briefToSpec(brief, {});
  const range = brief ? rangeCheck(brief) : null;
  const intent = brief ? intentCheck(compile(raw), brief) : null;

  const baseline = evaluate({ raw, brief, seeds, runsTarget, workDir: outDir, tag: "R0", baseSeed, range, intent });

  const rounds = [];
  const cursorByGate = {};
  let acceptedRaw = deepClone(raw);
  let best = baseline;

  for (let r = 1; r <= maxRounds; r += 1) {
    if (best.fail === 0 && best.skip === 0) break;

    const failGates = best.gates.filter((g) => g.verdict === "FAIL").map((g) => g.n);
    const gate = failGates[0];
    const menu = gate != null ? MENU[gate] : null;
    const cursor = cursorByGate[gate] ?? 0;
    const entry = menu ? pickMenuEntry(gate, menu, cursor, best.runs) : null;

    const metric = (ev) => ({
      pass: ev.pass,
      avgVet: ev.avgVet,
      bandDistance: ev.bandDistance,
      score: ev.score,
      fail: ev.fail,
    });

    if (!entry) {
      rounds.push({
        round: r,
        gate,
        gateName: best.gates.find((g) => g.n === gate)?.name ?? "",
        status: "NO_PATCH",
        assumption: "该闸门没有可安全调整的规格参数族，留人工判断；不硬凑补丁。",
        family: null,
        changes: [],
        beforeHash: best.specHash,
        afterHash: best.specHash,
        before: metric(best),
        after: metric(best),
        failGatesBefore: failGates,
        note: "无可调参数族，本轮不改动。",
      });
      cursorByGate[gate] = cursor + 1;
      continue;
    }

    const candidateRaw = deepClone(acceptedRaw);
    let changes;
    try {
      changes = entry.apply(candidateRaw);
    } catch (e) {
      rounds.push({
        round: r,
        gate,
        gateName: best.gates.find((g) => g.n === gate)?.name ?? "",
        status: "PATCH_ERROR",
        assumption: entry.assumption,
        family: entry.id,
        changes: [],
        beforeHash: best.specHash,
        afterHash: best.specHash,
        before: metric(best),
        after: metric(best),
        failGatesBefore: failGates,
        note: `补丁应用异常：${e?.message ?? String(e)}；回滚。`,
      });
      cursorByGate[gate] = cursor + 1;
      continue;
    }

    const after = evaluate({ raw: candidateRaw, brief, seeds, runsTarget, workDir: outDir, tag: `R${r}`, baseSeed, range, intent });
    const improved = after.score > best.score;

    const record = {
      round: r,
      gate,
      gateName: best.gates.find((g) => g.n === gate)?.name ?? "",
      assumption: entry.assumption,
      family: entry.id,
      changes,
      beforeHash: best.specHash,
      afterHash: after.specHash,
      before: metric(best),
      after: metric(after),
      failGatesBefore: failGates,
      gates: after.gates.map((g) => ({ n: g.n, name: g.name, verdict: g.verdict, evidence: g.evidence })),
      status: improved ? "ACCEPTED" : "ROLLED_BACK",
      tracePath: after.tracePath,
      verdictPath: after.verdictPath,
      note: improved ? "连续分数上升，保留补丁。" : "连续分数未升，回滚到上一版规格。",
    };
    rounds.push(record);

    if (improved) {
      acceptedRaw = candidateRaw;
      best = after;
    }
    cursorByGate[gate] = cursor + 1;
  }

  const final = evaluate({ raw: acceptedRaw, brief, seeds, runsTarget, workDir: outDir, tag: "FINAL", baseSeed, range, intent });
  const accepted = final.fail === 0 && final.skip === 0;

  return {
    schema: "playsmith.repair-loop/1",
    brief,
    baseSeed,
    runsTarget,
    seeds,
    baseline: summarize(baseline),
    rounds,
    final: summarize(final),
    finalRaw: acceptedRaw,
    accepted,
  };
}
