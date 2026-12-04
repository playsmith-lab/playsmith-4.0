# 参考文档索引（index）

本文件是 `references/` 全部文档的目录：编号、一句话职责、什么时候该读哪份。新写的编号 23–47 与既有 07–21 及无编号文档并列；链接均为同目录相对路径，所列文件在当前包内真实存在。读文档时先按任务定位章节，不要从零通读；闸门口径、规格字段、证据数字以对应文档与脚本常量为准。

## 一、怎么用这份索引

按任务选文档：要判闸门读闸门类；要修规格读规格与修复类；要跑环境读环境与模型服务类；要写材料读文档纪律与评审视角类；要查品类案例读案例集。每份文档内部都按“入口命令 → 阈值表 → 反例 → 勾选清单”组织，命令与脚本名已核对 `scripts/` 真实清单。

索引分三组：既有编号文档（07–21）、新增深挖文档（23–47）、无编号专题文档。编号不连续是历史保留，不代表缺文件；本地没有 01–06，也没有 `gates-plat.mjs` 对应文档。

## 二、既有编号文档（07–21）

| 编号 | 文件 | 一句话 | 什么时候读 |
| --- | --- | --- | --- |
| 07 | [07-small-model-prompting.md](07-small-model-prompting.md) | 小模型提示词写法与约束组织 | 给模型写输入、调提示词版本时 |
| 08 | [08-gate-design.md](08-gate-design.md) | 闸门设计原则与判据来源 | 理解阈值来历、新增判据时 |
| 09 | [09-repair-loop.md](09-repair-loop.md) | 修复循环流程与回滚纪律 | 进有界修复、查回滚条件时 |
| 10 | [10-porting.md](10-porting.md) | 规格与模板移植口径 | 换模板、移植品类时 |
| 11 | [11-case-studies.md](11-case-studies.md) | 真实场景案例研究 | 找同类失败与处置参照时 |
| 12 | [12-faq.md](12-faq.md) | 常见问题答疑 | 排查常见疑问时 |
| 13 | [13-gates-plat.md](13-gates-plat.md) | 平台跳跃探针口径说明 | 核对平台品类检查边界时 |
| 14 | [14-mutation-testing.md](14-mutation-testing.md) | 变异测试方法与幸存归类 | 跑变异、评估闸门灵敏度时 |
| 15 | [15-export-html.md](15-export-html.md) | 单文件 HTML 导出与复核 | 打包导出件、断网验证时 |
| 16 | [16-spec-tuning.md](16-spec-tuning.md) | 规格调参与数值回填 | 调规格参数、回填量纲带时 |
| 17 | [17-small-model-bench.md](17-small-model-bench.md) | 小模型实测口径与记录 | 读模型成绩、核对未跑标注时 |
| 18 | [18-caliber-and-claims.md](18-caliber-and-claims.md) | 结论口径与可声称边界 | 写结论、判断能不能说时 |
| 19 | [19-troubleshooting-cn.md](19-troubleshooting-cn.md) | 中文排错手册 | 环境、脚本、运行报错时 |
| 20 | [20-glossary.md](20-glossary.md) | 术语表 | 遇到缩写与口径名词时 |
| 21 | [21-review-rubric.md](21-review-rubric.md) | 五维评审标准与自证 | 自评、备评审材料时 |

## 三、新增深挖文档（23–50）

### 闸门与探针深挖

| 编号 | 文件 | 一句话 | 什么时候读 |
| --- | --- | --- | --- |
| 23 | [23-gate-deep-arena.md](23-gate-deep-arena.md) | arena 十条闸门逐条深挖：判什么、算法、阈值来历、反例、造假怎么被抓 | 逐条核对 arena 闸门结论时 |
| 24 | [24-gate-deep-td.md](24-gate-deep-td.md) | 塔防 TD-01～TD-04 深挖，含本机真跑帧号、击杀、比值、塔数、峰值 | 核对塔防闸门证据时 |
| 25 | [25-gate-deep-plat.md](25-gate-deep-plat.md) | 平台探针口径，明确本地无 gates-plat.mjs、只有探针脚本 | 写平台品类材料、避免假称闸门时 |

