# 引擎适配表

同一类故障在不同引擎里的表现和探针不一样。按引擎查表。

## 一、Phaser 3

| 项 | 说明 |
| --- | --- |
| 探针入口 | `game.scene.scenes`、`game.loop.actualFps` |
| 实体数 | `scene.children.list.length` |
| 常见启动错误 | `physics.start()` 未调用、场景 key 拼错、preload 路径错 |
| 白屏判据 | `game.isBooted === false` 或 `scene.children.list.length === 0` |
| 帧率探针 | `game.loop.actualFps`（不是 requestAnimationFrame 自己算） |
| 典型卡 | G-01 场景启动顺序、G-02 arcade 物理挂载 |

## 二、Three.js

| 项 | 说明 |
| --- | --- |
| 探针入口 | `renderer.info`、`scene.children` |
| draw call | `renderer.info.render.calls` |
| 三角面数 | `renderer.info.render.triangles` |
| 贴图数 | `renderer.info.memory.textures` |
| 黑屏判据 | `renderer.info.render.calls === 0` 或相机位置在几何体外 |
| 常见错误 | 相机 near/far 设错、材质 needUpdate 未置、纹理未加载完就渲染 |
| 性能红线 | draw call > 200、三角面 > 50 万（移动端） |

## 三、Unity WebGL

| 项 | 说明 |
| --- | --- |
| 探针入口 | `unityInstance`、浏览器控制台 |
| 加载进度 | `createUnityInstance` 的 progress 回调 |
| 常见错误 | 压缩格式不匹配（Brotli 未开）、内存超限、IL2CPP 符号缺失 |
| 白屏判据 | canvas 存在但 `unityInstance === undefined` |
| 内存 | 默认 256MB 堆，超了直接崩，看控制台 `out of memory` |
| 注意 | WebGL 上下文丢失会静默白屏，需监听 `webglcontextlost` |

## 四、Canvas 2D 原生

| 项 | 说明 |
| --- | --- |
| 探针入口 | 全局 `ctx`、`canvas.width/height` |
| 空白判据 | `ctx.getImageData()` 全 0 |
| 常见错误 | canvas 尺寸为 0、绘制在 requestAnimationFrame 外、clearRect 后未重绘 |
| 性能 | 每帧 `getImageData` 会强制同步，禁止在循环里调 |

## 五、DOM / CSS 页面

| 项 | 说明 |
| --- | --- |
| 探针入口 | `document.elementFromPoint`、`getBoundingClientRect` |
| 空白判据 | 首屏区域 `elementFromPoint` 返回 body |
| 常见错误 | z-index 层级、overflow hidden 裁掉内容、flex 高度塌陷 |
| 溢出判据 | `scrollWidth > clientWidth` |
| 对比度 | `getComputedStyle` 取色后算 WCAG 比值 |

## 六、跨引擎通用探针

不管什么引擎，这五个指标都能采：

| 指标 | 采法 | 正常范围 |
| --- | --- | --- |
| 首帧时间 | performance.timing / 引擎回调 | < 1.5s |
| 帧率 | rAF 计数 / 引擎 FPS | ≥ 50 |
| 实体数 | 引擎场景树长度 | < 500 |
| 内存 | performance.memory | 10 分钟增长 < 50MB |
| 错误数 | window.onerror 计数 | 0 |

## 七、按引擎选卡

| 现象 | Phaser | Three | Unity WebGL | Canvas | DOM |
| --- | --- | --- | --- | --- | --- |
| 白屏 | G-01 | 相机/材质卡 | 实例未创建 | 尺寸 0 卡 | 首屏空卡 |
| 掉帧 | 对象池卡 | draw call 卡 | 内存卡 | getImageData 卡 | 重排卡 |
| 贴图黑 | 加载路径卡 | 色彩空间卡 | 压缩格式卡 | — | 图片 404 卡 |
| 穿墙 | arcade body 卡 | 包围盒卡 | 碰撞层卡 | 手写碰撞卡 | — |

## 八、适配纪律

1. 先确认引擎版本，不同大版本 API 差异大。
2. 探针路径以官方文档为准，不凭记忆写。
3. 新增引擎适配时，必须同时给一条可跑的最小验证命令。
