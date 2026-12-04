# 新人 30 分钟上手（onboarding-30min）

本文件给第一次接触 playsmith-3.0 的新人一条 30 分钟路径：装环境、跑通一次复现校验、看懂一份 trace 与 verdict、自己改一个 spec 数值并观察闸门反应。每段带命令与预期输出；命令都对应 `scripts/` 真实脚本，零 npm 依赖，Node ≥18。

## 一、上手前的目录认知

技能根目录 `skills/playsmith-3.0/` 下：`scripts/` 15 个离线脚本，`lib/` 运行时与修复闭环库，`evidence/` 归档证据，`examples/` 模板与规格示例，`references/` 参考文档，`vendor/` 页面模块镜像，`agents/`、`assets/` 为既有资产。本路径只跑离线链路，不开浏览器、不联网、不起模型端点。

先打开终端，切到技能根目录：

```powershell
cd PLAYSMITH-源码包\PLAYSMITH-source\skills\playsmith-3.0
```

## 二、0–5 分钟：环境自检

目标：确认 Node 版本、脚本可加载、自检串跑通过。

```powershell
# 1) Node 版本 ≥18
node --version

# 2) 自检串跑：静态校验、闸门自检、审计自检、塔防四条等任务
node scripts/skill-selftest.mjs
```

预期输出：`node --version` 显示 v18 或更高；自检逐任务出结论，平台闸门任务在本地无专属脚本时记 SKIP（预期口径，不计 FAIL）。若报模块找不到或路径错误，先确认当前目录是技能根目录，再核对脚本文件名。

环境要点：零 npm 依赖，不需要 `npm install`；Windows 路径含空格时命令整体加引号；离线脚本不读浏览器环境。自检里出现的 SKIP 项先记下，后面读证据时对照哪些是离线采不到的检查。

## 三、5–15 分钟：跑通一次复现校验

目标：确认同参两遍指纹一致、换 brief 指纹不同，理解确定性是后续一切统计的前提。

```powershell
# 复现校验：同参两轮 JSON 指纹串一致 + 换 brief specHash 不同
node scripts/runner.mjs --verify --seed 42
```

预期输出：verify 结论含 `sameParamsMatch: true`（同参两轮一致）与 `differentBriefDiffers: true`（换 brief 指纹不同）。若 `sameParamsMatch` 为 false，说明运行时存在非确定源，先排查 RNG 注入、局间状态复位、无序遍历，再继续看平衡指标。

补充核对规格指纹：

```powershell
# 规格指纹（8 位十六进制）
node scripts/fingerprint.mjs --spec examples\arena-spec.json --verify
```

预期：输出该规格的 8 位哈希；内置 final 规格留存哈希 `92938d38`，自定义一命弹幕 brief 为 `f0deefa2`，慢节奏生存 brief 为 `38b97c2e`；`35ab9509` 为早期历史记录，本次未复算。指纹一致是跨机复现的锚点；规格字段、clamp 结果、brief 解析路径任一变化，指纹都会变。

## 四、15–25 分钟：看懂一份 trace 与 verdict

目标：跑一次完整 27 局试玩，读懂局记录、闸门逐条结论与 verdict 判定。

```powershell
# 27 局 = 三画像 rookie/veteran/chaos × 九种子，baseSeed 42
node scripts/runner.mjs --runs 27 --seed 42 --out out/

# arena 十条闸门判定
node scripts/gates.mjs --trace out\trace.json
```

预期：runner 产出 `out/trace.json` 与 verdict；gates 逐条输出 01–10 的 PASS/FAIL/SKIP。先读 trace 顶层：规格指纹、局数、种子集；再按画像分组读每局 `time`（存活秒数）、`kills`、`accuracy`、`max1sDamage`、`softlock`、轨迹指纹。

对照闸门口径读 verdict：01 编译通过、02 首屏非空、03 无 error、04 有击杀、05 无软锁、06 指纹一致、07 难度带内（老手均值 90–200s）、08 击杀密度、09 命中率带内（0.30–0.75）、10 爆发公平（最大 1s 掉血 ≤40）。交付判定要求 fail=0 且 skip=0；SKIP 不计通过。

