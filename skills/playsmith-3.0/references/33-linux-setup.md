# 33 · Linux / 容器环境配置

本文件讲在 Linux 主机或容器里跑 PLAYSMITH 离线链路的配置要点：Node 运行时、端口占用、llama-server 起法、无头环境、路径与权限、内存限制。先说明口径：本包留存的实测证据来自 Windows 本机，Linux 下的命令是通用部署口径，没有在 Linux 上留下对照跑数；在 Linux 跑出结果后，数字要按本机环境重新记录，不要照搬 Windows 证据。

## 一、Node 运行时

脚本零 npm 依赖，只要求 Node ≥18。

```bash
node --version
```

安装方式按发行版选一种：

- 系统包管理器（Debian/Ubuntu）：确认仓库自带版本 ≥18；版本不够时用 Node 官方二进制或 nvm 装。
- 官方二进制：下载 `node-v18-linux-x64.tar.xz`，解压后把 `bin` 加进 `PATH`。
- 容器基础镜像：选 `node:18` 或更高的官方镜像，避免在精简镜像上缺 `node:vm` 依赖的系统库。

不需要 `npm install`；不要在技能目录里跑 `npm init` 或装第三方包，保持零依赖口径。

## 二、目录与权限

- 把技能包放到普通用户可写目录，例如 `/home/user/playsmith/skills/playsmith-3.0/`。
- 脚本写两类位置：`--out` 指定的产物目录，和系统临时目录（`$TMPDIR`，默认 `/tmp` 下 `playsmith-*`）。
- 不要用 root 跑验收；`vendor/`、`lib/`、既有 `evidence/` 保持只读。
- 容器里若 `/tmp` 挂了 `noexec`，临时目录里的子进程调用可能受限；把 `TMPDIR` 指到可执行可写的工作目录。

```bash
echo $TMPDIR
ls -ld /tmp
```

## 三、端口占用检查

本地模型端点和后续对照服务都走本机回环。起服务前先查端口是否被占：

```bash
# 查 8082 / 8083 占用
ss -ltnp | grep -E '8082|8083'
# 或
lsof -i :8082
```

端口被占时换 `--port`，并同步改评测脚本的 `--endpoint`；不要强行杀占用进程。验收脚本本身不监听端口，只有 llama-server 这类模型端点需要端口。

## 四、llama-server 起法（Linux）

通用 OpenAI 兼容端点起法：

```bash
./llama-server \
  -m /home/user/models/qwen2.5-0.5b-instruct-q4_k_m.gguf \
  -c 2048 -t 4 \
  --host 127.0.0.1 --port 8082 -n 384
```

参数口径：

- `-m`：GGUF 权重路径，Linux 路径用正斜杠，不要有空格。
- `-c`：上下文长度，实测记录用 2048。
- `-t`：线程数，CPU 推理按核数调；容器里先看 `nproc`。
- `--host 127.0.0.1`：只监听本机，不对局域网暴露。
- `--port`：端点端口；0.5B 建议 8082，1.5B 建议 8083。
- `-n`：最大输出 token，槽位填空协议输出很短，384 足够。

起完先探活：

```bash
curl http://127.0.0.1:8082/v1/models
```

返回模型 `meta`（参数量、量化格式、上下文）再跑评测脚本。容器里没有 `curl` 时，用 Node 一行探活也行。

## 五、无头环境

离线验收链路本来就不开浏览器：`node:vm` 加载模块，canvas / DOM 用 Proxy 桩。Linux 容器里不需要装 X11、虚拟显示或浏览器。

- `behavior-probe.mjs`、`behavior-coverage.mjs`、`gates-td.mjs` 同样走 vm 桩，不依赖图形环境。
- 采不到的浏览器信号（pageerror、真实 softlock 事件）按 SKIP 处理，和 Windows 口径一致。
- 若后续要做在线浏览器复核，再单独装 headless Chromium；那不属于离线验收段。

## 六、内存与模型加载

