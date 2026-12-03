# 装法

## 独立安装

这个包不依赖其他技能包，可以单独用：

1. 把 `SKILL.md` 全文粘进系统提示，或作为技能档案导入 `.skill` 包。
2. 流程中需要细则时，按步骤打开 `references/` 里对应的文件对照。
3. 0 依赖，不锁框架；Claude Code、Codex、DSH，以及任何读取 SKILL.md 的 agent 都能用。

## 目录说明

```text
delivery-discipline-3.0/
  SKILL.md          入口：给谁、何时触发、七步流程、自检
  references/
    01-wish-receipt.md        愿望回执模板
    02-three-layers.md        三层判定
    03-mature-defaults.md      12 个成熟默认值（四领域 3+1）
    04-3-plus-1-minus-1.md    配比、签名五问、装饰判定
    05-30-second-checklist.md 验货五步、P0/P1/P2、时间盒
    06-attention-budget.md     两种花法、三笔税、心流窗口
    07-boundaries.md           边界四条、不适用场景
    08-install.md              本文件
```

## 安装自检

装完确认提示里能找到这五样：

- [ ] 愿望回执字段（愿望 / 那一秒 / 3 必需 / 1 签名 / 故意不做 / 30 秒验）
- [ ] 10 分钟两种花法（无纪律自检 8 分钟；有纪律写 2 分钟 + 30 秒验货 + 补 3+1）
- [ ] 30 秒验货五步（看首屏 → 点主操作 → 做核心动作 → 扫控制台 error → 改宽度看溢出）
- [ ] 3+1−1 配比与签名五问
- [ ] 边界四条

缺哪样，回 `SKILL.md` 对应章节补读。
