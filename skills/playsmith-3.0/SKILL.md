---
name: playsmith-3.0
description: S·03 PLAYSMITH 玩匠，给 0.5B–3B 本地小模型。模型只写声明式规格 JSON，不写代码；编译器锁结构、clamp 越界数值；27 局三画像试玩，10 项硬闸门，最多 4 轮有界修复；产出单文件 HTML + trace.json + 验收报告。验收可完全离线执行（node scripts/runner.mjs，不开浏览器）。闸门覆盖单局竞技场与塔防两类；平台跳跃、弹幕只做行为探针，没有专属闸门。不管完整 RPG、联机、剧情分支。
---

# PLAYSMITH 3.0 · 玩匠

小模型不是不会写，是写出来的东西跑不起来；看起来对，玩起来错，修一轮崩一轮。这个包不让模型自由发挥写代码，只让它写一份有边界的声明式规格；机器按规格编译、试玩、过闸门，告诉它写的东西到底能不能玩。

## 给谁用

- 0.5B–3B 本地小模型：连代码都写不利索的那种。
- 任意 OpenAI 兼容端点 / 浏览器；不接模型也能用内置编译器。
- 输入一句人话，不需要先学一套工具。

## 什么时候触发

- 从一句 brief 要一个能跑、能测、能验收的单局竞技场游戏。
- 需要把模型输出压成结构不崩的规格，并知道哪几项闸门没过。
- 0→1 切片：弹幕、割草、生存、一命。

## 不接什么

- 完整 RPG、联机、剧情分支：做了也验不深，不在本包范围。
- 塔防能验（见 `references/gates-td.md` 的四条专属判据），但规格面仍受模板约束；平台跳跃、弹幕只有行为探针，没有专属闸门，别当成已过闸门验收。
- 用户已经给了精确规格的复刻；高风险生产发布。
- 本包只证明“不至于没法玩”，不证明“好玩”；好玩要真人坐下来说了算。

## 装完第一件事

先读 `references/spec-fields.md`，把手上的 brief 对成一张规格表；填完再走 `references/loop.md` 的六步闭环。不要先写代码，也不要先调数值。

## 执行流程（六步闭环）

1. **Brief** — 一句人话；先定品类、验收线、禁用项，不急着写。
2. **Spec** — 模型只填声明式 JSON：敌人、数值、波次、胜负条件。字段与范围见 `references/spec-fields.md`。
3. **Compile** — 编译器把规格翻成确定性状态机；不自洽的字段当场打回，不生成页面。
4. **Playtest** — 27 局，新手 / 老手 / 乱序三画像，各配不同种子；记录 TTK、命中、软锁、复现。
5. **Gate** — 10 项硬闸门；分数不升就回滚；最多 4 轮，修不动就拒绝交付。
6. **Ship** — 单文件 HTML + trace.json + 验收报告 `.md`，双击就能玩。

每步的输入、动作、交接物见 `references/loop.md`。

## 写规格的硬规矩

- 模型当策划，不当编译器：回答几个敌人、多少血、子弹多快、第几波、死了重开还是回检查点。
- 规格是一张有限的表；填错了，编译器在运行前把不自洽字段打回去。
- 越界数值由编译器 clamp 到带内；结构不对明确拒绝，不会把页面打崩。
- 规格每条都要能在成品里指到一个看得见的东西；指不到的不写。

## 闸门与修复

- 10 项闸门判据见 `references/gates.md`；任何一项不过，就不叫交付。
- 修复是有界实验：一次只动一个有界参数；分数不升回滚；最多 4 轮；四轮修不动，拒绝交付，不再反复 spin。
- 不许改评分函数让没过的构建通过；不许删掉失败的种子。

## 结尾自检

- [ ] 规格字段齐、类型对，genre 是 arena；没有夹带不支持的品类。
- [ ] 三画像、多种种子都跑过；记录了 TTK、命中率、软锁、复现。
- [ ] 10 项闸门逐项有结论：过或不过，不过的写明缺哪条证据。
- [ ] 修复轮次 ≤ 4；每轮有假设、改动、分数、接受 / 回滚。
- [ ] 交付物齐全：单文件 HTML、trace.json、验收报告 `.md`。
- [ ] 没在材料里写“好玩”承诺；只写“不至于没法玩”。

## 可执行件（包内自带，不用装依赖）

- `scripts/runner.mjs`：**离线跑完整验收，不开浏览器**。3 画像 × 9 种子跑 27 局，写 `trace.json`，再调 `gates.mjs` 出 `verdict.md`。
  `node scripts/runner.mjs --brief "一句话" --runs 27 --seed 42 --out out/`
  同 brief 同种子复跑指纹一致、换 brief 指纹不同，用 `node scripts/runner.mjs --verify` 一次验完。
- `lib/arena-runtime.mjs` + `vendor/arena-page-module.js`：离线运行时的来源。vendor 是作品页 `<script type="module">` 的逐字节镜像，lib 用 `node:vm` + Proxy 桩把它加载成模块。同一份规格算出的 hash 与页面一致（92938d38 / f0deefa2 / 38b97c2e），机制见 `references/offline-runtime.md`。
- `scripts/gates.mjs`：读 `trace.json`，按 10 条 arena 判据逐项出结论，写 `verdict.md`。缺字段写 SKIP，不把没跑的算通过。
  `node scripts/gates.mjs --trace trace.json --out verdict.md`
- `scripts/gates-td.mjs`：塔防专属闸门（波次推进 / 漏怪扣命 / 经济成长 / 防御开火），对 `towerline.html` 直接跑，退出码即结论。
  `node scripts/gates-td.mjs --template examples/templates/towerline.html --out evidence/td-verdict.md`
- `scripts/model-bench.mjs`：小模型批量实测（N 次 brief → 编译 → 27 局 → 闸门），产成功率 / 平均修复轮次 / 失败样例。跑不动时按“未跑 + 阻塞原因”落盘，不编数字。
- `scripts/behavior-probe.mjs`：3 个模板各跑 1800 帧、6 项域指标，18/18 才退出 0。
- `scripts/behavior-coverage.mjs`：3 个模板的状态与转移覆盖，低于 18/18 退出 1。
- `examples/templates/`：塔防、平台跳跃、弹幕三个单文件模板，双击就能玩，都带 `__PS_PROBE__` 探针。

口径说明：页面工作台演示跑 18 局（6 种敌人 × 3 画像）；完整验收按 27 局（3 画像 × 9 种子）执行，用 `runner.mjs`（再交 `gates.mjs` 判分）跑。两个数字不是一回事，别混着引用。闸门覆盖范围：arena（`gates.md`）+ tower-defense（`gates-td.md`）；平台跳跃与弹幕目前只有行为探针。

## 参考文件

- `references/spec-fields.md` — 声明式规格字段表：字段、取值、范围、越界处理。
- `references/gates.md` — arena 的 10 项硬闸门：什么算过、什么算不过。
- `references/gates-td.md` — 塔防专属闸门：4 条判据、可计算口径、覆盖边界。
- `references/offline-runtime.md` — 离线运行时从哪来、怎么加载、与页面同源的哈希证据。
- `references/loop.md` — 六步闭环：每步输入、动作、交接物。
- `references/failure-atlas.md` — 常见崩法：症状、原因、处置。
- `examples/arena-spec.json` — 一份完整可填的规格样例。
