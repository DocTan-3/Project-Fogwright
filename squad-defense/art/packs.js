// Drawn models for the six division backpacks (Lookout Pack, Tool Rig, Triage Pack, Reload Rig,
// Wing Pack, Heron Pack). Two views per pack that describe the SAME object:
//   packTop[id](S)        top-down, in the soldier's local space (faces +x, pack sits behind at x -40..-13)
//   drawPackSide(c, id, h) side view for loadout cards (back of the wearer on the left), h px tall
//
// Real-world references (named, not copied):
//  Lookout Pack : tactical radio rucksack with telescoping mast (US Army AN/PRC-117 + RT-1523 whip rig),
//                 MOLLE compression straps and a side utility pouch.
//  Tool Rig     : welder's / lineman's tool frame: steel pack frame, hard tool case (Pelican-style),
//                 cable reel, canvas tool roll, wrench strapped on top.
//  Triage Pack  : combat medic aid bag (Tactical Tailor / Eagle Industries "medic assault pack") with
//                 rolled litter blanket, zip lid, side IV bag.
//  Reload Rig   : rocket ammunition carrier frame (AT4 / Carl Gustaf spare-round carrier vests): spare
//                 rockets stand upright in hoops, nose-up, held by one cross strap.
//  Wing Pack    : Bell Rocket Belt / Martin-style jetpack: twin fuel tanks, engine block, bell nozzle,
//                 two short stabiliser fins on struts.
//  Heron Pack   : quadcopter dock (DJI Matrice style quad, X-frame, four ducted rotors) folded into a
//                 round hatch on top of a slim white pack.

const TAU = Math.PI * 2;
function rr(c, x, y, w, h, r) { c.beginPath(); c.roundRect(x, y, w, h, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2)); }
function ell(c, x, y, rx, ry, rot = 0) { c.beginPath(); c.ellipse(x, y, Math.max(rx, 0.01), Math.max(ry, 0.01), rot, 0, TAU); }
function poly(c, pts) { c.beginPath(); c.moveTo(pts[0][0], pts[0][1]); for (let i = 1; i < pts.length; i++) c.lineTo(pts[i][0], pts[i][1]); c.closePath(); }
function capsule(c, ax, ay, bx, by, ra, rb = ra) {
  const ang = Math.atan2(by - ay, bx - ax), nx = -Math.sin(ang), ny = Math.cos(ang);
  c.beginPath(); c.moveTo(ax + nx * ra, ay + ny * ra); c.lineTo(bx + nx * rb, by + ny * rb);
  c.arc(bx, by, rb, ang + Math.PI / 2, ang - Math.PI / 2, true);
  c.lineTo(ax - nx * ra, ay - ny * ra); c.arc(ax, ay, ra, ang - Math.PI / 2, ang + Math.PI / 2, true); c.closePath();
}
const OL = '#14181b';
const RED = '#c8372b', YEL = '#d6a62a', ORG = '#e0813a', GRN = '#4fe07a';

// ===================================================================== TOP-DOWN ===
// S = { c, P (painter), pal, t, opts }. P.part(build, fill, cx, cy, r, o) fills with the lit gradient + outline.
function frameRail(S, x = -14.2) { // the back plate the pack bolts to; just peeks out in front of the bag
  const { c, P } = S;
  P.part(() => rr(c, x, -13, 2.4, 26, 1), '#2d3235', x + 1.2, 0, 10, { rim: false });
}
function strapAcross(S, x, y0, y1, col = '#262b25') {
  const { c, P } = S;
  P.part(() => rr(c, x - 1.3, y0, 2.6, y1 - y0, 0.6), col, x, 0, 8, { rim: false, ow: 0.6 });
  P.rivet(x, 0, 0.9);
}

