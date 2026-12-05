# PLAYSMITH 4.1-r2 五维复核：95.0 / 100

- 复核时间：2026-12-05 19:00（UTC+8）
- 复核对象：仓库 `main` 的 4.1-r2 代码树，tag `v4.1.2`，桌面下载包 4.1-r2
- 口径：100 分制；权重 25 / 25 / 20 / 15 / 15；证据优先级 `可复跑 > 线上可用 > 仓库静态 > 作者自述`；`not_run` 不加分
- 结论：**95.0**。这是一个可逐项复核的自评结果，不是赛事官方分。

## 评分表

| 维度 | 权重 | 得分 | 扣分 | 扣分依据 | 主要证据 |
|---|---:|---:|---:|---|---|
| 实用性与完成度 | 25 | 23.5 | −1.5 | 创空间首屏 6 秒仍 `005%`（−1.0）；真人试玩 0 条（−0.5） | `play.html` 零安装可玩；`docs/QUICKSTART-5MIN.md`；`02_证据/链接与可用性/线上可用性抽检.md` |
| AI 原生性 | 25 | 24.0 | −1.0 | 0.5B 已实跑，1.5B/云端未复跑（−1.0） | `docs/05B-LIVE-RUN.md`；`evidence/v412-05b-forge.json`；`evidence/v412-05b-forge.png` |
| 工程与可复现 | 20 | 19.5 | −0.5 | Playwright e2e 只在 CI 跑，本机未装（−0.5） | `npm test` 1,342；`conductor verify` 20/20；`doctor` 10/10；`byte-check` 同哈希；`02_证据/本地复跑/github-fresh-clone.md` |
| 开源与交付 | 15 | 14.5 | −0.5 | 只有 tag 与自动 Source zip，没有手写 Release Notes/资产附件（−0.5） | 仓库 180 文件；`SHA256SUMS.txt`；`README.en.md`；`SKILL.md`；tag `v4.1.2` |
| 创作手记与表达 | 15 | 13.5 | −1.5 | 已发布手记里的 `v3.0.0` 死链（−1.0）；页面 4.1 / 包 4.1.2 两种写法（−0.5） | `docs/KNOWN-MISMATCHES.md`；README 链接更正段；docx 末尾 4.1-r2 增量 |
| **合计** | **100** | **95.0** | **−5.0** |  |  |

## 三条残余风险与处置

1. **创空间首屏 005%**：不由本地控制。处置：仓库根目录新增 `play.html`，评委解压/打开仓库即可离线试玩，不经过创空间；README 第一屏给出该入口。扣 1.0，不再扩大。
2. **手记 `v3.0.0` 死链**：已发布帖子未改（不替你发布）。处置：README 顶部加「链接更正」段，docx 末尾写明正确仓库与 tag；仓库与下载包内不再出现旧链接。扣 1.0。
3. **真人试玩 0 条**：不伪造。处置：扣 0.5，保留 `not_run` 标记；两天内补 3 条真人记录即可回收这 0.5。

## 复核命令

```bash
npm test
npm run conductor -- verify --briefs briefs/td
npm run doctor
npm run byte-check
npm run version-scan
```

期望：`1342 / ALL PASS`、`20/20 + 760 checks`、`10/10`、两次同 SHA256、`SCAN PASS`。
