# 31 · 没有 CI 时的本地等价门禁

本包没有接 GitHub Actions 或任何云端 CI；整套验收在本地用一串零依赖 Node 脚本串起来，退出码即结论，失败即停。本文件给出脚本清单、推荐执行顺序、每一步看什么、哪一步失败就不要再往下走。本地门禁的目标不是“跑完全部脚本”，而是让每一层问题在对应层被拦住，不把坏规格带进下一层。

## 一、脚本清单（15 个，按层分组）

| 层 | 脚本 | 作用 | 退出码口径 |
| --- | --- | --- | --- |
| 静态 | `spec-lint.mjs` | 规格字段 / 类型 / 量纲带静态校验 | 全 PASS 0，任一 FAIL 1 |
| 编译 | `fingerprint.mjs` | 编译规格并算 8 位指纹，可对照 verify | 可计算 0，编译失败 / 不一致 1 |
| 试玩 | `runner.mjs` | 三画像 × 九种子 27 局，写 trace 并调子进程出 verdict | 闸门有 FAIL 或 verify 不过 1，否则 0 |
| 闸门 | `gates.mjs` | arena 十条逐项判定 | 有 FAIL 1，否则 0 |
| 审计 | `gates-audit.mjs` | A01–A04 结构性判据 | 任一 FAIL 1，全 PASS 0 |
| 塔防 | `gates-td.mjs` | TD-01～TD-04 专属判据 | 全 PASS 0，任一 FAIL / SKIP 1 |
| 探针 | `behavior-probe.mjs` | 三模板域指标 + 确定性 | 全过 0，否则 1 |
| 探针 | `behavior-coverage.mjs` | 状态格 / 转移边覆盖 | 全达标 0，否则 1 |
| 变异 | `mutate-gates.mjs` | 定向变异注入，验证闸门抓不抓得住退化 | 按捕获率阈值出结论 |
| 对照 | `parity-check.mjs` | 页面那一跑 vs runner 那一跑对照 | 结论一致 0，异常 / 不一致 1 |
| 修复 | `repair-run.mjs` | 有界修复闭环，最多 4 轮 | 10/10 过闸 0，四轮修不动 2 |
| 汇总 | `report.mjs` | 只读既有产物汇总 Markdown 报告 | 汇总成功 0，致命读取 / 解析错误 1 |
| 槽位 | `spec-scaffold.mjs` | 小模型槽位填空协议实测 | 有全过样本 0，否则 1 |
| 实测 | `model-bench.mjs` | 小模型批量实测 | 按报告口径，`--selftest` 只证链路可用 |
| 串跑 | `skill-selftest.mjs` | 自检串跑器，包起前几项 | 全 PASS 0，任一 FAIL 1；组件不存在记 SKIP |

## 二、推荐执行顺序（失败即停）

### 第 1 步：静态规格校验

```powershell
node scripts/spec-lint.mjs
node scripts/spec-lint.mjs path/to/spec.json --json
```

先查字段存在、类型、量纲带。这一层不过，说明规格结构有问题，回到 Spec 段修；不要进编译和试玩，跑了也是浪费。静态层能拦住缺 `genre`、类型错、数值越界、引用未定义敌人类型这类硬错误。

### 第 2 步：编译与指纹

```powershell
node scripts/fingerprint.mjs --spec path/to/spec.json
node scripts/fingerprint.mjs --spec path/to/spec.json --verify verify.json --json
```

编译失败说明规格过不了状态机；指纹与历史记录不一致，先确认是不是规格真的变了，不要直接沿用旧结论。

### 第 3 步：离线试玩 27 局

```powershell
node scripts/runner.mjs --runs 27 --seed 42 --out out/
```

这一步写 `trace.json`，随后调子进程 `gates.mjs` 出 `verdict.md`。局数不齐、出现 `time=0`、异常局，先看 trace 里的 errors 和 softlock，不要急着判闸门分数。

### 第 4 步：arena 十条闸门

```powershell
node scripts/gates.mjs --trace out/trace.json --out out/verdict.md
```

有 FAIL 进修复段；SKIP 先判断是离线通道限制还是真没跑，不许把 SKIP 包装成 PASS。

### 第 5 步：审计层四条

