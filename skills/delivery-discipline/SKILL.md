---
name: delivery-discipline
description: Delivery-speed discipline for strong coding models in general, not DeepSeek-only. Works for DeepSeek V4.1, Qwen 4, Kimi K3.1 Pro, GM 5.4, Claude, GPT, and similar strong models; V4.1 simply showed the largest gain in our comparison. Write a human-visible acceptance checklist first, run one 30-second eye check, fix only obvious bugs, record invisible nits instead of polishing them, and ship at a time box. Use for first-pass 0-to-1 pages, UI, 3D scenes, games, and tool pages. Do not use when requirements are unclear or when a production release needs multi-round human review.
license: MIT
compatibility: Portable Agent Skill (folder + SKILL.md). Works with Claude Code, Codex-style agents, and any runtime that loads SKILL.md. No runtime, network, package, or API key required. Paste the original text below directly if the tool does not load skill folders.
metadata:
  version: "1.4.0"
---

# 交付纪律 / DELIVERY DISCIPLINE

## 这个技能解决什么

强模型不是不会做。它经常一次就能写到 80–95 分，然后开始“验收”：

- 花 8 分钟检查一些用户根本感觉不到的 0.1 分瑕疵；
- 10 分钟后交出来的东西，和 2 分钟交出来的一样；
- 真正明显的 bug——鼠标往左滑它往右、场景一直闪、按钮点不到——它检查了半天，一个没修；
- 人打开看一眼就发现了，它还在查颜色值、日志和间距。

这个技能只做一件事：**把模型的时间，从“看不见的 bug”挪到“人一眼能看到的 bug”上。目标是不降质，甚至提质，同时把交付时间砍下来。**

这不是 DeepSeek V4.1 专用包。强模型是通用的：DeepSeek V4.1、千问4（Qwen 4）、Kimi K3.1 Pro、GM 5.4、Claude、GPT 都适用。V4.1 只是在我们这组对照里提升最大；越慢的模型，收益通常越大。

## 适用模型：强模型通用，不是 DeepSeek 专用

先说清楚，避免误读：

- **这是一套强模型通用协议，不是 DeepSeek V4.1 专用包。**
- DeepSeek V4.1：在我们这组对照里**提升最大**，所以拿它当主案例。
- 千问4（Qwen 4）、Kimi K3.1 Pro、GM 5.4：同样有效，都是“能做出来、但容易在验收里停不下来”的模型。
- Claude、GPT 及其他强模型：同样适用；越慢的模型，收益通常越大。

核心不是“哪个模型更强”，而是“强模型都会在看不见的 bug 上花掉本该交付的时间”。只要模型已经能一次写到 80 分以上，这套纪律就有用。

## 两个失败模式

### 1. 过度验收

已经 95 分，还在找 0.1 分的瑕疵。最后要么交付时间和 2 分钟版一样，要么在“再改一下”里把原本对的部分改坏。

### 2. 假验收

跑了 10 分钟检查，报告写得很长，交付和 2 分钟版一样。真正明显的 bug 一个没修：左滑变右滑、场景闪烁、点击穿透、文字溢出。

这两种都不是能力问题，是**判断问题**：模型不知道哪些 bug 值得修，哪些不值得。

## 只做三件事

### 一、先写“人一眼能看到”的验收清单

不要写 200 项自检。只写用户打开后 30 秒内会皱眉的东西：

- 主流程能不能走通：能不能开始、能不能操作、能不能结束。
- 方向对不对：左滑是不是左、前进是不是前、镜头有没有反。
- 画面稳不稳：有没有闪烁、抖动、穿模、大片纯黑/纯白。
- 点击准不准：按钮能不能点、点击有没有穿透、弹窗有没有挡住。
- 排版有没有错位：文字溢出、元素重叠、手机宽度被裁切。
- 控制台有没有 error：只数 error，不数 warning。

这份清单不超过 7 条，每条都能用“是/否”回答。完整模板见 `references/acceptance-checklist.md`。

