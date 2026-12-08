// Squad Defense: code-drawn top-down bug art (soft-shaded realism, same look as
// soldier.js). Canvas 2D only, no images. No game imports.
//
//   import { drawBug } from './art/bugs.js';
//   drawBug(ctx, screenX, screenY, sizePx, {
//     kind: 'warrior',   // skitter | warrior | spitter | ravager | broodmother | nest | burrower | bomber | shrieker
//     pose: 'walk',      // idle | walk | attack | dead   (+ 'emerge' for burrower, 'spawn' for nest)
//     facing: angleRad,  // 0 = east, canvas y down
//     t: seconds,        // animation clock
//     elite: false,      // armored crest, darker shell, glowing veins
//     hp: 1,             // 0..1: cracks and leaking glow below about 0.6
//     scheme: 'rust',    // rust | violet | bone   (color scheme)
//     seed: 0,           // per-bug variation (gait phase, small shape jitter)
//   });
//
// Local drawing space: the bug faces +x, +y is its right side, 1 unit = size/72 px.

import {
  TAU, rng, clamp, lerp, ease, light, dark, mix, alpha,
  ell, capsule, poly, smooth, lightFor, blob, painter, ik,
} from './kit.js';

const UNITS = 72;
const SHADOW_OFFSET = [5, 7];

// ---------------------------------------------------------- color schemes ---
export const SCHEMES = {
  rust: {
    name: 'Rust chitin, acid green',
    shell: '#8a3f26', plate: '#6a2a18', under: '#b86d43', joint: '#3a1a10', claw: '#ead9b8',
    glow: '#9dff3c', eye: '#dcff70', sac: '#5fc021', goo: '#2a3b12', outline: 'rgba(14,5,2,0.88)',
  },
  violet: {
    name: 'Black-purple, magenta',
    shell: '#4b2f60', plate: '#33204a', under: '#73507f', joint: '#1c1028', claw: '#dccbe8',
    glow: '#ff4fc8', eye: '#ff9ae6', sac: '#c02f95', goo: '#2a1230', outline: 'rgba(6,2,10,0.88)',
  },
  bone: {
    name: 'Bone and tan, amber',
    shell: '#bba27a', plate: '#957c58', under: '#dcc8a0', joint: '#4f3f2a', claw: '#3b2e1e',
    glow: '#ffa53a', eye: '#ffd46a', sac: '#d07a1c', goo: '#3a2a14', outline: 'rgba(20,12,4,0.85)',
  },
};

// elites: darker, redder shell, bone crests, brighter veins
function elitePal(p) {
  return { ...p, shell: mix(dark(p.shell, 0.28), '#5a0f12', 0.25), plate: dark(p.plate, 0.38), under: dark(p.under, 0.2), crest: p.claw };
}

// Bug list with the game's ids. `game` marks bugs already in config.js.
export const BUGS = {
  skitter: { name: 'Skitterling', role: 'Swarm', game: true, blurb: 'Small, fast, comes in floods. Snapping mandibles.' },
  warrior: { name: 'Warrior Bug', role: 'Melee', game: true, blurb: 'Four long legs and two scythe arms that stab.' },
  spitter: { name: 'Acid Spitter', role: 'Ranged', game: true, blurb: 'Glowing acid sac; squeezes and spits from its nozzle.' },
  ravager: { name: 'Ravager', role: 'Heavy', game: true, blurb: 'Beetle tank with a plow horn; rams turrets and walls.' },
  broodmother: { name: 'Broodmother', role: 'Boss', game: true, blurb: 'Huge egg-laden queen with crushing claws and riders.' },
  nest: { name: 'Bug Nest', role: 'Structure', game: true, blurb: 'Ribbed hive mound in a goo pool; spawns bugs.' },
  burrower: { name: 'Burrower', role: 'New: ambusher', game: false, blurb: 'Segmented worm that tunnels and bursts up from the ground.' },
  bomber: { name: 'Bile Bomber', role: 'New: flyer', game: false, blurb: 'Buzzing flyer with a bile sac it drops on groups.' },
  shrieker: { name: 'Shrieker', role: 'New: support', game: false, blurb: 'Fans its frill and screams; nearby bugs speed up.' },
};
// Suggested armor per facing (for the build). 0 = none .. 4 = only anti-tank.
// Front and sides are plated; the rear is the soft weak spot. Elites add +1 front/side.
export const BUG_ARMOR = {
  // Game bugs match ENEMIES[*].armor in src/config.js (front, side, rear); keep them in step.
  skitter: { front: 0, side: 0, rear: 0 }, warrior: { front: 1, side: 0, rear: 0 },
  spitter: { front: 0, side: 0, rear: 0 }, ravager: { front: 2, side: 1, rear: 0 },
  plated_warrior: { front: 2, side: 1, rear: 0 }, stalker: { front: 0, side: 0, rear: 0 }, bile_spitter: { front: 1, side: 0, rear: 0 }, bulwark: { front: 3, side: 2, rear: 1 },
  broodmother: { front: 3, side: 2, rear: 1 }, nest: { front: 2, side: 2, rear: 2 },
  // biome structures (drawn in client/biomeart.js, not as bugs)
  brood_mouth: { front: 0, side: 0, rear: 0 }, brood_pod: { front: 1, side: 1, rear: 1 }, hard_pod: { front: 2, side: 2, rear: 2 },
  spore_sac: { front: 0, side: 0, rear: 0 }, vent: { front: 0, side: 0, rear: 0 },
  burrower: { front: 2, side: 1, rear: 0 }, bomber: { front: 1, side: 0, rear: 0 }, shrieker: { front: 1, side: 0, rear: 0 },
};
export const BUG_POSES = ['idle', 'walk', 'attack', 'dead'];
// Extra poses only some bugs have.
export const BUG_EXTRA_POSES = { burrower: ['emerge'], nest: ['spawn'] };

// Leg sets per bug: right side only (mirrored for the left). h hip, f resting
// foot, a/b thigh and shin length, w thickness.
const LEGS = {
  skitter: [
    { h: [7, 3], f: [19, 15], a: 10, b: 12, w: 1.5 },
    { h: [4, 4], f: [4, 20], a: 10, b: 12, w: 1.5 },
    { h: [1, 3.5], f: [-12, 18], a: 10, b: 12, w: 1.5 },
  ],
  warrior: [ // both pairs spring from the meso- and metathorax (the block behind the long prothorax), like a mantis
    { h: [1.5, 5], f: [10, 28], a: 15, b: 18, w: 2.2 },
    { h: [-3.5, 5.5], f: [-18, 26], a: 15, b: 19, w: 2.2 },
  ],
  spitter: [
    { h: [11, 4], f: [19, 14], a: 8, b: 9, w: 2 },
    { h: [8, 5], f: [7, 17], a: 8, b: 9, w: 2 },
    { h: [4, 5], f: [-5, 16], a: 8, b: 9, w: 2 },
  ],
  ravager: [
    { h: [13, 11], f: [23, 28], a: 12, b: 13, w: 3.6 }, // front pair comes out from under the pronotum
    { h: [0, 14], f: [1, 32], a: 12, b: 13, w: 3.6 },
    { h: [-10, 13], f: [-20, 29], a: 12, b: 13, w: 3.6 },
  ],
  broodmother: [
    { h: [12, 10], f: [20, 33], a: 14, b: 17, w: 3.2 },
    { h: [5, 11], f: [-2, 36], a: 14, b: 17, w: 3.2 },
    { h: [-1, 10], f: [-22, 31], a: 14, b: 17, w: 3.2 },
  ],
  shrieker: [
    { h: [5, 3], f: [16, 16], a: 10, b: 12, w: 1.6 },
    { h: [2, 3.5], f: [1, 19], a: 10, b: 12, w: 1.6 },
    { h: [-1, 3], f: [-13, 17], a: 10, b: 12, w: 1.6 },
  ],
};
// per-kind fit so each bug's body footprint is about `size`
const FIT = { broodmother: 0.72, ravager: 0.92, nest: 1 };
const GAIT = { skitter: 3.2, warrior: 1.6, spitter: 1.5, ravager: 1.0, broodmother: 0.7, shrieker: 2.2, burrower: 1.2, bomber: 7 };
const STRIDE = { skitter: 6, warrior: 9, spitter: 4, ravager: 6, broodmother: 7, shrieker: 5 };
export const bugCycle = (kind, pose) => (pose === 'attack' ? ATTACK_TIME[kind] || 1 : 1 / (GAIT[kind] || 1)); // seconds for one loop of the animation
const ATTACK_TIME = { skitter: 0.5, warrior: 0.9, spitter: 1.6, ravager: 1.4, broodmother: 1.8, burrower: 1.1, bomber: 1.4, shrieker: 2.2, nest: 2 };

// ------------------------------------------------------------- main entry ---
export function drawBug(ctx, x, y, size, opts = {}) {
  const kind = BUGS[opts.kind] ? opts.kind : 'skitter';
  const scheme = SCHEMES[opts.scheme] || SCHEMES.rust;
  const elite = !!opts.elite && kind !== 'nest';
  const pal = { ...(elite ? elitePal(scheme) : scheme), ...(opts.palette || {}) };
  const scale = size / UNITS;
  const facing = opts.facing || 0;
  const t = opts.t || 0;
  const pose = opts.pose || 'idle';
  const seed = opts.seed || 0;
  const L = lightFor(kind === 'nest' ? 0 : facing);
  const c = ctx;
  c.save();
  const fit = FIT[kind] || 1;
  c.translate(x, y); c.scale(scale * fit, scale * fit);
  const P = painter(c, L, scale * fit, pal.outline);
  const ph0 = (seed * 0.6180339) % 1;
  const atk = (t / ATTACK_TIME[kind] + ph0) % 1;
  const S = {
    c, P, pal, L, scale, facing, t, pose, kind, elite, seed, hp: clamp(opts.hp ?? 1, 0, 1),
    // current armor [front, side, rear] after plates have broken off; worn[i] = that plate is cracked (under half left)
    arm: opts.arm || [(BUG_ARMOR[kind]?.front ?? 0) + (elite ? 1 : 0), BUG_ARMOR[kind]?.side ?? 0, BUG_ARMOR[kind]?.rear ?? 0], worn: opts.worn || [0, 0, 0],
    dead: pose === 'dead', atk, phase: t * TAU * GAIT[kind] + ph0 * TAU,
    breathe: Math.sin(t * TAU / 2.4 + ph0 * TAU),
  };
  if (kind === 'nest') { drawNest(S); c.restore(); return; }
  if (S.dead) { drawSplat(S); }
  shadow(S);
  c.rotate(facing);
  BODY[kind](S);
  c.restore();
}

