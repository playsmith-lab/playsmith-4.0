# PLAYSMITH · 玩匠

**A deterministic foundry for small-model game specs.**
Give a 0.5B–3B model a brief. It fills one declarative JSON object. The compiler — not the model — owns the code that turns it into a playable, exportable game.

`brief → spec → compile → playtest ×3 personas → 10 gates → bounded repair (≤4) → ship`

No API key is required to run the workbench. A model is optional: use ModelScope, or any OpenAI-compatible base URL (local llama.cpp / Ollama / vLLM). If no endpoint is configured, the rule-based compiler forges the same spec shape and the workbench says so on the `SOURCE` chip (`LLM` / `FALLBACK` / `RULES`).

> **5 分钟评审路径（零安装）:** 官方创空间 `https://www.modelscope.cn/studios/mmjmmj/aaaaaaa` 已 `Running`，首屏约 16 s；要更快，直接双击 [`play.html`](play.html) — 43 KB 单文件塔防，离线可玩，右下角有 1800 步自检。需要完整工作台再开 `index.html`。

> **链接更正:** 仓库是 `https://github.com/playsmith-lab/playsmith-4.1`，发行 tag 是 `v4.1.2`。已发布手记正文里的 `playsmith-3.0` 与 `releases/tag/v3.0.0` 在仓库改名后返回 404，以本节为准。

- **Workbench:** one self-contained `index.html` (1,522,693 B, no build step, no dependencies; embeds skill 1.5)
- **Export:** one self-contained HTML (~59 KB) with the runtime, palette, HUD and the exact spec baked in
- **Gate Doctor:** `examples/gate-doctor/` — drop a trace.json, get the failed gate, why, and one single-variable experiment. v4.1 embeds a visible **闸门急诊** entry in the workbench CHECKS card, plus a **真实失败样例** button that opens the real 62/100 trace in an iframe; it never writes the spec.
- **Second genre:** `examples/echo-defense/` — a playable tower-defense experiment on the same five-function contract (own spec, deterministic, snapshot/restore); linked from the workbench CHECKS card. Since 4.1-r2 it is also wired into `tools/conductor.mjs` (a CLI genre router), but still **not** into the arena workbench compiler.
- **AI second-genre forge:** `examples/echo-defense/forge.html` — a local Qwen2.5-0.5B / 1.5B proposes a title, economy values, a 6-step difficulty curve, and tower biases; the compiler expands them into 6 waves and clamps every field. LLM failure is labelled `FALLBACK`; it is **not** a full-spec generator and not cloud. Both sizes were run on CPU: 0.5B `7.1 s`, 1.5B `11.6 s`, with the generated level passing its own 1800-step self-test.
- **Skills:** `gaze` (screenshot/log/probe triage for 27B-class models) and `delivery-discipline` 1.5 (a 7-item human-visible acceptance checklist + calibrated eye-check)
- **Tests:** `npm test` → **1,342 assertions** in three layers: STATIC 214 / INVARIANT 368 / BEHAVIOR 760, zero dependencies, Node ≥ 18. Local Playwright e2e: **12/12**, 0 console error.

This repository is the submission package for **最佳 AI 原生游戏创作工具** (ModelScope creative contest).

**Judging?** Start with [`docs/judging-map.md`](docs/judging-map.md) — every scoring dimension mapped to a runnable check.

---

## 4.1-r2 · 增量（2026-12-05）

页面标签仍是 **4.1**：这一版是 4.1 的增量修订，不改任何可见 UI，只把“第二品类”从实验接进可执行的编排层。

