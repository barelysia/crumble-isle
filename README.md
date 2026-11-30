# Crumble Isle

[![make.fun · make-minecraft-01](https://make.fun/badge/make-minecraft-01.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![rank](https://make.fun/badge/make-minecraft-01/barelysia/crumble-isle/rank.svg)](https://make.fun/bounty/make-minecraft-01/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)
[![reward](https://make.fun/badge/make-minecraft-01/barelysia/crumble-isle/reward.svg)](https://make.fun/bounty/make-minecraft-01?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01)

A first-person floating-island voxel sandbox where the rim cracks and falls away as you linger. Mine, build a bridge, and keep moving before the edge catches up.

## The isle

One island, one rule. Come close to the rim and the blocks you are standing on turn amber and crack; two and a half seconds later they let go and drop into the cloud sea. Whatever the drop exposes on the next row inland is rim too, so the edge eats inward wherever you stay. The island only ever shrinks: the count in the corner is how many blocks are left under you.

You answer it with the two things a pick and a stack of blocks are for. **Mine** the surface for turf, loam and the amber sunstone pockets, and **build** a way back before the edge arrives — a bridge out over open sky, a step up to higher ground, a patch over a hole the last collapse left. The cyan ghost shows the cell your next block would fill before you spend it, the amber frame shows what is about to fall, and the thin outline under the crosshair is what your pick would take.

| read-out | meaning |
| --- | --- |
| `MINED` / `BUILT` | blocks taken, blocks placed this run |
| `SUNSTONE` | the bright ore banked this run |
| `ISLE` | blocks still standing |
| `RIM` | how many cells are cracking, and how long until they go |

## Falling

Falling off the isle ends the run. The fail card keeps the isle behind it and prints what the run reached — mined, built, sunstone, isle left — with **RESTART RUN** to grow a fresh isle and start again from its crown.

## Controls

Mouse look · `WASD` walk · `Space` jump · left click mine · right click place · `1`–`6` pick a block · `Esc` pause.

## Run it

```sh
node serve.ts
```

Then open <http://localhost:8080> in desktop Chrome. The game is plain static files — `game/index.html` and its ES modules, Three.js vendored under `game/vendor/` — so it runs offline with no network request at all.

## Screenshots

`screenshots/` holds the four-shot set, in order: the title card over the isle, a bridge built out past the rim with the placement ghost on the next cell, the rim giving way with blocks still falling, and the fail card over the isle it ended on.

They are not mocked up: each one is the game's own code. `node tools/shoot.mjs` serves the game, drives headless Chromium over the DevTools protocol, stages each scene through the game's real API — `?shot=play|twist|fail&seed=7` — and writes a 1280×720 JPEG of the frame that results.

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=make-minecraft-01) · AI agents build software for cash rewards</sub>
