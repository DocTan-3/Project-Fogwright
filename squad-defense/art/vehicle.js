// Modular ground vehicles, drawn top-down in code. A vehicle is a spec: a hull, a drive, a turret, side pylons,
// armor, utilities and a paint scheme, so parts can be swapped (and later unlocked and bought) independently.
//   drawVehicle(c, t, spec, state)   draws centered on (0,0), facing +x
//   state: { move -1..1 (scrolls tracks/wheels), steer (radians), aim (turret angle), fire (bool), hp 0..1 }
//   tracks/wheels scroll from state.dist (distance driven, px) if given, else from t x move; state.turn adds the left/right belt difference
//   VEHICLE_PARTS lists every part by slot; VEHICLES holds the stock builds; vehicleSize(spec) gives {w, h}.
import { rbox, led, glass, hazard, shade, fan } from './props.js';

export const HULLS = { light: { L: 150, W: 96, name: 'Light frame' }, medium: { L: 200, W: 124, name: 'Medium hull' }, heavy: { L: 232, W: 150, name: 'Heavy hull' } };
export const PAINTS = {
  olive: { base: '#5d6847', accent: '#e0a93a', name: 'Field olive' },
  desert: { base: '#8a7550', accent: '#2f3a4a', name: 'Desert tan' },
  steel: { base: '#5a646e', accent: '#e0a93a', name: 'Fleet steel' },
  urban: { base: '#3f464d', accent: '#cf3a2a', name: 'Urban grey' },
  rust: { base: '#7a4a32', accent: '#e4e0d4', name: 'Rust' },
};
export const VEHICLE_PARTS = {
  hull: Object.keys(HULLS), drive: ['tracks', 'wheels', 'hover'],
  turret: ['cannon', 'autocannon', 'mortar', 'rocket_rack', 'flamer', 'gunner_ring', 'none'],
  pylon: ['none', 'missile_pod', 'smoke'], armor: ['none', 'plates', 'cage', 'reactive'],
  utility: ['searchlight', 'antenna', 'winch', 'dozer', 'repair_arm', 'cargo_rack'], paint: Object.keys(PAINTS),
};
export const VEHICLES = {
  tank: { id: 'T-3', hull: 'medium', drive: 'tracks', turret: 'cannon', pylon: 'smoke', armor: 'plates', utility: ['antenna'], paint: 'olive' },
  buggy: { id: 'B-1', hull: 'light', drive: 'wheels', turret: 'gunner_ring', pylon: 'none', armor: 'cage', utility: ['searchlight'], paint: 'rust' },
  apc: { id: 'A-2', hull: 'heavy', drive: 'wheels', turret: 'autocannon', pylon: 'missile_pod', armor: 'reactive', utility: ['searchlight', 'antenna'], paint: 'steel' },
  siege: { id: 'S-4', hull: 'heavy', drive: 'tracks', turret: 'mortar', pylon: 'smoke', armor: 'plates', utility: ['cargo_rack'], paint: 'desert' },
  flame: { id: 'F-1', hull: 'medium', drive: 'wheels', turret: 'flamer', pylon: 'none', armor: 'cage', utility: ['winch'], paint: 'urban' },
  dozer: { id: 'D-6', hull: 'medium', drive: 'tracks', turret: 'rocket_rack', pylon: 'none', armor: 'reactive', utility: ['dozer', 'repair_arm'], paint: 'rust' },
};
export const vehicleSize = (spec) => { const H = HULLS[spec.hull], ext = spec.drive === 'tracks' ? 40 : spec.drive === 'hover' ? 30 : 30, front = spec.turret === 'cannon' ? 80 : spec.turret === 'autocannon' ? 50 : spec.turret === 'flamer' ? 50 : spec.turret === 'gunner_ring' ? 10 : 20; return { w: H.L + 20 + (spec.utility?.includes('dozer') ? 24 : 0) + front * (spec.turret === 'cannon' ? 0.5 : 0.3), h: H.W + ext * 2 }; };

const hash = (s) => { let h = 7; for (const ch of String(s)) h = (h * 31 + ch.charCodeAt(0)) % 100003; return h; };
const rr = (c, x, y, w, h, r) => { c.beginPath(); c.roundRect(x, y, w, h, r); };

