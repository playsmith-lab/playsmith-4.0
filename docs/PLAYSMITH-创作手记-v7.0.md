# PLAYSMITH 创作手记 v7.0

日期：2026-12-04　　范围：arena / 塔防离线验收、本地小模型实测证据口径、有界修复与闸门变异记录。

版本关系：本稿在 v6.0（约两千字）基础上扩写；v5.0、v6.0 原稿保留未改。文中所有通过率、存活时长、命中率、波次、帧号、哈希均来自仓库 evidence/ 目录与 work-arena/ 运行轨迹；没有原始记录支撑的效率数字一律不写，未执行的项目一律标“未跑”。

## 一、我们要解决的问题：看起来对，玩起来错，修一轮崩一轮

### 1.1 观察到的三类翻车

这套工具链面向 0.5B–3B 的本地小模型。在前期在环试验里，我们反复看到同一类翻车，症状可以分成三层：

- 文本层看起来对：模型输出的 JSON 结构大体像那么回事，标题、敌人、血量、波次都填了，句子通顺，人扫一眼挑不出毛病。
- 玩起来错：真进状态机跑局，才发现品类不对、字段类型不对、必填块整块缺失、循环断在第一步，或者第三波之后经济曲线走平。这类问题文本里看不出来，只有试玩统计量能暴露。
- 修一轮崩一轮：把错误清单回喂给模型做修复，下一轮不是把旧错误消掉，而是换一批新错误；字段越改越缺，结构越改越散。2026-12-01 的 0.5B 历史记录里，错误数从第一轮 5 条涨到第二轮 8 条（证据 evidence/model-inloop-local-05b.json）；2026-12-04 本轮 0.5B 批量试验里，两轮修复后模型直接退化成空对象 {}，五条错误一条没消（evidence/model-bench-result.json）。
工程复盘文档（docs/ENGINEERING-NOTES.md）把最贵的三次错误归到同一根因：不是代码写错，而是判据本身不成立。阈值宽到没有判别力、品类错配被放过、把“没跑”写成“跑过”——代码跑得越顺、报告越漂亮，错得越远。

### 1.2 为什么只让模型填声明式规格，不写代码

架构上的关键取舍，是把“写代码”从模型手里拿走（docs/ARCHITECTURE.md）。0.5B–3B 的小模型写不出稳定的游戏循环，但有机会填对十几个字段的 JSON。于是链路被压成：

- 模型当策划：只回答有几个敌人、多少血、子弹多快、第几波、死了重开还是回检查点，产出一份声明式规格 JSON。
- 编译器当工程师：把规格翻成确定性状态机；不自洽的字段在运行前当场打回，不生成可玩页面；越界数值由编译器 clamp 到带内。
- 闸门当验收：27 局离线试玩的统计量逐项判 PASS / FAIL / SKIP，不靠模型自评“已完成”。
这样划分之后，模型的随机性被限制在“填字段”这一步；坏了也坏得可定位——是哪个字段、哪条闸门、哪一局，trace.json 里都指得到。规格里不写代码、不写评分规则、不写验收流程，这些不属于规格表（references/spec-fields.md）。

## 二、技术实现：规格边界、确定性运行时、试玩网格与有界修复

### 2.1 规格 schema 与 clamp 边界

规格顶层固定为 specVersion、meta、player、enemies、economy、juice、waves 七个块（references/spec-fields.md）。结构错误——缺字段、类型不符、引用未定义敌人类型、genre 不支持——编译器当场打回并列出错误字段，不生成页面；数值越界不保留越界值，由编译器 clamp 到带内。

修复侧的可调参数族同样有硬边界（lib/repair-loop.mjs 顶部 BOUNDS）。补丁只能在下列区间内取步长，越界值再交给编译器 clamp：

*表 2-1　修复补丁的有界区间（lib/repair-loop.mjs BOUNDS）*

| 参数族 | 区间下限 | 区间上限 | 对应补丁杠杆 |
| --- | --- | --- | --- |
| player.hp（血量） | 30 | 400 | 生存族：抬高血量上限 |
| player.iframe（受击无敌秒数） | 0.1 | 1.2 | 生存族：拉长无敌窗口 |
| meta.duration（单局时长上限） | 30 | 300 | 生存族：放宽时长上限 |
| weapon.damage（单发伤害） | 2 | 40 | 武器族：缩短 TTK / 抬击杀 |
| weapon.rate（射速） | 2 | 24 | 武器族：覆盖更密 / 压制命中率 |
| enemy.dmg（敌人单发伤害） | 2 | 20 | 生存 / 爆发族：削峰 |
| waves[].count（每波数量） | 2 | 30 | 波次族：放缓围殴密度 |
| waves[].gap（出场间隔秒） | 0.15 | 2 | 波次族：拉开出场节奏 |

