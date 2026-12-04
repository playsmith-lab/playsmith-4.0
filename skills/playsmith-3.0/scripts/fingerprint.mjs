#!/usr/bin/env node
/**
 * fingerprint.mjs — 规格指纹计算与复跑对照（只读，零 npm 依赖）
 *
 * 用法：
 *   node scripts/fingerprint.mjs --spec path/to/spec.json
 *       编译规格并算出 8 位指纹（与 runner.mjs / gates.mjs 同一套 lib 口径）。
 *   node scripts/fingerprint.mjs --spec path/to/spec.json --verify verify.json
 *       把算出的指纹和 verify.json 里的 specHashA 对照：一致 PASS 退 0，
 *       不一致 FAIL 退 1；verify.json 缺文件明确报缺，不猜一致。
 *   node scripts/fingerprint.mjs --json [--help]
 *
 * 说明：指纹口径来自 lib/arena-runtime.mjs 的 compile() + specHash()。
 * 塔防 / 平台跳跃是设计面规格，不走 arena 编译闭环；运行时若对其放行并
 * 给出指纹，该指纹只作记录，不代表该品类已过闸门验收。
 * 依赖：Node ≥18。
 */
import { readFileSync, existsSync } from "node:fs";
import { resolve } from "node:path";
import { compile, specHash } from "../lib/arena-runtime.mjs";

const args = process.argv.slice(2);
const has = (k) => args.includes(`--${k}`);
const get = (k, d) => { const i = args.indexOf(`--${k}`); return i >= 0 && args[i + 1] && !args[i + 1].startsWith("--") ? args[i + 1] : d; };

if (has("help")) {
  console.log([
    "fingerprint.mjs — 规格指纹与复跑对照",
    "",
    "用法：",
    "  node scripts/fingerprint.mjs --spec <spec.json> [--verify <verify.json>] [--json]",
    "",
    "退出码：指纹可计算 0；编译失败 / 与 verify 指纹不一致 1；缺文件 1。",
  ].join("\n"));
  process.exit(0);
}

const specPath = get("spec", "");
const verifyPath = get("verify", "");
const asJson = has("json");

const out = { spec: specPath, fingerprint: null, verify: null, pass: null, checks: [] };

function fail(code, message) {
  out.checks.push({ status: "FAIL", code, message });
  out.pass = false;
}

if (!specPath) {
  fail("SPEC-MISSING", "缺少 --spec 参数");
} else if (!existsSync(specPath)) {
  fail("FILE-MISSING", `规格文件不存在: ${specPath}`);
} else {
  let raw;
  try {
    raw = JSON.parse(readFileSync(resolve(specPath), "utf8"));
  } catch (e) {
    fail("JSON-PARSE", `JSON 解析失败: ${e?.message ?? String(e)}`);
  }
  if (raw) {
    let compiled;
    try {
      compiled = compile(raw);
      out.fingerprint = specHash(compiled);
      out.checks.push({ status: "PASS", code: "COMPILE", message: `编译通过，指纹 ${out.fingerprint}` });
    } catch (e) {
      fail("COMPILE", `编译失败: ${e?.message ?? String(e)}`);
    }
  }
}

if (verifyPath && out.fingerprint) {
  if (!existsSync(verifyPath)) {
    fail("VERIFY-MISSING", `verify 文件不存在: ${verifyPath}（不猜一致）`);
  } else {
    try {
      const v = JSON.parse(readFileSync(resolve(verifyPath), "utf8"));
      const expected = v.specHashA ?? null;
      out.verify = { expected, path: verifyPath };
      if (!expected) {
        fail("VERIFY-NO-HASH", "verify.json 里没有 specHashA，无法对照");
      } else if (expected === out.fingerprint) {
        out.checks.push({ status: "PASS", code: "MATCH", message: `指纹一致：${out.fingerprint} == ${expected}` });
        out.pass = true;
      } else {
        fail("MISMATCH", `指纹不一致：${out.fingerprint} != ${expected}`);
      }
    } catch (e) {
      fail("VERIFY-PARSE", `verify.json 解析失败: ${e?.message ?? String(e)}`);
    }
  }
} else if (verifyPath) {
  fail("VERIFY-SKIPPED", "规格指纹未算出，跳过 verify 对照");
} else {
  out.pass = out.fingerprint !== null;
}

if (asJson) {
  console.log(JSON.stringify(out, null, 2));
} else {
  for (const c of out.checks) console.log(`${c.status} [${c.code}] ${c.message}`);
  if (out.fingerprint) console.log(`指纹: ${out.fingerprint}`);
}

process.exit(out.pass === true ? 0 : 1);
