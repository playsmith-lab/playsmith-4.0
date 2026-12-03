## 改了什么

## 为什么

## 怎么验证的

```
（贴命令 + 真实输出。合并前 `npm run verify` 必须全绿；单项可跑 `npm run playtest` / `npm run td` / `npm run probe` / `npm run coverage` / `npm run bench`）
```

## 是否动了这些地方

- [ ] `page/index.html` 的视觉 / 布局 / 交互（原则上冻结；动了要说明只是修 bug 或同步判据文本）
- [ ] 闸门阈值（动了必须贴改前改后的实测分布；阈值只收紧不放宽）
- [ ] 新增 npm 依赖（原则上不允许，本仓库零依赖）
- [ ] `skills/playsmith-3.0/lib/`、`scripts/`、`vendor/`（冻结区，动了要单独说明理由）

## 文档

- [ ] 行为变化已写入 `CHANGELOG.md`
- [ ] 新增品类 / 规格已同步 `README.md` 覆盖表与 `examples/specs/`
