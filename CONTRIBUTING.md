# 参与 PLAYSMITH

这个仓库是「工作台 + 第二品类编排层 + 离线验收」的源码。没有构建步骤，没有 npm 依赖，改完就能跑。

## 合并前：`npm test` 必须绿

```bash
npm test
```

它会跑三层断言并打印计数：

```
LAYERS  STATIC ...  INVARIANT ...  BEHAVIOR 760  TOTAL ...
ALL PASS
```

单项可单独跑：

| 命令 | 验什么 |
| --- | --- |
| `npm test` | 静态 + 结构不变量 + 行为层（760 条模拟断言） |
| `npm run test:behavior` | 只跑 20 条 brief 的六道塔防闸门 |
| `npm run conductor -- verify --briefs briefs/td` | 20/20 端到端 + 六道闸门矩阵 |
| `npm run doctor` | 10 例注入故障的自动修复电池 |
| `npm run e2e` | Playwright：打开 demo → 自检 → 打开导出 → 600 帧 → 0 console error |

哪条挂了先修哪条，别带着红的验收提交。

## 代码风格

- **零依赖**：只用 Node 内置 `node:` 模块；CI 里的 Playwright 只用于 e2e，不进运行时。
- **ESM**：`.mjs` / `"type": "module"`，`import` 语法。
- **分层**：`lib/` 放纯逻辑，`tools/` 放 I/O 与命令，`tests/` 放断言；判定逻辑不藏在页面文案里。
- **确定性**：同规格同种子两次跑指纹必须一致；随机数走种子派生，不直接用 `Math.random()` 当轨迹依据。
- **没跑过的数字不进仓库**：README / 文档 / evidence 里任何成功率、通过率，必须来自本仓库脚本真实输出，并附产出它的命令。
- 注释与说明用中文；命名用英文短词。

## 提交信息格式

```
<type>(<scope>): <一句话中文说明>
```

- `type`：`feat` / `fix` / `docs` / `refactor` / `test` / `chore`
- 示例：
  - `feat(conductor): 塔防六闸门接进 conductor`
  - `fix(td-gates): 终局提前结束时不再误报 deadlock`
  - `docs(evidence): 补 760 条行为断言的产出命令`

一次提交只做一件事。PR 描述写清：改了什么、为什么、用哪条命令验证、真实输出是什么。

## 加一个新品类（以塔防为参照）

只加模板不加闸门，不算“支持该品类”。新品类要交齐四件：

1. **brief→spec 编译器**：`lib/<genre>-brief.mjs`，纯函数，同 brief 同输出，所有数值夹在安全区间。
2. **闸门包**：`lib/<genre>-gates.mjs`，至少覆盖 路径/建造/经济/死锁/确定性/导出 六类；每条都是对真实 headless 模拟的断言，不是页面字符串。
3. **导出器**：`lib/<genre>-export.mjs`，单文件、无外部 `<script src>`、spec 与运行时内嵌。
4. **端到端样例**：`briefs/<genre>/` 至少 20 条，`tools/conductor.mjs` 加路由，`npm run conductor -- verify` 必须全绿。

塔防就是按这套落地的：`lib/td-brief.mjs` + `lib/td-gates.mjs`（38 条/例）+ `lib/td-export.mjs` + `briefs/td/`（20 条）。arena 十条判据不许直接套到新品类上。

## 冻结区（原则上不动）

`index.html` 里的编译器、10 道闸门、修复循环与导出逻辑是冻结区；改它要单独 PR，并附前后 `npm test` 输出。新能力优先走 `lib/`、`tools/`、`tests/` 与展示层，不改运行时。
