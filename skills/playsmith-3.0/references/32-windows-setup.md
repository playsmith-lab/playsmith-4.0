# 32 · Windows 环境坑与配置

本文件记录在 Windows 上跑 PLAYSMITH 离线链路会踩到的环境问题：Node 版本、git 不在 PATH、编码与换行、路径空格、本地模型端点、权限与杀软拦截。所有脚本零 npm 依赖，不需要 `npm install`；命令在仓库技能根目录（`skills/playsmith-3.0/`）下执行。

## 一、前置要求

- Node.js ≥ 18（用内置 `node:fs`、`node:path`、`node:vm`、`node:child_process`、`node:os`，不依赖第三方包）。
- 确认版本：

```powershell
node --version
npm --version
```

版本低于 18 时，`node:vm` 上下文行为、`AbortSignal.timeout`、`JSON` 处理都可能不一致；先升级 Node 再跑链路。

- 不需要联网装依赖；脚本只访问 `--endpoint` 指定的本机模型端点，离线验收段（runner / gates / audit / probe）不发网络请求。

## 二、git 不在 PATH 的坑

部分 Windows 机器装了 Git 但没把 `git.exe` 加进系统 `PATH`，或者只在 Git Bash 里可用、PowerShell 里找不到。表现：脚本或外部工具调 `git` 报“不是内部或外部命令”。

处理方式：

1. 先确认 git 位置：

```powershell
Get-Command git -ErrorAction SilentlyContinue
git --version
```

2. 找不到时，要么把 Git 安装目录（常见 `C:\Program Files\Git\cmd`）加进用户环境变量 `Path`，要么在调用处写全路径。
3. 本包脚本本身不调 git；git 只在版本管理和证据留痕时用到。验收链路（runner / gates / probe）不依赖 git 可执行文件，不要因为 git 缺失就判定链路坏了。
4. 交付纪律要求不 push；本地提交与否不影响离线验收。

## 三、编码与换行

### 文件编码

脚本统一按 UTF-8 读写：`readFileSync(path, "utf8")`、`writeFileSync(path, md, "utf8")`。Windows 中文系统默认 ANSI 代码页可能是 GBK（936），用记事本另存规格 JSON 时容易存成 GBK，Node 按 UTF-8 解析会出现乱码或 JSON 解析失败。

处理方式：

- 规格 JSON、证据文件一律用 UTF-8（无 BOM）保存。
- PowerShell 里查看中文报告出现乱码时，先切输出编码：

```powershell
[Console]::OutputEncoding = [System.Text.Encoding]::UTF8
chcp 65001
```

- JSON 里的中文标题、口号、中文名允许保留；键名必须是 ASCII。

### 换行

脚本写文件用 `\n`；Windows 上 Git 若配了 `core.autocrlf`，检出时可能转 CRLF。JSON 解析对换行不敏感，但比对指纹时注意：规格文件本身的换行不进 `specHash`，进哈希的是编译后规格结构与数值。

## 四、路径空格与中文路径

### 带空格的路径

本机实测的 llama-server 路径在 `C:\Program Files\Loomy\...`，目录名带空格。PowerShell 调用可执行文件必须用 `&` 加引号：

```powershell
& "C:\Program Files\Loomy\resources\local-model-runtime\win32-x64\llama-server.exe" `
  -m "C:\path\to\model.gguf" -c 2048 -t 4 `
  --host 127.0.0.1 --port 8082 -n 384
```

直接写 `C:\Program Files\...` 不加引号会被拆成两个参数。脚本内部用 `resolve()`、`join()` 拼路径，传 `--out`、`--template`、`--spec` 参数时同样加引号。

### 中文与非 ASCII 路径

仓库路径含中文目录（如“源码包”）时，Node 内置模块按 UTF-8 处理一般没问题；但 llama.cpp 这类原生程序对中文路径的 gguf 权重兼容性差，建议模型权重放在纯英文路径下。证据文件、trace、报告留在仓库目录即可。

