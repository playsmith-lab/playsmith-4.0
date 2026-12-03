# 发布到公开仓库（三步）

仓库已经 `git init` 并在本地提交完整历史，工作区干净。**缺的只有 GitHub 凭据**，所以这一步没有替你做。

## 1. 登录一次

```bash
git credential-manager github login
```

浏览器里授权完成后，本机 Git 就有 github.com 的凭据了（凭据存在 Windows 凭据管理器，不进仓库）。

## 2. 在 GitHub 建一个空仓库

仓库名建议 `playsmith`。**不要**勾选 "Add README / .gitignore / license"——本地已有，勾了会冲突。

## 3. 推

```bash
git remote add origin https://github.com/<你的用户名>/playsmith.git
git branch -M main
git push -u origin main
```

推完把 README「线上地址」上面加一行仓库链接，并把 issue 模板 / `verify.yml` 的 Actions 跑绿一次——**CI 第一次跑绿之前，不要把"有 CI"写进任何介绍里**。

## 没有凭据时怎么让别人复现

用 bundle 交付，对方一条命令就能拿到完整历史（含提交信息、分支、tag）：

```bash
git bundle create playsmith-3.0.bundle --all
git clone playsmith-3.0.bundle playsmith        # 对方执行
```

bundle 是单文件，可以随源码包一起发。它不是"公开仓库"的替代品（没有 issue、没有 PR、没有 Actions 跑分），只解决"别人能拿到完整历史并复现"这一半问题。
