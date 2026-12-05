# 1.5B 本地在环实跑记录（2026-12-05）

这是一次真实运行：本机 CPU 启动 llama.cpp，加载 Qwen2.5-1.5B-Instruct Q4_K_M，浏览器里输入一句 brief，模型返回 JSON，编译器夹取后直接生成可玩关卡，再对生成关卡跑 1800 步自检。

## 环境

| 项 | 值 |
|---|---|
| 机器 | Windows，CPU 8 线程（未用 GPU） |
| 推理 | `llama-server` 1.1.0-dev，build 12900 |
| 模型 | `qwen2.5-1.5b-instruct-q4_k_m.gguf`，1,117,320,736 B |
| SHA256 | `6A1A2EB6D15622BF3C96857206351BA97E1AF16C30D7A74EE38970E434E9407E` |
| 端点 | `http://127.0.0.1:8082/v1`，context 4096 |
| 页面 | `examples/echo-defense/forge.html` |

## 启动

```bat
llama-server.exe -m models\qwen2.5-1.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8082 -c 4096 --threads 8
```

页面里把 Base URL 设为 `http://127.0.0.1:8082/v1`，模型名填 `qwen2.5-1.5b-instruct-q4_k_m.gguf`，Token 填 `local`。

## 输入

> 做一个雨夜霓虹的塔防：敌人从地铁口涌出，玩家用声波、霜冻和迫击炮守住一条走廊，节奏先慢后快。

请求参数：`temperature 0.9`、`top_p 0.95`、`max_tokens 420`、`response_format json_object`。

## 结果

- 页面状态：`LLM 成功 · 11600ms · qwen2.5-1.5b-instruct-q4_k_m.gguf`
- 来源标记：`LLM`（不是规则回退）
- 生成关卡：`雨夜霓虹塔防` / `霓虹塔防 · 声波、霜冻、迫击炮`
- 生成参数：`SEED 15580 · 120s · 6 WAVES · 210E / 18 LIVES`
- 生成后 HUD：`LIVES 18 · ENERGY 210 · WAVE 1/6`
- 编译器动作：`曲线已排序/修正为严格递增`
- 生成关卡自检：`SELF-TEST PASS`，`1800 steps · hash e21f4fe1`，`restore +600 · hash 39655c9d`，`deterministic YES · finite YES · kills 19 · towers 4`，8 ms

服务端计时：

| 阶段 | 数值 |
|---|---|
| prompt | 303 tokens / 2226.36 ms / 136.10 tok/s |
| eval | 179 tokens / 9354.64 ms / 19.03 tok/s |
| 端到端（服务端 total） | 11,581 ms |
| 端到端（页面计时） | 11,600 ms |

## 这次证明了什么

1. 1.5B 在纯 CPU 上能返回可解析 JSON，页面确实把它标成 `source=LLM`。
2. 模型只提参数，越界由编译器夹取：曲线被修正，坏 spec 没有进游戏。
3. 生成出来的关卡能过 1800 步、快照/恢复哈希一致、有限状态、19 次击杀，不是“只生成不验证”。
4. 同一套 `forge.html` 从 0.5B 换到 1.5B 只改端点与模型名，说明接口没有绑死某个模型。

## 这次没证明什么

- 只跑了一次，不能证明「每次都能成功」；失败路径仍会回退规则。
- 没有 GPU 加速数据，19.03 tok/s 是 8 线程 CPU 的成绩。
- 1.5B 仍只提参数，不是完整 spec 生成器；复杂玩法仍要靠声明式编译器。

## 证据

- `evidence/v412-15b-forge.json`：结构化结果与模型哈希
- `evidence/v412-15b-forge.png`：生成后页面截图（状态栏、关卡名、HUD）
- `evidence/v412-15b-forge-selftest.png`：生成关卡 1800 步自检截图
- `evidence/v412-15b-forge-server.log`：llama-server 原始计时日志
