# PLAYSMITH · 玩匠

**一句话 → 声明式规格 → 多画像试玩 → 闸门 → 单文件游戏。** 给 0.5B–3B 本地小模型用的游戏创作与验收工具链：模型只填 JSON 规格，编译器锁结构，试玩和闸门决定交不交。

零 npm 依赖、不开浏览器、不联网；一条命令跑完离线验收。

## 30 秒快速开始

环境：Node 18+（跑验收）；Python 3.10+ 可选（跑 gaze 自检，缺了记 SKIP，不算失败）。

```bash
# 1. 全量离线验收：27 局试玩 + 可复现指纹 + 塔防闸门 + 行为探针 + 覆盖 + 实测台自检 + gaze 自检
npm run verify

# 2. 只跑竞技场 27 局 + 10 项闸门（等价于 verify 的第一项）
npm run playtest

# 3. 一句话 → 单文件游戏（这里用包内 10/10 的成品规格演示）
node tools/compile.mjs --preset neon-requiem --out dist/spec.json --html dist/game.html --verify
#    换成 --brief "你的需求" 走真实 brief→规格 路径；闸门拒绝就如实报 FAIL，不粉饰

# 4. 看成品页面：直接用浏览器打开 page/index.html（断网可开，无构建步骤）
```

> 本仓库零依赖，不需要 `npm install`。验收产物写到系统临时目录，跑完自动清理，不在仓库里留 `trace.json` / `verdict.md` / `verify.json`。

## 仓库结构

| 路径 | 是什么 | 怎么用 |
| --- | --- | --- |
| `page/index.html` | 线上页面源码，HTML/CSS/JS 单文件，无构建步骤 | 双击打开；**视觉 / 布局 / 交互冻结** |
| `skills/playsmith-3.0/` | 核心技能：规格编译、多画像试玩、arena + 塔防闸门、行为探针、覆盖探针、模型实测台 | 脚本见下表；字段表见 `references/spec-fields.md` |
| `skills/gaze-2.0/` | GAZE 故障排查：60 张症状卡 + `gaze.py`（491 行）本地规则路由 | `python gaze.py --selftest` 自检 |
| `skills/delivery-discipline-3.0/` | 交付纪律：愿望回执 → 3+1−1 配成熟件 → 30 秒验货 | 读 `SKILL.md` 照做，或整个文件夹放进 Agent 技能目录 |
| `tools/model-loop.mjs` | 可选工具：brief → OpenAI 兼容端点 → 规格 JSON → 字段校验 → 一次修复机会，落原始记录 | `node tools/model-loop.mjs --endpoint <url> --model <name> --out evidence/local.json` |
| `tools/compile.mjs` | brief / preset → `spec.json` → 单文件 HTML；`--verify` 直连 27 局闸门 | `node tools/compile.mjs --preset neon-requiem --out dist/spec.json --html dist/game.html --verify` |
| `tools/probe.mjs` | 行为探针 CLI，真解析 `--expect`，不认识或不成立的表达式非 0 退出 | `node tools/probe.mjs --expect entities>0` |
| `tools/perf.mjs` | headless 仿真预算（fps / drawcalls），明确不冒充 GPU 帧率 | `node tools/perf.mjs --budget 60fps --drawcalls 200` |
| `examples/templates/headless-check.mjs` | 三模板 × 双种子 6 次无浏览器冒烟 | `node examples/templates/headless-check.mjs` |
| `examples/specs/` | 三份规格样例：`arena-basic.json`、`arena-hardcore.json`、`tower-defense.json` | 对照 `references/spec-fields.md`；文件头 `_meta` 写明 brief 类型与预期闸门 |
| `evidence/` | 模型在环实测的原始记录（只增不改） | 直接看 JSON：原始响应、耗时、错误清单、修复轮次 |
| `docs/` | 创作手记（Word）与说明文档 | Word 打开手记 |
| `scripts/verify-all.mjs` | 全量验收串跑入口，汇总成表 | `node scripts/verify-all.mjs` |

## 验收矩阵

| # | 命令 | 验什么 | 预期输出 |
| --- | --- | --- | --- |
| 1 | `npm run playtest`（`runner.mjs --runs 27 --seed 42`） | arena 27 局试玩 + 10 项闸门 | exit 0；`[GATES] 10 PASS / 0 FAIL / 0 SKIP`；内置 final 规格 specHash `92938d38` |
| 2 | `runner.mjs --verify` | 可复现性：同参数两轮指纹一致；换 brief 指纹不同 | `同参数两轮指纹一致: PASS`；`换 brief 指纹不同: PASS`，exit 0 |
| 3 | `npm run td`（`gates-td.mjs`） | 塔防 4 项专属闸门（波次 / 漏怪扣命 / 经济成长 / 开火生效） | `[GATES-TD] 4 PASS / 0 FAIL / 0 SKIP`，TD-01…TD-04 全 PASS，exit 0 |
| 4 | `npm run probe`（`behavior-probe.mjs`） | 塔防 / 平台 / 弹幕三模板行为断言 + 同种子确定性 | 三行 `PASS`，断言全过，exit 0 |
| 5 | `npm run coverage`（`behavior-coverage.mjs`） | 三模板状态格 / 状态转移覆盖下限 | 表内三行 `PASS`，exit 0 |
| 6 | `npm run bench`（`model-bench.mjs --selftest`） | 编译 → 27 局 → 闸门 管线可用（离线自检，不算任何模型成绩） | selftest 闸门全过；未给端点时 `status: not-run`，不写臆造数字 |
| 7 | `python skills/gaze-2.0/gaze.py --selftest` | 60 张症状卡路由自检 | `自测结果：5/5 通过`，exit 0；Python 不可用记 SKIP |
| 8 | `node tools/compile.mjs --preset neon-requiem --out dist/spec.json --html dist/game.html --verify` | brief/成品规格 → 规格 JSON → 单文件 HTML → 27 局闸门 | `[GATES] 10 PASS / 0 FAIL / 0 SKIP`；specHash `92938d38`；HTML 约 463 KB；exit 0 |
| 9 | `node tools/probe.mjs --expect entities>0` | 三模板行为探针 + `--expect` 真判定 | 塔防实测 6、弹幕实测 60、平台该指标记 n/a；exit 0 |
| 10 | `node tools/perf.mjs --budget 60fps --drawcalls 200` | headless 仿真预算 | 仿真最差远高于 60fps，峰值 26/200 drawcalls；exit 0；浏览器帧率记 not_run |
| 11 | `node examples/templates/headless-check.mjs` | 三模板 × 双种子 6 次冒烟 | `6/6 通过`，exit 0 |

