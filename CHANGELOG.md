# 变更记录

只记"行为变了"的事，不记错别字。日期为本地时间。

## 3.0 — 2026-12-03

**闸门**
- 收紧 arena 判据：命中率带由 8–95% 收到 30–75%，老手存活带由 60–400s 收到 90–200s。
  改因：8–95% 等于不判；60–400s 让"难度塌了"和"难度爆了"都能过。
- 新增 `TD_ROUTE` 守卫：brief 含塔防词（塔/防御/波次/tower/wave）而编译器给出 `genre≠tower-defense` 时，`gates.mjs` 以 exit 2 拒绝出具 PASS。
  改因：实测用"做一个塔防"的 brief 跑，被编译成 `genre=lanes`，10 项 arena 闸门照样全过——品类错配没有被拦住。
- `gates-td.mjs` 独立成第四个入口，4 条判据（波次推进 / 漏怪扣命 / 经济成长曲线 / 防御开火生效），跑 `examples/templates/towerline.html`。

**可复现**
- `runner.mjs --verify` 落 `verify.json`：同 brief 同种子两轮指纹必须一致，换 brief 指纹必须不同。
- 27 局口径固定为 3 画像 × 9 种子（`--runs 27 --seed 42`），与页面工作台演示的 18 局（6 敌人 × 3 画像）区分开，两个数字不再混报。

**证据**
- `evidence/model-bench-result.json` 如实记录本机模型实测状态；运行时缺失时字段写 `not_run`，不写 0，也不写估算。
- `evidence/model-inloop-local-05b.json` / `-15b.json`：2026-12-01 本地 llama.cpp（q4_k_m）两次运行的原始响应、错误清单、修复轮次。
- `evidence/page-parity.md`：页面内联判据与 `scripts/gates.mjs` 的逐条对照，标出已同步 / 待同步。
- `evidence/td-verdict.md` / `.json`：塔防闸门实跑产物。

**文档**
- 创作手记 v6.0：补"人做了什么 / AI 做了什么"分工，两处 bug 落到文件名与变量名。
- README 增覆盖范围表：明确写清哪些品类有专属闸门、哪些只有行为探针。

## 2.0 — 2026-11-2x

- GAZE 症状卡从 12 张扩到 25 张，`gaze.py` 改成本地规则先行、命中不了才升级到人工判读。
- 交付纪律定型为"愿望回执 → 3+1−1 配成熟件 → 30 秒验货"。

## 1.0 — 2026-11-1x

- 一句话 → 声明式 spec → 编译 → 单局运行 → 闸门 的最短链路跑通。
