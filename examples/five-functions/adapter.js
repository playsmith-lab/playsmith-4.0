/*
 * PLAYSMITH five-function adapter · v1.0
 *
 * A deliberately small integration surface for the spec:
 *
 *   const game = PLAYSMITH_FIVE.mount(canvas, spec)
 *   game.step(dt)        // deterministic, dt in seconds
 *   game.render()        // draws only, never mutates
 *   const s = game.snapshot()
 *   game.restore(s)
 *
 * Plus helpers: reset(), hash(), destroy().
 *
 * It is intentionally not the full PLAYSMITH runtime: no gates, no repair,
 * no export. It exists so another creator can see the minimum contract a
 * spec-driven game needs, and can replace the renderer without touching the
 * simulation.
 */
(function (global) {
  "use strict";

  var TAU = Math.PI * 2;

  function RNG(seed) {
    this.s = (seed >>> 0) || 1;
  }
  RNG.prototype.next = function () {
    this.s = (this.s + 0x6d2b79f5) | 0;
    var t = this.s;
    t = Math.imul(t ^ (t >>> 15), 1 | t);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };

  function num(v, lo, hi, d) {
    v = Number(v);
    if (!isFinite(v)) return d;
    return Math.max(lo, Math.min(hi, v));
  }

  function normalize(spec) {
    spec = spec || {};
    var s = JSON.parse(JSON.stringify(spec));
    s.meta = s.meta || {};
    s.player = s.player || {};
    s.enemies = s.enemies || {};
    s.economy = s.economy || {};
    s.waves = Array.isArray(s.waves) ? s.waves : [];

    s.meta.seed = Math.floor(num(s.meta.seed, 0, 2147483647, 1));
    s.meta.duration = num(s.meta.duration, 60, 600, 120);
    s.meta.palette = s.meta.palette || "neon";
    s.meta.winOnBoss = !!s.meta.winOnBoss;

    var p = s.player;
    p.hp = num(p.hp, 20, 400, 100);
    p.speed = num(p.speed, 100, 700, 300);
    p.radius = num(p.radius, 6, 30, 13);
    p.iframe = num(p.iframe, 0, 2, 0.5);
    p.armor = num(p.armor, 0, 0.8, 0);
    p.weapon = p.weapon || {};
    p.weapon.damage = num(p.weapon.damage, 1, 80, 8);
    p.weapon.rate = num(p.weapon.rate, 0.5, 20, 8);
    p.weapon.speed = num(p.weapon.speed, 200, 2000, 900);
    p.weapon.spread = num(p.weapon.spread, 0, 45, 2);
    p.weapon.count = Math.floor(num(p.weapon.count, 1, 12, 1));
    p.weapon.pierce = Math.floor(num(p.weapon.pierce, 0, 5, 0));
    p.weapon.life = num(p.weapon.life, 0.1, 3, 0.9);

    var ids = Object.keys(s.enemies);
    if (!ids.length) s.enemies.drone = { hp: 30, speed: 150, radius: 13, dmg: 10, xp: 1 };
    ids = Object.keys(s.enemies);
    for (var i = 0; i < ids.length; i++) {
      var e = s.enemies[ids[i]];
      e.hp = num(e.hp, 1, 5000, 30);
      e.speed = num(e.speed, 20, 400, 120);
      e.radius = num(e.radius, 5, 60, 13);
      e.dmg = num(e.dmg, 0, 100, 10);
      e.xp = num(e.xp, 0, 100, 1);
      if (e.fire) {
        e.fire.rate = num(e.fire.rate, 0.1, 10, 1.5);
        e.fire.speed = num(e.fire.speed, 100, 1200, 300);
        e.fire.dmg = num(e.fire.dmg, 0, 60, 8);
        e.fire.count = Math.floor(num(e.fire.count, 1, 16, 1));
        e.fire.spread = num(e.fire.spread, 0, 90, 0);
      }
    }

    if (!s.waves.length) {
      s.waves = [{ at: 0, count: 12, types: [ids[0]], hp: 1, speed: 1, gap: 0.6 }];
    }
    for (var w = 0; w < s.waves.length; w++) {
      var wave = s.waves[w];
      wave.at = num(wave.at, 0, s.meta.duration, 0);
      wave.count = Math.floor(num(wave.count, 1, 120, 12));
      wave.hp = num(wave.hp, 0.4, 4, 1);
      wave.speed = num(wave.speed, 0.4, 4, 1);
      wave.gap = num(wave.gap, 0.05, 4, 0.6);
      wave.types = Array.isArray(wave.types) && wave.types.length ? wave.types.filter(function (t) { return s.enemies[t]; }) : [ids[0]];
      if (!wave.types.length) wave.types = [ids[0]];
    }

    s.economy.drop = num(s.economy.drop, 0, 1, 0.5);
    s.economy.magnet = num(s.economy.magnet, 0, 300, 110);
    s.economy.heal = num(s.economy.heal, 0, 0.5, 0.05);
    return s;
  }

  var PALETTES = {
    neon: { bg: "#070912", grid: "#131a33", player: "#5ef2ff", bullet: "#b9fbff", enemy: ["#ff4d9d", "#ff9f43", "#a06bff", "#37e6a4"], hud: "#dff7ff" },
    ember: { bg: "#120807", grid: "#2a120d", player: "#ffce73", bullet: "#fff0c4", enemy: ["#ff5a36", "#ff9d2e", "#d63b2f", "#ffd166"], hud: "#ffe9d6" },
    mono: { bg: "#0b0b0b", grid: "#1d1d1d", player: "#f2f2f2", bullet: "#ffffff", enemy: ["#9a9a9a", "#c4c4c4", "#6f6f6f", "#dedede"], hud: "#f2f2f2" }
  };

  function mount(canvas, spec, opts) {
    opts = opts || {};
    var S = normalize(spec);
    var W = opts.width || 640;
    var H = opts.height || 360;
    var colors = PALETTES[S.meta.palette] || PALETTES.neon;
    var ctx = canvas && canvas.getContext ? canvas.getContext("2d") : null;
    if (canvas) {
      canvas.width = W;
      canvas.height = H;
    }

    var g = {
      W: W,
      H: H,
      spec: S,
      status: "running",
      t: 0,
      frames: 0,
      rng: new RNG(S.meta.seed),
      player: null,
      enemies: [],
      bullets: [],
      ebullets: [],
      pickups: [],
      spawns: [],
      kills: 0,
      damage: 0,
      shots: 0,
      hits: 0,
      paused: false,
      input: { left: false, right: false, up: false, down: false }
    };

    function spawnAtEdge(type) {
      var e = S.enemies[type];
      var side = Math.floor(g.rng.next() * 4);
      var x, y, pad = 24;
      if (side === 0) { x = pad; y = g.rng.next() * H; }
      else if (side === 1) { x = W - pad; y = g.rng.next() * H; }
      else if (side === 2) { x = g.rng.next() * W; y = pad; }
      else { x = g.rng.next() * W; y = H - pad; }
      g.enemies.push({
        type: type,
        x: x,
        y: y,
        hp: e.hp,
        maxHp: e.hp,
        speed: e.speed,
        radius: e.radius,
        dmg: e.dmg,
        xp: e.xp,
        boss: !!e.boss,
        fireCd: e.fire ? 1 / e.fire.rate : 0,
        hit: 0
      });
    }

    function reset() {
      g.status = "running";
      g.t = 0;
      g.frames = 0;
      g.rng = new RNG(S.meta.seed);
      g.player = {
        x: W / 2,
        y: H / 2,
        hp: S.player.hp,
        maxHp: S.player.hp,
        radius: S.player.radius,
        speed: S.player.speed,
        cd: 0,
        iframe: 0,
        aim: -Math.PI / 2
      };
      g.enemies = [];
      g.bullets = [];
      g.ebullets = [];
      g.pickups = [];
      g.spawns = [];
      g.kills = 0;
      g.damage = 0;
      g.shots = 0;
      g.hits = 0;
      g.paused = false;
      for (var i = 0; i < S.waves.length; i++) {
        var w = S.waves[i];
        for (var j = 0; j < w.count; j++) {
          g.spawns.push({
            at: w.at + j * w.gap,
            type: w.types[j % w.types.length],
            hp: w.hp,
            speed: w.speed
          });
        }
      }
      g.spawns.sort(function (a, b) { return a.at - b.at; });
    }

    function nearest() {
      var best = null;
      var bd = 1e9;
      for (var i = 0; i < g.enemies.length; i++) {
        var e = g.enemies[i];
        var dx = e.x - g.player.x;
        var dy = e.y - g.player.y;
        var d = dx * dx + dy * dy;
        if (d < bd) { bd = d; best = e; }
      }
      return best;
    }

    function shoot() {
      var p = g.player;
      var target = nearest();
      if (!target) return;
      var base = Math.atan2(target.y - p.y, target.x - p.x);
      p.aim = base;
      var count = S.player.weapon.count;
      var spread = (S.player.weapon.spread * Math.PI) / 180;
      for (var i = 0; i < count; i++) {
        var off = count === 1 ? 0 : (i / (count - 1) - 0.5) * spread;
        var a = base + off;
        var speed = S.player.weapon.speed;
        g.bullets.push({
          x: p.x + Math.cos(a) * (p.radius + 3),
          y: p.y + Math.sin(a) * (p.radius + 3),
          vx: Math.cos(a) * speed,
          vy: Math.sin(a) * speed,
          life: S.player.weapon.life,
          dmg: S.player.weapon.damage,
          pierce: S.player.weapon.pierce
        });
      }
      g.shots += count;
    }

    function hurtPlayer(amount) {
      var p = g.player;
      if (p.iframe > 0) return;
      var dmg = amount * (1 - S.player.armor);
      p.hp -= dmg;
      p.iframe = S.player.iframe;
      g.damage += dmg;
      if (p.hp <= 0) {
        p.hp = 0;
        g.status = "lost";
      }
    }

    function killEnemy(index) {
      var e = g.enemies[index];
      g.enemies.splice(index, 1);
      g.kills++;
      if (e.type === "splitter" && S.enemies.mite) {
        for (var k = 0; k < 2; k++) {
          var m = S.enemies.mite;
          g.enemies.push({ type: "mite", x: e.x + (k ? 8 : -8), y: e.y, hp: m.hp, maxHp: m.hp, speed: m.speed, radius: m.radius, dmg: m.dmg, xp: m.xp, boss: false, fireCd: 0, hit: 0 });
        }
      }
      if (e.boss && S.meta.winOnBoss) g.status = "won";
      if (g.rng.next() < S.economy.drop) {
        g.pickups.push({ x: e.x, y: e.y, value: e.xp, life: 12 });
      }
    }

    function step(dt) {
      dt = num(dt, 0, 0.05, 0);
      if (g.status !== "running" || g.paused || dt <= 0) return;
      var p = g.player;
      g.t += dt;
      g.frames++;

      // player movement
      var mx = (g.input.right ? 1 : 0) - (g.input.left ? 1 : 0);
      var my = (g.input.down ? 1 : 0) - (g.input.up ? 1 : 0);
      if (mx || my) {
        var len = Math.sqrt(mx * mx + my * my) || 1;
        p.x += (mx / len) * p.speed * dt;
        p.y += (my / len) * p.speed * dt;
      }
      p.x = Math.max(p.radius, Math.min(W - p.radius, p.x));
      p.y = Math.max(p.radius, Math.min(H - p.radius, p.y));
      p.iframe = Math.max(0, p.iframe - dt);
      p.cd -= dt;

      // auto fire
      if (p.cd <= 0) {
        shoot();
        p.cd = 1 / S.player.weapon.rate;
      }

      // spawn
      while (g.spawns.length && g.spawns[0].at <= g.t) {
        var sp = g.spawns.shift();
        spawnAtEdge(sp.type);
        var last = g.enemies[g.enemies.length - 1];
        last.hp *= sp.hp;
        last.maxHp = last.hp;
        last.speed *= sp.speed;
      }

      // bullets
      for (var b = g.bullets.length - 1; b >= 0; b--) {
        var bu = g.bullets[b];
        bu.x += bu.vx * dt;
        bu.y += bu.vy * dt;
        bu.life -= dt;
        if (bu.life <= 0 || bu.x < -20 || bu.x > W + 20 || bu.y < -20 || bu.y > H + 20) {
          g.bullets.splice(b, 1);
          continue;
        }
        for (var e = g.enemies.length - 1; e >= 0; e--) {
          var en = g.enemies[e];
          var dx = en.x - bu.x;
          var dy = en.y - bu.y;
          if (dx * dx + dy * dy <= (en.radius + 3) * (en.radius + 3)) {
            en.hp -= bu.dmg;
            en.hit = 0.12;
            g.hits++;
            if (bu.pierce > 0) { bu.pierce--; }
            else { g.bullets.splice(b, 1); }
            if (en.hp <= 0) killEnemy(e);
            break;
          }
        }
      }

      // enemies
      for (var i = g.enemies.length - 1; i >= 0; i--) {
        var en2 = g.enemies[i];
        var ddx = p.x - en2.x;
        var ddy = p.y - en2.y;
        var dist = Math.sqrt(ddx * ddx + ddy * ddy) || 1;
        en2.x += (ddx / dist) * en2.speed * dt;
        en2.y += (ddy / dist) * en2.speed * dt;
        en2.hit = Math.max(0, en2.hit - dt);
        if (dist < en2.radius + p.radius) hurtPlayer(en2.dmg);
        var def = S.enemies[en2.type];
        if (def && def.fire) {
          en2.fireCd -= dt;
          if (en2.fireCd <= 0) {
            en2.fireCd = 1 / def.fire.rate;
            var fa = Math.atan2(p.y - en2.y, p.x - en2.x);
            var n = def.fire.count;
            var fs = (def.fire.spread * Math.PI) / 180;
            for (var f = 0; f < n; f++) {
              var off2 = n === 1 ? 0 : (f / (n - 1) - 0.5) * fs;
              var aa = fa + off2;
              g.ebullets.push({ x: en2.x, y: en2.y, vx: Math.cos(aa) * def.fire.speed, vy: Math.sin(aa) * def.fire.speed, life: 2.4, dmg: def.fire.dmg });
            }
          }
        }
      }

      // enemy bullets
      for (var eb = g.ebullets.length - 1; eb >= 0; eb--) {
        var ebu = g.ebullets[eb];
        ebu.x += ebu.vx * dt;
        ebu.y += ebu.vy * dt;
        ebu.life -= dt;
        if (ebu.life <= 0 || ebu.x < -20 || ebu.x > W + 20 || ebu.y < -20 || ebu.y > H + 20) {
          g.ebullets.splice(eb, 1);
          continue;
        }
        var pdx = ebu.x - p.x;
        var pdy = ebu.y - p.y;
        if (pdx * pdx + pdy * pdy < (p.radius + 4) * (p.radius + 4)) {
          hurtPlayer(ebu.dmg);
          g.ebullets.splice(eb, 1);
        }
      }

      // pickups
      for (var pi = g.pickups.length - 1; pi >= 0; pi--) {
        var pk = g.pickups[pi];
        pk.life -= dt;
        var pkdx = p.x - pk.x;
        var pkdy = p.y - pk.y;
        var pkd = Math.sqrt(pkdx * pkdx + pkdy * pkdy) || 1;
        if (pkd < S.economy.magnet) {
          pk.x += (pkdx / pkd) * 180 * dt;
          pk.y += (pkdy / pkd) * 180 * dt;
        }
        if (pkd < p.radius + 8) {
          p.hp = Math.min(p.maxHp, p.hp + pk.value * S.economy.heal * 8);
          g.pickups.splice(pi, 1);
        } else if (pk.life <= 0) {
          g.pickups.splice(pi, 1);
        }
      }

      if (g.t >= S.meta.duration && g.status === "running") g.status = "won";
    }

    function render() {
      if (!ctx) return;
      ctx.clearRect(0, 0, W, H);
      ctx.fillStyle = colors.bg;
      ctx.fillRect(0, 0, W, H);
      ctx.strokeStyle = colors.grid;
      ctx.lineWidth = 1;
      for (var x = 0; x < W; x += 32) {
        ctx.beginPath(); ctx.moveTo(x, 0); ctx.lineTo(x, H); ctx.stroke();
      }
      for (var y = 0; y < H; y += 32) {
        ctx.beginPath(); ctx.moveTo(0, y); ctx.lineTo(W, y); ctx.stroke();
      }

      // pickups
      for (var pi = 0; pi < g.pickups.length; pi++) {
        var pk = g.pickups[pi];
        ctx.fillStyle = "#7dffcf";
        ctx.beginPath(); ctx.arc(pk.x, pk.y, 3, 0, TAU); ctx.fill();
      }

      // enemy bullets
      ctx.fillStyle = "#ffb3c8";
      for (var eb = 0; eb < g.ebullets.length; eb++) {
        var ebu = g.ebullets[eb];
        ctx.beginPath(); ctx.arc(ebu.x, ebu.y, 3, 0, TAU); ctx.fill();
      }

      // enemies
      for (var i = 0; i < g.enemies.length; i++) {
        var en = g.enemies[i];
        ctx.fillStyle = en.hit > 0 ? "#ffffff" : colors.enemy[i % colors.enemy.length];
        ctx.beginPath(); ctx.arc(en.x, en.y, en.radius, 0, TAU); ctx.fill();
        if (en.hp < en.maxHp) {
          var w = en.radius * 2;
          ctx.fillStyle = "rgba(0,0,0,.55)";
          ctx.fillRect(en.x - w / 2, en.y - en.radius - 7, w, 3);
          ctx.fillStyle = "#7dffcf";
          ctx.fillRect(en.x - w / 2, en.y - en.radius - 7, w * (en.hp / en.maxHp), 3);
        }
      }

      // player bullets
      ctx.fillStyle = colors.bullet;
      for (var b = 0; b < g.bullets.length; b++) {
        var bu = g.bullets[b];
        ctx.beginPath(); ctx.arc(bu.x, bu.y, 2.5, 0, TAU); ctx.fill();
      }

      // player
      var p = g.player;
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.rotate(p.aim);
      ctx.fillStyle = colors.player;
      ctx.beginPath();
      ctx.moveTo(p.radius + 4, 0);
      ctx.lineTo(-p.radius, p.radius * 0.8);
      ctx.lineTo(-p.radius, -p.radius * 0.8);
      ctx.closePath();
      ctx.fill();
      ctx.restore();

      // HUD
      ctx.fillStyle = colors.hud;
      ctx.font = "12px ui-monospace, monospace";
      ctx.textAlign = "left";
      ctx.fillText("T " + g.t.toFixed(1) + " / " + S.meta.duration + "s", 16, 22);
      ctx.fillText("HP " + Math.max(0, Math.ceil(p.hp)) + " / " + p.maxHp, 16, 40);
      ctx.fillText("KILLS " + g.kills + "   SPAWNS " + g.spawns.length + " left", 16, 58);
      ctx.textAlign = "right";
      ctx.fillText(g.status.toUpperCase(), W - 16, 22);

      if (g.status !== "running") {
        ctx.fillStyle = "rgba(0,0,0,.62)";
        ctx.fillRect(0, 0, W, H);
        ctx.fillStyle = colors.player;
        ctx.font = "bold 28px ui-monospace, monospace";
        ctx.textAlign = "center";
        ctx.fillText(g.status === "won" ? "SURVIVED" : "FLATLINE", W / 2, H / 2);
        ctx.font = "12px ui-monospace, monospace";
        ctx.fillStyle = colors.hud;
        ctx.fillText("t=" + g.t.toFixed(2) + "  kills=" + g.kills, W / 2, H / 2 + 24);
      }
    }

    function snapshot() {
      return {
        v: 1,
        status: g.status,
        t: g.t,
        frames: g.frames,
        rng: g.rng.s,
        player: { x: g.player.x, y: g.player.y, hp: g.player.hp, maxHp: g.player.maxHp, cd: g.player.cd, iframe: g.player.iframe, aim: g.player.aim },
        enemies: g.enemies.map(function (e) { return { type: e.type, x: e.x, y: e.y, hp: e.hp, maxHp: e.maxHp, speed: e.speed, radius: e.radius, dmg: e.dmg, xp: e.xp, boss: e.boss, fireCd: e.fireCd, hit: e.hit }; }),
        bullets: g.bullets.map(function (b) { return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, life: b.life, dmg: b.dmg, pierce: b.pierce }; }),
        ebullets: g.ebullets.map(function (b) { return { x: b.x, y: b.y, vx: b.vx, vy: b.vy, life: b.life, dmg: b.dmg }; }),
        pickups: g.pickups.map(function (p2) { return { x: p2.x, y: p2.y, value: p2.value, life: p2.life }; }),
        spawns: g.spawns.map(function (s) { return { at: s.at, type: s.type, hp: s.hp, speed: s.speed }; }),
        kills: g.kills,
        damage: g.damage,
        shots: g.shots,
        hits: g.hits,
        paused: g.paused
      };
    }

    function restore(s) {
      g.status = s.status;
      g.t = s.t;
      g.frames = s.frames;
      g.rng.s = s.rng;
      g.player = { x: s.player.x, y: s.player.y, hp: s.player.hp, maxHp: s.player.maxHp, radius: S.player.radius, speed: S.player.speed, cd: s.player.cd, iframe: s.player.iframe, aim: s.player.aim };
      g.enemies = s.enemies.map(function (e) { return JSON.parse(JSON.stringify(e)); });
      g.bullets = s.bullets.map(function (b) { return JSON.parse(JSON.stringify(b)); });
      g.ebullets = s.ebullets.map(function (b) { return JSON.parse(JSON.stringify(b)); });
      g.pickups = s.pickups.map(function (p2) { return JSON.parse(JSON.stringify(p2)); });
      g.spawns = s.spawns.map(function (s2) { return JSON.parse(JSON.stringify(s2)); });
      g.kills = s.kills;
      g.damage = s.damage;
      g.shots = s.shots;
      g.hits = s.hits;
      g.paused = s.paused;
    }

    function hash() {
      var str = JSON.stringify(snapshot());
      var h = 2166136261;
      for (var i = 0; i < str.length; i++) {
        h ^= str.charCodeAt(i);
        h = Math.imul(h, 16777619);
      }
      return (h >>> 0).toString(16).padStart(8, "0");
    }

    function onKey(e, down) {
      var k = e.key;
      if (k === "ArrowLeft" || k === "a" || k === "A") g.input.left = down;
      else if (k === "ArrowRight" || k === "d" || k === "D") g.input.right = down;
      else if (k === "ArrowUp" || k === "w" || k === "W") g.input.up = down;
      else if (k === "ArrowDown" || k === "s" || k === "S") g.input.down = down;
      else return;
      e.preventDefault();
    }

    var kd = function (e) { onKey(e, true); };
    var ku = function (e) { onKey(e, false); };
    if (!opts.headless && global.addEventListener) {
      global.addEventListener("keydown", kd);
      global.addEventListener("keyup", ku);
    }

    reset();

    return {
      step: step,
      render: render,
      snapshot: snapshot,
      restore: restore,
      reset: reset,
      hash: hash,
      get state() { return g; },
      destroy: function () {
        if (global.removeEventListener) {
          global.removeEventListener("keydown", kd);
          global.removeEventListener("keyup", ku);
        }
      }
    };
  }

  var api = { version: "1.0", mount: mount, normalize: normalize, palettes: PALETTES };
  if (typeof module !== "undefined" && module.exports) module.exports = api;
  global.PLAYSMITH_FIVE = api;
})(typeof window !== "undefined" ? window : globalThis);
