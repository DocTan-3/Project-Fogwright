// Squad Defense: code-drawn top-down soldier art (soft-shaded realism style).
//
// Pure canvas 2D drawing: paths, gradients and outlines, no images. No game or
// simulation imports, so the renderer can call it without touching the sim.
//
//   import { drawSoldier } from './art/soldier.js';
//   drawSoldier(ctx, screenX, screenY, sizePx, {
//     cls: 'assault',      // assault | vanguard | engineer | medic
//     weapon: 'rifle',     // pistol | smg | rifle | shotgun | lmg | marksman | flamethrower | tool
//     pose: 'idle',        // idle | walk | run | fire | reload | build | downed | revive
//     facing: angleRad,    // world angle the soldier faces (0 = +x / east, canvas y is down)
//     t: seconds,          // animation clock (any monotonic time; poses loop on it)
//   });
//
// sizePx is roughly the on-screen shoulder-to-backpack footprint. About 48 px is
// the in-game size; anything from 24 px to 600 px works. Fine detail (stitching,
// rivets, scratches, rail notches) is skipped automatically below ~70 px.
//
// Local drawing space: the soldier faces +x, +y is the soldier's right side,
// 1 unit = size / 72 px. The light comes from the top-left of the screen and
// stays there as the soldier turns.

import { installArmorSets } from './armor-sets.js';
import { packTop } from './packs.js';
import { GUN_ART_SPECS, gunImage, gunSpriteBox } from './gun-sprites.js';

const TAU = Math.PI * 2;
const UNITS = 72;
const WORLD_LIGHT = [-0.62, -0.78];
const SHADOW_OFFSET = [5, 7];

// ---------------------------------------------------------------- colors ---
function hexToRgb(h) {
  h = h.replace('#', '');
  if (h.length === 3) h = h.split('').map((c) => c + c).join('');
  const n = parseInt(h, 16);
  return [(n >> 16) & 255, (n >> 8) & 255, n & 255];
}
const rgba = (a, al = 1) => `rgba(${a[0] | 0},${a[1] | 0},${a[2] | 0},${al})`;
function mix(h, t, amt) { const a = hexToRgb(h), b = hexToRgb(t); return rgba(a.map((v, i) => v + (b[i] - v) * amt)); }
function toHex(c) {
  if (c[0] === '#') return c;
  const m = c.match(/[\d.]+/g).map(Number);
  return '#' + m.slice(0, 3).map((v) => Math.round(v).toString(16).padStart(2, '0')).join('');
}
// these run for every part of every soldier on every frame with the same few arguments: remember the answers
const memo = (fn) => { const cache = new Map(); return (h, a) => { const key = h + '|' + a; let r = cache.get(key); if (r === undefined) { r = fn(h, a); if (cache.size > 6000) cache.clear(); cache.set(key, r); } return r; }; };
const light = memo((h, a) => toHex(mix(toHex(h), '#ffffff', a)));
const dark = memo((h, a) => toHex(mix(toHex(h), '#000000', a)));
const alpha = memo((h, a) => rgba(hexToRgb(toHex(h)), a));
function rng(seed) {
  return function () {
    seed |= 0; seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
const clamp = (v, a, b) => Math.max(a, Math.min(b, v));
const lerp = (a, b, k) => a + (b - a) * k;
const ease = (k) => k * k * (3 - 2 * k);

// ----------------------------------------------------------------- data ---
const BASE = {
  fabric: '#5f6e57', fabricDark: '#4b5745', armor: '#3d4a3d', helmet: '#55654e',
  glove: '#24262a', boot: '#2a2723', metal: '#2a2f35', metalLight: '#7c8794',
  pack: '#4b5a44', strap: '#2c3329', visor: '#2f6f8f', outline: 'rgba(8,10,8,0.85)',
};

export const CLASSES = {
  // Starting look every cadet wears: plain issue kit. Other looks unlock later.
  cadet: {
    name: 'Cadet', accent: '#aab3a2', body: 1, pauldron: 0.9, gear: 'Plain issue helmet and carrier, two pouches',
    pal: { ...BASE },
  },
  assault: {
    name: 'Assault', accent: '#4fa3ff', body: 1, pauldron: 1, gear: 'Mag pouches, grenade bandolier, helmet cam',
    pal: { ...BASE },
  },
  vanguard: {
    name: 'Vanguard', accent: '#ffb347', body: 1.08, pauldron: 1.25, gear: 'Stacked heavy pauldrons, forearm bracer, face guard',
    pal: { ...BASE, armor: '#3e4346', helmet: '#4b5154', fabric: '#56604f', pack: '#3b4144' },
  },
  engineer: {
    name: 'Engineer', accent: '#5ee08a', body: 1, pauldron: 0.85, gear: 'Hard hat with headlamp, hazard pauldrons, tool loops',
    pal: { ...BASE, fabric: '#66705a', armor: '#4a5240', helmet: '#c9a43a', pack: '#57603f' },
  },
  medic: {
    name: 'Combat Medic', accent: '#ff6b8a', body: 0.97, pauldron: 0.85, gear: 'Cross helmet and armbands, stim injectors',
    pal: { ...BASE, fabric: '#5d6a5a', armor: '#45514a', helmet: '#d8dcd6', pack: '#4f5c4b' },
  },
};

// hold: shoulder (rifle-like), pistol, hip (heavy), tool (one hand)
// grip/fore: hand spots in gun space [u forward, v right]; muzzle: u of the tip.
export const WEAPONS = {
  pistol: { name: 'Pistol', hold: 'pistol', rate: 0.32, kick: 3, muzzle: 17, grip: [3, 0.6], fore: [2.2, -2.6], flash: 0.8, eject: 8, mag: [3, 0] },
  smg: { name: 'SMG', hold: 'shoulder', rate: 0.075, kick: 1.6, muzzle: 40, grip: [15, 0.5], fore: [27, -0.6], flash: 0.75, eject: 18, mag: [21, 0] },
  rifle: { name: 'Assault Rifle', hold: 'shoulder', rate: 0.12, kick: 2.2, muzzle: 64, grip: [20, 0.5], fore: [41, -0.8], flash: 1, eject: 24, mag: [27, 0] },
  shotgun: { name: 'Shotgun', hold: 'shoulder', rate: 0.8, kick: 5, muzzle: 60, grip: [19, 0.5], fore: [41, -0.6], flash: 1.5, eject: 24, mag: [30, 0], pump: true },
  lmg: { name: 'LMG', hold: 'hip', rate: 0.085, kick: 2.6, muzzle: 66, grip: [18, 0.6], fore: [36, -3.6], flash: 1.2, eject: 26, mag: [26, -7] },
  marksman: { name: 'Marksman Rifle', hold: 'shoulder', rate: 0.75, kick: 4.2, muzzle: 79, grip: [21, 0.5], fore: [46, -0.6], flash: 1.3, eject: 28, mag: [30, 0] },
  flamethrower: { name: 'Flamethrower', hold: 'hip', rate: 0, kick: 0.5, muzzle: 54, grip: [17, 0.6], fore: [36, -3.2], flash: 0, eject: 0, mag: [6, 0] },
  rocket: { name: 'Disposable Rocket Tube', hold: 'shoulder', rate: 2.2, kick: 7, muzzle: 64, grip: [22, 1.2], fore: [38, 0.8], flash: 2.2, eject: 0, mag: [0, 0], oneShot: true },
  railgun: { name: 'Railgun', hold: 'shoulder', rate: 1.6, kick: 6, muzzle: 80, grip: [21, 0.5], fore: [44, -0.6], flash: 1.4, eject: 0, mag: [28, 0] },
  tool: { name: 'Construction Tool', hold: 'tool', rate: 0.5, kick: 1, muzzle: 33, grip: [5, 0], fore: [5, 0], flash: 0, eject: 0, mag: [0, 0] },
};

// Backpacks are loadout items, separate from the body: any class can wear any
// pack. Each pack keeps its own colors; the wearer's class accent shows on tags.
export const BACKPACKS = {
  none: { name: 'No backpack' },
  radio: { name: 'Radio Pack', pal: { pack: '#4b5a44' } },
  shield: { name: 'Shield Plate', pal: { armor: '#3e4346', pack: '#3b4144' } },
  tools: { name: 'Tool Pack', pal: { pack: '#57603f' } },
  medic: { name: 'Med Pack', pal: { pack: '#4f5c4b' } },
  // approved division packs; drawn models live in packs.js
  lookout: { name: 'Lookout Pack', pal: { pack: '#6b6f48' } },
  tool_rig: { name: 'Tool Rig', pal: { pack: '#d6a62a' } },
  triage: { name: 'Triage Pack', pal: { pack: '#e4e8e4' } },
  reload_rig: { name: 'Reload Rig', pal: { pack: '#c9742a' } },
  wing: { name: 'Wing Pack', pal: { pack: '#a9c7e8' } },
  heron: { name: 'Heron Pack', pal: { pack: '#eef0ee' } },
};

// Look layers (transmog). Each look is cosmetic only; perks live on the gear's
// stats in the game, not here. Today's looks are the four original class looks.
// cyber: reserved layer for cybernetics (not drawn yet).
export const HELMET_LOOKS = {
  cadet: { name: 'Cadet issue helmet', color: CLASSES.cadet.pal.helmet },
  assault: { name: 'Combat helmet with cam', color: CLASSES.assault.pal.helmet },
  vanguard: { name: 'Crested heavy helmet', color: CLASSES.vanguard.pal.helmet },
  engineer: { name: 'Hard hat with headlamp', color: CLASSES.engineer.pal.helmet },
  medic: { name: 'White medic helmet', color: CLASSES.medic.pal.helmet },
  pilot: { name: 'Full-visor pilot helmet', color: '#c9cdc4' },
  boonie: { name: 'Boonie hat', color: '#6f7556' },
  lifeline: { name: 'Lifeline helmet', color: '#e2e6df', visor: '#2f8f5a' },
  breacher: { name: 'Breacher helmet', color: '#3a3533' },
  bulwark: { name: 'Bulwark helmet', color: '#c9a43a' },
  // Shock Trooper helmets (division armor pass)
  bulwarkHelm: { name: 'Bulwark Helm', color: '#80878d', visor: '#e0a030', custom: true },
  juggernautVisor: { name: 'Juggernaut Visor', color: '#686f76', visor: '#e0a030', custom: true },
  strike: { name: 'Strike Command helmet', color: '#3b3848' },
  logistics: { name: 'Logistics cap', color: '#4c5f6c' },
};
export const ARMOR_LOOKS = {
  cadet: { name: 'Cadet plate carrier', pal: CLASSES.cadet.pal },
  assault: { name: 'Plate carrier, mag pouches', pal: CLASSES.assault.pal },
  vanguard: { name: 'Heavy stacked plates', pal: CLASSES.vanguard.pal },
  engineer: { name: 'Hazard work armor', pal: CLASSES.engineer.pal },
  medic: { name: 'Medic carrier', pal: CLASSES.medic.pal },
  // Themed sets, one per tree branch, each with a bold silhouette (no capes).
  lifeline: { name: 'Lifeline set', set: true, trim: '#4fe07a', K: { body: 0.98, pauldron: 1.2 }, pal: { ...BASE, fabric: '#6a7468', armor: '#d9ddd6', pack: '#cfd4cc' } },
  breacher: { name: 'Breacher set', set: true, trim: '#ff4a3a', K: { body: 1.08, pauldron: 0.95 }, pal: { ...BASE, fabric: '#4f4a44', armor: '#3d3836', pack: '#3a3634' } },
  bulwark: { name: 'Bulwark set', set: true, trim: '#ffd23a', K: { body: 1.1, pauldron: 1.5 }, pal: { ...BASE, fabric: '#5a5f4c', armor: '#56604a', pack: '#4f5844' } },
  strike: { name: 'Strike Command set', set: true, trim: '#b46cff', K: { body: 0.97, pauldron: 1 }, pal: { ...BASE, fabric: '#45434f', armor: '#34323e', pack: '#3a3844' } },
  logistics: { name: 'Logistics set', set: true, trim: '#4fb2ff', K: { body: 1.02, pauldron: 0.85 }, pal: { ...BASE, fabric: '#5b6656', armor: '#4c5a62', pack: '#56604c' } },
};
// Division armor pass. weight: light | medium | heavy (Doc's baselines: body bulk comes from K).
ARMOR_LOOKS.breacherPlate = { name: 'Breacher Plate', set: true, weight: 'medium', trim: '#b8402f', K: { body: 1.04, pauldron: 1.05 }, pal: { ...BASE, fabric: '#4a4846', armor: '#3b3a3d', pack: '#3a3836' } };
ARMOR_LOOKS.juggernaut = { name: 'Juggernaut Suit', set: true, weight: 'heavy', trim: '#a8392e', K: { body: 1.14, pauldron: 1.45 }, pal: { ...BASE, fabric: '#4d5156', armor: '#5d646b', pack: '#4a4f55' } };
export const LAYERS = ['body', 'armor', 'backpack', 'helmet', 'light', 'cyber'];
// Helmet loadout light colors per support role (Doc's pick: five roles, five colors).
// medical, anti-armor, defenses (sentries, mines, barricades), airstrikes, supply and recon.
export const LOADOUT_COLORS = {
  medical: '#4fe07a', antiarmor: '#ff4a3a', defense: '#ffd23a', strike: '#b46cff', supply: '#4fb2ff', garrison: '#ff8a1f',
};

export const POSES = ['idle', 'walk', 'run', 'fire', 'reload', 'build', 'downed', 'revive'];

// The game's weapon ids mapped to the art weapon to draw.
export const GAME_WEAPON_ART = {
  assault_rifle: 'rifle', battle_rifle: 'rifle', carbine: 'rifle',
  magnum: 'pistol', sidearm: 'pistol', machine_pistol: 'smg',
  smg: 'smg', shotgun: 'shotgun', breaching_shotgun: 'shotgun', kestrel: 'pistol', smg_quiet: 'smg', ar_compact: 'rifle', sniper: 'marksman', syringe: 'pistol',
  lmg: 'lmg', flamer: 'flamethrower', marksman_rifle: 'marksman',
  grenade_launcher: 'shotgun', rocket: 'rocket', eat: 'rocket', rocket_launcher: 'rocket', railgun: 'railgun', tool: 'tool',
};
// Approved gun drawings (art/gun-sprites.js): each game weapon with a drawing gets its own art entry,
// held with the hand spots measured on the approved sheets and timed like the generic gun it replaces.
for (const [gid, sp] of Object.entries(GUN_ART_SPECS)) {
  WEAPONS['gun:' + gid] = { ...WEAPONS[sp.base], name: gid, hold: sp.hold, muzzle: sp.muzzle, grip: sp.grip, fore: sp.fore, mag: sp.mag, eject: sp.eject, pump: sp.pump, sprite: gid };
  GAME_WEAPON_ART[gid] = 'gun:' + gid;
}

// Default pack per class, until loadouts pick one.
export const CLASS_DEFAULT_BACKPACK = { cadet: 'none', assault: 'radio', vanguard: 'shield', engineer: 'tools', medic: 'medic' };
export const GAME_CLASS_ART = { Assault: 'assault', Vanguard: 'vanguard', Engineer: 'engineer', 'Combat Medic': 'medic' };

// Reload length (seconds) per pose loop; the game can pass progress instead.
const RELOAD_TIME = 1.6;

// ------------------------------------------------------------ path utils ---
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(rx, 0.01), Math.max(ry, 0.01), rot, 0, TAU); }
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); }
function capsule(c, ax, ay, bx, by, ra, rb) {
  const ang = Math.atan2(by - ay, bx - ax), nx = -Math.sin(ang), ny = Math.cos(ang);
  c.beginPath(); c.moveTo(ax + nx * ra, ay + ny * ra); c.lineTo(bx + nx * rb, by + ny * rb);
  c.arc(bx, by, rb, ang + Math.PI / 2, ang - Math.PI / 2, true);
  c.lineTo(ax - nx * ra, ay - ny * ra);
  c.arc(ax, ay, ra, ang - Math.PI / 2, ang + Math.PI / 2, true); c.closePath();
}
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
// two-bone IK: elbow position bending toward `side` (+1 right / -1 left)
function ik(s, h, a, b, side) {
  const dx = h[0] - s[0], dy = h[1] - s[1];
  const d = clamp(Math.hypot(dx, dy), Math.abs(a - b) + 0.01, a + b - 0.01);
  const base = Math.atan2(dy, dx);
  const off = Math.acos(clamp((a * a + d * d - b * b) / (2 * a * d), -1, 1));
  const ang = base + off * side;
  return [s[0] + Math.cos(ang) * a, s[1] + Math.sin(ang) * a];
}

// --------------------------------------------------------------- painter ---
// Wraps a context with the soft-shaded fill: radial gradient lit from L, thin
// outline, rim light on the lit edge.
function painter(c, L, scale, outline) {
  const hi = scale >= 0.95; // fine detail when a unit is about 1 px or more
  const ow = 1.3;
  function stroke(w = 1, col = outline) { c.lineJoin = 'round'; c.lineCap = 'round'; c.strokeStyle = col; c.lineWidth = ow * w; c.stroke(); }
  function grad(base, cx, cy, r, gloss = 0) {
    const g = c.createRadialGradient(cx + L[0] * r * 0.5, cy + L[1] * r * 0.5, r * 0.05, cx, cy, r * 1.25);
    g.addColorStop(0, light(base, 0.22 + gloss * 0.22));
    g.addColorStop(0.55, base);
    g.addColorStop(1, dark(base, 0.5));
    return g;
  }
  // build() must create the path; it is called several times.
  function part(build, base, cx, cy, r, o = {}) {
    build(); c.fillStyle = grad(base, cx, cy, r, o.gloss ? 1 : 0); c.fill();
    if (o.under) { o.under(); }
    build(); stroke(o.ow ?? 1);
    if (hi && o.rim !== false) {
      c.save(); build(); c.clip(); build();
      c.lineWidth = 1.6 * (o.rimW ?? 1);
      const g = c.createLinearGradient(cx + L[0] * r, cy + L[1] * r, cx - L[0] * r, cy - L[1] * r);
      g.addColorStop(0, 'rgba(255,255,255,0.3)'); g.addColorStop(0.35, 'rgba(255,255,255,0)');
      c.strokeStyle = g; c.stroke(); c.restore();
    }
  }
  function line(pts, col, w, dash) {
    c.beginPath(); c.moveTo(pts[0][0], pts[0][1]);
    for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]);
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.lineJoin = 'round';
    if (dash) c.setLineDash(dash); c.stroke(); if (dash) c.setLineDash([]);
  }
  function stitch(build, col = 'rgba(255,255,255,0.2)') {
    if (!hi) return;
    c.save(); build(); c.setLineDash([1.1, 1.1]); c.strokeStyle = col; c.lineWidth = 0.42; c.stroke(); c.restore();
  }
  function rivet(x, y, r = 0.7) {
    if (!hi) return;
    c.fillStyle = 'rgba(0,0,0,0.45)'; c.beginPath(); c.arc(x + 0.25, y + 0.25, r, 0, TAU); c.fill();
    c.fillStyle = '#a9b2ba'; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath(); c.arc(x + L[0] * r * 0.4, y + L[1] * r * 0.4, r * 0.35, 0, TAU); c.fill();
  }
  function glow(x, y, r, col, a = 0.6) {
    const g = c.createRadialGradient(x, y, 0, x, y, r);
    g.addColorStop(0, alpha(col, a)); g.addColorStop(1, alpha(col, 0));
    c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  }
  function shade(build, cx, cy, r, a = 0.35) { // extra AO inside a path
    c.save(); build(); c.clip();
    const g = c.createRadialGradient(cx, cy, r * 0.4, cx, cy, r * 1.3);
    g.addColorStop(0, 'rgba(0,0,0,0)'); g.addColorStop(1, `rgba(0,0,0,${a})`);
    c.fillStyle = g; c.fillRect(cx - r * 1.4, cy - r * 1.4, r * 2.8, r * 2.8); c.restore();
  }
  return { part, stroke, line, stitch, rivet, glow, shade, grad, hi, c, L };
}

