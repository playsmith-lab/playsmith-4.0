# 测试分层（testing-strategy）

本文件把本包测试按层次拆开：静态 lint、编译、跑局、闸门、变异、导出。每层有明确输入、命令、通过线与失败处置；下层不过不进上层。分层的目的是让失败可定位：一个错误在最靠近根因的那一层被拦下，而不是堆到交付报告里才暴露。

## 一、测试分层总表

| 层 | 职责 | 主要脚本 | 通过线 | 失败处置 |
| --- | --- | --- | --- | --- |
| 静态 lint | 字段存在、类型、量纲带、合法 genre | `spec-lint.mjs` | 无 FAIL | 修结构与数值量级，不进编译 |
| 编译 | 规格可编译成运行时可消费对象 | `spec-scaffold.mjs`、runner 编译段 | 编译成功、specHash 稳定 | 回规格修结构 |
| 跑局 | 确定性跑局，出 trace 与统计 | `runner.mjs` | 27 局齐全、time>0、无 error、无软锁 | 查状态复位与非确定源 |
| 闸门 | 逐项 PASS/FAIL/SKIP 判定 | `gates.mjs`、`gates-td.mjs`、`gates-audit.mjs` | 交付判定 fail=0 且 skip=0 | 按 FAIL 类型进有界修复 |
| 变异 | 闸门对退化样本的捕获灵敏度 | `mutate-gates.mjs` | 捕获率 ≥50% | 幸存变异体逐条归类 |
| 导出 | 单文件 HTML 断网可运行、指纹对齐 | `report.mjs`、`parity-check.mjs`、导出件 | 可独立打开、同源哈希一致 | 查 vendor 镜像与打包 |

另有行为探针与覆盖作为品类行为层补充：`behavior-probe.mjs`、`behavior-coverage.mjs`；自检串跑 `skill-selftest.mjs`；指纹核对 `fingerprint.mjs`；模型实测 `model-bench.mjs`。

## 二、第一层：静态 lint

命令：

```powershell
node scripts/spec-lint.mjs --spec out/spec.json
```

检查项：必填块存在、字段类型正确、量纲带合法、genre 属于 arena/tower-defense/platformer。量纲带覆盖 meta（duration 30–300、power 0–1）、player（hp 1–999、speed 60–620、radius 5–40、iframe 0–3、armor 0–999）、weapon（damage 1–40、rate 1–24、speed 100–2000、spread 0–90、count 1–12、pierce 0–12、life 0.1–5）、enemy（hp 1–9999、speed 30–300、radius 5–60、dmg 0–100、xp 0–999）。

lint FAIL 先修结构：类型错优先于数值错；缺必填块先补块；越界值回填到带内。lint 不过不进编译，避免把结构问题带到运行时才报。

## 三、第二层：编译

槽位回填用 `spec-scaffold.mjs`：模型填十个带值，脚本按协议回填骨架。编译段由 runner 与加载器完成：`compile()` 把规格编成运行时对象，`specHash()` 出 8 位十六进制指纹。编译成功的标志是对象可被 `runGame()` 消费，且同规格同参指纹稳定。

编译失败常见原因：引用未定义敌人类型、类型错（对象给了数值字段）、必填块整块缺失、specVersion 不符。编译层不判断数值好不好玩，只判断结构能不能跑。

## 四、第三层：跑局

命令：

```powershell
node scripts/runner.mjs --runs 27 --seed 42 --out out/
```

27 局 = 三画像 rookie/veteran/chaos × 九种子（11, 42, 77, 104, 135, 166, 197, 228, 259，baseSeed 42）。跑局层要求：局记录齐全、每局 time>0、errors[] 为空、无软锁、同画像同种子指纹可复现。

跑局失败归因：time=0 多半是波次未排或敌人表空；errors[] 非空是引用或类型问题；软锁是波次不推进或状态卡住；指纹分叉是非确定源或局间状态残留。跑局层先保证确定性与完整性，再谈闸门判定。

## 五、第四层：闸门

命令：

```powershell
node scripts/gates.mjs --trace out/trace.json
node scripts/gates-td.mjs --template examples/templates/towerline.html
node scripts/gates-audit.mjs --trace out/trace.json
```

arena 十条闸门：01 编译通过、02 首屏非空、03 无 error、04 有击杀、05 无软锁、06 指纹一致、07 难度带内、08 击杀密度、09 命中率带内、10 爆发公平。塔防四条 TD-01～TD-04。审计四条 A01～A04。缺字段记 SKIP，SKIP 不计通过；交付判定 fail=0 且 skip=0。

闸门 FAIL 按类型分派修法（见 `36-spec-repair-playbook.md`）；有界修复后回到跑局层全量重跑，不只看目标局。阈值以脚本常量为准，测试过程中不改阈值。

## 六、第五层：变异

命令：

```powershell
node scripts/mutate-gates.mjs
```

变异体共 23 个：S01–S20 + R01–R03。基线 9 局全 PASS：老手均值 133s、命中率 51.9%、最大 1s 掉血 27、最短 61.27s。本次拦下 12、幸存 11，FAIL 捕获率 52.2%，阈值 50%。

