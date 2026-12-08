// Squad Defense: code-drawn structures, objectives and terrain (soft-shaded
// realism, same look as soldier.js and bugs.js). Canvas 2D only, no images.
//
//   import { drawStructure, drawGround, drawPlateau, drawRock, drawCreep } from './art/base.js';
//   drawStructure(ctx, screenX, screenY, sizePx, {
//     kind: 'sentry',  // see STRUCTURES
//     facing: angle,   // where a turret aims, or a barricade's long axis (radians, 0 = east)
//     t: seconds,      // animation clock
//     hp: 1,           // 0..1: dents, scorch, sparks and smoke as it drops
//     firing: false,   // turrets: muzzle flash and recoil
//     progress: null,  // objectives: 0..1 ring (upload, hold, extraction)
//     active: false,   // objectives: lit up / in use
//   });
//
// Structures do not turn with the light: light is always top-left, shadows fall
// down-right. Turret heads rotate on their fixed base.

import {
  TAU, rng, clamp, lerp, ease, light, dark, mix, alpha,
  ell, rr, capsule, poly, smooth, lightFor, blob, painter,
} from './kit.js';

const UNITS = 72;
const SH = [5, 7];

export const MIL = {
  olive: '#5b6649', oliveDark: '#3f4834', steel: '#5e6670', steelDark: '#3a4047', gun: '#2b3036',
  hazard: '#e0b234', hazardDark: '#1d1d1b', lamp: '#ff4a3a', ok: '#5ee08a', screen: '#62d6ff',
  concrete: '#8c877c', concreteDark: '#6a665d', sand: '#a08a62', rubber: '#1f2124', outline: 'rgba(8,10,8,0.85)',
};

export const STRUCTURES = {
  sentry: { name: 'Sentry Turret', group: 'Defenses', game: 'turret', blurb: 'One shared turret body on an outrigger pad; opts.weapon picks gun (twin barrels, swarms), rocket (4-tube pod, armor) or flame (nozzle and fuel bottles, close lanes).' },
  heavy_sentry: { name: 'Heavy Sentry', group: 'Defenses', game: 'heavy_sentry', blurb: 'Support drop: autocannon behind a shield plate, ammo belt.' },
  barricade: { name: 'Barricade', group: 'Defenses', game: 'barricade', blurb: 'Concrete barrier faced with steel plate and hazard paint.' },
  mine: { name: 'Mine', group: 'Defenses', game: 'mine', blurb: 'Pressure mine with prongs and a blinking arm light.' },
  at_mine: { name: 'Anti-Tank Mine', group: 'Defenses', game: null, blurb: 'Heavy plate mine: only big bugs set it off; cracks armor plates.' },
  tar: { name: 'Tar Pit', group: 'Defenses', game: 'tar', blurb: 'Sticky black pool that slows bugs; bubbles and drag rings.' },
  hq: { name: 'Command Bunker', group: 'Objectives', game: 'base', blurb: 'Hold-the-base core: armored bunker, generator, comms mast.' },
  terminal: { name: 'Uplink Terminal', group: 'Objectives', game: 'terminal', blurb: 'Console with a glowing screen and cable runs; upload ring.' },
  uplink: { name: 'Uplink Mast', group: 'Objectives', game: 'uplink', blurb: 'Dish on a guyed mast. Hold the zone to finish the link.' },
  sample: { name: 'Sample Canister', group: 'Objectives', game: 'sample', blurb: 'Cryo canister with a glowing specimen and carry handles.' },
  extraction: { name: 'Extraction Pad', group: 'Objectives', game: 'extract', blurb: 'Landing pad with beacon lights and flare smoke; dropship shadow.' },
  tank: { name: 'Fuel Tank', group: 'Map', game: 'tank', blurb: 'Explosive fuel drum cluster. Shoot it near bugs.' },
  wall: { name: 'Colony Wall', group: 'Map', game: 'wall', blurb: 'Concrete wall block from the colony ruins; breakable.' },
  crate: { name: 'Supply Crate', group: 'Map', game: null, blurb: 'Scrap and ammo pickup crate.' },
  beacon: { name: 'Call-in Beacon', group: 'Call-ins', game: null, blurb: 'Thrown beacon: blinking light and a red beam marking where the pod lands.' },
  droppod: { name: 'Drop Pod', group: 'Call-ins', game: null, blurb: 'Armored capsule. stage: falling, landed, open (petals fold out). Crushes what is under it.' },
};

export function drawStructure(ctx, x, y, size, opts = {}) {
  const kind = STRUCTURES[opts.kind] ? opts.kind : 'sentry';
  const scale = size / UNITS;
  const c = ctx;
  c.save(); c.translate(x, y); c.scale(scale, scale);
  const L = lightFor(0);
  const P = painter(c, L, scale, MIL.outline);
  const S = { c, P, L, scale, t: opts.t || 0, hp: clamp(opts.hp ?? 1, 0, 1), facing: opts.facing || 0, firing: !!opts.firing, progress: opts.progress, active: !!opts.active, seed: opts.seed || 1, opts };
  DRAW[kind](S);
  c.restore();
}

// ---------------------------------------------------------------- helpers ---
// a part drawn in a rotated frame (turret heads): light is turned to match
function turned(S, ang, fn) {
  const { c } = S;
  c.save(); c.rotate(ang);
  const P = painter(c, lightFor(ang), S.scale, MIL.outline);
  fn({ ...S, P, L: lightFor(ang) });
  c.restore();
}
function damage(S, r, cx = 0, cy = 0) {
  const { c, P, hp, t } = S;
  if (hp >= 0.75) return;
  const k = 1 - hp / 0.75;
  const R = rng(S.seed * 7 + 3);
  // scorch marks
  for (let i = 0; i < 2 + k * 4; i++) {
    const x = cx + (R() - 0.5) * r * 1.4, y = cy + (R() - 0.5) * r * 1.4, s = r * (0.15 + R() * 0.2);
    const g = c.createRadialGradient(x, y, 0, x, y, s);
    g.addColorStop(0, 'rgba(10,8,6,0.55)'); g.addColorStop(1, 'rgba(10,8,6,0)');
    c.fillStyle = g; c.beginPath(); c.arc(x, y, s, 0, TAU); c.fill();
  }
  // smoke
  for (let i = 0; i < 4; i++) {
    const q = (t * 0.5 + i / 4) % 1;
    const x = cx + r * 0.2 + q * r * 0.7, y = cy - r * 0.1 - q * r * 0.9;
    c.fillStyle = `rgba(40,38,36,${0.35 * k * (1 - q)})`;
    c.beginPath(); c.arc(x, y, r * (0.12 + q * 0.3), 0, TAU); c.fill();
  }
  // sparks when badly hurt
  if (hp < 0.35 && Math.sin(t * 13) > 0.6) for (let i = 0; i < 5; i++) {
    const a = R() * TAU, d = R() * r * 0.4;
    P.line([[cx, cy], [cx + Math.cos(a) * d, cy + Math.sin(a) * d]], '#ffd27a', 0.8);
  }
}
function ring(S, r, k, col = MIL.ok) {
  const { c } = S;
  c.lineCap = 'round';
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 3.4; c.stroke();
  c.beginPath(); c.arc(0, 0, r, -Math.PI / 2, -Math.PI / 2 + TAU * clamp(k, 0, 1)); c.strokeStyle = col; c.lineWidth = 2.4; c.stroke();
}
function zone(S, r, col, dashed = true) {
  const { c, t } = S;
  c.save();
  c.beginPath(); c.arc(0, 0, r, 0, TAU); c.fillStyle = alpha(col, 0.07); c.fill();
  c.setLineDash(dashed ? [6, 5] : []); c.lineDashOffset = -t * 6;
  c.strokeStyle = alpha(col, 0.6); c.lineWidth = 1.4; c.stroke();
  c.restore();
}
function lamp(S, x, y, col, on = true, r = 1.6) {
  const { c, P } = S;
  if (on) P.glow(x, y, r * 4, col, 0.55);
  c.fillStyle = on ? light(col, 0.3) : dark(col, 0.6); c.beginPath(); c.arc(x, y, r, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.6)'; c.lineWidth = 0.6; c.stroke();
}
function bolt4(S, x, y, w, h, inset = 2.5) {
  for (const [a, b] of [[x + inset, y + inset], [x + w - inset, y + inset], [x + inset, y + h - inset], [x + w - inset, y + h - inset]]) S.P.rivet(a, b, 0.7);
}

const DRAW = {};