// ------------------------------------------------------------ pose rig ---
// Works out where everything goes for a pose. All in local units.
function rig(o, W, K) {
  const t = o.t || 0, pose = o.pose || 'idle';
  const r = {
    pose, breathe: Math.sin(t * TAU / 3.2), lean: 0, twist: 0, headFwd: 0, crouch: 0,
    legs: null, gun: null, hands: null, slung: false, holdTool: false, kneel: false,
    flash: 0, recoil: 0, shots: [], pump: 0, reload: -1, sparks: false, compress: 0, lying: false,
  };
  const b = r.breathe * K.body;
  const stand = { R: [2, 9], L: [2, -9] };
  r.legs = stand;

  // gun placement by hold type: anchor [x,y], angle
  const holds = {
    shoulder: { idle: [-1, 14.5, -0.13], run: [5, 12, -0.6], ready: [2, 12, -0.5] },
    pistol: { idle: [17, 4, -0.04], run: [12, 15, -0.35], ready: [12, 10, -0.5] },
    hip: { idle: [-3, 16.5, -0.07], run: [0, 15, -0.32], ready: [0, 14, -0.4] },
    tool: { idle: [9, 17, -0.18], run: [6, 17, -0.4], ready: [10, 14, -0.4] },
  }[W.hold];

  let [gx, gy, ga] = holds.idle;
  gx += b * 0.5; ga += Math.sin(t * TAU / 3.2 - 0.6) * 0.008;

  if (pose === 'walk' || pose === 'run') {
    const run = pose === 'run';
    const ph = t * TAU * (run ? 1.55 : 0.95);
    const stride = run ? 23 : 15;
    r.legs = {
      R: [4 + Math.sin(ph) * stride, 11],
      L: [4 - Math.sin(ph) * stride, -11],
      lift: [Math.max(0, Math.cos(ph)), Math.max(0, -Math.cos(ph))],
    };
    r.twist = -Math.sin(ph) * (run ? 0.09 : 0.045);
    r.lean = run ? 3 : 0.6;
    const bob = Math.abs(Math.cos(ph)) * (run ? 1.2 : 0.6);
    if (run) [gx, gy, ga] = holds.run;
    gx += bob * 0.5 + r.lean;
    ga += Math.sin(ph) * (run ? 0.05 : 0.02);
  } else if (pose === 'fire') {
    if (W.rate > 0) {
      const ph = (t % W.rate) / W.rate;
      r.recoil = Math.pow(1 - ph, W.rate > 0.4 ? 3 : 2);
      r.flash = ph < (W.rate > 0.4 ? 0.12 : 0.45) ? 1 - ph / (W.rate > 0.4 ? 0.12 : 0.45) : 0;
      r.flashSeed = Math.floor(t / W.rate);
      if (W.pump) r.pump = ph > 0.35 && ph < 0.85 ? Math.sin((ph - 0.35) / 0.5 * Math.PI) : 0;
      // spent casings still in the air
      if (W.eject) for (let k = 0; k < 4; k++) {
        const age = (t % W.rate) + k * W.rate;
        if (age < 0.45) r.shots.push({ age, seed: Math.floor(t / W.rate) - k });
      }
    } else if (W.hold === 'tool') {
      r.sparks = true;
    } else {
      r.flame = true; r.recoil = 0.25 + Math.sin(t * 40) * 0.15;
    }
    gx -= r.recoil * W.kick; ga -= r.recoil * W.kick * 0.012;
    r.lean = 0.8;
  } else if (pose === 'reload') {
    r.reload = o.progress != null ? clamp(o.progress, 0, 1) : (t % RELOAD_TIME) / RELOAD_TIME;
    [gx, gy, ga] = holds.ready;
    gx += b * 0.4;
  } else if (pose === 'build') {
    r.slung = W.hold !== 'tool'; r.holdTool = true; r.kneel = true; r.sparks = true;
    r.lean = 3; r.headFwd = 1.5;
    r.legs = { R: [16, 10], L: [-22, -8], kneeL: true };
    r.compress = Math.sin(t * TAU * 1.6);
  } else if (pose === 'revive') {
    r.slung = true; r.kneel = true; r.lean = 3.5; r.headFwd = 2;
    r.legs = { R: [14, 11], L: [-22, -8], kneeL: true };
    r.compress = Math.max(0, Math.sin(t * TAU * 1.8));
  } else if (pose === 'downed') {
    r.lying = true;
  }
  r.gun = { x: gx, y: gy, a: ga };
  return r;
}

// ================================================================= draw ===
export function drawSoldier(ctx, x, y, size, opts = {}) {
  const clsId = CLASSES[opts.cls] ? opts.cls : 'cadet';
  // Layers (transmog): the class sets only the accent color; helmet and armor
  // looks are chosen separately and can go over any class. Defaults match the class.
  const helmetLook = HELMET_LOOKS[opts.helmet] ? opts.helmet : clsId;
  const armorLook = ARMOR_LOOKS[opts.armor] ? opts.armor : clsId;
  const AL = ARMOR_LOOKS[armorLook];
  const K = AL.K ? { ...CLASSES.cadet, ...AL.K } : CLASSES[armorLook]; // body bulk and pauldron size come from the armor look
  const wName = WEAPONS[opts.weapon] ? opts.weapon : 'rifle';
  const W = WEAPONS[wName];
  const scale = size / UNITS;
  const facing = opts.facing || 0;
  const L = [
    WORLD_LIGHT[0] * Math.cos(-facing) - WORLD_LIGHT[1] * Math.sin(-facing),
    WORLD_LIGHT[0] * Math.sin(-facing) + WORLD_LIGHT[1] * Math.cos(-facing),
  ];
  const R = rig(opts, W, K);
  const c = ctx;
  c.save();
  c.translate(x, y); c.scale(scale, scale);
  const pal = { ...ARMOR_LOOKS[armorLook].pal, trim: AL.trim || CLASSES[clsId].accent, helmet: HELMET_LOOKS[helmetLook].color, ...(HELMET_LOOKS[helmetLook].visor ? { visor: HELMET_LOOKS[helmetLook].visor } : {}), accent: CLASSES[clsId].accent, ...(opts.palette || {}) };
  const P = painter(c, L, scale, pal.outline);
  const S = { c, P, K, W, wName, pal, R, L, scale, facing, t: opts.t || 0, opts, helmetLook, armorLook, clsId };

  if (R.lying) { drawDowned(S); c.restore(); return; }

  drawShadow(S);
  c.rotate(facing);
  // shoulder twist applies to the upper body only
  drawLegs(S, 'back');
  c.save();
  c.translate(R.lean, 0);
  c.rotate(R.twist);
  drawPack(S);
  if (R.slung) drawSlung(S);
  drawTorso(S);
  c.save(); c.rotate(-R.twist); c.translate(-R.lean, 0); drawLegs(S, 'front'); c.restore();
  drawArmsAndWeapon(S);
  if (!opts.civilian) drawPauldrons(S); // civilians wear plain clothes
  drawSetExtras(S);
  drawHelmet(S);
  drawEffects(S);
  c.restore();
  c.restore();
}

// A weapon drawn alone, side-on, for menus: `size` is the on-screen length in px, centered on x, y.
export function drawGunIcon(ctx, x, y, size, weapon, view = 'side', maxH = Infinity) {
  const sp = GUN_ART_SPECS[weapon.startsWith('gun:') ? weapon.slice(4) : weapon];
  if (sp) {
    const img = gunImage(sp.sprite, view), b = gunSpriteBox(sp.sprite, view);
    if (img && b) {
      // fit the drawing's own box into `size` px of width
      const k = Math.min(size / b.w, maxH / b.h);
      ctx.save(); ctx.imageSmoothingEnabled = true; ctx.imageSmoothingQuality = 'high';
      ctx.drawImage(img, x - (b.w * k) / 2, y - (b.oy + b.h / 2) * k * 0 - (b.h * k) / 2, b.w * k, b.h * k);
      ctx.restore();
      return;
    }
  }
  const wName = WEAPONS[weapon] ? weapon : 'rifle';
  const W = WEAPONS[wName], K = { ...CLASSES.cadet }, AL = ARMOR_LOOKS.cadet;
  const pal = { ...AL.pal, trim: CLASSES.cadet.accent, helmet: HELMET_LOOKS.cadet.color, accent: CLASSES.cadet.accent };
  const len = Math.max(W.muzzle, 30) + 8;
  const scale = size / len;
  const R = rig({ pose: 'idle', t: 0 }, W, K);
  ctx.save(); ctx.translate(x, y); ctx.scale(scale, scale); ctx.translate(-W.muzzle / 2 - 2, 0);
  const P = painter(ctx, WORLD_LIGHT, scale, pal.outline);
  const S = { c: ctx, P, K, W, wName, pal, R, L: WORLD_LIGHT, scale, facing: 0, t: 0, opts: {}, helmetLook: 'cadet', armorLook: 'cadet', clsId: 'cadet' };
  drawWeaponGeometry(S, wName, { slung: true });
  ctx.restore();
}

// --------------------------------------------------------------- shadow ---
function blob(c, ex, ey, rx, ry, a, rot = 0) {
  c.save(); c.translate(ex, ey); c.rotate(rot); c.scale(rx, ry);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 1);
  g.addColorStop(0, `rgba(0,0,0,${a})`); g.addColorStop(0.6, `rgba(0,0,0,${a * 0.6})`); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 1, 0, TAU); c.fill(); c.restore();
}
function drawShadow(S) {
  const { c, K, R, W, facing } = S;
  c.save(); c.translate(SHADOW_OFFSET[0], SHADOW_OFFSET[1]); c.rotate(facing);
  blob(c, -4 + R.lean, 0, 38 * K.body, 35 * K.body, 0.5);
  const g = R.gun;
  if (!R.slung && !S.opts.unarmed) {
    const len = W.muzzle;
    const mx = g.x + Math.cos(g.a) * len * 0.55, my = g.y + Math.sin(g.a) * len * 0.55;
    blob(c, mx, my, len * 0.5, 7, 0.4, g.a);
  }
  if (R.legs && (R.pose === 'walk' || R.pose === 'run' || R.kneel)) {
    blob(c, R.legs.R[0], R.legs.R[1], 9, 6, 0.3); blob(c, R.legs.L[0], R.legs.L[1], 9, 6, 0.3);
  }
  c.restore();
}

// ----------------------------------------------------------------- legs ---
function boot(S, fx, fy, ang, lift = 0, knee = false) {
  const { P, pal, c } = S;
  const s = 1 + lift * 0.12;
  P.part(() => { c.beginPath(); c.ellipse(fx, fy, 6.4 * s, 3.6 * s, ang, 0, TAU); }, pal.boot, fx, fy, 6, { rim: true });
  if (P.hi) { // sole tread + laces
    c.save(); c.translate(fx, fy); c.rotate(ang);
    P.line([[-3.5, 0], [3.5, 0]], 'rgba(255,255,255,0.12)', 0.5, [0.8, 0.8]);
    P.line([[3, -2.2], [4.6, 0], [3, 2.2]], 'rgba(0,0,0,0.4)', 0.5);
    c.restore();
  }
  if (knee) {
    P.part(() => ell(c, fx + 2, fy, 4.2, 3.6), pal.armor, fx + 2, fy, 4, { gloss: true });
    c.fillStyle = alpha(pal.accent, 0.8); c.fillRect(fx + 1.4, fy - 2.8, 1.2, 5.6);
  }
}
// layer 'back' draws legs under the body; 'front' draws a foot stepping out ahead
// of the chest on top of it, so strides read from straight above.
function drawLegs(S, layer) {
  const { c, P, pal, R, K } = S;
  const Lg = R.legs; if (!Lg) return;
  if (R.kneel && layer === 'front') return;
  const hipR = [-6 + R.lean * 0.5, 7 * K.body], hipL = [-6 + R.lean * 0.5, -7 * K.body];
  const legW = 5.4 * K.body;
  if (R.kneel) {
    // right leg: foot planted forward, knee up (seen as a short thigh)
    const kneeR = [Lg.R[0] - 2, Lg.R[1] + 2];
    P.part(() => capsule(c, hipR[0], hipR[1], kneeR[0], kneeR[1], legW, legW * 0.9), pal.fabricDark, (hipR[0] + kneeR[0]) / 2, (hipR[1] + kneeR[1]) / 2, 10);
    boot(S, Lg.R[0] + 2, Lg.R[1] + 1.5, 0.08, 0, true);
    // left leg: knee on the ground under the body, shin and boot behind
    const kneeL = [-10, -10];
    P.part(() => capsule(c, kneeL[0], kneeL[1], Lg.L[0], Lg.L[1], legW * 0.85, legW * 0.7), pal.fabricDark, (kneeL[0] + Lg.L[0]) / 2, (kneeL[1] + Lg.L[1]) / 2, 10);
    boot(S, Lg.L[0] - 3, Lg.L[1], Math.PI + 0.1);
    return;
  }
  const lift = Lg.lift || [0, 0];
  for (const [hip, foot, lf] of [[hipR, Lg.R, lift[0]], [hipL, Lg.L, lift[1]]]) {
    const fwd = foot[0] - hip[0];
    if ((layer === 'front') !== (foot[0] > 9)) continue;
    if (Math.abs(fwd) > 4) {
      P.part(() => capsule(c, hip[0], hip[1], foot[0], foot[1], legW, legW * 0.8), pal.fabricDark, (hip[0] + foot[0]) / 2, (hip[1] + foot[1]) / 2, 10, { rim: false });
      // knee pad partway down the leg on forward steps
      if (fwd > 6) { const kx = lerp(hip[0], foot[0], 0.55), ky = lerp(hip[1], foot[1], 0.55);
        P.part(() => ell(c, kx, ky, 3.6, 3.2), S.pal.armor, kx, ky, 3.5, { rim: false, ow: 0.7 }); }
    }
    boot(S, foot[0] + 1.5, foot[1], 0, lf);
  }
}

