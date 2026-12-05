#!/usr/bin/env node
/**
 * Version / number scan. It fails on current-facing stale strings and
 * whitelists historical documents explicitly, so "zero mismatch" is a
 * checkable statement instead of a promise.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
const HISTORICAL = new Set(["CHANGELOG.md", "docs/创作手记.md", "docs/创作手记-原帖.md"]);

const rules = [
  { file: "README.md", pattern: "582", why: "旧的断言数；当前是 1,342" },
  { file: "README.md", pattern: "Node ≥ 20", why: "当前 engines 是 >=18" },
  { file: "README.md", pattern: "不 wired into the arena", why: "拼写/口径残留" },
  { file: "CONTRIBUTING.md", pattern: "playsmith-3.0", why: "旧目录路径" },
  { file: "docs/LIVE.md", pattern: "96 分", why: "自评分，不应出现在部署证据里" },
  { file: "docs/LIVE.md", pattern: "78 分", why: "对手/旧版分数，不应出现" },
  { file: "docs/LIVE.md", pattern: "v3.0", why: "旧版本当前态描述" },
  { file: "package.json", pattern: '"version": "4.1.0"', why: "版本未升到 4.1.2" },
];

const rows = [];
for (const rule of rules) {
  const file = path.join(root, rule.file);
  if (!fs.existsSync(file)) {
    rows.push({ ...rule, found: false, note: "file missing" });
    continue;
  }
  const lines = fs.readFileSync(file, "utf8").split(/\r?\n/);
  const hits = [];
  lines.forEach((line, i) => {
    if (line.includes(rule.pattern)) hits.push({ line: i + 1, text: line.trim().slice(0, 160) });
  });
  rows.push({ ...rule, found: hits.length > 0, hits });
}

// Historical mentions are allowed but reported, so nobody mistakes them for current.
const history = [];
for (const rel of HISTORICAL) {
  const file = path.join(root, rel);
  if (!fs.existsSync(file)) continue;
  const text = fs.readFileSync(file, "utf8");
  for (const token of ["3.0", "4.0"]) {
    const n = text.split(token).length - 1;
    if (n) history.push({ file: rel, token, count: n, allowed: true });
  }
}

const failures = rows.filter((r) => r.found);
const lines = [];
lines.push("PLAYSMITH version scan · 4.1-r2");
lines.push(`root: ${root}`);
lines.push("");
for (const r of rows) {
  lines.push(`${r.found ? "FAIL" : "PASS"}  ${r.file}  "${r.pattern}"  (${r.why})`);
  for (const h of r.hits || []) lines.push(`        L${h.line}: ${h.text}`);
}
lines.push("");
lines.push("HISTORICAL (allowed, not current-facing)");
for (const h of history) lines.push(`  - ${h.file}: "${h.token}" × ${h.count}`);
lines.push("");
lines.push(`${failures.length === 0 ? "SCAN PASS" : failures.length + " SCAN FAILURE(S)"}`);

const text = lines.join("\n");
fs.writeFileSync(path.join(root, "evidence", "version-scan-v412.txt"), text + "\n", "utf8");
console.log(text);
process.exit(failures.length === 0 ? 0 : 1);
