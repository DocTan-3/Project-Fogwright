// Grid navigation built from the collision data itself: a cell is walkable when collide() would not push a body out of it.
// A* over 8 neighbours, then line-of-sight smoothing. One build at load, cheap paths at runtime.
import * as THREE from 'three';
export function makeNav({ solids, collide, bounds = { x0: -27, x1: 30, z0: -22, z1: 27 }, cell = 0.5, radius = 0.3 }) {
  const { x0, z0 } = bounds, W = Math.ceil((bounds.x1 - x0) / cell), H = Math.ceil((bounds.z1 - z0) / cell);
  const blocked = new Uint8Array(W * H), tmp = new THREE.Vector3();
  const cx = (i) => x0 + (i + 0.5) * cell, cz = (j) => z0 + (j + 0.5) * cell;
  function build() {
    for (let j = 0; j < H; j++) for (let i = 0; i < W; i++) {
      tmp.set(cx(i), 0, cz(j)); const ox = tmp.x, oz = tmp.z; collide(tmp, solids, radius);
      blocked[j * W + i] = Math.hypot(tmp.x - ox, tmp.z - oz) > 0.02 ? 1 : 0;
    }
  }
  build();
  const ci = (x) => Math.max(0, Math.min(W - 1, Math.floor((x - x0) / cell))), cj = (z) => Math.max(0, Math.min(H - 1, Math.floor((z - z0) / cell)));
  const free = (i, j) => i >= 0 && j >= 0 && i < W && j < H && !blocked[j * W + i];
  function nearestFree(i, j) {
    if (free(i, j)) return [i, j];
    for (let r = 1; r < 12; r++) for (let dj = -r; dj <= r; dj++) for (let di = -r; di <= r; di++) if (Math.max(Math.abs(di), Math.abs(dj)) === r && free(i + di, j + dj)) return [i + di, j + dj];
    return null;
  }
  function los(a, b) { // straight line stays on free cells (sampled at half a cell)
    const d = Math.hypot(b.x - a.x, b.z - a.z), n = Math.ceil(d / (cell * 0.5));
    for (let k = 1; k < n; k++) { const t = k / n; if (!free(ci(a.x + (b.x - a.x) * t), cj(a.z + (b.z - a.z) * t))) return false; }
    return true;
  }
  const open = [], g = new Float32Array(W * H), from = new Int32Array(W * H), closed = new Uint8Array(W * H);
  const push = (n, f) => { open.push([f, n]); let i = open.length - 1; while (i > 0) { const p = (i - 1) >> 1; if (open[p][0] <= open[i][0]) break; [open[p], open[i]] = [open[i], open[p]]; i = p; } };
  const pop = () => { const t = open[0], l = open.pop(); if (open.length) { open[0] = l; let i = 0; for (;;) { let m = i; const a = 2 * i + 1, b = a + 1; if (a < open.length && open[a][0] < open[m][0]) m = a; if (b < open.length && open[b][0] < open[m][0]) m = b; if (m === i) break; [open[m], open[i]] = [open[i], open[m]]; i = m; } } return t[1]; };
  // Returns an array of {x,z} waypoints from a to b (excluding a), or null when unreachable.
  function path(a, b) {
    const s = nearestFree(ci(a.x), cj(a.z)), e = nearestFree(ci(b.x), cj(b.z)); if (!s || !e) return null;
    if (free(ci(a.x), cj(a.z)) && free(ci(b.x), cj(b.z)) && los(a, b)) return [{ x: b.x, z: b.z }];
    const S = s[1] * W + s[0], E = e[1] * W + e[0]; g.fill(1e9); closed.fill(0); open.length = 0; g[S] = 0; from[S] = -1; push(S, 0);
    let found = false;
    while (open.length) {
      const n = pop(); if (closed[n]) continue; closed[n] = 1; if (n === E) { found = true; break; }
      const ni = n % W, nj = (n / W) | 0;
      for (let dj = -1; dj <= 1; dj++) for (let di = -1; di <= 1; di++) {
        if (!di && !dj) continue; const i = ni + di, j = nj + dj; if (!free(i, j)) continue;
        if (di && dj && (!free(ni + di, nj) || !free(ni, nj + dj))) continue; // no corner cutting
        const m = j * W + i, c = g[n] + (di && dj ? 1.414 : 1); if (c < g[m]) { g[m] = c; from[m] = n; push(m, c + Math.hypot(i - e[0], j - e[1])); }
      }
    }
    if (!found) return null;
    const pts = []; for (let n = E; n !== -1; n = from[n]) pts.push({ x: cx(n % W), z: cz((n / W) | 0) }); pts.reverse();
    pts[pts.length - 1] = free(ci(b.x), cj(b.z)) ? { x: b.x, z: b.z } : pts[pts.length - 1];
    const out = []; let cur = { x: a.x, z: a.z }, k = 0;
    while (k < pts.length) { let far = k; for (let m = pts.length - 1; m > k; m--) if (los(cur, pts[m])) { far = m; break; } out.push(pts[far]); cur = pts[far]; k = far + 1; }
    return out;
  }
  return { path, free: (x, z) => free(ci(x), cj(z)), blockedCount: () => blocked.reduce((a, v) => a + v, 0), size: [W, H], blocked, cell, x0, z0 };
}
