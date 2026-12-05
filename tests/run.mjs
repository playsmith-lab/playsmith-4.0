#!/usr/bin/env node
/**
 * PLAYSMITH repo test · zero dependencies.
 *
 *   node tests/run.mjs
 *
 * It checks:
 *   1. every examples/<name>/spec.json is structurally valid
 *   2. index.html contains the runtime, the 10 gates, and the v3.2 source chip
 *   3. both skills have source + packaged .skill files
 *
 * It does NOT run the game (that needs a browser); the browser probe lives in
 * evidence/ and in the 10-gate self-test inside the page.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import process from "node:process";
import { spawnSync } from "node:child_process";

const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");
let failures = 0;
const counts = { STATIC: 0, INVARIANT: 0, BEHAVIOR: 0 };
let layer = "STATIC";
const ok = (msg) => { counts[layer]++; console.log(`PASS  ${msg}`); };
const bad = (msg) => { failures++; counts[layer]++; console.log(`FAIL  ${msg}`); };
const assert = (cond, msg) => (cond ? ok(msg) : bad(msg));

function readJson(file) {
  return JSON.parse(fs.readFileSync(file, "utf8"));
}

function validateSpec(spec, label) {
  assert(spec && typeof spec === "object", `${label}: is an object`);
  for (const key of ["meta", "player", "enemies", "economy", "juice", "waves"]) {
    assert(spec[key] && typeof spec[key] === "object", `${label}: has ${key}`);
  }
  if (!spec.meta || !spec.player || !spec.enemies || !spec.waves) return;

  const m = spec.meta;
  assert(typeof m.id === "string" && m.id.length > 0, `${label}: meta.id`);
  assert(typeof m.title === "string" && m.title.length >= 2, `${label}: meta.title`);
  assert(m.genre === "arena", `${label}: meta.genre=arena`);
  assert(Number.isInteger(m.seed), `${label}: meta.seed is integer`);
  assert(Number.isFinite(m.duration) && m.duration >= 60 && m.duration <= 600, `${label}: meta.duration in 60..600`);
  assert(typeof m.palette === "string" && m.palette.length > 0, `${label}: meta.palette`);

  const p = spec.player;
  assert(Number.isFinite(p.hp) && p.hp >= 20 && p.hp <= 400, `${label}: player.hp in 20..400`);
  assert(Number.isFinite(p.speed) && p.speed >= 100 && p.speed <= 700, `${label}: player.speed in 100..700`);
  assert(p.weapon && Number.isFinite(p.weapon.damage) && p.weapon.damage > 0, `${label}: player.weapon.damage > 0`);
  assert(p.weapon && Number.isFinite(p.weapon.rate) && p.weapon.rate > 0, `${label}: player.weapon.rate > 0`);

  const enemyKeys = Object.keys(spec.enemies);
  assert(enemyKeys.length >= 1, `${label}: has at least one enemy`);
  for (const key of enemyKeys) {
    const e = spec.enemies[key];
    assert(Number.isFinite(e.hp) && e.hp > 0, `${label}: enemies.${key}.hp > 0`);
    assert(Number.isFinite(e.speed) && e.speed > 0, `${label}: enemies.${key}.speed > 0`);
    assert(Number.isFinite(e.radius) && e.radius > 0, `${label}: enemies.${key}.radius > 0`);
    assert(Number.isFinite(e.dmg) && e.dmg >= 0, `${label}: enemies.${key}.dmg >= 0`);
  }

  assert(Array.isArray(spec.waves) && spec.waves.length >= 1, `${label}: has waves`);
  let lastAt = -1;
  for (let i = 0; i < spec.waves.length; i++) {
    const w = spec.waves[i];
    assert(Number.isFinite(w.at) && w.at >= 0 && w.at <= m.duration, `${label}: waves[${i}].at in 0..duration`);
    assert(w.at >= lastAt, `${label}: waves[${i}].at is non-decreasing`);
    lastAt = w.at;
    assert(Number.isInteger(w.count) && w.count >= 1 && w.count <= 120, `${label}: waves[${i}].count in 1..120`);
    assert(Array.isArray(w.types) && w.types.length >= 1, `${label}: waves[${i}].types non-empty`);
    for (const t of w.types || []) assert(enemyKeys.includes(t), `${label}: waves[${i}] type "${t}" exists`);
    assert(Number.isFinite(w.hp) && w.hp >= 0.4 && w.hp <= 4, `${label}: waves[${i}].hp in 0.4..4`);
    assert(Number.isFinite(w.speed) && w.speed >= 0.4 && w.speed <= 4, `${label}: waves[${i}].speed in 0.4..4`);
    assert(Number.isFinite(w.gap) && w.gap >= 0.05 && w.gap <= 4, `${label}: waves[${i}].gap in 0.05..4`);
  }
}

// 1. specs (structural invariants)
layer = "INVARIANT";
const examplesDir = path.join(root, "examples");
const exampleNames = fs.readdirSync(examplesDir).filter((name) => fs.existsSync(path.join(examplesDir, name, "spec.json")));
assert(exampleNames.length >= 3, "examples: at least 3 specs");
for (const name of exampleNames) {
  const file = path.join(examplesDir, name, "spec.json");
  try {
    const spec = readJson(file);
    assert(spec.meta && ["arena", "tower-defense"].includes(spec.meta.genre), `examples/${name}: known genre`);
    if (spec.meta && spec.meta.genre !== "arena") continue;
    validateSpec(spec, `examples/${name}`);
  } catch (err) {
    bad(`examples/${name}: parses as JSON (${err.message})`);
  }
}

// 2. index.html
layer = "STATIC";
const html = fs.readFileSync(path.join(root, "index.html"), "utf8");
assert(html.includes("PLAYSMITH_PLAYER"), "index.html: contains PLAYSMITH_PLAYER");
assert(html.includes("SELF-TEST"), "index.html: contains SELF-TEST");
assert(html.includes("intentSource"), "index.html: contains intentSource");
assert(html.includes("intentSourceChip"), "index.html: contains v3.2 SOURCE chip");
assert(html.includes("9–45 局"), "index.html: states 9–45 runs");
assert(!html.includes("27 局试玩"), "index.html: no stale 27-run playtest copy");
assert(!html.includes("56KB"), "index.html: no stale 56KB export copy");
assert(html.includes('download="delivery-discipline-1.5.skill"'), "index.html: embeds skill 1.5 download");
assert(html.includes("S·02 / DISCIPLINE · V1.5"), "index.html: labels skill 1.5");
assert(html.includes("ps.llm.base"), "index.html: v3.7 custom LLM endpoint storage");
assert(html.includes("llmBase"), "index.html: v3.7 endpoint input");
assert(html.includes("OpenAI 兼容 Base URL"), "index.html: v3.7 endpoint label");
assert(!html.includes("delivery-discipline-1.2.skill"), "index.html: no stale 1.2 download");
for (const gate of ["compile", "execute", "softlock", "determinism", "band_vet", "band_rookie", "spread", "not_sponge", "progression", "burst"]) {
  assert(html.includes(`id:"${gate}"`) || html.includes(`id: "${gate}"`) || html.includes(`"${gate}"`), `index.html: gate ${gate}`);
}
const readme = fs.readFileSync(path.join(root, "README.md"), "utf8");
assert(!readme.includes("36 matches"), "README: no stale 36-match claim");
assert(readme.includes("9 matches"), "README: states 9 matches per pass");

// 3. skills
for (const [name, pkg] of [["gaze", "gaze-1.2.skill"], ["delivery-discipline", "delivery-discipline-1.4.skill"], ["delivery-discipline-1.5", "delivery-discipline-1.5.skill"]]) {
  const dir = path.join(root, "skills", name);
  assert(fs.existsSync(path.join(dir, "SKILL.md")), `skills/${name}/SKILL.md exists`);
  const skillFile = path.join(root, "skills", pkg);
  assert(fs.existsSync(skillFile), `skills/${pkg} exists`);
  if (fs.existsSync(skillFile)) assert(fs.statSync(skillFile).size > 10_000, `skills/${pkg} > 10KB`);
}
assert(fs.existsSync(path.join(root, "skills", "gaze", "scripts", "triage.mjs")), "GAZE: triage.mjs exists");
assert(fs.existsSync(path.join(root, "skills", "delivery-discipline", "scripts", "eye-check.js")), "DELIVERY: eye-check.js exists");
const eye15 = fs.readFileSync(path.join(root, "skills", "delivery-discipline-1.5", "scripts", "eye-check.js"), "utf8");
assert(eye15.includes("eye-check 1.5"), "DELIVERY 1.5: versioned eye-check");
assert(eye15.includes("clippedByAncestor"), "DELIVERY 1.5: clipped-ancestor calibration");

// 4. five-function integration sample
const fiveDir = path.join(root, "examples", "five-functions");
assert(fs.existsSync(path.join(fiveDir, "index.html")), "five-functions: index.html exists");
assert(fs.existsSync(path.join(fiveDir, "adapter.js")), "five-functions: adapter.js exists");
assert(fs.existsSync(path.join(fiveDir, "README.md")), "five-functions: README.md exists");
if (fs.existsSync(path.join(fiveDir, "adapter.js"))) {
  const adapter = fs.readFileSync(path.join(fiveDir, "adapter.js"), "utf8");
  for (const fn of ["mount", "step", "render", "snapshot", "restore"]) {
    assert(adapter.includes(`${fn}: ${fn}`) || adapter.includes(`function ${fn}`) || adapter.includes(`${fn}: function`), `five-functions: exposes ${fn}`);
  }
}
const fiveEvidenceFile = path.join(root, "evidence", "five-selftest.json");
assert(fs.existsSync(fiveEvidenceFile), "five-functions: browser evidence exists");
if (fs.existsSync(fiveEvidenceFile)) {
  const ev = readJson(fiveEvidenceFile);
  assert(ev.result && ev.result.ok === true, "five-functions: browser self-test ok");
  assert(ev.result && ev.result.h2 === ev.result.h3, "five-functions: snapshot/restore deterministic");
  assert(ev.result && ev.result.kills > 0, "five-functions: simulation actually killed enemies");
}

// 4b. workbench trace + export evidence
const traceFile = path.join(root, "evidence", "trace-sample.json");
assert(fs.existsSync(traceFile), "workbench: trace-sample.json exists");
if (fs.existsSync(traceFile)) {
  const tr = readJson(traceFile);
  assert(tr.tool === "PLAYSMITH", "workbench trace: tool=PLAYSMITH");
  assert(tr.score === 100, "workbench trace: score 100");
  assert(Array.isArray(tr.checks) && tr.checks.length === 10 && tr.checks.every((c) => c.pass), "workbench trace: 10/10 checks");
  assert(tr.evidence && tr.evidence.totalRuns === 9, "workbench trace: 9 runs baseline");
}
const exportEvidence = path.join(root, "evidence", "v34-export.txt");
assert(fs.existsSync(exportEvidence), "workbench: export evidence exists");
if (fs.existsSync(exportEvidence)) {
  const ex = fs.readFileSync(exportEvidence, "utf8");
  assert(ex.includes("SELF-TEST PASS"), "workbench export: self-test PASS");
  assert(ex.includes("60,879"), "workbench export: records 60,879 B");
}

// 5. docs are clean and complete
for (const doc of ["judging-map.md", "LIVE.md", "ROBUSTNESS.md", "quickstart.md", "architecture.md", "spec-schema.md", "创作手记.md", "创作手记-原帖.md"]) {
  assert(fs.existsSync(path.join(root, "docs", doc)), `docs/${doc} exists`);
}
const buildLog = fs.readFileSync(path.join(root, "docs", "创作手记.md"), "utf8");
assert(buildLog.includes("当前构建"), "build log: is the current version");
assert(!buildLog.includes("© 2022-2026 ModelScope.cn"), "build log: no scraped copyright footer");
assert(!buildLog.includes("和大家说说您的想法"), "build log: no scraped comment UI");
const robustness = fs.readFileSync(path.join(root, "docs", "ROBUSTNESS.md"), "utf8");
assert(robustness.includes("22 个变异"), "robustness: documents 22 mutations");
assert(robustness.includes("GLASS LITURGY"), "robustness: second-build calibration");
assert(robustness.includes("10 个盲区"), "robustness: states the 10 blind spots");

// 6. gate doctor
const doctorDir = path.join(root, "examples", "gate-doctor");
for (const file of ["index.html", "doctor.js", "README.md", "test.mjs", "build-page.mjs", "fixtures/trace-100.json", "fixtures/trace-fail.json"]) {
  assert(fs.existsSync(path.join(doctorDir, file)), `gate-doctor/${file} exists`);
}
if (fs.existsSync(path.join(doctorDir, "index.html"))) {
  const doctorHtml = fs.readFileSync(path.join(doctorDir, "index.html"), "utf8");
  assert(doctorHtml.includes("GATE DOCTOR"), "gate-doctor page: title present");
  assert(doctorHtml.includes("sampleFail"), "gate-doctor page: embeds failure sample");
  assert(doctorHtml.includes("doctor.js"), "gate-doctor page: loads doctor.js");
  assert(!doctorHtml.includes("__SAMPLE_"), "gate-doctor page: no build placeholder");
}
const doctorRun = spawnSync(process.execPath, [path.join(doctorDir, "test.mjs")], { encoding: "utf8" });
assert(doctorRun.status === 0, "gate-doctor: core test exits 0");
assert((doctorRun.stdout || "").includes("ALL PASS"), "gate-doctor: core test ALL PASS");
const doctorEvidence = path.join(root, "evidence", "gate-doctor-browser.json");
assert(fs.existsSync(doctorEvidence), "gate-doctor: browser evidence exists");
if (fs.existsSync(doctorEvidence)) {
  const ev = readJson(doctorEvidence);
  assert(ev.failView && ev.failView.dx && ev.failView.dx.length === 4, "gate-doctor: browser sees 4 diagnoses");
  assert(ev.failView && ev.failView.gates && ev.failView.gates.filter((g) => !g.pass).length === 4, "gate-doctor: browser sees 4 failed gates");
  assert(ev.goodView && ev.goodView.gatesPass === 10 && ev.goodView.dx === 0, "gate-doctor: 100 trace is 10/10 with no diagnosis");
  assert(ev.markdown && ev.markdown.hasPatch === true, "gate-doctor: markdown export includes patch");
}
const eyeEvidence = path.join(root, "evidence", "gate-doctor-eyecheck.json");
assert(fs.existsSync(eyeEvidence), "gate-doctor: three-viewport eye-check evidence exists");
if (fs.existsSync(eyeEvidence)) {
  const ev = readJson(eyeEvidence);
  assert(Array.isArray(ev.results) && ev.results.length === 6, "gate-doctor: 6 viewport runs (2 phases x 3 widths)");
  assert(ev.results.every((r) => r.verdict === "PASS" && r.passed === 7), "gate-doctor: every viewport PASS 7/7");
}

// 7. v3.7 local LLM evidence
const localLlm = path.join(root, "evidence", "v37-local-llm-final.json");
assert(fs.existsSync(localLlm), "v3.7 local LLM: final evidence exists");
if (fs.existsSync(localLlm)) {
  const ev = readJson(localLlm);
  assert(String(ev.score || "").includes("100"), "v3.7 local LLM: score 100");
  assert(ev.specMeta && ev.specMeta.intentSource === "llm", "v3.7 local LLM: meta.intentSource=llm");
  assert(Array.isArray(ev.logTail) && ev.logTail.some((line) => line.includes("BUILD READY")), "v3.7 local LLM: BUILD READY");
}

// 7b. v3.8 gate doctor embedded in the main workbench
const doctorEmbedPath = path.join(root, "tools", "gate-doctor-embed.js");
assert(fs.existsSync(doctorEmbedPath), "v3.8 gate doctor: embed source exists");
const doctorEmbed = fs.readFileSync(doctorEmbedPath, "utf8");
assert(doctorEmbed.includes("psGateDoctorBtn"), "v3.8 gate doctor: visible button id");
assert(doctorEmbed.includes("psGateDoctorDlg"), "v3.8 gate doctor: dialog id");
assert(doctorEmbed.includes("不自动改 spec"), "v3.8 gate doctor: advisor boundary");
assert(html.includes('id="ps-gate-doctor-40"'), "v4.0 gate doctor: injected into index.html");
assert(doctorEmbed.includes("psSecondGenre"), "v4.0 second genre: visible link source");
assert(doctorEmbed.includes("echo-defense"), "v4.0 second genre: links tower defense");
assert(doctorEmbed.includes("psDoctorReal"), "v3.9 gate doctor: real-failure button");
assert(doctorEmbed.includes("index.html#fail"), "v3.9 gate doctor: real failure deep link");
const doctorPage = fs.readFileSync(path.join(root, "examples", "gate-doctor", "index.html"), "utf8");
assert(doctorPage.includes('location.hash === "#fail"'), "v3.9 gate doctor: #fail auto-loads real trace");
assert(doctorPage.includes('location.hash === "#100"'), "v3.9 gate doctor: #100 auto-loads green trace");
assert(html.includes("闸门急诊"), "v3.8 gate doctor: Chinese entry visible");
assert(html.includes("一次只动一个变量"), "v3.8 gate doctor: single-variable rule");
const v38Evidence = path.join(root, "evidence", "v38-gate-doctor.json");
assert(fs.existsSync(v38Evidence), "v3.8 gate doctor: browser evidence exists");
if (fs.existsSync(v38Evidence)) {
  const ev = readJson(v38Evidence);
  assert(ev.green && ev.green.dialogOpen === true, "v3.8 gate doctor: dialog opens");
  assert(ev.green && ev.green.checks === 10, "v3.8 gate doctor: 10 checks visible");
  assert(ev.green && String(ev.green.summary || "").includes("10/10"), "v3.8 gate doctor: green summary");
  assert(ev.syntheticFail && ev.syntheticFail.redRows >= 1, "v3.8 gate doctor: red row renders");
}
const v38Eye = path.join(root, "evidence", "v38-eyecheck.json");
assert(fs.existsSync(v38Eye), "v3.8 eye-check: three-width evidence exists");
if (fs.existsSync(v38Eye)) {
  const ev = readJson(v38Eye);
  assert(Array.isArray(ev.results) && ev.results.length === 3, "v3.8 eye-check: 3 viewport runs");
  assert(ev.results.every((r) => r.verdict === "PASS" && r.checks.filter((c) => c.ok).length === 7), "v3.8 eye-check: every viewport PASS 7/7");
}
const v38Export = path.join(root, "evidence", "v38-export.txt");
assert(fs.existsSync(v38Export), "v3.8 export: evidence exists");
if (fs.existsSync(v38Export)) {
  const ex = fs.readFileSync(v38Export, "utf8");
  assert(ex.includes("SELF-TEST PASS"), "v3.8 export: self-test PASS");
  assert(ex.includes("0 error"), "v3.8 export: 0 console error");
}
const v38Public = path.join(root, "evidence", "v38-public.json");
assert(fs.existsSync(v38Public), "v3.8 public: evidence exists");
if (fs.existsSync(v38Public)) {
  const ev = readJson(v38Public);
  assert(ev.workbench && ev.workbench.status === 200 && ev.workbench.checks === 10, "v3.8 public: workbench 10 checks");
  assert(ev.workbench && ev.workbench.dialogOpen === true, "v3.8 public: gate doctor opens");
  assert(ev.gateDoctor && ev.gateDoctor.status === 200 && ev.gateDoctor.failureSample === "62/100", "v3.8 public: gate doctor failure sample");
  assert(ev.repoZip && ev.repoZip.status === 200, "v3.8 public: repo zip 200");
}

const v39Real = path.join(root, "evidence", "v39-real-fail.json");
assert(fs.existsSync(v39Real), "v3.9 real fail: evidence exists");
if (fs.existsSync(v39Real)) {
  const ev = readJson(v39Real);
  assert(ev.before && ev.before.checks === 10, "v3.9 real fail: 10 checks before opening");
  assert(ev.modal && ev.modal.open === true && ev.modal.realButton === true, "v3.9 real fail: modal + button");
  assert(ev.real && ev.real.frameVisible === true, "v3.9 real fail: iframe visible");
  assert(ev.real && ev.real.iframeSrc === "./examples/gate-doctor/index.html#fail", "v3.9 real fail: iframe deep link");
  assert(ev.pageFail && ev.pageFail.has62 === true && ev.pageFail.has4 === true, "v3.9 real fail: 62/100 + 4 failures");
}
const v39Eye = path.join(root, "evidence", "v39-eyecheck.json");
assert(fs.existsSync(v39Eye), "v3.9 eye-check: three-width evidence exists");
if (fs.existsSync(v39Eye)) {
  const ev = readJson(v39Eye);
  assert(Array.isArray(ev.results) && ev.results.length === 3, "v3.9 eye-check: 3 viewport runs");
  assert(ev.results.every((r) => r.verdict === "PASS" && r.checks.filter((c) => c.ok).length === 7), "v3.9 eye-check: every viewport PASS 7/7");
  assert(ev.modal390 && ev.modal390.frameVisible === true && ev.modal390.overflowX === false, "v3.9 eye-check: 390 modal fits");
}
const v39Export = path.join(root, "evidence", "v39-export.txt");
assert(fs.existsSync(v39Export), "v3.9 export: evidence exists");
if (fs.existsSync(v39Export)) {
  const ex = fs.readFileSync(v39Export, "utf8");
  assert(ex.includes("SELF-TEST PASS"), "v3.9 export: self-test PASS");
  assert(ex.includes("0 error"), "v3.9 export: 0 console error");
}

// 8. second genre · tower defense experiment
const tdDir = path.join(root, "examples", "echo-defense");
for (const file of ["index.html", "adapter.js", "spec.json", "spec.js", "README.md", "test.mjs"]) {
  assert(fs.existsSync(path.join(tdDir, file)), `echo-defense/${file} exists`);
}
if (fs.existsSync(path.join(tdDir, "spec.json"))) {
  const tdSpec = readJson(path.join(tdDir, "spec.json"));
  assert(tdSpec.meta && tdSpec.meta.genre === "tower-defense", "echo-defense: genre=tower-defense");
  assert(Array.isArray(tdSpec.meta.path) && tdSpec.meta.path.length >= 2, "echo-defense: path waypoints");
  assert(Object.keys(tdSpec.towers || {}).length === 3, "echo-defense: three tower types");
}
const tdRun = spawnSync(process.execPath, [path.join(tdDir, "test.mjs")], { encoding: "utf8" });
assert(tdRun.status === 0, "echo-defense: core test exits 0");
assert((tdRun.stdout || "").includes("ALL PASS"), "echo-defense: core test ALL PASS");
assert(html.includes("第二品类实验"), "v4.0 workbench: second-genre label present");
const tdSelf = path.join(root, "evidence", "td-selftest.json");
assert(fs.existsSync(tdSelf), "echo-defense: browser self-test evidence exists");
if (fs.existsSync(tdSelf)) {
  const ev = readJson(tdSelf);
  assert(ev.selftest && ev.selftest.ok === true, "echo-defense: browser self-test PASS");
  assert(ev.selftest && ev.selftest.h2 === ev.selftest.h3, "echo-defense: snapshot/restore deterministic");
  assert(ev.selftest && ev.selftest.finite === true, "echo-defense: finite state");
  assert(ev.selftest && ev.selftest.kills > 0, "echo-defense: towers killed enemies");
  assert(ev.pointerBuild && ev.pointerBuild.towers === 1, "echo-defense: pointer click built a tower");
  assert(ev.demo && ev.demo.towers === 4, "echo-defense: demo build placed four towers");
}
const tdEye = path.join(root, "evidence", "td-eyecheck.json");
assert(fs.existsSync(tdEye), "echo-defense: three-width eye-check exists");
if (fs.existsSync(tdEye)) {
  const ev = readJson(tdEye);
  assert(Array.isArray(ev.results) && ev.results.length === 3, "echo-defense: 3 viewport runs");
  assert(ev.results.every((r) => r.verdict === "PASS" && r.checks.filter((c) => c.ok).length === 7), "echo-defense: every viewport PASS 7/7");
  assert(ev.layout390 && ev.layout390.overflowX === false && ev.layout390.canvas[0] > 300, "echo-defense: 390 canvas fits");
}
assert(html.includes('id="psSecondGenre"'), "v4.0 workbench: link injected");
const wbEvidence = path.join(root, "evidence", "v40-workbench.json");
assert(fs.existsSync(wbEvidence), "v4.0 workbench: browser evidence exists");
if (fs.existsSync(wbEvidence)) {
  const ev = readJson(wbEvidence);
  assert(ev.link && ev.link.exists === true, "v4.0 workbench: second-genre link exists");
  assert(ev.link && ev.link.checks === 10, "v4.0 workbench: 10 checks rendered");
  assert(ev.link && ev.link.href === "./examples/echo-defense/index.html", "v4.0 workbench: link points to tower defense");
  assert(ev.link && ev.link.overflowX === false, "v4.0 workbench: no horizontal overflow");
  assert(ev.modal && ev.modal.open === true && ev.modal.summary.includes("10/10"), "v4.0 workbench: Gate Doctor still opens");
  assert(ev.layout390 && ev.layout390.overflowX === false, "v4.0 workbench: 390 no horizontal overflow");
}
const wbEye = path.join(root, "evidence", "v40-workbench-eyecheck.json");
assert(fs.existsSync(wbEye), "v4.0 workbench: three-width eye-check exists");
if (fs.existsSync(wbEye)) {
  const ev = readJson(wbEye);
  assert(Array.isArray(ev.results) && ev.results.length === 3, "v4.0 workbench: 3 viewport runs");
  assert(ev.results.every((r) => r.verdict === "PASS" && r.checks.filter((c) => c.ok).length === 7), "v4.0 workbench: every viewport PASS 7/7");
}
const v40Export = path.join(root, "evidence", "v40-export.txt");
assert(fs.existsSync(v40Export), "v4.0 export: evidence exists");
if (fs.existsSync(v40Export)) {
  const ex = fs.readFileSync(v40Export, "utf8");
  assert(ex.includes("SELF-TEST PASS"), "v4.0 export: self-test PASS");
  assert(ex.includes("0 error"), "v4.0 export: 0 console error");
}
const v40Public = path.join(root, "evidence", "v40-public.json");
assert(fs.existsSync(v40Public), "v4.0 public: browser evidence exists");
if (fs.existsSync(v40Public)) {
  const ev = readJson(v40Public);
  assert(ev.workbench && ev.workbench.checks === 10, "v4.0 public: 10 checks");
  assert(ev.workbench && ev.workbench.link === true, "v4.0 public: second-genre link");
  assert(ev.workbench && ev.workbench.overflowX === false, "v4.0 public: no horizontal overflow");
  assert(ev.towerDefense && ev.towerDefense.selftest && ev.towerDefense.selftest.ok === true, "v4.0 public: tower defense self-test PASS");
  assert(ev.towerDefense && ev.towerDefense.selftest.h2 === ev.towerDefense.selftest.h3, "v4.0 public: tower defense deterministic");
}

const v41Forge = path.join(tdDir, "forge.js");
assert(fs.existsSync(path.join(tdDir, "forge.html")), "v4.1 forge: forge.html exists");
assert(fs.existsSync(v41Forge), "v4.1 forge: forge.js exists");
if (fs.existsSync(v41Forge)) {
  const forgeSrc = fs.readFileSync(v41Forge, "utf8");
  assert(forgeSrc.includes("expandScalar"), "v4.1 forge: scalar expansion exists");
  assert(forgeSrc.includes("wave1") && forgeSrc.includes("wave6"), "v4.1 forge: six scalar wave inputs");
  assert(forgeSrc.includes("bossWave"), "v4.1 forge: boss wave input");
  assert(forgeSrc.includes("FALLBACK"), "v4.1 forge: explicit fallback label");
  assert(forgeSrc.includes("ps.td.base"), "v4.1 forge: local endpoint storage");
  assert(forgeSrc.includes("TD_FORGE_TEST"), "v4.1 forge: test hook");
}
if (fs.existsSync(path.join(tdDir, "forge.html"))) {
  const forgeHtml = fs.readFileSync(path.join(tdDir, "forge.html"), "utf8");
  assert(forgeHtml.includes('id="llmBtn"'), "v4.1 forge: LLM button");
  assert(forgeHtml.includes('id="forgeCanvas"'), "v4.1 forge: preview canvas");
  assert(forgeHtml.includes('id="baseInput"'), "v4.1 forge: endpoint input");
  assert(forgeHtml.includes('id="specJson"'), "v4.1 forge: spec JSON visible");
}
const tdHtml = fs.readFileSync(path.join(tdDir, "index.html"), "utf8");
assert(tdHtml.includes("custom=1") && tdHtml.includes("ps.td.custom"), "v4.1 forge: custom spec deep link");
assert(tdHtml.includes("forge.html"), "v4.1 forge: TD page links forge");
assert(tdHtml.includes("v4.1 experiment"), "v4.1 forge: TD footer version");
const v41Eye = path.join(root, "evidence", "v41-eyecheck.json");
assert(fs.existsSync(v41Eye), "v4.1 eye-check: three-viewport evidence exists");
if (fs.existsSync(v41Eye)) {
  const ev = readJson(v41Eye);
  assert(Array.isArray(ev) && ev.length === 9, "v4.1 eye-check: 9 runs (3 pages x 3 widths)");
  assert(ev.every((r) => r.verdict === "PASS" && r.checks === 7), "v4.1 eye-check: every run PASS 7/7");
}
const v41Custom = path.join(root, "evidence", "v41-custom.json");
assert(fs.existsSync(v41Custom), "v4.1 custom: browser evidence exists");
if (fs.existsSync(v41Custom)) {
  const ev = readJson(v41Custom);
  assert(ev.generated && ev.generated.source === "LLM", "v4.1 custom: source=LLM");
  assert(ev.generated && ev.generated.waves === 6, "v4.1 custom: six waves");
  assert(ev.loaded && ev.loaded.title === ev.generated.title, "v4.1 custom: title survives deep link");
  assert(ev.selftest && ev.selftest.ok === true, "v4.1 custom: selftest PASS");
  assert(ev.selftest && ev.selftest.h2 === ev.selftest.h3, "v4.1 custom: deterministic");
}
const v41ForgeEvidence = path.join(root, "evidence", "v41-forge.json");
assert(fs.existsSync(v41ForgeEvidence), "v4.1 forge: LLM evidence exists");
if (fs.existsSync(v41ForgeEvidence)) {
  const ev = readJson(v41ForgeEvidence);
  assert(ev.source === "LLM", "v4.1 forge: LLM source");
  assert(ev.waves === 6, "v4.1 forge: six waves");
  assert(ev.selftest && ev.selftest.ok === true, "v4.1 forge: generated spec selftest");
}

const v41Public = path.join(root, "evidence", "v41-public.json");
assert(fs.existsSync(v41Public), "v4.1 public: evidence exists");
if (fs.existsSync(v41Public)) {
  const ev = readJson(v41Public);
  assert(ev.workbench && ev.workbench.checks === 10 && ev.workbench.secondGenre === true, "v4.1 public: workbench 10 checks + link");
  assert(ev.forge && ev.forge.after && ev.forge.after.source === "LLM" && ev.forge.after.waves === 6, "v4.1 public: forge LLM six waves");
  assert(ev.repoZip && ev.repoZip.status === 200, "v4.1 public: source zip 200");
}

// 9. behaviour layer: real simulations, not page strings
layer = "BEHAVIOR";
const beh = spawnSync(process.execPath, [path.join(root, "tests", "behavior.mjs"), "--json"], {
  encoding: "utf8",
});
let behavior = { pass: 0, fail: 0, checks: 0 };
try {
  behavior = JSON.parse((beh.stdout || "").trim().split("\n").pop());
} catch {
  behavior = { pass: 0, fail: 1, checks: 1 };
}
counts.BEHAVIOR += behavior.checks || 0;
if (beh.status !== 0) failures += behavior.fail || 1;

const total = counts.STATIC + counts.INVARIANT + counts.BEHAVIOR;
console.log(
  `\nLAYERS  STATIC ${counts.STATIC}  INVARIANT ${counts.INVARIANT}  BEHAVIOR ${counts.BEHAVIOR}  TOTAL ${total}`,
);
console.log(`\n${failures === 0 ? "ALL PASS" : failures + " FAILURE(S)"}`);
process.exit(failures === 0 ? 0 : 1);
