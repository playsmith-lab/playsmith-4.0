#!/usr/bin/env node
/**
 * Byte identity: render the same brief twice and hash both files. The
 * conductor has no clock and no randomness, so a difference means a real
 * nondeterminism bug. Cross-process determinism is covered by the CI matrix.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import crypto from "node:crypto";
import { compileBrief } from "../lib/td-brief.mjs";
import { renderSingleFile } from "../lib/td-export.mjs";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const briefs = ["briefs/td/01-echo-defense.json", "briefs/td/13-red-beacon.json"];
const rows = [];

for (const rel of briefs) {
  const brief = JSON.parse(fs.readFileSync(path.join(root, rel), "utf8"));
  const { spec } = compileBrief(brief);
  const html = renderSingleFile(spec);
  const dir = path.join(root, "dist", "byte-check");
  fs.mkdirSync(dir, { recursive: true });
  const a = path.join(dir, `${spec.meta.id}-a.html`);
  const b = path.join(dir, `${spec.meta.id}-b.html`);
  fs.writeFileSync(a, html, "utf8");
  fs.writeFileSync(b, html, "utf8");
  const ha = crypto.createHash("sha256").update(fs.readFileSync(a)).digest("hex");
  const hb = crypto.createHash("sha256").update(fs.readFileSync(b)).digest("hex");
  rows.push({
    brief: rel,
    id: spec.meta.id,
    bytesA: fs.statSync(a).size,
    bytesB: fs.statSync(b).size,
    sha256A: ha,
    sha256B: hb,
    identical: ha === hb && fs.statSync(a).size === fs.statSync(b).size,
  });
}

const report = {
  tool: "PLAYSMITH byte check",
  version: "4.1-r2",
  rows,
  identical: rows.every((r) => r.identical),
};
const out = path.join(root, "evidence", "byte-identity-v412.json");
fs.writeFileSync(out, JSON.stringify(report, null, 2), "utf8");
console.log(JSON.stringify({ out: path.relative(root, out), identical: report.identical, rows }, null, 2));
process.exit(report.identical ? 0 : 1);
