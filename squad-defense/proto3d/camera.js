// Over-the-shoulder camera. The math is pure (testable in node); the game feeds it a `blocked(x, y, z)` test
// built from the terrain and the map's solids.
export const CAMERA = {
  hip: { back: 2.6, side: 0.55, up: 1.65, fov: 65 },
  aim: { back: 1.5, side: 0.55, up: 1.65, fov: 48 },
  wide: { back: 0.75, up: 0.3 }, // added with a melee weapon out, so the whole swing is in view
  pitchMin: (-60 * Math.PI) / 180,
  pitchMax: (55 * Math.PI) / 180,
  clear: 0.22, // room kept around the lens
  aimRate: 11, pullRate: 28, easeRate: 4.5,
  fadeNear: 0.55, fadeFar: 1.25, // soldier fades as the lens gets this close to the head
};

export const clampPitch = (p) => Math.min(CAMERA.pitchMax, Math.max(CAMERA.pitchMin, p));

// yaw 0 looks along +z (sim +y). Seen from behind, "right" is -x at yaw 0.
export function basis(yaw, pitch = 0) {
  const s = Math.sin(yaw), c = Math.cos(yaw), cp = Math.cos(pitch);
  return { fx: s * cp, fy: Math.sin(pitch), fz: c * cp, flatX: s, flatZ: c, rightX: -c, rightZ: s };
}

// Fraction (0..1) of the way from a to b that is free. Never returns a blocked point (except the start).
export function freeFraction(ax, ay, az, bx, by, bz, blocked, r = CAMERA.clear) {
  const len = Math.hypot(bx - ax, by - ay, bz - az);
  if (len < 1e-6) return 1;
  const n = Math.ceil(len / 0.08);
  let ok = 0;
  for (let i = 1; i <= n; i++) {
    const t = i / n, x = ax + (bx - ax) * t, y = ay + (by - ay) * t, z = az + (bz - az) * t;
    if (blocked(x, y, z) || blocked(x + r, y, z) || blocked(x - r, y, z) || blocked(x, y, z + r) || blocked(x, y, z - r) || blocked(x, y - r, z)) break;
    ok = t;
  }
  return ok;
}

export function createRig() {
  return { yaw: 0, pitch: -0.08, side: 1, sideNow: 1, aim: 0, k: 1, shoulderK: 1, kick: 0, wide: 0, wideTo: 0, fov: CAMERA.hip.fov, x: 0, y: 0, z: 0, headDist: 3 };
}

// Move the rig for one frame. feet = the soldier's position. Writes rig.x/y/z/fov and returns the rig.
export function updateRig(rig, feet, aiming, dt, blocked) {
  const lerp = (a, b, t) => a + (b - a) * t, step = (rate) => (dt <= 0 ? 1 : 1 - Math.exp(-rate * dt));
  rig.aim = lerp(rig.aim, aiming ? 1 : 0, step(CAMERA.aimRate));
  rig.sideNow = lerp(rig.sideNow, rig.side, step(CAMERA.aimRate));
  rig.wide = lerp(rig.wide, rig.wideTo, step(6));
  rig.kick *= Math.exp(-14 * Math.max(0, dt));
  const H = CAMERA.hip, A = CAMERA.aim, a = rig.aim;
  const back = lerp(H.back, A.back, a) + CAMERA.wide.back * rig.wide, side = lerp(H.side, A.side, a) * rig.sideNow, up = lerp(H.up, A.up, a) + CAMERA.wide.up * rig.wide;
  rig.fov = lerp(H.fov, A.fov, a);
  const b = basis(rig.yaw, rig.pitch + rig.kick);
  const hx = feet.x, hy = feet.y + up, hz = feet.z;
  // 1. out to the shoulder
  let sk = freeFraction(hx, hy, hz, hx + b.rightX * side, hy, hz + b.rightZ * side, blocked);
  rig.shoulderK = sk < rig.shoulderK ? sk : lerp(rig.shoulderK, sk, step(CAMERA.easeRate));
  const sx = hx + b.rightX * side * rig.shoulderK, sz = hz + b.rightZ * side * rig.shoulderK;
  // 2. back from the shoulder: pull in fast, ease out slowly, and never end up inside anything
  const want = freeFraction(sx, hy, sz, sx - b.fx * back, hy - b.fy * back, sz - b.fz * back, blocked);
  rig.k = lerp(rig.k, want, step(want < rig.k ? CAMERA.pullRate : CAMERA.easeRate));
  if (rig.k > want && blocked(sx - b.fx * back * rig.k, hy - b.fy * back * rig.k, sz - b.fz * back * rig.k)) rig.k = want;
  if (rig.k > want + 0.12) rig.k = want + 0.12;
  if (rig.k > want && blocked(sx - b.fx * back * rig.k, hy - b.fy * back * rig.k - 0.1, sz - b.fz * back * rig.k)) rig.k = want;
  rig.x = sx - b.fx * back * rig.k; rig.y = hy - b.fy * back * rig.k; rig.z = sz - b.fz * back * rig.k;
  rig.headDist = Math.hypot(rig.x - hx, rig.y - hy, rig.z - hz);
  return rig;
}

export const soldierOpacity = (headDist) => Math.min(1, Math.max(0.15, (headDist - CAMERA.fadeNear) / (CAMERA.fadeFar - CAMERA.fadeNear)));

// Ray against an upright cylinder standing on y0: distance along the unit ray, or null.
export function rayCylinder(ox, oy, oz, dx, dy, dz, cx, y0, cz, r, h) {
  const fx = ox - cx, fz = oz - cz, a = dx * dx + dz * dz;
  let t0 = 0, t1 = Infinity;
  if (a > 1e-9) {
    const b = fx * dx + fz * dz, c = fx * fx + fz * fz - r * r, disc = b * b - a * c;
    if (disc < 0) return null;
    const q = Math.sqrt(disc);
    t0 = Math.max(t0, (-b - q) / a); t1 = Math.min(t1, (-b + q) / a);
  } else if (fx * fx + fz * fz > r * r) return null;
  if (Math.abs(dy) > 1e-9) {
    const u = (y0 - oy) / dy, v = (y0 + h - oy) / dy;
    t0 = Math.max(t0, Math.min(u, v)); t1 = Math.min(t1, Math.max(u, v));
  } else if (oy < y0 || oy > y0 + h) return null;
  return t0 <= t1 ? t0 : null;
}

// First blocked distance along a unit ray (for walls and props), or null.
export function marchRay(ox, oy, oz, dx, dy, dz, max, blocked, step = 0.2) {
  for (let t = step; t <= max; t += step) {
    if (!blocked(ox + dx * t, oy + dy * t, oz + dz * t)) continue;
    let a = t - step, b = t;
    for (let k = 0; k < 6; k++) { const m = (a + b) / 2; if (blocked(ox + dx * m, oy + dy * m, oz + dz * m)) b = m; else a = m; }
    return b;
  }
  return null;
}