// ---------------------------------------------------------------- packs ---
function drawPack(S0) {
  const id = BACKPACKS[S0.opts.backpack] ? S0.opts.backpack : 'none';
  if (id === 'none') return; // drawTorso adds the carrier's back panel instead
  const S = { ...S0, pal: { ...S0.pal, ...BACKPACKS[id].pal, accent: S0.pal.accent } };
  (packTop[id] || { radio: packAssault, shield: packVanguard, tools: packEngineer, medic: packMedic }[id])(S);
  // pack shoulder straps
  const { c, P, pal, K } = S;
  for (const s of [-1, 1]) {
    const build = () => capsule(c, -16 * K.body, s * 9 * K.body, 6, s * 11 * K.body, 2.6, 2.2);
    build(); c.fillStyle = pal.strap; c.fill(); P.stroke(0.6);
    P.stitch(() => { c.beginPath(); c.moveTo(-15 * K.body, s * 9 * K.body); c.lineTo(5, s * 11 * K.body); });
    if (P.hi) { c.fillStyle = '#8b9196'; rr(c, -9, s * 10 - 1.4, 2.6, 2.8, 0.6); c.fill(); }
  }
}
// no pack: the back of the plate carrier, with a drag handle and a name tape
function backPanel(S) {
  const { c, P, pal, K } = S;
  const b = K.body;
  const plate = () => rr(c, -19 * b, -12 * b, 9, 24 * b, 3.5);
  P.part(plate, pal.armor, -14.5 * b, 0, 12);
  P.stitch(() => rr(c, -18 * b, -11 * b, 7, 22 * b, 3));
  if (P.hi) { rr(c, -17.5 * b, -3, 2.4, 6, 1); c.strokeStyle = '#2a302a'; c.lineWidth = 1; c.stroke(); }
  c.fillStyle = alpha(pal.accent, 0.85); rr(c, -13.6 * b, -5, 2.2, 10, 0.6); c.fill();
}
function antenna(S, ax, ay, len, sway) {
  const { c, P, pal } = S;
  if (S.scale < 0.8) return;
  const tx = ax - len * 0.7 + sway, ty = ay - len * 0.72;
  c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax - len * 0.45, ay - len * 0.3, tx, ty);
  c.strokeStyle = pal.outline; c.lineWidth = 1.8; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.moveTo(ax, ay); c.quadraticCurveTo(ax - len * 0.45, ay - len * 0.3, tx, ty);
  c.strokeStyle = pal.metalLight; c.lineWidth = 0.8; c.stroke();
  c.fillStyle = pal.outline; c.beginPath(); c.arc(tx, ty, 1.4, 0, TAU); c.fill();
  P.glow(tx, ty, 2.5, pal.accent, 0.5 + 0.3 * Math.sin(S.t * 5));
}
function packAssault(S) {
  const { c, P, pal, K, R } = S;
  const x = -33 * K.body, y = -15, w = 20, h = 30;
  antenna(S, x + 4, y + 3, 22, R.breathe * 0.8);
  P.part(() => rr(c, x, y, w, h, 5), pal.pack, x + w / 2, 0, 16);
  P.part(() => rr(c, x + 3, y - 5, 12, 7, 2.5), dark(pal.pack, 0.08), x + 9, y - 1.5, 7, { rim: false });
  P.part(() => rr(c, x + 3, y + h - 2, 12, 7, 2.5), dark(pal.pack, 0.08), x + 9, y + h + 1.5, 7, { rim: false });
  P.part(() => rr(c, x + 2, y + 4, 9, h - 8, 3), light(pal.pack, 0.06), x + 6, 0, 10);
  P.stitch(() => rr(c, x + 3.2, y + 5.2, 6.6, h - 10.4, 2));
  // ammo can with latch
  P.part(() => rr(c, x + 12.5, y + 7, 7, h - 14, 1.5), '#3a4136', x + 16, 0, 8, { gloss: true });
  if (P.hi) { P.line([[x + 13.5, -3], [x + 18.5, -3]], 'rgba(0,0,0,0.5)', 0.7); P.line([[x + 13.5, 3], [x + 18.5, 3]], 'rgba(0,0,0,0.5)', 0.7); c.fillStyle = '#c8b26a'; c.font = 'bold 2.4px sans-serif'; c.save(); c.translate(x + 16, 0); c.rotate(Math.PI / 2); c.textAlign = 'center'; c.fillText('7.62', 0, 0.8); c.restore(); }
  // radio box on the pack
  P.part(() => rr(c, x - 3, y + 2, 6, 8, 1.2), '#2b3030', x, y + 6, 5, { gloss: true });
  if (P.hi) { c.fillStyle = pal.accent; c.fillRect(x - 1.8, y + 3.2, 1.4, 1.4); }
  c.fillStyle = pal.accent; rr(c, x + 4, -3, 4, 6, 1); c.fill();
}
function packVanguard(S) {
  const { c, P, pal, K } = S;
  const b = K.body;
  // power unit under the shield
  P.part(() => rr(c, -36 * b, -12, 14, 24, 4), '#2f3437', -29 * b, 0, 14, { gloss: true });
  if (P.hi) for (let i = 0; i < 4; i++) P.line([[-35 * b, -8 + i * 5.3], [-31 * b, -8 + i * 5.3]], 'rgba(0,0,0,0.55)', 1);
  // big folded shield plate on the back: curved hexagon
  const sh = () => {
    c.beginPath();
    c.moveTo(-31 * b, -19); c.lineTo(-20 * b, -23); c.quadraticCurveTo(-14 * b, 0, -20 * b, 23);
    c.lineTo(-31 * b, 19); c.quadraticCurveTo(-37 * b, 0, -31 * b, -19); c.closePath();
  };
  P.part(sh, pal.armor, -25 * b, 0, 22, { gloss: true, rimW: 1.4 });
  // raised center ridge + hazard chevrons in accent
  c.save(); sh(); c.clip();
  c.fillStyle = alpha(pal.accent, 0.9);
  for (let i = -2; i <= 2; i++) { const yy = i * 7.5; poly(c, [[-33 * b, yy - 1.6], [-27 * b, yy + 1.2], [-21 * b, yy - 1.6], [-21 * b, yy + 1], [-27 * b, yy + 3.8], [-33 * b, yy + 1]]); c.fill(); }
  const g = c.createLinearGradient(-30 * b, 0, -18 * b, 0); g.addColorStop(0, 'rgba(0,0,0,0.25)'); g.addColorStop(1, 'rgba(255,255,255,0.08)');
  c.fillStyle = g; c.fillRect(-40 * b, -25, 26 * b, 50);
  c.restore(); sh(); P.stroke(1);
  for (const yy of [-17, 17]) P.rivet(-29 * b, yy); for (const yy of [-20, 20]) P.rivet(-22 * b, yy);
  // grab handle
  if (P.hi) { rr(c, -27.5 * b, -4, 3, 8, 1.2); c.strokeStyle = '#8e969c'; c.lineWidth = 0.9; c.stroke(); }
}
function packEngineer(S) {
  const { c, P, pal } = S;
  // frame
  P.part(() => rr(c, -33, -17, 21, 34, 3), '#3b3f36', -22, 0, 18);
  // two welding gas cylinders along the length
  for (const [yy, col] of [[-11, pal.accent], [11, '#c9a43a']]) {
    P.part(() => capsule(c, -35, yy, -14, yy, 4.6, 4.6), dark(col, 0.25), -24, yy, 8, { gloss: true });
    // valve + gauge at the top end
    P.part(() => ell(c, -12.2, yy, 2, 2), '#9aa2a8', -12.2, yy, 2, { rim: false, ow: 0.6 });
    if (P.hi) { c.fillStyle = '#f2f2e6'; c.beginPath(); c.arc(-15.5, yy + 2.6 * Math.sign(yy), 1.4, 0, TAU); c.fill(); c.strokeStyle = '#222'; c.lineWidth = 0.35; c.stroke(); P.line([[-15.5, yy + 2.6 * Math.sign(yy)], [-14.7, yy + 2.1 * Math.sign(yy)]], '#c33', 0.35); }
    if (P.hi) P.line([[-33, yy - 3.6], [-17, yy - 3.6]], 'rgba(255,255,255,0.28)', 0.8);
  }
  // toolbox in the middle with tool handles sticking out
  P.part(() => rr(c, -32, -6, 14, 12, 1.5), '#c9a43a', -25, 0, 9, { gloss: true });
  if (P.hi) {
    c.fillStyle = '#1d1d1a'; for (let i = 0; i < 4; i++) { c.save(); c.beginPath(); c.rect(-32, -6, 14, 12); c.clip(); c.translate(-32 + i * 4, -6); c.rotate(0.6); c.fillRect(0, 0, 1.6, 16); c.restore(); }
    P.line([[-29, -1.4], [-21, -1.4]], '#4a4a44', 1.2);
  }
  // wrench + hammer handle poking out the back
  P.part(() => capsule(c, -40, -3, -31, -2, 1.1, 1.1), '#9aa2a8', -35, -2.5, 4, { rim: false, ow: 0.6 });
  P.part(() => { c.beginPath(); c.arc(-41, -3, 2.3, 0.6, TAU - 0.6); c.closePath(); }, '#9aa2a8', -41, -3, 2.5, { rim: false, ow: 0.6 });
  P.part(() => capsule(c, -40, 3, -31, 2.5, 1, 1), '#6b4a2a', -35, 3, 4, { rim: false, ow: 0.6 });
  P.part(() => rr(c, -43, 0.5, 4, 5, 0.6), '#5a6168', -41, 3, 3, { rim: false, ow: 0.6 });
  // cable coil on the side
  const cx = -18, cy = -19;
  for (let i = 0; i < 3; i++) { ell(c, cx - i * 0.6, cy, 4.6 - i * 1.2, 2.8 - i * 0.6); c.strokeStyle = i % 2 ? '#e05a2a' : '#1e1e1e'; c.lineWidth = 1.2; c.stroke(); }
}
function packMedic(S) {
  const { c, P, pal } = S;
  // rounded med pack
  P.part(() => rr(c, -33, -15, 21, 30, 7), pal.pack, -22, 0, 17);
  // IV fluid bag clipped to the side, translucent with fluid level
  const iv = () => rr(c, -30, 15, 10, 6, 2.2);
  iv(); c.fillStyle = 'rgba(210,235,245,0.55)'; c.fill(); P.stroke(0.7, 'rgba(10,20,25,0.7)');
  c.save(); iv(); c.clip(); c.fillStyle = 'rgba(255,107,138,0.55)'; c.fillRect(-30, 17.5 + Math.sin(S.t * 2) * 0.3, 10, 4); c.restore();
  if (P.hi) { c.fillStyle = 'rgba(255,255,255,0.7)'; rr(c, -29, 15.8, 4, 1, 0.5); c.fill();
    c.beginPath(); c.moveTo(-20, 18); c.bezierCurveTo(-15, 20, -12, 15, -10, 13); c.strokeStyle = 'rgba(220,240,245,0.6)'; c.lineWidth = 0.6; c.stroke(); }
  // defib unit on the other side
  P.part(() => rr(c, -30, -21, 11, 6.5, 1.5), '#e4e4dc', -24.5, -18, 6, { gloss: true });
  if (P.hi) { c.fillStyle = '#ffd34d'; poly(c, [[-25, -20.2], [-26.6, -17.6], [-24.8, -17.6], [-25.8, -15.5], [-23, -18.6], [-24.8, -18.6], [-23.8, -20.2]]); c.fill(); }
  // white field + class cross
  P.part(() => ell(c, -22.5, 0, 8.4, 8.4), '#ecefea', -22.5, 0, 8.4, { gloss: true });
  c.fillStyle = pal.accent;
  rr(c, -25, -6, 5, 12, 0.8); c.fill(); rr(c, -28.5, -2.5, 12, 5, 0.8); c.fill();
  c.strokeStyle = dark(pal.accent, 0.35); c.lineWidth = 0.5;
  poly(c, [[-25, -6], [-20, -6], [-20, -2.5], [-16.5, -2.5], [-16.5, 2.5], [-20, 2.5], [-20, 6], [-25, 6], [-25, 2.5], [-28.5, 2.5], [-28.5, -2.5], [-25, -2.5]]); c.stroke();
  P.stitch(() => ell(c, -22.5, 0, 10.2, 10.2));
}

// slung main weapon across the back for build / revive
function drawSlung(S) {
  const { c, K } = S;
  c.save(); c.translate(-30 * K.body, 14); c.rotate(-1.25);
  drawWeaponGeometry(S, S.wName === 'tool' ? 'rifle' : S.wName, { slung: true });
  c.restore();
  // sling strap
  S.P.line([[-28, 12], [-6, -20]], S.pal.strap, 1.6);
}

// --------------------------------------------------------------- torso ---
function drawTorso(S) {
  const { c, P, pal, K, R, opts } = S;
  const b = K.body, br = R.breathe;
  const rx = 14 * b + br * 0.15, ry = (25.5 + br * 0.45) * b;
  P.part(() => ell(c, -4, 0, rx, ry), pal.fabric, -4, 0, 26);
  if (!BACKPACKS[opts.backpack] || opts.backpack === 'none') backPanel(S);
  // plate carrier
  const plate = () => {
    c.beginPath(); c.moveTo(-6, -18 * b); c.quadraticCurveTo(10, -17 * b, 11.5, 0);
    c.quadraticCurveTo(10, 17 * b, -6, 18 * b); c.quadraticCurveTo(-1, 0, -6, -18 * b); c.closePath();
  };
  P.part(plate, pal.armor, 3, 0, 18, { gloss: S.armorLook === 'vanguard' });
  P.stitch(() => { c.beginPath(); c.moveTo(-4.5, -16.5 * b); c.quadraticCurveTo(9, -15.5 * b, 10.2, 0); c.quadraticCurveTo(9, 15.5 * b, -4.5, 16.5 * b); });
  const cls = S.armorLook;
  if (ARMOR_LOOKS[cls].set) setTorso(S, plate, b);
  else if (cls === 'cadet') {
    // basic issue carrier: one pouch each side, a name tape
    for (const s of [-1, 1]) P.part(() => rr(c, 1.5, s * 12.5 - 2.8, 7.5, 5.6, 1.2), dark(pal.armor, 0.1), 5, s * 12.5, 5, { rim: false, ow: 0.6 });
    if (P.hi) { c.fillStyle = 'rgba(220,225,210,0.55)'; rr(c, 6.5, -2.2, 2.2, 4.4, 0.4); c.fill(); }
  } else if (cls === 'assault') {
    // triple mag pouches each side
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const py = s * (11 + i * 3.6) * b - (s < 0 ? 3.2 : 0);
      P.part(() => rr(c, 2 - i * 1.5, py, 8, 3.2, 1), dark(pal.armor, 0.1), 6, py + 1.6, 5, { rim: false, ow: 0.6 });
      if (P.hi) { c.fillStyle = '#c8a24a'; c.fillRect(8.5 - i * 1.5, py + 0.7, 1.2, 1.8); }
    }
    // bandolier with grenades diagonal over the plate
    P.line([[-7, -17], [9, 13]], '#2c3329', 3);
    if (P.hi) for (let i = 0; i < 4; i++) { const k = 0.15 + i * 0.22; P.part(() => ell(c, lerp(-7, 9, k), lerp(-17, 13, k), 1.8, 1.8), '#4c5a3a', lerp(-7, 9, k), lerp(-17, 13, k), 2, { rim: false, ow: 0.5 }); }
  } else if (cls === 'vanguard') {
    // segmented chest plates + abdomen
    for (let i = 0; i < 3; i++) { const xx = 4 - i * 4; P.line([[xx, -12 * b + i], [xx + 1.5, 0], [xx, 12 * b - i]], 'rgba(0,0,0,0.45)', 0.7); }
    P.rivet(7, -8); P.rivet(7, 8);
    c.fillStyle = alpha(pal.accent, 0.9); rr(c, 5.6, -1.4, 4.6, 2.8, 0.8); c.fill();
  } else if (cls === 'engineer') {
    // utility pouches + tool loops (screwdriver, pliers) + hazard tape
    for (const s of [-1, 1]) P.part(() => rr(c, 1, s * 12.5 - 3, 8, 6, 1.2), '#5b5a43', 5, s * 12.5, 5, { rim: false, ow: 0.6 });
    P.line([[0, -6], [8, -7]], '#e05a2a', 1.2); P.line([[8, -7], [10.5, -7.4]], '#c9cdd1', 0.6);
    P.line([[0, -3], [7.5, -3.5]], '#2f6fd0', 1.2); P.line([[7.5, -3.5], [10, -3.7]], '#c9cdd1', 0.6);
    if (P.hi) { c.save(); plate(); c.clip(); c.fillStyle = '#e2c13a'; c.fillRect(-6, 4, 18, 2.4); c.fillStyle = '#111'; for (let i = 0; i < 6; i++) { c.save(); c.translate(-5 + i * 3, 4); c.rotate(0.6); c.fillRect(0, -1, 1.1, 5); c.restore(); } c.restore(); }
  } else if (cls === 'medic') {
    // pouches with crosses + a row of glowing stim injectors
    for (const s of [-1, 1]) {
      P.part(() => rr(c, 1, s * 12.5 - 3, 8, 6, 1.6), '#d9dcd5', 5, s * 12.5, 5, { rim: false, ow: 0.6 });
      c.fillStyle = pal.accent; c.fillRect(4.3, s * 12.5 - 2, 1.4, 4); c.fillRect(3, s * 12.5 - 0.7, 4, 1.4);
    }
    for (let i = 0; i < 4; i++) {
      const yy = -5.4 + i * 3.6;
      P.part(() => capsule(c, -1, yy, 6, yy, 1, 1), '#c9d1d6', 2.5, yy, 3, { rim: false, ow: 0.5 });
      c.fillStyle = `rgba(120,255,170,${0.65 + 0.25 * Math.sin(S.t * 3 + i)})`; c.fillRect(1, yy - 0.6, 3.5, 1.2);
    }
  }
}

// ------------------------------------------------------ arms and weapon ---
function gloveAt(S, h, ang) {
  const { c, P, pal } = S;
  const r = 4.2;
  P.part(() => ell(c, h[0], h[1], r * 1.15, r, ang), pal.glove, h[0], h[1], r, { ow: 0.9 });
  if (P.hi) {
    for (let i = -1; i <= 1; i++) {
      const kx = h[0] + Math.cos(ang) * r * 0.55 + Math.cos(ang + Math.PI / 2) * i * r * 0.45;
      const ky = h[1] + Math.sin(ang) * r * 0.55 + Math.sin(ang + Math.PI / 2) * i * r * 0.45;
      c.fillStyle = 'rgba(255,255,255,0.14)'; c.beginPath(); c.arc(kx, ky, r * 0.2, 0, TAU); c.fill();
    }
    // knuckle guard
    c.beginPath(); c.ellipse(h[0], h[1], r * 0.9, r * 0.7, ang, -0.9, 0.9); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.6; c.stroke();
  }
}
function arm(S, sh, hand, side) {
  const { c, P, pal, opts } = S;
  const a = 17, b = 17;
  const el = ik(sh, hand, a, b, side);
  const aw = 5.2, fw = 4.4;
  P.part(() => capsule(c, sh[0], sh[1], el[0], el[1], aw, fw + 0.4), pal.fabric, (sh[0] + el[0]) / 2, (sh[1] + el[1]) / 2, 10);
  P.part(() => capsule(c, el[0], el[1], hand[0], hand[1], fw + 0.3, fw - 0.6), light(pal.fabric, 0.04), (el[0] + hand[0]) / 2, (el[1] + hand[1]) / 2, 10);
  // sleeve folds
  if (P.hi) {
    const ang = Math.atan2(el[1] - sh[1], el[0] - sh[0]);
    for (const k of [0.35, 0.6]) {
      const mx = lerp(sh[0], el[0], k), my = lerp(sh[1], el[1], k);
      const nx = -Math.sin(ang), ny = Math.cos(ang);
      P.line([[mx + nx * aw * 0.8, my + ny * aw * 0.8], [mx - nx * aw * 0.3 + Math.cos(ang) * 1.2, my - ny * aw * 0.3 + Math.sin(ang) * 1.2]], 'rgba(0,0,0,0.22)', 0.6);
    }
  }
  // elbow pad
  P.part(() => ell(c, el[0], el[1], 3.4, 3), dark(pal.armor, 0.05), el[0], el[1], 3.5, { rim: false, ow: 0.6 });
  if (ARM_GUARD[S.armorLook]) ARM_GUARD[S.armorLook](S, sh, el, hand, side);
  // vanguard forearm shield bracer on the left arm
  if (S.armorLook === 'vanguard' && side < 0) {
    const ang = Math.atan2(hand[1] - el[1], hand[0] - el[0]);
    c.save(); c.translate(lerp(el[0], hand[0], 0.45), lerp(el[1], hand[1], 0.45)); c.rotate(ang);
    const br = () => { c.beginPath(); c.moveTo(-6, -5.5); c.lineTo(5, -6.5); c.lineTo(6.5, 0); c.lineTo(5, 6.5); c.lineTo(-6, 5.5); c.closePath(); };
    P.part(br, pal.armor, 0, 0, 7, { gloss: true });
    c.fillStyle = alpha(pal.accent, 0.9); c.fillRect(-1, -5.6, 1.6, 11.4);
    P.rivet(-4, -3.5, 0.6); P.rivet(-4, 3.5, 0.6);
    c.restore();
  }
  // medic armband with cross
  if (opts.cls === 'medic') {
    const mx = lerp(sh[0], el[0], 0.45), my = lerp(sh[1], el[1], 0.45), ang = Math.atan2(el[1] - sh[1], el[0] - sh[0]);
    c.save(); c.translate(mx, my); c.rotate(ang);
    rr(c, -1.8, -aw, 3.6, aw * 2, 0.6); c.fillStyle = '#eceee9'; c.fill(); P.stroke(0.5);
    c.fillStyle = pal.accent; c.fillRect(-0.45, -1.6, 0.9, 3.2); c.fillRect(-1.4, -0.45, 2.8, 0.9);
    c.restore();
  }
  return el;
}
const toLocal = (g, u, v) => [g.x + u * Math.cos(g.a) - v * Math.sin(g.a), g.y + u * Math.sin(g.a) + v * Math.cos(g.a)];

