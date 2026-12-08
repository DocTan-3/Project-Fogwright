#!/usr/bin/env node
// Bundles the browser game into one self-contained HTML file (no server, no module loading):
//   node tools/build-single.mjs [out.html]
// Each module is wrapped in its own function scope; only its exported names are shared, so
// private helper names in different modules cannot clash. Source modules are unchanged.

import { existsSync, readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join, posix } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'dist', 'squad-defense.html');
const ORDER = [
  'src/rng.js', 'src/config.js', 'src/armor.js', 'src/map.js', 'src/pathing.js', 'src/landing.js', 'src/opmap.js', 'src/waves.js', 'src/vision.js', 'src/guards.js',
  'src/sim.js', 'src/garrison.js', 'src/sides.js', 'src/biomes.js', 'src/ops.js', 'src/bots.js', 'src/mission.js', 'src/progression.js', 'src/galaxy.js', 'src/ship.js', 'src/net/shared.js',
  'art/kit.js', 'art/armor-sets.js', 'art/packs.js', 'art/gun-sprite-data.js', 'art/sfx-data.js', 'art/gun-sprites.js', 'art/soldier.js', 'art/trooper.js', 'art/bugs.js', 'art/base.js', 'art/props.js', 'art/vehicle.js',
  'client/biomeart.js', 'client/terrain.js', 'client/gore.js', 'client/shellfall.js', 'client/quality.js', 'client/render.js', 'client/profile.js', 'client/ship.js', 'client/tree.js', 'client/hub.js', 'client/gearart.js', 'client/planetart.js', 'client/deploy.js', 'client/net.js', 'client/touch.js', 'client/audio.js', 'client/main.js',
].filter((f) => existsSync(join(root, f)));

// Each module runs in its own function scope and returns its exports; imports read from the
// exporting module by path, so two modules can export the same name (art and game both have WEAPONS).
const parts = ORDER.map((f) => {
  const names = [];
  const src = readFileSync(join(root, f), 'utf8')
    .replace(/^import\s*\{([\s\S]*?)\}\s*from\s*'([^']+)';\s*$/gm, (_, list, from) => {
      const dep = posix.normalize(posix.join(posix.dirname(f), from));
      if (!ORDER.includes(dep)) throw new Error(`${f} imports ${dep}, which is not in ORDER`);
      const binds = list.split(',').map((x) => x.trim()).filter(Boolean).map((x) => x.replace(/\s+as\s+/, ': '));
      if (ORDER.indexOf(dep) < ORDER.indexOf(f)) return `const { ${binds.join(', ')} } = M[${JSON.stringify(dep)}];`;
      // circular import (sim.js <-> ops.js): bind once every module has loaded
      const locals = binds.map((b) => b.split(':').pop().trim());
      return `let ${locals.join(', ')}; F.push([${JSON.stringify(dep)}, () => ({ ${binds.join(', ')} } = M[${JSON.stringify(dep)}])]);`;
    })
    .replace(/^export\s+(const|function|let|class)\s+([A-Za-z_$][\w$]*)/gm, (_, kw, name) => { names.push(name); return `${kw} ${name}`; });
  if (/^\s*(import|export)\b/m.test(src)) throw new Error(`unhandled import/export in ${f}`);
  return `// ---- ${f}\nM[${JSON.stringify(f)}] = (() => {\n${src}\nreturn { ${names.join(', ')} };\n})();\nR();`;
});
const script = `(() => {\n'use strict';\nconst M = {}, F = [];\nconst R = () => { for (let i = F.length - 1; i >= 0; i--) if (M[F[i][0]]) { F[i][1](); F.splice(i, 1); } };\n${parts.join('\n')}\n})();`.replace(/<\/script/gi, '<\\/script');

let html = readFileSync(join(root, 'index.html'), 'utf8');
const tag = '<script type="module" src="client/main.js"></script>';
if (!html.includes(tag)) throw new Error('script tag not found in index.html');
html = html.replace(tag, () => `<script>\n${script}\n</script>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(1)} KB)`);