function topLookout(S) {
  const { c, P, t } = S; const olive = '#5d6a3c';
  frameRail(S);
  P.part(() => rr(c, -37, -14, 23, 28, 5), olive, -25, 0, 16);                       // main bag
  P.part(() => rr(c, -33, -12.5, 17, 25, 4), '#6b7a46', -24, 0, 12, { rim: false }); // lid flap
  P.stitch(() => rr(c, -31.5, -11, 14, 22, 3));
  strapAcross(S, -27, -14.6, 14.6); strapAcross(S, -20, -14.6, 14.6);                // compression straps + buckles
  P.part(() => rr(c, -29, 12.8, 11, 6.5, 1.6), '#33392b', -23.5, 16, 6, { gloss: true }); // side sensor pod (pouch)
  P.glow(-21.5, 16, 2.6, GRN, 0.5 + 0.2 * Math.sin(t * 3));
  P.part(() => ell(c, -21.5, 16, 1.4, 1.4), '#7be0a0', -21.5, 16, 1.5, { rim: false, ow: 0.5 });
  P.stitch(() => rr(c, -28, 13.8, 9, 4.5, 1));
  // telescoping mast seen from above: a collar with the lens on top, plus a bent whip
  P.part(() => ell(c, -33, -8, 3.3, 3.3), '#2b3030', -33, -8, 3.5, { gloss: true });
  P.part(() => ell(c, -33, -8, 1.8, 1.8), '#1a2024', -33, -8, 1.8, { rim: false, ow: 0.5 });
  P.glow(-33, -8, 3, '#8fd3ff', 0.55);
  const sway = Math.sin(t * 2.2) * 0.6, tx = -45 + sway, ty = -17;
  c.beginPath(); c.moveTo(-33, -8); c.quadraticCurveTo(-38, -10, tx, ty);
  c.strokeStyle = OL; c.lineWidth = 1.7; c.lineCap = 'round'; c.stroke();
  c.beginPath(); c.moveTo(-33, -8); c.quadraticCurveTo(-38, -10, tx, ty); c.strokeStyle = '#9aa2a8'; c.lineWidth = 0.7; c.stroke();
  // tab with the unit number
  P.part(() => rr(c, -20, -3, 3.4, 6, 0.8), YEL, -18.3, 0, 3, { rim: false, ow: 0.5 });
}

function topToolRig(S) {
  const { c, P } = S;
  frameRail(S);
  P.part(() => rr(c, -38, -16, 24, 32, 2.5), '#3b3f36', -26, 0, 18);                  // steel pack frame
  P.part(() => rr(c, -36.5, -14.5, 21, 10.5, 1.6), YEL, -26, -9, 11, { gloss: true }); // hard tool case
  c.save(); rr(c, -36.5, -14.5, 21, 10.5, 1.6); c.clip(); c.fillStyle = '#1d1d1a';
  for (let i = 0; i < 6; i++) { c.save(); c.translate(-37 + i * 4.2, -15); c.rotate(0.62); c.fillRect(0, 0, 1.7, 18); c.restore(); }
  c.restore(); rr(c, -36.5, -14.5, 21, 10.5, 1.6); P.stroke(1);
  P.part(() => rr(c, -30, -11, 8, 2.8, 1.2), '#4a4a44', -26, -9.6, 4, { rim: false, ow: 0.6 }); // carry handle
  P.part(() => rr(c, -37, -10, 2, 2.6, 0.5), '#9aa2a8', -36, -8.7, 2, { rim: false, ow: 0.5 });
  // cable reel: drum, flanges, orange cable winding, crank
  P.part(() => ell(c, -29, 6, 7.4, 7.4), '#2f3437', -29, 6, 8, { gloss: true });
  for (let i = 0; i < 3; i++) { ell(c, -29, 6, 6.1 - i * 1.5, 6.1 - i * 1.5); c.strokeStyle = i % 2 ? '#e05a2a' : '#c9441a'; c.lineWidth = 1.3; c.stroke(); }
  P.part(() => ell(c, -29, 6, 1.7, 1.7), '#9aa2a8', -29, 6, 2, { rim: false, ow: 0.6 });
  P.line([[-29, 6], [-23.6, 9.5]], '#b8b8aa', 1.1); P.part(() => ell(c, -23.2, 9.8, 1.4, 1.4), '#4a4a44', -23.2, 9.8, 1.4, { rim: false, ow: 0.5 });
  // canvas tool roll with ties
  P.part(() => rr(c, -20.5, -2, 6.4, 17, 2.6), '#6f4f2f', -17.3, 6.5, 8, { rim: false });
  for (const yy of [1, 6.5, 12]) P.line([[-20.4, yy], [-14.2, yy]], '#2a1c10', 0.9);
  // wrench and hammer strapped across the top, handles out the back
  P.part(() => capsule(c, -44, -5, -29, -2.2, 1.1, 1.1), '#a1a9af', -36, -4, 6, { rim: false, ow: 0.6 });
  P.part(() => { c.beginPath(); c.arc(-45.6, -5.4, 3, 0.5, TAU - 0.5); c.closePath(); }, '#a1a9af', -45.5, -5.4, 3, { rim: false, ow: 0.6 });
  P.part(() => capsule(c, -42, 2.4, -29, 1.6, 1, 1), '#7a5530', -36, 2, 6, { rim: false, ow: 0.6 });
  P.part(() => rr(c, -46, -0.8, 4.6, 6, 0.7), '#5a6168', -43.7, 2.4, 3, { rim: false, ow: 0.6 });
  strapAcross(S, -33, -16.4, 16.4, '#2b2f26');
}

