# 29 · 离线运行时结构与扩展点

本文件讲 `lib/arena-runtime.mjs` 这个离线运行时加载器的内部结构：它怎么把页面 vendor 模块装进 `node:vm`、对外暴露哪些 API、缓存与桩件怎么工作、想扩展时该动哪一层、哪些地方不许改。配套背景见 `references/offline-runtime.md`，同源哈希证据见 `evidence/page-parity.md`。

## 入口命令

```powershell
# 跑局与运行时加载（runner 内部经 lib/arena-runtime.mjs 编译、跑局、取哈希）
node scripts/runner.mjs --runs 27 --seed 42 --out out/
# 同源对照：页面模块与 runner 是否同一套状态机
node scripts/parity-check.mjs
```

## 一、运行时在链路里的位置

整条离线验收链路：`runner.mjs` / `gates-audit.mjs` / `repair-run.mjs` / `spec-scaffold.mjs` / `fingerprint.mjs` 都从 `lib/arena-runtime.mjs`  import 编译、跑局、哈希等函数；加载器再去读 `vendor/arena-page-module.js`（页面 `<script type="module">` 的逐字节抽取件）。也就是说，离线判分与页面那一跑跑的是同一份状态机实现，不是另写一套 Node 版复刻。

## 二、文件结构逐段

### 1. 路径与常量

- `VENDOR_FILE`：指向 `vendor/arena-page-module.js`，运行时源件只读。
- `BOOT_MARKER`：`"I9();__psBootGate();"`，页面模块尾部的自举调用标记。加载时 `lastIndexOf` 找到这段，把自举调用整段砍掉，避免在 vm 里启动页面 DOM 流程。
- `NAME_MAP`：压缩后内部名字 → 对外 API 名的映射表，名字集合在 probe 阶段实测过。

| 内部名 | 对外 API | 用途 |
| --- | --- | --- |
| `U0` | `runGame` | 跑一局，返回局记录与轨迹指纹 |
| `e1` | `replay` | 按 60Hz 输入回放一局 |
| `f0` | `compile` | 编译 + 数值 clamp，原始规格 → 确定性状态机规格 |
| `y0` | `specHash` | 8 位规格哈希 |
| `l1` | `baseSpec` | 页面 draft 基线规格（未经过修复轮） |
| `I0` | `embedded` | 页面内嵌对象，含 `draft` 与 `report` |
| `Q0` | `briefToSpec` | 一句人话 brief → 离线确定性原始规格 |
| `z1` | `rangeCheck` | 需求范围检查：brief 是否落在支持品类内 |
| `j1` | `intentCheck` | intent 覆盖检查：编译后规格是否接住 brief 关键诉求 |
| `k1` | `max1sDamageAll` | 多局最大一秒掉血（内部名） |
| `M1` | `pageSeeds` | 页面工作台默认种子 |
| `p1` | `pagePersonas` | 页面画像列表 |

### 2. 桩件 `makeStub()`

任何属性访问都返回可调用 Proxy；`Symbol.iterator` 给空迭代器，避免 `for-of` 炸掉；`apply` / `construct` 都返回 stub；`set` 恒 true。`document`、`window`、`location`、`navigator` 各挂一个 stub。这样页面模块里访问浏览器全局对象时不会抛未定义，拿到的是空操作桩。

### 3. 加载 `loadRuntime()`

- `cached` 变量做模块级缓存：第一次加载后复用，不重复读 vendor、不重复建 vm 上下文。
- 读 vendor 源文件；找不到 `BOOT_MARKER` 直接抛错：“找不到自举标记，vendor 运行时可能被改动”。
- 砍掉自举段后补一行 `__EXPORT__();`，在 vm 上下文里按压缩名字把函数取出来挂到 `sandbox.__PS`。
- sandbox 提供：`console`、`__EXPORT__`、四个浏览器桩、`performance.now()`、`requestAnimationFrame`（空函数）、`setTimeout` / `clearTimeout`、`IntersectionObserver`（空构造）；`sandbox.window = sandbox` 自引用。
- `createContext` 建上下文，`runInContext` 执行，超时 10 秒。
- 取出来后检查缺失名字：`NAME_MAP` 里任一键在 vm 里是 `undefined` 就抛错，提示不要改 vendor 源件，按离线运行时文档的正则办法定位同类实现。
- 对外组装：按 `NAME_MAP` 把内部名映射成英文 API；`I0` 摊平出 `defaultReport`；`defaultSpec` 从内嵌报告的 final spec 深拷贝一份对外，避免调用方改到内嵌报告。

