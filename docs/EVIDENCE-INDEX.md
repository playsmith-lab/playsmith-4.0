# 证据索引（4.1-r2）

每条结论只对应一个可复跑的命令和一个落盘文件。没有“页面里写了所以算数”。

| # | 结论 | 复跑命令 | 证据文件 | 当前值 |
|---|---|---|---|---|
| 1 | 全量断言 1,342 条，分三层 | `npm test` | `evidence/npm-test-v412.log` | STATIC 214 / INVARIANT 368 / BEHAVIOR 760 |
| 2 | 行为层 760 条跑真实模拟 | `npm run test:behavior` | `evidence/behavior-v412.log` | 20 briefs × 38 checks，全 PASS |
| 3 | 塔防 20 条 brief 端到端 100% | `npm run conductor -- verify --briefs briefs/td` | `evidence/conductor-verify.json` | 20/20，六闸门各 20/20 |
| 4 | 自动修复 10/10 | `npm run doctor` | `evidence/gate-doctor-battery.json` | 10 例注入，10 例修复，最多 2 轮 |
| 5 | 同输入两次导出字节一致 | `node tools/byte-check.mjs` | `evidence/byte-identity-v412.json` | 两次 SHA256 相同 |
| 6 | arena 10 道闸门 100/100 | 工作台点「运行一次真实闭环」 | `evidence/trace-sample.json` | score 100，10/10 pass，9 局 |
| 7 | 导出 60,879 B 且自检 PASS | 工作台点「导出」 | `evidence/v34-export.txt` | `SELF-TEST PASS` · 0 error |
| 8 | 塔防快照/恢复确定 | 塔防页点「运行自检」 | `evidence/td-selftest.json` | h2 = h3，kills 20，finite true |
| 9 | CI 三版本矩阵 + e2e | GitHub Actions | `.github/workflows/ci.yml` `tests/e2e.mjs` | Node 18/20/22 + Playwright |
| 10 | 版本口径扫描 | `node tools/version-scan.mjs` | `evidence/version-scan-v412.txt` | 旧版本字符串只允许出现在历史文件 |

## 未验证 / 不写成证据的项

- **0.5B / 1.5B 云端在环**：本次没有可用 endpoint，`not_run`。不写成“已跑通”。
- **真人试玩**：本次没有第三方试玩记录，`not_run`。不写成“新手能活 90 秒”。
- **线上公网入口**：最后一次隧道实测是 2026-12-02，URL 已失效；只作为历史部署证据。

## 怎么读这些文件

- `conductor-verify.json` 里每个 brief 都有 `gates` 布尔表和 `failed` 列表；`passed` 是汇总。
- `gate-doctor-battery.json` 里每例有 `beforeOk`、`afterOk`、`rounds`；`rounds` 里记录改了哪个变量、从多少到多少。
- `npm-test-v412.log` 末尾三行是分层计数与 `ALL PASS`；前面每条 PASS/FAIL 都能追到断言名。
- `byte-identity-v412.json` 记录两次导出的路径、字节数与 SHA256。
