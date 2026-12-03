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
