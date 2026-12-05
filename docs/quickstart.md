# Quickstart

## 0. Requirements

- A browser (Chrome/Edge/Safari/Firefox).
- Node.js ≥ 20 **only** for `npm test` and `npm run serve`; the workbench itself has no build step.

## 1. Open the workbench

Directly:

```bash
start index.html      # Windows
open index.html       # macOS
```

Or with the zero-dependency server:

```bash
npm run serve
# http://127.0.0.1:8123/
```

The workbench is one HTML file. There is no `npm install`, no bundler, no CDN.

## 2. Forge a game

1. Type a brief in the left panel, or press one of the three prescription chips (they are balanced starting points, not the only options).
2. Press **铸造 / FORGE**.
3. Watch the candidate table. The default run is 9 matches (3 personas × 3 seeds), with up to 45 across repair rounds.
4. Read the **10 gates** panel. All ten must be green.
5. Press **导出 / EXPORT**.
6. Confirm the self-test line: `SELF-TEST PASS · ... · 0 error`.
7. Open the downloaded HTML. It runs offline.

If the `SOURCE` chip says `FALLBACK`, the model endpoint failed and the rules compiler produced the spec. That is a supported path; the export is still valid.

## 3. Use one of the example specs

Each example is a valid `spec.json`:

```
examples/neon-requiem/spec.json   # default, neon palette
examples/ash-vector/spec.json     # ember palette, glass cannon
examples/forge-crown/spec.json    # mono palette, tanky
```

To load one:

1. Open `index.html`.
2. Find the spec panel (`#specJson` textarea).
3. Replace its contents with the example JSON.
4. Press **铸造 / FORGE**.

Or validate them without a browser:

```bash
npm test
```

## 4. Make your own spec

Start from the smallest valid spec in [`spec-schema.md`](spec-schema.md#minimal-valid-spec):

```json
{
  "meta": { "id": "min", "title": "MIN", "genre": "arena", "seed": 1, "duration": 60, "palette": "mono" },
  "player": { "hp": 100, "speed": 300, "radius": 13, "weapon": { "damage": 8, "rate": 8 } },
  "enemies": { "drone": { "hp": 30, "speed": 150, "radius": 13, "dmg": 10, "xp": 1 } },
  "waves": [{ "at": 0, "count": 10, "types": ["drone"], "hp": 1, "speed": 1, "gap": 0.6 }]
}
```

Rules of thumb:

- `meta.duration` 60–600 s; 120–180 s is a good default.
- `waves[].at` must be non-decreasing and ≤ `duration`.
- Every `types` entry must exist in `enemies`.
- A wave's `hp`/`speed` are multipliers; 0.9 → 1.6 across a run is a readable curve.
- Leave `boss` for the last enemy; set `meta.winOnBoss` only if killing it should end the match.

## 5. Run the tests

```bash
npm test
```

It validates:

- every `examples/*/spec.json` against the schema ranges and cross-references;
- `index.html` still contains the runtime, the 10 gate ids and the `SOURCE` chip;
- both skills exist as source and as `.skill` packages.

Expected tail: `ALL PASS`.

## 6. Use the skills

### GAZE

```bash
cd skills/gaze
node scripts/run-fixtures.mjs
```

Expected: `cases 40 · top-1 97.5% (39/40) · top-2 100% · unknown 100% · false-route 0%`.

To triage a real failure, give the skill a screenshot, a log excerpt and a probe result. It will route to one of 12 symptom cards, or answer `unknown` if the evidence is below 0.15 confidence.

### Delivery discipline

`eye-check.js` is a browser snippet, not a CLI. Paste it into DevTools, or inject it with Playwright / ego:

```js
const snippet = fs.readFileSync("skills/delivery-discipline-1.5/scripts/eye-check.js", "utf8");
const result = await page.evaluate(snippet);   // PASS 7/7 on clean + workbench at 390/768/1440
console.log(result.verdict, result.failed);
```

Run it against any local HTML before saying "done". It checks the seven things a human sees in the first 30 seconds. `demo/broken.html` is the negative control: `BLOCK`, 5 structural failures at 390/768, 3 at 1440.

## 7. Common problems

| Symptom | Cause | Fix |
|---|---|---|
| `SELF-TEST FAIL · canvas 空白` | old build, hidden-tab rAF throttling | use v3.1+; the probe calls `step(seconds)` |
| `SOURCE FALLBACK` | endpoint unreachable / no key | expected; rules path is valid. Add a token to test LLM |
| export downloads nothing | self-test failed | read the error line; do not bypass |
| `npm test` fails on a spec | range or cross-reference | read the failing assertion; it names the field |
| `npm run serve` port busy | 8123 in use | `node tools/serve.mjs --port 8124` |

## 8. Where to go next

- [`architecture.md`](architecture.md) — pipeline, gates, repair invariants.
- [`spec-schema.md`](spec-schema.md) — every field and range.
- [`创作手记.md`](创作手记.md) — the real bugs and fixes.
- [`../examples/five-functions/`](../examples/five-functions/) — reuse the spec without the workbench.
