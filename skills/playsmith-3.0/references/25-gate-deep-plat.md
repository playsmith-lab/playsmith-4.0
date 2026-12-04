# 25 · 平台跳跃探针口径（没有专属闸门）

本文件讲清平台跳跃品类在本包里的验收口径：**本地不存在 `gates-plat.mjs`，平台跳跃没有专属硬闸门脚本**；目前只有两个行为探针脚本负责跑模板、采域指标和状态覆盖。任何交付材料、README、创作手记都不得把“探针通过”写成“已过闸门验收”。

## 一、先把事实摆正

`scripts/` 目录下真实存在的脚本共 15 个：`behavior-coverage.mjs`、`behavior-probe.mjs`、`fingerprint.mjs`、`gates-audit.mjs`、`gates-td.mjs`、`gates.mjs`、`model-bench.mjs`、`mutate-gates.mjs`、`parity-check.mjs`、`repair-run.mjs`、`report.mjs`、`runner.mjs`、`skill-selftest.mjs`、`spec-lint.mjs`、`spec-scaffold.mjs`。

里面**没有** `gates-plat.mjs`。自检串跑器 `skill-selftest.mjs` 里把“平台跳跃闸门（若存在）”标成 `optional: true`：脚本文件存在才跑，不存在记 SKIP，不计入 FAIL。这是有意为之的口径，不是漏装。

平台跳跃模板是 `examples/templates/skyline-run.html`；同类只有探针覆盖的还有弹幕模板 `examples/templates/orbit-bullet.html`。arena 十条闸门在 `gates.mjs`，塔防四条在 `gates-td.mjs`，两套都不覆盖平台跳跃。

## 二、入口命令

```powershell
# 行为测试台：三个模板各跑 1800 帧、6 项域指标，18/18 才退出 0
node scripts/behavior-probe.mjs

# 探针结果落盘
node scripts/behavior-probe.mjs --out evidence/behavior-matrix.json

# 状态覆盖探针：状态格 / 转移边 / 重复率，低于 18/18 退出 1
node scripts/behavior-coverage.mjs

# 覆盖结果机器可读
node scripts/behavior-coverage.mjs --json --out evidence/behavior-coverage.json

# 自检串跑（平台闸门不存在会记 SKIP，不算 FAIL）
node scripts/skill-selftest.mjs
```

两个探针都是零 npm 依赖、不开浏览器：`node:vm` 抽取模板内联脚本，canvas / DOM 用 Proxy 桩，固定步长推进帧，结果可复跑。探针要求模板暴露 `__PS_PROBE__`；抽不到探针直接抛错，不猜通过。

## 三、行为探针 `behavior-probe.mjs` 口径

### 运行参数

- `STEPS = 1800` 帧（30 秒 @60fps）。
- `SEEDS = [1, 7]`，每颗种子跑两遍，两遍状态逐串相等才算确定性通过。
- 三个模板各自带一组断言；平台跳跃对应的是 `skyline-run.html`，标签“平台”。

### 平台跳跃六项断言

| 断言名 | 判定函数 | 判什么 | 为什么这条算可观察信号 |
| --- | --- | --- | --- |
| `x>=3400` | `s.x >= 3400` | 抵达终点 x=3400 | 横向推进走到关卡末端，不是原地跳 |
| `phase=win` | `s.phase === "win"` | 进入胜利态 | 通关状态机真的走到 win，不是只走到终点坐标 |
| `score>=100` | `s.score >= 100` | 金币与距离分生效 | 计分链路接通，击杀 / 拾取 / 距离有结算 |
| `coins>=1` | `s.coins >= 1` | 至少吃到 1 枚金币 | 拾取交互可完成，金币实体可接触 |
| `no-NaN` | `finite(s)` | 所有数值有限 | 没有 NaN / Infinity 污染状态 |
| `deterministic` | 同种子两遍 `JSON.stringify` 相等 | 同种子两次运行哈希一致 | 轨迹可复现，没有藏当前时间或无序遍历 |

`finite()` 的口径：状态对象里每个数值字段都必须 `Number.isFinite`；出现 NaN、Infinity 直接断言失败。确定性断言不看单帧数值，看同种子两遍整段状态是否逐串一致。

### 探针能证明什么、不能证明什么

**能证明**：模板在固定步长下能跑到终点、进入胜利态、计分出得来、金币捡得到、数值不爆、同种子可复现。

**不能证明**：跳跃手感好不好、缺口宽度公平不公平、死亡惩罚合不合理、有没有隐藏死路、画面和音效是否到位；也不能证明这一关对不同水平玩家都可过——探针用的是内置自动操作，不是真人试玩。

## 四、状态覆盖探针 `behavior-coverage.mjs` 口径

确定性只说“两次跑一样”，不说 NPC 真的进过不同状态。覆盖探针把模板复位后推进 1800 帧，每 10 帧采样一次，把可观察状态分桶，统计：

- `states`：不同粗状态格数量；
- `transitions`：不同状态到状态的边数量；
- `repeatRate`：`1 − states/samples`，整段跑局有多少比例是同格重复。

### 平台跳跃的分桶口径

状态格由 `cell(s)` 拼成：

