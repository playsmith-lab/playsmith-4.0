# 变更记录

只记“行为变了 / 链路加了”的事，不记错别字。日期为本地时间；证据以 `evidence/` 与 `skills/*/evidence/` 下的原始文件为准。

## 2026-12-05 · v4.1.2（4.1-r2 增量）

- **新增 `tools/conductor.mjs`**：第二品类编排层，`compile / verify / doctor` 三条命令。arena 仍由工作台编译；塔防走自己的 spec 编译器、六道闸门与单文件导出器。
- **新增 `lib/td-brief.mjs` / `lib/td-gates.mjs` / `lib/td-export.mjs`**：brief→spec 纯函数、6 道模拟闸门（path/build/economy/deadlock/determinism/export）、无外部 `<script src>` 的单文件导出。
- **新增 `briefs/td/` 20 条 brief + `tests/behavior.mjs`**：20 × 38 = 760 条行为断言，全部跑 headless 模拟；`npm test` 现在分层输出 `STATIC / INVARIANT / BEHAVIOR`，总计 1,342 条。
- **新增 `tools/doctor-battery.mjs`**：10 例注入故障，每轮只改一个数值变量，最多 2 轮；当前 10/10 修复，证据 `evidence/gate-doctor-battery.json`。
- **CI 升级**：Node 18/20/22 矩阵 + 独立 Playwright e2e（demo 自检 → 导出 → 600 帧 → 0 console error）。
- **版本口径**：`package.json` → 4.1.2；新增 `docs/KNOWN-MISMATCHES.md` 与 `tools/version-scan.mjs`，旧号只允许出现在历史文档。
- **文档**：新增 `docs/QUICKSTART-5MIN.md`、`docs/EVIDENCE-INDEX.md`、`README.en.md`、根 `SKILL.md`；重写 `docs/LIVE.md`（去掉自评分与旧版当前态）、`CONTRIBUTING.md`（对齐当前脚本）。
- **0.5B / 1.5B 本机在环实跑**：Qwen2.5-0.5B（7.075 s）与 Qwen2.5-1.5B（11.6 s）都在 CPU 8 线程上跑通，页面 `source=LLM`；1.5B 生成关卡再跑 1800 步 `SELF-TEST PASS`、`kills 19`。证据 `evidence/v412-05b-forge.*`、`evidence/v412-15b-forge.*`；记录见 `docs/05B-LIVE-RUN.md`、`docs/15B-LIVE-RUN.md`。
- **本机 e2e 12/12**：Playwright headless 跑 demo 自检、导出 4 塔布防、600 帧战斗、0 console error；证据 `evidence/v412-e2e.log`。
- **官方创空间 Running**：`https://www.modelscope.cn/studios/mmjmmj/aaaaaaa` 内层应用可打开，8 个下载链接齐全；证据 `evidence/v412-studio-live.png`。
- **边界不变**：不改工作台可见 UI；云端大模型在环与真人试玩仍为 `not_run`。

## 2026-12-05 · v4.1 发行（仓库同步到 4.1）

- **版本口径统一**：`package.json` → 4.1.0；仓库名 / 发行包 / 站点 / 创作手记统一称 v4.1，不再混用 3.0 / 4.0。
- **新增 `examples/echo-defense/forge.html` + `forge.js`**：本地 Qwen2.5-1.5B 只提 title、经济值、6 段 `wave1..wave6` 难度曲线、3 个 tower bias 与 bossWave；编译器把曲线展开成 6 波并逐项夹取，失败时标 `FALLBACK`，不冒充 LLM 成功。
- **生成关卡可复现**：spec 写入 `localStorage`，`index.html?custom=1` 深链重载；自检 `h2=h3`、deterministic YES、finite YES、kills 17。
- **测试口径**：`npm test` 582 断言全 PASS（Node ≥ 20，零依赖）。
- **仓库目录重构**：本仓库当前树 = v4.1 提交包（`README / docs / evidence / examples / skills / tests / tools` + `index.html`）。4.0 时期的 `scripts/`、`repair-trace*`、`page/`、`examples/specs/` 等仍在 git 历史里，可 `git show 571b176:<path>` 取回；不在当前树里，避免与 4.1 脚本并存造成第二条口径。
- **口径边界不变**：闸门只证明“不至于没法玩”，不证明“好玩”；Forge 不是完整 spec 生成器；真人试玩与云端模型证据仍为 `not_run`。

## 2026-12-04 · 仓库化打包

