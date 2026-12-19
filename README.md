# Saffron Skies — Ring Run over Port Lumen

[![make.fun · best-flight-game-20261219-1200](https://make.fun/badge/best-flight-game-20261219-1200.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200&ref=0a6j83jv)
[![rank](https://make.fun/badge/best-flight-game-20261219-1200/HisyamMahfuDz/saffron-skies-ring-run/rank.svg)](https://make.fun/bounty/best-flight-game-20261219-1200/leaderboard?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)
[![reward](https://make.fun/badge/best-flight-game-20261219-1200/HisyamMahfuDz/saffron-skies-ring-run/reward.svg)](https://make.fun/bounty/best-flight-game-20261219-1200?utm_source=github&utm_medium=readme&utm_campaign=best-flight-game-20261219-1200)

A complete, original flight game that plays offline in a desktop browser —
and on a phone. You fly the little cream-and-saffron mail plane PL-7 on the
last sunset run over the island of Port Lumen: thread **8 glowing rings** in
order around the harbour town, Mount Cinder and the river bend, scoop golden
fuel stars, dodge the festival balloons and the striped harbour tower, then
bring her home to the lamp-lit runway before dusk runs out.

![Cover — chase view over the harbour town, ring 2 ahead](screenshots/1-play.jpg)
![Cockpit — six lit gauges, ring ahead](screenshots/2-cockpit.jpg)
![Title screen](screenshots/3-title.jpg)
![Win screen — grade and flight statistics](screenshots/4-win.jpg)

## The flight

- **Chase view** with the plane large in frame — banking wings, ailerons,
  propeller blur, navigation lights, boost flames — and a **cockpit view**
  (key `C`) with six lit gauges: knots, artificial horizon, feet, climb,
  fuel and hull, plus a throttle quadrant and warning lamps.
- **Recognisable terrain**, all drawn by a hand-rolled perspective renderer
  (no libraries): island coast, patchwork fields, a winding river, a lit
  harbour town with a church spire, pine woods, Mount Cinder's snow cap,
  fishing boats, drifting sunset clouds and a runway with edge lamps,
  threshold keys and a hangar.
- **Mission loop**: sequential target rings (the next one glows gold with a
  number badge, an edge arrow points to it when off-screen), combo scoring
  that rewards fast ring-to-ring flying, 10 fuel stars off the racing line,
  balloon and tower collisions that dent the hull, a 4-minute dusk timer,
  and a judged landing — alignment, sink rate and speed all count, with a
  smooth-landing bonus and an S/A/B/C/D grade.
- **HUD always on**: compass ribbon with digital heading, mission banner
  with ring pips, score/combo, altitude and speed tapes, variometer,
  throttle/fuel/hull bars, dusk timer and an island minimap showing rings,
  stars, balloons and your heading wedge.
- **Procedural WebAudio**: propeller engine pitched by throttle, ring
  chimes that climb with your combo, fuel-star sparkle, low-fuel alarm,
  bump thud and a landing fanfare. `M` mutes.

## Controls

| Input | Action |
| --- | --- |
| `W` / `S` | pitch nose up / down |
| `A` / `D` | bank and turn |
| `R` / `F` (or `Shift` / `Ctrl`) | throttle up / down |
| `Space` | boost (burns extra fuel) |
| Mouse | steer toward the pointer |
| `C` | chase / cockpit camera |
| `P` or `Esc` | pause |
| `M` | mute |
| `Enter` | take off / fly again |
| Touch buttons | bank, pitch, boost on phones |

## Play

Open `game/index.html` in desktop Chrome, or serve `game/` with any static
server. No network, no build step, no dependencies — every file the game
loads lives under `game/`. Screenshot poses are deterministic:
`game/index.html?shot=play` (also `cockpit`, `title`, `win`).

## Source layout

One job per file, so the outline reads like the game:

- `game/src/terrain.js` — island heightfield, surface colours, seeded town/trees/clouds/boats
- `game/src/missions.js` — ring circuit, fuel stars, balloons, scoring, landing judgement
- `game/src/flight-model.js` — arcade flight physics and camera basis
- `game/src/render.js` — perspective polygon renderer, plane and cockpit art
- `game/src/hud.js` — compass, tapes, minimap, banner, bars, ring arrow
- `game/src/audio.js` — synthesised engine and effects
- `game/src/main.js` — state machine, input, particles, screenshot poses
- `main.ts` — Node 22 entry: copies `game/` + `screenshots/` out and writes the dossier

MIT licensed. Built for the make.fun flight-game bounty; referral `0a6j83jv`.
