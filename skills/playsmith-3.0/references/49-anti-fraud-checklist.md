# 防造假自查清单（anti-fraud-checklist）

本文件列十类“看起来跑过、其实没跑或没跑对”的破绽，每类给在本仓库自查的具体命令、判读方式与反例。自查目的不是挑人，而是保证每条结论可复跑、可回溯；报告落笔前逐条过一遍，避免把未跑、漏判、口径错位写成既成结论。

## 一、自查入口与总原则

```powershell
# 列出 scripts 真实脚本清单（核对被引用命令是否存在）
Get-ChildItem scripts -File -Filter *.mjs | Select-Object -ExpandProperty Name
# 列出 evidence 归档产物（核对报告声称的证据是否真实存在）
Get-ChildItem evidence -Recurse -File | Select-Object Name, Length
```

总原则：结论必须能指到一条真实存在的命令、一份真实存在的证据文件、一组对得上的数字。三者缺一，就是可疑项。自查按“脚本存在性 → 参数是否生效 → 数字是否对得上 → 确定性是否成立 → 口径是否错位”的顺序走。

## 二、破绽 1：引用了不存在的脚本或参数

**破绽**：文档或报告里写了一条命令，但 `scripts/` 下根本没有对应脚本；或者脚本存在，但用了脚本不消费的参数名，命令看起来完整，实际参数被忽略。本包真实脚本 15 个：behavior-coverage、behavior-probe、fingerprint、gates-audit、gates-td、gates、model-bench、mutate-gates、parity-check、repair-run、report、runner、skill-selftest、spec-lint、spec-scaffold。本地**没有** `gates-plat.mjs`。

**自查命令**：

```powershell
# 核对报告里出现的 .mjs 文件名是否都在 scripts 清单内
$real = (Get-ChildItem scripts -File -Filter *.mjs).BaseName
Select-String -Path references\*.md -Pattern 'scripts/[\w-]+\.mjs' -AllMatches |
  ForEach-Object { $_.Matches.Value } | Sort-Object -Unique
# 逐个核对是否在 $real 里
```

**判读**：出现清单外脚本名即为越界引用；平台闸门任务在自检里标 optional，缺失记 SKIP 不计 FAIL，不能假装有脚本。参数生效性核对：打开对应脚本看参数解析段，确认 `--out`、`--seed`、`--n`、`--max-repair`、`--endpoint` 等被读取；没被读取的参数写进命令属于装饰。

**反例**：在平台材料里写 `node scripts/gates-plat.mjs` 并声称过闸；引用 `--runs 27` 但脚本按默认局数跑，参数未消费。

## 三、破绽 2：数字与 evidence 记录对不上

**破绽**：报告里的存活、击杀、命中率、掉血、比值等数字，在 trace 或 verdict 记录里找不到对应值，或被四舍五入、张冠李戴到另一画像/另一种子。

**自查命令**：

```powershell
# 打开审计基线，按画像/种子核对存活、击杀、命中率、最大1s
Get-Content evidence\audit-baseline.json -Raw -Encoding UTF8 | ConvertFrom-Json |
  Select-Object -ExpandProperty rows |
  Format-Table persona, seed, time, wave, kills, accuracy, peak1s, status
# 核对塔防 verdict 数字
Get-Content evidence\td-verdict.md -Raw -Encoding UTF8
```

**判读**：报告每个关键数字都能在记录里定位到具体局；画像、种子、口径一致。对不上的数字要么回证据复核，要么删掉，不凭印象补。命中率、击杀数这类派生指标要能从局记录重算出来。

**反例**：把 veteran 150s 安到 rookie 头上；把 TD 比值 0.70 写成 0.54；把 12-01 历史样本的击杀数写到 12-04 批次结论里。

## 四、破绽 3：指纹跨机变、同参两遍分叉

**破绽**：声称规格可复现，但同参数跑两遍轨迹指纹对不上；或规格指纹在不同机器/不同版本间漂移，却被当成确定性结论。指纹分叉说明运行时藏了非确定源，其余统计量不可信。

**自查命令**：