### 2.2 确定性：固定步长 1/60 与 mulberry32 随机数

运行时不依赖浏览器帧率，也不读外部素材：物理步进用固定步长 DT = 1/60 秒，随机数用 mulberry32（references/loop.md；vendor/arena-page-module.js 内注释“fixed step 1/60 · rng mulberry32”）。同一份规格、同一个种子，两次跑出来的状态指纹（hash）必须一致；换 brief 指纹必须不同。可复现性由 `node scripts/runner.mjs --verify` 一次验完，本机结果见 work-arena/final-verify/verify.json：sameParamsMatch = true，differentBriefDiffers = true。

### 2.3 试玩网格：三画像 × 九种子

离线验收网格固定为三画像 rookie（新手）/ veteran（老手）/ chaos（乱序）× 九颗种子 11、42、77、104、135、166、197、228、259，baseSeed 42 派生，共 27 局（scripts/runner.mjs、lib/arena-runtime.mjs 的 personas() 与 seedList(base, 9)）。三画像分别代表下限压力、上限压力与乱序扰动；闸门 07 取老手存活、闸门 09 取命中率带，画像间行为差异由试玩记录对照。

### 2.4 十项硬闸门：各治什么错

arena 十条判据全部按可观察统计量写，不靠模型自述（references/gates.md、scripts/gates.mjs）。任何一项不过就不叫交付；缺字段的项写 SKIP，不算通过。

*表 2-2　arena 十项硬闸门与各自拦截的错误类型*

| 编号 | 闸门 | 治什么错 | 过的判据（可计算口径） |
| --- | --- | --- | --- |
| 01 | 编译通过 | 缺字段 / 类型错 / 品类不支持，规格根本进不了状态机 | normalize 后字段齐、类型对、genre 合法，编译不报错 |
| 02 | 首屏非空 | 打开是空场、无实体、没有初始反馈 | 第一屏有玩家实体和初始敌人，存在初始反馈 |
| 03 | 控制台无 error | 试玩过程出现未捕获异常或红色报错 | 全部试玩过程无 pageerror、无未处理异常 |
| 04 | 核心交互可完成 | 点不动、无反馈，主循环断在第一步 | 主动作可触发、有反馈，主循环走完一轮并记录 time / kills / wave 推进 |
| 05 | 无软锁 | 某局停住无进展，或超时不返回 | 所有对局在时限内结束，不卡死、不无限等待 |
| 06 | 同种子可复现 | 同种子轨迹分叉，指纹对不上 | 同规格同种子两次跑，状态指纹 hash 一致 |
| 07 | 难度带内 | 老手被过早压死；新手白给；难度结构失衡 | 老手存活与波次落在目标难度带；新手可进入但不轻松 |
| 08 | 成长曲线不塌 | 第三波之后经济 / 击杀曲线走平，成长不再增长 | 升级、击杀随波次推进成立（当前为 kills ≥ wave−1 粗判据） |
| 09 | TTK 与命中率达标 | 命中 / 击杀过高打不动；三画像轨迹雷同 | 命中 / 击杀在带内；三画像行为轨迹有差异 |
| 10 | 1 秒爆发公平 | 1 秒内掉血超出玩家反应幅度 | 最大 1 秒掉血落在可反应范围（上限 40） |

阈值是在复盘里收窄的：命中率最早写成 8%–95%，几乎全空也能过，等于装饰；老手存活最早写成 60–400s，难度塌了和难度爆了都能过。现在命中率带 30%–75%，老手存活带 90–200s（docs/ENGINEERING-NOTES.md 复盘 1；scripts/gates.mjs judge()）。

### 2.5 有界修复：一次一个参数族，不涨回滚，最多四轮

修复闭环（lib/repair-loop.mjs + scripts/repair-run.mjs）的纪律写死在代码里，不依赖执行者自觉：

- 一轮只动一个参数族：取第一个 FAIL 闸门，从该闸门的补丁菜单里选一处有界改动，记录假设、改动前后数值与候选哈希。
- 不涨就回滚：候选规格重跑后 PASS 数不增，回滚到上一版；PASS 数增加才保留。不允许把回滚前的坏版本留在最终规格里。
- 最多 4 轮：四轮修不动，闭环按纪律拒绝交付，退出码 2，打印“4 轮未过，拒绝交付”，不再反复 spin。
- 判分信号全部来自 gates.mjs 的逐项结论；修复循环只读结论，不复制、不放宽任何阈值；不改 gates.mjs、不删失败种子、不放宽阈值，修复只动规格参数。
### 2.6 离线运行时：怎么从页面里抽出来

