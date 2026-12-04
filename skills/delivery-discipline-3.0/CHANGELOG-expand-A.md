# 扩写记录 · 角色 A（结构代理）· SKILL.md + agents/

日期：2026-12-04
负责范围：只写本包的 `SKILL.md` 与 `agents/` 目录；未触碰 `references/`、`scripts/`、`assets/`，未改前端页面，未 push。

## 一、测量口径

字数由 PowerShell 命令实测，未估算：

```powershell
$t = Get-Content <file> -Raw
$t.Length                                   # 全字符数（含标点、英文、Markdown）
([regex]::Matches($t, '[一-鿿]')).Count     # 中文字符数
```

## 二、改写 / 新增文件与实测字数

### `SKILL.md`（整包重写）

| 指标 | 实测值 |
| --- | --- |
| 全字符数 `.Length` | 10654 |
| 中文字符数 | 5315 |
| 改写前基线 | 6737 字节（旧版中文字符约 2200，未达 5000 目标） |

章节落点（按任务规定逐项补齐）：

- frontmatter：`name` / `description`；description 塞满触发词（交付、验收、回执、砍需求、范围谈判、翻车复盘、赶工期、30 秒验货、像作业、模板感重、记不住、需求模糊、功能清单过长、成熟件、注意力预算、已知缺口收口）。
- 一句话定位。
- 什么时候用 6 条、什么时候不用 6 条，均为判断句。
- 决策树：三层文本树（接不接 → 走哪条分支 → 怎么验怎么收口）。
- 主流程五步：愿望回执 → 3+1−1 配成熟件 → 注意力预算 → 30 秒验货 → 收口；每步给「输入 / 动作 / 产物 / 自检」四栏。
- 文件地图：对齐规定清单，覆盖 references 01–18、scripts 4 个、assets 5 个、agents 4 个，名字不改。
- 失败模式速查 12 条（症状 → 根因 → 一句话对策）。
- 沟通风格 7 条（先给结论、给选择不给开放式问题、报数字不报感受等）。
- 边界与不承诺什么。
- 另补「五步为什么不能乱序」一节，说明顺序约束与回退规则。

### `agents/` 四个角色文件

统一六段结构：你是谁 / 你只做什么 / 输入是什么 / 输出什么格式 / 判定标准 / 不许做什么。

| 文件 | 职责 | 全字符数 | 中文字符数 | 状态 |
| --- | --- | --- | --- | --- |
| `agents/analyst.md` | 需求分析：一句话 brief 拆成可验收项，形容词翻机制 | 2523 | 1602 | 重写（覆盖旧草稿） |
| `agents/negotiator.md` | 范围谈判：需求过多 / 模糊时砍与换，锁回时间盒 | 2125 | 1438 | 新增 |
| `agents/comparator.md` | 成熟件对比：找 3 个参照物，定「够好」的线 | 2090 | 1405 | 新增 |
| `agents/grader.md` | 验货评分：30 秒清单逐项 PASS/FAIL 并给证据 | 2125 | 1245 | 新增 |

四个文件中文字符均落在 1200–2500 区间；每个文件都带可执行内容（翻译表 / 换法 / 维度对照 / 证据写法 / 判定标准 / 禁止项），无「很重要」「需注意」类空话。

## 三、参考仓库与借鉴的写法

| 参考位置 | 借鉴点 | 落到本包哪里 |
| --- | --- | --- |
| `Temp\skill-refs\skills\skills\skill-creator\SKILL.md`（anthropics/skills） | frontmatter description 同时写「做什么 + 何时触发」，触发场景写足、略带 pushy；文件地图按 agents / references / scripts / assets 分组列出用途 | SKILL.md 的 frontmatter 触发词、文件地图分组 |
| `skill-creator\agents\analyzer.md` | 角色文件分段：Role / Inputs / Process / Output Format / Guidelines / DO 与 DO NOT；输出格式固定段落，判定标准可核对 | 四个 agent 文件的六段结构、输出格式段、判定标准与不许做什么 |
| `Temp\skill-refs\superpowers\skills\verification-before-completion`（obra/superpowers） | 验货前独立判定、证据先行、不凭印象放行的纪律 | `agents/grader.md` 的证据要求、无证据不判 PASS |
| `Temp\skill-refs\skills\skills\canvas-design` | 按领域分册组织细则、一个 reference 一个主题 | SKILL.md 文件地图中 15–18 四个领域分册的编排口径 |

## 四、未改动与遗留事项

- 未改 `references/01–08` 原有内容；`references/09–18`、`scripts/`、`assets/` 由并行代理写入，本代理未读改、未对齐文件名。
- 未改任何前端页面（`page\index.html` 等）；未执行 git push。
- `agents/` 目录下留有三份旧版草稿：`builder.md`、`critic.md`、`inspector.md`。它们不在本任务规定的文件地图内，职责已分别并入 negotiator / comparator / grader；删除操作未获授权，故保留原状、未改其内容，留待组织者裁决是否移除。
- 旧版 `agents/analyst.md` 曾交叉引用 `builder.md`，本次重写后该悬空引用已随覆盖消除。

## 五、自检

- [x] `SKILL.md` 中文字符 5315 ≥ 5000；全字符数 10654。
- [x] agents 四个规定文件全部在位：analyst / negotiator / comparator / grader。
- [x] 本记录 `CHANGELOG-expand-A.md` 在位。
- [x] 四个 agent 文件中文字符均在 1200–2500 区间。
- [x] 未触碰 references / scripts / assets，未改前端，未 push。
