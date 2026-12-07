// Falling strike shells: the view of an aerial-support round dropping at the camera's ground.
// A shell starts big and blurred (close to the lens), rapidly shrinks and sharpens as it falls away, and hits the ground at the
// aim point. Sprites are baked once into small offscreen canvases (sharp + blurred); per frame it is a few drawImage calls.
// Reference (real-world look): artillery shell with ogive nose, brass driving band and fuze (155mm HE); napalm/fire-bomb tank
// canister (BLU-1 style fat finned cylinder); Mk 82/MOAB-style finned aerial bomb with tail fins and a colour band.

export const KINDS = {
  // size = starting height in tiles scale, ring = ground reticle colour
  shell: { size: 13, ring: '#ffd27a' },
  canister: { size: 15, ring: '#ff8a3c' },
  bomb: { size: 18, ring: '#ff5a2a' },
  heavy: { size: 19, ring: '#ff7a3a' },
  lance: { size: 14, ring: '#9fe8ff' },
};
export const KIND_OF = { napalm: 'canister', ironfall: 'bomb', sundering_volley: 'heavy', sunsweep: 'lance', hailfall: 'shell', guard_orbit: 'shell', rolling_salvo: 'shell' };
const MULT = { guard_orbit: 0.45, hailfall: 0.8, rolling_salvo: 1, napalm: 0.9, sunsweep: 0.8, sundering_volley: 1.2, ironfall: 1.3 };
export const multOf = (strat) => MULT[strat] ?? 1;

const W = 96, H = 192, NOSE_Y = 176; // nose tip at the bottom centre (the impact point); the tail trails up the screen
const cache = {};
const mk = () => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(W, H) : Object.assign(document.createElement('canvas'), { width: W, height: H }); return c; };

