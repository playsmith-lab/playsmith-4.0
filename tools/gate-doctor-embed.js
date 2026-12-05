/* PLAYSMITH v4.0 — Gate Doctor visible in the main workbench.
   This is an advisor: it reads the 10 rendered checks and proposes one
   single-variable next step. It never writes the spec or claims a fix.
   v4.0 also links the separate tower-defense experiment. */
(function () {
  "use strict";

  var RULES = [
    { test: /schema|规格|编译/i, step: "先看 spec 的字段/枚举是否被编译器接受；用默认 spec 复跑一次，确认问题在输入还是编译器。" },
    { test: /执行|试玩/i, step: "先看 trace 里失败的那一局和 console error；不要先调数值，先排除运行时异常。" },
    { test: /死锁|超时/i, step: "把最后一波的 count 或敌人 speed 单独降一档，复跑 9 局；仍不过就回滚，别同时改两个变量。" },
    { test: /复现|种子|hash/i, step: "这不是数值问题，不要生成补丁；固定 seed 重跑，先修随机源、时间依赖或未初始化状态。" },
    { test: /老手|难度带/i, step: "读老手存活秒数：低于目标带下限就降敌人 dmg/数量；高于上限就加压力。一次只动一个变量。" },
    { test: /新手/i, step: "新手存活过短：先降第一波密度或敌人伤害；过长：加第一波压力。只动一个变量，再复跑。" },
    { test: /人格|差异/i, step: "三画像差异 <8s：先检查敌人数值是否把新手和老手压成同一条曲线；优先调 speed 或 dmg。" },
    { test: /击杀|拖沓/i, step: "平均命中/击杀 >6：降敌人 HP 或提高玩家伤害；只改一个，再复跑 9 局。" },
    { test: /成长|等级/i, step: "老手等级 <5：提高敌人 xp 或增加波次；不要同时改伤害，否则无法归因。" },
    { test: /爆发|秒/i, step: "1 秒掉血过高：降敌人 dmg 或最后一波 count；先保单变量，再复跑。" }
  ];

  function esc(value) {
    return String(value == null ? "" : value).replace(/[&<>"']/g, function (ch) {
      return { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[ch];
    });
  }

  function readChecks() {
    return Array.prototype.slice.call(document.querySelectorAll("#checkList .check")).map(function (el, index) {
      var clone = el.cloneNode(true);
      var detailEl = clone.querySelector(".cd");
      var detail = detailEl ? detailEl.textContent.trim() : "";
      if (detailEl) detailEl.remove();
      return {
        index: index + 1,
        pass: el.classList.contains("pass"),
        label: clone.textContent.trim().replace(/^[✓!]\s*/, ""),
        detail: detail
      };
    });
  }

  function readScore() {
    var text = (document.querySelector("#evScore") || {}).textContent || "";
    var match = text.match(/\d+(?:\.\d+)?/);
    return match ? match[0] : "—";
  }

  function adviceFor(check) {
    for (var i = 0; i < RULES.length; i++) {
      if (RULES[i].test.test(check.label + " " + check.detail)) return RULES[i].step;
    }
    return "先看这一项的 detail 和 trace，确认失败发生在哪一局；只改一个允许字段，再复跑 9 局。";
  }

  function buildMarkdown(checks, score) {
    var failed = checks.filter(function (c) { return !c.pass; });
    var lines = [
      "# PLAYSMITH · Gate Doctor",
      "",
      "- score: **" + score + "/100**",
      "- checks: **" + (checks.length - failed.length) + "/" + checks.length + "**",
      "- 生成时间: " + new Date().toISOString(),
      "",
      "## 红项"
    ];
    if (!failed.length) {
      lines.push("", "无。10/10 通过。");
    } else {
      failed.forEach(function (c) {
        lines.push("", "### " + c.index + ". " + c.label, "", "- detail: " + (c.detail || "—"), "- 下一步: " + adviceFor(c));
      });
    }
    lines.push(
      "",
      "## 边界",
      "",
      "- Gate Doctor 是 advisor，不自动改 spec，也不保证过闸。",
      "- 一次只动一个变量；改完必须复跑 9–45 局并重新看 10 项。",
      "- 10/10 只证明“不至于没法玩”，不证明“好玩”；真人试玩不在闸门里。",
      ""
    );
    return lines.join("\n");
  }

  function mount() {
    var list = document.querySelector("#checkList");
    if (!list || document.querySelector("#psGateDoctorBtn")) return;

    var style = document.createElement("style");
    style.textContent =
      ".ps-doctor-bar{display:flex;align-items:center;justify-content:space-between;gap:12px;flex-wrap:wrap;margin-top:14px;padding:11px 13px;border:2px solid var(--ink,#0A0A0A);background:var(--paper,#F4EFE1);box-shadow:4px 4px 0 var(--ink,#0A0A0A)}" +
      ".ps-doctor-copy{display:flex;flex-direction:column;gap:3px;min-width:0}" +
      ".ps-doctor-copy b{font:900 9px/1.2 var(--mono,ui-monospace,monospace);letter-spacing:.16em;text-transform:uppercase}" +
      ".ps-doctor-copy span{font:600 11px/1.4 var(--mono,ui-monospace,monospace);color:#5b5548}" +
      ".ps-doctor-actions{display:flex;align-items:center;justify-content:flex-end;gap:8px;flex-wrap:wrap}" +
      ".ps-doctor-bar .btn{flex:0 0 auto}" +
      ".ps-doctor-dialog{width:min(780px,calc(100vw - 28px));max-height:86vh;padding:0;border:3px solid var(--ink,#0A0A0A);background:var(--paper,#F4EFE1);box-shadow:10px 10px 0 var(--ink,#0A0A0A);color:var(--ink,#0A0A0A)}" +
      ".ps-doctor-dialog::backdrop{background:rgba(10,10,10,.58)}" +
      ".ps-doctor-head{display:flex;align-items:flex-start;justify-content:space-between;gap:12px;padding:16px 18px 13px;border-bottom:3px solid var(--ink,#0A0A0A);background:var(--violet,#C9B8FF)}" +
      ".ps-doctor-head h3{margin:0;font:900 16px/1.15 var(--sans,system-ui,sans-serif);letter-spacing:-.02em}" +
      ".ps-doctor-head p{margin:5px 0 0;font:600 10px/1.45 var(--mono,ui-monospace,monospace);color:#3b3548}" +
      ".ps-doctor-close{width:30px;height:30px;border:2px solid var(--ink,#0A0A0A);background:var(--paper,#F4EFE1);font:900 16px/1 var(--mono,monospace);cursor:pointer}" +
      ".ps-doctor-body{padding:16px 18px;overflow:auto;max-height:calc(86vh - 150px)}" +
      ".ps-doctor-summary{display:flex;align-items:baseline;gap:10px;flex-wrap:wrap;margin-bottom:14px;padding:11px 13px;border:2px solid var(--ink,#0A0A0A);background:#fff}" +
      ".ps-doctor-summary b{font:900 30px/1 var(--mono,monospace)}" +
      ".ps-doctor-summary span{font:700 10px/1.4 var(--mono,monospace);color:#5b5548}" +
      ".ps-doctor-list{display:grid;gap:10px}" +
      ".ps-dx{padding:11px 13px;border:2px solid var(--ink,#0A0A0A);background:#fff}" +
      ".ps-dx.bad{border-left:8px solid var(--red,#FF4B3E)}" +
      ".ps-dx.good{border-left:8px solid #1F8A4C}" +
      ".ps-dx h4{margin:0 0 4px;font:900 12px/1.3 var(--sans,system-ui,sans-serif)}" +
      ".ps-dx p{margin:4px 0 0;font:500 11px/1.5 var(--mono,ui-monospace,monospace);color:#4b453a}" +
      ".ps-dx .ps-dx-step{color:#0A0A0A;font-weight:700}" +
      ".ps-doctor-note{margin:14px 0 0;padding:10px 12px;border:2px dashed var(--ink,#0A0A0A);font:600 10.5px/1.55 var(--mono,ui-monospace,monospace);color:#4b453a}" +
      ".ps-doctor-frame{display:none}" +
      ".ps-doctor-frame.on{display:block}" +
      ".ps-doctor-frame-bar{display:flex;align-items:center;justify-content:space-between;gap:8px;flex-wrap:wrap;margin:0 0 8px;padding:8px 10px;border:2px solid var(--ink,#0A0A0A);background:var(--acid,#D8FF3E)}" +
      ".ps-doctor-frame-bar b{font:900 11px/1.2 var(--mono,monospace);letter-spacing:.04em}" +
      ".ps-doctor-frame-bar span{font:600 9.5px/1.3 var(--mono,monospace);color:#3d3a26}" +
      ".ps-doctor-frame iframe{display:block;width:100%;height:min(58vh,560px);border:2px solid var(--ink,#0A0A0A);background:#fff}" +
      ".ps-doctor-foot{display:flex;align-items:center;gap:8px;flex-wrap:wrap;padding:12px 18px 16px;border-top:2px solid var(--ink,#0A0A0A)}" +
      ".ps-doctor-foot .ps-grow{flex:1 1 auto}" +
      "@media(max-width:560px){.ps-doctor-bar{align-items:flex-start}.ps-doctor-dialog{width:calc(100vw - 16px);max-height:92vh}.ps-doctor-body{max-height:calc(92vh - 150px)}.ps-doctor-head{padding:13px 14px}.ps-doctor-body{padding:13px 14px}.ps-doctor-foot{padding:10px 14px 14px}}" +
      "@media(max-width:560px){.ps-doctor-frame iframe{height:min(38vh,340px)}}";
    document.head.appendChild(style);

    var bar = document.createElement("div");
    bar.className = "ps-doctor-bar";
    bar.innerHTML =
      '<div class="ps-doctor-copy"><b>Gate Doctor</b><span id="psDoctorHint">读取闸门结果…</span></div>' +
      '<div class="ps-doctor-actions"><a class="btn btn-line btn-xs" id="psSecondGenre" href="./examples/echo-defense/index.html" target="_blank" rel="noopener">第二品类实验 →</a><button class="btn btn-acid btn-xs" id="psGateDoctorBtn" type="button">闸门急诊 →</button></div>';
    list.insertAdjacentElement("afterend", bar);

    var dlg = document.createElement("dialog");
    dlg.id = "psGateDoctorDlg";
    dlg.className = "ps-doctor-dialog";
    dlg.setAttribute("aria-labelledby", "psDoctorTitle");
    dlg.innerHTML =
      '<div class="ps-doctor-head"><div><h3 id="psDoctorTitle">GATE DOCTOR / 闸门急诊</h3><p>读 10 项结果 → 指出红项 → 只给单变量下一步。不自动改 spec。</p></div><button class="ps-doctor-close" type="button" data-ps-close aria-label="关闭">×</button></div>' +
      '<div class="ps-doctor-body"><div id="psDoctorCurrent"><div class="ps-doctor-summary" id="psDoctorSummary"></div><div class="ps-doctor-list" id="psDoctorList"></div><p class="ps-doctor-note">边界：这是 advisor，不是自动修复器；10/10 只证明“不至于没法玩”，不证明“好玩”。真人试玩与趣味性不在闸门里。</p></div><div class="ps-doctor-frame" id="psDoctorFrame"><div class="ps-doctor-frame-bar"><b>REAL TRACE · 62/100</b><span>真实 trace-fail.json · 不是当前对局</span><button class="btn btn-line btn-xs" id="psDoctorBack" type="button">返回当前诊断</button></div><iframe id="psDoctorIframe" title="Gate Doctor 真实失败 trace" loading="lazy"></iframe></div></div>' +
      '<div class="ps-doctor-foot"><button class="btn btn-line btn-xs" id="psDoctorCopy" type="button">复制诊断</button><button class="btn btn-line btn-xs" id="psDoctorDownload" type="button">下载 .md</button><button class="btn btn-line btn-xs" id="psDoctorReal" type="button">真实失败样例</button><span class="ps-grow"></span><a class="mono" href="./examples/gate-doctor/index.html" target="_blank" rel="noopener">完整 Gate Doctor ↗</a><button class="btn btn-acid btn-xs" type="button" data-ps-close>关闭</button></div>';
    document.body.appendChild(dlg);

    var btn = bar.querySelector("#psGateDoctorBtn");
    var hint = bar.querySelector("#psDoctorHint");
    var summary = dlg.querySelector("#psDoctorSummary");
    var listEl = dlg.querySelector("#psDoctorList");
    var currentView = dlg.querySelector("#psDoctorCurrent");
    var realView = dlg.querySelector("#psDoctorFrame");
    var realFrame = dlg.querySelector("#psDoctorIframe");
    var lastMarkdown = "";

    function showCurrent() {
      realView.classList.remove("on");
      currentView.style.display = "";
    }
    function showReal() {
      if (!realFrame.getAttribute("src")) {
        realFrame.src = "./examples/gate-doctor/index.html#fail";
      }
      currentView.style.display = "none";
      realView.classList.add("on");
    }

    function render() {
      var checks = readChecks();
      var score = readScore();
      var failed = checks.filter(function (c) { return !c.pass; });
      if (!checks.length) {
        hint.textContent = "等待试玩结果";
        summary.innerHTML = "<b>—</b><span>还没有 10 项结果；先点「重新铸造」。</span>";
        listEl.innerHTML = '<div class="ps-dx bad"><h4>没有可诊断的闸门</h4><p>先跑一次首铸；Gate Doctor 只读当前页面的 10 项结果。</p></div>';
        lastMarkdown = buildMarkdown([], "—");
        return;
      }
      hint.textContent = failed.length
        ? failed.length + " 项红 · 先修再交"
        : "10/10 绿 · 仍需真人试玩";
      summary.innerHTML = "<b>" + esc(score) + "</b><span>/100 · " + (checks.length - failed.length) + "/" + checks.length + " 通过 · " + (failed.length ? "STOP & FIX" : "SHIP 候选") + "</span>";
      if (!failed.length) {
        listEl.innerHTML = '<div class="ps-dx good"><h4>10/10 全绿</h4><p>没有红项。下一步不是继续调数值，而是找 3 个真人试玩，记录“什么时候无聊、什么时候看不懂”。</p></div>';
      } else {
        listEl.innerHTML = failed.map(function (c) {
          return '<div class="ps-dx bad"><h4>' + c.index + ". " + esc(c.label) + '</h4><p>' + esc(c.detail || "—") + '</p><p class="ps-dx-step">下一步：' + esc(adviceFor(c)) + "</p></div>";
        }).join("");
      }
      lastMarkdown = buildMarkdown(checks, score);
    }

    function open() {
      showCurrent();
      render();
      if (typeof dlg.showModal === "function") dlg.showModal();
      else dlg.setAttribute("open", "");
    }

    btn.addEventListener("click", open);
    Array.prototype.forEach.call(dlg.querySelectorAll("[data-ps-close]"), function (el) {
      el.addEventListener("click", function () { dlg.close(); });
    });
    dlg.addEventListener("click", function (event) {
      if (event.target === dlg) dlg.close();
    });

    dlg.querySelector("#psDoctorCopy").addEventListener("click", function () {
      var text = lastMarkdown || buildMarkdown(readChecks(), readScore());
      var done = function () {
        var b = dlg.querySelector("#psDoctorCopy");
        var old = b.textContent;
        b.textContent = "已复制 ✓";
        setTimeout(function () { b.textContent = old; }, 1500);
      };
      if (navigator.clipboard && navigator.clipboard.writeText) {
        navigator.clipboard.writeText(text).then(done).catch(function () {});
      } else {
        var ta = document.createElement("textarea");
        ta.value = text; ta.style.position = "fixed"; ta.style.opacity = "0";
        document.body.appendChild(ta); ta.select();
        try { document.execCommand("copy"); done(); } catch (e) {}
        document.body.removeChild(ta);
      }
    });

    dlg.querySelector("#psDoctorDownload").addEventListener("click", function () {
      var text = lastMarkdown || buildMarkdown(readChecks(), readScore());
      var a = document.createElement("a");
      a.href = URL.createObjectURL(new Blob([text], { type: "text/markdown;charset=utf-8" }));
      a.download = "playsmith-gate-doctor.md";
      a.click();
      setTimeout(function () { URL.revokeObjectURL(a.href); }, 4000);
    });

    dlg.querySelector("#psDoctorReal").addEventListener("click", showReal);
    dlg.querySelector("#psDoctorBack").addEventListener("click", showCurrent);

    // Update the hint whenever the workbench re-renders the 10 checks.
    var observer = new MutationObserver(function () { render(); });
    observer.observe(list, { childList: true, subtree: true });
    render();
  }

  if (document.readyState === "loading") document.addEventListener("DOMContentLoaded", mount);
  else mount();
})();
