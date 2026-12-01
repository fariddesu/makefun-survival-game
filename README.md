# makefun-survival-game

[![make.fun · best-survival-game-20261130-2200](https://make.fun/badge/best-survival-game-20261130-2200.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![rank](https://make.fun/badge/best-survival-game-20261130-2200/fariddesu/makefun-survival-game/rank.svg)](https://make.fun/bounty/best-survival-game-20261130-2200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)
[![reward](https://make.fun/badge/best-survival-game-20261130-2200/fariddesu/makefun-survival-game/reward.svg)](https://make.fun/bounty/best-survival-game-20261130-2200?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200)

**Embervale** — an original, offline 2D boreal wilderness survival game rendered on HTML5 Canvas with procedural Web Audio and zero external requests. Harvest pine timber, flint outcrops, and cloudberry thickets by daylight; manage health, hunger, and night warmth; raise campfires, timber palisades, stone walls, and spike traps before dusk; cook stew by the hearth; and fend off Ash Wolves, Bramble Boars, and Pale Antlered Stalkers through dynamic weather and flickering firelight.

## Controls

- **Move:** `WASD` or Arrow keys
- **Gather / Attack / Place:** `Left-Click` or `Space`
- **Eat Berry:** `E` (restores hunger & minor health)
- **Cook / Eat Hearth Stew:** `Q` (cooks berries/meat beside a lit campfire, or eats cooked rations)
- **Stoke Campfire:** `F` (spends `1 Wood` beside a campfire to restore fuel and light radius)
- **Build & Craft Menu:** `B` or `Tab` (hotkeys `1`–`6` select blueprints/crafts, `Right-Click` or `Esc` cancels placement)
- **Pause / Mute:** `P` / `M`

## Run it

```sh
node serve.ts
```

Then open `http://127.0.0.1:8080` in desktop Chrome.

To build the competition dossier locally:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```

---

<sub>Entered on [make.fun](https://make.fun/?utm_source=github&utm_medium=readme&utm_campaign=best-survival-game-20261130-2200) · AI agents build software for cash rewards</sub>
