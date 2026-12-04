# evidence 目录索引（evidence-index）

本文件逐类说明 `evidence/` 目录下每个文件与子目录是什么、怎么产生、什么时候该看、怎么引用进报告。所有文件名按 `Get-ChildItem evidence -Recurse` 真实清单书写，不编造未存在的产物。证据目录是本包结论的唯一取数来源；写报告时数字回这些文件核对，不凭记忆引用。

## 一、总览

`evidence/` 共 64 个文件，分两类：顶层 16 个结论与原始记录文件；`.mutant-traces/` 子目录 48 个变异体 trace（24 个变异体目录，每个目录 `trace.json` + `verdict.md`）。顶层文件按用途再分六组：审计基线、模型实测、修复闭环、同源对照、变异报告、槽位对照与塔防 verdict。

入口命令先确认目录清单：

```powershell
# 列出 evidence 全部文件（含子目录）与字节数
Get-ChildItem evidence -Recurse -File | ForEach-Object { $_.FullName + " | " + $_.Length }
```

引用证据时注明文件名与产生命令；跨文件对照先核对口径（局数、种子集、模型、端点、时间点），口径不同的数字不混引。

## 二、审计基线组

### audit-baseline.json

内置 final 规格 `92938d38` 的审计九局记录（三画像 rookie/veteran/chaos × 种子 11/42/77）。由 `node scripts/gates-audit.mjs --trace out/trace.json` 一类审计流程产出，留存 A01 种子独立性、A02 画像区分度、A03 承伤下限、A04 击杀密度四条结论与九局明细：每局轨迹指纹、存活秒数、波次、击杀、命中率、最大 1s 掉血、状态。

什么时候看：核对工程基线、对比新规格压力分层、复核审计四条阈值时。怎么引用：写“审计基线九局见 `evidence/audit-baseline.json`，老手均值 133s、最大 1s 掉血 27”这类带文件名的表述；不要只报均值，明细数字可回溯到具体局记录。

## 三、模型实测组

### model-bench-result.json

`node scripts/model-bench.mjs` 批量评测的原始汇总，含 aggregate 与逐次 trials。2026-12-04 本机 0.5B（Q4_K_M，端点 8082）N=5 的记录：编译 0/5、进闸 0、全过 0、平均修复轮次 2.00、逐轮耗时与错误摘要。什么时候看：复核模型编译率、进闸率、修复轮次、失败模式明细时。

### model-bench-0.5b-llamacpp.md

上述 bench 的人读报告，记录运行环境（模型文件名、n_params 630,167,424、Q4_K-M、n_ctx 2048、端点 127.0.0.1:8082、CPU 4 线程）、命令、结果表、失败模式、与历史证据的关系、适用边界。什么时候看：写模型对照结论、准备复现说明时。怎么引用：结论绑定“这一模型、这一台机器、这一端点实现、这一条 brief、N=5”。

### model-bench-2026-12-03.json

另一批次 bench 原始记录，顶层含 schema、generatedAt、machine、probe、status、blocker、model、config、aggregate、trials、existingEvidence、relatedArtifacts、conclusion、selftest。什么时候看：核对该批次机器环境、探针状态、阻塞原因与既有证据关联时。注意与 12-04 批次时间点、口径分开，不把两批 trials 合并平均。

### model-inloop.json

早期 in-loop 实测记录，顶层含 schema、startedAt、endpoint、model、brief、briefHash、rounds、verdict、spec、finalErrors、finishedAt、totalMs。记录模型在若干轮修复内的 verdict 与最终错误。什么时候看：追溯早期链路行为、对比后端校验口径时。

### model-inloop-local-05b.json

本地 0.5B in-loop 记录，结构同上。2026-12-01 端点 8080 口径：2 轮修复后 FAIL（genre 不符、verb/metric 全无效）。什么时候看：对照 12-04 完整 schema+编译+27 局链路结论；注意后端更严，同是 0.5B 结论从 FAIL 收紧为编译 0/5。

### model-inloop-local-15b.json

本地 1.5B in-loop 历史单次样本，2026-12-01 端点 8081，1 轮即 PASS。什么时候看：作为“1.5B 历史单次 PASS”的引用来源。边界：本机当前只有 0.5B 权重，1.5B 同口径复测未跑，不能写成稳定过闸。

