# 扩写记录 · gaze-2.0

日期：2026-12-04
参考：`anthropics/skills`（skill-creator 的 agents 拆分、canvas-design 的分册）、`obra/superpowers`（writing-skills 的清单式写法）

## 一、扩写前

| 项 | 数值 |
| --- | --- |
| 文件数 | 39 |
| 体积 | 87.6 KB |
| 结构 | SKILL.md + gaze.py + cards(26) + references(4) + examples/faults/out |
| 缺 | agents/、卡片编写规范、引擎适配、误判库、采集手册、话术、assets、校验脚本 |

## 二、扩写后

| 项 | 数值 |
| --- | --- |
| 文件数 | 101 |
| 体积 | 约 330 KB |
| 其中新增 | agents(7)、references(14)、scripts(card-lint.py / evidence-probe.js)、assets(2)、CHANGELOG-expand.md |

### 新增文件清单

| 文件 | 作用 | 学自 |
| --- | --- | --- |
| `agents/evidence-collector.md` | 证据采集员：四类证据、采集纪律、输出格式 | anthropics/skills · skill-creator/agents/*.md |
| `agents/card-matcher.md` | 卡片匹配员：特征词提取、优先级、零命中处理 | 同上 |
| `agents/verifier.md` | 验证执行员：原样执行、三种判定、超时保护 | 同上 |
| `agents/reviewer.md` | 误判复核员：三步定位、处置回写 | 同上 |
| `references/05-card-authoring.md` | 卡片六字段规范、量化三件套、验证命令三硬要求 | superpowers · writing-skills |
| `references/06-engine-adapters.md` | Phaser/Three/Unity WebGL/Canvas/DOM 五类探针表 | anthropics/skills · canvas-design 分册 |
| `references/07-misjudge-cases.md` | 15 例误判，分证据/卡片/执行三类 | superpowers · systematic-debugging |
| `references/08-evidence-playbook.md` | 截图/日志/探针/操作序列的采集操作 | anthropics/skills · docx 的操作章节 |
| `references/09-diagnosis-dialogue.md` | 开场三问、按现象追问、不许问的问题、转人工条件 | superpowers · brainstorming 的提问法 |
| `scripts/card-lint.py` | 卡片格式校验器（六字段 + 量化 + 判据） | anthropics/skills · skill-creator/scripts/quick_validate.py |
| `scripts/evidence-probe.js` | 生成可粘贴的控制台探针 | 自研，对应 08 的探针章节 |
| `assets/gaze-card-template.md` | 卡片模板 + 填写示例 + 评审清单 | anthropics/skills · template/ |
| `assets/evidence-intake-form.md` | 证据受理单（采集员填、匹配员认） | 同上 |

## 三、写法要点

1. **四角色流水线**：采集 → 匹配 → 验证 → 复核，每个角色只做一段，交接物明确（证据包 / 匹配结论 / 验证结果 / 复核结论）。这是从 skill-creator 的 analyzer/comparator/grader 学到的。
2. **量化到唯一可判定**：症状必须"数值 + 方向 + 阈值"，否则同一现象会被匹配到多张卡。
3. **验证命令三硬要求**：可区分、零依赖、60 秒内。做不到就不是验证命令。
4. **误判要建库**：15 例分三类，每条给出教训，避免同一个坑踩两次。
5. **话术单独成册**：用户说不清是常态，给可直接问出口的句子比讲道理有用。

## 四、未改动

- `SKILL.md` 一字未动
- `gaze.py` 一字未动
- `cards/` 26 张卡一字未动
- 原 references/01–04 一字未动

## 五、自检

- [x] 原有文件零改动
- [x] `python scripts/card-lint.py cards/` 可跑
- [x] `node scripts/evidence-probe.js` 可输出探针代码
- [x] 交叉引用路径均存在
- [x] 无空话段落