function body(g, kind) {
  const cx = W / 2;
  const grad = (x0, x1, a, b, c) => { const q = g.createLinearGradient(x0, 0, x1, 0); q.addColorStop(0, a); q.addColorStop(0.45, b); q.addColorStop(1, c); return q; };
  const fins = (y, w, h, col) => { g.fillStyle = col; for (const s of [-1, 1]) { g.beginPath(); g.moveTo(cx + s * 14, y); g.lineTo(cx + s * w, y - h); g.lineTo(cx + s * 16, y - h * 0.55); g.closePath(); g.fill(); } };
  if (kind === 'shell') {
    fins(40, 30, 0, 'transparent');
    g.fillStyle = grad(cx - 15, cx + 15, '#5a626c', '#c4ccd4', '#3d444c'); g.beginPath(); g.moveTo(cx - 15, 36); g.lineTo(cx - 15, 118); g.quadraticCurveTo(cx - 14, 150, cx, NOSE_Y - 8); g.quadraticCurveTo(cx + 14, 150, cx + 15, 118); g.lineTo(cx + 15, 36); g.closePath(); g.fill();
    g.fillStyle = '#c8943a'; g.fillRect(cx - 16, 40, 32, 9); g.fillStyle = '#e8b85a'; g.fillRect(cx - 16, 40, 32, 3); // brass driving band
    g.fillStyle = '#d6dde3'; g.fillRect(cx - 15, 60, 30, 3); // light paint ring
    g.fillStyle = '#a8312a'; g.beginPath(); g.moveTo(cx - 6, NOSE_Y - 22); g.lineTo(cx, NOSE_Y); g.lineTo(cx + 6, NOSE_Y - 22); g.closePath(); g.fill(); // fuze nose
    g.fillStyle = '#2b2f35'; g.fillRect(cx - 15, 28, 30, 9); // base plate
  } else if (kind === 'canister') {
    g.fillStyle = grad(cx - 24, cx + 24, '#7a2a14', '#ff8a3c', '#4a160a'); g.beginPath(); g.moveTo(cx - 24, 26); g.lineTo(cx - 24, 130); g.quadraticCurveTo(cx - 22, 156, cx, NOSE_Y - 6); g.quadraticCurveTo(cx + 22, 156, cx + 24, 130); g.lineTo(cx + 24, 26); g.closePath(); g.fill();
    g.fillStyle = '#1e1a18'; for (const y of [48, 110]) g.fillRect(cx - 24, y, 48, 7); g.fillStyle = '#ffd24a'; for (let i = 0; i < 4; i++) g.fillRect(cx - 24, 70 + i * 8, 48, 4); // hazard stripes
    fins(34, 40, 22, '#3a3d42'); g.fillStyle = '#2b2f35'; g.fillRect(cx - 26, 22, 52, 8); // finned stabilizer
  } else if (kind === 'bomb') {
    g.fillStyle = grad(cx - 22, cx + 22, '#4a5238', '#aab47c', '#2c3220'); g.beginPath(); g.moveTo(cx - 22, 52); g.quadraticCurveTo(cx - 24, 110, cx - 12, 150); g.quadraticCurveTo(cx - 6, 168, cx, NOSE_Y); g.quadraticCurveTo(cx + 6, 168, cx + 12, 150); g.quadraticCurveTo(cx + 24, 110, cx + 22, 52); g.closePath(); g.fill();
    g.fillStyle = '#e0c020'; g.fillRect(cx - 23, 84, 46, 8); g.fillRect(cx - 21, 100, 42, 3);
    fins(60, 42, 38, '#232820'); g.fillStyle = '#232820'; g.fillRect(cx - 14, 14, 28, 40); g.fillStyle = '#4a5238'; g.fillRect(cx - 18, 10, 36, 6); // tail box
  } else if (kind === 'heavy') {
    g.fillStyle = grad(cx - 20, cx + 20, '#15171b', '#4a5058', '#0c0d10'); g.beginPath(); g.moveTo(cx - 20, 24); g.lineTo(cx - 20, 120); g.quadraticCurveTo(cx - 19, 156, cx, NOSE_Y); g.quadraticCurveTo(cx + 19, 156, cx + 20, 120); g.lineTo(cx + 20, 24); g.closePath(); g.fill();
    g.fillStyle = '#ff7a2a'; for (const y of [50, 78]) g.fillRect(cx - 20, y, 40, 5); g.fillStyle = '#ffd09a'; g.fillRect(cx - 20, 52, 40, 1.5); g.fillRect(cx - 20, 80, 40, 1.5);
    g.fillStyle = '#c8943a'; g.beginPath(); g.moveTo(cx - 8, NOSE_Y - 26); g.lineTo(cx, NOSE_Y); g.lineTo(cx + 8, NOSE_Y - 26); g.closePath(); g.fill();
  } else { // lance: a slug of white-hot plasma
    const q = g.createLinearGradient(0, 14, 0, NOSE_Y); q.addColorStop(0, 'rgba(120,200,255,0)'); q.addColorStop(0.35, 'rgba(160,230,255,0.9)'); q.addColorStop(1, '#ffffff');
    g.fillStyle = q; g.beginPath(); g.moveTo(cx - 18, 20); g.lineTo(cx - 18, 140); g.quadraticCurveTo(cx - 16, 160, cx, NOSE_Y); g.quadraticCurveTo(cx + 16, 160, cx + 18, 140); g.lineTo(cx + 18, 20); g.closePath(); g.fill();
    g.fillStyle = 'rgba(255,230,140,0.9)'; g.fillRect(cx - 7, 40, 14, 120);
  }
}

function sprite(kind, blur) {
  const key = kind + (blur ? 'b' : 's');
  if (cache[key]) return cache[key];
  const c = mk(), g = c.getContext('2d');
  if (blur) {
    const src = mk(), sg = src.getContext('2d'); body(sg, kind);
    if ('filter' in g) { g.filter = `blur(${blur}px)`; g.drawImage(src, 0, 0); g.filter = 'none'; } else { // no canvas filters: stack a few offset copies
      g.globalAlpha = 0.22; for (const [dx, dy] of [[-4, 0], [4, 0], [0, -6], [0, 6], [0, 0]]) g.drawImage(src, dx, dy); g.globalAlpha = 1;
    }
  } else body(g, kind);
  return (cache[key] = c);
}