变异测试验证闸门灵敏度：把规格或运行时改坏一点，看闸门能不能抓住。幸存变异体逐条读，区分闸门漏判与字段未接线；未接线字段被改动不触发 FAIL 是预期，不算测试失败。报告以 `evidence/mutation-report.json` 为准，口径是 23 个变异体，不要写成 20 个。

## 七、第六层：导出与同源对照

命令：

```powershell
node scripts/parity-check.mjs
node scripts/report.mjs --trace out/trace.json
```

导出层检查：单文件 HTML 断网双击可运行；页面与 runner 同源，规格哈希一致；可比闸门结论一致；不可比项单列。parity 对照内置 final 规格 `92938d38`：页面与 runner 在可比闸门全 PASS，spec hash 相同；页面三画像差异、新手保护等在 runner 无对应闸门，标不可比。

导出件打包用 vendor 镜像；镜像只读，改运行时要同步镜像并重跑对照。导出报告只汇总已有产物，缺段如实标注，不补跑数字。

## 八、测试顺序与失败即停

本地串跑顺序：lint → 编译/跑局 → gates/audit/td → 探针/覆盖 → 变异 → parity/导出 → report。每层退出码非零即停，失败产物不进下一层。自检串跑 `skill-selftest.mjs` 做快速回归；完整验收再跑全量命令清单。

模型实测是独立一层：`model-bench.mjs` 带端点、权重、量化、brief、N 值记录；`--selftest` 只证明链路可用，不算模型成绩。未跑档位写 `not_run`。

## 补充：分层失败的定位价值

分层测试的核心价值是失败可定位。静态层拦下结构错，编译层拦下不可消费对象，跑局层拦下确定性与完整性问题，闸门层拦下平衡与判据问题，变异层拦下闸门灵敏度不足，导出层拦下打包与同源问题。错误在哪一层被拦下，根因就靠近哪一层；跳过层直接跑全量，失败会混在一起，归因困难。

每一层都有明确输入与退出码：lint 任一 FAIL 退 1；编译失败回规格修；跑局异常局先修链路；闸门 FAIL 进修复闭环；变异捕获率低于阈值补判据；导出件不可运行查打包。上层退出码非零即停，不把失败产物传给下一层。

## 补充：静态层与编译层的衔接

静态 lint 查字段存在、类型、量纲带、合法 genre；编译把规格编成运行时可消费对象。lint 全过不代表编译必过：引用未定义类型、必填块结构错位这类问题可能在编译段才暴露。编译成功的标志是对象可被 `runGame()` 消费，且同规格同参指纹稳定。

编译失败常见原因：敌人表与波次引用对不上、类型错（对象填给数值字段）、必填块整块缺失、specVersion 不符。编译层不判断数值好不好玩，只判断结构能不能跑。编译通过后才进入跑局网格。

## 补充：跑局层的完整性与确定性

跑局 27 局 = 三画像 × 九种子。完整性要求局记录齐全、每局 time>0、errors[] 为空；确定性要求同画像同种子指纹可复现。time=0 多半波次未排或敌人表空；errors 非空是引用或类型问题；软锁是波次不推进或状态卡住；指纹分叉是非确定源或局间状态残留。

跑局层先保证确定性与完整性，再谈闸门判定。指纹不一致时其余统计量不可复现，先修确定性。跑局记录是闸门、审计、看板的取数来源；局记录不齐，后续结论都不成立。

## 补充：变异层与导出层的细节

变异层把规格或运行时改坏一点，看闸门能不能抓住。23 变异体（S01–S20 + R01–R03），拦下 12、幸存 11，捕获率 52.2%，阈值 50%。幸存体区分闸门漏判与字段未接线；未接线字段被改动不触发 FAIL 属预期。报告以 `evidence/mutation-report.json` 为准。

导出层检查单文件 HTML 断网可运行、页面与 runner 同源、规格哈希一致、可比闸门结论一致。parity 对照内置 final `92938d38`；不可比项单列，不粉饰成一致。vendor 镜像只读，改运行时要同步镜像并重跑对照。报告只汇总已有产物，缺段如实标注。

## 九、反例

- 反例一：跳过 lint 直接跑局，结构错堆到运行时报错。
- 反例二：闸门 FAIL 后改阈值让它变绿。判据不许动。
- 反例三：变异幸存就笼统写“测试不足”。先归类漏判与未接线。
- 反例四：把探针通过写成闸门验收。品类层级不同。
- 反例五：导出后不做 parity 对照，假设页面与离线同源。
- 反例六：用 `--selftest` 结果当模型实测成绩。

## 十、评审勾选清单

- [ ] 六层测试各有命令、通过线与失败处置记录。
- [ ] 跑局 27 局齐全，无 time=0、无 error、无软锁、指纹可复现。
- [ ] 闸门交付判定 fail=0 且 skip=0，SKIP 未算通过。
- [ ] 变异捕获率 ≥50%，23 变异体口径正确，幸存逐条归类。
- [ ] 导出件断网可运行，parity 同源哈希一致，不可比项已标注。
- [ ] 失败即停，下层不复用上层失败产物。

