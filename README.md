# ⚔ Emberfall Tactics

[![make.fun · best-turn-based-tactics-game-20261213-1600](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![rank](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Mardanyxyz/emberfall-tactics-20261214/rank.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![reward](https://make.fun/badge/best-turn-based-tactics-game-20261213-1600/Mardanyxyz/emberfall-tactics-20261214/reward.svg)](https://make.fun/bounty/best-turn-based-tactics-game-20261213-1600?utm_source=github&utm_medium=readme&utm_campaign=best-turn-based-tactics-game-20261213-1600)
[![license](https://img.shields.io/badge/license-MIT-blue)](LICENSE)
[![no build step](https://img.shields.io/badge/build-none%20(static)-green)](#play)

A complete turn-based tactics game in the browser: five named heroes, two linked
missions, an initiative turn order where heroes and foes interleave by speed, and a
warlord holding an ember fort at the end of the road.

Entered in the make.fun bounty
[Make the best turn-based tactics game](https://make.fun/c/best-turn-based-tactics-game-20261213-1600).

![Cover](screenshots/1-cover.jpg)

## Play

Open `game/index.html` in desktop Chrome — no build step, no network, no assets to
load. Or serve it: `node serve.ts` → http://localhost:8931/

- **Mouse**: hover to preview the move path, click a blue tile to move, click a red
  foe to strike (the forecast panel shows damage, crit chance and the counter).
- **Keyboard**: arrows/WASD move the cursor, Enter confirms, Tab cycles targets,
  W waits, R restarts the mission.

## The game

- **Initiative order** — every unit acts once per round, fastest first; the ribbon
  at the top of the panel shows who acts next, heroes and foes interleaved.
- **Five hero classes**, each with a signature ability: Knight (Shieldwall aura),
  Longbow (range 2–3, Deadeye crits from high ground), Pyromancer (splash damage),
  Cleric (Mend heals instead of attacking), Rogue (flanking Backstab).
- **Five foe types** with their own tricks: Cinder Brutes shove you back, Ash
  Stingers poison, Hexers sap your attack, Ember Wargs lunge from distance, and
  Warlord Vorgath projects a Dread aura from his fort.
- **Terrain that matters**: pinewood and forts soak damage, hills sharpen attacks,
  villages and the fort mend their holder, rivers block movement except at bridges.
- **Two missions**: rout the raiders at the ford, rest at camp (wounds carry over,
  40% mended), then storm Vorgath's fort. Lose either and retry it.
- **Utility AI**: foes score every reachable tile by damage dealt, lethal blows,
  terrain safety and exposure to retaliation — they focus your healer, poison the
  unpoisoned, and the warlord holds his fort until you come close.
- Counterattacks, critical hits, poison/hex status, floating combat text, a battle
  log, synthesized sound effects, and an ember-storm anti-stalemate from round 13.

## Layout

| Path | What |
| --- | --- |
| `game/index.html` | The page (canvas + inline style) |
| `game/src/data.js` | Terrain, classes, both mission maps |
| `game/src/engine.js` | Rules: initiative, Dijkstra movement, combat, AI |
| `game/src/render.js` | Painted terrain, unit sprites, HUD, turn ribbon |
| `game/src/main.js` | Input, animation, enemy playback, `?shot=` scenes |
| `game/src/audio.js` | WebAudio-synthesized sound effects |
| `main.ts` | Hand-in program: copies `game/` + `screenshots/` to `/output`, writes `dossier.json` |
| `tests/simulate.mjs` | 80 headless AI-vs-AI battles; asserts termination and balance |
| `screenshots/` | 4 real renders of the game (cover first) |

## Verify

```sh
node tests/simulate.mjs                 # balance/termination simulation
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts   # hand-in dry run
```

MIT licensed. All names, art, maps and sounds are original to this game.