function drawArmsAndWeapon(S) {
  const { c, K, R, W } = S;
  const b = K.body, br = R.breathe * 0.45;
  const shR = [-3, 20 * b + br], shL = [-2, -(18 * b + br)];

  // unarmed (opts.unarmed): no weapon, arms hang and swing with the stride, used on the ship
  if (S.opts.unarmed) {
    const sw = R.pose === 'walk' || R.pose === 'run' ? Math.sin(S.t * TAU * 1.2) * 8 : 0; // stride swing
    // hands hang nearly straight so the elbows hug the body instead of flaring out
    // seen from above, arms hang at the sides: a short sleeve and glove by each shoulder that swing
    // fore and aft with the stride. No elbow, so nothing flares out and nothing reaches forward.
    const hR = [shR[0] + 3 + sw * 0.9, shR[1] + 5], hL = [shL[0] + 3 - sw * 0.9, shL[1] - 5];
    for (const [sh, hd] of [[shR, hR], [shL, hL]]) {
      S.P.part(() => capsule(S.c, sh[0], sh[1], hd[0], hd[1], 5.4, 4.6), S.pal.fabric, (sh[0] + hd[0]) / 2, (sh[1] + hd[1]) / 2, 8);
    }
    gloveAt(S, hR, 0.2); gloveAt(S, hL, -0.2);
    S.muzzle = [0, 0]; S.eject = [0, 0]; S.gunAng = 0;
    return;
  }

  // --- build / revive: hands do work, weapon is slung ---
  if (R.holdTool || R.pose === 'revive') {
    const push = R.compress * (R.pose === 'revive' ? 2.4 : 1.2);
    if (R.pose === 'build') {
      // tool held forward low in both hands
      const g = { x: 15 + push, y: 5, a: -0.06 + R.compress * 0.05 };
      const hR = toLocal(g, 5, 1.8), hL = toLocal(g, 10.5, -1.6);
      arm(S, shR, hR, 1);
      c.save(); c.translate(g.x, g.y); c.rotate(g.a); drawWeaponGeometry(S, 'tool'); c.restore();
      arm(S, shL, hL, -1);
      gloveAt(S, hR, g.a + 0.3); gloveAt(S, hL, g.a - 0.4);
      S.toolTip = toLocal(g, 33, 0);
    } else {
      // revive: both hands pressing forward, stim injector in the right hand
      const hR = [27 + push, 5], hL = [27 + push, -5];
      arm(S, shR, hR, 1); arm(S, shL, hL, -1);
      gloveAt(S, hL, -0.2); gloveAt(S, hR, 0.2);
      // stim
      c.save(); c.translate(hR[0] + 3, hR[1] - 1); c.rotate(-0.4);
      S.P.part(() => capsule(c, -2, 0, 6, 0, 1.4, 1.2), '#d9dee2', 2, 0, 4, { rim: false, ow: 0.6 });
      c.fillStyle = `rgba(120,255,170,${0.7 + 0.3 * Math.sin(S.t * 6)})`; c.fillRect(-0.5, -0.8, 4, 1.6);
      S.P.glow(2, 0, 5, '#78ffaa', 0.35);
      c.restore();
    }
    return;
  }

  // aiming two-handed blades the stance: the left shoulder comes forward
  if (W.hold === 'shoulder' || W.hold === 'hip') shL[0] = 5, shL[1] = -16.5 * b - br;
  else if (W.hold === 'pistol') shL[0] = 3;
  const g = R.gun;
  let hGrip = toLocal(g, W.grip[0], W.grip[1]);
  let hFore = toLocal(g, W.fore[0], W.fore[1]);
  let magInHand = false, magOut = false;

  if (W.pump && R.pump) hFore = toLocal(g, W.fore[0] - R.pump * 5, W.fore[1]);

  // tool held one-handed: left hand rests on the chest rig
  if (W.hold === 'tool') hFore = [9, -10];
  if (R.pose === 'run' && (W.hold === 'pistol' || W.hold === 'tool')) {
    const ph = S.t * TAU * 1.55; hFore = [6 + Math.sin(ph) * 9, -22];
  }
  if (R.reload >= 0) {
    const k = R.reload, mag = toLocal(g, W.mag[0], W.mag[1] + 3), pouch = [6, -15], fore = hFore;
    if (k < 0.2) hFore = lerpP(fore, mag, ease(k / 0.2));
    else if (k < 0.45) { hFore = lerpP(mag, pouch, ease((k - 0.2) / 0.25)); magInHand = true; magOut = true; }
    else if (k < 0.7) { hFore = lerpP(pouch, mag, ease((k - 0.45) / 0.25)); magInHand = true; magOut = true; }
    else if (k < 0.8) { hFore = mag; }
    else hFore = lerpP(mag, fore, ease((k - 0.8) / 0.2));
    if (W.hold === 'pistol') hGrip = toLocal(g, W.grip[0], W.grip[1]);
    if (k > 0.8 && k < 0.9) { g.x -= 0.8; } // slap the bolt / slide
  }

  // arms and gloves first, then the gun on top: the weapon is seen over the hands
  arm(S, shR, hGrip, 1);
  arm(S, shL, hFore, -1);
  gloveAt(S, hGrip, g.a + 0.3);
  gloveAt(S, hFore, g.a - 0.9);
  c.save(); c.translate(g.x, g.y); c.rotate(g.a);
  drawWeaponGeometry(S, S.wName, { magOut, pump: R.pump });
  c.restore();
  // flamethrower hose from the pack to the gun
  if (S.wName === 'flamethrower') hose(S, toLocal(g, 4, 3.5));
  if (magInHand) {
    c.save(); c.translate(hFore[0], hFore[1]); c.rotate(g.a + 1.2);
    S.P.part(() => rr(c, -1.5, -4, 3.5, 8, 0.8), '#30353a', 0, 0, 4, { rim: false, ow: 0.7 });
    if (S.P.hi) { c.fillStyle = '#c8a24a'; c.fillRect(-0.8, -4.6, 2, 1); }
    c.restore();
  }
  S.muzzle = toLocal(g, W.muzzle, 0);
  S.eject = toLocal(g, W.eject, 3.5);
  S.gunAng = g.a;
  if (W.hold === 'tool') S.toolTip = toLocal(g, 33, 0);
}
const lerpP = (a, b, k) => [lerp(a[0], b[0], k), lerp(a[1], b[1], k)];

function hose(S, to) {
  const { c } = S;
  const from = S.opts.backpack && S.opts.backpack !== 'none' ? [-20, 14] : [-12, 17];
  for (const [w, col] of [[3.4, S.pal.outline], [2.4, '#2c2c2a']]) {
    c.beginPath(); c.moveTo(from[0], from[1]);
    c.bezierCurveTo(-12, 26, to[0] - 10, to[1] + 10, to[0], to[1]);
    c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'round'; c.stroke();
  }
  if (S.P.hi) { c.beginPath(); c.moveTo(from[0], from[1]); c.bezierCurveTo(-12, 26, to[0] - 10, to[1] + 10, to[0], to[1]); c.strokeStyle = 'rgba(255,255,255,0.18)'; c.lineWidth = 0.6; c.setLineDash([1, 1.4]); c.stroke(); c.setLineDash([]); }
}

