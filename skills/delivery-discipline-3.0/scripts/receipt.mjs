#!/usr/bin/env node
/**
 * receipt.mjs — 从一句话 brief 生成愿望回执骨架
 *
 * 规则化关键词分流（游戏 / 网页 / 文档 / 工具），不调用任何模型。
 * 零依赖 ESM，跨平台。用法见 --help。
 */

import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const HELP = `receipt.mjs — 从一句话 brief 生成愿望回执骨架

用法:
  node receipt.mjs --brief "一句话需求" [选项]

选项:
  --brief "..."    原始需求原话（必填，不加工成规格）
  --out <文件>     把回执写入文件；不给就打印到标准输出
  --help           打印本帮助并退出

输出字段:
  目标 / 我判断的那一秒 / 可验收项（≥3）/ 我故意不做 / 预计交付物 / 需要用户确认的 1 个问题

分流规则:
  按关键词初判领域（游戏 / 网页 / 文档 / 工具），命中最多的生效；都不命中走通用模板。
`;

const DOMAINS = {
  game: {
    label: '游戏',
    keywords: ['游戏', '玩', '割草', '射击', '塔防', '跳跃', '关卡', '怪物', '战斗', 'Boss', 'boss', '敌机', '子弹'],
    second: '第一次核心动作命中的瞬间：动作有反馈、有停顿、有声音或视觉变化，他愣一下。',
    accept: [
      '开局 10 秒内能进入主循环并完成一次核心动作',
      '命中 / 操作有可读反馈（停顿、击退、声音或视觉变化）',
      '失败后能快速重开，不用回到开头重来一遍',
    ],
    avoid: [
      '多余货币、天赋树、商店、签到等与主循环无关的系统',
      '与核心循环无关的装饰粒子、辉光和自动旋转',
      '多入口导航和长段新手引导',
    ],
    deliver: [
      '可直接打开试玩的成品（HTML 或可运行工程）',
      '一句能说清玩法的说明',
      '30 秒验货走查记录（通过 / 已知缺口）',
    ],
    question: '只能让朋友记住一个瞬间，你最想要哪个感觉：爽、难，还是好看？',
  },
  web: {
    label: '网页 / 前端',
    keywords: ['网页', '页面', '官网', '落地页', '前端', 'html', 'HTML', '网站', '首页', '海报页'],
    second: '首屏 3 秒的秩序：字号、留白、主次一眼看清，不用猜从哪开始。',
    accept: [
      '首屏 3 秒内看得懂在讲什么，信息主次不打架',
      '字号阶梯、间距对齐一致，空状态 / 错状态有交代',
      '缩到 390px 没有横向滚动、重叠或文字溢出',
    ],
    avoid: [
      '与主题无关的霓虹渐变、自动播放视频和多余动效',
      '多入口导航和堆砌的展示模块',
      '未经核实的数字、案例和截图',
    ],
    deliver: [
      '可直接在浏览器打开的单文件或静态页面',
      '一页一个观点的文案结构',
      '窄屏 / 宽屏各走一遍的验货记录',
    ],
    question: '这个页面主要给谁看：第一次听说的人，还是已经决定要用的人？',
  },
  doc: {
    label: '文档',
    keywords: ['文档', '报告', '说明', '手册', '文章', '稿子', '方案', '总结', '教程'],
    second: '读第一段就知道结论是什么；往下每一节只推进一步，不绕。',
    accept: [
      '开头先给结论，读者 30 秒内知道这份文档要干什么',
      '分节清晰，每节只讲一个要点，标题能对得上内容',
      '步骤 / 条目可照着做，缺的前置条件写明',
    ],
    avoid: [
      '空话套话和与结论无关的背景铺陈',
      '没有出处的引用、数字和案例',
      '同一结论在多节重复展开',
    ],
    deliver: [
      '结构完整的 Markdown 文档',
      '可直接复制的条目 / 步骤',
      '待补内容清单（有缺口就明写，不留 TODO 空壳）',
    ],
    question: '这份文档读完之后，读者要能做出什么动作？',
  },
  tool: {
    label: '工具 / 后台',
    keywords: ['工具', '脚本', '后台', '工具页', '计算器', '生成器', '转换器', '命令行', 'CLI', '后台页'],
    second: '第一次完成任务的顺滑：默认值给到位，输错能退回，做完有结果可带走。',
    accept: [
      '主任务从输入到出结果一条路走完，不需要查文档',
      '关键项有合理默认值，撤销 / 失败后能恢复到上一步',
      '故意输错一次，有明确提示而不是静默失败',
    ],
    avoid: [
      '用不到的高级选项和隐藏配置',
      '与主任务无关的统计面板和多套流程',
      '结果只能看不能导出 / 复制',
    ],
    deliver: [
      '可运行的工具脚本或工具页',
      '主任务操作步骤说明',
      '已知限制和未覆盖的输入类型',
    ],
    question: '这个工具最常被拿来处理的是哪一类输入？',
  },
  generic: {
    label: '通用',
    keywords: [],
    second: '用户第一次拿到成品的那一秒：一眼知道这是不是他要的东西。',
    accept: [
      '核心愿望在成品里指得到一个可见处',
      '主流程从开始到结束能走通，没有断在半路',
      '出问题时有明确提示，不靠猜',
    ],
    avoid: [
      '不服务核心愿望的多余功能和装饰',
      '没有依据的承诺、数字和案例',
      '留着 TODO 空壳就当完成',
    ],
    deliver: ['可直接使用的成品', '一份简短的使用说明', '已知缺口记录'],
    question: '这个成品交出去之后，你第一件事会拿它来试什么？',
  },
};