### 4. 对外导出函数

| 导出 | 行为 |
| --- | --- |
| `personas()` | 返回 `[...pagePersonas]`，固定 `rookie / veteran / chaos` |
| `pageSeeds()` | 返回页面默认种子拷贝 |
| `seedList(baseSeed=42, count=9)` | 验收种子表 `11, 42, 77, 104, 135, 166, 197, 228, 259`，切片到 `count`，与页面内联运行时逐位一致 |
| `briefToSpec(brief, opts={})` | 透传运行时 brief 解析 |
| `compile(rawSpec)` | 透传编译 + clamp |
| `specHash(spec)` | 透传 8 位哈希 |
| `runGame(spec, persona, seed, opts={})` | 跑单局；返回 `time, wave, kills, damageTaken, shots, hits, accuracy, levels, status, hpCurve, hash, persona, seed, steps, ...` |
| `replay(spec, replayRecord)` | 60Hz 回放 |
| `rangeCheck(brief)` | 范围检查 |
| `intentCheck(spec, brief)` | intent 检查 |
| `max1sDamageOne(run)` | 单局 hpCurve 差分最大一秒掉血：`curve[i-2] - curve[i]`，取最差值 |
| `max1sDamage(runs)` | 多局汇总：逐局取 `max1sDamageOne` 再取最大；传入单局则直接算单局 |
| `defaultReport()` | 内嵌报告深拷贝 |
| `baseSpec()` | 基线规格深拷贝 |
| `bundledFinalSpec()` | 内置 final 规格深拷贝（页面那一跑 100/100、哈希 `92938d38` 的编译后规格） |

## 三、关键设计约束

**深拷贝对外。** `defaultReport()`、`baseSpec()`、`bundledFinalSpec()` 都 `JSON.parse(JSON.stringify(...))` 后再交出去。调用方改返回对象不会污染内嵌报告；这一点在写新脚本时要保持。

**纯同步、零异步任务。** 运行时不开浏览器、不联网、不跑异步；`runGame` 是同步状态机步进。`requestAnimationFrame` 被桩掉，页面帧循环不会真的跑起来。

**确定性由 vm 内状态机保证。** 同一规格同一画像同一种子，`runGame` 返回的 `hash` 必须一致；哈希分叉属于运行时藏了状态，先修复现性再谈闸门分数。

**vendor 是只读源件。** `arena-page-module.js` 是页面模块镜像；改 vendor 会让 `BOOT_MARKER` 找不到、`NAME_MAP` 对不上，parity 对照也会失真。修问题优先动规格、动脚本层，不动 vendor。

## 四、扩展点

### 扩展点 1：对外暴露新的内部函数

vendor 里若已有某个内部函数需要在脚本层调用：先在 vm probe 阶段定位压缩名字，再往 `NAME_MAP` 加一行 `内部名: "对外API"`，在 `loadRuntime()` 组装段导出。不要在脚本里直接按压缩名字访问 sandbox。

### 扩展点 2：新增画像

画像列表来自 `pagePersonas`；要加新画像，先在 vendor 状态机里接好行为倾向，再让 `personas()` 带出；脚本层网格（`runner.mjs` 的 `playGrid`）遍历 `personas()` 自动纳入，不用改循环。新增后必须重跑 A02 画像区分度。

### 扩展点 3：新增局记录字段

`runGame` 返回什么字段，trace 就有什么字段；闸门读字段前要确认运行时真的采集了。新增字段在 `runner.mjs` 的 `playGrid` 里补进 `rec`，再在对应闸门脚本里读，缺字段的闸门写 SKIP。

### 扩展点 4：新指标汇总函数

类似 `max1sDamageOne` / `max1sDamage` 这种纯统计函数，可以加在加载器导出层，输入局记录、输出标量；不要把判据阈值写进运行时——判据在 `gates.mjs` / `gates-td.mjs` / `gates-audit.mjs`。

### 扩展点 5：新品类运行时