- 0.5B Q4_K_M 权重约几百 MB 量级；1.5B 约 1 GB 出头，按量化和上下文预留内存。
- 容器限制内存时，先确认 `docker run --memory` 或 cgroup 限额大于“权重 + 上下文 + Node 进程”的总和；加载 OOM 会表现为端点起不来或请求被杀。
- CPU 推理单轮延迟比桌面机器高，评测脚本超时口径：`spec-scaffold.mjs` 默认 `--timeout 180000`（180 秒）；机器慢时放宽超时，但要在证据里记录实际单轮耗时。

## 七、编码、换行与文件系统

- 脚本按 UTF-8 读写；Linux 文件系统默认 UTF-8，一般不用额外配置。
- Windows 拷过来的文件若带 CRLF，Node 能解析；shell 脚本若要在 Linux 跑，注意换行符。
- 路径大小写敏感：`examples/templates/Towerline.html` 这类文件名要和磁盘一致；本包模板名全小写（`towerline.html`、`skyline-run.html`、`orbit-bullet.html`）。
- 文件名不要带空格；中文目录在 Linux 下一般可用，但建议证据路径用 ASCII。

## 八、容器化检查清单

把链路打进镜像时：

1. 基础镜像带 Node ≥18，不带额外系统依赖。
2. 技能源码进镜像，`vendor/` 原样保留。
3. GGUF 权重不打进镜像体积；运行时挂载或下载，路径写进启动命令。
4. 端口只暴露回环；评测脚本用 `127.0.0.1` 地址。
5. 产物目录挂出来，便于收集 `trace.json`、`verdict.md`、`evidence/`。
6. 跑一遍 `node scripts/skill-selftest.mjs` 确认自检串跑通过，再跑完整 27 局。

## 九、常见问题

| 现象 | 排查 |
| --- | --- |
| 端点连接拒绝 | 服务没起；端口与 `--endpoint` 不一致；`--host` 绑了外部地址被防火墙拦 |
| 加载模型 OOM | 内存限额过小；上下文 `-c` 过大；换更小量化 |
| 子进程调 gates 失败 | `TMPDIR` 不可执行；Node 路径不在子进程 PATH |
| 中文规格乱码 | 文件不是 UTF-8；locale 未设 UTF-8 |
| 模板找不到 | 路径大小写或相对 cwd 不对；从技能根目录执行 |
| 请求超时 | CPU 线程数不足；超时参数 `--timeout` 过小 |

## 补充：Node 安装方式对照

| 方式 | 适用场景 | 注意点 |
| --- | --- | --- |
| 系统包管理器 | 发行版仓库自带 Node ≥18 | 先 `node --version` 核对版本，旧版不要硬用 |
| 官方二进制 | 无 root 权限、用户目录安装 | 解压后把 `bin` 加进 `PATH`，确认 `node` 可执行位 |
| nvm | 同一机器多版本切换 | 容器里用 nvm 会拉长镜像，优先官方二进制 |
| 官方镜像 `node:18+` | 容器化部署 | 镜像自带运行时，不用再装 |

脚本只用内置模块，不需要 `npm install`；在技能目录里执行 `npm ls` 应当没有第三方依赖记录。若出现 `node_modules`，属于误入，离线验收口径下不要提交。

## 补充：容器镜像草图（口径参考，非成品 Dockerfile）

```dockerfile
FROM node:18-slim
WORKDIR /app
COPY skills/playsmith-3.0 /app/skills/playsmith-3.0
# GGUF 权重运行时挂载，不打进镜像
ENV TMPDIR=/app/tmp
RUN mkdir -p /app/tmp /app/out
WORKDIR /app/skills/playsmith-3.0
CMD ["node", "scripts/skill-selftest.mjs"]
```

要点：基础镜像带 Node ≥18；源码进镜像；权重挂载进来；`TMPDIR` 指到可写可执行目录；产物目录挂出来收集。容器内存限额要覆盖权重、上下文缓存和 Node 进程；CPU 推理在容器里线程数受 `--cpus` 限制，`-t` 不要超过分配核数。