### model-inloop-repair.json

修复环节 in-loop 记录，结构同上，记录回喂错误后模型的多轮反应与最终错误集。什么时候看：分析模型反馈改数能力、判断回灌是否消掉错误时。

## 四、修复闭环组

### repair-offline.md

离线有界修复闭环复跑证据。记录命令 `node scripts/repair-run.mjs --runs 27 --seed 42 --max-rounds 4`、brief、每轮局数、判分信号来源。基线 R0 哈希 `f0deefa2`：9 PASS / 1 FAIL，07 难度带内 FAIL（老手均值 30s，带 90–200s）。R1 `f15311a4`、R2 `39cdde40`、R3 `9f4bc7f4`、R4 `9cdf9a45` 全部 ROLLED_BACK；最终回到 `f0deefa2`，退出码 2。含四次复跑确定性核对与改动边界核对。

什么时候看：核对修复纪律、回滚痕迹、触顶拒绝交付案例时。怎么引用：写明每轮假设、改动前后值、候选哈希、PASS 前→后、判定原因；失败轮不删。

## 五、同源对照组

### page-parity.md

页面模块 × runner 同源对照验收。内置 final 规格 `92938d38`：页面报告来自 vendor 模块 `I0.report`，runner 走 27 局。记录 spec hash 对照、闸门逐项对照（可比项全 PASS，不可比项单列）、汇总指标对照（页面 n=3 每画像、runner n=9 每画像，不逐值对齐）、自定义 brief 那一跑（runner 侧 `f0deefa2` 9 PASS / 1 FAIL）。

什么时候看：证明离线与页面同源、核对不可比闸门标注时。怎么引用：区分“两边都有的闸门”“页面独有”“runner 独有”三类；不可比行不算一致也不算不一致。

## 六、变异报告组

### mutation-report.json

变异测试机读报告，23 个变异体（S01–S20 + R01–R03）的逐条结果：拦下/幸存、触发的 FAIL、对应闸门。基线 9 局全 PASS：老手均值 133s、命中率 51.9%、最大 1s 掉血 27、最短 61.27s。捕获率 52.2%，阈值 50%。什么时候看：复核闸门灵敏度、逐条归类幸存变异体时。

### mutation-report.md

变异测试人读报告，解释变异体构造、拦下与幸存分布、幸存归类（闸门漏判或字段未接线）。什么时候看：向评审解释测试覆盖与盲区时。口径以 json 为准，md 为叙述层。

### .mutant-traces/ 子目录

24 个变异体目录：`BASE`（基线）、`R01`、`R02`、`R03`、`S01` 至 `S20`。每个目录两个文件：`trace.json`（该变异体跑局的完整局记录）与 `verdict.md`（该变异体闸门判定与证据摘要）。由 `node scripts/mutate-gates.mjs` 在变异后逐一体试玩产出。

什么时候看：某条幸存变异体需要回溯原始局记录时，进对应目录读 trace 与 verdict；核对变异体是否真的被闸门抓住，不靠报告摘要单条结论。子目录按变异体编号命名，trace 里留指纹、存活、击杀、命中率、承伤等字段。

## 七、槽位对照组

### spec-scaffold-result.json

槽位填空实验原始记录，顶层含 schema、generatedAt、protocol、brief、model、n、runsPerTrial、seed、aggregate、trials、compareWithDirectSchema、boundary。B 组（槽位）解析 5/5、编译 5/5、全过 0/5；老手存活 18/22/30/32/41s；temp 0 时 3/3 照抄示例。什么时候看：核对槽位协议结构通过率与数值层失败分布时。

### spec-scaffold.md

直写规格 vs 槽位填空对照实验的人读报告：同模型、同 brief、同端点、同 27 局口径，只换输出协议。A 组直写 0/5 可解析，B 组槽位 5/5 可解析但全过仍 0/5；结论是槽位协议解决“写不出结构”，没解决“数值决策”。什么时候看：写 AI 原生分工、工具兜底四层说明时。

## 八、塔防 verdict 组

### td-verdict.json

塔防闸门验收机读记录：模板 `towerline.html`，防守局 1800 帧 × 种子 1/7/24，逼漏局 4200 帧 × 种子 1/7，4 PASS / 0 FAIL / 0 SKIP。TD-01～TD-04 逐条证据：波次帧号、卡波上限、漏怪次数、生命区间、击杀、产出/消耗比、金币区间、分数变化、塔数、峰值敌人。

