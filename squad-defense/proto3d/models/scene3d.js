// Light, sky and air for the prototype, shared by the game and the model viewer.
import * as THREE from 'three';
export const FOG = new THREE.Color('#b08a68');
export function setupScene(scene, { shadow = 2048, range = 34 } = {}) {
  scene.fog = new THREE.FogExp2(FOG, 0.0105);
  const sun = new THREE.DirectionalLight('#ffd9a8', 3.6), dir = new THREE.Vector3(-0.62, 0.62, 0.48).normalize();
  sun.castShadow = shadow > 0;
  if (shadow) { sun.shadow.mapSize.set(shadow, shadow); const c = sun.shadow.camera; c.left = -range; c.right = range; c.top = range; c.bottom = -range; c.near = 1; c.far = 140; sun.shadow.bias = -0.0006; sun.shadow.normalBias = 0.035; }
  scene.add(sun, sun.target);
  const hemi = new THREE.HemisphereLight('#b4c4da', '#8a6248', 1.35); scene.add(hemi);
  const sky = new THREE.Mesh(new THREE.SphereGeometry(400, 32, 18), new THREE.ShaderMaterial({
    side: THREE.BackSide, depthWrite: false, fog: false, uniforms: { sunDir: { value: dir }, fogC: { value: FOG } },
    vertexShader: 'varying vec3 vD; void main(){ vD = normalize(position); vec4 p = projectionMatrix * mat4(mat3(modelViewMatrix)) * vec4(position,1.); gl_Position = p.xyww; }',
    fragmentShader: `varying vec3 vD; uniform vec3 sunDir, fogC;
      float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5453); }
      float n(vec2 p){ vec2 i=floor(p),f=fract(p); f=f*f*(3.-2.*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
      void main(){ vec3 d = normalize(vD); float e = max(d.y,0.); vec3 c = mix(fogC, vec3(.20,.26,.36), pow(smoothstep(0.,.75,e),.62));
      float s = max(dot(d,sunDir),0.); c += vec3(1.,.62,.3)*pow(s,7.)*.28 + vec3(1.,.85,.6)*pow(s,900.)*9.;
      vec2 u = d.xz/(d.y+.16); float cl = n(u*1.1)*.5+n(u*2.7)*.3+n(u*6.)*.2; c = mix(c, vec3(.78,.62,.48), smoothstep(.52,.82,cl)*.42*smoothstep(.02,.3,e));
      gl_FragColor = vec4(c,1.);\n#include <tonemapping_fragment>\n#include <colorspace_fragment>\n}` }));
  sky.frustumCulled = false; sky.renderOrder = -1; scene.add(sky);
  // keep the shadow box around what the camera looks at, snapped so shadows do not shimmer
  const follow = (x, y, z) => { const q = (2 * range) / (shadow || 1024) * 8; x = Math.round(x / q) * q; z = Math.round(z / q) * q; sun.target.position.set(x, y, z); sun.position.set(x, y, z).addScaledVector(dir, 70); sun.target.updateMatrixWorld(); };
  follow(0, 0, 0);
  return { sun, hemi, sky, follow, sunDir: dir };
}
export function setupRenderer(renderer) { renderer.shadowMap.enabled = true; renderer.shadowMap.type = THREE.PCFShadowMap; renderer.toneMapping = THREE.ACESFilmicToneMapping; renderer.toneMappingExposure = 1.0; }
// Soft reflections for metal and shell: the sky and warm ground, prefiltered once.
export function setupReflections(renderer, scene, strength = 0.55) {
  const s = new THREE.Scene(), pm = new THREE.PMREMGenerator(renderer), { sky } = setupScene(s, { shadow: 0 }); s.fog = null; sky.scale.setScalar(0.1);
  const g = new THREE.Mesh(new THREE.CircleGeometry(39, 24).rotateX(-Math.PI / 2), new THREE.MeshBasicMaterial({ color: '#5e4433' })); g.position.y = -1.5; s.add(g);
  scene.environment = pm.fromScene(s, 0.03, 0.1, 100).texture; scene.environmentIntensity = strength; pm.dispose();
}