// ---------------------------------------------------------------- sentry ---
DRAW.sentry = (S) => {
  const { c, P, t } = S;
  blob(c, SH[0], SH[1], 30, 28, 0.5);
  // outrigger legs
  for (let k = 0; k < 4; k++) {
    const a = Math.PI / 4 + k * Math.PI / 2;
    const fx = Math.cos(a) * 27, fy = Math.sin(a) * 27;
    P.part(() => capsule(c, Math.cos(a) * 8, Math.sin(a) * 8, fx, fy, 3, 2.4), MIL.steelDark, fx * 0.6, fy * 0.6, 8, { ow: 0.9 });
    P.part(() => ell(c, fx, fy, 4.2, 4.2), MIL.steel, fx, fy, 4, { ow: 0.8, gloss: 0.6 });
    P.rivet(fx, fy, 1);
  }
  // pad
  P.part(() => rr(c, -15, -15, 30, 30, 5), MIL.oliveDark, 0, 0, 16, { gloss: 0.3 });
  P.hazard(() => { rr(c, -15, -15, 30, 30, 5); c.rect(13, 13, -26, -26); }, -15, -15, 30, 30, 3);
  P.part(() => ell(c, 0, 0, 11.5, 11.5), MIL.steel, 0, 0, 12, { gloss: 0.6 });
  damage(S, 22);
  // head
  turned(S, S.facing, (T) => {
    const { P: Q } = T;
    const weapon = S.opts.weapon || 'gun';
    if (weapon === 'gun') {
      const kick = S.firing ? Math.max(0, Math.sin(t * 60)) : 0;
      const alt = Math.sin(t * 30) > 0 ? 1 : -1;
      for (const side of [1, -1]) {
        const back = S.firing && alt === side ? kick * 2.5 : 0;
        Q.part(() => rr(c, 4 - back, side * 4.2 - 1.6, 26, 3.2, 1.2), MIL.gun, 16, side * 4.2, 10, { ow: 0.8, gloss: 0.6 });
        Q.part(() => rr(c, 26 - back, side * 4.2 - 2.2, 5, 4.4, 1), dark(MIL.gun, 0.2), 28, side * 4.2, 3, { ow: 0.7, rim: false });
        if (S.firing && alt === side) muzzle(T, 32 - back, side * 4.2, 1);
      }
    } else if (weapon === 'rocket') {
      // four-tube rocket pod; one tube fires in turn, backblast behind
      const cyc = 1.2, q = (t % cyc) / cyc, shot = Math.floor(t / cyc) % 4;
      const kick = S.firing ? Math.pow(1 - q, 3) * 2 : 0;
      Q.part(() => rr(c, 8 - kick, -9.5, 24, 19, 2.5), MIL.steelDark, 20, 0, 12, { gloss: 0.6 });
      for (let i = 0; i < 4; i++) {
        const ty = -6.4 + i * 4.3;
        Q.part(() => ell(c, 30 - kick, ty, 1.6, 1.9), '#121416', 30, ty, 2, { ow: 0.6, rim: false });
        const loaded = !(S.firing && i === shot && q < 0.7);
        if (loaded) { c.fillStyle = MIL.lamp; ell(c, 30.3 - kick, ty, 0.9, 1.1); c.fill(); }
      }
      Q.hazard(() => rr(c, 13 - kick, -9.5, 4, 19, 1), 13 - kick, -9.5, 4, 19, 2);
      if (S.firing && q < 0.18) {
        const ty = -6.4 + shot * 4.3, k = 1 - q / 0.18;
        muzzle(T, 32, ty, 0.9 * k);
        c.fillStyle = `rgba(200,190,170,${0.5 * k})`; c.beginPath(); c.arc(-14, ty, 6 + (1 - k) * 8, 0, TAU); c.fill();
      }
      if (S.firing && q >= 0.05 && q < 0.6) { // rocket in flight with smoke trail
        const d = 34 + (q - 0.05) * 160, ty = -6.4 + shot * 4.3;
        for (let k = 0; k < 6; k++) { c.fillStyle = `rgba(190,180,165,${0.35 - k * 0.05})`; c.beginPath(); c.arc(d - k * 6, ty, 2 + k * 0.8, 0, TAU); c.fill(); }
        Q.part(() => capsule(c, d - 4, ty, d + 3, ty, 1.4, 1.2), '#c9cdd1', d, ty, 3, { ow: 0.5, rim: false });
        P.glow(d - 5, ty, 4, '#ffb34a', 0.8);
      }
    } else {
      // flame sentry: stubby nozzle with a pilot light, twin fuel bottles on top
      const nozzle = () => { c.beginPath(); c.moveTo(6, -3.2); c.lineTo(22, -2.2); c.lineTo(24, -3.4); c.lineTo(24, 3.4); c.lineTo(22, 2.2); c.lineTo(6, 3.2); c.closePath(); };
      Q.part(nozzle, MIL.gun, 15, 0, 9, { gloss: 0.6 });
      if (Q.hi) for (let i = 0; i < 4; i++) Q.line([[9 + i * 3, -2.9], [9 + i * 3, 2.9]], 'rgba(0,0,0,0.45)', 0.7);
      lamp(T, 24.5, 0, '#5ab0ff', true, 0.9);
      if (S.firing) { // flame jet
        for (let i = 0; i < 10; i++) {
          const q = ((t * 3 + i / 10) % 1), d = 26 + q * 36, w = 2.5 + q * 8;
          const g = c.createRadialGradient(d, 0, 0, d, 0, w);
          g.addColorStop(0, `rgba(255,240,180,${0.9 * (1 - q)})`); g.addColorStop(0.5, `rgba(255,140,40,${0.7 * (1 - q)})`); g.addColorStop(1, 'rgba(200,60,20,0)');
          c.fillStyle = g; c.beginPath(); c.arc(d, Math.sin(t * 20 + i) * q * 3, w, 0, TAU); c.fill();
        }
      }
    }
    // ammo box on the side
    if (weapon === 'flame') {
      for (const y of [11, 16.5]) { Q.part(() => capsule(c, -10, y, 4, y, 2.8, 2.8), '#b8402e', -3, y, 6, { ow: 0.8, gloss: 1 }); }
    } else {
      Q.part(() => rr(c, -8, 9, 13, 8, 1.5), MIL.olive, -2, 13, 7, { ow: 0.9 });
      if (Q.hi) { Q.line([[-6, 13], [3, 13]], 'rgba(255,255,255,0.25)', 0.8); }
    }
    // housing
    Q.part(() => { c.beginPath(); c.moveTo(12, -9); c.lineTo(12, 9); c.quadraticCurveTo(4, 13, -9, 10); c.quadraticCurveTo(-14, 0, -9, -10); c.quadraticCurveTo(4, -13, 12, -9); c.closePath(); }, MIL.olive, 0, 0, 13, { gloss: 0.6, rimW: 1.2 });
    Q.part(() => rr(c, -6, -5, 12, 10, 2.5), MIL.oliveDark, 0, 0, 7, { ow: 0.7, rim: false });
    // sensor eye
    Q.part(() => ell(c, 9, 0, 2.8, 3.4), '#141618', 9, 0, 3, { ow: 0.7, rim: false });
    lamp(T, 9.6, 0, S.hp > 0.35 ? MIL.lamp : '#ff9a3a', Math.sin(t * 6) > -0.6, 1.4);
    Q.rivet(-3, -7.5); Q.rivet(-3, 7.5);
  });
};
function muzzle(S, x, y, k) {
  const { c, t } = S;
  const R = rng(Math.floor(t * 30));
  c.save(); c.translate(x, y);
  const g = c.createRadialGradient(0, 0, 0, 0, 0, 10 * k);
  g.addColorStop(0, 'rgba(255,250,210,0.95)'); g.addColorStop(0.4, 'rgba(255,190,80,0.7)'); g.addColorStop(1, 'rgba(255,120,30,0)');
  c.fillStyle = g; c.beginPath(); c.arc(4 * k, 0, 10 * k, 0, TAU); c.fill();
  c.fillStyle = 'rgba(255,240,190,0.9)';
  c.beginPath(); c.moveTo(0, -2 * k); c.lineTo((10 + R() * 6) * k, 0); c.lineTo(0, 2 * k); c.closePath(); c.fill();
  for (const s of [1, -1]) { c.beginPath(); c.moveTo(1, 0); c.lineTo((4 + R() * 3) * k, s * (4 + R() * 3) * k); c.lineTo(2, s); c.closePath(); c.fill(); }
  c.restore();
}