离线验收不开浏览器、不联网、零 npm 依赖。运行时来源与加载方式记录在 references/offline-runtime.md：

- vendor 逐字节镜像：vendor/arena-page-module.js 抽自页面 page/index.html 的 `<script type="module">` 整段原始内容，共 460,928 字节，SHA256 为 CB789A9CD624B9734AB9773C0041F45B888FD1E363F7C39AF9C0C23FA961A119；尾部自举调用 I9();__psBootGate(); 整段砍掉。该抽取件是页面源码镜像，不许改，改了哈希对不上。
- node:vm + Proxy 桩：lib/arena-runtime.mjs 用 node:vm 建上下文，Proxy 伪造 document / window / location / navigator——任意属性访问返回可调用 Proxy，Symbol.iterator 为空迭代器；加载 vendor 件后按压缩名字取函数，再导出稳定 API。纯 Node，加载时不跑异步任务。
与页面同源的哈希证据（离线实测，references/offline-runtime.md；逐条对照见 evidence/page-parity.md）：

*表 2-3　三条同源规格哈希与对照状态*

| spec hash | brief / 规格 | 来源 | 对照结论 |
| --- | --- | --- | --- |
| 92938d38 | 内置 final 规格 · neon-requiem | 页面 I0.report / runner 内置规格 | 本次 runner 复跑一致；内嵌报告 final.score = 100，与页面文案一致 |
| f0deefa2 | 做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟 | run-out-brief 轨迹 / 本次 runner 复跑 | 本次 runner 复跑一致 |
| 38b97c2e | 慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局 | run-out-verify 轨迹（verify 第三轮 brief） | 本次离线复算一致 |
| 35ab9509 | 默认 brief（早期实测记录，本次未复算） | 历史记录 | 未复核，不并入通过统计 |

已知边界（不藏）：内嵌报告里的逐局样本与 replayHash 是浏览器会话录制件；离线本地两轮复跑指纹一致（--verify PASS），个别内嵌样本 hash 与离线复跑不完全相同，属录制件与当前抽取构建的差异，不影响规格哈希与闸门结论。

## 三、塔防接入：四条专属判据与变异反验

### 3.1 为什么塔防要单独一套闸门

最贵的一次复盘是品类错配：拿“做一个塔防，敌人沿路走，放塔挡住”当 brief，链路编译出 genre=lanes，arena 十条闸门却全部 PASS，出了一份漂亮的十连绿——用户要塔防，系统给了车道射击，验收报告说完美。根因是原判据只回答“这个规格在它自己品类里做得怎么样”，不回答“这是不是用户要的品类”。

修复方式是在 gates.mjs 的 judge() 之前加入口守卫：brief 命中塔防词（塔防 / 守塔 / 防御塔 / tower defense 等）而编译出的 genre 不是 tower-defense，直接 exit 2，不出具 PASS（docs/ENGINEERING-NOTES.md 复盘 2；docs/VERIFY.md V6）。arena 十条闸门不套到塔防上，塔防由独立的 scripts/gates-td.mjs 判四条专属判据（references/gates-td.md）。

### 3.2 四条判据与本次实测值

测试场景：防守局 1800 帧（30 秒）× 种子 1、7、24；逼漏局 4200 帧（70 秒）× 种子 1、7——路径走完约需 47 秒，1800 帧内敌人到不了终点，所以逼漏局必须加长。结果 4 PASS / 0 FAIL / 0 SKIP，判定交付（evidence/td-verdict.md、td-verdict.json）。

*表 3-1　塔防四条闸门判据与逐种子实测值*

| 编号 | 判据 | 可计算口径 | 本次实测（种子 1 / 7 / 24，逼漏局 1、7） |
| --- | --- | --- | --- |
| TD-01 | 波次推进（无卡波） | 终局 wave ≥ 2；第 2 波开出帧 ≤ 1200；波次不倒退；同格连续停留 ≤ 1400 帧 | seed 1：波 2，第 2 波 @833 帧，最长同格停留 110；seed 7：波 3，@835 帧，停留 124；seed 24：波 2，@926 帧，停留 101 |
| TD-02 | 漏怪扣命（扣得动、有下限、不回血） | drops ≥ 1；每次下降量 = −1；全程 lives ≥ 0；无上升段；终局 lives = 10 − drops | 两个逼漏种子各漏 8 只，生命 10 → 2，终局 2/2，最低 2；restored = 0，badDelta = 0，无回补、无多扣 |
| TD-03 | 经济 / 成长曲线（不塌、不爆） | kills ≥ 5；产出/消耗 ∈ [0.1, 5]；金币 ∈ [0, 800]；后半程分数高于前半程 | seed 1：击杀 17，产出/消耗 0.54，金币 [0, 74]，分数 80→170；seed 7：击杀 19，0.61，金币 [0, 74]，80→190；seed 24：击杀 22，0.70，金币 [0, 82]，120→220 |
| TD-04 | 防御开火生效（塔建得起来、打得中） | towers ≥ 3；kills ≥ 1；场上同时峰值敌人 ≥ 3 | 塔 5 / 5 / 5；击杀 17 / 19 / 22；峰值敌人 10 / 10 / 10 |

