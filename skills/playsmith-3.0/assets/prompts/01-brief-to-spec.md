# 提示词 · 一句话 → 规格骨架（arena 声明式 spec）

## 输入

- 一句人话 brief：玩法一句话、题材、单局时长、难度预期（可留白）。
- 字段口径：`references/spec-fields.md`；量纲带：`assets/templates/arena.json` 与 `scripts/spec-scaffold.mjs` 的 SLOTS。

## 输出格式

只输出一份 JSON，不要 Markdown 代码块、不要解释、不要写代码。结构固定为：

```json
{
  "specVersion": "1.0",
  "meta": {
    "id": "短标识，小写连字符",
    "title": "成品标题",
    "cn": "中文名（可选）",
    "genre": "arena",
    "tagline": "一句话口号（可选）",
    "author": "署名（可选）",
    "seed": 42,
    "duration": 150,
    "winOnBoss": false,
    "difficulty": "standard",
    "palette": "neon",
    "power": 0.5
  },
  "player": {
    "hp": 61, "speed": 300, "radius": 13, "iframe": 0.5, "armor": 0,
    "weapon": { "name": "PULSE", "damage": 8, "rate": 8, "speed": 980, "spread": 2.2, "count": 1, "pierce": 0, "life": 0.9 }
  },
  "enemies": {
    "drone": { "hp": 30, "speed": 152, "radius": 13, "dmg": 12, "xp": 1 }
  },
  "waves": [
    { "at": 0, "count": 9, "types": ["drone"], "hp": 0.9, "speed": 0.9, "gap": 0.7 }
  ]
}
```

量纲带（越界会被编译器 clamp 或打回）：玩家 hp 1–999、speed 60–620；武器 damage 1–40、rate 1–24；普通敌人 hp 1–120、speed 30–200、dmg 2–20；duration 30–300 秒；power 0–1。波次至少 1 波，`types` 里的类型必须在 `enemies` 里定义过。

## 反例（这些输出直接打回）

- 写代码、写循环、写渲染细节，而不是填字段。
- `genre` 写成 `"survival"`、`"shooter"` 等未登记品类；arena 规格只能是 `"arena"`。
- 速度写成 5、0.5 这类差两个数量级的值；射速写成 0.5 次/秒。
- 波次引用了 `enemies` 里不存在的类型名（如 `"boss"` 但敌人表没建）。
- 字段名自造：把 `weapon.damage` 写成 `weapon.atk`，把 `waves` 写成 `spawns`。
- 一条 brief 同时承诺联机、剧情分支、3D 场景——这些不在本包范围内，先回 Brief 段砍边界。