// ------------------------------------------------------------- weapons ---
// Each draws in gun space: u along +x from the anchor (stock butt / grip), v = +y.
function drawWeaponGeometry(S, name, o = {}) {
  const { c, P, pal } = S;
  const m = pal.metal, ml = pal.metalLight;
  const part = P.part;
  const notch = (u0, n, step, h = 1.2) => { if (!P.hi) return; c.fillStyle = 'rgba(0,0,0,0.38)'; for (let i = 0; i < n; i++) c.fillRect(u0 + i * step, -h, step * 0.45, h * 2); };
  const topLine = (u0, u1, v = -2.6) => P.line([[u0, v], [u1, v]], 'rgba(255,255,255,0.25)', 0.7);
  const optic = (u0, len, w, lens = '#8fd3ff') => {
    part(() => rr(c, u0, -w / 2, len, w, w / 2), dark(m, 0.05), u0 + len / 2, 0, len / 2, { gloss: true, ow: 0.8 });
    c.fillStyle = alpha(lens, 0.85); ell(c, u0 + len - 0.8, 0, 0.9, w * 0.38); c.fill();
    c.fillStyle = 'rgba(255,255,255,0.8)'; ell(c, u0 + len - 0.6, -w * 0.15, 0.35, w * 0.12); c.fill();
  };
  const accentMark = (u, w = 1.2, h = 2) => { c.fillStyle = alpha(pal.accent, 0.9); c.fillRect(u, -h, w, h * 2); };

  // an approved gun drawing: the top-down view, laid along gun space
  const sp = GUN_ART_SPECS[S.W.sprite];
  if (sp && name.startsWith('gun:')) {
    const img = gunImage(sp.sprite, 'top');
    if (img && img.complete && img.naturalWidth) {
      const pump = o.pump && S.W.pump ? o.pump * 5 : 0;
      c.save(); c.imageSmoothingEnabled = true; c.imageSmoothingQuality = 'high';
      c.drawImage(img, sp.box.x, sp.box.y, sp.box.w, sp.box.h);
      c.restore();
      if (pump) { /* the forend slide is part of the drawing; the hand carries the motion */ }
    }
    return;
  }

  switch (name) {
    case 'railgun': {
      // self-contained railgun: stock, receiver with a swappable power cell, two long
      // rails with a glowing gap and coil rings. Charges before each shot.
      const ph = S.R && S.R.pose === 'fire' ? (S.t % S.W.rate) / S.W.rate : -1;
      const charge = ph < 0 ? 0.25 : ph < 0.08 ? 1 - ph / 0.08 : Math.min(1, (ph - 0.08) / 0.8);
      const glowC = '#8fe6ff';
      part(() => { c.beginPath(); c.moveTo(0, -3); c.lineTo(14, -3.6); c.lineTo(14, 3.6); c.lineTo(0, 3); c.quadraticCurveTo(-1.5, 0, 0, -3); c.closePath(); }, light(m, 0.06), 6, 0, 8, { rim: false, ow: 0.9 });
      part(() => rr(c, 13, -4.4, 24, 8.8, 2), m, 25, 0, 13, { gloss: true, ow: 0.9 });
      if (!o.magOut) { // power cell
        part(() => rr(c, 25, -2.6, 8, 5.2, 1.2), '#2a3a44', 29, 0, 5, { ow: 0.7, rim: false });
        c.fillStyle = alpha(glowC, 0.5 + 0.5 * charge); rr(c, 26.2, -1.2, 5.6 * (o.slung ? 1 : 0.4 + 0.6 * (1 - Math.max(0, ph < 0 ? 0 : 1 - charge))), 2.4, 0.6); c.fill();
      }
      // rails
      for (const v of [-2.6, 2.6]) part(() => rr(c, 35, v - 1.2, 46, 2.4, 0.8), dark(m, 0.05), 58, v, 20, { ow: 0.8, gloss: true, rim: false });
      if (!o.slung) { c.save(); P.glow(58, 0, 8 + charge * 6, glowC, 0.12 + charge * 0.35); c.restore(); c.fillStyle = alpha(glowC, 0.25 + charge * 0.6); c.fillRect(37, -0.7, 43, 1.4); }
      for (const u of [42, 52, 62, 72]) part(() => rr(c, u, -4, 2.6, 8, 1), '#3a4652', u + 1.3, 0, 4, { ow: 0.6, rim: false });
      optic(17, 9, 4, glowC);
      accentMark(38, 1, 3.6);
      if (ph >= 0 && ph < 0.12) { // slug trail: a bright straight line down range
        const k = 1 - ph / 0.12;
        c.strokeStyle = alpha('#e8fbff', 0.9 * k); c.lineWidth = 1.4; c.beginPath(); c.moveTo(80, 0); c.lineTo(320, 0); c.stroke();
        c.strokeStyle = alpha(glowC, 0.35 * k); c.lineWidth = 5; c.stroke();
      }
      break;
    }
    case 'rocket': {
      // disposable one-shot tube: olive launch tube, flip-up sight, grip and trigger box,
      // hazard bands near both ends. Thrown away after the shot (opts.spent hides the warhead).
      const tube = () => rr(c, -6, -4.6, 70, 9.2, 4.6);
      part(tube, '#5c6a45', 29, 0, 34, { gloss: true, ow: 1 });
      if (P.hi) { topLine(-3, 61, -3.2); P.line([[-3, 3.2], [61, 3.2]], 'rgba(0,0,0,0.25)', 0.7); }
      for (const u of [-2.5, 57]) { c.save(); tube(); c.clip(); c.fillStyle = '#e0b234'; c.fillRect(u, -5, 3.6, 10); c.fillStyle = '#1d1d1b'; for (let i = 0; i < 3; i++) c.fillRect(u + 0.4 + i * 1.2, -5, 0.5, 10); c.restore(); }
      part(() => rr(c, 14, -2.2, 9, 4.4, 1), '#2b2e31', 18, 0, 5, { ow: 0.8 }); // trigger box
      part(() => rr(c, 30, -1.6, 5, 3.2, 0.8), '#2b2e31', 32, 0, 3, { ow: 0.7 }); // sight
      c.fillStyle = alpha('#ff5a3a', 0.9); c.fillRect(33.6, -0.5, 0.9, 1);
      // muzzle end: warhead tip visible until fired
      const ph = S.R && S.R.pose === 'fire' ? (S.t % S.W.rate) / S.W.rate : -1;
      const spent = o.spent || S.opts.spent || ph > 0.12;
      if (ph >= 0 && ph < 0.35) { // backblast out of the open rear
        const k = 1 - ph / 0.35;
        for (let i = 0; i < 5; i++) { const d = 6 + i * 6 * (1.2 - k * 0.4); c.fillStyle = `rgba(${200 - i * 15},${180 - i * 15},${160 - i * 15},${0.45 * k})`; c.beginPath(); c.arc(-6 - d, (i % 2 ? 1 : -1) * i * 1.2, 3 + i * 2.2, 0, TAU); c.fill(); }
        P.glow(-8, 0, 10 * k, '#ffb34a', 0.7 * k);
      }
      c.fillStyle = '#121416'; ell(c, 63.6, 0, 1.4, 3.8); c.fill();
      if (!spent) { c.fillStyle = '#9a3a2a'; ell(c, 63.8, 0, 0.9, 2.4); c.fill(); }
      c.fillStyle = '#121416'; ell(c, -5.6, 0, 1.2, 3.6); c.fill(); // open rear
      if (P.hi) { c.fillStyle = 'rgba(235,235,215,0.7)'; c.font = '3px system-ui'; c.fillText('ONE SHOT', 40, 1.1); }
      break;
    }
    case 'pistol': {
      part(() => rr(c, -1, -2.6, 8, 5.2, 1.6), '#2b2e31', 3, 0, 5, { ow: 0.8 }); // grip frame
      part(() => rr(c, 0, -2.2, 16.5, 4.4, 1.2), m, 8, 0, 9, { gloss: true, ow: 0.8 }); // slide
      if (P.hi) { for (let i = 0; i < 4; i++) P.line([[1.2 + i * 1.1, -2], [1.2 + i * 1.1, 2]], 'rgba(0,0,0,0.45)', 0.4); topLine(2, 15.5, -1.4); }
      part(() => rr(c, 15.4, -0.9, 1.8, 1.8, 0.4), '#1a1c1e', 16, 0, 1, { rim: false, ow: 0.5 });
      accentMark(10, 0.8, 0.6);
      break;
    }
    case 'smg': {
      // folding wire stock
      if (!o.slung) { c.beginPath(); c.moveTo(9, -2.4); c.lineTo(0, -2.4); c.lineTo(0, 2.4); c.lineTo(9, 2.4); c.strokeStyle = pal.outline; c.lineWidth = 2; c.stroke(); c.strokeStyle = ml; c.lineWidth = 0.8; c.stroke(); }
      part(() => rr(c, 8, -3.3, 19, 6.6, 1.6), m, 17, 0, 10, { gloss: true, ow: 0.9 });
      part(() => { c.beginPath(); c.moveTo(19, 3); c.lineTo(23.5, 3); c.lineTo(24.5, 8.5); c.lineTo(20.5, 8.8); c.closePath(); }, dark(m, 0.1), 22, 6, 4, { rim: false, ow: 0.7 }); // mag
      part(() => rr(c, 26.5, -2.4, 13.5, 4.8, 2.2), '#1f2326', 33, 0, 7, { gloss: true, ow: 0.8 }); // suppressor
      if (P.hi) for (let i = 0; i < 4; i++) P.line([[28.5 + i * 2.8, -2.3], [28.5 + i * 2.8, 2.3]], 'rgba(255,255,255,0.12)', 0.4);
      optic(12, 7, 3.6);
      notch(9, 3, 1.4);
      accentMark(24.5, 1, 3.3);
      break;
    }
    case 'rifle': {
      part(() => { c.beginPath(); c.moveTo(0, -3); c.lineTo(13, -3.4); c.lineTo(13, 3.4); c.lineTo(0, 3); c.quadraticCurveTo(-1.5, 0, 0, -3); c.closePath(); }, light(m, 0.06), 6, 0, 8, { rim: false, ow: 0.9 });
      if (P.hi) { rr(c, 1, -2.2, 1.6, 4.4, 0.5); c.fillStyle = '#121416'; c.fill(); }
      part(() => rr(c, 12, -4, 22, 8, 1.6), m, 22, 0, 12, { gloss: true, ow: 0.9 });
      if (!o.magOut) part(() => { c.beginPath(); c.moveTo(24, 3.4); c.lineTo(30, 3.4); c.lineTo(31.5, 6.8); c.lineTo(25.5, 7.2); c.closePath(); }, dark(m, 0.1), 27, 5, 5, { rim: false, ow: 0.8 });
      if (P.hi) { rr(c, 21, 3.3, 3.6, 1.2, 0.4); c.fillStyle = '#121416'; c.fill(); } // ejection port
      part(() => rr(c, 33, -3.2, 18, 6.4, 1.4), light(m, 0.1), 42, 0, 10, { ow: 0.9 });
      notch(34.5, 6, 2.6);
      part(() => rr(c, 50, -1.2, 10, 2.4, 1), dark(m, 0.15), 55, 0, 5, { rim: false, ow: 0.8 });
      part(() => rr(c, 59.5, -2, 5, 4, 1), m, 62, 0, 3, { rim: false, ow: 0.8 });
      if (P.hi) { c.fillStyle = 'rgba(0,0,0,0.55)'; c.fillRect(60.6, -2, 0.8, 4); c.fillRect(62.4, -2, 0.8, 4); }
      part(() => rr(c, 40, -6.6, 8, 3, 1.2), m, 44, -5, 4, { rim: false, ow: 0.7 }); // light
      c.fillStyle = '#e8f2ff'; c.fillRect(47.4, -6.2, 0.9, 2.2);
      optic(16, 12, 4.6);
      topLine(13, 33);
      accentMark(35, 1.2, 3.2);
      break;
    }
    case 'shotgun': {
      const wood = '#6b4429';
      part(() => { c.beginPath(); c.moveTo(0, -3.4); c.lineTo(15, -3); c.lineTo(15, 3); c.lineTo(0, 3.4); c.quadraticCurveTo(-1.6, 0, 0, -3.4); c.closePath(); }, wood, 7, 0, 9, { ow: 0.9 });
      if (P.hi) { P.line([[2, -1.5], [13, -1.2]], 'rgba(0,0,0,0.25)', 0.4); P.line([[3, 1.2], [12, 1]], 'rgba(255,220,180,0.15)', 0.4); rr(c, 0.2, -3, 1.6, 6, 0.6); c.fillStyle = '#1b1b1b'; c.fill(); }
      part(() => rr(c, 14, -3.6, 17, 7.2, 1.6), m, 22, 0, 10, { gloss: true, ow: 0.9 });
      if (P.hi) { c.fillStyle = '#c33'; c.fillRect(23, 3.2, 3, 1); c.fillRect(26.5, 3.2, 3, 1); } // side saddle shells
      part(() => rr(c, 30, 0.2, 26, 2.8, 1.3), dark(m, 0.1), 43, 1.5, 12, { rim: false, ow: 0.8 }); // mag tube
      part(() => rr(c, 30, -2.6, 30, 2.8, 1.3), m, 45, -1.2, 14, { gloss: true, ow: 0.8 }); // barrel
      const pu = 37 - (o.pump || 0) * 5;
      part(() => rr(c, pu, -3.4, 11, 6.8, 1.8), '#2e2a25', pu + 5.5, 0, 6, { ow: 0.9 }); // pump
      if (P.hi) for (let i = 0; i < 5; i++) P.line([[pu + 1.5 + i * 2, -3.2], [pu + 1.5 + i * 2, 3.2]], 'rgba(0,0,0,0.5)', 0.5);
      c.fillStyle = '#e8d690'; c.beginPath(); c.arc(59.3, -1.2, 0.6, 0, TAU); c.fill(); // bead
      accentMark(28.5, 1.2, 3.5);
      break;
    }
    case 'marksman': {
      part(() => { c.beginPath(); c.moveTo(0, -3.4); c.lineTo(5, -3.6); c.lineTo(16, -3); c.lineTo(16, 3); c.lineTo(5, 3.6); c.lineTo(0, 3.4); c.quadraticCurveTo(-1.8, 0, 0, -3.4); c.closePath(); }, '#4b5040', 8, 0, 9, { ow: 0.9 });
      part(() => rr(c, 5, -4.2, 6, 2.2, 1), '#3b3f33', 8, -3, 3, { rim: false, ow: 0.6 }); // cheek rest
      part(() => rr(c, 15, -3.6, 22, 7.2, 1.4), m, 26, 0, 11, { gloss: true, ow: 0.9 });
      part(() => rr(c, 36, -2.6, 16, 5.2, 1.4), '#4b5040', 44, 0, 8, { ow: 0.8 });
      part(() => rr(c, 51, -1, 24, 2, 1), dark(m, 0.15), 63, 0, 12, { rim: false, ow: 0.8 });
      part(() => rr(c, 74, -1.9, 5.5, 3.8, 0.8), m, 77, 0, 3, { rim: false, ow: 0.8 });
      if (P.hi) { c.fillStyle = 'rgba(0,0,0,0.55)'; for (let i = 0; i < 3; i++) c.fillRect(75 + i * 1.5, -1.9, 0.6, 3.8); }
      // folded bipod
      if (P.hi) { P.line([[40, 2.8], [50, 2.4]], '#202326', 1); P.line([[40, 3.8], [50, 3.6]], '#202326', 1); }
      // long scope with bells
      part(() => { c.beginPath(); c.moveTo(17, -3.4); c.lineTo(20, -2.2); c.lineTo(31, -2.2); c.lineTo(35, -3.8); c.lineTo(35, 3.8); c.lineTo(31, 2.2); c.lineTo(20, 2.2); c.lineTo(17, 3.4); c.closePath(); }, '#24282b', 26, 0, 10, { gloss: true, ow: 0.8 });
      part(() => ell(c, 25, 0, 1.8, 3.4), '#2e3337', 25, 0, 2, { rim: false, ow: 0.5 }); // turret
      c.fillStyle = 'rgba(143,211,255,0.85)'; ell(c, 34.6, 0, 0.8, 3); c.fill();
      c.fillStyle = 'rgba(255,255,255,0.85)'; ell(c, 34.7, -1.4, 0.35, 0.8); c.fill();
      accentMark(13, 1.2, 3.3);
      break;
    }
    case 'lmg': {
      part(() => { c.beginPath(); c.moveTo(0, -3.6); c.lineTo(14, -4); c.lineTo(14, 4); c.lineTo(0, 3.6); c.quadraticCurveTo(-1.8, 0, 0, -3.6); c.closePath(); }, light(m, 0.05), 7, 0, 9, { ow: 0.9 });
      part(() => rr(c, 13, -5, 24, 10, 2), m, 25, 0, 13, { gloss: true, ow: 1 }); // receiver
      if (P.hi) for (let i = 0; i < 5; i++) P.line([[16 + i * 3.5, -4], [16 + i * 3.5, 4]], 'rgba(0,0,0,0.35)', 0.6); // feed cover ribs
      // ammo box on the left with belt feeding in
      if (!o.slung) {
        if (!o.magOut) {
          part(() => rr(c, 18, -12.5, 13, 8, 1.4), '#4a5236', 24.5, -8.5, 8, { gloss: true, ow: 0.9 });
          if (P.hi) { c.fillStyle = '#d8c070'; c.font = 'bold 2.4px sans-serif'; c.textAlign = 'center'; c.fillText('200', 24.5, -7.6); }
        }
        if (P.hi) for (let i = 0; i < 4; i++) { c.fillStyle = '#c8a24a'; rr(c, 23 + i * 1.5, -5.3, 1, 2, 0.3); c.fill(); }
      }
      part(() => rr(c, 36, -3.4, 18, 6.8, 2), '#2d3236', 45, 0, 9, { ow: 0.9 }); // heat shroud
      if (P.hi) { c.fillStyle = '#0d0f10'; for (let i = 0; i < 5; i++) { c.beginPath(); c.arc(38.5 + i * 3.3, -1.2, 0.8, 0, TAU); c.fill(); c.beginPath(); c.arc(38.5 + i * 3.3, 1.2, 0.8, 0, TAU); c.fill(); } }
      part(() => rr(c, 53, -1.6, 10, 3.2, 1), dark(m, 0.1), 58, 0, 5, { rim: false, ow: 0.8 });
      part(() => rr(c, 62, -2.3, 4.5, 4.6, 1), m, 64, 0, 3, { rim: false, ow: 0.8 });
      // carry handle
      if (!o.slung) { rr(c, 27, -2, 9, 4, 1.5); c.strokeStyle = pal.outline; c.lineWidth = 2; c.stroke(); c.strokeStyle = ml; c.lineWidth = 0.9; c.stroke(); }
      accentMark(33.5, 1.4, 4.8);
      break;
    }
    case 'flamethrower': {
      part(() => capsule(c, 1, 0, 12, 0, 4, 4), '#7a2f22', 6, 0, 7, { gloss: true, ow: 0.9 }); // fuel canister
      if (P.hi) { c.fillStyle = '#e3c13a'; c.fillRect(5, -4, 1.6, 8); c.fillStyle = '#111'; c.fillRect(8, -4, 1.6, 8); }
      part(() => rr(c, 11, -4.2, 22, 8.4, 2.2), m, 22, 0, 12, { gloss: true, ow: 0.9 });
      part(() => rr(c, 14, -3, 6, 6, 3), '#d9dee2', 17, 0, 3, { rim: false, ow: 0.6 }); // pressure gauge
      if (P.hi) { P.line([[17, 0], [18.6, -1.6]], '#c33', 0.5); }
      part(() => rr(c, 33, -2.2, 18, 4.4, 1.4), '#3a3f44', 42, 0, 9, { ow: 0.8 }); // nozzle tube
      if (P.hi) for (let i = 0; i < 6; i++) { rr(c, 34 + i * 2.6, -3.2, 1.2, 6.4, 0.4); c.fillStyle = '#5a6168'; c.fill(); }
      part(() => rr(c, 50, -3, 4.5, 6, 1.4), '#2a2d30', 52, 0, 3, { rim: false, ow: 0.8 });
      part(() => rr(c, 34, -7, 4, 4, 1), '#2a2d30', 36, -5, 2, { rim: false, ow: 0.6 }); // front handle
      // pilot flame
      const flick = 0.8 + Math.sin(S.t * 31) * 0.2;
      P.glow(55, 0, 4 * flick, '#58b4ff', 0.8); P.glow(55.5, 0, 1.8, '#ffffff', 0.9);
      accentMark(30, 1.3, 4);
      break;
    }
    case 'tool': {
      // grip with wrap
      part(() => rr(c, 0, -2.2, 12, 4.4, 1.8), '#2b2b2b', 6, 0, 6, { ow: 0.8 });
      if (P.hi) for (let i = 0; i < 5; i++) P.line([[1.5 + i * 2, -2.1], [2.6 + i * 2, 2.1]], 'rgba(255,255,255,0.15)', 0.5);
      // body with hazard stripes and battery
      part(() => rr(c, 11, -3.6, 12, 7.2, 1.5), '#d4a52a', 17, 0, 7, { gloss: true, ow: 0.9 });
      if (P.hi) { c.save(); rr(c, 11, -3.6, 12, 7.2, 1.5); c.clip(); c.fillStyle = '#1a1a1a'; for (let i = 0; i < 5; i++) { c.save(); c.translate(11 + i * 3, -4); c.rotate(0.5); c.fillRect(0, 0, 1.3, 10); c.restore(); } c.restore(); }
      part(() => rr(c, 13, 3.4, 7, 3, 0.8), '#2c3032', 16.5, 5, 3, { rim: false, ow: 0.6 });
      c.fillStyle = alpha(pal.accent, 0.95); c.fillRect(14, 4.2, 2.5 + 2 * (0.5 + 0.5 * Math.sin(S.t * 2)), 1.4);
      // wrench shaft + open jaw head
      part(() => rr(c, 22, -1.6, 7, 3.2, 1), '#a7b0b8', 25, 0, 4, { gloss: true, ow: 0.8 });
      part(() => { c.beginPath(); c.arc(31, 0, 4.6, -2.5, 2.5); c.lineTo(31 + Math.cos(2.5) * 4.6 + 1, 2.2); c.arc(32.6, 0, 1.9, 2.1, -2.1, true); c.lineTo(31 + Math.cos(-2.5) * 4.6 + 1, -2.2); c.closePath(); }, '#b8c1c8', 31, 0, 5, { gloss: true, ow: 0.9 });
      // emitter glow at the jaw
      P.glow(33, 0, 3.5, pal.accent, 0.5 + 0.2 * Math.sin(S.t * 4));
      break;
    }
  }
}

// -------------------------------------------------------- helmet / head ---
function drawHelmet(S) {
  const { c, P, pal, K, R, L, opts } = S;
  const cls = S.helmetLook;
  const hx = 2 + R.breathe * 0.2 + R.headFwd, hr = 13.2 * (cls === 'vanguard' ? 1.05 : 1);
  // ambient occlusion on the shoulders around the head
  const ao = c.createRadialGradient(hx, 0, hr * 0.8, hx, 0, hr * 1.6);
  ao.addColorStop(0, 'rgba(0,0,0,0.45)'); ao.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = ao; c.beginPath(); c.arc(hx, 0, hr * 1.6, 0, TAU); c.fill();

  if (HELMET_CUSTOM[cls]) { HELMET_CUSTOM[cls](S, hx, hr); helmetLight(S, hx, hr); return; }
  const dome = () => ell(c, hx - 0.6, 0, hr, hr - 0.8);
  if (cls === 'boonie') {
    // soft, slightly floppy fabric brim with stitched rings
    const brim = () => { c.beginPath(); for (let i = 0; i <= 24; i++) { const a = (i / 24) * TAU, r = hr + 5 + Math.sin(a * 3 + 0.7) * 0.9 + Math.sin(a * 5) * 0.5; i ? c.lineTo(hx - 0.5 + Math.cos(a) * r, Math.sin(a) * r) : c.moveTo(hx - 0.5 + Math.cos(a) * r, Math.sin(a) * r); } c.closePath(); };
    P.part(brim, dark(pal.helmet, 0.08), hx, 0, hr + 5, { rim: true });
    if (P.hi) for (const k of [2.2, 3.8]) { c.save(); c.setLineDash([1.1, 1.1]); c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 0.45; c.beginPath(); c.arc(hx - 0.5, 0, hr + k, 0, TAU); c.stroke(); c.restore(); }
  } else if (cls === 'engineer') {
    // hard-hat style full brim
    P.part(() => ell(c, hx - 0.5, 0, hr + 3.2, hr + 2.4), dark(pal.helmet, 0.12), hx, 0, hr + 3, { rim: true });
  } else {
    P.part(() => ell(c, hx, 0, hr + 1.3, hr + 0.6), dark(pal.helmet, 0.15), hx, 0, hr, { rim: false });
  }
  P.part(dome, pal.helmet, hx, 0, hr, { gloss: cls !== 'boonie' });

  c.save(); dome(); c.clip();
  if (cls === 'boonie') {
    // crown seams and a hat band
    for (const a of [0, Math.PI / 2, Math.PI, -Math.PI / 2]) P.line([[hx, 0], [hx + Math.cos(a) * hr, Math.sin(a) * hr]], 'rgba(0,0,0,0.2)', 0.6);
    ell(c, hx - 0.6, 0, hr * 0.92, hr * 0.88); c.strokeStyle = dark(pal.helmet, 0.35); c.lineWidth = 2.2; c.stroke();
  } else if (cls === 'pilot') {
    c.fillStyle = 'rgba(0,0,0,0.15)'; c.fillRect(hx - hr, -0.4, hr * 2, 0.8);
  } else if (cls === 'cadet') {
    // plain issue shell: a thin seam, nothing else
    c.fillStyle = 'rgba(0,0,0,0.22)'; c.fillRect(hx - hr, -0.5, hr * 2, 1);
  } else if (cls === 'assault') {
    c.fillStyle = pal.accent; c.fillRect(hx - hr, -1.6, hr * 2, 3.2);
  } else if (cls === 'vanguard') {
    // raised crest ridge
    c.fillStyle = dark(pal.helmet, 0.3); c.fillRect(hx - hr, -2.6, hr * 2, 5.2);
    c.fillStyle = pal.accent; c.fillRect(hx - hr, -1.3, hr * 2, 2.6);
  } else if (cls === 'engineer') {
    // ridges of a hard hat + accent band
    for (const v of [-4.5, 4.5]) { c.fillStyle = 'rgba(0,0,0,0.18)'; c.fillRect(hx - hr, v - 0.6, hr * 2, 1.2); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(hx - hr, v - 1.4, hr * 2, 0.8); }
    c.fillStyle = pal.accent; c.fillRect(hx - hr, -1.4, hr * 2, 2.8);
  } else if (cls === 'medic') {
    // cross on the top of the helmet
    c.fillStyle = pal.accent;
    rr(c, hx - 4.6, -1.6, 9.2, 3.2, 0.5); c.fill(); rr(c, hx - 1.6, -4.6, 3.2, 9.2, 0.5); c.fill();
  }
  // stripe shading
  const sg = c.createLinearGradient(0, -3, 0, 3); sg.addColorStop(0, 'rgba(255,255,255,0.22)'); sg.addColorStop(1, 'rgba(0,0,0,0.2)');
  c.fillStyle = sg; c.globalCompositeOperation = 'source-atop'; c.fillRect(hx - hr, -3, hr * 2, 6); c.globalCompositeOperation = 'source-over';
  // fabric band / scrim line
  ell(c, hx - 0.6, 0, hr * 0.84, hr * 0.8); c.strokeStyle = 'rgba(0,0,0,0.18)'; c.lineWidth = 0.8; c.stroke();
  c.restore();
  dome(); P.stroke(1);

  // side rails with a small light / camera
  if (!['boonie', 'pilot', 'lifeline', 'breacher', 'logistics'].includes(cls)) for (const s of [-1, 1]) {
    P.part(() => rr(c, hx - 5, s * (hr - 3.2) - 1.3, 8, 2.6, 1), pal.metal, hx, s * (hr - 2), 3, { rim: false, ow: 0.6 });
    if (P.hi) for (let i = 0; i < 3; i++) { c.fillStyle = 'rgba(0,0,0,0.5)'; c.fillRect(hx - 4 + i * 2.6, s * (hr - 3.2) - 0.5, 1.1, 1); }
  }
  if (cls === 'assault' || cls === 'medic') {
    P.part(() => rr(c, hx - 2, hr - 4.6 + 1.3, 5, 3.2, 1), '#1c1f22', hx, hr - 2, 2, { rim: false, ow: 0.6 }); // helmet cam
    if (P.hi) { c.fillStyle = '#ff4d4d'; c.beginPath(); c.arc(hx + 2.4, hr - 1.8, 0.45, 0, TAU); c.fill(); }
  }

  // visor (the pilot helmet's wraps far round the front; the boonie has none)
  const va = cls === 'pilot' ? 1.3 : cls === 'breacher' ? 0.3 : cls === 'lifeline' ? 0.95 : 0.72, vi = cls === 'pilot' ? 1.15 : cls === 'breacher' ? 0.22 : cls === 'lifeline' ? 0.82 : 0.6;
  const vis = () => { c.beginPath(); c.ellipse(hx, 0, hr + 0.6, hr - 0.4, 0, -va, va); c.ellipse(hx - (cls === 'pilot' ? 4 : 1.6), 0, hr - 3, hr - 3.6, 0, vi, -vi, true); c.closePath(); };
  if (cls !== 'boonie') {
  vis();
  const vg = c.createLinearGradient(hx + hr - 4, -hr, hx + hr, hr);
  vg.addColorStop(0, '#0d1820'); vg.addColorStop(0.45, pal.visor); vg.addColorStop(1, '#0a1218');
  c.fillStyle = vg; c.fill(); P.stroke(0.9);
  c.save(); vis(); c.clip(); c.fillStyle = 'rgba(220,245,255,0.8)'; c.beginPath(); c.ellipse(hx + hr - 1.6, -hr * 0.45, 1, 2.6, 0.4, 0, TAU); c.fill(); c.restore();
  }

  if (cls === 'vanguard') {
    // face guard grille over the visor
    c.save(); vis(); c.clip();
    for (let i = -4; i <= 4; i++) { const a = i * 0.15; P.line([[hx + Math.cos(a) * (hr - 3.4), Math.sin(a) * (hr - 3.4)], [hx + Math.cos(a) * (hr + 1), Math.sin(a) * (hr + 1)]], '#2b2f33', 1.1); }
    c.restore();
    P.rivet(hx + Math.cos(0.78) * (hr - 1), Math.sin(0.78) * (hr - 1), 0.7); P.rivet(hx + Math.cos(-0.78) * (hr - 1), Math.sin(-0.78) * (hr - 1), 0.7);
  }
  if (cls === 'engineer') {
    // headlamp at the brow, casting a soft warm cone
    const lx = hx + hr - 5;
    P.part(() => rr(c, lx - 2, -2.4, 4, 4.8, 1.2), '#2a2d30', lx, 0, 3, { rim: false, ow: 0.6 });
    c.fillStyle = '#fff3c4'; ell(c, lx + 1.6, 0, 0.7, 1.7); c.fill();
    const cg = c.createRadialGradient(lx + 2, 0, 0, lx + 2, 0, 26);
    cg.addColorStop(0, 'rgba(255,240,190,0.28)'); cg.addColorStop(1, 'rgba(255,240,190,0)');
    c.fillStyle = cg; c.beginPath(); c.moveTo(lx + 2, 0); c.arc(lx + 2, 0, 26, -0.32, 0.32); c.closePath(); c.fill();
  } else if (HELMET_SET_DETAIL[cls]) {
    HELMET_SET_DETAIL[cls](S, hx, hr);
  } else if (cls !== 'boonie' && cls !== 'pilot') {
    // NVG mount on the brow
    P.part(() => rr(c, hx + hr - 8, -2.4, 4, 4.8, 1), pal.metal, hx + hr - 6, 0, 3, { rim: false, ow: 0.6 });
  }

  // specular highlight (matte fabric for the boonie)
  if (cls === 'boonie') { helmetLight(S, hx, hr + 4.5); return; }
  const sx = hx + L[0] * hr * 0.42, sy = L[1] * hr * 0.42;
  const sg2 = c.createRadialGradient(sx, sy, 0, sx, sy, hr * 0.55);
  sg2.addColorStop(0, 'rgba(255,255,255,0.5)'); sg2.addColorStop(1, 'rgba(255,255,255,0)');
  c.fillStyle = sg2; c.beginPath(); c.arc(sx, sy, hr * 0.55, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.7)'; c.beginPath();
  c.ellipse(hx + L[0] * hr * 0.55, L[1] * hr * 0.55, 1.4, 2.4, Math.atan2(L[1], L[0]) + Math.PI / 2, 0, TAU); c.fill();
  helmetLight(S, hx, hr);
}

