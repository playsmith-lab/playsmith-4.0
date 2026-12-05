# Architecture

PLAYSMITH is a **compiler with a model-shaped hole**. The model fills one JSON object; everything that can crash, hang, leak or look wrong is owned by code that was written and tested once.

```
brief
  │
  ▼
intent layer ──────────────► spec (JSON, schema-clamped)
  │  LLM endpoint optional          │
  │  rules fallback always available │
  ▼                                  ▼
SOURCE chip                  compiler (fixed JS)
                                     │
              ┌──────────────────────┼──────────────────────┐
              ▼                      ▼                      ▼
        player runtime        3 personas × N matches    gate engine
        (deterministic)       (veteran/rookie/chaos)    (10 hard gates)
              │                      │                      │
              └──────────────────────┴──────────────────────┘
                                     │
                             all gates pass?
                               │            │
                              yes           no
                               │            └──► bounded repair (≤4)
                               ▼                  numbers only
                        export single HTML        │
                                                  └──► still failing? REFUSED
```

## 1. Intent layer

The workbench accepts either:

- an **LLM** response from an OpenAI-compatible endpoint (ModelScope inference API by default), or
- a **rules** compiler that fills the same schema deterministically.

The `SOURCE` chip shows which path produced the current spec (`LLM`, `FALLBACK`, `RULES`) and `#llmNote` records the last result (model name, latency, or the HTTP error that triggered fallback). A failed LLM call is not a failed forge: the rules path still produces a valid spec, and the UI says so.

The model's entire output contract is the schema in [`spec-schema.md`](spec-schema.md). It never emits JavaScript, HTML, CSS or a shell command.

## 2. Compiler

The compiler is plain JavaScript embedded in `index.html`. It:

1. parses the spec (rejecting malformed JSON),
2. clamps every numeric field into its safe range,
3. fills defaults for missing optional fields,
4. rejects cross-reference errors (a wave referencing an unknown enemy, a backwards `at`),
5. instantiates the runtime with the normalized spec.

This is gate 1 (`compile`). A spec that fails here never reaches a match.

## 3. Runtime

The runtime is a fixed top-down arena loop:

- fixed logical resolution 800×450, scaled to the window;
- player movement, dash, auto-fire, projectiles, contact damage, i-frames;
- enemy archetypes: chaser, ranged (`fire`), charger (`charge`), splitter (built-in), boss (`boss`);
- waves from `spec.waves`, with per-wave HP/speed multipliers and spawn gaps;
- pickups, magnet, heal;
- HUD, palette, screen shake / hit-stop / bloom from `spec.juice`.

Two properties matter for the gates:

**Determinism.** Given `(spec, seed)`, the simulation is a pure function of the step sequence. It does not read wall-clock time inside `step(dt)`. The browser probe calls `step(seconds)` directly instead of waiting for `requestAnimationFrame`, so a hidden tab (which throttles rAF to ~1 Hz) cannot fake a blank-canvas failure.

**Snapshotability.** The runtime can serialize its state, run forward, restore, and run forward again to the same hash. This is what makes a failure reproducible and a repair verifiable. The five-function adapter in [`../examples/five-functions`](../examples/five-functions) demonstrates the same contract in ~400 lines.

## 4. Personas and matches

Every candidate runs `N` matches per persona:

| Persona | What it does | Why it exists |
|---|---|---|
| `veteran` | aims well, dashes, keeps distance | checks the ceiling: a good player should not trivialize the game |
| `rookie` | aims late, eats hits, moves little | checks the floor: a new player should not be deleted in 10 s |
| `chaos` | random-ish movement, ignores telegraphs | checks robustness: no strategy should break the simulation |

The default run is 9 matches (3 personas × 3 seeds); with up to four repair rounds the cap is 45. The result table shows each candidate's score and which gate failed; a candidate is never selected on score alone if a gate is red.

## 5. The 10 gates

A gate is a predicate over the match set, not a vibe. The table below is the contract; the ids match the UI.