```powershell
node scripts/gates-audit.mjs --selftest
node scripts/gates-audit.mjs --brief "..." --json evidence/audit.json
```

补十条主闸门看不见的退化：种子锁死、画像同源、承伤归零、击杀密度抽空。审计 FAIL 同样要回到规格或运行时接线处理。

### 第 6 步：塔防四条（仅塔防品类）

```powershell
node scripts/gates-td.mjs --template examples/templates/towerline.html --out evidence/td-verdict.md
```

arena 规格不要跑这一步；塔防规格也不要拿 arena 十条冒充验收。

### 第 7 步：行为探针（平台 / 弹幕 / 模板）

```powershell
node scripts/behavior-probe.mjs --out evidence/behavior-matrix.json
node scripts/behavior-coverage.mjs --json --out evidence/behavior-coverage.json
```

探针通过不等于闸门通过；平台跳跃和弹幕没有专属闸门，这一步只出域指标和覆盖证据。

### 第 8 步：变异验证（改闸门或改运行时后）

```powershell
node scripts/mutate-gates.mjs
```

对照 `evidence/mutation-report.json`：23 个变异体（S01–S20 + R01–R03），被拦下 12 个、幸存 11 个，FAIL 捕获率 52.2%，阈值 50%。新增或收紧闸门后要重跑变异，确认退化样本真的会响。

### 第 9 步：页面 / 离线对照

```powershell
node scripts/parity-check.mjs --out evidence/page-parity.md
```

核对页面内嵌报告与 runner 复跑的 spec hash 与可比闸门结论；不可比项单列。

### 第 10 步：汇总报告

```powershell
node scripts/report.mjs --out report.md
```

只读 `verify.json`、`trace.json`、`verdict.md`、`evidence/audit-baseline.json`、`evidence/td-verdict.json`、`evidence/mutation-report.json`；缺文件如实标注，不补跑、不估算。

### 一键串跑

```powershell
node scripts/skill-selftest.mjs
```

串跑：`gates.mjs --selftest`、`gates-audit.mjs --selftest`、`gates-td.mjs`、平台闸门（若存在，不存在记 SKIP）、`spec-lint.mjs` 全量示例。注意它是自检子集，不替代完整 27 局验收。

## 三、失败即停规则

- 上一层退出码非 0，不进下一层。静态层 FAIL 不要跑试玩；试玩异常不要判闸门；闸门 FAIL 不要出汇总报告。
- `repair-run.mjs` 退出码 2 表示四轮修不动，拒绝交付；不要把退出码 2 的结果包装成“基本通过”。
- SKIP 不是失败也不是通过：证据不全时不能判交付，先补 trace 通道再重跑。
- 变异捕获率低于阈值不算门禁通过；幸存变异体要逐条读，区分“闸门漏判”和“字段未接线”。

## 四、本地门禁与云端 CI 的对应关系

| CI 概念 | 本包本地等价物 |
| --- | --- |
| lint job | `spec-lint.mjs` |
| build / compile job | `fingerprint.mjs` 编译 + `runner.mjs` 首屏跑通 |
| test job | `runner.mjs` 27 局 + `gates.mjs` |
| integration / e2e | `behavior-probe.mjs` + `behavior-coverage.mjs` |
| mutation test | `mutate-gates.mjs` + `mutation-report.json` |
| regression / parity | `parity-check.mjs` + `runner.mjs --verify` |
| release gate | `report.mjs` 汇总 + 交付判定（fail=0 且 skip=0） |

## 五、常见反例

| 反例 | 错在哪 | 正确做法 |
| --- | --- | --- |
| 跳过 lint 直接跑 27 局 | 结构问题在试玩层表现成随机崩溃 | 先静态校验，失败回 Spec 段 |
| 探针 PASS 就报验收通过 | 探针不是交付闸门 | 按品类走对应闸门；平台 / 弹幕如实标注无闸门 |
| 变异跑了但只看总数 | 幸存样本可能是漏判 | 逐条读幸存变异体，核对 A01–A04 补位 |
| 报告缺文件还写全绿 | 缺证据被算成通过 | `report.mjs` 缺文件清单保留，SKIP 不计通过 |
| 改完阈值不重跑变异 | 闸门可能变松 | 阈值改动后重跑 `mutate-gates.mjs` |
| 用 `--selftest` 结果当模型成绩 | 自检只证链路可用 | 模型成绩看 `model-bench.mjs` 实测口径 |

