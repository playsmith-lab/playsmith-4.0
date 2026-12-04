#!/usr/bin/env node
/**
 * wish-receipt.mjs — 生成愿望回执模板（六个字段，缺一不可）
 * 用法：node wish-receipt.mjs "用户那句人话"
 */
const wish = process.argv.slice(2).join(" ").trim();

if (!wish) {
  console.error('用法：node wish-receipt.mjs "一句人话的愿望"');
  process.exit(1);
}

const receipt = `## 愿望回执

**我听到的愿望**：${wish}

**我判断的那一秒**：（写成一个能拍成 3 秒 GIF 的画面，不许写"体验流畅"）

**3 个必需**：
1.
2.
3.

**1 个签名**：（拿掉就变普通的那一个，必须是长在核心循环上的）

**我故意不做**：（1–3 项，每项写清为什么不服务那一秒）

**30 秒怎么验**：
1. 看首屏：
2. 点主操作：
3. 做核心动作：
4. 扫控制台：
5. 改宽度：
`;

process.stdout.write(receipt);
