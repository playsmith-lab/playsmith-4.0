# GAZE 分诊单模板

## 最小输出

```text
CASE: <一句话，用户能看懂的现象>
望: <非空像素 / 主色 / 边缘 / 分区读数>
闻: <报错原文 @ 文件:行号>
问: <未触发，或三选一答案>
切: <fps / entities / draw calls / GC>
ROUTED: <症状卡 id> (<置信度 0-1>)
VERIFY: <一条可执行的验证命令>
```

## 示例一：白屏

```text
CASE: 打开就是白屏
望: 非空像素 0.02% · 主色 #000000 · 边缘 0.00 → 白屏
闻: TypeError: Cannot read properties of undefined (reading 'add') @ create (game.js:47)
问: 未触发（望 + 闻 已唯一）
切: 60 fps · entities 0 · draw calls 0 → 场景未启动
ROUTED: phaser-scene-boot-order (0.96)
VERIFY: node tools/probe.mjs --expect entities>0
```

## 示例二：能开但很卡

```text
CASE: 游戏能开，帧率只有 38
望: 画面完整 · 边缘密度正常 · HUD 未溢出
闻: 无 error；有 WARN texture atlas 4096x4096
问: 未触发（望 + 闻 + 切 已唯一）
切: 38 fps · 1% low 24 · draw calls 412 · GC 单帧 22ms
ROUTED: perf-batch-and-atlas (0.91)
VERIFY: node tools/probe.mjs --expect drawCalls<200 --expect fps>55
```

## 示例三：没有对应卡

```text
CASE: 角色在特定斜坡上偶尔抖动
望: 画面正常 · 无 UI 溢出
闻: 无 error / 无 warning
问: 未触发（三通道都没有信号）
切: 60 fps · entities 12 · draw calls 84
ROUTED: 无对应症状卡
VERIFY: 需要人工复现；不要猜卡
```

## 写法

- `望` 必须写读数，不写“看起来黑”。
- `闻` 必须带文件与行号；只有报错文本时注明“无栈”。
- `问` 只在望和闻都判不出来时出现，且只给三个选项。
- `ROUTED` 只能填 12 张卡里的 id，或明确写“无对应症状卡”。
- `VERIFY` 必须是一条能跑的检查，不是“再跑一遍看看”。
