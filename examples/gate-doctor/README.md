# GATE DOCTOR · 闸门急诊

**trace.json → 哪一项闸门失败 → 为什么 → 一个单变量数值实验。**

它不是自动修复器，也不是第二个游戏生成器。它读 PLAYSMITH 工作台导出的 `trace.json`，
把 10 项闸门里的失败项翻译成人类可执行的下一步；改完必须回工作台重新铸造、重新跑 10 项闸门。

---

## 30 秒

1. 双击 `index.html`（零依赖，`file://` 可开）。
2. 点 **载入失败样例** → 看 4 个失败诊断与候选补丁。
3. 点 **载入 100 分样例** → 看 10/10 全绿时“不要再调数值”的结论。
4. 换成你自己的 trace：拖入文件，或粘贴 JSON → **诊断**。
5. **导出诊断 .md**，或 **复制修正后的 spec** 回工作台复跑。

真实入口：工作台右下角 **TRACE .json** 导出 `playsmith-trace.json`。

---

## 输入契约

最小要求：

```json
{
  "tool": "PLAYSMITH",
  "score": 62,
  "specHash": "92938d38",
  "spec": { "meta": {}, "player": {}, "enemies": {}, "waves": [] },
  "checks": [
    { "id": "band_rookie", "label": "新手可进入、但不轻松", "pass": false, "detail": "存活 31.2s", "weight": 14 }
  ],
  "evidence": { "totalRuns": 9, "seeds": [11, 42, 77], "personas": ["rookie", "veteran", "chaos"] }
}
```

- `checks` 必须 10 项；少于/多于 10 项会拒绝诊断，避免拿旧格式冒充。
- `spec` 可缺省；缺省时只做原因解释，不生成补丁。
- 没有 `specHash` 也能跑，但诊断无法回到具体构建。

---

## 它怎么给建议

| 闸门 | 读什么 | 先动什么 |
|---|---|---|
| `compile` | schema/异常 | 先修 `waves[].types`、`duration`、数值范围；不调难度 |
| `execute` | 是否跑到终局 | 降最后一波 `count` 15%，排除规模问题 |
| `softlock` | 12s 无进展 | 先查最后一波生成/边界；再单独动敌人速度或玩家伤害 |
| `determinism` | 两次 hash | 固定 `seed`，清除 `Math.random`/`Date.now`；无数值补丁 |
| `band_vet` | 老手存活秒数 | <72% duration 偏难，>115% 偏易；只动敌人 HP/伤害或玩家 HP |
| `band_rookie` | 新手存活秒数 | <35% duration 劝退，>75% 送分；先动敌人 HP/伤害 |
| `spread` | 三人格差值 | <8s 时先让敌人速度对新手更敏感，不同时改两边 |
| `not_sponge` | 平均命中/击杀 | >6 先降敌人 HP 12%，不先加武器伤害 |
| `progression` | 老手等级 | <5 先加敌人 XP 12%，复跑看 band 是否被带偏 |
| `burst` | 最大 1s 掉血 | 先降敌人伤害 15% 或最后一波数量 10%，不靠 iframe 掩盖 |

建议只做**单变量**：一次改一个方向，复跑，记录。多项同改会让下一次 trace 无法归因。

---

## 开发

```bash
node test.mjs        # 33 assertions：100 分 / 62 分 / 非法输入 / 补丁不污染原 spec
node build-page.mjs  # 从 index.template.html + fixtures 生成 index.html
```

`doctor.js` 是 classic script，浏览器直接 `<script src>`；Node 测试用 `vm` 加载，
不引入构建链。`index.html` 内嵌两份 fixture（各约 6.5KB），所以 `file://` 双击也能载入样例。

---

## 诚实边界

- 不跑游戏，不替代工作台的 10 项闸门；它只读 trace。
- 阈值方向来自当前闸门实现，不是通用游戏设计理论；换品类要重新校准。
- 建议是“下一次实验”，不是“保证过闸”；`confidence` 只是权重启发式，不是统计概率。
- 没有失败时它不会制造失败来显得有用；10/10 就应换 brief 或做外部盲测。
