# G-03 · type-signal（类型 / 信号调用缺失）

- **症状**：日志报类型或信号不存在，调用落到空对象上；画面可能正常也可能局部失效。
- **证据**：
  - 读：Godot 类报错 `Invalid call. Nonexistent function`，指向类型 / 信号问题。
  - 看 / 测：画面与帧率读数作为旁证，不单独定卡。
- **检查项**：被调用的方法所属类型已声明，相关信号已连接，调用前对象已实例化。
- **判据**：不再出现 Nonexistent function 类报错，目标方法可正常调用。
- **来源**：页面推导（5260 错误码对照：Godot `Invalid call. Nonexistent function` → 类型 / 信号问题）。

- **索引**：卡号 `G-03`；技能卡 `type-signal`；首读通道 listen；来源 页面推导（5260 错误码对照）。

## 别误判成

- G-01（初始化顺序是场景未启动，本卡对象已存在但调用失败）
- G-48（数据解析报错先看 token 错误）

- **关键词**：类型不存在、信号没连、方法调不到、Nonexistent function、type error、signal connect、null object call、空对象调用
