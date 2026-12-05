# 0.5B 本地在环实跑记录（2026-12-05）

这不是接口说明，是一次真实运行：本机 CPU 上启动 llama.cpp，加载 Qwen2.5-0.5B-Instruct Q4_K_M，浏览器里输入一句 brief，模型返回 JSON，编译器夹取后直接生成可玩关卡。

## 环境

| 项 | 值 |
|---|---|
| 机器 | Windows，CPU 8 线程（未用 GPU） |
| 推理 | `llama-server` 1.1.0-dev，build 12900，commit `441d04598` |
| 模型 | `qwen2.5-0.5b-instruct-q4_k_m.gguf`，491,400,032 B |
| SHA256 | `74A4DA8C9FDBCD15BD1F6D01D621410D31C6FC00986F5EB687824E7B93D7A9DB` |
| 端点 | `http://127.0.0.1:8081/v1`，context 4096 |
| 页面 | `examples/echo-defense/forge.html` |

## 启动

```bat
llama-server.exe -m models\qwen2.5-0.5b-instruct-q4_k_m.gguf --host 127.0.0.1 --port 8081 -c 4096 --threads 8
```

页面里把 Base URL 设为 `http://127.0.0.1:8081/v1`，模型名填 `qwen2.5-0.5b-instruct-q4_k_m.gguf`，Token 填 `local`。

## 输入

> 做一个雨夜霓虹的塔防：敌人从地铁口分批涌出，玩家用声波、霜冻和迫击炮守住一条长走廊，前期缺能量，后期敌人变硬。

请求参数：`temperature 0.9`、`top_p 0.95`、`max_tokens 420`、`response_format json_object`。

## 结果

- 页面状态：`LLM 成功 · 7075ms · qwen2.5-0.5b-instruct-q4_k_m.gguf`
- 来源标记：`LLM`（不是规则回退）
- 生成关卡：`雨夜霓虹塔防2-18`，`SEED 90210 · 240s · 6 WAVES · 300E / 12 LIVES`
- 生成后 HUD：`LIVES 12 · ENERGY 300 · WAVE 1/6`
- 编译器动作：`seed 已夹到 1–99999`、`曲线已排序/修正为严格递增`
- 模型原始响应：458 字符，只留在页面内，未上传

服务端计时：

| 阶段 | 数值 |
|---|---|
| prompt | 309 tokens / 991.78 ms / 311.56 tok/s |
| eval | 301 tokens / 6073.43 ms / 49.40 tok/s |
| 端到端（页面计时） | 7,075 ms |

## 这次证明了什么

1. 0.5B 在纯 CPU 上能返回可解析 JSON，页面确实把它标成 `source=LLM`。
2. 模型只提参数，越界由编译器夹取：seed 被夹、曲线被修正，坏 spec 没有进游戏。
3. 从点击到可玩关卡 7 秒级，HUD 已经进入第 1 波。

## 这次没证明什么

- 本记录只覆盖 0.5B；1.5B 已单独实跑，见 `docs/15B-LIVE-RUN.md`，不能用这次结果替 1.5B 的质量背书。
- 只跑了一次，不能证明「每次都能成功」；失败路径仍会回退规则。
- 没有 GPU 加速数据，49.4 tok/s 是 8 线程 CPU 的成绩。

## 证据

- `evidence/v412-05b-forge.json`：结构化结果与模型哈希
- `evidence/v412-05b-forge.png`：页面截图，状态栏、关卡名、HUD 都在
- `evidence/v412-05b-forge-server.log`：llama-server 原始日志