```powershell
# verify 模式：同参两轮一致 + 换 brief 指纹不同
node scripts/runner.mjs --verify --seed 42
# 查看 verify 结论字段 sameParamsMatch / differentBriefDiffers
Get-Content evidence\page-parity.md -Raw -Encoding UTF8
```

**判读**：`sameParamsMatch` 为真、`differentBriefDiffers` 为真才算复现成立。分叉时查 RNG 注入、局间状态复位、无序遍历、时间戳读取。规格指纹 `92938d38`、`f0deefa2`、`38b97c2e` 本次复算；`35ab9509` 历史未复算，引用时注明。

**反例**：只跑一遍就写“指纹可复现”；把页面演示指纹和离线验收指纹当成同一组对照。

## 五、破绽 4：报告缺退出码或缺 verdict 结论

**破绽**：修复闭环、闸门判定只写“跑过了”，没留退出码与逐条 PASS/FAIL/SKIP；退出码 0（全过）、1（有 FAIL）、2（四轮修不动拒绝交付）三种含义被抹掉。

**自查命令**：

```powershell
# 重跑修复闭环并记录退出码
node scripts/repair-run.mjs --runs 27 --seed 42 --max-rounds 4; "exit=$LASTEXITCODE"
# 核对离线修复证据里的退出码与最终哈希
Get-Content evidence\repair-offline.md -Raw -Encoding UTF8
```

**判读**：交付判定要有 fail 数、skip 数与退出码；退出码 2 是触顶拒绝交付，不能写成“修复成功”。verdict 缺失时报告不能声称闸门验收通过。

**反例**：把四轮 ROLLED_BACK 的案例写成“四轮优化后达标”；省略退出码 2 只留“修复完成”。

## 六、破绽 5：SKIP 被算成通过

**破绽**：离线环境采不到的检查项记 SKIP，报告里把 SKIP 局数并入通过数；交付判定要求 fail=0 且 skip=0，SKIP 不计通过。

**自查命令**：

```powershell
# 跑闸门，逐条看 PASS/FAIL/SKIP 标注
node scripts/gates.mjs --trace out\trace.json
# 核对审计/塔防报告里的 SKIP 口径
Get-Content evidence\gates-audit.md, evidence\gates-td.md -Raw -Encoding UTF8
```

**判读**：每条结论标清 PASS / FAIL / SKIP；SKIP 项登记待在线复核，不计入通过。平台、弹幕无专属闸门，相关检查不得用 SKIP 凑成验收结论。

**反例**：“10 条闸门 8 PASS 2 SKIP，全部通过”；把缺字段记的 SKIP 当成字段合格。

## 七、破绽 6：分母为 0 记成 0%，未跑档位编成功率

**破绽**：编译都没过、进闸门次数为 0 时，通过率记 0%；或给未跑的模型档位、未跑的品类 brief 补一个成功率。分母为 0 应记 null。

**自查命令**：

```powershell
# 核对 bench 原始汇总的 compileSuccess / 进闸次数 / 全过次数
Get-Content evidence\model-bench-result.json -Raw -Encoding UTF8 | ConvertFrom-Json |
  Select-Object -ExpandProperty aggregate
```

**判读**：分母 0 的通过率写 null，不写 0%；未跑档位写 `not_run`，不用相邻档位外推。0.5B 本次实测编译 0/5、进闸 0、全过 0；1.5B 仅历史单次样本，同口径复测未跑。

**反例**：“闸门通过率 0%”（分母 0）；“1.5B 稳定过闸”（只有历史单轮）；TD 类 brief 未跑却引用 arena 模型结论。

## 八、破绽 7：探针通过写成闸门验收

**破绽**：把 behavior-probe / behavior-coverage 的行为断言通过，写成“品类过闸门”；平台、弹幕目前只有探针层，没有专属闸门脚本。

**自查命令**：

```powershell
# 探针与覆盖（行为层）
node scripts/behavior-probe.mjs --template examples\templates\skyline-run.html
node scripts/behavior-coverage.mjs --template examples\templates\skyline-run.html
# 确认 scripts 下无 gates-plat.mjs
Test-Path scripts\gates-plat.mjs
```

