# 有界修复闭环记录（离线复跑 · 连续分数信号）

- brief：做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟
- 每轮局数：9 · 基准种子：42 · 验收种子：[11, 42, 77]
- 最大轮次：2
- 分数口径：score = passCount×100 − bandDistance − 20×其它FAIL；bandDistance：avgVet<60 记 (60−avgVet)，>300 记 (avgVet−300)，带内 0

- 基线规格哈希：f0deefa2 · 基线 9 PASS / 1 FAIL / 0 SKIP · avgVet 30.3s · bandDistance 29.7 · score 870.3

| 轮次 | 闸门 | 假设 | 改动（参数 前→后） | PASS | avgVet(s) | bandDistance | score 前→后 | 判定 | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R0 基线 | 07 难度带内 | 未修复的初始规格，先跑一轮取基线分数。 | — | 9 | 30.3 | 29.7 | 870.3 → 870.3 | BASELINE | 基线证据：C:\Users\Administrator\Doubao\chats\2026-12-03\new-chat-9\PLAYSMITH-源码包\PLAYSMITH-source\skills\playsmith-3.0\.review-repair\repair-verdict-R0.md |
| R1 | 07 难度带内 | 老手血条偏薄，前期接触伤害就把血线压穿；抬高玩家血量上限，争取活到波次展开。 | player.hp: 70 → 91（血量 ×1.30） | 9 | 35.0 | 25.0 | 870.3 → 875.0 | ACCEPTED | 连续分数上升，保留补丁。 |
| R2 | 07 难度带内 | 敌人接触/弹幕单发伤害过高，掉血速度超过回复与走位空间；统一下调敌人输出（×0.80）。 | enemies.drone.dmg: 12 → 10（接触伤害 ×0.80）<br>enemies.weaver.dmg: 10 → 8（接触伤害 ×0.80）<br>enemies.weaver.fire.dmg: 8 → 6（弹幕伤害 ×0.80）<br>enemies.charger.dmg: 20 → 16（接触伤害 ×0.80）<br>enemies.splitter.dmg: 14 → 11（接触伤害 ×0.80）<br>enemies.mite.dmg: 6 → 5（接触伤害 ×0.80）<br>enemies.warden.dmg: 24 → 19（接触伤害 ×0.80） | 9 | 42.1 | 17.9 | 875.0 → 882.1 | ACCEPTED | 连续分数上升，保留补丁。 |

## FINAL

- 最终规格哈希：336a1662
- 最终结果：9 PASS / 1 FAIL / 0 SKIP（共 10 条闸门）
- 最终 avgVet：42.1s · bandDistance：17.9 · score：882.1
- 判定：未过闸，拒绝交付
- 最终证据：C:\Users\Administrator\Doubao\chats\2026-12-03\new-chat-9\PLAYSMITH-源码包\PLAYSMITH-source\skills\playsmith-3.0\.review-repair\repair-verdict-FINAL.md

判分信号全部来自 scripts/gates.mjs；本记录不改评分函数、不删失败种子、不放宽阈值。