再跑审计四条做结构性对照：

```powershell
node scripts/gates-audit.mjs --trace out\trace.json
```

预期：A01 种子独立性、A02 画像区分度、A03 承伤下限、A04 击杀密度四条结论。可对照 `evidence/audit-baseline.json` 九局明细：rookie 77.25/61.27/83.5s，veteran 150/150/98.97s，chaos 74.4/73.05/82.42s，最大 1s 掉血 6–27。

读 trace 时的常见疑问：存活短但击杀正常偏承伤问题；存活短且击杀少偏输出与压力双重问题；命中率低伴随低击杀偏散布或目标选择；爆发超 40 偏瞬时多敌叠加。先定位到指标，再谈调参。

## 五、25–30 分钟：改一个 spec 数值并看闸门反应

目标：走一遍静态校验 → 改数值 → 观察 lint 与闸门反应，理解量纲带与修复边界。

```powershell
# 1) 先对示例规格做静态校验
node scripts/spec-lint.mjs --spec examples\specs\arena-bruiser.json
```

预期：字段存在、类型、量纲带、合法 genre 检查通过；arena / tower-defense / platformer 为合法 genre。量纲带示例：玩家 hp 1–999、speed 60–620；武器 damage 1–40、rate 1–24；敌人 hp 1–9999、speed 30–300、dmg 0–100。

接着复制一份规格到临时位置，改一个数值观察反应：

```powershell
# 2) 复制示例规格（不改动 examples 原件）
Copy-Item examples\specs\arena-bruiser.json out\spec-tweak.json

# 3) 用编辑器把 player.hp 改成越界值（如 5000），再跑 lint
node scripts/spec-lint.mjs --spec out\spec-tweak.json
```

预期：lint 报该字段越界，指出量纲带上界。把值回填到带内（如 300），lint 恢复通过。这一步体会：编译器 clamp 是兜底，规格原值要在带内；越界值先回填再编译，不把 clamp 结果当设计值。

再观察修复闭环的边界：

```powershell
# 有界修复闭环（最多四轮，退出码 0 全过 / 2 触顶拒绝交付）
node scripts/repair-run.mjs --runs 27 --seed 42 --max-rounds 4
```

预期：每轮记录假设、改动参数族、候选哈希、PASS 前→后；PASS 数不增即回滚。对照 `evidence/repair-offline.md`：基线 `f0deefa2` 9 PASS / 1 FAIL，R1–R4 全部 ROLLED_BACK，退出码 2。体会有界修复四把锁：参数族隔离、幅度区间、轮次封顶、回滚条件；闭环不改闸门阈值、不删失败种子。

## 补充：环境段常见问题

Node 版本低于 18 时，部分语法与路径行为不一致，先升级再继续。报 `Cannot find module` 先看当前目录是不是技能根目录，再看脚本路径拼写。自检里平台闸门任务记 SKIP 是预期：本地没有 `gates-plat.mjs`，不是环境装坏了。离线脚本不开浏览器、不联网，不需要启动任何服务；模型端点在本路径不接入。

目录里 `vendor/arena-page-module.js` 是页面模块只读镜像，`lib/arena-runtime.mjs` 是离线加载器；不要在新手阶段改动这两处。`examples/` 下模板与规格示例是只读参照，练习改动复制到 `out/` 临时目录，不覆盖原件。

## 补充：复现校验段的概念解释

指纹分两类：规格指纹由规格字段与编译结果决定，改规格才变；轨迹指纹由画像、种子与局内走向决定，换画像换种子会变。verify 校验同参两遍轨迹指纹一致，证明运行时确定；换 brief 后规格指纹不同，证明规格解析接住了需求，而不是所有 brief 落成同一套默认规格。

如果 `sameParamsMatch` 为 false，优先排查决策是否读取了未复位的内部变量、是否遍历无序集合、是否用了时间戳或随机源未注入。确定性不成立时，存活、击杀、命中率这些统计都只是单次抽样，不能写成稳定结论。

## 补充：trace 与 verdict 段怎么读得快

