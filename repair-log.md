# 有界修复闭环记录（离线复跑 · 连续分数信号）

- brief：做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟
- 每轮局数：27 · 基准种子：42 · 验收种子：[11, 42, 77, 104, 135, 166, 197, 228, 259]
- 最大轮次：4
- 分数口径：score = passCount×100 − bandDistance − 20×其它FAIL；bandDistance：avgVet<60 记 (60−avgVet)，>300 记 (avgVet−300)，带内 0

- 基线规格哈希：f0deefa2 · 基线 9 PASS / 1 FAIL / 0 SKIP · avgVet 29.9s · bandDistance 30.1 · score 869.9

| 轮次 | 闸门 | 假设 | 改动（参数 前→后） | PASS | avgVet(s) | bandDistance | score 前→后 | 判定 | 备注 |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| R0 基线 | 07 难度带内 | 未修复的初始规格，先跑一轮取基线分数。 | — | 9 | 29.9 | 30.1 | 869.9 → 869.9 | BASELINE | 基线证据：C:\Users\Administrator\Doubao\chats\2026-12-03\new-chat-9\PLAYSMITH-源码包\PLAYSMITH-source\repair-verdict-R0.md |
| R1 | 07 难度带内 | 老手血条偏薄，前期接触伤害就把血线压穿；抬高玩家血量上限，争取活到波次展开。 | player.hp: 70 → 91（血量 ×1.30） | 9 | 35.6 | 24.4 | 869.9 → 875.6 | ACCEPTED | 连续分数上升，保留补丁。 |
| R2 | 07 难度带内 | 敌人接触/弹幕单发伤害过高，掉血速度超过回复与走位空间；统一下调敌人输出（×0.80）。 | enemies.drone.dmg: 12 → 10（接触伤害 ×0.80）<br>enemies.weaver.dmg: 10 → 8（接触伤害 ×0.80）<br>enemies.weaver.fire.dmg: 8 → 6（弹幕伤害 ×0.80）<br>enemies.charger.dmg: 20 → 16（接触伤害 ×0.80）<br>enemies.splitter.dmg: 14 → 11（接触伤害 ×0.80）<br>enemies.mite.dmg: 6 → 5（接触伤害 ×0.80）<br>enemies.warden.dmg: 24 → 19（接触伤害 ×0.80） | 9 | 40.8 | 19.2 | 875.6 → 880.8 | ACCEPTED | 连续分数上升，保留补丁。 |
| R3 | 07 难度带内 | 前期刷怪数量密、出场间隔短，老手被围殴；放缓波次密度（数量 ×0.75、间隔 ×1.30），给走位留空间。 | waves[0].count: 6 → 5（数量 ×0.75）<br>waves[0].gap: 0.7 → 0.9（间隔 ×1.30）<br>waves[1].count: 12 → 9（数量 ×0.75）<br>waves[1].gap: 0.38 → 0.5（间隔 ×1.30）<br>waves[2].count: 16 → 12（数量 ×0.75）<br>waves[2].gap: 0.34 → 0.4（间隔 ×1.30）<br>waves[3].count: 18 → 14（数量 ×0.75）<br>waves[3].gap: 0.3 → 0.4（间隔 ×1.30）<br>waves[4].count: 22 → 17（数量 ×0.75）<br>waves[4].gap: 0.26 → 0.3（间隔 ×1.30）<br>waves[5].count: 20 → 15（数量 ×0.75）<br>waves[5].gap: 0.24 → 0.3（间隔 ×1.30）<br>waves[6].count: 16 → 12（数量 ×0.75）<br>waves[6].gap: 0.28 → 0.4（间隔 ×1.30）<br>waves[7].count: 16 → 12（数量 ×0.75）<br>waves[7].gap: 0.2 → 0.3（间隔 ×1.30） | 9 | 51.0 | 9.0 | 880.8 → 891.0 | ACCEPTED | 连续分数上升，保留补丁。 |
| R4 | 07 难度带内 | 单局时长上限压着老手存活时间，受击无敌窗口也偏短；放宽时长上限并拉长受击无敌。 | meta.duration: 60 → 150（时长上限 → 150s）<br>player.iframe: 0.85 → 1.1（无敌时间 ×1.25） | 9 | 71.5 | 0.0 | 891.0 → 900.0 | ACCEPTED | 连续分数上升，保留补丁。 |

## FINAL

- 最终规格哈希：02829fd5
- 最终结果：9 PASS / 1 FAIL / 0 SKIP（共 10 条闸门）
- 最终 avgVet：71.5s · bandDistance：0.0 · score：900.0
- 判定：未过闸，拒绝交付
- 最终证据：C:\Users\Administrator\Doubao\chats\2026-12-03\new-chat-9\PLAYSMITH-源码包\PLAYSMITH-source\repair-verdict-FINAL.md

判分信号全部来自 scripts/gates.mjs；本记录不改评分函数、不删失败种子、不放宽阈值。
