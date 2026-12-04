#!/usr/bin/env node
/**
 * checklist.mjs — 30 秒验货清单的可执行版
 *
 * 12 条内置检查：能自动判的走文件 / 体积 / 退出码；判不了的明确标 MANUAL，
 * 不假装自动。零依赖 ESM，跨平台。
 *
 * 用法见 --help。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HELP = `checklist.mjs — 30 秒验货清单的可执行版

用法:
  node checklist.mjs [目录] [选项]
  node checklist.mjs --list

选项:
  --dir <路径>     要验的交付目录，默认当前目录
  --only <id>      只跑指定编号（如 c03），可重复或逗号分隔
  --json           输出机读 JSON（含 exitCode 字段）
  --list           只打印 12 条清单，不执行
  --help           打印本帮助并退出

检查编号:
  自动判（文件存在 / 体积 / 占位残留），其余标 MANUAL 需人看一眼。
  详见 --list 输出。

退出码:
  0  自动项没有 FAIL（MANUAL 不阻塞退出）
  1  存在至少一项自动 FAIL
`;

const IGNORE_DIRS = new Set(['node_modules', '.git']);
const RESIDUE_EXT = ['.bak', '.log', '.tmp'];
const RESIDUE_FILES = new Set(['.DS_Store']);
const PLACEHOLDER_PATTERN = /TODO|FIXME|待补|占位|未完成/i;
const ENTRY_CANDIDATES = ['index.html', 'index.md', 'README.md', 'README', 'main.html', 'main.js', 'app.html'];

function parseArgs(argv) {
  const opts = { dir: null, only: [], json: false, list: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help') opts.help = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--list') opts.list = true;
    else if (a === '--dir') opts.dir = argv[++i];
    else if (a === '--only') opts.only.push(...argv[++i].split(','));
    else if (!a.startsWith('--') && !opts.dir) opts.dir = a;
  }
  opts.only = opts.only.map((s) => s.trim()).filter(Boolean);
  return opts;
}

function walk(dir, out = []) {
  let entries;
  try {
    entries = fs.readdirSync(dir, { withFileTypes: true });
  } catch {
    return out;
  }
  for (const e of entries) {
    const full = path.join(dir, e.name);
    if (e.isDirectory()) {
      if (IGNORE_DIRS.has(e.name)) continue;
      walk(full, out);
    } else {
      out.push(full);
    }
  }
  return out;
}

function findEntry(dir) {
  for (const name of ENTRY_CANDIDATES) {
    const full = path.join(dir, name);
    if (fs.existsSync(full)) return full;
  }
  return null;
}

function isResidue(file) {
  const base = path.basename(file);
  const ext = path.extname(base).toLowerCase();
  return RESIDUE_FILES.has(base) || RESIDUE_EXT.includes(ext);
}

/**
 * 检查定义。run(ctx) 返回 { status, detail }。
 * status: PASS / FAIL / MANUAL。
 */