// ---------------------------------------------------------- heavy sentry ---
DRAW.heavy_sentry = (S) => {
  const { c, P, t } = S;
  blob(c, SH[0], SH[1], 34, 32, 0.55);
  // drop pod base: octagon with hazard rim
  const oct = (r) => poly(c, Array.from({ length: 8 }, (_, k) => [Math.cos(k * Math.PI / 4 + Math.PI / 8) * r, Math.sin(k * Math.PI / 4 + Math.PI / 8) * r]));
  P.part(() => oct(28), MIL.steelDark, 0, 0, 28, { gloss: 0.3 });
  P.hazard(() => { oct(28); oct(23); }, -28, -28, 56, 56, 3.5);
  c.save(); oct(28); c.restore();
  P.part(() => oct(23), MIL.oliveDark, 0, 0, 23, { ow: 0.8 });
  for (let k = 0; k < 8; k++) P.rivet(Math.cos(k * Math.PI / 4 + Math.PI / 8) * 25.5, Math.sin(k * Math.PI / 4 + Math.PI / 8) * 25.5, 0.9);
  // spent drop pod petals
  damage(S, 26);
  turned(S, S.facing, (T) => {
    const { P: Q } = T;
    const kick = S.firing ? Math.pow(1 - ((t % 0.5) / 0.5), 3) : 0;
    // ammo belt feeding from the box
    Q.part(() => rr(c, -20, 11, 15, 10, 2), MIL.olive, -12, 16, 9, { ow: 0.9 });
    if (Q.hi) for (let k = 0; k < 6; k++) { Q.part(() => rr(c, -6 + k * 2.4, 9 - k * 0.6, 2, 4, 0.6), '#c9a43a', -5 + k * 2.4, 11 - k * 0.6, 2, { ow: 0.5, rim: false }); }
    // barrel with muzzle brake
    const bx = -kick * 4;
    Q.part(() => rr(c, 6 + bx, -3, 36, 6, 2), MIL.gun, 24, 0, 14, { gloss: 0.7 });
    Q.part(() => rr(c, 38 + bx, -4.6, 8, 9.2, 1.5), dark(MIL.gun, 0.15), 42, 0, 5, { ow: 0.8 });
    if (Q.hi) for (const s of [1, -1]) Q.line([[40 + bx, s * 4.6], [44 + bx, s * 4.6]], 'rgba(0,0,0,0.8)', 1.4);
    if (S.firing && kick > 0.75) muzzle(T, 46 + bx, 0, 1.6);
    // body
    Q.part(() => rr(c, -12, -11, 26, 22, 4), MIL.olive, 0, 0, 14, { gloss: 0.6, rimW: 1.2 });
    // shield plate in front, curved
    Q.part(() => { c.beginPath(); c.moveTo(16, -18); c.quadraticCurveTo(24, 0, 16, 18); c.lineTo(12, 17); c.quadraticCurveTo(19, 0, 12, -17); c.closePath(); }, MIL.steel, 17, 0, 14, { gloss: 0.8, rimW: 1.4 });
    Q.hazard(() => { c.beginPath(); c.moveTo(16, -18); c.quadraticCurveTo(24, 0, 16, 18); c.lineTo(15, 18); c.quadraticCurveTo(22.5, 0, 15, -18); c.closePath(); }, 10, -20, 16, 40, 2.4);
    Q.part(() => ell(c, 0, 0, 6, 6), MIL.oliveDark, 0, 0, 6, { ow: 0.7, rim: false, gloss: 0.5 });
    lamp(T, -7, -6, MIL.lamp, Math.sin(t * 5) > 0, 1.4);
    Q.rivet(-8, 7); Q.rivet(8, -7); Q.rivet(8, 7);
  });
};

// ---------------------------------------------------------------- beacon ---
DRAW.beacon = (S) => {
  const { c, P, t } = S;
  const k = S.progress ?? ((t * 0.3) % 1);
  // red target circle that tightens as the pod nears
  c.save();
  const r = lerp(30, 12, k);
  c.setLineDash([4, 4]); c.lineDashOffset = -t * 10;
  c.strokeStyle = alpha(MIL.lamp, 0.7); c.lineWidth = 1.4; c.beginPath(); c.arc(0, 0, r, 0, TAU); c.stroke();
  c.restore();
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + t; P.line([[Math.cos(a) * (r + 3), Math.sin(a) * (r + 3)], [Math.cos(a) * (r + 8), Math.sin(a) * (r + 8)]], alpha(MIL.lamp, 0.8), 1.4); }
  // beam: seen from above as a bright core with a soft halo
  P.glow(0, 0, 22, MIL.lamp, 0.35 + 0.15 * Math.sin(t * 8));
  blob(c, 2, 3, 6, 5, 0.5);
  P.part(() => capsule(c, -4, 0, 4, 0, 2.6, 2.6), MIL.gun, 0, 0, 5, { ow: 0.8, gloss: 0.8 });
  for (const s of [1, -1]) P.line([[s * 3, 2], [s * 6, 6]], MIL.steel, 1);
  lamp(S, 0, 0, MIL.lamp, (t % 0.5) < 0.3, 1.8);
};

// --------------------------------------------------------------- drop pod ---
// opts.stage: 'falling' (progress 0..1 to impact), 'landed', 'open' (progress 0..1 petals)
DRAW.droppod = (S) => {
  const { c, P, t } = S;
  const stage = S.opts.stage || 'open';
  const k = clamp(S.progress ?? (stage === 'open' ? ((t * 0.4) % 1.4) : 0), 0, 1);
  if (stage === 'falling') {
    // shadow shrinks and darkens; pod streaks in from the top-left with a fire trail
    blob(c, 0, 0, lerp(40, 16, k), lerp(36, 14, k), lerp(0.15, 0.6, k));
    c.save(); c.strokeStyle = alpha(MIL.lamp, 0.6); c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 14, 0, TAU); c.stroke(); c.restore();
    const off = (1 - k) * 90;
    c.save(); c.translate(-off * 0.6, -off);
    for (let i = 0; i < 6; i++) { const q = i / 6; c.fillStyle = `rgba(255,${160 - i * 20},60,${0.5 * (1 - q)})`; c.beginPath(); c.arc(-q * 18 * 0.6, -q * 18, 7 * (1 - q * 0.5), 0, TAU); c.fill(); }
    const s = lerp(1.5, 1, k); c.scale(s, s);
    podBody(S, 0);
    c.restore();
    return;
  }
  // crater ring and scorch from the impact
  const sc = c.createRadialGradient(0, 0, 8, 0, 0, 34); sc.addColorStop(0, 'rgba(10,8,6,0.55)'); sc.addColorStop(1, 'rgba(10,8,6,0)');
  c.fillStyle = sc; c.beginPath(); c.arc(0, 0, 34, 0, TAU); c.fill();
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 2; c.beginPath(); c.arc(0, 0, 24, 0, TAU); c.stroke();
  c.strokeStyle = 'rgba(255,230,200,0.12)'; c.lineWidth = 1; c.beginPath(); c.arc(-0.8, -0.8, 25, Math.PI, Math.PI * 1.6); c.stroke();
  podBody(S, stage === 'open' ? ease(k) : 0);
  // settling smoke
  const fade = stage === 'landed' ? 1 : 1 - k;
  for (let i = 0; i < 7; i++) {
    const q = (t * 0.35 + i / 7) % 1, a = i * 0.9;
    c.fillStyle = `rgba(70,64,58,${0.28 * (1 - q) * fade})`;
    c.beginPath(); c.arc(Math.cos(a) * (18 + q * 16) + q * 8, Math.sin(a) * (18 + q * 16) - q * 6, 5 + q * 9, 0, TAU); c.fill();
  }
};
function podBody(S, open) {
  const { c, P, t } = S;
  blob(c, SH[0], SH[1], 22, 20, 0.5);
  // four petals: closed they form the nose cone; open they fold out flat
  for (let i = 0; i < 4; i++) {
    const a = i * Math.PI / 2 + Math.PI / 4;
    c.save(); c.rotate(a);
    const Q = painter(c, lightFor(a), S.scale, MIL.outline);
    const reach = lerp(17, 34, open), w = lerp(12, 15, open), base = lerp(0, 12, open);
    const petal = () => { c.beginPath(); c.moveTo(base, -w * 0.62); c.lineTo(reach - 3, -w * 0.4); c.quadraticCurveTo(reach + 2, 0, reach - 3, w * 0.4); c.lineTo(base, w * 0.62); c.closePath(); };
    if (open > 0.05) {
      Q.part(petal, lerp(0.5, 1, open) > 0.7 ? '#4a5058' : MIL.steelDark, (base + reach) / 2, 0, 12, { gloss: 0.5, rimW: 1.1 });
      if (Q.hi) { Q.line([[base + 3, 0], [reach - 5, 0]], 'rgba(0,0,0,0.35)', 0.8); }
      Q.hazard(() => { c.beginPath(); c.moveTo(reach - 6, -w * 0.45); c.quadraticCurveTo(reach + 2, 0, reach - 6, w * 0.45); c.closePath(); }, reach - 8, -w, 12, w * 2, 2);
      Q.rivet(base + 3, -w * 0.4); Q.rivet(base + 3, w * 0.4);
    }
    c.restore();
  }
  if (open <= 0.05) {
    // closed capsule seen from above (after the Apollo command module and Soyuz descent module): a charred
    // ablative heat-shield rim, a tiled cone, four swept stabiliser fins, four retro-rocket nozzles round the
    // top ring and a hatch with its beacon. opts.hot (0..1) glows the rim; opts.burn (0..1) lights the nozzles.
    const hot = clamp(S.opts.hot ?? 0, 0, 1), burn = clamp(S.opts.burn ?? 0, 0, 1);
    for (let i = 0; i < 4; i++) { // swept fins on the diagonals, under the body
      const a = i * Math.PI / 2 + Math.PI / 4, ca = Math.cos(a), sa = Math.sin(a), nx = -sa, ny = ca;
      P.part(() => poly(c, [[ca * 12 + nx * 3.2, sa * 12 + ny * 3.2], [ca * 32 + nx * 1.4, sa * 32 + ny * 1.4], [ca * 31 - nx * 0.6, sa * 31 - ny * 0.6], [ca * 12 - nx * 3.2, sa * 12 - ny * 3.2]]), MIL.steelDark, ca * 22, sa * 22, 6, { ow: 0.9 });
      P.line([[ca * 14, sa * 14], [ca * 30, sa * 30]], 'rgba(255,255,255,0.16)', 0.8);
    }
    // heat-shield rim: dark char ring cut into ablator tiles, glowing at the edge when hot
    P.part(() => ell(c, 0, 0, 19, 19), '#2a2420', 0, 0, 19, { gloss: 0.25, rimW: 1.4 });
    for (let i = 0; i < 24; i++) { const a = i * TAU / 24; P.line([[Math.cos(a) * 15.2, Math.sin(a) * 15.2], [Math.cos(a) * 18.6, Math.sin(a) * 18.6]], 'rgba(0,0,0,0.55)', 0.7); }
    if (hot > 0) { c.save(); c.shadowColor = `rgba(255,110,30,${hot})`; c.shadowBlur = 7; c.strokeStyle = `rgba(255,${90 + hot * 60 | 0},40,${0.3 + hot * 0.6})`; c.lineWidth = 1.8; c.beginPath(); c.arc(0, 0, 18.4, 0, TAU); c.stroke(); c.restore(); }
    // tiled cone
    P.part(() => ell(c, 0, 0, 15, 15), '#5a5f66', 0, 0, 15, { gloss: 0.7, rimW: 1.2 });
    const sg = c.createRadialGradient(4, 5, 2, 0, 0, 15); sg.addColorStop(0, 'rgba(20,14,10,0.55)'); sg.addColorStop(1, 'rgba(20,14,10,0)');
    c.fillStyle = sg; ell(c, 0, 0, 15, 15); c.fill();
    for (let i = 0; i < 8; i++) { const a = i * TAU / 8 + Math.PI / 8; P.line([[Math.cos(a) * 8.5, Math.sin(a) * 8.5], [Math.cos(a) * 14.6, Math.sin(a) * 14.6]], 'rgba(0,0,0,0.5)', 0.8); }
    P.line([[0, 0]], 'rgba(0,0,0,0)', 0);
    c.save(); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 0.9; c.beginPath(); c.arc(0, 0, 8.5, 0, TAU); c.stroke(); c.restore();
    // four retro nozzles on the top ring, between the fins' roots
    for (let i = 0; i < 4; i++) {
      const a = i * Math.PI / 2, x = Math.cos(a) * 11.2, y = Math.sin(a) * 11.2;
      P.part(() => ell(c, x, y, 3.1, 3.1), '#23272c', x, y, 3, { ow: 0.8, gloss: 0.5 });
      if (burn > 0) { const g = c.createRadialGradient(x, y, 0.5, x, y, 6.5); g.addColorStop(0, `rgba(255,245,200,${0.95 * burn})`); g.addColorStop(0.45, `rgba(255,150,50,${0.7 * burn})`); g.addColorStop(1, 'rgba(255,90,20,0)'); c.fillStyle = g; c.beginPath(); c.arc(x, y, 6.5, 0, TAU); c.fill(); }
      else { c.fillStyle = 'rgba(0,0,0,0.75)'; ell(c, x, y, 1.7, 1.7); c.fill(); }
    }
    // hatch and beacon
    P.hazard(() => { c.beginPath(); c.arc(0, 0, 7, 0, TAU); c.moveTo(5, 0); c.arc(0, 0, 5, 0, TAU); }, -7, -7, 14, 14, 2.4);
    P.part(() => ell(c, 0, 0, 3.6, 3.6), MIL.gun, 0, 0, 4, { ow: 0.7, gloss: 1, rim: false });
    lamp(S, 0, 0, MIL.lamp, (t % 0.6) < 0.3, 1.5);
  } else {
    // open floor: the gear sits here (caller draws it on top)
    P.part(() => ell(c, 0, 0, lerp(14, 13, open), lerp(14, 13, open)), MIL.steelDark, 0, 0, 14, { ow: 0.9, gloss: 0.3 });
    if (P.hi) for (let i = 0; i < 8; i++) { const a = i * Math.PI / 4; P.rivet(Math.cos(a) * 11, Math.sin(a) * 11, 0.7); }
    lamp(S, 0, 0, MIL.ok, true, 1.2);
  }
}

