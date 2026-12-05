/*
 * GATE DOCTOR · 闸门急诊 v1.0
 * Zero-dependency trace diagnoser for PLAYSMITH.
 *
 * It does not run the game and it does not auto-fix anything.
 * It reads one trace.json, explains which gate failed, and proposes a
 * single-variable numeric experiment that can be re-forged and re-run.
 *
 * Browser: <script src="doctor.js"></script> -> window.GateDoctor
 * Node:    vm.runInNewContext(code, { window: {} }) -> window.GateDoctor
 */
(function (global) {
  "use strict";

  var GATE_META = {
    compile: {
      weight: 10,
      dimension: "工程",
      what: "声明式 spec 能被固定编译器接受，不抛异常。",
      onFail: "先看 SPEC 面板/控制台的第一条异常。最常见的是 waves[].types 引用了不存在的敌人、最后一波 at 超过 duration、hp/速度越界。先修 schema，不要调难度。"
    },
    execute: {
      weight: 10,
      dimension: "工程",
      what: "所有试玩都能跑到终局（赢或输），不悬挂。",
      onFail: "看浏览器 console 的第一条错误；把最后一波 count 降 20% 做单变量复跑，确认是规模问题还是模拟逻辑问题。"
    },
    softlock: {
      weight: 10,
      dimension: "工程",
      what: "没有对局卡住超过 12 秒无进展。",
      onFail: "先确认最后一波真的生成了、敌人没有卡在边界。只改一个变量：enemies.*.speed +10% 或 player.weapon.damage +10%，看 softlock 是否消失。"
    },
    determinism: {
      weight: 8,
      dimension: "AI/Agent",
      what: "同一 spec + 同一 seed 连跑两次，结果 hash 一致。",
      onFail: "固定 seed；确保 Math.random / Date.now / 真实帧时间没有进入模拟。同一 spec+seed 连跑两次比对 hash，不要靠“看起来一样”。"
    },
    band_vet: {
      weight: 20,
      dimension: "实用",
      what: "老手人格落在目标难度带，不能秒通关，也不能必死。",
      onFail: "先读 detail 的存活秒数。低于 72% duration 视为偏难，高于 115% 视为偏易；只动一个方向：敌人 HP/伤害，或玩家 HP。"
    },
    band_rookie: {
      weight: 14,
      dimension: "实用",
      what: "新手能进入、但不轻松；不是一上来就劝退。",
      onFail: "先读 detail 的存活秒数。低于 35% duration 视为劝退，高于 75% 视为送分；先改敌人 HP/伤害，不要同时改玩家和敌人。"
    },
    spread: {
      weight: 8,
      dimension: "AI/Agent",
      what: "三种人格产生可分辨的结果差异（当前阈值 ≥8s）。",
      onFail: "三个人格太接近。先只加大敌人速度或数量对新手的影响，或只调 veteran 的命中率；不要两边一起改。"
    },
    not_sponge: {
      weight: 8,
      dimension: "实用",
      what: "击杀不拖沓，不是把敌人做成海绵。",
      onFail: "detail 是平均命中/击杀。先降敌人 HP 10–15%，不要先加武器伤害——那会同时改变爆发与 TTK。"
    },
    progression: {
      weight: 6,
      dimension: "实用",
      what: "成长曲线成立：老手能升级，击杀数随波次增长。",
      onFail: "先只改 enemies.*.xp +12%，复跑看 level 是否到线，同时检查 band 有没有被带偏。"
    },
    burst: {
      weight: 6,
      dimension: "实用",
      what: "不存在不可反应的秒杀爆发。",
      onFail: "先降敌人 dmg 15% 或减少同屏 count 10%；不要只加 iframe 把生成问题盖住。"
    }
  };

  var DIMENSION_ORDER = ["实用", "AI/Agent", "工程"];

  function isObj(v) {
    return v && typeof v === "object" && !Array.isArray(v);
  }

  function round(v, digits) {
    var p = Math.pow(10, digits == null ? 2 : digits);
    return Math.round(v * p) / p;
  }

  function pct(v) {
    return (v > 0 ? "+" : "") + Math.round(v * 100) + "%";
  }

  function parseSurvival(detail) {
    var m = String(detail || "").match(/存活\s*([\d.]+)\s*s/i);
    return m ? Number(m[1]) : null;
  }

  function parseMaxDrop(detail) {
    var m = String(detail || "").match(/最大\s*1s\s*掉血\s*([\d.]+)/i);
    return m ? Number(m[1]) : null;
  }

  function parseHitsPerKill(detail) {
    var m = String(detail || "").match(/平均\s*([\d.]+)\s*命中\s*\/\s*击杀/);
    return m ? Number(m[1]) : null;
  }

  function parseLevel(detail) {
    var m = String(detail || "").match(/老手\s*(\d+)\s*级/);
    return m ? Number(m[1]) : null;
  }

  function setPath(obj, path, value) {
    var parts = String(path).replace(/\[(\d+)\]/g, ".$1").split(".");
    var cur = obj;
    for (var i = 0; i < parts.length - 1; i++) {
      if (cur[parts[i]] == null) cur[parts[i]] = {};
      cur = cur[parts[i]];
    }
    cur[parts[parts.length - 1]] = value;
  }

  function getPath(obj, path) {
    var parts = String(path).replace(/\[(\d+)\]/g, ".$1").split(".");
    var cur = obj;
    for (var i = 0; i < parts.length; i++) {
      if (cur == null) return undefined;
      cur = cur[parts[i]];
    }
    return cur;
  }

  function clone(obj) {
    return JSON.parse(JSON.stringify(obj));
  }

  function makeChange(changes, spec, path, delta, reason) {
    if (!isObj(spec)) return;
    var from = getPath(spec, path);
    if (typeof from !== "number" || !isFinite(from) || from === 0) return;
    if (changes.some(function (c) { return c.path === path; })) return;
    if (changes.length >= 10) return;
    var to = round(from * (1 + delta), Math.abs(from) < 10 ? 2 : 1);
    if (to === from) return;
    changes.push({
      path: path,
      from: from,
      to: to,
      delta: pct(delta),
      reason: reason
    });
  }

  function enemyPaths(spec, field) {
    if (!isObj(spec) || !isObj(spec.enemies)) return [];
    return Object.keys(spec.enemies).slice(0, 4).map(function (key) {
      return "enemies." + key + "." + field;
    });
  }

  function buildChanges(gateId, spec, trace) {
    var changes = [];
    var duration = Number(spec && spec.meta && spec.meta.duration) || 150;
    var detail = "";
    var row = (trace.checks || []).filter(function (c) { return c.id === gateId; })[0];
    if (row) detail = row.detail;

    if (gateId === "band_rookie") {
      var rookie = parseSurvival(detail);
      if (rookie != null && rookie < duration * 0.35) {
        makeChange(changes, spec, "player.hp", 0.10, "新手存活过短：先给玩家 10% 容错");
        enemyPaths(spec, "hp").forEach(function (p) { makeChange(changes, spec, p, -0.10, "新手存活过短：先降敌人 HP"); });
        enemyPaths(spec, "dmg").slice(0, 2).forEach(function (p) { makeChange(changes, spec, p, -0.10, "新手存活过短：先降敌人伤害"); });
      } else if (rookie != null && rookie > duration * 0.75) {
        enemyPaths(spec, "hp").forEach(function (p) { makeChange(changes, spec, p, 0.10, "新手过得太轻松：先加敌人 HP"); });
        enemyPaths(spec, "dmg").slice(0, 2).forEach(function (p) { makeChange(changes, spec, p, 0.08, "新手过得太轻松：先加敌人伤害"); });
      }
    }

    if (gateId === "band_vet") {
      var vet = parseSurvival(detail);
      if (vet != null && vet < duration * 0.72) {
        enemyPaths(spec, "hp").forEach(function (p) { makeChange(changes, spec, p, -0.12, "老手也活不过目标带：先降敌人 HP"); });
        makeChange(changes, spec, "player.hp", 0.08, "老手也活不过目标带：给 8% 容错");
      } else if (vet != null && vet > duration * 1.15) {
        enemyPaths(spec, "hp").forEach(function (p) { makeChange(changes, spec, p, 0.12, "老手活得太久：先加敌人 HP"); });
        enemyPaths(spec, "dmg").slice(0, 2).forEach(function (p) { makeChange(changes, spec, p, 0.10, "老手活得太久：先加敌人伤害"); });
      }
    }

    if (gateId === "not_sponge") {
      var hits = parseHitsPerKill(detail);
      if (hits != null && hits > 6) {
        enemyPaths(spec, "hp").forEach(function (p) { makeChange(changes, spec, p, -0.12, "单杀命中数偏高：先降敌人 HP"); });
      }
    }

    if (gateId === "burst") {
      enemyPaths(spec, "dmg").slice(0, 3).forEach(function (p) { makeChange(changes, spec, p, -0.15, "1 秒爆发超预算：先降敌人伤害"); });
      makeChange(changes, spec, "player.iframe", 0.15, "1 秒爆发超预算：给 15% 无敌帧容错");
      if (Array.isArray(spec.waves) && spec.waves.length) {
        var last = spec.waves.length - 1;
        makeChange(changes, spec, "waves[" + last + "].count", -0.10, "1 秒爆发超预算：先减最后一波同屏数量");
      }
    }

    if (gateId === "progression") {
      var level = parseLevel(detail);
      if (level != null && level < 5) {
        enemyPaths(spec, "xp").forEach(function (p) { makeChange(changes, spec, p, 0.12, "老手等级不足：先加经验"); });
      }
    }

    if (gateId === "spread") {
      enemyPaths(spec, "speed").slice(0, 3).forEach(function (p) { makeChange(changes, spec, p, 0.08, "人格差异不足：先让敌人速度对新手更敏感"); });
    }

    if (gateId === "execute" || gateId === "softlock") {
      if (Array.isArray(spec.waves) && spec.waves.length) {
        var lastWave = spec.waves.length - 1;
        makeChange(changes, spec, "waves[" + lastWave + "].count", -0.15, "先排除规模导致的悬挂/卡死");
      }
    }

    if (gateId === "determinism") {
      makeChange(changes, spec, "meta.seed", 0, "determinism 不是数值问题；固定 seed，清除 Math.random/Date.now");
    }

    return changes;
  }

  function diagnose(trace) {
    if (!isObj(trace)) throw new Error("trace 不是 JSON 对象");
    if (trace.tool !== "PLAYSMITH") throw new Error("这不是 PLAYSMITH trace（tool=" + String(trace.tool) + "）");
    if (!Array.isArray(trace.checks) || !trace.checks.length) throw new Error("trace 缺少 checks 数组");
    if (trace.checks.length !== 10) throw new Error("trace checks 应为 10 项，实际 " + trace.checks.length + " 项");

    var rows = trace.checks.map(function (c, i) {
      var meta = GATE_META[c.id] || {
        weight: Number(c.weight) || 0,
        dimension: "未知",
        what: c.label || c.id,
        onFail: "这个闸门不在已知 10 项里；请检查 trace 版本。"
      };
      var pass = c.pass === true;
      return {
        index: i + 1,
        id: c.id,
        label: c.label || meta.what,
        pass: pass,
        weight: Number(c.weight) || meta.weight,
        detail: c.detail || "",
        dimension: meta.dimension,
        what: meta.what,
        advice: pass ? "" : meta.onFail
      };
    });

    var failed = rows.filter(function (r) { return !r.pass; });
    var passedCount = rows.length - failed.length;
    var score = Number(trace.score);
    if (!isFinite(score)) score = rows.reduce(function (s, r) { return s + (r.pass ? r.weight : 0); }, 0);

    var evidence = trace.evidence || {};
    var spec = trace.spec;
    var diagnoses = failed.map(function (r) {
      var changes = buildChanges(r.id, spec, trace);
      var d = {
        id: r.id,
        title: r.label,
        gate: r.id,
        weight: r.weight,
        detail: r.detail,
        why: explain(r, trace, spec),
        next: r.advice,
        changes: changes,
        confidence: changes.length ? (r.weight >= 14 ? "高" : "中") : "低（先修 schema/代码，不是数值）"
      };
      return d;
    });

    var allChanges = [];
    diagnoses.forEach(function (d) {
      d.changes.forEach(function (c) {
        if (!allChanges.some(function (x) { return x.path === c.path; })) allChanges.push(c);
      });
    });

    var patchedSpec = null;
    if (isObj(spec) && allChanges.length) {
      patchedSpec = clone(spec);
      allChanges.forEach(function (c) { setPath(patchedSpec, c.path, c.to); });
    }

    var verdict = failed.length === 0 ? "SHIP" : failed.length <= 2 ? "REPAIR" : "STOP & FIX";
    var diag = {
      tool: "GATE DOCTOR",
      version: "1.0.0",
      generatedAt: new Date().toISOString(),
      sourceCreatedAt: trace.createdAt || null,
      brief: trace.brief || "",
      specTitle: spec && spec.meta ? spec.meta.title : null,
      specHash: trace.specHash || null,
      score: score,
      maxScore: 100,
      passed: passedCount,
      total: rows.length,
      verdict: verdict,
      evidence: {
        totalRuns: evidence.totalRuns == null ? null : evidence.totalRuns,
        seeds: Array.isArray(evidence.seeds) ? evidence.seeds : [],
        personas: Array.isArray(evidence.personas) ? evidence.personas : [],
        ledger: Array.isArray(trace.ledger) ? trace.ledger.length : null,
        agentLog: Array.isArray(trace.agentLog) ? trace.agentLog.length : null
      },
      rows: rows,
      diagnoses: diagnoses,
      changes: allChanges,
      patchedSpec: patchedSpec,
      honesty: [
        "这不是自动修复；它只给一个可复现的下一步。",
        "建议是单变量实验，不是保证过闸的配方；每改一次都要重新铸造并复跑 10 项闸门。",
        "闸门阈值以工作台为准；本工具只解释 detail，不替代真跑。"
      ]
    };
    diag.markdown = toMarkdown(diag);
    return diag;
  }

  function explain(row, trace, spec) {
    var detail = row.detail || "";
    if (row.id === "band_rookie") {
      var d = Number(spec && spec.meta && spec.meta.duration) || 150;
      var s = parseSurvival(detail);
      if (s != null) {
        if (s < d * 0.35) return "新手只活了 " + s + "s，低于 " + d + "s 关卡的 35%：这不是“有挑战”，是开局劝退。";
        if (s > d * 0.75) return "新手活了 " + s + "s，超过 " + d + "s 关卡的 75%：新手带没有压力，难度带失去区分。";
        return "新手存活 " + s + "s，但闸门仍未通过；先核对目标带与 detail 的口径。";
      }
    }
    if (row.id === "band_vet") {
      var dv = Number(spec && spec.meta && spec.meta.duration) || 150;
      var sv = parseSurvival(detail);
      if (sv != null) {
        if (sv < dv * 0.72) return "老手只活了 " + sv + "s，低于 " + dv + "s 关卡的 72%：连熟练玩家都过不去。";
        if (sv > dv * 1.15) return "老手活了 " + sv + "s，超过关卡 115%：老手带没有终点压力。";
      }
    }
    if (row.id === "burst") {
      var drop = parseMaxDrop(detail);
      if (drop != null) return "最大 1 秒掉血 " + drop + "：玩家来不及反应就被删除，属于不可交互爆发。";
    }
    if (row.id === "not_sponge") {
      var hits = parseHitsPerKill(detail);
      if (hits != null) return "平均 " + hits + " 次命中才击杀一个敌人：敌人被做成了海绵，射击反馈被拖长。";
    }
    if (row.id === "progression") {
      var lv = parseLevel(detail);
      if (lv != null) return "老手只到 " + lv + " 级：成长曲线没有成立，后面的波次缺少 build 变化。";
    }
    if (row.id === "determinism") return "同 spec+seed 的两次结果 hash 不一致：模拟里混进了非确定性输入。";
    if (row.id === "compile") return "spec 没能通过固定编译器：先修 schema，不要调数值。";
    if (row.id === "execute") return "有对局没有跑到终局：先排除异常/悬挂，再谈难度。";
    if (row.id === "softlock") return "有对局卡住超过 12 秒无进展：先看最后一波是否生成、敌人是否卡边界。";
    return detail || "闸门未通过，但 trace 没有给出更多 detail。";
  }

  function toMarkdown(diag) {
    var lines = [];
    lines.push("# GATE DOCTOR · 闸门诊断");
    lines.push("");
    lines.push("- 作品：**" + (diag.specTitle || "(unknown)") + "**");
    lines.push("- specHash：`" + (diag.specHash || "—") + "`");
    lines.push("- 分数：**" + diag.score + "/100** · 闸门 **" + diag.passed + "/" + diag.total + "**");
    lines.push("- 结论：**" + diag.verdict + "**");
    lines.push("- 证据：runs " + (diag.evidence.totalRuns == null ? "—" : diag.evidence.totalRuns) + " · seeds " + (diag.evidence.seeds.join(", ") || "—") + " · ledger " + (diag.evidence.ledger == null ? "—" : diag.evidence.ledger));
    lines.push("");
    lines.push("## 闸门明细");
    lines.push("");
    lines.push("| # | 闸门 | 结果 | 权重 | detail |");
    lines.push("|---|---|---|---:|---|");
    diag.rows.forEach(function (r) {
      lines.push("| " + r.index + " | `" + r.id + "` " + r.label + " | " + (r.pass ? "PASS" : "**FAIL**") + " | " + r.weight + " | " + String(r.detail).replace(/\|/g, "\\|") + " |");
    });
    lines.push("");
    if (diag.diagnoses.length) {
      lines.push("## 失败诊断");
      diag.diagnoses.forEach(function (d, i) {
        lines.push("");
        lines.push("### " + (i + 1) + ". `" + d.gate + "` · " + d.title + "（权重 " + d.weight + "）");
        lines.push("");
        lines.push("- **为什么**：" + d.why);
        lines.push("- **下一步**：" + d.next);
        lines.push("- **置信度**：" + d.confidence);
        if (d.changes.length) {
          lines.push("- **候选单变量改动**：");
          d.changes.forEach(function (c) {
            lines.push("  - `" + c.path + "` " + c.from + " → " + c.to + "（" + c.delta + "）：" + c.reason);
          });
        }
      });
    } else {
      lines.push("## 结论");
      lines.push("");
      lines.push("10 项闸门全绿。下一步不是继续调数值，而是换一条 brief、换一个品类假设，或做外部盲测。");
    }
    if (diag.patchedSpec) {
      lines.push("");
      lines.push("## 候选修正后的 spec（不会自动应用）");
      lines.push("");
      lines.push("```json");
      lines.push(JSON.stringify(diag.patchedSpec, null, 2));
      lines.push("```");
    }
    lines.push("");
    lines.push("---");
    lines.push("");
    lines.push("> " + diag.honesty.join(" "));
    return lines.join("\n");
  }

  var api = {
    version: "1.0.0",
    GATE_META: GATE_META,
    diagnose: diagnose,
    toMarkdown: toMarkdown,
    applyChanges: function (spec, changes) {
      var out = clone(spec);
      (changes || []).forEach(function (c) { setPath(out, c.path, c.to); });
      return out;
    }
  };

  if (typeof module !== "undefined" && module.exports) module.exports = api;
  if (global) global.GateDoctor = api;
})(typeof window !== "undefined" ? window : globalThis);
