# Epic Battle Simulator

A 3D physics battle sandbox for the browser. Build an army, press Start, watch it go wrong.

- 60 units in 8 groups: Rome, Medieval, Vikings, Far East, Gunpowder, Modern Army, Vehicles, Legends
- Campaign (24 battles with star ratings), Survival (endless waves with upgrades), Sandbox (no budget, up to 2,000 troops, five maps)
- Take control of any unit in third person, from a peasant to a tank or helicopter
- Active ragdolls, deformable terrain, falling trees, vehicles that blow into pieces
- WebGPU, with WebGL 2 as the fallback
- All models, animation, sound and music are generated in code. There are no asset files.

## Run

There is no build step. Serve the folder with any static server:

```
npx serve .
# or
python3 -m http.server 8000
```

Add `?webgl` to force WebGL 2, or `?gfx=low|medium|high` to pick a quality level.

## Controls

| Input | Action |
| --- | --- |
| Click / drag | Place the selected troop |
| Right click | Remove a troop |
| Right drag, wheel, WASD | Turn, zoom and move the camera |
| Space | Start, or pause |
| F | Take control of the unit under the pointer, F again to let go |
| Q / C | Slow motion / cinematic camera |
| Z / E | Undo / erase while building |

On touch: tap to place, drag to move, pinch to zoom and twist.

## Code

| File | What it does |
| --- | --- |
| `js/geo.js` | Mesh builder: lofts, tubes, lathes, bevelled boxes |
| `js/human.js`, `gear.js`, `machines.js` | Character, weapon and vehicle models |
| `js/units.js` | The roster: stats, looks and fitted balance factors |
| `js/rig.js` | Skinned instancing, animation, active ragdolls |
| `js/battle.js` | AI, combat, projectiles, destruction |
| `js/world.js`, `fx.js`, `env.js` | Maps, terrain, particles, lighting |
| `js/audio.js` | Synthesised sound and music |
| `js/levels.js` | Campaign, waves, upgrades |
| `js/ui.js`, `main.js` | Interface, camera, input, game modes |

`vendor/` holds three.js (MIT) and the Rubik font (OFL).
