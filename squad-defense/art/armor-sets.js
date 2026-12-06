// Division armor sets (top-down hooks for soldier.js). One set per weight class per division, one helmet per set.
// Ring rule (Doc): nothing circles a helmet. Collars, trims and stripes are partial (back yokes, crown stripes, bills);
// the only marking is the loadout pips drawn by soldier.js.
// References (names are ours; shapes learned from real kit): Engineers: construction hard hats, welders' helmets and
// work armor. Medical: surgical gowns/scrubs, combat-medic vests. Explosives: EOD bomb suits (quilted panels, big
// faceplate), blast-shield carriers. Marksman: ghillie suits (fringe strips on a hood and shoulders). Air Wing: padded
// flight suits and pilot helmets.
export function installArmorSets(env) {
  const { ARMOR_LOOKS, HELMET_LOOKS, SET_TORSO, SET_PAULDRON, SET_EXTRAS, ARM_GUARD, HELMET_CUSTOM, U, TAU, BASE } = env;
  const { ell, rr, poly, capsule, light, dark, alpha, rng } = U;
  const mk = (id, name, weight, trim, K, pal) => { ARMOR_LOOKS[id] = { name, set: true, weight, trim, K, pal: { ...BASE, ...pal } }; };

  mk('fortifier', 'Fortifier Plate', 'medium', '#e2b52e', { body: 1.03, pauldron: 1.05 }, { fabric: '#5b5f46', armor: '#69704f', pack: '#4f5640' });
  mk('forge', 'Forge Frame', 'heavy', '#d9a21f', { body: 1.12, pauldron: 1.35 }, { fabric: '#44464a', armor: '#3a3d42', pack: '#35383d' });
  mk('medicVest', 'Medic Vest', 'light', '#3fbf6a', { body: 0.95, pauldron: 0.8 }, { fabric: '#8b958a', armor: '#dfe3dc', pack: '#cfd4cc' });
  mk('surgeon', "Surgeon's Coat", 'medium', '#3fbf6a', { body: 1.0, pauldron: 0.95 }, { fabric: '#aab4a9', armor: '#e9ece6', pack: '#d5dad2' });
  mk('blastPlate', 'Blast Plate', 'medium', '#e0782a', { body: 1.04, pauldron: 1.0 }, { fabric: '#6b6350', armor: '#a8946a', pack: '#7a6e52' });
  mk('ordnance', 'Ordnance Suit', 'heavy', '#e0782a', { body: 1.14, pauldron: 1.3 }, { fabric: '#7a6c50', armor: '#b8a074', pack: '#8a7a58' });
  mk('ghillie', 'Ghillie Wrap', 'light', '#7a5f3a', { body: 0.95, pauldron: 0.85 }, { fabric: '#59623f', armor: '#4f5a36', pack: '#4a5434' });
  mk('skyrunner', 'Skyrunner Flight Suit', 'light', '#e8862e', { body: 0.95, pauldron: 0.85 }, { fabric: '#a3bfd8', armor: '#dbe7f1', pack: '#b9cfe2' });

  Object.assign(HELMET_LOOKS, {
    hardhatMk: { name: 'Hardhat Mk', color: '#d9ae2a', custom: true, visor: '#2f6f8f' },
    forgeCowl: { name: 'Forge Cowl', color: '#34373c', custom: true, visor: '#e0a030' },
    triageCap: { name: 'Triage Cap', color: '#e6e9e2', custom: true, visor: '#2f6f8f' },
    surgeonHelm: { name: "Surgeon's Helm", color: '#eef0ea', custom: true, visor: '#4aa97a' },
    blastCap: { name: 'Blast Cap', color: '#b49e70', custom: true, visor: '#1c1f22' },
    ordnanceHelm: { name: 'Ordnance Helm', color: '#c08a4a', custom: true, visor: '#14181c' },
    spotterHood: { name: 'Spotter Hood', color: '#58623a', custom: true, visor: '#2f6f8f' },
    skyrunnerVisor: { name: 'Skyrunner Visor', color: '#8fc0e6', custom: true, visor: '#24415c' },
  });

  // ---- shared bits ------------------------------------------------------
  const hazard = (c, x, y, w, h, tilt = 0.6, step = 3) => { c.save(); rr(c, x, y, w, h, 0.5); c.clip(); c.fillStyle = '#e2b52e'; c.fillRect(x, y, w, h); c.fillStyle = '#16161a'; for (let i = -6; i < w / step + 6; i++) { c.save(); c.translate(x + i * step * 1.6, y); c.rotate(tilt); c.fillRect(0, -h, step * 0.8, h * 3); c.restore(); } c.restore(); };
  const spec = (S, x, y, r) => { const { c, L } = S; const sx = x + L[0] * r * 0.42, sy = y + L[1] * r * 0.42; const g = c.createRadialGradient(sx, sy, 0, sx, sy, r * 0.5); g.addColorStop(0, 'rgba(255,255,255,0.4)'); g.addColorStop(1, 'rgba(255,255,255,0)'); c.fillStyle = g; c.beginPath(); c.arc(sx, sy, r * 0.5, 0, TAU); c.fill(); };
  const backNeck = (S, hx, hr, col, spread = 4) => { const { c, P } = S; P.part(() => { c.beginPath(); c.moveTo(hx - hr * 0.2, -hr * 0.95); c.lineTo(hx - hr - spread, -hr * 0.8); c.quadraticCurveTo(hx - hr - spread - 2.2, 0, hx - hr - spread, hr * 0.8); c.lineTo(hx - hr * 0.2, hr * 0.95); c.closePath(); }, col, hx - hr, 0, hr, { rim: false }); };
  const quilt = (S, build, n, ax, ay, bx, by, col = 'rgba(0,0,0,0.3)') => { const { c, P } = S; c.save(); build(); c.clip(); for (let i = 1; i < n; i++) { const k = i / n; P.line([[ax + (bx - ax) * k - 40, ay + (by - ay) * k], [ax + (bx - ax) * k + 40, ay + (by - ay) * k]], col, 0.8); } c.restore(); };
  const sidePad = (S, s, px, py, w, h, col, edge, o = {}) => {
    const { c, P } = S; const cy = py + s * 3;
    const bld = () => rr(c, px - w / 2, cy - h / 2, w, h, o.r ?? 3);
    P.part(bld, col, px, cy, w * 0.8, { gloss: true });
    c.save(); bld(); c.clip(); if (edge) { if (o.hazard) { hazard(c, px - w / 2, cy + s * (h / 2 - 2.8) - 1.4, w, 2.8); } else { c.fillStyle = edge; c.fillRect(px - w / 2, cy + s * (h / 2 - 2.6) - 1.3, w, 2.6); } } c.restore();
    return bld;
  };

  // ======================= ENGINEERS ======================================
  SET_TORSO.fortifier = (S, plate, b) => {
    const { c, P, pal } = S;
    for (const s of [-1, 1]) { P.part(() => rr(c, 0, s * 13.2 * b - 3.2, 8.5, 6.4, 1.2), '#5a5b40', 4, s * 13, 5, { rim: false, ow: 0.7 }); c.fillStyle = pal.trim; c.fillRect(7, s * 13.2 * b - 3.2, 1.3, 6.4); }
    const body = () => rr(c, -5.5, -15.5 * b, 17.5, 31 * b, 4);
    P.part(body, pal.armor, 4, 0, 18, { gloss: true });
    hazard(c, 3.5, -15 * b, 3.6, 30 * b);
    c.save(); body(); c.clip(); for (const y of [-7, 0, 7]) P.line([[7.6, y], [12, y]], 'rgba(0,0,0,0.3)', 0.8); c.restore();
    body(); P.stroke(1);
    P.rivet(9, -12 * b); P.rivet(9, 12 * b);
    P.line([[8, -5], [11.4, -5.4]], '#c9cdd1', 0.7); P.line([[8, 4], [11, 3.8]], '#e05a2a', 1.1);
  };
  SET_PAULDRON.fortifier = (S, s, px, py) => {
    const { c, P, pal } = S;
    const bld = sidePad(S, s, px - 1, py, 16, 12, pal.armor, pal.trim, { hazard: true });
    bld(); P.stroke(1); for (const k of [-4, 4]) P.rivet(px - 1 + k, py + s * 0.5, 0.65);
    P.line([[px - 7, py + s * 3], [px + 5, py + s * 3]], 'rgba(0,0,0,0.25)', 0.7);
  };
  ARM_GUARD.forge = (S, sh, el, hand) => {
    const { c, P, pal } = S;
    const draw = (a, bb, wid, col, trimW) => { const ang = Math.atan2(bb[1] - a[1], bb[0] - a[0]), len = Math.hypot(bb[0] - a[0], bb[1] - a[1]); c.save(); c.translate((a[0] + bb[0]) / 2, (a[1] + bb[1]) / 2); c.rotate(ang); P.part(() => rr(c, -len * 0.36, -wid, len * 0.72, wid * 2, 1.6), col, 0, 0, wid * 2, { gloss: true, ow: 0.9 }); c.fillStyle = pal.trim; c.fillRect(len * 0.36 - trimW, -wid, trimW, wid * 2); for (const k of [-0.15, 0.1]) P.line([[len * k, -wid + 1], [len * k, wid - 1]], 'rgba(0,0,0,0.3)', 0.7); c.restore(); };
    draw(sh, el, 6.2, pal.armor, 2); draw(el, hand, 5.2, dark(pal.armor, 0.06), 2.4);
  };
  SET_TORSO.forge = (S, plate, b) => {
    const { c, P, pal } = S;
    for (let i = 0; i < 2; i++) P.part(() => rr(c, -9 + i * 5, -19 * b, 4.6, 38 * b, 1.4), dark(pal.armor, 0.1 + i * 0.04), -7 + i * 5, 0, 14, { rim: false, ow: 0.8 });
    const slab = () => rr(c, -4, -18 * b, 19, 36 * b, 2.5);
    P.part(slab, pal.armor, 5, 0, 20, { gloss: true, rimW: 1.3 });
    c.save(); slab(); c.clip(); c.fillStyle = pal.trim; c.fillRect(12, -18 * b, 3.2, 36 * b);
    P.line([[-4, -6], [15, 6]], 'rgba(0,0,0,0.35)', 2.2); P.line([[-4, 6], [15, -6]], 'rgba(0,0,0,0.35)', 2.2); // clamp cross-bars
    c.restore();
    for (const y of [-13, 13]) P.rivet(8, y * b, 0.8);
    P.part(() => rr(c, 5, -2.6, 6, 5.2, 1), '#272a2e', 8, 0, 3, { rim: false, ow: 0.7 }); c.fillStyle = pal.trim; c.fillRect(6.2, -0.7, 3.6, 1.4);
  };
  SET_PAULDRON.forge = (S, s, px, py) => {
    const { c, P, pal } = S;
    for (let i = 1; i >= 0; i--) { const w = 20 - i * 3, h = 13 - i * 2; const bld = sidePad(S, s, px - 1, py + s * i * 3, w, h, i ? dark(pal.armor, 0.08) : pal.armor, pal.trim, { r: 1.8 }); bld(); P.stroke(1); }
    for (let k = -2; k <= 2; k++) P.line([[px - 1 + k * 3, py + s * 1], [px - 1 + k * 3, py + s * 4.5]], 'rgba(0,0,0,0.4)', 0.9);
    P.rivet(px - 7, py + s * 0.4, 0.7); P.rivet(px + 5, py + s * 0.4, 0.7);
  };
  SET_EXTRAS.forge = (S, hx) => {
    const { c, P, pal } = S;
    // rear heat shield behind the neck: a vented plate, not a ring
    const sh = () => poly(c, [[hx - 8, -17], [hx - 23, -13], [hx - 25, 13], [hx - 8, 17]]);
    P.part(sh, dark(pal.armor, 0.06), hx - 16, 0, 14, { gloss: true });
    for (const y of [-7, -2.5, 2.5, 7]) P.line([[hx - 22, y], [hx - 13, y]], 'rgba(0,0,0,0.5)', 1.1);
  };

  HELMET_CUSTOM.hardhatMk = (S, hx, hr) => {
    const { c, P, pal } = S;
    backNeck(S, hx, hr, dark(pal.helmet, 0.3), 3.6);
    // front peak only (no all-round brim)
    P.part(() => { c.beginPath(); c.ellipse(hx + 1, 0, hr + 2.4, hr - 0.4, 0, -0.95, 0.95); c.ellipse(hx - 1, 0, hr - 2, hr - 3, 0, 0.95, -0.95, true); c.closePath(); }, dark(pal.helmet, 0.12), hx + hr, 0, 9, { gloss: true });
    const dome = () => ell(c, hx - 0.6, 0, hr, hr - 0.8);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    c.save(); dome(); c.clip();
    for (const v of [-4.8, 0, 4.8]) { c.fillStyle = v === 0 ? dark(pal.helmet, 0.14) : 'rgba(0,0,0,0.16)'; c.fillRect(hx - hr, v - (v === 0 ? 1.6 : 0.7), hr * 2, v === 0 ? 3.2 : 1.4); c.fillStyle = 'rgba(255,255,255,0.2)'; c.fillRect(hx - hr, v - (v === 0 ? 2.4 : 1.5), hr * 2, 0.8); }
    c.fillStyle = '#16171a'; for (const s of [-1, 1]) c.fillRect(hx - 6, s * 8.4 - 1.5, 9, 3); // grip tape patches
    c.restore(); dome(); P.stroke(1);
    // clip lamp on the front
    const lx = hx + hr - 3.6;
    P.part(() => rr(c, lx - 2.4, -3, 5, 6, 1.4), '#222528', lx, 0, 3.5, { rim: false, ow: 0.7 });
    c.fillStyle = '#fff3c4'; ell(c, lx + 2, 0, 0.9, 2); c.fill();
    P.glow(lx + 3, 0, 9, '#fff0b0', 0.45);
    spec(S, hx, 0, hr);
  };
  HELMET_CUSTOM.forgeCowl = (S, hx, hr) => {
    const { c, P, pal } = S;
    // wide rear cowl with vents
    P.part(() => { c.beginPath(); c.moveTo(hx - hr * 0.1, -hr * 1.05); c.lineTo(hx - hr - 5, -hr * 0.95); c.quadraticCurveTo(hx - hr - 8, 0, hx - hr - 5, hr * 0.95); c.lineTo(hx - hr * 0.1, hr * 1.05); c.closePath(); }, dark(pal.helmet, 0.2), hx - hr, 0, hr, { rim: false });
    for (const y of [-6, -2, 2, 6]) P.line([[hx - hr - 4, y], [hx - hr + 2, y]], 'rgba(0,0,0,0.5)', 1);
    const dome = () => ell(c, hx - 0.6, 0, hr * 1.04, hr * 1.0);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    c.save(); dome(); c.clip();
    for (const s of [-1, 1]) { c.fillStyle = '#d9a21f'; c.fillRect(hx - hr, s * 5.6 - 0.9, hr * 2, 1.8); } // two yellow side stripes, front to back
    P.line([[hx - hr, 0], [hx + hr, 0]], 'rgba(255,255,255,0.1)', 1);
    c.restore(); dome(); P.stroke(1);
    // flip-down amber lens in a thick frame, hinge brackets on each side
    const frame = () => rr(c, hx + hr - 8.6, -hr * 0.74, 8.6, hr * 1.48, 3);
    P.part(frame, '#202327', hx + hr - 4, 0, 8, { rim: false, ow: 0.9 });
    const lens = () => rr(c, hx + hr - 7.4, -hr * 0.62, 6.2, hr * 1.24, 2.4);
    lens(); c.fillStyle = '#e8a73a'; c.fill(); P.stroke(0.7);
    c.save(); lens(); c.clip(); c.fillStyle = 'rgba(255,255,255,0.45)'; c.fillRect(hx + hr - 6.6, -hr * 0.55, 1.2, hr * 0.5); c.restore();
    for (const s of [-1, 1]) P.part(() => rr(c, hx + hr - 12, s * hr * 0.78 - 1.5, 6, 3, 1), '#d9a21f', hx + hr - 9, s * hr * 0.78, 3, { rim: false, ow: 0.6 });
    P.glow(hx + hr + 1, 0, 9, '#e8a73a', 0.4);
    spec(S, hx, 0, hr);
  };

  // ======================= MEDICAL ========================================
  SET_TORSO.medicVest = (S, plate, b) => {
    const { c, P, pal } = S;
    const vest = () => poly(c, [[-5, -15 * b], [8, -12 * b], [11, -5], [11, 5], [8, 12 * b], [-5, 15 * b], [-1, 0]]);
    P.part(vest, pal.armor, 3, 0, 15, { gloss: true });
    c.save(); vest(); c.clip(); c.fillStyle = pal.trim; for (const s of [-1, 1]) c.fillRect(-6, s * 12 * b - (s < 0 ? 0 : 1.6) - 0.1, 18, 1.6); c.restore();
    P.part(() => rr(c, 3.6, -5.6, 6.4, 5, 1.2), '#eceee9', 7, -3, 3, { rim: false, ow: 0.6 }); c.fillStyle = pal.trim; c.fillRect(6.4, -5, 1, 3.8); c.fillRect(5.2, -3.8, 3.4, 1);
    P.part(() => rr(c, 2, 11.6 * b, 8, 5.4, 1.4), '#dfe2da', 6, 14 * b, 4, { rim: false, ow: 0.7 }); c.fillStyle = pal.trim; c.fillRect(5.6, 12.6 * b, 1.2, 3.4);
  };
  SET_PAULDRON.medicVest = (S, s, px, py) => {
    const { c, P, pal } = S;
    const bld = () => ell(c, px, py + s * 1, 6.2, 5.2, s * 0.1);
    P.part(bld, pal.armor, px, py, 7, { gloss: true });
    c.fillStyle = pal.trim; c.fillRect(px - 0.6, py + s - 2, 1.2, 4); c.fillRect(px - 2, py + s - 0.6, 4, 1.2);
    bld(); P.stroke(0.9);
  };
  HELMET_CUSTOM.triageCap = (S, hx, hr) => {
    const { c, P, pal } = S;
    for (const s of [-1, 1]) P.part(() => ell(c, hx - 2.4, s * (hr - 0.6), 3.6, 2.8), dark(pal.helmet, 0.18), hx - 2, s * hr, 3, { rim: false, ow: 0.7 }); // ear covers
    const dome = () => ell(c, hx - 0.6, 0, hr - 0.4, hr - 1.2);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    // short front bill
    P.part(() => { c.beginPath(); c.ellipse(hx + 1, 0, hr + 1.8, hr - 2.6, 0, -0.6, 0.6); c.ellipse(hx, 0, hr - 1.6, hr - 3.4, 0, 0.6, -0.6, true); c.closePath(); }, dark(pal.helmet, 0.14), hx + hr, 0, 6, { rim: false });
    c.save(); dome(); c.clip(); c.fillStyle = '#3fbf6a'; rr(c, hx - 4.8, -1.6, 9.6, 3.2, 0.5); c.fill(); rr(c, hx - 1.6, -4.8, 3.2, 9.6, 0.5); c.fill();
    P.line([[hx - hr, 0], [hx - 6, 0]], 'rgba(0,0,0,0.14)', 0.7); c.restore(); dome(); P.stroke(1);
    spec(S, hx, 0, hr);
  };
  SET_TORSO.surgeon = (S, plate, b) => {
    const { c, P, pal } = S;
    const coat = () => rr(c, -6, -16.5 * b, 18, 33 * b, 5);
    P.part(coat, pal.armor, 4, 0, 18, { gloss: true });
    c.save(); coat(); c.clip();
    c.fillStyle = pal.trim; c.beginPath(); c.moveTo(-6, -16 * b); c.lineTo(12, -1.2); c.lineTo(12, 1.2); c.lineTo(-6, 16 * b); c.lineTo(-6, 13 * b); c.lineTo(8.6, 0); c.lineTo(-6, -13 * b); c.closePath(); c.fill(); // green lapels
    P.line([[-6, 0], [12, 0]], 'rgba(0,0,0,0.18)', 0.7);
    c.restore(); coat(); P.stroke(1);
    P.stitch(() => { rr(c, -4.4, -15 * b, 15, 30 * b, 4); });
    for (const s of [-1, 1]) P.part(() => rr(c, 1, s * 12.4 * b - 3, 7, 5.4, 1.4), '#d9ddd5', 4.5, s * 12.4 * b, 4, { rim: false, ow: 0.6 });
    P.part(() => rr(c, -3, -3, 10, 6, 1), '#c9cfc6', 2, 0, 4, { rim: false, ow: 0.6 }); // belt
  };
  SET_PAULDRON.surgeon = (S, s, px, py) => {
    const { c, P, pal } = S;
    const bld = () => ell(c, px, py + s * 1.4, 7.4, 6, s * 0.12);
    P.part(bld, pal.armor, px, py, 8, { gloss: true });
    c.save(); bld(); c.clip(); c.strokeStyle = pal.trim; c.lineWidth = 1.5; c.beginPath(); c.ellipse(px, py + s * 1.4, 5.8, 4.6, s * 0.12, s > 0 ? 0.3 : -Math.PI + 0.3, s > 0 ? Math.PI - 0.3 : -0.3); c.stroke(); c.restore();
    bld(); P.stroke(0.9);
  };
  SET_EXTRAS.surgeon = (S, hx) => {
    const { c, P, pal } = S;
    // high collar standing up behind the neck (back crescent only)
    const g = () => { c.beginPath(); c.arc(hx - 2, 0, 17.4, Math.PI - 0.95, Math.PI + 0.95); c.arc(hx - 2, 0, 13.6, Math.PI + 0.95, Math.PI - 0.95, true); c.closePath(); };
    P.part(g, light(pal.armor, 0.02), hx - 14, 0, 12, { gloss: true });
  };
  HELMET_CUSTOM.surgeonHelm = (S, hx, hr) => {
    const { c, P, pal } = S;
    P.part(() => { c.beginPath(); c.moveTo(hx - hr * 0.2, -hr * 0.8); c.lineTo(hx - hr - 2.4, -hr * 0.6); c.lineTo(hx - hr - 2.4, hr * 0.6); c.lineTo(hx - hr * 0.2, hr * 0.8); c.closePath(); }, dark(pal.helmet, 0.2), hx - hr, 0, hr, { rim: false }); // thin neck guard
    const dome = () => ell(c, hx - 0.6, 0, hr, hr - 0.8);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    c.save(); dome(); c.clip(); c.fillStyle = '#c93a3a'; rr(c, hx - 5, -1.7, 10, 3.4, 0.5); c.fill(); rr(c, hx - 1.7, -5, 3.4, 10, 0.5); c.fill(); c.restore();
    dome(); P.stroke(1);
    // half visor, green tint, front half only
    const vis = () => { c.beginPath(); c.ellipse(hx, 0, hr + 0.6, hr - 0.4, 0, -0.85, 0.85); c.ellipse(hx - 1.8, 0, hr - 3.2, hr - 3.8, 0, 0.85, -0.85, true); c.closePath(); };
    vis(); const vg = c.createLinearGradient(hx + hr - 4, -hr, hx + hr, hr); vg.addColorStop(0, '#2a6a52'); vg.addColorStop(0.5, '#4aa97a'); vg.addColorStop(1, '#245a45'); c.fillStyle = vg; c.fill(); P.stroke(0.9);
    c.save(); vis(); c.clip(); c.fillStyle = 'rgba(230,255,240,0.7)'; c.beginPath(); c.ellipse(hx + hr - 1.6, -hr * 0.4, 1, 2.4, 0.4, 0, TAU); c.fill(); c.restore();
    spec(S, hx, 0, hr);
  };

  // ======================= EXPLOSIVES =====================================
  SET_TORSO.blastPlate = (S, plate, b) => {
    const { c, P, pal } = S;
    for (let i = 0; i < 3; i++) for (const s of [-1, 1]) { const x = -4 + i * 5; P.part(() => rr(c, x - 2.4, s * 13.4 * b - 2.4 + s * 1, 4.8, 5, 0.8), dark(pal.armor, 0.12), x, s * 14 * b, 3, { rim: false, ow: 0.6 }); } // lamellar skirt
    const shield = () => poly(c, [[-5, -16 * b], [11, -14 * b], [15, -9], [15, 9], [11, 14 * b], [-5, 16 * b], [-1, 0]]);
    P.part(shield, pal.armor, 5, 0, 18, { gloss: true, rimW: 1.2 });
    c.save(); shield(); c.clip();
    c.fillStyle = pal.trim; c.beginPath(); c.moveTo(11, -14 * b); c.lineTo(15, -9); c.lineTo(15, -5); c.lineTo(11, -9); c.closePath(); c.fill(); c.beginPath(); c.moveTo(11, 14 * b); c.lineTo(15, 9); c.lineTo(15, 5); c.lineTo(11, 9); c.closePath(); c.fill();
    P.line([[3, -13 * b], [3, 13 * b]], 'rgba(0,0,0,0.3)', 0.8); P.line([[9, -10], [9, 10]], 'rgba(0,0,0,0.25)', 0.8);
    const sc = c.createRadialGradient(12, 0, 0, 12, 0, 8); sc.addColorStop(0, 'rgba(20,12,4,0.45)'); sc.addColorStop(1, 'rgba(20,12,4,0)'); c.fillStyle = sc; c.fillRect(2, -10, 16, 20);
    c.restore(); P.rivet(7, -8); P.rivet(7, 8); P.rivet(12, 0, 0.6);
  };
  SET_PAULDRON.blastPlate = (S, s, px, py) => {
    const { c, P, pal } = S;
    for (let i = 1; i >= 0; i--) { const bld = () => poly(c, [[px + 7, py - s * (3 - i)], [px + 5, py + s * (7 + i * 2.5)], [px - 8, py + s * (9 + i * 2.5)], [px - 10, py - s * 2]]); P.part(bld, i ? dark(pal.armor, 0.1) : pal.armor, px - 1, py + s * (3 + i), 11, { gloss: true }); if (i) { c.save(); bld(); c.clip(); c.fillStyle = alpha(pal.trim, 0.95); c.fillRect(px - 12, py + s * 10.4 - 0.9, 20, 1.8); c.restore(); } }
    P.rivet(px - 4, py + s * 0.5, 0.65);
  };
  SET_EXTRAS.blastPlate = (S, hx) => {
    const { c, P, pal } = S;
    // fire-resistant neck skirt: layered flaps behind the head
    for (let i = 0; i < 3; i++) { const r = 13 + i * 2.6; P.part(() => { c.beginPath(); c.arc(hx - 2, 0, r + 2.8, Math.PI - 1.0, Math.PI + 1.0); c.arc(hx - 2, 0, r, Math.PI + 1.0, Math.PI - 1.0, true); c.closePath(); }, dark(pal.armor, 0.08 + i * 0.05), hx - r, 0, 10, { rim: false, ow: 0.7 }); }
  };
  HELMET_CUSTOM.blastCap = (S, hx, hr) => {
    const { c, P, pal } = S;
    backNeck(S, hx, hr, dark(pal.helmet, 0.28), 4.6);
    const dome = () => ell(c, hx - 0.6, 0, hr, hr - 0.8);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    c.save(); dome(); c.clip();
    for (const s of [-1, 1]) { c.fillStyle = '#e0782a'; c.fillRect(hx - hr, s * 3.4 - 0.8, hr * 2, 1.6); } // two orange crown stripes, front to back
    P.line([[hx - hr, 0], [hx + hr, 0]], 'rgba(0,0,0,0.2)', 0.7);
    c.restore(); dome(); P.stroke(1);
    // goggles pushed up on the forehead: two black lenses with an elastic strap tail
    for (const s of [-1, 1]) { const gx = hx + hr - 5.2, gy = s * 4.4; P.part(() => ell(c, gx, gy, 3.2, 3.6), '#17191c', gx, gy, 3, { rim: false, ow: 0.7 }); c.fillStyle = 'rgba(150,190,210,0.55)'; c.beginPath(); c.ellipse(gx + 0.6, gy - 0.6, 1, 1.4, 0.4, 0, TAU); c.fill(); }
    P.line([[hx + hr - 5.2, -4.4], [hx + hr - 5.2, 4.4]], '#17191c', 1.4);
    spec(S, hx, 0, hr);
  };
  const quiltPad = (S, s, px, py, rx, ry) => { const { c, P, pal } = S; const bld = () => ell(c, px, py + s * 1.6, rx, ry, s * 0.1); P.part(bld, pal.armor, px, py, 11, { gloss: true }); c.save(); bld(); c.clip(); for (const k of [-0.55, -0.1, 0.35, 0.8]) P.line([[px - rx, py + s * 1.6 + k * ry], [px + rx, py + s * 1.6 + k * ry]], 'rgba(0,0,0,0.3)', 0.8); c.fillStyle = alpha(pal.trim, 0.95); c.fillRect(px - rx, py + s * ry * 1.0, rx * 2, 2); c.restore(); bld(); P.stroke(1); return bld; };
  SET_TORSO.ordnance = (S, plate, b) => {
    const { c, P, pal } = S;
    for (let i = 0; i < 3; i++) P.part(() => rr(c, -9 + i * 5, -20 * b, 4.8, 40 * b, 2), dark(pal.armor, 0.08 + i * 0.03), -7 + i * 5, 0, 14, { rim: false, ow: 0.8 });
    const slab = () => rr(c, -4, -18 * b, 20, 36 * b, 5);
    P.part(slab, pal.armor, 5, 0, 20, { gloss: true });
    c.save(); slab(); c.clip();
    for (const x of [1, 6, 11]) P.line([[x, -18 * b], [x, 18 * b]], 'rgba(0,0,0,0.3)', 0.9); // quilt rolls
    for (const s of [-1, 1]) { c.fillStyle = pal.trim; c.fillRect(-4, s * 9 * b - 1, 20, 2); }
    c.restore(); slab(); P.stroke(1);
  };
  SET_PAULDRON.ordnance = (S, s, px, py, rx, ry) => { const { P } = S; quiltPad(S, s, px, py, rx * 1.15, ry * 1.2); P.rivet(px, py + s * 1.4, 0.7); };
  SET_EXTRAS.ordnance = (S, hx) => {
    const { c, P, pal } = S;
    // bulky quilted collar yoke, back and sides only
    const g = () => { c.beginPath(); c.arc(hx - 1.5, 0, 22.5, Math.PI - 1.1, Math.PI + 1.1); c.arc(hx - 1.5, 0, 15.6, Math.PI + 1.1, Math.PI - 1.1, true); c.closePath(); };
    P.part(g, dark(pal.armor, 0.04), hx - 14, 0, 16, { gloss: true });
    for (const a of [-0.55, 0, 0.55]) { const an = Math.PI + a; P.line([[hx - 1.5 + Math.cos(an) * 16, Math.sin(an) * 16], [hx - 1.5 + Math.cos(an) * 22, Math.sin(an) * 22]], 'rgba(0,0,0,0.3)', 0.9); }
  };
  ARM_GUARD.ordnance = (S, sh, el, hand) => {
    const { c, P, pal } = S;
    const draw = (a, bb, wid, col) => { const ang = Math.atan2(bb[1] - a[1], bb[0] - a[0]), len = Math.hypot(bb[0] - a[0], bb[1] - a[1]); c.save(); c.translate((a[0] + bb[0]) / 2, (a[1] + bb[1]) / 2); c.rotate(ang); P.part(() => rr(c, -len * 0.36, -wid, len * 0.72, wid * 2, 3.6), col, 0, 0, wid * 2, { gloss: true, ow: 0.9 }); for (const k of [-0.2, 0.05, 0.3]) P.line([[len * k, -wid + 0.6], [len * k, wid - 0.6]], 'rgba(0,0,0,0.28)', 0.8); c.fillStyle = pal.trim; c.fillRect(len * 0.36 - 2, -wid, 2, wid * 2); c.restore(); };
    draw(sh, el, 6.2, pal.armor); draw(el, hand, 5, dark(pal.armor, 0.05));
  };
  HELMET_CUSTOM.ordnanceHelm = (S, hx, hr) => {
    const { c, P, pal } = S;
    const R = hr * 1.1;
    backNeck(S, hx, R, dark(pal.helmet, 0.3), 5);
    const dome = () => ell(c, hx - 0.8, 0, R, R - 0.8);
    P.part(dome, pal.helmet, hx, 0, R, { gloss: true });
    c.save(); dome(); c.clip();
    for (const s of [-1, 1]) { c.fillStyle = '#e0782a'; c.fillRect(hx - R, s * 4.6 - 1.1, R * 2, 2.2); } // two orange stripes front to back
    for (const y of [-8.4, 8.4]) P.line([[hx - R, y], [hx + R, y]], 'rgba(0,0,0,0.3)', 0.8);
    c.restore(); dome(); P.stroke(1);
    // big dark faceplate bulging at the front
    const plate = () => { c.beginPath(); c.ellipse(hx + 0.6, 0, R + 2.8, R - 0.2, 0, -0.9, 0.9); c.ellipse(hx - 2.6, 0, R - 3.4, R - 3.4, 0, 0.9, -0.9, true); c.closePath(); };
    P.part(plate, dark(pal.helmet, 0.18), hx + R, 0, 10, { gloss: true });
    const glass = () => { c.beginPath(); c.ellipse(hx + 0.6, 0, R + 1.6, R - 1.4, 0, -0.72, 0.72); c.ellipse(hx - 1.4, 0, R - 1.6, R - 4.2, 0, 0.72, -0.72, true); c.closePath(); };
    glass(); const g = c.createLinearGradient(hx + R - 4, -R, hx + R, R); g.addColorStop(0, '#0a0d10'); g.addColorStop(0.5, '#1f3340'); g.addColorStop(1, '#0a0d10'); c.fillStyle = g; c.fill(); P.stroke(0.9);
    c.save(); glass(); c.clip(); c.fillStyle = 'rgba(200,235,255,0.6)'; c.beginPath(); c.ellipse(hx + R - 1.4, -R * 0.42, 1, 2.8, 0.4, 0, TAU); c.fill(); c.restore();
    for (const s of [-1, 1]) P.rivet(hx + Math.cos(1.0) * (R + 1), s * Math.sin(1.0) * (R + 1), 0.7);
    spec(S, hx, 0, R);
  };

  // ======================= MARKSMAN =======================================
  const shag = (S, cx, cy, rx, ry, n, seed, o = {}) => {
    const { c, P } = S; const r = rng(seed); const cols = ['#4d5a34', '#6b6a3a', '#7a5f3a', '#3e4a2d', '#5d6b3c', '#85703f'];
    for (let i = 0; i < n; i++) {
      const a = r() * TAU, d = Math.sqrt(r()), x = cx + Math.cos(a) * rx * d, y = cy + Math.sin(a) * ry * d;
      const L = (o.len ?? 5) * (0.6 + r() * 0.8), ang = a + (r() - 0.5) * 1.1 + (o.bias ?? 0);
      const ex = x + Math.cos(ang) * L, ey = y + Math.sin(ang) * L;
      c.beginPath(); c.moveTo(x, y); c.quadraticCurveTo((x + ex) / 2 + (r() - 0.5) * 2, (y + ey) / 2 + (r() - 0.5) * 2, ex, ey);
      c.strokeStyle = 'rgba(8,10,8,0.8)'; c.lineWidth = o.w ?? 2; c.lineCap = 'round'; c.stroke();
      c.strokeStyle = cols[(r() * cols.length) | 0]; c.lineWidth = (o.w ?? 2) - 0.7; c.stroke();
    }
  };
  SET_TORSO.ghillie = (S, plate, b) => {
    const { c, P, pal } = S;
    P.part(() => rr(c, -5, -14.5 * b, 15, 29 * b, 5), '#4f5a36', 3, 0, 16, { rim: false });
    shag(S, 3, 0, 8, 12 * b, 40, 11, { len: 4, w: 1.6 });
  };
  SET_PAULDRON.ghillie = (S, s, px, py) => {
    const { c, P } = S;
    P.part(() => ell(c, px, py + s * 1, 7, 5.6), '#4a5434', px, py, 7, { rim: false });
    shag(S, px, py + s * 1, 6.6, 5.4, 34, 31 + (s > 0 ? 7 : 0), { len: 5, bias: s * 0.5, w: 1.7 });
  };
  SET_EXTRAS.ghillie = (S, hx) => {
    // back drape: a shaggy mantle behind the shoulders (not around the head)
    S.P.part(() => ell(S.c, hx - 16, 0, 8, 19), '#3e4a2d', hx - 16, 0, 12, { rim: false, ow: 0.6 });
    shag(S, hx - 16, 0, 7, 19, 80, 77, { len: 5.5, w: 1.7 });
  };
  HELMET_CUSTOM.spotterHood = (S, hx, hr) => {
    const { c, P, pal } = S;
    // fringe strips trail off the back of the hood
    shag(S, hx - hr * 0.8, 0, 4, hr * 0.8, 34, 5, { len: 5, w: 1.6 });
    const dome = () => ell(c, hx - 0.8, 0, hr + 0.4, hr - 0.4);
    P.part(dome, pal.helmet, hx, 0, hr, { rim: false });
    c.save(); dome(); c.clip();
    for (const a of [-0.9, -0.3, 0.3, 0.9]) P.line([[hx - hr * 0.4, 0], [hx + Math.cos(a) * hr, Math.sin(a) * hr]], 'rgba(0,0,0,0.2)', 0.7);
    // stitched patches
    for (const p of [[hx - 5, -5, '#7a5f3a'], [hx - 1, 5.6, '#3e4a2d'], [hx - 8, 3, '#6b6a3a']]) { c.fillStyle = p[2]; rr(c, p[0] - 2.6, p[1] - 2, 5.2, 4, 0.8); c.fill(); P.stitch(() => rr(c, p[0] - 2.2, p[1] - 1.6, 4.4, 3.2, 0.6)); }
    c.restore(); dome(); P.stroke(1);
    // short brim at the front only
    P.part(() => { c.beginPath(); c.ellipse(hx + 1, 0, hr + 3, hr - 3, 0, -0.55, 0.55); c.ellipse(hx - 1, 0, hr - 1, hr - 4, 0, 0.55, -0.55, true); c.closePath(); }, dark(pal.helmet, 0.12), hx + hr, 0, 5, { rim: false });
    // scope-lens clip on the right side
    const lx = hx + 3, ly = hr - 3.4;
    P.part(() => rr(c, lx - 2.4, ly - 1.8, 5, 3.6, 1), '#2a2d30', lx, ly, 3, { rim: false, ow: 0.6 });
    c.fillStyle = '#d6c58a'; c.beginPath(); c.arc(lx + 0.4, ly, 1.3, 0, TAU); c.fill(); c.fillStyle = '#fff'; c.beginPath(); c.arc(lx - 0.1, ly - 0.5, 0.45, 0, TAU); c.fill();
    spec(S, hx, 0, hr * 0.8);
  };

  // ======================= AIR WING =======================================
  SET_TORSO.skyrunner = (S, plate, b) => {
    const { c, P, pal } = S;
    const suit = () => rr(c, -5.5, -15 * b, 17, 30 * b, 6);
    P.part(suit, pal.armor, 4, 0, 17, { gloss: true });
    c.save(); suit(); c.clip();
    for (const x of [-1, 3.4, 7.8]) P.line([[x, -15 * b], [x, 15 * b]], 'rgba(60,90,120,0.4)', 0.9); // padded channels
    // wing patch on the chest: two swept feathers and an orange core
    c.fillStyle = '#ffffff'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(6, 0); c.quadraticCurveTo(9, s * 4, 4, s * 8.4); c.quadraticCurveTo(7, s * 4, 6, 0); c.fill(); }
    c.fillStyle = pal.trim; c.beginPath(); c.arc(6.2, 0, 1.3, 0, TAU); c.fill();
    c.restore(); suit(); P.stroke(1);
    for (const s of [-1, 1]) P.part(() => rr(c, 0, s * 12.6 * b - 2.6, 6, 5.2, 1.6), '#b9cfe2', 3, s * 12.6 * b, 3, { rim: false, ow: 0.6 });
  };
  SET_PAULDRON.skyrunner = (S, s, px, py) => {
    const { c, P, pal } = S;
    const bld = () => ell(c, px, py + s * 1, 7, 5.8, s * 0.1);
    P.part(bld, pal.armor, px, py, 8, { gloss: true });
    c.save(); bld(); c.clip(); c.fillStyle = pal.trim; c.beginPath(); c.ellipse(px, py + s * 1, 7.2, 6, s * 0.1, s > 0 ? 0.2 : -Math.PI + 0.2, s > 0 ? Math.PI - 0.2 : -0.2); c.closePath(); c.fill(); c.restore(); // orange outer panel
    bld(); P.stroke(0.9); P.line([[px - 5, py + s * 0.6], [px + 5, py + s * 0.6]], 'rgba(60,90,120,0.35)', 0.7);
  };
  HELMET_CUSTOM.skyrunnerVisor = (S, hx, hr) => {
    const { c, P, pal } = S;
    // white padding sits at the back and on the chin side only, never all the way round
    P.part(() => { c.beginPath(); c.arc(hx - 0.8, 0, hr + 2.2, Math.PI - 1.15, Math.PI + 1.15); c.arc(hx - 0.8, 0, hr - 1, Math.PI + 1.15, Math.PI - 1.15, true); c.closePath(); }, '#f2f6fa', hx - hr, 0, 8, { rim: false, ow: 0.8 });
    const dome = () => ell(c, hx - 0.6, 0, hr, hr - 0.8);
    P.part(dome, pal.helmet, hx, 0, hr, { gloss: true });
    c.save(); dome(); c.clip();
    // small wing mark on the crown
    c.fillStyle = '#ffffff'; for (const s of [-1, 1]) { c.beginPath(); c.moveTo(hx - 2, 0); c.quadraticCurveTo(hx - 1, s * 3.4, hx - 6.4, s * 6); c.quadraticCurveTo(hx - 4, s * 3, hx - 2, 0); c.fill(); }
    c.fillStyle = '#e8862e'; c.beginPath(); c.arc(hx - 2.2, 0, 1.1, 0, TAU); c.fill();
    c.restore(); dome(); P.stroke(1);
    // big tinted round visor
    const vis = () => { c.beginPath(); c.ellipse(hx, 0, hr + 0.8, hr - 0.2, 0, -1.2, 1.2); c.ellipse(hx - 3.4, 0, hr - 3.4, hr - 3.8, 0, 1.2, -1.2, true); c.closePath(); };
    vis(); const vg = c.createLinearGradient(hx + hr - 5, -hr, hx + hr, hr); vg.addColorStop(0, '#13283a'); vg.addColorStop(0.5, '#3a6a92'); vg.addColorStop(1, '#10222f'); c.fillStyle = vg; c.fill(); P.stroke(0.9);
    c.save(); vis(); c.clip(); c.fillStyle = 'rgba(230,248,255,0.75)'; c.beginPath(); c.ellipse(hx + hr - 2, -hr * 0.45, 1.1, 3, 0.4, 0, TAU); c.fill(); c.restore();
    spec(S, hx, 0, hr);
  };
}