### 长路径

个别仓库层级深，Windows 默认 260 字符路径上限可能触发路径过长错误。遇到时启用长路径支持，或把仓库克隆到更短的根目录（如 `C:\playsmith\`）。

## 五、本地模型端点配置

小模型实测段需要本机 llama.cpp 端点。历史留存端点：0.5B 曾用 8080 / 8082，1.5B 曾用 8081；推荐新跑法 8082 跑 0.5B、8083 跑 1.5B（见 `references/34-local-model-serving.md`）。

```powershell
# 确认端点在线
Invoke-RestMethod http://127.0.0.1:8082/v1/models
```

常见问题：

- 端口被占用：换 `--port`，同时改 `--endpoint` 参数。
- 权重文件找不到：`-m` 路径加引号，先 `Test-Path` 确认。
- 端点起得来但 `/v1/chat/completions` 超时：线程数、上下文长度、`-n` 输出上限按机器配置调。
- 没装新软件：本机运行时来自已有 Loomy 内置 llama.cpp；Ollama 安装包在本机静默安装失败（exit 1）的记录见证据文件，不要假设它可用。

## 六、权限与杀软

- 脚本只在技能目录和系统临时目录（`tmpdir()/playsmith-*`）写文件；`skill-selftest.mjs` 的塔防产物写到临时目录，不回写 `evidence/`。
- 杀软可能拦截 `node` 起子进程（`spawnSync` 调 gates 脚本）或扫描 gguf 大文件；出现子进程退出码异常时，先看是不是被实时防护拦截。
- 不需要管理员权限跑离线验收；不要为了跑脚本给 Node 提权。
- 交付目录在用户自己的项目文件夹内；不要改 `vendor/`、`lib/`、既有 evidence 的只读记录。

## 七、PowerShell 语法注意

本包命令示例在 PowerShell 7 下验证：

- 续行用反引号 `` ` ``，不是反斜杠。
- `&&`、`||` 只在 PowerShell 7+ 可用；5.1 里用 `;` 分段，靠退出码判断。
- 路径用单引号字面量；双引号会展开变量。
- 传 JSON 字符串参数（`--brief "..."`）时，内部引号要转义或改用单引号包外层。

```powershell
# 正确：brief 含中文与标点，外层双引号
node scripts/runner.mjs --brief "做一个一命弹幕竞技场，敌人会分裂" --runs 27 --seed 42 --out out/
```

## 八、排错速查

| 现象 | 先查什么 |
| --- | --- |
| `node` 不是命令 | Node 没装或没进 PATH；`node --version` |
| JSON 解析失败 | 文件编码是不是 GBK；键名有没有中文 / 非法字符 |
| 路径报找不到 | 参数有没有加引号；目录名空格 |
| 子进程 gates 退出码异常 | 杀软拦截；`spawnSync` 的 cwd 是否技能根目录 |
| 端点 404 / 连接拒绝 | llama-server 没起；端口与 `--endpoint` 不一致 |
| 中文报告乱码 | `[Console]::OutputEncoding` 切 UTF-8 |
| 长路径报错 | 启用长路径或挪到短根目录 |

## 补充：环境变量配置步骤

Git 不在 PATH 时，按用户级环境变量补：打开系统属性 → 环境变量 → 用户变量 `Path`，新增 `C:\Program Files\Git\cmd`；重开 PowerShell 后 `git --version` 应能返回版本。只在当前会话临时加：

```powershell
$env:Path += ";C:\Program Files\Git\cmd"
git --version
```

Node 安装后若新开的 PowerShell 仍找不到 `node`，同样检查 `Path` 里有没有 Node 安装目录；安装包勾选“Add to PATH”可以自动处理。版本核对要求 ≥18，低于 18 先升级，不要靠改脚本兼容旧语法。

## 补充：编码问题的具体表现与处理