### 3.3 变异反验：破坏真的会被拦下

闸门不是摆设。在模板副本上做过三类定向破坏，原模板未改动；被对应判据拦下，退出码 1（references/gates-td.md 变异验证记录）：

*表 3-2　塔防定向破坏反验记录*

| 破坏（副本上） | 被拦下的闸门 | 现象与退出码 |
| --- | --- | --- |
| 删掉漏怪分支的 lives-- | TD-02（drops = 0，扣命不生效） | 退出码 1 |
| 删掉击杀奖励 score += 10 / gold += 8 | TD-03、TD-04（0 收益 / 0 击杀） | 退出码 1 |
| 删掉 nextWave() 里的 wave++ | TD-01（波次卡在第 1 波） | 退出码 1 |

## 四、本地小模型实测：0.5B 做不到，1.5B 才有可用输出

### 4.1 本轮实测配置（2026-12-04 本机真跑）

本轮在本机起本地 llama.cpp 端点跑批量实测，所有数字来自本机进程输出（evidence/model-bench-0.5b-llamacpp.md、evidence/model-bench-result.json）：

*表 4-1　本轮 0.5B 实测环境与命令口径*

| 项 | 值 |
| --- | --- |
| 推理运行时 | C:\Program Files\Loomy\resources\local-model-runtime\win32-x64\llama-server.exe（本机已有，未安装新软件、未联网下载） |
| 模型权重 | llm-bench\models\qwen2.5-0.5b-instruct-q4_k_m.gguf（491,400,032 字节） |
| 参数 / 量化 / 上下文 | n_params 630,167,424；ftype Q4_K - Medium；n_ctx 2048；CPU 4 线程；-n 384 |
| 端点 | http://127.0.0.1:8082/v1（OpenAI 兼容，仅本机监听） |
| 评测脚本 | 仓库自带 scripts/model-bench.mjs（未改动） |
| brief | 做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟 |
| 试验规模 | N = 5 次尝试；每次最多 2 轮修复；每次匹配 27 局；三画像 × 九种子 |
| 总耗时 | 361.5 秒，退出码 0 |

### 4.2 汇总结果

- 编译（schema）成功：0 / 5（0%）。
- 进入闸门判分的次数：0——编译都没过，没有一局进入闸门。
- 闸门全过：0；分母为 0，通过率记 null，不记 0%。
- 平均修复轮次：2.00 轮，打满上限仍未救回。
- 单次首轮耗时：80.4s / 51.8s / 60.9s / 61.7s / 51.9s（五次，顺序对应 trial 1–5）。
### 4.3 逐次失败样例与坏字段

五次试验结论均为 REJECTED，各 3 轮（首轮 + 2 轮修复）。首轮要么 JSON 解析失败，要么输出截断；修复两轮后模型只回了一个空对象 {}，五条校验错误一条都没消掉。

*表 4-2　N=5 逐次失败记录（evidence/model-bench-result.json trials）*

| 试验 | 首轮失败 | 第 2 / 3 轮错误字段 | 最终失败清单 |
| --- | --- | --- | --- |
| 1 | parse: Bad control character in string literal in JSON at position 489（line 29 column 14）；finish_reason: length | 输出 {}，5 条错误 | specVersion 不符: undefined；meta 缺失；player 缺失；enemies 为空或非法；waves 为空或非数组 |
| 2 | parse: Expected ',' or ']' after array element in JSON at position 891（line 47 column 6）；finish_reason: length | 输出 {}，5 条错误 | 同上五条 |
| 3 | parse: Expected ',' or ']' after array element in JSON at position 891（line 47 column 6）；finish_reason: length | 输出 {}，5 条错误 | 同上五条 |
| 4 | parse: Expected ',' or ']' after array element in JSON at position 891（line 47 column 6）；finish_reason: length | 输出 {}，5 条错误 | 同上五条 |
| 5 | parse: Expected ',' or ']' after array element in JSON at position 891（line 47 column 6）；finish_reason: length | 输出 {}，5 条错误 | 同上五条 |

### 4.4 失败模式：不是“差一点”，是结构层就崩了

对照原始响应逐条看，坏法集中在结构层，而不是数值差一点：