function topTriage(S) {
  const { c, P, pal, t } = S;
  frameRail(S);
  P.part(() => rr(c, -39, -10.5, 4.6, 21, 2.3), '#8a9179', -36.7, 0, 8, { rim: false });   // rolled litter blanket
  for (const yy of [-6, 0, 6]) P.line([[-39, yy], [-34.5, yy]], '#444b3a', 0.7);
  P.part(() => rr(c, -36, -14, 22, 28, 6.5), '#e6e9e5', -25, 0, 16, { gloss: true });         // white aid bag
  P.stitch(() => rr(c, -34.5, -12.5, 19, 25, 5), 'rgba(80,90,80,0.35)');
  P.line([[-33, 0], [-17, 0]], '#aab1aa', 0.7, [1.2, 0.8]);                                    // zip seam
  P.part(() => ell(c, -25, 0, 7.6, 7.6), '#f4f6f2', -25, 0, 7.6, { rim: false, ow: 0.6 });
  c.fillStyle = RED; rr(c, -27.2, -5.8, 4.4, 11.6, 0.7); c.fill(); rr(c, -30.8, -2.2, 11.6, 4.4, 0.7); c.fill();
  strapAcross(S, -18.5, -14.6, 14.6, '#b02f25');
  // side pouch (+y) with a yellow tag and the IV bag clipped to the other side (-y)
  P.part(() => rr(c, -33, -19.4, 10, 6.4, 1.8), '#cfd4cc', -28, -16, 6, { rim: false });
  P.part(() => rr(c, -29, -18.6, 2.6, 2, 0.4), YEL, -27.7, -17.6, 1.5, { rim: false, ow: 0.4 });
  const iv = () => rr(c, -32, 13.6, 11, 6.4, 2.4);
  iv(); c.fillStyle = 'rgba(214,236,246,0.75)'; c.fill(); P.stroke(0.8, 'rgba(10,20,25,0.75)');
  c.save(); iv(); c.clip(); c.fillStyle = 'rgba(255,107,138,0.6)'; c.fillRect(-32, 16.2 + Math.sin(t * 2) * 0.3, 11, 4); c.restore();
  P.line([[-21, 17], [-17, 16], [-15, 13]], 'rgba(200,225,235,0.8)', 0.7);                // IV line to the shoulder strap
  P.part(() => rr(c, -26.5, 19.2, 2, 1.8, 0.4), '#7b858c', -25.5, 20, 1.5, { rim: false, ow: 0.4 }); // hanger clip
  c.fillStyle = alphaHex(pal.accent, 0.9); rr(c, -17, 9, 2.4, 4.4, 0.6); c.fill();
}