arena 状态机不覆盖塔防 / 平台；塔防判据走 `gates-td.mjs` 直接 vm 加载模板探针，平台 / 弹幕只有行为探针。新品类要进离线闭环，需要自己的状态机加载路径，不能硬套 `arena-runtime.mjs`。

## 五、常见问题

| 现象 | 排查方向 |
| --- | --- |
| 加载报“找不到自举标记” | vendor 源件被改动；比对 `BOOT_MARKER` 与 vendor 尾部 |
| 报“运行时内缺少压缩名字” | `NAME_MAP` 与 vendor 内部名对不上；重新 probe 定位 |
| 同种子两次 hash 不同 | vm 状态没复位；检查 `runGame` 是否每次拿到独立规格拷贝、RNG 是否由种子注入 |
| 调用方改了返回规格，基线规格跟着变 | 漏了深拷贝；对外规格一律克隆 |
| 页面能跑、离线跑不出同一结果 | 看 `parity-check.mjs` 对照；区分不可比项（02 / 03 页面无对应检查） |

## 补充：加载过程逐步拆解

第一步读 vendor 源件：`readFileSync(VENDOR_FILE, "utf8")` 把页面模块镜像读成字符串。第二步定位自举标记：`lastIndexOf(BOOT_MARKER)` 找到 `"I9();__psBootGate();"`，标记不存在直接抛错——这一步同时是在校验 vendor 没被改动。第三步截掉自举段，尾部补一行 `__EXPORT__();`，让 vm 上下文在函数定义就绪后主动把内部名字交出来。第四步建 sandbox：浏览器全局对象挂 Proxy 桩，定时器、观察器给空实现，`console` 透传。第五步 `createContext` 建隔离上下文，`runInContext` 执行截短后的模块体，超时 10 秒。第六步从 `sandbox.__PS` 按 `NAME_MAP` 取函数，缺名抛错。第七步组装对外 API，摊平内嵌报告，深拷贝 final spec，写入模块级缓存。

### 桩件覆盖了哪些浏览器接口

| 桩对象 | 处理方式 |
| --- | --- |
| `document` | 任意属性访问返回可调用 stub |
| `window` | 自引用指向 sandbox，属性访问走 stub |
| `location` / `navigator` | stub，不提供真实地址与 UA |
| `performance.now()` | 返回 `Date.now()`，不进状态计算 |
| `requestAnimationFrame` | 空函数，帧循环不真实启动 |
| `setTimeout` / `clearTimeout` | 透传 Node 原生实现 |
| `IntersectionObserver` | 空构造函数 |
| `Symbol.iterator` | 空迭代器，避免 `for-of` 炸掉 |

桩的原则是“访问不报错、操作不生效”：页面模块读不到真实 DOM，但状态机纯逻辑部分能在 vm 里跑完。凡是依赖真实布局、真实事件顺序的行为，离线桩环境采不到，对应闸门写 SKIP。

### 缓存生命周期

`cached` 变量在模块第一次 `loadRuntime()` 后保留整次进程生命周期。同一进程里 `runner.mjs`、`gates-audit.mjs` 这类长链路多次调用 `runGame`，不会重复读 vendor、重复建上下文。代价是：如果运行时状态本该在局间复位，复位责任在 `runGame` 内部，不能靠重新加载模块实现；调试时改了 vendor 源件，要重启进程才能让缓存失效。

### vm 隔离与边界

vendor 模块在独立上下文里执行，拿不到 Node 内置模块，也访问不到宿主进程的变量；对外只通过 `NAME_MAP` 白名单暴露函数。这条边界保证离线脚本不能绕过状态机直接改内部数值，也防止页面模块里的浏览器假设污染 Node 环境。扩展新能力时，先确认 vendor 内部已有对应实现，再走白名单导出；不要在加载器里复制一份状态机逻辑。

### 扩展示例：暴露一个新汇总指标

假设要加“平均每局拾取数”指标：先在 vendor 内部定位产出该数据的压缩名字，probe 阶段确认名字稳定；在 `NAME_MAP` 加一行映射；`loadRuntime()` 组装段自动带出；在加载器导出层写一个纯统计函数，输入局记录数组、输出标量；闸门脚本只读这个标量，不把阈值写进运行时。整个过程不改 vendor 源件，不改既有导出签名。

### 与 parity 对照的关系