// Helmet light ring (Doc, art/README.md): part of every helmet, not a generic circle laid over it. It is a lamp
// bezel set into the dome just inside its rim: a dark housing with a bevel in the helmet's own metal, one glass lens
// per support slot (1 to 5) with ribs and rivets between them, end caps where the visor / brim / goggles / frame
// interrupts it at the front. Lit lenses glow in the call's role colour; empty slots are dark glass; colours never blend.
// RING[look] = [front gap (rad, each side of straight ahead), inset from the dome edge, housing colour or null, bevel colour or null]
const RING = {
  cadet: [0.74, 1.7], pilot: [1.3, 1.7], breacher: [0.34, 1.7], bulwark: [0.97, 1.7], strike: [0.74, 1.7], logistics: [0.74, 1.7], lifeline: [0.97, 1.7, '#16301f', '#9be0b1'],
  triageCap: [0.62, 1.8, '#4b5258', '#e9edf0'], surgeonHelm: [0.87, 1.7, '#3a1d1d', '#e9edf0'], hardhatMk: [0.97, 0.5, '#2b2410', '#f2c43a', 'collar'],
  forgeCowl: [0.78, 0.6, '#17140f', '#d9a21f', 'collar'], bulwarkHelm: [0.8, 1.9, '#24282c', '#b8c0c8'], juggernautVisor: [0.8, 2.2, '#1d2024', '#c9ced3'],
  spotterHood: [0.58, 1.4, '#1f2a1b', '#8da56b', 'stitched'], blastCap: [0.6, 0.6, '#2a1a10', '#e0a15a', 'collar'], ordnanceHelm: [0.74, 0.9, '#2a1a10', '#e0a15a', 'collar'], skyrunnerVisor: [1.22, 1.7, '#122030', '#a9d4ef'],
  boonie: [0, 0, null, null],
};
function helmetLight(S, hx, hr) {
  const { c, opts, pal } = S;
  const slots = (opts.loadout || []).slice(0, 5);
  if (!slots.length) return;
  const cls = S.helmetLook, [gap, inset, hcol, bcol, style] = RING[cls] || [0.74, 1.7];
  const n = slots.length, rx = (cls === 'ordnanceHelm' ? hr * 1.1 : cls === 'forgeCowl' ? hr * 1.04 : cls === 'spotterHood' ? hr + 0.4 : hr) - inset - 0.9, ry = rx - 0.8 + (cls === 'forgeCowl' ? 0.8 : 0), cx = hx - 0.6;
  const W = 2.9, house = hcol || dark(pal.helmet, 0.55), bevel = bcol || light(pal.helmet, 0.3);
  const a0 = gap, span = TAU - 2 * gap, rib = n === 1 ? 0 : 0.11;
  const arcSeg = (i, w, col, extra = 0) => { const s0 = a0 + (span / n) * i + rib / 2 - extra, s1 = a0 + (span / n) * (i + 1) - rib / 2 + extra; c.beginPath(); c.ellipse(cx, 0, rx, ry, 0, s0, s1); c.strokeStyle = col; c.lineWidth = w; c.lineCap = 'butt'; c.stroke(); };
  const pt = (a, k = 0) => [cx + Math.cos(a) * (rx + k), Math.sin(a) * (ry + k)];
  c.save();
  // housing: a recessed channel with a bevel on its outer lip and a shadow on the inner one
  c.beginPath(); c.ellipse(cx, 0, rx, ry, 0, gap - 0.04, TAU - gap + 0.04); c.strokeStyle = 'rgba(0,0,0,0.55)'; c.lineWidth = W + 2.6; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.ellipse(cx, 0, rx, ry, 0, gap, TAU - gap); c.strokeStyle = house; c.lineWidth = W + 1.5; c.stroke();
  c.beginPath(); c.ellipse(cx, 0, rx + W / 2 + 0.55, ry + W / 2 + 0.55, 0, gap + 0.02, TAU - gap - 0.02); c.strokeStyle = alpha(bevel, 0.75); c.lineWidth = 0.55; c.lineCap = 'butt'; c.stroke();
  c.beginPath(); c.ellipse(cx, 0, rx - W / 2 - 0.6, ry - W / 2 - 0.6, 0, gap + 0.02, TAU - gap - 0.02); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.6; c.stroke();
  if (style === 'collar') { c.beginPath(); c.ellipse(cx, 0, rx + W / 2 + 1.3, ry + W / 2 + 1.3, 0, gap + 0.03, TAU - gap - 0.03); c.strokeStyle = alpha(house, 0.95); c.lineWidth = 1.5; c.stroke(); c.beginPath(); c.ellipse(cx, 0, rx + W / 2 + 1.3, ry + W / 2 + 1.3, 0, gap + 0.03, TAU - gap - 0.03); c.strokeStyle = alpha(bevel, 0.55); c.lineWidth = 0.4; c.stroke(); }
  if (style === 'stitched') { c.save(); c.setLineDash([1.1, 1.1]); c.beginPath(); c.ellipse(cx, 0, rx + W / 2 + 1.2, ry + W / 2 + 1.2, 0, gap + 0.03, TAU - gap - 0.03); c.strokeStyle = alpha(bevel, 0.7); c.lineWidth = 0.5; c.stroke(); c.restore(); }
  // lenses
  for (let i = 0; i < n; i++) {
    const col = LOADOUT_COLORS[slots[i]];
    if (col) {
      c.save(); c.shadowColor = col; c.shadowBlur = 3.5;
      arcSeg(i, W, light(col, 0.0)); c.restore();
      arcSeg(i, W - 1.2, light(col, 0.35));                       // hot core
      c.save(); c.beginPath(); c.ellipse(cx, 0, rx + W * 0.28, ry + W * 0.28, 0, a0 + (span / n) * i + rib + 0.05, a0 + (span / n) * (i + 1) - rib - 0.05); c.strokeStyle = 'rgba(255,255,255,0.55)'; c.lineWidth = 0.5; c.stroke(); c.restore(); // glass glint
    } else {
      arcSeg(i, W, '#0a0d0f'); arcSeg(i, W - 1.4, '#1d2327');      // unlit glass
      c.beginPath(); c.ellipse(cx, 0, rx + W * 0.28, ry + W * 0.28, 0, a0 + (span / n) * i + rib + 0.05, a0 + (span / n) * (i + 1) - rib - 0.05); c.strokeStyle = 'rgba(180,200,210,0.18)'; c.lineWidth = 0.45; c.stroke();
    }
  }
  // ribs with rivets between lenses, and a clamp at each end where the front hardware begins
  for (let i = 1; i < n; i++) { const a = a0 + (span / n) * i, [x, y] = pt(a); c.beginPath(); c.arc(x, y, 0.55, 0, TAU); c.fillStyle = bevel; c.fill(); }
  for (const a of gap > 0.01 ? [gap, TAU - gap] : []) { const [x, y] = pt(a); c.save(); c.translate(x, y); c.rotate(a + Math.PI / 2); c.fillStyle = house; c.strokeStyle = 'rgba(0,0,0,0.7)'; c.lineWidth = 0.5; c.beginPath(); c.rect(-(W + 2) / 2, -1.1, W + 2, 2.2); c.fill(); c.stroke(); c.fillStyle = bevel; c.fillRect(-0.4, -0.4, 0.8, 0.8); c.restore(); }
  c.restore();
}

// ----------------------------------------------------------- pauldrons ---
function drawPauldrons(S) {
  const { c, P, pal, K, R, opts } = S;
  const cls = S.armorLook;
  const b = K.body, br = R.breathe * 0.45;
  for (const s of [-1, 1]) {
    const px = -4, py = s * (19.5 * b + br);
    const rx = 7.8 * K.pauldron, ry = 6.4 * K.pauldron;
    if (ARMOR_LOOKS[cls].set) { setPauldron(S, s, px, py, rx, ry); continue; }
    if (cls === 'vanguard') {
      // three stacked heavy plates, biggest at the bottom
      for (let i = 0; i < 3; i++) {
        const k = 1 - i * 0.2, ox = i * 1.2, oy = s * i * 1.6;
        const bld = () => ell(c, px + ox, py + oy, rx * k, ry * k, s * 0.15);
        P.part(bld, i === 2 ? light(pal.armor, 0.06) : pal.armor, px + ox, py + oy, 9 * k * K.pauldron, { gloss: true });
        c.save(); bld(); c.clip(); c.fillStyle = alpha(pal.accent, 0.95); ell(c, px + ox, py + oy + s * ry * k * 0.95, rx * k * 1.1, ry * k * 0.3, s * 0.15); c.fill(); c.restore();
        bld(); P.stroke(1);
      }
      P.rivet(px - rx * 0.6, py - s * 1.5); P.rivet(px + rx * 0.5, py - s * 2); P.rivet(px - rx * 0.1, py + s * ry * 0.6);
      continue;
    }
    const bld = () => ell(c, px, py, rx, ry, s * 0.15);
    P.part(bld, pal.armor, px, py, 9 * K.pauldron, { gloss: true });
    P.part(() => ell(c, px - 0.5, py + s * 0.6, rx * 0.62, ry * 0.58, s * 0.15), light(pal.armor, 0.08), px, py, 6 * K.pauldron, { rim: false, ow: 0.6 });
    c.save(); bld(); c.clip();
    if (cls === 'engineer') { // hazard stripes on the rim
      c.fillStyle = '#e2c13a'; ell(c, px, py + s * ry * 0.95, rx * 1.1, ry * 0.42, s * 0.15); c.fill();
      c.fillStyle = '#151515'; for (let i = -3; i <= 3; i++) { c.save(); c.translate(px + i * 2.4, py + s * ry * 0.75); c.rotate(0.6); c.fillRect(-0.6, -3, 1.2, 6); c.restore(); }
      c.fillStyle = pal.accent; ell(c, px, py, 1.6, 1.6); c.fill();
    } else {
      c.fillStyle = pal.accent; ell(c, px, py + s * ry * 0.95, rx * 1.1, ry * 0.42, s * 0.15); c.fill();
    }
    c.restore(); bld(); P.stroke(1);
    for (const k of [-0.5, 0.5]) P.rivet(px - rx * 0.55, py + k * ry * 0.9, 0.6);
  }
}

// ------------------------------------------------------------ effects ---
function drawEffects(S) {
  const { c, P, R, W } = S;
  // muzzle flash
  if (R.flash > 0 && S.muzzle && W.flash) {
    const [mx, my] = S.muzzle, a = S.gunAng, f = R.flash, sz = W.flash;
    const rnd = rng(R.flashSeed * 7 + 3);
    c.save(); c.globalCompositeOperation = 'lighter';
    P.glow(mx + Math.cos(a) * 6, my + Math.sin(a) * 6, 22 * sz * f, '#ffb347', 0.35);
    c.translate(mx, my); c.rotate(a + (rnd() - 0.5) * 0.15);
    const spikes = W.pump ? 9 : 7;
    c.beginPath();
    for (let i = 0; i <= spikes * 2; i++) {
      const ang = (i / (spikes * 2)) * TAU, isTip = i % 2 === 0;
      let rad = isTip ? (5 + rnd() * 5) * sz : 2 * sz;
      if (isTip && Math.abs(Math.cos(ang) - 1) < 0.3) rad *= 2.2; // long forward tongue
      const ex = Math.cos(ang) * rad * f + 3 * sz, ey = Math.sin(ang) * rad * f * 0.75;
      i === 0 ? c.moveTo(ex, ey) : c.lineTo(ex, ey);
    }
    c.closePath();
    const g = c.createRadialGradient(3 * sz, 0, 0, 3 * sz, 0, 14 * sz);
    g.addColorStop(0, 'rgba(255,255,240,1)'); g.addColorStop(0.3, 'rgba(255,220,120,0.95)'); g.addColorStop(1, 'rgba(255,120,40,0)');
    c.fillStyle = g; c.fill();
    // shotgun pellets streaks
    if (W.pump) for (let i = 0; i < 6; i++) { const aa = (rnd() - 0.5) * 0.35; P.line([[6, 0], [6 + Math.cos(aa) * 26 * f, Math.sin(aa) * 26 * f]], 'rgba(255,230,150,0.7)', 0.6); }
    c.restore();
  }
  // spent casings (brass) flying out to the right
  for (const sh of R.shots) {
    if (!S.eject) break;
    const rnd = rng(sh.seed * 13 + 1);
    const vx = (rnd() - 0.3) * 20, vy = 40 + rnd() * 20;
    const ex = S.eject[0] + vx * sh.age, ey = S.eject[1] + vy * sh.age - 30 * sh.age * sh.age;
    const alphaK = 1 - sh.age / 0.45;
    c.save(); c.translate(ex, ey); c.rotate(sh.age * 30 + rnd() * 6);
    const w = W.pump ? 4.4 : 2.6, h = W.pump ? 1.9 : 1.1;
    c.fillStyle = W.pump ? `rgba(200,50,50,${alphaK})` : `rgba(214,170,74,${alphaK})`;
    rr(c, -w / 2, -h / 2, w, h, 0.4); c.fill();
    c.fillStyle = `rgba(255,240,190,${alphaK * 0.7})`; c.fillRect(-w / 2, -h / 2, w, h * 0.35);
    c.restore();
  }
  // flamethrower stream
  if (R.flame && S.muzzle) flame(S);
  // welding sparks
  if (R.sparks && S.toolTip) sparks(S);
}
function flame(S) {
  const { c, t } = S;
  const [mx, my] = S.muzzle, a = S.gunAng;
  c.save(); c.translate(mx, my); c.rotate(a);
  c.globalCompositeOperation = 'lighter';
  const N = 26, len = 70;
  for (let i = N - 1; i >= 0; i--) {
    const k = ((t * 2.4 + i / N) % 1);
    const rnd = rng(i * 31 + Math.floor(t * 2.4 + i / N) * 7);
    const u = k * len + 2, wob = (rnd() - 0.5) * 6 * k + Math.sin(t * 18 + i) * k * 2;
    const r = 3 + k * 13;
    const col = k < 0.2 ? [255, 250, 210] : k < 0.55 ? [255, 170, 60] : [230, 70, 30];
    const al = (1 - k * 0.8) * (k < 0.05 ? k / 0.05 : 1) * 0.9;
    const g = c.createRadialGradient(u, wob, 0, u, wob, r);
    g.addColorStop(0, `rgba(${col},${al})`); g.addColorStop(1, `rgba(${col},0)`);
    c.fillStyle = g; c.beginPath(); c.arc(u, wob, r, 0, TAU); c.fill();
  }
  c.globalCompositeOperation = 'source-over';
  // smoke at the far end
  for (let i = 0; i < 6; i++) {
    const k = ((t * 1.2 + i / 6) % 1), u = len * 0.75 + k * 25, w = Math.sin(i * 2.3 + t) * 8;
    const g = c.createRadialGradient(u, w, 0, u, w, 8 + k * 10);
    g.addColorStop(0, `rgba(40,36,32,${0.25 * (1 - k)})`); g.addColorStop(1, 'rgba(40,36,32,0)');
    c.fillStyle = g; c.beginPath(); c.arc(u, w, 8 + k * 10, 0, TAU); c.fill();
  }
  c.restore();
}
function sparks(S) {
  const { c, t, P, pal } = S;
  const [sx, sy] = S.toolTip;
  c.save(); c.globalCompositeOperation = 'lighter';
  P.glow(sx, sy, 12 + Math.sin(t * 30) * 2, pal.accent, 0.35);
  P.glow(sx, sy, 4, '#ffffff', 0.9);
  for (let i = 0; i < 14; i++) {
    const k = (t * 3 + i / 14) % 1, rnd = rng(i * 17 + Math.floor(t * 3 + i / 14) * 5);
    const ang = (rnd() - 0.5) * 2.6, sp = 18 + rnd() * 22;
    const x = sx + Math.cos(ang) * sp * k, y = sy + Math.sin(ang) * sp * k;
    P.line([[x, y], [x - Math.cos(ang) * 3, y - Math.sin(ang) * 3]], `rgba(255,${200 + rnd() * 55 | 0},120,${1 - k})`, 0.7);
  }
  c.restore();
}

