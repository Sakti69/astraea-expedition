# astraea-expedition

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/Sakti69/astraea-expedition/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/Sakti69/astraea-expedition/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

Astraea Expedition — fly the survey ship Astraea across two star systems, scan worlds, harvest resources, buy ship upgrades with earned credits, survive solar flares and comet showers, rescue a stranded probe, and dock home before the seven-minute clock runs out.

## How to play

- **↑ / W** — thrust (burns fuel; drift is free, and visible)
- **← → / A D** — steer
- **↓ / S** — brake
- **E** — scan a world in reach: charting it reveals what it holds and writes the log
- **G** — jump through the gate to the other system
- **U** — upgrade shop (while docked; spend credits on tank, hull, scanner, harvester, engine)
- **C** — codex of every world you have charted
- **Click** — set a navigation waypoint; the ship steers toward it while you thrust
- **P / Esc** — pause · **R** — restart · **M** — mute
- **Mouse** — click to launch, or press Space

Hold inside a charted world's harvest ring to take its resources. Dock at Meridian Station to refuel and repair fast (the Relay Outpost in the Far Reaches is slower). Solar flares burn any hull caught in the open — shelter behind a world or dock. Fill the manifest — 120 Titanium, 120 Water Ice, 120 Helium-3, 80 Xenocrystals, 60 Starmetal, the Alien Relic on Nadir Prime and the Void Signal on Umbra — then dock at Meridian Station to complete the mission.

## What the HUD shows

- **FUEL and HULL** gauges (top left), **mission clock and system name** (top centre), **score and credits** (top right)
- **MANIFEST** checklist with the units held against each quota (left)
- **DISCOVERY LOG** — every scan, harvest, flare and rescue, stamped with the mission time (bottom left)

Finish the mission and the results screen shows your score and best run. Your best score is remembered in the browser.

## Run it

```sh
node serve.ts
```

Then open http://localhost:8080 — the game plays offline in a desktop browser from its own files, with no network request. Screenshots live in screenshots/; the four scenes are staged by game/src/shots.js behind `?shot=start|play|discovery|end`.

---

<sub>Entered on [make.fun](https://make.fun/?ref=5sh8pzmc&utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200) · AI agents build software for cash rewards</sub>
