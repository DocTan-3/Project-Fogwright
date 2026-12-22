// Model viewer used for the art self-checks: window.shot({ ... }) renders one frame.
import * as THREE from 'three';
import { setupScene, setupRenderer, setupReflections } from '../models/scene3d.js';
import { buildTerrain } from '../models/terrain3d.js';
import { generateOpMap } from '../../src/opmap.js';
import * as M from './viewer-models.js';
const renderer = new THREE.WebGLRenderer({ antialias: true, preserveDrawingBuffer: true }); setupRenderer(renderer); document.body.append(renderer.domElement); document.body.style.margin = 0;
let cache = {};
window.shot = (o) => {
  const { w = 1280, h = 720, pos, look, fov = 50 } = o; renderer.setSize(w, h);
  const scene = new THREE.Scene(), env = setupScene(scene, { range: o.range ?? 34 });
  setupReflections(renderer, scene);
  const cam = new THREE.PerspectiveCamera(fov, w / h, 0.05, 500);
  let T = null;
  if (o.seed) { T = cache[o.seed] ??= (() => { const map = generateOpMap(o.seed, { w: 112, h: 84, objectives: 2, biomes: 1 }); return { map, t: buildTerrain(map) }; })(); scene.add(T.t.group); if (M.dress) M.dress(scene, T.map, T.t); }
  else if (o.plain) { scene.background = new THREE.Color('#8d8478'); scene.fog = null; env.sky.visible = false; const g = new THREE.Mesh(new THREE.CircleGeometry(30, 40).rotateX(-Math.PI / 2), new THREE.MeshStandardMaterial({ color: '#8d8478', roughness: 1 })); g.receiveShadow = true; scene.add(g); }
  const y0 = T ? T.t.heightAt(look[0], look[2]) : 0;
  for (const it of o.items ?? []) M.add(scene, it, T);
  cam.position.set(pos[0], pos[1] + (o.abs ? 0 : y0), pos[2]); cam.lookAt(look[0], look[1] + (o.abs ? 0 : y0), look[2]); env.follow(look[0], y0, look[2]);
  if (o.ortho) { const s = o.ortho, c2 = new THREE.OrthographicCamera(-s * w / h, s * w / h, s, -s, 0.01, 200); c2.position.copy(cam.position); c2.quaternion.copy(cam.quaternion); renderer.render(scene, c2); } else renderer.render(scene, cam);
  return { calls: renderer.info.render.calls, tris: renderer.info.render.triangles };
};
window.ready = true;