### 规格、画像与运行时

| 编号 | 文件 | 一句话 | 什么时候读 |
| --- | --- | --- | --- |
| 26 | [26-spec-schema.md](26-spec-schema.md) | spec 全字段参考：字段名、类型、量纲带、默认值、常见越界 | 写规格、查字段类型与区间时 |
| 27 | [27-persona-seed-matrix.md](27-persona-seed-matrix.md) | 人格 × 种子矩阵排法与多种子必要性 | 设计试玩网格、核对画像区分度时 |
| 28 | [28-npc-utility-ai.md](28-npc-utility-ai.md) | 六动作 NPC 效用 AI：动作集、效用函数、权重、可调项、判据 | 理解试玩 NPC 行为倾向时 |
| 29 | [29-runtime-internals.md](29-runtime-internals.md) | 离线运行时结构与扩展点 | 改运行时、新增导出函数时 |
| 30 | [30-fingerprint-and-repro.md](30-fingerprint-and-repro.md) | 指纹机制、跨机复现、什么会让指纹变 | 核对复现、排查指纹分叉时 |

### 工程环境与模型服务

| 编号 | 文件 | 一句话 | 什么时候读 |
| --- | --- | --- | --- |
| 31 | [31-ci-without-ci.md](31-ci-without-ci.md) | 无 CI 时本地等价门禁：脚本清单、顺序、失败即停 | 搭本地回归门禁时 |
| 32 | [32-windows-setup.md](32-windows-setup.md) | Windows 环境坑：PATH、编码、路径空格、Node 版本 | 在 Windows 上部署排障时 |
| 33 | [33-linux-setup.md](33-linux-setup.md) | Linux/容器环境：端口占用、llama-server 起法、文件系统 | 在 Linux 或容器里跑链路时 |
| 34 | [34-local-model-serving.md](34-local-model-serving.md) | llama-server 起法与参数：8082 跑 0.5B、8083 跑 1.5B、超时并发 | 接本地模型端点、跑 bench 时 |
| 35 | [35-prompt-engineering-small.md](35-prompt-engineering-small.md) | 小模型提示工程：约束写法、槽位填空、拒绝长 prompt | 优化模型输入与槽位协议时 |

### 修复、平衡与品类案例

| 编号 | 文件 | 一句话 | 什么时候读 |
| --- | --- | --- | --- |
| 36 | [36-spec-repair-playbook.md](36-spec-repair-playbook.md) | 修规格作战手册：按闸门 FAIL 类型分派修法 | 闸门 FAIL 后定位修法时 |
| 37 | [37-bounded-repair.md](37-bounded-repair.md) | 有界修复：步长、上限、回滚条件、证据留存 | 核对修复边界与账本时 |
| 38 | [38-numeric-balance.md](38-numeric-balance.md) | 数值可玩性：难度曲线、产出消耗比、存活分布 | 看平衡指标、定位两端问题时 |
| 39 | [39-genre-arena.md](39-genre-arena.md) | 竞技场案例集，含 ≥5 个真跑案例数字 | 查 arena 真实跑数与结论边界时 |
| 40 | [40-genre-td.md](40-genre-td.md) | 塔防案例集与经济/开火指标 | 查塔防真跑数据时 |
| 41 | [41-genre-platformer.md](41-genre-platformer.md) | 平台跳跃案例集与探针断言口径 | 查平台探针结果与边界时 |

### 测试、看板、材料与路线

