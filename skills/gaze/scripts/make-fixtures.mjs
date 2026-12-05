#!/usr/bin/env node
/**
 * Build the 40-case GAZE fixture set.
 * 24 synthetic (12 cards × clear/thin) + 10 realistic + 4 unknown + 2 conflict = 40.
 * Run: node scripts/make-fixtures.mjs
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const OUT = path.resolve(__dirname, "../fixtures/cases.json");

const cards = [
  {
    id: "phaser-scene-boot-order",
    log: "TypeError: Cannot read properties of undefined (reading 'add') at Scene.create (game.js:47)",
    probe: { entities: 0, fps: 60 },
    shot: { nonEmpty: 0.01, meanLuma: 3 },
    thin: "log",
  },
  {
    id: "phaser-arcade-physics",
    log: "TypeError: this.physics.add.collider is not a function",
    probe: { collisions: 0, wallPass: true },
    shot: {},
    thin: "probe",
  },
  {
    id: "phaser-input-pointer",
    log: "pointerdown handler failed: event target is null",
    probe: { clickHits: 0, clickOffset: 24 },
    shot: { clickOffset: 24 },
    thin: "probe",
  },
  {
    id: "phaser-ui-safe-area",
    log: "UI overflow: button outside canvas safe area",
    probe: { hScroll: true, uiOutside: true },
    shot: { uiOverflow: true, nonEmpty: 0.62 },
    thin: "shot",
  },
  {
    id: "three-color-space-and-env",
    log: "THREE.WebGLRenderer: outputColorSpace is not sRGB; envMap is null",
    probe: { envMap: false },
    shot: { metalLuma: 4, meanLuma: 42 },
    thin: "shot",
  },
  {
    id: "three-gltf-load-order",
    log: "GLTFLoader: parse error Unexpected token < in JSON at position 0",
    probe: { meshCount: 3, expectedMeshes: 8 },
    shot: { missingPatches: true },
    thin: "probe",
  },
  {
    id: "three-camera-frustum",
    log: "camera frustum culled 12 objects; near/far may be wrong",
    probe: { culled: 12 },
    shot: { targetVisible: false },
    thin: "shot",
  },
  {
    id: "three-shadow-bias",
    log: "shadow acne detected: shadow.bias = 0",
    probe: { shadowBias: 0 },
    shot: { shadowArtifacts: true },
    thin: "shot",
  },
  {
    id: "perf-batch-and-atlas",
    log: "draw calls 412 > 300; GC spike 22ms",
    probe: { fps: 38, drawCalls: 412, gcMs: 22 },
    shot: {},
    thin: "probe",
  },
  {
    id: "asset-path",
    log: "GET /assets/Player.png 404 (Not Found)",
    probe: { missingAssets: 1 },
    shot: { missingPatches: true },
    thin: "log",
  },
  {
    id: "canvas-resize",
    log: "resize: canvas stretched after window resize; devicePixelRatio mismatch",
    probe: { dprMismatch: true },
    shot: { stretched: true },
    thin: "probe",
  },
  {
    id: "audio-autoplay",
    log: "AudioContext was not allowed to start (autoplay policy)",
    probe: { audioState: "suspended" },
    shot: {},
    thin: "log",
  },
];

const cases = [];
for (const c of cards) {
  cases.push({
    id: `syn-${c.id}-clear`,
    expected: c.id,
    tier: "synthetic-clear",
    source: "generated from card signals; all three channels",
    screenshot: c.shot,
    logs: [c.log],
    probe: c.probe,
  });
  const thinCase = {
    id: `syn-${c.id}-thin-${c.thin}`,
    expected: c.id,
    tier: "synthetic-thin",
    source: `generated; only ${c.thin} channel`,
    screenshot: c.thin === "shot" ? c.shot : {},
    logs: c.thin === "log" ? [c.log] : [],
    probe: c.thin === "probe" ? c.probe : {},
  };
  cases.push(thinCase);
}

const real = [
  {
    id: "real-black-screen-undefined-add",
    expected: "phaser-scene-boot-order",
    tier: "realistic",
    source: "PLAYSMITH 实测：黑屏 + undefined.add",
    screenshot: { nonEmpty: 0.008, meanLuma: 0 },
    logs: [
      "GET /assets/bg.png 404 (Not Found)",
      "TypeError: Cannot read properties of undefined (reading 'add') at BootScene.create (boot.js:52)",
    ],
    probe: { entities: 0, fps: 60, missingAssets: 0 },
  },
  {
    id: "real-walk-through-wall",
    expected: "phaser-arcade-physics",
    tier: "realistic",
    source: "PLAYSMITH 实测：角色穿墙",
    screenshot: { nonEmpty: 0.55 },
    logs: ["collider registered but overlap never fires", "player x=812 wall x=800"],
    probe: { collisions: 0, wallPass: true, fps: 60 },
  },
  {
    id: "real-passport-click-through",
    expected: "phaser-input-pointer",
    tier: "realistic",
    source: "对手手记：规则书点穿护照",
    screenshot: { nonEmpty: 0.72, clickOffset: 31 },
    logs: ["pointerdown at (840,512) mapped to world (771,470)"],
    probe: { clickHits: 0, clickOffset: 31 },
  },
  {
    id: "real-hud-clipped-390",
    expected: "phaser-ui-safe-area",
    tier: "realistic",
    source: "移动端 390 宽回归",
    screenshot: { nonEmpty: 0.66, uiOverflow: true },
    logs: ["viewport 390x844; HUD width 512"],
    probe: { hScroll: true, uiOutside: true },
  },
  {
    id: "real-metal-helmet-black",
    expected: "three-color-space-and-env",
    tier: "realistic",
    source: "对手手记：PBR 金属全黑",
    screenshot: { nonEmpty: 0.58, metalLuma: 3, meanLuma: 48 },
    logs: ["THREE.WebGLRenderer: texture colorSpace is NoColorSpace"],
    probe: { envMap: false, fps: 60 },
  },
  {
    id: "real-glb-missing-arm",
    expected: "three-gltf-load-order",
    tier: "realistic",
    source: "3D 模型缺件",
    screenshot: { nonEmpty: 0.61, missingPatches: true },
    logs: ["GLTFLoader: mesh 'arm_L' missing after parse"],
    probe: { meshCount: 5, expectedMeshes: 7 },
  },
  {
    id: "real-camera-cut-model",
    expected: "three-camera-frustum",
    tier: "realistic",
    source: "相机 near 裁切",
    screenshot: { nonEmpty: 0.49, targetVisible: false },
    logs: ["camera near=1.2; target bbox min z=0.8"],
    probe: { culled: 4 },
  },
  {
    id: "real-shadow-stripes",
    expected: "three-shadow-bias",
    tier: "realistic",
    source: "阴影条纹",
    screenshot: { nonEmpty: 0.63, shadowArtifacts: true },
    logs: ["shadow acne on floor; bias 0"],
    probe: { shadowBias: 0 },
  },
  {
    id: "real-38fps-412-drawcalls",
    expected: "perf-batch-and-atlas",
    tier: "realistic",
    source: "性能回归",
    screenshot: { nonEmpty: 0.7 },
    logs: ["fps 38 after wave 8; draw calls 412"],
    probe: { fps: 38, drawCalls: 412, gcMs: 22 },
  },
  {
    id: "real-case-sensitive-404",
    expected: "asset-path",
    tier: "realistic",
    source: "部署后大小写 404",
    screenshot: { nonEmpty: 0.52, missingPatches: true },
    logs: ["GET /Assets/player.PNG 404 (Not Found)"],
    probe: { missingAssets: 2 },
  },
];
cases.push(...real);

const unknown = [
  {
    id: "unknown-normal-play",
    expected: "unknown",
    tier: "unknown",
    source: "正常游戏，不应路由",
    screenshot: { nonEmpty: 0.71, meanLuma: 92 },
    logs: ["game started; wave 3"],
    probe: { fps: 60, entities: 24, drawCalls: 80 },
  },
  {
    id: "unknown-pause-menu",
    expected: "unknown",
    tier: "unknown",
    source: "暂停菜单，不应路由",
    screenshot: { nonEmpty: 0.64, meanLuma: 70 },
    logs: ["user pressed pause"],
    probe: { paused: true, fps: 60 },
  },
  {
    id: "unknown-score-only",
    expected: "unknown",
    tier: "unknown",
    source: "只有分数，不应路由",
    screenshot: { nonEmpty: 0.8 },
    logs: [],
    probe: { score: 1200 },
  },
  {
    id: "unknown-localstorage",
    expected: "unknown",
    tier: "unknown",
    source: "存档配额，不在 12 卡内",
    screenshot: { nonEmpty: 0.62 },
    logs: ["QuotaExceededError: localStorage quota exceeded"],
    probe: { saveBytes: 5200000 },
  },
];
cases.push(...unknown);

// Two deliberate conflicts: the root cause is X but another card has
// stronger surface evidence. These are scored as errors on purpose.
cases.push({
  id: "conflict-fps-shadow",
  expected: "perf-batch-and-atlas",
  tier: "conflict",
  source: "根因是 draw call 爆炸；阴影日志是干扰项",
  screenshot: { nonEmpty: 0.69, shadowArtifacts: true },
  logs: ["shadow acne detected", "fps 40; draw calls 420"],
  probe: { fps: 40, drawCalls: 420 },
});
cases.push({
  id: "conflict-gltf-404",
  expected: "three-gltf-load-order",
  tier: "conflict",
  source: "根因是 GLTF parse error；404 是字体资源干扰",
  screenshot: { nonEmpty: 0.6, missingPatches: true },
  logs: ["GET /fonts/ui.woff2 404", "GLTFLoader: parse error Unexpected token <"],
  probe: { meshCount: 4, expectedMeshes: 8, missingAssets: 1 },
});

fs.mkdirSync(path.dirname(OUT), { recursive: true });
fs.writeFileSync(OUT, JSON.stringify({ version: "1.0.0", total: cases.length, cases }, null, 2), "utf8");
console.log(`wrote ${OUT} (${cases.length} cases)`);