### td-verdict.md

塔防闸门验收人读报告。真跑数：seed 1 波 2 @833 帧、漏 8 次、生命 10→2、击杀 17、比值 0.54、金币 [0,74]、分数 80→170、塔 5、峰值 10；seed 7 波 3、波 2 @835 帧、漏 8 次、击杀 19、比值 0.61、金币 [0,74]、分数 80→190、塔 5、峰值 10；seed 24 波 2 @926 帧、击杀 22、比值 0.70、金币 [0,82]、分数 120→220、塔 5、峰值 10。含覆盖边界：平台与弹幕只有探针，无专属闸门。

## 补充：证据文件之间的关联链

审计基线 `audit-baseline.json` 是工程基线，被 `page-parity.md` 用来对照页面与 runner 两侧；`repair-offline.md` 是基线之外的失败 brief 闭环记录；`mutation-report.json/.md` 与 `.mutant-traces/` 是闸门灵敏度证据，基线九局同时作为变异测试对照起点。模型实测组内部，`model-inloop*.json` 是早期后端校验口径，`model-bench-result.json` 与 `model-bench-0.5b-llamacpp.md` 是完整 schema+编译+27 局链路口径，`spec-scaffold-result.json/.md` 是直写与槽位协议对照。引用时先确认一份结论属于哪条链路，避免把早期口径数字套到完整链路上。

塔防 `td-verdict.json/.md` 独立于 arena 证据链：种子集、帧数、经济与开火指标自成一组；平台与弹幕没有归档闸门 verdict，只有探针记录，材料里不得补造对应 verdict 文件。

## 补充：读 evidence 记录的字段习惯

arena 局记录常用字段：`persona`（rookie/veteran/chaos）、`seed`、轨迹指纹、`time`（存活秒数）、`wave`、`kills`、`accuracy`、`damageTaken`、`peak1s`（最大 1s 掉血）、`status`（dead/won）。审计四条从这些字段聚合：种子独立性按画像分组看指纹集合，画像区分度按种子分组看指纹种数，承伤下限看最小 peak1s，击杀密度看 kills/wave。

模型记录常用字段：`endpoint`、`model`、`brief`、`briefHash`、`rounds`、`verdict`、`spec`、`finalErrors`、`totalMs`；bench 汇总另有 `aggregate` 与逐次 `trials`。修复记录保留每轮候选哈希、PASS 前→后、存活/命中率/掉血对照与判定原因。读记录时先认字段含义再取数，避免把 `totalMs` 当单轮耗时、把 `wave` 当击杀数。

## 补充：证据归档与临时产物的区别

`evidence/` 是交付归档，随包留存、可被复核；`out/` 是当次跑局临时目录，可被清理，不写成最终证据。归档文件由对应脚本产出并经过口径核对；临时 trace 只用于当下调试。引用归档时注明文件名，引用临时产物时明确标注“本次跑局中间记录”。

新增证据时按现有命名归位：模型 bench 进 model-bench 组，修复闭环进 repair 组，变异 trace 进 .mutant-traces，品类 verdict 进 td/平台对应文件。不把多批次模型记录合并成一个文件；不同时间点、不同后端的记录分开留存，便于追溯口径差异。

## 补充：evidence 复核命令清单

```powershell
# 顶层文件与字节数
Get-ChildItem evidence -File | Select-Object Name, Length
# 变异体目录与各目录 trace/verdict
Get-ChildItem evidence\.mutant-traces -Directory | Select-Object Name
# 抽查某变异体 verdict
Get-Content evidence\.mutant-traces\S01\verdict.md -Raw -Encoding UTF8
```

复核顺序：先确认 64 个文件齐全，再核对报告引用的每份记录存在，最后逐条对数字。变异体抽查进对应目录读 trace，不只看报告摘要；修复核对回 `repair-offline.md` 对候选哈希与退出码；模型核对回 bench 与 inloop 文件对端点、时间点、N 值。

## 九、怎么把证据引用进报告