先看 trace 顶层：规格哈希、局数、种子集、画像清单。再按画像分组，每组看存活最小/均值/最大、击杀、命中率、最大 1s 掉血。对照闸门逐条对：02 看每局 time>0，03 看 errors 空，04 看 kills>0，05 看无软锁，06 看指纹分组一致，07 看老手均值在 90–200s，08 看 kills≥wave−1，09 看命中率 0.30–0.75，10 看最大 1s 掉血 ≤40。

verdict 里 FAIL 项先归类：结构错、数值错还是设计矛盾。结构错回规格补块对齐类型；数值错进有界修复；设计矛盾（brief 自相矛盾）不在自动修复范围。审计四条是结构性补充：种子独立性、画像区分度、承伤下限、击杀密度，和平衡指标互补看。

## 补充：改数值段的边界体会

静态 lint 拦字段存在、类型、量纲带、合法 genre；越界值会被编译器夹到边界，但规格原值要回填到带内。练习时把 hp 改成越界值先看 lint 报错，再回填带内恢复通过，体会“clamp 是兜底不是设计值”。未接线字段（掉落率、回复比例、首领血量等）改了运行时不消费，练习时不要把它们当可调参数。

修复闭环的四把锁在这段也要建立印象：一轮只动一个参数族、幅度守区间、最多四轮、PASS 数不增即回滚。退出码 0 全过、1 有 FAIL、2 触顶拒绝交付；闭环不改闸门阈值、不删失败种子。对照 `repair-offline.md` 案例：四轮候选全部回滚，最终回到基线哈希，这是纪律不是失败污点。

## 补充：30 分钟内不覆盖的内容

模型实测（起 llama-server、跑 model-bench / spec-scaffold）需要本地权重与端点，不在新手路径内；平台、弹幕专属判据尚未落地，只有探针层；在线浏览器复核、真人手感判断不属于离线练习。这些方向的材料分别见 34、35、17、41、46 号参考文档。

## 六、上手后往哪深入

- 闸门逐条深挖：`23-gate-deep-arena.md`、`24-gate-deep-td.md`、`25-gate-deep-plat.md`。
- 规格字段与量纲：`26-spec-schema.md`、`spec-fields.md`。
- 画像种子与 NPC：`27-persona-seed-matrix.md`、`28-npc-utility-ai.md`。
- 修复与平衡：`36-spec-repair-playbook.md`、`37-bounded-repair.md`、`38-numeric-balance.md`。
- 证据与防造假：`48-evidence-index.md`、`49-anti-fraud-checklist.md`。
- 评审口径：`45-reviewer-mindset.md`、`21-review-rubric.md`。

## 补充：各阶段预期输出对照

环境段预期：`node --version` 主版本 ≥18；skill-selftest 逐任务出结论，平台任务 SKIP 属预期。复现段预期：`sameParamsMatch: true`、`differentBriefDiffers: true`，规格指纹为 8 位十六进制。trace 段预期：27 局记录齐全，gates 逐条标 PASS/FAIL/SKIP，审计四条出结论；基线参照老手均值 133s、最大 1s 掉血 27。

改数值段预期：越界值被 lint 拦截并指出带上界；回填带内后 lint 恢复；修复闭环每轮留候选哈希与 PASS 对照，触顶时退出码 2。若实际输出与这些预期不符，先查目录、脚本名、参数拼写，再判断是不是规格本身异常。

## 补充：新手常问的几个判断

问：为什么自检有 SKIP 不算失败？答：离线采不到的检查记 SKIP，不计通过也不计 FAIL；交付判定要求 fail=0 且 skip=0，SKIP 项待在线复核。问：为什么不让模型端点进新手路径？答：模型实测需要本地权重与端点，属于独立一层；新手先把离线确定性链路跑通。问：改 examples 里的规格可以吗？答：练习复制到 `out/`，不覆盖示例原件。问：指纹变了是不是跑错了？答：先确认是否改了规格、换了画像或种子；同参两遍才要求一致。