## 补充：各层命令与产物

静态层：`node scripts/spec-lint.mjs --spec out/spec.json`，产物是 lint 错误清单。编译层：`node scripts/spec-scaffold.mjs` 回填槽位，runner 编译段出 specHash。跑局层：`node scripts/runner.mjs --runs 27 --seed 42 --out out/`，产物 trace.json 与局记录。闸门层：`node scripts/gates.mjs --trace out/trace.json`、`node scripts/gates-td.mjs --template examples/templates/towerline.html`、`node scripts/gates-audit.mjs --trace out/trace.json`。

变异层：`node scripts/mutate-gates.mjs`，产物 mutation-report。导出层：`node scripts/parity-check.mjs`、`node scripts/report.mjs --trace out/trace.json`。自检串跑 `node scripts/skill-selftest.mjs` 做快速回归；模型实测 `node scripts/model-bench.mjs` 独立成层。

## 补充：分层通过线与失败处置

静态层通过线：无 FAIL；失败修结构与数值量级。编译层通过线：编译成功、specHash 稳定；失败回规格修结构。跑局层通过线：27 局齐全、time>0、无 error、无软锁、指纹可复现；失败查状态复位与非确定源。闸门层通过线：fail=0 且 skip=0；失败按类型进有界修复。

变异层通过线：捕获率 ≥50%；幸存体逐条归类。导出层通过线：断网可运行、同源哈希一致、不可比项标注。每层退出码非零即停，失败产物不传下层。SKIP 不计通过；缺字段记 SKIP，交付判定要求 fail=0 且 skip=0。

## 补充：模型实测层的位置

模型实测是独立层，不混进离线闸门。`--selftest` 只证明链路可用，不算模型成绩；模型成绩来自带端点、权重、量化、brief、N 值的实测记录。未跑档位写 not_run，不用相邻档位外推。模型产出经编译、跑局、闸门链路验证，工具兜底四层（归一化、schema 校验、闸门回灌、有界修复）与模型产出分开记。

## 补充：测试分层与本包脚本对应

静态 lint 对应 `spec-lint.mjs`；编译对应 `spec-scaffold.mjs` 与 runner 编译段；跑局对应 `runner.mjs`；闸门对应 `gates.mjs`、`gates-td.mjs`、`gates-audit.mjs`；变异对应 `mutate-gates.mjs`；导出对应 `parity-check.mjs`、`report.mjs`。探针 `behavior-probe.mjs`、覆盖 `behavior-coverage.mjs` 是品类行为层补充；指纹 `fingerprint.mjs` 复现核对；自检 `skill-selftest.mjs` 串跑回归；模型 `model-bench.mjs` 独立层。

15 个脚本零 npm 依赖，Node ≥18。本地无 `gates-plat.mjs`，平台闸门任务在自检里标 optional，缺失记 SKIP 不计 FAIL。测试分层不新增脚本，只把现有脚本按职责归层。

## 补充：失败即停与产物归档

本地串跑顺序：lint → 编译/跑局 → gates/audit/td → 探针/覆盖 → 变异 → parity/导出 → report。每层退出码非零即停，失败产物不传下层。证据按段落目录归档：trace、闸门结论、审计结论、塔防结论、探针覆盖、变异报告、对照结论、汇总报告分开。

报告只汇总已有产物，缺段如实标注，不补跑数字。模型实测未通不影响离线闸门结论，两段证据分开呈现。测试结论以本包实跑记录为准，跨环境、跨模型数字不混引。

## 补充：分层测试常见疑问

问：为什么不能跳过 lint 直接跑局？答：结构错堆到运行时才报，归因困难；静态层拦下结构与量级问题。问：SKIP 算不算通过？答：不算，交付判定要求 fail=0 且 skip=0。问：变异幸存就是测试失败吗？答：先区分闸门漏判与字段未接线，未接线字段改动不触发 FAIL 属预期。问：探针通过等于闸门验收吗？答：不等于，两层分层。

问：模型实测属于哪一层？答：独立层，`--selftest` 只证明链路可用，不算模型成绩。问：导出层查什么？答：断网可运行、同源哈希一致、可比闸门一致、不可比项标注。问：失败产物能不能传给下层？答：不能，退出码非零即停。

## 补充：分层测试归档约定

每层产物按段落目录归档：lint 错误清单、trace 与局记录、闸门与审计结论、塔防结论、探针覆盖、变异报告、对照结论、汇总报告。报告脚本只汇总已有产物，缺段如实标注，不补跑数字。失败即停：上层退出码非零不传下层，避免失败产物污染后续结论。

模型实测独立归档，绑定端点、权重、量化、brief、N 值、机器；`--selftest` 结果不算模型成绩。离线闸门结论与模型实测结论分开呈现，两段证据不混引。

## 十一、边界

本测试分层覆盖离线可自动化部分；在线真人试玩、浏览器端长期稳定性、跨浏览器兼容不在离线层。模型实测结论绑定当时端点与权重，换配置需重跑。平台与弹幕目前只有探针层，无专属闸门层。