// p: 0 = just entered (huge, blurred), 1 = hit the ground. (sx, sy): the impact point on screen. scale: pixels per tile.
export function drawFallingShell(ctx, sx, sy, scale, strat, p, splashTiles, shrink = 1) {
  const kind = KIND_OF[strat] ?? 'shell', def = KINDS[kind], m = multOf(strat);
  const inv = 1 - p, ease = Math.pow(inv, 2.4); // fast at first, settles as it nears the ground
  const hTiles = (1 + (def.size - 1) * ease * shrink) * m;
  const h = hTiles * scale, w = h * (W / H);
  const drift = scale * 3.2 * m * ease; // a little sideways parallax: it comes in from up and to the right
  const x = sx + drift * 0.55, y = sy - drift * 0.2;
  ctx.save();
  // ground: reticle ring + shadow that tightens and darkens as the shell closes
  const r = Math.max(0.6, splashTiles) * scale;
  ctx.globalAlpha = 0.18 + 0.25 * p; ctx.strokeStyle = def.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(sx, sy, r * (1 + 0.25 * inv), 0, 6.283); ctx.stroke();
  ctx.globalAlpha = 0.12 + 0.22 * p; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(sx, sy, r * (0.35 + 0.35 * p), r * (0.28 + 0.28 * p), 0, 0, 6.283); ctx.fill();
  if (p > 0.97) { ctx.restore(); return; }
  // shell: motion streak while close (blurred copies stacked along the fall), sharp copy fading in as it shrinks
  const fadeIn = Math.min(1, p / 0.12), sharp = Math.max(0, Math.min(1, (p - 0.35) / 0.5));
  const blurred = sprite(kind, 3.5);
  const top = y - h * (NOSE_Y / H), left = x - w / 2;
  ctx.globalAlpha = 0.85 * fadeIn * (1 - sharp * 0.6);
  for (let i = 0; i < 3; i++) ctx.drawImage(blurred, left, top - i * h * 0.12 * inv * 2, w, h);
  if (sharp > 0) { ctx.globalAlpha = 0.9 * sharp * fadeIn; ctx.drawImage(sprite(kind, 0), left, top, w, h); }
  ctx.restore();
}

// ---- GS-1 flyby (Air Wing strikes): the jet crosses the view along the run line, shadow on the ground, then the ordnance drops ----
// The jet is drawn from art/props.js once into a cached sprite; per frame it is a handful of drawImage calls (ghost copies = motion blur).
let jetSprite = null, jetShadow = null;
const JW = 640, JH = 300, JX = 220, JY = 15; // the jet's 370 x 270 body sits at (JX, JY); exhaust flame trails to its left
function bakeJet(drawJet) {
  const mkc = () => { const c = typeof OffscreenCanvas !== 'undefined' ? new OffscreenCanvas(JW, JH) : Object.assign(document.createElement('canvas'), { width: JW, height: JH }); return c; };
  jetSprite = mkc(); const g = jetSprite.getContext('2d'); g.translate(JX, JY); drawJet(g, 0.4, { burn: 0.9 });
  jetShadow = mkc(); const s = jetShadow.getContext('2d');
  if ('filter' in s) s.filter = 'blur(5px)';
  s.drawImage(jetSprite, 0, 0); s.filter = 'none'; s.globalCompositeOperation = 'source-in'; s.fillStyle = '#000'; s.fillRect(0, 0, JW, JH);
}
// jet = the zone's jet record, tickF = current tick plus the fraction since the last one. Returns false once the jet is gone.
export function jetPose(jet, tickF, scale) {
  const passAt = jet.start + jet.lead - JET_DROP_T + RELEASE_BEFORE, span = 22; // tiles each side of the target
  const u = (tickF - passAt) / STRIKE_LEAD_J; // 0 = over the target; the jet covers `span` tiles in STRIKE_LEAD_J ticks either side
  const a = Math.atan2(jet.fy, jet.fx), d = u * span;
  return { x: jet.x + Math.cos(a) * d, y: jet.y + Math.sin(a) * d, a, u, alive: u > -1.1 && u < 1.2 };
}
const JET_DROP_T = 18, STRIKE_LEAD_J = 12, RELEASE_BEFORE = 6; // the bomb leaves the jet 6 ticks (~11 tiles) before the jet is over the target

