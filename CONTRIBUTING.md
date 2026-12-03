# 参与 PLAYSMITH

这个仓库是三个技能包 + 一个单文件页面的源码。没有构建步骤，没有 npm 依赖，改完就能跑。

## 先跑一遍验收，再改任何东西

```bash
cd skills/playsmith-3.0
node scripts/runner.mjs --runs 27 --seed 42   # 27 局 + 10 项闸门，落 trace.json / verdict.md
node scripts/runner.mjs --verify              # 同参数指纹一致 + 换 brief 指纹不同
node scripts/gates.mjs --selftest             # 10 条闸门的自检口径
node scripts/gates-td.mjs --template examples/templates/towerline.html   # 塔防 4 条闸门
cd ../gaze-2.0 && python gaze.py --selftest   # 25 张症状卡的路由自检
```

五条都返回 exit 0 才动代码。哪条挂了，先修哪条。

## 改动原则

1. **不改页面视觉。** `page/index.html` 的布局、配色、动效、交互是参赛提交的一部分，冻结。
   允许的只有：修 bug、同步闸门判据文本、同步数字口径。
2. **不新增 npm 依赖。** 三个技能包的设计前提是"拷贝走就能跑"，`node:` 内置模块 + 一个 Python 标准库脚本。
3. **闸门阈值只收紧不放宽。** 放宽容差会让闸门变成摆设。改阈值必须在 PR 里贴出改前改后的实测分布。
4. **没跑过的数字不进仓库。** 新写进 README / evidence 的任何成功率、通过率，必须来自本仓库脚本的真实输出，并附上产出它的命令。
5. **删代码比加代码优先。** 能用一个 30 行的脚本解决的事，不要引一个 300 行的框架。

## 提交

```
feat(gates): 塔防闸门补 波次回血 判据
fix(runner): 修 9 种子下 specHash 分叉
docs(readme): 补 三条验收命令的预期输出
```

一次提交只做一件事。PR 描述里写清：改了什么、为什么、用哪条命令验证、输出是什么。

## 加一个新品类闸门要交什么

1. `scripts/gates-<genre>.mjs`，`--selftest` 能在内置样本上跑通；
2. `examples/templates/<genre>.html` 一个能被它跑的单文件样本；
3. `references/gates-<genre>.md` 写明每条判据、阈值、以及阈值是怎么定出来的（基于哪批实测样本）；
4. `docs/VERIFY.md` 的验收矩阵加一行。

只加模板不加闸门，不算"支持该品类"——这条会写进 README 的覆盖范围表。

## 报问题

用 issue 模板。请附：命令、完整输出、Node/Python 版本、操作系统。
"跑不起来"这种描述会被要求补输出，因为闸门的价值全在可复现。
