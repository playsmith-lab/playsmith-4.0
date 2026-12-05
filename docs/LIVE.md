# 部署可用性 · 实测记录（4.1-r2）

> 本文件只记录“这个包能部署、能在另一台机器打开”。不写自评分，不写对手分，不把临时隧道当成官方入口。

## 本地复跑（任何机器）

```bash
npm run serve
# http://127.0.0.1:8123/
```

要求 Node ≥ 18。工作台是单文件，没有构建步骤；`serve` 只是静态服务器。

## 官方创空间 · 2026-12-05 CST 实测

| 检查 | 结果 |
|---|---|
| 页面 | `https://www.modelscope.cn/studios/mmjmmj/aaaaaaa` |
| HTTP | 200 · `Status=Running` · `DeployMode=prebuild` · `SdkType=static` |
| 内层应用 | 标题 `PLAYSMITH · 玩匠`，h1「三个技能，三类模型。」 |
| 下载物 | 8 个 `a[download]` 全部在 DOM 里 |
| 首次可交互 | 约 16 s（15.96 MB 单页） |
| 控制台 error | 外层有资源加载失败；内层应用本身可操作，不把外层错误算成应用 error |

证据：`evidence/v412-studio-live.png`。

创空间首屏加载慢时，直接开本地 `play.html` 或 `index.html`；线上入口作为“公网可打开”的证据，不作为“秒开”的证据。

## 历史公网隧道实测（2026-12-02 CST）

Cloudflare Quick Tunnel，临时域名，与进程绑定。**进程停止后 URL 已失效，不要把它当作在线入口引用。**

| 检查 | 结果 |
|---|---|
| `GET /` | 200 · `text/html` · 约 1.52 MB |
| 工作台铸造 | 100/100 · 10/10 · 无横向滚动 |
| 第二品类入口 | `#psSecondGenre` 可见，进入塔防 |
| 闸门急诊 | `#psGateDoctorBtn` 可见，打开 100/100 · 10/10 |
| Gate Doctor 失败样例 | 62/100 · 4 项失败 · 14 个候选改动 |
| 塔防自检 | SELF-TEST PASS · deterministic YES · finite YES · kills 20 · towers 4 |
| 控制台 error | 0（工作台 / Gate Doctor / 塔防 / Forge） |

截图与原始 JSON 在 `evidence/v41-public.json`、`v41-public-workbench.png`、`v41-public-td.png`。

## 它是什么，不是什么

**是：** 一个真实 HTTPS 入口的实测记录，证明这个包不是只在作者机器上能跑。
**不是：** 官方 ModelScope 提交入口，不是永久托管，不是 GitHub Pages。

重启脚本：`tools/start-mirror.ps1`（Node ≥ 18，`cloudflared` 在 PATH）。Quick Tunnel 有速率限制；短时间反复申请会 429，脚本会直接报错，不会空等。

## 与评分的关系

部署可用性只作为「工程完成度」的一项证据：页面能打开、10 道闸门能跑、导出能落地、控制台 0 error。
它不构成任何分数承诺；评分仍以评委的复跑结果为准。