GBK 存成的 JSON 被 Node 按 UTF-8 解析时，常见表现是中文标题变成乱码，或者 `JSON.parse` 直接抛错。处理流程：用编辑器（VS Code 等）打开文件，看右下角编码，转成 UTF-8 保存；确认无 BOM——带 BOM 的 JSON 头部会让解析器把 BOM 当字符。命令行快速查看文件头字节：

```powershell
Format-Hex path\to\spec.json | Select-Object -First 1
```

报告文件由脚本 `writeFileSync(..., "utf8")` 写出，本身是 UTF-8；控制台显示乱码多是输出编码问题，先切 `[Console]::OutputEncoding`，不要回头改文件。规格 JSON 里的键名保持 ASCII，中文只放在 `title`、`cn`、`tagline` 这类字符串值里。

## 补充：路径空格的完整处理

本机模型运行时在 `C:\Program Files\Loomy\resources\local-model-runtime\win32-x64\`，两层目录带空格。PowerShell 规则：可执行文件路径用 `&` 调用并整体加引号；参数里的权重路径也加引号；`--out`、`--template`、`--spec` 指向带空格目录时同样加引号。反例写法：

```powershell
# 错：路径被拆成两段
C:\Program Files\Loomy\...\llama-server.exe -m model.gguf

# 对：& 加引号
& "C:\Program Files\Loomy\...\llama-server.exe" -m "C:\path with space\model.gguf"
```

脚本内部用 `resolve()`、`join()` 拼相对路径，从技能根目录执行可以避开大部分空格问题；不要把技能包放在桌面“ 新建文件夹 ”这类带首尾空格的目录。

## 补充：权限、杀软与临时目录

离线验收写两类位置：`--out` 指定的产物目录，和 `$env:TEMP` 下 `playsmith-*` 临时目录。`skill-selftest.mjs` 的塔防产物落到临时目录，不回写 `evidence/`；这是有意的隔离，避免自检污染正式证据。杀软实时防护可能拦截 `node` 派生子进程（`spawnSync` 调 gates 脚本），表现为子进程退出码异常、stderr 空；遇到时先在防护日志里查拦截记录，再决定加排除目录，不要盲目给 Node 管理员权限。

## 补充：PowerShell 常用核对命令

```powershell
# Node 与依赖核对
node --version
Test-Path scripts\gates.mjs

# 端口核对（模型端点）
Test-NetConnection 127.0.0.1 -Port 8082

# 文件编码核对
Get-Content path\to\spec.json -Encoding UTF8 -TotalCount 3