- **`tools/conductor.mjs`**：一条命令跑完 `brief → spec → compile → 6 gates → export`。arena 仍由工作台编译；塔防走 conductor 自己的闸门包。
- **6 道塔防硬闸门**：`path` / `build` / `economy` / `deadlock` / `determinism` / `export`。每条都是对真实 headless 模拟的断言，不是页面里有没有某段文字。
- **20 条 brief 端到端**：`briefs/td/` 下 20 条，`verify` 输出 20/20 通过、760 条行为断言、六道闸门各 20/20。
- **Gate Doctor 自动闭环**：`tools/doctor-battery.mjs` 注入 10 例失败，每轮只动一个数值变量，最多 2 轮，输出 `evidence/gate-doctor-battery.json`。当前 10/10 修复。
- **测试分层**：`npm test` 打印 `STATIC / INVARIANT / BEHAVIOR` 三组计数，行为组 760 条全部跑模拟。
- **CI**：Node 18/20/22 矩阵 + 单独的 Playwright headless e2e（打开 demo → 1800 步自检 → 打开导出 → 布 4 座塔 → 600 帧 → 0 console error）；本机同样跑通 12/12。
- **单文件导出**：`compile --out dist/td/01.html` 产出无外部 `<script src>`、内嵌 spec 与 adapter 的可玩 HTML。
- **1.5B 本机在环**：同一 `forge.html` 换端点即跑通，`LLM 成功 · 11600ms`，生成关卡 1800 步 `SELF-TEST PASS`、`deterministic YES`、`kills 19`；证据 `evidence/v412-15b-forge.json`，记录见 `docs/15B-LIVE-RUN.md`。
- **官方创空间**：`https://www.modelscope.cn/studios/mmjmmj/aaaaaaa` 状态 `Running`，内层应用标题 `PLAYSMITH · 玩匠`，8 个下载链接齐全；证据 `evidence/v412-studio-live.png`。

### 5 分钟验证

```bash
npm test                                              # 分层计数 + 1342 条断言
npm run conductor -- verify --briefs briefs/td        # 20/20, 760 behavior checks
npm run doctor                                        # 10/10 injected failures repaired
```

预期输出：

```
LAYERS  STATIC 214  INVARIANT 368  BEHAVIOR 760  TOTAL 1342
ALL PASS
briefs 20 · passed 20 · behaviorChecks 760
cases 10 · fixed 10 · failed 0
```

---

## 30-second start

```bash
# 1. open the workbench (no server needed)
open index.html            # macOS
start index.html           # Windows

# 2. or serve the repo
npm run serve              # http://127.0.0.1:8123/

# 3. validate every example + gate + skill
npm test
```

In the workbench:

1. Type a brief (or press one of the three prescription buttons).
2. Press **铸造 / FORGE**. The default run forges 9 matches (3 personas × 3 seeds), and up to 45 across four repair rounds.
3. Read the **10 gates** panel: all ten must be green.
4. Press **导出 / EXPORT**. The self-test must print `SELF-TEST PASS · <w>×<h> · <n>% 亮像素 · 帧间差异 <n>% · 0 error` before the download starts.
5. Open the exported HTML. It runs offline, no network, no build.
6. Optional second genre: open `examples/echo-defense/index.html`, press **自动布防** then **运行自检**; expect `deterministic YES · finite YES · kills > 0`. The workbench CHECKS card also links it as **第二品类实验**.
7. Optional AI second genre: serve the repo (`npm run serve`), open `http://127.0.0.1:8123/examples/echo-defense/forge.html`, press **LLM 生成**. With local llama.cpp on `:8081` expect `LLM 成功` in 5–15 s and `source=LLM`; with no endpoint it must say `FALLBACK`, not pretend. Then press **试玩生成关卡**.

> If no model endpoint is configured the workbench uses the deterministic rules compiler. That is a supported path, not a failure; the `SOURCE` chip tells you which path ran and why.

### Optional: any OpenAI-compatible model

Open **⚡ LLM 推理 · 可选** in the left rail:

- ModelScope: paste an Access Token, keep the default base URL.
- Local: set Base URL to `http://127.0.0.1:8081/v1` (llama.cpp), `http://127.0.0.1:11434/v1` (Ollama), or any vLLM/SGLang endpoint; press **用本地端点**. Token `local` is enough.
- The adapter rewrites only the ModelScope request; the compiler, gates and repair loop are untouched.
- Verified: Qwen2.5-1.5B-Instruct Q4_K_M via llama.cpp, 2.8–3.6 s intent parse, `meta.intentSource="llm"`, baseline 60 → 100 after one bounded repair, 18 runs, 0 console errors. Evidence: [`evidence/v37-local-llm.json`](evidence/v37-local-llm.json).
- Verified second genre: same local model returns a 6-step curve JSON; compiler expands to 6 waves, page shows `source=LLM`, then a generated `霓虹雨夜守护者` level passes `1800 + 600 + restore 600` with `h2=h3`. Evidence: [`evidence/v41-forge.json`](evidence/v41-forge.json), [`evidence/v41-custom.json`](evidence/v41-custom.json).
- Verified 0.5B on CPU: Qwen2.5-0.5B-Instruct Q4_K_M via llama.cpp returns a parseable 6-wave spec in **7.075 s** (prompt 309 tok / eval 301 tok at 49.4 tok/s); the compiler clamps the seed and repairs the curve, the page shows `source=LLM`, HUD enters `WAVE 1/6`. Evidence: [`evidence/v412-05b-forge.json`](evidence/v412-05b-forge.json), screenshot [`evidence/v412-05b-forge.png`](evidence/v412-05b-forge.png). This does **not** prove 1.5B quality, GPU speed, or every-run success.

---

## What is in the box

```
.
├─ index.html                     # the workbench (v4.1, 1,522,693 B; embeds skill 1.5)
├─ package.json                   # no dependencies; test + serve scripts
├─ LICENSE                        # MIT
├─ examples/
│  ├─ neon-requiem/               # default spec + exported 59 KB sample
│  ├─ ash-vector/                 # ember palette, faster/glassier build
│  ├─ forge-crown/                # mono palette, slower/tankier build
│  ├─ five-functions/             # minimal integration: mount/step/render/snapshot/restore
│  ├─ echo-defense/               # v4.1 second genre + forge.html AI brief→TD experiment
│  └─ gate-doctor/                # trace.json -> failed gate -> next experiment (v1.0)
├─ tests/run.mjs                  # schema + gate + skill assertions
├─ tools/serve.mjs                # zero-dependency static server
├─ docs/
│  ├─ judging-map.md             # five scoring dimensions → runnable evidence
│  ├─ LIVE.md                    # temporary public mirror: URL, checks, restart
│  ├─ ROBUSTNESS.md              # 22 mutations, 10 blind spots, human control
│  ├─ quickstart.md               # longer walkthrough
│  ├─ spec-schema.md              # every field, range and default
│  ├─ architecture.md             # compiler / player / gate pipeline
│  ├─ 创作手记.md                  # current build log: bugs, fixes, numbers
│  └─ 创作手记-原帖.md              # the original ModelScope post, preserved
├─ skills/
│  ├─ gaze/                       # SKILL.md + scripts + fixtures + references
│  ├─ gaze-1.2.skill              # packaged, top-level gaze/
│  ├─ delivery-discipline/        # 1.4 source, kept for diff
│  ├─ delivery-discipline-1.5/    # 1.5 source: calibrated eye-check
│  ├─ delivery-discipline-1.4.skill
│  └─ delivery-discipline-1.5.skill
├─ evidence/                      # screenshots from the browser probes
└─ .github/workflows/ci.yml       # npm test on push / PR
```

---

## The three examples

All three use the same schema; only the numbers and palette change. That is the point: a 1B model does not need to write code, it needs to choose values that the compiler can prove.