- 非法键名：输出里出现 `"dash?: {` 这种带问号的键名，JSON 直接解析失败。
- 类型填错：armor 该给数值，模型写成对象；palette 该给配色名，给成数组；difficulty 该给难度档字符串，给成数字。
- 必填块整块缺失：首轮输出被 384 补全上限截断（finish_reason: length），修复轮 stop 之后只回 {}；规格远未写完，enemies、waves 两个必填块整块没写出来。
- 修复无效：两轮把错误清单回喂之后，五条错误一条都没消掉，模型只会重写一遍同样的坏结构，最后退化成空对象 {}。
这与 2026-12-01 历史记录观察到的规律一致：差距不在“会不会写代码”，在“能不能按 schema 填对”。

### 4.5 与 2026-12-01 历史证据的对照（两份不同时间点，不混）

*表 4-3　本地小模型在环实测时间线*

| 时间 | 模型 / 量化 | 端点 | brief 口径 | 结论 | 证据文件 |
| --- | --- | --- | --- | --- | --- |
| 2026-12-01 | qwen2.5-0.5b q4_k_m | 127.0.0.1:8080/v1 | 三条路线塔防：5 波、两种塔、漏怪扣命、单局 3 分钟（briefHash 8ae0d959） | 2 轮修复后 FAIL；首轮 5 条错误，二轮 8 条 | evidence/model-inloop-local-05b.json |
| 2026-12-01 | qwen2.5-1.5b q4_k_m | 127.0.0.1:8081/v1 | 同上塔防 brief | 1 轮即 PASS，errors = [] | evidence/model-inloop-local-15b.json |
| 2026-12-04 | qwen2.5-0.5b q4_k_m | 127.0.0.1:8082/v1 | 一命弹幕竞技场 brief | N=5，编译 0/5，平均修复 2.00 轮 | evidence/model-bench-result.json + model-bench-0.5b-llamacpp.md |

2026-12-01 0.5B 那一轮的最终错误清单（model-inloop-local-05b.json finalErrors）：genre does not match brief: survival；verb invalid: 玩家选择关卡；verb invalid: 玩家在关卡内完成战斗；verb invalid: 玩家在关卡内获得胜利；metric invalid: {"name":"胜利","target":"玩家"}；metric invalid: {"name":"奖励","target":"玩家"}；nonGoals needs >= 2；firstMinute too short。同一份塔防 brief，1.5B 一轮通过，genre = tower-defense，动词与指标字段全部合法（model-inloop-local-15b.json）。

两条历史云端记录（endpoint https://text.pollinations.ai，model openai）：model-inloop.json 1 轮 PASS；model-inloop-repair.json 2 轮 PASS。这两条不是本地小模型样本，单列，不并入本地模型统计。

### 4.6 结论与适用边界

能下的结论只有一条：在这条 brief、这台机器、这个端点实现上，0.5B（Q4_K_M）产不出可编译的合规规格；1.5B 有一次可用输出（历史单次样本）。产品把本地模型下限定在 1.5B，与该判断一致。本手记不宣称 0.5B 已可适配小模型链路，也不把 0/5 说成 0% 通过率之外的任何成绩。

- 适用边界：只对应这一个模型（0.5B / Q4_K_M）、这一台机器（CPU 4 线程）、这一个端点实现（llama.cpp）；只跑了 arena 类 brief 一条，N=5；TD 类 brief 未计入闸门口径。
- 未做：1.5B / 3B 的同口径复测（当前机器只有 0.5B 权重）；“1.5B 能否稳定过闸门”仍是历史单次样本，不是实测通过率。
- 环境备注：Python 未安装 torch（导入失败，见 model-bench-result.json machine.python）；Ollama 安装包在本机静默安装失败（exit 1），未使用；运行时来自本机已有的 Loomy 内置 llama.cpp。
## 五、真实失败与返工：拒绝交付的那一局，和口径分清的过程

### 5.1 三条规格基线对照

*表 5-1　三条可复核基线与一条未复核记录*

| spec hash | brief | 局数 | 结果 | 判定 | 证据 |
| --- | --- | --- | --- | --- | --- |
| 92938d38 | 内置 final 规格 · neon-requiem | 27 | 10 PASS / 0 FAIL | 交付 | work-arena/final-A/verdict.md 与 trace.json（check-B、final-B、run-out 同结论） |
| f0deefa2 | 一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟 | 27 | 9 PASS / 1 FAIL | 拒绝交付 | work-arena/run-out-brief/verdict.md 与 trace.json |
| 38b97c2e | 慢节奏生存：敌人血厚但少，靠闪避和蓄力射击，五分钟一局 | 27 | 10 PASS / 0 FAIL | 交付 | work-arena/final-C/verdict.md 与 trace.json |
| 35ab9509 | 默认 brief（早期记录，本次未复算） | — | 未复核 | 不并入通过统计 | evidence/page-parity.md 历史记录 |