| 编号 | 文件 | 一句话 | 什么时候读 |
| --- | --- | --- | --- |
| 42 | [42-testing-strategy.md](42-testing-strategy.md) | 测试分层：静态 lint/编译/跑局/闸门/变异/导出 | 组织测试顺序、定位失败层时 |
| 43 | [43-metrics-dashboard.md](43-metrics-dashboard.md) | 看板该看的 8 个指标与读法 | 读 trace、做指标汇总时 |
| 44 | [44-docs-and-copy.md](44-docs-and-copy.md) | 文档与文案纪律：不吹指标、未跑写 not_run、数字带命令 | 写报告、案例、说明材料前 |
| 45 | [45-reviewer-mindset.md](45-reviewer-mindset.md) | 五维标准下评委想看到的证据形态 | 备评审材料、自评证据时 |
| 46 | [46-roadmap-and-limits.md](46-roadmap-and-limits.md) | 已知限制与路线图，诚实列做不到的事 | 说明边界、规划后续补位时 |
| 47 | [47-index.md](47-index.md) | 本索引 | 找其他文档入口时 |
| 48 | [48-evidence-index.md](48-evidence-index.md) | evidence 目录 64 个文件逐类说明与引用口径 | 找证据记录、核对报告数字出处时 |
| 49 | [49-anti-fraud-checklist.md](49-anti-fraud-checklist.md) | 十类“看起来跑过其实没跑”破绽与自查命令 | 交付前自查结论可采信性时 |
| 50 | [50-onboarding-30min.md](50-onboarding-30min.md) | 新人 30 分钟上手路径：环境、verify、trace、改数值 | 第一次接手跑通离线基线时 |

## 四、无编号专题文档

| 文件 | 一句话 | 什么时候读 |
| --- | --- | --- |
| [failure-atlas.md](failure-atlas.md) | 失败模式图谱与归类 | 对照异常局根因时 |
| [gates.md](gates.md) | arena 闸门主参考与阈值表 | 读十条闸门口径时 |
| [gates-audit.md](gates-audit.md) | 审计四条 A01–A04 口径 | 核对结构性退化检查时 |
| [gates-td.md](gates-td.md) | 塔防闸门主参考与配置表 | 读 TD 四条阈值时 |
| [loop.md](loop.md) | 修复循环主流程说明 | 理解闭环阶段划分时 |
| [offline-runtime.md](offline-runtime.md) | 离线运行时概述 | 了解 vm 桩与确定性运行时 |
| [spec-fields.md](spec-fields.md) | 规格字段主参考 | 查字段定义与默认值时 |

## 补充：索引与脚本清单的对应

本包 `scripts/` 真实脚本共 15 个：behavior-coverage、behavior-probe、fingerprint、gates-audit、gates-td、gates、model-bench、mutate-gates、parity-check、repair-run、report、runner、skill-selftest、spec-lint、spec-scaffold。文档里引用的命令都对应这些脚本；本地没有 `gates-plat.mjs`，平台品类只有探针脚本。索引里各文档的“什么时候读”列，对应到这些脚本的使用场景。

无编号专题文档与编号文档互补：`gates.md` 是 arena 闸门主参考，`gates-td.md` 是塔防主参考，`gates-audit.md` 是审计四条，`loop.md` 是修复循环主流程，`offline-runtime.md` 是离线运行时概述，`spec-fields.md` 是规格字段主参考，`failure-atlas.md` 是失败模式图谱。编号深挖文档在这些主参考之上做逐条加厚，不替代主参考。

## 补充：按场景查文档

判闸门：arena 读 `gates.md` 与 `23-gate-deep-arena.md`；塔防读 `gates-td.md` 与 `24-gate-deep-td.md`；平台读 `13-gates-plat.md` 与 `25-gate-deep-plat.md`。修规格：`spec-fields.md`、`26-spec-schema.md`、`36-spec-repair-playbook.md`、`37-bounded-repair.md`。看平衡：`38-numeric-balance.md`、`43-metrics-dashboard.md`。

