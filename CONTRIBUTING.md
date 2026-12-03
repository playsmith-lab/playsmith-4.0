# 参与 PLAYSMITH

这个仓库是三个技能包 + 一个单文件页面 + 一组离线验收脚本的源码。没有构建步骤，没有 npm 依赖，改完就能跑。

## 合并前：`npm run verify` 必须绿

```bash
npm run verify
```

一条命令串跑全部离线验收：27 局试玩、可复现指纹、塔防闸门、行为探针、状态覆盖、实测台自检、gaze 自检。全过退 0，任一 FAIL 退 1；Python 不可用时 gaze 自检记 SKIP，不算失败。

单项可单独跑：

| 命令 | 验什么 |
| --- | --- |
| `npm run playtest` | arena 27 局 + 10 项闸门 |
| `npm run gates` | arena 闸门判据自检（内置样本） |
| `npm run td` | 塔防 4 项闸门 |
| `npm run probe` | 三类模板行为探针 |
| `npm run coverage` | 状态 / 转移覆盖探针 |
| `npm run bench` | 实测台离线链路自检（不算模型成绩） |

哪条挂了先修哪条，别带着红的验收提交。

## 代码风格

- **零依赖**：只用 Node 内置 `node:` 模块和 Python 标准库；不引 npm 包、不引第三方运行时。
- **ESM**：`.mjs` / `"type": "module"`，`import` 语法；不用 CommonJS `require`。
- **lib 不做 I/O**：`skills/playsmith-3.0/lib/` 里的运行时不读文件、不联网、不藏判定逻辑；判定全在 `scripts/gates*.mjs`。
- **确定性**：同规格同种子两次跑指纹必须一致；随机数走种子派生，不直接用 `Math.random()` 当轨迹依据。
- **没跑过的数字不进仓库**：README / 文档 / evidence 里任何成功率、通过率，必须来自本仓库脚本真实输出，并附产出它的命令。
- 注释与说明用中文；命名用英文短词。

## 提交信息格式

```
<type>(<scope>): <一句话中文说明>
```

- `type`：`feat` / `fix` / `docs` / `refactor` / `test` / `chore`
- 示例：
  - `feat(gates): 塔防闸门补漏怪回血判据`
  - `fix(runner): 修 9 种子下 specHash 分叉`
  - `docs(readme): 补验收命令的预期输出`

一次提交只做一件事。PR 描述写清：改了什么、为什么、用哪条命令验证、真实输出是什么。

## 加一个新品类（以塔防为参照）

只加模板不加闸门，不算“支持该品类”。新品类要交齐三件套，外加规格样例：

1. **模板**：`skills/playsmith-3.0/examples/templates/<genre>.html`，单文件，暴露 `__PS_PROBE__`（`reset(seed)` / `step(1)` / `state()` / `setInput(...)`），能被探针步进跑完。
2. **闸门判据**：`scripts/gates-<genre>.mjs`，`--selftest` 用内置样本跑通；阈值写进 `references/gates-<genre>.md`，并说明阈值基于哪批实测样本定出来。arena 十条判据不许直接套到新品类上。
3. **behavior 探针**：在 `scripts/behavior-probe.mjs` 补该品类的断言（能不能通关 / 开火 / 数值有限 / 同种子确定），在 `scripts/behavior-coverage.mjs` 补状态格与状态 / 转移下限。
4. **规格样例**：`examples/specs/<genre>.json`，字段符合 `references/spec-fields.md`，`_meta` 写明 brief 类型与预期闸门。

塔防就是按这套闭环落地的：`towerline.html` 模板 + `gates-td.mjs` 四条判据 + 探针断言，对应 `references/gates-td.md`。

## 冻结区（原则上不动）

- `page/index.html`：视觉、布局、交互冻结；只允许修 bug 或同步判据文本 / 数字口径。
- `skills/playsmith-3.0/scripts/`、`lib/`、`vendor/`：冻结区；确需改动，PR 里单独说明理由。
- `evidence/` 下已有文件：只增不改，不许手改数字。

## 报问题

用 issue 模板：`bug_report.md` 贴命令与完整输出；`spec_request.md` 提新品类 / 规格诉求。只写“跑不起来”而没有命令和输出的 issue 无法处理——闸门类项目的一切结论都要能复现。
