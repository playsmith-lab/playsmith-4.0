#!/usr/bin/env node
/**
 * spec-lint.mjs — 声明式规格静态校验（只读，不编译、不跑局、不联网）
 *
 * 字段口径来自 references/spec-fields.md、scripts/model-bench.mjs 的
 * validateArenaSpec() 与 scripts/spec-scaffold.mjs 的槽位带；合法品类来自
 * SKILL.md 入口决策树（arena / tower-defense / platformer）。本脚本不猜字段名。
 *
 * 两类规格：
 *   - arena：可编译的声明式规格（specVersion/meta/player/enemies/waves...）
 *   - tower-defense / platformer：设计面规格（title/genre/loop/verbs/metrics...）
 *     结构对应仓库根 examples/specs/tower-defense.json；这两类目前没有专属
 *     编译闭环，只做设计面字段校验，不代表已过闸门验收。
 *
 * 用法：
 *   node scripts/spec-lint.mjs                         # 校验本技能 examples/specs/ 全量
 *   node scripts/spec-lint.mjs path/to/spec.json ...   # 校验指定文件
 *   node scripts/spec-lint.mjs --json                  # 机器可读输出
 *   node scripts/spec-lint.mjs --help
 *
 * 退出码：全部 PASS 退 0；任一 FAIL 退 1。JSON 解析失败记 FAIL，不抛未捕获异常。
 * 依赖：Node ≥18，零 npm 依赖。
 */
import { readFileSync, existsSync, readdirSync, statSync } from "node:fs";
import { dirname, resolve, join, extname } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const skillRoot = join(here, "..");
const DEFAULT_DIR = join(skillRoot, "examples", "specs");

const LEGAL_GENRES = ["arena", "tower-defense", "platformer"];

// 量纲带：与 spec-scaffold.mjs SLOTS、既有样例取值对齐；越界由编译器 clamp 或打回。
const BANDS = {
  meta: { duration: [30, 300], power: [0, 1] },
  player: {
    hp: [1, 999], speed: [60, 620], radius: [5, 40], iframe: [0, 3], armor: [0, 999],
    weapon: { damage: [1, 40], rate: [1, 24], speed: [100, 2000], spread: [0, 90], count: [1, 12], pierce: [0, 12], life: [0.1, 5] },
  },
  enemy: { hp: [1, 9999], speed: [30, 300], radius: [5, 60], dmg: [0, 100], xp: [0, 999] },
};

const args = process.argv.slice(2);
const has = (k) => args.includes(`--${k}`);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };

if (has("help")) {
  console.log([
    "spec-lint.mjs — 规格静态校验",
    "",
    "用法：",
    "  node scripts/spec-lint.mjs [文件或目录 ...] [--json] [--help]",
    "",
    "不带路径时校验 examples/specs/ 下全部 .json。",
    "合法品类：arena / tower-defense / platformer。",
    "退出码：全 PASS 为 0，任一 FAIL 为 1。",
  ].join("\n"));
  process.exit(0);
}

function makeChecks() {
  return [];
}

function add(checks, status, code, message) {
  checks.push({ status, code, message });
}

function isObj(v) { return v !== null && typeof v === "object" && !Array.isArray(v); }
function isNum(v) { return typeof v === "number" && Number.isFinite(v); }
function isInt(v) { return Number.isInteger(v); }
function inBand(v, band) { return isNum(v) && v >= band[0] && v <= band[1]; }
function typeName(v) { return Array.isArray(v) ? "array" : v === null ? "null" : typeof v; }

/** 数值带校验：越界 FAIL；类型错 FAIL。返回是否通过。 */
function numCheck(checks, code, label, v, band, { int = false } = {}) {
  if (!isNum(v)) { add(checks, "FAIL", code, `${label} 类型错：${typeName(v)}，应为数值`); return false; }
  if (int && !isInt(v)) { add(checks, "FAIL", code, `${label} 应为整数，实际 ${v}`); return false; }
  if (!inBand(v, band)) { add(checks, "FAIL", code, `${label}=${v} 越界（带 ${band[0]}–${band[1]}）`); return false; }
  add(checks, "PASS", code, `${label}=${v}`);
  return true;
}