| Spec | Palette | Player | Waves | Intent |
|---|---|---|---|---|
| `neon-requiem` | `neon` | 100 HP · 300 speed | 8 | the default; 9-run baseline (45 max) |
| `ash-vector` | `ember` | 72 HP · 318 speed | 8 | glass cannon, faster fire |
| `forge-crown` | `mono` | 92 HP · 282 speed | 8 | slower, tankier, higher enemy HP |

```bash
node -e "console.log(require('./examples/ash-vector/spec.json').meta)"
```

`examples/neon-requiem/neon-requiem.html` is a real export (60,462 B), not a mockup. Open it and play with WASD / arrows; the canvas is 800×450 and scales to the window.

---

## The 10 gates

Every forge run ends with ten hard gates. A candidate that fails any gate cannot be exported; the workbench shows which gate failed and the repair loop tries at most four bounded numeric repairs before it refuses to ship.

| # | Gate id | What it proves |
|---|---|---|
| 1 | `compile` | the spec compiles to a runnable player without exceptions |
| 2 | `execute` | 100% of matches reach a terminal state (win/lose), no hang |
| 3 | `softlock` | no match is stuck for more than 12 s without progress |
| 4 | `determinism` | same spec + seed ⇒ same result hash across two runs |
| 5 | `band_vet` | a veteran persona finishes inside the target band |
| 6 | `band_rookie` | a rookie persona finishes inside the target band |
| 7 | `spread` | the three personas produce meaningfully different outcomes |
| 8 | `not_sponge` | the player cannot face-tank infinite damage (DPS check) |
| 9 | `progression` | difficulty rises across waves; no flat or inverted curve |
| 10 | `burst` | no single frame/event deletes more than the burst budget |

The repair loop is deliberately narrow: it may change numbers only (HP, speed, damage, rate, counts, gaps), never add code, never change the schema, never raise the rollback bound. If four rounds cannot satisfy all ten gates, the workbench reports `REFUSED` and does not export. A refused candidate is a correct outcome — a shipped broken game is not.

### What a run looks like

```
# evidence/trace-sample.json (abridged)
score 100 · checks 10/10 · baseline 9 runs · repairs 0 · total 9
```

These numbers are from the local v3.2 probe; they are not a claim about every brief. The workbench recomputes them for each spec.

---

## Why small models

A 3B model is good at picking plausible numbers and bad at writing a 2,000-line game loop correctly in one shot. PLAYSMITH splits the job:

- **The model fills a schema.** One JSON object, ~3.3 KB, with ranges and enums. No code, no DOM, no timers.
- **The compiler owns the code.** Collision, spawning, weapons, HUD, palette, audio stubs and export are fixed and tested once.
- **The gates own the truth.** The model's opinion about balance is irrelevant; nine real matches per pass (45 max) and ten gates decide.
- **The repair loop is bounded.** The model (or the rules fallback) can only move numbers, and only four times.

This is why the same schema works with a 0.5B model, a 1.5B mock, or no model at all.

---

## Gate Doctor: turn a failed trace into one experiment

`examples/gate-doctor/index.html` is a zero-dependency, `file://`-openable page. Drop the
`trace.json` exported by the workbench; it prints the 10 gates, explains every failed one,
and proposes a **single-variable numeric change** with the exact spec path.

```bash
open examples/gate-doctor/index.html
```

It is deliberately not an auto-fixer:

- no game execution, no fake "fixed" state;
- no multi-field shotgun patches; one path per recommendation;
- a 10/10 trace gets "stop tuning, change the brief" instead of invented work;
- the diagnosis Markdown and candidate spec are for the next forge, not for submission.

Core test: `node examples/gate-doctor/test.mjs` → 33 assertions. Browser evidence:
`evidence/gate-doctor-browser.json` plus 390/768/1440 eye-check in
`evidence/gate-doctor-eyecheck.json`.

---

## Second genre: a tower defense on the same contract

`examples/echo-defense/` is the v4.1 experiment. It is not a second compiler and it is not
wired into the arena brief → spec path. It asks a smaller question: does the five-function
contract survive a different genre?