问：trace 里命中率很低怎么办？答：先看是散布过大还是目标选择散乱，再对照武器 spread 与聚焦倾向，不先改闸门阈值。问：存活偏短先动哪个参数？答：按血条、敌方伤害、波次密度、时长顺序排查，一轮只动一族。问：修复四轮没过算成功吗？答：不算，退出码 2 是拒绝交付，留人工判断。

## 补充：30 分钟后的练习建议

跑通本路径后，可以选一个示例规格，走一遍完整闭环：lint → 27 局跑局 → gates/audit 判定 → 看 FAIL 类型 → 复制规格改一个参数族 → 重跑观察闸门反应。练习时对照 `36-spec-repair-playbook.md` 的 FAIL 分派表与 `37-bounded-repair.md` 的有界区间，体会单族小步与回滚纪律。

再往上读证据链：`48-evidence-index.md` 按文件找记录，`49-anti-fraud-checklist.md` 自查结论是否可采信。模型层、塔防与平台案例、评审口径按第六节列表深入。

## 七、30 分钟达标自检

- [ ] `node --version` ≥18，`skill-selftest.mjs` 跑通，SKIP 项口径理解。
- [ ] `runner.mjs --verify` 两轮一致、换 brief 指纹不同。
- [ ] 能从 trace 读出三画像存活、击杀、命中率、承伤、软锁与指纹。
- [ ] 认得十条 arena 闸门与四条审计，交付判定 fail=0 且 skip=0。
- [ ] 改过一个越界数值，看到 lint 拦截并回填到带内。
- [ ] 理解有界修复回滚纪律与退出码 0/1/2 含义。

## 补充：新手上手的节奏建议

第一段先不求读懂每个阈值，把环境跑通、看到自检结论即可；第二段理解“同参可复现”为什么是统计前提；第三段学会从 trace 找存活、击杀、命中率、承伤四类指标并对照闸门；第四段建立量纲带与有界修复的直觉。每段卡住时先回到对应命令重跑，确认是环境问题还是规格问题，不要在没跑通前硬读细节文档。

练习中保留自己跑局的 `out/` 记录，便于和归档基线对照；但交付材料引用的是 `evidence/` 归档，临时记录不写成最终证据。改规格始终复制到临时位置，examples 原件只读。遇到平台、弹幕相关问题，先记住当前只有探针层、无专属闸门，不要按 arena 十条去套。

## 补充：术语小抄

spec 是规格 JSON；trace 是一次试玩网格的局记录；verdict 是闸门逐条判定；指纹是规格或轨迹的 8 位十六进制哈希；画像 rookie/veteran/chaos 对应新手、老手、乱序三种决策倾向；种子是 RNG 起始值；SKIP 是离线采不到、不计通过；有界修复是守区间、守轮次、可回滚的自动调参闭环。

## 补充：新手最容易卡住的三处

第一处是目录：命令要在技能根目录执行，路径写错会报模块找不到；先用 `Get-ChildItem scripts -Filter *.mjs` 确认脚本清单。第二处是 SKIP 口径：自检里平台任务 SKIP 不是报错，不要去找不存在的 `gates-plat.mjs`。第三处是把探针当闸门：平台、弹幕目前只有行为探针，读数时不要套 arena 十条判定。

卡住时先重跑对应命令看原始输出，区分环境问题与规格问题；环境不通先修环境，规格异常再回到 lint 与 trace 定位。30 分钟目标是跑通离线基线链路，不是调出战无不胜的数值；平衡手感与模型实测留到后续阶段。

## 补充：完成本路径后的判断标准

能独立跑出自检结论、看到 verify 双项为真、从 trace 读出四类指标、对得上十条闸门与四条审计、复制规格改一个越界值并被 lint 拦下，就算完成上手。之后再按兴趣深入模型层、品类案例与评审口径，不必在第一遍贪多求全。

## 八、边界

本路径覆盖离线基础链路；模型实测、在线浏览器复核、平台弹幕专属闸门不在 30 分钟范围内。命令里的种子集、局数、阈值以当前脚本常量为准；换脚本版本后重新核对预期输出。未跑的模型档位与品类 brief 不在本路径演示，引用结论见 evidence 索引。
