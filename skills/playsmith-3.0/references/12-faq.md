# 常见问题（20 问）

## 一、使用类

**Q1：需要联网吗？**
不需要。全部离线，零 npm 依赖，Node ≥ 18 即可。

**Q2：需要 GPU 吗？**
仿真不需要。跑本地小模型实测才需要（CPU 也能跑，1.5B q4 约 40–70 秒/次）。

**Q3：支持哪些品类？**
arena（弹幕竞技场）、tower-defense（塔防）、platformer（平台跳跃）。三个品类闸门分开。

**Q4：生成的游戏是什么格式？**
单文件 HTML，双击即玩，无外部依赖。

**Q5：能商用吗？**
MIT 协议，可以。但生成的美术资源版权需自行确认。

## 二、规格类

**Q6：spec 里最常写错的字段是哪个？**
`weapon.speed`。模型爱写 5，合理值是 980。

**Q7：`weapon.rate` 是什么单位？**
每秒发射次数。写 8 表示每秒 8 发，不是"每 8 秒一发"。

**Q8：`duration` 上限多少？**
300 秒。超过会被截断到 150。

**Q9：`waves` 至少要几波？**
3 波。少于 3 波成长曲线判据（08）会 FAIL。

**Q10：`power` 干什么用的？**
综合强度系数，0–1。编译器会 clamp。

## 三、闸门类

**Q11：为什么我的 10 条闸门有 2 条是 SKIP？**
离线 headless 没有控制台 error 与软锁采集通道。这两条要在浏览器里跑。

**Q12：SKIP 算通过吗？**
不算。SKIP 只表示"没数据"，不计入通过数。

**Q13：难度带为什么是 90–200s？**
基于内置 final 跑 10 次的 P25–P75 加余量。60–300s 太宽，等于没设。

**Q14：命中率带为什么是 30–75%？**
低于 30% 说明打不中，高于 75% 说明准星吸附过强，都不好玩。

**Q15：闸门 01 报"spec 缺 genre"但我的 spec 明明有 genre？**
genre 可能写在 `meta.genre`，闸门读的是顶层 `spec.genre`。这是个已知口径问题，已在实测台修复。

## 四、小模型类

**Q16：0.5B 能用吗？**
不能。编译 0/3，结构都写不对。最低支持 1.5B。

**Q17：1.5B 一次能过吗？**
量纲归一化后能。不归一化命中率只有 7.4%。

**Q18：修复回灌为什么对 1.5B 无效？**
它没有"按反馈改数值"的能力，会照抄原 spec。实测三轮 `power` 恒为 0.5。

**Q19：推荐什么模型？**
笔记本 CPU：Qwen2.5-1.5B q4_k_m。有 GPU：Qwen3-4B 以上。

## 五、工程类

**Q20：改了闸门阈值要做什么？**
四处同步：`references/gates.md` 表格、`scripts/gates.mjs` 常量、页面内联判据、`node scripts/gates.mjs --selftest` 重跑。

## 六、排错速查

| 现象 | 最可能原因 | 命令 |
| --- | --- | --- |
| 27 局指纹分叉 | 运行时藏了随机状态 | `node scripts/runner.mjs --verify` |
| 闸门全 SKIP | trace 缺字段 | 看 `verdict.md` 的"证据不足"行 |
| 塔防被判 arena | 品类守卫失效 | `node scripts/runner.mjs --brief "做一个塔防..."` |
| 小模型 0/3 | 参数量不足 | 换 1.5B 以上 |
| CI 不跑 | `.github` 未上传 | 看仓库根目录 |

> 命令口径更正：本包没有 `package.json`，不存在 `npm run gates:selftest` / `npm run verify:repro` 这类 npm 脚本。下列命令全部以 `node scripts/<脚本>.mjs` 形式直接执行，脚本名与参数取自 `scripts/` 目录现有文件。

## 七、阈值与口径速查（对照实测）

