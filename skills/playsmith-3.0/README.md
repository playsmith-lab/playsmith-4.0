# PLAYSMITH 3.0 · 离线验收运行器

不开浏览器、不联网，把一句 brief（或内置 final 规格）跑满 27 局，写出 `trace.json` 并调 `scripts/gates.mjs` 生成 `verdict.md`。

## 依赖
Node ≥18，零 npm 依赖。

## 怎么跑
```bash
# 内置 final 规格 27 局（默认 brief，hash 92938d38）
node scripts/runner.mjs --runs 27 --seed 42 --out <输出目录>

# 自定义 brief 27 局
node scripts/runner.mjs --brief "做一个一命弹幕竞技场，敌人会分裂，三十秒一局，新手也要能活过一分钟" --runs 27 --seed 42 --out <输出目录>

# 指纹校验：同参两轮一致 + 换 brief 不同
node scripts/runner.mjs --verify --seed 42 --runs 27 --out <输出目录>
```

## 同源哈希证据（离线实测）
- 内置 final 规格：`92938d38`（页面 100/100）
- 弹幕一命 brief：`f0deefa2`
- 慢节奏生存 brief：`38b97c2e`

运行时抽自页面 `<script type="module">`，加载方式与边界见 `references/offline-runtime.md`。只覆盖 arena 单局，不含塔防 / 平台跳跃。
