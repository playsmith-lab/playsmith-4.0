# 排查走查示例

一份从报错到定位的完整流程，按 SKILL.md 的管道 01→07 走。后面附另外三个真实样本的读数对照。

## CASE 01 / 白屏（phaser-scene-boot-order）

### 01 收三件套

- 截图：`shot.png`
- 日志：`console.txt`
- 探针：`probe.json`

### 02 看 · 像素统计

- 非空像素比：0.02%
- 主色：#000000
- 边缘密度：0.00
- 判读：近乎全黑，没有轮廓细节 → 白屏方向。

### 03 读 · 错误码

- 日志：`TypeError: Cannot read properties of undefined (reading 'add')`
- 栈顶：`create (game.js:47)`
- 指向：场景初始化顺序。

### 04 冲突裁决

没有第二张卡形成强竞争信号，不需要比 verifies。

### 05 问 · 三选一

未触发。看和读已经唯一指向，不再追问用户。

### 06 测 · 阈值

- 帧率：60 fps
- 实体数：0
- draw calls：0
- 判读：帧循环在跑，但场景没起来，佐证初始化顺序问题。

### 07 出排查单

```text
→ phaser-scene-boot-order (0.96)
  line 47 · this.physics undefined
  verify: node tools/probe.mjs --expect entities>0
```

### 复跑

执行修复后再跑同一条 verify：entities > 0 才算通过；仍为 0，回到 01 重新收三件套，不原地反复改。

## 另外三个样本读数对照

| 步骤 | CASE 02 / collider 不触发 | CASE 03 / 帧率 38 | CASE 04 / 贴图全黑 |
| --- | --- | --- | --- |
| 看 | 非空 38% · 主色 #1A1030 · 边缘 0.21 | 非空 71% · 主色 #12202E · 边缘 0.44 | 非空 44% · 纯黑 63% · 边缘 0.12 |
| 读 | `this.physics.add.collider is not a function` @ Player.preload (player.js:88) | WARN `texture atlas 4096×4096` ×3，无 error | `Texture marked for update but no image data` ×2 |
| 问 | 未触发，栈顶已指向 Player.preload | 触发三选一：A 粒子过多 / B 纹理过大 / C 每帧 new 对象 | 未触发，主色和日志同时指向材质 |
| 测 | 12 fps · entities 1 · gc 18ms | 38 fps · draw calls 412 · gc 22ms | 60 fps · textures 6 · vram 180MB |
| 命中卡 | phaser-arcade-physics（0.94） | perf-batch-and-atlas（0.88） | three-color-space-and-env（0.91） |
| verify | `npm run test:physics -- --expect collider>0` | `npm run perf -- --budget 60fps --drawcalls 200` | `renderer.info.memory.textures === 6 && metalPixel > 0` |
| 成本 | 0 token · 4.1ms · 本地 | 1 次枚举提问 · 6.2ms · 本地 | 0 token · 4.6ms · 本地 |

## 走查要点复盘

- 三个样本里只有 CASE 03 触发了问通道；能不问就不问。
- 读通道的栈顶位置经常比画面更早锁定方向；看通道负责排除“是不是画面本身的问题”。
- 测通道只回答性能与否：CASE 02 帧率低是物理未启动带的空转，不是性能卡；CASE 04 帧率正常，排除帧循环方向。
- 每张卡收尾都必须有一条 verify；没有 verify 的命中不算闭环。