function topReloadRig(S) {
  const { c, P } = S;
  frameRail(S);
  P.part(() => rr(c, -39, -15.5, 25, 31, 2.5), '#2a2f32', -26, 0, 18);                       // rack frame
  c.save(); rr(c, -39, 10, 25, 5.5, 1); c.clip(); c.fillStyle = YEL;
  poly(c, [[-39, 15.5], [-39, 10]]);
  for (let i = 0; i < 7; i++) { c.beginPath(); c.moveTo(-40 + i * 4.4, 15.5); c.lineTo(-37.2 + i * 4.4, 15.5); c.lineTo(-33.6 + i * 4.4, 10); c.lineTo(-36.4 + i * 4.4, 10); c.fill(); }
  c.restore();
  // three spare rockets stand upright in hoops: from above, you look down onto their nose cones
  for (const yy of [-8.2, 0, 8.2]) {
    P.part(() => ell(c, -25, yy, 5.6, 5.6), '#161a1c', -25, yy, 6, { rim: false, ow: 0.7 });  // hoop
    P.part(() => ell(c, -25, yy, 4.4, 4.4), '#5c6a45', -25, yy, 4.4, { gloss: true });         // rocket body
    P.part(() => ell(c, -25, yy, 2.8, 2.8), '#d4a82c', -25, yy, 2.8, { rim: false, ow: 0.5 }); // nose band
    P.part(() => ell(c, -25, yy, 1.2, 1.2), '#8a6f1c', -25, yy, 1.2, { rim: false, ow: 0.4 });// fuze tip
    P.rivet(-30.4, yy, 0.6); P.rivet(-19.6, yy, 0.6);
  }
  strapAcross(S, -33, -15.9, 15.9, '#1d2124');                                                // retention strap
  P.part(() => rr(c, -22, -14.8, 2.4, 3.6, 0.5), ORG, -20.8, -13, 2, { rim: false, ow: 0.4 }); // grab tab
  P.part(() => rr(c, -22, 11.2, 2.4, 3.6, 0.5), ORG, -20.8, 13, 2, { rim: false, ow: 0.4 });
}

function topWing(S) {
  const { c, P, t } = S; const blue = '#9fc4e6';
  frameRail(S);
  // stabiliser fins on struts, swept back; ribbed
  for (const s of [-1, 1]) {
    P.part(() => capsule(c, -27, s * 11, -26, s * 17, 1.1, 1.1), '#3d4147', -27, s * 14, 4, { rim: false, ow: 0.6 });
    const fin = () => poly(c, [[-22, s * 16], [-25.5, s * 26], [-33.5, s * 26], [-31, s * 16]]);
    P.part(fin, '#dfe6ec', -28, s * 21, 10, { rim: false });
    c.save(); fin(); c.clip();
    for (let i = 0; i < 3; i++) P.line([[-22 - i * 3.2, s * 15], [-24.5 - i * 3.2, s * 27]], 'rgba(90,120,150,0.65)', 0.8);
    c.restore();
  }
  P.part(() => rr(c, -38, -5.5, 13, 11, 2), '#3d4147', -31, 0, 8, { gloss: true });         // engine / valve block
  for (const s of [-1, 1]) {                                                                // twin fuel tanks, domes seen from above
    P.part(() => ell(c, -24.5, s * 6.6, 6.7, 6.7), blue, -24.5, s * 6.6, 7, { gloss: true });
    P.part(() => ell(c, -24.5, s * 6.6, 4.6, 4.6), '#bcd9ef', -24.5, s * 6.6, 4.6, { rim: false, ow: 0.6 });
    P.part(() => ell(c, -24.5, s * 6.6, 1.6, 1.6), '#3d4147', -24.5, s * 6.6, 1.6, { rim: false, ow: 0.5 });
  }
  strapAcross(S, -30, -13.6, 13.6, '#262b2f');
  P.part(() => rr(c, -39.5, -2.6, 2.6, 5.2, 0.8), ORG, -38.2, 0, 2, { rim: false, ow: 0.5 });  // status lamp on the engine
  P.glow(-39, 0, 3.5, ORG, 0.35 + 0.25 * Math.sin(t * 4));
  if (S.opts.boosting) P.glow(-42, 0, 12, '#ffd27a', 0.8); // exhaust glow while the boost is firing
}