```text
phase=${s.phase}|x=${Math.round(s.x/120)}|y=${Math.round(s.y/80)}|
ground=${s.onGround ? 1 : 0}|coins=${Math.min(9, s.coins)}|
score=${Math.floor(s.score/100)}
```

有限性检查 `finite(s)` 覆盖 `t、tick、x、y、coins、score` 六个字段。下限：`minStates = 18`、`minTransitions = 18`；状态数和转移边数都达标才 PASS。

### 覆盖指标怎么读

- 状态格 ≥18：跑局不是从头站到尾在同一个格子里。
- 转移边 ≥18：状态之间真的来回切，有起跳、落地、捡币、推进等转移，不是单向停滞。
- `repeatRate` 高说明大部分帧落在同一格，行为面偏薄；覆盖探针不据此判“好玩”，只报重复率。

## 五、平台跳跃规格侧的静态校验

平台跳跃目前是设计面规格（`title/genre/loop/verbs/metrics...` 这一类结构，样例见 `examples/specs/platformer-rooftop.json`），不走 arena 编译闭环。静态校验走：

```powershell
# 对 examples/specs/ 全量规格做静态字段校验
node scripts/spec-lint.mjs

# 校验指定文件
node scripts/spec-lint.mjs path/to/platformer-spec.json --json
```

`spec-lint.mjs` 对平台 / 塔防两类设计面规格只做字段存在性、类型和合法品类检查；**通过 lint 不等于过闸门**。合法品类只有 `arena` / `tower-defense` / `platformer` 三个。

## 六、常见误读与反例

| 反例 | 错在哪 | 正确口径 |
| --- | --- | --- |
| “平台跳跃已过 10 条闸门验收” | 根本没有平台闸门脚本 | 只跑了两个行为探针；写“探针通过，闸门未覆盖” |
| 去找 `scripts/gates-plat.mjs` 跑 | 文件不存在 | 用 `behavior-probe.mjs` / `behavior-coverage.mjs` |
| 探针 PASS 就写“可交付” | 探针不是交付判定闸门 | 交付判定只认对应品类闸门；平台品类目前无交付级硬闸门 |
| 把 1800 帧写成 30 秒验收局 | 帧是探针步长口径，不是玩家局时长 | 探针 1800 帧 ≈ 30s @60fps，注明是采样步长 |
| 覆盖 18 状态写成“18 个关卡” | 状态格不是关卡数 | 18 是粗状态格 / 转移边下限 |
| 用 arena 07 难度带判平台存活 | 平台没有老手存活带 | 平台只有探针域指标，难度公平性留真人试玩 |

## 七、想给平台跳跃补专属闸门，该怎么做

如果新玩法需要一条能真判的平台闸门，按 `agents/gate-designer.md` 的流程走：先定可观察判据（比如死亡次数、到达检查点序列、掉落坑位次数），再定阈值（从基线实测分布取，落在缺陷实测值之上），然后用 `mutate-gates.mjs` 做变异验证，确认退化样本真的会响。闸门脚本落地后，`skill-selftest.mjs` 里的 optional 任务才能从 SKIP 变 PASS。在那之前，不要在材料里预留“平台闸门已就绪”的说法。

## 补充：探针加载流程与读数方法

### 探针脚本怎么加载模板

两个探针的加载路径一致：读取模板 HTML，用正则抽出最后一段内联 `<script>`，在 `node:vm` 上下文里执行；`document.getElementById` 返回桩元素，桩元素的 `getContext` 返回 2d 代理桩（`createLinearGradient` / `createRadialGradient` 返回带 `addColorStop` 的渐变桩，`measureText` 返回固定宽度 10，其余属性访问返回空函数）；`performance.now()` 固定返回 0，`requestAnimationFrame` 是空函数。执行完检查 `sandbox.__PS_PROBE__` 是否暴露，抽不到探针直接抛错，不猜通过。理解这条流程后就能明白：探针验证的是模板脚本里的状态机逻辑，不是真实渲染画面；像素美观、碰撞手感、音效都不在采集范围内。

### 确定性两遍比对怎么算

`behavior-probe.mjs` 对每颗种子先 `probe.reset(seed)` 跑一遍 `step(STEPS)` 存状态，再 `reset(seed)` 跑第二遍，两遍 `JSON.stringify` 逐串相等才记 `same=true`。确定性断言不挑某一帧，而是比整段状态；两遍有任何一帧字段不同，`same` 就是 false。种子选 `[1, 7]` 两颗：一颗走早期常见分支，一颗换随机走向，两颗都复现才能说明轨迹稳定。只跑一颗种子通过，覆盖不了 RNG 分叉问题。

### 覆盖采样怎么统计

`behavior-coverage.mjs` 推进 1800 帧，每 10 帧采样一次，共 180 个样本点。每个样本按分桶函数折成粗状态格，`states` 是不同格子数，`transitions` 是相邻样本间不同格子对的数量，`repeatRate = 1 − states/samples`。下限 `minStates=18`、`minTransitions=18`，相当于至少十分之一的样本点落在不同格子、状态之间真的发生过切换。读数时不要把 18 理解成 18 个关卡或 18 种敌人，它是粗状态格下限；`repeatRate` 偏高说明大部分帧在同一格重复，行为面偏薄，但探针不据此判“好玩”。