const CHECKS = [
  {
    id: 'c01',
    title: '根目录有说明文件（README / 验收说明）',
    kind: 'auto',
    run(ctx) {
      const entries = fs.existsSync(ctx.dir) ? fs.readdirSync(ctx.dir) : [];
      const found = entries.filter((n) => /^(readme|验收说明|验收)(\.md|\.txt)?$/i.test(n));
      return found.length > 0
        ? { status: 'PASS', detail: `找到 ${found.join(', ')}` }
        : { status: 'FAIL', detail: '根目录缺 README / 验收说明' };
    },
  },
  {
    id: 'c02',
    title: '没有临时残留（.bak / .log / .tmp / .DS_Store）',
    kind: 'auto',
    run(ctx) {
      const hits = ctx.files.filter(isResidue);
      return hits.length === 0
        ? { status: 'PASS', detail: '无残留' }
        : { status: 'FAIL', detail: `残留 ${hits.length} 个：${hits.map(path.basename).join(', ')}` };
    },
  },
  {
    id: 'c03',
    title: '没有 <50 字节的 TODO / 待补 占位文件',
    kind: 'auto',
    run(ctx) {
      const hits = [];
      for (const f of ctx.files) {
        let stat;
        try { stat = fs.statSync(f); } catch { continue; }
        if (stat.size >= 50) continue;
        let text = '';
        try { text = fs.readFileSync(f, 'utf8'); } catch { continue; }
        if (PLACEHOLDER_PATTERN.test(text)) hits.push(path.basename(f));
      }
      return hits.length === 0
        ? { status: 'PASS', detail: '无占位文件' }
        : { status: 'FAIL', detail: `占位文件：${hits.join(', ')}` };
    },
  },
  {
    id: 'c04',
    title: '入口文件存在（index.html / README / main.* 之一）',
    kind: 'auto',
    run(ctx) {
      const entry = findEntry(ctx.dir);
      return entry
        ? { status: 'PASS', detail: `入口：${path.basename(entry)}` }
        : { status: 'FAIL', detail: '找不到入口文件' };
    },
  },
  {
    id: 'c05',
    title: '入口文件不是空壳（≥50 字节）',
    kind: 'auto',
    run(ctx) {
      const entry = findEntry(ctx.dir);
      if (!entry) return { status: 'FAIL', detail: '无入口文件，跳过体积判断' };
      const size = fs.statSync(entry).size;
      return size >= 50
        ? { status: 'PASS', detail: `${path.basename(entry)} ${size} 字节` }
        : { status: 'FAIL', detail: `${path.basename(entry)} 只有 ${size} 字节` };
    },
  },
  {
    id: 'c06',
    title: '没有超过 20MB 的单文件',
    kind: 'auto',
    run(ctx) {
      const maxBytes = 20 * 1024 * 1024;
      const hits = [];
      for (const f of ctx.files) {
        try {
          if (fs.statSync(f).size > maxBytes) hits.push(`${path.basename(f)}（${(fs.statSync(f).size / 1024 / 1024).toFixed(1)}MB）`);
        } catch { /* 忽略 */ }
      }
      return hits.length === 0
        ? { status: 'PASS', detail: '无超大文件' }
        : { status: 'FAIL', detail: `超大文件：${hits.join(', ')}` };
    },
  },
  {
    id: 'c07',
    title: 'OPEN 看首屏：有没有东西、能不能看懂、是不是巨大空屏',
    kind: 'manual',
    prompt: '打开成品看首屏：内容在不在？第一眼知道这是干什么的吗？',
  },
  {
    id: 'c08',
    title: 'CLICK 点主操作：有没有反应、反应对不对、有没有点穿',
    kind: 'manual',
    prompt: '点一次主按钮 / 主操作：反馈是否出现，有没有点到穿透或无反应？',
  },
  {
    id: 'c09',
    title: 'MOVE 做核心动作：方向 / 移动 / 拖拽 / 输入跟不跟手',
    kind: 'manual',
    prompt: '走一遍核心动作：是否跟手，延迟或卡顿在哪一步？',
  },
  {
    id: 'c10',
    title: 'SCAN 扫控制台：只数红色 error，不看 warning',
    kind: 'manual',
    prompt: '打开控制台，数红色 error；warning 不算问题。',
  },
  {
    id: 'c11',
    title: 'RESIZE 改宽度：缩到 390px 看横向滚动 / 重叠 / 溢出',
    kind: 'manual',
    prompt: '把窗口拉窄到 390px：有没有横向滚动条、重叠或文字溢出？',
  },
  {
    id: 'c12',
    title: '签名动作出现了没：拿掉就普通的那一个记忆点在不在',
    kind: 'manual',
    prompt: '对照回执里的 1 个签名：它在成品里指得到一个可见处吗？',
  },
];

function runChecks(opts) {
  const dir = opts.dir || process.cwd();
  const ctx = { dir, files: walk(dir) };
  const picked = opts.only.length > 0
    ? CHECKS.filter((c) => opts.only.includes(c.id))
    : CHECKS;

  const checks = picked.map((c) => {
    if (c.kind === 'manual') {
      return { id: c.id, title: c.title, kind: 'manual', status: 'MANUAL', detail: c.prompt };
    }
    const r = c.run(ctx);
    return { id: c.id, title: c.title, kind: 'auto', status: r.status, detail: r.detail };
  });

  const summary = { pass: 0, warn: 0, fail: 0, manual: 0 };
  for (const c of checks) summary[c.status.toLowerCase()] += 1;
  const exitCode = summary.fail > 0 ? 1 : 0;
  return { dir, summary, checks, exitCode };
}

function printList() {
  for (const c of CHECKS) {
    const tag = c.kind === 'manual' ? 'MANUAL' : 'AUTO ';
    console.log(`${c.id}  [${tag}] ${c.title}`);
  }
}

function printHuman(result) {
  console.log(`验货目录：${result.dir}`);
  for (const c of result.checks) {
    console.log(`[${c.status}] ${c.id} ${c.title}`);
    console.log(`         ${c.detail}`);
  }
  const { pass, fail, manual } = result.summary;
  console.log(`\n合计：PASS ${pass} / FAIL ${fail} / MANUAL ${manual}（共 ${result.checks.length} 条）`);
  if (result.exitCode === 1) console.log('结论：有自动 FAIL，先修 P0 项。');
  else console.log('结论：自动项通过；MANUAL 项需要人看一眼。');
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    process.exit(0);
  }
  if (opts.list) {
    printList();
    process.exit(0);
  }

  if (opts.only.length > 0) {
    const missing = opts.only.filter((id) => !CHECKS.some((c) => c.id === id));
    if (missing.length > 0) {
      console.error(`错误：未知检查编号 ${missing.join(', ')}；可用编号见 --list。`);
      process.exit(2);
    }
  }

  const result = runChecks(opts);
  if (opts.json) console.log(JSON.stringify(result, null, 2));
  else printHuman(result);
  process.exit(result.exitCode);
}

const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (isMain) main();
