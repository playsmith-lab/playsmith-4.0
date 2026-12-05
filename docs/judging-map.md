# 评分对照 · Judging map

> 这张表不是“自评分”，是把五个评分维度对应的**可复跑证据**放在一页里。评委可以按“怎么验证”一列逐项打开，不需要读完整份文档。
> 自评分与对手分的完整对比在仓库外的 `02-评分/评分报告-v10.md`；这里只列本作品的事实与边界。

## 90 秒路径

1. 双击 `index.html` → 按 **铸造 / FORGE** → 看 9–45 局与 10 项闸门 → 按 **导出 / EXPORT** → 确认 `SELF-TEST PASS`。
2. 打开 `examples/five-functions/index.html` → 按 **运行自检 / SELF-TEST** → 看 `deterministic YES`。
3. 打开 `examples/gate-doctor/index.html` → 载入失败样例 → 看 4 个失败诊断与单变量补丁。
4. 打开 `examples/echo-defense/index.html` → 「自动布防」→「运行自检」→ 看 `deterministic YES · finite YES`（第二品类实验）。
5. 打开 `⚡ LLM 推理 · 可选` → Base URL 填本地 llama.cpp/Ollama → 用本地端点 → 铸造，看 `meta.intentSource="llm"`。
6. 用 `npm run serve` 后打开 `examples/echo-defense/forge.html` → **LLM 生成** → 看 `source=LLM`、6 波；再 **试玩生成关卡** → 自检 PASS。没端点时必须显示 `FALLBACK`。
7. 终端执行 `npm test` → 看 `ALL PASS`。
8. 读 [`创作手记.md`](创作手记.md) 第 5 节“三次翻车”与第 19 节 v4.1。

---

## 实用价值 · 30 分

**主张：** 解决的是小模型“生成的游戏跑不起来”的实际问题，不是又一个 demo 生成器。

| 证据 | 位置 | 怎么验证 |
|---|---|---|
| 模型只填 3.3KB 声明式 spec，不写代码 | [`spec-schema.md`](spec-schema.md) | 读字段表；三份示例只有数值/配色差异 |
| 每次首铸 9 局、3 画像（最多 45） | `index.html` 铸造台 | 按 FORGE，看候选表 |
| 10 项硬闸门，失败拒绝导出 | `index.html` 闸门面板 | 改一个极端数值，看闸门变红/REFUSED |
| 单文件导出，离线可玩 | `examples/neon-requiem/neon-requiem.html` | 双击打开，WASD 移动 |
| 别的创作者可只用 5 个函数接入 | [`../examples/five-functions/`](../examples/five-functions/) | 打开页面，跑自检；读 `adapter.js` |
| 别人的失败 trace 也能被解释 | [`../examples/gate-doctor/`](../examples/gate-doctor/) | 打开，载入失败样例；看 4 个失败 + 14 个候选改动 |
| 第二个品类真的能跑 | [`../examples/echo-defense/`](../examples/echo-defense/) | 打开，点「自动布防」→「运行自检」；看 `deterministic YES · finite YES · kills > 0`；8 波塔防、3 种塔 |
| 第二品类可接 brief→曲线 | [`../examples/echo-defense/forge.html`](../examples/echo-defense/forge.html) | 本地 0.5B / 1.5B 生成 6 段曲线 + 塔偏好，编译器展开 6 波；看 `source=LLM`；1.5B 实测 11.6 s，生成关卡 1800 步自检 PASS，见 `evidence/v412-15b-forge.json`；无端点时明确 `FALLBACK` |
| 没有 ModelScope token 也能用真实模型 | `index.html` → `⚡ LLM 推理` → Base URL | 填本地 `http://127.0.0.1:8081/v1` → 用本地端点 → 铸造；见 `evidence/v37-local-llm.json` |

**诚实边界：** 主工作台仍只做单局竞技场；塔防是独立实验，forge 只让模型提曲线/偏好，wave 展开和夹取由编译器完成，不是模型逐字段写完整 spec，也不套用竞技场 10 闸门。能证明“不至于没法玩”，不能证明“好玩”；不生成剧情、关卡或美术。

---

## AI / Agent 能力 · 25 分

