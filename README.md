# PLAYSMITH 4.0

4.0 发行包与评审材料。下载、验收、看证据，都在这个仓库里。

下载：[v4.0.0 Release](https://github.com/playsmith-lab/playsmith-4.0/releases/tag/v4.0.0)

## 包

- 文件：playsmith-4.0.skill
- 大小：2,816,073 B
- SHA256：1fb08728f577c3a84afa7c7a3e0073f70edf102b75506f99c53e45674d9abd6a
- 内容：4.0 源码、arena 运行时、Workbench、三套模板、闸门、测试、证据、文档

## 4.0 是什么

4.0 由两层组成：

1. **Foundry**：arena 的 brief → spec → 27 局试玩 → 10 项硬闸门 → 单文件 HTML。核心运行时与判据沿用 3.0。
2. **Workbench**：任何品类先写 Game Contract；NPC 行为在无渲染模拟器里先跑；五函数探针驱动任意 HTML / Canvas / Three.js / Phaser；16 道门、32 张卡、GX10 预算。塔防 / 平台 / 弹幕各有一个可玩模板与探针。

## 30 秒验收

下载 playsmith-4.0.skill，解压后进入 playsmith-4.0/：

```bash
npm run verify
npm test
npm run verify:workbench
```

零 npm 依赖；没有 Chromium 时 Workbench 自动降级 fixture/static。

## 评审材料

- PLAYSMITH-4.0-REVIEW.md：外部复核 87.0，含逐维扣分与证据
- PLAYSMITH-4.0-HANDOFF.md：4.0 交接单与未关闭边界
- PLAYSMITH-NOTES-v8.0.md / .docx：4.0 创作手记
- repair-trace-FINAL.json：有界修复最终轨迹

## 边界

- 0.5B 在环仍是 0/5；52 分是历史单次，不是 N=5 复测。
- GX10 数字是预算预检，不是真机 benchmark。
- 塔防 / 平台 / 弹幕是模板 + 合同，不是任意品类生成器。
