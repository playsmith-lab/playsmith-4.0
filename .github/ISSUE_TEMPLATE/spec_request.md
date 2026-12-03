---
name: 规格 / 新品类诉求
about: 想新增一个规格样例，或让某个还没被闸门覆盖的品类进入验收
labels: enhancement
---

## 想要的 brief

（一句话人话描述：品类、局时、敌人、胜负条件；例如“做一个三条路线的塔防，5 波，两种塔，漏怪扣命，单局 3 分钟”）

## 品类与现状

- 目标品类：（arena / tower-defense / 平台跳跃 / 弹幕 / 其他）
- 现有 `examples/templates/` 里有没有这个品类的样本：
- 它现在只有行为探针，还是连样本都没有：
- 用现有 arena 判据硬套会错在哪：

## 最小闭环（四条缺一不算“支持该品类”）

以塔防为参照，新品类要交齐：

- [ ] 模板：`examples/templates/<genre>.html` 一个能被探针跑通的单文件
- [ ] 闸门判据：`scripts/gates-<genre>.mjs`，`--selftest` 自带样本能跑；阈值与 `references/gates-<genre>.md` 一一对应
- [ ] 行为探针：在 `behavior-probe.mjs` / `behavior-coverage.mjs` 里补该品类的状态断言与状态格
- [ ] 规格样例：`examples/specs/<genre>.json`，字段符合 `references/spec-fields.md`

## 阈值怎么定的

写清这个品类的判据阈值基于哪批实测样本定出来。凭感觉定的阈值会在 review 里被要求补数据。