**主张：** 模型负责意图，编译器负责执行，闸门负责验证，修复有界且可回滚。

| 证据 | 位置 | 怎么验证 |
|---|---|---|
| `SOURCE` 芯片区分 `LLM / FALLBACK / RULES` | `index.html` 顶部 | 配置/不配置 endpoint 各跑一次；看 `#llmNote`；本地 0.5B 实测 `LLM 成功 · 7075ms`、1.5B 实测 `LLM 成功 · 11600ms` |
| 任意 OpenAI 兼容端点 | `index.html` → `⚡ LLM 推理` | Base URL 填 llama.cpp/Ollama/vLLM；`meta.intentSource="llm"`；见 `evidence/v37-local-llm-final.json` |
| 失败回退不阻断铸造 | `#llmNote` | mock 500 时仍产出合法 spec（截图 `evidence/v32-llm-fallback.png`） |
| 任务执行 | 9 局/轮 × 3 画像（最多 45） | 候选表逐行分数 |
| 状态感知 | 每局记录 TTK、命中率、爆发、曲线 | 候选详情/闸门面板 |
| 结果验证 | 10 项闸门 | 全绿才允许导出 |
| 反馈修正 | 最多 4 轮，只改数字，不升回滚 | 候选表 `repairs` 列；改坏一个值看回滚 |
| 失败可解释（Gate Doctor） | [`../examples/gate-doctor/`](../examples/gate-doctor/) + 主工作台 CHECKS 卡片 | 载入失败 trace → 每项失败给出 `why / next / 单变量 path`；`node test.mjs` 33 断言；v3.9 主工作台内嵌「闸门急诊」，并可用「真实失败样例」打开真实 `62/100` trace |
| 证据路由（GAZE 1.2） | [`../skills/gaze/`](../skills/gaze/) | `node scripts/run-fixtures.mjs` → top-1 97.5% |
| 第二品类 brief→曲线（v4.1） | [`../examples/echo-defense/forge.html`](../examples/echo-defense/forge.html) | 本地 Qwen2.5-1.5B 输出 `wave1..wave6` + `pulse/frost/mortarBias`，编译器夹取并展开 6 波；`source=LLM`，自检 PASS；见 `evidence/v41-forge.json` |

**诚实边界：** CI 仍跑规则路径；真实 LLM 证据是本地 llama.cpp 的 1.5B，不是 CI 里的云模型。`FALLBACK` 是受支持路径，不是失败。GAZE 的 40 条 fixtures 不是独立盲测集。forge 的模型只提出曲线/偏好，不逐字段写完整塔防 spec，也不改竞技场编译器。

---

## 工程完成度 · 25 分

**主张：** 一个 1.5MB 的单文件工作台，零依赖、零构建、可测试、可部署、可复现。

| 证据 | 位置 | 怎么验证 |
|---|---|---|
| 单文件工作台 | `index.html`（1,522,693 B） | 双击打开；无 `npm install` |
| 导出运行时自检 | 导出前拦截 | `SELF-TEST PASS · canvas 800×450 · 53% 亮像素 · 6% · 0 error` |
| 582 断言 | [`../tests/run.mjs`](../tests/run.mjs) | `npm test` → `ALL PASS` |
| 静态服务器 | [`../tools/serve.mjs`](../tools/serve.mjs) | `npm run serve` → 200（见 `evidence/serve-smoke.txt`） |
| CI | [`../.github/workflows/ci.yml`](../.github/workflows/ci.yml) | push/PR 自动 `npm test` |
| 快照/恢复确定性 | `examples/five-functions` | 自检 `900 steps b3806b85 → +180 12cf9293 → restore +180 12cf9293` |
| 真实浏览器证据 | [`../evidence/`](../evidence/) | 多张截图 + trace/export JSON/TXT |
| 公网可访问（临时镜像） | [`LIVE.md`](LIVE.md) | 打开 URL → FORGE → 100/100 → 0 error；重启脚本 `tools/start-mirror.ps1` |
| 三档眼检（含 Gate Doctor、塔防、Forge） | [`../evidence/gate-doctor-eyecheck.json`](../evidence/gate-doctor-eyecheck.json) + [`../evidence/v38-eyecheck.json`](../evidence/v38-eyecheck.json) + [`../evidence/v39-eyecheck.json`](../evidence/v39-eyecheck.json) + [`../evidence/td-eyecheck.json`](../evidence/td-eyecheck.json) + [`../evidence/v40-workbench-eyecheck.json`](../evidence/v40-workbench-eyecheck.json) + [`../evidence/v41-eyecheck.json`](../evidence/v41-eyecheck.json) | 390/768/1440 × 多页面全部 PASS 7/7；v3.9 390 宽 iframe 不横向溢出；v4.0 塔防 canvas 358×201；v4.1 工作台/塔防/Forge 9 次全 PASS |