// -------------------------------------------------------------- barricade ---
// A jersey-style concrete barrier seen from above (real K-rail / Jersey barrier: sloped sides, flat top,
// hazard paint, steel tie plates at the section joints). Long axis along `facing`; the two long sides are
// identical so it reads the same from either side. About 68 x 22 units, a little over a tile, so a row of
// them closes into one wall.
DRAW.barricade = (S) => {
  const { c, hp } = S;
  c.save(); c.rotate(S.facing);
  const Ls = lightFor(S.facing);
  const Q = painter(c, Ls, S.scale, MIL.outline);
  c.save(); c.rotate(-S.facing); blob(c, SH[0] + 2, SH[1] + 2, 38, 17, 0.5); c.restore();
  const R = rng(S.seed * 5 + 1);
  const dent = hp < 0.7 ? (R() - 0.5) * (1 - hp) * 4 : 0;
  // footprint with the sloped base on both sides
  Q.part(() => rr(c, -34, -11 + dent * 0.2, 68, 22, 2.5), MIL.concreteDark, 0, 0, 13, { ow: 1.1 });
  // sloped faces, one each side, lighter than the footprint
  Q.part(() => rr(c, -33, -10, 66, 6, 2), MIL.concrete, 0, -7, 11, { gloss: 0.15, ow: 0.6 });
  Q.part(() => rr(c, -33, 4, 66, 6, 2), MIL.concrete, 0, 7, 11, { gloss: 0.15, ow: 0.6 });
  // flat top
  Q.part(() => rr(c, -33, -4.5, 66, 9, 1.5), '#a49e91', 0, 0, 12, { gloss: 0.35, ow: 0.8 });
  // hazard paint down the top
  Q.hazard(() => rr(c, -29, -3, 58, 6, 1), -29, -3, 58, 6, 3.2);
  // steel tie plates over the section joints, spanning both sides
  for (const sx of [-22, 22]) {
    Q.part(() => rr(c, sx - 2.2, -11.5, 4.4, 23, 0.8), MIL.steel, sx, 0, 13, { ow: 0.8, gloss: 0.5 });
    Q.rivet(sx, -8); Q.rivet(sx, 8);
  }
  // reflectors at both ends
  Q.part(() => rr(c, -32, -1.4, 2.6, 2.8, 0.6), MIL.lamp, -31, 0, 12, { ow: 0.4, rim: false });
  Q.part(() => rr(c, 29.4, -1.4, 2.6, 2.8, 0.6), MIL.lamp, 31, 0, 12, { ow: 0.4, rim: false });
  if (Q.hi) for (let k = 0; k < 10; k++) { c.fillStyle = 'rgba(0,0,0,0.16)'; ell(c, (R() - 0.5) * 60, (R() - 0.5) * 18, 0.7, 0.5); c.fill(); }
  if (hp < 0.6) { // cracks and chips
    const x0 = (R() - 0.5) * 30;
    Q.line([[x0, -10], [x0 + 2, -4], [x0 - 1.5, 2], [x0 + 1.5, 10]], 'rgba(20,18,16,0.85)', 1);
    Q.part(() => poly(c, [[x0 + 6, -11], [x0 + 11, -11], [x0 + 12, -7]]), MIL.concreteDark, x0 + 9, -10, 3, { ow: 0.6, rim: false });
  }
  c.restore();
  damage(S, 26);
};

// ------------------------------------------------------------------- mine ---
DRAW.mine = (S) => {
  const { c, P, t } = S;
  blob(c, 2, 3, 13, 12, 0.45);
  P.part(() => ell(c, 0, 0, 11, 11), MIL.olive, 0, 0, 11, { gloss: 0.5 });
  P.part(() => ell(c, 0, 0, 7, 7), MIL.oliveDark, 0, 0, 7, { ow: 0.7, rim: false });
  for (let k = 0; k < 3; k++) { const a = k * TAU / 3 - Math.PI / 2; P.line([[Math.cos(a) * 3, Math.sin(a) * 3], [Math.cos(a) * 6, Math.sin(a) * 6]], '#a9b2ba', 1.2); }
  lamp(S, 0, 0, MIL.lamp, (t % 1) < 0.2, 1.6);
  for (let k = 0; k < 6; k++) P.rivet(Math.cos(k * TAU / 6) * 9, Math.sin(k * TAU / 6) * 9, 0.55);
};

// ---------------------------------------------------------------- AT mine ---
DRAW.at_mine = (S) => {
  const { c, P, t } = S;
  blob(c, 3, 4, 20, 18, 0.5);
  // half-buried: a ring of kicked-up dirt
  for (let i = 0; i < 14; i++) { const a = (i / 14) * TAU; c.fillStyle = 'rgba(60,40,30,0.55)'; ell(c, Math.cos(a) * 18, Math.sin(a) * 18, 3, 2, a); c.fill(); }
  P.part(() => ell(c, 0, 0, 16, 16), '#4b5240', 0, 0, 16, { gloss: 0.4, rimW: 1.2 });
  P.hazard(() => { c.beginPath(); c.arc(0, 0, 16, 0, TAU); c.moveTo(12.5, 0); c.arc(0, 0, 12.5, 0, TAU); }, -16, -16, 32, 32, 2.8);
  P.part(() => ell(c, 0, 0, 9, 9), '#3a4033', 0, 0, 9, { ow: 0.8, gloss: 0.6 }); // pressure plate
  for (let i = 0; i < 4; i++) { const a = i * Math.PI / 2 + Math.PI / 4; P.rivet(Math.cos(a) * 10.8, Math.sin(a) * 10.8, 0.8); }
  c.fillStyle = 'rgba(235,235,215,0.85)'; c.font = 'bold 6px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle'; c.fillText('AT', 0, 0.4);
  lamp(S, 6, -5, MIL.lamp, (t % 1.4) < 0.25, 1.2);
};

