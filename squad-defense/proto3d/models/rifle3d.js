// AR98 Vanguard, rebuilt in 3D from the approved side drawing (gun sheet 2, "AR98 Vanguard").
// The drawing is 846 px long and the real-world inspiration, the M4 carbine, is 838 mm, so 1 px = 1 mm: every number
// below is a position on that drawing (x to the muzzle, y down) and the depth across the gun is ours.
// Space: +Z to the muzzle, +Y up, origin where the trigger hand closes on the pistol grip. The gun's right side
// (ejection port, forward assist) is -X, because the shooter's right is -X when facing +Z.
import * as THREE from 'three';
import { at, chamferBox, crease, cyl, extrude, merge, paint, poly, tube, zcyl } from './util3d.js';

const OX = 340, OY = 325;
const Z = (x) => (x - OX) / 1000, Y = (y) => (OY - y) / 1000;
const side = (pts, depth, c = 2, x = 0) => { const g = extrude(poly(pts.map(([a, b]) => [Z(a), Y(b)])), depth / 1000, c / 1000); return at(crease(g.rotateY(-Math.PI / 2), 0.5), x / 1000, 0, 0); };
const box = (x0, x1, y0, y1, depth, c = 2, x = 0) => at(chamferBox(depth / 1000, (y1 - y0) / 1000, (x1 - x0) / 1000, c / 1000), x / 1000, Y((y0 + y1) / 2), Z((x0 + x1) / 2));
const rod = (x0, x1, y, r, seg = 14, r2 = r) => at(zcyl(r2 / 1000, r / 1000, (x1 - x0) / 1000, seg), 0, Y(y), Z((x0 + x1) / 2));
const pin = (x, y, r, w) => at(cyl(r / 1000, r / 1000, w / 1000, 12).rotateZ(Math.PI / 2), 0, Y(y), Z(x));
const K = { steel: '#5f6a74', steelD: '#3b434b', black: '#1b2026', olive: '#4a5538', oliveD: '#343c28', amber: '#e0a52a', bright: '#98a3ad', brass: '#c9a14a' };

