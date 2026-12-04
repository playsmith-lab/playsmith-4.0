# 扩写记录 · delivery-discipline-3.0

日期：2026-12-04
参考：`anthropics/skills`（skill-creator、canvas-design 的结构）、`obra/superpowers`（writing-skills 的写作规范）

## 一、扩写前

| 项 | 数值 |
| --- | --- |
| 文件数 | 9 |
| 体积 | 21.4 KB |
| 结构 | SKILL.md + references(8) + scripts(2) |
| 缺 | agents/、assets/、失败案例、领域手册、可访问性、性能预算、交付说明、自评量表 |

## 二、扩写后

| 项 | 数值 |
| --- | --- |
| 文件数 | 47 |
| 体积 | 约 220 KB |
| 新增 | agents(7)、references(24)、scripts(2)、assets(2)、本记录 |

### 新增文件清单

| 文件 | 作用 | 学自 |
| --- | --- | --- |
| `agents/analyst.md` | 愿望分析员：把一句人话拆成六字段回执 | anthropics/skills · skill-creator/agents/*.md |
| `agents/builder.md` | 构建员：施工顺序、领域取件表、性能预算 | 同上 |
| `agents/inspector.md` | 验货员：30 秒五步、P0/P1/P2 分级 | 同上 |
| `agents/critic.md` | 挑刺员：四类负面评价、五个必查点 | 同上 |
| `references/19-failure-atlas.md` | 20 个失败案例，现象/根因/修法/耗时 | superpowers · systematic-debugging |
| `references/20-domain-playbooks.md` | 游戏/3D/前端/后台四领域取件与验货加项 | anthropics/skills · canvas-design 的领域分册写法 |
| `references/21-mobile-and-a11y.md` | 断点表、触控 44px、对比度、键盘可达 | superpowers · writing-skills 的清单式写法 |
| `references/22-performance-budget.md` | 8 项预算红线 + 超标处置顺序 | anthropics/skills · pptx 的硬指标写法 |
| `references/23-handoff-and-copy.md` | 12 行交付说明模板 + 文案规范 | anthropics/skills · docx 的交付段落 |
| `references/24-eval-rubric.md` | 100 分自评量表（愿望 30 / 完成 25 / 工程 25 / 观感 20） | anthropics/skills · skill-creator 的评测思路 |
| `scripts/wish-receipt.mjs` | 命令行生成回执模板 | superpowers · 脚本化模板 |
| `scripts/budget.mjs` | 注意力预算分配器 | 自研，对应 SKILL.md 第 05 步 |
| `assets/wish-receipt-template.md` | 可复制模板 + 填写示例 | anthropics/skills · template/ |
| `assets/30s-checklist-card.md` | 验货卡（可打印） | anthropics/skills · assets/ |

## 三、写法要点（从标杆学到的）

1. **agents/ 是关键差异**：标杆 skill 都把角色拆成独立文件，每个角色只写"我做什么、我不做什么、输出格式、交接给谁"。这比把所有内容堆在 SKILL.md 里更容易被模型执行。
2. **每个 reference 一个主题**：不写大杂烩，一个文件只讲一件事，标题就是判据名。
3. **表格优先于段落**：判据、阈值、对比一律用表，模型检索时命中率更高。
4. **反例与正例并列**：只说"要写好文案"没用，要给"确定 → 保存修改"这种对照。
5. **脚本要能跑**：每个 script 都有 `--help` 语义（无参数时打印用法），有明确退出码。

## 四、未改动

- 原 SKILL.md 的 frontmatter 与七步流程一字未动
- 原 references/01–08 一字未动
- 原 scripts/audit-delivery.mjs、checklist.mjs 一字未动

## 五、自检

- [x] 原有文件零改动
- [x] 新增文件均有可执行内容（判据/命令/示例/阈值）
- [x] 无"很重要""需要注意"类空话
- [x] 所有交叉引用路径存在