| Gate | Pass condition (informal) | Failure it catches |
|---|---|---|
| `compile` | spec normalizes; runtime instantiates; 0 exceptions | malformed or contradictory spec |
| `execute` | every match reaches `won`/`lost` before the time cap | infinite loop, stuck spawner, NaN position |
| `softlock` | no match spends > 12 s without a kill, hit, or wave change | unkillable enemy, unreachable spawn |
| `determinism` | two runs of `(spec, seed)` produce the same hash | hidden `Math.random()`, wall-clock dependency |
| `band_vet` | veteran finish time inside the target band | too easy for a skilled player |
| `band_rookie` | rookie finish time inside the target band | too brutal for a new player |
| `spread` | persona outcomes differ by a meaningful margin | one strategy dominates every persona |
| `not_sponge` | player DPS can kill a wave within its budget | enemies that absorb infinite damage |
| `progression` | difficulty is non-decreasing across waves | flat or inverted curve |
| `burst` | no single event removes more than the burst budget | one-frame wipe, unfair damage spike |

The exact numeric bands are part of the compiler and are intentionally not configurable from the spec: a model cannot vote itself an easier gate.

## 6. Repair loop

If a candidate fails, the repair loop may change **numbers only**:

- player HP / speed / damage / rate / projectile count;
- enemy HP / speed / damage;
- wave counts / HP multiplier / speed multiplier / gap.

It may **not**:

- add or remove code, fields or gates;
- change the schema or the target bands;
- raise the 4-round bound;
- export a failing candidate.

Each round re-runs the full match set. If four rounds cannot turn every gate green, the workbench reports `REFUSED` and keeps the last valid spec visible. A refusal is a correct result: the tool's promise is "never ship a broken game", not "always ship".

## 7. Export

Export produces one HTML file with:

- the runtime (same code as the workbench, minified only by concatenation),
- the exact normalized spec,
- the palette and HUD,
- no network requests, no external fonts, no CDN.

Measured export: **60,462 B** for the bundled `neon-requiem` sample. A fresh v3.4 probe export was **60,879 B** (`glass-orbit`), canvas 800×450, 53% bright pixels, 2% inter-frame change.

Before download, the workbench runs a self-test in a hidden iframe:

```
SELF-TEST PASS · canvas 800×450 · 53% 亮像素 · 帧间差异 2% · 0 error · 单文件自启动并在动
```

The check is deliberately blunt: the canvas must not be blank, consecutive frames must differ, and the error array must be empty. If it fails, the download is blocked.

> The v3.1→v3.2 fix is a good example of why this check exists: a hidden iframe throttles `requestAnimationFrame`, so the old probe saw zero inter-frame change and reported `SELF-TEST FAIL · canvas 空白` even though the exported file was fine. The fix was a deterministic `step(seconds)` entry point and a `srcdoc` iframe, not a relaxed check.

## 8. Skills as separate products

The workbench is for small models. The two skills cover the parts a small model cannot do:

- **`gaze`** is for a 27B-class model that can see a screenshot but needs discipline: three channels (log 0.45, probe 0.35, screenshot 0.15), 12 symptom cards, an `unknown` answer when evidence is thin.
- **`delivery-discipline`** is for a strong model that can build anything but forgets the last 30 seconds: seven human-visible checks, `PASS` / `FIX FIRST` / `BLOCK`.

Both are packaged as `.skill` (ZIP with a top-level folder and `SKILL.md`) and also shipped as readable source under [`../skills`](../skills).

## 9. Deliberate non-goals

- **Not a general game engine.** One genre, one runtime, one export shape.
- **Not a model trainer.** No fine-tuning, no prompt marketplace.
- **Not a hosted service.** The workbench is a static file; the optional LLM call is the only network dependency.
- **Not a replacement for a human designer.** The model picks numbers; a human decides whether the result is worth shipping.

These boundaries are what make the 10 gates meaningful. A tool that tries to do everything cannot promise anything.

## 10. File map

| Path | Role |
|---|---|
| `index.html` | workbench, compiler, runtime, gates, export |
| `examples/*/spec.json` | three valid specs with different balance/palette |
| `examples/five-functions/` | minimal reuse contract |
| `tests/run.mjs` | schema + gate-id + skill assertions |
| `tools/serve.mjs` | zero-dependency static server |
| `skills/gaze/` | triage router, fixtures, references |
| `skills/delivery-discipline/` | eye-check, demos, references |
| `docs/创作手记.md` | the real build log |
| `evidence/` | browser screenshots and probe output |
