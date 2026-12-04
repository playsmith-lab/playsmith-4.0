#!/usr/bin/env node
/**
 * 一条命令跑完离线测试（npm test）
 * 覆盖：物理不变量、闸门自检（含反向用例）、塔防闸门、技能自检。
 * 任何一项非 0 退出即整体失败；不存在的脚本按 SKIP 记，不伪装成通过。
 */
import { spawnSync } from "node:child_process";
import { existsSync } from "node:fs";

const cases = [
  ["物理不变量", ["tools/physics-test.mjs"]],
  ["闸门自检（含 5 条反向用例）", ["skills/playsmith-3.0/scripts/gates.mjs", "--selftest"]],
  ["塔防闸门", ["skills/playsmith-3.0/scripts/gates-td.mjs", "--template", "skills/playsmith-3.0/examples/templates/towerline.html"]],
  ["技能自检", ["skills/playsmith-3.0/scripts/skill-selftest.mjs"]],
];

let failed = 0;
let skipped = 0;
for (const [name, args] of cases) {
  if (!existsSync(args[0])) {
    skipped += 1;
    console.log(`[TEST] SKIP · ${name}（${args[0]} 不在本仓库）`);
    continue;
  }
  const r = spawnSync(process.execPath, args, { stdio: "inherit" });
  const ok = r.status === 0;
  if (!ok) failed += 1;
  console.log(`[TEST] ${ok ? "PASS" : "FAIL"} · ${name}`);
}
console.log(`[TEST] ${cases.length - failed - skipped}/${cases.length - skipped} 组通过，跳过 ${skipped} 组`);
process.exit(failed === 0 ? 0 : 1);