/** 字符串非空校验。 */
function strCheck(checks, code, label, v) {
  if (typeof v !== "string" || v.trim() === "") { add(checks, "FAIL", code, `${label} 缺失或为空字符串`); return false; }
  add(checks, "PASS", code, `${label}=${v}`);
  return true;
}

function lintArena(spec, checks) {
  if (spec.specVersion !== "1.0") {
    add(checks, "FAIL", "SPEC-VERSION", `specVersion 应为 "1.0"，实际 ${JSON.stringify(spec.specVersion)}`);
  } else {
    add(checks, "PASS", "SPEC-VERSION", 'specVersion="1.0"');
  }

  const m = spec.meta;
  if (!isObj(m)) {
    add(checks, "FAIL", "META-OBJECT", "meta 缺失或不是对象");
    return;
  }
  for (const k of ["id", "title", "genre", "seed", "duration"]) {
    if (m[k] == null) add(checks, "FAIL", `META-${k.toUpperCase()}`, `meta.${k} 缺失`);
  }
  strCheck(checks, "META-ID", "meta.id", m.id);
  strCheck(checks, "META-TITLE", "meta.title", m.title);
  if (m.genre !== "arena") add(checks, "FAIL", "META-GENRE", `arena 规格 meta.genre 必须为 "arena"，实际 ${JSON.stringify(m.genre)}`);
  if (m.seed != null && !isInt(m.seed)) add(checks, "FAIL", "META-SEED", `meta.seed 应为整数，实际 ${typeName(m.seed)}`);
  else if (m.seed != null) add(checks, "PASS", "META-SEED", `seed=${m.seed}`);
  numCheck(checks, "META-DURATION", "meta.duration", m.duration, BANDS.meta.duration);
  if (m.winOnBoss != null && typeof m.winOnBoss !== "boolean") add(checks, "FAIL", "META-WINBOSS", `meta.winOnBoss 应为布尔，实际 ${typeName(m.winOnBoss)}`);
  if (m.difficulty != null && typeof m.difficulty !== "string") add(checks, "FAIL", "META-DIFFICULTY", `meta.difficulty 应为字符串，实际 ${typeName(m.difficulty)}`);
  if (m.palette != null && typeof m.palette !== "string") add(checks, "FAIL", "META-PALETTE", `meta.palette 应为字符串，实际 ${typeName(m.palette)}`);
  if (m.power != null) numCheck(checks, "META-POWER", "meta.power", m.power, BANDS.meta.power);

  // player
  const p = spec.player;
  if (!isObj(p)) { add(checks, "FAIL", "PLAYER-OBJECT", "player 缺失或不是对象"); return; }
  numCheck(checks, "PLAYER-HP", "player.hp", p.hp, BANDS.player.hp, { int: true });
  numCheck(checks, "PLAYER-SPEED", "player.speed", p.speed, BANDS.player.speed);
  numCheck(checks, "PLAYER-RADIUS", "player.radius", p.radius, BANDS.player.radius);
  if (p.iframe != null) numCheck(checks, "PLAYER-IFRAME", "player.iframe", p.iframe, BANDS.player.iframe);
  if (p.armor != null) numCheck(checks, "PLAYER-ARMOR", "player.armor", p.armor, BANDS.player.armor);

  const w = p.weapon;
  if (!isObj(w)) { add(checks, "FAIL", "WEAPON-OBJECT", "player.weapon 缺失或不是对象"); }
  else {
    strCheck(checks, "WEAPON-NAME", "weapon.name", w.name);
    const wb = BANDS.player.weapon;
    numCheck(checks, "WEAPON-DAMAGE", "weapon.damage", w.damage, wb.damage);
    numCheck(checks, "WEAPON-RATE", "weapon.rate", w.rate, wb.rate);
    numCheck(checks, "WEAPON-SPEED", "weapon.speed", w.speed, wb.speed);
    numCheck(checks, "WEAPON-SPREAD", "weapon.spread", w.spread, wb.spread);
    numCheck(checks, "WEAPON-COUNT", "weapon.count", w.count, wb.count, { int: true });
    numCheck(checks, "WEAPON-PIERCE", "weapon.pierce", w.pierce, wb.pierce, { int: true });
    numCheck(checks, "WEAPON-LIFE", "weapon.life", w.life, wb.life);
  }

  // enemies
  const en = spec.enemies;
  if (!isObj(en) || Object.keys(en).length === 0) {
    add(checks, "FAIL", "ENEMIES-OBJECT", "enemies 缺失、为空或不是对象");
    return;
  }
  const enemyKeys = Object.keys(en);
  for (const [name, e] of Object.entries(en)) {
    const tag = `enemies.${name}`;
    if (!isObj(e)) { add(checks, "FAIL", "ENEMY-OBJECT", `${tag} 不是对象`); continue; }
    numCheck(checks, "ENEMY-HP", `${tag}.hp`, e.hp, BANDS.enemy.hp, { int: true });
    numCheck(checks, "ENEMY-SPEED", `${tag}.speed`, e.speed, BANDS.enemy.speed);
    numCheck(checks, "ENEMY-RADIUS", `${tag}.radius`, e.radius, BANDS.enemy.radius);
    numCheck(checks, "ENEMY-DMG", `${tag}.dmg`, e.dmg, BANDS.enemy.dmg);
    numCheck(checks, "ENEMY-XP", `${tag}.xp`, e.xp, BANDS.enemy.xp);
    if (e.fire != null) {
      if (!isObj(e.fire)) add(checks, "FAIL", "ENEMY-FIRE", `${tag}.fire 不是对象`);
      else {
        if (e.fire.rate != null && !inBand(e.fire.rate, [0.1, 20])) add(checks, "FAIL", "ENEMY-FIRE-RATE", `${tag}.fire.rate=${e.fire.rate} 越界`);
        if (e.fire.speed != null && !inBand(e.fire.speed, [100, 1200])) add(checks, "FAIL", "ENEMY-FIRE-SPEED", `${tag}.fire.speed=${e.fire.speed} 越界`);
        if (e.fire.dmg != null && !inBand(e.fire.dmg, [0, 60])) add(checks, "FAIL", "ENEMY-FIRE-DMG", `${tag}.fire.dmg=${e.fire.dmg} 越界`);
        if (e.fire.count != null && !(isInt(e.fire.count) && e.fire.count >= 1 && e.fire.count <= 12)) add(checks, "FAIL", "ENEMY-FIRE-COUNT", `${tag}.fire.count=${e.fire.count} 非法`);
      }
    }
    if (e.charge != null) {
      if (!isObj(e.charge)) add(checks, "FAIL", "ENEMY-CHARGE", `${tag}.charge 不是对象`);
      else {
        if (e.charge.range != null && !inBand(e.charge.range, [50, 1200])) add(checks, "FAIL", "ENEMY-CHARGE-RANGE", `${tag}.charge.range=${e.charge.range} 越界`);
        if (e.charge.speed != null && !inBand(e.charge.speed, [100, 1200])) add(checks, "FAIL", "ENEMY-CHARGE-SPEED", `${tag}.charge.speed=${e.charge.speed} 越界`);
      }
    }
    if (e.boss != null && typeof e.boss !== "boolean") add(checks, "FAIL", "ENEMY-BOSS", `${tag}.boss 应为布尔，实际 ${typeName(e.boss)}`);
  }

  // waves
  const waves = spec.waves;
  if (!Array.isArray(waves) || waves.length === 0) {
    add(checks, "FAIL", "WAVES-ARRAY", "waves 缺失、为空或不是数组");
    return;
  }
  waves.forEach((w, i) => {
    const tag = `waves[${i}]`;
    if (!isObj(w)) { add(checks, "FAIL", "WAVE-OBJECT", `${tag} 不是对象`); return; }
    if (w.at != null && !(isNum(w.at) && w.at >= 0)) add(checks, "FAIL", "WAVE-AT", `${tag}.at=${w.at} 非法（≥0 秒）`);
    if (w.count != null && !(isInt(w.count) && w.count >= 1)) add(checks, "FAIL", "WAVE-COUNT", `${tag}.count=${w.count} 非法（≥1 整数）`);
    if (!Array.isArray(w.types) || w.types.length === 0) {
      add(checks, "FAIL", "WAVE-TYPES", `${tag}.types 缺失或为空数组`);
    } else {
      for (const t of w.types) {
        if (!enemyKeys.includes(t)) add(checks, "FAIL", "WAVE-TYPE-REF", `${tag} 引用未定义敌人类型: ${JSON.stringify(t)}`);
      }
    }
    if (w.hp != null && !(isNum(w.hp) && w.hp > 0)) add(checks, "FAIL", "WAVE-HP", `${tag}.hp=${w.hp} 非法（>0）`);
    if (w.speed != null && !(isNum(w.speed) && w.speed > 0)) add(checks, "FAIL", "WAVE-SPEED", `${tag}.speed=${w.speed} 非法（>0）`);
    if (w.gap != null && !(isNum(w.gap) && w.gap >= 0)) add(checks, "FAIL", "WAVE-GAP", `${tag}.gap=${w.gap} 非法（≥0 秒）`);
  });
  add(checks, "PASS", "WAVES-COUNT", `waves=${waves.length} 波`);

  // 可选块
  if (spec.economy != null) {
    if (!isObj(spec.economy)) add(checks, "FAIL", "ECONOMY-OBJECT", "economy 不是对象");
    else {
      const ec = spec.economy;
      if (ec.drop != null && !inBand(ec.drop, [0, 1])) add(checks, "FAIL", "ECONOMY-DROP", `economy.drop=${ec.drop} 越界（0–1）`);
      if (ec.magnet != null && !(isNum(ec.magnet) && ec.magnet >= 0)) add(checks, "FAIL", "ECONOMY-MAGNET", `economy.magnet=${ec.magnet} 非法`);
      if (ec.heal != null && !inBand(ec.heal, [0, 1])) add(checks, "FAIL", "ECONOMY-HEAL", `economy.heal=${ec.heal} 越界（0–1）`);
    }
  }
  if (spec.juice != null) {
    if (!isObj(spec.juice)) add(checks, "FAIL", "JUICE-OBJECT", "juice 不是对象");
    else {
      const jc = spec.juice;
      if (jc.shake != null && !(isNum(jc.shake) && jc.shake >= 0)) add(checks, "FAIL", "JUICE-SHAKE", `juice.shake=${jc.shake} 非法`);
      if (jc.hitstop != null && !(isNum(jc.hitstop) && jc.hitstop >= 0)) add(checks, "FAIL", "JUICE-HITSTOP", `juice.hitstop=${jc.hitstop} 非法`);
      if (jc.bloom != null && !inBand(jc.bloom, [0, 1])) add(checks, "FAIL", "JUICE-BLOOM", `juice.bloom=${jc.bloom} 越界（0–1）`);
    }
  }
}

