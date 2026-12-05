#!/usr/bin/env node
/**
 * GATE DOCTOR core test · zero dependencies.
 * Loads the classic browser script in a vm sandbox and runs two traces.
 */
import fs from "node:fs";
import path from "node:path";
import vm from "node:vm";
import process from "node:process";
import { fileURLToPath } from "node:url";

const here = path.dirname(fileURLToPath(import.meta.url));
const root = path.resolve(here);
const code = fs.readFileSync(path.join(root, "doctor.js"), "utf8");
const sandbox = { window: {}, console };
vm.runInNewContext(code, sandbox);
const doctor = sandbox.window.GateDoctor;

let failures = 0;
const ok = (msg) => console.log(`PASS  ${msg}`);
const bad = (msg) => { failures++; console.log(`FAIL  ${msg}`); };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

assert(doctor && typeof doctor.diagnose === "function", "doctor exposes diagnose()");
assert(doctor && doctor.version === "1.0.0", "doctor version 1.0.0");

const good = JSON.parse(fs.readFileSync(path.join(root, "fixtures", "trace-100.json"), "utf8"));
const failed = JSON.parse(fs.readFileSync(path.join(root, "fixtures", "trace-fail.json"), "utf8"));

const dg = doctor.diagnose(good);
assert(dg.score === 100, "100 trace: score 100");
assert(dg.passed === 10 && dg.total === 10, "100 trace: 10/10 gates");
assert(dg.verdict === "SHIP", "100 trace: verdict SHIP");
assert(dg.diagnoses.length === 0, "100 trace: no diagnosis");
assert(dg.markdown.includes("10 项闸门全绿"), "100 trace: markdown says all green");
assert(dg.evidence.totalRuns === 9, "100 trace: evidence 9 runs");
assert(dg.evidence.seeds.length === 3, "100 trace: 3 seeds");

const df = doctor.diagnose(failed);
assert(df.score === 62, "fail trace: score 62");
assert(df.passed === 6, "fail trace: 6/10 gates");
assert(df.verdict === "STOP & FIX", "fail trace: verdict STOP & FIX");
assert(df.diagnoses.length === 4, "fail trace: 4 diagnoses");
assert(df.diagnoses.some((d) => d.gate === "band_rookie"), "fail trace: band_rookie diagnosed");
assert(df.diagnoses.some((d) => d.gate === "burst"), "fail trace: burst diagnosed");
assert(df.diagnoses.some((d) => d.gate === "determinism"), "fail trace: determinism diagnosed");
assert(df.diagnoses.some((d) => d.gate === "progression"), "fail trace: progression diagnosed");
assert(df.changes.length >= 4, "fail trace: at least 4 numeric changes");
assert(df.changes.some((c) => c.path === "player.hp"), "fail trace: patch includes player.hp");
assert(df.changes.some((c) => c.path.startsWith("enemies.") && c.path.endsWith(".hp")), "fail trace: patch includes enemy hp");
assert(df.changes.some((c) => c.path.startsWith("enemies.") && c.path.endsWith(".dmg")), "fail trace: patch includes enemy dmg");
assert(df.changes.some((c) => c.path.startsWith("enemies.") && c.path.endsWith(".xp")), "fail trace: patch includes enemy xp");
assert(df.patchedSpec && df.patchedSpec.player.hp > failed.spec.player.hp, "fail trace: patched spec raises player hp");
assert(df.patchedSpec.player.hp !== failed.spec.player.hp, "fail trace: original spec not mutated");
assert(df.markdown.includes("## 失败诊断"), "fail trace: markdown has diagnosis section");
assert(df.markdown.includes("band_rookie"), "fail trace: markdown names band_rookie");
assert(df.markdown.includes("## 候选修正后的 spec"), "fail trace: markdown includes patch");
assert(df.markdown.includes("这不是自动修复"), "fail trace: honesty line present");

const determinism = df.diagnoses.find((d) => d.gate === "determinism");
assert(determinism && determinism.changes.length === 0, "determinism has no numeric patch");
assert(determinism && determinism.confidence.includes("低"), "determinism confidence is low");

let threw = false;
try { doctor.diagnose({ tool: "OTHER", checks: [] }); } catch { threw = true; }
assert(threw, "invalid trace throws");

const applied = doctor.applyChanges(failed.spec, df.changes);
assert(applied !== failed.spec, "applyChanges returns a clone");
assert(applied.player.hp === df.patchedSpec.player.hp, "applyChanges matches patched spec");

console.log(`\n${failures === 0 ? "ALL PASS" : failures + " FAILURE(S)"}`);
process.exit(failures === 0 ? 0 : 1);
