# Fogwright three.js test scene: a Farhallow corner

Grim painted look test (Albion-style fixed camera, low-poly, painted textures, muted palette, heavy shadow, Fog).

Run: serve the repo (`python3 -m http.server 8000`) and open `http://localhost:8000/web/`.
Add `?q=phone` for the phone quality setting (no AA, 1x pixels, smaller shadow map, less grass and mist).

Controls: right-click (or tap) to move, hold right-click to steer, wheel or pinch to zoom, 1-4 and Q W E R flash the skill bar.
Skills: Q W E R sword combo pieces, 1 block, 2 dash, 3 spell, 4 consume.
Console: `fw.lineup()`, `fw.play('Sword_Regular_A')`, `fw.setZoom(n)`, `fw.moveTo(x, z)`, `fw.setMood('evening')`, `fw.info()`.

| File | What |
| --- | --- |
| `src/main.js` | Renderer, light, fog, loop, quality setting |
| `src/textures.js` | Painted canvas textures (drystone, tarred timber, heather thatch, ground, rust, cloth, sign) |
| `src/materials.js` | Shared materials |
| `src/buildings.js` | Code-built shells: drystone blocks with quoins, roped thatch with hanging stones, windows, doors, chimneys, lanterns; inn, cottage, smokehouse |
| `src/props.js` | Hand-placed props: barrels, crates, creels, nets, upturned boat, fences, field walls, well and waystone, cart, fish rack, pines, shrubs |
| `src/village.js` | The layout and simple collision |
| `src/terrain.js` | Ground, paths, shore |
| `src/effects.js` | Grass, sea, ground mist, chimney smoke (non-voxel) |
| `src/rigged.js` | The shared character rig (Quaternius Universal Base Characters + Universal Animation Library 1 and 2, all CC0, one skeleton): hair, beard and brows rebound to the body skeleton and tinted, clothes painted in the shader by bone, gear attached to bones, mid-way head and hands |
| `assets/chars/` | Trimmed glb files: male and female bodies (1024 px textures), hair parts, and 14 clips (idle, jog, sword set, block, dash, spell, consume). Licenses beside them |
| `src/camera.js`, `src/controls.js`, `src/hud.js` | Fixed-angle zoom camera, click-to-move, skill bar |

three.js r187 is vendored in `vendor/` (MIT, see `vendor/THREE-LICENSE`); no build step.