// ------------------------------------------------------------- shadows ---
const SHADOW_BODY = {
  skitter: [[-3, 0, 17, 9]], warrior: [[0, 0, 26, 12]], spitter: [[-2, 0, 22, 14]],
  ravager: [[0, 0, 32, 24]], broodmother: [[-6, 0, 40, 22]], shrieker: [[0, 0, 18, 9]],
  burrower: [[-4, 0, 28, 10]], bomber: [[0, 0, 16, 13]],
};
function shadow(S) {
  const { c, kind, facing } = S;
  const fly = kind === 'bomber' && !S.dead;
  const off = fly ? 2.2 : 1;
  c.save(); c.translate(SHADOW_OFFSET[0] * off, SHADOW_OFFSET[1] * off); c.rotate(facing);
  for (const [x, y, rx, ry] of SHADOW_BODY[kind]) blob(c, x, y, rx * (fly ? 0.8 : 1), ry * (fly ? 0.8 : 1), fly ? 0.28 : 0.5);
  // leg shadows: thin soft lines from hip to foot
  if (LEGS[kind] && !S.dead) {
    c.strokeStyle = 'rgba(0,0,0,0.13)'; c.lineCap = 'round';
    for (const leg of legPositions(S)) {
      c.lineWidth = leg.w * 1.1;
      c.beginPath(); c.moveTo(leg.hip[0], leg.hip[1]); c.lineTo(leg.knee[0] + 1, leg.knee[1] + 1); c.lineTo(leg.foot[0], leg.foot[1]); c.stroke();
    }
  }
  c.restore();
}

// ------------------------------------------------------------------ legs ---
function legPositions(S) {
  const { kind, pose, phase, dead } = S;
  const set = LEGS[kind] || [];
  const out = [];
  const moving = pose === 'walk' || (pose === 'attack' && kind !== 'spitter' && kind !== 'shrieker');
  const stride = (STRIDE[kind] || 5) * (pose === 'attack' ? 0.5 : 1);
  for (const side of [1, -1]) {
    set.forEach((L, i) => {
      // tripod gait: neighbours and opposite legs alternate
      const off = ((i + (side > 0 ? 0 : 1)) % 2) * Math.PI;
      let fx = L.f[0], fy = L.f[1] * side;
      let lift = 0;
      if (dead) {
        // curled in: feet pulled toward the body
        fx = lerp(L.h[0], L.f[0], 0.45) + (i - 1) * 1.5; fy = lerp(L.h[1], L.f[1], 0.42) * side;
      } else if (moving) {
        fx += Math.sin(phase + off) * stride;
        lift = Math.max(0, Math.cos(phase + off));
        fy += -lift * 1.5 * side;
      } else {
        fx += Math.sin(S.t * 1.3 + i + side) * 0.5;
      }
      const hip = [L.h[0], L.h[1] * side];
      const d = Math.hypot(fx - hip[0], fy - hip[1]);
      const reach = (L.a + L.b) * 0.98;
      if (d > reach) { const k = reach / d; fx = hip[0] + (fx - hip[0]) * k; fy = hip[1] + (fy - hip[1]) * k; }
      // knee: proper two-bone IK, bent outward (away from the body); it is the high point of the leg
      const k1 = ik(hip, [fx, fy], L.a, L.b, 1), k2 = ik(hip, [fx, fy], L.a, L.b, -1);
      const knee = k1[1] * side > k2[1] * side ? k1 : k2;
      out.push({ hip, knee, foot: [fx, fy], w: L.w, a: L.a, lift, side, i });
    });
  }
  return out;
}
function drawLegs(S, filter) {
  const { P, c, pal } = S;
  for (const L of legPositions(S)) {
    if (filter && !filter(L)) continue;
    const k = 1 + L.lift * 0.12;
    const thigh = mix(pal.shell, pal.joint, 0.15), shin = mix(pal.shell, pal.joint, 0.45);
    // shin first (it is lower than the knee), tapering to a hooked claw
    const ang = Math.atan2(L.foot[1] - L.knee[1], L.foot[0] - L.knee[0]);
    const tip = [L.foot[0] + Math.cos(ang) * L.w * 1.4, L.foot[1] + Math.sin(ang) * L.w * 1.4];
    const nx = -Math.sin(ang), ny = Math.cos(ang), wa = L.w * 0.72 * k;
    const shinPath = () => {
      c.beginPath(); c.moveTo(L.knee[0] + nx * wa, L.knee[1] + ny * wa);
      c.quadraticCurveTo((L.knee[0] + L.foot[0]) / 2 + nx * wa * 0.9, (L.knee[1] + L.foot[1]) / 2 + ny * wa * 0.9, tip[0], tip[1]);
      c.quadraticCurveTo((L.knee[0] + L.foot[0]) / 2 - nx * wa * 0.5, (L.knee[1] + L.foot[1]) / 2 - ny * wa * 0.5, L.knee[0] - nx * wa, L.knee[1] - ny * wa);
      c.closePath();
    };
    P.part(shinPath, shin, (L.knee[0] + L.foot[0]) / 2, (L.knee[1] + L.foot[1]) / 2, L.w * 3, { ow: 0.8, gloss: 0.5, rimW: 0.6 });
    if (P.hi) { // pale claw tip and a joint band on the shin
      const cx = lerp(L.knee[0], L.foot[0], 0.82), cy = lerp(L.knee[1], L.foot[1], 0.82);
      P.part(() => poly(c, [[cx + nx * wa * 0.5, cy + ny * wa * 0.5], [tip[0], tip[1]], [cx - nx * wa * 0.5, cy - ny * wa * 0.5]]), pal.claw, cx, cy, L.w, { ow: 0.5, rim: false });
      const bx = lerp(L.knee[0], L.foot[0], 0.45), by = lerp(L.knee[1], L.foot[1], 0.45);
      P.line([[bx + nx * wa * 0.8, by + ny * wa * 0.8], [bx - nx * wa * 0.8, by - ny * wa * 0.8]], 'rgba(0,0,0,0.45)', 0.7);
    }
    // thigh: thick, glossy, swelling toward the knee
    const ta = Math.atan2(L.knee[1] - L.hip[1], L.knee[0] - L.hip[0]);
    const tnx = -Math.sin(ta), tny = Math.cos(ta), w0 = L.w * 0.9 * k, w1 = L.w * 1.15 * k;
    const tm = [(L.hip[0] + L.knee[0]) / 2, (L.hip[1] + L.knee[1]) / 2];
    P.part(() => {
      c.beginPath(); c.moveTo(L.hip[0] + tnx * w0, L.hip[1] + tny * w0);
      c.quadraticCurveTo(tm[0] + tnx * w1 * 1.25, tm[1] + tny * w1 * 1.25, L.knee[0] + tnx * w1 * 0.8, L.knee[1] + tny * w1 * 0.8);
      c.arc(L.knee[0], L.knee[1], w1 * 0.8, ta + Math.PI / 2, ta - Math.PI / 2, true);
      c.quadraticCurveTo(tm[0] - tnx * w1 * 1.1, tm[1] - tny * w1 * 1.1, L.hip[0] - tnx * w0, L.hip[1] - tny * w0);
      c.closePath();
    }, thigh, tm[0], tm[1], L.a * 0.6, { ow: 0.8, gloss: 0.8, rimW: 0.7 });
  }
}

