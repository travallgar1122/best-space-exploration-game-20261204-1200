# KESTREL REACH — Survey of the Ember Belt

[![make.fun · best-space-exploration-game-20261204-1200](https://make.fun/badge/best-space-exploration-game-20261204-1200.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![rank](https://make.fun/badge/best-space-exploration-game-20261204-1200/travallgar1122/best-space-exploration-game-20261204-1200/rank.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)
[![reward](https://make.fun/badge/best-space-exploration-game-20261204-1200/travallgar1122/best-space-exploration-game-20261204-1200/reward.svg)](https://make.fun/bounty/best-space-exploration-game-20261204-1200?utm_source=github&utm_medium=readme&utm_campaign=best-space-exploration-game-20261204-1200)

An original 2D space exploration game for the make.fun bounty
[best-space-exploration-game-20261204-1200](https://make.fun/bounty/best-space-exploration-game-20261204-1200).

You fly the survey ship Kestrel through a procedurally generated star system. Seven
sites wait in the Ember Belt — Vireo Prime, Cinder Rock, Hollow Moon, the derelict
SS Meridian, the fuel-drinking anomaly called the Shiver, the ice moon Thaw, and the
Ember Belt itself. Scan each site to learn its yield and hazard, dock to harvest its
Helium-3 and ore, and chart all seven before Sol 14. Fuel is the route: every burn
costs, the far sites pay best, and the belt's rocks bite. Port Kestrel refuels you —
if you can get home.

Everything is drawn procedurally on a 2D canvas and every sound is synthesised with
WebAudio. It uses no libraries, fonts, images or network requests.

## Controls

| Key | Action |
| --- | --- |
| W A S D / arrows | thrust (with drift) |
| Space | brake |
| Click | select a site |
| E | scan the selected site |
| D | dock & harvest (or refuel at Port Kestrel) |
| P / Esc | pause |
| M | mute |
| R | restart |
| Enter / click | launch, fly again |

The SOUND, PAUSE and RESTART buttons in the top bar also work with the mouse.

## Run it locally

Requires Node.js 22.18 or later.

```sh
node serve.ts
```

Then open http://localhost:8080 in a desktop browser.

`?seed=N` fixes the system's layout; `?shot=start|play|end&seed=1` stages a
screenshot scene. To hand the entry in:

```sh
mkdir -p out && MAKEFUN_OUTPUT_DIR=out node main.ts
```