let cache = null;
function geos() {
  if (cache) return cache;
  const M = [], P = [], G = [], wear = (hex, k = 1) => (g) => paint(g, hex, (x, y, z, nx, ny) => k * (0.9 + 0.16 * Math.max(0, ny ?? 0))), m = (g, c) => M.push(wear(c)(g)), p = (g, c) => P.push(wear(c)(g));
  // stock: butt pad, body with cheek line and lightening scallop, collar, buffer tube
  p(box(65, 90, 181, 277, 38, 5), K.black); for (let i = 0; i < 6; i++) p(box(62.5, 67, 190 + i * 14, 197 + i * 14, 32, 1), '#0f1215');
  p(side([[88, 184], [246, 181], [246, 240], [196, 249], [106, 271], [88, 264]], 40, 6), K.olive);
  p(side([[88, 180], [244, 177], [244, 184], [88, 187]], 26, 2), K.oliveD);
  for (const s of [-1, 1]) { p(side([[112, 204], [226, 200], [226, 226], [190, 232], [112, 250]], 3, 1.2, s * 20.2), K.oliveD); for (let i = 0; i < 7; i++) for (let j = 0; j < 3; j++) p(box(122 + i * 14, 127 + i * 14, 209 + j * 9, 214 + j * 9, 2, 0.8, s * 22), K.olive); }
  m(box(244, 263, 177, 264, 44, 3), K.steel); m(rod(258, 284, 206, 15), K.steelD);
  // charging handle
  m(box(272, 296, 184, 197, 26, 2), K.steelD); m(box(268, 279, 183, 196, 52, 3), K.steelD);
  // upper receiver, brass deflector, ejection port with the bolt showing, forward assist
  m(side([[280, 184], [545, 184], [545, 246], [280, 246]], 46, 5), K.steel); m(box(290, 540, 180, 190, 32, 3), K.steel);
  m(box(385, 482, 195, 222, 3, 1, -23), K.black); m(box(390, 477, 199, 216, 3, 1, -23.6), K.bright); m(box(390, 478, 222.5, 227, 4, 1.4, -24), K.steelD);
  m(side([[487, 226], [487, 192], [496, 192], [506, 222]], 9, 2, -25), K.steel); m(at(cyl(0.0085, 0.0085, 0.026, 12).rotateX(Math.PI / 2 - 0.5), -0.03, Y(206), Z(300)), K.steelD);
  for (const x of [331, 444]) m(pin(x, x === 331 ? 215 : 232, 5, 49), K.steelD);
  P.push(wear(K.amber)(box(511, 543, 186.5, 197, 2, 0.6, -23.2)), wear(K.amber)(box(511, 543, 186.5, 197, 2, 0.6, 23.2)));
  // top rail with cross slots
  m(box(302, 545, 169, 183, 20, 2), K.steelD); for (let i = 0; i < 19; i++) m(box(304 + i * 12.75, 311 + i * 12.75, 159.5, 171, 23, 1.6), K.steelD);
  // rear sight: clamp, ears and an open aperture
  m(box(304, 340, 148, 162, 27, 2), K.steel); for (const s of [-1, 1]) m(side([[310, 150], [334, 150], [329, 127], [315, 127]], 4, 1, s * 10), K.steelD);
  m(at(new THREE.TorusGeometry(0.0055, 0.0018, 8, 16), 0, Y(138), Z(322)), K.steelD); m(box(319, 325, 143, 150, 6, 1), K.steelD);
  // lower receiver, selector, magazine well with a flared lip, bolt catch
  p(side([[297, 245], [528, 245], [528, 268], [541, 268], [541, 300], [428, 300], [424, 289], [386, 287], [322, 292], [297, 270]], 40, 4), K.olive);
  p(box(430, 543, 286, 301, 46, 3), K.oliveD); for (const s of [-1, 1]) m(box(434, 452, 263, 273, 3, 1, s * 21), K.steel);
  m(pin(344, 268, 6, 45), K.steel); m(box(344, 366, 265, 271, 3, 1, 22.5), K.bright); m(pin(505, 263, 6, 44), K.steel); m(pin(402, 268, 3.5, 43), K.steelD);
  // pistol grip with finger swell and stippling
  p(side([[322, 284], [386, 284], [379, 304], [372, 318], [366, 332], [350, 377], [291, 377], [303, 338], [309, 312]], 33, 7), K.olive); p(box(289, 351, 375, 381, 30, 2), K.black);
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) for (let j = 0; j < 4; j++) p(box(-i * 5.4 + 330 + j * 10, -i * 5.4 + 334 + j * 10, 303 + i * 11.5, 307 + i * 11.5, 2, 0.7, s * 16.6), K.oliveD);
  // trigger guard: one closed loop from the grip to the magazine well; one curved trigger blade
  m(tube([[0, Y(288), Z(384)], [0, Y(318), Z(377)], [0, Y(331), Z(384)], [0, Y(334), Z(398)], [0, Y(330), Z(413)], [0, Y(314), Z(421)], [0, Y(290), Z(421)]], [0.0036, 0.0036, 0.0036, 0.0036, 0.0036, 0.0036, 0.0036], 8), K.steelD);
  m(tube([[0, Y(284), Z(400)], [0, Y(297), Z(396)], [0, Y(309), Z(396)], [0, Y(320), Z(402)]], [0.0038, 0.0036, 0.0032, 0.0022], 8), K.bright);
  // barrel nut plate, ribbed handguard with side slots and a heat shield, under rail
  m(box(545, 563, 177, 265, 56, 4), K.steel);
  p(side([[561, 190], [762, 190], [762, 248], [750, 254], [561, 254]], 52, 9), K.olive); p(box(561, 762, 183, 193, 36, 3), K.oliveD);
  for (const s of [-1, 1]) for (let i = 0; i < 8; i++) { p(box(576 + i * 22.5, 586 + i * 22.5, 200, 242, 3, 1, s * 25.2), '#171c14'); }
  for (let i = 0; i < 8; i++) p(box(576 + i * 22.5, 586 + i * 22.5, 181.6, 184, 22, 0.8), '#171c14');
  m(box(558, 762, 252, 262, 18, 2), K.steelD); for (let i = 0; i < 15; i++) m(box(562 + i * 13.3, 569 + i * 13.3, 260, 270, 22, 1.5), K.steelD);
  // gas block with front sight post between two wings, gas tube, barrel, ribbed flash hider with a real bore
  m(box(753, 783, 180, 226, 30, 4), K.steel); m(box(757, 779, 168, 183, 20, 2), K.steel); m(rod(740, 756, 191, 4), K.steelD);
  for (const s of [-1, 1]) m(side([[760, 170], [778, 170], [774, 149], [764, 149]], 3, 0.9, s * 8), K.steelD); m(box(767, 771, 153, 170, 3, 0.8), K.bright);
  m(rod(560, 860, 213, 9.5), K.steelD); m(rod(780, 800, 213, 11.5), K.steel);
  m(rod(856, 868, 213, 15), K.steelD); m(at(new THREE.CylinderGeometry(0.0125, 0.0125, 0.044, 16, 1, true).rotateX(Math.PI / 2), 0, Y(213), Z(888)), K.black);
  for (let i = 0; i < 6; i++) { const a = (i / 6) * Math.PI * 2 + 0.26; m(at(chamferBox(0.009, 0.0075, 0.038, 0.0018), Math.cos(a) * 0.0168, Y(213) + Math.sin(a) * 0.0168, Z(884), 0, 0, a + Math.PI / 2), K.steelD); }
  m(at(new THREE.TorusGeometry(0.0155, 0.0046, 8, 18), 0, Y(213), Z(907)), K.steelD); m(at(new THREE.TorusGeometry(0.0165, 0.003, 8, 18), 0, Y(213), Z(886)), K.steel); m(at(cyl(0.007, 0.007, 0.01, 12).rotateX(Math.PI / 2), 0, Y(213), Z(866)), '#050607');
  // sling loops
  m(at(new THREE.TorusGeometry(0.011, 0.0022, 6, 14).rotateY(Math.PI / 2), 0, Y(262), Z(118)), K.steelD);
  // magazine: curved 30-round box, ribs, window with rounds, floor plate (its own mesh, it comes out on reload)
  const g = (q, c, k) => G.push(wear(c, k)(q));
  g(side([[443, 262], [522, 262], [523, 318], [529, 350], [540, 385], [481, 388], [464, 352], [449, 312]], 25, 3), '#39424b'); g(side([[477, 384], [543, 381], [545, 393], [480, 397]], 30, 2.5), K.steelD);
  for (const s of [-1, 1]) { g(box(456, 508, 306, 324, 2, 0.8, s * 12.6), '#0f1215'); for (let i = 0; i < 6; i++) g(box(460 + i * 8, 465 + i * 8, 308, 322, 2, 0.8, s * 13), K.brass); g(side([[458, 332], [463, 332], [492, 382], [486, 382]], 2, 0.7, s * 12.8), '#525d67'); g(side([[478, 330], [483, 330], [510, 381], [504, 381]], 2, 0.7, s * 12.8), '#525d67'); }
  g(box(447, 500, 255, 264, 12, 2), K.brass);
  return (cache = { metal: merge(M), poly: merge(P), mag: merge(G) });
}
export const RIFLE_ANCHORS = { grip: [0, 0, 0], fore: [0, Y(262), Z(640)], muzzle: [0, Y(213), Z(914)], eject: [-0.03, Y(207), Z(430)], butt: [0, Y(228), Z(63)], mag: [0, Y(350), Z(500)], charge: [0, Y(190), Z(276)], sight: [0, Y(138), Z(322)] };
let mats = null;
export function rifleMaterials() { return (mats ??= { metal: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.42, metalness: 0.55 }), poly: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.78, metalness: 0.02 }) }); }
export function createRifle() {
  const g = geos(), m = rifleMaterials(), root = new THREE.Group(), add = (geo, mat) => { const q = new THREE.Mesh(geo, mat); q.castShadow = true; q.receiveShadow = true; root.add(q); return q; };
  add(g.metal, m.metal); add(g.poly, m.poly); const mag = add(g.mag, m.metal), node = (n) => { const o = new THREE.Object3D(); o.position.set(...RIFLE_ANCHORS[n]); root.add(o); return o; };
  return { root, mag, muzzle: node('muzzle'), eject: node('eject') };
}
