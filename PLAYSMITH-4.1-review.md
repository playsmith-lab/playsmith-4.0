# PLAYSMITH 4.1-r2 · 复核说明

这份文件只写两列：**事实** 和 **怎么验**。不写自评分，不写“应该得多少分”，也不引用作者自评材料。

## 一、事实与验证

| 维度 | 事实 | 怎么验 |
|---|---|---|
| 实用价值 | 工作台：brief → spec → 编译 → 9 局试玩 → 10 闸门 → 修复 ≤4 → 单文件导出。塔防：20 条 brief 走 conductor 的 6 道闸门，20/20 通过，单文件导出可玩。 | `npm test`；`npm run conductor -- verify --briefs briefs/td`；打开 `dist/td/01.html` |
| AI / Agent | 模型只填一个 JSON；规则编译器始终兜底；`SOURCE` 标 `LLM/FALLBACK/RULES`。Gate Doctor 从“人工点”升级为自动闭环：注入 10 例失败，自动改一个数值变量并重跑，10/10 修复。0.5B/1.5B 云端在环本次 `not_run`。 | `npm run doctor`；`evidence/gate-doctor-battery.json`；工作台 `SOURCE` 芯片 |
| 工程完成度 | 1,342 条断言分三层（STATIC 214 / INVARIANT 368 / BEHAVIOR 760），行为层全部跑真实模拟。CI 覆盖 Node 18/20/22 + Playwright e2e。同输入两次导出字节一致。版本扫描 `SCAN PASS`。 | `npm test`；`evidence/npm-test-v412.log`；`.github/workflows/ci.yml`；`node tools/byte-check.mjs`；`node tools/version-scan.mjs` |
| 开源与复用 | MIT；零运行时依赖；20 条 brief、6 道闸门、导出器都拆成 `lib/` 纯逻辑；`docs/QUICKSTART-5MIN.md` 给评委 5 分钟路径。 | 读 `lib/td-*.mjs`；跑 `docs/QUICKSTART-5MIN.md` 的 6 条命令 |
| 创作手记 | `docs/创作手记.md` 记录 v3.0 导出 bug、v4.0 第二品类实验、v4.1 窄 AI 路径；历史版本号保留在历史章节，当前态见 `docs/KNOWN-MISMATCHES.md`。 | 打开 `docs/创作手记.md`；`node tools/version-scan.mjs` |

## 二、已知边界（不粉饰）

1. 工作台主链路仍只做 **arena 单局**；塔防是 conductor 的第二品类，不是工作台里的第二个按钮。
2. 0.5B 没有跑通，本次没有云端在环证据；不写成“已支持 0.5B”。
3. 真人试玩 `not_run`；不写成“新手能活 90 秒”。
4. 页面标签固定为 4.1，4.1-r2 只改下载包与仓库，不改任何可见 UI。
5. 公网隧道 URL 已失效，只作为历史部署证据。

## 三、最短复跑路径

```bash
npm test
npm run conductor -- verify --briefs briefs/td
npm run doctor
```

三条命令合计约 25 秒；预期输出见 `docs/QUICKSTART-5MIN.md`。