| 问题 | 数值 / 通过线 | 出处 |
| --- | --- | --- |
| 玩家移动速度合理带 | 90–1100 像素/秒，样例 300 | `references/spec-fields.md` |
| 武器射速 `rate` | 每秒发射次数，样例 8；不是每发间隔秒数 | spec-fields.md |
| 弹道速度 `speed` | 样例 980，不要写 5 | 07-small-model-prompting.md |
| `duration` 上限 | 300 秒；越界被截断到 150 | spec-fields.md |
| `waves` 最少波数 | 3 波；少于 3 波成长曲线判据 FAIL | gates.md 闸门 08 |
| `power` 范围 | 0–1，编译器 clamp | spec-fields.md |
| 老手存活难度带 | 90–200s | gates.mjs 闸门 07 |
| 命中率带 | 30%–75% | gates.mjs 闸门 09 |
| 最大 1 秒掉血上限 | 40 | gates.mjs 闸门 10 |
| 离线可判条数 | 03 控制台 error、05 软锁无采集通道，记 SKIP | gates.md 离线/在线差异 |
| 种子集 | 11, 42, 77, 104, 135, 166, 197, 228, 259（baseSeed 42 派生 9 颗） | runner.mjs / trace.json |

## 八、可执行命令清单

离线完整验收（27 局 + 闸门报告）：

```powershell
node scripts/runner.mjs --runs 27 --seed 42 --out out/
```

指纹复现校验（同参两轮一致 + 换 brief 不同）：

```powershell
node scripts/runner.mjs --verify
```

单独判分：

```powershell
node scripts/gates.mjs --trace trace.json --out verdict.md
node scripts/gates.mjs --selftest
```

塔防专属闸门：

```powershell
node scripts/gates-td.mjs --template examples/templates/towerline.html --out evidence/td-verdict.md
```

行为探针（三模板域指标 + 确定性）：

```powershell
node scripts/behavior-probe.mjs --out evidence/behavior-matrix.json
```

状态覆盖探针：

```powershell
node scripts/behavior-coverage.mjs --json --out evidence/behavior-coverage.json
```

小模型批量实测：

```powershell
node scripts/model-bench.mjs --endpoint http://127.0.0.1:8082/v1 --model <模型名> --params 0.5B --quant q4_k_m --n 5 --max-repair 2 --brief "<一句话>" --out evidence/model-bench-result.json
```

## 九、高频排错补充

| 现象 | 最可能原因 | 核对方式 | 处置 |
| --- | --- | --- | --- |
| `spec 缺 genre` | genre 写在 `meta.genre`，闸门读顶层 `spec.genre` | 打开 trace 的 `spec` 节点查层级 | 把 genre 提到顶层；这是已知口径问题 |
| 编译打回：缺字段 / 类型不符 | 模型把 schema 当模板抄，没按 brief 填 | 看编译器错误清单逐字段 | 回传错误清单，要求只返回修正后 JSON |
| 0.5B 输出在 700–730 字符处截断 | `finish_reason: length` / stop，必填块整块缺失 | trial body 尾部、`parsed: null` | 0.5B 走槽位协议，不直写完整结构 |
| 修复两轮后错误一条没消 | 小模型只会重写同样的坏结构 | 对比两轮 errors 与 spec hash | 判回灌无效，转工具侧归一化 / 有界搜索 |
| 命中率 7.4% | `weapon.speed` 被写成 5，弹道几乎不动 | parsed 数值对照量纲带 | 量纲归一化映射回带内 |
| 老手存活 30s 出难度带 | 前期压力过高或血条偏薄 | 闸门 07 证据行 | 走有界修复，一次只动一个参数族 |
| 塔防 brief 被 arena 判分 | 品类守卫未触发 | 检查 trace.brief 与 `spec.genre` | 用 `gates-td.mjs`；守卫不符时 exit 2 |
| 探针报 `no __PS_PROBE__` | 模板内联脚本未暴露探针 | 检查模板最后一个 `<script>` 块 | 探针字段对齐 `state()/step()/reset()/setInput()` |

## 十、边界类问题（不要追问超出范围的答案）

- 本包只覆盖 arena 单局与 tower-defense 两类闸门；平台跳跃、弹幕只有行为探针，没有专属闸门，不能写成“已过闸门验收”。
- 完整 RPG、联机、剧情分支不在范围；做了也验不深。
- 闸门只证明“不至于没法玩”，不证明“好玩”；好玩要真人坐下来说了算。
- 模型成绩只对应记录的模型、量化、端点、brief、N 值与本机环境；换配置必须重跑，不能外推。

## 十一、勾选清单

- [ ] 跑命令前确认 Node ≥18，零 npm 依赖，不需要联网（除打指定本地/兼容端点外）。
- [ ] 每条结论能指到 `verdict.md` / 证据 JSON 的具体行。
- [ ] SKIP 项没有被计入 PASS；离线两条未采集通道已说明。
- [ ] 品类与闸门文件对应：arena 用 `gates.mjs`，塔防用 `gates-td.mjs`。
- [ ] 未跑的模型 / 品类写 `not_run`，不引用历史样本冒充本次实测。
- [ ] 引用的脚本名在 `scripts/` 目录存在，参数与脚本头注释一致。

