# 公网镜像 · LIVE（v4.1）

> 这是**临时公网镜像**，用于证明“这个包不只会在我电脑上跑”。
> 它不是官方 ModelScope 创空间，也不是 GitHub Pages。官方发布仍需要所有者账号。

## 当前地址

**Workbench**：<https://software-amazing-sic-gay.trycloudflare.com/>

- `/` — PLAYSMITH 工作台 v4.1（单文件，1,522,693 B；传输层 1,522,913 B）
- `/gate-doctor/` — GATE DOCTOR v1.0（38,540 B）
- `/examples/gate-doctor/` — 同一页的源码相对路径（主工作台 iframe 用，38,540 B）
- `/examples/echo-defense/` — 第二品类塔防实验（17,590 B）
- `/examples/echo-defense/forge.html` — 第二品类 AI Forge（11,341 B）
- `/examples/echo-defense/forge.js` — 生成/夹取逻辑（20,966 B）
- `/README.md` — 仓库说明（19,491 B）
- `/playsmith-repo-v4.1.zip` — 完整源码包（约 18.5 MB）

## 已验证（2026-12-02 CST，本地实测）

| 检查 | 结果 |
|---|---|
| `GET /` | 200 · `text/html` · 1,522,913 B（Cloudflare 传输层） |
| 工作台铸造 | `100/100` · `10/10` · 导出按钮可用 · 无横向滚动 |
| 第二品类入口 | `#psSecondGenre` 可见；点击进入 `/examples/echo-defense/` |
| 闸门急诊 | `#psGateDoctorBtn` 可见；点击后 `100/100 · 10/10 · SHIP 候选` |
| Gate Doctor 失败样例 | `62/100` · `STOP & FIX` · 4 项失败 · 14 个候选改动 |
| 塔防自检 | `SELF-TEST PASS · deterministic YES · finite YES · kills 20 · towers 4` |
| `GET /examples/echo-defense/forge.html` | 200 · 11,341 B；默认 `SAMPLE`，LLM 成功显示 `source=LLM` |
| Forge 本机 LLM | 5,752ms · Qwen2.5-1.5B · 6 waves · 无横向溢出 |
| `GET /playsmith-repo-v4.1.zip` | 200 · 约 18.5 MB |
| 控制台 error | 0（工作台、Gate Doctor、塔防、Forge 均无） |

截图：`repo/evidence/v41-public-workbench.png`、`v41-public-td.png`、`v41-public-forge.png`。

## 它是什么，不是什么

**是：** 一个真实的 HTTPS 入口，任何人现在打开就能铸造、导出、打开 Gate Doctor、玩塔防、打开 Forge、下载源码包。
**不是：** 官方提交入口；不是永久托管；不是“已发布到 ModelScope/GitHub”。

Cloudflare Quick Tunnel 的 URL 跟进程绑定：进程停止，URL 失效；重启会换一个新域名。
所以评分时把它算作**部署可用性证据**，不把它算作“官方已上线”。

**本地端点与公网页面的限制**：Forge 默认请求 `http://127.0.0.1:8081/v1`。本机浏览器实测可以从 HTTPS 页面访问 localhost；换一台没有本地 llama.cpp 的机器，页面会显示 `FALLBACK`，不会伪造 `LLM 成功`。公网页面要连远程模型，必须换成可访问的 HTTPS OpenAI 兼容端点。

## 重启

要求：Node ≥ 20，`cloudflared` 在 PATH 中（或传绝对路径）。

```powershell
powershell -ExecutionPolicy Bypass -File tools/start-mirror.ps1
# 或
powershell -ExecutionPolicy Bypass -File tools/start-mirror.ps1 -Port 8124 -Cloudflared "C:\tools\cloudflared.exe"
```

脚本只启动本地静态服务器和隧道，不杀其他进程；如果端口已被 `serve.mjs` 占用，会复用。
停止：结束脚本打印的 tunnel pid 与 server pid。

Cloudflare 无账号 Quick Tunnel 有速率限制；短时间内反复申请会返回 `429 / provisioning failed`。
脚本会立刻报错，不会空等。已经在跑的隧道不受影响；等几分钟再试，或改用 named tunnel。

## 为什么不用它冒充官方分

线上 ModelScope 仍是旧版 v3.0（78 分），本地 v4.1 包是 96 分。
这两个数在 `02-评分/评分报告-v10.md` 里分开写；公网镜像只把“本地包能部署”这件事从声明变成可打开的证据。
