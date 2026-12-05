# PLAYSMITH 4.1-r2 · v4.1.2

**最佳 AI 原生游戏创作工具**参赛包的可复跑发行版。页面可见版本仍是 **4.1**；`4.1.2 / v4.1.2 / 4.1-r2` 指同一次内部增量，口径见 `docs/KNOWN-MISMATCHES.md`。

## 这一版新增

- **第二品类编排层**：`tools/conductor.mjs` 一条命令跑完 `brief → spec → compile → 6 gates → export`。
- **6 道塔防硬闸门**：`path / build / economy / deadlock / determinism / export`，每条都对真实 headless 模拟断言。
- **20 条 brief 端到端**：20/20 通过，六道闸门各 20/20，760 条行为断言。
- **自动修复 10/10**：`tools/doctor-battery.mjs` 注入 10 例故障，每轮只改一个数值变量，最多 2 轮。
- **分层测试**：`npm test` → STATIC 214 / INVARIANT 368 / BEHAVIOR 760 = **1,342**，全 PASS。
- **本机 Playwright e2e 12/12**：demo 自检、导出 4 塔布防、600 帧战斗、0 console error。
- **0.5B / 1.5B 本机在环**：同一 `forge.html` 换端点即跑通；1.5B 生成关卡再跑 1800 步 `SELF-TEST PASS`、`deterministic YES`、`kills 19`。
- **官方创空间 Running**：<https://www.modelscope.cn/studios/mmjmmj/aaaaaaa>，内层应用 `PLAYSMITH · 玩匠`，8 个下载链接齐全。

## 复跑

```bash
npm test                                              # 1,342 assertions
npm run conductor -- verify --briefs briefs/td        # 20/20, 760 checks
npm run doctor                                        # 10/10
npm run e2e                                           # 12/12 (needs Playwright)
node tools/byte-check.mjs                             # same bytes on repeat export
node tools/version-scan.mjs                           # PASS
```

Expected: `ALL PASS`, `passed 20`, `fixed 10`, `E2E PASS`, 两次 SHA256 相同。

## 零安装入口

- 单文件塔防：`play.html`（43 KB，离线可玩，右下角 1800 步自检）
- 完整工作台：`index.html`（单文件，无构建步骤）
- 官方创空间：<https://www.modelscope.cn/studios/mmjmmj/aaaaaaa>

## 证据

- `docs/EVIDENCE-INDEX.md`：每条结论 → 命令 → 落盘文件
- `docs/05B-LIVE-RUN.md` / `docs/15B-LIVE-RUN.md`：两档本机模型在环记录
- `evidence/v412-15b-forge.json` / `.png` / `-selftest.png` / `-server.log`
- `evidence/v412-e2e.log`
- `evidence/v412-studio-live.png`
- `evidence/npm-test-v412.log`、`conductor-verify.json`、`gate-doctor-battery.json`、`byte-identity-v412.json`

## 边界

- 不改工作台可见 UI；页面标签仍是 4.1。
- 塔防是第二品类包，不是工作台里的第二个按钮。
- 真人试玩与云端大模型在环仍为 `not_run`，不写成已跑通。
- 创空间 15.96 MB，首屏约 16 s；要快就用本地 `play.html`。
