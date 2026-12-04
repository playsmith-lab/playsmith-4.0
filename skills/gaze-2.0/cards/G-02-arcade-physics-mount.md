# G-02 · phaser-arcade-physics（Arcade 物理挂载与碰撞）

- **症状**：有画面但 HUD 缺一角；非空 38%，主色 #1A1030，边缘 0.21；探针 12 fps、entities 1、gc 18ms，物理未启动、主循环空转。
- **证据**：
  - 读：`TypeError: this.physics.add.collider is not a function` @ Player.preload (player.js:88)，指向 Arcade Physics 插件未挂载。
  - 测：帧率被空塔拉低，物理没有响应。
- **验证命令**：

```bash
npm run test:physics -- --expect collider>0
```

- **判据**：collider 计数 > 0，碰撞体确实挂上。
- **来源**：页面原有（F-19 碰撞体比贴图小一半；CASE 02 collider 不触发）。

- **索引**：卡号 `G-02`；技能卡 `phaser-arcade-physics`；首读通道 listen / probe；来源 页面原有（F-19 / CASE 02）。

## 别误判成

- G-08（碰撞体尺寸错位时插件已挂载）
- G-30（受力漂移查参数与 deltaTime）

- **关键词**：物理插件没挂、collider 不是函数、物理未启动、空转掉帧、arcade physics、plugin missing、collider undefined、physics mount
