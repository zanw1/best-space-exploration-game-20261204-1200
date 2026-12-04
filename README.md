# best-space-exploration-game-20261204-1200 — Emberlight Survey

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/zanw1/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/zanw1/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original 2D canvas space exploration game, built for the
[make.fun best space exploration game bounty](https://make.fun/bounty/best-space-exploration-game-20261204-1200).
No libraries, no network requests, no borrowed art, music or names — every
pixel and every sound is drawn or synthesized by this code.

## The game

You fly the survey skiff **SS Wayfinder** through the Ember Reach, an
uncharted cluster of eight worlds, with one expedition clock (10:00) and one
fuel tank between you and the dark.

- **Scan to chart.** Uncharted worlds show as grey `?`. A scan pulse
  (SPACE) reveals what is near — first charts pay a discovery bonus and land
  in the discovery log.
- **Fuel is the decision.** Every burn spends fuel; only Lantern Station
  refills it. A far world is worth it only if the cargo pays for the trip back.
- **Harvest, sell, upgrade.** Hold H beside a world to fill the hold, dock
  (F) to sell, then spend credits on a bigger tank, a longer-range scanner,
  a stronger drive or more cargo racks.
- **More to find.** Asteroid belts hide ore, two derelict wrecks hide
  salvage, and two anomalies pay handsomely for the pilot who scans them.

## Play

Open `game/index.html` in desktop Chrome (or serve `game/` with any static
server). Keyboard and mouse: **WASD / arrows** fly, **SPACE** scans,
**H** harvests, **F** docks, **1–4** buy upgrades while docked, **click the
map** to mark a destination, **P** pauses, **M** mutes.

## Run it

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

That copies `game/` and `screenshots/` into `out/` and writes
`out/dossier.json` — the hand-in the make.fun grader reads. To play, open
`game/index.html` in desktop Chrome.

## Layout

- `game/index.html` — the page; `game/src/main.js` — bootstrap and loop
- `game/src/config.js` — tuning, palette, names
- `game/src/starmap.js` — the seeded Ember Reach (worlds, station, belts, wrecks, anomalies)
- `game/src/ship.js` — thrust, drift and fuel physics
- `game/src/scanner.js` — scan pulses, discovery, harvesting
- `game/src/economy.js` — selling, refuelling, upgrades
- `game/src/render.js` — canvas drawing: worlds, ship, HUD, log, minimap
- `game/src/scenes.js` — deterministic `?scene=` moments for screenshots
- `game/src/state.js`, `game/src/input.js`, `game/src/audio.js`, `game/src/log.js`, `game/src/random.js`
- `main.ts` — the make.fun entry program (Node 22, standard library only)
- `vendor/makefun-game.ts` — the kit's dossier library, vendored unchanged

## Screenshots

`?scene=cover|scan|station|map` stages a deterministic moment of the game
for screenshots; each of the four shots in `screenshots/` (cover, scan,
station, star map) is a real render of this code in a headless browser,
1280×800, never edited or composited.

## License

MIT — see [LICENSE](LICENSE).

## Development notes

- The map is seeded (`MAP_SEED` in `starmap.js`), so every pilot charts the
  same Reach and every screenshot scene is reproducible.
- Sounds are synthesized with WebAudio (`audio.js`); there are no audio
  files and nothing is fetched at runtime.
- The game keeps no cookies, registers no service worker and uses no
  `eval` — it is plain static files.

---

<sub>Entered on [make.fun](https://make.fun/?ref=vzjxz7cf&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