// -------------------------------------------------------------------- tar ---
DRAW.tar = (S) => {
  const { c, P, t } = S;
  const R = rng(S.seed * 3 + 9);
  const pts = []; for (let k = 0; k < 13; k++) { const a = (k / 13) * TAU; const d = 30 + R() * 6; pts.push([Math.cos(a) * d, Math.sin(a) * d]); }
  smooth(c, pts); c.fillStyle = 'rgba(0,0,0,0.35)'; c.save(); c.translate(1.5, 2); c.fill(); c.restore();
  smooth(c, pts);
  const g = c.createRadialGradient(-8, -10, 2, 0, 0, 36);
  g.addColorStop(0, '#2d2a26'); g.addColorStop(0.6, '#141311'); g.addColorStop(1, '#0b0a09');
  c.fillStyle = g; c.fill();
  smooth(c, pts); P.stroke(0.8, 'rgba(40,34,28,0.9)');
  // glossy sheen
  c.fillStyle = 'rgba(255,240,220,0.09)'; ell(c, -10, -12, 12, 4, -0.5); c.fill();
  c.fillStyle = 'rgba(255,240,220,0.14)'; ell(c, -14, -14, 4, 1.4, -0.5); c.fill();
  // bubbles and drag rings
  for (let k = 0; k < 6; k++) {
    const q = (t * 0.35 + k / 6) % 1, x = (R() - 0.5) * 40, y = (R() - 0.5) * 36;
    c.strokeStyle = `rgba(120,110,100,${0.4 * (1 - q)})`; c.lineWidth = 0.8; c.beginPath(); c.arc(x, y, 1 + q * 6, 0, TAU); c.stroke();
    if (q < 0.3) { c.fillStyle = 'rgba(70,64,58,0.8)'; c.beginPath(); c.arc(x, y, 1.6 * (1 - q / 0.3), 0, TAU); c.fill(); }
  }
};

// --------------------------------------------------------------------- HQ ---
DRAW.hq = (S) => {
  const { c, P, t } = S;
  blob(c, SH[0] + 2, SH[1] + 3, 40, 38, 0.55);
  // sandbag ring
  const R = rng(4);
  for (let k = 0; k < 22; k++) {
    const a = (k / 22) * TAU, x = Math.cos(a) * 33, y = Math.sin(a) * 33;
    P.part(() => ell(c, x, y, 5.2, 3.4, a + Math.PI / 2), mix(MIL.sand, '#7d6a4a', R() * 0.5), x, y, 5, { ow: 0.7, rimW: 0.6 });
  }
  // hex bunker
  const hex = (r) => poly(c, Array.from({ length: 6 }, (_, k) => [Math.cos(k * Math.PI / 3) * r, Math.sin(k * Math.PI / 3) * r]));
  P.part(() => hex(27), MIL.concreteDark, 0, 0, 27, { gloss: 0.2, rimW: 1.4 });
  P.part(() => hex(21), MIL.concrete, 0, 0, 21, { ow: 0.8, gloss: 0.3 });
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; P.line([[Math.cos(a) * 21, Math.sin(a) * 21], [Math.cos(a) * 27, Math.sin(a) * 27]], 'rgba(0,0,0,0.35)', 0.9); }
  // roof: hatch, generator, comms mast
  P.part(() => ell(c, -2, -1, 9, 9), MIL.olive, -2, -1, 9, { gloss: 0.6 });
  P.part(() => ell(c, -2, -1, 5.5, 5.5), MIL.oliveDark, -2, -1, 5.5, { ow: 0.7, rim: false });
  P.line([[-6, -1], [2, -1]], '#a9b2ba', 1.2);
  P.part(() => rr(c, 6, 4, 11, 9, 1.5), MIL.steel, 11, 8, 7, { ow: 0.8 });
  if (P.hi) for (let k = 0; k < 4; k++) P.line([[7.5, 6 + k * 2], [15.5, 6 + k * 2]], 'rgba(0,0,0,0.45)', 0.6);
  const fan = t * 8; P.line([[11 + Math.cos(fan) * 3, 8 + Math.sin(fan) * 3], [11 - Math.cos(fan) * 3, 8 - Math.sin(fan) * 3]], 'rgba(30,30,30,0.8)', 1);
  P.part(() => ell(c, 10, -11, 3, 3), MIL.steelDark, 10, -11, 3, { ow: 0.7 });
  P.line([[10, -11], [18, -18]], '#8a939c', 1);
  lamp(S, 18, -18, MIL.lamp, (t % 1.2) < 0.25, 1.3);
  // status lights round the rim
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3 + Math.PI / 6; lamp(S, Math.cos(a) * 24, Math.sin(a) * 24, S.hp > 0.35 ? MIL.screen : MIL.lamp, true, 1.1); }
  damage(S, 26);
};

// ---------------------------------------------------------------- terminal ---
DRAW.terminal = (S) => {
  const { c, P, t, active } = S;
  if (S.progress != null) zone(S, 34, MIL.screen);
  blob(c, SH[0], SH[1], 22, 18, 0.5);
  // cable runs on the ground
  for (const [ex, ey] of [[-30, 14], [-24, 24], [26, 20]]) {
    c.beginPath(); c.moveTo(0, 6); c.quadraticCurveTo(ex * 0.4, ey + 2, ex, ey);
    c.strokeStyle = MIL.rubber; c.lineWidth = 2; c.stroke();
    c.strokeStyle = 'rgba(255,255,255,0.12)'; c.lineWidth = 0.6; c.stroke();
  }
  // console body
  P.part(() => rr(c, -16, -12, 32, 24, 3), MIL.steelDark, 0, 0, 18, { gloss: 0.4, rimW: 1.2 });
  P.part(() => rr(c, -14, -10, 28, 12, 2), '#1a1d20', 0, -4, 12, { ow: 0.8, rim: false });
  // screen
  const sg = c.createLinearGradient(0, -10, 0, 2);
  sg.addColorStop(0, alpha(MIL.screen, active ? 0.95 : 0.55)); sg.addColorStop(1, alpha(dark(MIL.screen, 0.5), 0.9));
  c.fillStyle = sg; rr(c, -12.5, -8.5, 25, 9, 1.2); c.fill();
  if (P.hi) for (let k = 0; k < 4; k++) { const w = 6 + ((Math.sin(t * 3 + k * 1.7) + 1) * 6); P.line([[-11, -7 + k * 2], [-11 + w, -7 + k * 2]], alpha('#e8fbff', 0.7), 0.6); }
  P.glow(0, -4, 18, MIL.screen, active ? 0.35 : 0.15);
  // keys
  for (let k = 0; k < 7; k++) P.part(() => rr(c, -12 + k * 3.5, 4, 2.6, 2.2, 0.5), '#2a2e33', -11 + k * 3.5, 5, 1.5, { ow: 0.4, rim: false });
  lamp(S, 12, 7, active ? MIL.ok : MIL.hazard, (t % 0.8) < 0.5, 1.2);
  // antenna
  P.line([[-13, -10], [-19, -22]], '#8a939c', 1.1); lamp(S, -19, -22, MIL.lamp, (t % 1) < 0.2, 1);
  bolt4(S, -16, -12, 32, 24, 1.8);
  damage(S, 18);
  if (S.progress != null) ring(S, 30, S.progress, MIL.screen);
};

// ------------------------------------------------------------------ uplink ---
DRAW.uplink = (S) => {
  const { c, P, t, active } = S;
  if (S.progress != null) zone(S, 62, MIL.ok);
  // guy wires to ground anchors
  for (let k = 0; k < 3; k++) {
    const a = k * TAU / 3 + 0.4, ax = Math.cos(a) * 34, ay = Math.sin(a) * 34;
    P.line([[0, -6], [ax, ay]], 'rgba(30,30,30,0.7)', 0.6);
    P.part(() => ell(c, ax, ay, 2.5, 2.5), MIL.steel, ax, ay, 2.5, { ow: 0.6, rim: false });
  }
  // mast shadow falls long down-right
  c.save(); c.translate(0, 0); c.rotate(Math.atan2(SH[1], SH[0]));
  const g = c.createLinearGradient(0, 0, 48, 0); g.addColorStop(0, 'rgba(0,0,0,0.45)'); g.addColorStop(1, 'rgba(0,0,0,0)');
  c.fillStyle = g; c.fillRect(0, -2.5, 48, 5); ell(c, 44, 0, 10, 7); c.fill();
  c.restore();
  // base and mast (seen from above: lattice tower top)
  P.part(() => rr(c, -10, -10, 20, 20, 2), MIL.oliveDark, 0, 0, 12, { gloss: 0.3 });
  P.hazard(() => { rr(c, -10, -10, 20, 20, 2); c.rect(8, 8, -16, -16); }, -10, -10, 20, 20, 2.4);
  P.part(() => rr(c, -6, -6, 12, 12, 1.5), MIL.steelDark, 0, 0, 7, { ow: 0.8 });
  if (P.hi) { P.line([[-6, -6], [6, 6]], 'rgba(0,0,0,0.45)', 0.7); P.line([[6, -6], [-6, 6]], 'rgba(0,0,0,0.45)', 0.7); }
  // dish, slowly sweeping
  const a = active ? t * 0.6 : -0.7;
  c.save(); c.rotate(a);
  const Q = painter(c, lightFor(a), S.scale, MIL.outline);
  Q.part(() => { c.beginPath(); c.ellipse(4, 0, 6, 17, 0, -Math.PI / 2, Math.PI / 2); c.quadraticCurveTo(10, 0, 4, -17); c.closePath(); }, '#c9cdd1', 6, 0, 16, { gloss: 1, rimW: 1.3 });
  Q.line([[4, 0], [16, 0]], '#7c8794', 1.1);
  Q.part(() => ell(c, 16, 0, 1.8, 1.8), MIL.gun, 16, 0, 2, { ow: 0.5, rim: false });
  c.restore();
  lamp(S, 0, 0, active ? MIL.ok : MIL.lamp, (t % 1) < 0.4, 1.6);
  if (active) for (let k = 0; k < 3; k++) { const q = (t * 0.7 + k / 3) % 1; c.strokeStyle = alpha(MIL.ok, 0.5 * (1 - q)); c.lineWidth = 1; c.beginPath(); c.arc(0, 0, 8 + q * 40, 0, TAU); c.stroke(); }
  damage(S, 14);
  if (S.progress != null) ring(S, 58, S.progress, MIL.ok);
};

