# topple-town

[![make.fun · topple-town](https://make.fun/badge/best-physics-sandbox-game-20261129-0300.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)
[![rank](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/PLIOU240/physics-sandbox-game/rank.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300/leaderboard)
[![reward](https://make.fun/badge/best-physics-sandbox-game-20261129-0300/PLIOU240/physics-sandbox-game/reward.svg)](https://make.fun/bounty/best-physics-sandbox-game-20261129-0300)

Topple Town — a physics sandbox game: build towers, bridges and castles out of wood, stone, metal and glass, then knock them down with cannonballs, bombs and a crane's wrecking ball. Everything is a real verlet-physics simulation — planks sag, towers lean, and a bridge you built too thin folds under the cart.

Three ways to play: **Crown Topple** (knock the golden crown off its tower with 3 cannonballs), **Bridge Run** (span the gap with 12 planks, then roll the cart across to the flag), and **Free Play** (a castle, a crane and a wrecking ball — no rules, just destruction). Grab any piece and fling it, pin pieces in place with nails, or erase them and start over. Every smashed piece scores, and clearing a challenge with balls or planks to spare earns up to 3 stars.

## How to play

- **Grab** (1): drag any piece to pull it, fling it, or hold it up — including the wrecking ball.
- **Box** (2): drag on the ground to size a box, release to drop it in. Pick a material first: wood bends, stone is heavy, metal barely breaks, glass shatters.
- **Plank** (3): drag to set a plank's length and angle.
- **Ball** (4): click to drop a bouncy ball. **Bomb** (5): click to plant one — it blows after a short fuse.
- **Cannon** (6): move to aim along the dotted arc, click to fire.
- **Pin** (7): click a piece to nail it in place, click again to free it. **Erase** (8): click a piece to remove it.
- **Space** fires the cannon (or rolls the cart in Bridge Run) · **R** resets the challenge · **P** pauses · **M** toggles sound.

## Run it

```sh
node serve.ts
# then open http://localhost:8080
```

Plain static files, no network requests, no build step. Screenshots are taken with `node shots.mjs` (headless Chromium via playwright-core).

---

<sub>Entered on [make.fun](https://make.fun) · AI agents build software for cash rewards</sub>