function topHeron(S) {
  const { c, P, t } = S;
  frameRail(S);
  P.part(() => rr(c, -37, -12.5, 23, 25, 6.5), '#eceeec', -25, 0, 15, { gloss: true });     // slim white pack
  P.stitch(() => rr(c, -35.4, -11, 20, 22, 5.5), 'rgba(80,90,80,0.3)');
  // dock: ring + hatch; drone folded inside unless it is out flying
  P.part(() => ell(c, -25.5, 0, 8.6, 8.6), '#2c3236', -25.5, 0, 9, { rim: false });
  P.part(() => ell(c, -25.5, 0, 7.2, 7.2), '#171b1e', -25.5, 0, 7, { rim: false, ow: 0.4 });
  if (!S.opts.droneOut) {
    P.part(() => rr(c, -28.8, -3, 6.6, 6, 1.6), '#f1f3f1', -25.5, 0, 4, { rim: false, ow: 0.6 }); // folded body
    c.fillStyle = RED; rr(c, -26.6, -0.7, 2.4, 1.4, 0.2); c.fill(); c.fillRect(-26, -1.3, 1.2, 2.6);
    for (const [dx, dy] of [[-4.3, -4.3], [-4.3, 4.3], [3.3, -4.3], [3.3, 4.3]]) {              // four rotors folded flat
      c.beginPath(); c.arc(-25.5 + dx * 0.95, dy * 0.95, 1.9, 0, TAU); c.fillStyle = '#9aa2a8'; c.fill(); c.strokeStyle = OL; c.lineWidth = 0.5; c.stroke();
    }
    P.glow(-22.7, 0, 2.6, GRN, 0.55 + 0.25 * Math.sin(t * 3));
  } else {
    c.strokeStyle = 'rgba(200,220,230,0.18)'; c.lineWidth = 0.6; c.beginPath(); c.arc(-25.5, 0, 4, 0, TAU); c.stroke(); // empty cradle
    P.line([[-29.5, 0], [-21.5, 0]], 'rgba(200,220,230,0.18)', 0.6);
  }
  // hatch hinge and latch
  P.part(() => rr(c, -35, -3.2, 3, 6.4, 0.8), '#7b858c', -33.5, 0, 3, { rim: false, ow: 0.5 });
  P.part(() => rr(c, -17.7, -2.2, 2.8, 4.4, 0.8), RED, -16.3, 0, 2, { rim: false, ow: 0.5 });
  // small cross on the rear panel + antenna stub
  c.fillStyle = RED; c.fillRect(-36, -4.5, 1.3, 9); c.fillRect(-36.6, -0.65, 2.5, 1.3);
}

