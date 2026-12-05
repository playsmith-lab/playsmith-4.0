#!/usr/bin/env node
/**
 * PLAYSMITH · conductor (4.1-r2)
 *
 * One entry point for the second genre, so a judge does not have to click
 * through a page to see whether the claim holds:
 *
 *   node tools/conductor.mjs compile --brief briefs/td/01-echo-defense.json --out dist/td/01.html
 *   node tools/conductor.mjs verify  --briefs briefs/td --out evidence/conductor-verify.json
 *   node tools/conductor.mjs doctor  --brief briefs/td/07-night-watch.json --rounds 2 --out evidence/gate-doctor-auto.json
 *
 * Design rule: the conductor may change numbers only. It never edits code,
 * never adds a gate, never raises a bound, never ships a failing spec.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { compileBrief } from "../lib/td-brief.mjs";
import { runTdGates } from "../lib/td-gates.mjs";
import { renderSingleFile } from "../lib/td-export.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const args = process.argv.slice(2);
const cmd = args[0] || "help";
const opt = (name, fallback) => {
  const i = args.indexOf(`--${name}`);
  return i >= 0 && args[i + 1] ? args[i + 1] : fallback;
};
const flag = (name) => args.includes(`--${name}`);
const readJson = (p) => JSON.parse(fs.readFileSync(p, "utf8"));
const rel = (p) => path.relative(root, p).split(path.sep).join("/");

function saveJson(file, data) {
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, JSON.stringify(data, null, 2), "utf8");
}

function loadBrief(file) {
  if (!file) throw new Error("missing --brief");
  const b = readJson(path.resolve(root, file));
  const { spec, notes } = compileBrief(b);
  return { brief: b, spec, notes };
}

function compileCommand() {
  const { spec, notes } = loadBrief(opt("brief"));
  const result = runTdGates(spec);
  const out = opt("out", `dist/td/${spec.meta.id}.html`);
  const outFile = path.resolve(root, out);
  fs.mkdirSync(path.dirname(outFile), { recursive: true });
  fs.writeFileSync(outFile, renderSingleFile(spec), "utf8");
  saveJson(outFile.replace(/\.html$/, ".json"), spec);
  console.log(
    JSON.stringify(
      {
        command: "compile",
        out: rel(outFile),
        spec: rel(outFile.replace(/\.html$/, ".json")),
        genre: spec.meta.genre,
        id: spec.meta.id,
        title: spec.meta.title,
        seed: spec.meta.seed,
        waves: spec.waves.length,
        gates: result.gates,
        behaviorChecks: result.behaviorChecks,
        ok: result.ok,
        notes,
      },
      null,
      2,
    ),
  );
  process.exit(result.ok ? 0 : 2);
}

function verifyCommand() {
  const dir = path.resolve(root, opt("briefs", "briefs/td"));
  const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
  const started = Date.now();
  const results = [];
  for (const file of files) {
    const t0 = Date.now();
    const brief = readJson(path.join(dir, file));
    const { spec } = compileBrief(brief);
    const r = runTdGates(spec);
    results.push({
      brief: file,
      id: spec.meta.id,
      title: spec.meta.title,
      seed: spec.meta.seed,
      waves: spec.waves.length,
      ok: r.ok,
      gates: Object.fromEntries(r.gates.map((g) => [g.id, g.pass])),
      failed: r.failedChecks.map((c) => `${c.gate}/${c.name}`),
      checks: r.behaviorChecks,
      ms: Date.now() - t0,
    });
  }
  const passed = results.filter((r) => r.ok).length;
  const summary = {
    tool: "PLAYSMITH conductor",
    version: "4.1-r2",
    genre: "tower-defense",
    briefs: files.length,
    passed,
    failed: files.length - passed,
    passRate: files.length ? Math.round((passed / files.length) * 1000) / 10 : 0,
    behaviorChecks: results.reduce((n, r) => n + r.checks, 0),
    gates: Object.fromEntries(
      ["path", "build", "economy", "deadlock", "determinism", "export"].map((id) => [
        id,
        results.filter((r) => r.gates[id]).length,
      ]),
    ),
    totalMs: Date.now() - started,
    results,
  };
  const out = path.resolve(root, opt("out", "evidence/conductor-verify.json"));
  saveJson(out, summary);
  console.log(JSON.stringify({ out: rel(out), ...summary, results: undefined }, null, 2));
  process.exit(summary.failed === 0 ? 0 : 2);
}

function gatePassCount(result) {
  return result.gates.filter((g) => g.pass).length;
}

function candidatesFor(gateId, spec) {
  const minWaveHp = Math.min(...spec.waves.map((w) => w.hp));
  const maxWaveHp = Math.max(...spec.waves.map((w) => w.hp));
  const pulseDmg = spec.towers.pulse.damage;
  const list = [];
  if (["build", "economy", "deadlock"].includes(gateId)) {
    list.push({ variable: "economy.start", from: spec.economy.start, to: Math.min(360, spec.economy.start + 80) });
    list.push({ variable: "economy.start", from: spec.economy.start, to: Math.min(360, spec.economy.start + 160) });
    list.push({ variable: "economy.lives", from: spec.economy.lives, to: Math.min(30, spec.economy.lives + 6) });
  }
  if (["deadlock", "economy"].includes(gateId)) {
    list.push({ variable: "waves[].hp", from: maxWaveHp, to: Math.max(0.5, maxWaveHp - 0.25) });
    list.push({ variable: "towers.pulse.damage", from: pulseDmg, to: Math.min(60, pulseDmg + 5) });
  }
  return list.filter((c) => c.to !== c.from);
}

function applyCandidate(spec, candidate) {
  const s = JSON.parse(JSON.stringify(spec));
  if (candidate.variable === "economy.start") s.economy.start = candidate.to;
  if (candidate.variable === "economy.lives") s.economy.lives = candidate.to;
  if (candidate.variable === "waves[].hp") s.waves = s.waves.map((w) => ({ ...w, hp: Math.max(0.5, w.hp - 0.25) }));
  if (candidate.variable === "towers.pulse.damage") s.towers.pulse.damage = candidate.to;
  return s;
}

function doctorCommand() {
  const loaded = loadBrief(opt("brief"));
  let spec = loaded.spec;
  if (flag("inject-failure")) {
    spec.economy.start = 0;
    spec.waves = spec.waves.map((w) => ({ ...w, hp: Math.min(4, w.hp + 0.8) }));
  }
  const before = runTdGates(spec);
  const rounds = [];
  let current = spec;
  let currentResult = before;
  const maxRounds = Number(opt("rounds", "2"));

  for (let i = 0; i < maxRounds && !currentResult.ok; i++) {
    const failing = currentResult.gates.find((g) => !g.pass);
    const candidates = candidatesFor(failing.id, current);
    let accepted = null;
    for (const cand of candidates) {
      const trial = applyCandidate(current, cand);
      const r = runTdGates(trial);
      if (gatePassCount(r) > gatePassCount(currentResult)) {
        accepted = { ...cand, after: gatePassCount(r), spec: trial, result: r };
        break;
      }
    }
    if (!accepted) {
      rounds.push({ round: i + 1, gate: failing.id, accepted: false, tried: candidates.length });
      break;
    }
    rounds.push({
      round: i + 1,
      gate: failing.id,
      accepted: true,
      variable: accepted.variable,
      from: accepted.from,
      to: accepted.to,
      gatesBefore: gatePassCount(currentResult),
      gatesAfter: accepted.after,
    });
    current = accepted.spec;
    currentResult = accepted.result;
  }

  const out = path.resolve(root, opt("out", "evidence/gate-doctor-auto.json"));
  const report = {
    tool: "PLAYSMITH gate doctor (auto)",
    version: "4.1-r2",
    brief: opt("brief"),
    injectedFailure: flag("inject-failure"),
    before: {
      ok: before.ok,
      gates: Object.fromEntries(before.gates.map((g) => [g.id, g.pass])),
      failed: before.failedChecks.map((c) => `${c.gate}/${c.name}`),
    },
    after: {
      ok: currentResult.ok,
      gates: Object.fromEntries(currentResult.gates.map((g) => [g.id, g.pass])),
      failed: currentResult.failedChecks.map((c) => `${c.gate}/${c.name}`),
    },
    rounds,
    numericOnly: true,
  };
  saveJson(out, report);
  console.log(JSON.stringify({ out: rel(out), ...report, rounds }, null, 2));
  process.exit(currentResult.ok ? 0 : 2);
}

if (cmd === "compile") compileCommand();
else if (cmd === "verify") verifyCommand();
else if (cmd === "doctor") doctorCommand();
else {
  console.log(`PLAYSMITH conductor 4.1-r2
  compile --brief <file> [--out dist/td/x.html]
  verify  [--briefs briefs/td] [--out evidence/conductor-verify.json]
  doctor  --brief <file> [--rounds 2] [--inject-failure] [--out evidence/gate-doctor-auto.json]`);
}
