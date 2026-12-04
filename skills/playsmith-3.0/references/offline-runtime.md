# 离线运行时（arena-runtime）

## 来源
- `vendor/arena-page-module.js` 抽自页面 `index.html` 的 `<script type="module">` 整段原始内容（460,928 字节，SHA256 `CB789A9C…A961A119`）；尾部自举调用 `I9();__psBootGate();` 整段砍掉。该抽取件是页面源码镜像，**不许改**，改了哈希对不上。
- `lib/arena-runtime.mjs` 用 `node:vm` 建上下文，Proxy 伪造 `document/window/location/navigator`（任意属性访问返回可调用 Proxy，`Symbol.iterator` 为空迭代器），加载 vendor 件后按压缩名字取函数，再导出稳定 API。纯 Node、零 npm 依赖、加载时不跑异步任务。

## 导出 API
`briefToSpec(brief)` / `compile(raw)` / `specHash(spec)` / `runGame(spec, persona, seed, opts)` / `replay(spec, replay)` / `rangeCheck(brief)` / `intentCheck(spec, brief)` / `max1sDamageOne(run)` / `max1sDamage(runs)` / `bundledFinalSpec()` / `defaultReport()` / `personas()` / `seedList(base, 9)`。画像固定 `rookie / veteran / chaos`。

## 与页面同源的哈希证据（离线实测）
- 内置 final 规格 `specHash = 92938d38`，内嵌报告 `final.score = 100`，与页面文案 `loaded neon-requiem · 100/100 · hash 92938d38` 一致。
- `briefToSpec("做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟")` 编译后哈希 `f0deefa2`。
- `briefToSpec("慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局")` 编译后哈希 `38b97c2e`。

## 已知边界
- 只覆盖 arena 单局（弹幕 / 割草 / 生存 / 一命）；塔防、平台跳跃不走这条运行时，由 `behavior-probe.mjs` 直接读模板 HTML 内联脚本。
- 内嵌报告里的逐局样本与 `replayHash` 是浏览器会话录制件；离线本地两轮复跑指纹一致（`--verify` PASS），个别内嵌样本 hash 与离线复跑不完全相同，属录制件与当前抽取构建的差异，不影响规格哈希与闸门结论。
- runner 只做基线解析 + 27 局试玩 + 闸门判分，不含页面的修复轮循环。

## 三、加载链路逐层说明

离线运行时不是另写一套模拟器，而是把页面源码原样抽进 Node 上下文执行。逐层职责如下：

| 层 | 文件 | 职责 | 不许改 |
| --- | --- | --- | --- |
| 页面镜像 | `vendor/arena-page-module.js` | 抽自页面 `index.html` 的 `<script type="module">` 整段原始内容（460,928 字节，SHA256 `CB789A9C…A961A119`）；尾部自举调用 `I9();__psBootGate();` 整段砍掉 | 逐字节镜像，改了哈希对不上 |
| 上下文桥 | `lib/arena-runtime.mjs` | 用 `node:vm` 建上下文，Proxy 伪造 `document/window/location/navigator`（任意属性访问返回可调用 Proxy，`Symbol.iterator` 为空迭代器）；加载 vendor 件后按压缩名字取函数，导出稳定 API | 纯 Node、零 npm 依赖、加载时不跑异步任务 |
| 试玩编排 | `scripts/runner.mjs` | 基线解析 + 27 局试玩 + 调子进程 `gates.mjs` 判分 | 不含页面的修复轮循环 |

桩对象口径：canvas 2D 上下文用 Proxy，`createLinearGradient / createRadialGradient` 返回带 `addColorStop` 的假对象，`measureText` 返回固定宽度 10；DOM 元素桩提供 `textContent / style / onclick / classList / addEventListener / getBoundingClientRect / getContext`。桩只保证脚本不抛错，不做真实渲染。

## 四、导出 API 与用途

`lib/arena-runtime.mjs` 对外暴露下列稳定函数，脚本与审计工具都从这里取数，不直接碰 vendor 压缩名：

