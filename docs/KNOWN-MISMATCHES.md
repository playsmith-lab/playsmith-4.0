# 已知口径差异（页面 vs 仓库实物）

这张表只记“页面上写了、但和仓库实物对不上”的地方。页面 `page/index.html` 视觉 / 布局 / 交互冻结，本轮不改；仓库侧以实际文件为准，逐条给出证据和处置。

| # | 页面写法 | 实物 | 处置 |
| --- | --- | --- | --- |
| 1 | `gaze-2.0` “25 张症状卡” | `skills/gaze-2.0/cards/` 60 张卡（另 `index.json` 一份索引） | README 已写 60；页面文案待解冻后同步 |
| 2 | `gaze.py` “327 行” | 实际 491 行 | README 已写 491；页面文案待解冻后同步 |
| 3 | 页面导出报告写 `node tools/compile.mjs …` | v3.0.0 起该文件存在，`--preset` 路径 10 PASS，`--brief` 路径带难度标定 | 已补齐，不再死链 |
| 4 | 页面写 `node tools/probe.mjs --expect entities>0` | 文件存在，`--expect` 真解析；不认识或不成立非 0 退出 | 已补齐 |
| 5 | 页面写 `npm run perf -- --budget 60fps --drawcalls 200` | `tools/perf.mjs` 存在，package.json 有 `perf` 脚本 | 已补齐；浏览器 GPU 帧率仍记 `not_run` |
| 6 | 页面写 `node examples/templates/headless-check.mjs` | 文件存在，三模板 × 双种子 6/6 | 已补齐 |
| 7 | 页面写 `examples/templates/headless-check.mjs` 放在 templates 下 | 实际就在 `examples/templates/` | 与页面一致，无需改 |
| 8 | README 曾写“公开仓库已存在”，PUBLISH / 手记写“还没推” | 仓库已发布，Pages 与 Release 均上线 | 三处文档已统一为当前状态 |

## 仍然不能算“通过”的

- **CI**：`.github/workflows/verify.yml` 已于 2026-12-04 入库（提交 `d92ce3c`），Actions run 47267949195 的 Node 18 / 20 两个矩阵均 success。这一项已从 `not_run` 变为有远端记录，其余未跑平台仍按各字段记 `not_run`。
- **页面内联 10 条判据文本**：尚未同步到 `gates.mjs` 收紧后的阈值，差异见 `evidence/page-parity.md`（VERIFY.md V8，部分一致）。
- **跨引擎**：Unity / UE / Godot / Three / Phaser 零工程文件，本仓库只交付“规格 → 单文件 HTML”。
- **真人可玩性**：闸门只证明“不至于没法玩”，不证明“好玩”。

## 复核命令

```bash
node tools/probe.mjs --expect entities>0
node tools/compile.mjs --preset neon-requiem --out dist/spec.json --html dist/game.html --verify
npm run verify
```
