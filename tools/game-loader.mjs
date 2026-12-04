#!/usr/bin/env node
/**
 * game-loader.mjs — 把单文件游戏 HTML 放进 node:vm 里跑，取回 __PS_PROBE__
 *
 * 只做三件事：抽最后一个内联 <script>、伪造最小 DOM、返回探针对象。
 * 不开浏览器、不联网，用于 probe / perf 两个命令行工具。
 */
import { readFileSync } from "node:fs";
import { createContext, runInContext } from "node:vm";
import { resolve } from "node:path";

function makeCtx2d() {
  const gradient = { addColorStop() {} };
  return new Proxy(
    {},
    {
      get(_, k) {
        if (k === "createLinearGradient" || k === "createRadialGradient") return () => gradient;
        if (k === "measureText") return () => ({ width: 10 });
        return () => {};
      },
      set() {
        return true;
      },
    }
  );
}

function makeElement() {
  return {
    textContent: "",
    hidden: false,
    style: {},
    dataset: {},
    classList: { add() {}, remove() {}, toggle() {}, contains: () => false },
    addEventListener() {},
    removeEventListener() {},
    getBoundingClientRect: () => ({ left: 0, top: 0, width: 1280, height: 720 }),
    getContext: () => makeCtx2d(),
    appendChild() {},
    setAttribute() {},
    focus() {},
  };
}

/** 抽取 HTML 里最后一个内联脚本（模板与生成器都把游戏代码放在末尾）。 */
export function extractInlineScript(html) {
  const blocks = [...html.matchAll(/<script\b([^>]*)>([\s\S]*?)<\/script>/gi)]
    .filter((m) => !/\bsrc\s*=/i.test(m[1]) && m[2].trim())
    .map((m) => m[2]);
  if (!blocks.length) throw new Error("HTML 里没有内联 <script>");
  return blocks[blocks.length - 1];
}

/**
 * @param {string} file 单文件游戏 HTML 路径
 * @returns {{file:string, reset:(seed?:number)=>void, step:(n?:number)=>object, state:()=>object}}
 */
export function loadGame(file) {
  const path = resolve(file);
  const code = extractInlineScript(readFileSync(path, "utf8"));
  const sandbox = {
    console,
    Math,
    Date,
    JSON,
    performance: { now: () => 0 },
    requestAnimationFrame() {},
    cancelAnimationFrame() {},
    addEventListener() {},
    removeEventListener() {},
    document: { getElementById: () => makeElement(), querySelector: () => makeElement(), querySelectorAll: () => [], body: makeElement() },
    localStorage: { getItem: () => null, setItem() {}, removeItem() {} },
    navigator: { userAgent: "node" },
    location: { href: "file://local" },
  };
  sandbox.window = sandbox;
  sandbox.globalThis = sandbox;
  runInContext(code, createContext(sandbox), { timeout: 20000 });
  const probe = sandbox.__PS_PROBE__;
  if (!probe) throw new Error(`${path}: 没有 __PS_PROBE__，无法探测`);
  return {
    file: path,
    reset: (seed) => probe.reset(seed),
    step: (n) => probe.step(n),
    state: () => probe.state(),
  };
}