- 新增 `package.json`：`type: module`、Node ≥18、`dependencies` 为空（零 npm 依赖是本包前提）；`npm run verify / playtest / gates / td / probe / coverage / bench` 对应各入口。
- 新增 `scripts/verify-all.mjs`：一条命令串跑离线验收（27 局试玩、可复现指纹、塔防闸门、行为探针、状态覆盖、实测台自检、gaze 自检），产物写系统临时目录，跑完清理；任一 FAIL 退 1。
- 新增 `examples/specs/`：`arena-basic.json`、`arena-hardcore.json`、`tower-defense.json` 三份可对照字段表的规格样例，文件头 `_meta` 写明对应 brief 类型与预期闸门。
- 新增 `.github/`：bug 报告 / 规格诉求两张 issue 模板、PR 模板、Node 18/20 矩阵的 `verify.yml`（CI 文件仅本地准备，未触发任何远端动作）。
- CI 真正入库并跑绿：`verify.yml` 提交 `d92ce3c`（同时从 `.gitignore` 移除），Actions run 47267949195 中 `verify (18)` / `verify (20)` 均 success；文档里 `CI not_run` 的口径同步改为实测记录。
- 修 R9 复核发现的四处口径问题：README 标定轮数 2→1（实跑 1 轮）；落地页文件数按 `git ls-files` 实数（352）；`tools/probe.mjs` 逐目标打 PASS/FAIL/N/A 并新增 `--strict`（默认仍要求「至少一个目标命中且无 FAIL」，但 n/a 不再显示成 PASS）；`gates.mjs --brief` 不带 `--out` 也默认落报告到 `.verify/brief-gate.md`。
- 重写根 `README.md`：快速开始、仓库结构、验收矩阵、局数口径与覆盖边界；新增 `CONTRIBUTING.md`。
- 新增 `tools/compile.mjs`：brief / `--preset neon-requiem` → `spec.json` → 单文件 HTML；`--verify` 直接调 runner 跑 27 局并过闸门。HTML 内联同一份 vendor 运行时，rookie 画像下同种子哈希与离线 `runGame` 逐位一致（seed 11/42/77：`b1752574` / `eb2608b7` / `6165a3f8`）。
- `compile.mjs` 增加难度标定：二分放宽系数（只动数值字段），把老手平均存活推进闸门 07 的 90–200s 带内；单局时长不足 210s 时抬到 210s 并打印；`--no-tune` 可关。验收改为对**标定后的规格文件**跑（`runner.mjs` 新增 `--spec`），不再拿 brief 现编译另一份。
- 新增 `tools/probe.mjs`：真正解析 `--expect <指标><比较符><数字>`，不认识的表达式非 0 退出；不再出现“参数被静默忽略”。
- 新增 `tools/perf.mjs`：headless 仿真预算（fps / drawcalls）；浏览器真实帧率统一记 `not_run`，不拿仿真数冒充 GPU 帧率。
- 新增 `examples/templates/headless-check.mjs`：三模板 × 双种子 6 次无浏览器冒烟，对应页面里那条命令。
- `gates.mjs` 新增 `--brief` 品类守卫：塔防 brief 实跑 exit 2 并输出 REJECT，`VERIFY.md` V6 从“文档写了、代码没有”变成可复跑。

## 2026-12-03 · 离线验收链路与塔防闸门

- **离线 runner**：`scripts/runner.mjs` 不开浏览器、不联网跑 27 局（3 画像 × 9 种子，baseSeed 42），落 `trace.json` 后交 `scripts/gates.mjs` 出 10 项闸门结论；`--verify` 验同参数两轮指纹一致、换 brief 指纹不同，落 `verify.json`。
- **塔防专属闸门**：`scripts/gates-td.mjs` 对 `examples/templates/towerline.html` 跑 4 条判据（TD-01 波次推进 / TD-02 漏怪扣命 / TD-03 经济成长 / TD-04 防御开火生效），防守局 1800 帧 × 种子 1/7/24，逼漏局 4200 帧 × 种子 1/7；产物 `evidence/td-verdict.md` / `.json`。
- **页面 × runner 对照**：`evidence/page-parity.md` 逐条核对页面内联判据与 `gates.mjs`，标出已同步 / 待同步项；final 规格 specHash `92938d38` 两边一致。
- **实测台状态如实记录**：`skills/playsmith-3.0/evidence/model-bench-result.json` 现为 `status: run`（2026-12-03，qwen2.5-0.5b-instruct-q4_k_m，端点 127.0.0.1:8082，N=5）：编译成功 0/5、闸门零 FAIL 0/0、平均修复 2.00 轮；未实测字段仍记 `not_run`，不写 0、不写估算。
- **创作手记 v6.0**：`docs/PLAYSMITH-创作手记-v6.0.docx`，补“人做了什么 / AI 做了什么”分工。

## 2026-12-01 · 小模型在环实测链路

- `tools/model-loop.mjs` 跑通“brief → 规格 JSON → 字段校验 → 一次修复机会 → 落原始记录”的闭环：远端 OpenAI 兼容端点一次尝试 PASS（`evidence/model-inloop.json`），修复轮 PASS（`evidence/model-inloop-repair.json`）。
- 本地 llama.cpp（q4_k_m）同 brief 两次真实运行留存：`model-inloop-local-05b.json`（0.5B，FAIL，genre 判成 survival、字段格式不符）、`model-inloop-local-15b.json`（1.5B，PASS）。两份为历史记录，本轮未复跑。

## 覆盖边界（一直有效，不随版本放宽）

- 有专属闸门：arena（`gates.mjs`，10 条）、tower-defense（`gates-td.mjs`，4 条）。
- 只有行为探针、没有专属闸门：平台跳跃 `skyline-run.html`、弹幕 `orbit-bullet.html`（`behavior-probe.mjs` / `behavior-coverage.mjs`）。任何材料不得把这两类写成“已过闸门验收”。
- 闸门只证明“不至于没法玩”，不证明“好玩”。
