// The prototype: a scenario wrapper round the unchanged simulation (pure, runs headless), and the 3D front end.
import * as THREE from 'three';
import { createMission, step, spawnEnemy, shotLevel, isDowned, damagePlayer, moveWithCollision, solidForPlayer } from '../src/sim.js';
import { botInput } from '../src/bots.js';
import { bfs } from '../src/guards.js';
import { FLOOR, FS, WALL, solidAt, heightAt as levelAt, blocksShotAt } from '../src/map.js';
import { makeRng, rand, randInt } from '../src/rng.js';
import { WEAPONS, ENEMIES, RULES, TICK_RATE } from '../src/config.js';
import { setupRenderer, setupScene, setupReflections } from './models/scene3d.js';
import { buildTerrain } from './models/terrain3d.js';
import { buildProps } from './models/props3d.js';
import { createSoldier } from './models/soldier3d.js';
import { createBug, BUG_TYPES, BUG_SIZE } from './models/bugs3d.js';
import { SWING } from './models/melee3d.js';
import { CAMERA, createRig, updateRig, clampPitch, basis, soldierOpacity, rayCylinder, marchRay } from './camera.js';
import { createInput, moveFromStick, stickFromKeys, resolveAim } from './input.js';
import { createTouch, wantTouch } from './touch.js';
import { createFx } from './fx.js';
import { createHud } from './hud.js';
import { createSound } from './sound.js';

export const PROTO_TUNING = {
  // The sim's numbers are for a top-down view. Third person needs longer sight lines, so ONLY here:
  arRange: 45, //           m (sim: 14)
  arSpread: 0.012, //       (sim: 0.04)
  squadView: [28, 0.866], // bot squadmates' sight cone: length m, cos of half angle (sim: 15)
  // scenario
  seed: 'v3d-8', mapW: 112, mapH: 84,
  maxLiveBugs: 45, spawnMin: 18, spawnMax: 30, firstWaveSeconds: 5, breatherSeconds: 9, groupEverySeconds: 2.4,
  respawnSeconds: 5, waveHeal: 40,
  corpseSeconds: 12, corpseCap: 20,
  // how far a bug's middle stays from a soldier: the reach of its jaws, blades or horns (the sim lets bodies overlap)
  standoff: { skitter: 0.75, warrior: 1.2, spitter: 0.95, ravager: 1.9 },
  drawTicks: 5, // changing weapons takes this long before the new one can be used
};
export const PRIMARIES = ['assault_rifle', 'hammer']; // what the pause card offers
const DT = 1 / TICK_RATE;

// ---- Scenario (no DOM, no three) ----------------------------------------------------------------------------------
export function waveList(n, r) {
  const total = Math.min(72, 8 + 5 * n);
  const ravager = n >= 3 ? Math.min(5, Math.floor((n - 1) / 2)) : 0;
  const spitter = n >= 2 ? Math.round(total * 0.14) : 0;
  const warrior = Math.round(total * (n === 1 ? 0.25 : 0.32));
  const list = [...Array(total - ravager - spitter - warrior).fill('skitter'), ...Array(warrior).fill('warrior'), ...Array(spitter).fill('spitter')];
  for (let i = list.length - 1; i > 0; i--) { const j = randInt(r, i + 1); [list[i], list[j]] = [list[j], list[i]]; }
  for (let i = 0; i < ravager; i++) list.splice(Math.floor(list.length * (0.25 + (0.6 * i) / Math.max(1, ravager))), 0, 'ravager');
  return list;
}

function openSpot(map) {
  const reach = bfs(map, Math.floor(map.drop.x), Math.floor(map.drop.y));
  const cx = map.w / 2, cy = map.h / 2;
  const clear = (x, y, rad) => {
    const lvl = levelAt(map, x + 0.5, y + 0.5);
    for (let dy = -rad; dy <= rad; dy++) for (let dx = -rad; dx <= rad; dx++) {
      const tx = x + dx, ty = y + dy;
      if (tx < 1 || ty < 1 || tx >= map.w - 1 || ty >= map.h - 1 || map.tiles[ty * map.w + tx] !== FLOOR || solidAt(map, tx + 0.5, ty + 0.5) || levelAt(map, tx + 0.5, ty + 0.5) !== lvl) return false;
    }
    return true;
  };
  let best = null, bd = Infinity;
  for (let y = 8; y < map.h - 8; y++) for (let x = 8; x < map.w - 8; x++) {
    const d = (x - cx) ** 2 + (y - cy) ** 2;
    if (d < bd && reach[y * map.w + x] > 0 && clear(x, y, 4)) { bd = d; best = { x: x + 0.5, y: y + 0.5 }; }
  }
  return best ?? { ...map.drop };
}