### 三模板断言对照

| 模板 | 标签 | 域指标断言 | 确定性 |
| --- | --- | --- | --- |
| `towerline.html` | 塔防 | score>0、wave≥2、towers≥3、lives≥1、no-NaN | 同种子两遍一致 |
| `skyline-run.html` | 平台 | x≥3400、phase=win、score≥100、coins≥1、no-NaN | 同种子两遍一致 |
| `orbit-bullet.html` | 弹幕 | kills≥20、score≥300、hp≥1、enemies≤12、no-NaN | 同种子两遍一致 |

平台这条链路上，`x>=3400` 验证横向推进到终点坐标，`phase=win` 验证胜利状态机真的进入，两条分开判：走到坐标但没进胜利态，说明通关条件没接通；进了胜利态但 x 没到，说明位置判定被短路。`score>=100` 和 `coins>=1` 分别验计分链路和拾取交互，缺一条都说明对应系统没生效。

### 读失败 trace 的顺序

探针某条断言失败时，先看 `no-NaN`：状态里有没有非有限值；再看 `deterministic`：两遍是否分叉；然后按断言名找对应状态字段——`x` 不够是推进问题，`phase` 不是 win 是通关条件问题，`coins=0` 是拾取问题。探针结果落盘后，域指标都在 `metrics` 字段里，直接对字段值，不要凭控制台印象判断。

### 平台规格侧能校验到哪一步

`examples/specs/platformer-rooftop.json` 这类设计面规格，`spec-lint.mjs` 只查标题、品类、循环描述、动作集、指标字段的存在与类型；它不跑局、不验证跳跃可行性、不检查缺口宽度是否公平。平台跳跃的可玩性结论目前只能靠真人试玩，材料里不要写“平台关卡经自动化验收可通关”。

## 补充：平台跳跃验收的常见疑问

第一个疑问是“既然没有闸门，平台模板跑探针通过到底说明什么”。它说明在固定步长、固定种子、内置自动操作下，角色能从起点推进到终点坐标，状态机能进入胜利态，计分与拾取链路接通，数值不爆，同种子两遍轨迹一致。它不说明关卡对真人公平，不说明跳跃间隙宽度合理，不说明死亡惩罚合适，也不说明隐藏路线或死角已经被探索过。写材料时把这两层分开：探针证据归探针证据，可玩性结论留真人试玩。

第二个疑问是“能不能拿 arena 十条闸门里的存活、命中率判平台”。不能。arena 闸门面向射击对抗状态机，命中率、集火、承伤爆发这些概念在平台跳跃里没有对应字段；平台的核心信号是横向位移、落地状态、金币拾取、胜利相位。强行套用会把不适用的阈值写成结论，属于品类错配。平台侧目前能算的只有探针域指标和状态覆盖，难度公平性没有自动化判据。

第三个疑问是“状态覆盖 18 格够不够说明关卡丰富”。不够。18 是下限，用来排除从头站到尾的空转模板；状态格数多也不代表关卡设计好，只说明角色在推进过程中进过不同的站位、高低、地面与拾取状态。读覆盖结果时配合 `repeatRate`：重复率高说明大部分帧落在同一格，行为面薄；重复率低说明状态切换频繁，但切换是否有意义，仍要看探针域指标和真人观感。

第四个疑问是“平台规格改动后要重跑什么”。规格或模板脚本改了，先跑 `behavior-probe.mjs` 核对域指标与确定性，再跑 `behavior-coverage.mjs` 核对状态覆盖；静态字段变更过一遍 `spec-lint.mjs`。不要只在旧探针结果上补一局，也不要把探针通过写进交付闸门清单。如果后续要给平台补专属闸门，按闸门设计流程先定可观察判据（死亡次数、检查点序列、掉落坑位次数等），阈值从基线实测分布取，再用变异注入验证退化样本真的会响。

第五个疑问是“弹幕模板为什么口径和平台一样”。弹幕 `orbit-bullet.html` 同样只有探针覆盖，没有专属闸门；探针断言是击杀数、分数、剩余生命、敌人数量受控。写品类边界说明时，平台与弹幕要并列陈述，不要只提平台漏了闸门、把弹幕写成已验收。三个模板的探针结果放在同一份 `behavior-matrix.json` 里，引用时按模板名取对应行。

## 八、评审勾选清单

- [ ] 材料里明确写了“平台跳跃无专属闸门，只有行为探针”。
- [ ] 引用平台结果时标注来源是 `behavior-probe.mjs` 还是 `behavior-coverage.mjs`。
- [ ] 探针六项断言（含 `no-NaN`、`deterministic`）都有证据行，不是口头说“通过”。
- [ ] 覆盖指标状态格 / 转移边 / 重复率三项读全。
- [ ] 没有把探针 PASS 包装成交付判定或难度公平结论。
- [ ] 静态 lint 通过与闸门通过分开表述。
- [ ] 提到弹幕模板时口径一致：同样只有探针，没有专属闸门。
