/**
 * Six tower-defense gates. Each check is a predicate over a spec or a real
 * headless simulation — never a string in a page.
 *
 *   path        corridor is inside the grid, axis-aligned, non-zero
 *   build       placement rules and energy accounting
 *   economy     start energy, kill rewards, no negative wallet
 *   deadlock    the sim advances, kills or leaks, stays finite
 *   determinism snapshot/restore and two independent runs agree
 *   export      one HTML file, no external script, spec + adapter embedded
 */
import { compileBrief } from "./td-brief.mjs";
import {
  mount,
  pathCells,
  firstEmptyCell,
  simulate,
  stateFinite,
  plan,
  buildPlan,
} from "./td-engine.mjs";
import { renderSingleFile, auditSingleFile } from "./td-export.mjs";

function cheapestTower(spec) {
  return Object.entries(spec.towers).sort((a, b) => a[1].cost - b[1].cost)[0];
}

export function runTdGates(spec, opts = {}) {
  const checks = [];
  const add = (gate, name, pass, detail = "") =>
    checks.push({ gate, name, pass: !!pass, detail });

  const grid = spec.meta.grid || {};
  const cols = grid.cols;
  const rows = grid.rows;
  const pts = spec.meta.path;

  // 1. path
  add("path", "grid cols/rows are integers", Number.isInteger(cols) && Number.isInteger(rows));
  add("path", "at least four waypoints", Array.isArray(pts) && pts.length >= 4);
  add("path", "starts outside the left edge", Array.isArray(pts) && pts[0][0] <= -1);
  add("path", "ends outside the right edge", Array.isArray(pts) && pts[pts.length - 1][0] >= cols);
  add(
    "path",
    "every segment is axis-aligned",
    Array.isArray(pts) &&
      pts.every((p, i) => i === 0 || p[0] === pts[i - 1][0] || p[1] === pts[i - 1][1]),
  );
  add(
    "path",
    "no zero-length segment",
    Array.isArray(pts) && pts.every((p, i) => i === 0 || p[0] !== pts[i - 1][0] || p[1] !== pts[i - 1][1]),
  );
  add("path", "rasterizes to at least one grid cell", pathCells(spec).size > 0);

  // 2. build
  const [cheapType, cheapDef] = cheapestTower(spec);
  add("build", "start energy covers the cheapest tower", spec.economy.start >= cheapDef.cost);
  const cell = firstEmptyCell(spec);
  add("build", "an empty cell exists", !!cell);
  const g = mount(spec);
  const built = cell ? g.build(cheapType, cell.col, cell.row) : null;
  add("build", "empty cell accepts a tower", !!built);
  add("build", "tower count increments", g.stats().towers === 1);
  add(
    "build",
    "energy is deducted exactly once",
    g.stats().energy === spec.economy.start - cheapDef.cost,
  );
  add("build", "same cell is rejected", cell ? g.build(cheapType, cell.col, cell.row) === null : false);
  const pathCell = [...pathCells(spec)].find((k) => {
    const [c, r] = k.split(",").map(Number);
    return c >= 0 && r >= 0 && c < cols && r < rows;
  });
  const [pc, pr] = pathCell ? pathCell.split(",").map(Number) : [-1, -1];
  add("build", "path cell is rejected", pathCell ? g.build(cheapType, pc, pr) === null : false);
  add("build", "out-of-bounds cell is rejected", g.build(cheapType, -1, 0) === null);
  const broke = mount({ ...spec, economy: { ...spec.economy, start: 0 } });
  add("build", "insufficient energy is rejected", broke.build(cheapType, cell.col, cell.row) === null);

  // 3. economy
  const reward = spec.waves.reduce((sum, w) => {
    const per = w.types.reduce((s, t) => s + (spec.enemies[t] ? spec.enemies[t].reward : 0), 0) / w.types.length;
    return sum + w.count * per;
  }, 0);
  add("economy", "kill reward is positive", reward > 0);
  add("economy", "kill reward is finite", Number.isFinite(reward));
  add("economy", "start + reward is finite", Number.isFinite(spec.economy.start + reward));
  const eco = mount(spec);
  buildPlan(eco, plan(spec));
  simulate(eco, 45);
  add("economy", "wallet never goes negative", eco.stats().energy >= 0);
  add("economy", "lives never go negative", eco.stats().lives >= 0);
  add("economy", "energy stays finite", Number.isFinite(eco.stats().energy));

  // 4. deadlock
  const dl = mount(spec);
  buildPlan(dl, plan(spec));
  const seconds = Math.min(90, spec.meta.duration);
  simulate(dl, seconds);
  add(
    "deadlock",
    "clock advances or the match ends early",
    Math.abs(dl.stats().t - seconds) < 0.2 || dl.stats().status !== "running",
  );
  add("deadlock", "at least one enemy spawned", dl.state.spawnIndex > 0);
  add("deadlock", "combat produced kills or leaks", dl.stats().kills + dl.stats().leaks > 0);
  add("deadlock", "status is running or terminal", ["running", "won", "lost"].includes(dl.stats().status));
  add("deadlock", "all coordinates stay finite", stateFinite(dl));
  add("deadlock", "no wave counter overflow", dl.stats().wave <= dl.stats().waves + 1);

  // 5. determinism
  const a = mount(spec);
  buildPlan(a, plan(spec));
  const h0 = a.hash();
  const saved = a.snapshot();
  simulate(a, 10);
  const h1 = a.hash();
  a.restore(saved);
  add("determinism", "restore returns the snapshot hash", a.hash() === h0);
  simulate(a, 10);
  add("determinism", "replay reaches the same hash", a.hash() === h1);
  const b = mount(spec);
  buildPlan(b, plan(spec));
  simulate(b, 10);
  add("determinism", "two independent runs agree", b.hash() === h1);
  add("determinism", "hash is an 8-char token", /^[0-9a-f]{8}$/.test(h1));

  // 6. export
  const html = renderSingleFile(spec);
  const audit = auditSingleFile(html, spec);
  add("export", "no external script tag", audit.noExternalScript);
  add("export", "adapter is embedded", audit.hasAdapter);
  add("export", "spec is embedded", audit.hasSpec);
  add("export", "canvas is present", audit.hasCanvas);
  add("export", "file is larger than 30 KB", audit.bytes > 30_000);
  add("export", "no leftover spec.js reference", !html.includes('src="spec.js"'));

  const ids = ["path", "build", "economy", "deadlock", "determinism", "export"];
  const gates = ids.map((id) => {
    const list = checks.filter((c) => c.gate === id);
    return { id, pass: list.length > 0 && list.every((c) => c.pass), checks: list.length };
  });

  return {
    ok: gates.every((g) => g.pass),
    gates,
    checks,
    behaviorChecks: checks.length,
    failedChecks: checks.filter((c) => !c.pass),
  };
}

export { compileBrief };
