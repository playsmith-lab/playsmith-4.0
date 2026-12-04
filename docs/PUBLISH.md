# 发布记录与复现步骤

**状态：已发布** —— https://github.com/playsmith-lab/playsmith-3.0（Public，默认分支 `main`）。

仓库已推送完整历史；具体 HEAD 以 `git log -1 --oneline` 和 `git ls-remote origin refs/heads/main` 为准，文档不写死提交号，避免下次发布后又对不上。

## 复现发布（换机器 / 换账号时）

```bash
git credential-manager github login     # 浏览器授权一次，凭据进 Windows 凭据管理器
git remote add origin https://github.com/<你的账号>/playsmith-3.0.git
git branch -M main
git push -u origin main
```

仓库名与技能包名一致（`playsmith-3.0`），克隆后的目录结构与 `skills/playsmith-3.0/` 对应。

## CI 的当前口径

`.github/workflows/verify.yml` 已入库（2026-12-04，授权后提交 `d92ce3c`，同时从 `.gitignore` 移除），远端 Actions 首次真实运行：

- run [47267949195](https://github.com/playsmith-lab/playsmith-3.0/actions/runs/47267949195)：`verify (18)` 与 `verify (20)` 两个矩阵**均 success**，跑的是 `npm run verify`。
- 本地与远端同一条命令、同一份仓库内容；Android/iOS 等未跑的平台仍按各自字段记 `not_run`，不要拿这条 CI 去替代。
- 复现口径不变：`node scripts/verify-all.mjs` → 7 PASS / 0 FAIL / 0 SKIP。

## 没有凭据时怎么让别人复现

用 bundle 交付，对方一条命令就能拿到完整历史（含提交信息、分支、tag）：

```bash
git bundle create playsmith-3.0.bundle --all
git clone playsmith-3.0.bundle playsmith        # 对方执行
```

bundle 不是公开仓库的替代品（没有 issue、没有 PR、没有 Actions 记录），只解决"别人能拿到完整历史并复现"这一半问题。
