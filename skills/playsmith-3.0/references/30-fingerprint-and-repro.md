# 30 · 指纹机制与跨机复现

本文件讲两类指纹：规格指纹 `specHash`（8 位十六进制）和单局轨迹指纹 `hash`。它们怎么算出来、什么情况下会变、跨机复现要守住哪些条件，以及本机留存的指纹案例。复现性是自动修复可回滚、回归测试有意义、评审证据可核对的前提；指纹对不上，后面所有闸门结论都要挂起。

## 一、两类指纹分清

| 指纹 | 取值对象 | 计算入口 | 变了说明什么 |
| --- | --- | --- | --- |
| `specHash` | 编译后的规格（结构 + 数值） | `compile(raw)` 后交 `specHash(spec)` | 规格字段、clamp 结果或 brief 解析变了 |
| 单局 `hash` | 一局状态机轨迹（画像 + 种子 + 规格 + 全部状态转移） | `runGame(...)` 返回值里的 `hash` | 规格 / 画像 / 种子 / 状态机任一不同，或运行时藏了非确定状态 |

trace 顶层记 `specHash`；每局记录里记 `persona / seed / hash`。复现键是 `` `${persona}|${seed}|${hash}` ``。

## 二、指纹相关命令

```powershell
# 离线完整跑 27 局并出 verdict
node scripts/runner.mjs --runs 27 --seed 42 --out out/

# 复现核对：第一轮同参、第二轮同参复跑、第三轮换 brief
node scripts/runner.mjs --verify --seed 42 --runs 27 --out out/

# 对一份规格 JSON 单独算指纹
node scripts/fingerprint.mjs --spec path/to/spec.json

# 与 verify.json 里的 specHashA 对照：一致退 0，不一致退 1
node scripts/fingerprint.mjs --spec path/to/spec.json --verify verify.json --json
```

`fingerprint.mjs` 口径：规格文件缺失记 `FILE-MISSING`；JSON 解析失败记 `JSON-PARSE`；编译失败记 `COMPILE`；verify 文件不存在记 `VERIFY-MISSING`（不猜一致）；verify 里没有 `specHashA` 记 `VERIFY-NO-HASH`；一致记 `MATCH`，不一致记 `MISMATCH`。退出码：可计算且对照通过为 0，编译失败 / 不一致 / 缺文件为 1。

## 三、verify 三轮怎么比

`runner.mjs --verify` 跑三轮：

1. 第一轮：同 brief 同种子跑网格，取指纹 `fpA`。
2. 第二轮：同 brief 同种子再跑一遍，取 `fpB`；`sameParamsMatch` 要求 `JSON.stringify(fpA) === JSON.stringify(fpB)`。
3. 第三轮：换一条 brief（默认“慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局”），取 `fpC`；`differentBriefDiffers` 要求 `fpA.specHash !== fpC.specHash`。

报告写 `verify.json`：`specHashA`、`specHashC`、`sameParamsMatch`、`differentBriefDiffers`、前三条样本指纹。两项都成立才退 0；任一项不成立退 1。

注意第三轮比的是规格指纹不同，不是单局轨迹指纹不同；换 brief 后种子相同也允许轨迹有偶然重合，规格指纹必须变。

## 四、什么会让指纹变

### 会让 `specHash` 变的

- 规格任何字段被改：玩家血量 / 移速 / 武器、敌人表、波次、经济参数、时长、强度系数。
- 编译器 clamp 把越界值夹到带内，夹后的结果进入哈希。
- brief 解析路径不同：`briefToSpec(brief, {})` 产出的原始规格不同，编译后哈希就不同。
- `meta.genre`、`specVersion` 等结构字段变化。

### 会让单局 `hash` 变的

- 画像不同（rookie / veteran / chaos）。
- 种子不同。
- 规格指纹不同。
- 状态机实现变化（vendor 模块改动）。
- 运行时藏了非确定源：当前时间、无序 `Object.keys` 遍历、未复位的局间状态、未清空的缓存。

### 不该让指纹变的

- 同一规格同一画像同一种子，重复跑两遍。
- 报告文件、trace 文件路径变化。
- 屏幕尺寸、主题配色这类纯表现层设置（前提是它们不进状态机）。

## 五、本机留存指纹案例

| specHash | brief / 规格 | 来源 | 复跑核对 |
| --- | --- | --- | --- |
| `92938d38` | 内置 final 规格 · neon-requiem | 页面 `I0.report` / runner 内置规格 | 本次 runner 复跑一致 |
| `35ab9509` | 默认 brief（早期实测记录，本次未复算） | 历史记录 | — |
| `f0deefa2` | 做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟 | run-out-brief 轨迹 / runner 复跑 | 本次复跑一致 |
| `38b97c2e` | 慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局 | run-out-verify 轨迹（verify 第三轮 brief） | 本次离线复算一致 |

### `92938d38` 案例展开