export function createScenario(opts = {}) {
  const T = PROTO_TUNING;
  Object.assign(WEAPONS.assault_rifle, { range: T.arRange, spread: T.arSpread, view: T.squadView.slice() });
  const loadout = (i) => ({ primary: 'assault_rifle', ...(i === 0 && { primary: opts.primary ?? 'assault_rifle', secondary: 'saber' }), items: [], stratagems: [], backpack: 'none' });
  const state = createMission({
    mode: 'op', seed: opts.seed ?? T.seed, mapW: T.mapW, mapH: T.mapH, biomes: 1, pods: false,
    players: ['You', 'Hawk', 'Moss', 'Rook'].map((name, i) => ({ name, bot: i > 0, personality: i > 0 ? 'steady' : null, loadout: loadout(i) })),
  });
  // Keep only what has a finished 3D model: soldiers, the four bugs, terrain, map props and ruin walls.
  const map = state.map;
  for (const k of ['enemies', 'devices', 'props', 'pickups', 'zones', 'troopers', 'calls']) state[k] = [];
  map.tanks = []; map.spawners = []; map.salvage = []; map.objectives = [];
  Object.assign(state.op, { objectives: [], packs: [], breaches: [], nextAmbient: Infinity, nextBreach: Infinity, nextHeatAt: Infinity });
  for (const o of [state.sides, state.biomes]) if (o) for (const k of Object.keys(o)) if (Array.isArray(o[k])) o[k] = [];
  state.timeLimit = Infinity;
  state.extract.calledAt = state.extract.arriveAt = Infinity; // there is no extraction to call
  state._dirty = true;

  const start = openSpot(map);
  map.drop = { ...start };
  const spots = [[0, 0], [-1.6, -0.9], [1.6, -1.1], [0.2, -2.2]];
  state.players.forEach((p, i) => { p.x = start.x + spots[i][0]; p.y = start.y + spots[i][1]; });
  // look down the longest open view: a whole fan has to be clear, so the game never starts against a cliff
  const open = (a) => { let d = 0; while (d < 40 && !solidAt(map, start.x + Math.sin(a) * d, start.y + Math.cos(a) * d)) d += 0.5; return d; };
  let yaw = 0, far = -1;
  for (let k = 0; k < 24; k++) {
    const a = (k / 24) * Math.PI * 2;
    const d = [-0.6, -0.3, 0, 0.3, 0.6].reduce((n, o) => n + Math.min(24, open(a + o)), 0);
    if (d > far) { far = d; yaw = a; }
  }
  for (const p of state.players) { p.fx = Math.sin(yaw); p.fy = Math.cos(yaw); }

  const r = makeRng(`proto:${state.seed}`);
  const human = state.players[0];
  const sc = {
    state, human, start, startYaw: yaw, inputs: {}, newShots: [], wave: 0, queue: [], breather: T.firstWaveSeconds, lastSpawnTick: 0,
    respawnLeft: (p) => Math.max(0, T.respawnSeconds - (state.tick - p.downAt) * DT),
  };

  const stash = {}; // primaries the human has put away
  const centre = () => {
    if (human.alive) return human;
    return state.players.find((p) => p.alive) ?? human;
  };
  sc.spawnSpot = () => {
    const c = centre(), flow = state._flow;
    for (let tries = 0; tries < 160; tries++) {
      const a = rand(r) * Math.PI * 2, d = T.spawnMin + rand(r) * (T.spawnMax - T.spawnMin);
      const tx = Math.floor(c.x + Math.sin(a) * d), ty = Math.floor(c.y + Math.cos(a) * d), k = ty * map.w + tx;
      if (tx < 2 || ty < 2 || tx >= map.w - 2 || ty >= map.h - 2 || map.tiles[k] !== FLOOR || !flow || !(flow[k] < (tries < 110 ? 420 : 700))) continue; // tenths of a tile: prefer a short walk round the cliffs
      const x = tx + 0.5, y = ty + 0.5;
      let open = true;
      for (const [ox, oy] of [[0, 0], [0.8, 0], [-0.8, 0], [0, 0.8], [0, -0.8]]) if (solidAt(map, x + ox, y + oy)) open = false;
      if (!open || Math.hypot(x - c.x, y - c.y) < T.spawnMin || state.players.some((p) => p.alive && Math.hypot(p.x - x, p.y - y) < 14)) continue;
      return { x, y };
    }
    return null;
  };
  sc.spawn = (type, at) => {
    if (state.enemies.length >= T.maxLiveBugs) return null;
    spawnEnemy(state, type, at, 1, false);
    return state.enemies[state.enemies.length - 1];
  };

  // Bodies are solid here: a bug is held off at its standoff, faces the soldier and bites from there with the sim's own
  // damage and rate. This also lets the Ravager attack people; the sim only sends it at walls and devices.
  const blocked = (x, y, q) => solidAt(state.map, x - q, y) || solidAt(state.map, x + q, y) || solidAt(state.map, x, y - q) || solidAt(state.map, x, y + q);
  function contact() {
    for (const e of state.enemies) {
      if (e.dead) continue;
      const keep = T.standoff[e.type]; let near = null, nd = Infinity;
      for (const p of state.players) {
        if (!p.alive) continue;
        const dx = e.x - p.x, dy = e.y - p.y, d = Math.hypot(dx, dy) || 1e-3;
        if (d < nd) { nd = d; near = p; }
        if (d >= keep) continue;
        let give = Math.min(0.2, keep - d); // a Ravager is not shoved about: the soldier gives way
        if (e.type === 'ravager') { moveWithCollision(state, p, (-dx / d) * give * 0.75, (-dy / d) * give * 0.75, RULES.playerRadius, solidForPlayer); give *= 0.25; }
        const nx = e.x + (dx / d) * give, ny = e.y + (dy / d) * give;
        if (!blocked(nx, ny, e.r)) { e.x = nx; e.y = ny; } else if (!blocked(nx, e.y, e.r)) e.x = nx; else if (!blocked(e.x, ny, e.r)) e.y = ny;
      }
      if (!near || nd > keep + 0.25 || e.stunUntil > state.tick) continue;
      const want = Math.atan2(near.x - e.x, near.y - e.y), have = Math.atan2(e.fx, e.fy), off = Math.atan2(Math.sin(want - have), Math.cos(want - have)), a = have + Math.max(-0.2, Math.min(0.2, off));
      e.fx = Math.sin(a); e.fy = Math.cos(a); e.lastHit = state.tick; e.stuck = 0;
      if (e.type === 'spitter' || e.cd > 0 || Math.abs(off) > 0.7) continue;
      e.cd = ENEMIES[e.type].rate;
      state.events.push({ type: 'bug_attack', x: e.x, y: e.y, bug: e.type });
      damagePlayer(state, near, e.dmg, e);
    }
  }

  function director() {
    if (sc.breather > 0) {
      sc.breather -= DT;
      if (sc.breather <= 0) { sc.wave++; sc.queue = waveList(sc.wave, r); sc.groupIn = 0; state.events.push({ type: 'proto_wave', wave: sc.wave }); }
      return;
    }
    if (sc.queue.length) {
      if ((sc.groupIn -= DT) > 0) return;
      sc.groupIn = T.groupEverySeconds;
      const at = sc.spawnSpot();
      if (!at) return;
      const size = 3 + randInt(r, 4);
      for (let i = 0; i < size && sc.queue.length && state.enemies.length < T.maxLiveBugs; i++) { sc.spawn(sc.queue.shift(), at); sc.lastSpawnTick = state.tick; }
      return;
    }
    // cleared (or only a few lost stragglers left for a long while)
    if (!state.enemies.length || (state.enemies.length <= 3 && state.tick - sc.lastSpawnTick > TICK_RATE * 60)) {
      sc.breather = T.breatherSeconds;
      for (const p of state.players) {
        for (const g of p === human ? [p.guns[0], ...Object.values(stash)] : [p.guns[0]]) g.reserve = WEAPONS[g.id].reserve;
        if (p.alive) p.hp = Math.min(p.maxHp, p.hp + T.waveHeal);
      }
    }
  }

  function respawn(p) {
    const mate = state.players.find((q) => q !== p && q.alive);
    let x = mate ? mate.x : start.x, y = mate ? mate.y : start.y;
    for (const [ox, oy] of [[1.2, 0], [-1.2, 0], [0, 1.2], [0, -1.2]]) if (!solidAt(map, x + ox, y + oy) && !solidAt(map, x + ox * 0.6, y + oy * 0.6)) { x += ox; y += oy; break; }
    p.x = x; p.y = y; p.hp = p.maxHp; p.alive = true; p.gibbed = false; p.reviving = 0; p._px = x; p._py = y;
    const g = p.guns[0], w = WEAPONS[g.id]; g.mag = w.mag; g.reserve = w.reserve; g.reloadLeft = 0;
    state.events.push({ type: 'proto_respawn', id: p.id, x, y });
  }

  // Melee: the sim deals a melee weapon's damage on the tick of the click. Here the click starts the swing and the sim
  // is told to strike on the tick the blade gets there. The full cycle is still the weapon's own rate.
  sc.swing = null; sc.drawnAt = -99;
  let wantSlot = null, wantSwing = false;
  function meleeInput(inp) {
    const out = { ...inp }, now = state.tick + 1; // the tick this input belongs to
    if (!human.alive) { sc.swing = null; wantSlot = null; wantSwing = false; return out; }
    if (inp.slot !== undefined) wantSlot = inp.slot;
    delete out.slot;
    if (sc.swing && now > sc.swing.start + sc.swing.hit && wantSlot !== null) sc.swing = null; // past the blow, a switch may cut the recovery short
    if (sc.swing && now >= sc.swing.start + sc.swing.len) sc.swing = null;
    if (!sc.swing && wantSlot !== null) {
      if (wantSlot !== human.slot && human.guns[wantSlot]) { out.slot = wantSlot; out.fire = false; sc.drawnAt = now; human.guns[wantSlot].cd = Math.max(human.guns[wantSlot].cd, T.drawTicks); wantSwing = false; }
      wantSlot = null;
    }
    const g = human.guns[out.slot ?? human.slot], w = WEAPONS[g.id];
    if (!w.melee) return out;
    const late = sc.swing && now > sc.swing.start + sc.swing.hit;
    if (inp.fire && (!sc.swing || late)) wantSwing = true; // a click during the recovery is kept for the next swing
    out.fire = out.reload = false;
    if (!sc.swing && wantSwing && now >= sc.drawnAt + T.drawTicks) { const kind = g.id, len = w.rate; sc.swing = { kind, start: now, len, hit: Math.round(len * SWING[kind].hit) }; wantSwing = false; }
    if (sc.swing) { const t = now - sc.swing.start; if (t === sc.swing.hit) { out.fire = true; g.cd = 0; } }
    return out;
  }
  // a different primary from the pause card; the one put away keeps its rounds
  sc.setPrimary = (id) => {
    const old = human.guns[0], w = WEAPONS[id];
    if (old.id === id) return;
    stash[old.id] = old; old.reloadLeft = 0;
    human.guns[0] = stash[id] ?? { id, mag: w.mag, reserve: w.reserve, cd: 0, reloadLeft: 0, burstLeft: 0 };
    human.slot = 0; sc.swing = null; wantSlot = null; wantSwing = false; sc.drawnAt = state.tick;
    human.guns[0].cd = Math.max(human.guns[0].cd, T.drawTicks);
  };

  // one 20 Hz tick; `inp` is the human's input object
  sc.step = (inp = {}) => {
    inp = meleeInput(inp);
    const inputs = sc.inputs = { [human.id]: inp };
    for (const p of state.players) {
      if (!p.bot) continue;
      const b = botInput(state, p); // bots use nothing but the rifle: no swaps, items or calls
      inputs[p.id] = { mx: b.mx, my: b.my, run: b.run, ax: b.ax, ay: b.ay, fire: b.fire, reload: b.reload, interact: b.interact };
    }
    for (const o of [human, ...state.enemies]) { o._px = o.x; o._py = o.y; }
    for (const p of state.players) { p._px = p.x; p._py = p.y; }
    // shots can be born and die inside one tick: note each as it is pushed
    const list = state.shots, born = sc.newShots;
    born.length = 0;
    list.push = function (...s) { for (const q of s) { q._x0 = q.x; q._y0 = q.y; born.push(q); } return Array.prototype.push.apply(this, s); };
    step(state, inputs);
    delete list.push;
    contact();
    if (sc.swing && state.tick === sc.swing.start + sc.swing.hit - 2) state.events.push({ type: 'proto_whoosh', id: human.id, kind: sc.swing.kind });
    state.pickups.length = 0; // loot has no model here
    if (state.result) { state.result = null; delete state.endReason; state.events = state.events.filter((e) => e.type !== 'end'); }
    for (const p of state.players) if (!p.alive && sc.respawnLeft(p) <= 0) respawn(p);
    director();
    return state.events;
  };
  return sc;
}