function detectDomain(brief) {
  let best = 'generic';
  let bestScore = 0;
  for (const [key, domain] of Object.entries(DOMAINS)) {
    if (key === 'generic') continue;
    const score = domain.keywords.reduce((sum, kw) => sum + (brief.includes(kw) ? 1 : 0), 0);
    if (score > bestScore) {
      bestScore = score;
      best = key;
    }
  }
  return best;
}

export function buildReceipt(brief) {
  const domainKey = detectDomain(brief);
  const d = DOMAINS[domainKey];
  const lines = [
    '# 愿望回执（骨架）',
    '',
    `> 领域初判：${d.label}（规则分流，可改）`,
    '',
    '## 目标（我听到的愿望）',
    '',
    `- ${brief}`,
    '',
    '## 我判断的那一秒',
    '',
    `- ${d.second}`,
    '',
    '## 可验收项（≥3）',
    '',
    ...d.accept.map((item) => `- ${item}`),
    '',
    '## 我故意不做',
    '',
    ...d.avoid.map((item) => `- ${item}`),
    '',
    '## 预计交付物',
    '',
    ...d.deliver.map((item) => `- ${item}`),
    '',
    '## 需要你确认的 1 个问题',
    '',
    `- ${d.question}`,
    '',
  ];
  return { domain: d.label, markdown: lines.join('\n') };
}

function parseArgs(argv) {
  const opts = { brief: null, out: null, help: false };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--help') opts.help = true;
    else if (a === '--brief') opts.brief = argv[++i];
    else if (a === '--out') opts.out = argv[++i];
  }
  return opts;
}

function main() {
  const opts = parseArgs(process.argv.slice(2));
  if (opts.help) {
    console.log(HELP);
    process.exit(0);
  }
  if (!opts.brief || !opts.brief.trim()) {
    console.error('错误：--brief 不能为空。\n');
    console.log(HELP);
    process.exit(2);
  }

  const { markdown } = buildReceipt(opts.brief.trim());

  if (opts.out) {
    const dir = path.dirname(path.resolve(opts.out));
    fs.mkdirSync(dir, { recursive: true });
    fs.writeFileSync(opts.out, markdown, 'utf8');
    console.log(`回执已写入：${opts.out}`);
  } else {
    console.log(markdown);
  }
  process.exit(0);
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