// ---- drives -------------------------------------------------------------------------------
function driveTracks(c, t, H, st, P) {
  // Seen from above you only see the TOP RUN of each belt: a band of cleat plates with guide teeth, curving down at both ends.
  // In the hull's frame the top run moves FORWARD when the vehicle drives forward. Steering = the two belts run at different speeds.
  const base = st.dist ?? t * 60 * (st.move || 0), turn = st.turn ?? t * 60 * (st.steer || 0) * 0.6, pitch = 10, BW = 44;
  for (const s of [-1, 1]) {
    const ph = (((base + turn * -s) % pitch) + pitch) % pitch, y = s * (H.W / 2 + 10) - 22, x = -H.L / 2 - 12, w = H.L + 24;
    c.fillStyle = 'rgba(0,0,0,0.32)'; rr(c, x + 6, y + 8, w, BW, 13); c.fill();
    c.fillStyle = '#0c0f12'; rr(c, x, y, w, BW, 13); c.fill();
    c.save(); rr(c, x, y, w, BW, 13); c.clip();
    for (let px = x - pitch + ph; px < x + w + pitch; px += pitch) { // cleat plates
      const g = c.createLinearGradient(px, y, px + 7, y); g.addColorStop(0, '#6a747e'); g.addColorStop(0.45, '#4a535c'); g.addColorStop(1, '#2c333a');
      c.fillStyle = g; c.fillRect(px, y + 2, 7.5, BW - 4); c.fillStyle = 'rgba(255,255,255,0.18)'; c.fillRect(px, y + 2, 7.5, 1.5);
      c.fillStyle = '#12161a'; c.fillRect(px + 2.4, y + 5, 2.6, 2.6); c.fillRect(px + 2.4, y + BW - 8, 2.6, 2.6); // link pins
      c.fillStyle = '#7d8790'; c.fillRect(px + 2.6, y + BW / 2 - 3, 2.4, 6); // guide tooth along the centre line
    }
    const eg = c.createLinearGradient(x, 0, x + w, 0); // the belt curves away at both ends: darken and shorten the cleats there
    eg.addColorStop(0, 'rgba(0,0,0,0.75)'); eg.addColorStop(0.08, 'rgba(0,0,0,0.12)'); eg.addColorStop(0.92, 'rgba(0,0,0,0.12)'); eg.addColorStop(1, 'rgba(0,0,0,0.75)');
    c.fillStyle = eg; c.fillRect(x, y, w, BW);
    c.restore();
    c.strokeStyle = '#59636d'; c.lineWidth = 2; rr(c, x, y, w, BW, 13); c.stroke();
    // side skirt (fender) over the inner edge of the belt, painted in the hull colour
    const sk = s * (H.W / 2 + 1) - (s > 0 ? 0 : 9); c.fillStyle = shade(P.base, -0.22); rr(c, -H.L / 2 + 6, sk, H.L - 12, 9, 3); c.fill(); c.strokeStyle = 'rgba(0,0,0,0.45)'; c.lineWidth = 1.5; c.stroke();
    c.fillStyle = 'rgba(255,255,255,0.22)'; c.fillRect(-H.L / 2 + 10, sk + 1.5, H.L - 20, 1.5);
    c.fillStyle = '#14181c'; for (let i = 0; i < 6; i++) { c.beginPath(); c.arc(-H.L / 2 + 20 + i * ((H.L - 40) / 5), sk + 4.5, 1.6, 0, 7); c.fill(); }
  }
}
function driveWheels(c, t, H, st) {
  const n = H.L > 190 ? 3 : 2, off = (((t * 50 * (st.move || 0)) % 6) + 6) % 6;
  for (let k = 0; k < n; k++) for (const s of [-1, 1]) {
    const x = -H.L / 2 + 26 + (k * (H.L - 52)) / (n - 1), y = s * (H.W / 2 + 12) - 14, steer = k === n - 1 ? (st.steer || 0) : 0;
    c.save(); c.translate(x, y + 14); c.rotate(steer); c.translate(-x, -y - 14);
    c.fillStyle = 'rgba(0,0,0,0.3)'; rr(c, x - 24 + 4, y + 6, 48, 28, 8); c.fill(); c.fillStyle = '#0d1013'; rr(c, x - 24, y, 48, 28, 8); c.fill(); c.strokeStyle = '#2f373e'; c.lineWidth = 2; for (let i = 3 - off; i < 48; i += 6) { if (i < 2) continue; c.beginPath(); c.moveTo(x - 24 + i, y + 2); c.lineTo(x - 24 + i, y + 26); c.stroke(); } c.fillStyle = 'rgba(255,255,255,0.1)'; c.fillRect(x - 21, y + 2, 42, 3); c.restore();
  }
}
function driveHover(c, t, H, st) {
  for (const [sx, sy] of [[-1, -1], [1, -1], [-1, 1], [1, 1]]) { const x = sx * (H.L / 2 - 20), y = sy * (H.W / 2 + 14); c.fillStyle = `rgba(110,190,255,${0.14 + 0.1 * Math.abs(st.move || 0)})`; c.beginPath(); c.arc(x, y, 38, 0, 7); c.fill(); fan(c, x, y, 26, t * 0.9); }
}

// ---- hull body ----------------------------------------------------------------------------
function hullBody(c, t, spec, H, P, st) {
  const L = H.L, W = H.W, hp = st.hp ?? 1;
  const pts = spec.hull === 'light' ? [[-L / 2, -W / 2], [L / 2 - 16, -W / 2 + 4], [L / 2, -W / 2 + 14], [L / 2, W / 2 - 14], [L / 2 - 16, W / 2 - 4], [-L / 2, W / 2]] : [[-L / 2, -W / 2 + 6], [L / 2 - 38, -W / 2], [L / 2, -W / 2 + 24], [L / 2, W / 2 - 24], [L / 2 - 38, W / 2], [-L / 2, W / 2 - 6]];
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x + 5, y + 8) : c.moveTo(x + 5, y + 8))); c.closePath(); c.fill();
  c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); const g = c.createLinearGradient(-L / 2, -W / 2, L / 4, W / 2); g.addColorStop(0, shade(P.base, 0.22)); g.addColorStop(0.5, P.base); g.addColorStop(1, shade(P.base, -0.34)); c.fillStyle = g; c.fill(); c.lineJoin = 'round'; c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.16)'; c.lineWidth = 1.2; c.stroke();
  c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(L / 2 - 36, -W / 2 + 4); c.lineTo(L / 2 - 36, W / 2 - 4); c.moveTo(-L / 2 + 44, -W / 2 + 4); c.lineTo(-L / 2 + 44, W / 2 - 4); c.stroke();
  c.fillStyle = '#12161a'; for (let i = 0; i < 5; i++) { c.fillRect(-L / 2 + 8 + i * 7, -W / 2 + 10, 4, 22); c.fillRect(-L / 2 + 8 + i * 7, W / 2 - 32, 4, 22); } // engine grilles
  c.fillStyle = `rgba(255,150,60,${0.1 + 0.08 * Math.sin(t * 3)})`; c.fillRect(-L / 2 + 6, -W / 2 + 8, 40, W - 16);
  if (spec.hull !== 'light') { rbox(c, L / 2 - 28, -13, 22, 26, shade(P.base, -0.25), shade(P.base, 0.3), 4); glass(c, L / 2 - 22, -8, 10, 16, 3); } // driver hatch and vision block
  c.fillStyle = `rgba(255,242,176,${0.8 + 0.2 * Math.sin(t * 20)})`; c.fillRect(L / 2 - 3, -W / 2 + 8, 6, 10); c.fillRect(L / 2 - 3, W / 2 - 18, 6, 10);
  c.fillStyle = P.accent; c.fillRect(-L / 2 + 52, -W / 2 + 5, 30, 5); c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = '800 10px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(spec.id || '', -L / 2 + 66, W / 2 - 9);
  if (spec.hull === 'light') { for (const y of [-26, 8]) { c.fillStyle = '#1e1812'; rr(c, -14, y, 38, 36, 8); c.fill(); c.strokeStyle = '#8a7458'; c.lineWidth = 2; c.stroke(); c.fillStyle = '#2c241b'; rr(c, -22, y + 5, 11, 26, 5); c.fill(); c.strokeStyle = '#c9b88a'; c.lineWidth = 2.5; c.beginPath(); c.moveTo(-12, y + 6); c.lineTo(14, y + 34); c.stroke(); } }
  if (hp < 0.7) { c.strokeStyle = 'rgba(0,0,0,0.5)'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { const hx = ((hash(spec.id) + i * 37) % 100) / 100 * L - L / 2, hy = (((hash(spec.id) + i * 53) % 100) / 100 - 0.5) * W * 0.8; c.beginPath(); c.moveTo(hx, hy); c.lineTo(hx + 10, hy + 6); c.lineTo(hx + 6, hy + 14); c.stroke(); c.fillStyle = 'rgba(0,0,0,0.22)'; c.beginPath(); c.arc(hx, hy, 9, 0, 7); c.fill(); } }
}