这是页面那一跑 100/100 的内置 final 规格。parity 对照（`evidence/page-parity.md`）里：页面 final.specHash 与 runner 内置规格 specHash 同为 `92938d38`；可比闸门（01 / 04 / 05 / 06 / 07 / 09 / 08 / 10）两侧结论一致。基线 9 局审计记录：老手平均存活 133 秒、平均命中率 51.9%、最大一秒掉血 27、最短单局 61.27 秒。

这个案例说明跨侧复现的标准：页面内嵌报告与离线 runner 在同一规格上指纹相同、可比闸门结论相同；不可比项（页面 `band_rookie`、`spread`；runner 02、03）单独标注，不粉饰成一致。

## 六、跨机复现的条件

换一台机器复跑同一规格，指纹要对得上，需要守住：

1. **Node ≥18，零 npm 依赖**：运行时只用 `node:fs`、`node:path`、`node:vm`、`node:child_process` 等内置模块，不依赖第三方库版本。
2. **vendor 源件逐字节一致**：`vendor/arena-page-module.js` 是状态机镜像；换了实现，轨迹指纹必然变。
3. **规格文件一致**：`specHash` 由编译后规格算出；拷贝规格时连同 `specVersion`、`meta`、`waves` 整块拷，不要手抄数值。
4. **种子集一致**：验收种子表固定 `11, 42, 77, 104, 135, 166, 197, 228, 259`；baseSeed 42。
5. **不引入异步 / 计时依赖**：运行时同步步进；`performance.now()`、`Date.now()` 若进了状态计算，跨机指纹会飘。
6. **修复轮次可回溯**：每轮候选规格哈希留在修复账本（如 `f15311a4`、`39cdde40`、`9f4bc7f4`、`9cdf9a45`），回滚后最终哈希回到基线 `f0deefa2`。

跨机对不上时，先跑 `runner.mjs --verify` 区分是“同参两轮就分叉”（运行时非确定问题）还是“同参一致但与旧记录不同”（规格 / vendor 不一致问题）。

## 七、指纹造假与被抓

| 手法 | 会被什么抓 |
| --- | --- |
| 手动改 trace 里的单局 hash 凑 06 复现 | 同种子重跑 `runGame` 得到的真实指纹对不上；verify 第二轮复现不一致 |
| 换 brief 后沿用旧 specHash | 第三轮 `differentBriefDiffers` 失败；`fingerprint.mjs --verify` 记 MISMATCH |
| 改规格数值却不改指纹 | `fingerprint.mjs --spec` 重算哈希与记录不一致；parity 对照失真 |
| 把锁死 RNG 的规格报成多种子独立 | A01 种子独立性：同画像不同种子指纹全同 |
| 删去分叉的局让 06 变绿 | 局数对不上 27；审计样本数与种子集记录不符 |

## 补充：指纹由什么组成

### 规格指纹 `specHash`

输入是 `compile(raw)` 之后的确定性状态机规格：`meta` 各字段、`player` 与武器参数、`enemies` 表、`economy`、`juice`、`waves` 各波倍率与数量。编译器 clamp 后的结果进哈希，原始草稿值不进。这意味着两份草稿数值不同但 clamp 后落同一带内，哈希可能相同；反过来，任何进入编译结果的字段改动都会改变哈希。规格指纹不包含画像、种子、试玩结果，也不包含报告文件路径。

### 单局轨迹指纹 `hash`

输入是规格指纹对应的状态机、画像、种子，以及整局状态转移序列：位置、血量、击杀、波次、弹道、拾取等每一步推进结果。同一规格同一画像同一种子，转移序列必须逐帧复现，指纹才一致。轨迹指纹不同的常见来源：画像不同、种子不同、规格不同、状态机实现不同，或者运行时混入了非确定源（当前时间、无序遍历、局间状态未复位）。

## 补充：`fingerprint.mjs` 检查码对照

| 检查码 | 触发条件 | 处置 |
| --- | --- | --- |
| `SPEC-MISSING` | 缺 `--spec` 参数 | 补规格路径 |
| `FILE-MISSING` | 规格文件不存在 | 核对路径，不猜存在 |
| `JSON-PARSE` | JSON 解析失败 | 修编码与语法 |
| `COMPILE` | 编译抛错 | 回 Spec 段修结构 / 量纲 |
| `VERIFY-MISSING` | verify 文件不存在 | 先跑 `runner.mjs --verify` |
| `VERIFY-NO-HASH` | verify.json 缺 `specHashA` | 检查 verify 产物是否完整 |
| `MATCH` | 指纹与 `specHashA` 一致 | 对照通过，退 0 |
| `MISMATCH` | 指纹不一致 | 核对规格是否被改、vendor 是否一致 |

`--verify` 对照只读 verify.json 里的 `specHashA`；没有该字段不会拿空值猜一致。`--json` 输出机器可读结果，便于串进本地门禁脚本。

## 补充：verify 三轮怎么读结果

