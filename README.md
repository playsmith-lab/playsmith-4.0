# PLAYSMITH · 玩匠

**一句话 → 声明式规格 → 多画像试玩 → 闸门 → 单文件游戏。**
让 0.5B–3B 的小模型也能交出"跑得起来、判得出好坏"的游戏。

不是提示词模板，是一套能**拒绝交付**的工具链：模型只填 JSON 规格，编译器负责生成，闸门负责判死。三条验收命令全部离线、零 npm 依赖、约 20 秒跑完。

```
node scripts/runner.mjs --runs 27 --seed 42     # 27 局 → 10 项闸门 → verdict.md
node scripts/runner.mjs --verify                 # 同参数指纹一致 / 换 brief 指纹不同
node scripts/gates-td.mjs --template examples/templates/towerline.html   # 塔防 4 项闸门
```

（工作目录 `skills/playsmith-3.0`。全部命令的真实输出与预期值见 [docs/VERIFY.md](docs/VERIFY.md)。）

## 它解决什么问题

小模型写游戏循环会崩：状态机写漏一个分支、碰撞判反、胜利条件永远触发不了。而"AI 生成游戏"的多数方案止步于"看起来像"，没有任何东西能说"这局不能交"。

PLAYSMITH 把两件事分开：**模型只做它擅长的（把一句话翻译成十几个字段的 JSON），确定性的部分（编译、跑局、判分）交给代码。** 模型坏了，坏在字段上，可定位、可回喂、可重试。

- **实用价值**：把"AI 做的游戏能不能交"变成一个可执行的判定，而不是人肉看一眼。
- **可复现**：同 brief 同种子两轮指纹必须一致；不一致说明运行时有隐藏状态，闸门结论不可信。
- **能拒绝**：命中率带 8–95% 等于没判，收到 30–75%；brief 说塔防而编译器给 `genre=lanes` 时直接 exit 2，不许拿 arena 全绿冒充塔防验收。

## 里面有什么

| 路径 | 是什么 | 怎么用 |
| --- | --- | --- |
| `page/index.html` | 线上页面的源码。HTML / CSS / JS 全在这一个文件里，没有构建步骤 | 双击打开，改完刷新就生效。**视觉/布局/交互冻结** |
| `skills/playsmith-3.0/` | 核心技能：一句话 → 声明式规格 → 多画像试玩 → 闸门 → 单文件游戏。**验收可完全离线跑** | `node scripts/runner.mjs --runs 27 --seed 42` 出 `trace.json` + `verdict.md`；`--verify` 验指纹；`gates-td.mjs` 跑塔防闸门 |
| `skills/gaze-2.0/` | 技能二：GAZE 故障排查。25 张症状卡 + `gaze.py` 本地规则路由 | `python gaze.py --selftest` 先自检；实际用的时候按 SKILL.md 喂截图、日志、探针 |
| `skills/delivery-discipline-3.0/` | 技能三：交付纪律。先写愿望回执，再按 3+1−1 配成熟件，最后 30 秒验货 | 整个文件夹放进 `.claude/skills/` 或 `.agent/skills/`；也可以直接读 SKILL.md 照着做 |
| `tools/model-loop.mjs` | 可选工具。把一个 brief 发给任意 OpenAI 兼容端点，拿回规格，逐字段校验，给模型一次修复机会 | `node tools/model-loop.mjs --endpoint http://127.0.0.1:8080/v1 --model qwen3-4b --out evidence/local.json` |
| `evidence/` | 原始记录，只增不改 | 直接看 JSON，原始响应、耗时、错误清单都在 |
| `docs/` | 创作手记 + [架构说明](docs/ARCHITECTURE.md) + [验收矩阵](docs/VERIFY.md) | Word 打开手记；两份 md 直接读 |

## 覆盖到哪，没覆盖到哪

**这条表是硬口径，不看宣传语。**

| 品类 | 专属闸门 | 状态 |
| --- | --- | --- |
| 单局竞技场（arena） | 10 条判据 | **已覆盖**，`gates.mjs` |
| 塔防（tower-defense） | 4 条判据 | **已覆盖**，`gates-td.mjs` |
| 平台跳跃（skyline-run） | 无 | 只有行为探针 `behavior-probe.mjs` / 覆盖率 `behavior-coverage.mjs` |
| 弹幕（orbit-bullet） | 无 | 同上 |

**不提供** Unity / UE / Godot 4 / Three、Phaser 的工程脚手架。它交付的是单文件 HTML 游戏，不是引擎插件——需要引擎工程的场景请用别的工具，本项目不声称覆盖。

## 三个技能各管什么

- **玩匠**：0.5B–3B 的小模型写代码容易崩。这个包只让它填 JSON 规格，编译器负责生成，试玩和闸门决定交不交。
- **GAZE**：白屏、报错、掉帧，先读哪张卡。25 张卡按证据类型分，本地规则先过一遍，不花 token。
- **交付纪律**：强模型不是不会做，是把时间花在看不见的 bug 上。这个包让它先写回执再动手，30 秒收口，别反复自检。

## 跑起来需要什么

- 看页面：只要浏览器。不用装东西，断网也能开。
- 跑离线验收（27 局 + 10 项闸门）：Node 18+，零 npm 依赖，不开浏览器、不联网，约 20 秒。
- 跑 `gaze.py`：Python 3.10+，不需要第三方库。
- 跑 `model-loop.mjs` / `model-bench.mjs`：Node 18+，外加一个能访问的 OpenAI 兼容端点。
- 用三个技能：任何支持 `SKILL.md` 的 Agent 工具，Claude Code、Codex、Antigravity 都行。

## 两个数字别混

- **页面工作台演示 18 局**：6 种敌人 × 3 画像，是页面里那一跑的演示口径。
- **完整验收 27 局**：3 画像 × 9 种子，由 `node scripts/runner.mjs --runs 27 --seed 42` 离线执行。

## 怎么贡献

见 [CONTRIBUTING.md](CONTRIBUTING.md)。最短版本：先跑通 [docs/VERIFY.md](docs/VERIFY.md) 里的五条命令，再动代码；不改页面视觉；不引 npm 依赖；闸门阈值只收紧不放宽。

## 许可

MIT，见 `LICENSE`。页面、三个技能包、工具、手记都是我自己写的，没有第三方美术素材、图片、音频。

## 线上地址

- 作品页：https://www.modelscope.cn/studios/mmjmmj/aaaaaaa
- 创作手记：https://www.modelscope.cn/posts/439636
