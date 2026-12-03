# G-12 · perf-atlas-size（图集 / 纹理过大）

- **症状**：日志反复报图集或纹理尺寸警告；draw call 偏高，帧率受影响。
- **证据**：
  - 读：`WARN texture atlas 4096×4096` 类警告，无致命 error。
  - 测：对照图集尺寸与 draw calls 变化。
- **检查项**：图集拆分或降档，纹理尺寸按设备能力取舍。
- **判据**：图集警告消失，draw calls 下降。
- **来源**：页面推导（6559 演示样本：WARN texture atlas 4096×4096 ×3）。

- **索引**：卡号 `G-12`；技能卡 `perf-atlas-size`；首读通道 listen / probe；来源 页面推导（6559 警告样本）。