// ---------------------------------------------------------------- downed ---
// Lying on the back, seen from above. Drawn in its own layout.
function drawDowned(S) {
  const { c, P, pal, K, t, facing, opts, wName } = S;
  const b = K.body;
  const breathe = Math.sin(t * TAU / 1.4) * 0.5; // fast shallow breathing
  const pulse = 0.5 + 0.5 * Math.sin(t * 4);
  // bleed-out pulse ring on the ground
  const g = c.createRadialGradient(0, 0, 20, 0, 0, 52);
  g.addColorStop(0, 'rgba(255,40,40,0)'); g.addColorStop(0.8, `rgba(255,40,40,${0.18 + 0.2 * pulse})`); g.addColorStop(1, 'rgba(255,40,40,0)');
  c.fillStyle = g; c.beginPath(); c.arc(0, 0, 52, 0, TAU); c.fill();
  c.save(); c.translate(SHADOW_OFFSET[0] * 0.4, SHADOW_OFFSET[1] * 0.4); c.rotate(facing); blob(c, -6, 0, 44, 26, 0.5); c.restore();
  c.rotate(facing);
  // dropped weapon off to the side
  c.save(); c.translate(-10, 26); c.rotate(0.35);
  drawWeaponGeometry(S, wName, { slung: true }); c.restore();
  // pack edges peeking out from under the body
  if (S.opts.backpack && S.opts.backpack !== 'none') P.part(() => rr(c, -26 * b, -16, 26, 32, 6), (BACKPACKS[S.opts.backpack]?.pal || pal).pack, -13, 0, 18, { rim: false });
  // legs stretched out behind (towards -x), one bent
  const hipR = [-22, 6], hipL = [-22, -6];
  const kneeL = [-33, -14], footL = [-46, -12];
  P.part(() => capsule(c, hipR[0], hipR[1], -46, 9, 5.6, 4.8), pal.fabricDark, -34, 7, 12);
  P.part(() => capsule(c, hipL[0], hipL[1], kneeL[0], kneeL[1], 5.6, 5), pal.fabricDark, -28, -10, 8);
  P.part(() => capsule(c, kneeL[0], kneeL[1], footL[0], footL[1], 5, 4.6), pal.fabricDark, -40, -13, 8);
  P.part(() => ell(c, kneeL[0], kneeL[1], 3.8, 3.4), pal.armor, kneeL[0], kneeL[1], 3.6, { rim: false });
  // boots pointing up (toes toward the viewer = round ovals)
  P.part(() => ell(c, -50, 9, 4.2, 4.6), pal.boot, -50, 9, 4.5);
  P.part(() => ell(c, -50, -12, 4.2, 4.6), pal.boot, -50, -12, 4.5);
  // torso, front side up: plate carrier visible
  P.part(() => ell(c, -8, 0, 17 + breathe * 0.4, 17.5 * b), pal.fabric, -8, 0, 18);
  P.part(() => rr(c, -20, -12 * b, 22 + breathe * 0.5, 24 * b, 5), pal.armor, -9, 0, 15, { gloss: true });
  if (P.hi) for (let i = 0; i < 3; i++) P.part(() => rr(c, -16 + i * 6, -10, 4.4, 6, 1), dark(pal.armor, 0.1), -14 + i * 6, -7, 3, { rim: false, ow: 0.5 });
  c.fillStyle = alpha(pal.accent, 0.9); rr(c, -6, 4, 6, 3, 0.8); c.fill();
  // arms: one on the chest (clutching), one sprawled reaching out weakly
  const reach = Math.sin(t * 1.3) * 2;
  const shR = [-1, 14], shL = [-1, -14];
  const handR = [-9, 4], handL = [10 + reach, -30];
  const elR = ik(shR, handR, 13, 13, 1), elL = ik(shL, handL, 15, 15, -1);
  P.part(() => capsule(c, shR[0], shR[1], elR[0], elR[1], 5, 4.4), pal.fabric, elR[0], elR[1], 8);
  P.part(() => capsule(c, elR[0], elR[1], handR[0], handR[1], 4.4, 3.8), pal.fabric, handR[0], handR[1], 8);
  P.part(() => capsule(c, shL[0], shL[1], elL[0], elL[1], 5, 4.4), pal.fabric, elL[0], elL[1], 8);
  P.part(() => capsule(c, elL[0], elL[1], handL[0], handL[1], 4.4, 3.8), pal.fabric, handL[0], handL[1], 8);
  gloveAt(S, handR, Math.PI); gloveAt(S, handL, -1.2);
  // shoulders
  for (const s of [-1, 1]) P.part(() => ell(c, -2, s * 14.5, 6.5, 5.4), pal.armor, -2, s * 14.5, 7, { gloss: true });
  // head turned slightly, visor up
  const hx = 12, hr = 12.5;
  P.part(() => ell(c, hx, 0, hr + 1, hr + 0.5), dark(pal.helmet, 0.15), hx, 0, hr, { rim: false });
  P.part(() => ell(c, hx, 0, hr, hr - 0.8), pal.helmet, hx, 0, hr, { gloss: true });
  // visor faces up now: a wide band across the middle of the helmet
  const vis = () => rr(c, hx - 1, -8, 8, 16, 4);
  vis(); const vg = c.createLinearGradient(hx - 1, -8, hx + 7, 8); vg.addColorStop(0, '#0d1820'); vg.addColorStop(0.5, pal.visor); vg.addColorStop(1, '#0a1218'); c.fillStyle = vg; c.fill(); P.stroke(0.9);
  if (P.hi) { // crack in the visor
    P.line([[hx + 1, -5], [hx + 3, -2], [hx + 2, 1], [hx + 4.5, 4]], 'rgba(220,240,255,0.65)', 0.45);
  }
  c.fillStyle = pal.accent; c.fillRect(hx - hr + 1, -1.2, 5, 2.4);
  // help beacon over the body, pulsing in the class color
  c.save(); c.rotate(-facing);
  P.glow(0, -34, 9 + pulse * 3, pal.accent, 0.5);
  c.fillStyle = '#fff'; c.beginPath(); c.arc(0, -34, 3.4, 0, TAU); c.fill();
  c.fillStyle = '#ff3b3b'; c.fillRect(-0.8, -36.6, 1.6, 5.2); c.fillRect(-2.6, -34.8, 5.2, 1.6);
  c.restore();
  if (opts.progress != null) progressRing(S, opts.progress);
}

function progressRing(S, k) {
  const { c, pal } = S;
  c.beginPath(); c.arc(0, 0, 40, 0, TAU); c.strokeStyle = 'rgba(0,0,0,0.4)'; c.lineWidth = 3; c.stroke();
  c.beginPath(); c.arc(0, 0, 40, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1)); c.strokeStyle = '#78ffaa'; c.lineWidth = 3; c.lineCap = 'round'; c.stroke();
}


// ------------------------------------------------------- themed armor sets ---
// Bold silhouettes per tree branch (no capes). pal.trim is the set's branch color.
function setTorso(S, plate, b) {
  const { c, P, pal, t } = S, cls = S.armorLook;
  if (SET_TORSO[cls]) { SET_TORSO[cls](S, plate, b); return; }
  if (cls === 'lifeline') {
    // rounded white plates, a chest rig of glowing vials, med satchel on the right hip
    for (let i = 0; i < 5; i++) { const yy = -7.2 + i * 3.6; P.part(() => capsule(c, -1, yy, 7, yy, 1.1, 1.1), '#e8ece6', 3, yy, 3, { rim: false, ow: 0.5 }); c.fillStyle = alpha(pal.trim, 0.65 + 0.25 * Math.sin(t * 3 + i)); c.fillRect(1, yy - 0.6, 4.5, 1.2); }
    P.part(() => rr(c, -12, 17 * b, 13, 9, 3), '#e4e8e2', -5, 21 * b, 7, { gloss: true });
    c.fillStyle = pal.trim; c.fillRect(-6.5, 18.6 * b, 2, 6); c.fillRect(-8.5, 20.6 * b, 6, 2);
  } else if (cls === 'breacher') {
    // massive forward wedge breastplate with blast scoring
    const wedge = () => { c.beginPath(); c.moveTo(-4, -19 * b); c.lineTo(12, -12 * b); c.lineTo(17, 0); c.lineTo(12, 12 * b); c.lineTo(-4, 19 * b); c.quadraticCurveTo(2, 0, -4, -19 * b); c.closePath(); };
    P.part(wedge, pal.armor, 6, 0, 18, { gloss: true, rimW: 1.4 });
    c.save(); wedge(); c.clip();
    for (let i = 0; i < 3; i++) P.line([[2 + i * 4, -14 * b + i * 2], [6 + i * 4, 0], [2 + i * 4, 14 * b - i * 2]], 'rgba(0,0,0,0.4)', 0.8);
    const sc = c.createRadialGradient(13, -4, 0, 13, -4, 8); sc.addColorStop(0, 'rgba(10,6,4,0.6)'); sc.addColorStop(1, 'rgba(10,6,4,0)'); c.fillStyle = sc; c.fillRect(4, -14, 16, 18);
    c.fillStyle = pal.trim; c.fillRect(14, -1, 3, 2);
    c.restore();
    P.rivet(8, -9); P.rivet(8, 9); P.rivet(13, -4); P.rivet(13, 4);
  } else if (cls === 'bulwark') {
    // thick slab chest plate with hazard edge
    const slab = () => rr(c, -6, -16 * b, 18, 32 * b, 3);
    P.part(slab, pal.armor, 3, 0, 18, { gloss: true });
    c.save(); slab(); c.clip(); c.fillStyle = '#e0b234'; c.fillRect(9, -20, 3, 40); c.fillStyle = '#1d1d1b'; for (let i = -6; i < 6; i++) { c.save(); c.translate(10.5, i * 3.4); c.rotate(0.6); c.fillRect(-0.7, -3, 1.4, 6); c.restore(); } c.restore();
    P.rivet(-2, -12); P.rivet(-2, 12); P.rivet(6, -12); P.rivet(6, 12);
  } else if (cls === 'strike') {
    // sleek officer carrier: angled chest panels and a map case
    P.part(() => poly(c, [[-4, -15 * b], [10, -6], [10, 6], [-4, 15 * b], [0, 0]]), light(pal.armor, 0.05), 3, 0, 14, { gloss: true });
    P.line([[-2, -12 * b], [9, -4]], alpha(pal.trim, 0.9), 1); P.line([[-2, 12 * b], [9, 4]], alpha(pal.trim, 0.9), 1);
    P.part(() => rr(c, -10, -24 * b, 10, 7, 1.5), '#2a2932', -5, -20.5 * b, 5, { ow: 0.7 });
    c.fillStyle = alpha(pal.trim, 0.8); c.fillRect(-8.5, -22 * b, 3, 1);
  } else if (cls === 'logistics') {
    // cargo rig: bulging pouch stacks on both hips, crossed straps
    for (const s of [-1, 1]) for (let i = 0; i < 3; i++) {
      const x = -14 + i * 7.5, y = s * (26 + (i === 1 ? 2.5 : 0)) * b;
      P.part(() => rr(c, x - 3.6, y - 5, 7.2, 10, 1.8), i === 1 ? '#5b6a4e' : '#4f5d45', x, y, 5, { ow: 0.7 });
      c.fillStyle = 'rgba(0,0,0,0.35)'; c.fillRect(x - 3.6, y - 1, 7.2, 0.8); c.fillStyle = alpha(pal.trim, 0.8); c.fillRect(x - 1, y - s * 3.5, 2, 1.2);
    }
    P.line([[-6, -16 * b], [9, 14 * b]], '#2c3329', 2.4); P.line([[-6, 16 * b], [9, -14 * b]], '#2c3329', 2.4);
    c.fillStyle = pal.trim; ell(c, 2.5, 0, 1.6, 1.6); c.fill();
  }
}
function setPauldron(S, s, px, py, rx, ry) {
  const { c, P, pal } = S, cls = S.armorLook;
  if (SET_PAULDRON[cls]) { SET_PAULDRON[cls](S, s, px, py, rx, ry); return; }
  if (cls === 'lifeline') {
    const bld = () => ell(c, px, py + s * 1, rx * 1.05, ry * 1.1, s * 0.1);
    P.part(bld, pal.armor, px, py, 10, { gloss: true });
    c.save(); bld(); c.clip(); c.strokeStyle = pal.trim; c.lineWidth = 1.6; ell(c, px, py + s, rx * 0.8, ry * 0.85, s * 0.1); c.stroke(); c.restore();
    c.fillStyle = pal.trim; c.fillRect(px - 0.8, py + s - 2.5, 1.6, 5); c.fillRect(px - 2.5, py + s - 0.8, 5, 1.6);
  } else if (cls === 'breacher') {
    const bld = () => poly(c, [[px + 9, py - s * 3], [px + 6, py + s * 9], [px - 9, py + s * 10], [px - 12, py - s * 2]]);
    P.part(bld, pal.armor, px, py + s * 3, 12, { gloss: true });
    c.fillStyle = alpha(pal.trim, 0.9); c.save(); bld(); c.clip(); c.fillRect(px - 13, py + s * 7.5 - 1, 22, 2); c.restore();
    P.rivet(px - 5, py + s); P.rivet(px + 2, py + s * 0.5);
  } else if (cls === 'bulwark') {
    // huge slab pauldrons sticking far out to the sides, two layers
    for (let i = 1; i >= 0; i--) {
      const oy = s * (i * 4), w = 23 - i * 4, h = 15 - i * 3;
      const bld = () => rr(c, px - w / 2 - 1, py + oy - h / 2 + s * 5, w, h, 2.5);
      P.part(bld, i ? dark(pal.armor, 0.08) : pal.armor, px, py + oy + s * 5, 13, { gloss: true });
      if (i) { c.save(); bld(); c.clip(); c.fillStyle = '#e0b234'; c.fillRect(px - 14, py + oy + s * 5 + s * (h / 2 - 2.4) - 1.3, 28, 2.6); c.fillStyle = '#1d1d1b'; for (let k = -5; k <= 5; k++) c.fillRect(px + k * 2.6, py + oy + s * 5 + s * (h / 2 - 2.4) - 1.3, 1.1, 2.6); c.restore(); }
    }
    P.rivet(px - 5, py + s * 2); P.rivet(px + 4, py + s * 2);
    c.fillStyle = pal.trim; c.fillRect(px - 1, py + s * 2.2 - 1, 2, 2);
  } else if (cls === 'strike') {
    // swept fins pointing back
    const bld = () => poly(c, [[px + 7, py - s * 2], [px + 3, py + s * 6], [px - 22, py + s * 13], [px - 10, py - s * 1]]);
    P.part(bld, pal.armor, px - 4, py + s * 4, 12, { gloss: true });
    P.line([[px + 3, py + s * 6], [px - 22, py + s * 13]], pal.trim, 1.6);
  } else if (cls === 'logistics') {
    const bld = () => ell(c, px, py, rx, ry, s * 0.15);
    P.part(bld, pal.armor, px, py, 8, { gloss: true });
    c.fillStyle = pal.trim; c.save(); bld(); c.clip(); c.fillRect(px - rx, py + s * ry * 0.6, rx * 2, 1.6); c.restore();
  }
}
function drawSetExtras(S) {
  const { c, P, pal, R, t } = S, cls = S.armorLook;
  const hx = 2 + R.breathe * 0.2 + R.headFwd;
  if (SET_EXTRAS[cls]) { SET_EXTRAS[cls](S, hx); return; }
  if (cls === 'breacher') {
    // thick armored collar ring round the helmet
    const col = () => { c.beginPath(); c.arc(hx - 1, 0, 22, -2.2, 2.2, true); c.arc(hx - 1, 0, 16.5, 2.2, -2.2); c.closePath(); };
    P.part(col, dark(pal.armor, 0.1), hx - 10, 0, 16, { gloss: true });
  } else if (cls === 'strike') {
    // long whip antenna off the back, blinking tip
    const sway = Math.sin(t * 2.2) * 2;
    c.beginPath(); c.moveTo(-16, -12); c.quadraticCurveTo(-30, -18, -44 + sway, -26); c.strokeStyle = '#1b1b20'; c.lineWidth = 2; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.15)'; c.lineWidth = 0.6; c.stroke();
    P.part(() => rr(c, -20, -16, 7, 6, 1.2), '#2a2932', -16.5, -13, 4, { ow: 0.7 });
    P.glow(-44 + sway, -26, 4, pal.trim, (t % 1) < 0.3 ? 0.9 : 0.3);
  }
}
const HELMET_SET_DETAIL = {
  lifeline: (S, hx, hr) => { const { c, P } = S; c.fillStyle = '#4fe07a'; c.fillRect(hx - 5, -0.9, 4.5, 1.8); c.fillRect(hx - 3.6, -2.3, 1.8, 4.6); },
  breacher: (S, hx, hr) => { const { P } = S; for (const s of [-1, 1]) P.part(() => rr(S.c, hx + hr - 9, s * 4 - 1.5, 7, 3, 1), '#2a2624', hx + hr - 5, s * 4, 3, { ow: 0.6, rim: false }); },
  bulwark: (S, hx, hr) => { const { c, P } = S; P.part(() => { c.beginPath(); c.arc(hx, 0, hr + 1.6, -0.95, 0.95); c.arc(hx, 0, hr - 2.2, 0.95, -0.95, true); c.closePath(); }, '#8a7426', hx + hr - 2, 0, 8, { gloss: true }); },
  strike: (S, hx, hr) => { const { c, P } = S; const mx = hx + hr - 4, my = 4.2; P.part(() => { c.beginPath(); c.arc(mx, my, 2.6, 0, TAU); }, '#1b1a22', mx, my, 3, { ow: 0.6, rim: false }); P.glow(mx + 0.6, my, 5, '#b46cff', 0.7); c.fillStyle = '#e2c6ff'; c.beginPath(); c.arc(mx + 0.6, my, 1.1, 0, TAU); c.fill(); },
  logistics: (S, hx, hr) => {
    const { c, P } = S;
    P.part(() => { c.beginPath(); c.ellipse(hx + hr - 2, 0, 7, hr * 0.85, 0, -Math.PI / 2, Math.PI / 2); c.closePath(); }, '#3d4f5a', hx + hr + 2, 0, 7, { gloss: true }); // cap bill
    for (const s of [-1, 1]) P.part(() => ell(S.c, hx - 1, s * (hr - 0.5), 3.4, 2.6), '#1f2326', hx - 1, s * hr, 3, { ow: 0.6, rim: false }); // earcups
    P.line([[hx - 1, hr - 0.5], [hx + 6, hr - 1.5], [hx + 9, hr - 4]], '#1f2326', 0.9);
  },
};