单项脚本都在 `skills/playsmith-3.0/scripts/`；`npm run verify` 按上表顺序串跑，任一 FAIL 退 1。

### brief 路径会做难度标定

`node tools/compile.mjs --brief "…"` 编译完不是直接交付，而是先二分一个放宽系数（只动数值：玩家血量、敌人血/伤害、每波数量），把老手平均存活推进闸门 07 的 90–200s 带内，再拿**标定后的这份规格**跑 27 局验收。

- 单局时长不足 210s 时会被抬到 210s，并在输出里打印 `时长 60→210s`；这是为了让存活带有意义，属于显式取舍。
- 标定过程与前后值写进 `--json` 输出的 `calibration` 字段（`before / after / rounds / ease / duration`）。
- 不想要这段就加 `--no-tune`，此时按 brief 直译交付，闸门该 FAIL 就 FAIL。

实测一例：「一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟」直译后老手平均 29.7s（带外），标定 1 轮、`ease=0.5`、时长 60→210s，老手 112.5s，27 局 **10 PASS / 0 FAIL**（specHash `9eeaabdb`）。另一例「五分钟一局」直译 191.8s 偏简单，`ease=-0.2` 收到 128.5s，同样 10 PASS。

## 局数口径（三个数字别混）

- **18 局**：页面工作台演示口径，6 种敌人 × 3 画像，是页面里那一跑的演示数字。
- **27 局**：离线完整验收口径，3 画像 × 9 种子（baseSeed 42 派生），由 `runner.mjs --runs 27 --seed 42` 执行。
- **`evidence.totalRuns = 27`**：页面启动闸门每轮 9 局（3 画像 × 3 种子 11/42/77）；27 是 baseline + 2 轮修复 = 3 轮 × 9 局的**累计次数**，`evidence.samples` 只有最后一轮的 9 条。它和离线验收的 27 局同为 27，但种子集、采样份数不同，汇总指标只看方向，不逐值对齐。

## 覆盖边界

| 品类 | 专属闸门 | 状态 |
| --- | --- | --- |
| 单局竞技场（arena） | 10 条判据（`gates.mjs`） | 已覆盖 |
| 塔防（tower-defense） | 4 条判据（`gates-td.mjs`） | 已覆盖 |
| 平台跳跃（`skyline-run.html`） | 无 | 只有行为探针 / 覆盖探针 |
| 弹幕（`orbit-bullet.html`） | 无 | 只有行为探针 / 覆盖探针 |

- arena 十条闸门不覆盖塔防；brief 是塔防而编译成别的品类时，`gates.mjs` 品类路由守卫直接拒绝出具 PASS（exit 2），不能拿 arena 全绿冒充塔防验收。
- 闸门只证明“不至于没法玩”，不证明“好玩”；好玩要真人坐下来说了算。
- 本仓库不提供 Unity / UE / Godot / Three / Phaser 工程脚手架，交付物是单文件 HTML 游戏。

## 远端仓库与 CI 状态

- 公开仓库：**https://github.com/playsmith-lab/playsmith-3.0**（Public，默认分支 `main`）
- 在线预览（GitHub Pages）：**https://playsmith-lab.github.io/playsmith-3.0/** —— 首页给三条入口：直接玩成品、打开工作台、下载 Release。
- 发行版：**https://github.com/playsmith-lab/playsmith-3.0/releases/tag/v3.0.0** —— 三个 `.skill` 技能包 + 创作手记 docx + 成品单文件 HTML。
- **CI 已跑绿**：`.github/workflows/verify.yml` 已入库（提交 `d92ce3c`），Actions run [47267949195](https://github.com/playsmith-lab/playsmith-3.0/actions/runs/47267949195) 中 Node 18 / 20 两个矩阵均 success，跑的就是 `npm run verify`。
- 复现口径：`node scripts/verify-all.mjs`（7 PASS / 0 FAIL / 0 SKIP，exit 0），本地与 CI 同一条命令。
- 页面文案与仓库实物的已知差异（GAZE 卡片数 / 行数等）逐条列在 `docs/KNOWN-MISMATCHES.md`，页面冻结不改，仓库侧写真实数值。
- 仓库名与技能包名已统一为 `playsmith-3.0`，克隆后目录结构与 `skills/playsmith-3.0/` 一致，可直接放进 Agent 技能目录。

## 许可与来源

MIT，见 `LICENSE`。页面、三个技能包、工具、文档均为原创，未使用第三方美术素材、图片或音频。