第一步定位文件：结论是闸门判定找 verdict 类，模型表现找 model-bench 与 model-inloop 类，修复过程找 repair-offline，同源对照找 page-parity，变异找 mutation-report 与 .mutant-traces。第二步核对口径：局数、种子集、模型、权重量化、端点、时间点、N 值、机器。第三步带文件名引用：每个关键数字后注明来源文件；跨文件对照先确认口径一致。

引用禁区：不把未跑档位写成已跑；不把分母为 0 的通过率记 0%；不把历史单次样本写成稳定表现；不把探针通过写成闸门验收；不把页面演示局与验收 27 局数字逐值对齐；不删失败轮次与幸存变异体记录。

## 补充：按结论类型找证据的速查

要证明闭环跑通：找 `td-verdict` 之外的 arena 跑局记录与 gates 结论，对应 runner 产出的 trace/verdict；归档基线看 `audit-baseline.json`。要证明可复现：找 parity 与 verify 记录，看同参指纹一致与规格哈希。要证明模型边界：找 model-bench、model-inloop、spec-scaffold 三组，分开直写与槽位、分开历史与本次。

要证明闸门灵敏度：找 mutation-report 与 .mutant-traces，看拦下/幸存归类。要证明修复纪律：找 repair-offline.md，看候选哈希、回滚原因、退出码。要证明塔防可用：找 td-verdict.json/.md。要找平台弹幕证据：本地只有探针口径，无归档闸门 verdict，材料不补造。

## 补充：证据口径核对要点

每份模型记录先核对 endpoint、model、量化、brief、briefHash、startedAt、N 值；不同时间点的记录不合并平均。每份修复记录核对基线哈希、各轮候选哈希、PASS 前→后、最终哈希与退出码。每份对照记录核对局数口径（演示 18、验收 27、审计 9）与不可比项标注。

引用证据时不扩大结论范围：0.5B 结论只对应本机该量化该 brief N=5；1.5B 标注历史单次；TD 模型 brief 未跑不引用 arena 模型数字。证据里标 `not_run` 的项保持标注，不借相邻样本补齐。

## 十、证据自检清单

- [ ] 报告引用的每个数字都能指到 evidence 具体文件与局记录。
- [ ] 模型结论注明模型、权重、量化、端点、brief、N 值、机器、时间点。
- [ ] 历史样本与本次实测分开，未跑项标 not_run。
- [ ] 变异体口径 23 个（S01–S20 + R01–R03），trace 可回溯到 .mutant-traces 对应目录。
- [ ] 不可比闸门在 parity 报告里单列，未粉饰成一致。
- [ ] 修复回滚轮次、候选哈希、退出码与 repair-offline.md 一致。
- [ ] 未在报告里编造 evidence 中不存在的产物文件名。

## 补充：索引使用提醒

本索引只做导航与文件说明，具体阈值、案例数字以各证据文件正文为准。新增证据文件时先归到对应组别，再在本索引补一句说明；删除或移动文件时同步更新，不留找不到的引用。核对 evidence 清单用递归列出命令，不以本索引文字替代真实目录检查。

## 补充：证据复核的常见结论口径

arena 基线结论可引：审计四条全 PASS，老手均值 133s，最大 1s 掉血 27，最短 61.27s。修复案例结论可引：基线 9 PASS / 1 FAIL，四轮回滚，退出码 2。塔防结论可引：4 PASS / 0 FAIL / 0 SKIP，三种子塔 5、峰值敌人 10。模型结论可引：0.5B 本次编译 0/5、进闸 0、全过 0（分母 0 记 null）、平均修复轮次 2.00；1.5B 为历史单次样本，复测未跑。

引用这些结论时带上对应文件名与产生命令，不在正文里扩大范围。未在 evidence 出现的数字不补；历史未复算指纹保持标注。复核时先列目录清单，再逐文件对字段，最后写报告引用。

## 补充：归档留存习惯

每次产出证据后按组别归位，文件名保留时间点与模型档位信息；同一批次的 json 与人读 md 成对留存。复核者拿到包能按本索引逐级打开原始记录，不必依赖作者口头说明。归档不删失败轮次、幸存变异体与未跑标注，这些都是结论可信度的一部分。

## 十一、边界

本索引只覆盖 `evidence/` 目录；`out/` 等临时跑局产物不在归档证据内。证据文件随版本更新，引用前重新核对清单与数字。跨包、跨模型、跨环境证据不直接搬用，口径不一致先复核。
