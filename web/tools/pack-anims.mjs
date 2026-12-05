import { NodeIO } from '@gltf-transform/core';
import { prune, dedup, resample, quantize } from '@gltf-transform/functions';
import sharp from 'sharp';
const [,, mode, out, ...ins] = process.argv;
const io = new NodeIO();
async function shrinkTextures(doc, size) {
  for (const t of doc.getRoot().listTextures()) {
    const buf = await sharp(Buffer.from(t.getImage())).resize(size, size).jpeg({ quality: 82 }).toBuffer();
    t.setImage(new Uint8Array(buf)); t.setMimeType('image/jpeg'); t.setURI('');
  }
}
function stripPBR(doc) {
  for (const m of doc.getRoot().listMaterials()) { m.setNormalTexture(null); m.setMetallicRoughnessTexture(null); m.setOcclusionTexture(null); }
  for (const mesh of doc.getRoot().listMeshes()) for (const p of mesh.listPrimitives()) {
    for (const s of p.listSemantics()) if (!['POSITION','NORMAL','TEXCOORD_0','JOINTS_0','WEIGHTS_0'].includes(s)) p.setAttribute(s, null);
  }
}
if (mode === 'mesh') {
  const doc = await io.read(ins[0]);
  stripPBR(doc); await doc.transform(prune(), dedup());
  await shrinkTextures(doc, Number(process.env.TEX || 1024));
  await io.write(out, doc);
} else if (mode === 'anims') {
  const keep = process.env.KEEP.split(',');
  const docs = [];
  for (const f of ins) docs.push(await io.read(f));
  const base = docs[0];
  // Merge clips from other docs by copying channels onto base nodes by name.
  const byName = new Map(base.getRoot().listNodes().map((n) => [n.getName(), n]));
  const buf = base.getRoot().listBuffers()[0];
  for (const d of docs.slice(1)) for (const a of d.getRoot().listAnimations()) {
    if (!keep.includes(a.getName())) continue;
    const na = base.createAnimation(a.getName());
    for (const c of a.listChannels()) {
      const s = c.getSampler(), tn = byName.get(c.getTargetNode().getName()); if (!tn) continue;
      const inp = base.createAccessor().setType(s.getInput().getType()).setArray(s.getInput().getArray().slice()).setBuffer(buf);
      const outp = base.createAccessor().setType(s.getOutput().getType()).setArray(s.getOutput().getArray().slice()).setBuffer(buf);
      const ns = base.createAnimationSampler().setInput(inp).setOutput(outp).setInterpolation(s.getInterpolation());
      na.addSampler(ns); na.addChannel(base.createAnimationChannel().setSampler(ns).setTargetNode(tn).setTargetPath(c.getTargetPath()));
    }
  }
  for (const a of base.getRoot().listAnimations()) if (!keep.includes(a.getName())) { for (const c of a.listChannels()) c.dispose(); for (const sm of a.listSamplers()) sm.dispose(); a.dispose(); }
  // Keep rotations for every bone, translation only for root/pelvis, no scale.
  for (const a of base.getRoot().listAnimations()) for (const c of a.listChannels()) {
    const n = c.getTargetNode().getName(), path = c.getTargetPath();
    if (path === 'scale' || (path === 'translation' && !['root', 'pelvis'].includes(n))) { c.getSampler().dispose(); c.dispose(); }
  }
  // Drop the mannequin mesh; keep the skeleton nodes.
  for (const n of base.getRoot().listNodes()) { if (n.getMesh()) { n.setMesh(null); n.setSkin(null); } }
  await base.transform(prune({ keepLeaves: true }), resample({ tolerance: 0.0005 }), prune({ keepLeaves: true }));
  for (const acc of base.getRoot().listAccessors()) if (acc.listParents().filter((p) => p.propertyType !== 'Root' && !p.isDisposed()).length === 0) acc.dispose();
  await io.write(out, base);
}