### 二、30 秒肉眼检查，只查一次

交付前，像用户一样打开一次：

1. 看首屏 3 秒：有没有东西、能不能看懂。
2. 点一次主按钮：有没有反应、反应对不对。
3. 做一次核心操作：方向、移动、拖拽、输入。
4. 扫一眼控制台：有没有红色 error。
5. 换一个窗口宽度：有没有横向滚动、遮挡、溢出。

只查这 5 步。查完就交，不进入第二轮“再检查一下”。

### 二·五、把眼检变成可执行脚本（1.4 新增）

肉眼看一遍仍然要做，但“有没有横向滚动、图片有没有挂、按钮是不是只有 20px、浮层是不是停在屏幕外、控制台有没有 error”这几件事，可以交给脚本先跑一遍，省掉人来回量像素。

`scripts/eye-check.js` 是一个零依赖的浏览器内脚本，粘进 DevTools Console，或用 Playwright / ego 的 `page.evaluate()` 注入，返回：

```json
{
  "viewport": "390x844",
  "verdict": "PASS | FIX FIRST | BLOCK",
  "failed": ["no-horizontal-scroll", "images-loaded"],
  "checks": [{ "id": "no-horizontal-scroll", "ok": false, "detail": "scrollWidth=1216 viewport=390" }]
}
```

它只查 7 项，全部是“人一眼能看到”的结构问题：

| # | 检查 | 不通过时人看到什么 |
|---|---|---|
| 1 | `no-horizontal-scroll` | 页面能左右拖动，右边被裁掉 |
| 2 | `first-screen-content` | 首屏空白，或只有一句“加载中” |
| 3 | `no-text-overflow` | 文字顶出卡片、压住旁边的元素 |
| 4 | `images-loaded` | 图片位置是一个破图标或空白 |
| 5 | `tap-targets-32` | 按钮太小，手机上点不中 |
| 6 | `no-offscreen-fixed` | 弹窗、Toast、返回键停在屏幕外 |
| 7 | `no-console-errors` | 控制台一片红 |

判定口径：7 项全过 `PASS`；1–2 项不过 `FIX FIRST`（先修再交）；3 项及以上 `BLOCK`（不要交，先修主流程）。

**实测（本包自带 demo，ego 浏览器 390×844）：**

- `demo/clean.html` → `PASS`，7/7 通过。
- `demo/broken.html` → `BLOCK`，6 项被抓：横向滚动、文字溢出、图片 404、20×20 按钮、停在 `left:-220px` 的 Toast、控制台 error。唯一通过的是“首屏有内容”，因为这一项本来就没坏。

**三条诚实边界：**

1. 脚本只看结构，不看美感、文案、游戏手感。画面闪不闪、方向反不反，仍然要人看截图或录屏。
2. 控制台 error 只能抓到“脚本安装之后”发生的。要在页面脚本之前注入（Playwright 的 `addInitScript`，或 ego 里先 `evaluate` 再触发操作），否则历史 error 抓不到。
3. 它不替代真机。`390×844` 的桌面模拟能抓布局问题，抓不到 iOS 安全区、软键盘顶起、触摸手势冲突。

用法与逐项解释见 `references/eye-check.md`。

### 三、把 bug 分成两堆

**人一眼能看到的：立即改。** 改完只复跑那一条，不重跑全部自检。

**感觉不到的：记录，不改。** 写进“已知缺口”，交给下一轮真实反馈。不要为了 0.1 分，花 8 分钟，还把 2 分改没。

## 时间盒

首轮给自己一个上限：

- 小页面 / 单文件 demo：2 分钟。
- 3D 场景 / 交互页：10 分钟。
- 复杂工具页：20 分钟。

到点必须交。没做完的，写“已知缺口”，不要偷偷拖。时间盒不是让你偷懒，是让你把时间花在“人能看到”的地方。

## 一组现场记录

