// The first armour sets: light (padded and wool), medium (studded leather and mail), heavy (plate).
// Each piece says which body regions it covers and hides, how far it stands off the skin at
// each spot (in metres), and which painted material each spot uses.
import { HC, RG } from './body.js';
import { KIND as K } from './paint.js';

export const SLOTS = ['helmet', 'chest', 'gloves', 'legs', 'boots'];
export const TIERS = ['light', 'medium', 'heavy'];

// ---- helpers --------------------------------------------------------------------------------
const code = (i, B) => B.code[i];
const is = (i, B, ...c) => c.includes(B.code[i]);
const t = (i, B) => B.t[i];
const P = (i, B) => [B.m[i * 3], B.m[i * 3 + 1], B.m[i * 3 + 2]];
const N = (i, B) => [B.normal[i * 3], B.normal[i * 3 + 1], B.normal[i * 3 + 2]];
function dist(i, B, j) { const p = P(i, B), q = B.jm[j]; return Math.hypot(p[0] - q.x, p[1] - q.y, p[2] - q.z); }
const near = (i, B, jl, jr) => Math.min(dist(i, B, jl), dist(i, B, jr));
// Outward from the body's centre line (left/right), so inner thighs and armpits stay slim.
const outward = (i, B) => N(i, B)[0] * Math.sign(P(i, B)[0] || 1);
const front = (i, B) => N(i, B)[2];
const step = (x, a, b) => { const k = Math.min(1, Math.max(0, (x - a) / (b - a))); return k * k * (3 - 2 * k); };
const bump = (d, r, soft = 0.012) => 1 - step(d, r - soft, r);
const SHOULDER = [8, 32], ELBOW = [9, 33], KNEE = [56, 61], NECK = 5;

// Coverage builders.
const arms = (i, B, upTo) => is(i, B, HC.UPPERARM, HC.FORE_UP) || (code(i, B) === HC.FORE_LO && t(i, B) < upTo);
const skirt = (i, B, len) => code(i, B) === HC.HIPS || (code(i, B) === HC.THIGH && t(i, B) < len);
const trousers = (i, B, upTo) => is(i, B, HC.HIPS, HC.THIGH) || (B.region[i] === RG.CALF && t(i, B) < upTo);
const bootsCover = (i, B, from) => code(i, B) === HC.FOOT || (B.region[i] === RG.CALF && t(i, B) > from);
const gloveCover = (i, B, from, fingers) => is(i, B, HC.HAND) || (fingers && code(i, B) === HC.FINGERS) || (B.region[i] === RG.FOREARM && t(i, B) > from);
// (unused for now: a shoulder cape cut by distance gives a jagged edge)
const mantle = (i, B, r) => code(i, B) === HC.TORSO && dist(i, B, NECK) < r && P(i, B)[1] > B.jm[NECK].y - 0.12;


// Cut fields: positive where the piece covers. Each one is smooth where its zero line runs, so the
// shell is sliced straight there (round a limb at a fixed point, round the neck, a level waist).
const RGN = (i, B) => B.region[i];
const along = (i, B, at) => (t(i, B) - at) * B.len[i];
const chestField = (sleeve, skirtLen) => (i, B) => {
  const r = RGN(i, B);
  if (r === RG.TORSO || r === RG.NECK) return B.cd[i] - 0.93 * B.collarR;
  if (r === RG.UPPERARM || r === RG.HIPS) return 1;
  if (r === RG.FOREARM) return -along(i, B, sleeve);
  if (r === RG.THIGH) return -along(i, B, skirtLen);
  return -1;
};
const legsField = (bottom) => (i, B) => {
  const r = RGN(i, B);
  if (r === RG.TORSO || r === RG.HIPS) return B.beltY * B.unit + 0.02 - P(i, B)[1];
  if (r === RG.THIGH) return 1;
  if (r === RG.CALF) return -along(i, B, bottom);
  return -1;
};
const bootsField = (top) => (i, B) => (RGN(i, B) === RG.FOOT ? 1 : RGN(i, B) === RG.CALF ? along(i, B, top) : -1);
const gloveField = (from) => (i, B) => (RGN(i, B) === RG.HAND ? 1 : RGN(i, B) === RG.FOREARM ? along(i, B, from) : -1);
// Open helmets leave an oval for the face (or anything in front of the face plane outside it).
function faceOpen(i, B) {
  const p = P(i, B), cy = (B.chinY + B.browY) / 2 - 0.006, ry = (B.browY - B.chinY) / 2 * 0.9, rx = 0.36 * B.headS.x;
  const e = ((p[0] - B.headC.x) / rx) ** 2 + ((p[1] - cy) / ry) ** 2 - 1;
  return Math.max(e * 0.03, (B.faceZ + 0.01 - p[2]) * 2);
}
const helmField = (open) => (i, B) => {
  const r = RGN(i, B);
  if (r === RG.HEAD) return open ? faceOpen(i, B) : 1;
  if (r === RG.NECK || r === RG.TORSO) return 1.04 * B.neckR - B.cd[i];
  return -1;
};
// Two materials meeting on a straight line: [field, kind where positive, kind where negative].
const wristSeam = (i, B, hand, cuff) => [RGN(i, B) === RG.HAND ? 1 : RGN(i, B) === RG.FOREARM ? along(i, B, 0.93) : -1, hand, cuff];
const ankleSeam = (i, B, foot, leg) => [RGN(i, B) === RG.FOOT ? 1 : RGN(i, B) === RG.CALF ? along(i, B, 0.93) : -1, foot, leg];

