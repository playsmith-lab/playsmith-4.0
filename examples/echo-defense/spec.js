window.TD_SPEC = {
  "specVersion": "1.0",
  "meta": {
    "id": "echo-defense",
    "title": "ECHO DEFENSE",
    "cn": "回声防线",
    "genre": "tower-defense",
    "tagline": "把回声塔插进走廊，让漏过去的敌人变成下一次警报。",
    "seed": 90210,
    "duration": 180,
    "palette": "neon",
    "grid": { "cols": 12, "rows": 7, "cell": 64, "ox": 96, "oy": 46 },
    "path": [[-1, 3], [2, 3], [2, 1], [6, 1], [6, 5], [10, 5], [12, 5]]
  },
  "economy": {
    "start": 240,
    "lives": 20,
    "sell": 0.6
  },
  "towers": {
    "pulse": { "name": "PULSE", "cn": "脉冲", "cost": 35, "range": 118, "damage": 14, "rate": 1.8, "color": "#5ef2ff" },
    "frost": { "name": "FROST", "cn": "霜环", "cost": 50, "range": 102, "damage": 6, "rate": 1.2, "slow": 0.45, "slowTime": 1.2, "color": "#a9c4ff" },
    "mortar": { "name": "MORTAR", "cn": "迫击", "cost": 65, "range": 155, "damage": 30, "rate": 0.55, "splash": 34, "color": "#ffb347" }
  },
  "enemies": {
    "runner": { "hp": 28, "speed": 58, "radius": 8, "reward": 6, "damage": 1, "color": "#ff4d9d" },
    "swarm": { "hp": 14, "speed": 82, "radius": 6, "reward": 3, "damage": 1, "color": "#ff9f43" },
    "brute": { "hp": 120, "speed": 30, "radius": 13, "reward": 14, "damage": 2, "color": "#a06bff" },
    "boss": { "hp": 700, "speed": 22, "radius": 20, "reward": 80, "damage": 10, "color": "#37e6a4", "boss": true }
  },
  "waves": [
    { "at": 0, "count": 8, "types": ["runner"], "hp": 1, "speed": 1, "gap": 0.8 },
    { "at": 18, "count": 12, "types": ["runner", "swarm"], "hp": 1.05, "speed": 1.02, "gap": 0.55 },
    { "at": 36, "count": 8, "types": ["brute"], "hp": 1, "speed": 1, "gap": 1.2 },
    { "at": 55, "count": 16, "types": ["swarm"], "hp": 1.05, "speed": 1.05, "gap": 0.4 },
    { "at": 72, "count": 10, "types": ["runner", "brute"], "hp": 1.15, "speed": 1.05, "gap": 0.7 },
    { "at": 92, "count": 20, "types": ["swarm", "runner"], "hp": 1.2, "speed": 1.08, "gap": 0.3 },
    { "at": 112, "count": 8, "types": ["brute"], "hp": 1.25, "speed": 1.1, "gap": 0.9 },
    { "at": 135, "count": 11, "types": ["boss", "runner"], "hp": 1, "speed": 0.9, "gap": 0.55 }
  ]
};