// ------------------------------------------------------------------ sample ---
DRAW.sample = (S) => {
  const { c, P, t } = S;
  c.save(); c.rotate(S.facing);
  const Q = painter(c, lightFor(S.facing), S.scale, MIL.outline);
  c.save(); c.rotate(-S.facing); blob(c, SH[0] * 0.6, SH[1] * 0.6, 22, 14, 0.5); c.restore();
  const pulse = 0.5 + 0.5 * Math.sin(t * 3);
  Q.part(() => capsule(c, -18, 0, 18, 0, 9, 9), '#c8ccd0', 0, 0, 18, { gloss: 1, rimW: 1.2 });
  // glass window with the specimen
  Q.part(() => rr(c, -10, -6, 20, 12, 4), '#0c1a10', 0, 0, 10, { ow: 0.8, rim: false });
  c.save(); rr(c, -10, -6, 20, 12, 4); c.clip();
  Q.glow(0, 0, 14, '#9dff3c', 0.4 + pulse * 0.3);
  c.fillStyle = 'rgba(80,140,40,0.85)'; smooth(c, [[-5, -2], [0, -4], [5, -1], [3, 3], [-2, 3.5], [-6, 1]]); c.fill();
  c.fillStyle = 'rgba(255,255,255,0.25)'; rr(c, -9, -5, 18, 2.4, 1); c.fill();
  c.restore();
  // end caps and handles
  for (const s of [1, -1]) {
    Q.part(() => rr(c, s * 13 - 3, -9.5, 6, 19, 2), MIL.hazard, s * 13, 0, 9, { ow: 0.8 });
    Q.part(() => { c.beginPath(); c.moveTo(s * 6, -9); c.quadraticCurveTo(0, -15, -s * 0 + s * 0, -15); c.quadraticCurveTo(-s * 6 * 0 + s * 0, -15, s * 6, -9); }, MIL.gun, s * 3, -12, 4, { ow: 0, rim: false });
  }
  Q.line([[-6, -9], [-5, -13], [5, -13], [6, -9]], MIL.gun, 1.6);
  Q.line([[-6, 9], [-5, 13], [5, 13], [6, 9]], MIL.gun, 1.6);
  lamp(S, 13, 0, MIL.ok, (t % 1.4) < 0.5, 1.1);
  c.restore();
};

// --------------------------------------------------------------- extraction ---
DRAW.extraction = (S) => {
  const { c, P, t, active } = S;
  const k = S.progress ?? (active ? 0.5 : 0);
  // dropship shadow grows as it comes in
  if (k > 0) {
    const s = 0.5 + k * 0.7;
    c.save(); c.translate((1 - k) * 60, (1 - k) * -40); c.scale(s, s); c.fillStyle = `rgba(0,0,0,${0.18 + k * 0.2})`;
    poly(c, [[38, 0], [10, -12], [-14, -46], [-22, -46], [-14, -12], [-34, -10], [-40, -20], [-46, -20], [-40, 0], [-46, 20], [-40, 20], [-34, 10], [-14, 12], [-22, 46], [-14, 46], [10, 12]]); c.fill();
    c.restore();
  }
  // pad: square slab with chamfers
  const pad = () => poly(c, [[-30, -36], [30, -36], [36, -30], [36, 30], [30, 36], [-30, 36], [-36, 30], [-36, -30]]);
  c.save(); c.translate(3, 4); pad(); c.fillStyle = 'rgba(0,0,0,0.4)'; c.fill(); c.restore();
  P.part(pad, '#5d5f5c', 0, 0, 36, { gloss: 0.2, rimW: 1.5 });
  P.hazard(() => { pad(); c.rect(31, -31, -62, 62); }, -36, -36, 72, 72, 3.5);
  if (P.hi) { // slab seams and grime
    for (const v of [-10, 10]) { P.line([[v, -31], [v, 31]], 'rgba(0,0,0,0.3)', 0.6); P.line([[-31, v], [31, v]], 'rgba(0,0,0,0.3)', 0.6); }
    const R = rng(77); for (let i = 0; i < 10; i++) { c.fillStyle = 'rgba(0,0,0,0.12)'; ell(c, (R() - 0.5) * 56, (R() - 0.5) * 56, 3 + R() * 6, 2 + R() * 4, R() * 3); c.fill(); }
  }
  // landing mark
  c.strokeStyle = 'rgba(235,235,225,0.75)'; c.lineWidth = 2;
  c.beginPath(); c.arc(0, 0, 20, 0, TAU); c.stroke();
  c.lineWidth = 3; c.beginPath(); c.moveTo(-8, -10); c.lineTo(-8, 10); c.moveTo(8, -10); c.lineTo(8, 10); c.moveTo(-8, 0); c.lineTo(8, 0); c.stroke();
  // corner beacons
  for (const [x, y] of [[-30, -30], [30, -30], [30, 30], [-30, 30]]) lamp(S, x, y, active ? MIL.ok : MIL.hazard, active ? ((t * 2 + (x + y) * 0.01) % 1) < 0.5 : true, 1.8);
  // flare smoke
  if (active) {
    for (let i = 0; i < 8; i++) {
      const q = (t * 0.4 + i / 8) % 1;
      c.fillStyle = `rgba(110,255,150,${0.22 * (1 - q)})`;
      c.beginPath(); c.arc(34 + q * 22, 34 - q * 6 + Math.sin(q * 6 + i) * 3, 3 + q * 10, 0, TAU); c.fill();
    }
    lamp(S, 34, 34, '#6dff95', true, 2);
  }
  if (S.progress != null) ring(S, 44, S.progress, MIL.ok);
};

// -------------------------------------------------------------------- tank ---
DRAW.tank = (S) => {
  const { c, P, t } = S;
  blob(c, SH[0], SH[1], 24, 22, 0.5);
  const drums = [[-7, -6, 10], [9, -4, 9], [0, 10, 9.5]];
  for (const [x, y, r] of drums) {
    P.part(() => ell(c, x, y, r, r), '#a8342a', x, y, r, { gloss: 1, rimW: 1.2 });
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.8; c.beginPath(); c.arc(x, y, r * 0.78, 0, TAU); c.stroke();
    P.part(() => ell(c, x + r * 0.35, y - r * 0.3, r * 0.2, r * 0.2), '#3a3f45', x + r * 0.35, y - r * 0.3, 2, { ow: 0.5, rim: false });
    // hazard diamond
    c.save(); c.translate(x - r * 0.15, y + r * 0.15); c.rotate(Math.PI / 4);
    c.fillStyle = MIL.hazard; c.fillRect(-r * 0.22, -r * 0.22, r * 0.44, r * 0.44);
    c.strokeStyle = '#1d1d1b'; c.lineWidth = 0.6; c.strokeRect(-r * 0.22, -r * 0.22, r * 0.44, r * 0.44);
    c.restore();
  }
  if (S.hp < 0.5) { // leaking and burning
    const q = Math.sin(t * 9) * 0.5 + 0.5;
    P.glow(6, 2, 14, '#ff8a2a', 0.4 + q * 0.3);
  }
  damage(S, 18);
};

// -------------------------------------------------------------------- wall ---
// One map tile of colony wall (draw per tile). opts.links {n,e,s,w}: neighbours.
DRAW.wall = (S) => {
  const { c, P, hp } = S;
  const n = S.opts.links || {};
  const h = 36, depth = 10;
  const x0 = n.w ? -h : -h + 3, x1 = n.e ? h : h - 3, y0 = n.n ? -h : -h + 3, y1 = n.s ? h - depth : h - depth - 3;
  // south face (the wall's height), then the lit top
  P.part(() => rr(c, x0, y1 - 4, x1 - x0, depth + 4, 2), '#4c473f', 0, y1 + depth / 2, h, { ow: 0.9, rim: false });
  if (P.hi) for (let x = x0 + 8; x < x1; x += 12) P.line([[x, y1 + 1], [x, y1 + depth - 1]], 'rgba(0,0,0,0.3)', 0.8);
  P.part(() => rr(c, x0, y0, x1 - x0, y1 - y0, 2), MIL.concrete, 0, (y0 + y1) / 2, h, { gloss: 0.2, rimW: 1.4 });
  if (P.hi) { // cast seams, rebar stains, chips
    const R = rng(S.seed * 13 + 5);
    P.line([[x0 + 2, (y0 + y1) / 2], [x1 - 2, (y0 + y1) / 2]], 'rgba(0,0,0,0.18)', 0.7);
    for (let k = 0; k < 8; k++) { c.fillStyle = 'rgba(0,0,0,0.15)'; ell(c, lerp(x0, x1, R()), lerp(y0, y1, R()), 0.8, 0.7); c.fill(); }
    c.fillStyle = 'rgba(120,70,40,0.18)'; ell(c, lerp(x0, x1, R()), y1 - 3, 2, 6); c.fill();
  }
  if (hp < 0.6) {
    const R = rng(S.seed * 17 + 1);
    const cx = (R() - 0.5) * 30, cy = (R() - 0.5) * 20;
    P.line([[cx, cy], [cx + 6, cy + 3], [cx + 9, cy - 2], [cx + 15, cy + 1]], 'rgba(20,18,16,0.85)', 1);
    P.line([[cx + 6, cy + 3], [cx + 4, cy + 9]], 'rgba(20,18,16,0.85)', 0.8);
    if (hp < 0.3) for (let k = 0; k < 4; k++) P.part(() => poly(c, [[cx + k * 5, cy + 8], [cx + k * 5 + 3, cy + 10], [cx + k * 5 + 1, cy + 13]]), MIL.concreteDark, cx + k * 5, cy + 10, 3, { ow: 0.5, rim: false });
  }
};