跑环境：Windows 读 `32-windows-setup.md`，Linux/容器读 `33-linux-setup.md`，模型服务读 `34-local-model-serving.md`，提示工程读 `35-prompt-engineering-small.md` 与 `07-small-model-prompting.md`。写材料：`44-docs-and-copy.md`、`18-caliber-and-claims.md`、`45-reviewer-mindset.md`、`21-review-rubric.md`。查限制：`46-roadmap-and-limits.md`。查案例：`39-genre-arena.md`、`40-genre-td.md`、`41-genre-platformer.md`、`11-case-studies.md`。

## 补充：索引维护约定

新增文档按编号顺延，在本索引补一行：编号、文件链接、一句话职责、什么时候读。删除或改名文件时同步更新链接，不留死链。索引所列文件路径均为同目录相对路径；新增 23–47 与既有文档互不覆盖。阈值引用回到脚本常量，案例数字回到 `evidence/` 留存记录；索引只做导航，不复制正文数字。

## 五、阅读路径建议

第一次接手：先读 `21-review-rubric.md` 了解五维标准，再读 `42-testing-strategy.md` 看测试分层，然后按品类读 `gates.md` / `gates-td.md` / `41-genre-platformer.md`。要动手修规格：`26-spec-schema.md` → `36-spec-repair-playbook.md` → `37-bounded-repair.md`。要接模型：`34-local-model-serving.md` → `35-prompt-engineering-small.md` → `17-small-model-bench.md`。要交材料：`44-docs-and-copy.md` → `45-reviewer-mindset.md` → `46-roadmap-and-limits.md`。

## 六、核对约定

本索引所列文件路径均为同目录相对路径；新增 23–47 与既有文档互不覆盖。引用阈值时回到脚本常量：`gates.mjs`、`gates-td.mjs`、`gates-audit.mjs`；引用案例数字回到 `evidence/` 留存记录。若后续新增文档，按编号顺延并在本索引补一行；删除或改名文件时同步更新链接，不留死链。

## 补充：索引涉及的脚本清单

本包 `scripts/` 真实脚本 15 个：behavior-coverage、behavior-probe、fingerprint、gates-audit、gates-td、gates、model-bench、mutate-gates、parity-check、repair-run、report、runner、skill-selftest、spec-lint、spec-scaffold。零 npm 依赖，Node ≥18。文档命令都对应这些脚本；本地没有 `gates-plat.mjs`，平台品类只有探针脚本。

常用复跑命令：

```powershell
node scripts/runner.mjs --runs 27 --seed 42 --out out/
node scripts/gates.mjs --trace out/trace.json
node scripts/gates-td.mjs --template examples/templates/towerline.html
node scripts/behavior-probe.mjs --template examples/templates/skyline-run.html
```

## 补充：新旧文档的分工

既有编号文档 07–21 是初版说明；新增 23–47 是逐条加厚与专题深挖；无编号专题文档是主参考。深挖文档不替代主参考，阈值与字段定义以主参考和脚本常量为准。编号不连续是历史保留，本地没有 01–06；索引里每个链接对应真实文件，不留死链。

按主题归类：闸门类 23/24/25、gates/gates-td/gates-audit；规格类 26/spec-fields；画像运行时类 27/28/29/offline-runtime；复现类 30；工程环境类 31/32/33/34；提示类 35/07；修复平衡类 36/37/38/loop；案例类 39/40/41/11；测试看板类 42/43；材料评审类 44/45/18/21；限制类 46。

## 补充：索引维护与核对

新增文档按编号顺延，补一行编号、链接、一句话、阅读时机。删除或改名同步更新链接。索引所列路径为同目录相对路径；新增 23–47 与既有文档互不覆盖。阈值引用回脚本常量，案例数字回 `evidence/`；索引只导航，不复制正文数字。后续版本更新时，先核对文件真实存在再写链接。

## 补充：既有文档一句话说明核对

