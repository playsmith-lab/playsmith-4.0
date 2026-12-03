# faults/ 可复现样本

两个极简故障样本，各带一份日志和一份探针读数，用来立刻跑通 `gaze.py`。样本读数来自页面演示口径，不代表其他环境实测。

## F-01-physics-start — 白屏 / 场景初始化顺序

- 日志：`console.txt` 报 `Cannot read properties of undefined (reading 'add')` @ game.js:47。
- 探针：`probe.json` 帧率 60、entities 0、draw calls 0，场景没起来。
- 预期命中：`G-01 · phaser-scene-boot-order`。

跑：

```bash
python gaze.py --log faults/F-01-physics-start/console.txt --probe faults/F-01-physics-start/probe.json
```

## F-26-fps-drop — 掉帧 / draw 偏高 / GC 抖动

- 日志：`console.txt` 报图集尺寸警告 `WARN texture atlas 4096×4096`。
- 探针：`probe.json` 38 fps、draw calls 412、GC 22ms，超阈值。
- 预期命中：`G-10 · perf-batch-and-atlas`（G-12 图集警告为沾边候选）。

跑：

```bash
python gaze.py --log faults/F-26-fps-drop/console.txt --probe faults/F-26-fps-drop/probe.json
```

截图通道（`--shot`）这两个样本没带；没有 Pillow 或没给截图时，看通道自动跳过，不影响日志与探针路由。
