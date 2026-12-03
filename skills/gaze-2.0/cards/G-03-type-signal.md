# G-03 · type-signal（类型 / 信号调用缺失）

- **症状**：日志报类型或信号不存在，调用落到空对象上；画面可能正常也可能局部失效。
- **证据**：
  - 读：Godot 类报错 `Invalid call. Nonexistent function`，指向类型 / 信号问题。
  - 看 / 测：画面与帧率读数作为旁证，不单独定卡。
- **检查项**：被调用的方法所属类型已声明，相关信号已连接，调用前对象已实例化。
- **判据**：不再出现 Nonexistent function 类报错，目标方法可正常调用。
- **来源**：页面推导（5260 错误码对照：Godot `Invalid call. Nonexistent function` → 类型 / 信号问题）。

- **索引**：卡号 `G-03`；技能卡 `type-signal`；首读通道 listen；来源 页面推导（5260 错误码对照）。
