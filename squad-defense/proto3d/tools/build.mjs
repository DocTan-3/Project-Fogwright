// node proto3d/tools/build.mjs : one self-contained page at proto3d/dist/vanguard-3d.html (no requests at runtime).
import { build } from 'esbuild';
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { SOUND_KEYS } from '../sound.js';

const here = join(dirname(fileURLToPath(import.meta.url)), '..');
const { SFX_DATA } = await import(pathToFileURL(join(here, '../art/sfx-data.js')).href);
const onlyUsedSounds = {
  name: 'only-used-sounds',
  setup(b) {
    b.onLoad({ filter: /art[\\/]sfx-data\.js$/ }, () => {
      for (const k of SOUND_KEYS) if (!SFX_DATA[k]) throw new Error(`missing sound ${k}`);
      return { contents: `export const SFX_DATA = ${JSON.stringify(Object.fromEntries(SOUND_KEYS.map((k) => [k, SFX_DATA[k]])))};`, loader: 'js' };
    });
  },
};
const out = await build({
  stdin: { contents: "import { boot } from './game.js'; boot();", resolveDir: here, sourcefile: 'entry.js' },
  bundle: true, minify: true, write: false, format: 'iife', target: 'es2020', plugins: [onlyUsedSounds], legalComments: 'none',
});
const js = out.outputFiles[0].text.replace(/<\/script/gi, '<\\/script');
const html = readFileSync(join(here, 'index.html'), 'utf8').replace(/<!--app-->[\s\S]*<!--\/app-->/, () => `<script>${js}</script>`);
mkdirSync(join(here, 'dist'), { recursive: true });
writeFileSync(join(here, 'dist/vanguard-3d.html'), html);
const size = Buffer.byteLength(html);
console.log(`dist/vanguard-3d.html ${(size / 1048576).toFixed(2)} MB`);
if (size > 6 * 1048576) { console.error('over the 6 MB limit'); process.exit(1); }
