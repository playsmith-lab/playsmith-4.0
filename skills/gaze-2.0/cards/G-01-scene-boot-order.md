# G-01 · phaser-scene-boot-order（场景初始化顺序）

- **症状**：白屏。非空像素 0.02%，主色 #000000，边缘密度 0.00；探针 entities 0、draw calls 0，场景未启动。
- **证据**：
  - 看：画面近乎全黑，没有轮廓细节。
  - 读：`TypeError: Cannot read properties of undefined (reading 'add')` @ create (game.js:47)，指向场景初始化顺序。
  - 测：60 fps 但实体数 0，场景没起来。
- **验证命令**：

```bash
node tools/probe.mjs --expect entities>0
```

- **判据**：entities > 0 才算通过；探针仍为 0，回到排查重新收证据。
- **来源**：页面原有（F-01 删掉一行 `physics.start()`；CASE 01 白屏）。

- **索引**：卡号 `G-01`；技能卡 `phaser-scene-boot-order`；首读通道 look / listen / probe；来源 页面原有（F-01 / CASE 01）。

## 别误判成

- G-46（关卡数据空先查 entities 与生成条件）
- G-04（贴图黑块是材质失败，场景实体在）

- **关键词**：白屏、黑屏、场景没起来、实体数 0、初始化顺序、scene boot、undefined add、scene init、empty scene
