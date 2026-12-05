#!/usr/bin/env node
/**
 * Ten injected failures, ten automatic repairs. Every repair changes exactly
 * one numeric variable per round, reruns the full gate set, and stops after
 * two rounds. The output is the evidence file, not a claim in a page.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileBrief } from "../lib/td-brief.mjs";
import { runTdGates } from "../lib/td-gates.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "briefs", "td");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();

const cases = [
  { file: files[0], inject: { energy: 0 } },
  { file: files[2], inject: { energy: 0 } },
  { file: files[4], inject: { energy: 10 } },
  { file: files[6], inject: { energy: 0, lives: 1 } },
  { file: files[8], inject: { energy: 0 } },
  { file: files[10], inject: { energy: 10 } },
  { file: files[12], inject: { energy: 0, lives: 1 } },
  { file: files[14], inject: { energy: 0 } },
  { file: files[16], inject: { energy: 10 } },
  { file: files[18], inject: { energy: 0, lives: 1 } },
];

const passCount = (r) => r.gates.filter((g) => g.pass).length;

function candidates(spec, gateId) {
  const out = [];
  if (["build", "economy", "deadlock"].includes(gateId)) {
    out.push({ variable: "economy.start", to: Math.min(360, Math.max(80, spec.economy.start + 80)) });
    out.push({ variable: "economy.start", to: Math.min(360, Math.max(160, spec.economy.start + 160)) });
    out.push({ variable: "economy.lives", to: Math.min(30, spec.economy.lives + 8) });
  }
  if (["deadlock", "economy"].includes(gateId)) {
    out.push({ variable: "towers.pulse.damage", to: Math.min(60, spec.towers.pulse.damage + 6) });
  }
  return out.filter((c) => c.to !== spec.economy.start && c.to !== spec.economy.lives);
}

function apply(spec, cand) {
  const s = JSON.parse(JSON.stringify(spec));
  if (cand.variable === "economy.start") s.economy.start = cand.to;
  if (cand.variable === "economy.lives") s.economy.lives = cand.to;
  if (cand.variable === "towers.pulse.damage") s.towers.pulse.damage = cand.to;
  return s;
}

const results = [];
for (const c of cases) {
  const brief = JSON.parse(fs.readFileSync(path.join(dir, c.file), "utf8"));
  const { spec } = compileBrief(brief);
  if (c.inject.energy != null) spec.economy.start = c.inject.energy;
  if (c.inject.lives != null) spec.economy.lives = c.inject.lives;

  const before = runTdGates(spec);
  let current = spec;
  let result = before;
  const rounds = [];

  for (let i = 0; i < 2 && !result.ok; i++) {
    const failing = result.gates.find((g) => !g.pass);
    let accepted = null;
    for (const cand of candidates(current, failing.id)) {
      const trial = apply(current, cand);
      const r = runTdGates(trial);
      if (passCount(r) > passCount(result)) {
        accepted = { ...cand, spec: trial, result: r };
        break;
      }
    }
    if (!accepted) break;
    rounds.push({
      round: i + 1,
      gate: failing.id,
      variable: accepted.variable,
      from: accepted.variable === "economy.start" ? current.economy.start : accepted.variable === "economy.lives" ? current.economy.lives : current.towers.pulse.damage,
      to: accepted.to,
      gatesBefore: passCount(result),
      gatesAfter: passCount(accepted.result),
    });
    current = accepted.spec;
    result = accepted.result;
  }

  results.push({
    brief: c.file,
    injected: c.inject,
    beforeOk: before.ok,
    beforeGates: Object.fromEntries(before.gates.map((g) => [g.id, g.pass])),
    afterOk: result.ok,
    rounds,
  });
}

const fixed = results.filter((r) => r.afterOk).length;
const report = {
  tool: "PLAYSMITH gate doctor · battery",
  version: "4.1-r2",
  cases: results.length,
  fixed,
  failed: results.length - fixed,
  numericOnly: true,
  maxRounds: 2,
  results,
};
const out = path.join(root, "evidence", "gate-doctor-battery.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify({ out: path.relative(root, out), cases: report.cases, fixed: report.fixed, failed: report.failed }, null, 2));
process.exit(report.failed === 0 ? 0 : 2);
