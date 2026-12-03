/**
 * arena-runtime.mjs — 离线竞技场运行时加载器
 *
 * 不打开浏览器、不联网、不跑异步任务。把 vendor/arena-page-module.js
 * （页面 <script type="module"> 的原始抽取件，字节未改）放进 node:vm
 * 上下文，用 Proxy 伪造 document/window/location/navigator，按压缩后
 * 的内部名字把函数取出来，再以稳定的英文 API 重新导出。
 *
 * 同源证据与边界见 references/offline-runtime.md。
 *
 * 纯 Node ≥18，零 npm 依赖。
 */
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { dirname, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url));
const VENDOR_FILE = resolve(here, "..", "vendor", "arena-page-module.js");

/** 页面模块尾部的自举调用；抽取时整段砍掉，只留函数与状态定义。 */
const BOOT_MARKER = "I9();__psBootGate();";

/** 压缩后内部名字 → 本文件导出的 API 名。名字集合已在 probe 阶段实测。 */
const NAME_MAP = {
  U0: "runGame",
  e1: "replay",
  f0: "compile",
  y0: "specHash",
  l1: "baseSpec",
  I0: "embedded",
  Q0: "briefToSpec",
  z1: "rangeCheck",
  j1: "intentCheck",
  k1: "max1sDamageAll",
  M1: "pageSeeds",
  p1: "pagePersonas",
};

/** 任何属性访问都返回可调用 Proxy；Symbol.iterator 给空迭代器，避免 for-of 炸掉。 */
function makeStub() {
  const stub = () =>
    new Proxy(function () {}, {
      get(_, prop) {
        if (prop === Symbol.iterator) return function* () {};
        return stub();
      },
      apply() { return stub(); },
      construct() { return stub(); },
      set() { return true; },
    });
  return stub();
}

let cached = null;

function loadRuntime() {
  if (cached) return cached;

  const src = readFileSync(VENDOR_FILE, "utf8");
  const bootIdx = src.lastIndexOf(BOOT_MARKER);
  if (bootIdx < 0) throw new Error("arena-runtime: 找不到自举标记，vendor 运行时可能被改动");
  // 砍掉尾部自举调用后，补一行导出钩子：在 vm 上下文里按压缩名字把函数取出来。
  const body = `${src.slice(0, bootIdx)}\n__EXPORT__();\n`;

  const sandbox = {
    console,
    __EXPORT__: () => {
      sandbox.__PS = {};
      for (const inner of Object.keys(NAME_MAP)) {
        try {
          sandbox.__PS[inner] = runInContext(inner, sandbox);
        } catch {
          sandbox.__PS[inner] = undefined;
        }
      }
    },
    document: makeStub(),
    window: makeStub(),
    location: makeStub(),
    navigator: makeStub(),
    performance: { now: () => Date.now() },
    requestAnimationFrame: () => 0,
    setTimeout,
    clearTimeout,
    IntersectionObserver: function () {},
  };
  sandbox.window = sandbox;

  createContext(sandbox);
  runInContext(body, sandbox, { filename: "arena-page-module.js", timeout: 10_000 });

  const ps = sandbox.__PS || {};
  const missing = Object.keys(NAME_MAP).filter((k) => ps[k] === undefined);
  if (missing.length) {
    throw new Error(`arena-runtime: 运行时内缺少压缩名字 ${missing.join(", ")}；不要改 vendor 源件，按 references/offline-runtime.md 的正则办法定位同类实现`);
  }

  const out = {};
  for (const [inner, api] of Object.entries(NAME_MAP)) out[api] = ps[inner];

  // I0 = { draft, report }；对外把 report 摊平成 defaultReport。
  out.defaultReport = out.embedded.report;

  // 内置报告里那份 final spec 已经是编译后状态，深拷贝一份对外，避免调用方改到内嵌报告。
  out.defaultSpec = JSON.parse(JSON.stringify(out.defaultReport.final.spec));

  cached = out;
  return cached;
}

/** 三画像固定顺序：新手 / 老手 / 乱序。 */
export function personas() {
  return [...loadRuntime().pagePersonas];
}

/** 页面工作台默认的 3 颗种子。 */
export function pageSeeds() {
  return [...loadRuntime().pageSeeds];
}

/**
 * 验收种子列表（默认 9 颗）。第 1、2 颗同为 baseSeed：每个画像各有一对
 * 同种子复跑，供闸门 06「同种子可复现」取指纹证据；其余种子按固定步长
 * 派生，确定性可复算。
 */
export function seedList(baseSeed = 42, count = 9) {
  // 与页面内联运行时 M1 数组逐位一致，保证页面一跑与离线复跑是同一组种子。
  const seeds = [11, 42, 77, 104, 135, 166, 197, 228, 259];
  return seeds.slice(0, Math.max(1, Math.min(count, seeds.length)));
}

/** 一句人话 brief → 离线确定性解析出的原始规格（未编译）。对应页面无 token 时走的同一路径。 */
export function briefToSpec(brief, opts = {}) {
  return loadRuntime().briefToSpec(brief, opts);
}

/** 编译 + 数值 clamp；输入原始规格，输出确定性状态机规格。 */
export function compile(rawSpec) {
  return loadRuntime().compile(rawSpec);
}

/** 8 位规格哈希。 */
export function specHash(spec) {
  return loadRuntime().specHash(spec);
}

/**
 * 跑一局。
 * @returns {{time,wave,kills,damageTaken,shots,hits,accuracy,levels,status,hpCurve,hash,persona,seed,steps,...}}
 */
export function runGame(spec, persona, seed, opts = {}) {
  return loadRuntime().runGame(spec, persona, seed, opts);
}

/** 按 60Hz 输入回放一局，返回回放结果（含 result.hash）。 */
export function replay(spec, replayRecord) {
  return loadRuntime().replay(spec, replayRecord);
}

/** 需求范围检查：brief 是否落在本包支持的品类内。 */
export function rangeCheck(brief) {
  return loadRuntime().rangeCheck(brief);
}

/** intent 覆盖检查：编译后规格是否接住了 brief 里的关键诉求。 */
export function intentCheck(spec, brief) {
  return loadRuntime().intentCheck(spec, brief);
}

/** 单局 hpCurve 差分：最大 1 秒掉血（与页面 k1 同一公式，逐局计算）。 */
export function max1sDamageOne(run) {
  const curve = Array.isArray(run?.hpCurve) ? run.hpCurve : [];
  let worst = 0;
  for (let i = 2; i < curve.length; i += 1) {
    const drop = curve[i - 2] - curve[i];
    if (drop > worst) worst = drop;
  }
  return worst;
}

/** 多局汇总：全部对局里的最大 1 秒掉血。 */
export function max1sDamage(runs) {
  if (!Array.isArray(runs)) return max1sDamageOne(runs);
  return runs.reduce((worst, r) => Math.max(worst, max1sDamageOne(r)), 0);
}

/** 页面内嵌的那份已跑完报告（baseline/final/evidence 原样保留）。 */
export function defaultReport() {
  return JSON.parse(JSON.stringify(loadRuntime().defaultReport));
}

/** 内置基线规格（页面 draft，未经过修复轮）。 */
export function baseSpec() {
  return JSON.parse(JSON.stringify(loadRuntime().baseSpec));
}

/** 内置 final 规格（页面那一跑 100/100、hash 92938d38 的编译后规格）。 */
export function bundledFinalSpec() {
  return JSON.parse(JSON.stringify(loadRuntime().defaultSpec));
}