**判读**：探针是行为层快速检查，闸门是交付判定，两层结论分开写。平台材料表述停在“行为探针通过、覆盖达到基本要求”，不写验收交付。

**反例**：“skyline-run 闸门 PASS”；把 `towers≥3` 探针断言当 TD-04 闸门结论。

## 九、破绽 8：工具兜底数值记成模型产出

**破绽**：编译器 clamp 后的血量、命中率、数值被记成模型填出来的设计值；归一化、schema 校验、闸门回灌、有界修复四层兜底与模型实际产出混在一起。

**自查命令**：

```powershell
# 对照槽位实验：结构通过率 vs 全过率
Get-Content evidence\spec-scaffold-result.json -Raw -Encoding UTF8 | ConvertFrom-Json |
  Select-Object -ExpandProperty aggregate
Get-Content evidence\spec-scaffold.md -Raw -Encoding UTF8
```

**判读**：模型产出与工具兜底分层记录；clamp 是最后兜底，规格原值要在带内。模型在槽位实验里编译 5/5 但全过 0/5，说明结构靠协议、数值靠修复，不能写成模型一次达标。

**反例**：“模型调出血量 91、命中率 55%”（实为归一化/修复后值）；把回灌消错写成模型自我纠正。

## 十、破绽 9：证据文件缺失却声称已跑

**破绽**：报告引用了某份 verdict / trace / bench 记录，但 `evidence/` 里不存在该文件；或把 `out/` 临时产物当成归档证据，清理后结论无据可查。

**自查命令**：

```powershell
# 核对报告引用的证据文件是否真实存在
Get-ChildItem evidence -Recurse -File | Select-Object -ExpandProperty Name
# 检查 out 临时产物是否被写进归档引用
Get-ChildItem out -ErrorAction SilentlyContinue
```

**判读**：每条报告结论对应的归档文件存在于 `evidence/`；临时跑局产物只作中间件，不写成最终证据。引用文件名单独核对，不留“提到但找不到”的产物。

**反例**：引用 `evidence/td-verdict.md` 之外编造的 `td-final.json`；把本机 `out/trace.json` 路径写进交付材料当作归档。

## 十一、破绽 10：口径混引导致数字“看起来达标”

**破绽**：演示 18 局、验收 27 局、审计 9 局三组采样混引；页面 n=3 与 runner n=9 的汇总指标逐值对比；跨时间点、跨后端、跨机器的数字拼成一条曲线。

**自查命令**：

```powershell
# 核对 parity 报告里的局数口径与不可比项标注
Get-Content evidence\page-parity.md -Raw -Encoding UTF8
# 核对模型记录的 endpoint / 时间点 / N 值
Get-Content evidence\model-inloop-local-05b.json, evidence\model-inloop-local-15b.json -Raw
```

**判读**：局数口径、品类口径、历史与本次、页面与 runner 四组分开；汇总指标只看方向，不逐值对齐。模型结论绑定当时端点与权重，换配置需重跑。

**反例**：把页面 77.25s 与 runner 81.16s 直接比差值；把 12-01 0.5B FAIL 与 12-04 编译 0/5 合并成“0.5B 表现曲线”。

## 补充：十类破绽之间的连带关系

十类破绽不是孤立的。脚本不存在（破绽 1）往往连带证据文件缺失（破绽 9）；口径混引（破绽 10）会让数字看起来达标（破绽 2）；SKIP 凑通过（破绽 5）常和探针冒充闸门（破绽 7）一起出现；兜底数值记成模型产出（破绽 8）本质是口径错位。自查时顺着一条可疑项往下追：命令存不存在 → 参数生没生效 → 证据在不在 → 数字对不对 → 口径错没错。

单点冒充分布判据也是常见变体：只挑一颗种子、一个画像的好成绩写进结论，忽略其余局。复核时要求按画像分组、多种子看最小/均值/最大，不拿单局样本代表整体。

## 补充：证据链自查的判读标准