// ------------------------------------------------------------------- crate ---
DRAW.crate = (S) => {
  const { c, P, t } = S;
  blob(c, SH[0], SH[1], 18, 16, 0.5);
  P.part(() => rr(c, -15, -12, 30, 24, 2), MIL.olive, 0, 0, 16, { gloss: 0.4, rimW: 1.2 });
  P.part(() => rr(c, -15, -2, 30, 4, 1), MIL.oliveDark, 0, 0, 14, { ow: 0.7, rim: false });
  for (const x of [-9, 9]) P.part(() => rr(c, x - 2.5, -12, 5, 24, 1), MIL.steel, x, 0, 10, { ow: 0.7 });
  c.fillStyle = 'rgba(235,235,215,0.8)'; c.font = 'bold 6px system-ui'; c.textAlign = 'center'; c.textBaseline = 'middle';
  c.fillText('SUP', 0, -7);
  lamp(S, 0, 7, MIL.hazard, (t % 1.5) < 0.6, 1.1);
  bolt4(S, -15, -12, 30, 24, 2);
};

// ================================================================ terrain ===
// Ground colors per scheme. 'rust' is the default (dusty red-gray alien rock).
export const GROUNDS = {
  rust: { base: '#74584a', light: '#8c6d5a', dark: '#523b30', pebble: '#9a7f6b', crack: '#2f241d', face: '#3a2d24', faceDark: '#241b15', rim: '#c4a88a', moss: '#6d6a3e' },
  moon: { base: '#6b6d70', light: '#85878a', dark: '#4b4d50', pebble: '#9a9c9f', crack: '#2b2c2e', face: '#3b3c3f', faceDark: '#242527', rim: '#c8cacd', moss: '#5c6068' },
  jungle: { base: '#3e4a34', light: '#52603f', dark: '#2a3323', pebble: '#6a7656', crack: '#1a2016', face: '#232b1d', faceDark: '#151a11', rim: '#9fb38a', moss: '#4f7a3a' },
};

// Fills a rectangle with mottled rocky ground: soft blotches, pebbles, cracks
// and dust. Deterministic per seed, so draw it once into an offscreen canvas.
export function drawGround(ctx, x, y, w, h, opts = {}) {
  const G = GROUNDS[opts.ground] || GROUNDS.rust;
  const R = rng(opts.seed || 1);
  const px = opts.unit || 16; // about one game tile
  const c = ctx;
  c.save(); c.beginPath(); c.rect(x, y, w, h); c.clip();
  c.fillStyle = G.base; c.fillRect(x, y, w, h);
  const area = (w * h) / (px * px);
  // large soft blotches
  for (let i = 0; i < area * 0.5; i++) {
    const bx = x + R() * w, by = y + R() * h, r = px * (1 + R() * 3);
    const g = c.createRadialGradient(bx, by, 0, bx, by, r);
    const col = R() < 0.5 ? G.light : G.dark;
    g.addColorStop(0, alpha(col, 0.35)); g.addColorStop(1, alpha(col, 0));
    c.fillStyle = g; c.fillRect(bx - r, by - r, r * 2, r * 2);
  }
  // cracks
  c.lineCap = 'round';
  for (let i = 0; i < area * 0.08; i++) {
    let cx = x + R() * w, cy = y + R() * h, a = R() * TAU;
    c.beginPath(); c.moveTo(cx, cy);
    for (let s = 0; s < 5; s++) { a += (R() - 0.5) * 1.2; cx += Math.cos(a) * px * 0.4; cy += Math.sin(a) * px * 0.4; c.lineTo(cx, cy); }
    c.strokeStyle = alpha(G.crack, 0.45); c.lineWidth = Math.max(0.7, px * 0.05); c.stroke();
    c.save(); c.translate(-0.8, -0.8); c.strokeStyle = alpha(G.rim, 0.12); c.lineWidth = Math.max(0.5, px * 0.03); c.stroke(); c.restore();
  }
  // pebbles: lit top-left, shadow down-right
  for (let i = 0; i < area * 0.45; i++) {
    const bx = x + R() * w, by = y + R() * h, r = px * (0.03 + R() ** 3 * 0.22);
    c.fillStyle = 'rgba(0,0,0,0.3)'; ell(c, bx + r * 0.5, by + r * 0.6, r, r * 0.8); c.fill();
    const g = c.createRadialGradient(bx - r * 0.4, by - r * 0.4, 0, bx, by, r);
    g.addColorStop(0, light(G.pebble, 0.2)); g.addColorStop(1, dark(G.pebble, 0.3));
    c.fillStyle = g; ell(c, bx, by, r, r * 0.8, R() * 3); c.fill();
  }
  // dust speckle
  for (let i = 0; i < area * 6; i++) {
    c.fillStyle = R() < 0.5 ? 'rgba(255,240,220,0.06)' : 'rgba(0,0,0,0.08)';
    c.fillRect(x + R() * w, y + R() * h, 1, 1);
  }
  // sparse alien scrub
  for (let i = 0; i < area * 0.05; i++) drawScrub(c, x + R() * w, y + R() * h, px * (0.5 + R() * 0.5), { seed: (R() * 1e6) | 0, ground: opts.ground });
  c.restore();
}

// A raised plateau (high ground): pts is the outline polygon (screen px),
// height in px. Draws the cast shadow, the cliff face on the south side and the
// lit top with a rim highlight on north-facing edges.
export function drawPlateau(ctx, pts, opts = {}) {
  const G = GROUNDS[opts.ground] || GROUNDS.rust;
  const h = opts.height ?? 14;
  const R = rng(opts.seed || 3);
  const c = ctx;
  // jitter the outline a little so ledges look natural
  const ring = [];
  for (let i = 0; i < pts.length; i++) {
    const a = pts[i], b = pts[(i + 1) % pts.length];
    const n = Math.max(1, Math.round(Math.hypot(b[0] - a[0], b[1] - a[1]) / (h * 0.9)));
    for (let k = 0; k < n; k++) { const q = k / n; ring.push([lerp(a[0], b[0], q) + (R() - 0.5) * h * 0.35, lerp(a[1], b[1], q) + (R() - 0.5) * h * 0.35]); }
  }
  // cast shadow down-right
  c.save(); c.translate(h * 0.55, h * 0.95); smooth(c, ring); c.fillStyle = 'rgba(0,0,0,0.32)'; c.filter = `blur(${Math.max(1, h * 0.25)}px)`; c.fill(); c.restore();
  c.filter = 'none';
  // cliff face: the outline dropped by h, joined to the top
  c.save(); c.translate(0, h); smooth(c, ring);
  const fg = c.createLinearGradient(0, -h, 0, h * 0.4);
  fg.addColorStop(0, G.face); fg.addColorStop(1, G.faceDark);
  c.fillStyle = fg; c.fill(); c.restore();
  // fill the band between top and face
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    if (b[0] - a[0] <= 0 && Math.abs(b[1] - a[1]) < Math.abs(b[0] - a[0])) continue;
    poly(c, [a, b, [b[0], b[1] + h], [a[0], a[1] + h]]); c.fillStyle = G.face; c.fill();
  }
  // vertical strata on the face
  c.save(); c.translate(0, h); smooth(c, ring); c.restore();
  c.save();
  const faceClip = () => { c.beginPath(); for (let i = 0; i < ring.length; i++) { const a = ring[i], b = ring[(i + 1) % ring.length]; c.moveTo(a[0], a[1]); c.lineTo(b[0], b[1]); c.lineTo(b[0], b[1] + h); c.lineTo(a[0], a[1] + h); c.closePath(); } };
  faceClip(); c.clip();
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i];
    for (let k = 0; k < 2; k++) { const x = a[0] + R() * h * 0.8; c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1; c.beginPath(); c.moveTo(x, a[1] + h * 0.1); c.lineTo(x + (R() - 0.5) * 3, a[1] + h * (0.6 + R() * 0.5)); c.stroke(); }
    c.fillStyle = alpha(G.rim, 0.07); c.fillRect(a[0], a[1] + h * 0.25, h * 0.6, 1);
  }
  c.restore();
  // top surface
  smooth(c, ring);
  const bb = ring.reduce((m, p) => [Math.min(m[0], p[0]), Math.min(m[1], p[1]), Math.max(m[2], p[0]), Math.max(m[3], p[1])], [1e9, 1e9, -1e9, -1e9]);
  const tg = c.createLinearGradient(bb[0], bb[1], bb[2], bb[3]);
  tg.addColorStop(0, light(G.base, 0.12)); tg.addColorStop(1, G.base);
  c.fillStyle = tg; c.fill();
  if (opts.textured !== false) {
    c.save(); smooth(c, ring); c.clip();
    drawGround(c, bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1], { ground: opts.ground, seed: (opts.seed || 3) + 101, unit: opts.unit });
    c.fillStyle = 'rgba(255,240,220,0.05)'; c.fillRect(bb[0], bb[1], bb[2] - bb[0], bb[3] - bb[1]);
    c.restore();
  }
  // edge: dark lip all round, light rim on edges facing the light (north / west)
  smooth(c, ring); c.strokeStyle = 'rgba(15,10,8,0.6)'; c.lineWidth = 1.4; c.stroke();
  for (let i = 0; i < ring.length; i++) {
    const a = ring[i], b = ring[(i + 1) % ring.length];
    const nx = (b[1] - a[1]), ny = -(b[0] - a[0]); // outward normal for clockwise rings
    const lit = (nx * -0.62 + ny * -0.78) / (Math.hypot(nx, ny) || 1);
    if (lit > 0.2) { c.strokeStyle = alpha(G.rim, 0.45 * lit); c.lineWidth = 1.6; c.beginPath(); c.moveTo(a[0], a[1] + 1); c.lineTo(b[0], b[1] + 1); c.stroke(); }
  }
}

