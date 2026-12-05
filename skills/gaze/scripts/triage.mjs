#!/usr/bin/env node
/**
 * GAZE triage 1.2 — dependency-free symptom router.
 *
 * Input: a case JSON with three evidence channels:
 *   { id, screenshot: {...}, logs: [...], probe: {...} }
 *
 * Output: one routing slip:
 *   { case, routed, confidence, evidence, runner_up, verify, first_move, visual_only, note }
 *
 * No network, no model, no dependencies. Node >= 18.
 */
import fs from "node:fs";
import path from "node:path";
import { pathToFileURL } from "node:url";

const W = { log: 0.45, probe: 0.35, shot: 0.15, keyword: 0.05 };

const CARDS = [
  {
    id: "phaser-scene-boot-order",
    title: "场景初始化顺序 / physics 未挂载",
    log: /Cannot read propert.{0,40}reading ['"]add['"]|this\.physics.{0,20}undefined|Cannot read propert.{0,40}reading ['"]scene['"]/i,
    probe: (p) => p.entities === 0 && (p.fps === undefined || p.fps >= 30),
    shot: (s) => s.nonEmpty !== undefined && s.nonEmpty < 0.02,
    verify: "node scripts/probe.mjs --expect entities>0 --runs 3",
    first: "先查 scene 的 preload/create 顺序和 physics 插件注册，不要先改业务代码。",
  },
  {
    id: "phaser-arcade-physics",
    title: "Arcade Physics 未启用 / 碰撞不触发",
    log: /collider is not a function|overlap is not a function|physics\.add\.collider/i,
    probe: (p) => p.collisions === 0 || p.wallPass === true,
    shot: () => false,
    verify: "node scripts/probe.mjs --expect collisions>0 --seconds 10",
    first: "确认 Arcade Physics 已启用，碰撞体尺寸与 setCollideWorldBounds 配置正确。",
  },
  {
    id: "phaser-input-pointer",
    title: "指针坐标错位 / 点击不响应",
    log: /pointer(down|up|move).{0,30}(not|fail|null)|setInteractive.{0,30}(not|fail)/i,
    probe: (p) => p.clickHits === 0 || (p.clickOffset !== undefined && Math.abs(p.clickOffset) > 8),
    shot: (s) => s.clickOffset !== undefined && Math.abs(s.clickOffset) > 8,
    verify: "node scripts/probe.mjs --expect clickHits>0 --taps 100",
    first: "先对 canvas 的 CSS 尺寸与内部 resolution，再查 setInteractive()。",
  },
  {
    id: "phaser-ui-safe-area",
    title: "HUD 溢出 / 按钮点不到",
    log: /ui.{0,20}(overflow|out of bounds)|button.{0,20}(not clickable|outside)/i,
    probe: (p) => p.hScroll === true || p.uiOutside === true,
    shot: (s) => s.uiOverflow === true,
    verify: "node scripts/probe.mjs --expect uiOutside=0 --widths 390,768,1440",
    first: "先量 getBoundingClientRect()，再改布局；不要靠目测。",
  },
  {
    id: "three-color-space-and-env",
    title: "颜色空间 / 环境贴图缺失",
    log: /colorSpace|outputColorSpace|environment map|envMap/i,
    probe: (p) => p.envMap === false,
    shot: (s) => s.metalLuma !== undefined && s.metalLuma < 12,
    verify: "node scripts/probe.mjs --expect envMap=true metalLuma>12",
    first: "检查 renderer.outputColorSpace、贴图 colorSpace、Scene.environment。",
  },
  {
    id: "three-gltf-load-order",
    title: "GLTF 缺件 / 材质丢失",
    log: /GLTF|GLB|parse error|Unexpected token.{0,20}(json|gltf)|mesh.{0,20}missing/i,
    probe: (p) => p.meshCount !== undefined && p.expectedMeshes !== undefined && p.meshCount < p.expectedMeshes,
    shot: (s) => s.missingPatches === true,
    verify: "node scripts/probe.mjs --expect meshCount=expectedMeshes --runs 3",
    first: "先看 Network 与 GLTFLoader.onError，不要先改材质。",
  },
  {
    id: "three-camera-frustum",
    title: "相机视锥 / 裁切",
    log: /frustum|near.{0,10}far|camera.{0,20}(clip|cull)/i,
    probe: (p) => p.culled !== undefined && p.culled > 0,
    shot: (s) => s.targetVisible === false,
    verify: "node scripts/probe.mjs --expect culled=0 targetVisible=true",
    first: "打印目标包围盒和相机 near/far，再调构图。",
  },
  {
    id: "three-shadow-bias",
    title: "阴影 bias / 条纹漏光",
    log: /shadow.{0,20}(bias|acne|peter)|shadowMap/i,
    probe: (p) => p.shadowBias !== undefined && p.shadowBias === 0,
    shot: (s) => s.shadowArtifacts === true,
    verify: "node scripts/probe.mjs --expect shadowArtifacts=false",
    first: "先调 bias / normalBias，再考虑分辨率；不要用关闭阴影掩盖。",
  },
  {
    id: "perf-batch-and-atlas",
    title: "合批 / 图集 / 每帧分配",
    log: /draw ?call.{0,20}(high|>\s*300)|GC.{0,20}(spike|16ms)/i,
    probe: (p) => (p.fps !== undefined && p.fps < 50) || (p.drawCalls !== undefined && p.drawCalls > 300) || (p.gcMs !== undefined && p.gcMs > 16),
    shot: () => false,
    verify: "node scripts/probe.mjs --expect fps>=55 drawCalls<200 gcMs<8 --seconds 60",
    first: "先看 draw call 与每帧分配，再谈优化算法。",
  },
  {
    id: "asset-path",
    title: "资源 404 / 路径大小写",
    log: /404|Failed to load|net::ERR|ENOENT|not found/i,
    probe: (p) => p.missingAssets !== undefined && p.missingAssets > 0,
    shot: (s) => s.missingPatches === true,
    verify: "node scripts/probe.mjs --expect missingAssets=0 --runs 3",
    first: "看 Network 的完整 URL，不要只看代码里的相对路径。",
  },
  {
    id: "canvas-resize",
    title: "画布拉伸 / DPR 不一致",
    log: /resize.{0,30}(stretch|blur|offset)|devicePixelRatio/i,
    probe: (p) => p.dprMismatch === true,
    shot: (s) => s.stretched === true,
    verify: "node scripts/probe.mjs --expect dprMismatch=false --widths 390,1024,1440",
    first: "同时更新 canvas 的 width/height 与 CSS 尺寸，再更新相机投影。",
  },
  {
    id: "audio-autoplay",
    title: "音频 autoplay 被拦截",
    log: /autoplay|AudioContext.{0,20}(suspended|not allowed)|NotAllowedError/i,
    probe: (p) => p.audioState !== undefined && p.audioState !== "running",
    shot: () => false,
    verify: "node scripts/probe.mjs --expect audioState=running --after-gesture",
    first: "把 AudioContext.resume() 放进真实用户手势，不要放页面加载时。",
  },
];

const norm = (v) => (typeof v === "string" ? v.toLowerCase() : v);

function matchLog(card, logs) {
  if (!logs || !logs.length) return false;
  return logs.some((line) => card.log.test(String(line)));
}

function matchProbe(card, probe) {
  if (!probe || !Object.keys(probe).length) return false;
  try {
    return !!card.probe(probe);
  } catch {
    return false;
  }
}

function matchShot(card, shot) {
  if (!shot || !Object.keys(shot).length) return false;
  try {
    return !!card.shot(shot);
  } catch {
    return false;
  }
}

function scoreCase(c) {
  const logs = c.logs || [];
  const probe = c.probe || {};
  const shot = c.screenshot || c.shot || {};
  const visualOnly = logs.length === 0 && Object.keys(probe).length === 0;
  const ranked = CARDS.map((card, index) => {
    const hit = { log: matchLog(card, logs), probe: matchProbe(card, probe), shot: matchShot(card, shot) };
    let score = (hit.log ? W.log : 0) + (hit.probe ? W.probe : 0) + (hit.shot ? W.shot : 0);
    // A second independent channel is stronger than one channel twice.
    const channels = Object.values(hit).filter(Boolean).length;
    if (channels >= 2) score += 0.08;
    if (visualOnly) score = Math.min(score, 0.55);
    return { card, hit, channels, score: Math.min(0.98, score), index };
  }).sort((a, b) => b.score - a.score || a.index - b.index);

  const top = ranked[0];
  const second = ranked[1];
  const unknown = top.score < 0.15;
  const routed = unknown ? "unknown" : top.card.id;
  const confidence = unknown ? 0 : +top.score.toFixed(2);

  return {
    case: c.id || "(unnamed)",
    tier: c.tier || "",
    routed,
    confidence,
    runner_up: unknown || !second ? null : { id: second.card.id, confidence: +second.score.toFixed(2) },
    evidence: {
      look: visualOnly ? "only screenshot; visual-only evidence" : describeShot(shot),
      listen: logs.length ? logs.slice(0, 3).join(" | ").slice(0, 240) : "(no log)",
      probe: Object.keys(probe).length ? JSON.stringify(probe).slice(0, 220) : "(no probe)",
    },
    verify: unknown ? "collect log + probe + screenshot first" : top.card.verify,
    first_move: unknown ? "没有足够证据，不分诊。" : top.card.first,
    visual_only: visualOnly,
    note: unknown
      ? "no card above 0.15; refuse to route"
      : `${top.hit.log ? "log " : ""}${top.hit.probe ? "probe " : ""}${top.hit.shot ? "shot " : ""}`.trim(),
  };
}

function describeShot(s) {
  if (!s || !Object.keys(s).length) return "(no screenshot stats)";
  const bits = [];
  if (s.nonEmpty !== undefined) bits.push(`nonEmpty=${s.nonEmpty}`);
  if (s.meanLuma !== undefined) bits.push(`meanLuma=${s.meanLuma}`);
  if (s.edgeDensity !== undefined) bits.push(`edge=${s.edgeDensity}`);
  if (s.metalLuma !== undefined) bits.push(`metalLuma=${s.metalLuma}`);
  if (s.uiOverflow) bits.push("uiOverflow");
  if (s.stretched) bits.push("stretched");
  if (s.shadowArtifacts) bits.push("shadowArtifacts");
  if (s.targetVisible === false) bits.push("targetVisible=false");
  if (s.missingPatches) bits.push("missingPatches");
  return bits.join(" · ") || JSON.stringify(s).slice(0, 160);
}

function readCases(file) {
  const raw = JSON.parse(fs.readFileSync(file, "utf8"));
  if (Array.isArray(raw)) return raw;
  if (Array.isArray(raw.cases)) return raw.cases;
  return [raw];
}

function main() {
  const args = process.argv.slice(2);
  const inIdx = args.indexOf("--in");
  if (inIdx < 0 || !args[inIdx + 1]) {
    console.error("usage: node scripts/triage.mjs --in <case.json|cases.json> [--all] [--out <file>]");
    process.exit(2);
  }
  const file = path.resolve(args[inIdx + 1]);
  const cases = readCases(file);
  const all = args.includes("--all") || Array.isArray(JSON.parse(fs.readFileSync(file, "utf8")));
  const results = cases.map(scoreCase);
  const payload = all ? results : results[0];
  const outIdx = args.indexOf("--out");
  const text = JSON.stringify(payload, null, 2);
  if (outIdx >= 0 && args[outIdx + 1]) {
    fs.writeFileSync(path.resolve(args[outIdx + 1]), text + "\n", "utf8");
    console.log(`wrote ${args[outIdx + 1]} (${results.length} case${results.length > 1 ? "s" : ""})`);
  } else {
    console.log(text);
  }
}

export { CARDS, scoreCase };

const isMain = process.argv[1] && import.meta.url === pathToFileURL(path.resolve(process.argv[1])).href;
if (isMain) main();