一条可采信结论要同时满足：命令真实存在且参数被脚本消费；证据文件在 `evidence/` 可打开；数字能重算或能定位到局记录；指纹与退出码留痕；SKIP 与分母 0 按口径标注；模型产出与工具兜底分层；局数、品类、时间点口径一致。任一条件不满足，结论先标存疑，回原始记录核对，不在报告里凑绿。

退出码判读补充：0 表示十条全过闸；1 表示有 FAIL；2 表示四轮修不动、拒绝交付。修复案例退出码 2 不能包装成成功；闸门有 FAIL 不能只报“跑过”。探针退出码任一断言不过退 1；lint 任一 FAIL 退 1。

## 补充：自查常被忽略的细节

历史指纹 `35ab9509` 本次未复算，引用时不能写成当前可复现结果；页面演示局与验收 27 局采样口径不同，汇总指标不逐值对齐；1.5B 是历史单次样本，同口径复测未跑；未接线字段改了不产生观察差异，不能作为调参证据。这些细节在报告里一旦省略，容易被读成更强结论。

模型耗时记录绑定机器档位，单轮秒数不跨机对比；bench 里 `finalErrors` 是最后一轮错误集，不代表中间轮次；槽位实验里 `copiedExample: true` 的样本要单独标记，不证明模型独立决策。复核这些细节时回到对应 json 字段，不靠 md 摘要转述。

## 十二、自查流程建议

交付前按顺序跑：脚本存在性核对 → 证据文件存在性核对 → 报告数字回 evidence 复核 → 指纹与退出码核对 → SKIP/分母/口径三类错位复查。每层发现可疑项先回原始记录核对，不直接改结论凑绿。自查命令可串成一次本地检查，失败即停。

## 补充：防造假与证据纪律的对应

防造假清单与文档纪律、评审视角互相衔接：数字与 evidence 不符（破绽 2）对应文档纪律里“每个数字带命令与出处”；口径混引（破绽 10）对应“局数/品类/历史本次分开”；兜底数值记成模型产出（破绽 8）对应“工具兜底与模型产出分层”。自查发现的问题先回证据修，不靠文字包装抹平。

评审最容易追问的点：结论是不是可复跑、证据文件能不能打开、数字能不能重算、SKIP 有没有凑通过、未跑项有没有标注。这五点正好覆盖本清单的核心破绽类型。提交前把对应证据路径、命令、退出码准备好，评委抽查时能当场指到文件。

## 十三、评审勾选清单

- [ ] 报告引用的脚本名都在 15 个真实脚本清单内，无 `gates-plat.mjs` 类虚构引用。
- [ ] 每个关键数字能在 evidence 具体文件与局记录里定位，画像/种子/口径一致。
- [ ] 复现结论有 verify 两轮一致记录，指纹分叉已排除。
- [ ] 修复与闸门结论带退出码与逐条 PASS/FAIL/SKIP。
- [ ] SKIP 未计入通过；交付判定 fail=0 且 skip=0。
- [ ] 分母 0 记 null；未跑档位标 not_run，无外推成功率。
- [ ] 探针通过未写成闸门验收；品类边界标注清楚。
- [ ] 工具兜底与模型产出分层，clamp 值未记成模型设计值。
- [ ] 引用的归档证据文件真实存在，临时产物未冒充归档。
- [ ] 局数、品类、历史/本次、页面/runner 口径未混引。

## 补充：自查命令的复用方式

把本文件第二节到第十一节的命令串成一次本地检查：先列 scripts 与 evidence 清单，再抽查 audit/td/repair/parity 记录字段，最后核对报告引用。每次交付前跑一遍，失败即停，不把存疑结论带进材料。命令基于当前 15 个脚本与 evidence 结构，脚本增删后同步更新清单。

自查不替代实跑：清单只能拦住“看起来跑过”的破绽，不能证明结论充分。补证据要靠重跑对应链路，不靠在报告里补说明。发现证据缺失时，回到对应脚本重新产出归档记录，再更新报告引用。

## 十四、边界

本清单覆盖本仓库离线可自查的造假破绽；真人试玩真实性、在线环境行为不在离线自查范围。自查命令基于当前脚本与证据结构，脚本变更后同步更新核对项。所有判据以脚本常量与 `evidence/` 实跑记录为准。
