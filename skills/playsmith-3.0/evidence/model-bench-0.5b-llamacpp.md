# 本地 0.5B 实测（llama.cpp / Q4_K_M）· 2026-12-04

本文件记录一次**真实执行**的小模型批量实测。所有数字来自本机进程输出，未跑的不写。

## 一、运行环境

| 项 | 值 | 证据 |
| --- | --- | --- |
| 推理运行时 | `C:\Program Files\Loomy\resources\local-model-runtime\win32-x64\llama-server.exe`（本机已有，未安装新软件、未联网下载） | 启动日志 `llm-bench\server-8082.log.err` |
| 模型 | `qwen2.5-0.5b-instruct-q4_k_m.gguf`，n_params **630,167,424**，ftype **Q4_K - Medium**，n_ctx 2048 | `/v1/models` 返回的 `meta` 字段 |
| 端点 | `http://127.0.0.1:8082/v1`（OpenAI 兼容，仅本机监听） | `GET /v1/models` 200 |
| 端到端连通性 | 单轮 `{"ok":true}` 回包 **4260 ms** | 探针脚本 |
| 评测脚本 | 仓库自带 `scripts/model-bench.mjs` | 未改动 |

## 二、命令

```powershell
# 1) 起本地端点（CPU，4 线程）
& "C:\Program Files\Loomy\resources\local-model-runtime\win32-x64\llama-server.exe" `
  -m "...\llm-bench\models\qwen2.5-0.5b-instruct-q4_k_m.gguf" -c 2048 -t 4 `
  --host 127.0.0.1 --port 8082 -n 384

# 2) 跑评测：N=5 次，最多 2 轮修复
node scripts/model-bench.mjs --endpoint http://127.0.0.1:8082/v1 `
  --model qwen2.5-0.5b-instruct-q4_k_m --params 0.5B --quant q4_k_m `
  --n 5 --max-repair 2 `
  --brief "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟" `
  --out evidence/model-bench-result.json
```

总耗时 **361.5 秒**，退出码 0。

## 三、结果

| 指标 | 值 |
| --- | --- |
| 尝试次数 N | 5 |
| 编译（schema）成功 | **0 / 5**（0%） |
| 进入闸门判分的次数 | 0（编译都没过） |
| 闸门全过 | 0（分母为 0，故通过率记 null，不记 0%） |
| 平均修复轮次 | **2.00**（打满上限仍未救回） |
| 单次首轮耗时 | 51.9s / 51.9s / 60.9s / 61.7s / 80.4s |

逐次结果：

| # | 结论 | 轮次 | 每轮错误数 | 最后一轮错误摘要 |
| --- | --- | --- | --- | --- |
| 1 | REJECTED | 3 | 1 → 5 → 5 | specVersion 不符: undefined；meta 缺失；player 缺失；enemies 为空或非法；waves 为空或非数组 |
| 2 | REJECTED | 3 | 1 → 5 → 5 | 同上 |
| 3 | REJECTED | 3 | 1 → 5 → 5 | 同上 |
| 4 | REJECTED | 3 | 1 → 5 → 5 | 同上 |
| 5 | REJECTED | 3 | 1 → 5 → 5 | 同上 |

## 四、失败模式（不是“差一点”，是结构层就崩了）

- 模型会把 schema 当作文本来“描述”：输出里出现 `"dash?: {` 这类非法键名、把 `armor` 写成对象而该字段应为数值、`palette` 给成数组、`difficulty` 给成数字。
- 输出普遍在 **700–730 字符**处结束（`finish_reason: stop`），规格远未写完，`enemies`、`waves` 两个必填块整块缺失。
- 两轮修复（把错误清单回喂）之后，五条错误**一条都没消掉**：模型只会重写一遍同样的坏结构。
- 结论：**0.5B 在本 brief 上产不出可编译的规格**，与页面把下限定在 1.5B 的判断一致。

## 五、与历史证据的关系（两份不同时间点的数据，别混）

| 时间 | 模型 | 端点 | 结论 | 文件 |
| --- | --- | --- | --- | --- |
| 2026-12-01 | qwen2.5-0.5b q4_k_m | 127.0.0.1:8080/v1 | 2 轮修复后 FAIL（genre 不符、verb/metric 全无效） | `evidence/model-inloop-local-05b.json` |
| 2026-12-01 | qwen2.5-1.5b q4_k_m | 127.0.0.1:8081/v1 | 1 轮即 PASS | `evidence/model-inloop-local-15b.json` |
| 2026-12-04 | qwen2.5-0.5b q4_k_m | 127.0.0.1:8082/v1 | N=5，编译 0/5 | 本文件 + `evidence/model-bench-result.json` |

后两条是不同口径：12-01 的后端做的是“游玩循环 JSON”校验，12-04 走的是完整规格 schema + 编译 + 27 局闸门链路，后者更严，所以同是 0.5B，结论从“FAIL”收紧为“编译 0/5”。

## 六、适用边界（别过度外推）

- 只对应 **这一个模型（0.5B / Q4_K_M）、这一台机器（CPU 4 线程）、这一个端点实现（llama.cpp）**。
- 只跑了 **arena 类 brief 一条**，N=5；TD 类 brief 未计入闸门口径。
- 未做 1.5B / 3B 的同口径复测（当前机器只有 0.5B 权重），所以“1.5B 能否稳定过闸门”仍是历史单次样本（基于历史样本的估算，非实测）。
- 未装新软件：运行时来自本机已有的 Loomy 内置 llama.cpp；Ollama 安装包在本机静默安装失败（exit 1），未使用。

## 七、复现

1. 起端点（上面第 1 条命令），确认 `GET /v1/models` 返回该 gguf；
2. 跑第 2 条命令，读 `evidence/model-bench-result.json`；
3. 期望看到：`status: "run"`、`aggregate.compileSuccess === 0`、`avgRepairRounds === 2`；若数字不同，说明模型/量化/端点与本记录不一致，请在结论里注明实际配置。