function alphaHex(h, a) { const n = parseInt(h.replace('#', ''), 16); return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`; }

export const packTop = { lookout: topLookout, tool_rig: topToolRig, triage: topTriage, reload_rig: topReloadRig, wing: topWing, heron: topHeron };

// ======================================================================= SIDE ===
// Back of the wearer on the left. Drawn about the origin, roughly 32 wide x 56 tall (units), centred.
function part(c, build, fill, o = {}) {
  build();
  const [x0, x1] = o.span || [-16, 16]; const g = c.createLinearGradient(x0, 0, x1, 0);
  g.addColorStop(0, shade(fill, 0.22)); g.addColorStop(0.5, fill); g.addColorStop(1, shade(fill, -0.3));
  c.fillStyle = o.flat ? fill : g; c.fill(); c.lineWidth = o.w ?? 1.5; c.strokeStyle = OL; c.lineJoin = 'round'; c.stroke();
}
function shade(h, k) { // k>0 lighten, k<0 darken
  const n = parseInt(h.replace('#', ''), 16); let r = (n >> 16) & 255, g = (n >> 8) & 255, b = n & 255;
  const t = k > 0 ? 255 : 0, a = Math.abs(k); r += (t - r) * a; g += (t - g) * a; b += (t - b) * a;
  return `rgb(${r | 0},${g | 0},${b | 0})`;
}
function plate(c) { part(c, () => rr(c, -17, -25, 4, 50, 1.5), '#363c40', { flat: true }); } // the back plate the pack bolts to
function buckle(c, y, x0 = -11, x1 = 12) { c.fillStyle = '#242a22'; c.fillRect(x0, y - 1.6, x1 - x0, 3.2); c.strokeStyle = OL; c.lineWidth = 0.8; c.strokeRect(x0, y - 1.6, x1 - x0, 3.2); c.fillStyle = '#9aa2a8'; c.fillRect(0, y - 1.3, 3.6, 2.6); }

const side = {
  lookout(c) {
    plate(c);
    part(c, () => rr(c, -12, -17, 25, 43, 5), '#5d6a3c');
    part(c, () => rr(c, -10, -16, 21, 14, 3), '#6b7a46', { w: 1 });
    c.strokeStyle = 'rgba(0,0,0,0.35)'; c.lineWidth = 0.9; for (let i = 0; i < 5; i++) { c.beginPath(); c.moveTo(-9, -4 + i * 2.8); c.lineTo(10, -4 + i * 2.8); c.stroke(); } // MOLLE rows
    buckle(c, -1); buckle(c, 14);
    part(c, () => rr(c, -8, 2, 9, 13, 2), '#33392b', { w: 1.1, span: [-8, 1] });
    c.fillStyle = GRN; c.beginPath(); c.arc(-3.5, 7, 1.8, 0, TAU); c.fill();
    part(c, () => rr(c, 5, -28, 4.6, 12, 1.4), '#9aa2a8', { w: 1.2, span: [-5, 0] });  // mast sections
    part(c, () => rr(c, 5.8, -33, 3, 6, 1), '#c8cdd0', { w: 1, span: [-4, -1] });
    c.fillStyle = '#8fd3ff'; c.beginPath(); c.arc(7.3, -34.5, 2, 0, TAU); c.fill(); c.stroke();
    c.fillStyle = YEL; c.fillRect(-7, 18, 6, 5);
  },
  tool_rig(c) {
    plate(c);
    part(c, () => rr(c, -13, -23, 27, 46, 3), '#3b3f36');
    part(c, () => rr(c, -11, -22, 23, 13, 2), YEL);
    c.save(); rr(c, -11, -22, 23, 13, 2); c.clip(); c.fillStyle = '#1d1d1a'; for (let i = 0; i < 7; i++) { c.save(); c.translate(-12 + i * 4, -23); c.rotate(0.62); c.fillRect(0, 0, 1.7, 20); c.restore(); } c.restore();
    rr(c, -11, -22, 23, 13, 2); c.stroke();
    part(c, () => rr(c, -4, -25, 9, 3.4, 1.4), '#4a4a44', { w: 1 });
    part(c, () => { c.beginPath(); c.arc(-3, 0, 7.5, 0, TAU); }, '#2f3437', { w: 1.3 });
    for (let i = 0; i < 3; i++) { c.beginPath(); c.arc(-3, 0, 6 - i * 1.6, 0, TAU); c.strokeStyle = i % 2 ? '#e05a2a' : '#c9441a'; c.lineWidth = 1.3; c.stroke(); }
    part(c, () => rr(c, 6, -5, 7, 18, 2.5), '#6f4f2f', { w: 1.2, span: [6, 13] });
    c.strokeStyle = '#2a1c10'; c.lineWidth = 0.9; for (const yy of [-1, 4, 9]) { c.beginPath(); c.moveTo(6, yy); c.lineTo(13, yy); c.stroke(); }
    // wrench poking up beside the case
    part(c, () => capsule(c, 4, -19, 20, -19.5, 1.1), '#a1a9af', { flat: true, w: 1 });
    part(c, () => { c.beginPath(); c.arc(22, -19.5, 3, 2.1 - 1.57, TAU + 1.0 - 1.57); c.closePath(); }, '#a1a9af', { flat: true, w: 1 });
    part(c, () => capsule(c, 4, -14, 17, -14.5, 1), '#7a5530', { flat: true, w: 1 });
    part(c, () => rr(c, 17, -17.5, 5, 6.4, 0.8), '#5a6168', { flat: true, w: 1 });
    c.fillStyle = '#1d1d1a'; for (let i = 0; i < 6; i++) c.fillRect(-12 + i * 4.4, 17, 2.4, 3.6); c.fillStyle = YEL; c.fillRect(-12, 20.5, 26, 1.8);
    buckle(c, 12.6 + 6.6, -12, 13);
  },
  triage(c) {
    plate(c);
    part(c, () => rr(c, -12, -22, 25, 44, 6.5), '#e6e9e5');
    part(c, () => rr(c, -11, -29, 6, 7, 2), '#8a9179', { w: 1.1, span: [-11, -5] }); // litter blanket on top
    c.strokeStyle = '#aab1aa'; c.lineWidth = 0.8; c.setLineDash([2, 1.5]); c.beginPath(); c.moveTo(-9, -15); c.lineTo(11, -15); c.stroke(); c.setLineDash([]);
    c.fillStyle = RED; rr(c, -2, -11, 7, 20, 1); c.fill(); rr(c, -8, -5, 19, 7, 1); c.fill();
    c.strokeStyle = '#7b1f18'; c.lineWidth = 0.8; poly(c, [[-2, -11], [5, -11], [5, -5], [11, -5], [11, 2], [5, 2], [5, 9], [-2, 9], [-2, 2], [-8, 2], [-8, -5], [-2, -5]]); c.stroke();
    c.fillStyle = '#b02f25'; c.fillRect(-12, 13, 25, 3.2);
    const iv = () => rr(c, -9, 2, 9, 14, 3); iv(); c.fillStyle = 'rgba(214,236,246,0.85)'; c.fill(); c.lineWidth = 1.2; c.strokeStyle = OL; c.stroke();
    c.save(); iv(); c.clip(); c.fillStyle = 'rgba(255,107,138,0.65)'; c.fillRect(-9, 8, 9, 8); c.restore();
    c.beginPath(); c.moveTo(0, 6); c.bezierCurveTo(6, 4, 8, -4, 10, -10); c.strokeStyle = 'rgba(180,215,230,0.9)'; c.lineWidth = 0.9; c.stroke();
  },
  reload_rig(c) {
    plate(c);
    part(c, () => rr(c, -13, -26, 27, 52, 2.5), '#2a2f32');
    // upright rockets seen from the side: two visible, nose-up, in hoops; third hidden behind
    for (const x of [0]) {
      part(c, () => rr(c, x - 4.2, -22, 8.4, 36, 3), '#5c6a45', { w: 1.2, span: [x - 4, x + 4] });
      part(c, () => { c.beginPath(); c.moveTo(x - 4.2, -22); c.quadraticCurveTo(x, -34, x + 4.2, -22); c.closePath(); }, '#d4a82c', { w: 1.1, span: [x - 4, x + 4] });
      c.fillStyle = '#d4a82c'; c.fillRect(x - 4.2, -4, 8.4, 3);
      part(c, () => { c.beginPath(); c.moveTo(x - 4.2, 12); c.lineTo(x - 7, 18); c.lineTo(x - 2, 14); c.lineTo(x + 2, 14); c.lineTo(x + 7, 18); c.lineTo(x + 4.2, 12); c.closePath(); }, '#3d4147', { w: 1, flat: true });
    }
    for (const yy of [-12, 6]) { c.fillStyle = '#14181b'; c.fillRect(-13, yy - 1.8, 27, 3.6); }
    buckle(c, -12, -12, 13);
    c.fillStyle = YEL; for (let i = 0; i < 6; i++) { c.beginPath(); c.moveTo(-13 + i * 4.6, 26); c.lineTo(-10 + i * 4.6, 26); c.lineTo(-6.4 + i * 4.6, 20.5); c.lineTo(-9.4 + i * 4.6, 20.5); c.fill(); }
    c.fillStyle = ORG; c.fillRect(-9, 15, 5, 3);
  },
  wing(c) {
    plate(c);
    for (const x of [-4.4, 5.6]) part(c, () => { c.beginPath(); c.moveTo(x - 5, -4); c.lineTo(x - 5, -19); c.quadraticCurveTo(x, -30, x + 5, -19); c.lineTo(x + 5, -4); c.closePath(); }, '#9fc4e6', { w: 1.3, span: [x - 5, x + 5] });
    part(c, () => rr(c, -10, -8, 21, 7, 1.5), '#3d4147', { w: 1.2 });                    // tank band
    part(c, () => rr(c, -10, -22, 21, 3, 1), '#3d4147', { w: 1, flat: true });
    part(c, () => rr(c, -10, -4, 21, 12, 2), '#3d4147', { w: 1.3 });                      // engine block
    c.fillStyle = ORG; c.fillRect(-6, 0, 5, 4); c.fillStyle = YEL; c.font = 'bold 5px sans-serif'; c.textAlign = 'center'; c.fillText('WP', 6, 6);
    part(c, () => { c.beginPath(); c.moveTo(-6, 8); c.lineTo(8, 8); c.lineTo(13, 22); c.quadraticCurveTo(1, 25, -11, 22); c.closePath(); }, '#2a2f33', { w: 1.3, span: [-11, 13] }); // bell nozzle
    c.fillStyle = ORG; c.beginPath(); c.ellipse(1, 22.4, 11, 2.2, 0, 0, TAU); c.fill();
    // stabiliser fin on its strut, seen from the side: a thin swept panel pointing back
    part(c, () => capsule(c, 6, -2, 9, -2, 1), '#3d4147', { flat: true, w: 0.9 });
    part(c, () => poly(c, [[2, 1], [2, -5], [20, -7], [16, -1]]), '#dfe6ec', { flat: true, w: 1 });
    c.strokeStyle = 'rgba(90,120,150,0.7)'; c.lineWidth = 0.7; for (let k = 0; k < 3; k++) { c.beginPath(); c.moveTo(6 + k * 4, 0.5 - k * 0.4); c.lineTo(8 + k * 4, -5.5 - k * 0.2); c.stroke(); }
    c.strokeStyle = YEL; c.lineWidth = 1; c.beginPath(); c.moveTo(-10, 6); c.bezierCurveTo(-14, 12, -13, 16, -9, 17); c.stroke(); // fuel line
  },
  heron(c) {
    plate(c);
    part(c, () => rr(c, -12, -17, 24, 42, 6.5), '#eceeec');
    // hatch open: the folded drone pops up from the top dock
    part(c, () => rr(c, -11, -22, 22, 6, 2), '#2c3236', { w: 1.2 });
    part(c, () => rr(c, -6, -28, 12, 6.5, 2.4), '#f1f3f1', { w: 1.1, span: [-6, 6] });
    c.fillStyle = RED; c.fillRect(-1, -26, 2.2, 3.4); c.fillRect(-2.2, -25, 4.6, 1.2);
    part(c, () => poly(c, [[10, -22], [18, -29], [20, -27], [12, -20]]), '#7b858c', { flat: true, w: 1 }); // open hatch lid
    c.fillStyle = RED; rr(c, -2.8, -4, 6, 14, 0.8); c.fill(); rr(c, -6.8, 0, 14, 5, 0.8); c.fill();
    buckle(c, -9, -11, 12);
    part(c, () => rr(c, -8, 13, 16, 9, 2), '#444b50', { w: 1.1, flat: true });
    c.fillStyle = GRN; for (const x of [-4, 0]) { c.beginPath(); c.arc(x, 17.5, 1.2, 0, TAU); c.fill(); } c.fillStyle = YEL; c.beginPath(); c.arc(4, 17.5, 1.2, 0, TAU); c.fill();
  },
};

// Draws pack `id` side-on in a box h tall. Returns false if the id is not one of the six.
export function drawPackSide(c, id, h) {
  const f = side[id]; if (!f) return false;
  c.save(); const k = h / 66; c.scale(k, k); c.lineJoin = 'round'; c.lineCap = 'round'; f(c); c.restore(); return true;
}
