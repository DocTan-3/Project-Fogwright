# proto3d: how the pieces fit

Third-person 3D prototype. The existing simulation (`../src`) runs unchanged; this folder only draws it and turns keys, mouse or touch into the sim's input object.

World: sim `(x, y)` in tiles is three.js `(x, height, y)` in metres (1 tile = 1 m). Models face **+Z**, so `root.rotation.y = Math.atan2(dirX, dirSimY)`. Origin on the ground.

## Models (`models/`, by Opus)
- `scene3d.js`: `setupRenderer(renderer)`, `setupScene(scene, { shadow, range })` -> `{ follow(x,y,z) }` (call each frame with the camera's subject).
- `terrain3d.js`: `buildTerrain(map)` -> `{ group, heightAt(x,z), normalAt(x,z), raycast(origin, unitDir, max) -> distance|null, LEVEL_H }`.
- `props3d.js`: `buildProps(map, terrain)` -> `{ group, syncWalls(map) }`; draws every prop and ruin wall of the map. Call `syncWalls` after a `wall_down` event.
- `soldier3d.js`: `createSoldier({ trim, slots })` -> `{ root, muzzle, eject, update(dt, pose), fire() }`. `trim` = hex accent, `slots` = array of support role names or null for the helmet light ring. `muzzle`/`eject` are Object3Ds (use getWorldPosition). `pose = { vx, vz, pitch, aiming, running, reload, dead }`: vx/vz velocity in the soldier's own frame (m/s, +z forward, +x to the soldier's LEFT because the model faces +Z), pitch in radians (up positive), reload 0..1 progress or null, dead bool. The gun is part of the model; `fire()` kicks it once.
- `bugs3d.js`: `BUG_TYPES`, `BUG_SIZE[type] = { h, r }`, `createBug(type)` -> `{ root, update(dt, { speed, attack }), hit(), die(dirX, dirZ), dead }`. speed in m/s drives the legs, `attack` 0..1 is the strike (0 = none), `hit()` flashes, `die()` plays the collapse in later `update` calls and leaves a corpse.

## Systems (root of this folder, by Sonnet)
`game.js` (sim loop, interpolation, scenario), `camera.js`, `input.js`, `touch.js`, `fx.js`, `hud.js`, `sound.js`, `index.html`, `tools/build.mjs`.
