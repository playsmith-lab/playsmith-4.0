---
name: 新品类 / 新闸门
about: 想让它支持一个还没被闸门覆盖的品类
labels: enhancement, gate
---

## 品类

（例如：平台跳跃、弹幕、解谜、卡牌）

## 现在为什么不够用

- 现有 `examples/templates/` 里有这个品类的样本吗：
- 它现在只有行为探针、还是连样本都没有：
- 用现有 arena 判据硬套会错在哪：

## 你能提供的最小闭环（四条缺一不算支持）

- [ ] `references/spec-fields.md` 里加了该品类的 genre 与字段约束
- [ ] `lib/` 里的编译与推进逻辑（不是复制 arena 的判据）
- [ ] `scripts/gates-<genre>.mjs`，且 `--selftest` 自带样本能跑
- [ ] `examples/templates/<genre>.html` 一个能被它跑通的单文件

## 阈值怎么定的

写清这个品类的判据阈值是基于哪批实测样本定出来的。凭感觉定的阈值会在 review 里被要求补数据。
