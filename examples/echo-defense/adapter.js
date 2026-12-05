/*
 * PLAYSMITH · ECHO DEFENSE · v4.0
 *
 * A second-genre experiment on the same five-function contract:
 *
 *   const game = PLAYSMITH_TD.mount(canvas, spec)
 *   game.step(dt)        // fixed-step, deterministic
 *   game.render()        // draws only, never mutates
 *   const s = game.snapshot()
 *   game.restore(s)
 *
 * This is a lane/path tower defense, not the arena runtime. It exists to test
 * one honest claim: the five-function surface is not welded to one genre.
 * No modules, no build step; it opens from file://.
 */
(function (global) {
  "use strict";

  var DT = 1 / 60;
  var TAU = Math.PI * 2;

  function num(v, lo, hi, d) {
    v = Number(v);
    if (!isFinite(v)) return d;
    return Math.max(lo, Math.min(hi, v));
  }

  function clone(v) {
    return JSON.parse(JSON.stringify(v));
  }

  function normalize(spec) {
    spec = spec || {};
    var s = clone(spec);
    s.meta = s.meta || {};
    s.meta.grid = s.meta.grid || {};
    s.meta.grid.cols = Math.floor(num(s.meta.grid.cols, 6, 24, 12));
    s.meta.grid.rows = Math.floor(num(s.meta.grid.rows, 4, 14, 7));
    s.meta.grid.cell = num(s.meta.grid.cell, 32, 120, 64);
    s.meta.grid.ox = num(s.meta.grid.ox, 0, 400, 96);
    s.meta.grid.oy = num(s.meta.grid.oy, 0, 400, 46);
    s.meta.duration = num(s.meta.duration, 30, 900, 180);
    s.meta.palette = s.meta.palette || "neon";

    var path = Array.isArray(s.meta.path) ? s.meta.path : [];
    s.meta.path = path
      .filter(function (p) { return Array.isArray(p) && p.length >= 2 && isFinite(Number(p[0])) && isFinite(Number(p[1])); })
      .map(function (p) { return [Number(p[0]), Number(p[1])]; });
    if (s.meta.path.length < 2) s.meta.path = [[-1, 3], [3, 3], [3, 1], [9, 1], [9, 5], [12, 5]];

    s.economy = s.economy || {};
    s.economy.start = Math.floor(num(s.economy.start, 0, 2000, 240));
    s.economy.lives = Math.floor(num(s.economy.lives, 1, 100, 20));

    s.towers = s.towers || {};
    var towerIds = Object.keys(s.towers);
    if (!towerIds.length) s.towers.pulse = { cost: 35, range: 118, damage: 14, rate: 1.8 };
    for (var t = 0; t < Object.keys(s.towers).length; t++) {
      var tid = Object.keys(s.towers)[t];
      var tw = s.towers[tid];
      tw.cost = Math.floor(num(tw.cost, 1, 500, 35));
      tw.range = num(tw.range, 30, 400, 110);
      tw.damage = num(tw.damage, 1, 200, 12);
      tw.rate = num(tw.rate, 0.1, 10, 1.2);
      tw.slow = num(tw.slow, 0, 0.95, 0);
      tw.slowTime = num(tw.slowTime, 0, 5, 0);
      tw.splash = num(tw.splash, 0, 200, 0);
      tw.color = tw.color || "#5ef2ff";
    }

    s.enemies = s.enemies || {};
    var enemyIds = Object.keys(s.enemies);
    if (!enemyIds.length) s.enemies.runner = { hp: 28, speed: 58, radius: 8, reward: 6, damage: 1 };
    for (var e = 0; e < Object.keys(s.enemies).length; e++) {
      var eid = Object.keys(s.enemies)[e];
      var en = s.enemies[eid];
      en.hp = num(en.hp, 1, 5000, 30);
      en.speed = num(en.speed, 5, 260, 58);
      en.radius = num(en.radius, 4, 40, 8);
      en.reward = Math.floor(num(en.reward, 0, 500, 5));
      en.damage = Math.floor(num(en.damage, 0, 100, 1));
      en.color = en.color || "#ff4d9d";
    }

    s.waves = Array.isArray(s.waves) ? s.waves : [];
    if (!s.waves.length) s.waves.push({ at: 0, count: 8, types: [Object.keys(s.enemies)[0]], hp: 1, speed: 1, gap: 0.8 });
    for (var w = 0; w < s.waves.length; w++) {
      var wave = s.waves[w];
      wave.at = num(wave.at, 0, s.meta.duration, 0);
      wave.count = Math.floor(num(wave.count, 1, 120, 8));
      wave.hp = num(wave.hp, 0.3, 6, 1);
      wave.speed = num(wave.speed, 0.3, 4, 1);
      wave.gap = num(wave.gap, 0.05, 8, 0.8);
      wave.types = Array.isArray(wave.types) && wave.types.length ? wave.types.filter(function (id) { return s.enemies[id]; }) : [Object.keys(s.enemies)[0]];
      if (!wave.types.length) wave.types = [Object.keys(s.enemies)[0]];
    }
    return s;
  }

  function hashString(str) {
    var h = 2166136261;
    for (var i = 0; i < str.length; i++) {
      h ^= str.charCodeAt(i);
      h = Math.imul(h, 16777619);
    }
    return ("00000000" + (h >>> 0).toString(16)).slice(-8);
  }

  function mount(canvas, spec, opts) {
    opts = opts || {};
    var S = normalize(spec);
    var W = opts.width || 960;
    var H = opts.height || 540;
    var ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (canvas) {
      canvas.width = W;
      canvas.height = H;
    }

    var G = S.meta.grid;
    var path = S.meta.path;
    var segments = [];
    var totalLen = 0;
    for (var p = 1; p < path.length; p++) {
      var x1 = G.ox + (path[p - 1][0] + 0.5) * G.cell;
      var y1 = G.oy + (path[p - 1][1] + 0.5) * G.cell;
      var x2 = G.ox + (path[p][0] + 0.5) * G.cell;
      var y2 = G.oy + (path[p][1] + 0.5) * G.cell;
      var len = Math.hypot(x2 - x1, y2 - y1);
      segments.push({ x1: x1, y1: y1, x2: x2, y2: y2, len: len, at: totalLen });
      totalLen += len;
    }

    var pathCells = {};
    for (var q = 1; q < path.length; q++) {
      var ax = path[q - 1][0], ay = path[q - 1][1];
      var bx = path[q][0], by = path[q][1];
      var steps = Math.max(Math.abs(bx - ax), Math.abs(by - ay));
      for (var k = 0; k <= steps; k++) {
        var cx = Math.round(ax + ((bx - ax) * k) / (steps || 1));
        var cy = Math.round(ay + ((by - ay) * k) / (steps || 1));
        pathCells[cx + "," + cy] = true;
      }
    }

    function center(col, row) {
      return { x: G.ox + (col + 0.5) * G.cell, y: G.oy + (row + 0.5) * G.cell };
    }

    function posAt(d) {
      if (d <= 0) return { x: segments[0].x1, y: segments[0].y1 };
      for (var i = 0; i < segments.length; i++) {
        var sg = segments[i];
        if (d <= sg.at + sg.len || i === segments.length - 1) {
          var r = Math.max(0, Math.min(1, (d - sg.at) / sg.len));
          return { x: sg.x1 + (sg.x2 - sg.x1) * r, y: sg.y1 + (sg.y2 - sg.y1) * r };
        }
      }
      var last = segments[segments.length - 1];
      return { x: last.x2, y: last.y2 };
    }

    var COLORS = {
      neon: { bg: "#060811", grid: "#141c30", path: "#0e2430", pathLine: "#1d5564", ink: "#e8f7ff", dim: "#7e91aa", acc: "#5ef2ff", danger: "#ff4d6d", good: "#37e6a4" },
      ember: { bg: "#120807", grid: "#2a120d", path: "#2b1710", pathLine: "#6b3320", ink: "#ffe9d6", dim: "#b08b78", acc: "#ffce73", danger: "#ff5a36", good: "#ffd166" },
      mono: { bg: "#080808", grid: "#1e1e1e", path: "#161616", pathLine: "#3f3f3f", ink: "#f2f2f2", dim: "#8f8f8f", acc: "#ffffff", danger: "#d0d0d0", good: "#bfbfbf" }
    };
    var C = COLORS[S.meta.palette] || COLORS.neon;

    var g = {
      W: W, H: H, spec: S, status: "running", reason: "", t: 0, acc: 0, frames: 0,
      lives: S.economy.lives, energy: S.economy.start, kills: 0, leaks: 0, damage: 0,
      towers: [], enemies: [], mortars: [], beams: [], spawnQueue: [], spawnIndex: 0,
      selected: Object.keys(S.towers)[0] || "pulse", paused: false, hover: null,
      totalWaves: S.waves.length
    };

    function makeQueue() {
      var queue = [];
      for (var wi = 0; wi < S.waves.length; wi++) {
        var w = S.waves[wi];
        for (var j = 0; j < w.count; j++) {
          queue.push({
            at: w.at + j * w.gap,
            type: w.types[j % w.types.length],
            hp: w.hp,
            speed: w.speed,
            wave: wi
          });
        }
      }
      queue.sort(function (a, b) { return a.at - b.at; });
      return queue;
    }

    function reset() {
      g.status = "running";
      g.reason = "";
      g.t = 0;
      g.acc = 0;
      g.frames = 0;
      g.lives = S.economy.lives;
      g.energy = S.economy.start;
      g.kills = 0;
      g.leaks = 0;
      g.damage = 0;
      g.towers = [];
      g.enemies = [];
      g.mortars = [];
      g.beams = [];
      g.spawnQueue = makeQueue();
      g.spawnIndex = 0;
      g.paused = false;
    }

    function towerAt(col, row) {
      for (var i = 0; i < g.towers.length; i++) {
        if (g.towers[i].col === col && g.towers[i].row === row) return g.towers[i];
      }
      return null;
    }

    function build(type, col, row) {
      if (!S.towers[type]) return null;
      col = Math.round(Number(col));
      row = Math.round(Number(row));
      if (!isFinite(col) || !isFinite(row)) return null;
      if (col < 0 || row < 0 || col >= G.cols || row >= G.rows) return null;
      if (pathCells[col + "," + row]) return null;
      if (towerAt(col, row)) return null;
      var def = S.towers[type];
      if (g.energy < def.cost) return null;
      g.energy -= def.cost;
      var c = center(col, row);
      var tower = {
        type: type, col: col, row: row, x: c.x, y: c.y, cd: 0, angle: -Math.PI / 2,
        range: def.range, damage: def.damage, rate: def.rate, splash: def.splash
      };
      g.towers.push(tower);
      return tower;
    }

    function spawn(item) {
      var def = S.enemies[item.type];
      if (!def) return;
      g.enemies.push({
        type: item.type, d: 0, x: segments[0].x1, y: segments[0].y1,
        hp: def.hp * item.hp, maxHp: def.hp * item.hp, speed: def.speed * item.speed,
        radius: def.radius, reward: def.reward, damage: def.damage, color: def.color,
        slow: 0, slowTime: 0, dead: false, boss: !!def.boss
      });
    }

    function hurt(enemy, amount, source) {
      if (enemy.dead) return;
      enemy.hp -= amount;
      g.damage += amount;
      if (enemy.hp <= 0) {
        enemy.dead = true;
        g.kills++;
        g.energy += enemy.reward;
        if (source === "mortar") g.beams.push({ x1: enemy.x, y1: enemy.y, x2: enemy.x, y2: enemy.y, life: 0.16, color: "#ffb347", burst: true });
      }
    }

    function pickTarget(tower) {
      var best = null;
      var bestD = -1;
      var r2 = tower.range * tower.range;
      for (var i = 0; i < g.enemies.length; i++) {
        var e = g.enemies[i];
        if (e.dead) continue;
        var dx = e.x - tower.x;
        var dy = e.y - tower.y;
        if (dx * dx + dy * dy <= r2 && e.d > bestD) {
          bestD = e.d;
          best = e;
        }
      }
      return best;
    }

    function tick(dt) {
      if (g.status !== "running") return;
      g.t += dt;
      g.frames++;

      while (g.spawnIndex < g.spawnQueue.length && g.t >= g.spawnQueue[g.spawnIndex].at) {
        spawn(g.spawnQueue[g.spawnIndex]);
        g.spawnIndex++;
      }

      for (var i = 0; i < g.enemies.length; i++) {
        var e = g.enemies[i];
        if (e.dead) continue;
        if (e.slowTime > 0) {
          e.slowTime -= dt;
          if (e.slowTime < 0) e.slowTime = 0;
        }
        var speed = e.speed * (e.slowTime > 0 ? 1 - e.slow : 1);
        e.d += speed * dt;
        if (e.d >= totalLen) {
          e.dead = true;
          g.lives -= e.damage;
          g.leaks++;
          continue;
        }
        var pos = posAt(e.d);
        e.x = pos.x;
        e.y = pos.y;
      }

      for (var ti = 0; ti < g.towers.length; ti++) {
        var tower = g.towers[ti];
        tower.cd -= dt;
        if (tower.cd > 0) continue;
        var target = pickTarget(tower);
        if (!target) continue;
        tower.angle = Math.atan2(target.y - tower.y, target.x - tower.x);
        tower.cd = 1 / tower.rate;
        if (tower.splash > 0) {
          g.mortars.push({
            x: tower.x, y: tower.y, tx: target.x, ty: target.y, speed: 280,
            damage: tower.damage, splash: tower.splash, life: 3
          });
        } else {
          hurt(target, tower.damage, "beam");
          if (tower.type === "frost" || (S.towers[tower.type] && S.towers[tower.type].slow > 0)) {
            target.slow = S.towers[tower.type].slow;
            target.slowTime = S.towers[tower.type].slowTime;
          }
          g.beams.push({ x1: tower.x, y1: tower.y, x2: target.x, y2: target.y, life: 0.09, color: S.towers[tower.type].color });
        }
      }

      for (var mi = g.mortars.length - 1; mi >= 0; mi--) {
        var m = g.mortars[mi];
        var dx = m.tx - m.x;
        var dy = m.ty - m.y;
        var dist = Math.hypot(dx, dy);
        if (dist <= m.speed * dt || dist < 1) {
          for (var ei = 0; ei < g.enemies.length; ei++) {
            var en = g.enemies[ei];
            if (en.dead) continue;
            if (Math.hypot(en.x - m.tx, en.y - m.ty) <= m.splash + en.radius) hurt(en, m.damage, "mortar");
          }
          g.mortars.splice(mi, 1);
          continue;
        }
        m.x += (dx / dist) * m.speed * dt;
        m.y += (dy / dist) * m.speed * dt;
      }

      for (var bi = g.beams.length - 1; bi >= 0; bi--) {
        g.beams[bi].life -= dt;
        if (g.beams[bi].life <= 0) g.beams.splice(bi, 1);
      }

      g.enemies = g.enemies.filter(function (en) { return !en.dead; });

      if (g.lives <= 0) {
        g.lives = 0;
        g.status = "lost";
        g.reason = "lives";
      } else if (g.spawnIndex >= g.spawnQueue.length && g.enemies.length === 0) {
        g.status = "won";
        g.reason = "cleared";
      } else if (g.t >= S.meta.duration) {
        g.status = "lost";
        g.reason = "timeout";
      }
    }

    function step(dt) {
      if (g.status !== "running" || g.paused) return;
      var d = num(dt, 0, 0.1, 0);
      g.acc += d;
      var guard = 0;
      while (g.acc >= DT && g.status === "running" && guard < 120) {
        tick(DT);
        g.acc -= DT;
        guard++;
      }
    }

    function snapshot() {
      return clone({
        v: 1, t: g.t, acc: g.acc, frames: g.frames, status: g.status, reason: g.reason,
        lives: g.lives, energy: g.energy, kills: g.kills, leaks: g.leaks, damage: g.damage,
        towers: g.towers, enemies: g.enemies, mortars: g.mortars, beams: g.beams,
        spawnQueue: g.spawnQueue, spawnIndex: g.spawnIndex, selected: g.selected,
        paused: g.paused
      });
    }

    function restore(s) {
      if (!s || s.v !== 1) return false;
      g.t = s.t;
      g.acc = s.acc;
      g.frames = s.frames;
      g.status = s.status;
      g.reason = s.reason || "";
      g.lives = s.lives;
      g.energy = s.energy;
      g.kills = s.kills;
      g.leaks = s.leaks;
      g.damage = s.damage;
      g.towers = clone(s.towers || []);
      g.enemies = clone(s.enemies || []);
      g.mortars = clone(s.mortars || []);
      g.beams = clone(s.beams || []);
      g.spawnQueue = clone(s.spawnQueue || []);
      g.spawnIndex = s.spawnIndex || 0;
      g.selected = s.selected || g.selected;
      g.paused = !!s.paused;
      return true;
    }

    function hash() {
      return hashString(JSON.stringify(snapshot()));
    }

    function stats() {
      var wave = -1;
      for (var i = 0; i < S.waves.length; i++) if (g.t >= S.waves[i].at) wave = i;
      var next = null;
      for (var j = 0; j < S.waves.length; j++) if (S.waves[j].at > g.t) { next = S.waves[j].at; break; }
      return {
        status: g.status, reason: g.reason, t: g.t, lives: g.lives, energy: g.energy,
        wave: wave + 1, waves: S.waves.length, kills: g.kills, leaks: g.leaks,
        enemies: g.enemies.length, towers: g.towers.length, next: next,
        selected: g.selected, paused: g.paused
      };
    }

    function drawRoundRect(c, x, y, w, h, r) {
      c.beginPath();
      c.moveTo(x + r, y);
      c.arcTo(x + w, y, x + w, y + h, r);
      c.arcTo(x + w, y + h, x, y + h, r);
      c.arcTo(x, y + h, x, y, r);
      c.arcTo(x, y, x + w, y, r);
      c.closePath();
    }

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = C.bg;
      ctx.fillRect(0, 0, W, H);

      ctx.strokeStyle = C.grid;
      ctx.lineWidth = 1;
      for (var c = 0; c <= G.cols; c++) {
        var gx = G.ox + c * G.cell;
        ctx.beginPath(); ctx.moveTo(gx, G.oy); ctx.lineTo(gx, G.oy + G.rows * G.cell); ctx.stroke();
      }
      for (var r = 0; r <= G.rows; r++) {
        var gy = G.oy + r * G.cell;
        ctx.beginPath(); ctx.moveTo(G.ox, gy); ctx.lineTo(G.ox + G.cols * G.cell, gy); ctx.stroke();
      }

      ctx.fillStyle = C.path;
      ctx.strokeStyle = C.pathLine;
      ctx.lineWidth = 2;
      for (var key in pathCells) {
        if (!Object.prototype.hasOwnProperty.call(pathCells, key)) continue;
        var parts = key.split(",");
        var px = G.ox + Number(parts[0]) * G.cell;
        var py = G.oy + Number(parts[1]) * G.cell;
        if (px < G.ox || py < G.oy) continue;
        ctx.fillRect(px + 2, py + 2, G.cell - 4, G.cell - 4);
        ctx.strokeRect(px + 2, py + 2, G.cell - 4, G.cell - 4);
      }

      ctx.strokeStyle = C.acc;
      ctx.lineWidth = 3;
      ctx.setLineDash([9, 7]);
      ctx.beginPath();
      ctx.moveTo(segments[0].x1, segments[0].y1);
      for (var si = 0; si < segments.length; si++) ctx.lineTo(segments[si].x2, segments[si].y2);
      ctx.stroke();
      ctx.setLineDash([]);

      ctx.fillStyle = C.danger;
      ctx.beginPath(); ctx.arc(segments[0].x1, segments[0].y1, 5, 0, TAU); ctx.fill();
      ctx.fillStyle = C.good;
      var last = segments[segments.length - 1];
      ctx.beginPath(); ctx.arc(last.x2, last.y2, 7, 0, TAU); ctx.fill();

      for (var i = 0; i < g.towers.length; i++) {
        var t = g.towers[i];
        var def = S.towers[t.type];
        ctx.save();
        ctx.translate(t.x, t.y);
        ctx.fillStyle = "rgba(255,255,255,.04)";
        ctx.beginPath(); ctx.arc(0, 0, t.range, 0, TAU); ctx.fill();
        ctx.strokeStyle = "rgba(255,255,255,.10)";
        ctx.lineWidth = 1;
        ctx.beginPath(); ctx.arc(0, 0, t.range, 0, TAU); ctx.stroke();
        ctx.fillStyle = "#0d1522";
        ctx.strokeStyle = def.color;
        ctx.lineWidth = 2;
        drawRoundRect(ctx, -13, -13, 26, 26, 5);
        ctx.fill(); ctx.stroke();
        ctx.rotate(t.angle);
        ctx.fillStyle = def.color;
        ctx.fillRect(0, -3, 19, 6);
        ctx.beginPath(); ctx.arc(0, 0, 5, 0, TAU); ctx.fill();
        ctx.restore();
      }

      for (var j = 0; j < g.enemies.length; j++) {
        var e = g.enemies[j];
        ctx.fillStyle = e.color;
        ctx.beginPath(); ctx.arc(e.x, e.y, e.radius, 0, TAU); ctx.fill();
        if (e.slowTime > 0) {
          ctx.strokeStyle = "#a9c4ff"; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 4, 0, TAU); ctx.stroke();
        }
        var w = Math.max(18, e.radius * 2.4);
        ctx.fillStyle = "rgba(0,0,0,.6)";
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 9, w, 4);
        ctx.fillStyle = e.hp / e.maxHp > 0.35 ? C.good : C.danger;
        ctx.fillRect(e.x - w / 2, e.y - e.radius - 9, w * Math.max(0, e.hp / e.maxHp), 4);
        if (e.boss) {
          ctx.strokeStyle = C.acc; ctx.lineWidth = 2;
          ctx.beginPath(); ctx.arc(e.x, e.y, e.radius + 7, 0, TAU); ctx.stroke();
        }
      }

      for (var m = 0; m < g.mortars.length; m++) {
        var shot = g.mortars[m];
        ctx.fillStyle = "#ffb347";
        ctx.beginPath(); ctx.arc(shot.x, shot.y, 4, 0, TAU); ctx.fill();
      }

      for (var b = 0; b < g.beams.length; b++) {
        var beam = g.beams[b];
        ctx.globalAlpha = Math.max(0, Math.min(1, beam.life * 12));
        ctx.strokeStyle = beam.color;
        ctx.lineWidth = beam.burst ? 5 : 2;
        ctx.beginPath(); ctx.moveTo(beam.x1, beam.y1); ctx.lineTo(beam.x2, beam.y2); ctx.stroke();
        ctx.globalAlpha = 1;
      }

      if (g.hover) {
        var hx = G.ox + g.hover.col * G.cell;
        var hy = G.oy + g.hover.row * G.cell;
        var def2 = S.towers[g.selected];
        if (def2) {
          ctx.fillStyle = "rgba(94,242,255,.08)";
          ctx.fillRect(hx + 2, hy + 2, G.cell - 4, G.cell - 4);
          ctx.strokeStyle = C.acc;
          ctx.lineWidth = 2;
          ctx.strokeRect(hx + 2, hy + 2, G.cell - 4, G.cell - 4);
          ctx.beginPath();
          ctx.arc(hx + G.cell / 2, hy + G.cell / 2, def2.range, 0, TAU);
          ctx.strokeStyle = "rgba(94,242,255,.35)";
          ctx.lineWidth = 1;
          ctx.stroke();
        }
      }

      if (g.status !== "running") {
        ctx.fillStyle = "rgba(4,6,12,.72)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = g.status === "won" ? C.good : C.danger;
        ctx.font = "900 44px ui-monospace, Consolas, monospace";
        ctx.textAlign = "center";
        ctx.fillText(g.status === "won" ? "LINE HELD" : "LINE LOST", W / 2, H / 2 - 8);
        ctx.fillStyle = C.ink;
        ctx.font = "600 14px ui-monospace, Consolas, monospace";
        ctx.fillText(g.status === "won" ? "全部波次清空 · " + g.kills + " kills" : (g.reason === "timeout" ? "时间耗尽" : "生命归零") + " · " + g.kills + " kills", W / 2, H / 2 + 24);
        ctx.textAlign = "left";
      }
    }

    function onPointer(event, type) {
      if (!canvas) return;
      var rect = canvas.getBoundingClientRect();
      var scaleX = W / rect.width;
      var scaleY = H / rect.height;
      var x = (event.clientX - rect.left) * scaleX;
      var y = (event.clientY - rect.top) * scaleY;
      var col = Math.floor((x - G.ox) / G.cell);
      var row = Math.floor((y - G.oy) / G.cell);
      if (col < 0 || row < 0 || col >= G.cols || row >= G.rows) {
        g.hover = null;
        return;
      }
      g.hover = { col: col, row: row };
      if (type === "click") build(g.selected, col, row);
    }

    var listeners = [];
    if (canvas) {
      var move = function (ev) { onPointer(ev, "move"); };
      var leave = function () { g.hover = null; };
      var click = function (ev) { onPointer(ev, "click"); };
      canvas.addEventListener("pointermove", move);
      canvas.addEventListener("pointerleave", leave);
      canvas.addEventListener("click", click);
      listeners.push([canvas, "pointermove", move], [canvas, "pointerleave", leave], [canvas, "click", click]);
    }

    reset();

    return {
      state: g,
      spec: S,
      mount: mount,
      step: step,
      render: render,
      snapshot: snapshot,
      restore: restore,
      reset: reset,
      build: build,
      hash: hash,
      stats: stats,
      setSelected: function (type) { if (S.towers[type]) g.selected = type; },
      setPaused: function (v) { g.paused = !!v; },
      destroy: function () {
        for (var i = 0; i < listeners.length; i++) listeners[i][0].removeEventListener(listeners[i][1], listeners[i][2]);
        listeners = [];
        ctx = null;
      }
    };
  }

  var API = { mount: mount, normalize: normalize, hashString: hashString };
  global.PLAYSMITH_TD = API;
  if (typeof module !== "undefined" && module.exports) module.exports = API;
})(typeof window !== "undefined" ? window : globalThis);
