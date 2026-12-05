---
name: gaze
description: Runtime-evidence triage for games and interactive pages. Reads a screenshot, console log, and probe metrics, matches one of 12 symptom cards, and returns a routing slip with a verification command. Ships a dependency-free executable router (scripts/triage.mjs) and a 40-case fixture set with measured top-1/top-2/误路由. Use for white/black screens, `undefined.add`, physics not colliding, missing textures, shader errors, FPS drops, UI overflow, 3D black metals, or camera/frustum bugs. Do not use for novel bugs with no symptom card, web research, or pure aesthetic judgement.
license: MIT
compatibility: Portable Agent Skill (folder + SKILL.md). The router is plain Node >= 18, no dependencies, no network, no model, no API key. Inputs are local evidence: screenshot stats, console text, and probe JSON.
metadata:
  version: "1.2.0"
---

# GAZE / 望闻问切

## 这个技能干什么

GAZE 不教模型写游戏，也不让模型猜“该读哪个技能”。它只做一件事：

> 读游戏跑起来之后留下的证据，输出一张分诊单：**哪个技能、哪一行、怎么验证。**

模型只负责执行被选中的那一张卡。路由不调用模型，不消耗 token。

## 什么时候用

- 游戏白屏、黑屏、贴图丢失、UI 溢出、画面撕裂。
- 控制台报错：`Cannot read properties of undefined (reading 'add')`、`this.physics.add is not a function`、纹理无数据、着色器编译失败。
- 帧率突然掉到 40 以下，或 GC 抖动、draw call 暴涨。
- 角色穿墙、卡进地形、碰撞不触发。
- 3D 场景全黑、金属没有反射、法线方向不对、阴影闪烁。

## 什么时候别用

- 没有症状卡的全新 bug：直接说“没有对应技能”，转人工，不要猜。
- 需要联网搜索、查文档、看 issue 的问题。
- 纯审美判断：颜色好不好看、构图舒不舒服，这些不是分诊能解决的。

## 输入：三件套

1. `shot.png`：游戏跑起来后的截图。
2. `console.txt`：控制台 / 引擎日志原文。
3. `probe.json`：帧率、实体数、draw calls、显存、GC 等探针读数。

三个都没有时，先让用户跑一次游戏，把这三样留下；不要凭代码猜。

## 四个通道，按优先级

### 望 / LOOK

对截图做像素统计：

- 非空像素比：低于 1% 基本就是白屏 / 黑屏。
- 主色与颜色直方图：大面积纯黑、纯白、单一色带。
- 边缘密度：为 0 说明没有有效画面；异常高说明 UI 溢出或噪点。
- 画面分区：HUD 是否被裁切、按钮是否超出安全区。

输出要写读数，不写“看起来有点黑”。

### 闻 / LISTEN

读控制台与引擎日志，按诊断码匹配：

- `Cannot read properties of undefined (reading 'add')` → 场景初始化顺序 / 物理插件未挂载。
- `this.physics.add.collider is not a function` → Arcade Physics 未启用。
- `Texture marked for update but no image data` → 贴图未解码 / 路径错。
- `WebGL: INVALID_OPERATION` / shader compile error → 着色器或颜色空间。
- `WARN texture atlas 4096x4096` → 资源偏大，先怀疑合批。

报错栈顶是最强的路由信号；不要只匹配报错文本，匹配文件和行号。

### 问 / ASK

只有望和闻都判不出来时才问，而且只问三选一：

> 你看到的是：A 白屏 / B 画面正常但很卡 / C 画面正常但角色穿墙？

不要开放式追问“你觉得哪里有问题”。27B 在枚举选择上够用，在开放式澄清上会跑偏。

### 切 / PROBE

读探针阈值：

- fps < 50 或 1% low < 30 → 性能卡。
- draw calls > 300 → 合批 / 图集。
- GC 单帧 > 16ms → 每帧分配对象。
- entities = 0 且 fps = 60 → 场景没启动，不是性能问题。

## 12 张症状卡

完整字段见 `references/symptom-cards.md`。速查：

| id | 治什么 | 关键验证 |
|---|---|---|
| phaser-scene-boot-order | undefined.add / 场景初始化顺序 | physics.world 在 create 前存在；entities > 0 |
| phaser-arcade-physics | 碰撞不触发 / 角色穿墙 | overlap 回调次数 > 0；player.y 不再变化 |
| phaser-input-pointer | 点击不响应 / 指针坐标错 | pointerdown 次数 > 0；世界坐标与屏幕坐标一致 |
| phaser-ui-safe-area | HUD 溢出 / 按钮点不到 | 所有 UI 边界在画布内；点击命中率 100% |
| three-color-space-and-env | 金属全黑 / 颜色发灰 | 贴图 colorSpace 正确；环境贴图非空；metalPixel > 0 |
| three-gltf-load-order | 模型缺件 / 材质丢失 | 所有 mesh 加载完成；material count 匹配 |
| three-camera-frustum | 画面切掉 / 模型消失 | 包围盒在视锥内；near/far 合理 |
| three-shadow-bias | 阴影条纹 / 漏光 | shadow bias 调参后无条纹；阴影贴图分辨率足够 |
| perf-batch-and-atlas | 帧率低 / draw call 高 | draw calls < 200；同图集材质合并 |
| asset-path | 404 / 贴图不显示 | 所有资源 200；路径大小写一致 |
| canvas-resize | 拉伸 / 模糊 / 错位 | 画布像素比 = devicePixelRatio；resize 后坐标一致 |
| audio-autoplay | 音频不响 | 首次用户手势后 AudioContext 为 running |

