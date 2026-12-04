#!/usr/bin/env node
/**
 * validate-cards.mjs — 症状卡结构校验（零 npm 依赖，Node ESM）
 *
 * 扫 cards/ 下全部 *.md 卡片，逐张校验：
 *   1. id 可从标题解析（# G-XX · ...），且全卡池唯一
 *   2. 六段齐全：症状 / 证据 / 验证入口(验证命令或检查项) / 判据 / 排除 / 来源
 *   3. keywords 非空（frontmatter `keywords:` 或正文 `- **关键词**：...`）
 *   4. `别误判成` 里引用的 G-XX id 在卡池中真实存在
 *
 * 用法：
 *   node scripts/validate-cards.mjs              # 人读清单 + 计数
 *   node scripts/validate-cards.mjs --json       # 机器可读 JSON
 *   node scripts/validate-cards.mjs --help
 *
 * 退出码：0 全部通过；1 存在任一错误。
 */

import { readdirSync, readFileSync, existsSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";

const SCRIPT_DIR = path.dirname(fileURLToPath(import.meta.url));
const SKILL_DIR = path.resolve(SCRIPT_DIR, "..");
const CARDS_DIR = path.join(SKILL_DIR, "cards");
const INDEX_FILE = path.join(CARDS_DIR, "index.json");

const SIX_SECTIONS = [
  { key: "症状", label: "症状", match: (t) => /\*\*症状\*\*/.test(t) },
  { key: "证据", label: "证据", match: (t) => /\*\*证据\*\*/.test(t) },
  {
    key: "verify",
    label: "验证命令 / 检查项",
    match: (t) => /\*\*验证命令\*\*/.test(t) || /\*\*检查项\*\*/.test(t),
  },
  { key: "判据", label: "判据", match: (t) => /\*\*判据\*\*/.test(t) },
  {
    key: "exclude",
    label: "排除 / 别误判成",
    match: (t) =>
      /\*\*排除\*\*/.test(t) ||
      /^##\s*别误判成\s*$/m.test(t) ||
      /\*\*别误判成\*\*/.test(t),
  },
  { key: "来源", label: "来源", match: (t) => /\*\*来源\*\*/.test(t) },
];

const HELP = [
  "validate-cards.mjs — 症状卡结构校验",
  "",
  "用法：",
  "  node scripts/validate-cards.mjs [--json] [--help]",
  "",
  "校验项：id 唯一、六段齐全、keywords 非空、别误判成引用存在。",
  "退出码：0 全过；1 有错误。",
].join("\n");

function parseArgs(argv) {
  const opts = { json: false, help: false };
  for (const a of argv.slice(2)) {
    if (a === "--json") opts.json = true;
    else if (a === "--help" || a === "-h") opts.help = true;
    else throw new Error(`未知参数：${a}`);
  }
  return opts;
}

function readTextSafe(file) {
  for (const enc of ["utf-8", "utf-16le", "gbk"]) {
    try {
      return readFileSync(file, { encoding: enc });
    } catch {
      /* 试下一种编码 */
    }
  }
  return readFileSync(file, "utf-8");
}

/** 剥出文件顶部 YAML frontmatter（不做完整 YAML 解析，只取 keywords 一行）。 */
function parseFrontmatter(text) {
  if (!text.startsWith("---")) return { fm: {}, body: text };
  const end = text.indexOf("\n---", 3);
  if (end < 0) return { fm: {}, body: text };
  const block = text.slice(3, end);
  const body = text.slice(end + 4);
  const fm = {};
  for (const line of block.split(/\r?\n/)) {
    const m = line.match(/^\s*([A-Za-z_-]+)\s*:\s*(.*)$/);
    if (m) fm[m[1]] = m[2];
  }
  return { fm, body };
}

function splitList(raw) {
  return String(raw)
    .replace(/^\s*[\[\{]|[\]\}]\s*$/g, "")
    .split(/[,，、;；/]/)
    .map((s) => s.trim().replace(/^["']|["']$/g, ""))
    .filter(Boolean);
}

function extractKeywords(text, fm) {
  const tokens = [];
  const fmKw = fm.keywords ?? fm.keyword;
  if (fmKw != null) tokens.push(...splitList(fmKw));
  const line = text.match(/^-\s*\*\*(?:关键词|keywords)\*\*[：:]\s*(.+)$/m);
  if (line) tokens.push(...splitList(line[1]));
  return [...new Set(tokens.map((t) => t.trim()).filter(Boolean))];
}

function extractMisjudgeRefs(text) {
  let block = "";
  const inline = text.match(/\*\*别误判成\*\*[：:]\s*(.+)/);
  if (inline) block += "\n" + inline[1];
  const heading = text.match(/^##\s*别误判成\s*$/m);
  if (heading) {
    const after = text.slice(heading.index + heading[0].length);
    const nextH = after.search(/^##\s/m);
    block += "\n" + (nextH >= 0 ? after.slice(0, nextH) : after);
  }
  return [...block.matchAll(/G-\d{2}/g)].map((m) => m[0]);
}

function loadIndexIds() {
  if (!existsSync(INDEX_FILE)) return new Set();
  try {
    const idx = JSON.parse(readFileSync(INDEX_FILE, "utf-8"));
    return new Set(idx.map((c) => c.id));
  } catch {
    return new Set();
  }
}

function main() {
  let opts;
  try {
    opts = parseArgs(process.argv);
  } catch (e) {
    console.error(e.message);
    console.error(HELP);
    process.exit(1);
  }
  if (opts.help) {
    console.log(HELP);
    return 0;
  }

  if (!existsSync(CARDS_DIR)) {
    console.error(`找不到卡片目录：${CARDS_DIR}`);
    process.exit(1);
  }

  const files = readdirSync(CARDS_DIR)
    .filter((f) => f.endsWith(".md"))
    .sort();

  const indexIds = loadIndexIds();
  const cardErrors = []; // { card, category, detail }
  const seenIds = new Map();
  const mdIds = new Set();
  const refMap = []; // { card, refs }

  for (const file of files) {
    const full = path.join(CARDS_DIR, file);
    let text;
    try {
      text = readTextSafe(full);
    } catch (e) {
      cardErrors.push({ card: file, category: "unreadable", detail: String(e) });
      continue;
    }

    const { fm, body } = parseFrontmatter(text);
    const idMatch = body.match(/^#\s*(G-\d{2})\b/);
    const id = idMatch ? idMatch[1] : null;

    if (!id) {
      cardErrors.push({ card: file, category: "missing-id", detail: "标题未解析出 G-XX 卡号" });
    } else {
      mdIds.add(id);
      if (seenIds.has(id)) {
        cardErrors.push({
          card: file,
          category: "duplicate-id",
          detail: `卡号 ${id} 与 ${seenIds.get(id)} 重复`,
        });
      } else {
        seenIds.set(id, file);
      }
    }

    // 六段齐全
    for (const sec of SIX_SECTIONS) {
      if (!sec.match(body)) {
        cardErrors.push({
          card: file,
          category: "missing-section",
          detail: `缺段落：${sec.label}`,
        });
      }
    }

    // keywords 非空
    const keywords = extractKeywords(body, fm);
    if (keywords.length === 0) {
      cardErrors.push({ card: file, category: "empty-keywords", detail: "keywords 为空或缺失" });
    }

    // 别误判成引用：先记下，全卡池扫完再核存在性（避免先后顺序误判）
    refMap.push({ card: file, refs: extractMisjudgeRefs(body) });
  }

  // 卡池全集：md 实卡 ∪ index.json 登记 id（别误判成可指向索引卡）
  const pool = new Set([...mdIds, ...indexIds]);
  for (const { card, refs } of refMap) {
    for (const ref of refs) {
      if (!pool.has(ref)) {
        cardErrors.push({
          card,
          category: "broken-ref",
          detail: `别误判成引用了不存在的卡号 ${ref}`,
        });
      }
    }
  }

  const counts = {};
  for (const e of cardErrors) counts[e.category] = (counts[e.category] ?? 0) + 1;

  const total = files.length;
  const badCards = new Set(cardErrors.map((e) => e.card));
  const passed = total - badCards.size;

  const report = {
    total,
    passed,
    cards: total,
    errorCount: cardErrors.length,
    counts,
    errors: cardErrors,
    pass: cardErrors.length === 0,
  };

  if (opts.json) {
    console.log(JSON.stringify(report, null, 2));
  } else {
    for (const e of cardErrors) {
      console.log(`[FAIL] ${e.card} · ${e.category} — ${e.detail}`);
    }
    if (cardErrors.length === 0) {
      console.log(`[CARDS] ${passed}/${total} PASS`);
    } else {
      console.log("");
      console.log(`错误分类计数：${JSON.stringify(counts)}`);
      console.log(`[CARDS] ${passed}/${total} PASS，${cardErrors.length} 条错误`);
    }
  }

  process.exit(report.pass ? 0 : 1);
}

main();
