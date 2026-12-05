// The Farhallow building kit: one generator for every plan building type, sized from the floorplan footprint.
// Local frame: centred on the footprint, door side toward +z, ridge along x. Returns a group with userData.footprint.
import * as THREE from 'three';
import { M } from './materials.js';
import { box, place, rng, shadowed } from './util.js';
import BT from './building_types.js';
import { stoneBlock, thatchRoof, gable, windowUnit, doorUnit, chimney, lantern } from './buildings.js';

const SPEC = {
  // wall: stone|tar, roof: thatch|dark|shingle, storeys, win: windows on the front per storey, lit: lit windows
  inn:                  { wall: 'stone', roof: 'thatch', storeys: 2, win: 4, lit: 3, chim: 2, door: M.doorBlue, sign: true },
  merchant_house:       { wall: 'stone', roof: 'shingle', storeys: 2, win: 4, lit: 2, chim: 2, door: M.shutterGreen, rich: true },
  merchant_house_small: { wall: 'stone', roof: 'shingle', storeys: 2, win: 3, lit: 2, chim: 1, door: M.shutterGreen, rich: true },
  cottage:              { wall: 'stone', roof: 'thatch', storeys: 1, win: 2, lit: 1, chim: 1, door: M.doorBlue },
  street_house:         { wall: 'stone', roof: 'dark', storeys: 2, win: 2, lit: 1, chim: 1, door: M.shutterGreen },
  farmstead:            { wall: 'stone', roof: 'dark', storeys: 1, win: 3, lit: 1, chim: 1, door: M.woodDark },
};

