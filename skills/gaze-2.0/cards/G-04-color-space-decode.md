# G-04 · three-color-space-and-env（贴图未解码 / 路径写错）

- **症状**：大面积纯黑；非空 44%，纯黑占比 63%，边缘 0.12。探针 60 fps、textures 6、vram 180MB，渲染在跑、材质失败。
- **证据**：
  - 读：`THREE.WebGLRenderer: Texture marked for update but no image data` ×2，贴图未解码。
  - 看：主体位置大面积纯黑，高光缺失。
  - 测：渲染循环正常，问题出在材质 / 贴图，不在帧循环。
- **验证命令**：

```text
renderer.info.memory.textures === 6 && metalPixel > 0
```

- **判据**：纹理数量对得上，且金属像素 > 0，材质确实出得来。
- **来源**：页面原有（F-07 纹理路径写成 `assets/typo.png`；CASE 04 贴图全黑）。

- **索引**：卡号 `G-04`；技能卡 `three-color-space-and-env`；首读通道 look / listen；来源 页面原有（F-07 / CASE 04）。

## 别误判成

- G-05（色彩空间警告是质感问题，本卡贴图未解码）
- G-06（局部黑块或色带先区分区域大小）

- **关键词**：贴图全黑、材质失败、纹理没数据、大面积黑、texture decode、no image data、black material、贴图解码