// -------------------------------------------------------------- helpers ---
// glossy chitin segment with ridge bands across it
function seg(S, cx, cy, rx, ry, col, o = {}) {
  const { c, P, pal } = S;
  const build = () => ell(c, cx, cy, rx, ry, o.rot || 0);
  P.part(build, col, cx, cy, Math.max(rx, ry), { gloss: o.gloss ?? 1, rimW: 1 });
  const n = o.ridges || 0;
  if (n) {
    c.save(); build(); c.clip();
    for (let k = 1; k <= n; k++) {
      const x = cx + rx - (2 * rx * k) / (n + 1);
      const bow = rx * 0.22;
      c.beginPath(); c.moveTo(x + bow, cy - ry); c.quadraticCurveTo(x - bow, cy, x + bow, cy + ry);
      c.strokeStyle = alpha('#000000', 0.4); c.lineWidth = 1.3; c.stroke();
      c.beginPath(); c.moveTo(x + bow + 1.1, cy - ry); c.quadraticCurveTo(x - bow + 1.1, cy, x + bow + 1.1, cy + ry);
      c.strokeStyle = alpha(light(col, 0.5), 0.3); c.lineWidth = 0.8; c.stroke();
    }
    c.restore();
  }
  if (S.elite && o.veins !== false) veins(S, build, cx, cy, rx, ry);
  if (S.hp < 0.6 && o.cracks !== false) cracks(S, build, cx, cy, rx, ry);
}
function veins(S, build, cx, cy, rx, ry) {
  const { c, pal, t } = S;
  const r = rng(Math.round(cx * 7 + cy * 13 + rx * 31));
  const pulse = 0.45 + 0.35 * Math.sin(t * 3 + cx * 0.2);
  c.save(); build(); c.clip();
  c.lineCap = 'round'; c.lineJoin = 'round';
  for (let k = 0; k < 2; k++) {
    const sy = (k ? 1 : -1) * ry * (0.3 + r() * 0.25);
    const pts = [[cx - rx * 1.1, cy + sy]];
    for (let s = 0; s < 4; s++) { const p = pts[pts.length - 1]; pts.push([p[0] + rx * 0.55, p[1] + (r() - 0.5) * ry * 0.5]); }
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let s = 1; s < pts.length - 1; s++) c.quadraticCurveTo(pts[s][0], pts[s][1], (pts[s][0] + pts[s + 1][0]) / 2, (pts[s][1] + pts[s + 1][1]) / 2);
    c.strokeStyle = alpha(pal.glow, pulse * 0.35); c.lineWidth = 2.6; c.stroke();
    c.strokeStyle = alpha(light(pal.glow, 0.4), pulse); c.lineWidth = 0.9; c.stroke();
    // a short branch
    const m = pts[2]; c.beginPath(); c.moveTo(m[0], m[1]); c.quadraticCurveTo(m[0] + rx * 0.2, m[1] + ry * 0.3 * (k ? 1 : -1), m[0] + rx * 0.45, m[1] + ry * 0.4 * (k ? 1 : -1)); c.stroke();
  }
  c.restore();
}
function cracks(S, build, cx, cy, rx, ry) {
  const { c, pal, hp } = S;
  const r = rng(Math.round(cx * 11 + cy * 5 + rx * 17) + 3);
  const n = hp < 0.3 ? 4 : 2;
  c.save(); build(); c.clip();
  for (let k = 0; k < n; k++) {
    let x = cx + (r() - 0.5) * rx, y = cy + (r() - 0.5) * ry;
    c.beginPath(); c.moveTo(x, y);
    for (let s = 0; s < 4; s++) { x += (r() - 0.5) * rx * 0.5; y += (r() - 0.5) * ry * 0.5; c.lineTo(x, y); }
    c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 1.2; c.stroke();
    c.strokeStyle = alpha(pal.glow, 0.5); c.lineWidth = 0.5; c.stroke();
  }
  c.restore();
}
// eyes: cluster of glowing beads
function eyes(S, x, y, spread, r, n = 2) {
  const { c, P, pal } = S;
  const dim = S.dead ? 0.15 : 1;
  for (const side of [1, -1]) for (let k = 0; k < n; k++) {
    const ex = x - k * r * 1.6, ey = (spread + k * r * 0.9) * side;
    if (!S.dead) P.glow(ex, y + ey, r * 2.6, pal.eye, 0.35);
    c.fillStyle = S.dead ? '#2a2a20' : pal.eye; ell(c, ex, y + ey, r, r * 0.85); c.fill();
    c.fillStyle = `rgba(255,255,255,${0.7 * dim})`; ell(c, ex + S.L[0] * r * 0.35, y + ey + S.L[1] * r * 0.35, r * 0.35, r * 0.3); c.fill();
  }
}
// elite crest: a raised dorsal ridge with backward-swept bone horns in pairs
function crest(S, x0, x1, y = 0, h = 4, n = 4) {
  if (!S.elite) return;
  const { c, P, pal } = S;
  n = Math.max(2, Math.round(n * 0.75));
  P.part(() => capsule(c, x1, y, x0, y, h * 0.32, h * 0.22), dark(pal.plate, 0.2), (x0 + x1) / 2, y, h, { ow: 0.7, gloss: 0.8, rim: false });
  for (let k = 0; k < n; k++) {
    const x = lerp(x1, x0, n === 1 ? 0.5 : k / (n - 1));
    const hh = h * (1.15 - 0.45 * (k / Math.max(1, n - 1)));
    for (const side of [1, -1]) {
      P.part(() => {
        c.beginPath(); c.moveTo(x + hh * 0.35, y + side * h * 0.15);
        c.quadraticCurveTo(x - hh * 0.1, y + side * hh * 0.7, x - hh * 0.9, y + side * hh * 1.05);
        c.quadraticCurveTo(x - hh * 0.35, y + side * hh * 0.35, x - hh * 0.35, y + side * h * 0.1);
        c.closePath();
      }, pal.crest, x - hh * 0.3, y + side * hh * 0.5, hh * 0.6, { ow: 0.7, rim: false, gloss: 0.6 });
    }
  }
}
// Rear weak spot: soft, pale, pulsing membrane where armor plates do not cover.
// Players read it as the place to flank to.
function weakSpot(S, x, y, rx, ry) {
  const { c, P, pal, t } = S;
  const pulse = 0.5 + 0.5 * Math.sin(t * 3.2 + S.seed);
  const flesh = mix(pal.under, '#e9a28f', 0.35);
  const build = () => ell(c, x, y, rx, ry);
  if (!S.dead) P.glow(x, y, Math.max(rx, ry) * 1.8, pal.glow, 0.15 + pulse * 0.15);
  build(); const g = c.createRadialGradient(x + S.L[0] * rx * 0.3, y + S.L[1] * ry * 0.3, 0, x, y, Math.max(rx, ry) * 1.1);
  g.addColorStop(0, light(flesh, 0.25)); g.addColorStop(0.7, flesh); g.addColorStop(1, dark(flesh, 0.35));
  c.fillStyle = g; c.fill(); build(); P.stroke(0.7);
  // soft folds and breathing slits that glow
  c.save(); build(); c.clip();
  for (let k = -1; k <= 1; k++) {
    const yy = y + k * ry * 0.45;
    c.beginPath(); c.moveTo(x + rx * 0.7, yy); c.quadraticCurveTo(x, yy + ry * 0.12, x - rx * 0.8, yy);
    c.strokeStyle = 'rgba(80,20,20,0.45)'; c.lineWidth = 0.9; c.stroke();
    if (!S.dead) { c.strokeStyle = alpha(pal.glow, 0.25 + pulse * 0.45); c.lineWidth = 0.5; c.stroke(); }
  }
  c.restore();
}
// Thick front armor: a bevelled plate over the front of a segment, wrapping the sides.
// Elites get a second, heavier layer.
// Plate colour by armor level, so how tough a plate is reads at a glance: 1 bone-tan, 2 steel, 3 dark gunmetal, 4 pale ceramic.
const PLATE_TINT = [null, '#c4ae7e', '#8392a1', '#3d4856', '#d4d8dc'];
const plateCol = (S, lv, amt = 0.72) => mix(S.pal.plate, PLATE_TINT[Math.min(4, Math.max(1, lv))], amt);
function armorPlate(S, x, y, rx, ry, cover = 1.25, layersOverride = 0, wornFlag = 0) {
  const { c, P, pal } = S;
  const layers = layersOverride || (S.elite ? 2 : 1); // one stacked plate per front armor level
  for (let k = layers - 1; k >= 0; k--) {
    const g = k * 1.6;
    const build = () => {
      c.beginPath(); c.ellipse(x, y, rx + 1.2 + g, ry + 1.2 + g, 0, -cover, cover);
      c.ellipse(x - rx * 0.25, y, rx * 0.75, ry * 0.86, 0, cover, -cover, true); c.closePath();
    };
    P.part(build, plateCol(S, k + 1, k ? 0.8 : 0.7), x + rx * 0.5, y, Math.max(rx, ry), { ow: 0.9, gloss: 0.9, rimW: 1.2, rimA: 0.4 });
    if (P.hi) { c.save(); build(); c.clip(); c.beginPath(); c.ellipse(x, y, rx + 0.2 + g, ry + 0.2 + g, 0, -cover * 0.9, cover * 0.9); c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.7; c.stroke(); c.restore(); }
    if (wornFlag && k === 0) crackLines(S, x + rx * 0.55, y, rx * 0.7, ry * 0.8, 31);
  }
}
// jagged cracks across a worn plate
function crackLines(S, x, y, rx, ry, seed) {
  const { c } = S, r = rng(seed + (S.seed | 0));
  c.strokeStyle = 'rgba(8,4,2,0.8)'; c.lineWidth = 0.8; c.lineJoin = 'round';
  for (let k = 0; k < 2; k++) {
    let px = x + (r() - 0.5) * rx, py = y + (r() - 0.5) * ry;
    c.beginPath(); c.moveTo(px, py);
    for (let j = 0; j < 4; j++) { px += (r() - 0.35) * rx * 0.7; py += (r() - 0.5) * ry * 0.8; c.lineTo(px, py); }
    c.stroke();
  }
}

// Shingled flank guards: overlapping chitin scutes bolted along each side of the body (like an armadillo girdle or a
// beetle's lateral plates), `rows` deep for heavier armor. Front scutes lie over the ones behind them. Side armor level
// = rows. Studs on the outer row from level 2 so it reads at small size.
function flankPlates(S, x0, x1, y, rows, o = {}) {
  const { c, P, pal } = S;
  const n = o.n ?? 4, w = o.w ?? 5, L = ((x1 - x0) / n) * 1.5;
  for (const side of [1, -1]) {
    for (let r = rows - 1; r >= 0; r--) {
      const py = side * (y + r * w * 0.55);
      for (let i = 0; i < n; i++) {
        const px = x0 + ((x1 - x0) * i) / (n - 1) - r * 1.2; // rear to front: i=0 is the rear scute
        const ww = w * (1 - r * 0.12), fl = 0.5 + 0.25 * Math.sin((i / (n - 1)) * Math.PI); // wider amidships
        const build = () => smooth(c, [[px + L * 0.5, py - side * ww * 0.3], [px + L * 0.38, py + side * ww * fl * 1.5], [px - L * 0.45, py + side * ww * fl * 1.65], [px - L * 0.5, py - side * ww * 0.1]]);
        P.part(build, mix(plateCol(S, r + 1), '#000000', i % 2 ? 0.1 : 0), px, py, ww, { ow: 0.8, gloss: 0.9, rimW: 1, rimA: 0.35 });
        if (P.hi) P.line([[px + L * 0.3, py + side * ww * 0.05], [px - L * 0.4, py + side * ww * 0.1]], 'rgba(0,0,0,0.4)', 0.7);
        if (S.worn[1] && (i + (side > 0 ? 1 : 0)) % 2 === 0) crackLines(S, px, py + side * ww * 0.6, L * 0.5, ww * 0.6, 7 + i * 3 + r);
        if (r === rows - 1 && rows >= 2) P.part(() => poly(c, [[px + 0.6, py + side * ww * fl * 1.5], [px - 0.9, py + side * ww * fl * 1.5], [px - 0.2, py + side * (ww * fl * 1.5 + 2.6)]]), pal.claw, px, py + side * ww * fl * 1.7, 2, { ow: 0.6, rim: false });
      }
    }
  }
}
// Rear hood: arched bands over the tail end; rear armor level = bands.
function rearBands(S, x, ry, bands) {
  const { c, P, pal } = S;
  for (let k = bands - 1; k >= 0; k--) {
    const bx = x - k * 3.4;
    P.part(() => { c.beginPath(); c.ellipse(bx, 0, 3.2, ry - k * 1.2, 0, 0, TAU); }, mix(plateCol(S, k + 1), '#000000', k % 2 ? 0.12 : 0), bx, 0, ry, { ow: 0.8, gloss: 1, rimW: 1 });
  }
}

