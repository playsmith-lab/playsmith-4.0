# 架构：一句话是怎么变成一局可验收的游戏的

## 三层，一条链路

```
一句话 brief
   │
   │ ① 声明式规格（模型只填 JSON，不写代码）
   ▼
spec.json  ── schema 校验 ──►  不合法 → 回喂错误清单，模型修一次（max-repair）
   │
   │ ② 确定性编译（不调模型）
   ▼
单文件 HTML（arena-runtime.mjs 生成）
   │
   │ ③ 多画像试玩（3 画像 × 9 种子 = 27 局，无头、离线）
   ▼
trace.json ──► 闸门 ──► verdict.md（PASS / FAIL / SKIP + 逐条证据）
                  │
                  └─ FAIL → 失败样例回喂，进入下一轮修复
```

关键取舍：**把"写代码"从模型手里拿走。** 0.5B–3B 的小模型写不出稳定的游戏循环，但能填对十几个字段的 JSON。编译器和闸门是确定性的，模型的随机性被压到"填字段"这一步，坏了也坏得可定位。

## 目录职责

| 路径 | 职责 | 不该放什么 |
| --- | --- | --- |
| `skills/playsmith-3.0/lib/arena-runtime.mjs` | 唯一运行时：编译 spec、跑局、算指标 | 不许有 I/O、不许读文件、不许联网 |
| `skills/playsmith-3.0/scripts/runner.mjs` | 批量跑局 + 出 trace/verdict | 不许藏判定逻辑（判定全在 gates 里） |
| `skills/playsmith-3.0/scripts/gates.mjs` | arena 10 条判据 + TD_ROUTE 品类守卫 | 不许放宽阈值 |
| `skills/playsmith-3.0/scripts/gates-td.mjs` | 塔防 4 条判据 | 不许把 arena 判据套到塔防上 |
| `skills/playsmith-3.0/scripts/model-bench.mjs` | 小模型实测台：N 次尝试 → 编译率 / 闸门全过率 / 平均修复轮次 | 不许在未实测时写数字 |
| `skills/gaze-2.0/` | 故障排查：25 张症状卡 + 本地规则路由 | 不许把它当闸门用（它判"像什么病"，不判"能不能交"） |
| `skills/delivery-discipline-3.0/` | 交付纪律：回执 → 配成熟件 → 30 秒验货 | 不许写具体技术方案 |
| `page/index.html` | 线上页面，单文件，零构建 | **视觉/布局/交互冻结** |
| `evidence/` | 原始记录，只增不改 | 不许手改数字 |

## 为什么闸门要能拒绝

闸门的价值不是"给出分数"，是**能说不**。三条实测出来的教训直接变成了判据：

1. 命中率带 8–95% → 等于没判。收到 30–75%。
2. 老手存活 60–400s → "难度塌了"和"难度爆了"都算过。收到 90–200s。
3. brief 说"做塔防"、编译器给 `genre=lanes`、10 项 arena 闸门全过 → 品类错配被放过。加 `TD_ROUTE`：命中塔防词而品类不符，直接 exit 2，不出具 PASS。

第 3 条是最贵的教训：**闸门只判"这个品类的质量"，不判"这是不是该品类"。** 品类守卫必须是闸门入口的第一道，而不是某条判据。

## SKIP 与 not_run 的区别

- `SKIP`：trace 里缺字段，判不了。**不代表通过**，`verdict.md` 会显式标注。
- `not_run`：这条路根本没执行（没有运行时、没有端点、没有权重）。字段写字符串 `not_run`，**不写 0、不写估算**。
- 两者都不许在汇总里被算成"通过"。

## 扩展一个新品类的最小改动

1. `references/spec-fields.md` 里加该品类的 genre 枚举与字段约束；
2. `lib/` 加该品类的编译与推进逻辑（不许复制 arena 的判据）；
3. `scripts/gates-<genre>.mjs`，`--selftest` 必须自带样本；
4. `examples/templates/<genre>.html` 一个能被它跑通的单文件；
5. `docs/VERIFY.md` 加一行，`README.md` 的覆盖表加一行——只有 1–4 都做完才算"支持"。
