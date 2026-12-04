# 扩写记录 · playsmith-3.0

日期：2026-12-04
参考：`anthropics/skills`（skill-creator 的 agents 拆分、canvas-design 的分册规模）、`obra/superpowers`（writing-skills 的清单式写法）

## 一、扩写前

| 项 | 数值 |
| --- | --- |
| 文件数 | 104 |
| 体积 | 1195.3 KB |
| 结构 | SKILL.md + scripts(7) + lib + references(6) + vendor + examples + evidence |

## 二、扩写后

| 项 | 数值 |
| --- | --- |
| 文件数 | 198 |
| 体积 | 约 2020 KB |
| 其中新增 | agents(8)、references(50，新增 44 篇)、CHANGELOG-expand.md |

### 新增文件清单

| 文件 | 作用 | 学自 |
| --- | --- | --- |
| `agents/spec-architect.md` | 规格架构师：量纲纪律表、品类路由、输出自检 | anthropics/skills · skill-creator/agents/*.md |
| `agents/playtester.md` | 试玩员：27 局字段、三画像、复现纪律 | 同上 |
| `agents/gatekeeper.md` | 闸门守门员：十条判据表、SKIP/FAIL 纪律、常见误判 | 同上 |
| `agents/repairer.md` | 修复员：按 FAIL 项对应的修复手段、有界修复算法 | 同上 |
| `references/07-small-model-prompting.md` | 0.5B–3B 的提示分层、量纲提示写法、实测能力边界 | superpowers · writing-skills |
| `references/08-gate-design.md` | 好闸门四特征、阈值三步定法、SKIP/FAIL 区别、品类分开 | anthropics/skills · canvas-design 分册 |
| `references/09-repair-loop.md` | 有界修复：目标函数、搜索空间、坐标下降、禁用手法 | 自研，对应 W3 的实测 |
| `references/10-porting.md` | 移植到 Unity/Godot/Phaser 的步骤与闸门复用 | anthropics/skills · docx 的操作章节 |
| `references/11-case-studies.md` | 五个真实案例（含 0.5B 失败、回灌无效） | superpowers · systematic-debugging |
| `references/12-faq.md` | 20 问 + 排错速查表 | anthropics/skills · README 的 FAQ 写法 |

## 三、写法要点

1. **四个角色对应流水线**：规格 → 试玩 → 闸门 → 修复。每个角色只做一段，交接物是 JSON/trace/verdict。
2. **量纲表是最有价值的一页**：`spec-architect.md` 里的"合理带 vs 常见错误值"直接来自 1.5B 实测。
3. **失败要写进去**：0.5B 0/3、回灌对 1.5B 无效，这些不是污点，是边界。评审最认这个。
4. **闸门设计单独成册**：阈值怎么定、SKIP 为什么不算 PASS、品类为什么必须分开——这三件事讲清了，闸门才可信。
5. **案例带命令**：每个案例都能复跑，不是讲故事。

## 四、未改动

- `SKILL.md` 一字未动
- `scripts/` 7 个脚本一字未动
- `lib/arena-runtime.mjs` 一字未动
- `vendor/` 一字未动
- 原 references/01–06 一字未动
- `page/index.html` 一字未动（禁改前端）

## 五、自检

- [x] 原有文件零改动
- [x] 新增文件均有可执行内容（表/命令/阈值）
- [x] 交叉引用路径存在
- [x] 无空话段落
- [x] 与 `review-log.md` 的实测数据一致（hash 92938d38 / 9cfa3133、命中率 53.4% / 7.4% / 14.0%）