// ---- Front end ----------------------------------------------------------------------------------------------------
const TRIM = ['#f0b43c', '#4fb3d9', '#8fc46b', '#d9724f'];
const QUALITY = [{ ratio: 0.75, shadow: 0, particles: 0.4 }, { ratio: 1, shadow: 1024, particles: 0.7 }, { ratio: 1.6, shadow: 2048, particles: 1 }];

// Top height of everything solid that is not ground: walls, mounds, spires, shells, crags. Read off the prop meshes.
function buildObstacles(map, group, terrain) {
  const RES = 2, W = map.w * RES, H = map.h * RES, top = new Float32Array(W * H).fill(-Infinity), solid = new Uint8Array(W * H);
  const FW = map.w * FS;
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    let s = map.tiles[Math.floor(y / RES) * map.w + Math.floor(x / RES)] === WALL;
    for (let j = 0; j < FS / RES; j++) for (let i = 0; i < FS / RES; i++) if (map.fine[(y * (FS / RES) + j) * FW + x * (FS / RES) + i]) s = true;
    if (s) for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) if (x + i >= 0 && y + j >= 0 && x + i < W && y + j < H) solid[(y + j) * W + x + i] = 1;
  }
  const a = new THREE.Vector3(), b = new THREE.Vector3(), c = new THREE.Vector3(), m = new THREE.Matrix4(), mi = new THREE.Matrix4();
  group.updateMatrixWorld(true);
  group.traverse((o) => {
    if (!o.isMesh) return;
    const pos = o.geometry.attributes.position, idx = o.geometry.index, n = idx ? idx.count : pos.count;
    for (let inst = 0; inst < (o.isInstancedMesh ? o.count : 1); inst++) {
      if (o.isInstancedMesh) { o.getMatrixAt(inst, mi); m.multiplyMatrices(o.matrixWorld, mi); } else m.copy(o.matrixWorld);
      for (let t = 0; t + 2 < n; t += 3) {
        a.fromBufferAttribute(pos, idx ? idx.getX(t) : t).applyMatrix4(m); b.fromBufferAttribute(pos, idx ? idx.getX(t + 1) : t + 1).applyMatrix4(m); c.fromBufferAttribute(pos, idx ? idx.getX(t + 2) : t + 2).applyMatrix4(m);
        const x0 = Math.max(0, Math.floor(Math.min(a.x, b.x, c.x) * RES)), x1 = Math.min(W - 1, Math.floor(Math.max(a.x, b.x, c.x) * RES));
        const z0 = Math.max(0, Math.floor(Math.min(a.z, b.z, c.z) * RES)), z1 = Math.min(H - 1, Math.floor(Math.max(a.z, b.z, c.z) * RES));
        if (x1 - x0 > 12 || z1 - z0 > 12) continue;
        const h = Math.max(a.y, b.y, c.y);
        for (let z = z0; z <= z1; z++) for (let x = x0; x <= x1; x++) if (solid[z * W + x] && h > top[z * W + x]) top[z * W + x] = h;
      }
    }
  });
  // a wall with no drawn geometry still blocks the camera
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) if (map.tiles[Math.floor(y / RES) * map.w + Math.floor(x / RES)] === WALL && top[y * W + x] === -Infinity) top[y * W + x] = terrain.heightAt((x + 0.5) / RES, (y + 0.5) / RES) + 1.6;
  const at = (x, z) => (x < 0 || z < 0 || x >= map.w || z >= map.h ? Infinity : top[Math.floor(z * RES) * W + Math.floor(x * RES)]);
  return {
    top: at,
    clearTile(tx, ty) { for (let j = 0; j < RES; j++) for (let i = 0; i < RES; i++) top[(ty * RES + j) * W + tx * RES + i] = -Infinity; },
  };
}