/** 设计面规格（塔防 / 平台跳跃）：字段口径对照仓库根 tower-defense.json。 */
function lintDesign(spec, genre, checks) {
  strCheck(checks, "TITLE", "title", spec.title);
  if (spec.genre !== genre) add(checks, "FAIL", "GENRE-MISMATCH", `顶层 genre=${JSON.stringify(spec.genre)}，与识别品类 ${genre} 不一致`);

  if (!Array.isArray(spec.loop) || spec.loop.length === 0) add(checks, "FAIL", "LOOP", "loop 缺失或为空数组（主循环步骤）");
  else spec.loop.forEach((s, i) => { if (typeof s !== "string" || !s.trim()) add(checks, "FAIL", "LOOP-ITEM", `loop[${i}] 不是非空字符串`); });

  if (!Array.isArray(spec.verbs) || spec.verbs.length === 0) add(checks, "FAIL", "VERBS", "verbs 缺失或为空数组（玩家动作词）");
  else spec.verbs.forEach((s, i) => { if (typeof s !== "string" || !s.trim()) add(checks, "FAIL", "VERB-ITEM", `verbs[${i}] 不是非空字符串`); });

  if (!Array.isArray(spec.metrics) || spec.metrics.length === 0) {
    add(checks, "FAIL", "METRICS", "metrics 缺失或为空数组（可观察指标）");
  } else {
    spec.metrics.forEach((mt, i) => {
      if (!isObj(mt)) { add(checks, "FAIL", "METRIC-OBJECT", `metrics[${i}] 不是对象`); return; }
      for (const k of ["name", "target", "why"]) {
        if (typeof mt[k] !== "string" || !mt[k].trim()) add(checks, "FAIL", `METRIC-${k.toUpperCase()}`, `metrics[${i}].${k} 缺失或为空`);
      }
    });
  }
  if (spec.nonGoals != null && (!Array.isArray(spec.nonGoals) || spec.nonGoals.some((s) => typeof s !== "string"))) {
    add(checks, "FAIL", "NONGOALS", "nonGoals 若非数组则必须是字符串数组");
  }
  if (spec.firstMinute != null && typeof spec.firstMinute !== "string") {
    add(checks, "FAIL", "FIRSTMINUTE", "firstMinute 应为字符串");
  }
}