export function house(type, w, d, seed = 1) {
  const g = new THREE.Group(), r = rng(seed * 7 + 3);
  const kind = SPEC[type] ? 'house' : type;
  if (kind === 'house') {
    const s = SPEC[type], h1 = s.rich ? 3.1 : s.storeys === 2 ? 2.9 : 2.5, h2 = s.storeys === 2 ? 2.3 : 0, H = h1 + h2;
    g.add(stoneBlock(w, h1, d, seed + 20, s.rich ? M.stoneWarm : M.stone));
    if (h2) { const up = box(w + 0.3, h2, d + 0.3, s.rich ? M.stoneWarm : M.tar, { uv: 1.6, jit: 0.02, seg: 2, seed }); up.position.y = h1 + h2 / 2; g.add(up); g.add(place(box(w + 0.4, 0.22, d + 0.4, M.woodDark, { uv: 2 }), 0, h1 + 0.05, 0)); }
    const mat = s.roof === 'dark' ? M.thatchDark : s.roof === 'shingle' ? M.ridge : M.thatch;
    const roof = thatchRoof({ L: w + 0.6, D: d + (h2 ? 0.3 : 0), pitch: s.roof === 'shingle' ? 40 : 50, oh: 0.5, seed: seed + 1, mat, patches: s.rich ? 0 : 1 });
    roof.group.position.y = H; g.add(roof.group);
    for (const sx of [-1, 1]) { const gb = gable(d + (h2 ? 0.3 : 0.05), roof.ridgeY - 0.05, 0.4, s.rich ? M.stoneWarm : M.stone, 2.2); gb.rotation.y = Math.PI / 2; gb.position.set(sx * (w / 2 - 0.2), H, 0); g.add(gb); }
    for (let i = 0; i < s.chim; i++) { const ch = chimney(H + roof.ridgeY + 0.7, seed + i * 3); ch.position.set((i ? -1 : 1) * (w / 2 - 0.7), 0, (i ? 0.3 : -0.3) * d / 4); g.add(ch); (g.userData.smoke ||= []).push(ch.position.clone().add(ch.userData.smokeTop)); }
    const pd = BT[type] && BT[type].doors.find((q) => q[1] === 0 && q[4] === 'd'); const dx = pd ? Math.max(-w / 2 + 1, Math.min(w / 2 - 1, w / 2 - pd[0])) : (r() - 0.5) * w * 0.3; g.userData.doorX = dx;
    const dw = type === 'inn' ? 2.2 : s.rich ? 1.6 : 1.4, dh = type === 'inn' ? 2.5 : 2.2;
    const door = doorUnit(dw, dh, { mat: s.door }); door.position.set(dx, 0, d / 2 + (h2 ? 0.17 : 0.02)); g.add(door); (g.userData.doors ||= []).push({ leaf: door.userData.leaf, x: dx, z: d / 2 + 0.6, w: dw });
    // a plank hood over the door on two brackets, and a worn stone step
    const hood = box(dw + 1.0, 0.1, 1.1, M.woodDark, { uv: 1.4, jit: 0.02 }); hood.position.set(dx, dh + 0.55, d / 2 + (h2 ? 0.17 : 0.02) + 0.5); hood.rotation.x = 0.16; g.add(hood);
    for (const sx of [-1, 1]) { const br = box(0.1, 0.1, 0.9, M.woodDark, { uv: 1 }); br.position.set(dx + sx * (dw / 2 + 0.3), dh + 0.2, d / 2 + (h2 ? 0.17 : 0.02) + 0.45); br.rotation.x = -0.5; g.add(br); }
    g.add(place(box(dw + 0.6, 0.18, 0.7, M.stoneDark, { uv: 1.2, jit: 0.04, seg: 2 }), dx, 0.09, d / 2 + (h2 ? 0.17 : 0.02) + 0.55));
    // half-timbering on the upper storey of the common houses
    if (h2 && !s.rich) for (const sz of [1, -1]) {
      const zf = sz * (d / 2 + 0.16 + (sz > 0 ? 0 : 0));
      for (let x = -w / 2 + 0.3; x <= w / 2 - 0.2; x += 1.7) g.add(place(box(0.14, h2, 0.08, M.woodDark, { uv: 1 }), x, h1 + 0.3 + h2 / 2, zf + sz * 0.02));
      for (const yy of [0.35, h2 * 0.55, h2 - 0.05]) g.add(place(box(w + 0.3, 0.12, 0.08, M.woodDark, { uv: 1 }), 0, h1 + 0.3 + yy, zf + sz * 0.02));
    }
    // dormers in the front roof slope of two-storey houses
    if (h2) { const tn = Math.tan(THREE.MathUtils.degToRad(s.roof === 'shingle' ? 40 : 50)), nD = w > 11 ? 3 : w > 8 ? 2 : 1;
      for (let i = 0; i < nD; i++) { const x = -w / 2 + (i + 0.5) * w / nD + (r() - 0.5) * 0.5, zz = d / 2 - 1.35, y0 = H + 1.35 * tn;
        g.add(place(box(1.2, 1.1, 1.1, s.rich ? M.stoneWarm : M.tar, { uv: 1.4, jit: 0.02 }), x, y0 + 0.35, zz));
        for (const sg of [-1, 1]) { const sl = box(0.85, 0.08, 1.15, M.thatchDark, { uv: 1 }); sl.rotation.z = -sg * 0.6; sl.position.set(x + sg * 0.34, y0 + 1.14, zz); g.add(sl); }
        const dwin = windowUnit(0.55, 0.6, { lit: i === 1 && s.lit > 2, shutter: s.rich ? M.shutterGreen : M.shutterRed, seed: seed + 40 + i }); dwin.position.set(x, y0 + 0.3, zz + 0.57); g.add(dwin); } }
    // a rear lean-to store on the bigger houses
    if (w >= 10) { const ld = 2.2, lh = h1 * 0.7; g.add(place(box(w * 0.55, lh, ld, M.tarV, { uv: 1.4, jit: 0.03, seg: 2 }), (r() < 0.5 ? -1 : 1) * w * 0.12, lh / 2, -d / 2 - ld / 2 + 0.15));
      const ls = box(w * 0.55 + 0.5, 0.1, ld + 0.7, M.thatchDark, { uv: 1.2, jit: 0.03 }); ls.rotation.x = -0.28; ls.position.set(g.children[g.children.length - 1].position.x, lh + 0.35, -d / 2 - ld / 2 + 0.2); g.add(ls); }
    for (let st = 0; st < s.storeys; st++) for (let i = 0; i < s.win; i++) {
      const x = -w / 2 + (i + 0.5) * w / s.win; if (st === 0 && Math.abs(x - dx) < dw / 2 + 0.7) continue;
      const wu = windowUnit(0.7, 0.75, { lit: (st * s.win + i) % 2 === 0 && (st * s.win + i) / 2 < s.lit, shutter: s.rich ? M.shutterGreen : M.shutterRed, askew: !s.rich && r() < 0.3, seed: seed + i + st * 9 });
      wu.position.set(x, st ? h1 + 1.2 : 1.35, d / 2 + (st && h2 ? 0.18 : 0.03)); g.add(wu);
    }
    if (s.sign) { const l = lantern({ arm: 0.6, intensity: 0, light: false }); l.position.set(dx + 1.4, 2.7, d / 2 + 0.3); g.add(l); const sg = box(0.9, 0.7, 0.06, M.sign, { uv: 1 }); sg.position.set(dx - 1.6, 2.6, d / 2 + 0.55); g.add(sg); }
  } else if (kind === 'workshop') { // smithy: stone back wall, open work bay at the front, big chimney
    g.add(place(box(w, 3, 0.5, M.stone, { uv: 2, jit: 0.05, seg: 3 }), 0, 1.5, -d / 2 + 0.25));
    for (const sx of [-1, 1]) g.add(place(box(0.5, 3, d, M.stone, { uv: 2, jit: 0.05, seg: 3 }), sx * (w / 2 - 0.25), 1.5, 0));
    for (const sx of [-1, 1]) g.add(place(box(0.3, 3.4, 0.3, M.woodDark, { uv: 1 }), sx * (w / 2 - 0.3), 1.7, d / 2 - 0.3));
    const roof = thatchRoof({ L: w + 0.4, D: d, pitch: 38, oh: 0.5, seed: seed + 2, mat: M.thatchDark }); roof.group.position.y = 3.2; g.add(roof.group);
    const ch = chimney(7, seed); ch.position.set(w / 2 - 1.6, 0, -d / 2 + 1.2); ch.scale.set(1.5, 1, 1.5); g.add(ch); g.userData.smoke = [ch.position.clone().add(ch.userData.smokeTop)];
    const glow = new THREE.Mesh(new THREE.PlaneGeometry(1.0, 0.7), new THREE.MeshBasicMaterial({ color: 0xff7a2a })); glow.position.set(w / 2 - 1.6, 0.9, -d / 2 + 1.75); g.add(glow);
  } else if (kind === 'store' || kind === 'granary') { // plank barn; the granary on staddle stones
    const lift = kind === 'granary' ? 0.55 : 0, h = 2.6;
    g.add(place(box(w, h, d, M.tarV, { uv: 1.4, jit: 0.03, seg: 2 }), 0, lift + h / 2, 0));
    if (lift) for (const [sx, sz] of [[-1, -1], [1, -1], [-1, 1], [1, 1], [0, -1], [0, 1]]) g.add(place(box(0.45, lift, 0.45, M.stoneDark, { uv: 1 }), sx * (w / 2 - 0.5), lift / 2, sz * (d / 2 - 0.5)));
    const roof = thatchRoof({ L: w + 0.4, D: d, pitch: 42, oh: 0.5, seed: seed + 2, mat: M.thatchDark }); roof.group.position.y = lift + h; g.add(roof.group);
    for (const sx of [-1, 1]) { const gb = gable(d, roof.ridgeY - 0.05, 0.12, M.tarV, 1.4); gb.rotation.y = Math.PI / 2; gb.position.set(sx * (w / 2 - 0.08), lift + h, 0); g.add(gb); }
    const dr = doorUnit(kind === 'store' ? 2.4 : 1.4, 2.2, { mat: M.woodDark, lintel: M.woodDark }); dr.position.set(0, lift, d / 2 + 0.02); g.add(dr); (g.userData.doors ||= []).push({ leaf: dr.userData.leaf, x: 0, z: d / 2 + 0.6, w: 1.4 });
    if (lift) g.add(place(box(1.4, 0.1, 1.0, M.wood, { uv: 1 }), 0, lift * 0.5, d / 2 + 0.6));
  } else if (kind === 'smokehouse') {
    g.add(stoneBlock(w, 0.6, d, 55, M.stoneDark)); g.add(place(box(w - 0.1, 2.0, d - 0.1, M.tarV, { uv: 1.4, jit: 0.03, seg: 2 }), 0, 1.6, 0));
    const roof = thatchRoof({ L: w + 0.4, D: d, pitch: 45, oh: 0.4, seed: seed + 4, mat: M.thatchDark }); roof.group.position.y = 2.6; g.add(roof.group);
    g.add(place(box(1.2, 0.5, 0.9, M.tar, { uv: 1 }), 0, 2.6 + roof.ridgeY + 0.15, 0)); g.userData.smoke = [new THREE.Vector3(0, 2.6 + roof.ridgeY + 0.8, 0)];
    const dr = doorUnit(1.0, 1.7, { mat: M.woodDark, lintel: M.woodDark }); dr.position.set(0, 0.6, d / 2 + 0.02); dr.scale.setScalar(0.95); g.add(dr);
  } else if (kind === 'boat_shed') { // open to the shore along the front, hull on trestles inside
    g.add(place(box(w, 2.6, 0.3, M.tarV, { uv: 1.4, seg: 2 }), 0, 1.3, -d / 2 + 0.15));
    for (const sx of [-1, 1]) g.add(place(box(0.3, 2.6, d, M.tarV, { uv: 1.4, seg: 2 }), sx * (w / 2 - 0.15), 1.3, 0));
    for (const sx of [-0.5, 0, 0.5]) g.add(place(box(0.25, 3.0, 0.25, M.woodDark, { uv: 1 }), sx * (w - 0.5), 1.5, d / 2 - 0.2));
    const roof = thatchRoof({ L: w + 0.5, D: d, pitch: 36, oh: 0.5, seed: seed + 2, mat: M.thatchDark }); roof.group.position.y = 2.8; g.add(roof.group);
    for (const z of [-0.8, 0.8]) g.add(place(box(0.2, 0.6, 0.2, M.woodDark, { uv: 1 }), -1.4, 0.3, z), place(box(0.2, 0.6, 0.2, M.woodDark, { uv: 1 }), 1.4, 0.3, z));
    g.add(place(box(4.0, 0.7, 1.4, M.tar, { uv: 1, jit: 0.04, seg: 3 }), 0, 1.1, 0));
  } else if (kind === 'salt_works') { // boiling hut and the drying pans
    const hd = 5; g.add(stoneBlock(w, 2.2, hd, 33)); const roof = thatchRoof({ L: w + 0.4, D: hd, pitch: 45, oh: 0.4, seed: seed + 2, mat: M.thatchDark }); roof.group.position.set(0, 2.2, -d / 2 + hd / 2); g.children[0].position.z = -d / 2 + hd / 2; g.add(roof.group);
    const ch = chimney(4.6, seed); ch.position.set(w / 2 - 0.8, 0, -d / 2 + hd / 2); g.add(ch); g.userData.smoke = [ch.position.clone().add(ch.userData.smokeTop)];
    for (const sx of [-1, 1]) g.add(place(box(2.2, 0.3, 2.4, M.iron, { uv: 1 }), sx * 1.4, 0.15, d / 2 - 1.6));
    const dr = doorUnit(1.2, 1.9, { mat: M.woodDark }); dr.position.set(0, 0, -d / 2 + hd + 0.02); g.add(dr);
  } else if (kind === 'guard_post') { // small stone post with a bell frame beside it
    g.add(stoneBlock(w, 3, d, 61)); const roof = thatchRoof({ L: w + 0.5, D: d, pitch: 50, oh: 0.4, seed: seed + 2, mat: M.thatchDark }); roof.group.position.y = 3; g.add(roof.group);
    const dr = doorUnit(1.0, 2.0, { mat: M.woodDark }); dr.position.set(0, 0, d / 2 + 0.02); g.add(dr);
    for (const sx of [-0.45, 0.45]) g.add(place(box(0.18, 2.6, 0.18, M.woodDark, { uv: 1 }), w / 2 + 1.4 + sx, 1.3, 0));
    g.add(place(box(1.2, 0.18, 0.18, M.woodDark, { uv: 1 }), w / 2 + 1.4, 2.6, 0)); g.add(place(new THREE.Mesh(new THREE.ConeGeometry(0.28, 0.5, 8), M.iron), w / 2 + 1.4, 2.25, 0));
  } else if (kind === 'merrith_shrine') { // small stone shrine, steep slate-grey roof, bench at the door
    g.add(stoneBlock(w, 3.2, d, 71, M.stoneWarm)); const roof = thatchRoof({ L: w + 0.6, D: d + 0.3, pitch: 58, oh: 0.4, seed: seed + 2, mat: M.ridge }); roof.group.position.y = 3.2; g.add(roof.group);
    for (const sx of [-1, 1]) { const gb = gable(d + 0.3, roof.ridgeY - 0.05, 0.4, M.stoneWarm, 2.2); gb.rotation.y = Math.PI / 2; gb.position.set(sx * (w / 2 - 0.2), 3.2, 0); g.add(gb); }
    const dr = doorUnit(1.2, 2.2, { mat: M.doorBlue }); dr.position.set(0, 0, d / 2 + 0.02); g.add(dr);
    g.add(place(box(1.8, 0.45, 0.5, M.stoneDark, { uv: 1, jit: 0.03 }), 1.1, 0.22, d / 2 + 0.9));
    const l = new THREE.Mesh(new THREE.SphereGeometry(0.12, 6, 5), M.glassWarm); l.position.set(-1.0, 1.0, d / 2 + 0.8); g.add(l);
  } else if (kind === 'hen_house') {
    g.add(place(box(w, 1.8, 3, M.tarV, { uv: 1.4, jit: 0.03 }), 0, 0.9, -d / 2 + 1.5));
    const roof = thatchRoof({ L: w + 0.3, D: 3, pitch: 35, oh: 0.3, seed: seed + 2, mat: M.thatchDark }); roof.group.position.set(0, 1.8, -d / 2 + 1.5); g.add(roof.group);
  } else { // plain box fallback
    g.add(stoneBlock(w, 2.6, d, seed)); const roof = thatchRoof({ L: w + 0.4, D: d, pitch: 48, seed }); roof.group.position.y = 2.6; g.add(roof.group);
  }
  g.userData.footprint = [{ x: 0, z: 0, w: w + 0.4, d: d + 0.4 }];
  g.userData.w = w; g.userData.d = d;
  return shadowed(g);
}
