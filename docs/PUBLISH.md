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

`.github/workflows/verify.yml` 在本地存在，但首轮上传时凭据没有 `workflow` scope，GitHub 拒绝接收该文件；为避免整次 push 失败，它已被移出跟踪并写进 `.gitignore`。

- 因此 **CI 记 `not_run`**，README 不放任何"CI 通过"徽章，也不引用 Actions 运行记录。
- 换一份带 `workflow` 权限的凭据后，把该文件重新 `git add -f` 提交，CI 才会第一次真正跑；跑绿之前不要在任何材料里写"有 CI"。

## 没有凭据时怎么让别人复现

用 bundle 交付，对方一条命令就能拿到完整历史（含提交信息、分支、tag）：

```bash
git bundle create playsmith-3.0.bundle --all
git clone playsmith-3.0.bundle playsmith        # 对方执行
```

bundle 不是公开仓库的替代品（没有 issue、没有 PR、没有 Actions 记录），只解决"别人能拿到完整历史并复现"这一半问题。
