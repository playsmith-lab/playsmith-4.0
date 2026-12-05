# PLAYSMITH

**A deterministic foundry for small-model game specs.** The model fills one JSON object; the compiler — not the model — owns the code that turns it into a playable, exportable game.

`brief → spec → compile → playtest ×3 personas → 10 gates → bounded repair (≤4) → ship`

## Why it exists

Small models are bad at writing a whole game and good at filling a small form. PLAYSMITH keeps the model inside that form and moves everything that can crash, hang or look wrong into code that was written and tested once.

## 5-minute verify

```bash
npm test                                              # 1,342 assertions in 3 layers
npm run conductor -- verify --briefs briefs/td        # 20/20 tower-defense briefs
npm run doctor                                        # 10/10 injected failures repaired
npm run e2e                                           # 12/12 Playwright headless checks
```

Expected:

```
LAYERS  STATIC 214  INVARIANT 368  BEHAVIOR 760  TOTAL 1342
ALL PASS
briefs 20 · passed 20 · behaviorChecks 760
cases 10 · fixed 10 · failed 0
E2E PASS  (12 checks)
```

No `npm install`. Node ≥ 18. No API key. A local OpenAI-compatible endpoint is optional; both Qwen2.5-0.5B and 1.5B were verified on CPU (`7.1 s` / `11.6 s`), with the 1.5B-generated level passing its own 1800-step self-test.

## Two genres, two entry points

- **Arena** — the workbench, `index.html`. One brief, 9 matches (3 personas × 3 seeds), 10 hard gates, at most 4 numeric repair rounds, one self-contained HTML export.
- **Tower defense** — `tools/conductor.mjs`. A CLI genre router with its own spec compiler, six simulation gates, 20 briefs, single-file export. It is not a second button in the workbench.

## What it refuses

- It does not let the model emit JavaScript, HTML, CSS or shell.
- It does not export a candidate while a gate is red.
- It does not claim all genres: arena is the workbench, tower defense is a separate package.
- It does not turn `not_run` into a success story.

## Docs

- [`docs/QUICKSTART-5MIN.md`](docs/QUICKSTART-5MIN.md) — the judge path.
- [`docs/EVIDENCE-INDEX.md`](docs/EVIDENCE-INDEX.md) — every claim → command → file.
- [`docs/KNOWN-MISMATCHES.md`](docs/KNOWN-MISMATCHES.md) — version aliases and whitelisted history.
- [`SKILL.md`](SKILL.md) — agent-facing contract.

MIT.
