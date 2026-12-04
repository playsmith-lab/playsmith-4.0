#!/usr/bin/env node
/**
 * budget.mjs — 注意力预算分配器
 * 用法：node budget.mjs [总分钟数，默认 10]
 *
 * 输出：写核心循环 / 30 秒验货 / 补 3+1 / 收口 / 缓冲 五段的分钟数。
 */
const total = Number(process.argv[2] ?? 10);

if (!Number.isFinite(total) || total <= 0) {
  console.error("用法：node budget.mjs 10");
  process.exit(1);
}

const plan = [
  { phase: "写核心循环", pct: 0.30, note: "只做 60 秒能玩的最小闭环" },
  { phase: "30 秒验货", pct: 0.05, note: "五步走完就出结论，不许长测" },
  { phase: "补 3+1 成熟件", pct: 0.50, note: "3 个必需 + 1 个签名，按领域取件" },
  { phase: "收口与交付说明", pct: 0.10, note: "12 行以内，写清已知缺口" },
  { phase: "缓冲", pct: 0.05, note: "只用于修 P0" },
];

const rows = plan.map((p) => ({
  ...p,
  minutes: +(total * p.pct).toFixed(1),
}));

console.log(`总预算：${total} 分钟\n`);
for (const r of rows) {
  console.log(`${r.phase.padEnd(10, "　")} ${String(r.minutes).padStart(5)} 分钟   ${r.note}`);
}

const check = rows.reduce((a, r) => a + r.minutes, 0);
console.log(`\n合计：${check.toFixed(1)} 分钟`);

if (total <= 15 && rows[2].minutes < 5) {
  console.log("警告：补成熟件不足 5 分钟，考虑砍掉一个必需件而不是硬塞。");
}