| API | 用途 | 备注 |
| --- | --- | --- |
| `briefToSpec(brief)` | 把一句 brief 解析成原始规格 | 解析结果再交 `compile` |
| `compile(raw)` | 编译原始规格为确定性状态机；不自洽字段打回 | 越界数值 clamp 到带内 |
| `specHash(spec)` | 规格指纹（字段排序 + FNV-1a） | 同 spec 同 hash |
| `runGame(spec, persona, seed, opts)` | 跑单局，返回局记录与轨迹指纹 | 画像 `rookie / veteran / chaos` |
| `replay(spec, replay)` | 按录制回放 | 对照会话录制件 |
| `rangeCheck(brief)` | 检查 brief 是否落在范围 | 品类 / 非目标边界 |
| `intentCheck(spec, brief)` | 核对规格与 brief 意图一致 | 品类错配拦截依据 |
| `max1sDamageOne(run)` / `max1sDamage(runs)` | 单局 / 全局最大 1 秒掉血 | 闸门 10 信号 |
| `bundledFinalSpec()` | 内置 final 规格（neon-requiem） | 页面 100/100 那一跑 |
| `defaultReport()` | 默认报告结构 | 页面报告口径对照 |
| `personas()` | 固定画像列表 | rookie / veteran / chaos |
| `seedList(base, 9)` | 由 baseSeed 派生 9 颗种子 | 11, 42, 77, 104, 135, 166, 197, 228, 259 |

## 五、同源哈希证据（离线实测）

| specHash | brief / 规格 | 来源 | 复核 |
| --- | --- | --- | --- |
| `92938d38` | 内置 final 规格 · neon-requiem | 页面 `I0.report` / runner 内置规格 | 本次 runner 复跑一致；内嵌报告 `final.score = 100`，与页面文案 `loaded neon-requiem · 100/100 · hash 92938d38` 一致 |
| `f0deefa2` | 做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟 | run-out-brief 轨迹 / 本次复跑 | 本次 runner 复跑一致 |
| `38b97c2e` | 慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局 | run-out-verify 轨迹（verify 第三轮 brief） | 本次离线复算一致 |

## 六、可执行命令

离线自检链路：

```powershell
node scripts/runner.mjs --runs 27 --seed 42 --out out/
node scripts/runner.mjs --verify
```

页面 × runner 同源对照：

```powershell
node scripts/parity-check.mjs --out evidence/page-parity.md
```

闸门单独判分：

```powershell
node scripts/gates.mjs --trace out/trace.json --out out/verdict.md
```

## 七、已知边界与差异口径

- 只覆盖 arena 单局（弹幕 / 割草 / 生存 / 一命）；塔防、平台跳跃不走这条运行时，由 `behavior-probe.mjs` 直接读模板 HTML 内联脚本。
- 内嵌报告里的逐局样本与 `replayHash` 是浏览器会话录制件；离线本地两轮复跑指纹一致（`--verify` PASS），个别内嵌样本 hash 与离线复跑不完全相同，属录制件与当前抽取构建的差异，不影响规格哈希与闸门结论。
- 局数口径差异：页面 final 报告 27 局（种子 11/42/77，三画像）；runner 默认 27 局（baseSeed 42 派生 9 颗种子 × 三画像）。两边局数同为 27，但种子集与每画像采样份数不同，汇总指标（存活 / 击杀 / 命中率）只看方向，不逐值对齐。
- 评分口径差异：页面给 0–100 总分；runner / gates.mjs 只出逐项 PASS/FAIL，不产出百分制分数，两者不可直接比分数。
- 不可比项：页面 `band_rookie`（新手保护）、`spread`（三画像差异）在 `gates.mjs` 没有对应闸门；runner 的 02（首屏非空）、03（控制台无 error）在页面报告里没有对应检查项。这些行标“不可比”，不算一致也不算不一致。

## 八、反例：运行时误用与误判

| 反例 | 错在哪 | 识别 / 处置 |
| --- | --- | --- |
| 改动 vendor 镜像后比对哈希 | 镜像必须逐字节；改动即破坏同源证据 | vendor 件只读，修复走 `lib` 与脚本层 |
| 拿录制件 hash 要求离线逐值一致 | 录制件是浏览器会话产物，构建可能不同 | 只要求规格哈希一致；样本 hash 差异按构建差异说明 |
| 把页面百分制分数与 runner 闸门通过率互比 | 两种评分口径 | 分数不可直接换算，分别标注口径 |
| 在离线运行时里接浏览器 API 依赖 | 桩环境不提供真实 DOM / 渲染 | 离线可判项见闸门离线/在线差异表；在线通道项记 SKIP |
| 用 arena 运行时跑塔防 / 平台模板 | 品类运行时不通用 | 塔防走 `gates-td.mjs`；平台 / 弹幕走 `behavior-probe.mjs` |
| 把 runner 当成含修复循环 | runner 只做基线 + 试玩 + 判分 | 修复闭环用 `repair-run.mjs` + `lib/repair-loop.mjs` |

