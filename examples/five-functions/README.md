# Five functions · minimal integration

This folder exists to answer one judge question: **"Can another creator actually reuse this without adopting the whole workbench?"**

The answer is a 5-function contract:

```js
const game = PLAYSMITH_FIVE.mount(canvas, spec); // mount
game.step(dt);                                   // advance simulation, deterministic
game.render();                                   // draw only, never mutate
const snap = game.snapshot();                    // plain JSON state
game.restore(snap);                              // resume exactly
```

`adapter.js` is a single classic script (no modules, no build) so `index.html` opens directly from `file://` on Windows and macOS. It implements a deliberately small arena game:

- auto-aim at the nearest enemy, WASD/arrows to move
- waves from `spec.waves`, enemy stats from `spec.enemies`
- pickups, contact damage, i-frames, boss flag
- palette from `spec.meta.palette` (`neon` / `ember` / `mono`)

It is **not** the full runtime: no gates, no repair loop, no export. It is the smallest honest proof that a spec can drive a game with a replaceable renderer.

## Run

```bash
# direct
start index.html          # Windows
open index.html           # macOS

# or via the repo server
npm run serve
# http://127.0.0.1:8123/examples/five-functions/
```

## Measured self-test

The **运行自检 / SELF-TEST** button runs 900 steps headless, records a hash, runs 180 more, restores the snapshot, runs the same 180 again, and compares:

```
SELF-TEST PASS
  900 steps · hash b3806b85
  +180 steps · hash 12cf9293
  restore +180 · hash 12cf9293
  deterministic YES · finite YES · shots 48 · kills 22 · status running
  3ms · window.__FIVE_OK written
```

Probe: ego-browser (Chromium), 640×360 canvas, `file://` load, 2026-12-02.
Screenshot: [`../../evidence/five-selftest.png`](../../evidence/five-selftest.png).

The result object is also exposed as `window.__FIVE_OK` for CI-style checks:

```js
{ ok: true, h1: "b3806b85", h2: "12cf9293", h3: "12cf9293", finite: true, shots: 48, kills: 22, status: "running", ms: 3 }
```

## Why snapshot/restore matters

A gate engine needs to replay a failure. If `restore()` cannot reproduce the exact next 180 frames, a bug report is not reproducible, and the "bounded repair" loop has no ground truth. The self-test checks exactly that: `h2 === h3` after a restore.

## Reuse notes

- Replace `render()` with your own renderer; the simulation does not read the canvas.
- `mount(null, spec, { headless: true })` runs without a DOM canvas, as the self-test does.
- `snapshot()` returns plain JSON — store it in a file, send it over a socket, diff it.
- The adapter is MIT, like the rest of the repo. Attribution not required.