// A boulder. size = footprint in px.
export function drawRock(ctx, x, y, size, opts = {}) {
  const G = GROUNDS[opts.ground] || GROUNDS.rust;
  const R = rng(opts.seed || 1);
  const c = ctx;
  c.save(); c.translate(x, y); c.scale(size / 72, size / 72);
  const P = painter(c, lightFor(0), size / 72, 'rgba(15,10,8,0.8)');
  const pts = []; const n = 7 + ((R() * 3) | 0);
  for (let k = 0; k < n; k++) { const a = (k / n) * TAU; const d = 26 + R() * 10; pts.push([Math.cos(a) * d, Math.sin(a) * d * 0.85]); }
  blob(c, 8, 10, 38, 32, 0.5);
  P.part(() => poly(c, pts), mix(G.pebble, G.base, 0.4), 0, 0, 34, { rimW: 1.6, gloss: 0.2 });
  // facets
  for (let k = 0; k < n; k += 2) {
    const a = pts[k], b = pts[(k + 1) % n];
    const m = [(a[0] + b[0]) * 0.3, (a[1] + b[1]) * 0.3];
    const lit = ((a[0] + b[0]) * -0.62 + (a[1] + b[1]) * -0.78) > 0;
    poly(c, [a, b, m]); c.fillStyle = lit ? 'rgba(255,240,220,0.12)' : 'rgba(0,0,0,0.18)'; c.fill();
  }
  if (P.hi) for (let k = 0; k < 2; k++) P.line([[(R() - 0.5) * 30, (R() - 0.5) * 20], [(R() - 0.5) * 30, (R() - 0.5) * 20]], 'rgba(0,0,0,0.3)', 1);
  c.restore();
}

// Hive creep: goo spreading round nests and bug-held ground. Glowing veins pulse.
export function drawCreep(ctx, x, y, size, opts = {}) {
  const R = rng(opts.seed || 1);
  const t = opts.t || 0;
  const glow = opts.glow || '#9dff3c', goo = opts.goo || '#2a3b12';
  const c = ctx;
  c.save(); c.translate(x, y); c.scale(size / 72, size / 72);
  const pts = []; for (let k = 0; k < 16; k++) { const a = (k / 16) * TAU; pts.push([Math.cos(a) * (24 + R() * 14), Math.sin(a) * (22 + R() * 14)]); }
  smooth(c, pts); c.fillStyle = alpha(goo, 0.75); c.fill();
  smooth(c, pts.map(([a, b]) => [a * 0.75, b * 0.75])); c.fillStyle = alpha(dark(goo, 0.3), 0.6); c.fill();
  // veins
  c.lineCap = 'round';
  for (let k = 0; k < 6; k++) {
    let a = R() * TAU, px = 0, py = 0;
    c.beginPath(); c.moveTo(0, 0);
    for (let s = 0; s < 5; s++) { a += (R() - 0.5) * 0.9; px += Math.cos(a) * 6; py += Math.sin(a) * 6; c.lineTo(px, py); }
    const p = 0.35 + 0.25 * Math.sin(t * 2 + k);
    c.strokeStyle = alpha(glow, p * 0.4); c.lineWidth = 2.4; c.stroke();
    c.strokeStyle = alpha(glow, p); c.lineWidth = 0.8; c.stroke();
  }
  // wet highlights and egg pods
  for (let k = 0; k < 6; k++) { const a = R() * TAU, d = R() * 24; c.fillStyle = 'rgba(255,255,230,0.12)'; ell(c, Math.cos(a) * d, Math.sin(a) * d, 2 + R() * 2, 0.8, a); c.fill(); }
  for (let k = 0; k < 3; k++) {
    const a = R() * TAU, d = 10 + R() * 14, ex = Math.cos(a) * d, ey = Math.sin(a) * d;
    const g = c.createRadialGradient(ex - 1, ey - 1, 0, ex, ey, 3.5); g.addColorStop(0, light(glow, 0.3)); g.addColorStop(1, dark(goo, 0.2));
    c.fillStyle = g; ell(c, ex, ey, 3.5, 3); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 0.6; c.stroke();
  }
  c.restore();
}

// Blast crater from a support call or a fuel tank.
export function drawCrater(ctx, x, y, size, opts = {}) {
  const G = GROUNDS[opts.ground] || GROUNDS.rust;
  const R = rng(opts.seed || 1);
  const c = ctx;
  c.save(); c.translate(x, y); c.scale(size / 72, size / 72);
  const pts = []; for (let k = 0; k < 12; k++) { const a = (k / 12) * TAU; pts.push([Math.cos(a) * (28 + R() * 6), Math.sin(a) * (26 + R() * 6)]); }
  // ejecta
  for (let k = 0; k < 18; k++) { const a = R() * TAU, d = 30 + R() * 10; c.fillStyle = alpha(G.dark, 0.5); ell(c, Math.cos(a) * d, Math.sin(a) * d, 1.5 + R() * 3, 1 + R() * 2, a); c.fill(); }
  smooth(c, pts); c.fillStyle = alpha(G.light, 0.6); c.fill(); // raised rim
  smooth(c, pts.map(([a, b]) => [a * 0.82, b * 0.82]));
  const g = c.createRadialGradient(-6, -8, 2, 0, 0, 26);
  g.addColorStop(0, G.dark); g.addColorStop(0.7, dark(G.dark, 0.3)); g.addColorStop(1, alpha(G.base, 1));
  c.fillStyle = g; c.fill();
  // scorch
  const s = c.createRadialGradient(0, 0, 0, 0, 0, 36); s.addColorStop(0, 'rgba(10,8,6,0.5)'); s.addColorStop(1, 'rgba(10,8,6,0)');
  c.fillStyle = s; c.beginPath(); c.arc(0, 0, 36, 0, TAU); c.fill();
  // lit inner wall on the far (south-east) side
  c.save(); smooth(c, pts.map(([a, b]) => [a * 0.82, b * 0.82])); c.clip();
  c.strokeStyle = alpha(G.rim, 0.25); c.lineWidth = 3; c.beginPath(); c.arc(0, 0, 21, 0.1, 1.6); c.stroke(); c.restore();
  c.restore();
}

// Small alien plant tufts on the ground.
export function drawScrub(ctx, x, y, size, opts = {}) {
  const G = GROUNDS[opts.ground] || GROUNDS.rust;
  const R = rng(opts.seed || 1);
  const c = ctx;
  c.save(); c.translate(x, y);
  const n = 4 + ((R() * 4) | 0);
  for (let k = 0; k < n; k++) {
    const a = (k / n) * TAU + R() * 0.5, l = size * (0.3 + R() * 0.3);
    c.strokeStyle = 'rgba(0,0,0,0.25)'; c.lineWidth = Math.max(0.8, size * 0.06); c.lineCap = 'round';
    c.beginPath(); c.moveTo(1, 1); c.quadraticCurveTo(Math.cos(a) * l * 0.5 + 1, Math.sin(a) * l * 0.5 + 1, Math.cos(a) * l + 2, Math.sin(a) * l + 2); c.stroke();
    c.strokeStyle = mix(G.moss, '#ffffff', R() * 0.15); c.lineWidth = Math.max(0.6, size * 0.05);
    c.beginPath(); c.moveTo(0, 0); c.quadraticCurveTo(Math.cos(a + 0.3) * l * 0.5, Math.sin(a + 0.3) * l * 0.5, Math.cos(a) * l, Math.sin(a) * l); c.stroke();
  }
  c.restore();
}

// The game's device and objective ids mapped to art kinds.
export const GAME_STRUCTURE_ART = {
  turret: 'sentry', heavy_sentry: 'heavy_sentry', barricade: 'barricade', mine: 'mine', tar: 'tar',
  terminal: 'terminal', base: 'hq', uplink: 'uplink', sample: 'sample', extract: 'extraction', tank: 'tank', wall: 'wall',
};
