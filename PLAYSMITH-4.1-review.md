# PLAYSMITH 4.1-r2 · 复核说明

这份文件只写两列：**事实** 和 **怎么验**。不写自评分，不写“应该得多少分”，也不引用作者自评材料。

## 一、事实与验证

| 维度 | 事实 | 怎么验 |
|---|---|---|
| 实用价值 | 工作台：brief → spec → 编译 → 9 局试玩 → 10 闸门 → 修复 ≤4 → 单文件导出。塔防：20 条 brief 走 conductor 的 6 道闸门，20/20 通过，单文件导出可玩。官方创空间 `Status=Running`，内层应用可打开，8 个下载链接齐全。 | `npm test`；`npm run conductor -- verify --briefs briefs/td`；打开 `dist/td/01.html`；打开 `https://www.modelscope.cn/studios/mmjmmj/aaaaaaa`；看 `evidence/v412-studio-live.png` |
| AI / Agent | 模型只填一个 JSON；规则编译器始终兜底；`SOURCE` 标 `LLM/FALLBACK/RULES`。Gate Doctor 从“人工点”升级为自动闭环：注入 10 例失败，自动改一个数值变量并重跑，10/10 修复。0.5B 与 1.5B 都在本机 CPU 上跑通，1.5B 生成关卡再跑 1800 步自检 PASS。 | `npm run doctor`；`evidence/gate-doctor-battery.json`；`evidence/v412-05b-forge.json`；`evidence/v412-15b-forge.json`；工作台 `SOURCE` 芯片 |
| 工程完成度 | 1,342 条断言分三层（STATIC 214 / INVARIANT 368 / BEHAVIOR 760），行为层全部跑真实模拟。CI 覆盖 Node 18/20/22 + Playwright e2e；本机 e2e 12/12。同输入两次导出字节一致。版本扫描 `SCAN PASS`。 | `npm test`；`npm run e2e`；`evidence/npm-test-v412.log`；`evidence/v412-e2e.log`；`.github/workflows/ci.yml`；`node tools/byte-check.mjs`；`node tools/version-scan.mjs` |
| 开源与复用 | MIT；零运行时依赖；20 条 brief、6 道闸门、导出器都拆成 `lib/` 纯逻辑；`docs/QUICKSTART-5MIN.md` 给评委 5 分钟路径；GitHub `v4.1.2` Release 带 Notes 与附件。 | 读 `lib/td-*.mjs`；跑 `docs/QUICKSTART-5MIN.md` 的命令；打开 `https://github.com/playsmith-lab/playsmith-4.1/releases/tag/v4.1.2` |
| 创作手记 | `docs/创作手记.md` 记录 v3.0 导出 bug、v4.0 第二品类实验、v4.1 窄 AI 路径；历史版本号保留在历史章节，当前态见 `docs/KNOWN-MISMATCHES.md`。已发布帖子可打开，但正文里的旧 Release 链接仍 404。 | 打开 `docs/创作手记.md`；`node tools/version-scan.mjs`；打开 `https://www.modelscope.cn/posts/439636` |

## 二、已知边界（不粉饰）

1. 工作台主链路仍只做 **arena 单局**；塔防是 conductor 的第二品类，不是工作台里的第二个按钮。
2. 0.5B 与 1.5B 都已在本机 CPU 跑通；**云端大模型** 在环 `not_run`，不写成“云端已跑通”。
3. 真人试玩 `not_run`；不写成“新手能活 90 秒”。
4. 页面标签固定为 4.1，4.1-r2 只改下载包与仓库，不改任何可见 UI。
5. 创空间首屏约 16 s，不写成“秒开”；历史隧道 URL 已失效，只作为历史部署证据。
6. 已发布手记里的 `playsmith-3.0/releases/tag/v3.0.0` 仍 404；不代用户改已发布帖子，只在包内写正确地址。

## 三、最短复跑路径

```bash
npm test
npm run conductor -- verify --briefs briefs/td
npm run doctor
npm run e2e
```

四条命令合计约 30 秒（e2e 需 Playwright）；预期输出见 `docs/QUICKSTART-5MIN.md`。