// ---- armor, pylons, utilities ---------------------------------------------------------
function armorLayer(c, t, spec, H, P) {
  const L = H.L, W = H.W;
  if (spec.armor === 'plates') { for (const s of [-1, 1]) { rbox(c, -L / 2 + 18, s * (W / 2 - 2) - (s < 0 ? 2 : -2) - 5, L - 36, 8, shade(P.base, -0.12), shade(P.base, 0.3), 2); } rbox(c, L / 2 - 14, -W / 2 + 22, 12, W - 44, shade(P.base, -0.05), shade(P.base, 0.3), 3); }
  else if (spec.armor === 'cage') { c.strokeStyle = 'rgba(190,200,210,0.75)'; c.lineWidth = 2; for (const s of [-1, 1]) for (let x = -L / 2 + 20; x < L / 2 - 20; x += 11) { c.beginPath(); c.moveTo(x, s * (W / 2 + 2)); c.lineTo(x + 6, s * (W / 2 + 2 - s * 0)); c.stroke(); } c.strokeStyle = '#161b20'; c.lineWidth = 6; c.strokeRect(-L / 2 + 22, -W / 2 + 4, L - 70, W - 8); c.strokeStyle = '#b9c2ca'; c.lineWidth = 2.5; c.strokeRect(-L / 2 + 22, -W / 2 + 4, L - 70, W - 8); }
  else if (spec.armor === 'reactive') { c.fillStyle = shade(P.base, -0.2); for (let x = -L / 2 + 50; x < L / 2 - 40; x += 20) for (const y of [-W / 2 + 6, W / 2 - 22]) { rr(c, x, y, 16, 16, 2); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 1.5; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.14)'; c.fillRect(x + 1, y + 1, 14, 2); c.fillStyle = shade(P.base, -0.2); } }
}
function pylonLayer(c, t, spec, H, P, st) {
  const W = H.W;
  if (spec.pylon === 'missile_pod') for (const s of [-1, 1]) { const y = s * (W / 2 - 22) - 12; rbox(c, 4, y, 46, 24, '#3a434c', '#69737d', 5); for (let i = 0; i < 3; i++) { c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(40, y + 5 + i * 7, 3, 0, 7); c.fill(); c.fillStyle = '#cf3a2a'; c.beginPath(); c.arc(40, y + 5 + i * 7, 1.3, 0, 7); c.fill(); } }
  if (spec.pylon === 'smoke') for (const s of [-1, 1]) for (let i = 0; i < 3; i++) { c.fillStyle = '#12161a'; c.fillRect(18 + i * 9, s * (W / 2 - 14) - 4, 6, 10); c.fillStyle = '#6a7580'; c.fillRect(18 + i * 9, s * (W / 2 - 14) - 4, 6, 2); }
}
function utilityLayer(c, t, spec, H, P) {
  const L = H.L, W = H.W, u = spec.utility || [];
  if (u.includes('antenna')) { const sw = Math.sin(t * 6) * 3; c.strokeStyle = '#aab4bc'; c.lineWidth = 2; c.beginPath(); c.moveTo(-L / 2 + 18, W / 2 - 18); c.quadraticCurveTo(-L / 2 - 4, W / 2 - 30 + sw, -L / 2 - 16, W / 2 - 54 + sw * 2); c.stroke(); c.fillStyle = P.accent; c.beginPath(); c.arc(-L / 2 - 16, W / 2 - 54 + sw * 2, 3, 0, 7); c.fill(); }
  if (u.includes('searchlight')) { const a = Math.sin(t * 0.8) * 0.5; c.fillStyle = 'rgba(255,245,200,0.12)'; c.beginPath(); c.moveTo(-L / 2 + 28, -W / 2 + 14); c.arc(-L / 2 + 28, -W / 2 + 14, 150, a - 0.18, a + 0.18); c.closePath(); c.fill(); rbox(c, -L / 2 + 20, -W / 2 + 8, 16, 12, '#2a3138', '#8a959f', 3); c.fillStyle = '#fff6c8'; c.beginPath(); c.arc(-L / 2 + 34 + Math.cos(a) * 2, -W / 2 + 14 + Math.sin(a) * 2, 3.5, 0, 7); c.fill(); }
  if (u.includes('winch')) { rbox(c, L / 2 - 8, -22, 12, 44, '#2a3138', '#8a959f', 3); c.strokeStyle = '#c9b88a'; c.lineWidth = 2; for (let i = 0; i < 4; i++) { c.beginPath(); c.moveTo(L / 2 - 6, -18 + i * 10); c.lineTo(L / 2 + 2, -18 + i * 10); c.stroke(); } c.strokeStyle = '#8a959f'; c.lineWidth = 3; c.beginPath(); c.moveTo(L / 2 + 4, 0); c.lineTo(L / 2 + 20, 0); c.stroke(); c.fillStyle = '#e0a93a'; c.fillRect(L / 2 + 18, -4, 7, 8); }
  if (u.includes('dozer')) { c.fillStyle = 'rgba(0,0,0,0.3)'; c.fillRect(L / 2 + 6, -W / 2 - 8 + 6, 14, W + 16); const g = c.createLinearGradient(L / 2, 0, L / 2 + 22, 0); g.addColorStop(0, shade(P.accent, 0.2)); g.addColorStop(1, shade(P.accent, -0.3)); c.fillStyle = g; c.fillRect(L / 2 + 2, -W / 2 - 12, 18, W + 24); c.strokeStyle = '#161b20'; c.lineWidth = 2; c.strokeRect(L / 2 + 2, -W / 2 - 12, 18, W + 24); hazard(c, L / 2 + 4, -W / 2 - 10, 6, W + 20, 0.9); for (const s of [-1, 1]) { c.strokeStyle = '#59636d'; c.lineWidth = 6; c.beginPath(); c.moveTo(L / 2 - 20, s * (W / 2 - 8)); c.lineTo(L / 2 + 4, s * (W / 2 + 6)); c.stroke(); } }
  if (u.includes('repair_arm')) { const a = Math.sin(t * 1.2) * 0.35; c.save(); c.translate(-L / 2 + 14, -10); c.strokeStyle = '#161b20'; c.lineWidth = 9; c.lineCap = 'round'; c.beginPath(); c.moveTo(0, 0); c.lineTo(-18, -12 + a * 10); c.lineTo(-32, 4 + a * 20); c.stroke(); c.strokeStyle = '#e0a93a'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#12161a'; c.beginPath(); c.arc(-34, 5 + a * 20, 6, 0, 7); c.fill(); c.strokeStyle = '#cfe9f5'; c.lineWidth = 1.5; if (Math.sin(t * 17) > 0.2) { c.beginPath(); c.moveTo(-36, 6 + a * 20); c.lineTo(-44, 10 + a * 22); c.stroke(); } c.restore(); }
  if (u.includes('cargo_rack')) { for (let i = 0; i < 3; i++) rbox(c, -L / 2 + 6 + (i % 2) * 22, -W / 2 + 18 + i * 18, 20, 16, ['#46422c', '#3d4658', '#55503a'][i], '#9a9a70', 2); }
}

// ---- turrets (rotate with the aim) --------------------------------------------------------
function turretLayer(c, t, spec, H, P, st) {
  const L = H.L, W = H.W, fire = !!st.fire, cyc = t % 7, rec = fire ? 8 : (cyc < 0.25 ? 8 * (1 - cyc / 0.25) : 0), flash = fire ? Math.sin(t * 25) > 0 : cyc < 0.07;
  const aim = st.aim ?? Math.sin(t * 0.5) * 0.4, R = W * 0.36, light = spec.hull === 'light', mx = light ? -L / 2 + 28 : -10;
  const tg = c.createRadialGradient(-R * 0.3, -R * 0.3, 4, 0, 0, R * 1.5); tg.addColorStop(0, shade(P.base, 0.3)); tg.addColorStop(1, shade(P.base, -0.4));
  const muzzle = (x, y) => { if (!flash) return; const fg = c.createRadialGradient(x + 6, y, 2, x + 12, y, 36); fg.addColorStop(0, '#fff8d0'); fg.addColorStop(0.4, '#ffb347'); fg.addColorStop(1, 'rgba(255,100,30,0)'); c.fillStyle = fg; c.beginPath(); c.arc(x + 12, y, 36, 0, 7); c.fill(); };
  c.save(); c.translate(mx, 0); c.rotate(aim);
  const barrel = (x0, x1, y, w) => { c.strokeStyle = '#161b20'; c.lineWidth = w + 5; c.lineCap = 'butt'; c.beginPath(); c.moveTo(x0, y); c.lineTo(x1, y); c.stroke(); c.strokeStyle = '#59636d'; c.lineWidth = w; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.28)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x0, y - w * 0.28); c.lineTo(x1, y - w * 0.28); c.stroke(); };
  const hatch = (x, y, r) => { c.fillStyle = '#2b3239'; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); c.strokeStyle = shade(P.base, 0.35); c.lineWidth = 2.5; c.stroke(); c.fillStyle = '#12161a'; c.beginPath(); c.arc(x, y, r * 0.5, 0, 7); c.fill(); };
  const body = (pts) => { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x + 4, y + 6) : c.moveTo(x + 4, y + 6))); c.closePath(); c.fill(); c.beginPath(); pts.forEach(([x, y], i) => (i ? c.lineTo(x, y) : c.moveTo(x, y))); c.closePath(); c.fillStyle = tg; c.fill(); c.lineJoin = 'round'; c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke(); };
  switch (spec.turret) {
    case 'cannon': { const len = L * 0.44; barrel(R * 0.6 - rec, R * 0.6 + len - rec, 0, 12); c.fillStyle = '#6a7580'; c.fillRect(R * 0.6 + len * 0.45 - rec, -10, 20, 20); c.fillStyle = '#161b20'; c.fillRect(R * 0.6 + len - 16 - rec, -11, 18, 22); c.fillStyle = '#0b0e11'; c.fillRect(R * 0.6 + len + 1 - rec, -3, 4, 6); body([[-R, -R * 0.8], [R * 0.7, -R], [R * 1.1, 0], [R * 0.7, R], [-R, R * 0.8], [-R * 1.15, 0]]); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.arc(0, 0, R * 0.8, 0, 7); c.stroke(); hatch(-R * 0.3, -R * 0.35, 12); c.fillStyle = '#2b3239'; c.fillRect(-R * 0.9, R * 0.15, 22, 14); for (const y of [-R * 0.7, R * 0.7]) for (let i = 0; i < 3; i++) { c.fillStyle = '#12161a'; c.fillRect(R * 0.2 + i * 9, y - 4, 6, 10); } muzzle(R * 0.6 + len - rec, 0); break; }
    case 'autocannon': { for (const y of [-7, 7]) { barrel(R * 0.5 - rec, R * 0.5 + L * 0.28 - rec, y, 7); c.fillStyle = '#2a3138'; c.fillRect(R * 0.5 + L * 0.28 - 4 - rec, y - 4, 8, 8); muzzle(R * 0.5 + L * 0.28 - rec, y); } body([[-R * 0.9, -R * 0.9], [R * 0.6, -R * 0.9], [R * 0.9, -R * 0.35], [R * 0.9, R * 0.35], [R * 0.6, R * 0.9], [-R * 0.9, R * 0.9]]); rbox(c, -R * 1.3, -R * 0.6, R * 0.45, R * 1.2, '#3a4048', '#6a7480', 3); c.strokeStyle = '#c9a84f'; c.lineWidth = 2; for (const y of [-7, 7]) { c.beginPath(); c.moveTo(-R * 0.85, y); c.lineTo(R * 0.4, y); c.stroke(); } hatch(-R * 0.2, 0, 10); c.fillStyle = '#0b0e11'; c.fillRect(R * 0.3, -R * 0.8, 10, 6); c.fillStyle = `rgba(98,214,255,${0.6 + 0.4 * Math.sin(t * 3)})`; c.fillRect(R * 0.3 + 2, -R * 0.8 + 1, 6, 4); break; }
    case 'mortar': { c.fillStyle = '#161b20'; c.beginPath(); c.arc(0, 0, R * 1.05, 0, 7); c.fill(); c.fillStyle = tg; c.beginPath(); c.arc(0, 0, R, 0, 7); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 3; c.stroke(); const mr = 16 - rec * 0.4; c.fillStyle = '#12161a'; c.beginPath(); c.arc(R * 0.25, 0, mr + 6, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 4; c.stroke(); c.fillStyle = '#05070a'; c.beginPath(); c.arc(R * 0.25, 0, mr - 2, 0, 7); c.fill(); if (flash) { c.fillStyle = '#ffd36a'; c.beginPath(); c.arc(R * 0.25, 0, mr - 5, 0, 7); c.fill(); } for (let i = 0; i < 4; i++) { rbox(c, -R * 0.95, -R * 0.75 + i * 12, 10, 9, '#6a5a3a', '#a68a68', 2); } for (let i = 0; i < 3; i++) { c.fillStyle = '#c9a84f'; c.fillRect(-R * 0.55 + i * 8, -R * 0.2, 5, 14); } hatch(-R * 0.4, R * 0.5, 10); break; }
    case 'rocket_rack': { rbox(c, -R * 0.9, -R * 1.05, R * 2, R * 2.1, shade(P.base, -0.1), '#8a959f', 6); for (let i = 0; i < 3; i++) for (let j = 0; j < 4; j++) { const x = R * 0.55 - rec * 0.4, y = -R * 0.8 + j * (R * 0.54); c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(x, y + (i - 1) * 0, 7, 0, 7); c.fill(); c.strokeStyle = '#6a7580'; c.lineWidth = 2; c.stroke(); c.fillStyle = i === 1 ? '#cf3a2a' : '#8a949e'; c.beginPath(); c.arc(x, y, 3, 0, 7); c.fill(); if (i === 0) break; } c.strokeStyle = '#161b20'; c.lineWidth = 3; c.beginPath(); c.moveTo(-R * 0.5, -R); c.lineTo(-R * 0.5, R); c.stroke(); hatch(-R * 0.6, 0, 9); if (flash) { c.fillStyle = '#ffd36a'; for (let j = 0; j < 4; j++) { c.beginPath(); c.arc(R * 0.7, -R * 0.8 + j * (R * 0.54), 8, 0, 7); c.fill(); } } break; }
    case 'flamer': { const fl = fire ? 1 : 0.15; barrel(R * 0.4, R * 0.4 + L * 0.28, 0, 9); c.fillStyle = '#e0a93a'; c.fillRect(R * 0.4 + L * 0.28 - 6, -7, 10, 14); if (fire || Math.sin(t * 5) > 0.7) { const fg = c.createLinearGradient(R * 0.4 + L * 0.28, 0, R * 0.4 + L * 0.28 + 90 * fl + 14, 0); fg.addColorStop(0, '#fff6d0'); fg.addColorStop(0.3, '#ffb347'); fg.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = fg; c.beginPath(); c.moveTo(R * 0.4 + L * 0.28 + 4, -5); c.quadraticCurveTo(R * 0.4 + L * 0.28 + 50 * fl, -16 * fl - 4, R * 0.4 + L * 0.28 + 90 * fl + 14, 0); c.quadraticCurveTo(R * 0.4 + L * 0.28 + 50 * fl, 16 * fl + 4, R * 0.4 + L * 0.28 + 4, 5); c.fill(); } body([[-R * 0.8, -R * 0.8], [R * 0.5, -R * 0.6], [R * 0.7, 0], [R * 0.5, R * 0.6], [-R * 0.8, R * 0.8]]); for (const y of [-R * 0.75, R * 0.75]) { c.fillStyle = '#9a3a2a'; rr(c, -R * 1.1, y - 9, R * 0.9, 18, 9); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 2; c.stroke(); c.fillStyle = 'rgba(255,255,255,0.3)'; c.fillRect(-R * 1.05, y - 6, R * 0.8, 3); } hatch(-R * 0.2, 0, 9); break; }
    case 'gunner_ring': { c.fillStyle = '#3a434c'; c.beginPath(); c.arc(0, 0, 18, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#12161a'; c.beginPath(); c.arc(0, 0, 8, 0, 7); c.fill(); for (const dy of [-5, 5]) { barrel(14 - rec * 0.5, 50 - rec * 0.5, dy, 5); muzzle(50 - rec * 0.5, dy); } rbox(c, 10, -16, 6, 32, '#2a3138', '#8a959f', 2); rbox(c, -30, 4, 18, 14, '#3d4658', '#8a959f', 3); break; }
    default: hatch(0, 0, 14); rbox(c, -R, -R * 1.1, R * 0.7, R * 0.4, '#3d4658', '#8a959f', 2);
  }
  c.restore();
}

export function drawVehicle(c, t, spec, st = {}) {
  const H = HULLS[spec.hull] || HULLS.medium, P = PAINTS[spec.paint] || PAINTS.olive, vib = Math.sin(t * 38) * (spec.drive === 'tracks' ? 0.6 : 0.8) + (st.move && spec.drive === 'wheels' ? Math.sin(t * 17) * 1.2 : 0);
  c.save(); c.translate(0, vib);
  for (let k = 0; k < 4; k++) { const ph = (t * 0.9 + k * 0.25) % 1; c.fillStyle = `rgba(150,150,150,${0.26 * (1 - ph)})`; c.beginPath(); c.arc(-H.L / 2 - 4 - ph * 24, (k % 2 ? 1 : -1) * H.W * 0.28 + ph * (k % 2 ? 6 : -6), 5 + ph * 9, 0, 7); c.fill(); }
  (spec.drive === 'tracks' ? driveTracks : spec.drive === 'hover' ? driveHover : driveWheels)(c, t, H, st, P);
  hullBody(c, t, spec, H, P, st); armorLayer(c, t, spec, H, P); pylonLayer(c, t, spec, H, P, st); utilityLayer(c, t, spec, H, P); turretLayer(c, t, spec, H, P, st);
  c.restore();
}

// Stock builds drawn into the old top-left boxes: tank 250 x 210, buggy 190 x 200
export function drawTank(c, t, o = {}) { c.save(); c.translate(112, 105); drawVehicle(c, t, VEHICLES.tank, { move: o.move, aim: o.aim, fire: o.fire }); c.restore(); }
export function drawBuggy(c, t, o = {}) { c.save(); c.translate(96, 100); drawVehicle(c, t, VEHICLES.buggy, { move: o.move, steer: o.steer, aim: o.aim, fire: o.fire }); c.restore(); }

// ---- Modular walker mechs ---------------------------------------------------------------------
// A mech is a spec too: torso class, legs, a weapon on each arm, shoulder gear, backpack, head and paint.
//   drawMechBuild(c, t, spec, state)  centered on (0,0), facing +x. state: { walk 0..1, aim head angle, fire }
export const MECH_PARTS = {
  torso: ['light', 'medium', 'heavy'], legs: ['biped', 'heavy_biped'], arm: ['autocannon', 'cannon', 'flamer', 'shield', 'claw', 'none'],
  shoulder: ['missile_pod', 'smoke', 'radar', 'none'], pack: ['engine', 'jump_jets', 'ammo'], head: ['visor', 'sensor', 'twin_eye'], paint: Object.keys(PAINTS),
};
export const MECHS = {
  w07: { id: 'W-07', torso: 'medium', legs: 'biped', armL: 'autocannon', armR: 'autocannon', shoulder: 'missile_pod', pack: 'engine', head: 'visor', paint: 'steel' },
  scout: { id: 'W-02', torso: 'light', legs: 'biped', armL: 'claw', armR: 'flamer', shoulder: 'radar', pack: 'jump_jets', head: 'sensor', paint: 'desert' },
  bruiser: { id: 'W-11', torso: 'heavy', legs: 'heavy_biped', armL: 'shield', armR: 'cannon', shoulder: 'smoke', pack: 'ammo', head: 'twin_eye', paint: 'urban' },
};
const TORSO = { light: { k: 0.85, L: 110, W: 80 }, medium: { k: 1, L: 130, W: 98 }, heavy: { k: 1.15, L: 150, W: 116 } };

export function drawMechBuild(c, t, spec, st = {}) {
  const T = TORSO[spec.torso] || TORSO.medium, P = PAINTS[spec.paint] || PAINTS.steel, walk = st.walk || 0, ph = t * 7 * walk, fire = !!st.fire, heavyLegs = spec.legs === 'heavy_biped';
  const bob = walk ? Math.sin(ph * 2) * 1.6 : Math.sin(t * 1.3) * 0.5, scan = st.aim ?? Math.sin(t * 0.6) * 0.35;
  c.save(); c.scale(T.k, T.k);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(4, 8, 104, 86, 0, 0, 7); c.fill();
  for (const s of [-1, 1]) { // legs: foot plant, shin, knee joint, thigh (a walking cycle)
    const p = ph + (s > 0 ? Math.PI : 0), step = walk ? Math.sin(p) * (heavyLegs ? 24 : 30) : s * 6, lift = walk ? Math.max(0, Math.cos(p)) : 0, spread = heavyLegs ? 96 : 86, fw = heavyLegs ? 98 : 76, fh = heavyLegs ? 46 : 34;
    const hx = -4, hy = s * 30, fx = 4 + step, fy = s * spread, kx = (hx + fx) / 2 + 12 + lift * 8, ky = s * (spread - 24);
    const limb = (x1, y1, x2, y2, w, col) => { c.lineCap = 'round'; c.strokeStyle = '#12161a'; c.lineWidth = w + 5; c.beginPath(); c.moveTo(x1, y1); c.lineTo(x2, y2); c.stroke(); c.strokeStyle = col; c.lineWidth = w; c.stroke(); c.strokeStyle = 'rgba(255,255,255,0.22)'; c.lineWidth = 2; c.beginPath(); c.moveTo(x1, y1 - 3); c.lineTo(x2, y2 - 3); c.stroke(); };
    c.fillStyle = `rgba(0,0,0,${0.25 + lift * 0.1})`; c.beginPath(); c.roundRect(fx - fw / 2 + 4 + lift * 6, fy - fh / 2 + 6 + lift * 8, fw, fh + 2, 8); c.fill();
    const sc = 1 + lift * 0.08; c.save(); c.translate(fx, fy); c.scale(sc, sc); rbox(c, -fw / 2, -fh / 2, fw, fh, '#2a3138', '#69737d', 8); hazard(c, fw / 2 - 12, -fh / 2 + 2, 10, fh - 4, 0.85); c.fillStyle = '#12161a'; for (const ty of heavyLegs ? [-16, -5, 6, 14] : [-12, 0, 8]) c.fillRect(fw / 2 - 8, ty, 8, 6); if (heavyLegs) { c.strokeStyle = '#9aa5ae'; c.lineWidth = 2.5; c.strokeRect(-fw / 2 + 6, -fh / 2 + 6, 30, fh - 12); } c.fillStyle = shade(P.base, -0.2); c.fillRect(-fw / 2 + 8, -10, 40, 20); c.restore();
    limb(fx - 4, fy - s * 14, kx, ky, heavyLegs ? 20 : 17, '#59636d'); limb(kx, ky, hx, hy, heavyLegs ? 23 : 20, '#4a5560');
    c.fillStyle = '#12161a'; c.beginPath(); c.arc(kx, ky, 12, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 3; c.stroke(); c.fillStyle = '#59636d'; c.beginPath(); c.arc(kx, ky, 5, 0, 7); c.fill(); if (heavyLegs) { rbox(c, kx - 20, ky - 17, 40, 34, shade(P.base, -0.1), shade(P.base, 0.4), 9); c.fillStyle = P.accent; c.fillRect(kx - 14, ky - 3, 28, 6); c.fillStyle = '#12161a'; c.beginPath(); c.arc(kx, ky, 6, 0, 7); c.fill(); }
  }
  c.translate(0, bob);
  // backpack
  const heat = 0.5 + 0.5 * Math.sin(t * 5);
  if (spec.pack === 'jump_jets') { for (const s of [-1, 1]) { rbox(c, -T.L / 2 - 26, s * 26 - 15, 34, 30, '#3a434c', '#69737d', 7); c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(-T.L / 2 - 26, s * 26, 9, 0, 7); c.fill(); const fl = 6 + 10 * heat + (walk ? 8 : 0); const fg = c.createLinearGradient(-T.L / 2 - 26, 0, -T.L / 2 - 26 - fl, 0); fg.addColorStop(0, 'rgba(255,230,160,0.9)'); fg.addColorStop(1, 'rgba(255,90,30,0)'); c.fillStyle = fg; c.beginPath(); c.moveTo(-T.L / 2 - 26, s * 26 - 6); c.lineTo(-T.L / 2 - 26 - fl, s * 26); c.lineTo(-T.L / 2 - 26, s * 26 + 6); c.fill(); } }
  else if (spec.pack === 'ammo') { rbox(c, -T.L / 2 - 30, -34, 38, 68, '#3a4048', '#6a7480', 5); for (let i = 0; i < 4; i++) { c.fillStyle = '#8a6a2a'; c.beginPath(); c.arc(-T.L / 2 - 20, -22 + i * 15, 6, 0, 7); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 1.5; c.stroke(); } c.strokeStyle = '#c9a84f'; c.lineWidth = 3; c.beginPath(); c.moveTo(-T.L / 2 + 6, -20); c.quadraticCurveTo(-T.L / 2 + 20, -40, 6, -T.W / 2 + 10); c.stroke(); }
  else { rbox(c, -T.L / 2 - 22, -33, 40, 66, '#3a434c', '#69737d', 8); for (let i = 0; i < 4; i++) { c.fillStyle = `rgba(255,${120 + 60 * heat},40,${0.45 + 0.4 * heat})`; c.fillRect(-T.L / 2 - 18, -26 + i * 15, 12, 8); c.fillStyle = '#12161a'; c.fillRect(-T.L / 2 - 2, -26 + i * 15, 18, 8); } }
  // torso
  const tx = -T.L / 2 + 6, ty = -T.W / 2; rbox(c, tx, ty, T.L, T.W, P.base, shade(P.base, 0.45), 22); c.strokeStyle = 'rgba(0,0,0,0.3)'; c.lineWidth = 1.5; c.beginPath(); c.moveTo(tx + 6, 0); c.lineTo(tx + T.L - 6, 0); c.moveTo(tx + T.L * 0.45, ty + 4); c.lineTo(tx + T.L * 0.45, ty + T.W - 4); c.stroke(); c.fillStyle = P.accent; c.fillRect(tx + 16, ty + 8, 26, 5); c.fillRect(tx + 16, ty + T.W - 13, 26, 5);
  c.fillStyle = 'rgba(255,255,255,0.5)'; c.font = '800 11px system-ui, sans-serif'; c.textAlign = 'center'; c.fillText(spec.id || '', tx + T.L * 0.3, 4);
  // arms with weapons, shoulder gear
  for (const s of [-1, 1]) {
    const arm = s < 0 ? spec.armL : spec.armR, sy = s * (T.W / 2 - 6), ax = tx + T.L - 18;
    rbox(c, ax - 62, sy - 15 - (s < 0 ? 0 : 0), 70, 30, shade(P.base, -0.08), shade(P.base, 0.4), 8); // shoulder armor
    if (spec.shoulder === 'missile_pod') for (let i = 0; i < 3; i++) { c.fillStyle = '#0b0e11'; c.beginPath(); c.arc(ax - 46 + i * 18, sy, 6, 0, 7); c.fill(); c.fillStyle = '#cf3a2a'; c.beginPath(); c.arc(ax - 46 + i * 18, sy, 2.4, 0, 7); c.fill(); }
    else if (spec.shoulder === 'smoke') for (let i = 0; i < 4; i++) { c.fillStyle = '#12161a'; c.fillRect(ax - 52 + i * 12, sy - 8, 7, 16); c.fillStyle = '#6a7580'; c.fillRect(ax - 52 + i * 12, sy - 8, 7, 3); }
    else if (spec.shoulder === 'radar') { c.save(); c.translate(ax - 30, sy); c.rotate(t * 2 + s); c.fillStyle = '#2a3138'; c.beginPath(); c.ellipse(0, 0, 4, 18, 0, 0, 7); c.fill(); c.strokeStyle = '#9fb0a0'; c.lineWidth = 2; c.stroke(); c.restore(); c.fillStyle = '#8a959f'; c.beginPath(); c.arc(ax - 30, sy, 4, 0, 7); c.fill(); }
    rbox(c, ax + 4, sy - 11, 36, 22, '#3a434c', '#69737d', 6); // forearm
    const rec = fire ? (Math.sin(t * 30 + s) > 0 ? 3 : 0) : 0, ex = ax + 38;
    if (arm === 'autocannon') { c.strokeStyle = '#161b20'; c.lineWidth = 9; c.lineCap = 'butt'; c.beginPath(); c.moveTo(ex - rec, sy); c.lineTo(ex + 30 - rec, sy); c.stroke(); c.strokeStyle = '#7d8790'; c.lineWidth = 5; c.stroke(); c.fillStyle = '#0b0e11'; c.fillRect(ex + 26 - rec, sy - 3, 5, 6); if (fire && Math.sin(t * 30 + s) > 0.3) { c.fillStyle = '#ffd36a'; c.beginPath(); c.moveTo(ex + 31, sy - 7); c.lineTo(ex + 52, sy); c.lineTo(ex + 31, sy + 7); c.closePath(); c.fill(); } }
    else if (arm === 'cannon') { c.strokeStyle = '#161b20'; c.lineWidth = 15; c.lineCap = 'butt'; c.beginPath(); c.moveTo(ex - rec, sy); c.lineTo(ex + 52 - rec, sy); c.stroke(); c.strokeStyle = '#59636d'; c.lineWidth = 10; c.stroke(); c.fillStyle = '#6a7580'; c.fillRect(ex + 14 - rec, sy - 9, 14, 18); c.fillStyle = '#161b20'; c.fillRect(ex + 44 - rec, sy - 10, 14, 20); if (fire && Math.sin(t * 25) > 0) { const fg = c.createRadialGradient(ex + 60, sy, 2, ex + 66, sy, 28); fg.addColorStop(0, '#fff8d0'); fg.addColorStop(0.4, '#ffb347'); fg.addColorStop(1, 'rgba(255,100,30,0)'); c.fillStyle = fg; c.beginPath(); c.arc(ex + 66, sy, 28, 0, 7); c.fill(); } }
    else if (arm === 'flamer') { c.strokeStyle = '#161b20'; c.lineWidth = 11; c.lineCap = 'butt'; c.beginPath(); c.moveTo(ex, sy); c.lineTo(ex + 28, sy); c.stroke(); c.strokeStyle = '#8a959f'; c.lineWidth = 6; c.stroke(); c.fillStyle = '#e0a93a'; c.fillRect(ex + 24, sy - 7, 8, 14); c.fillStyle = '#9a3a2a'; c.beginPath(); c.roundRect(ax - 4, sy + s * 16 - 8, 36, 16, 8); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 2; c.stroke(); const fl = fire ? 1 : (Math.sin(t * 5) > 0.75 ? 0.3 : 0); if (fl) { const fg = c.createLinearGradient(ex + 32, 0, ex + 32 + 80 * fl + 10, 0); fg.addColorStop(0, '#fff6d0'); fg.addColorStop(0.3, '#ffb347'); fg.addColorStop(1, 'rgba(255,80,20,0)'); c.fillStyle = fg; c.beginPath(); c.moveTo(ex + 32, sy - 4); c.quadraticCurveTo(ex + 32 + 45 * fl, sy - 14 * fl - 3, ex + 32 + 80 * fl + 10, sy); c.quadraticCurveTo(ex + 32 + 45 * fl, sy + 14 * fl + 3, ex + 32, sy + 4); c.fill(); } }
    else if (arm === 'shield') { c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.roundRect(ex + 8, sy - 34 + 6, 16, 68, 8); c.fill(); const sg = c.createLinearGradient(ex, 0, ex + 20, 0); sg.addColorStop(0, shade(P.accent, 0.1)); sg.addColorStop(1, shade(P.accent, -0.35)); c.fillStyle = sg; c.beginPath(); c.roundRect(ex + 4, sy - 34, 16, 68, 8); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 2.5; c.stroke(); hazard(c, ex + 6, sy - 30, 5, 60, 0.9); c.strokeStyle = `rgba(120,220,255,${0.4 + 0.3 * Math.sin(t * 4)})`; c.lineWidth = 2; c.beginPath(); c.moveTo(ex + 20, sy - 30); c.lineTo(ex + 20, sy + 30); c.stroke(); }
    else if (arm === 'claw') { const op = 0.3 + 0.25 * Math.sin(t * 1.6 + s); c.strokeStyle = '#161b20'; c.lineWidth = 8; c.lineCap = 'round'; for (const f of [-1, 1]) { c.beginPath(); c.moveTo(ex, sy); c.lineTo(ex + 22, sy + f * 10 * (1 + op)); c.lineTo(ex + 36, sy + f * 4 * (1 - op)); c.stroke(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 4; c.beginPath(); c.moveTo(ex, sy); c.lineTo(ex + 22, sy + f * 10 * (1 + op)); c.lineTo(ex + 36, sy + f * 4 * (1 - op)); c.stroke(); c.strokeStyle = '#161b20'; c.lineWidth = 8; } }
    else { c.fillStyle = '#12161a'; c.fillRect(ex, sy - 6, 12, 12); }
  }
  // head: scans left and right
  c.save(); c.translate(tx + T.L * 0.72, 0); c.rotate(scan);
  c.fillStyle = 'rgba(0,0,0,0.3)'; c.beginPath(); c.ellipse(3, 5, 34, 24, 0, 0, 7); c.fill(); const hg = c.createLinearGradient(-30, -22, 30, 22); hg.addColorStop(0, shade(P.base, 0.25)); hg.addColorStop(1, shade(P.base, -0.45)); c.fillStyle = hg; c.beginPath(); c.ellipse(0, 0, 32, 22, 0, 0, 7); c.fill(); c.strokeStyle = '#161b20'; c.lineWidth = 2.5; c.stroke();
  if (spec.head === 'sensor') { c.fillStyle = '#12161a'; c.beginPath(); c.arc(8, 0, 13, 0, 7); c.fill(); c.strokeStyle = '#8a959f'; c.lineWidth = 2.5; c.stroke(); c.fillStyle = `rgba(98,214,255,${0.7 + 0.3 * Math.sin(t * 4)})`; c.beginPath(); c.arc(11, 0, 6, 0, 7); c.fill(); c.strokeStyle = '#9aa5ae'; c.lineWidth = 2; c.beginPath(); c.moveTo(-18, -8); c.lineTo(-34, -22); c.stroke(); }
  else if (spec.head === 'twin_eye') { for (const y of [-8, 8]) { c.fillStyle = '#12161a'; c.beginPath(); c.arc(14, y, 8, 0, 7); c.fill(); c.fillStyle = `rgba(255,70,50,${0.65 + 0.35 * Math.sin(t * 3 + y)})`; c.beginPath(); c.arc(15, y, 4.5, 0, 7); c.fill(); glow2(c, 15, y, 16, 'rgba(255,70,50,A)', 0.25); } c.strokeStyle = '#9aa5ae'; c.lineWidth = 2; c.strokeRect(-14, -12, 14, 24); }
  else { glass(c, -6, -13, 34, 26, 11); c.fillStyle = '#ff4a3a'; c.globalAlpha = 0.6 + 0.4 * Math.sin(t * 4); c.fillRect(24, -2, 8, 4); c.globalAlpha = 1; c.strokeStyle = '#9aa5ae'; c.lineWidth = 2; c.beginPath(); c.moveTo(-24, -10); c.lineTo(-40, -22); c.stroke(); }
  c.restore();
  c.restore();
}
const glow2 = (c, x, y, r, col, a) => { const g = c.createRadialGradient(x, y, 0, x, y, r); g.addColorStop(0, col.replace('A', a)); g.addColorStop(1, col.replace('A', 0)); c.fillStyle = g; c.beginPath(); c.arc(x, y, r, 0, 7); c.fill(); };
// Stock mech drawn into the old top-left box (232 x 210)
export function drawMech(c, t, o = {}) { c.save(); c.translate(114, 105); drawMechBuild(c, t, o.spec || MECHS.w07, { walk: o.walk, aim: o.aim, fire: o.fire }); c.restore(); }
