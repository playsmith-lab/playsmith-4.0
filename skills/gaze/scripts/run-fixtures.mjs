#!/usr/bin/env node
/**
 * Score the 40-case fixture set against the GAZE router.
 * Run: node scripts/run-fixtures.mjs
 * Output: fixtures/results.json + a metrics table on stdout.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { scoreCase, CARDS } from "./triage.mjs";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const casesFile = path.resolve(__dirname, "../fixtures/cases.json");
const outFile = path.resolve(__dirname, "../fixtures/results.json");
const { cases } = JSON.parse(fs.readFileSync(casesFile, "utf8"));

const results = cases.map((c) => {
  const r = scoreCase(c);
  return { ...r, expected: c.expected, tier: c.tier || "", source: c.source || "" };
});

const total = results.length;
const correct = results.filter((r) => r.routed === r.expected);
const top2 = results.filter((r) => r.routed === r.expected || (r.runner_up && r.runner_up.id === r.expected));
const unknownCases = results.filter((r) => r.expected === "unknown");
const unknownCorrect = unknownCases.filter((r) => r.routed === "unknown");
const falseRoutes = unknownCases.filter((r) => r.routed !== "unknown");
const misroutes = results.filter((r) => r.routed !== r.expected && r.routed !== "unknown" && r.confidence >= 0.7);
const wrong = results.filter((r) => r.routed !== r.expected);

const pct = (n, d) => (d ? +((n / d) * 100).toFixed(1) : 0);
const metrics = {
  total,
  cards: CARDS.length,
  top1_accuracy: pct(correct.length, total),
  top2_recall: pct(top2.length, total),
  unknown_accuracy: pct(unknownCorrect.length, unknownCases.length),
  false_route_rate: pct(falseRoutes.length, unknownCases.length),
  misroute_rate: pct(misroutes.length, total),
  avg_confidence_correct: correct.length
    ? +(correct.reduce((s, r) => s + r.confidence, 0) / correct.length).toFixed(2)
    : 0,
  visual_only_cases: results.filter((r) => r.visual_only).length,
};

const payload = {
  generated_at: new Date().toISOString(),
  fixtures_version: "1.0.0",
  router: "gaze-triage-1.2",
  metrics,
  misses: wrong.map((r) => ({
    case: r.case,
    expected: r.expected,
    routed: r.routed,
    confidence: r.confidence,
    runner_up: r.runner_up,
    tier: r.tier,
  })),
  results,
};
fs.writeFileSync(outFile, JSON.stringify(payload, null, 2), "utf8");

console.log("GAZE 1.2 fixture run");
console.log("====================");
console.log(`cases: ${total} · cards: ${CARDS.length}`);
console.log(`top-1 accuracy : ${metrics.top1_accuracy}%  (${correct.length}/${total})`);
console.log(`top-2 recall   : ${metrics.top2_recall}%  (${top2.length}/${total})`);
console.log(`unknown acc.   : ${metrics.unknown_accuracy}%  (${unknownCorrect.length}/${unknownCases.length})`);
console.log(`false-route    : ${metrics.false_route_rate}%  (${falseRoutes.length}/${unknownCases.length})`);
console.log(`misroute >=0.7 : ${metrics.misroute_rate}%  (${misroutes.length}/${total})`);
console.log(`avg conf (ok)  : ${metrics.avg_confidence_correct}`);
console.log(`visual-only    : ${metrics.visual_only_cases}`);
if (wrong.length) {
  console.log("\nmisses:");
  for (const r of wrong) {
    console.log(`- ${r.case}: expected=${r.expected} routed=${r.routed} conf=${r.confidence}`);
  }
}
console.log(`\nwrote ${outFile}`);