## 补充：各层为什么不能跳过

### 静态层先于编译

规格结构错误（缺字段、类型错、品类非法）在静态层最便宜：不用跑局就能拦下。进到试玩层，同类错误表现成异常局、空场、崩溃，排查成本高得多。静态层 FAIL 时回到 Spec 段修，不要在 runner 输出里找补救参数。

### 编译先于试玩

`fingerprint.mjs` 编译通过才说明规格进入了确定性状态机；编译失败的规格跑不出有效轨迹，27 局数据没有判读意义。这一层同时产出规格指纹，作为后续 trace、报告、parity 对照的锚点。

### 试玩先于闸门

闸门只认 trace 统计量。局数不齐、异常局未记录、字段缺失，闸门只能写 SKIP；证据不全不能判交付。试玩段先保证 27 局全部出记录，再进判分。

### 主闸门先于审计

十条主闸门判“这一局合不合格”，审计四条判“这局还是不是原来那个游戏”。主闸门 FAIL 先修运行与数值；主闸门全绿但审计 FAIL（种子锁死、画像同源、承伤归零、击杀抽空），再查结构性退化。顺序反了会把两类问题混在一张修复清单里，无法归因。

### 变异验证在改判据之后

新增或收紧闸门、改动运行时状态机之后，必须重跑变异测试，确认旧退化样本仍被抓住、新样本真的会响。只跑自检样例不能证明闸门有捕捉力。

## 补充：产物证据地图

| 产物 | 产出脚本 | 被谁消费 |
| --- | --- | --- |
| `trace.json` | `runner.mjs` | `gates.mjs`、`report.mjs` |
| `verdict.md` | `gates.mjs` | `report.mjs`、交付报告 |
| `verify.json` | `runner.mjs --verify` | `fingerprint.mjs --verify`、`report.mjs` |
| `evidence/audit-baseline.json` | `gates-audit.mjs` | `report.mjs` |
| `evidence/td-verdict.json/.md` | `gates-td.mjs` | `report.mjs` |
| `evidence/mutation-report.json` | `mutate-gates.mjs` | `report.mjs`、闸门设计复盘 |
| `evidence/behavior-matrix.json` | `behavior-probe.mjs` | 探针复盘 |
| `evidence/behavior-coverage.json` | `behavior-coverage.mjs` | 覆盖复盘 |
| `evidence/page-parity.md` | `parity-check.mjs` | 同源对照 |
| `repair-trace.json` / `repair-log.md` | `repair-run.mjs` | 修复账本复核 |

`report.mjs` 只读这些既有产物，不重跑、不补数字；缺哪个文件就在报告缺文件清单里标哪个，不估算填位。

## 补充：失败即停决策表

| 上层结果 | 下层动作 | 不许做的事 |
| --- | --- | --- |
| lint FAIL | 回 Spec 段修字段 | 跳过 lint 直接跑 27 局 |
| 编译 FAIL | 修结构 / 量纲 | 手改 trace 补 spec 节点 |
| 试玩有异常局 | 先修复现性与异常 | 拿剩余局判闸门分数 |
| 闸门 FAIL | 进有界修复段 | 改阈值、删失败种子、加无敌 |
| 审计 FAIL | 查结构退化 / 未接线字段 | 用主闸门 PASS 覆盖审计结论 |
| 变异捕获率不足 | 复盘幸存变异体 | 降低阈值凑达标 |
| 四轮修复不动 | 拒绝交付，留矛盾记录 | 硬交未过闸版本 |

## 补充：一次完整本地门禁的走法

以一份新 arena 规格为例：先 `spec-lint.mjs` 过字段；`fingerprint.mjs` 出指纹；`runner.mjs --runs 27 --seed 42 --out out/` 出 trace 与 verdict；`gates-audit.mjs` 跑四条审计；`behavior-probe.mjs` 与 `behavior-coverage.mjs` 出模板探针；改过闸门就跑 `mutate-gates.mjs`；`parity-check.mjs` 对照页面；最后 `report.mjs --out report.md` 汇总。任一层退出码非 0 就停在该层，修完从该层重跑，不跳层补结论。

## 补充：本地门禁的纪律要点

