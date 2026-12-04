#!/usr/bin/env node
/**
 * audit-delivery.mjs — 审一个交付目录是否符合交付纪律
 *
 * 零依赖 ESM，只用 node:fs / node:path。跨平台。
 * 一个动作一个脚本：给一个目录，出逐项 PASS/WARN/FAIL 与计数。
 *
 * 用法见 --help。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HELP = `audit-delivery.mjs — 审一个交付目录是否符合交付纪律

用法:
  node audit-delivery.mjs <目录> [选项]

选项:
  --max-size <MB>   单文件超过该大小判 FAIL，默认 20
  --json            输出机读 JSON（含 exitCode 字段）
  --help            打印本帮助并退出

检查项:
  docs        是否有 README / 验收说明
  residue     是否残留临时文件（tmp/、*.bak、*.log、*.tmp、.DS_Store）
  oversize    是否有超大文件（默认 >20MB）
  naming      文件名是否含空格或特殊字符
  placeholder 是否有空占位文件（<50 字节且含 TODO / 待补）

退出码:
  0  没有 FAIL（全 PASS，或只有 WARN；WARN 时末尾给提示）
  1  存在至少一项 FAIL
`;

const IGNORE_DIRS = new Set(['node_modules', '.git']);
const RESIDUE_DIRS = new Set(['tmp', '.tmp']);
const RESIDUE_EXT = ['.bak', '.log', '.tmp'];
const RESIDUE_FILES = new Set(['.DS_Store']);
const PLACEHOLDER_PATTERN = /TODO|FIXME|待补|占位|未完成/i;
// 文件名允许：字母、数字、点、横线、下划线、中文、半角括号；其余视为特殊字符
const NAME_ALLOWED = /^[A-Za-z0-9._\-一-龥()]+$/;

function parseArgs(argv) {
  const opts = { dir: null, maxSizeMB: 20, json: false, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help') opts.help = true;
    else if (a === '--json') opts.json = true;
    else if (a === '--max-size') opts.maxSizeMB = Number(argv[++i]);
    else if (!a.startsWith('--')) opts.dir = a;
  }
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

function isResidue(file) {
  const base = path.basename(file);
  const ext = path.extname(base).toLowerCase();
  if (RESIDUE_FILES.has(base)) return true;
  if (RESIDUE_EXT.includes(ext)) return true;
  if (RESIDUE_DIRS.has(path.basename(path.dirname(file)))) return true;
  return false;
}

function checkDocs(root) {
  const entries = safeReaddir(root);
  const found = entries.filter((name) =>
    /^(readme|验收说明|验收|skill)(\.md|\.txt)?$/i.test(name)
  );
  if (found.length > 0) {
    return { id: 'docs', status: 'PASS', message: `找到说明文件：${found.join(', ')}`, details: [] };
  }
  return {
    id: 'docs',
    status: 'WARN',
    message: '根目录没有 README / 验收说明，接手人无法先看说明再动手',
    details: [],
  };
}

function safeReaddir(dir) {
  try {
    return fs.readdirSync(dir);
  } catch {
    return [];
  }
}

function checkResidue(files) {
  const hits = files.filter(isResidue);
  if (hits.length === 0) {
    return { id: 'residue', status: 'PASS', message: '没有临时残留文件', details: [] };
  }
  return {
    id: 'residue',
    status: 'FAIL',
    message: `发现 ${hits.length} 个临时残留文件`,
    details: hits.map((f) => path.relative(path.dirname(f), f)),
  };
}

function checkOversize(files, maxBytes) {
  const hits = [];
  for (const f of files) {
    let stat;
    try {
      stat = fs.statSync(f);
    } catch {
      continue;
    }
    if (stat.size > maxBytes) hits.push({ file: f, size: stat.size });
  }
  if (hits.length === 0) {
    return { id: 'oversize', status: 'PASS', message: `没有超过 ${Math.round(maxBytes / 1024 / 1024)}MB 的文件`, details: [] };
  }
  return {
    id: 'oversize',
    status: 'FAIL',
    message: `发现 ${hits.length} 个超大文件`,
    details: hits.map((h) => `${path.basename(h.file)}（${(h.size / 1024 / 1024).toFixed(2)}MB）`),
  };
}

function checkNaming(files) {
  const hits = [];
  for (const f of files) {
    const base = path.basename(f);
    if (!NAME_ALLOWED.test(base)) hits.push(base);
  }
  if (hits.length === 0) {
    return { id: 'naming', status: 'PASS', message: '文件名没有空格或特殊字符', details: [] };
  }
  return {
    id: 'naming',
    status: 'WARN',
    message: `有 ${hits.length} 个文件名含空格或特殊字符，跨平台 / 拼路径容易出问题`,
    details: hits,
  };
}

function checkPlaceholder(files) {
  const hits = [];
  for (const f of files) {
    let stat;
    try {
      stat = fs.statSync(f);
    } catch {
      continue;
    }
    if (stat.size >= 50) continue;
    let text = '';
    try {
      text = fs.readFileSync(f, 'utf8');
    } catch {
      continue;
    }
    if (PLACEHOLDER_PATTERN.test(text)) {
      hits.push({ file: f, size: stat.size });
    }
  }
  if (hits.length === 0) {
    return { id: 'placeholder', status: 'PASS', message: '没有空占位文件', details: [] };
  }
  return {
    id: 'placeholder',
    status: 'FAIL',
    message: `发现 ${hits.length} 个 <50 字节且标着 TODO/待补 的占位文件`,
    details: hits.map((h) => `${path.basename(h.file)}（${h.size} 字节）`),
  };
}

export function audit(root, opts = {}) {
  const maxSizeMB = Number.isFinite(Number(opts.maxSizeMB)) ? Number(opts.maxSizeMB) : 20;
  const maxBytes = maxSizeMB * 1024 * 1024;
  const files = walk(root);

  const checks = [
    checkDocs(root),
    checkResidue(files),
    checkOversize(files, maxBytes),
    checkNaming(files),
    checkPlaceholder(files),
  ];

  const summary = { pass: 0, warn: 0, fail: 0 };
  for (const c of checks) summary[c.status.toLowerCase()] += 1;
  const exitCode = summary.fail > 0 ? 1 : 0;

  return { dir: root, maxSizeMB, summary, checks, exitCode };
}

function printHuman(result) {
  console.log(`交付目录：${result.dir}`);
  for (const c of result.checks) {
    console.log(`[${c.status}] ${c.id} — ${c.message}`);
    for (const d of c.details) console.log(`         · ${d}`);
  }
  const { pass, warn, fail } = result.summary;
  console.log(`\n合计：PASS ${pass} / WARN ${warn} / FAIL ${fail}`);
  if (result.exitCode === 1) {
    console.log('结论：存在 FAIL，先把上面 FAIL 项清掉再交付。');
  } else if (warn > 0) {
    console.log('结论：没有 FAIL，但有 WARN；建议顺手处理，不阻塞交付。');
  } else {
    console.log('结论：全部通过。');
  }
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    process.exit(0);
  }
  if (!opts.dir) {
    console.error('错误：缺少要审计的目录。\n');
    console.log(HELP);
    process.exit(2);
  }
  if (!fs.existsSync(opts.dir) || !fs.statSync(opts.dir).isDirectory()) {
    console.error(`错误：目录不存在或不是目录：${opts.dir}`);
    process.exit(2);
  }

  const result = audit(opts.dir, opts);

  if (opts.json) {
    console.log(JSON.stringify(result, null, 2));
  } else {
    printHuman(result);
  }
  process.exit(result.exitCode);
}

// 仅在被直接执行时跑 main；被 selftest 以 import 方式引用时不自动退出。
const isMain = (() => {
  if (!process.argv[1]) return false;
  try {
    return path.resolve(process.argv[1]) === fileURLToPath(import.meta.url);
  } catch {
    return false;
  }
})();
if (isMain) main();
