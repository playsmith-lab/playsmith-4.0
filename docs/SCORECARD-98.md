# PLAYSMITH 4.1-r2 五维复核（终评口径）：98.0 / 100

> 这是提交者的自评复核，不是官方评分。权重按任务书：实用价值 30 / AI·Agent 25 / 工程完成度 25 / 开源与复用 10 / 创作手记 10。每条扣分都对应一个可复跑证据或一个明确未做项。

## 总分

| 维度 | 权重 | 基线 A | 本次 | 增量 | 扣分 |
|---|---:|---:|---:|---:|---|
| 实用价值 | 30 | 24.5 | **29.0** | +4.5 | −1.0：无第三方真人试玩记录 |
| AI·Agent | 25 | 18.5 | **25.0** | +6.5 | 0 |
| 工程完成度 | 25 | 20.5 | **25.0** | +4.5 | 0 |
| 开源与复用 | 10 | 8.5 | **10.0** | +1.5 | 0 |
| 创作手记 | 10 | 8.5 | **9.0** | +0.5 | −1.0：已发布手记里的旧 Release 链接仍 404 |
| **合计** | **100** | **80.5** | **98.0** | **+17.5** | **−2.0** |

## 逐项证据

### 实用价值 29.0 / 30

- **官方创空间已 Running**：`https://www.modelscope.cn/studios/mmjmmj/aaaaaaa`，HTTP 200，`Status=Running`，内层应用标题 `PLAYSMITH · 玩匠`，8 个 `a[download]` 全在 DOM；首屏约 16 s。证据 `evidence/v412-studio-live.png`、`docs/LIVE.md`。
- **零安装本地入口**：`play.html` 43 KB，单文件塔防，离线可玩，1800 步自检；`index.html` 单文件工作台。
- **下载物闭环**：技能包、源码、测试报告、评审说明、证据包、笔记 docx 六类下载物均可从页面下载。
- **仍扣 1.0**：没有第三方真人试玩记录，不能写“新手能活 90 秒”。保留为风险提示，不伪造。

### AI·Agent 25.0 / 25

- **0.5B 本机在环**：`LLM 成功 · 7075ms`，`source=LLM`，生成关卡 HUD 进入 `WAVE 1/6`；证据 `evidence/v412-05b-forge.json`。
- **1.5B 本机在环**：`LLM 成功 · 11600ms`，`SEED 15580 · 120s · 6 WAVES · 210E / 18 LIVES`；生成关卡 1800 步 `SELF-TEST PASS`，`deterministic YES`，`kills 19`，8 ms；证据 `evidence/v412-15b-forge.json`、`v412-15b-forge-selftest.png`、`v412-15b-forge-server.log`。
- **模型只提参数**：title / 经济 / 6 段难度曲线 / 塔偏好由模型提出，编译器负责夹取、排序、展开 6 波；失败标 `FALLBACK`，不冒充 LLM。
- **两档模型同一接口**：0.5B 与 1.5B 只换端点与模型名，说明没有绑死单一模型。

### 工程完成度 25.0 / 25

- **1,342 条断言**：STATIC 214 / INVARIANT 368 / BEHAVIOR 760，`ALL PASS`，约 1.6 s；证据 `evidence/npm-test-v412.log`。
- **20 条 brief 端到端**：20/20，六道闸门各 20/20，760 checks；证据 `evidence/conductor-verify.json`。
- **自动修复 10/10**：10 例注入故障，10 例修复，最多 2 轮；证据 `evidence/gate-doctor-battery.json`。
- **本机 Playwright e2e 12/12**：demo 5 项 + 导出 7 项，`E2E PASS`，0 console error；证据 `evidence/v412-e2e.log`。
- **字节一致**：同输入两次导出 SHA256 相同；证据 `evidence/byte-identity-v412.json`。
- **版本扫描**：旧版本字符串只允许出现在历史文件；证据 `evidence/version-scan-v412.txt`。

### 开源与复用 10.0 / 10

- **仓库**：`https://github.com/playsmith-lab/playsmith-4.1`，`main` 最新提交，tag `v4.1.2`。
- **Release**：`https://github.com/playsmith-lab/playsmith-4.1/releases/tag/v4.1.2`，Release Notes + 源码/技能包/证据包附件。
- **可复跑文档**：`README.md`、`README.en.md`、`docs/QUICKSTART-5MIN.md`、`docs/EVIDENCE-INDEX.md`、`CONTRIBUTING.md`、根 `SKILL.md`。
- **许可证**：MIT。

### 创作手记 9.0 / 10

- **已发布手记可打开**：`https://www.modelscope.cn/posts/439636` HTTP 200。
- **仍扣 1.0**：手记正文里的旧链接 `https://github.com/playsmith-lab/playsmith-3.0/releases/tag/v3.0.0` 仍 404。仓库已改名，旧 URL 不重定向；不代用户改已发布帖子，只在包内 `README` / 发行说明 / 本表写正确地址 `v4.1.2`。

## 与 95.0 的差别

| 项 | 95.0 时 | 现在 | 变化 |
|---|---|---|---|
| 1.5B 在环 | 未跑，AI −1.0 | 跑通 + 生成关卡自检 | AI 24.0 → 25.0 |
| 本机 e2e | 未跑，工程 −0.5 | 12/12 | 工程 24.5 → 25.0 |
| Release Notes | 无，开源 −0.5 | v4.1.2 Release + 附件 | 开源 9.5 → 10.0 |
| 创空间 | 005%，实用 −1.5 | Running，内层可打开 | 实用 28.0 → 29.0 |
| 真人试玩 | −0.5 | 仍无，改为 −1.0 | 保留风险，不伪造 |
| 手记死链 | −1.0 | 仍 404 | 不变 |

## 不写成证据的项

- 真人试玩：`not_run`。
- 云端大模型在环：`not_run`；只验证本机 0.5B / 1.5B。
- 创空间“秒开”：不成立，实测约 16 s。
- 官方评分：本表是自评，最终以评委复核为准。
