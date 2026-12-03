# 变更记录

只记“行为变了 / 链路加了”的事，不记错别字。日期为本地时间；证据以 `evidence/` 与 `skills/playsmith-3.0/evidence/` 下的原始文件为准。

## 2026-12-04 · 仓库化打包

- 新增 `package.json`：`type: module`、Node ≥18、`dependencies` 为空（零 npm 依赖是本包前提）；`npm run verify / playtest / gates / td / probe / coverage / bench` 对应各入口。
- 新增 `scripts/verify-all.mjs`：一条命令串跑离线验收（27 局试玩、可复现指纹、塔防闸门、行为探针、状态覆盖、实测台自检、gaze 自检），产物写系统临时目录，跑完清理；任一 FAIL 退 1。
- 新增 `examples/specs/`：`arena-basic.json`、`arena-hardcore.json`、`tower-defense.json` 三份可对照字段表的规格样例，文件头 `_meta` 写明对应 brief 类型与预期闸门。
- 新增 `.github/`：bug 报告 / 规格诉求两张 issue 模板、PR 模板、Node 18/20 矩阵的 `verify.yml`（CI 文件仅本地准备，未触发任何远端动作）。
- 重写根 `README.md`：快速开始、仓库结构、验收矩阵、局数口径与覆盖边界；新增 `CONTRIBUTING.md`。

## 2026-12-03 · 离线验收链路与塔防闸门

- **离线 runner**：`scripts/runner.mjs` 不开浏览器、不联网跑 27 局（3 画像 × 9 种子，baseSeed 42），落 `trace.json` 后交 `scripts/gates.mjs` 出 10 项闸门结论；`--verify` 验同参数两轮指纹一致、换 brief 指纹不同，落 `verify.json`。
- **塔防专属闸门**：`scripts/gates-td.mjs` 对 `examples/templates/towerline.html` 跑 4 条判据（TD-01 波次推进 / TD-02 漏怪扣命 / TD-03 经济成长 / TD-04 防御开火生效），防守局 1800 帧 × 种子 1/7/24，逼漏局 4200 帧 × 种子 1/7；产物 `evidence/td-verdict.md` / `.json`。
- **页面 × runner 对照**：`evidence/page-parity.md` 逐条核对页面内联判据与 `gates.mjs`，标出已同步 / 待同步项；final 规格 specHash `92938d38` 两边一致。
- **实测台状态如实记录**：`evidence/model-bench-result.json` 记本机未发起批量实测（无本地权重 / 推理服务），未实测字段写 `not_run`，不写 0、不写估算。
- **创作手记 v6.0**：`docs/PLAYSMITH-创作手记-v6.0.docx`，补“人做了什么 / AI 做了什么”分工。

## 2026-12-01 · 小模型在环实测链路

- `tools/model-loop.mjs` 跑通“brief → 规格 JSON → 字段校验 → 一次修复机会 → 落原始记录”的闭环：远端 OpenAI 兼容端点一次尝试 PASS（`evidence/model-inloop.json`），修复轮 PASS（`evidence/model-inloop-repair.json`）。
- 本地 llama.cpp（q4_k_m）同 brief 两次真实运行留存：`model-inloop-local-05b.json`（0.5B，FAIL，genre 判成 survival、字段格式不符）、`model-inloop-local-15b.json`（1.5B，PASS）。两份为历史记录，本轮未复跑。

## 覆盖边界（一直有效，不随版本放宽）

- 有专属闸门：arena（`gates.mjs`，10 条）、tower-defense（`gates-td.mjs`，4 条）。
- 只有行为探针、没有专属闸门：平台跳跃 `skyline-run.html`、弹幕 `orbit-bullet.html`（`behavior-probe.mjs` / `behavior-coverage.mjs`）。任何材料不得把这两类写成“已过闸门验收”。
- 闸门只证明“不至于没法玩”，不证明“好玩”。
