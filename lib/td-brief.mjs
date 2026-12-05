/**
 * PLAYSMITH · TD brief compiler (rules path)
 *
 * The arena compiler lives in the workbench. This module is the deterministic
 * second-genre entry: a short brief becomes a tower-defense spec that obeys the
 * same contract — the model (or the human) proposes values, code clamps them.
 *
 * No randomness, no wall clock: the same brief always compiles to the same
 * spec. That is what makes a failed gate reproducible.
 */
import fs from "node:fs";

export const BASE_SPEC = JSON.parse(
  fs.readFileSync(new URL("../examples/echo-defense/spec.json", import.meta.url), "utf8"),
);

const clamp = (v, lo, hi, d) => {
  const n = Number(v);
  if (!Number.isFinite(n)) return d;
  return Math.max(lo, Math.min(hi, n));
};
const int = (v, lo, hi, d) => Math.floor(clamp(v, lo, hi, d));
const round2 = (v) => Math.round(v * 100) / 100;

const PATHS = [
  [[-1, 3], [2, 3], [2, 1], [6, 1], [6, 5], [10, 5], [12, 5]],
  [[-1, 1], [2, 1], [2, 5], [6, 5], [6, 2], [10, 2], [12, 2]],
  [[-1, 5], [3, 5], [3, 2], [7, 2], [7, 5], [10, 5], [12, 5]],
  [[-1, 2], [1, 2], [1, 4], [4, 4], [4, 1], [8, 1], [8, 4], [11, 4], [12, 4]],
];

const TITLES = [
  "ECHO DEFENSE", "LINE HELD", "SIGNAL LOST", "LAST CORRIDOR", "COLD RELAY",
  "NIGHT WATCH", "DEEP WARDEN", "PALE CIRCUIT", "IRON TIDE", "SILENT GATE",
  "ASH RELAY", "FROST LINE", "RED BEACON", "HOLLOW WARD", "STONE SIGNAL",
  "LOW ORBIT", "DUSK ARRAY", "NEON RAMPART", "QUIET SIEGE", "FINAL WARD",
];

function hashString(s) {
  let h = 2166136261;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return (h >>> 0) % 99991;
}

function slug(s) {
  return s.toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "").slice(0, 24) || "td";
}

function cleanTitle(raw, fallback) {
  const t = String(raw == null ? "" : raw).replace(/\s+/g, " ").trim();
  if (/^[A-Za-z0-9 '\-&]{2,18}$/.test(t)) return { value: t.toUpperCase(), changed: false };
  return { value: fallback, changed: t.length > 0 };
}

function cleanCn(raw) {
  const t = String(raw == null ? "" : raw).replace(/\s+/g, "").trim();
  if (/^[\u4e00-\u9fa5]{2,8}$/.test(t)) return t;
  return "回声防线";
}

function waveTypes(i) {
  const cycle = [
    ["runner"],
    ["runner", "swarm"],
    ["brute"],
    ["swarm"],
    ["runner", "brute"],
    ["swarm", "runner"],
    ["boss", "runner"],
    ["boss", "brute", "swarm"],
  ];
  return cycle[i % cycle.length];
}

export function buildWaves(count, duration, difficulty) {
  const waves = [];
  for (let i = 0; i < count; i++) {
    const at = Math.round((i * duration) / (count + 0.35));
    const types = waveTypes(i);
    const boss = types.includes("boss");
    const n = boss ? 6 + Math.floor(i / 2) : Math.min(24, 7 + i * 2);
    waves.push({
      at,
      count: n,
      types,
      hp: round2(clamp(0.9 + i * 0.13 * difficulty + (boss ? 0.15 : 0), 0.5, 4, 1)),
      speed: round2(clamp(0.98 + i * 0.018, 0.5, 4, 1)),
      gap: round2(clamp(0.95 - i * 0.055, 0.2, 4, 0.8)),
    });
  }
  return waves;
}

/**
 * @param {object|string} brief
 * @returns {{spec: object, source: "RULES", notes: string[]}}
 */
export function compileBrief(brief) {
  const b = typeof brief === "string" ? { title: brief } : (brief && typeof brief === "object" ? brief : {});
  const notes = [];

  const fallback = TITLES[hashString(String(b.title || "brief")) % TITLES.length];
  const t = cleanTitle(b.title, fallback);
  if (t.changed) notes.push("title 不合规，已降级为规则标题");

  const title = t.value;
  const cn = cleanCn(b.cn);
  const seed = int(b.seed, 1, 99999, hashString(title) || 7);
  const difficulty = clamp(b.difficulty, 0.75, 1.35, 1);
  const duration = int(b.duration, 120, 240, 180);
  const waveCount = int(b.waves, 6, 8, 7);
  const pathIndex = int(b.path, 0, PATHS.length - 1, seed % PATHS.length);

  const spec = JSON.parse(JSON.stringify(BASE_SPEC));
  spec.meta.id = slug(title);
  spec.meta.title = title;
  spec.meta.cn = cn;
  spec.meta.tagline = String(b.tagline || "把回声塔插进走廊，让漏过去的敌人变成下一次警报。").slice(0, 60);
  spec.meta.seed = seed;
  spec.meta.duration = duration;
  spec.meta.palette = ["neon", "ember", "mono", "deep"].includes(b.palette) ? b.palette : "neon";
  spec.meta.path = PATHS[pathIndex].map((p) => [p[0], p[1]]);

  spec.economy.start = int(b.energy, 160, 360, 220);
  spec.economy.lives = int(b.lives, 10, 30, 20);

  spec.waves = buildWaves(waveCount, duration, difficulty);

  for (const key of Object.keys(spec.towers)) {
    const bias = clamp(b[`${key}Bias`], 0.85, 1.15, 1);
    spec.towers[key].damage = round2(spec.towers[key].damage * bias);
    spec.towers[key].rate = round2(spec.towers[key].rate * clamp(b[`${key}Rate`], 0.9, 1.1, 1));
  }

  notes.push(`genre=tower-defense, path=#${pathIndex}, waves=${waveCount}, duration=${duration}s`);
  return { spec, source: "RULES", notes };
}

export { clamp, int, round2 };