**诚实边界：** 没有后端、没有账号系统、没有云存档；工作台是静态文件，模型调用是可选网络依赖。公网镜像是 Cloudflare Quick Tunnel，进程停止 URL 即失效；官方 ModelScope/GitHub 仍需所有者发布。

---

## 开源与复用 · 10 分

**主张：** 不是“放了 LICENSE 就算开源”，而是别人能跑、能改、能扩展。

| 证据 | 位置 | 怎么验证 |
|---|---|---|
| MIT | [`../LICENSE`](../LICENSE) | 读 |
| 4 份 spec（3 竞技场 + 1 塔防） | [`../examples/`](../examples/) | `npm test` 逐份校验；塔防走独立 genre 校验 |
| 5 函数最小接入 | [`../examples/five-functions/`](../examples/five-functions/) | 打开即跑；`adapter.js` 可替换 |
| 第二品类复用同一契约 | [`../examples/echo-defense/`](../examples/echo-defense/) | 打开塔防；`adapter.js` 同样暴露 mount/step/render/snapshot/restore |
| 第二品类可复现生成 | [`../examples/echo-defense/forge.html`](../examples/echo-defense/forge.html) | `forge.js` 零依赖；换端点只改 `ps.td.base`；spec JSON 可下载/深链试玩 |
| 字段级文档 | [`spec-schema.md`](spec-schema.md) | 每个字段的范围/默认值 |
| 两个技能：源码 + `.skill` 包 | [`../skills/`](../skills/) | 解压 `.skill` 看顶层文件夹与 `SKILL.md` |
| Gate Doctor 源码 + 两份 fixture | [`../examples/gate-doctor/`](../examples/gate-doctor/) | `node test.mjs`；`doctor.js` 可在浏览器/Node 复用 |
| 零依赖测试 + CI | `tests/`、`.github/` | `npm test` |

**诚实边界：** GitHub/ModelScope 尚未由所有者发布；仓库是上传就绪状态。公网镜像是临时隧道，不是官方仓库。

---

## 创作手记质量 · 10 分

**主张：** 记录真实实现、真实翻车、真实数字，不写成功学。

| 证据 | 位置 | 怎么验证 |
|---|---|---|
| 当前构建日志 | [`创作手记.md`](创作手记.md) | 第 0 节列出“原帖 vs 当前”的数字差异 |
| 原帖全文保留 | [`创作手记-原帖.md`](创作手记-原帖.md) | 与 ModelScope 帖子对照 |
| 52/51 分拒绝交付 | 创作手记 §5.1 | 首页也保留这一版 |
| 导出空白 bug 的根因与修法 | 创作手记 §5.2 | 隐藏 iframe rAF 节流 + opaque origin |
| 390px 滚动/20px 按钮 | 创作手记 §5.3 | `eye-check.js demo/broken.html` 复现 |
| GAZE 唯一 miss | 创作手记 §6 | `conflict-fps-shadow`，置信度 0.68 |
| 22 次变异 10 个漏网 | 创作手记 §9 | 盲区写在首页 |
| 未做的事 | 创作手记 §10 | 对照实验、真实 LLM、DGX 实机均标注未做 |

**诚实边界：** 原帖的 27 局/56KB 与当前 9–45 局/60KB 不同，已在第 0 节逐项解释；不把旧数字冒充新数字。

---

## 一句话

如果只记一件事：**这个工具的价值不在“生成”，在“拒绝交付”。** 9–45 局、10 项闸门、4 轮上限，都是为了让“看起来完成了”的东西在导出前被拦下来。