`parity-check.mjs` 读 vendor 内嵌报告 `I0.report`，调子进程跑 `runner.mjs`，逐项对照 spec hash 与闸门结论。加载器是这条对照的中间层：页面报告来自 vendor 内嵌，runner 跑的是同一份 vendor 经加载器导出的状态机。两侧可比闸门结论一致、spec hash 同为 `92938d38`，才说明离线加载没有改变状态机行为；不可比项（页面 `band_rookie`、`spread`；runner 02、03）单列，不粉饰。

## 补充：加载器设计上的几条硬规矩

第一条是 vendor 源件只读。`arena-page-module.js` 是页面模块的逐字节镜像，加载器靠自举标记和压缩名字表与它对齐；改 vendor 会让标记定位失败、名字对不上，离线与页面两侧同步失真。需要改行为时，优先改规格参数与脚本层；确实要改状态机实现，必须同步更新镜像、重跑 parity 对照并留变更记录。

第二条是对外对象一律深拷贝。内嵌报告、基线规格、final 规格都是页面模块里的既有状态，加载器交出去之前 `JSON.parse(JSON.stringify(...))` 克隆一遍。这样调用方在试玩、修复循环里改返回对象，不会污染内嵌件；脚本里若新增对外规格出口，也要遵守这条规矩，不能直接挂内部引用。

第三条是运行时只出状态机与统计量，不写判据阈值。编译、跑局、哈希、差分最大掉血这些属于运行时职责；通过 / 失败的带宽与结论在 gates 脚本里。把阈值塞进运行时会让离线判分与页面判据脱节，也破坏“闸门可独立复核”的结构。新增指标时只导出纯统计函数，判据另放闸门层。

第四条是纯同步、零异步依赖。运行时不开浏览器、不联网、不起异步任务；`runGame` 同步步进状态机，帧循环被桩掉。凡是依赖真实时序、浏览器事件、网络回调的行为，离线环境采不到，对应闸门写 SKIP。调试时若发现决策里读了 `Date.now()` 或无序遍历，属于非确定源，要先修掉再谈复现。

## 补充：离线脚本怎么复用加载器

`runner.mjs` 用 `personas()`、`seedList()`、`bundledFinalSpec()`、`briefToSpec()`、`compile()`、`specHash()`、`runGame()`、`max1sDamageOne()` 搭试玩网格；`gates-audit.mjs` 复用同一组函数跑审计九局；`repair-run.mjs` 与 `spec-scaffold.mjs` 跑规格后也走 `runGame` 判分；`fingerprint.mjs` 只用 `compile()` 与 `specHash()`。这些脚本不直接碰 vm 上下文和压缩名字，统一走加载器导出的英文 API。新增脚本时先列清楚需要哪几个导出函数，缺的函数按扩展点流程补白名单，不要绕过加载器自己读 vendor。

## 补充：调试离线状态机的常用入口

排查试玩异常时，先在加载器导出层取到 `runGame` 与编译后规格，单局跑一遍看返回报告里的 `time`、`kills`、`accuracy`、`max1sDamage`、`softlock` 字段。空场先查编译规格里波次与敌人表是否就位；暴毙先查玩家血量、受击帧间隔与敌人伤害；无击杀先查武器伤害、射速与命中判定。这些统计量都来自运行时纯计算，不需要浏览器。

局间状态复位靠每局重新 `runGame` 起新实例；不要在同一个实例上连续跑多局。轨迹指纹同参两遍分叉时，优先检查是否有决策读取了未复位的内部变量、是否遍历了无序集合、是否用了时间戳。扩展新统计指标时，沿用现有纯函数写法：输入规格与局报告，输出数值，不修改内部状态。

## 六、评审勾选清单

- [ ] 加载器缓存只建一次，重复调用返回同一组 API。
- [ ] 对外规格 / 报告全部深拷贝，调用方改不动内嵌件。
- [ ] `NAME_MAP` 内部名与 vendor 实测一致，无未导出的依赖。
- [ ] 新增脚本走导出 API，不直接按压缩名字访问 vm。
- [ ] 判据阈值留在闸门脚本，运行时只出状态机与统计量。
- [ ] vendor 源件保持只读，改动留痕在修复账本。
- [ ] 离线与页面的不可比项在 parity 报告里如实标注。