- 12×7 grid, 7-waypoint corridor, 8 waves, 4 enemy types, 3 towers.
- Build validation rejects path cells, occupied cells, out-of-bounds cells and insufficient energy.
- Fixed `1/60` timestep; no `Math.random()` in the simulation.
- `snapshot()` / `restore()` includes towers, enemies, mortars, beams, spawn queue, accumulator and economy.
- Self-test: `SELF-TEST PASS · deterministic YES · finite YES · kills > 0 · towers 4`.
- Measured browser evidence: `evidence/td-selftest.json`; three-width eye-check: `evidence/td-eyecheck.json`.
- `forge.html` adds a narrow AI path: local Qwen2.5-1.5B proposes a 6-step curve + tower biases, the compiler expands 6 waves and clamps every number. It is a hybrid, not a full-spec generator; `FALLBACK` is shown on failure. Evidence: `evidence/v41-forge.json`, `evidence/v41-custom.json`.

Honest boundary: no AI brief → tower-defense spec, no arena gates (they do not apply), and no
human playtest. It is a genre-agnostic runtime proof, not a claim that every genre is generated.

---

## The two skills

### `gaze` — triage for screenshot-first models

A 27B-class model can look at a screenshot but is easily fooled by a pretty frame. `gaze` forces three channels before a diagnosis:

- **screenshot** (weight 0.15)
- **log** (weight 0.45)
- **probe** (weight 0.35)
- dual-channel bonus +0.08; a screenshot-only diagnosis is capped at 0.55 confidence; below 0.15 the router must answer `unknown`.

12 symptom cards, 40 fixtures (24 synthetic + 10 real + 4 unknown + 2 conflict). Measured on the bundled fixture set: top-1 97.5% (39/40), top-2 100%, unknown 100%, false-route 0%, misroute≥0.7 0%. The one miss is the deliberately conflicting `conflict-fps-shadow` case, reported honestly in `results.json`.

```bash
cd skills/gaze
node scripts/run-fixtures.mjs
```

> The fixture set is not an independent blind test set; it was co-designed with the router. Treat the numbers as regression evidence, not a generalization claim.

### `delivery-discipline` — the last 30 seconds before "done"

Seven checks a human can see in half a minute:

1. no horizontal scroll at 390 px
2. first screen has real content (not an empty shell)
3. no text overflow / clipped labels
4. every image loads (no broken icon)
5. tap targets not tiny in both axes on touch (primary actions ≥ 32 px)
6. no `position:fixed` element parked off-screen (absolute: horizontal only)
7. zero console errors

`eye-check.js` is a browser snippet, not a CLI. Paste it into DevTools, or inject it:

```js
const snippet = fs.readFileSync("skills/delivery-discipline-1.5/scripts/eye-check.js", "utf8");
const result = await page.evaluate(snippet);   // page = Playwright / ego page
console.log(result.verdict, result.failed);
```

The 1.5 calibration passes `demo/clean.html` and the workbench at **390 / 768 / 1440** (7/7 each). `demo/broken.html` is `BLOCK`: 5 structural failures at 390/768 (horizontal scroll, clipped text, a 404 image, a 20×20 button, an off-screen toast); the demo's console error fires before injection, so it is not counted — that is the documented boundary, not a silent pass.

---

## Architecture

```
brief ──► intent (LLM or rules) ──► spec (JSON, schema-clamped)
                                      │
                                      ▼
                             compiler (fixed JS)
                                      │
                    ┌─────────────────┼─────────────────┐
                    ▼                 ▼                 ▼
              player runtime    3 personas × N matches  gate engine
                    │                 │                 │
                    └────────────► results ◄────────────┘
                                      │
                             10 gates pass?
                                │        │
                               yes       no
                                │        └─► bounded repair (≤4, numbers only)
                                ▼
                         export single HTML
```

Key invariants:

