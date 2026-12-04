// Shared materials. Lambert keeps phones happy; the painted textures carry the look.
import * as THREE from 'three';
import * as T from './textures.js';

const lam = (opts) => new THREE.MeshLambertMaterial(opts);

export const M = {
  stone: lam({ map: T.drystone(1) }),
  stoneDark: lam({ map: T.drystone(9, -10), color: 0xb8b0a8 }),
  stoneWarm: lam({ map: T.drystone(4, 8), color: 0xd8ccbc }),
  tar: lam({ map: T.tarredTimber(2) }),
  tarV: lam({ map: T.tarredTimber(3, false) }),
  wood: lam({ map: T.greyWood(3) }),
  woodDark: lam({ map: T.greyWood(5), color: 0x8a7a6a }),
  thatch: lam({ map: T.heatherThatch(4), side: THREE.DoubleSide, vertexColors: true }),
  thatchDark: lam({ map: T.heatherThatch(7), color: 0xa89c94, side: THREE.DoubleSide, vertexColors: true }),
  rock: lam({ map: T.rockTex(17), color: 0x6e6a62 }),
  patchCloth: lam({ map: T.cloth(5), color: 0x5e584a }),
  ridge: lam({ map: T.heatherThatch(7), color: 0x8a8078 }),
  rope: lam({ color: 0x3e3228, map: T.cloth(3) }),
  iron: lam({ map: T.rust(6) }),
  glassWarm: new THREE.MeshBasicMaterial({ color: 0xffb35a }),
  glassDim: lam({ color: 0x24221f, emissive: 0x3a2410 }),
  windowDark: lam({ color: 0x15130f }),
  doorBlue: lam({ map: T.greyWood(12), color: 0x6c7f88 }),   // faded blue paint
  shutterRed: lam({ map: T.greyWood(13), color: 0x9a6458 }),  // faded red paint
  shutterGreen: lam({ map: T.greyWood(14), color: 0x74806a }),
  sign: lam({ map: T.innSign() }),
  net: lam({ color: 0x4a4436, transparent: true, opacity: 0.85, side: THREE.DoubleSide }),
  sailcloth: lam({ map: T.cloth(4), color: 0x8c8270, side: THREE.DoubleSide }),
  sootBlob: new THREE.MeshBasicMaterial({ color: 0x000000, transparent: true, opacity: 0.35, depthWrite: false }),
};
