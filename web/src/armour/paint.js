// Painted armour material: one Lambert material per piece, patterns drawn in the shader from
// limb-space coordinates (around the limb, along the limb, in metres), so quilting, studs,
// plate lames, mail and wraps line up with the body on every rig. Grim palette: soot toward
// the ground, rust and wear, darker insides.
import * as THREE from 'three';
import { cloth, rust } from '../textures.js';

const DEBUG = new URLSearchParams(location.search).has("dbgback");
export const KIND = { QUILT: 0, LEATHER: 1, STUDDED: 2, PLATE: 3, MAIL: 4, WRAP: 5, CLOTH: 6, STRAPPED: 7, SOLID: 8 };

export function armourMaterial(piece, B) {
  const c = piece.colors;
  const m = new THREE.MeshLambertMaterial({ side: THREE.DoubleSide, flatShading: !!piece.flat });
  const u = {
    uCloth: { value: new THREE.Color(c.cloth || '#6e6656') }, uLeather: { value: new THREE.Color(c.leather || '#4a3424') },
    uMetal: { value: new THREE.Color(c.metal || '#7c7c78') }, uTrim: { value: new THREE.Color(c.trim || '#2e231a') },
    uStud: { value: new THREE.Color(c.stud || '#a08a5a') },
    uNoiseC: { value: cloth(51) }, uNoiseR: { value: rust(52) },
    uSlit: { value: piece.visor && B ? B.browY - 0.022 : -99 },
  };
  m.onBeforeCompile = (sh) => {
    Object.assign(sh.uniforms, u);
    sh.vertexShader = sh.vertexShader
      .replace('#include <common>', `#include <common>
        attribute vec2 aPat; attribute float aKind, aKind2, aKf, aEdge, aHgt;
        varying vec2 vPat; flat varying float vKindA, vKindB; varying float vKf, vEdge, vHgt;`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>
        vPat = aPat; vKindA = aKind; vKindB = aKind2; vKf = aKf; vEdge = aEdge; vHgt = aHgt;`);
    sh.fragmentShader = sh.fragmentShader
      .replace('#include <common>', `#include <common>
        varying vec2 vPat; flat varying float vKindA, vKindB; varying float vKf, vEdge, vHgt;
        uniform vec3 uCloth, uLeather, uMetal, uTrim, uStud; uniform sampler2D uNoiseC, uNoiseR; uniform float uSlit;
        float band(float x, float period, float w) { float f = abs(fract(x / period) - 0.5) * 2.0; return smoothstep(1.0 - w, 1.0, f); }
        float dots(vec2 p, vec2 period, float r) { vec2 q = (fract(p / period) - 0.5) * period; return 1.0 - smoothstep(r * 0.6, r, length(q)); }`)
      .replace('#include <map_fragment>', `#define DEBUG_BACK ${DEBUG ? 'vec3(1.0, 0.0, 1.0)' : 'col * 0.35'}
#include <map_fragment>
        {
          vec2 p = vPat;
          // Two materials can meet inside a triangle: the seam is the zero line of vKf, so it runs straight.
          int k = int((vKf >= 0.0 ? vKindA : vKindB) + 0.5);
          float seamLine = 1.0 - smoothstep(0.0, 0.004, abs(vKf));
          float nc = texture2D(uNoiseC, p * 3.1).r, nr = texture2D(uNoiseR, p * 2.3).r, nb = texture2D(uNoiseR, p * 0.6 + 0.3).r;
          vec3 col;
          if (k == 0) {          // quilted padding: channels around the body, stitched rows
            float ch = band(p.x, 0.04, 0.22), row = band(p.y, 0.14, 0.06);
            col = uCloth * (0.72 + 0.4 * nc) * (1.0 - 0.38 * ch) * (1.0 - 0.3 * row);
          } else if (k == 1) {   // plain leather, faint stitched seams
            float seam = band(p.y, 0.16, 0.04) * step(0.5, fract(p.x / 0.012));
            col = uLeather * (0.75 + 0.35 * nc) * (0.85 + 0.3 * nb) * (1.0 - 0.35 * seam);
          } else if (k == 2) {   // studded leather: offset rows of iron studs
            vec2 q = p; q.x += step(0.5, fract(p.y / 0.08)) * 0.025;
            float s = dots(q, vec2(0.05, 0.04), 0.0055);
            col = uLeather * (0.75 + 0.35 * nc) * (0.85 + 0.3 * nb);
            col = mix(col * (1.0 - 0.3 * dots(q + vec2(0.003, -0.003), vec2(0.05, 0.04), 0.0075)), uStud * (0.6 + 0.5 * nr), s);
          } else if (k == 3) {   // plate: overlapping lames along the limb, rivets at the lame edges, rust and soot
            float lame = fract(p.y / 0.065);
            float lip = smoothstep(0.86, 0.94, lame), shadow = 1.0 - smoothstep(0.0, 0.12, lame);
            float rv = dots(vec2(p.x, lame * 0.065), vec2(0.07, 0.065), 0.006) * step(0.75, lame);
            col = uMetal * (0.62 + 0.5 * nr) * (1.0 + 0.25 * lip) * (1.0 - 0.4 * shadow);
            col = mix(col, vec3(0.42, 0.24, 0.13) * (0.6 + 0.6 * nr), smoothstep(0.55, 0.85, nb) * 0.55);
            col = mix(col, uStud * 0.9, rv);
          } else if (k == 8) {   // solid plate (visor: an eye slit across the front, breaths on the right cheek): one hammered piece, a raised centre ridge, rust bloom and soot
            float ridge = 1.0 - smoothstep(0.0, 0.012, abs(p.x));
            col = uMetal * (0.6 + 0.55 * nr) * (1.0 + 0.35 * ridge);
            col = mix(col, vec3(0.38, 0.22, 0.12) * (0.6 + 0.6 * nr), smoothstep(0.55, 0.85, nb) * 0.6);
            if (uSlit > -9.0 && abs(p.x) < 0.075) {
              float slit = 1.0 - smoothstep(0.004, 0.007, abs(p.y - uSlit));
              float br = dots(vec2(p.x, p.y), vec2(0.012, 0.012), 0.0035) * step(0.012, p.x) * step(p.y, uSlit - 0.03) * step(uSlit - 0.075, p.y);
              col = mix(col, vec3(0.02), max(slit, br));
            }
          } else if (k == 4) {   // mail: tiny rings
            vec2 q = p; q.x += step(0.5, fract(p.y / 0.014)) * 0.006;
            float ring = dots(q, vec2(0.012, 0.007), 0.006) - dots(q, vec2(0.012, 0.007), 0.0028);
            col = uMetal * (0.35 + 0.65 * ring) * (0.6 + 0.5 * nr);
            col = mix(col, vec3(0.36, 0.22, 0.12), smoothstep(0.6, 0.9, nb) * 0.5);
          } else if (k == 5) {   // cloth wraps spiralling down the limb
            float w = band(p.y + p.x * 0.35, 0.045, 0.18);
            col = uCloth * (0.7 + 0.4 * nc) * (1.0 - 0.4 * w);
          } else if (k == 7) {   // leather with buckled straps
            float st = 1.0 - smoothstep(0.0, 0.008, abs(fract(p.y / 0.11) - 0.5) * 0.11 - 0.012);
            col = uLeather * (0.75 + 0.35 * nc) * (0.85 + 0.3 * nb);
            col = mix(col, uTrim * (0.8 + 0.4 * nc), st);
            col = mix(col, uStud, st * dots(vec2(p.x - 0.02, p.y), vec2(0.25, 0.11), 0.008));
          } else {               // coarse cloth
            col = uCloth * (0.7 + 0.45 * nc);
          }
          // Bound edges: a darker trim on cloth and leather, a worn bright rolled edge on plate.
          float e = 1.0 - smoothstep(0.2, 0.45, vEdge);
          if (k == 3 || k == 8) col = mix(col, uMetal * (1.05 + 0.25 * nr), e * 0.6);
          else if (k == 4) col = mix(col, uLeather * 0.8, e);
          else col = mix(col, uTrim * (0.8 + 0.4 * nc), e);
          if (vKindA != vKindB) col *= 1.0 - 0.45 * seamLine;
          // Soot and mud toward the ground, grime in the dark.
          col *= mix(0.62, 1.0, smoothstep(0.0, 0.45, vHgt)) * (0.92 + 0.12 * nb);
          if (!gl_FrontFacing) col = DEBUG_BACK;
          diffuseColor.rgb = col;
        }`);
  };
  m.customProgramCacheKey = () => 'armour-shell-' + !!piece.flat;
  m.userData.u = u;
  return m;
}

// Rigid detail parts (buckles, nasal bars, pouches): plain painted Lambert.
export function rigidMat(color, kind = 'metal') {
  return new THREE.MeshLambertMaterial({ color, map: kind === 'metal' ? rust(53) : cloth(54) });
}