92938d38 逐闸门证据（final-A/verdict.md）：02 最短单局 61.27s；03 0/27 局有 error；04 27/27 局产生击杀；05 0 局软锁；06 0 组同种子指纹分叉；07 老手平均存活 144s（带 60–300s）；09 平均命中率 51.0%；10 最大 1 秒掉血 21（上限 40）。38b97c2e：02 最短 55.5s；07 老手平均存活 258s；09 命中率 43.0%；10 最大掉血 20。

### 5.2 f0deefa2：四轮有界修复全部回滚，拒绝交付

f0deefa2 基线 9 PASS / 1 FAIL，唯一未过闸门是 07 难度带内。两处留存记录的存活数字口径不同，分别照录：work-arena/run-out-brief/verdict.md 记老手平均存活 33s（带 60–300s）；离线复跑 evidence/repair-offline.md 的 R0 记老手平均存活 30s（带 90–200s）。两次采样的带子版本不同，但 FAIL 结论一致。

离线复跑命令：node scripts/repair-run.mjs --runs 27 --seed 42 --max-rounds 4，纯 Node 离线、不开浏览器、不联网、零 npm 依赖。基线其余闸门证据（repair-offline.md R0）：02 最短单局 22.18s；03 0/27 局有 error；04 27/27 局产生击杀；05 0 局软锁；06 0 组指纹分叉；08 kills ≥ wave−1；09 平均命中率 50.6%（带 30–75%）；10 最大 1 秒掉血 20（上限 40）。

*表 5-2　f0deefa2 四轮有界修复记录（evidence/repair-offline.md）*

| 轮次 | 闸门 | 假设 | 改动（参数 前→后） | 候选哈希 | PASS 前→后 | 老手存活 | 09 命中率 | 10 最大 1s 掉血 | 判定 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R1 | 07 难度带内 | 老手血条偏薄，前期接触伤害把血线压穿；抬高血量上限 | player.hp 70 → 91（×1.30） | f15311a4 | 9 → 9 | 36s | 55.0% | 22 | ROLLED_BACK（pass 数未增，回滚） |
| R2 | 07 难度带内 | 敌人接触 / 弹幕单发伤害过高；统一下调敌人输出 | drone.dmg 12→10；weaver.dmg 10→9；weaver.fire.dmg 8→7；charger.dmg 20→17；splitter.dmg 14→12；mite.dmg 6→5；warden.dmg 24→20（均 ×0.85） | 39cdde40 | 9 → 9 | 34s | 52.9% | 17 | ROLLED_BACK（pass 数未增，回滚） |
| R3 | 07 难度带内 | 前期刷怪密、间隔短，老手被围殴；放缓波次密度 | 各波 count 6→5 / 12→10 / 16→14 / 18→15 / 22→19 / 20→17 / 16→14 / 16→14（×0.85）；gap 0.7→0.8 / 0.38→0.4 / 0.34→0.4 / 0.3→0.3 / 0.26→0.3 / 0.24→0.3 / 0.28→0.3 / 0.2→0.2（×1.15） | 9f4bc7f4 | 9 → 9 | 35s | 51.5% | 20 | ROLLED_BACK（pass 数未增，回滚） |
| R4 | 07 难度带内 | 单局时长上限压着存活时间，受击无敌窗口偏短；放宽时长并拉长无敌 | meta.duration 60 → 150；player.iframe 0.85 → 1.1（×1.25） | 9cdf9a45 | 9 → 9 | 32s | 53.1% | 14 | ROLLED_BACK（pass 数未增，回滚） |

四轮候选只把老手平均存活从 30s 抬到 32–36s，离 90s 下限仍差一截；07 始终 FAIL，PASS 数停在 9，按回滚纪律全部退回基线。回滚后最终规格与基线一致：meta.duration = 60、player.hp = 70，无补丁残留。FINAL 规格哈希 f0deefa2（v1 判据；现版本 `repair-loop.mjs:549` 已改为 score 连续分数判据，同组补丁会判 ACCEPTED，复跑以 repair-verdict.md 为准），9 PASS / 1 FAIL / 0 SKIP，未达到 10/10，CLI 退出码 2，打印“4 轮未过，拒绝交付”。同参数连跑两次，最终哈希、PASS/FAIL/SKIP、四轮候选哈希两轮完全对齐（repair-offline.md 确定性复跑核对表）。

结论：单族有界补丁不足以把老手存活抬进难度带，本轮闭环留人工判断——需要组合放宽生存压力，或重写 brief 的难度预期。这是真实复跑记录，没有硬凑通过。

### 5.3 页面录制件与离线复跑的分叉

