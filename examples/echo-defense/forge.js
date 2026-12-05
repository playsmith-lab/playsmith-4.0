/*
 * PLAYSMITH · ECHO FORGE · v4.1
 *
 * Brief -> tower-defense spec experiment. It keeps the same rule as the arena:
 * the model proposes values, the compiler validates and clamps them; a failed
 * generation falls back to a deterministic rule spec, never to a broken game.
 *
 * This is a second-genre experiment. It does not claim the arena compiler now
 * generates every genre.
 */
(function (global) {
  "use strict";

  var DEFAULT = clone(global.TD_SPEC);
  var TOWER_KEYS = ["pulse", "frost", "mortar"];
  var ENEMY_KEYS = ["runner", "swarm", "brute", "boss"];
  var WAVE_TYPES = { runner: 1, swarm: 1, brute: 1, boss: 1 };
  var state = {
    spec: clone(DEFAULT),
    source: "SAMPLE",
    status: "READY",
    ms: 0,
    warnings: [],
    raw: "",
    game: null,
    canvas: null,
    out: null,
    toastEl: null,
    toastTimer: 0,
    saved: null,
    paused: false,
    last: 0
  };

  function $(id) { return document.getElementById(id); }
  function clone(v) { return JSON.parse(JSON.stringify(v)); }
  function num(v, lo, hi, d) {
    v = Number(v);
    if (!isFinite(v)) return d;
    return Math.max(lo, Math.min(hi, v));
  }
  function int(v, lo, hi, d) { return Math.floor(num(v, lo, hi, d)); }
  function str(v, max) { return String(v == null ? "" : v).replace(/\s+/g, " ").trim().slice(0, max); }

  function titleOf(raw) {
    var t = str(raw.title || (raw.meta && raw.meta.title), 24);
    if (!/^[A-Za-z0-9\u4e00-\u9fa5 '&-]{2,18}$/.test(t)) return { value: "ECHO FORGE", changed: true };
    return { value: t, changed: false };
  }

  function normalize(raw, source) {
    raw = raw && typeof raw === "object" ? raw : {};
    var warnings = [];
    var s = clone(DEFAULT);
    s.meta.id = "echo-forge";
    s.meta.genre = "tower-defense";
    s.meta.title = titleOf(raw).value;
    if (titleOf(raw).changed) warnings.push("title 不合规（2–18 位英文/中文），已降级为 ECHO FORGE");
    var cn = str(raw.cn || (raw.meta && raw.meta.cn), 12);
    if (cn.length < 2 || cn.length > 8) { cn = "回声试验"; warnings.push("cn 长度不合规，已降级"); }
    s.meta.cn = cn;
    var tagline = str(raw.tagline || (raw.meta && raw.meta.tagline), 80);
    if (tagline.length < 4) { tagline = "让模型提出参数，让规则保证它能跑。"; warnings.push("tagline 过短，已降级"); }
    s.meta.tagline = tagline;
    var seed = int(raw.seed, 1, 99999, 90210);
    if (Number(raw.seed) !== seed) warnings.push("seed 已夹到 1–99999");
    s.meta.seed = seed;
    s.meta.duration = int(raw.duration, 120, 240, 180);
    s.economy.start = int(raw.energy, 160, 340, 240);
    s.economy.lives = int(raw.lives, 10, 30, 20);

    var tw = raw.towers || {};
    if (tw.pulse) { s.towers.pulse.cost = int(tw.pulse.cost, 25, 60, 35); s.towers.pulse.range = int(tw.pulse.range, 80, 160, 118); s.towers.pulse.damage = int(tw.pulse.damage, 8, 24, 14); s.towers.pulse.rate = num(tw.pulse.rate, 1, 2.4, 1.8); }
    if (tw.frost) { s.towers.frost.cost = int(tw.frost.cost, 35, 70, 50); s.towers.frost.range = int(tw.frost.range, 75, 150, 102); s.towers.frost.damage = int(tw.frost.damage, 3, 16, 6); s.towers.frost.rate = num(tw.frost.rate, 0.8, 1.8, 1.2); s.towers.frost.slow = num(tw.frost.slow, 0.25, 0.6, 0.45); }
    if (tw.mortar) { s.towers.mortar.cost = int(tw.mortar.cost, 45, 95, 65); s.towers.mortar.range = int(tw.mortar.range, 100, 190, 155); s.towers.mortar.damage = int(tw.mortar.damage, 18, 48, 30); s.towers.mortar.rate = num(tw.mortar.rate, 0.3, 0.9, 0.55); s.towers.mortar.splash = int(tw.mortar.splash, 20, 48, 34); }

    var en = raw.enemies || {};
    if (en.runner) { s.enemies.runner.hp = int(en.runner.hp, 16, 55, 28); s.enemies.runner.speed = int(en.runner.speed, 35, 90, 58); s.enemies.runner.reward = int(en.runner.reward, 2, 12, 6); }
    if (en.swarm) { s.enemies.swarm.hp = int(en.swarm.hp, 6, 30, 14); s.enemies.swarm.speed = int(en.swarm.speed, 55, 115, 82); s.enemies.swarm.reward = int(en.swarm.reward, 1, 8, 3); }
    if (en.brute) { s.enemies.brute.hp = int(en.brute.hp, 60, 220, 120); s.enemies.brute.speed = int(en.brute.speed, 18, 55, 30); s.enemies.brute.reward = int(en.brute.reward, 6, 26, 14); }
    if (en.boss) { s.enemies.boss.hp = int(en.boss.hp, 350, 1200, 700); s.enemies.boss.speed = int(en.boss.speed, 12, 40, 22); s.enemies.boss.reward = int(en.boss.reward, 40, 140, 80); }

    var waves = Array.isArray(raw.waves) ? raw.waves : [];
    var goodWaves = waves.length === 6;
    var clean = [];
    if (goodWaves) {
      for (var i = 0; i < waves.length; i++) {
        var w = waves[i] || {};
        var types = Array.isArray(w.types) ? w.types.filter(function (t) { return WAVE_TYPES[t]; }) : [];
        if (!types.length) { goodWaves = false; break; }
        var at = int(w.at, 0, 240, i * 20);
        var count = int(w.count, 4, 24, 8);
        var hp = num(w.hp, 0.7, 2.2, 1);
        var speed = num(w.speed, 0.6, 1.5, 1);
        var gap = num(w.gap, 0.2, 2, 0.8);
        if (!Number.isFinite(Number(w.at)) || !Number.isFinite(Number(w.count))) { goodWaves = false; break; }
        clean.push({ at: at, count: count, types: types.slice(0, 2), hp: hp, speed: speed, gap: gap });
      }
    }
    if (goodWaves) {
      clean.sort(function (a, b) { return a.at - b.at; });
      clean[0].at = 0;
      s.waves = clean;
    } else {
      warnings.push("waves 不足 6 条或字段不合规，已回退默认 8 波");
    }
    s.meta.forgeSource = source;
    s.meta.forgeWarnings = warnings;
    return { spec: s, warnings: warnings };
  }

  function expandScalar(raw, source) {
    raw = raw && typeof raw === "object" ? raw : {};
    var warnings = [];
    var s = clone(DEFAULT);
    s.meta.id = "echo-forge";
    s.meta.genre = "tower-defense";
    var title = titleOf(raw);
    s.meta.title = title.value;
    if (title.changed) warnings.push("title 不合规，已降级为 ECHO FORGE");
    var cn = str(raw.cn, 12);
    if (cn.length < 2 || cn.length > 8) { cn = "回声试验"; warnings.push("cn 长度不合规，已降级"); }
    s.meta.cn = cn;
    var tagline = str(raw.tagline, 80);
    if (tagline.length < 4) { tagline = "让模型提出曲线，让编译器展开成关。"; warnings.push("tagline 过短，已降级"); }
    s.meta.tagline = tagline;
    var seed = int(raw.seed, 1, 99999, 90210);
    if (Number(raw.seed) !== seed) warnings.push("seed 已夹到 1–99999");
    s.meta.seed = seed;
    s.meta.duration = int(raw.duration, 120, 240, 180);
    s.economy.start = int(raw.energy, 180, 320, 240);
    s.economy.lives = int(raw.lives, 12, 30, 20);

    var curve = [];
    for (var i = 1; i <= 6; i++) curve.push(num(raw["wave" + i], 0.6, 2.2, 0.75 + i * 0.15));
    curve.sort(function (a, b) { return a - b; });
    for (var j = 1; j < 6; j++) if (curve[j] <= curve[j - 1]) curve[j] = Math.min(2.2, curve[j - 1] + 0.02);
    if (curve.join(",") !== [raw.wave1, raw.wave2, raw.wave3, raw.wave4, raw.wave5, raw.wave6].map(function (v) { return num(v, 0.6, 2.2, 0); }).join(",")) warnings.push("曲线已排序/修正为严格递增");

    var bias = [
      num(raw.pulseBias, 0.8, 1.2, 1),
      num(raw.frostBias, 0.8, 1.2, 1),
      num(raw.mortarBias, 0.8, 1.2, 1)
    ];
    s.towers.pulse.damage = Math.round(s.towers.pulse.damage * bias[0]);
    s.towers.pulse.range = Math.round(s.towers.pulse.range * (0.94 + bias[0] * 0.06));
    s.towers.frost.damage = Math.round(s.towers.frost.damage * bias[1]);
    s.towers.frost.range = Math.round(s.towers.frost.range * (0.94 + bias[1] * 0.06));
    s.towers.mortar.damage = Math.round(s.towers.mortar.damage * bias[2]);
    s.towers.mortar.range = Math.round(s.towers.mortar.range * (0.94 + bias[2] * 0.06));

    var counts = [8, 10, 8, 14, 10, 9];
    var ats = [0, 18, 36, 56, 78, 110];
    var types = [["runner"], ["runner", "swarm"], ["brute"], ["swarm"], ["runner", "brute"], ["runner", "brute"]];
    var bossWave = int(raw.bossWave, 5, 6, 6);
    types[bossWave - 1] = ["boss", "runner"];
    s.waves = [];
    for (var k = 0; k < 6; k++) {
      s.waves.push({
        at: Math.round(ats[k] * s.meta.duration / 180),
        count: int(counts[k] * (0.75 + curve[k] * 0.25), 4, 28, 8),
        types: types[k].slice(),
        hp: Math.round(curve[k] * 100) / 100,
        speed: Math.round((0.9 + (curve[k] - 1) * 0.2) * 100) / 100,
        gap: Math.round(Math.max(0.25, 0.9 - (curve[k] - 1) * 0.25) * 100) / 100
      });
    }
    s.meta.forgeSource = source;
    s.meta.forgeCurve = curve;
    s.meta.forgeBias = bias;
    s.meta.forgeWarnings = warnings;
    return { spec: s, warnings: warnings };
  }

  function extractJson(text) {
    var s = String(text || "").trim();
    s = s.replace(/^```(?:json)?/i, "").replace(/```$/i, "").trim();
    var a = s.indexOf("{");
    var b = s.lastIndexOf("}");
    if (a < 0 || b <= a) throw new Error("响应里没有 JSON 对象");
    return JSON.parse(s.slice(a, b + 1));
  }

  function ruleSpec(brief) {
    var h = 0;
    for (var i = 0; i < brief.length; i++) h = (h * 31 + brief.charCodeAt(i)) >>> 0;
    var raw = {
      title: ["RAIN CIRCUIT", "SIGNAL CORRIDOR", "NIGHT RELAY", "ECHO WARD"][h % 4],
      cn: /雨|夜/.test(brief) ? "雨夜防线" : "回声试验",
      tagline: "把 brief 变成一条能守住的走廊。",
      seed: 10000 + (h % 89999),
      lives: 18 + (h % 7),
      energy: 210 + (h % 70),
      duration: 160 + (h % 60),
      wave1: 1.0 + (h % 8) / 100,
      wave2: 1.06 + (h % 8) / 100,
      wave3: 1.12 + (h % 8) / 100,
      wave4: 1.18 + (h % 8) / 100,
      wave5: 1.24 + (h % 8) / 100,
      wave6: 1.34 + (h % 8) / 100,
      pulseBias: 1 + ((h % 9) - 4) / 100,
      frostBias: 1 + ((h % 7) - 3) / 100,
      mortarBias: 1 + ((h % 5) - 2) / 100,
      bossWave: 6
    };
    return expandScalar(raw, "RULES");
  }

  function promptFor(brief) {
    return [
      "You generate one tower-defense balance spec for PLAYSMITH.",
      "Return ONLY valid JSON, no markdown, no explanation.",
      "Exactly these keys: title, cn, tagline, seed, lives, energy, duration, wave1, wave2, wave3, wave4, wave5, wave6, pulseBias, frostBias, mortarBias, bossWave.",
      "title: 2-18 chars, uppercase English or Chinese, no punctuation.",
      "cn: 2-8 Chinese chars. tagline: one short Chinese sentence.",
      "seed: 10000-99999. lives: 12-30. energy: 180-300. duration: 120-240.",
      "wave1..wave6: six numbers from 0.6 to 2.0, strictly increasing; make the first easy and the last hard.",
      "pulseBias/frostBias/mortarBias: three numbers from 0.8 to 1.2.",
      "bossWave: 5 or 6.",
      "Choose values that fit the brief. Do not copy a template. JSON only.",
      "Brief: " + brief
    ].join("\n");
  }

  async function callLLM(brief) {
    var base = (localStorage.getItem("ps.td.base") || "http://127.0.0.1:8081/v1").replace(/\/+$/, "");
    var model = localStorage.getItem("ps.td.model") || "qwen2.5-1.5b-instruct-q4_k_m.gguf";
    var token = localStorage.getItem("ps.td.token") || "local";
    var t0 = performance.now();
    var res = await fetch(base + "/chat/completions", {
      method: "POST",
      headers: { "content-type": "application/json", "authorization": "Bearer " + token },
      body: JSON.stringify({
        model: model,
        messages: [
          { role: "system", content: "You output only valid JSON. Follow the exact keys and types. No markdown fences." },
          { role: "user", content: promptFor(brief) }
        ],
        temperature: 0.9,
        top_p: 0.95,
        max_tokens: 420,
        response_format: { type: "json_object" }
      })
    });
    if (!res.ok) throw new Error("HTTP " + res.status + " " + (await res.text()).slice(0, 120));
    var data = await res.json();
    var text = data && data.choices && data.choices[0] && data.choices[0].message && data.choices[0].message.content;
    if (!text) throw new Error("响应缺少 choices[0].message.content");
    var raw = extractJson(text);
    var out = (raw.wave1 !== undefined || raw.wave2 !== undefined) ? expandScalar(raw, "LLM") : normalize(raw, "LLM");
    out.ms = Math.round(performance.now() - t0);
    out.model = model;
    out.raw = text;
    return out;
  }

  function log(text, cls) {
    if (!state.out) return;
    state.out.innerHTML = '<span class="' + (cls || "") + '">' + text + "</span>";
  }

  function toast(text) {
    if (!state.toastEl) return;
    state.toastEl.textContent = text;
    state.toastEl.classList.add("on");
    clearTimeout(state.toastTimer);
    state.toastTimer = setTimeout(function () { state.toastEl.classList.remove("on"); }, 1500);
  }

  function setStatus(text, cls) {
    state.status = text;
    var el = $("forgeStatus");
    if (el) { el.textContent = text; el.className = "statusline " + (cls || ""); }
  }

  function renderMeta() {
    var s = state.spec;
    var title = $("levelTitle");
    if (title) title.textContent = s.meta.title;
    var cn = $("levelCn");
    if (cn) cn.textContent = s.meta.cn + " · " + s.meta.tagline;
    var meta = $("levelMeta");
    if (meta) meta.textContent = "SEED " + s.meta.seed + " · " + s.meta.duration + "s · " + s.waves.length + " WAVES · " + s.economy.start + "E / " + s.economy.lives + " LIVES";
    var src = $("sourceChip");
    if (src) { src.textContent = state.source; src.className = "src " + state.source.toLowerCase(); }
    var warn = $("warnings");
    if (warn) warn.textContent = state.warnings.length ? state.warnings.join(" · ") : "无降级项";
    var pre = $("specJson");
    if (pre) pre.textContent = JSON.stringify(s, null, 2);
  }

  function destroyGame() {
    if (state.game && state.game.destroy) state.game.destroy();
    state.game = null;
  }

  function mountGame() {
    destroyGame();
    state.saved = null;
    state.paused = false;
    var canvas = $("forgeCanvas");
    if (!canvas) return;
    state.canvas = canvas;
    state.game = global.PLAYSMITH_TD.mount(canvas, state.spec);
    state.last = performance.now();
    renderMeta();
    state.game.render();
    updateHud();
  }

  function updateHud() {
    if (!state.game) return;
    var st = state.game.stats();
    var el = $("hud");
    if (el) el.textContent = "LIVES " + Math.floor(st.lives) + " · ENERGY " + Math.floor(st.energy) + " · WAVE " + st.wave + "/" + st.waves + " · T " + st.t.toFixed(1) + "s";
  }

  function loop(now) {
    if (state.game) {
      var dt = Math.min(0.05, (now - state.last) / 1000);
      state.last = now;
      if (!state.paused) state.game.step(dt);
      state.game.render();
      updateHud();
    }
    requestAnimationFrame(loop);
  }

  function apply(out, sourceLabel) {
    state.spec = out.spec;
    state.source = sourceLabel;
    state.warnings = out.warnings || [];
    state.raw = out.raw || "";
    state.ms = out.ms || 0;
    global.__TD_FORGE_LAST = { raw: state.raw, warnings: state.warnings.slice(), source: sourceLabel, ms: state.ms };
    mountGame();
  }

  async function onLLM() {
    var brief = str($("brief").value, 600);
    if (brief.length < 8) { log("brief 太短：至少写 8 个字。", "bad"); toast("brief 太短"); return; }
    var btn = $("llmBtn");
    btn.disabled = true;
    setStatus("LLM 生成中 · 1.5B · 10–30s", "busy");
    log("请求本地 OpenAI 兼容端点 · " + (localStorage.getItem("ps.td.base") || "http://127.0.0.1:8081/v1") + "\n模型只提出参数，编译器负责校验/夹取；失败会回退规则，不会把坏 spec 塞进游戏。");
    try {
      var out = await callLLM(brief);
      apply(out, "LLM");
      setStatus("LLM 成功 · " + out.ms + "ms · " + out.model, "good");
      log("LLM 成功 · <b>" + out.ms + "ms</b> · source=LLM\n" +
        "title " + state.spec.meta.title + " · seed " + state.spec.meta.seed + " · " + state.spec.waves.length + " waves\n" +
        (state.warnings.length ? "降级：" + state.warnings.join(" · ") : "校验：无降级项") +
        "\n原始响应 " + state.raw.length + " 字符 · 已保存在页面内（未上传）", "good");
      toast("LLM 生成 · " + out.ms + "ms");
    } catch (err) {
      var fb = ruleSpec(brief);
      fb.warnings = ["LLM 失败：" + String(err.message || err).slice(0, 80)].concat(fb.warnings);
      apply(fb, "FALLBACK");
      setStatus("FALLBACK · " + String(err.message || err).slice(0, 60), "bad");
      log("LLM 失败，已回退规则生成：<b>" + String(err.message || err) + "</b>\n规则 spec 仍可玩；不把 fallback 说成 AI 成功。", "bad");
      toast("FALLBACK · 规则生成");
    } finally {
      btn.disabled = false;
    }
  }

  function onRules() {
    var brief = str($("brief").value, 600);
    if (brief.length < 8) { log("brief 太短：至少写 8 个字。", "bad"); return; }
    var out = ruleSpec(brief);
    apply(out, "RULES");
    setStatus("RULES · 确定性规则生成", "rules");
    log("规则生成 · seed " + state.spec.meta.seed + " · " + state.spec.waves.length + " waves\n这是确定性 fallback，不是 AI 生成。", "good");
    toast("RULES · 规则生成");
  }

  function autoBuild(g) {
    var plan = [["pulse", 3, 2], ["frost", 5, 2], ["mortar", 8, 4], ["pulse", 9, 4]];
    var n = 0;
    for (var i = 0; i < plan.length; i++) {
      if (g.build(plan[i][0], plan[i][1], plan[i][2])) n++;
    }
    return n;
  }

  function onDemo() {
    if (!state.game) return;
    var n = autoBuild(state.game);
    log("自动布防：放置 <b>" + n + "</b> 座塔 · 剩余能量 <b>" + state.game.stats().energy + "</b>。", "good");
    toast("自动布防 · " + n + " towers");
  }

  function onSelftest() {
    if (!state.game) return;
    var t0 = performance.now();
    var g = global.PLAYSMITH_TD.mount(null, state.spec, { headless: true });
    var n = autoBuild(g);
    for (var i = 0; i < 1800; i++) g.step(1 / 60);
    var h1 = g.hash();
    var s1 = g.snapshot();
    for (var j = 0; j < 600; j++) g.step(1 / 60);
    var h2 = g.hash();
    g.restore(s1);
    for (var k = 0; k < 600; k++) g.step(1 / 60);
    var h3 = g.hash();
    var finite = isFinite(g.state.t) && isFinite(g.state.lives) && isFinite(g.state.energy) &&
      g.state.towers.every(function (t) { return isFinite(t.x) && isFinite(t.y); }) &&
      g.state.enemies.every(function (e) { return isFinite(e.x) && isFinite(e.y) && isFinite(e.hp); });
    var st = g.stats();
    var ok = h2 === h3 && finite && st.kills > 0 && n > 0;
    global.__TD_FORGE_SELFTEST = {
      ok: ok, source: state.source, title: state.spec.meta.title, seed: state.spec.meta.seed,
      h1: h1, h2: h2, h3: h3, finite: finite, kills: st.kills, leaks: st.leaks,
      towers: st.towers, t: st.t, ms: Math.round(performance.now() - t0)
    };
    log((ok ? "SELF-TEST PASS\n" : "SELF-TEST FAIL\n") +
      "  1800 steps · hash " + h1 +
      "\n  +600 · hash " + h2 +
      "\n  restore +600 · hash " + h3 +
      "\n  deterministic " + (h2 === h3 ? "YES" : "NO") + " · finite " + (finite ? "YES" : "NO") +
      " · kills " + st.kills + " · towers " + st.towers +
      "\n  " + Math.round(performance.now() - t0) + "ms · window.__TD_FORGE_SELFTEST 已写入", ok ? "good" : "bad");
    g.destroy();
  }

  function onPlay() {
    try {
      localStorage.setItem("ps.td.custom", JSON.stringify(state.spec));
      localStorage.setItem("ps.td.customSource", state.source);
    } catch (err) {
      log("无法写入 localStorage：" + err.message, "bad");
      return;
    }
    var url = "index.html?custom=1";
    window.open(url, "_blank");
    log("已把当前 spec 写入 localStorage，打开 <b>index.html?custom=1</b>；主工作台没有改。", "good");
    toast("打开生成关卡的完整工作台");
  }

  function bind() {
    state.canvas = $("forgeCanvas");
    state.out = $("out");
    state.toastEl = $("toast");
    $("llmBtn").addEventListener("click", onLLM);
    $("rulesBtn").addEventListener("click", onRules);
    $("demoBtn").addEventListener("click", onDemo);
    $("testBtn").addEventListener("click", onSelftest);
    $("playBtn").addEventListener("click", onPlay);
    $("baseInput").value = localStorage.getItem("ps.td.base") || "http://127.0.0.1:8081/v1";
    $("baseInput").addEventListener("change", function () {
      localStorage.setItem("ps.td.base", str(this.value, 160) || "http://127.0.0.1:8081/v1");
      log("端点已改为 <b>" + localStorage.getItem("ps.td.base") + "</b>（只存在本机浏览器）");
    });
    mountGame();
    requestAnimationFrame(loop);
    setStatus("READY · 默认样例", "rules");
    log("先写 brief，再点「LLM 生成」。本地端点：" + $("baseInput").value + "\nLLM 失败会自动回退规则；FALLBACK 不会冒充 AI。");
  }

  global.TD_FORGE_TEST = { normalize: normalize, expandScalar: expandScalar, ruleSpec: ruleSpec, extractJson: extractJson, promptFor: promptFor };
  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", bind);
  else bind();
})(window);