## 补充：内存估算口径

粗算预留内存：GGUF 文件大小 + 上下文缓存（`-c` 2048 按模型量级估算）+ Node 进程与脚本开销。0.5B Q4_K_M 权重约几百 MB，1.5B 约 1 GB 出头；容器 cgroup 限额低于这个和时，加载阶段就会 OOM，表现为端点进程退出或请求被杀。先 `free -h` 看主机内存，再看容器限额；交换分区在 CPU 推理场景会显著拖慢延迟，不作为主要依赖。

## 补充：locale 与编码

Linux 默认 locale 可能是 `C` 或 `POSIX`，中文输出在部分工具下显示异常。脚本文件按 UTF-8 读写，建议会话里设：

```bash
export LANG=en_US.UTF-8
export LC_ALL=en_US.UTF-8
```

规格 JSON 保存为 UTF-8 无 BOM；键名 ASCII，中文放字符串值。文件名保持小写与 ASCII，避免大小写敏感文件系统上找不到模板。

## 补充：服务进程管理

llama-server 是前台进程，终端退出即终止。长期跑用 `nohup` 或系统服务管理：

```bash
nohup ./llama-server -m /home/user/models/model.gguf -c 2048 -t 4 \
  --host 127.0.0.1 --port 8082 -n 384 > server.log 2>&1 &
```

查进程与端口：`ps aux | grep llama-server`、`ss -ltnp | grep 8082`。评测脚本串行调用端点，不需要常驻并发 worker；端点重启后先 `/v1/models` 探活再跑 `model-bench.mjs`。

## 补充：无头环境说明

本包离线链路不开浏览器：vm 桩替代 DOM 与 canvas，固定步长推进状态机。Linux 服务器或精简容器不需要装 X11、Wayland、Chromium；页面 error、真实 softlock 事件这类浏览器侧信号采不到，按 SKIP 处理。若后续要在线复核，单独准备 headless Chromium 环境，那一段不在离线验收口径内。

## 补充：Linux 跑数要记录的环境项

在 Linux 上跑出结果后，证据里要记：发行版与内核、Node 版本、CPU 核数与架构、内存总量、模型权重文件名与量化、`-c / -t / -n` 参数、端点端口、单轮耗时。这些项任一变化，结果不可直接对比；Windows 留存证据（0.5B 编译 0/5 等）不能套用到 Linux 结论上。

## 补充：排错扩充

| 现象 | 排查 |
| --- | --- |
| `node: command not found` | Node 未装或 `PATH` 未含 bin 目录 |
| 模板 `towerline.html` 找不到 | cwd 不对；文件名大小写；相对路径按技能根目录解析 |
| 子进程退出 127 | 子进程可执行文件找不到；Node 路径不在 PATH |
| `/tmp` 下写临时文件失败 | 磁盘满；`noexec` 挂载；改 `TMPDIR` |
| 端点请求慢到超时 | 线程数不足；内存换页；`--timeout` 放宽并记录实际耗时 |
| 中文 JSON 解析错 | 文件非 UTF-8；locale 未设 |
| 加载权重 killed | OOM；调小 `-c` 或提高内存限额 |

## 补充：Linux 环境跑通顺序

先确认 Node ≥18：`node --version`。缺 Node 时按发行版选安装方式，优先官方二进制或官方镜像，不要从旧仓库拉低版本。再把技能包放到用户可写目录，核对模板文件名与大小写：`towerline.html`、`skyline-run.html`、`orbit-bullet.html` 全小写，Linux 文件系统大小写敏感，路径写错会报模板找不到。

从技能根目录先跑自检串跑 `node scripts/skill-selftest.mjs`，确认静态校验、闸门自检、审计自检、塔防四条能跑通；平台闸门任务在本地无对应脚本时记 SKIP，属预期。自检过后再跑完整 27 局 `node scripts/runner.mjs --runs 27 --seed 42 --out out/`。模型段单独起 llama-server 端点，探活通过后再跑 bench。整个过程不需要图形环境，SSH 会话或容器里即可完成。