// One continuous body underlay: a smooth silhouette through [x, half-width] stations from tail to head, in joint
// tissue colour. The segments (abdomen, thorax, head) are drawn over it, so the pinches between them show soft membrane
// instead of gaps, and the creature reads as one animal rather than stacked beads (insects have a single cuticle outline
// broken into sclerites by membranes).
function bodyHull(S, prof, tone = 0.45) {
  const { c, P, pal } = S;
  const top = prof.map(([x, w]) => [x, -w]), bot = prof.slice().reverse().map(([x, w]) => [x, w]);
  const pts = [...top, ...bot];
  const cx = (prof[0][0] + prof[prof.length - 1][0]) / 2, mw = Math.max(...prof.map((p) => p[1]));
  P.part(() => smooth(c, pts), mix(pal.joint, pal.shell, tone), cx, 0, mw, { gloss: 0.5, rimW: 0.9, ow: 0.9 });
}

// Unifying light over the whole body: clipped to the body silhouette, a soft gradient from the lit side to the shaded
// side ties the separate sclerites together (one lit animal, not many separately lit beads).
function bodyShade(S, prof) {
  const { c, L } = S;
  const top = prof.map(([x, w]) => [x, -w]), bot = prof.slice().reverse().map(([x, w]) => [x, w]);
  c.save(); smooth(c, [...top, ...bot]); c.clip();
  const mw = Math.max(...prof.map((p) => p[1])), cx = (prof[0][0] + prof[prof.length - 1][0]) / 2;
  const g = c.createLinearGradient(cx + L[0] * mw, L[1] * mw, cx - L[0] * mw, -L[1] * mw);
  g.addColorStop(0, 'rgba(255,235,210,0.16)'); g.addColorStop(0.5, 'rgba(0,0,0,0)'); g.addColorStop(1, 'rgba(0,0,0,0.26)');
  c.fillStyle = g; c.fillRect(prof[0][0] - 4, -mw - 2, prof[prof.length - 1][0] - prof[0][0] + 10, mw * 2 + 4);
  c.restore();
}
function mandibles(S, x, spread, len, w, open) {
  const { c, P, pal } = S;
  for (const side of [1, -1]) {
    const a = side * (0.35 + open * 0.55);
    P.part(() => {
      c.beginPath();
      const bx = x, by = spread * side;
      const tx = bx + Math.cos(a * 0.2) * len, ty = by + side * Math.sin(a) * len * 0.5;
      c.moveTo(bx - w, by - side * w * 0.2);
      c.quadraticCurveTo(bx + len * 0.6, by + side * len * (0.45 + open * 0.4), tx, ty - side * len * 0.25);
      c.quadraticCurveTo(bx + len * 0.45, by + side * len * 0.1, bx, by - side * w);
      c.closePath();
    }, pal.claw, x + len * 0.4, spread * side, len * 0.7, { ow: 0.8, gloss: 0.7, rim: false });
  }
}
function antennae(S, x, y, len, sway = 1) {
  const { c, pal, t } = S;
  for (const side of [1, -1]) {
    const w = Math.sin(t * 2.6 + side) * 0.25 * sway;
    const a = side * (0.5 + w);
    c.beginPath(); c.moveTo(x, y + side * 1.5);
    c.quadraticCurveTo(x + len * 0.6, y + side * len * 0.15, x + Math.cos(a) * len, y + Math.sin(a) * len);
    c.strokeStyle = pal.joint; c.lineWidth = 0.9; c.lineCap = 'round'; c.stroke();
  }
}

// ----------------------------------------------------------------- bodies ---
const BODY = {};

BODY.skitter = (S) => {
  const { c, P, pal, atk, pose, breathe } = S;
  const lunge = pose === 'attack' ? Math.sin(atk * Math.PI) ** 2 * 4 : 0;
  drawLegs(S);
  const HULL = [[-19, 0.6], [-16, 4.8], [-10, 7], [-3, 5.4], [2, 4.6], [7, 4.2], [11, 4.4], [15, 2.6], [16, 0.5]]; bodyHull(S, HULL);
  const b = breathe * 0.3;
  seg(S, -9, 0, 10 + b, 7 + b, pal.shell, { ridges: 3 });
  weakSpot(S, -17.5, 0, 3, 4);
  seg(S, 3 + lunge * 0.4, 0, 6, 5, pal.plate, { ridges: 0, veins: false });
  if (S.arm[0] > 0) armorPlate(S, 3 + lunge * 0.4, 0, 6, 5, 1.2, S.arm[0], S.worn[0]);
  crest(S, -14, 2, 0, 3.5, 4);
  const hx = 11 + lunge;
  P.part(() => capsule(c, 6, 0, hx, 0, 3.4, 3.6), mix(pal.joint, pal.shell, 0.5), 8, 0, 4, { ow: 0.8, gloss: 0.6 }); // neck
  mandibles(S, hx + 3, 1.8, 6, 1.4, pose === 'attack' ? Math.abs(Math.sin(atk * TAU * 2)) : 0.15 + Math.sin(S.t * 4) * 0.08);
  seg(S, hx, 0, 5, 4.6, pal.shell, { ridges: 0, veins: false, cracks: false });
  eyes(S, hx + 2.5, 0, 2.1, 0.9);
  antennae(S, hx + 3, 0, 8, 1.5);
  bodyShade(S, HULL);
};

