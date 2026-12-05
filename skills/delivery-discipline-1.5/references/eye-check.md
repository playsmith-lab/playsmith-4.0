# 可执行眼检 / eye-check 1.5

`scripts/eye-check.js` 是交付纪律 1.4 新增、1.5 校准的零依赖浏览器内脚本。它把“30 秒肉眼检查”里可以量化的 7 项变成一次 JSON 输出，让人把注意力留给美感和手感。

## 怎么跑

### 方式一：DevTools Console

1. 打开要交付的页面。
2. 把 `scripts/eye-check.js` 全文粘进 Console，回车。
3. 读最后一行 `[EYE-CHECK] {...}`，或执行 `copy(JSON.stringify(window.__EYE_RESULT))`。

注意：Console 里粘脚本时，页面的历史 error 已经发生过了，抓不到。要在页面加载前注入才抓得全。

### 方式二：ego / Playwright 注入

```js
const snippet = await fs.readFile(".../scripts/eye-check.js", "utf8");
await page.goto(url);
await page.waitForLoadState("load");
await page.cdp("Emulation.setDeviceMetricsOverride", {
  width: 390, height: 844, screenWidth: 390, screenHeight: 844,
  deviceScaleFactor: 1, mobile: false,
});
const result = await page.evaluate(snippet);
```

`mobile:false` 是关键：`mobile:true` 在 Chromium 里会按移动端布局视口缩放，`innerWidth` 可能不是 390。我们要的是“CSS 宽度 390”，不是“手机模拟器”。

如果要在页面脚本之前装 error hook，用 Playwright 的 `addInitScript`；ego 里可以先 `evaluate` 脚本，再 `reload`。重载后 hook 仍在，因为 `addInitScript` 是每次文档创建时执行。

### 方式三：嵌进页面

```html
<script src="scripts/eye-check.js"></script>
```

放在 `<head>` 里，能抓到后面所有 error；放在 `</body>` 前，只能抓到之后的。

## 7 项检查分别抓什么

| ID | 判定 | 典型误报 | 怎么处理 |
|---|---|---|---|
| `no-horizontal-scroll` | `documentElement.scrollWidth <= innerWidth + 1` | 故意做的横向画廊、地图 | 给滚动容器加 `overflow-x:auto`，让它自己滚，不要让整页滚 |
| `first-screen-content` | `body.innerText` 至少 20 字 | 纯 Canvas 游戏，文字在 canvas 里 | 给 canvas 加可读的 `aria-label` 或首屏 HUD 文本 |
| `no-text-overflow` | 有文字、无子元素的叶子节点 `scrollWidth <= clientWidth + 2` | 故意做成跑马灯；空装饰元素 | 跑马灯要设 `overflow:hidden` 或 `auto`，脚本会跳过滚动容器；没有文字的元素不参与 |
| `images-loaded` | 所有 `img` 的 `naturalWidth > 0` | 懒加载还没触发 | 先滚到底再跑，或给懒加载图加占位尺寸 |
| `tap-targets-32` | 触摸视口下，可交互元素不能宽高**都** < 32px | 桌面端故意做的小图标、宽而矮的行 | 桌面指针直接跳过；宽 68×23 的宽行不算 tiny；内联文字链接按 WCAG 2.5.8 豁免 |
| `no-offscreen-fixed` | fixed 两轴都不能完全在视口外；absolute 只查横向 | 抽屉、菜单故意停在屏幕外；首屏下方的绝对定位画布 | 给隐藏态加 `visibility:hidden` 或 `display:none`，不要只用 `left:-9999px`；被 `overflow:hidden/clip` 祖先裁掉的跳过 |
| `no-console-errors` | `window.__EYE_ERRORS.length === 0` | 第三方脚本的噪音 | 先排除第三方；自己的 error 一条都不留 |

## 判定口径

- `PASS`：7/7。可以进入人工看美感。
- `FIX FIRST`：1–2 项不过。先修，再交；不要带着“用户一眼能看到”的问题交付。
- `BLOCK`：3 项及以上不过。主流程大概率已经坏了，不要交。

## 本包自带的验证

`demo/clean.html` 和 `demo/broken.html` 是专门用来验脚本的。2026-12-02 用 ego 浏览器在 390 / 768 / 1440 三档实测（1.5 校准版）：

- clean：`PASS`，三档都是 7/7。
- 工具工作台 `index.html`：`PASS`，三档都是 7/7。
- broken：`BLOCK`。390/768 抓到 5 项失败：
  - `no-horizontal-scroll`：`scrollWidth=1216 viewport=390`
  - `no-text-overflow`：`div.clip 588>120`
  - `images-loaded`：`this-file-does-not-exist.png`
  - `tap-targets-32`：`button 20x20`
  - `no-offscreen-fixed`：`div.toast @-220,12`
  - 1440 抓到 3 项（桌面口径跳过点击目标）：文字溢出、图片 404、出屏 Toast。
- 控制台 error 在页面加载时就发生，脚本注入在后，**没有计入**。这是“只能抓安装之后 error”的现场例子，见边界 2。

证据在 `evidence/clean-result.json`、`evidence/broken-result.json` 和 390 宽截图；三档原始结果另存为工作区 `eye15-results.json`。

## 它不做什么

- 不判断好看、不好看。
- 不判断游戏手感、难度、节奏。
- 不判断方向反了、场景闪了、点击穿透了——这些要么看截图/录屏，要么写专门的探针。
- 不替代真机：iOS 安全区、软键盘、触摸手势，仍然要真机看一次。

一句话：**它负责把“结构性的丑”抓出来，人负责判断“作品好不好”。**
