/**
 * Loads the deterministic tower-defense adapter in a bare VM and exposes the
 * few helpers the gates need. No browser, no canvas, no dependencies.
 */
import fs from "node:fs";
import vm from "node:vm";

const ADAPTER_SRC = fs.readFileSync(
  new URL("../examples/echo-defense/adapter.js", import.meta.url),
  "utf8",
);

export function bootAdapter() {
  const sandbox = { console };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  vm.createContext(sandbox);
  vm.runInContext(ADAPTER_SRC, sandbox, { filename: "adapter.js" });
  return sandbox.PLAYSMITH_TD;
}

export function mount(spec) {
  const TD = bootAdapter();
  return TD.mount(null, spec, { headless: true, width: 960, height: 540 });
}

/** Rasterize the corridor into grid cells; used to reject path cells. */
export function pathCells(spec) {
  const cols = spec.meta.grid.cols;
  const rows = spec.meta.grid.rows;
  const set = new Set();
  const pts = spec.meta.path;
  for (let i = 0; i < pts.length - 1; i++) {
    const [x1, y1] = pts[i];
    const [x2, y2] = pts[i + 1];
    const dx = Math.sign(x2 - x1);
    const dy = Math.sign(y2 - y1);
    let x = x1;
    let y = y1;
    for (let guard = 0; guard < 64; guard++) {
      if (x >= 0 && y >= 0 && x < cols && y < rows) set.add(`${x},${y}`);
      if (x === x2 && y === y2) break;
      x += dx;
      y += dy;
    }
  }
  return set;
}

export function firstEmptyCell(spec) {
  const cells = pathCells(spec);
  for (let r = 0; r < spec.meta.grid.rows; r++) {
    for (let c = 0; c < spec.meta.grid.cols; c++) {
      if (!cells.has(`${c},${r}`)) return { col: c, row: r };
    }
  }
  return null;
}

export function simulate(game, seconds, step = 1 / 60) {
  const n = Math.round(seconds / step);
  for (let i = 0; i < n; i++) game.step(step);
}

export function stateFinite(game) {
  const s = game.state;
  const nums = [s.energy, s.lives, s.damage, s.t];
  if (!nums.every((v) => Number.isFinite(v))) return false;
  return s.enemies.every(
    (e) => Number.isFinite(e.x) && Number.isFinite(e.y) && Number.isFinite(e.hp),
  );
}

/** A deterministic build plan: one tower per row cluster, never on the path. */
export function plan(spec) {
  const cells = pathCells(spec);
  const out = [];
  const types = ["pulse", "frost", "mortar"];
  for (let r = 0; r < spec.meta.grid.rows && out.length < 4; r++) {
    for (let c = 0; c < spec.meta.grid.cols && out.length < 4; c++) {
      if (!cells.has(`${c},${r}`)) out.push([types[out.length % 3], c, r]);
    }
  }
  return out;
}

export function buildPlan(game, planList) {
  return planList.filter(([type, c, r]) => !!game.build(type, c, r)).length;
}
