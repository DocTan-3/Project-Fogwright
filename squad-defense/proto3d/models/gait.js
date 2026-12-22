// Feet that stay where they are put. A planted foot is fixed to the ground: as the body moves or turns it slides back in
// body space by exactly that much. It is lifted only to take a step, and the step lands where the body will need it.
// Shared by the soldier (2 feet) and the bugs (4 or 6). Pure maths, so it can be tested without a renderer.
export const smooth = (t) => { t = Math.min(1, Math.max(0, t)); return t * t * (3 - 2 * t); };
export const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));

// feet: [{ offset }] with offset = place in the cycle, 0..1. Two feet of one half-cycle never lift with the other half
// while standing, so there is always support.
export function createGait(offsets) {
  const feet = offsets.map((offset) => ({ offset, x: 0, z: 0, yaw: 0, swing: false, u: 0, dur: 0.2, x0: 0, z0: 0, yaw0: 0, q: 0, late: false, armed: true, rx: 0, rz: 0, ryaw: 0, set: false }));
  const g = { feet, phase: 0, moving: false, ox: 0, oz: 0, brake: 0 };
  const spot = { x: 0, z: 0 }, frac = (p) => ((p % 1) + 1) % 1;
  // vx, vz: smoothed velocity that shapes the steps. gx, gz: the exact speed over the ground, which moves planted feet.
  // support: never lift a foot while the other half-cycle is in the air (insects; a running soldier does leave the ground).
  // place(i, spot) may move a landing spot, e.g. to keep the feet from crossing.
  // rest(i, foot) writes foot.rx, foot.rz, foot.ryaw: where the foot belongs under a still body.
  g.update = (dt, { vx, vz, gx = vx, gz = vz, yawRate = 0, stride, duty, lead = 0.5, idleStep = 0.22, idleReach = 0.14, idleYaw = 0.5, limit = 0.8, support = false, place = null }, rest) => {
    const sp = Math.hypot(vx, vz), was = g.moving; g.moving = sp > (was ? 0.18 : 0.3);
    const T = stride / Math.max(0.3, sp), tSt = duty * T, dx = sp > 1e-4 ? vx / sp : 0, dz = sp > 1e-4 ? vz / sp : 0, da = yawRate * dt, c = Math.cos(da), n = Math.sin(da);
    feet.forEach((f, i) => rest(i, f));
    // setting off, or turning sharply to a new direction: go with the foot that trails furthest behind
    const swerve = g.moving && was && feet.length === 2 && dx * g.ox + dz * g.oz < 0.35; if (g.moving && (!was || swerve || dx * g.ox + dz * g.oz > 0.9)) { g.ox = dx; g.oz = dz; }
    g.brake = swerve ? 0.4 : Math.max(0, g.brake - dt); // just after a sharp switch, one foot is always down
    if (g.moving && (!was || swerve)) {
      let best = 0, bd = Infinity; feet.forEach((f, i) => { if (swerve && f.swing) return; const d = (f.x - f.rx) * dx + (f.z - f.rz) * dz; if (d < bd - 1e-6) { bd = d; best = i; } });
      g.phase = duty - 1e-3 - feet[best].offset; for (const f of feet) f.armed = true;
    }
    if (g.moving) g.phase = frac(g.phase + (dt * sp) / stride);
    const drift = (o, a, b) => { const x = o[a] - gx * dt, z = o[b] - gz * dt; o[a] = x * c - z * n; o[b] = x * n + z * c; };
    for (let i = 0; i < feet.length; i++) {
      const f = feet[i]; if (!f.set) { f.x = f.rx; f.z = f.rz; f.yaw = f.ryaw; f.set = true; continue; }
      drift(f, 'x', 'z'); f.yaw -= da; const p = frac(g.phase + f.offset), err = Math.hypot(f.x - f.rx, f.z - f.rz);
      if (err > limit * 2.2) { f.x = f.rx; f.z = f.rz; f.yaw = f.ryaw; f.swing = false; continue; } // moved by the game, not by walking
      if (g.moving && p < duty) f.armed = true;
      if (!f.swing) {
        f.q = g.moving ? Math.min(1, f.q + dt / tSt) : Math.max(0, f.q - dt * 5);
        // two legs: the next foot lifts only when the other is nearly down, so the body never hangs in the air
        const ready = feet.length > 2 || feet.every((o) => o === f || !o.swing || (o.u > 0.7 && g.brake === 0));
        const free = feet.every((o) => !o.swing || Math.abs(frac(o.offset - f.offset + 0.25) - 0.25) < 0.2);
        const due = g.moving ? (p >= duty && f.armed && ready && (!support || free)) || (err > limit && free) : (err > idleReach || Math.abs(wrap(f.yaw - f.ryaw)) > idleYaw) && free;
        f.late = g.moving && !due && p >= duty && f.armed;
        if (due) { f.late = false; f.swing = true; f.armed = false; f.u = 0; f.x0 = f.x; f.z0 = f.z; f.yaw0 = f.yaw; f.q0 = f.q; f.idle = !g.moving; }
      }
      if (f.swing) {
        f.dur = g.moving ? Math.min(0.5, (1 - duty) * T) / (feet.length === 2 && feet.some((o) => o.late) ? 1.8 : 1) : idleStep / (1 + Math.abs(yawRate) * 0.3); f.u = Math.min(1, f.u + dt / f.dur);
        if (f.u > dt / f.dur) { drift(f, 'x0', 'z0'); f.yaw0 -= da; }
        // the landing spot is a point on the ground: under the body when it gets there, plus half a stance ahead
        const left = (1 - f.u) * f.dur, ahead = g.moving ? tSt * lead + left : 0, a = Math.max(-0.7, Math.min(0.7, yawRate * ((g.moving ? tSt * 0.5 : f.dur * 0.5) + left))), ca = Math.cos(a), sa = Math.sin(a);
        spot.x = f.rx * ca + f.rz * sa + vx * ahead; spot.z = -f.rx * sa + f.rz * ca + vz * ahead; if (place) place(i, spot); const lx = spot.x, lz = spot.z, k = smooth(f.u);
        f.x = f.x0 + (lx - f.x0) * k; f.z = f.z0 + (lz - f.z0) * k; f.yaw = f.yaw0 + wrap(f.ryaw + a - f.yaw0) * k;
        if (f.u >= 1) { f.swing = false; f.q = 0; }
      }
    }
    return g;
  };
  g.reset = () => { for (const f of feet) { f.set = false; f.swing = false; f.q = 0; f.armed = true; } g.moving = false; };
  return g;
}