# 临时目录位置
$env:TEMP
```

跑链路时 cwd 应在技能根目录（`skills/playsmith-3.0/`）；脚本里 `here = dirname(fileURLToPath(import.meta.url))` 定位自身目录，vendor 与 examples 相对脚本解析，从别的目录调用也能找到内置模板，但 `--out` 与相对规格路径按当前 cwd 解析。

## 补充：离线与联网边界

离线验收段（runner、gates、audit、td、probe、coverage、mutation、parity、report、lint、scaffold 结构部分）不发网络请求；只有 `model-bench.mjs`、`spec-scaffold.mjs` 的模型调用段访问 `--endpoint` 指定的本机回环地址。断网跑验收时，模型相关步骤会记端点错误，其余链路不受影响。不要把模型端点暴露到局域网，`--host` 保持 `127.0.0.1`。

## 补充：从零在一台 Windows 机器上跑通的顺序

先装 Node ≥18，装完新开 PowerShell 跑 `node --version` 确认进了 PATH。再把技能包放到纯英文或可含中文但路径无首尾空格的目录，从技能根目录跑 `node scripts/skill-selftest.mjs`，先确认自检串跑通过：arena 闸门自检、审计自检、塔防四条、规格静态校验各任务出结论。自检通过再跑完整 27 局 `node scripts/runner.mjs --runs 27 --seed 42 --out out/`。模型实测段最后接，先起端点探活，再跑 bench 或 scaffold。

这个顺序的理由是自检不依赖模型端点、不依赖浏览器，能先把 Node 环境、脚本路径、vendor 加载这层基础问题排掉。如果自检就报模块找不到或路径错误，先修环境，不要急着跑完整验收。自检里平台闸门任务记 SKIP 是预期口径，不是失败；本地没有 `gates-plat.mjs`，不要去找这个文件。

## 补充：Windows 上常见的路径与权限细节

技能包可能放在用户目录、桌面或同步盘目录。同步盘（网盘客户端）有时会锁定文件或延迟同步，导致脚本读 vendor 镜像时拿到临时占位文件；验收期间建议把包放在本地磁盘目录，不放在正在同步的网盘文件夹。`vendor/arena-page-module.js` 体积较大，被同步盘替换成占位件时，加载器会报自举标记找不到。

写产物的目录要可写。`--out` 指向受保护目录（如 `C:\Program Files\` 下）会触发权限提示；普通用户目录、项目目录、临时目录可写。脚本不需要管理员权限，遇到写权限报错先检查目录归属，不要用提权方式跑 Node。证据目录 `evidence/` 下既有记录是只读核对对象，自检产物默认写临时目录，不要把自检结果覆盖进正式证据。

## 补充：编码与中文内容的处理习惯

规格 JSON 里允许中文标题、口号、中文名，但键名和枚举值保持 ASCII。用记事本保存容易默认 ANSI 编码，建议用代码编辑器保存为 UTF-8。命令行传中文 brief 时，PowerShell 对中文参数的处理依赖控制台编码；出现乱码先切 UTF-8 输出编码，再核对端点收到的内容。报告 Markdown 由脚本按 UTF-8 写出，中文在编辑器里正常显示；如果报告里中文变问号，先查写出环节编码，不要回头改 trace 数据。

## 补充：离线环境下的预期行为

断网跑离线验收段是设计内行为：runner、gates、audit、td、probe、coverage、mutation、parity、report、lint 都不发网络请求。模型调用段在端点不可用时记端点错误，不影响其余链路结论。不要为了“跑通模型段”去连公网模型；本包模型口径是本地回环端点。交付材料里注明本机环境：Node 版本、操作系统、模型端点与权重、是否离线跑通。

## 补充：Node 版本与模块类型核对

脚本是 `.mjs`，按 ES Module 执行；不依赖 `node_modules`，不需要 `npm install`。如果执行报 `Cannot find module`，先看当前目录是不是技能根目录，再看脚本路径是否拼错。Node 版本低于 18 时，部分语法与路径行为会不一致；`node --version` 显示主版本号低于 18 就先升级。

命令历史里把常用命令留成副本：自检、27 局跑局、arena 闸门、审计、塔防四条、探针、覆盖、变异、对照、汇总各一条完整命令。出现环境问题时，先在新 PowerShell 窗口里用这些命令复现，排除上一条命令残留变量的影响。Windows 下路径含中文或空格时，命令整体用引号包住；模型权重路径建议提前挪到无空格目录，减少引号转义问题。

## 补充：显卡与推理说明

本机离线试玩与闸门不调用显卡；模型段用 llama-server 的 CPU 推理口径，不依赖 CUDA。安装带 GPU 的后端与权重属于可选优化，本包证据里的 0.5B、1.5B 记录都按 CPU 口径引用。若机器上同时存在多个 Node（如 nvm、便携版），先确认当前 PowerShell 里 `node` 指向哪个版本，避免改了 PATH 但新窗口仍走旧版本。

## 九、评审勾选清单

- [ ] `node --version` ≥ 18，零 npm 依赖可直接跑脚本。
- [ ] 规格与证据文件保存为 UTF-8 无 BOM。
- [ ] 带空格路径的可执行文件与参数都加了引号。
- [ ] 模型权重放在纯英文路径。
- [ ] 端点端口、`--endpoint`、证据记录三者一致。
- [ ] 离线验收段不依赖 git、不依赖联网。
- [ ] 临时目录产物与正式 evidence 目录分开。
