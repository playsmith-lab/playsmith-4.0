#!/usr/bin/env node
/**
 * 物理 / 模拟不变量冒烟测试（npm run test:physics）
 *
 * 只用 lib/arena-runtime.mjs 的公开接口，不碰前端、不碰 vendor、不改运行时。
 * 断言五条：
 *   1. 三画像 × 三种子全部能跑完，不抛异常
 *   2. 所有数值字段是有限数（无 NaN / Infinity）
 *   3. hpCurve 单调不回升（只掉血，不回血）
 *   4. 每局至少一次击杀（碰撞与命中链路真的通）
 *   5. 同种子同画像指纹一致（物理步进确定性）
 *
 * 退出码：0 全过；1 有断言失败。
 */
import { briefToSpec, compile, runGame, personas, seedList } from "../skills/playsmith-3.0/lib/arena-runtime.mjs";

const brief = process.env.PS_BRIEF ?? "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟";
const spec = compile(briefToSpec(brief, {}));
const checks = [];
const add = (ok, code, msg) => checks.push({ ok, code, msg });

let runs = 0;
for (const persona of personas()) {
  for (const seed of seedList(42, 3)) {
    let run;
    try {
      run = runGame(spec, persona, seed);
    } catch (e) {
      add(false, "RUN", `${persona}/${seed} 抛异常：${e?.message ?? e}`);
      continue;
    }
    runs += 1;
    const nums = [run.time, run.kills, run.wave, run.accuracy, run.hits, run.shots];
    add(nums.every((n) => Number.isFinite(n)), "FINITE", `${persona}/${seed} 数值含 NaN 或 Infinity`);
    const curve = Array.isArray(run.hpCurve) ? run.hpCurve : [];
    let rise = 0;
    for (let i = 1; i < curve.length; i += 1) if (curve[i] > curve[i - 1] + 1e-9) rise += 1;
    add(rise === 0, "HP-MONOTONIC", `${persona}/${seed} hpCurve 回升 ${rise} 次`);
    add(run.kills > 0, "KILLS", `${persona}/${seed} 零击杀，碰撞/命中链路可能断了`);
    const again = runGame(spec, persona, seed);
    add(again.hash === run.hash, "DETERMINISM", `${persona}/${seed} 同参两次指纹不一致 ${run.hash} vs ${again.hash}`);
  }
}

const bad = checks.filter((c) => !c.ok);
console.log(`[PHYSICS] ${runs} 局 · 断言 ${checks.length} 条 · 失败 ${bad.length} 条`);
for (const c of bad) console.log(`  FAIL ${c.code}: ${c.msg}`);
console.log(bad.length === 0 ? "[PHYSICS] PASS：物理与命中链路不变量全部成立" : "[PHYSICS] FAIL：见上");
process.exit(bad.length === 0 ? 0 : 1);