本地门禁替代 CI 的核心不是把脚本堆在一起跑，而是每一层有明确的输入、输出和退出码，失败即停。静态层不过不进编译，编译不过不进试玩，试玩不齐不判闸门，闸门 FAIL 不进汇总。跳层跑出来的结论无法归因：一个空场崩溃在试玩层表现成异常局，在闸门层表现成 SKIP，在报告层表现成证据不全；逐层拦截才能把问题定位回对应段落。

退出码是层与层之间的交接信号。gates 脚本有 FAIL 退 1，全 PASS 退 0；repair-run 四轮修不动退 2；探针与覆盖脚本任一断言不过退 1；lint 任一 FAIL 退 1。串跑器 `skill-selftest.mjs` 把各任务退出码汇总，组件不存在记 SKIP 不计 FAIL。写本地门禁脚本时，上层退出码非零就停止后续步骤，不要把失败结果继续往下传。

证据产物只读复用。`report.mjs` 不重跑试玩、不补数字，缺文件如实标注；闸门脚本不修改 trace；修复脚本只动规格参数，不改判据阈值。这条纪律保证每一份结论都能回溯到原始产物，而不是被后处理美化过。门禁跑出来的失败项要保留在证据里，包括回滚轮次和未过闸门的数值差距，不能清理成全绿记录。

## 补充：没有 CI 时容易丢的检查

第一类是变异验证。改了闸门阈值或运行时行为后，容易只跑自检样例确认当前规格全绿，忘记旧退化样本是否还被抓住。必须重跑 `mutate-gates.mjs`，对照变异报告：23 个变异体（S01–S20 加 R01–R03），拦下 12 个、幸存 11 个，FAIL 捕获率 52.2%，阈值 50%。幸存样本逐条读，区分闸门漏判与字段未接线。

第二类是同源对照。离线运行时加载的是 vendor 镜像，页面那一跑与 runner 那一跑是否同一套状态机，靠 `parity-check.mjs` 核对。改完运行时或 vendor 后要重跑对照，确认可比闸门结论一致、规格指纹相同；不可比项单列，不粉饰成一致。

第三类是模型实测口径。`--selftest` 只证明链路可用，不算模型成绩；模型成绩必须来自带端点、权重、量化、brief、N 次尝试的实测记录。没跑的档位写 `not_run`，不用相邻档位外推，也不把自检 27 局当成任何模型的实测表现。

## 补充：门禁与修复段的衔接

闸门 FAIL 进入有界修复，修复后必须回到试玩层全量重跑，不只看目标局。修复闭环的纪律：一次只动一个参数族，幅度守有界区间，分数不升就回滚，最多四轮；不改 gates 判据、不删失败种子、不放宽阈值。四轮修不动按拒绝交付处理，残留矛盾写进报告。门禁段要能识别修复退出码 2，不把它当成普通失败重试。

## 补充：串跑器的组织方式

本地门禁最省事的落地是把各段命令写成一个顺序脚本，失败即停：先 lint，再 compile/runner，再 gates 与 audit，再 td 与探针、覆盖、变异、parity，最后 report。每段命令退出码非零就停住并打印当前段名称，避免把失败产物带进下一段。自检串跑器 `skill-selftest.mjs` 已内置任务清单与 SKIP 口径，日常改动后先跑它做快速回归；完整验收再跑全量命令清单。

门禁产物按段落目录：trace、闸门结论、审计结论、塔防结论、探针与覆盖、变异报告、对照结论、汇总报告分开放，不混写。报告脚本只汇总已有产物，缺哪段如实标注哪段未跑。手工维护这份命令顺序时，把脚本文件名与职责对照写进注释，换机器或换人复现能照着顺序跑。

## 六、评审勾选清单

- [ ] 静态、编译、试玩、闸门、审计、探针、变异、对照、汇总顺序清晰。
- [ ] 每步退出码口径记录在案，失败即停。
- [ ] 塔防 / arena / 平台弹幕品类对应脚本没混用。
- [ ] SKIP 项有补通道计划，没被算进通过数。
- [ ] 变异报告数字与 `evidence/mutation-report.json` 一致（23 变异体、12 拦下、11 幸存、52.2%）。
- [ ] 汇总报告里每个数字都能指到对应证据文件。
