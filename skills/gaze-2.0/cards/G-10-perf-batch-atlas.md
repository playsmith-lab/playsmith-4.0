# G-10 · perf-batch-and-atlas（掉帧 / draw 偏高 / GC 抖动）

- **症状**：画面正常；非空 71%，主色 #12202E，边缘 0.44。探针 38 fps、draw calls 412、gc 22ms，超阈值。
- **证据**：
  - 测：帧率掉到 38，draw call 412，GC 22ms。
  - 读：图集偏大警告，非致命错误。
  - 问：证据不足时触发三选一——A 粒子过多 / B 纹理过大 / C 每帧 new 对象。
- **验证命令**：

```bash
npm run perf -- --budget 60fps --drawcalls 200
```

- **判据**：帧率回到 60fps，draw calls 降到 200 以内。
- **来源**：页面原有（F-26 每帧 `new Vector2()`；CASE 03 帧率 38）。

- **索引**：卡号 `G-10`；技能卡 `perf-batch-and-atlas`；首读通道 probe / listen / ask；来源 页面原有（F-26 / CASE 03）。
