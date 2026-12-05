# ECHO DEFENSE · second-genre experiment (v4.1)

This folder is the second genre, not a second workbench.

The main PLAYSMITH compiler still emits single-run **arena** specs. This experiment asks a narrower question: does the five-function contract survive a different genre? It is a path/lane tower defense with its own spec, deterministic simulation, snapshot/restore, and a real self-test.

```js
const game = PLAYSMITH_TD.mount(canvas, spec); // mount
game.step(dt);                                  // fixed-step simulation
game.render();                                  // draw only, never mutate
const snap = game.snapshot();                   // plain JSON
game.restore(snap);                             // exact resume
```

## What is actually simulated

- 12×7 grid, a 7-waypoint corridor, 8 waves, 4 enemy types, 3 tower types.
- Three towers: **PULSE** (single target beam), **FROST** (slow), **MORTAR** (splash projectile).
- Build validation rejects path cells, occupied cells, out-of-bounds cells and insufficient energy.
- Enemies leak at the exit and subtract LIVES; energy is earned only by kills.
- Fixed timestep (`1/60`) with an accumulator. No `Math.random()` in the simulation.
- Snapshot includes towers, enemies, projectiles, beams, spawn queue, accumulator and economy; restore replays exactly.

## Run

```bash
# direct
start index.html          # Windows
open index.html           # macOS

# or via the repo server
npm run serve
# http://127.0.0.1:8123/examples/echo-defense/
```

Click a tower card (or `1/2/3`), then click an empty grid cell. **自动布防** places four demo towers; **运行自检** runs the headless determinism check.

## v4.1 · AI forge

`forge.html` is a narrow brief → curve path. A local OpenAI-compatible model (verified with Qwen2.5-1.5B-Instruct Q4_K_M through llama.cpp) returns:

```json
{"title":"...","cn":"...","tagline":"...","seed":10000,"lives":20,"energy":220,"duration":180,
 "wave1":1.0,"wave2":1.2,"wave3":1.4,"wave4":1.6,"wave5":1.8,"wave6":2.0,
 "pulseBias":1.0,"frostBias":0.95,"mortarBias":1.1,"bossWave":6}
```

`forge.js` clamps the numbers, expands the curve into six waves, applies tower biases, and mounts the result. It is **not** a full-spec generator: the model does not write 6 wave objects or tower stats line by line. Failure shows `FALLBACK` and a rule spec; it never pretends the LLM succeeded. Open it via the repo server (not `file://`) so the browser can call the local endpoint:

```bash
npm run serve
# http://127.0.0.1:8123/examples/echo-defense/forge.html
```

Verified browser evidence: `evidence/v41-forge.json` (5752ms, 6 waves, selftest PASS) and `evidence/v41-custom.json` (generated spec survives `index.html?custom=1`).

## Measured self-test

Filled from the browser run in `evidence/td-selftest.json` once the page is opened. The expected contract is:

```
SELF-TEST PASS
  1800 steps · hash ...
  +600 steps · hash ...
  restore +600 · hash ...
  deterministic YES · finite YES · kills > 0 · towers 4
```

## Honest boundary

- This is **not** wired into the AI brief → arena compiler. `forge.html` only turns a brief into a 6-step curve + tower biases; the compiler expands it. You cannot type a brief and get a fully AI-authored tower-defense spec.
- It does **not** use the 10 arena gates. Arena gates like `band_rookie` and `not_sponge` do not apply to tower defense; pretending they did would be dishonest.
- It is a **genre-agnostic runtime proof** plus a narrow AI curve experiment, not a claim that PLAYSMITH already generates every genre.
- It has no human playtest yet. The self-test proves determinism and basic playability, not fun.