## 九、勾选清单

- [ ] 引用 API 名与 `lib/arena-runtime.mjs` 导出一致，不引用 vendor 压缩名。
- [ ] 规格哈希证据与 `evidence/page-parity.md`、`verify.json` 对得上。
- [ ] 离线 / 在线可判边界标注清楚，SKIP 项未冒充通过。
- [ ] 局数口径、评分口径、不可比项在材料里分别写明。
- [ ] 未修改 vendor 镜像；改动痕迹可通过哈希复核。
- [ ] 结论只覆盖 arena 单局，未外推到塔防 / 平台 / 弹幕。

## 十、离线运行时的设计取舍

离线运行时要解决的核心矛盾是：页面代码绑浏览器环境，而验收需要在无浏览器、可复跑、可回归的本地环境里执行。做法不是另写一套模拟器，而是把页面源码整段抽进 Node 的虚拟机上下文执行，再用桩对象补齐浏览器接口。这样离线跑的逻辑和页面跑的逻辑是同一份代码，避免“离线一套、页面一套”导致结论对不上。

抽取件是页面模块脚本的逐字节镜像，尾部自举调用整段砍掉。镜像只读，改动之后哈希对不上，同源证据就失效。上下文桥负责建虚拟机环境、伪造全局对象、加载镜像、按压缩名取函数，再对外暴露稳定 API。桥接层纯 Node、零 npm 依赖、加载时不跑异步任务，保证脚本启动快、行为确定。

桩对象只保证脚本不抛错，不做真实渲染。画布上下文用代理，渐变对象和文本测量返回固定假值；DOM 元素桩提供文本、样式、点击、事件监听、包围盒、绘图上下文等接口。凡是桩返回固定值的地方，离线结果都不能当成真实视觉表现，只能判逻辑与数值。

## 十一、API 与脚本的对应关系

试玩编排脚本只做基线解析、二十七局试玩、调子进程判分，不含页面的修复轮循环。修复闭环走修复脚本加修复循环库，两者不要混。规格解析、编译、哈希、单局试玩、回放、范围检查、意图检查、一秒掉血统计、内置规格、默认报告、画像列表、种子派生，这些都从运行时导出，脚本和审计工具统一从这里取数，不直接引用镜像里的压缩函数名。

画像固定新手、老手、乱序三种；种子由 baseSeed 派生九颗。单局试玩返回局记录和轨迹指纹，指纹用于同种子复现比对和跨 brief 差异检查。回放接口用于对照浏览器会话录制件，不参与离线验收判定。

## 十二、同源证据的复核方式

内置 final 规格哈希与页面文案一致，内嵌报告百分制分数与页面记录一致。两条 brief 编译后的哈希在 runner 复跑中对齐。复核命令走 runner 完整跑一遍，再用对照脚本比对页面与 runner 的规格哈希、逐项闸门、汇总指标方向。可比项结论一致，不可比项标注不可比，不粉饰成一致。

内嵌报告里的逐局样本和回放哈希是浏览器会话录制件；离线本地两轮复跑指纹一致，个别内嵌样本哈希与离线复跑不完全相同，属于录制件与当前抽取构建的差异，不影响规格哈希与闸门结论。引用时要把规格哈希和样本哈希分开说。

## 十三、口径差异的处理

局数口径：页面 final 报告二十七局（三画像，三种子）；runner 默认二十七局（baseSeed 派生九种子乘三画像）。局数同为二十七，但种子集和每画像采样份数不同，汇总指标只看方向，不逐值对齐。评分口径：页面给零到一百总分；runner 和闸门只出逐项通过失败，不产出百分制分数，两者不可直接比分数。

不可比项：页面的新手保护、三画像差异判据在闸门脚本里没有对应检查；runner 的首屏非空、控制台无 error 在页面报告里没有对应项。这些行标不可比，不算一致也不算不一致。离线可判和在线才可判的边界，在闸门文档里逐条标注。

## 十四、边界与误用提醒

运行时只覆盖 arena 单局，包括弹幕、割草、生存、一命；塔防、平台跳跃不走这条运行时，由行为探针直接读模板内联脚本。不要拿 arena 运行时去跑塔防或平台模板。离线环境没有真实 DOM 和渲染，浏览器 API 依赖的行为记证据不足，不硬判。镜像文件不许改；修复和扩展走桥接层与脚本层。