## 补充：文件系统与路径注意事项

Linux 路径用正斜杠；脚本内部 `join()`、`resolve()` 已处理分隔符，传参时不要再混用反斜杠。模型权重路径建议纯 ASCII、无空格；GGUF 文件体积大，放在本地磁盘而不是网络挂载盘，避免加载阶段 IO 卡顿。`/tmp` 在部分容器里容量小或带 `noexec`，把 `TMPDIR` 指到工作目录下的临时文件夹，保证子进程可写可执行。

产物目录与临时目录分开：`--out` 指到持久化挂载目录收集 trace 与报告，临时目录只放中间产物。证据文件命名保持现有口径，不要在 Linux 跑数后沿用 Windows 证据文件名覆盖；两份环境的记录分开存放，结论分别标注环境。

## 补充：CPU 推理资源调配

容器或主机给 Node 与 llama-server 的资源要分开看。Node 跑试玩网格是纯 CPU 状态机步进，占用不高；llama-server 加载权重和推理吃内存与 CPU 线程。`-t` 线程数不超过分配核数，线程过多会争抢上下文反而变慢。上下文 `-c` 影响缓存占用，2048 是实测口径，内存紧张时不要盲目加大。单轮延迟受 CPU 型号影响明显，证据里记核数与单轮耗时，不与桌面机器的秒级记录直接对比。

## 补充：无头环境与浏览器复核

离线链路本来就按无头设计：vm 桩替代 DOM 和 canvas，固定帧步进，不依赖显示器或浏览器服务。精简容器里不用装 X11 或 Chromium。浏览器侧信号（页面报错、真实软锁事件）在离线环境采不到，按 SKIP 处理；若评审要求在线复核，再单独准备 headless Chromium 环境，那一段不属于本文件的离线部署口径。

## 补充：环境记录与结论边界

在 Linux 上跑出的任何数字，都要连同环境项一起记录：发行版、内核、架构、Node 版本、CPU 核数、内存、模型权重与量化、线程数、上下文长度、端点端口、单轮耗时。Windows 留存的实测结论（0.5B 编译 0/5 等）只对应 Windows 本机，不能套用到 Linux 结果上；两份环境数据分开标注。未在 Linux 复测的模型档位写未跑，不用 Windows 样本外推。

## 补充：容器化最小清单

把技能包搬进容器时，镜像只需 Node ≥18 运行时与包内脚本、vendor、模板、规格示例；不需要浏览器、不需要构建工具链。容器内工作目录设到技能根目录，`--out` 挂到持久卷。llama-server 与权重一般另起容器或主机进程，评测脚本通过 `127.0.0.1` 或容器网络地址连接。

容器内常见报错是文件权限：`out`、临时目录、模型缓存目录对运行用户不可写；先建目录并授权，不要用 root 跑 Node 服务。另一个常见点是换行符：包内脚本在 Windows 上编辑后带 CRLF，Linux 下一般不影响 Node 执行，但若出现异常解析，检查 `.mjs` 文件编码与换行。

## 补充：与 Windows 证据的并列口径

同一套规格在两台机器上复跑，可比项是规格指纹、闸门结论、关键统计量的档位；具体单局耗时、内存占用不跨机对比。证据报告里分别标注环境，不把 Linux 上的快或慢写成模型能力差异。模型段若在 Linux 用不同后端起服务，按本地模型服务篇的要求记录后端与参数，历史 Windows 样本单独保留。

## 十、评审勾选清单

- [ ] `node --version` ≥18，无第三方依赖。
- [ ] 端口占用已排查，端点地址与脚本参数一致。
- [ ] 模型权重路径纯 ASCII、可读，内存限额充足。
- [ ] 无头环境不依赖显示服务。
- [ ] 产物目录与临时目录可写。
- [ ] Linux 跑数单独记录环境（机器、核数、内存、量化、线程数），不照搬 Windows 证据。
- [ ] `skill-selftest.mjs` 串跑通过后再进完整验收。