## 可执行分诊（v1.2 新增）

不再要求模型“照着卡表自己比对”。`scripts/triage.mjs` 是一个无依赖的路由器：读一份 case JSON，输出一张分诊单。模型只执行被选中的卡。

```bash
# 单条
node scripts/triage.mjs --in fixtures/cases.json --all

# 或自己写一条
cat > /tmp/case.json <<'JSON'
{
  "id": "black-screen-01",
  "screenshot": { "nonEmpty": 0.008, "meanLuma": 0 },
  "logs": ["TypeError: Cannot read properties of undefined (reading 'add') at create (game.js:47)"],
  "probe": { "entities": 0, "fps": 60 }
}
JSON
node scripts/triage.mjs --in /tmp/case.json
```

输出：

```json
{
  "case": "black-screen-01",
  "routed": "phaser-scene-boot-order",
  "confidence": 0.98,
  "runner_up": { "id": "phaser-ui-safe-area", "confidence": 0.15 },
  "evidence": {
    "look": "nonEmpty=0.008 · meanLuma=0",
    "listen": "TypeError: Cannot read properties of undefined (reading 'add') at create (game.js:47)",
    "probe": "{\"entities\":0,\"fps\":60}"
  },
  "verify": "node scripts/probe.mjs --expect entities>0 --runs 3",
  "first_move": "先查 scene 的 preload/create 顺序和 physics 插件注册，不要先改业务代码。",
  "visual_only": false
}
```

路由规则：日志 0.45、探针 0.35、截图 0.15；两路以上独立证据 +0.08；只有截图时置信度封顶 0.55，并在 `visual_only` 标出。低于 0.15 一律返回 `unknown`，不猜。

### 40 条 fixture 的实测

```bash
node scripts/run-fixtures.mjs
```

当前结果（`fixtures/results.json`）：

```text
cases: 40 · cards: 12
top-1 accuracy : 97.5%  (39/40)
top-2 recall   : 100%  (40/40)
unknown acc.   : 100%  (4/4)
false-route    : 0%  (0/4)
misroute >=0.7 : 0%  (0/40)
```

**诚实说明**：这 40 条不是独立盲测集。24 条由卡片信号生成，10 条来自真实/半真实 bug，4 条是“不该路由”的负样本，2 条是故意让表面证据指向错卡的冲突样本。它能证明路由器在已知症状上可复跑、不会乱猜；不能证明它对全新 bug 的泛化。新增一条真实 bug 时，先补 fixture，再改规则。

## 输出格式

只输出这一张单子，不要写长篇解释：

```text
CASE: 白屏
望: 非空像素 0.02% · 主色 #000000 · 边缘 0.00 → 白屏
闻: TypeError: Cannot read properties of undefined (reading 'add') @ create (game.js:47)
问: 未触发（望 + 闻 已唯一）
切: 60 fps · entities 0 · draw calls 0 → 场景未启动
ROUTED: phaser-scene-boot-order (0.96)
VERIFY: node tools/probe.mjs --expect entities>0
```

模板与两个完整例子见 `references/triage-template.md`。

## 硬规则

1. 没有证据，不分诊。不要凭代码猜。
2. 没有对应症状卡，就说“没有”，不要拿一张差不多的卡糊弄。
3. 分诊单不是修复单：只回答“读哪张卡”，不回答“改哪一行”。
4. 修复后必须跑 `verifies`；过不了，回到分诊，不要继续改。
5. 误路由比漏诊更贵：宁可承认“看不了”，也不要把模型带到错误的卡上。
6. 不联网搜技能，不用 star 数判断技能好坏；技能的正确性来自运行时验证。

## 怎么装

这个包是标准 `.skill`：ZIP 容器，顶层是 `gaze/` 文件夹，里面是 `SKILL.md` 和 `references/`。

- 支持 `.skill` 导入的工具：直接导入。
- 只认文件夹的工具：把 `.skill` 后缀改成 `.zip` 解压，把整个 `gaze/` 放进 skills 目录（例如 Claude Code 的 `~/.claude/skills/`）。
- 也可以只把本文件放进项目，作为系统提示词的一部分。

触发示例：

> 用 GAZE 看这个报错：`Cannot read properties of undefined (reading 'add')`，截图和日志在 `./debug/`。

> 用 GAZE 分诊：游戏能开，但帧率只有 38，探针在 `probe.json`。
