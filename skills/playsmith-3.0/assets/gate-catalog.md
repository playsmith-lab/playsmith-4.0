# 闸门目录（11 条主闸门）

口径与 `scripts/gates.mjs`、`scripts/gates-audit.mjs` 常量一致；阈值只收紧不迁就。
SKIP 不计入通过；一条闸门只压一个可观察信号。证据全部来自试玩统计量，不认模型自评。

| ID | 判什么 | 阈值 / PASS 线 | 反例（被拦下的坏样本） | 对应脚本 |
| --- | --- | --- | --- | --- |
| 01 | 编译通过：normalize 后规格进入确定性状态机，字段齐、类型对、genre 合法 | trace 顶层 `spec.genre` 存在且合法；缺 genre → FAIL；trace 无 spec → SKIP | 缺字段 / 类型错 / 品类不支持，编译报错打回；把 `"survival"` 当 genre | `scripts/gates.mjs` |
| 02 | 首屏非空：第一屏有玩家实体和初始敌人，不是空白黑屏 | 全部局 `time > 0`；存在 `time=0` → FAIL；缺 time → SKIP | 打开是空场、无实体、无初始反馈 | `scripts/gates.mjs` |
| 03 | 控制台无 error：试玩过程无未捕获异常、无红色报错 | 0 局 `errors[]` 非空；有非空 errors → FAIL；未采集 → SKIP | 出现 pageerror 或未处理异常；离线通道采不到时写 SKIP，不猜 PASS | `scripts/gates.mjs` |
| 04 | 核心交互可完成：主动作可触发、有反馈，主循环走完一轮并记录 time/kills/wave | 全部局 `kills > 0`；0 击杀 → FAIL；部分局击杀 → PARTIAL；缺 kills → SKIP | 点不动、无反馈，循环断在第一步；只看单局击杀就判 04 过 | `scripts/gates.mjs` |
| 05 | 无软锁：所有对局在时限内结束，不卡死、不无限等待 | 0 局 `softlock`；存在 softlock → FAIL；未采集 → SKIP | 某局停住无进展，或超时不返回；`duration+4` 秒仍 running 记软锁 | `scripts/gates.mjs` |
| 06 | 同种子可复现：同规格同种子两次跑，状态指纹一致 | 0 组 `seed+persona` 同键不同 hash；同键不同 hash → FAIL；种子/hash 对不足 2 → SKIP | 同种子轨迹分叉，指纹对不上；所有种子被写死成一颗 | `scripts/gates.mjs` |
| 07 | 难度带内：老手存活与波次落在目标难度带，新手可进入但不轻松 | veteran `time` 均值 90–200s；出带 → FAIL；无老手样本 → SKIP | 老手被过早压死；新手白给；难度只压下限没上限（已知盲区）；贴上限不算通过 | `scripts/gates.mjs` |
| 08 | 成长曲线不塌：升级、击杀随波次推进成立，等级/击杀持续增长 | 每局 `kills ≥ wave − 1`；不满足 → FAIL；缺 kills/wave → SKIP | 第三波后经济曲线走平，成长不再增长；每波只出 1 只怪 | `scripts/gates.mjs` |
| 09 | TTK 与命中率达标：击杀不拖沓，命中/击杀在带内 | 全局 `accuracy` 均值 30%–75%；出带 → FAIL；缺 accuracy → SKIP | 命中过高打不动；命中率 >75% 说明准星吸附过强，同样出带；三画像轨迹雷同 | `scripts/gates.mjs` |
| 10 | 1 秒爆发公平：不存在玩家反应不过来的瞬时掉血 | `max1sDamage` 最大值 ≤ 40；>40 → FAIL；未采集 → SKIP | 1 秒内掉血超出可反应幅度；护甲拉满导致承伤失真由审计层 A03 补 | `scripts/gates.mjs` |
| 11 | 画像与种子区分度：种子独立、画像有别，防止"跑得很顺但已经不是那个游戏" | A01 同画像下不同种子指纹数 = 种子数；A02 同种子下三画像至少 2 种指纹；无 hash → SKIP | 全部种子固定成一颗，9 局同指纹；三画像喂成同一画像，老手数据整块消失 | `scripts/gates-audit.mjs` |

## 补充判据（不在 11 条主闸门内，单列）

| ID | 判什么 | 阈值 / PASS 线 | 反例 | 对应脚本 |
| --- | --- | --- | --- | --- |
| A03 | 承伤下限：每局必须有真实承伤，护甲/难度不能被写死 | 全部局峰值 1 秒掉血 ≥ 3；无采集 → SKIP | 护甲拉满，最大 1 秒掉血 2，玩家不会死 | `scripts/gates-audit.mjs` |
| A04 | 击杀密度：击杀/波次不得塌到个位数，波次不空转 | 最小 `kills/wave` ≥ 5；无 kills/wave → SKIP | 每波 1 只怪，90 杀 / 8 波 ≈ 1.3，波次空转 | `scripts/gates-audit.mjs` |
| TD-01 | 波次推进（无卡波）：1800 帧内波次推进，不长时间卡在同一格 | 第 2 波在 1200 帧内开出；同一状态格连续停留 ≤ 1400 帧 | 出怪卡住，波次不推进 | `scripts/gates-td.mjs` |
| TD-02 | 漏怪扣命：扣得动、有下限、不回血 | 逼漏局生命必须真的掉过；漏怪扣命有下限 | 漏怪不扣命，或生命扣了又回满 | `scripts/gates-td.mjs` |
| TD-03 | 经济 / 成长曲线：不塌、不爆 | 击杀产出/建塔消耗比值在 0.1–5；金币上限 800；1800 帧击杀 ≥ 5 | 经济曲线走平，或金币无限膨胀 | `scripts/gates-td.mjs` |
| TD-04 | 防御开火生效：塔建得起来、打得中 | 场上同时出现过 ≥ 3 座塔、≥ 3 个敌人；塔有开火记录 | 塔建不起来，或建了不攻击 | `scripts/gates-td.mjs` |

## 边界提醒

- 平台跳跃、弹幕目前只有行为探针（`behavior-probe.mjs` / `behavior-coverage.mjs`），没有专属闸门，任何材料不得写成"已过闸门验收"。
- 本目录只证明"不至于没法玩"，不证明"好玩"；难度带目前只压下限，没有上限。
- 阈值取自内置 final 规格 27 局实测分布与变异报告漏网样本对照值；改阈值先改 `references/gates.md` 与脚本常量三处一致。