内置 final 规格下，页面那一跑与 runner 那一跑在可比闸门上结论一致、spec hash 同为 92938d38（evidence/page-parity.md 第二节）。但内嵌报告的逐局样本来自浏览器会话录制件；离线本地两轮复跑指纹一致，个别内嵌样本 hash 与离线复跑不完全相同——已知分叉点出现在 veteran / seed42 这一格。按 references/offline-runtime.md 的口径，这类差异属录制件与当前抽取构建的差异，不影响规格哈希与闸门结论；page-parity.md 里不可比的项（页面 band_rookie / spread，runner 的 02 / 03）已单列“不可比”，不算一致也不算不一致。

### 5.4 三个局数口径：18 局、27 局、totalRuns = 27

早期材料里这三个数字被混着引用过，后来按 README「局数口径」一节分清，三者不是一回事：

*表 5-3　三个局数口径对照（README.md 局数口径一节）*

| 口径 | 数字 | 含义 | 采样构成 |
| --- | --- | --- | --- |
| 页面工作台演示 | 18 局 | 页面里那一跑的演示数字 | 6 种敌人 × 3 画像 |
| 离线完整验收 | 27 局 | runner.mjs --runs 27 --seed 42 执行的单轮满采样 | 3 画像 × 9 种子（11/42/77/104/135/166/197/228/259） |
| 页面 evidence.totalRuns | 27 | baseline + 2 轮修复 = 3 轮 × 9 局的累计次数；evidence.samples 只有最后一轮的 9 条 | 每轮 9 局：3 画像 × 3 种子（11/42/77） |

页面与 runner 同为 27，但种子集不同、每画像采样份数不同：页面 n=3/画像，runner n=9/画像。汇总指标（存活 / 击杀 / 命中率）只看方向，不逐值对齐。page-parity.md 第三节留了对照表：页面 final aggregate 总击杀 789、命中率 51.3%、平均存活 91.1s；runner 总击杀 2708、命中率 48.0%。

### 5.5 闸门变异测试：23 个定向破坏，拦下 12 个

为度量闸门的检出面，在母本规格 92938d38 上做了 23 个定向变异体，每个 9 局（3 画像 × 3 种子，baseSeed 42），离线运行时，判分来自子进程 gates.mjs，未改 runner / lib / gates 判据，未补证据（evidence/mutation-report.md、mutation-report.json）。

- 被闸门拦下（≥1 条 FAIL）：12 个；幸存（无 FAIL）：11 个；FAIL 捕获率 52.2%，达标阈值 50%，判定达标（退 0）。
- 拦下分布：04 核心交互 S02、S18；07 难度带 S01、S02、S04、S09、S10、S11、S16、S18、S19、S20、R02；08 成长曲线 S02、S18；09 TTK / 命中率 S02、S03、S18、R02。
- 幸存盲区如实记录：难度带只压老手存活下限、不压上限，护甲拉满（S15）、回复拉满（S07）这类把游戏变简单的方向不会被 FAIL；掉落率、拾取半径、首领血量等参数在当前样本里无可观察差异；09 只看命中率带，不直接比对三画像轨迹是否雷同。不为了捕获率好看改判据。
## 六、还没解决的问题（不粉饰）

- 平台跳跃（examples/templates/skyline-run.html）与弹幕（examples/templates/orbit-bullet.html）目前只有行为探针（behavior-probe.mjs / behavior-coverage.mjs）跑域指标与状态覆盖，没有专属闸门；任何材料不得写成这两类已过闸门验收。
- 难度带只压下限，没有压上限：把玩家改得更强（护甲拉满、回复拉满）不会被 FAIL；这是已声明的已知盲区，不是漏判后忘记补。
- 闸门 08 仍是粗判据：kills ≥ wave−1 只能抓到“完全打不动”，抓不到“前五波很猛、后五波哑火”的斜率塌。要判斜率得先在 trace 里采每波击杀分布，牵动 runner 与运行时两个采样口径，27 局基线要全部重跑并重标定带子，本轮未做（docs/ENGINEERING-NOTES.md 复盘 5）。
- 公开仓库已发布：https://github.com/playsmith-lab/playsmith-3.0（Public，main）；HEAD 以 `git ls-remote origin refs/heads/main` 为准。CI 已入库并跑绿：`.github/workflows/verify.yml`（提交 `d92ce3c`），Actions run 47267949195 的 Node 18 / 20 矩阵均 success（docs/PUBLISH.md）。
- 本地模型实测：0.5B 编译成功率 0/5；3B 档未跑；1.5B 只有 2026-12-01 单次 PASS 样本，未在本轮同口径复测。
- 页面内联的 10 条判据文本尚未同步到收紧后的数值，差异清单见 evidence/page-parity.md（docs/VERIFY.md V8，部分一致）；page/index.html 视觉 / 布局 / 交互冻结，本轮未改动。
- 本套闸门只证明“不至于没法玩”，不证明“好玩”；好玩要真人坐下来说了算。
## 七、工具与素材：纯手写，本机离线