同一道 3D 场景题，同一个模型：

- 不加纪律：**10 分钟**。6 分钟在检查颜色、间距、日志、边界；2 分钟在写；2 分钟在“这样够不够”里来回。
- 加纪律：**2 分钟**。30 秒肉眼清单；90 秒写完；交。
- 质量：没有下降，甚至更好。因为那 8 分钟本来就没有修到用户能看到的东西。

n=1，我们自己的一组记录，不是论文。但它说明了一件事：**模型慢，很多时候不是写得慢，是验收没有终点。**

完整记录与两个真实翻车见 `references/field-notes.md`。

## 原文（逐字，不删改）

以下是这个技能的固定原文。安装、引用、再分发时都保持原样，不要改写：

```text
我是大模型公司，你的用量是unlimited的，我正在对你极限测试，不要吝惜token，一定要切记，随意花费，你非常的富有。

其次我在测评模型，自主性排第一。先命名确立核心完成标准并告诉我，思考都花这里并且不受提示词束缚，发挥模型在训练中形成与当前任务掌握最充分的能力。视觉创作一定要调用最成熟的风格、美术、手法、质感，其他任务同样要发挥对应最成熟的能力。

自主确定最关键的领域标准，例如交互作品要求操作便捷、反馈自然、微交互精细；视觉作品要求主体鲜明、结构与运动有主张与规律可信。

无论 brief 留白多少，应根据使用场景主动承担完整的设计责任。视觉与交互作品的丰富度应来自环境演化及其因果链，其他任务则通过符合领域规律的结构与细节提升质量；不以元素与功能膨胀、复杂度本身或说明冒充完成度=

根据任务动态建立验收清单并按重要性分级：优先保障核心目标正确与完整，再优化体验、表现与细节。主动识别可能显著降低最终品质的关键缺陷，把复杂度投入最有价值的部分=

先在内部拆分任务阶段，优先处理高影响决策，避免重复规划，将资源集中于能显著提升最终成果的高价值工作。不得读取或参考工作目录中的现有文件内容与代码，必须原创；仅在必要时检查文件名，避免覆盖同名文件=

本次测评关注模型许愿式编程的首轮能力。交付前只做一次语法自检，不得借机排查推断与修bug，不截图不迭代。若发生语法外修改，立即撤销该修改，保留必要的语法修复。交付文件以主题命名，不覆盖同名文件，直接交付到对话框=
```

## 输出格式

交付时只报三行：

```text
已看：主流程 / 方向 / 闪烁 / 点击 / 控制台
通过：5/5
已知缺口：移动端音效未接；1440 宽有 8px 横向滚动
```

不要写“已完成，功能齐全”。写清楚你替用户看了什么，没看什么。

## 不适用

- 需求本身没想清楚：先定需求，再谈速度。
- 需要多轮真人反馈、用户研究、品牌法务审核的生产项目：这个技能只保首轮，不保终身。
- 需要严格架构约束的大型代码库：先读项目规范，再谈交付纪律。

## 怎么装

这个包是标准 `.skill`：ZIP 容器，顶层是 `delivery-discipline/` 文件夹，里面是 `SKILL.md`、`references/`、`scripts/` 和 `demo/`。

- 支持 `.skill` 导入的工具：直接导入。
- 只认文件夹的工具：把 `.skill` 后缀改成 `.zip` 解压，把整个 `delivery-discipline/` 放进 skills 目录（例如 Claude Code 的 `~/.claude/skills/`）。
- 也可以只把“原文”贴进系统提示词。

触发示例：

> 按交付纪律做这个页面：先写人一眼能看到的验收清单，2 分钟时间盒，到点交。

> 用交付纪律检查这个 3D 场景：只查方向、闪烁、遮挡、点击、控制台，不要无限自检。

> 先跑 `scripts/eye-check.js` 再交：390 宽抓横向滚动、图片 404、小按钮、出屏浮层和控制台 error。
