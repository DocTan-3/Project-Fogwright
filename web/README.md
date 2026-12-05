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

## Modular armour test (`armour.html`)

Open `web/armour.html`. Equip a piece per slot (helmet, chest, gloves, legs, boots) in light, medium or heavy, try poses, turn the model, and run the clip check.
Console: `fw.setAll('heavy')`, `fw.equip('gloves', 'light')`, `fw.clip('Jog_Fwd_Loop', 0.25)`, `fw.lineup()`, `fw.clipCheck()`.
Posture test: `fw.posture(true)` (upright), `fw.cyber(true)` (rough cyber parts), `fw.compare('medium')` (clip posture left, upright right). Cyber arm: `fw.arm('veteran')` / `fw.arm(null)`.

How it works: each piece is cut from the body mesh itself (the regions it covers), pushed out along the skin and skinned to the same bones, so it bends exactly like the body. The body region under it is hidden in the shader (the piece replaces it). Overlapping pieces stack in a fixed order (legs, boots, chest, gloves, helmet, belt), each kept further out than what is under it, and inner parts fully covered by an outer piece are dropped. Plate pieces are relaxed into smooth shells so they do not show the muscles. Bulky armour spreads the arms and legs a few degrees so limbs do not sink into each other.

| File | What |
| --- | --- |
| `src/armour/body.js` | Splits the body into regions and hide codes, limb coordinates, welded normals |
| `src/armour/shell.js` | Builds a skinned shell per piece, layering, smoothing, hides covered body |
| `src/armour/sets.js` | The light, medium and heavy pieces and the belt |
| `src/armour/paint.js` | Painted armour shader: quilting, leather, studs, plate lames, mail, wraps, straps, visor |
| `src/armour/posture.js` | Upright posture layer after the clip: level hips, straight spine (small lean for heavy armour), head keeps its gaze, idle knees partly straightened |
| `src/armour/cyberarm.js` | Cyber arms (veteran iron so far): replaces the right arm only (side-aware body hiding, sleeve and glove dropped on that side), parts rigid on the arm and finger bones, pauldron on the collarbone |
| `src/armour/cyber.js` | Rough cyber mock-up for the posture test: piston leg, belt sockets and warp pouch, two back arms (placeholders) |
| `src/armour/armour.js` | Equip per slot on a rigged character, hair/face hiding, belt buckle and pouches, bulk stance |
| `src/armour/clipcheck.js` | Automatic clipping check over idle, run, swings, block and roll |
| `src/armour/preview.js` | The preview page |
| `tools/pack-chars.mjs` | Rebuilds `assets/chars/*.glb` from the CC0 packs (the glb files are not committed) |