// =============================================== division armor: Shock Trooper ===
// References (silhouette and part logic, names kept original):
//  - Breacher Plate: modern breaching plate carriers with angled rigid shoulder caps and
//    cummerbund pouches (Paraclete / Point Blank assault carriers); gorget as on riot kits.
//  - Juggernaut Suit: EOD bomb suits (Wikipedia "Bomb suit": thick standing collar, rigid chest
//    and arm shells, layered abdomen) and heavy riot armor.
//  - Bulwark Helm / Juggernaut Visor: ballistic helmets with Ops-Core riot/breaching visor
//    (wide forward blast visor, thick brow), plus classic steel brow-ridged kettle shapes.
const SET_TORSO = {
  breacherPlate(S, plate, b) {
    const { c, P, pal } = S;
    // cummerbund pouches at the flanks
    for (const s of [-1, 1]) for (let i = 0; i < 2; i++) {
      const x = -3 + i * 6.2, y = s * 15.6 * b;
      P.part(() => rr(c, x - 2.7, y - 2.6 + s * 0.8, 5.4, 5.2, 1), '#46433f', x, y, 4, { rim: false, ow: 0.7 });
    }
    // chamfered chest plate, ridge down the middle, red band across the front edge
    const body = () => poly(c, [[-5, -17 * b], [8, -13 * b], [13, -6], [13, 6], [8, 13 * b], [-5, 17 * b], [-1, 0]]);
    P.part(body, pal.armor, 4, 0, 18, { gloss: true, rimW: 1.2 });
    c.save(); body(); c.clip();
    P.line([[1, -14 * b], [9, -1], [1, 14 * b]], 'rgba(0,0,0,0.38)', 0.8);
    P.line([[5, -11 * b], [12, 0], [5, 11 * b]], 'rgba(255,255,255,0.14)', 0.6);
    c.fillStyle = pal.trim; c.fillRect(10.2, -6, 2.4, 12);
    const sc = c.createRadialGradient(11, 3, 0, 11, 3, 7); sc.addColorStop(0, 'rgba(8,6,4,0.55)'); sc.addColorStop(1, 'rgba(8,6,4,0)'); c.fillStyle = sc; c.fillRect(3, -6, 14, 18);
    c.restore();
    P.rivet(6, -9.5); P.rivet(6, 9.5); P.rivet(11, -3.2, 0.6); P.rivet(11, 3.2, 0.6);
  },
  juggernaut(S, plate, b) {
    const { c, P, pal } = S;
    // apron of overlapping abdomen lames showing at the sides of the slab
    for (let i = 0; i < 3; i++) {
      const x = -9 + i * 5;
      P.part(() => rr(c, x, -20 * b, 4.8, 40 * b, 1.6), dark(pal.armor, 0.08 + i * 0.03), x + 2.4, 0, 14, { rim: false, ow: 0.8 });
    }
    // big chest slab with beveled corners
    const slab = () => poly(c, [[-4, -18 * b], [9, -17 * b], [15, -10 * b], [16, 0], [15, 10 * b], [9, 17 * b], [-4, 18 * b]]);
    P.part(slab, pal.armor, 5, 0, 20, { gloss: true, rimW: 1.3 });
    c.save(); slab(); c.clip();
    for (const yy of [-8, 0, 8]) P.line([[0, yy * b], [16, yy * b]], 'rgba(0,0,0,0.3)', 0.7);
    P.line([[8, -18 * b], [8, 18 * b]], 'rgba(0,0,0,0.3)', 0.8);
    c.fillStyle = pal.trim; c.fillRect(11.2, -18 * b, 2.6, 36 * b);
    c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(11.2, -18 * b, 0.8, 36 * b);
    c.restore();
    for (const yy of [-14, -5, 5, 14]) P.rivet(4, yy * b, 0.7);
  },
};
const SET_PAULDRON = {
  breacherPlate(S, s, px, py, rx, ry) {
    const { c, P, pal } = S;
    // two angular lames; the outer one is larger and carries the red edge
    const lame2 = () => poly(c, [[px + 8, py - s * 3], [px + 6, py + s * 8], [px - 8, py + s * 10], [px - 11, py - s * 2]]);
    const lame1 = () => poly(c, [[px + 7, py - s * 4], [px + 5.5, py + s * 3.2], [px - 8, py + s * 4.6], [px - 10, py - s * 3]]);
    P.part(lame2, dark(pal.armor, 0.06), px - 1, py + s * 4.5, 12, { gloss: true });
    c.save(); lame2(); c.clip(); c.fillStyle = alpha(pal.trim, 0.95); c.fillRect(px - 13, py + s * 8.4 - 1.1, 22, 2.2); c.restore();
    P.part(lame1, pal.armor, px - 1, py, 9, { gloss: true });
    P.rivet(px - 5, py - s * 0.2, 0.65); P.rivet(px + 2.5, py - s * 0.2, 0.65);
  },
  juggernaut(S, s, px, py, rx, ry) {
    const { c, P, pal } = S;
    // armored shoulder pod: a large dome over a flared skirt, red band, vertical ribs
    const skirt = () => ell(c, px, py + s * 2.2, rx * 1.38, ry * 1.38, s * 0.1);
    P.part(skirt, dark(pal.armor, 0.12), px, py + s * 2, 14, { gloss: true });
    const dome = () => ell(c, px, py + s * 1.4, rx * 1.12, ry * 1.12, s * 0.1);
    P.part(dome, pal.armor, px, py + s, 11, { gloss: true });
    c.save(); dome(); c.clip();
    for (const k of [-0.5, 0, 0.5]) P.line([[px - rx * 1.2, py + s * 1.4 + k * ry], [px + rx * 1.2, py + s * 1.4 + k * ry * 0.8]], 'rgba(0,0,0,0.28)', 0.7);
    c.fillStyle = alpha(pal.trim, 0.95); c.fillRect(px - rx * 1.3, py + s * ry * 1.05, rx * 2.6, 2.2);
    c.restore(); dome(); P.stroke(1);
    P.rivet(px - 3, py + s * 0.4, 0.7); P.rivet(px + 3, py + s * 0.4, 0.7);
  },
};
const SET_EXTRAS = {
  breacherPlate(S, hx) {
    const { c, P, pal } = S;
    // low gorget: crescent at the back and sides of the neck
    const g = () => { c.beginPath(); c.arc(hx - 2, 0, 18.6, Math.PI - 1.0, Math.PI + 1.0); c.arc(hx - 2, 0, 13.4, Math.PI + 1.0, Math.PI - 1.0, true); c.closePath(); };
    P.part(g, dark(pal.armor, 0.08), hx - 14, 0, 14, { gloss: true });
  },
  juggernaut(S, hx) {
    const { c, P, pal } = S;
    // Ring rule (Doc): nothing may circle the helmet. This is a back yoke only: a thick plate behind and
    // beside the neck that stops well short of the front, with short red ticks instead of a ring stripe.
    const g = () => { c.beginPath(); c.arc(hx - 1.5, 0, 23, Math.PI - 1.15, Math.PI + 1.15); c.arc(hx - 1.5, 0, 15.8, Math.PI + 1.15, Math.PI - 1.15, true); c.closePath(); };
    P.part(g, dark(pal.armor, 0.05), hx - 14, 0, 18, { gloss: true, rimW: 1.4 });
    for (const a of [-0.7, 0, 0.7]) { const an = Math.PI + a, x0 = hx - 1.5 + Math.cos(an) * 17, y0 = Math.sin(an) * 17, x1 = hx - 1.5 + Math.cos(an) * 22, y1 = Math.sin(an) * 22; P.line([[x0, y0], [x1, y1]], alpha(pal.trim, 0.95), 2); }
    for (const a of [-0.9, 0.9]) P.rivet(hx - 1.5 + Math.cos(Math.PI + a) * 19.5, Math.sin(Math.PI + a) * 19.5, 0.7);
  },
};
const ARM_GUARD = {
  juggernaut(S, sh, el, hand, side) {
    const { c, P, pal } = S;
    // rigid upper-arm shell and forearm vambrace
    const draw = (a, bb, wid, col) => {
      const ang = Math.atan2(bb[1] - a[1], bb[0] - a[0]), len = Math.hypot(bb[0] - a[0], bb[1] - a[1]);
      c.save(); c.translate((a[0] + bb[0]) / 2, (a[1] + bb[1]) / 2); c.rotate(ang);
      P.part(() => rr(c, -len * 0.34, -wid, len * 0.68, wid * 2, 2.4), col, 0, 0, wid * 2, { gloss: true, ow: 0.9 });
      c.fillStyle = alpha(pal.trim, 0.9); c.fillRect(-len * 0.34 + 0.8, -wid, 1.8, wid * 2);
      c.restore();
    };
    draw(sh, el, 6.4, pal.armor);
    draw(el, hand, 5.2, dark(pal.armor, 0.06));
  },
};
const HELMET_CUSTOM = {
  bulwarkHelm(S, hx, hr) {
    const { c, P, pal } = S;
    // short neck guard at the back, flared
    const neck = () => { c.beginPath(); c.moveTo(hx - hr * 0.2, -hr * 0.95); c.lineTo(hx - hr - 3.2, -hr * 0.78); c.quadraticCurveTo(hx - hr - 5.4, 0, hx - hr - 3.2, hr * 0.78); c.lineTo(hx - hr * 0.2, hr * 0.95); c.closePath(); };
    P.part(neck, dark(pal.helmet, 0.3), hx - hr, 0, hr, { rim: false });
    c.save(); neck(); c.clip(); for (let i = 1; i < 4; i++) P.line([[hx - hr * 0.3 - i * 2.4, -hr], [hx - hr * 0.3 - i * 2.4, hr]], 'rgba(0,0,0,0.28)', 0.6); c.restore();
    // brow ridge: thick forward lip under the dome
    P.part(() => { c.beginPath(); c.ellipse(hx, 0, hr + 2.2, hr + 0.4, 0, -1.25, 1.25); c.ellipse(hx - 3.4, 0, hr - 3.6, hr - 2.8, 0, 1.25, -1.25, true); c.closePath(); }, dark(pal.helmet, 0.2), hx + hr, 0, 8, { gloss: true });
    const dome = () => ell(c, hx - 0.6, 0, hr, hr - 0.8);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    c.save(); dome(); c.clip();
    // dull red stripe front to back along the crown
    c.fillStyle = '#a23a30'; c.fillRect(hx - hr, -1.5, hr * 2, 3);
    c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(hx - hr, -1.5, hr * 2, 0.7);
    // two dents
    for (const d of [[hx - 3.4, 5.2, 2.3], [hx + 3.6, -5.8, 1.9]]) {
      const g = c.createRadialGradient(d[0] + 0.5, d[1] + 0.6, 0, d[0], d[1], d[2] * 1.5);
      g.addColorStop(0, 'rgba(0,0,0,0.5)'); g.addColorStop(0.7, 'rgba(0,0,0,0.18)'); g.addColorStop(1, 'rgba(0,0,0,0)');
      c.fillStyle = g; c.beginPath(); c.arc(d[0], d[1], d[2] * 1.5, 0, TAU); c.fill();
    }
    // rim seam
    ell(c, hx - 0.6, 0, hr * 0.86, hr * 0.82); c.strokeStyle = 'rgba(0,0,0,0.2)'; c.lineWidth = 0.7; c.stroke();
    c.restore(); dome(); P.stroke(1);
    // narrow amber-lit visor slit on the front
    const slit = () => { c.beginPath(); c.ellipse(hx, 0, hr + 0.4, hr - 0.4, 0, -0.5, 0.5); c.ellipse(hx - 1.6, 0, hr - 1.8, hr - 2.2, 0, 0.5, -0.5, true); c.closePath(); };
    slit(); c.fillStyle = '#e8a73a'; c.fill(); P.stroke(0.8);
    P.glow(hx + hr, 0, 8, '#e8a73a', 0.35);
    // specular
    const sx = hx + S.L[0] * hr * 0.42, sy = S.L[1] * hr * 0.42;
    const sg = c.createRadialGradient(sx, sy, 0, sx, sy, hr * 0.5); sg.addColorStop(0, 'rgba(255,255,255,0.42)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, hr * 0.5, 0, TAU); c.fill();
  },
  juggernautVisor(S, hx, hr) {
    const { c, P, pal } = S;
    const R = hr * 1.1;
    // heavy neck skirt
    P.part(() => { c.beginPath(); c.moveTo(hx - R * 0.1, -R); c.lineTo(hx - R - 4, -R * 0.8); c.quadraticCurveTo(hx - R - 6.4, 0, hx - R - 4, R * 0.8); c.lineTo(hx - R * 0.1, R); c.closePath(); }, dark(pal.helmet, 0.32), hx - R, 0, R, { rim: false });
    // cheek plates
    for (const s of [-1, 1]) P.part(() => rr(c, hx - 5, s * (R - 1.2) - (s < 0 ? 1.4 : 5.6), 12, 7, 2.4), dark(pal.helmet, 0.18), hx + 1, s * R, 5, { ow: 0.8 });
    const dome = () => ell(c, hx - 0.8, 0, R, R - 0.8);
    P.part(dome, pal.helmet, hx, 0, R, { gloss: true });
    c.save(); dome(); c.clip();
    // plate seams, raised center ridge with red stripe
    for (const y of [-6.2, 6.2]) { P.line([[hx - R, y], [hx + R, y]], 'rgba(0,0,0,0.38)', 0.8); }
    c.fillStyle = dark(pal.helmet, 0.22); c.fillRect(hx - R, -3, R * 2, 6);
    c.fillStyle = '#a8392e'; c.fillRect(hx - R, -1.5, R * 2, 3);
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(hx - R, -3, R * 2, 0.8);
    P.line([[hx - 4, -R], [hx - 4, R]], 'rgba(0,0,0,0.3)', 0.7);
    c.restore(); dome(); P.stroke(1);
    // wide blast visor bulging forward, thick frame, amber slit inside
    const frame = () => { c.beginPath(); c.ellipse(hx, 0, R + 3.2, R + 0.4, 0, -0.98, 0.98); c.ellipse(hx - 3, 0, R - 3.6, R - 3.2, 0, 0.98, -0.98, true); c.closePath(); };
    P.part(frame, dark(pal.helmet, 0.12), hx + R, 0, 10, { gloss: true });
    const slit = () => { c.beginPath(); c.ellipse(hx + 0.4, 0, R + 1.6, R - 1, 0, -0.74, 0.74); c.ellipse(hx - 1.4, 0, R - 1.4, R - 3.8, 0, 0.74, -0.74, true); c.closePath(); };
    slit(); c.fillStyle = '#e8a73a'; c.fill(); P.stroke(0.8);
    c.save(); slit(); c.clip(); c.fillStyle = 'rgba(120,60,0,0.4)'; c.fillRect(hx, -R, R * 2, R * 0.5); c.restore();
    P.glow(hx + R + 1, 0, 10, '#e8a73a', 0.4);
    for (const s of [-1, 1]) P.rivet(hx + Math.cos(1.05) * (R + 1.2), s * Math.sin(1.05) * (R + 1.2), 0.7);
    const sx = hx + S.L[0] * R * 0.42, sy = S.L[1] * R * 0.42;
    const sg = c.createRadialGradient(sx, sy, 0, sx, sy, R * 0.5); sg.addColorStop(0, 'rgba(255,255,255,0.38)'); sg.addColorStop(1, 'rgba(255,255,255,0)');
    c.fillStyle = sg; c.beginPath(); c.arc(sx, sy, R * 0.5, 0, TAU); c.fill();
  },
};

// Drawing helpers shared with the armor sheet (front-view cards).
export const ART_UTIL = { ell, rr, poly, capsule, light, dark, alpha, mix };

installArmorSets({ ARMOR_LOOKS, HELMET_LOOKS, SET_TORSO, SET_PAULDRON, SET_EXTRAS, ARM_GUARD, HELMET_CUSTOM, U: { ...ART_UTIL, rng }, TAU, BASE });
