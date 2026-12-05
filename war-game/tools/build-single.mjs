#!/usr/bin/env node
// Bundles the browser game into one self-contained HTML file (no server, no module loading),
// for sharing or hosting as a single page:   node tools/build-single.mjs [out.html]
// It concatenates the modules in dependency order, strips import/export syntax, and wraps
// everything in one function scope. The source modules are unchanged.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const out = process.argv[2] || join(root, 'dist', 'war-game.html');
const ORDER = [
  'src/rng.js', 'src/fixed.js', 'src/hash.js', 'src/cards.js', 'src/sim.js', 'src/bot.js',
  'src/botmatch.js', 'client/sprites.js', 'client/main.js',
];

const parts = ORDER.map((f) => {
  const src = readFileSync(join(root, f), 'utf8')
    .replace(/^import[\s\S]*?from\s+'[^']+';\s*$/gm, '')
    .replace(/^export\s+(?=(const|function|let|class)\b)/gm, '');
  if (/^\s*(import|export)\b/m.test(src)) throw new Error(`unhandled import/export in ${f}`);
  return `// ---- ${f}\n${src}`;
});
const script = `(() => {\n'use strict';\n${parts.join('\n')}\n})();`.replace(/<\/script/gi, '<\\/script');

let html = readFileSync(join(root, 'index.html'), 'utf8');
const tag = '<script type="module" src="client/main.js"></script>';
if (!html.includes(tag)) throw new Error('script tag not found in index.html');
html = html.replace(tag, () => `<script>\n${script}\n</script>`);
mkdirSync(dirname(out), { recursive: true });
writeFileSync(out, html);
console.log(`wrote ${out} (${(html.length / 1024).toFixed(1)} KB)`);