// A bomb dropped by the jet: leaves the belly at the jet's position, keeps the jet's forward speed, and falls to the aim point,
// shrinking as it drops away from the camera. (ox, oy) = jet position on screen at release; (tx, ty) = aim point. p: 0 release, 1 impact.
export function drawDroppedBomb(ctx, ox, oy, tx, ty, scale, strat, p, splashTiles) {
  const kind = KIND_OF[strat] ?? 'shell', def = KINDS[kind], m = multOf(strat);
  const x = ox + (tx - ox) * p, y = oy + (ty - oy) * p;
  const h = (1.1 + 3.9 * (1 - p)) * m * scale * (kind === 'bomb' ? 1.5 : 1.3), w = h * (W / H);
  const ang = Math.atan2(ty - oy, tx - ox) - Math.PI / 2 + 0.25 * (1 - p); // nose leads along the path; a little tumble as it drops free
  const r = Math.max(0.6, splashTiles) * scale;
  ctx.save();
  ctx.globalAlpha = 0.18 + 0.25 * p; ctx.strokeStyle = def.ring; ctx.lineWidth = 2; ctx.beginPath(); ctx.arc(tx, ty, r, 0, 6.283); ctx.stroke();
  ctx.globalAlpha = 0.12 + 0.22 * p; ctx.fillStyle = '#000'; ctx.beginPath(); ctx.ellipse(tx, ty, r * (0.35 + 0.35 * p), r * (0.28 + 0.28 * p), 0, 0, 6.283); ctx.fill();
  if (p < 0.98) {
    const spr = sprite(kind, 0), blur = sprite(kind, 3.5), dx = Math.cos(Math.atan2(ty - oy, tx - ox)), dy = Math.sin(Math.atan2(ty - oy, tx - ox));
    for (const [img, back, al] of [[blur, 2.2, 0.25], [blur, 1.1, 0.35], [spr, 0, 1]]) {
      ctx.save(); ctx.translate(x - dx * back * scale * 0.5, y - dy * back * scale * 0.5); ctx.rotate(ang); ctx.globalAlpha = al * Math.min(1, p * 8 + 0.4);
      ctx.drawImage(img, -w / 2, -h * (NOSE_Y / H), w, h); ctx.restore();
    }
  }
  ctx.restore();
}
export function drawJetFlyby(ctx, drawJet, toScreen, jet, tickF, scale, layer) {
  if (!jetSprite) bakeJet(drawJet);
  const P = jetPose(jet, tickF, scale);
  if (!P.alive) return;
  const [sx, sy] = toScreen(P.x, P.y), k = (9.5 * scale) / 370; // ~9.5 tiles long: flying high, so close to the camera
  const size = (img, ox, oy, alpha, extra = 0) => {
    ctx.save(); ctx.translate(sx + ox, sy + oy); ctx.rotate(P.a); ctx.scale(k * (1 + extra), k * (1 + extra)); ctx.globalAlpha = alpha;
    ctx.drawImage(img, -(JX + 185), -(JY + 135)); ctx.restore();
  };
  if (layer === 'ground') { size(jetShadow, 2.4 * scale * 1.6, 3.2 * scale * 1.6, 0.42, -0.3); return; }
  const fade = Math.min(1, (1.1 - Math.abs(P.u)) * 5);
  // motion blur: ghosts trailing back along the flight line
  for (let i = 3; i >= 1; i--) size(jetSprite, -Math.cos(P.a) * scale * 0.9 * i, -Math.sin(P.a) * scale * 0.9 * i, 0.16 * fade);
  size(jetSprite, 0, 0, 0.95 * fade);
}