BODY.warrior = (S) => {
  const { c, P, pal, atk, pose, breathe, t } = S;
  drawLegs(S);
  const HULL = [[-26.5, 1], [-23, 6.5], [-14, 9.8], [-8, 6.2], [-4.5, 3.2], [-1.5, 6], [4, 4.6], [10, 4.4], [16, 3.8], [19, 3.5], [21, 0.8]]; bodyHull(S, HULL);
  const b = breathe * 0.4;
  seg(S, -13, 0, 13 + b, 9.5 + b, pal.shell, { ridges: 4 });
  weakSpot(S, -24, 0, 4, 5.5);
  // waist (petiole), then the thorax: a short leg-bearing block and a long narrow prothorax (mantis neck) that carries the scythes
  P.part(() => capsule(c, -2.5, 0, -6.5, 0, 2.6, 2.4), pal.joint, -4.5, 0, 3, { ow: 0.8, gloss: 0.6 });
  seg(S, -1.5, 0, 5.5, 6, pal.shell, { ridges: 1 });
  seg(S, 9.5, 0, 8.5, 4.4, pal.plate, { ridges: 2 });
  if (S.arm[0] > 0) armorPlate(S, 9.5, 0, 8.5, 4.4, 1.3, S.arm[0], S.worn[0]);
  crest(S, -20, 8, 0, 5, 5);
  // scythe arms: raised forward, stabbing in turn when attacking
  for (const side of [1, -1]) {
    let reach = 0;
    if (pose === 'attack') { const k = (atk + (side > 0 ? 0 : 0.5)) % 1; reach = k < 0.3 ? ease(k / 0.3) : k < 0.55 ? 1 : 1 - ease((k - 0.55) / 0.45); }
    else if (!S.dead) reach = 0.08 + Math.sin(t * 1.7 + side) * 0.05;
    const sh = [14, 4.2 * side];
    const el = S.dead ? [16, 13 * side] : [lerp(19, 25, reach), lerp(17, 12, reach) * side];
    const tip = S.dead ? [8, 18 * side] : [lerp(34, 44, reach), lerp(12, 4, reach) * side];
    P.part(() => capsule(c, sh[0], sh[1], el[0], el[1], 2.4, 1.9), mix(pal.shell, pal.joint, 0.2), (sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, 6, { ow: 0.8, gloss: 0.6 });
    // blade: curved, sharp, bone edge
    P.part(() => {
      const a = Math.atan2(tip[1] - el[1], tip[0] - el[0]);
      const nx = -Math.sin(a) * side, ny = Math.cos(a) * side;
      c.beginPath(); c.moveTo(el[0] - nx * 2, el[1] - ny * 2);
      c.quadraticCurveTo((el[0] + tip[0]) / 2 + nx * 7, (el[1] + tip[1]) / 2 + ny * 7, tip[0], tip[1]);
      c.quadraticCurveTo((el[0] + tip[0]) / 2 + nx * 1.5, (el[1] + tip[1]) / 2 + ny * 1.5, el[0] + nx * 2.4, el[1] + ny * 2.4);
      c.closePath();
    }, pal.claw, (el[0] + tip[0]) / 2, (el[1] + tip[1]) / 2, 8, { ow: 0.8, gloss: 0.8 });
    P.part(() => ell(c, el[0], el[1], 2.3, 2.3), pal.plate, el[0], el[1], 2.5, { ow: 0.7, gloss: 1, rim: false });
  }
  // head: wedge with pincers
  const open = pose === 'attack' ? 0.3 + Math.abs(Math.sin(atk * TAU)) * 0.6 : 0.2;
  mandibles(S, 21, 2.6, 9, 1.8, open);
  P.part(() => smooth(c, [[25, 0], [21, 6.5], [14, 6], [12, 0], [14, -6], [21, -6.5]]), pal.shell, 18, 0, 7, { gloss: 1 });
  if (S.elite) veins(S, () => smooth(c, [[25, 0], [21, 6.5], [14, 6], [12, 0], [14, -6], [21, -6.5]]), 18, 0, 6, 6);
  if (P.hi) P.line([[13, 0], [23, 0]], 'rgba(0,0,0,0.35)', 0.8);
  eyes(S, 20, 0, 3.2, 1.1, 2);
  bodyShade(S, HULL);
};

BODY.spitter = (S) => {
  const { c, P, pal, atk, pose, breathe, t } = S;
  // squeeze: sac contracts just before the spit, then refills
  let squeeze = 0, spit = -1;
  if (pose === 'attack') {
    squeeze = atk < 0.35 ? ease(atk / 0.35) : atk < 0.45 ? 1 - (atk - 0.35) / 0.1 : 0;
    if (atk >= 0.38 && atk < 0.9) spit = (atk - 0.38) / 0.52;
  }
  drawLegs(S);
  const HULL = [[-24.5, 1], [-21, 8], [-10, 12.2], [-3, 8.5], [1, 6.3], [7, 6.6], [12, 5.4], [16, 4.6], [19, 2.5], [20, 0.8]]; bodyHull(S, HULL);
  const sx = -10, srx = 14 - squeeze * 3 + breathe * 0.5, sry = 12 - squeeze * 3 + breathe * 0.5;
  // acid sac: glowing core under a cage of shell bands
  const sac = () => ell(c, sx, 0, srx, sry);
  P.glow(sx, 0, srx * 1.7, pal.glow, S.dead ? 0.05 : 0.22 + squeeze * 0.2);
  sac(); const g = c.createRadialGradient(sx + S.L[0] * 4, S.L[1] * 4, 1, sx, 0, srx * 1.1);
  g.addColorStop(0, S.dead ? dark(pal.sac, 0.4) : light(pal.glow, 0.45)); g.addColorStop(0.5, S.dead ? dark(pal.sac, 0.6) : pal.sac); g.addColorStop(1, dark(pal.sac, 0.6));
  c.fillStyle = g; c.fill(); sac(); P.stroke(1);
  if (!S.dead && P.hi) { // bubbles
    const r = rng(7 + S.seed);
    for (let k = 0; k < 6; k++) {
      const bx = sx + (r() - 0.5) * srx * 1.2, by = ((r() - 0.5) * sry * 1.2 + ((t * 3 + r() * 9) % 9) - 4.5) * 0.9;
      c.fillStyle = alpha(light(pal.glow, 0.6), 0.5); ell(c, bx, by, 0.9 + r(), 0.9 + r()); c.fill();
    }
  }
  // shell bands over the sac
  c.save(); sac(); c.clip();
  for (let k = -2; k <= 2; k++) {
    const bx = sx + k * srx * 0.38;
    P.part(() => ell(c, bx, 0, 2, sry * 1.05), pal.plate, bx, 0, 6, { ow: 0.6, gloss: 0.7, rim: false });
  }
  c.restore();
  P.part(() => ell(c, sx, 0, srx * 0.25, sry * 1.02), pal.shell, sx, 0, sry, { ow: 0.6, gloss: 1, rim: false });
  if (S.elite) veins(S, sac, sx, 0, srx, sry);
  // thorax and head
  weakSpot(S, sx - srx + 1.5, 0, 3, 5);
  seg(S, 7, 0, 7.5, 6.5, pal.shell, { ridges: 1 });
  if (S.arm[0] > 0) armorPlate(S, 7, 0, 7.5, 6.5, 1.35, S.arm[0], S.worn[0]);
  crest(S, 2, 12, 0, 3.5, 3);
  const recoil = spit >= 0 ? (1 - spit) * 2.5 : 0;
  P.part(() => capsule(c, 10, 0, 15 - recoil, 0, 4, 4.2), mix(pal.joint, pal.shell, 0.5), 12, 0, 4, { ow: 0.8, gloss: 0.6 }); // neck
  seg(S, 15 - recoil, 0, 5, 5, pal.plate, { ridges: 0, veins: false });
  // nozzle
  const nx = 19 - recoil;
  P.part(() => capsule(c, nx, 0, nx + 7, 0, 2.6, 2 + squeeze * 0.8), pal.under, nx + 3, 0, 4, { ow: 0.8, gloss: 0.6 });
  if (!S.dead) { P.glow(nx + 7, 0, 4 + squeeze * 4, pal.glow, 0.5 + squeeze * 0.4); c.fillStyle = light(pal.glow, 0.4); ell(c, nx + 7.2, 0, 1.2, 1.2); c.fill(); }
  eyes(S, 15 - recoil, 0, 3, 0.8, 2);
  if (spit >= 0) drawAcidGlobLocal(S, nx + 9 + spit * 40, 0, 3 * (1 - spit * 0.3), spit);
  bodyShade(S, HULL);
};

BODY.ravager = (S) => {
  const { c, P, pal, atk, pose, breathe } = S;
  let ram = 0;
  if (pose === 'attack') ram = atk < 0.25 ? -ease(atk / 0.25) * 2 : atk < 0.4 ? -2 + ease((atk - 0.25) / 0.15) * 9 : 7 * (1 - ease((atk - 0.4) / 0.6));
  drawLegs(S);
  const HULL = [[-33, 1], [-28, 7], [-22, 14], [-8, 20.5], [6, 20], [15, 14], [20, 7], [23, 5], [25, 2]]; bodyHull(S, HULL);
  // abdomen tip under the shell
  seg(S, -25, 0, 9, 11, pal.plate, { ridges: 2, veins: false });
  weakSpot(S, -31, 0, 4.5, 7.5);
  // carapace: two elytra halves
  const b = breathe * 0.4;
  for (const side of [1, -1]) {
    const build = () => {
      c.beginPath(); c.moveTo(14, 0.4 * side);
      c.bezierCurveTo(16, (12 + b) * side, 6, (21 + b) * side, -6, (20 + b) * side);
      c.bezierCurveTo(-20, (19 + b) * side, -27, 8 * side, -25, 0.4 * side);
      c.closePath();
    };
    P.part(build, pal.shell, -4, 10 * side, 16, { gloss: 1, rimW: 1.4 });
    if (P.hi) { // lengthwise grooves and pits, like beetle wing cases
      c.save(); build(); c.clip();
      for (let k = 1; k <= 3; k++) {
        const yy = k * 4.6 * side;
        c.beginPath(); c.moveTo(12, yy * 0.5); c.quadraticCurveTo(-4, yy * 1.25, -24, yy * 0.45);
        c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.stroke();
        c.beginPath(); c.moveTo(12, yy * 0.5 - 0.9); c.quadraticCurveTo(-4, yy * 1.25 - 0.9, -24, yy * 0.45 - 0.9);
        c.strokeStyle = alpha(light(pal.shell, 0.5), 0.18); c.lineWidth = 0.7; c.stroke();
      }
      const pr = rng(31 + (side > 0 ? 1 : 2));
      for (let k = 0; k < 14; k++) { c.fillStyle = 'rgba(0,0,0,0.22)'; ell(c, -20 + pr() * 32, (2 + pr() * 16) * side, 0.8, 0.6); c.fill(); }
      c.restore();
    }
    if (S.elite) veins(S, build, -4, 10 * side, 14, 8);
    if (S.hp < 0.6) cracks(S, build, -4, 10 * side, 14, 8);
    // edge spikes
    for (let k = 0; k < 4; k++) {
      const a = 0.5 + k * 0.55;
      const ex = -6 + Math.cos(a) * 19, ey = (Math.sin(a) * 19.5 + b) * side;
      P.part(() => poly(c, [[ex + 2.4, ey - side * 0.5], [ex - 2.4, ey - side * 0.5], [ex - 0.5, ey + side * 4.5]]), pal.plate, ex, ey + 2 * side, 3, { ow: 0.7, rim: false });
    }
  }
  if (P.hi) P.line([[14, 0], [-25, 0]], 'rgba(0,0,0,0.55)', 1.2);
  flankPlates(S, -20, 6, 15.5, S.arm[1], { n: 4, w: 5.5 }); // side armor level = rows
  crest(S, -18, 8, 0, 6, 5);
  // pronotum: the saddle-shaped thorax shield between head and wing cases (beetle anatomy), with the scutellum
  // wedge where the two elytra meet; the head sits in a short neck joint in front of it
  P.part(() => smooth(c, [[20, 0], [19, -7], [14, -12.5], [6, -14.5], [1, -12.5], [-0.5, 0], [1, 12.5], [6, 14.5], [14, 12.5], [19, 7]]), mix(pal.shell, pal.plate, 0.35), 9, 0, 14, { gloss: 1, rimW: 1.3 });
  if (P.hi) { P.line([[2, 0], [19, 0]], 'rgba(0,0,0,0.35)', 0.9); P.line([[14, -11.5], [6, -13.4], [2, -11.4]], alpha(light(pal.shell, 0.5), 0.3), 0.9); P.line([[14, 11.5], [6, 13.4], [2, 11.4]], alpha(light(pal.shell, 0.5), 0.3), 0.9); }
  P.part(() => poly(c, [[1, -3.2], [-3.4, 0], [1, 3.2]]), pal.plate, 0, 0, 3, { ow: 0.7, rim: false });
  seg(S, 19.5, 0, 3.2, 4.4, pal.joint, { ridges: 0, veins: false, cracks: false });
  // head with plow horn and tusks
  const hx = 18 + ram;
  for (const side of [1, -1]) {
    P.part(() => {
      c.beginPath(); c.moveTo(hx + 2, 4 * side);
      c.quadraticCurveTo(hx + 12, 12 * side, hx + 17, 7 * side);
      c.quadraticCurveTo(hx + 11, 6 * side, hx + 6, 2 * side); c.closePath();
    }, pal.claw, hx + 9, 7 * side, 7, { ow: 0.8, gloss: 0.8 });
  }
  P.part(() => smooth(c, [[hx + 10, 0], [hx + 6, 9], [hx - 4, 10], [hx - 6, 0], [hx - 4, -10], [hx + 6, -9]]), pal.plate, hx + 1, 0, 9, { gloss: 1 });
  // plow horn: a wide crescent shovel
  P.part(() => {
    c.beginPath(); c.moveTo(hx + 4, -7);
    c.quadraticCurveTo(hx + 20, 0, hx + 4, 7);
    c.quadraticCurveTo(hx + 10, 0, hx + 4, -7); c.closePath();
  }, pal.claw, hx + 10, 0, 7, { ow: 0.9, gloss: 1 });
  if (S.arm[0] > 0) armorPlate(S, hx - 1, 0, 6, 8, 1.15, S.arm[0], S.worn[0]); // stacked brow plates over the head, one per front armor level
  eyes(S, hx + 2, 0, 5, 1, 2);
  bodyShade(S, HULL);
};

BODY.broodmother = (S) => {
  const { c, P, pal, atk, pose, breathe, t } = S;
  drawLegs(S);
  const HULL = [[-50, 1.5], [-46, 9], [-34, 18.5], [-20, 21], [-6, 17], [2, 12.5], [10, 12.5], [18, 9], [24, 7.5], [30, 6]]; bodyHull(S, HULL);
  const b = breathe * 0.8;
  const birth = pose === 'attack' || S.dead ? 0 : Math.max(0, Math.sin(t * 1.3)) ** 6;
  // ovipositor at the tail
  P.part(() => capsule(c, -46, 0, -58 - birth * 3, 0, 6, 3), pal.under, -52, 0, 6, { ow: 0.9, gloss: 0.7 });
  if (!S.dead) P.glow(-58 - birth * 3, 0, 5 + birth * 6, pal.glow, 0.4 + birth * 0.4);
  weakSpot(S, -48, 0, 6, 10);
  // abdomen: a glowing egg membrane under armored bands
  const ax = -24, arx = 27 + b, ary = 20 + b + birth * 1.5;
  const belly = () => ell(c, ax, 0, arx, ary);
  if (!S.dead) P.glow(ax, 0, arx * 1.35, pal.glow, 0.16 + birth * 0.15);
  belly(); const g = c.createRadialGradient(ax + S.L[0] * 8, S.L[1] * 8, 2, ax, 0, arx);
  g.addColorStop(0, S.dead ? dark(pal.sac, 0.4) : light(pal.glow, 0.25)); g.addColorStop(0.6, S.dead ? dark(pal.sac, 0.6) : pal.sac); g.addColorStop(1, dark(pal.sac, 0.65));
  c.fillStyle = g; c.fill(); belly(); P.stroke(1.1);
  // eggs inside the membrane
  c.save(); belly(); c.clip();
  const r = rng(11);
  for (let k = 0; k < 26; k++) {
    const ex = ax + (r() - 0.5) * arx * 1.8, ey = (r() - 0.5) * ary * 1.8, er = 2 + r() * 1.8;
    P.part(() => ell(c, ex, ey, er, er * 0.85), S.dead ? dark(pal.sac, 0.5) : mix(pal.sac, pal.under, 0.35), ex, ey, er, { ow: 0.4, gloss: 1, rim: false });
  }
  c.restore();
  // armored bands over it, with gaps
  c.save(); belly(); c.clip();
  for (let k = 0; k < 6; k++) {
    const bx = ax + arx - 4 - k * 9.2;
    const band = () => { c.beginPath(); c.ellipse(bx, 0, 4.6, ary * 1.02, 0, 0, TAU); };
    P.part(band, k % 2 ? pal.shell : pal.plate, bx, -ary * 0.3, ary * 0.6, { ow: 0.8, gloss: 1 });
  }
  c.restore();
  P.part(() => capsule(c, ax + arx - 2, 0, ax - arx + 2, 0, 4, 3), pal.shell, ax, 0, 10, { ow: 0.8, gloss: 1 });
  if (S.elite) veins(S, belly, ax, 0, arx, ary);
  if (S.hp < 0.6) cracks(S, belly, ax, 0, arx, ary);
  crest(S, -44, -6, 0, 7, 6);
  // thorax
  seg(S, 8, 0, 13, 12.5, pal.plate, { ridges: 2 });
  if (S.arm[0] > 0) armorPlate(S, 8, 0, 13, 12.5, 1.15, S.arm[0], S.worn[0]);
  flankPlates(S, -44, 4, 17, S.arm[1], { n: 6, w: 4.4 });
  rearBands(S, -43, 17, S.arm[2]);
  // crushing claws
  for (const side of [1, -1]) {
    let k = 0;
    if (pose === 'attack') { const q = (atk + (side > 0 ? 0 : 0.5)) % 1; k = q < 0.35 ? ease(q / 0.35) : 1 - ease((q - 0.35) / 0.65); }
    else if (!S.dead) k = 0.1 + Math.sin(t * 1.2 + side) * 0.06;
    const sh = [14, 9 * side], el = [lerp(26, 32, k), lerp(25, 19, k) * side];
    P.part(() => capsule(c, sh[0], sh[1], el[0], el[1], 4.2, 3.6), mix(pal.shell, pal.joint, 0.15), (sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, 8, { ow: 0.9, gloss: 0.8 });
    const a = -side * lerp(0.15, 0.45, k);
    const open = 0.25 + k * 0.45;
    for (const f of [1, -1]) {
      const fa = a + f * open * 0.5, L2 = 20;
      const ex = el[0] + Math.cos(fa) * L2, ey = el[1] + Math.sin(fa) * L2;
      const nx = -Math.sin(fa) * f, ny = Math.cos(fa) * f;
      P.part(() => {
        c.beginPath(); c.moveTo(el[0] - nx * 4, el[1] - ny * 4);
        c.quadraticCurveTo((el[0] + ex) / 2 + nx * 5, (el[1] + ey) / 2 + ny * 5, ex, ey);
        c.quadraticCurveTo((el[0] + ex) / 2 - nx * 0.2, (el[1] + ey) / 2 - ny * 0.2, el[0] + nx * 2.5, el[1] + ny * 2.5); c.closePath();
      }, f > 0 ? pal.claw : mix(pal.claw, pal.shell, 0.35), el[0] + Math.cos(fa) * 8, el[1] + Math.sin(fa) * 8, 9, { ow: 0.9, gloss: 0.9 });
    }
    P.part(() => ell(c, el[0], el[1], 4.8, 4.8), pal.plate, el[0], el[1], 5, { ow: 0.8, gloss: 1, rim: false });
  }
  // head and a spiked crown shield that fans back over the thorax
  mandibles(S, 28, 3, 8, 2, pose === 'attack' ? 0.6 : 0.2 + Math.sin(t * 2) * 0.1);
  const crown = () => {
    c.beginPath(); c.moveTo(26, 0);
    const n = 9;
    for (let k = 0; k <= n; k++) {
      const a = Math.PI / 2 + (k / n) * Math.PI;
      const rad = k % 2 ? 17 : 21;
      c.lineTo(14 + Math.cos(a) * rad * 0.75, Math.sin(a) * rad);
    }
    c.closePath();
  };
  P.part(crown, mix(pal.shell, pal.claw, 0.12), 12, 0, 18, { gloss: 1, rimW: 1.3 });
  if (P.hi) { c.save(); crown(); c.clip(); for (let k = 0; k < 5; k++) { const a = Math.PI * 0.62 + k * 0.19 * Math.PI; P.line([[22, 0], [14 + Math.cos(a) * 15, Math.sin(a) * 19]], 'rgba(0,0,0,0.28)', 1); } c.restore(); }
  if (S.elite) veins(S, crown, 12, 0, 12, 14);
  seg(S, 25, 0, 7.5, 8.5, pal.shell, { ridges: 0, veins: false });
  eyes(S, 28, 0, 3, 1.2, 3);
  // shoulder sockets where the claw arms leave the thorax, so the arms grow out of the body instead of floating
  for (const side of [1, -1]) P.part(() => ell(c, 15, 11 * side, 6.2, 5.2, 0.5 * side), mix(pal.plate, pal.shell, 0.3), 15, 11 * side, 6, { ow: 0.9, gloss: 1, rimW: 1 });
  bodyShade(S, HULL);
};

BODY.shrieker = (S) => {
  const { c, P, pal, atk, pose, breathe, t } = S;
  // frill flares while screaming
  let flare = 0.15 + breathe * 0.04;
  if (pose === 'attack') flare = atk < 0.2 ? ease(atk / 0.2) : atk < 0.7 ? 1 : 1 - ease((atk - 0.7) / 0.3);
  if (S.dead) flare = 0.05;
  if (pose === 'attack' && !S.dead) { // sonic rings
    for (let k = 0; k < 3; k++) {
      const q = (atk * 2 + k / 3) % 1;
      c.beginPath(); c.arc(12, 0, 6 + q * 40, -1.1, 1.1);
      c.strokeStyle = alpha(pal.glow, 0.45 * (1 - q) * flare); c.lineWidth = 2.2 - q * 1.5; c.stroke();
    }
  }
  drawLegs(S);
  seg(S, -11, 0, 11 + breathe * 0.3, 6 + breathe * 0.3, pal.shell, { ridges: 4 });
  weakSpot(S, -20.5, 0, 3, 3.8);
  seg(S, 2, 0, 7, 5, pal.plate, { ridges: 1 });
  armorPlate(S, 2, 0, 7, 5, 1.2);
  crest(S, -18, -2, 0, 3.5, 4);
  // frill: fan of spines with membrane, behind the head
  const n = 7, spread = lerp(0.55, 1.45, flare), len = lerp(9, 17, flare);
  const fx = 9;
  c.save();
  c.beginPath(); c.moveTo(fx, 0);
  for (let k = 0; k < n; k++) { const a = Math.PI + (k / (n - 1) - 0.5) * 2 * spread; c.lineTo(fx + Math.cos(a) * len * (k % 2 ? 0.86 : 1), Math.sin(a) * len * (k % 2 ? 0.86 : 1)); }
  c.closePath();
  const mg = c.createRadialGradient(fx, 0, 1, fx, 0, len);
  mg.addColorStop(0, alpha(pal.glow, 0.15 + flare * 0.5)); mg.addColorStop(0.7, alpha(mix(pal.under, pal.glow, flare * 0.4), 0.85)); mg.addColorStop(1, alpha(pal.plate, 0.95));
  c.fillStyle = mg; c.fill(); P.stroke(0.8);
  c.restore();
  for (let k = 0; k < n; k++) {
    const a = Math.PI + (k / (n - 1) - 0.5) * 2 * spread, l = len * (k % 2 ? 0.86 : 1);
    P.line([[fx, 0], [fx + Math.cos(a) * l * 1.08, Math.sin(a) * l * 1.08]], pal.claw, 1.1);
  }
  // head with open screaming mouth
  seg(S, 12, 0, 5.5, 5, pal.shell, { ridges: 0, veins: false });
  if (!S.dead) { c.fillStyle = pose === 'attack' ? light(pal.glow, 0.3) : dark(pal.joint, 0.3); ell(c, 16.5, 0, 1.5 + flare * 1.8, 1.2 + flare * 2.2); c.fill(); if (pose === 'attack') P.glow(17, 0, 6 * flare, pal.glow, 0.6); }
  eyes(S, 12.5, 0, 3, 0.8, 2);
};

BODY.burrower = (S) => {
  const { c, P, pal, atk, pose, t } = S;
  const emerge = pose === 'emerge';
  const q = emerge ? (t % 2.4) / 2.4 : 1;
  const up = emerge ? (q < 0.55 ? ease(q / 0.55) : q < 0.8 ? 1 : 1 - ease((q - 0.8) / 0.2)) : 1;
  // dirt ring and mound (always under an emerging burrower, or behind a moving one)
  const dirt = (x, y, r, k) => {
    const rr = rng(Math.round(x * 3 + 17));
    for (let i = 0; i < 12; i++) {
      const a = (i / 12) * TAU + rr() * 0.4, d = r * (0.8 + rr() * 0.5) * k;
      P.part(() => ell(c, x + Math.cos(a) * d, y + Math.sin(a) * d, 2.4 + rr() * 2, 1.8 + rr() * 1.5, a), mix('#6b3e28', '#4a2f22', rr()), x + Math.cos(a) * d, y + Math.sin(a) * d, 3, { ow: 0.5, rim: false });
    }
  };
  if (emerge) {
    c.fillStyle = 'rgba(20,10,6,0.85)'; ell(c, 0, 0, 13, 12); c.fill();
    dirt(0, 0, 13, 0.6 + up * 0.5);
    if (up < 0.05) return;
  }
  const segs = emerge ? 3 : 8;
  const pts = [];
  let a = 0, x = emerge ? 0 : 18, y = 0;
  for (let k = 0; k < segs; k++) {
    const r = (emerge ? 9 : 7.5) - k * (emerge ? 0.5 : 0.55);
    pts.push([x, y, r]);
    const wig = S.dead ? 0.35 : Math.sin(S.phase - k * 0.9) * (pose === 'walk' ? 0.35 : 0.15);
    a = Math.PI + wig; x += Math.cos(a) * r * 1.15; y += Math.sin(a) * r * 1.15;
  }
  if (!emerge) dirt(pts[segs - 1][0] - 4, pts[segs - 1][1], 6, 0.6); // tail sinks into the ground
  for (let k = segs - 1; k >= 0; k--) {
    const [sx, sy, r0] = pts[k];
    const r = r0 * (emerge ? up : 1);
    if (!emerge && k >= segs - 2) { weakSpot(S, sx, sy, r * 0.9, r * 0.85); continue; }
    seg(S, sx, sy, r, r * 0.95, k % 2 ? pal.plate : pal.shell, { ridges: 0, veins: k < 4 });
    if (k < 3) armorPlate(S, sx, sy, r, r * 0.95, 1.1);
    if (P.hi) for (const side of [1, -1]) P.line([[sx - r * 0.3, sy + side * r * 0.9], [sx - r * 0.7, sy + side * r * 1.35]], pal.claw, 0.8);
  }
  crest(S, pts[Math.min(3, segs - 1)][0], pts[1][0], 0, 4, 3);
  // ring mouth with teeth
  const [hx, hy, hr0] = pts[0];
  const hr = hr0 * (emerge ? up : 1);
  const bite = pose === 'attack' ? Math.abs(Math.sin(atk * Math.PI * 2)) : 0.3;
  c.fillStyle = dark(pal.joint, 0.4); ell(c, hx + 1, hy, hr * (0.55 + bite * 0.2), hr * (0.55 + bite * 0.2)); c.fill();
  if (!S.dead) P.glow(hx + 1, hy, hr * 0.5, pal.glow, 0.4);
  for (let k = 0; k < 10; k++) {
    const ta = (k / 10) * TAU + t * 0.6;
    const tx = hx + 1 + Math.cos(ta) * hr * (0.55 + bite * 0.2), ty = hy + Math.sin(ta) * hr * (0.55 + bite * 0.2);
    P.part(() => poly(c, [[tx + Math.cos(ta + 1.6) * 1.2, ty + Math.sin(ta + 1.6) * 1.2], [tx - Math.cos(ta + 1.6) * 1.2, ty - Math.sin(ta + 1.6) * 1.2], [tx - Math.cos(ta) * 3, ty - Math.sin(ta) * 3]]), pal.claw, tx, ty, 2, { ow: 0.4, rim: false });
  }
};

BODY.bomber = (S) => {
  const { c, P, pal, atk, pose, t } = S;
  const dead = S.dead;
  const bob = dead ? 0 : Math.sin(t * 2.2 + S.seed) * 1.2;
  c.translate(0, bob);
  // bile drop on attack
  let drop = -1;
  if (pose === 'attack') drop = atk;
  // wings: two pairs, blurred and flapping
  const flap = dead ? 0.3 : Math.abs(Math.sin(t * TAU * 11));
  for (const side of [1, -1]) for (const [wx, len, w] of [[6, 22, 7], [0, 18, 6]]) {
    const ang = side * (dead ? 1.3 : 1.15 + flap * 0.25);
    c.save(); c.translate(wx, 2.5 * side); c.rotate(ang);
    const sy = dead ? 1 : 0.55 + flap * 0.45;
    c.scale(1, sy);
    ell(c, len * 0.5, 0, len * 0.5, w);
    const g = c.createLinearGradient(0, 0, len, 0);
    g.addColorStop(0, alpha(light(pal.under, 0.3), 0.55)); g.addColorStop(1, alpha(light(pal.under, 0.6), 0.15));
    c.fillStyle = g; c.fill();
    c.strokeStyle = alpha(pal.joint, 0.5); c.lineWidth = 0.7; c.stroke();
    if (P.hi) { for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(1, 0); c.quadraticCurveTo(len * 0.4, (k - 1) * w * 0.6, len * 0.95, (k - 1) * w * 0.5); c.strokeStyle = alpha(pal.joint, 0.35); c.lineWidth = 0.5; c.stroke(); } }
    c.restore();
  }
  // tucked legs
  for (const side of [1, -1]) for (let k = 0; k < 3; k++) P.line([[6 - k * 4, 3 * side], [3 - k * 5, 6.5 * side], [-k * 5, 7 * side]], pal.joint, 1.1);
  // bile sac hanging under the abdomen
  const sw = drop >= 0 && drop < 0.3 ? 1 - drop / 0.3 * 0.4 : drop >= 0.3 ? 0.6 + (drop - 0.3) * 0.5 : 1;
  const sr = 9 * sw;
  if (!dead) P.glow(-9, 0, sr * 1.8, pal.glow, 0.25);
  ell(c, -9, 0, sr * 1.1, sr);
  const g = c.createRadialGradient(-9 + S.L[0] * 3, S.L[1] * 3, 1, -9, 0, sr * 1.2);
  g.addColorStop(0, dead ? dark(pal.sac, 0.3) : light(pal.glow, 0.4)); g.addColorStop(0.55, dead ? dark(pal.sac, 0.5) : pal.sac); g.addColorStop(1, dark(pal.sac, 0.6));
  c.fillStyle = g; c.fill(); ell(c, -9, 0, sr * 1.1, sr); P.stroke(1);
  P.spec(-9, 0, sr, 0.8);
  if (S.elite) veins(S, () => ell(c, -9, 0, sr * 1.1, sr), -9, 0, sr, sr);
  weakSpot(S, -9 - sr * 0.85, 0, 2.6, 4);
  seg(S, 3, 0, 8, 5.5, pal.shell, { ridges: 2 });
  armorPlate(S, 3, 0, 8, 5.5, 1.1);
  crest(S, -2, 8, 0, 3, 3);
  seg(S, 12, 0, 4.5, 4.2, pal.plate, { ridges: 0, veins: false });
  eyes(S, 13, 0, 2.6, 1.1, 1);
  if (P.hi) { for (const side of [1, -1]) P.line([[15, side], [19, 2.5 * side]], pal.claw, 0.9); }
  if (drop >= 0.3 && drop < 1) { // falling glob: shrinks toward the ground
    const k = (drop - 0.3) / 0.7;
    drawAcidGlobLocal(S, -9 - k * 4, k * 14, 4 * (1 - k * 0.5), k);
  }
};

// ------------------------------------------------------------------ nest ---
function drawNest(S) {
  const { c, P, pal, t, pose, hp } = S;
  const pulse = Math.sin(t * 2.1) * 0.5 + 0.5;
  const spawn = pose === 'spawn' ? (t % 2.4) / 2.4 : -1;
  const dead = S.dead;
  // goo pool
  const r = rng(5 + S.seed);
  const pool = [];
  for (let k = 0; k < 14; k++) { const a = (k / 14) * TAU; const d = 31 + r() * 7; pool.push([Math.cos(a) * d, Math.sin(a) * d * 0.9]); }
  smooth(c, pool); c.fillStyle = alpha(pal.goo, 0.9); c.fill();
  smooth(c, pool.map(([x, y]) => [x * 0.86 - 1, y * 0.86 - 1])); c.fillStyle = alpha(dark(pal.goo, 0.3), 0.8); c.fill();
  if (P.hi) for (let k = 0; k < 9; k++) { // wet highlights
    const a = r() * TAU, d = 20 + r() * 12;
    c.fillStyle = 'rgba(255,255,240,0.12)'; ell(c, Math.cos(a) * d, Math.sin(a) * d * 0.9, 2 + r() * 2, 0.8 + r(), a); c.fill();
  }
  blob(c, 6, 8, 27, 24, 0.55);
  if (dead) {
    // collapsed: broken ribs and a dim pit
    for (let k = 0; k < 7; k++) {
      const a = (k / 7) * TAU + 0.3, d = 10 + r() * 8;
      P.part(() => ell(c, Math.cos(a) * d, Math.sin(a) * d, 7, 3, a + 1.2), dark(pal.shell, 0.3), Math.cos(a) * d, Math.sin(a) * d, 7, { ow: 0.8 });
    }
    c.fillStyle = 'rgba(10,6,4,0.9)'; ell(c, 0, 0, 8, 7); c.fill();
    drawSplat(S);
    return;
  }
  // mound base
  P.part(() => smooth(c, Array.from({ length: 10 }, (_, k) => { const a = (k / 10) * TAU; const d = 24 + Math.sin(k * 2.7) * 2.5; return [Math.cos(a) * d, Math.sin(a) * d]; })), dark(pal.shell, 0.25), 0, 0, 24, { gloss: 0.6, rimW: 1.4 });
  // side vents
  for (let k = 0; k < 3; k++) {
    const a = 0.9 + k * 2.1, vx = Math.cos(a) * 16, vy = Math.sin(a) * 16;
    c.fillStyle = 'rgba(8,4,2,0.9)'; ell(c, vx, vy, 4, 3, a); c.fill();
    P.glow(vx, vy, 6, pal.glow, 0.25 + pulse * 0.25);
  }
  // curved chitin ribs spiraling up to the pit
  for (let k = 0; k < 9; k++) {
    const a = (k / 9) * TAU + 0.2;
    const ax = Math.cos(a) * 22, ay = Math.sin(a) * 22;
    const bx = Math.cos(a + 0.9) * 8, by = Math.sin(a + 0.9) * 8;
    const build = () => {
      c.beginPath(); c.moveTo(ax, ay);
      c.quadraticCurveTo(Math.cos(a + 0.55) * 18, Math.sin(a + 0.55) * 18, bx, by);
      c.quadraticCurveTo(Math.cos(a + 0.35) * 13, Math.sin(a + 0.35) * 13, Math.cos(a - 0.12) * 21, Math.sin(a - 0.12) * 21);
      c.closePath();
    };
    P.part(build, k % 2 ? pal.shell : pal.plate, (ax + bx) / 2, (ay + by) / 2, 9, { ow: 0.8, gloss: 1 });
  }
  if (hp < 0.6) cracks({ ...S, hp }, () => ell(c, 0, 0, 22, 22), 0, 0, 18, 18);
  // central pit: glowing, breathing
  const glowK = spawn >= 0 ? 0.6 + Math.sin(spawn * Math.PI) * 0.4 : 0.45 + pulse * 0.25;
  P.glow(0, 0, 18, pal.glow, glowK * 0.6);
  c.fillStyle = '#0a0503'; ell(c, 0, 0, 8.5 + pulse * 0.6, 8 + pulse * 0.6); c.fill();
  const pg = c.createRadialGradient(0, 0, 0, 0, 0, 8);
  pg.addColorStop(0, alpha(light(pal.glow, 0.3), glowK)); pg.addColorStop(1, alpha(pal.glow, 0));
  c.fillStyle = pg; ell(c, 0, 0, 8, 8); c.fill();
  // lip teeth around the pit
  for (let k = 0; k < 8; k++) {
    const a = (k / 8) * TAU + 0.2;
    P.part(() => poly(c, [[Math.cos(a - 0.2) * 9, Math.sin(a - 0.2) * 9], [Math.cos(a + 0.2) * 9, Math.sin(a + 0.2) * 9], [Math.cos(a) * 5.5, Math.sin(a) * 5.5]]), pal.claw, Math.cos(a) * 8, Math.sin(a) * 8, 3, { ow: 0.5, rim: false });
  }
  // spawning: a skitterling climbs out of the pit
  if (spawn >= 0) {
    const k = ease(clamp(spawn / 0.8, 0, 1));
    c.save(); c.translate(lerp(-2, 16, k), lerp(0, 22, k)); c.rotate(0.95); c.scale(lerp(0.25, 0.42, k), lerp(0.25, 0.42, k));
    BODY.skitter({ ...S, kind: 'skitter', pose: 'walk', phase: t * TAU * 3, hp: 1, elite: false });
    c.restore();
  }
}

// --------------------------------------------------------- acid and gore ---
function drawAcidGlobLocal(S, x, y, r, k) {
  const { c, P, pal } = S;
  P.glow(x, y, r * 3, pal.glow, 0.5);
  for (let i = 1; i <= 3; i++) { c.fillStyle = alpha(pal.glow, 0.35 / i); ell(c, x - i * r * 1.1, y, r * (1 - i * 0.22), r * (1 - i * 0.22)); c.fill(); }
  const g = c.createRadialGradient(x + S.L[0] * r * 0.4, y + S.L[1] * r * 0.4, 0, x, y, r);
  g.addColorStop(0, light(pal.glow, 0.6)); g.addColorStop(1, pal.sac);
  c.fillStyle = g; ell(c, x, y, r * 1.15, r); c.fill();
}
// splat under a dead bug (ground decal)
function drawSplat(S) {
  const { c, pal } = S;
  const r = rng(91 + S.seed);
  const R = { skitter: 14, warrior: 22, spitter: 24, ravager: 30, broodmother: 46, shrieker: 16, burrower: 26, bomber: 20, nest: 34 }[S.kind] || 20;
  const pts = [];
  for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; pts.push([Math.cos(a) * R * (0.6 + r() * 0.5), Math.sin(a) * R * (0.6 + r() * 0.5)]); }
  smooth(c, pts); c.fillStyle = alpha(dark(pal.sac, 0.35), 0.75); c.fill();
  for (let k = 0; k < 6; k++) { const a = r() * TAU, d = R * (0.9 + r() * 0.5); c.fillStyle = alpha(dark(pal.sac, 0.25), 0.7); ell(c, Math.cos(a) * d, Math.sin(a) * d, 1.5 + r() * 2, 1.5 + r() * 2); c.fill(); }
  smooth(c, pts.map(([x, y]) => [x * 0.6, y * 0.6])); c.fillStyle = alpha(pal.glow, 0.18); c.fill();
}

