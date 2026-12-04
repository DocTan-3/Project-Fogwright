// Rebuild web/assets/chars/*.glb from the Quaternius CC0 packs (the glb files are not committed).
// Usage: npm i @gltf-transform/core @gltf-transform/functions @gltf-transform/extensions
//        node pack-chars.mjs <free-packs folder> web/assets/chars
// Some pack .gltf files point at T_*_Normal_png.png: copy T_*_Normal.png to that name first.
import { NodeIO } from '@gltf-transform/core';
import { ALL_EXTENSIONS } from '@gltf-transform/extensions';
import { prune, dedup } from '@gltf-transform/functions';
const [P, OUT] = process.argv.slice(2);
const io = new NodeIO().registerExtensions(ALL_EXTENSIONS);
const UBC = P + '/universal-base-characters';
async function body(src, dst) {
  const d = await io.read(src);
  for (const t of d.getRoot().listTextures()) if (/Normal|Roughness/.test(t.getURI() + t.getName())) t.dispose();
  await d.transform(prune(), dedup());
  await io.write(OUT + '/' + dst, d);
}
await body(UBC + '/base-characters/Superhero_Male_FullBody.gltf', 'body_m.glb');
await body(UBC + '/base-characters/Superhero_Female_FullBody.gltf', 'body_f.glb');
for (const h of ['Hair_SimpleParted', 'Hair_Buzzed', 'Hair_Long', 'Hair_Buns', 'Hair_Beard', 'Eyebrows_Regular']) {
  const d = await io.read(`${UBC}/hair-rigged-to-head-bone/${h}.gltf`);
  for (const t of d.getRoot().listTextures()) if (/Normal/.test(t.getURI() + t.getName())) t.dispose();
  await d.transform(prune()); await io.write(`${OUT}/${h}.glb`, d);
}
// Animations: UAL1 + UAL2 clips on one mannequin skeleton.
const KEEP = new Set(['Idle_Loop','Jog_Fwd_Loop','Walk_Loop','Sprint_Loop','Death01','Hit_Chest','Hit_Head','Roll','Punch_Cross','Sword_Attack','Sword_Idle','Spell_Simple_Shoot','Consume','Hit_Knockback','OverhandThrow','Sword_Block','Sword_Dash','Sword_Heavy_Combo','Sword_Regular_A','Sword_Regular_B','Sword_Regular_C','Zombie_Idle_Loop','Zombie_Scratch','Zombie_Walk_Fwd_Loop','Idle_Shield_Loop','Shield_Dash']);
const a = await io.read(P + '/universal-animation-library/UAL1_Standard.glb');
const b = await io.read(P + '/universal-animation-library-2/UAL2_Standard.glb');
const A = a.getRoot(), buf = A.listBuffers()[0];
const byName = Object.fromEntries(A.listNodes().map((n) => [n.getName(), n]));
for (const an of A.listAnimations()) if (!KEEP.has(an.getName())) an.dispose();
for (const an of b.getRoot().listAnimations()) {
  if (!KEEP.has(an.getName()) || A.listAnimations().some((x) => x.getName() === an.getName())) continue;
  const na = a.createAnimation(an.getName());
  for (const ch of an.listChannels()) {
    const node = byName[ch.getTargetNode()?.getName()]; if (!node) continue;
    const s = ch.getSampler();
    const cp = (acc) => a.createAccessor().setType(acc.getType()).setArray(acc.getArray().slice()).setBuffer(buf);
    const ns = a.createAnimationSampler().setInput(cp(s.getInput())).setOutput(cp(s.getOutput())).setInterpolation(s.getInterpolation());
    na.addSampler(ns).addChannel(a.createAnimationChannel().setTargetNode(node).setTargetPath(ch.getTargetPath()).setSampler(ns));
  }
}
// Rotations only, plus pelvis translation.
for (const an of A.listAnimations()) for (const ch of an.listChannels()) {
  const p = ch.getTargetPath(), n = ch.getTargetNode()?.getName();
  if (p === 'scale' || (p === 'translation' && n !== 'pelvis' && n !== 'root')) { ch.getSampler().dispose(); ch.dispose(); }
}
for (const m of A.listMeshes()) m.dispose();
for (const t of A.listTextures()) t.dispose();
await a.transform(prune({ keepLeaves: true }));
await io.write(OUT + '/anims.glb', a);
console.log('ok', A.listAnimations().length);
