# PLAYSMITH 源码包

这是我参赛作品的完整源码。解压后双击 `page/index.html`，看到的就是线上那页。

## 里面有什么

| 路径 | 是什么 | 怎么用 |
| --- | --- | --- |
| `page/index.html` | 线上页面的源码。HTML / CSS / JS 全在这一个文件里，没有构建步骤 | 双击打开，改完刷新就生效 |
| `skills/delivery-discipline-3.0/` | 技能一：交付纪律。先写愿望回执，再按 3+1−1 配成熟件，最后 30 秒验货 | 整个文件夹放进 `.claude/skills/` 或 `.agent/skills/`；也可以直接读 SKILL.md 照着做 |
| `skills/gaze-2.0/` | 技能二：GAZE 故障排查。25 张症状卡 + `gaze.py` 路由脚本 | `python gaze.py --selftest` 先自检；实际用的时候按 SKILL.md 喂截图、日志、探针 |
| `skills/playsmith-3.0/` | 技能三：玩匠。一句话 → 声明式规格 → 多画像试玩 → 闸门 → 单文件游戏。**验收可完全离线跑** | `node scripts/runner.mjs --runs 27 --seed 42` 出 `trace.json` + `verdict.md`；`node scripts/runner.mjs --verify` 验同种子指纹一致；`node scripts/gates-td.mjs --template examples/templates/towerline.html` 跑塔防闸门 |
| `tools/model-loop.mjs` | 可选工具。把一个 brief 发给任意 OpenAI 兼容端点，拿回规格，逐字段校验，给模型一次修复机会 | `node tools/model-loop.mjs --endpoint http://127.0.0.1:8080/v1 --model qwen3-4b --out evidence/local.json` |
| `evidence/` | 上面那个工具跑出来的原始记录，含一次 7 条错误修到 0 的完整过程；`model-inloop-local-05b.json` / `-15b.json` 是 2026-12-01 本地 llama.cpp（q4_k_m）的两次真实运行；`model-bench-result.json` 记录“本机无权重、未跑”的实测状态；`td-verdict.md/.json` 是塔防闸门实跑产物 | 直接看 JSON，原始响应、耗时、错误清单都在 |
| `docs/` | 创作手记 | Word 打开 |

## 三个技能各管什么

- **交付纪律**：强模型不是不会做，是把时间花在看不见的 bug 上。这个包让它先写回执再动手，30 秒收口，别反复自检。
- **GAZE**：白屏、报错、掉帧，先读哪张卡。25 张卡按证据类型分，本地规则先过一遍，不花 token。
- **玩匠**：0.5B–3B 的小模型写代码容易崩。这个包只让它填 JSON 规格，编译器负责生成，试玩和闸门决定交不交。

## 跑起来需要什么

- 看页面：只要浏览器。不用装东西，断网也能开。
- 跑离线验收（27 局 + 10 项闸门）：Node 18+，零 npm 依赖，不开浏览器、不联网，约 20 秒。
- 跑 `gaze.py`：Python 3.10+，不需要第三方库。
- 跑 `model-loop.mjs`：Node 18+，外加一个能访问的 OpenAI 兼容端点。
- 用三个技能：任何支持 `SKILL.md` 的 Agent 工具，Claude Code、Codex、Antigravity 都行。

## 两个数字别混

- **页面工作台演示 18 局**：6 种敌人 × 3 画像，是页面里那一跑的演示口径。
- **完整验收 27 局**：3 画像 × 9 种子，由 `node scripts/runner.mjs --runs 27 --seed 42` 离线执行。

## 闸门覆盖到哪

- 已覆盖：**单局竞技场（arena，10 条判据）** + **塔防（tower-defense，4 条判据）**。
- 未覆盖：平台跳跃（`skyline-run.html`）与弹幕（`orbit-bullet.html`）只有行为探针（`behavior-probe.mjs` / `behavior-coverage.mjs`），没有专属闸门，任何材料都不把这两类写成“已过闸门验收”。

## 许可

MIT，见 `LICENSE`。页面、三个技能包、工具、手记都是我自己写的，没有第三方美术素材、图片、音频。

## 线上地址

- 作品页：https://www.modelscope.cn/studios/mmjmmj/aaaaaaa
- 创作手记：https://www.modelscope.cn/posts/439636