素材来源：页面、三个技能包、工具、文档均为原创手写，未使用第三方美术素材、图片或音频（README.md 许可与来源）。运行时固定步长 1/60、mulberry32 RNG，无外部素材依赖。

*表 7-1　本机工具链与版本*

| 工具 / 环境 | 版本 / 路径 | 用途 |
| --- | --- | --- |
| Node.js | v22.23.2（engines ≥ 18） | runner / gates / 模型实测台全部脚本运行时；零 npm 依赖 |
| Python | 3.13.18 | 文档生成与 gaze 自检；torch 未安装 |
| python-docx | 1.2.0 | 本手记 docx 读写 |
| llama.cpp 本地端点 | Loomy 内置 llama-server.exe，127.0.0.1:8082/v1，n_ctx 2048，CPU 4 线程 | 0.5B 本地在环实测 |
| 仓库自带脚本 | scripts/runner.mjs、gates.mjs、gates-td.mjs、repair-run.mjs、model-bench.mjs、behavior-probe.mjs、behavior-coverage.mjs、parity-check.mjs、mutate-gates.mjs、spec-scaffold.mjs | 离线验收、判分、修复闭环、模型实测、探针与覆盖 |

## 八、引用的证据文件清单

下列文件位于 PLAYSMITH-source 仓库内或 work-arena/ 运行目录；手记中每条数字都能回到对应文件复核。

*表 8-1　手记引用证据一览*

| 证据文件（相对 PLAYSMITH-source） | 记录内容 |
| --- | --- |
| skills/playsmith-3.0/evidence/model-bench-result.json | 本轮 0.5B N=5 实测汇总与逐 trial 原始响应、错误清单、耗时 |
| skills/playsmith-3.0/evidence/model-bench-0.5b-llamacpp.md | 本轮实测环境、命令、逐次结果、失败模式与适用边界 |
| evidence/model-inloop-local-05b.json | 2026-12-01 0.5B 两轮 FAIL 原始记录与 finalErrors |
| evidence/model-inloop-local-15b.json | 2026-12-01 1.5B 一轮 PASS 原始记录 |
| evidence/model-inloop.json | 云端 openai 样本，1 轮 PASS（非本地模型样本） |
| evidence/model-inloop-repair.json | 云端 openai 样本，2 轮 PASS（非本地模型样本） |
| skills/playsmith-3.0/evidence/td-verdict.md | 塔防四条闸门验收报告（人读） |
| skills/playsmith-3.0/evidence/td-verdict.json | 塔防逐种子事件轨迹与判定（机读） |
| skills/playsmith-3.0/evidence/page-parity.md | 页面 × runner 闸门逐项对照、三画像汇总指标与口径差异 |
| skills/playsmith-3.0/evidence/repair-offline.md | f0deefa2 四轮有界修复逐轮记录与确定性复跑核对 |
| skills/playsmith-3.0/evidence/mutation-report.md | 23 个变异体 × 十闸门矩阵、逐体数值证据与幸存盲区 |
| skills/playsmith-3.0/evidence/mutation-report.json | 变异测试机读元数据与母本规格 |
| work-arena/final-A/verdict.md、trace.json | 92938d38 27 局 10/10 PASS 验收轨迹 |
| work-arena/run-out-brief/verdict.md、trace.json | f0deefa2 27 局 9 PASS / 1 FAIL 验收轨迹 |
| work-arena/final-C/verdict.md、trace.json | 38b97c2e 27 局 10/10 PASS 验收轨迹 |
| work-arena/final-verify/verify.json | 可复现性核对：同参数两轮一致、换 brief 指纹不同 |
| references/gates.md / gates-td.md / spec-fields.md / offline-runtime.md / loop.md / failure-atlas.md | 判据、字段表、离线运行时、闭环与常见崩法的口径文档 |
| lib/repair-loop.mjs、scripts/runner.mjs、gates.mjs、gates-td.mjs、model-bench.mjs | 修复闭环、试玩网格、判据与实测台源码 |
| vendor/arena-page-module.js | 页面脚本逐字节镜像（460,928 字节，SHA256 CB789A9C…A961A119） |

## 九、口径声明

本手记所有数字来自仓库 evidence/ 与 work-arena/ 留存的原始 trace、verdict 与 JSON 记录；未跑的一律标未跑，不写估算通过率，不把 SKIP 或 not_run 算成通过。
