// Ground indicators. Red for enemy attacks (they fill up until the hit lands),
// pale gold for the player's own aim preview. One shader draws circles, cones and lines.
import * as THREE from 'three';

const vert = `varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position,1.0); }`;
const frag = `
  varying vec2 vUv;
  uniform vec3 uColor; uniform float uFill, uShape, uHalf, uAlpha, uTime;
  void main(){
    vec2 p = (vUv - 0.5) * 2.0;
    float a = 0.0, edge = 0.0, filled = 0.0;
    if (uShape < 0.5) {                       // circle
      float r = length(p); if (r > 1.0) discard;
      edge = smoothstep(0.90, 0.97, r);
      filled = step(r, uFill);
      a = 0.22 + filled * 0.28 + edge * 0.6;
      a *= 0.85 + 0.15 * sin(r * 30.0 - uTime * 6.0) * (1.0 - filled);
    } else if (uShape < 1.5) {                // cone from the centre, opening toward +v
      float r = length(p); float ang = atan(p.x, p.y);
      if (r > 1.0 || abs(ang) > uHalf) discard;
      edge = max(smoothstep(0.92, 0.98, r), smoothstep(uHalf - 0.06, uHalf, abs(ang)));
      filled = step(r, uFill);
      a = 0.2 + filled * 0.3 + edge * 0.6;
    } else {                                  // line, from v = -1 (caster) to v = +1
      float t = (p.y + 1.0) * 0.5;
      edge = max(smoothstep(0.85, 0.95, abs(p.x)), smoothstep(0.96, 1.0, t));
      filled = step(t, uFill);
      a = 0.18 + filled * 0.32 + edge * 0.6;
      // chevrons pointing along the charge
      float chev = step(0.75, fract(t * 6.0 + abs(p.x) * 0.6 - uTime * 1.5));
      a += chev * 0.12 * (1.0 - filled);
    }
    gl_FragColor = vec4(uColor * (1.0 + edge * 0.6), a * uAlpha);
  }`;

const geo = new THREE.PlaneGeometry(1, 1).rotateX(-Math.PI / 2); // uv.y grows toward -z

export const RED = new THREE.Color(0.95, 0.12, 0.08);
export const AIM = new THREE.Color(0.55, 0.8, 1.0); // the player's own indicator: cold blue-white, never mistaken for an enemy's

// shape: 'circle' {r}, 'cone' {r, angle (deg)}, 'line' {w, len}
export function makeTelegraph(shape, size, color = RED) {
  const u = {
    uColor: { value: color.clone() }, uFill: { value: 0 }, uAlpha: { value: 1 }, uTime: { value: 0 },
    uShape: { value: shape === 'circle' ? 0 : shape === 'cone' ? 1 : 2 },
    uHalf: { value: THREE.MathUtils.degToRad((size.angle || 90) / 2) },
  };
  const mat = new THREE.ShaderMaterial({ uniforms: u, vertexShader: vert, fragmentShader: frag, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -4 });
  const mesh = new THREE.Mesh(geo, mat);
  const g = new THREE.Group(); g.add(mesh);
  if (shape === 'line') { mesh.scale.set(size.w, 1, size.len); mesh.position.z = -size.len / 2; }
  else { mesh.scale.set(size.r * 2, 1, size.r * 2); }
  mesh.renderOrder = 5; mesh.position.y = 0.09;
  g.userData.u = u;
  // Face the telegraph along a world yaw (character convention: yaw 0 faces +z).
  g.userData.face = (ry) => { g.rotation.y = ry + Math.PI; };
  return g;
}