- The model never writes executable code; it only fills `spec`.
- The compiler clamps every numeric field to a safe range before use.
- The player runtime is deterministic given `(spec, seed)`; the probe calls `step(seconds)` directly so hidden-tab `requestAnimationFrame` throttling cannot fake a failure.
- Export embeds the exact spec and the exact runtime; there is no network fetch at play time.
- A failed self-test blocks the download. There is no "export anyway" button.

More detail: [`docs/architecture.md`](docs/architecture.md) and [`docs/spec-schema.md`](docs/spec-schema.md).

---

## Verify it yourself

```bash
npm test
```

Expected tail:

```
PASS  index.html: gate burst
PASS  skills/gaze/SKILL.md exists
PASS  skills/gaze-1.2.skill > 10KB
PASS  skills/delivery-discipline/SKILL.md exists
PASS  skills/delivery-discipline-1.4.skill > 10KB
PASS  skills/delivery-discipline-1.5/SKILL.md exists
PASS  skills/delivery-discipline-1.5.skill > 10KB
PASS  GAZE: triage.mjs exists
PASS  DELIVERY: eye-check.js exists

ALL PASS
```

The test is intentionally boring: parse every example spec, assert ranges and cross-references, assert the workbench still contains the runtime and all ten gate ids, assert every skill exists in source and packaged form. It runs on Linux, macOS and Windows with Node 20+.

Browser evidence (screenshots + probe output) lives in [`evidence/`](evidence/). The export self-test is also reproduced in `docs/创作手记.md`.

---

## Known limits (read this before judging)

- **One genre.** The compiler currently targets a top-down arena shooter. The schema is genre-specific on purpose; a second genre is future work, not a hidden feature.
- **Gate Doctor is an advisor, not an agent.** It reads a trace and proposes one experiment; it does not run the game, edit the workbench, or guarantee a pass. Its thresholds are calibrated to the arena gates, not to game design in general.
- **Numbers, not narrative.** The model chooses balance values and palette; it does not write dialogue, levels or art. Export art is procedural canvas primitives.
- **No real model in CI.** CI runs the rules path and the schema tests. A live ModelScope/Qwen endpoint is optional and not required for `npm test`.
- **The 97.5% gaze number is fixture-bound.** See the note above.
- **Official deploy is still owner-gated.** GitHub/ModelScope need the owner's credentials. A temporary public mirror and its restart script are documented in [`docs/LIVE.md`](docs/LIVE.md); it is evidence of deployability, not the official studio.

These limits are listed because a tool for other creators should be honest about what it does not do. They are also the roadmap.

---

## 创作手记 / build log

The full log is in [`docs/创作手记.md`](docs/创作手记.md). It records the real bugs, not a cleaned-up success story:

- the export self-test failed on a blank canvas because a hidden iframe throttles `requestAnimationFrame`;
- the probe read `__PS_ERRORS` across an opaque `file://` blob origin and saw nothing;
- the fix was a deterministic `step(seconds)` entry point plus `srcdoc`, and the log line changed from `FINAL score` to `CANDIDATE RUN` so a failed candidate is not mistaken for a final result;
- the delivery checklist then caught a 390 px horizontal scroll and a 20 px button in the demo, which is exactly the class of bug that "it works on my desktop" misses.

---

## License

MIT. Use it, fork it, ship it. Attribution is appreciated but not required.

---

**Links**

- Workbench: `index.html` in this repo
- Gate Doctor: [`examples/gate-doctor/index.html`](examples/gate-doctor/index.html)
- Temporary public mirror: [`docs/LIVE.md`](docs/LIVE.md) (not the official studio)
- ModelScope studio: <https://www.modelscope.cn/studios/mmjmmj/aaaaaaa>
- Build log post: <https://www.modelscope.cn/posts/439636>
- Competitor (for context, not affiliated): <https://www.modelscope.cn/studios/niangao233/GAME_SUPERPOWER>

