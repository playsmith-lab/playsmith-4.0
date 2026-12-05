---
name: playsmith
description: 把一个游戏 brief 编译成可玩、可导出、可验收的单文件游戏。适用于“用 AI 做小游戏”“给一句话生成关卡”“验收一个游戏 spec 能不能玩”这类任务。arena 走工作台的 10 道闸门；塔防走 conductor 的 6 道闸门。模型只填 JSON，代码负责编译、试玩、闸门、修复与导出。
---

# PLAYSMITH · 玩匠（4.1-r2）

一个**把模型关在 JSON 里**的游戏铸造器。模型可以不会写代码、不会写 HTML、不会调 API；它只需要产出一个声明式 spec。编译器、运行时、闸门、修复循环和导出器都是固定代码。

## 什么时候用

- 用户给一句游戏想法，想要一个能直接打开玩的单文件游戏。
- 用户要给已有游戏补关卡、调难度、做数值修复。
- 用户要验收一个 spec 是否“真的能玩”，而不是“页面看起来像”。
- 用户要一个可复跑的 AI 游戏工作流（brief → spec → gates → ship）。

## 不做什么

- 不让模型写 JavaScript / HTML / CSS / shell。
- 不在闸门红了的时候导出成品。
- 不声称支持所有品类：工作台只做 arena；塔防是独立品类包。
- 不把“模型没跑通”写成“已支持”。

## 三条入口

### 1. 工作台（arena，零依赖）

```bash
start index.html      # Windows
open index.html       # macOS
# 或 npm run serve → http://127.0.0.1:8123/
```

输入 brief → 铸造 → 看 10 道闸门 → 导出。模型可选；不配模型时规则编译器兜底，`SOURCE` 显示 `RULES`。

### 2. Conductor（塔防，CLI）

```bash
node tools/conductor.mjs compile --brief briefs/td/01-echo-defense.json --out dist/td/01.html
node tools/conductor.mjs verify  --briefs briefs/td
node tools/conductor.mjs doctor  --brief briefs/td/13-red-beacon.json --rounds 2 --inject-failure
```

- `compile`：brief → spec → 6 道闸门 → 单文件 HTML。
- `verify`：20 条 brief 端到端，输出 `evidence/conductor-verify.json`。
- `doctor`：失败闸门 → 单变量实验 → 重跑，最多 2 轮。

### 3. 测试

```bash
npm test          # STATIC / INVARIANT / BEHAVIOR 三层
npm run doctor    # 10 例注入故障的自动修复
npm run e2e       # Playwright（需先安装）
```

## 契约

- `brief` 是自然语言或结构化 JSON；编译器把它变成 spec。
- `spec` 的每个数值都被夹在安全区间；模型不能投票给自己放宽闸门。
- 闸门是谓词，不是感觉：`compile / execute / softlock / determinism / band_vet / band_rookie / spread / not_sponge / progression / burst`（arena）；`path / build / economy / deadlock / determinism / export`（塔防）。
- 修复只改数值，不改代码、不加字段、不抬闸门。
- 四轮仍红 → `REFUSED`。拒绝是正确结果。

## 版本

- 页面标签：4.1（冻结）
- 包版本：4.1.2（4.1-r2）
- 差异清单：`docs/KNOWN-MISMATCHES.md`