const PALETTE = {
  light: { cloth: '#5e5646', leather: '#3e2c1e', trim: '#2a2018', metal: '#4c4a46', stud: '#6e6248' },
  medium: { cloth: '#3a362e', leather: '#3e2a1c', trim: '#1e1610', metal: '#4a4946', stud: '#6a604c' },
  heavy: { cloth: '#2e2c28', leather: '#30221a', trim: '#1a130e', metal: '#4c4c49', stud: '#806c4c' },
};

// ---- pieces ---------------------------------------------------------------------------------
export const PIECES = {
  light: {
    helmet: { name: 'Wool hood', open: true, tint: { cloth: '#3e4238', trim: '#22241e' }, smooth: 25, hides: [HC.SKULL, HC.NECK], hideHair: true, rim: 0.004,
      field: helmField(true),
      offset: (i, B) => {
        // Loose hood: deep at the crown and the back, a fold hanging behind the neck; close at the throat.
        const y = P(i, B)[1];
        return 0.008 + 0.014 * step(y, B.chinY - 0.03, B.browY) + 0.02 * step(y, B.browY - 0.02, B.browY + 0.08) + 0.03 * step(-front(i, B), -0.1, 0.8) * step(y, B.jm[NECK].y - 0.04, B.browY);
      },
      kind: () => K.CLOTH },
    chest: { name: 'Padded gambeson', tint: { cloth: '#625a48' }, smooth: 3, hides: [HC.TORSO, HC.UPPERARM, HC.FORE_UP], rim: 0.004,
      field: chestField(0.62, 0.34),
      offset: (i, B) => {
        const c = code(i, B);
        if (c === HC.TORSO) return 0.016;
        if (c === HC.HIPS) return 0.018;
        if (c === HC.THIGH) return 0.016 + 0.03 * step(t(i, B), 0, 0.34) * step(outward(i, B) + front(i, B) * 0.5, -0.3, 0.3);
        return 0.01;
      },
      kind: () => K.QUILT },
    gloves: { name: 'Hand wraps', hides: [HC.HAND, HC.FINGERS, HC.FORE_LO], rim: 0.002,
      field: gloveField(0.42),
      offset: (i, B) => code(i, B) === HC.FINGERS ? 0.0025 : code(i, B) === HC.HAND ? 0.004 : 0.007,
      kind: (i, B) => wristSeam(i, B, K.LEATHER, K.WRAP) },
    legs: { name: 'Wool trousers', tint: { cloth: '#3e372e', trim: '#2a241e' }, hides: [HC.HIPS, HC.THIGH, HC.CALF_UP], rim: 0.002,
      field: legsField(0.62),
      offset: () => 0.006,
      kind: () => K.CLOTH },
    boots: { name: 'Turnshoes and leg wraps', tint: { cloth: '#5a5444' }, smooth: 80, smoothAt: (w, B) => (B.code[w] === HC.FOOT ? 1 : 0.2),  hides: [HC.FOOT, HC.CALF_LO], rim: 0.003,
      field: bootsField(0.38),
      offset: (i, B) => code(i, B) === HC.FOOT ? 0.007 : 0.009,
      kind: (i, B) => ankleSeam(i, B, K.LEATHER, K.WRAP) },
  },
  medium: {
    helmet: { name: 'Iron cap and mail hood', open: true, smooth: 25, hides: [HC.SKULL, HC.NECK], hideHair: true, rim: 0.004, nasal: true,
      field: helmField(true),
      offset: (i, B) => { const y = P(i, B)[1]; return 0.008 + 0.006 * step(y, B.chinY - 0.03, B.chinY) + 0.01 * step(y, B.browY - 0.015, B.browY) + 0.006 * step(-front(i, B), -0.3, 0.6) * (1 - step(y, B.browY - 0.015, B.browY)); },
      kind: (i, B) => [P(i, B)[1] - (B.browY - 0.006), K.SOLID, K.MAIL] },
    chest: { name: 'Studded brigandine', smooth: 20, smoothAt: (w, B) => (B.code[w] === HC.TORSO ? 1 : 0.3), hides: [HC.TORSO, HC.UPPERARM, HC.FORE_UP], rim: 0.004,
      field: chestField(0.62, 0.3),
      offset: (i, B) => {
        const c = code(i, B);
        const pa = c !== HC.FORE_UP && c !== HC.FORE_LO ? bump(near(i, B, ...SHOULDER), 0.12, 0.006) * step(outward(i, B), -0.2, 0.2) : 0;
        if (c === HC.TORSO) return 0.02 + 0.016 * pa;
        if (c === HC.UPPERARM) return 0.009 + 0.026 * pa;
        if (c === HC.HIPS) return 0.02;
        if (c === HC.THIGH) return 0.018 + 0.022 * step(t(i, B), 0, 0.3) * step(outward(i, B) + front(i, B) * 0.5, -0.3, 0.3);
        return 0.011;
      },
      kind: (i, B) => {
        const c = code(i, B);
        const pa = bump(near(i, B, ...SHOULDER), 0.12, 0.006) * step(outward(i, B), -0.2, 0.2);
        const under = c === HC.TORSO ? K.STUDDED : (c === HC.UPPERARM || c === HC.HIPS || c === HC.THIGH) ? K.MAIL : K.LEATHER;
        return [(c === HC.TORSO || c === HC.UPPERARM) ? (pa - 0.5) * 0.05 : -1, K.STRAPPED, under];
      } },
    gloves: { name: 'Leather gloves', hides: [HC.HAND, HC.FINGERS, HC.FORE_LO], rim: 0.003,
      field: gloveField(0.42),
      offset: (i, B) => code(i, B) === HC.FINGERS ? 0.0035 : code(i, B) === HC.HAND ? 0.006 : 0.008 + 0.012 * (1 - step(t(i, B), 0.42, 0.6)),
      kind: (i, B) => wristSeam(i, B, K.LEATHER, K.STRAPPED) },
    legs: { name: 'Leather breeches, iron knee cops', hides: [HC.HIPS, HC.THIGH, HC.CALF_UP], rim: 0.003,
      field: legsField(0.62),
      offset: (i, B) => 0.008 + 0.016 * bump(near(i, B, ...KNEE), 0.07, 0.006) * step(front(i, B), -0.1, 0.3),
      kind: (i, B) => [Math.min(0.067 - near(i, B, ...KNEE), (front(i, B) + 0.1) * 0.05), K.SOLID, K.LEATHER] },
    boots: { name: 'Strapped riding boots', smooth: 80, smoothAt: (w, B) => (B.code[w] === HC.FOOT ? 1 : 0.2), hides: [HC.FOOT, HC.CALF_LO], rim: 0.004,
      field: bootsField(0.36),
      offset: (i, B) => code(i, B) === HC.FOOT ? 0.013 : 0.012 + 0.014 * (1 - step(t(i, B), 0.36, 0.5)),
      kind: (i, B) => ankleSeam(i, B, K.LEATHER, K.STRAPPED) },
  },
  heavy: {
    helmet: { name: 'Closed sallet', smooth: 40, hides: [HC.SKULL, HC.FACE, HC.NECK], hideHair: true, hideFace: true, rim: 0.004, flat: false,
      field: helmField(false),
      offset: (i, B) => {
        const c = code(i, B), p = P(i, B);
        if (c === HC.FACE) return 0.026 + 0.02 * step(Math.abs(p[0] - B.headC.x), 0.008, 0.035);
        if (c === HC.SKULL) return 0.022 + 0.01 * bump(Math.abs(p[0] - B.headC.x), 0.014, 0.006) * step(p[1], B.browY, B.browY + 0.03) + 0.018 * step(-front(i, B), 0.3, 0.9) * step(B.browY - p[1], 0.0, 0.06);
        return 0.024;
      },
      kind: (i, B) => [P(i, B)[1] - (B.chinY + 0.004), K.SOLID, K.MAIL], visor: true },
    chest: { name: 'Plate harness', smooth: 40, smoothAt: (w, B) => (B.code[w] === HC.TORSO ? 1 : 0.35), hides: [HC.TORSO, HC.UPPERARM, HC.FORE_UP], rim: 0.005,
      field: chestField(0.62, 0.42),
      offset: (i, B) => {
        const c = code(i, B), p = P(i, B);
        const pa = c !== HC.FORE_UP && c !== HC.FORE_LO ? bump(near(i, B, ...SHOULDER), 0.13, 0.008) * step(outward(i, B), -0.25, 0.15) : 0;
        if (c === HC.TORSO) {
          const breast = step(front(i, B), 0.2, 0.7) * step(p[1], B.beltY * B.unit, B.beltY * B.unit + 0.12) * step(dist(i, B, NECK), 0.1, 0.2);
          // Thinner at the collar so the chin and helm can drop onto it.
          return 0.016 + 0.008 * step(dist(i, B, NECK), 0.08, 0.16) + 0.012 * breast + 0.03 * pa;
        }
        if (c === HC.UPPERARM) return 0.013 + 0.04 * pa;
        const cou = bump(near(i, B, ...ELBOW), 0.06, 0.008);
        if (c === HC.FORE_UP || c === HC.FORE_LO) return 0.013 + 0.012 * cou;
        if (c === HC.HIPS) return 0.022;
        if (c === HC.THIGH) return 0.022 + 0.022 * step(t(i, B), 0, 0.42) * step(outward(i, B) + front(i, B) * 0.6, -0.6, 0.6);
        return 0.012;
      },
      kind: (i, B) => [(RGN(i, B) === RG.TORSO || RGN(i, B) === RG.HIPS || RGN(i, B) === RG.NECK) ? P(i, B)[1] - B.beltY * B.unit : -1, K.SOLID, K.PLATE] },
    gloves: { name: 'Gauntlets', smooth: 2, smoothAt: (w, B) => (B.code[w] === HC.FINGERS ? 0 : 1), hides: [HC.HAND, HC.FINGERS, HC.FORE_LO], rim: 0.004,
      field: gloveField(0.4),
      offset: (i, B) => code(i, B) === HC.FINGERS ? 0.004 : code(i, B) === HC.HAND ? 0.01 : 0.014 + 0.022 * (1 - step(t(i, B), 0.4, 0.62)),
      kind: () => K.PLATE },
    legs: { name: 'Cuisses and poleyns', smooth: 3, hides: [HC.HIPS, HC.THIGH, HC.CALF_UP], rim: 0.004,
      field: legsField(0.62),
      offset: (i, B) => code(i, B) === HC.HIPS ? 0.01 : 0.015 + 0.018 * bump(near(i, B, ...KNEE), 0.075, 0.008) * step(front(i, B) + outward(i, B) * 0.3, -0.2, 0.3),
      kind: (i, B) => [B.jm[55].y - 0.03 - P(i, B)[1], K.PLATE, K.MAIL] },
    boots: { name: 'Greaves and sabatons', smooth: 80, smoothAt: (w, B) => (B.code[w] === HC.FOOT ? 1 : 0.2), hides: [HC.FOOT, HC.CALF_LO], rim: 0.004,
      field: bootsField(0.36),
      offset: (i, B) => code(i, B) === HC.FOOT ? 0.016 : 0.017 + 0.01 * (1 - step(t(i, B), 0.36, 0.48)),
      kind: () => K.PLATE },
  },
};
for (const tier of TIERS) for (const slot of SLOTS) { const p = PIECES[tier][slot]; Object.assign(p, { id: `${tier}-${slot}`, slot, tier, colors: { ...PALETTE[tier], ...(p.tint || {}) } }); }

// Belt: an overlay band at the waist, always outermost there.
export const BELT = { id: 'belt', slot: 'belt', name: 'Belt', hides: [], rim: 0.002, colors: { leather: '#3a2618', trim: '#22170f', stud: '#9a8458' },
  field: (i, B) => (is(i, B, HC.TORSO, HC.HIPS) ? 0.022 - Math.abs(P(i, B)[1] - B.beltY * B.unit - 0.006) : -1),
  offset: () => 0.006, kind: () => K.LEATHER };
