#!/usr/bin/env node
/**
 * selftest.mjs — 本技能包脚本的自检入口
 *
 * 在临时目录造三个 fixture（合格 / 缺 README / 带残留），依次调 audit-delivery，
 * 断言退出码与结论；再跑 checklist --json 与 receipt 生成。
 * 全过退 0 并打印 [SELFTEST] N/N PASS；失败退 1 并打印差异。
 *
 * 零依赖 ESM，跨平台。用法见 --help。
 */

import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { spawnSync } from 'node:child_process';
import { fileURLToPath } from 'node:url';

const HELP = `selftest.mjs — delivery-discipline-3.0 脚本自检

用法:
  node selftest.mjs [--help]

流程:
  1. 临时目录造三个 fixture：合格目录、缺 README 目录、带残留文件目录
  2. 对每个 fixture 跑 audit-delivery，断言退出码与 PASS/WARN/FAIL 计数
  3. 跑 checklist --json，断言 12 条、MANUAL 数量
  4. 跑 receipt 生成回执文件，断言字段齐全

退出码:
  0  全部断言通过
  1  有断言失败
`;

const SCRIPTS_DIR = path.dirname(fileURLToPath(import.meta.url));
const AUDIT = path.join(SCRIPTS_DIR, 'audit-delivery.mjs');
const CHECKLIST = path.join(SCRIPTS_DIR, 'checklist.mjs');
const RECEIPT = path.join(SCRIPTS_DIR, 'receipt.mjs');

const README_BODY = '# 交付说明\n\n这个目录是自检 fixture 的合格样例，内容超过 50 字节，没有 TODO 占位。\n';
const HTML_BODY = '<!doctype html><html><head><meta charset="utf-8"><title>fixture</title></head><body><p>合格样例入口。</p></body></html>\n';

function runNode(script, args) {
  const r = spawnSync(process.execPath, [script, ...args], {
    encoding: 'utf8',
    cwd: SCRIPTS_DIR,
  });
  return {
    code: r.status,
    stdout: r.stdout || '',
    stderr: r.stderr || '',
  };
}

function makeFixture(root, name, build) {
  const dir = path.join(root, name);
  fs.mkdirSync(dir, { recursive: true });
  build(dir);
  return dir;
}

function write(dir, file, content) {
  fs.writeFileSync(path.join(dir, file), content, 'utf8');
}

function buildFixtures(root) {
  const good = makeFixture(root, 'good', (dir) => {
    write(dir, 'README.md', README_BODY);
    write(dir, 'index.html', HTML_BODY);
  });
  const noReadme = makeFixture(root, 'no-readme', (dir) => {
    write(dir, 'index.html', HTML_BODY);
  });
  const residue = makeFixture(root, 'residue', (dir) => {
    write(dir, 'README.md', README_BODY);
    write(dir, 'debug.log', 'line one\nline two\n');
    write(dir, 'old.bak', 'backup\n');
    fs.mkdirSync(path.join(dir, 'tmp'));
    write(dir, path.join('tmp', 'scratch.tmp'), 'scratch\n');
  });
  return { good, noReadme, residue };
}

const results = [];
function check(name, cond, detail) {
  results.push({ name, pass: Boolean(cond), detail });
}

function main() {
  if (process.argv.includes('--help')) {
    console.log(HELP);
    process.exit(0);
  }

  const root = fs.mkdtempSync(path.join(os.tmpdir(), 'dd-selftest-'));
  try {
    const { good, noReadme, residue } = buildFixtures(root);

    // 1. 合格目录：退出 0，fail 0
    const goodAudit = runNode(AUDIT, [good, '--json']);
    const goodJson = JSON.parse(goodAudit.stdout);
    check('合格目录 audit 退出码 0', goodAudit.code === 0, `code=${goodAudit.code}`);
    check('合格目录 fail=0', goodJson.summary.fail === 0, `summary=${JSON.stringify(goodJson.summary)}`);

    // 2. 缺 README：退出 0，fail 0，warn ≥1
    const noDocAudit = runNode(AUDIT, [noReadme, '--json']);
    const noDocJson = JSON.parse(noDocAudit.stdout);
    check('缺 README 目录退出码 0', noDocAudit.code === 0, `code=${noDocAudit.code}`);
    check('缺 README 目录 fail=0', noDocJson.summary.fail === 0, `summary=${JSON.stringify(noDocJson.summary)}`);
    check('缺 README 目录 warn≥1', noDocJson.summary.warn >= 1, `warn=${noDocJson.summary.warn}`);

    // 3. 残留目录：退出 1，fail ≥1
    const resAudit = runNode(AUDIT, [residue, '--json']);
    const resJson = JSON.parse(resAudit.stdout);
    check('残留目录退出码 1', resAudit.code === 1, `code=${resAudit.code}`);
    check('残留目录 fail≥1', resJson.summary.fail >= 1, `summary=${JSON.stringify(resJson.summary)}`);

    // 4. checklist --json：12 条，MANUAL 6，退出 0
    const cl = runNode(CHECKLIST, [good, '--json']);
    const clJson = JSON.parse(cl.stdout);
    check('checklist 退出码 0', cl.code === 0, `code=${cl.code}`);
    check('checklist 共 12 条', clJson.checks.length === 12, `count=${clJson.checks.length}`);
    check('checklist MANUAL=6', clJson.summary.manual === 6, `manual=${clJson.summary.manual}`);

    // 5. receipt 生成：文件落盘，字段齐全，可验收项 ≥3
    const receiptOut = path.join(root, 'receipt.md');
    const rc = runNode(RECEIPT, ['--brief', '做一个很爽的割草游戏', '--out', receiptOut]);
    const receiptText = fs.existsSync(receiptOut) ? fs.readFileSync(receiptOut, 'utf8') : '';
    const acceptMatch = receiptText.match(/## 可验收项（≥3）([\s\S]*?)(?=\n## )/);
    const acceptBlock = acceptMatch ? acceptMatch[1] : '';
    const acceptCount = (acceptBlock.match(/^- /gm) || []).length;
    check('receipt 退出码 0', rc.code === 0, `code=${rc.code} stderr=${rc.stderr.trim()}`);
    check('receipt 文件已落盘', fs.existsSync(receiptOut), receiptOut);
    check('receipt 含可验收项段落', acceptMatch !== null, acceptMatch ? 'section found' : 'missing section');
    check('receipt 可验收项 ≥3', acceptCount >= 3, `count=${acceptCount}`);
    check('receipt 含需要确认的问题', receiptText.includes('## 需要你确认的 1 个问题'),
      receiptText.includes('## 需要你确认的 1 个问题') ? 'question found' : 'missing question');
  } finally {
    fs.rmSync(root, { recursive: true, force: true });
  }

  const total = results.length;
  const passed = results.filter((r) => r.pass).length;
  for (const r of results) {
    const tag = r.pass ? 'PASS' : 'FAIL';
    console.log(`[${tag}] ${r.name} — ${r.detail}`);
  }

  if (passed === total) {
    console.log(`\n[SELFTEST] ${passed}/${total} PASS`);
    process.exit(0);
  }
  console.log(`\n[SELFTEST] ${passed}/${total} PASS，失败 ${total - passed} 项`);
  process.exit(1);
}

main();
