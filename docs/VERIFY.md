# 验收矩阵

这张表是"这个仓库到底跑过什么"的唯一口径。任何文档、页面、帖子里说的"通过"，都必须能在这里找到对应的一行和它产出文件。

环境：Windows 11 / Node v22.23.2 / Python 3.13.18 / 无 npm 依赖 / 全程离线。

| # | 入口 | 命令（工作目录） | 期望 | 实跑结论 | 产物 |
| --- | --- | --- | --- | --- | --- |
| V1 | 竞技场 27 局 + 10 闸门 | `node scripts/runner.mjs --runs 27 --seed 42`（`skills/playsmith-3.0`） | exit 0，10 PASS / 0 FAIL | **通过**：`[GATES] 10 PASS / 0 FAIL / 0 SKIP`，specHash `92938d38` | `verdict.md`、`trace.json` |
| V2 | 可复现性 | `node scripts/runner.mjs --verify`（同上） | 同参数两轮指纹一致、换 brief 指纹不同 | **通过**：`同参数两轮指纹一致: PASS`；`换 brief 指纹不同: PASS（92938d38 vs 38b97c2e）` | `verify.json` |
| V3 | 闸门自检 | `node scripts/gates.mjs --selftest`（同上） | 10 条判据逐条给出结论与阈值 | **通过**：难度带内（老手平均存活 180s，带 90–200s）；TTK/命中率（平均 42.7%，带 30–75%）；1 秒爆发（最大掉血 22，上限 40） | 标准输出 |
| V4 | 塔防 4 闸门 | `node scripts/gates-td.mjs --template examples/templates/towerline.html`（同上） | 4 PASS | **通过**：`4 PASS / 0 FAIL / 0 SKIP`，TD-01…TD-04 全 PASS | `evidence/td-verdict.md`、`.json` |
| V5 | 症状卡路由自检 | `python gaze.py --selftest`（`skills/gaze-2.0`） | 5 个故障样本命中预期卡 | **通过**：`自测结果：5/5 通过`（F-01→G-01、F-19→G-02、F-26→G-10、Godot 信号→G-03、贴图未解码→G-04） | 标准输出 |
| V6 | 品类错配守卫 | `node scripts/gates.mjs --brief "做一个塔防，敌人沿路走"` | exit 2 并拒绝出具 PASS | **通过**：实跑 `[GATES] REJECT 品类错配：塔防 → 俯视角竞技场（没有路径网格与建造位）`，exit 2，报告默认落 `.verify/brief-gate.md`；换成竞技场 brief 则 exit 0 | 标准输出 / `.verify/brief-gate.md` |
| V7 | 本地小模型在环实测 | `node tools/model-bench.mjs …` | 需要可用的 OpenAI 兼容端点 | **run（2026-12-03）**：qwen2.5-0.5b-instruct-q4_k_m（0.5B / q4_k_m，端点 `127.0.0.1:8082`），N=5：编译成功 **0/5**、闸门零 FAIL 0/0、平均修复 2.00 轮；历史 1.5B 两次真实运行见 `evidence/model-inloop-local-05b.json`、`-15b.json` | `skills/playsmith-3.0/evidence/model-bench-result.json` |
| V8 | 页面内联判据与脚本一致性 | 人工对照 | 逐条列出差异 | **部分一致**：阈值已在 `scripts/gates.mjs` 收紧；页面内联的 10 条判据文本尚未同步到收紧后的数值，差异清单见 `evidence/page-parity.md` | `evidence/page-parity.md` |
| V9 | 成品规格 → 单文件 → 闸门 | `node tools/compile.mjs --preset neon-requiem --out dist/spec.json --html dist/game.html --verify`（仓库根） | exit 0，10 PASS，specHash `92938d38` | **通过**：`[GATES] 10 PASS / 0 FAIL / 0 SKIP`；HTML 463.2 KB；exit 0 | `dist/spec.json`、`dist/game.html`、`dist/.verify/verdict.md` |
| V10 | brief 直译 → 难度标定 → 闸门 | `node tools/compile.mjs --brief "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟" --out dist/brief.json --html dist/brief.html --verify` | 标定后 10 PASS | **通过**：老手 29.7s → 112.5s（本轮实测 1 轮，ease=0.5，时长 60→210s；搜索路径不同可能 1–2 轮，不写死），27 局 10 PASS，specHash `9eeaabdb` | `dist/brief.json`、`dist/.verify/verdict.md` |
| V11 | 探针 / 预算 / 无头冒烟 | `node tools/probe.mjs --expect entities>0`、`node tools/perf.mjs --budget 60fps --drawcalls 200`、`node examples/templates/headless-check.mjs` | 三条都 exit 0 | **通过**：探针 3 目标（6 / n/a / 60）；perf 峰值 26/200 drawcalls；headless 6/6 | 标准输出 |

## 没被覆盖的部分（不许写成"已通过"）

- **平台跳跃（`examples/templates/skyline-run.html`）**：只有行为探针 `behavior-probe.mjs` / 覆盖率 `behavior-coverage.mjs`，**没有专属闸门**。
- **弹幕（`examples/templates/orbit-bullet.html`）**：同上，无专属闸门。
- **引擎级集成（Unity / UE / Godot 4 / Three、Phaser）**：本仓库不提供工程脚手架，只提供"规格 → 单文件 HTML"的链路。不要把它当成引擎插件。

## 复现建议

1. 先跑 V1；失败就别看后面。
2. V1 过了再跑 V2 —— 指纹分叉说明运行时有隐藏状态，闸门结论不可信。
3. V3/V4 是判据本身的自检，改了阈值必须重跑。
4. 任何"通过率"数字进文档前，把这条命令的输出原样贴进 PR。
