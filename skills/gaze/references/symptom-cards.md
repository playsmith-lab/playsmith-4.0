# GAZE 症状卡 · 完整字段

每张卡只回答两件事：`symptoms`（什么证据会命中）和 `verifies`（怎么证明修好了）。不要在一张卡里塞第二种病。

## 1. phaser-scene-boot-order

- **symptoms**：`Cannot read properties of undefined (reading 'add')`；`this.physics` 为 `undefined`；实体数为 0，但画面循环在跑。
- **verifies**：`physics.world` 在 `create()` 前存在；`entities > 0`；刷新三次，报错不再出现。
- **first move**：检查 `scene` 的 `preload/create` 顺序和 physics 插件注册；不要先改业务代码。

## 2. phaser-arcade-physics

- **symptoms**：角色穿过墙 / 地板；`overlap` 或 `collider` 不触发；`this.physics.add.collider is not a function`。
- **verifies**：`overlap` 回调次数 > 0；角色撞墙后 `player.y` 不再变化；连续 10 秒不穿模。
- **first move**：确认 Arcade Physics 已启用，碰撞体尺寸和 `setCollideWorldBounds` 配置正确。

## 3. phaser-input-pointer

- **symptoms**：点击没反应；点击位置和实际命中位置差一段；拖拽在移动端失效。
- **verifies**：`pointerdown` 次数 > 0；屏幕坐标转世界坐标后与目标包围盒一致；100 次点击命中率 100%。
- **first move**：检查 canvas 的 CSS 尺寸与内部 resolution 是否一致，再检查 `setInteractive()`。

## 4. phaser-ui-safe-area

- **symptoms**：HUD 被裁切；按钮超出画布；小屏上文字溢出；点击穿透到游戏层。
- **verifies**：所有 UI 边界在画布内；按钮点击命中率 100%；390 / 768 / 1440 三个宽度无横向滚动。
- **first move**：先量 `getBoundingClientRect()`，再改布局；不要靠目测。

## 5. three-color-space-and-env

- **symptoms**：金属全黑；颜色发灰；贴图像蒙了一层；环境反射为空。
- **verifies**：颜色贴图 `colorSpace` 为 sRGB；环境贴图非空；金属区域采样像素亮度 > 0；和参考图并排看没有色偏。
- **first move**：检查 renderer 的 outputColorSpace、贴图 colorSpace、Scene.environment。

## 6. three-gltf-load-order

- **symptoms**：模型缺件；材质丢失；部分 mesh 透明；控制台有 404 或 parse error。
- **verifies**：所有 mesh 加载完成；material count 与源文件一致；刷新三次结果一致。
- **first move**：先看 Network 和 GLTFLoader 的 onError，不要先改材质。

## 7. three-camera-frustum

- **symptoms**：画面被切掉；模型突然消失；近处物体穿帮；相机推进后看不到目标。
- **verifies**：目标包围盒在视锥内；near/far 覆盖场景深度；旋转 360° 无异常裁切。
- **first move**：打印包围盒和相机参数，再调 near/far 或构图。

## 8. three-shadow-bias

- **symptoms**：阴影条纹；漏光；阴影边缘锯齿；角色脚下有黑块。
- **verifies**：shadow bias 调参后无条纹；阴影贴图分辨率足够；不同角度观察一致。
- **first move**：先调 bias / normalBias，再考虑分辨率；不要用关闭阴影掩盖问题。

## 9. perf-batch-and-atlas

- **symptoms**：fps < 50；1% low < 30；draw calls > 300；GC 单帧 > 16ms。
- **verifies**：draw calls < 200；同图集材质合并；连续运行 60 秒帧率稳定；无每帧新对象分配。
- **first move**：先看 draw call 和分配，再谈优化算法。

## 10. asset-path

- **symptoms**：404；贴图不显示；某些设备正常、某些设备空白；大小写不一致。
- **verifies**：所有资源 200；路径大小写一致；部署到目标静态服务器后仍能加载。
- **first move**：看 Network 面板的完整 URL，不要只看代码里的相对路径。

## 11. canvas-resize

- **symptoms**：画面拉伸；模糊；鼠标坐标错位；窗口 resize 后 UI 跑位。
- **verifies**：画布像素比 = `devicePixelRatio`；resize 后坐标一致；1440 / 1024 / 390 三个宽度无变形。
- **first move**：同时更新 canvas 的 `width/height` 和 CSS 尺寸，再更新相机投影。

## 12. audio-autoplay

- **symptoms**：音频不响；首次点击后仍无声；控制台有 autoplay 警告。
- **verifies**：首次用户手势后 `AudioContext.state === "running"`；音量表有信号；刷新后重复一次仍成立。
- **first move**：把 `AudioContext.resume()` 放到真实用户手势里，不要放在页面加载时。

## 路由优先级

1. 有明确报错栈：先按文件和行号路由。
2. 有探针读数：再按阈值路由。
3. 只有截图：只做“望”，并在输出里注明“仅视觉证据”。
4. 三类证据互相矛盾：以运行时读数为准，截图次之，日志最后。