## 十二、使用环境与依赖说明

本包全部离线运行，零 npm 依赖，Node 版本要求十八及以上。不需要联网跑仿真；只有接本地小模型实测时才需要访问指定的 OpenAI 兼容端点，CPU 也能跑，1.5B 量化模型单次约四十到七十秒。仿真本身不吃 GPU，闸门判分和试玩都在本地完成。

支持品类分两类闸门覆盖：arena 弹幕竞技场、tower-defense 塔防；平台跳跃和弹幕模板目前只有行为探针，跑域指标和状态覆盖，没有专属闸门。生成的成品是单文件 HTML，双击即玩，无外部依赖。协议为 MIT，可以商用，但生成的美术资源版权需自行确认。

## 十三、规格高频疑问展开

最常写错的字段是弹道速度，模型爱写五，合理值是九百八十量级。射速字段是每秒发射次数，写八表示每秒八发，不是每八秒一发。时长上限三百秒，越界会被截断到一百五十秒。波次至少三波，少于三波成长曲线判据容易失败。强度系数在零到一之间，编译器会越界收敛。

关于 genre 位置的已知口径问题：闸门读的是顶层 `spec.genre`，如果模型把品类写进 `meta.genre`，编译校验会报缺 genre。排查时先打开 trace 的 spec 节点看层级，把品类提到顶层。这是历史口径问题，引用时不要写成模型随便写错。

## 十四、闸门高频疑问展开

离线 headless 没有控制台报错和软锁采集通道，所以这两条在离线报告里记 SKIP，要在浏览器在线 trace 里复核。SKIP 只表示没数据，不计入通过。难度带九十到两百秒来自内置 final 跑十次的 P25 到 P75 加余量；六十到三百秒太宽，等于没设。命中率带三十到七十五：低于三十打不中，高于七十五说明准星吸附过强，两头都不好玩。

## 十五、小模型档位疑问展开

0.5B 不能用，编译零成功，结构都写不对，最低支持 1.5B。1.5B 不归一化时命中率只有百分之七点四，量纲归一化后能过闸。修复回灌对 1.5B 无效：它没有按反馈改数值的能力，会照抄原规格，实测三轮强度系数恒为零点五。笔记本 CPU 推荐 1.5B 量化档，有 GPU 建议 4B 以上。

## 十六、工程与排错补充说明

改闸门阈值要四处同步：参考文档阈值表、脚本常量、页面内联判据文本、自检记录。本包没有 `package.json`，不存在 npm 脚本，所有命令以 `node scripts/<脚本>.mjs` 直接执行。排错时先看 `verdict.md` 的证据不足行，再核对 trace 缺哪个字段；指纹分叉先查运行时是否藏了未播种随机状态；塔防被判 arena 先查品类守卫是否触发；小模型零成功先判断参数量不足。

行为探针报“没有探针”时，检查模板最后一个内联脚本块是否暴露 `__PS_PROBE__`，探针方法对齐 `step / state / reset / setInput`。探针没暴露的字段（塔型、弹道数、敌人血量细节）一律不写进判据，避免拿不存在的信号下结论。

## 十七、边界类问题汇总

本包不接完整 RPG、联机、剧情分支，做了也验不深。闸门拦得住没法玩，拦不住不好玩；后者要真人试玩判断。难度带目前只压下限，没有压上限，不要在规格和宣传里承诺难度上限公平。模型成绩只对应记录的权重、量化、端点、提示配置和本机环境，换配置必须重跑，不能把一次样本写成稳定水平。

## 十八、复核命令的使用顺序

遇到问题时按固定顺序复核，避免在多个脚本之间来回跳。先跑离线完整验收，确认规格能否编译、二十七局是否出记录、闸门逐条结论是什么；再跑指纹校验，确认同参两轮一致、换 brief 不同；需要单独看闸门就用判分脚本读 trace；塔防问题走塔防闸门；行为域指标走探针；小模型对照走批量实测脚本。每一步的产物落在指定输出目录，trace、verdict、证据 JSON 可以逐项对照。

复核时注意退出码：全通过退零，有失败退一，品类路由拦截退二。退出码和报告结论一起看，不要只看控制台最后一行文字。离线报告里的证据不足项，要补齐对应采集通道或在线 trace 之后再判，不能把缺数据当成通过。所有脚本零 npm 依赖，Node 十八及以上即可，不需要联网跑仿真。
