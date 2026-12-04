# 离线有界修复 · 现版本（score 判据）复跑记录

日期：2026-12-04
命令：`node skills/playsmith-3.0/scripts/repair-run.mjs`
代码：`lib/repair-loop.mjs:549` `const improved = after.score > best.score;`（score = pass×100 − bandDistance）

## 输出原文

```
[REPAIR] brief: 做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟
4 轮未过，拒绝交付。
[REPAIR] 基线 9 PASS / 1 FAIL · avgVet 29.9s · band 30.1 · score 869.9 · 哈希 f0deefa2
[REPAIR] R1 闸门 7 难度带内 · pass 9→9 · avgVet 29.9→35.6 · band 30.1→24.4 · score 869.9→875.6 · ACCEPTED
[REPAIR] R2 闸门 7 难度带内 · pass 9→9 · avgVet 35.6→40.8 · band 24.4→19.2 · score 875.6→880.8 · ACCEPTED
[REPAIR] R3 闸门 7 难度带内 · pass 9→9 · avgVet 40.8→51.0 · band 19.2→9.0 · score 880.8→891.0 · ACCEPTED
[REPAIR] R4 闸门 7 难度带内 · pass 9→9 · avgVet 51.0→71.5 · band 9.0→0.0 · score 891.0→900.0 · ACCEPTED
[REPAIR] FINAL 9 PASS / 1 FAIL / 0 SKIP · avgVet 71.5s · score 900.0 · 哈希 02829fd5
```

## 与 v1 证据的差异（`repair-offline.md`）

| 项 | v1（PASS 数判据） | 现版本（score 判据） |
| --- | --- | --- |
| 判据 | `after.pass > best.pass` | `after.score > best.score` |
| 四轮判定 | 全 ROLLED_BACK | 全 ACCEPTED |
| FINAL 哈希 | `f0deefa2` | `02829fd5` |
| 老手平均存活 | 30s 未动 | 29.9s → 71.5s |
| 闸门 07 | 一直 FAIL | 仍 FAIL（71.5s 未进 90–200s 带） |

## 结论（如实写）

1. score 判据能让修复循环识别「更接近带内」的中间态，四轮都把老手存活往上推，但**四轮仍未进带**，闸门 07 依旧 FAIL，最终仍打印「4 轮未过，拒绝交付」。
2. 该判据只解决「信号太粗」，不解决「四轮不够」。要让 07 转 PASS，需要更多轮次或更大的单步幅度，本轮未做。
3. 本文件只证明当前代码的真实行为，不作为「修复成功」的证据。