function lintFile(filePath) {
  const checks = makeChecks();
  const rel = filePath;
  let spec = null;
  if (!existsSync(filePath)) {
    add(checks, "FAIL", "FILE-MISSING", `文件不存在: ${filePath}`);
    return { file: rel, genre: null, pass: false, checks };
  }
  let raw;
  try {
    raw = readFileSync(filePath, "utf8");
    spec = JSON.parse(raw);
  } catch (e) {
    add(checks, "FAIL", "JSON-PARSE", `JSON 解析失败: ${e?.message ?? String(e)}`);
    return { file: rel, genre: null, pass: false, checks };
  }
  if (!isObj(spec)) {
    add(checks, "FAIL", "TOP-OBJECT", "顶层不是 JSON 对象");
    return { file: rel, genre: null, pass: false, checks };
  }

  const genre = spec.meta?.genre ?? spec.genre ?? null;
  if (typeof genre !== "string" || !LEGAL_GENRES.includes(genre)) {
    add(checks, "FAIL", "GENRE-UNKNOWN", `genre=${JSON.stringify(genre)} 不能被识别；合法值: ${LEGAL_GENRES.join(" / ")}`);
    return { file: rel, genre: genre ?? null, pass: false, checks };
  }
  add(checks, "PASS", "GENRE", `genre=${genre} 可识别`);

  if (genre === "arena") lintArena(spec, checks);
  else lintDesign(spec, genre, checks);

  const fail = checks.filter((c) => c.status === "FAIL").length;
  return { file: rel, genre, pass: fail === 0, checks };
}