// Acid glob in flight (for the renderer's projectiles). angle = travel direction.
export function drawAcidGlob(ctx, x, y, size, angle = 0, opts = {}) {
  const pal = SCHEMES[opts.scheme] || SCHEMES.rust;
  const scale = size / 12;
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.rotate(angle);
  const P = painter(ctx, lightFor(angle), scale);
  drawAcidGlobLocal({ c: ctx, P, pal, L: lightFor(angle) }, 0, 0, 4, 0);
  ctx.restore();
}

// Acid puddle on the ground (spitter misses, bomber drops). k: 0 fresh .. 1 fading
export function drawAcidPool(ctx, x, y, size, opts = {}) {
  const pal = SCHEMES[opts.scheme] || SCHEMES.rust;
  const t = opts.t || 0, fade = 1 - clamp(opts.age ?? 0, 0, 1);
  const r = rng(opts.seed || 1);
  ctx.save(); ctx.translate(x, y); ctx.scale(size / 40, size / 40);
  const pts = []; for (let k = 0; k < 11; k++) { const a = (k / 11) * TAU; pts.push([Math.cos(a) * (14 + r() * 7), Math.sin(a) * (12 + r() * 7)]); }
  smooth(ctx, pts); ctx.fillStyle = alpha(pal.sac, 0.55 * fade); ctx.fill();
  smooth(ctx, pts.map(([a, b]) => [a * 0.7, b * 0.7])); ctx.fillStyle = alpha(pal.glow, 0.35 * fade); ctx.fill();
  for (let k = 0; k < 5; k++) { // popping bubbles
    const q = (t * 0.8 + k * 0.23) % 1, bx = (r() - 0.5) * 18, by = (r() - 0.5) * 14;
    ctx.strokeStyle = alpha(light(pal.glow, 0.5), (1 - q) * 0.6 * fade); ctx.lineWidth = 0.8;
    ctx.beginPath(); ctx.arc(bx, by, 1 + q * 2.5, 0, TAU); ctx.stroke();
  }
  ctx.restore();
}

// The game's enemy ids mapped to art kinds (all match today).
export const GAME_BUG_ART = { skitter: 'skitter', warrior: 'warrior', spitter: 'spitter', ravager: 'ravager', nest: 'nest', broodmother: 'broodmother',
  // stand-ins until the new bugs are drawn
  plated_warrior: 'warrior', stalker: 'skitter', bile_spitter: 'spitter', bulwark: 'ravager' };
