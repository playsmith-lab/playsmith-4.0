# Spec schema · v1.0

The model fills **one** JSON object. The compiler reads only the fields below; unknown keys are ignored, missing keys fall back to defaults, and every number is clamped into its safe range before the runtime sees it. This is the contract that lets a 0.5B model participate without being trusted with code.

A complete example is [`../examples/neon-requiem/spec.json`](../examples/neon-requiem/spec.json).

```json
{
  "specVersion": "1.0",
  "meta": { "id": "neon-requiem", "title": "NEON REQUIEM", "genre": "arena", "seed": 42, "duration": 150, "palette": "neon" },
  "player": { "hp": 61, "speed": 300, "radius": 13, "iframe": 0.51, "weapon": { "damage": 8, "rate": 8, "speed": 980, "spread": 2.2, "count": 1, "pierce": 0, "life": 0.9 } },
  "enemies": { "drone": { "hp": 30, "speed": 152, "radius": 13, "dmg": 12, "xp": 1 } },
  "economy": { "drop": 0.55, "magnet": 110, "heal": 0.06 },
  "juice": { "shake": 1, "hitstop": 1, "bloom": 0.9 },
  "waves": [{ "at": 0, "count": 9, "types": ["drone"], "hp": 0.9, "speed": 0.9, "gap": 0.7 }]
}
```

## Top level

| Field | Type | Required | Range / values | Meaning |
|---|---|---|---|---|
| `specVersion` | string | no | `"1.0"` | schema version; defaults to `1.0` |
| `meta` | object | **yes** | — | identity and run settings |
| `player` | object | **yes** | — | the one avatar |
| `enemies` | object | **yes** | 1–8 keys | enemy archetypes by id |
| `economy` | object | no | — | pickups and healing |
| `juice` | object | no | — | screen feel |
| `waves` | array | **yes** | 1–12 entries | spawn schedule |

## `meta`

| Field | Type | Range / values | Meaning |
|---|---|---|---|
| `id` | string | 1–48 chars, `[a-z0-9-]` | stable id; used in export filename |
| `title` | string | 2–40 chars | display title, usually uppercase |
| `cn` | string | 0–40 chars | Chinese subtitle |
| `genre` | string | `"arena"` | only genre the compiler ships today |
| `tagline` | string | 0–80 chars | one-line hook on the title card |
| `author` | string | 0–40 chars | shown in the HUD |
| `seed` | integer | 0–2³¹−1 | deterministic run seed |
| `duration` | number | 60–600 s | match length |
| `winOnBoss` | boolean | default `false` | if true, killing the boss ends the match early |
| `difficulty` | string | `"easy" \| "standard" \| "hard"` | scales enemy pressure |
| `palette` | string | `"neon" \| "ember" \| "mono"` | runtime colour set |
| `power` | number | 0–1, derived | aggregate power score shown in the UI; recomputed by the compiler |

## `player`

| Field | Type | Range | Meaning |
|---|---|---|---|
| `hp` | number | 20–400 | max hit points |
| `speed` | number | 100–700 px/s | movement speed |
| `radius` | number | 6–30 px | collision radius |
| `iframe` | number | 0–2 s | invulnerability after a hit |
| `armor` | number | 0–0.8 | flat damage reduction fraction |
| `dash.cd` | number | 0.3–6 s | dash cooldown |
| `dash.time` | number | 0.05–0.6 s | dash duration |
| `dash.iframe` | number | 0–1 s | dash invulnerability |
| `dash.speed` | number | 300–2000 px/s | dash speed |
| `weapon.name` | string | 0–16 chars | HUD label |
| `weapon.damage` | number | 1–80 | damage per projectile |
| `weapon.rate` | number | 0.5–20 /s | shots per second |
| `weapon.speed` | number | 200–2000 px/s | projectile speed |
| `weapon.spread` | number | 0–45° | total cone |
| `weapon.count` | integer | 1–12 | projectiles per shot |
| `weapon.pierce` | integer | 0–5 | extra enemies a projectile can pass through |
| `weapon.life` | number | 0.1–3 s | projectile lifetime |

## `enemies.<id>`

Every key is an archetype id referenced by `waves[].types`.

| Field | Type | Range | Meaning |
|---|---|---|---|
| `hp` | number | 1–5000 | base hit points |
| `speed` | number | 20–400 px/s | chase speed |
| `radius` | number | 5–60 px | collision radius |
| `dmg` | number | 0–100 | contact damage |
| `xp` | number | 0–100 | pickup value |
| `boss` | boolean | default `false` | boss bar + `winOnBoss` handling |
| `fire.rate` | number | 0.1–10 /s | ranged fire rate (optional) |
| `fire.speed` | number | 100–1200 px/s | enemy projectile speed |
| `fire.dmg` | number | 0–60 | enemy projectile damage |
| `fire.count` | integer | 1–16 | projectiles per volley |
| `fire.spread` | number | 0–90° | volley cone |
| `charge.range` | number | 100–800 px | charge trigger range (optional) |
| `charge.windup` | number | 0.1–2 s | telegraph time |
| `charge.speed` | number | 200–1600 px/s | charge speed |
| `charge.time` | number | 0.1–1.5 s | charge duration |

An enemy without `fire` or `charge` is a pure chaser. `splitter` currently uses the built-in split behaviour; adding a `split` block is future work, not part of v1.0.

## `economy` and `juice`

| Field | Type | Range | Meaning |
|---|---|---|---|
| `economy.drop` | number | 0–1 | pickup drop chance |
| `economy.magnet` | number | 0–300 px | pickup attraction radius |
| `economy.heal` | number | 0–0.5 | heal fraction per pickup |
| `juice.shake` | number | 0–2 | screen shake scale |
| `juice.hitstop` | number | 0–2 | hit-stop scale |
| `juice.bloom` | number | 0–2 | glow/bloom scale |

## `waves[]`

| Field | Type | Range | Meaning |
|---|---|---|---|
| `at` | number | 0–`meta.duration` s | spawn time; must be non-decreasing |
| `count` | integer | 1–120 | enemies in this wave |
| `types` | string[] | 1–4 ids | must exist in `enemies` |
| `hp` | number | 0.4–4 | HP multiplier for this wave |
| `speed` | number | 0.4–4 | speed multiplier for this wave |
| `gap` | number | 0.05–4 s | spacing between spawns |

The compiler rejects a wave whose `types` reference an unknown enemy, whose `at` goes backwards, or whose numbers are outside these ranges. That rejection is the first gate (`compile`), and it is intentionally strict: an invalid spec never reaches the player.

## Versioning

`specVersion` is `1.0`. A future genre or a breaking field rename bumps the minor version and ships a migration note; the current compiler refuses an unknown major version rather than guessing.

## Minimal valid spec

```json
{
  "meta": { "id": "min", "title": "MIN", "genre": "arena", "seed": 1, "duration": 60, "palette": "mono" },
  "player": { "hp": 100, "speed": 300, "radius": 13, "weapon": { "damage": 8, "rate": 8 } },
  "enemies": { "drone": { "hp": 30, "speed": 150, "radius": 13, "dmg": 10, "xp": 1 } },
  "waves": [{ "at": 0, "count": 10, "types": ["drone"], "hp": 1, "speed": 1, "gap": 0.6 }]
}
```

Everything else has a default. `npm test` validates every file under `examples/*/spec.json` against the table above.