function collectPaths(inputs) {
  const out = [];
  for (const p of inputs) {
    const abs = resolve(p);
    if (!existsSync(abs)) { out.push({ missing: abs }); continue; }
    if (statSync(abs).isDirectory()) {
      for (const f of readdirSync(abs)) {
        if (extname(f) === ".json") out.push(resolve(abs, f));
      }
    } else {
      out.push(abs);
    }
  }
  return out;
}

const positional = args.filter((a) => !a.startsWith("--"));
const inputs = positional.length ? positional : [DEFAULT_DIR];
const paths = collectPaths(inputs);

const results = paths.map((p) => (p.missing ? { file: p.missing, genre: null, pass: false, checks: [{ status: "FAIL", code: "FILE-MISSING", message: `路径不存在: ${p.missing}` }] } : lintFile(p)));

const passCount = results.filter((r) => r.pass).length;
const failCount = results.length - passCount;
const summary = { files: results.length, pass: passCount, fail: failCount };

if (has("json")) {
  console.log(JSON.stringify({ summary, results }, null, 2));
} else {
  for (const r of results) {
    console.log(`== ${r.file}${r.genre ? ` · ${r.genre}` : ""} ==`);
    for (const c of r.checks) console.log(`${c.status === "PASS" ? "PASS" : "FAIL"} [${c.code}] ${c.message}`);
    console.log(r.pass ? "  结论: PASS" : "  结论: FAIL");
    console.log("");
  }
  console.log(`规格校验: ${passCount} PASS / ${failCount} FAIL（共 ${results.length} 份）`);
}

process.exit(failCount > 0 ? 1 : 0);