export function boot() {
  const $ = (id) => document.getElementById(id);
  const canvas = $('game');
  const touchMode = wantTouch();
  const renderer = new THREE.WebGLRenderer({ canvas, antialias: true, powerPreference: 'high-performance' });
  setupRenderer(renderer);
  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(65, 1, 0.08, 900);
  const lights = setupScene(scene, { shadow: 2048, range: 34 });
  setupReflections(renderer, scene);

  let sc, state, me;
  let terrain, props, obstacles, baseMap = null, primary = 'assault_rifle';
  const rig = createRig();
  const hud = createHud($('hud'));
  const sound = createSound();
  const fx = createFx(scene, (x, z) => terrain.heightAt(x, z));

  // ---- pause, quality -----------------------------------------------------------------------------------------
  let paused = false, held = false; // held = stopped by a test harness
  const setPaused = (p, card = true) => {
    paused = p;
    $('card').classList.toggle('on', p && card);
    if (p) { input.release(); touch?.release(); input.unlock(); sound.pause(true); } else { sound.pause(false); last = performance.now(); acc = 0; }
  };
  const input = createInput(canvas, rig, {
    isPaused: () => paused,
    togglePause: () => setPaused(!paused),
    lockLost: () => { if (!paused) setPaused(true); },
  });
  const touch = touchMode ? createTouch($('touch'), input.look, { togglePause: () => setPaused(true) }) : null;

  let tier = touchMode ? 1 : 2, qualityMode = 'auto', frameSum = 0, frameN = 0, raised = false;
  function resize() {
    const vv = window.visualViewport, w = Math.round(vv ? vv.width * vv.scale : innerWidth), h = Math.round(vv ? vv.height * vv.scale : innerHeight);
    document.documentElement.style.setProperty('--vw', `${w}px`); document.documentElement.style.setProperty('--vh', `${h}px`);
    renderer.setPixelRatio(Math.min(devicePixelRatio || 1, QUALITY[tier].ratio));
    renderer.setSize(w, h, false);
    camera.aspect = w / h; camera.updateProjectionMatrix();
  }
  function applyQuality(t) {
    tier = t;
    const q = QUALITY[t], sun = lights.sun;
    sun.castShadow = q.shadow > 0;
    if (q.shadow) { sun.shadow.mapSize.set(q.shadow, q.shadow); sun.shadow.map?.dispose(); sun.shadow.map = null; }
    fx.setDensity(q.particles);
    resize();
  }
  addEventListener('resize', resize);
  window.visualViewport?.addEventListener('resize', resize);
  $('quality').onchange = (e) => { qualityMode = e.target.value; if (qualityMode !== 'auto') applyQuality(Number(qualityMode)); };
  $('resume').onclick = () => { setPaused(false); if (!touchMode) input.lock(); };
  $('primary').innerHTML = PRIMARIES.map((id) => `<option value="${id}">${WEAPONS[id].name}</option>`).join('');
  $('primary').onchange = (e) => { primary = e.target.value; sc.setPrimary(primary); };
  $('restart').onclick = () => { restart(); setPaused(false); if (!touchMode) input.lock(); };
  document.addEventListener('visibilitychange', () => { if (document.hidden && !paused && !held) setPaused(true); });

  // ---- world, soldiers, bugs ------------------------------------------------------------------------------------
  const soldiers = [];
  const bugViews = new Map(), pool = Object.fromEntries(BUG_TYPES.map((t) => [t, []])), corpses = [];
  const tracked = Array.from({ length: 96 }, () => ({ s: null }));
  let aim = { x: 0, y: 1, z: 0, ax: 0, ay: 0, dist: 20 };

  function buildWorld() {
    const map = state.map;
    if (terrain) { scene.remove(terrain.group, props.group); for (const g of [terrain.group, props.group]) g.traverse((o) => o.geometry?.dispose()); }
    terrain = buildTerrain(map);
    props = buildProps(map, terrain);
    scene.add(terrain.group, props.group);
    obstacles = buildObstacles(map, props.group, terrain);
  }

  function releaseBug(v) {
    scene.remove(v.bug.root);
    if (v.bug.dead && !v.bug.reset) return; // a collapsed model with no way back is dropped
    v.bug.reset?.();
    pool[v.type].push(v.bug);
  }
  function bugView(e) {
    let v = bugViews.get(e.id);
    if (v) return v;
    const bug = pool[e.type].pop() ?? createBug(e.type);
    v = { bug, type: e.type, e, x: e.x, z: e.y, y: 0, rot: Math.atan2(e.fx, e.fy), attack: 0 };
    bug.root.position.set(e.x, terrain.heightAt(e.x, e.y), e.y); bug.root.rotation.set(0, v.rot, 0);
    scene.add(bug.root);
    bugViews.set(e.id, v);
    return v;
  }

  function restart() {
    const seed = PROTO_TUNING.seed;
    for (const v of bugViews.values()) releaseBug(v);
    bugViews.clear();
    for (const c of corpses) releaseBug(c);
    corpses.length = 0;
    for (const t of tracked) t.s = null;
    fx.clear(); hud.reset();
    sc = createScenario({ seed, primary }); state = sc.state; me = sc.human;
    // the map is the same every time, but walls may have fallen
    const walls = state.map.tiles.join('');
    if (baseMap !== walls) { baseMap = walls; buildWorld(); } else if (terrain.dirtyWalls) { buildWorld(); }
    if (!soldiers.length) {
      state.players.forEach((p, i) => {
        const s = createSoldier({ trim: TRIM[i], slots: [null, null, null, null] });
        scene.add(s.root);
        soldiers.push({ s, mats: [], rot: 0, vx: 0, vz: 0, opacity: 1 });
      });
      // your own soldier fades when the lens gets close. Materials the squad shares are copied first; its own are
      // left alone, so the model can keep animating them.
      const shared = new Set();
      for (const v of soldiers.slice(1)) v.s.root.traverse((o) => { for (const m of [].concat(o.material ?? [])) shared.add(m); });
      const copies = new Map(), own = new Set();
      const mine = (m) => { if (shared.has(m)) { if (!copies.has(m)) copies.set(m, m.clone()); m = copies.get(m); } own.add(m); return m; };
      soldiers[0].s.root.traverse((o) => { if (o.material) o.material = Array.isArray(o.material) ? o.material.map(mine) : mine(o.material); });
      for (const m of own) { m.userData.baseOpacity = m.opacity; m.userData.baseTransparent = m.transparent; }
      soldiers[0].mats = [...own];
    }
    state.players.forEach((p, i) => { p._px = p.x; p._py = p.y; soldiers[i].rot = Math.atan2(p.fx, p.fy); });
    rig.yaw = sc.startYaw; rig.pitch = -0.08; rig.k = rig.shoulderK = 1; rig.side = rig.sideNow = 1; rig.aim = 0;
    acc = 0;
    syncCamera(0, 1);
    updateAim();
  }

  // ---- camera and aim -------------------------------------------------------------------------------------------
  const feet = new THREE.Vector3(), fwd = new THREE.Vector3(), look = new THREE.Vector3();
  const blocked = (x, y, z) => y < terrain.heightAt(x, z) + 0.18 || y < obstacles.top(x, z) + 0.1;
  const solidOnly = (x, y, z) => y < obstacles.top(x, z);
  const lerp = (a, b, t) => a + (b - a) * t;
  let aimForced = null, fireForced = false;

  function syncCamera(dt, alpha) {
    feet.set(lerp(me._px ?? me.x, me.x, alpha), 0, lerp(me._py ?? me.y, me.y, alpha));
    feet.y = terrain.heightAt(feet.x, feet.z);
    const melee = !!WEAPONS[me.guns[me.slot].id].melee, aiming = !melee && (aimForced ?? (input.aim || !!touch?.aim));
    rig.wideTo = melee ? 1 : 0;
    updateRig(rig, feet, aiming && me.alive, dt, blocked);
    camera.position.set(rig.x, rig.y, rig.z);
    const b = basis(rig.yaw, rig.pitch + rig.kick);
    look.set(rig.x + b.fx, rig.y + b.fy, rig.z + b.fz);
    camera.lookAt(look);
    if (Math.abs(camera.fov - rig.fov) > 0.05) { camera.fov = rig.fov; camera.updateProjectionMatrix(); }
    camera.updateMatrixWorld();
  }

  function updateAim() {
    camera.getWorldDirection(fwd);
    // start the ray level with the soldier: nothing between the lens and the soldier can be a target
    const skip = Math.max(0, rig.headDist * 0.85);
    const ox = rig.x + fwd.x * skip, oy = rig.y + fwd.y * skip, oz = rig.z + fwd.z * skip, MAX = PROTO_TUNING.arRange;
    let dist = MAX, bug = null;
    const tg = terrain.raycast({ x: ox, y: oy, z: oz }, fwd, dist);
    if (tg !== null) dist = tg;
    const tw = marchRay(ox, oy, oz, fwd.x, fwd.y, fwd.z, dist, solidOnly, 0.25);
    if (tw !== null) dist = tw;
    for (const v of bugViews.values()) {
      const s = BUG_SIZE[v.type];
      const t = rayCylinder(ox, oy, oz, fwd.x, fwd.y, fwd.z, v.x, v.y, v.z, s.r, s.h);
      if (t !== null && t < dist) { dist = t; bug = v; }
    }
    const hit = { x: ox + fwd.x * dist, y: oy + fwd.y * dist, z: oz + fwd.z * dist };
    const to = resolveAim(me, rig.yaw, hit, bug ? { vx: bug.x, vz: bug.z, x: bug.e.x, y: bug.e.y, r: bug.e.r } : null);
    aim = { x: hit.x, y: to.forward ? feet.y + 1.35 : hit.y, z: hit.z, ax: to.x, ay: to.y, bug, dist };
    // would the flat sim stop the shot before it gets there?
    const dx = to.x - me.x, dy = to.y - me.y, d = Math.hypot(dx, dy), lvl = shotLevel(state, me.x, me.y, to.x, to.y).lvl;
    let stop = false;
    for (let s = 0.4; s < d - 2.2 && !stop; s += 0.25) stop = blocksShotAt(state.map, me.x + (dx / d) * s, me.y + (dy / d) * s, lvl);
    hud.blocked(stop && !WEAPONS[me.guns[me.slot].id].melee);
  }

  // ---- one sim tick ------------------------------------------------------------------------------------------------
  function humanInput() {
    let { sx, sy } = stickFromKeys(input.keys);
    let run = input.keys.has('ShiftLeft') || input.keys.has('ShiftRight');
    if (touch && (touch.sx || touch.sy)) { sx = touch.sx; sy = touch.sy; run = touch.run; }
    const { mx, my } = moveFromStick(sx, sy, rig.yaw);
    const inp = { mx, my, run, ax: aim.ax, ay: aim.ay, fire: fireForced || input.fire || input.click || !!touch?.click || input.keys.has('KeyF') || !!touch?.fire, reload: input.reload || !!touch?.reload, interact: input.interact };
    if (input.slot !== null) inp.slot = input.slot; else if (input.swap || touch?.swap) inp.slot = me.slot === 0 ? 1 : 0;
    input.reload = input.interact = input.swap = input.click = false; input.slot = null; if (touch) touch.reload = touch.swap = touch.click = false;
    return inp;
  }

  const hurtFrom = { x: 0, z: 0 };
  function tick() {
    updateAim();
    const inp = humanInput();
    const events = sc.step(inp);
    // shots born this tick
    for (const s of sc.newShots) {
      const t = tracked.find((q) => !q.s);
      if (!t) break;
      const own = state.players.find((p) => p.id === s.owner && s.team === 'p');
      Object.assign(t, { s, x: s._x0, z: s._y0, px: s._x0, pz: s._y0, done: false, travel: 0, hits: 0, offX: 0, offZ: 0, offY: 0, mine: own === me });
      if (s.team === 'p') {
        const i = own.id - 1, muz = soldiers[i].muzzle ?? (soldiers[i].muzzle = new THREE.Vector3());
        soldiers[i].s.root.updateMatrixWorld(true);
        soldiers[i].s.muzzle.getWorldPosition(muz);
        t.offX = muz.x - s._x0; t.offZ = muz.z - s._y0; t.y0 = muz.y;
        if (own === me) { t.aimY = aim.y; t.aimD = Math.max(1, Math.hypot(aim.x - s._x0, aim.z - s._y0)); t.ground = !aim.bug; } else {
          const bi = sc.inputs[own.id];
          t.aimD = Math.max(1, Math.hypot(bi.ax - s._x0, bi.ay - s._y0)); t.aimY = terrain.heightAt(bi.ax, bi.ay) + 0.6; t.ground = false;
        }
      } else {
        const v = bugViews.get(s.owner);
        let d = 6, ty = 0, best = 99;
        for (const p of state.players) { const dd = Math.hypot(p.x - s._x0, p.y - s._y0); const off = Math.abs((p.x - s._x0) * s.vy - (p.y - s._y0) * s.vx) / (Math.hypot(s.vx, s.vy) * Math.max(1, dd)); if (p.alive && off < best) { best = off; d = dd; ty = terrain.heightAt(p.x, p.y) + 1.1; } }
        t.y0 = (v ? v.y : terrain.heightAt(s._x0, s._y0)) + BUG_SIZE.spitter.h * 0.75; t.aimY = ty || t.y0 - 0.3; t.aimD = Math.max(1, d);
      }
    }
    // where each shot is now, and how it ended
    for (const t of tracked) {
      const s = t.s;
      if (!s) continue;
      if (t.done) { t.s = null; continue; }
      t.px = t.x; t.pz = t.z;
      if (!s.dead) { t.x = s.x; t.z = s.y; } else {
        t.done = true;
        let ex = s.x, ez = s.y, wall = false;
        if (Math.hypot(ex - t.px, ez - t.pz) < 1e-6) { // the sim leaves the position alone when rock stopped it
          for (let k = 1; k <= 12; k++) {
            const qx = t.px + (s.vx * k) / 12, qz = t.pz + (s.vy * k) / 12;
            ex = qx; ez = qz;
            if (blocksShotAt(state.map, qx, qz, s.lvl ?? 0)) { wall = true; break; }
          }
        }
        t.x = ex; t.z = ez; t.wall = wall;
      }
      t.travel += Math.hypot(t.x - t.px, t.z - t.pz);
      const y = shotY(t, t.x, t.z);
      if (s.team === 'p') {
        if (s.hit.length > t.hits) { // flesh
          t.hits = s.hit.length;
          const v = bugViews.get(s.hit[s.hit.length - 1]);
          if (v) {
            const h = BUG_SIZE[v.type].h, by = Math.min(v.y + h * 0.9, Math.max(v.y + h * 0.3, y));
            t.aimY = by; t.aimD = Math.max(1, t.travel);
            if (t.mine) hud.hit(!state.enemies.some((e) => e.id === v.e.id));
          }
        }
        if (t.done && t.wall) fx.spark(t.x, Math.max(y, terrain.heightAt(t.x, t.z) + 0.1), t.z, -s.vx * 0.3, -s.vy * 0.3);
        // the round passes the crosshair's spot on the ground: kick up dirt there
        if (t.ground && t.travel >= t.aimD) { t.ground = false; const gy = terrain.heightAt(aim.x, aim.z); if (t.mine && t.aimY - gy < 0.3) fx.dust(aim.x, gy, aim.z, 3); }
      } else if (t.done) fx.acidSplash(t.x, y, t.z);
    }
    // events
    const blow = events.find((e) => e.type === 'shot' && e.id === me.id && WEAPONS[e.kind].melee); // your weapon lands this tick
    let struck = 0, killed = false;
    for (const e of events) {
      if (e.type === 'proto_whoosh') sound.whoosh(e.kind === 'hammer' ? 1 : 0);
      else if (e === blow) {
        const heavy = e.kind === 'hammer', x = me.x + me.fx * 1.35, z = me.y + me.fy * 1.35, y = terrain.heightAt(x, z);
        if (heavy) { fx.dust(x, y, z, struck ? 8 : 14); rig.kick = Math.min(0.05, rig.kick + 0.035); } else if (struck) rig.kick = Math.min(0.03, rig.kick + 0.012);
        if (struck || heavy) sound.thud(heavy ? 1 : 0, struck ? 1 : 0.6);
      } else if (e.type === 'shot') {
        const p = state.players[e.id - 1], v = soldiers[e.id - 1];
        v.s.fire(); v.s.root.updateMatrixWorld(true);
        const mz = v.s.muzzle.getWorldPosition(TMP);
        fx.muzzle(mz, p.fx, p.fy, p === me);
        v.s.eject.getWorldPosition(TMP);
        fx.brass(TMP, -p.fy, p.fx);
        const [loud, pan] = hear(p.x, p.y, 45);
        sound.play('ar_fire', p === me ? 0.55 : loud * 0.3, pan, 1);
        if (p === me) rig.kick = Math.min(0.03, rig.kick + (rig.aim > 0.5 ? 0.006 : 0.01));
      } else if (e.type === 'hit' || e.type === 'kill') {
        const v = bugViews.get(e.id), s = BUG_SIZE[e.enemy];
        const by = (v ? v.y : terrain.heightAt(e.x, e.y)) + s.h * 0.55;
        if (blow && Math.hypot(e.x - me.x, e.y - me.y) < WEAPONS[blow.kind].melee.range + 1.4) { // close enough to be yours
          struck++; killed ||= e.type === 'kill'; hud.hit(killed);
          fx.spark(e.x - e.dx * 0.2, by, e.y - e.dy * 0.2, -e.dx, -e.dy);
        }
        fx.blood(e.x - e.dx * e.max * 0, by, e.y, e.dx, e.dy, e.type === 'kill');
        const [loud, pan] = hear(e.x, e.y, 34), rate = e.enemy === 'ravager' ? 0.75 : e.enemy === 'skitter' ? 1.15 : 1;
        if (e.type === 'kill') {
          sound.play('bug_death', loud * 0.6, pan, rate, 0.07);
          if (v) { bugViews.delete(e.id); v.bug.die(e.dx, e.dy); v.t = 0; v.sink = 0; corpses.push(v); }
        } else { v?.bug.hit(); sound.play(Math.random() < 0.5 ? 'bug_hurt1' : 'bug_hurt2', loud * 0.4, pan, rate, 0.11); }
      } else if (e.type === 'deflect') fx.spark(e.x, terrain.heightAt(e.x, e.y) + 0.9, e.y);
      else if (e.type === 'bug_attack') {
        let best = null, bd = 0.6;
        for (const v of bugViews.values()) { const d = Math.hypot(v.e.x - e.x, v.e.y - e.y); if (v.type === e.bug && d < bd) { bd = d; best = v; } }
        if (best) { best.attack = 0.42; best.since = best.held = 0; }
        const [loud, pan] = hear(e.x, e.y, 30);
        sound.play(e.bug === 'ravager' ? 'bug_low' : e.bug === 'spitter' ? 'bug_alien1' : 'bug_attack', loud * 0.55, pan, e.bug === 'skitter' ? 1.15 : 1, 0.09);
      } else if (e.type === 'reload_start') { const p = state.players[e.id - 1]; const [loud, pan] = hear(p.x, p.y, 20); sound.play('ar_reload', p === me ? 0.6 : loud * 0.3, pan); }
      else if (e.type === 'player_hit' && e.x === me.x && e.y === me.y) {
        let src = null, bd = 3.5;
        for (const t of tracked) if (t.s && t.done && t.s.team === 'e' && Math.hypot(t.x - me.x, t.z - me.y) < 2.5) src = { x: me.x - t.s.vx * 4, y: me.y - t.s.vy * 4 };
        if (!src) for (const q of state.enemies) { const d = Math.hypot(q.x - me.x, q.y - me.y); if (d < bd) { bd = d; src = q; } }
        if (!src) for (const t of tracked) if (t.s && t.s.team === 'p' && !t.mine && Math.hypot(t.x - me.x, t.z - me.y) < 2.5) src = { x: me.x - t.s.vx * 4, y: me.y - t.s.vy * 4 };
        hurtFrom.x = src ? src.x - me.x : me.fx; hurtFrom.z = src ? src.y - me.y : me.fy;
        hud.hurt(hurtFrom.x, hurtFrom.z, e.dmg / 40);
      } else if (e.type === 'wall_down') {
        props.syncWalls(state.map); obstacles.clearTile(Math.floor(e.x), Math.floor(e.y)); terrain.dirtyWalls = true;
        fx.dust(e.x, terrain.heightAt(e.x, e.y), e.y, 18);
      } else if (e.type === 'proto_respawn') soldiers[e.id - 1].rot = Math.atan2(state.players[e.id - 1].fx, state.players[e.id - 1].fy);
    }
  }
  const TMP = new THREE.Vector3();
  function hear(x, y, range) {
    const dx = x - rig.x, dz = y - rig.z, d = Math.hypot(dx, dz);
    return [Math.max(0, 1 - d / range) ** 1.3, d > 0.5 ? (-dx * Math.cos(rig.yaw) + dz * Math.sin(rig.yaw)) / d * 0.7 : 0];
  }
  // height of a drawn round at sim point (x, z): from the muzzle toward the height it was aimed at, never under ground
  function shotY(t, x, z) {
    const d = Math.hypot(x - t.s._x0, z - t.s._y0), k = Math.min(1, d / t.aimD);
    let y = t.y0 + (t.aimY - t.y0) * k;
    if (t.s.team === 'e') y += Math.sin(Math.PI * Math.min(1, d / t.aimD)) * Math.min(1.6, t.aimD * 0.14);
    return Math.max(y, terrain.heightAt(x, z) + (t.s.team === 'e' ? 0.12 : 0.2));
  }

  // ---- visuals at display rate -------------------------------------------------------------------------------------
  const bodyAim = { d: 0, pitch: 0 };
  const pose = { vx: 0, vz: 0, pitch: 0, aiming: false, running: false, reload: null, dead: false };
  const bugAnim = { vx: 0, vz: 0, attack: 0, slopeX: 0, slopeZ: 0 }, STILL = {}, STRIKE_TIME = { skitter: 0.42, warrior: 0.6, spitter: 0.6, ravager: 0.85 }; // seconds
  const angleTo = (from, to, t) => from + Math.atan2(Math.sin(to - from), Math.cos(to - from)) * t;
  // how the ground rises to the side and ahead of a body at (x, z) facing (s, c)
  function setSlope(o, x, z, s, c) {
    const d = 0.35, gx = (terrain.heightAt(x + d, z) - terrain.heightAt(x - d, z)) / (2 * d), gz = (terrain.heightAt(x, z + d) - terrain.heightAt(x, z - d)) / (2 * d);
    o.slopeX = Math.max(-0.7, Math.min(0.7, gx * c - gz * s)); o.slopeZ = Math.max(-0.7, Math.min(0.7, gx * s + gz * c));
  }
  function visuals(dt, alpha) {
    syncCamera(dt, alpha);
    const k = dt > 0 ? 1 - Math.exp(-14 * dt) : 1;
    state.players.forEach((p, i) => {
      const v = soldiers[i], x = lerp(p._px ?? p.x, p.x, alpha), z = lerp(p._py ?? p.y, p.y, alpha), mine = p === me;
      v.s.root.position.set(x, terrain.heightAt(x, z), z);
      const face = mine ? rig.yaw : Math.atan2(p.fx, p.fy);
      // your own soldier turns with the camera on every drawn frame. The point being faced glides in and out with the
      // crosshair's distance, so sweeping past a near rock does not jerk the body; shots still go to the exact point.
      if (mine && p.alive) {
        const want = Math.max(5, rig.headDist * 0.85 + aim.dist); bodyAim.d = dt > 0 ? bodyAim.d + (want - bodyAim.d) * (1 - Math.exp(-7 * dt)) : bodyAim.d || want;
        const b = basis(rig.yaw, rig.pitch), px = rig.x + b.fx * bodyAim.d, py = rig.y + b.fy * bodyAim.d, pz = rig.z + b.fz * bodyAim.d;
        bodyAim.pitch = Math.atan2(py - (feet.y + 1.4), Math.max(2, Math.hypot(px - x, pz - z)));
        v.rot = angleTo(v.rot, Math.atan2(px - x, pz - z), dt > 0 ? 1 - Math.exp(-32 * dt) : 1);
      } else if (!mine) v.rot = angleTo(v.rot, face, k);
      v.s.root.rotation.y = v.rot;
      let wx = (p.x - (p._px ?? p.x)) * TICK_RATE, wz = (p.y - (p._py ?? p.y)) * TICK_RATE;
      if (Math.hypot(wx, wz) > 12) wx = wz = 0;
      const s = Math.sin(v.rot), c = Math.cos(v.rot);
      v.vz = wx * s + wz * c; v.vx = wx * c - wz * s; // exact, so planted feet hold still; the model does its own smoothing
      setSlope(pose, x, z, s, c);
      const g = p.guns[p.slot], w = WEAPONS[g.id], inp = sc.inputs[p.id], sg = mine ? sc.swing : null;
      pose.vx = v.vx; pose.vz = v.vz; pose.dead = !p.alive; pose.running = p.running;
      pose.pitch = mine ? clampPitch(bodyAim.pitch) : 0;
      pose.melee = w.melee ? g.id : null; pose.rifle = !WEAPONS[p.guns[0].id].melee;
      pose.swing = sg && p.alive ? Math.min(1, Math.max(0, (state.tick - sg.start + alpha) / sg.len)) : null;
      pose.aiming = !w.melee && (mine ? rig.aim > 0.4 || !!inp?.fire : !!inp?.fire);
      pose.reload = g.reloadLeft > 0 ? 1 - g.reloadLeft / w.reload : null;
      v.s.update(dt, pose);
      if (mine) {
        const op = soldierOpacity(rig.headDist);
        if (Math.abs(op - v.opacity) > 0.02 || (op === 1 && v.opacity !== 1)) {
          v.opacity = op;
          for (const m of v.mats) { const tr = op < 1 || m.userData.baseTransparent; if (m.transparent !== tr) { m.transparent = tr; m.needsUpdate = true; } m.opacity = m.userData.baseOpacity * op; }
        }
      }
    });
    // bugs
    for (const [id, v] of bugViews) if (!state.enemies.includes(v.e)) { bugViews.delete(id); releaseBug(v); }
    for (const e of state.enemies) {
      const v = bugView(e);
      v.x = lerp(e._px ?? e.x, e.x, alpha); v.z = lerp(e._py ?? e.y, e.y, alpha); v.y = terrain.heightAt(v.x, v.z);
      v.bug.root.position.set(v.x, v.y, v.z);
      v.rot = angleTo(v.rot, Math.atan2(e.fx, e.fy), k);
      v.bug.root.rotation.y = v.rot;
      // a biting bug draws back while its next bite is about to be ready, holds, and strikes on the tick the damage lands
      const len = STRIKE_TIME[v.type]; v.since = (v.since ?? 9) + dt;
      if (v.attack === 0 && v.since < 2.5 && e.cd > 0 && e.cd / TICK_RATE <= len * 0.4) v.attack = 0.001;
      if (v.attack > 0) { const wait = v.attack < 0.4; v.attack += dt / len; if (wait && v.attack >= 0.4) { v.attack = 0.399; v.held = (v.held ?? 0) + dt; if (v.held > 0.25) v.attack = v.held = 0; } if (v.attack >= 1) v.attack = 0; }
      const bx = (e.x - (e._px ?? e.x)) * TICK_RATE, bz = (e.y - (e._py ?? e.y)) * TICK_RATE, bs = Math.sin(v.rot), bc = Math.cos(v.rot);
      bugAnim.vz = bx * bs + bz * bc; bugAnim.vx = bx * bc - bz * bs; bugAnim.attack = v.attack; setSlope(bugAnim, v.x, v.z, bs, bc);
      v.bug.update(dt, bugAnim);
    }
    for (let i = corpses.length - 1; i >= 0; i--) {
      const c = corpses[i];
      c.t += dt;
      if (c.t < 2.5) c.bug.update(dt, STILL);
      const over = corpses.length - i > PROTO_TUNING.corpseCap;
      if (c.t > PROTO_TUNING.corpseSeconds || over) {
        c.sink += dt * 0.6; c.bug.root.position.y = c.y - c.sink;
        if (c.sink > BUG_SIZE[c.type].h || over) { releaseBug(c); corpses.splice(i, 1); }
      }
    }
    // rounds
    fx.beginTracers();
    let globs = 0;
    for (const t of tracked) {
      if (!t.s) continue;
      const hx = lerp(t.px, t.x, alpha), hz = lerp(t.pz, t.z, alpha);
      if (t.s.team === 'e') { fx.glob(globs++, hx, shotY(t, hx, hz), hz); continue; }
      const dx = t.x - t.px, dz = t.z - t.pz, l = Math.hypot(dx, dz);
      if (l < 1e-4) continue;
      const travelled = Math.hypot(hx - t.s._x0, hz - t.s._y0), tail = Math.max(0, travelled - 1.9);
      const bx = hx - (dx / l) * (travelled - tail), bz = hz - (dz / l) * (travelled - tail);
      const o0 = Math.max(0, 1 - tail / 5), o1 = Math.max(0, 1 - travelled / 5); // slides from the muzzle onto the sim's line
      fx.tracer(bx + t.offX * o0, shotY(t, bx, bz), bz + t.offZ * o0, hx + t.offX * o1, shotY(t, hx, hz), hz + t.offZ * o1);
    }
    fx.endTracers(); fx.endGlobs(globs);
    fx.update(dt);
    fx.setViewport(renderer.domElement.height, camera.fov);
    lights.follow(feet.x, feet.y, feet.z);
    // HUD
    const inp = sc.inputs[me.id];
    hud.update(dt, { state, me, players: state.players, yaw: rig.yaw, wave: sc.wave, breather: sc.breather, downLeft: sc.respawnLeft(me), spread: 5 + (inp?.fire ? 5 : 0) + (me.running ? 7 : 0) - rig.aim * 2 });
    const moving = Math.hypot(me.x - (me._px ?? me.x), me.y - (me._py ?? me.y)) > 0.02 && me.alive && !paused;
    sound.footsteps(moving, me.running);
  }

  // ---- loop ------------------------------------------------------------------------------------------------------
  let acc = 0, last = performance.now(), hinted = false;
  function advance(dt) {
    acc += dt;
    while (acc >= DT) { tick(); acc -= DT; }
    visuals(dt, acc / DT);
    renderer.render(scene, camera);
  }
  function frame(now) {
    requestAnimationFrame(frame);
    const raw = (now - last) / 1000, dt = Math.min(0.1, raw);
    last = now;
    if (held || paused) return;
    advance(dt);
    if (qualityMode === 'auto' && raw < 0.5) {
      frameSum += raw; if (++frameN >= 90) {
        const avg = frameSum / frameN; frameSum = frameN = 0;
        if (avg > 0.024 && tier > 0) { applyQuality(tier - 1); raised = true; } else if (avg < 0.0175 && tier < 2 && !raised) { raised = true; applyQuality(tier + 1); }
      }
    }
  }

  applyQuality(tier);
  restart();
  resize();
  visuals(0, 1);
  renderer.render(scene, camera);
  if (!hinted) { hinted = true; hud.hint(touchMode ? 'II — controls' : 'Click to take control · Esc — controls'); }
  requestAnimationFrame(frame);

  window.__v3d = {
    get state() { return state; },
    get player() { return me; },
    get scenario() { return sc; },
    rig, renderer, scene, camera,
    get aim() { return aim; },
    step(n = 1) {
      held = true;
      for (let i = 0; i < n; i++) { tick(); visuals(DT, 1); }
      visuals(0, 1);
      renderer.render(scene, camera);
      return state.tick;
    },
    setLook(yaw, pitch = 0) { rig.yaw = yaw; rig.pitch = clampPitch(pitch); syncCamera(0, 1); updateAim(); },
    setAim(on) { aimForced = on; syncCamera(0, 1); updateAim(); },
    setFire(on) { fireForced = on; },
    spawn(type, dist = 10, angle = 0) {
      const a = rig.yaw + angle, e = sc.spawn(type, { x: me.x + Math.sin(a) * dist, y: me.y + Math.cos(a) * dist });
      if (e) visuals(0, 1);
      return e?.id ?? null;
    },
    advance(dt) { held = true; advance(dt); }, // one drawn frame, as in play
    setPaused,
    hold() { held = true; },
    release() { held = false; last = performance.now(); },
  };
}
