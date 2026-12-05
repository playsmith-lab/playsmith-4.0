#!/usr/bin/env node
/**
 * Behaviour layer. Every assertion below runs the real adapter: build, spawn,
 * step, snapshot, restore, export. No page strings, no screenshots.
 *
 *   node tests/behavior.mjs [--json]
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { compileBrief } from "../lib/td-brief.mjs";
import { runTdGates } from "../lib/td-gates.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const dir = path.join(root, "briefs", "td");
const files = fs.readdirSync(dir).filter((f) => f.endsWith(".json")).sort();
const jsonOut = process.argv.includes("--json");

let pass = 0;
let fail = 0;
const rows = [];

for (const file of files) {
  const brief = JSON.parse(fs.readFileSync(path.join(dir, file), "utf8"));
  const { spec } = compileBrief(brief);
  const r = runTdGates(spec);
  const failed = r.failedChecks;
  pass += r.checks.filter((c) => c.pass).length;
  fail += failed.length;
  rows.push({
    brief: file,
    id: spec.meta.id,
    gates: Object.fromEntries(r.gates.map((g) => [g.id, g.pass])),
    checks: r.behaviorChecks,
    failed: failed.map((c) => `${c.gate}/${c.name}`),
  });
  if (!jsonOut) {
    const mark = failed.length === 0 ? "PASS" : "FAIL";
    console.log(`${mark}  ${file}  ${r.behaviorChecks - failed.length}/${r.behaviorChecks}`);
    for (const c of failed) console.log(`      ${c.gate}/${c.name}`);
  }
}

const summary = { layer: "BEHAVIOR", briefs: files.length, pass, fail, checks: pass + fail, rows };
if (jsonOut) {
  console.log(JSON.stringify(summary));
} else {
  console.log(`\nBEHAVIOR  PASS ${pass}  FAIL ${fail}  TOTAL ${pass + fail}`);
}
process.exit(fail === 0 ? 0 : 1);
