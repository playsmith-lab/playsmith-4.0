# 评委 5 分钟复跑指南（4.1-r2）

目标：不装依赖、不配 Key、不点十层菜单，5 分钟内自己看到「编译 → 闸门 → 导出 → 可玩」这条链。

## 0. 前置

- Node.js ≥ 18（只用内置模块，不需要 `npm install`）
- 一个现代浏览器（Chrome / Edge / Firefox）

## 1. 三层测试（约 20 秒）

```bash
npm test
```

预期最后三行：

```
LAYERS  STATIC 214  INVARIANT 368  BEHAVIOR 760  TOTAL 1342
ALL PASS
```

判定：出现任一 `FAIL` 即不通过。静态组查文件与契约，结构组查 spec 边界，行为组真的跑模拟。

## 2. 第二品类 20 条 brief（约 2 秒）

```bash
npm run conductor -- verify --briefs briefs/td
```

预期：

```
briefs 20 · passed 20 · failed 0 · passRate 100
behaviorChecks 760
gates: path 20 / build 20 / economy 20 / deadlock 20 / determinism 20 / export 20
```

判定：`passed` 必须等于 `briefs`；任一 gate 小于 20 即不通过。

## 3. 自动修复电池（约 3 秒）

```bash
npm run doctor
```

预期：

```
cases 10 · fixed 10 · failed 0
```

每一例都是：注入一个数值故障 → 跑六道闸门 → 只改一个数值变量 → 重跑 → 最多 2 轮。证据在 `evidence/gate-doctor-battery.json`。

## 4. 工作台（约 90 秒）

直接打开 `index.html`（或 `npm run serve` 后访问 `http://127.0.0.1:8123/`）。

1. 输入一句 brief，或点三个预置按钮之一。
2. 点「铸造 / FORGE」。默认 9 局（3 人设 × 3 种子），最多 4 轮修复。
3. 看 10 道闸门：必须 10/10 全绿。
4. 点「导出 / EXPORT」，确认 `SELF-TEST PASS · ... · 0 error`。
5. 打开下载的 HTML，离线可玩。

判定：任一闸门红 → 不应导出；如果导出了，直接判工程不通过。

## 5. 塔防 demo（约 30 秒）

打开 `examples/echo-defense/index.html` → 点「自动布防」→ 点「运行自检」。

预期：`SELF-TEST PASS`，`deterministic YES`，`finite YES`，`kills > 0`。

## 6. 单文件导出（约 20 秒）

```bash
npm run conductor -- compile --brief briefs/td/01-echo-defense.json --out dist/td/01.html
```

打开 `dist/td/01.html`：无网络请求、无外部 `<script src>`，塔防可直接玩。

## 7. 什么算不通过

- `npm test` 有 `FAIL`，或行为组数量为 0（说明只跑了静态字符串）。
- `verify` 的 `passed` 小于 `briefs`。
- `doctor` 的 `fixed` 小于 `cases`。
- 工作台闸门红了仍然导出。
- 导出的 HTML 打开是白屏，或控制台有 error。

## 8. 已知边界（写清楚，不粉饰）

- 工作台主链路仍只做 **arena** 单局；塔防走 `conductor` + 自己的六道闸门，不是工作台里的第二个按钮。
- 不配模型也能跑：规则编译器产出合法 spec，`SOURCE` 会标 `RULES`；配了模型才走 LLM。
- 在线体验台如果要调云端模型，需要你自己的 endpoint；本仓库不附带任何 Key。
- 4.1-r2 不改页面标签；页面仍显示 4.1，下载包是 4.1 的增量修订。