07 提示词写法，08 闸门设计原则，09 修复循环流程，10 移植口径，11 案例研究，12 常见问题，13 平台探针说明，14 变异测试，15 HTML 导出，16 规格调参，17 小模型实测，18 结论口径，19 中文排错，20 术语表，21 评审标准。无编号：failure-atlas 失败图谱，gates arena 主参考，gates-audit 审计四条，gates-td 塔防主参考，loop 修复主流程，offline-runtime 运行时概述，spec-fields 字段主参考。

新增 23–47 在主参考之上逐条加厚：闸门深挖 23/24/25，规格画像运行时 26/27/28/29/30，工程环境模型 31/32/33/34/35，修复平衡案例 36/37/38/39/40/41，测试看板材料限制 42/43/44/45/46，索引 47。

## 补充：索引与证据的对应

闸门类文档对应 `gates.md`、`gates-td.md`、`gates-audit.md` 与 `evidence/` 审计、塔防、变异记录；规格类对应 `spec-fields.md` 与 lint 量纲带；修复类对应 `loop.md` 与 `repair-offline.md`；案例类对应 `audit-baseline.json`、`td-verdict.md`、`page-parity.md`、模型实测记录；测试看板类对应脚本分层与指标口径。索引只导航，具体数字与阈值回正文与证据。

## 补充：索引条目核对方法

核对索引时先列同目录真实文件，再逐条对照链接：文件名、编号、一句话职责一致。新增文档补进对应分组；删除改名同步更新，不留死链。索引链接都是同目录相对路径，不写绝对路径，不引用包外文件。引用阈值回脚本常量，案例数字回 `evidence/`；索引本身不复制正文数字。

按使用频率排序阅读：先主参考（gates、gates-td、spec-fields、loop、offline-runtime），再编号深挖（23–47），最后专题（failure-atlas、faq、glossary）。第一次接手按 45 评审视角、42 测试分层、品类闸门的顺序；动手修规格按 26、36、37；接模型按 34、35、17；写材料按 44、45、46。

## 补充：索引与脚本证据的对应

闸门类链接对应 `gates.mjs`、`gates-td.mjs`、`gates-audit.mjs`；跑局类对应 `runner.mjs`；指纹类对应 `fingerprint.mjs`；修复类对应 `repair-run.mjs`、`lib/repair-loop.mjs`；变异类对应 `mutate-gates.mjs`；探针类对应 `behavior-probe.mjs`、`behavior-coverage.mjs`；模型类对应 `model-bench.mjs`；校验类对应 `spec-lint.mjs`、`spec-scaffold.mjs`；汇总类对应 `report.mjs`、`parity-check.mjs`；自检对应 `skill-selftest.mjs`。

## 补充：索引使用注意

索引里的一句话是导航概括，不替代正文；要取阈值、命令、反例、勾选清单时回到对应文档。新增 23–47 与既有 07–21、无编号文档互不覆盖；既有文档只读，不在索引里改写其结论。本地没有 01–06 与 `gates-plat.mjs`，索引不列出不存在的文件。

复核链接时以同目录真实文件为准：链接路径相对、文件名一致、编号连续于 23–47。若文档改名或删除，先改索引再交付，保证不留死链。索引本身不存证据数字，案例与阈值回 `evidence/` 与脚本常量。

## 补充：索引维护留痕

后续每增删一份文档，在本索引对应分组同步更新：新增补编号、链接、一句话、阅读时机；删除先移除链接再交付。索引核对结果（链接数、缺失数、文件存在性）可随变更记录留痕，方便接手者确认没有死链。索引不收录包外资源，不复制证据数字；所有阈值与案例回到正文与 `evidence/` 复核。

## 七、边界说明

索引只做导航与一句话概括，不替代各文档正文；具体命令、阈值、反例与勾选清单以对应文档为准。品类覆盖、模型实测、复现边界等限制见 `46-roadmap-and-limits.md`；写作文档纪律见 `44-docs-and-copy.md`。