第一轮 `fpA`：记录首轮 specHash 与前三条 `` `persona|seed|hash` `` 样本。第二轮 `fpB`：同参复跑，`sameParamsMatch` 要求两份排序后的指纹串逐串相等——注意指纹数组先排序再比对，顺序差异不算分叉，内容差异才算。第三轮 `fpC`：换慢节奏生存 brief，`differentBriefDiffers` 要求两个 specHash 不同；这一条防止 brief 解析路径失效、所有规格都落成同一套默认值。`verify.json` 里 `sampleA / sampleB` 留前三条样本，快速人工核对用。

## 补充：`92938d38` 案例细节

这是内置 final 规格（neon-requiem）的规格指纹，页面 `I0.report` 与 runner 内置规格两侧一致。基线九局审计：老手平均存活 133 秒，平均命中率 51.9%，最大一秒掉血 27，最短单局 61.27 秒，27/27 局产生击杀，0 局软锁，0 组同种子分叉。parity 报告里可比闸门 01 / 04 / 05 / 06 / 07 / 09 / 08 / 10 两侧结论一致；页面独有的 `band_rookie`、`spread` 在 runner 无对应闸门，runner 独有的 02、03 在页面无对应检查项，这些行标“不可比”。引用这个指纹时，要连同“内置 final 规格”口径一起写，不要把它当成任意 brief 的默认哈希。

## 补充：跨机复现排错顺序

同规格在另一台机器指纹对不上时，按顺序排查：先跑 `runner.mjs --verify`，同参两轮就分叉是运行时非确定问题，查 RNG 注入点、局间状态复位、无序遍历；同参一致但与旧记录不同，是规格或 vendor 不一致，对比规格 JSON 与 `vendor/arena-page-module.js`；再核对 Node 版本与种子集；最后确认产物文件没被手动改写。修复现性之前，后面所有闸门结论挂起，不谈判据分数。

## 补充：指纹在各段流程里的用法

规格段产出草稿后，`fingerprint.mjs` 编译出第一版规格指纹，作为这份规格的锚点。试玩段 `runner.mjs` 把规格指纹写进 trace 顶层，每局轨迹指纹写进局记录；闸门 06 按画像加种子分组比对轨迹指纹。修复段每轮候选规格都有独立哈希，接受或回滚都记录在修复账本；回滚后最终哈希回到基线。汇总段 `report.mjs` 把规格指纹与复现结论搬进报告，parity 段用规格指纹核对页面与离线两侧是否同一套规格。

指纹对不上时先分清是哪一类。规格指纹变了，说明规格字段、clamp 结果或 brief 解析路径变了，先核对规格 JSON 与编译结果。轨迹指纹同参两遍就分叉，说明运行时藏了非确定源，查 RNG 注入、局间状态复位、无序遍历。轨迹指纹与旧记录不同但同参复现一致，多半是 vendor 实现或规格版本不同，对照镜像文件与历史证据。不要在没分清类型之前就改阈值或删局记录。

## 补充：复现性与证据可信度的关系

复现是其他一切结论的前提。同规格同种子跑两遍指纹一致，试玩统计量才可以被复测，修复回滚才有对照基准，评审证据才可以被第三方核对。如果复现性不成立，存活时长、命中率、击杀数这些统计量都只是单次抽样，不能写成稳定结论。这也是 verify 模式把“同参两轮一致”和“换 brief 指纹不同”分成两条检查的原因：前者证明确定性，后者证明规格解析真的接住了需求，而不是所有 brief 都落成同一套默认规格。

跨机复现记录要能让另一台机器按同样命令跑出同样指纹。命令、规格文件、种子集、vendor 镜像、Node 版本缺一不可。历史留存指纹（`f0deefa2`、`38b97c2e`、`35ab9509`）引用时注明来源与是否本次复算；早期未复算的记录不要标成当前可复现结果。规格经过一轮有界修复后，候选哈希与最终哈希都留在账本里，回滚痕迹不删除，便于事后核对哪一轮改动改变了指纹。

## 补充：常见指纹误判

把单局轨迹指纹当成规格指纹是常见混淆：换画像、换种子会改变轨迹指纹，但不改变规格指纹；反过来改规格字段，两类指纹都会变。报告里两个字段分开写，不要只报一个哈希。另一个误判是把页面演示局的指纹当成离线验收指纹：两侧采样口径不同（页面三棵种子三画像，runner 九棵种子三画像），可比的是规格指纹与可比闸门结论，汇总指标不逐值对齐。还有一种情况是规格文件被编辑器改了换行或 BOM，编译结果不受影响但文件比对不一致；这时以 `specHash` 为准，不按文件文本比对。

## 八、评审勾选清单

- [ ] trace 顶层 `specHash` 与 `fingerprint.mjs --spec` 重算一致。
- [ ] `verify.json` 里 `sameParamsMatch` 与 `differentBriefDiffers` 都是 PASS。
- [ ] 每局 `persona / seed / hash` 齐全，复现键可分组比对。
- [ ] 引用历史指纹时连同 brief、来源、是否本次复算一起标注。
- [ ] 跨机复现记录了 Node 版本、vendor 哈希、规格文件、种子集。
- [ ] 指纹分叉的局没有被删除或改写，先修复现性再判闸门。
- [ ] 不可比项在 parity 报告里单列，没有写成两侧一致。
